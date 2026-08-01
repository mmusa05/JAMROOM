using System.Collections.Concurrent;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Jamroom.Api.Data;
using Jamroom.Api.Models;
using Jamroom.Api.Services;

namespace Jamroom.Api.Hubs;

public class GameHub : Hub
{
    private readonly AppDbContext _db;
    private readonly LanguageFilterService _filter;
    private readonly RoomTimerService _timers;
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly IHubContext<GameHub> _hubContext;

    // Maps a live SignalR connection to (RoomId, PlayerId). Static + concurrent because
    // SignalR hub instances are created per-call, not per-connection.
    private static readonly ConcurrentDictionary<string, (Guid RoomId, Guid PlayerId)> ConnectionMap = new();

    // Jam Session vote-to-skip: which non-host player ids have voted to skip
    // the currently-playing queue item. Keyed by QueueItem id and cleared
    // whenever that item stops being "current" (skipped, played through, or
    // removed), so votes never carry over to the next track.
    private static readonly ConcurrentDictionary<Guid, HashSet<Guid>> SkipVotes = new();

    public GameHub(AppDbContext db, LanguageFilterService filter, RoomTimerService timers,
        IServiceScopeFactory scopeFactory, IHubContext<GameHub> hubContext)
    {
        _db = db;
        _filter = filter;
        _timers = timers;
        _scopeFactory = scopeFactory;
        _hubContext = hubContext;
    }

    // Hub instances (and everything they inject, including _db) only live for the
    // duration of a single method call — SignalR disposes the DI scope right after.
    // Anything invoked later from a background timer (round reveals, AFK timeouts,
    // pick-turn skips) can't safely use `this._db` or `this.Clients` because both
    // belong to that already-disposed scope. This gives those callbacks a fresh,
    // independent scope + a Clients handle (IHubContext) that isn't tied to any
    // particular call, so they work correctly no matter when they fire.
    private async Task RunDetached(Func<AppDbContext, IHubContext<GameHub>, Task> action)
    {
        using var scope = _scopeFactory.CreateScope();
        var scopedDb = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await action(scopedDb, _hubContext);
    }

    // ---------------------------------------------------------------------
    // Connection lifecycle / host migration
    // ---------------------------------------------------------------------

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        Console.WriteLine($"[DISCONNECT] OnDisconnectedAsync fired for ConnectionId={Context.ConnectionId}, exception={exception?.Message ?? "none"}");

        if (ConnectionMap.TryRemove(Context.ConnectionId, out var info))
        {
            Console.WriteLine($"[DISCONNECT] Found in ConnectionMap: RoomId={info.RoomId}, PlayerId={info.PlayerId}");

            var player = await _db.Players.FindAsync(info.PlayerId);
            if (player != null)
            {
                Console.WriteLine($"[DISCONNECT] Player found: {player.Nickname}, marking disconnected");
                player.IsConnected = false;
                await _db.SaveChangesAsync();

                var room = await _db.Rooms.FindAsync(info.RoomId);
                if (room != null)
                {
                    Console.WriteLine($"[DISCONNECT] Broadcasting PlayerDisconnected to room {room.Code}");
                    await Clients.Group(room.Code).SendAsync("PlayerDisconnected", player.Id);

                    if (room.HostSessionId == player.Id.ToString())
                    {
                        Console.WriteLine($"[DISCONNECT] Disconnected player IS the host — scheduling migration check in 4s");
                        var roomId = room.Id;
                        // This runs ~4s from now, well after this method (and its
                        // DI scope, including _db and Clients) has already been
                        // disposed — same disposed-scope hazard that used to break
                        // Guess the Album's timer reveal. RunDetached gives it its
                        // own fresh scope so it actually works instead of throwing
                        // into a fire-and-forget task that silently swallows it.
                        _ = Task.Run(async () =>
                        {
                            await Task.Delay(4000);
                            Console.WriteLine($"[DISCONNECT] 4s elapsed, running TryMigrateHostDetached for room {roomId}");
                            try
                            {
                                await RunDetached(async (db, hub) => await TryMigrateHostDetached(db, hub, roomId));
                                Console.WriteLine($"[DISCONNECT] TryMigrateHostDetached completed without throwing");
                            }
                            catch (Exception ex)
                            {
                                Console.WriteLine($"[DISCONNECT] TryMigrateHostDetached THREW: {ex}");
                            }
                        });
                    }
                    else
                    {
                        Console.WriteLine($"[DISCONNECT] Disconnected player is NOT the host (host is {room.HostSessionId})");
                    }
                }
                else
                {
                    Console.WriteLine($"[DISCONNECT] Room not found for RoomId={info.RoomId}");
                }
            }
            else
            {
                Console.WriteLine($"[DISCONNECT] Player not found for PlayerId={info.PlayerId}");
            }
        }
        else
        {
            Console.WriteLine($"[DISCONNECT] ConnectionId={Context.ConnectionId} was NOT in ConnectionMap — nothing to do");
        }

        await base.OnDisconnectedAsync(exception);
    }

    private async Task TryMigrateHostDetached(AppDbContext db, IHubContext<GameHub> hub, Guid roomId)
    {
        var room = await db.Rooms.Include(r => r.Players).FirstOrDefaultAsync(r => r.Id == roomId);
        if (room == null) return;

        var currentHost = room.Players.FirstOrDefault(p => p.Id.ToString() == room.HostSessionId);
        if (currentHost != null && currentHost.IsConnected) return; // reconnected within the debounce window

        var nextHost = room.Players
            .Where(p => p.IsConnected && p.Id.ToString() != room.HostSessionId)
            .OrderBy(p => p.JoinedAt)
            .FirstOrDefault();
        if (nextHost == null) return;

        room.HostSessionId = nextHost.Id.ToString();
        await db.SaveChangesAsync();
        await hub.Clients.Group(room.Code).SendAsync("HostChanged", nextHost.Id, nextHost.Nickname);
    }

    private bool IsHost(Room room) =>
        ConnectionMap.TryGetValue(Context.ConnectionId, out var info) &&
        info.PlayerId.ToString() == room.HostSessionId;

    // ---------------------------------------------------------------------
    // Room creation / joining
    // ---------------------------------------------------------------------

    public async Task<object> CreateRoom(string nickname, string mode, bool isPublic, int maxPlayers,
        int numberOfRounds, int timerSeconds, string languageTag)
    {
        nickname = _filter.Sanitize(string.IsNullOrWhiteSpace(nickname) ? "Player" : nickname);

        var modeEnum = Enum.Parse<RoomMode>(mode);
        var room = new Room
        {
            Code = await GenerateUniqueCode(),
            Mode = modeEnum,
            // Jam Session is friends-only by design — never discoverable via
            // matchmaking, only joinable by someone who has the room code.
            IsPublic = modeEnum == RoomMode.JamSession ? false : isPublic,
            MaxPlayers = Math.Clamp(maxPlayers, 2, 10),
            NumberOfRounds = Math.Clamp(numberOfRounds, 1, 20),
            TimerSecondsPerRound = Math.Clamp(timerSeconds, 10, 120),
            LanguageTag = string.IsNullOrWhiteSpace(languageTag) ? "English" : languageTag
        };

        var host = new Player { RoomId = room.Id, Nickname = nickname, ConnectionId = Context.ConnectionId };
        room.HostSessionId = host.Id.ToString();

        _db.Rooms.Add(room);
        _db.Players.Add(host);
        await _db.SaveChangesAsync();

        ConnectionMap[Context.ConnectionId] = (room.Id, host.Id);
        Console.WriteLine($"[CONNECT] CreateRoom: registered ConnectionId={Context.ConnectionId} -> RoomId={room.Id}, PlayerId={host.Id} (host)");
        await Groups.AddToGroupAsync(Context.ConnectionId, room.Code);

        return new
        {
            room = ToRoomDto(room),
            player = ToPlayerDto(host, isHost: true),
            players = new[] { ToPlayerDto(host, isHost: true) },
            jamSession = room.Mode == RoomMode.JamSession ? await BuildJamSessionState(room.Id) : null
        };
    }

    public async Task<object?> JoinRoom(string code, string nickname)
    {
        var room = await _db.Rooms.Include(r => r.Players)
            .FirstOrDefaultAsync(r => r.Code == code.ToUpper());
        if (room == null) return null;
        // Anyone with the code can join a live room, not just before it starts —
        // useful for someone who dropped and wants back in, or a late invite.
        // RequestRoomState is what gets a joiner caught up on whatever's
        // currently happening once they're in.
        if (room.Status == RoomStatus.Ended) return null;
        if (room.Players.Count(p => p.IsConnected) >= room.MaxPlayers) return null;

        return await JoinInternal(room, nickname);
    }

    public async Task<object?> JoinRandomRoom(string mode, string nickname)
    {
        var modeEnum = Enum.Parse<RoomMode>(mode);
        if (modeEnum == RoomMode.JamSession) return null; // friends-only, no matchmaking

        var candidates = await _db.Rooms.Include(r => r.Players)
            .Where(r => r.IsPublic && r.Mode == modeEnum && r.Status == RoomStatus.Lobby)
            .ToListAsync();

        var openRoom = candidates.FirstOrDefault(r => r.Players.Count(p => p.IsConnected) < r.MaxPlayers);

        if (openRoom == null)
        {
            openRoom = new Room { Code = await GenerateUniqueCode(), Mode = modeEnum, IsPublic = true };
            _db.Rooms.Add(openRoom);
            await _db.SaveChangesAsync();
            openRoom.Players = new List<Player>();
        }

        return await JoinInternal(openRoom, nickname);
    }

    public async Task<object?> RejoinRoom(string code, string sessionToken)
    {
        var room = await _db.Rooms.Include(r => r.Players).FirstOrDefaultAsync(r => r.Code == code.ToUpper());
        if (room == null) return null;

        var player = room.Players.FirstOrDefault(p => p.SessionToken == sessionToken);
        if (player == null) return null;

        player.ConnectionId = Context.ConnectionId;
        player.IsConnected = true;
        await _db.SaveChangesAsync();

        ConnectionMap[Context.ConnectionId] = (room.Id, player.Id);
        Console.WriteLine($"[CONNECT] RejoinRoom: registered ConnectionId={Context.ConnectionId} -> RoomId={room.Id}, PlayerId={player.Id}");
        await Groups.AddToGroupAsync(Context.ConnectionId, room.Code);
        await Clients.OthersInGroup(room.Code).SendAsync("PlayerReconnected", player.Id);

        return new
        {
            room = ToRoomDto(room),
            player = ToPlayerDto(player, player.Id.ToString() == room.HostSessionId),
            players = room.Players.Select(p => ToPlayerDto(p, p.Id.ToString() == room.HostSessionId)).ToList(),
            jamSession = room.Mode == RoomMode.JamSession ? await BuildJamSessionState(room.Id) : null
        };
    }

    private async Task<object> JoinInternal(Room room, string nickname)
    {
        nickname = _filter.Sanitize(string.IsNullOrWhiteSpace(nickname) ? "Player" : nickname);

        var player = new Player { RoomId = room.Id, Nickname = nickname, ConnectionId = Context.ConnectionId };
        _db.Players.Add(player);
        room.LastActivityAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        ConnectionMap[Context.ConnectionId] = (room.Id, player.Id);
        Console.WriteLine($"[CONNECT] JoinInternal: registered ConnectionId={Context.ConnectionId} -> RoomId={room.Id}, PlayerId={player.Id} ({player.Nickname})");
        await Groups.AddToGroupAsync(Context.ConnectionId, room.Code);

        var allPlayers = await _db.Players.Where(p => p.RoomId == room.Id).ToListAsync();

        await Clients.OthersInGroup(room.Code).SendAsync("PlayerJoined",
            ToPlayerDto(player, player.Id.ToString() == room.HostSessionId));

        return new
        {
            room = ToRoomDto(room),
            player = ToPlayerDto(player, player.Id.ToString() == room.HostSessionId),
            players = allPlayers.Select(p => ToPlayerDto(p, p.Id.ToString() == room.HostSessionId)).ToList(),
            jamSession = room.Mode == RoomMode.JamSession ? await BuildJamSessionState(room.Id) : null
        };
    }

    // ---------------------------------------------------------------------
    // Catching up — for a client that mounted after a one-shot event like
    // AwaitingPick or ConfessionShown already went out, or one that's
    // joining/reconnecting mid-game. Sent only to the caller, never broadcast.
    // ---------------------------------------------------------------------
    public async Task RequestRoomState(string code)
    {
        var room = await _db.Rooms.FirstOrDefaultAsync(r => r.Code == code.ToUpper());
        if (room == null || room.Status != RoomStatus.InProgress) return;

        if (room.Mode == RoomMode.GuessTheSong || room.Mode == RoomMode.GuessTheAlbum)
        {
            var latestRound = await _db.Rounds.Where(r => r.RoomId == room.Id)
                .OrderByDescending(r => r.RoundNumber).FirstOrDefaultAsync();

            if (latestRound != null && latestRound.Status == RoundStatus.Playing)
            {
                var isAlbumMode = room.Mode == RoomMode.GuessTheAlbum;
                await Clients.Caller.SendAsync("RoundStarted", new
                {
                    roundId = latestRound.Id,
                    roundNumber = latestRound.RoundNumber,
                    albumArtUrl = latestRound.AlbumArtUrl,
                    previewUrl = latestRound.PreviewUrl,
                    pickerPlayerId = latestRound.PickerPlayerId,
                    timerSeconds = isAlbumMode ? 60 : room.TimerSecondsPerRound
                });
            }
            else if (latestRound != null && latestRound.Status == RoundStatus.Complete
                && latestRound.RoundNumber == room.CurrentRound)
            {
                await Clients.Caller.SendAsync("RoundRevealed", new
                {
                    roundId = latestRound.Id,
                    songTitle = latestRound.SongTitle,
                    artistName = latestRound.ArtistName,
                    albumArtUrl = latestRound.AlbumArtUrl
                });
            }
            else if (room.CurrentPickerPlayerId != null)
            {
                await Clients.Caller.SendAsync("AwaitingPick", room.CurrentPickerPlayerId);
            }
        }
        else if (room.Mode == RoomMode.WhoPickedIt)
        {
            var latestRound = await _db.Rounds.Where(r => r.RoomId == room.Id)
                .OrderByDescending(r => r.RoundNumber).FirstOrDefaultAsync();

            if (latestRound != null && latestRound.Status == RoundStatus.Voting && latestRound.PooledSongId != null)
            {
                var pooled = await _db.PooledSongs.FindAsync(latestRound.PooledSongId.Value);
                var candidates = await _db.Players.Where(p => p.RoomId == room.Id && p.IsConnected)
                    .Select(p => new { p.Id, p.Nickname }).ToListAsync();

                await Clients.Caller.SendAsync("RoundStarted", new
                {
                    roundId = latestRound.Id,
                    roundNumber = latestRound.RoundNumber,
                    albumArtUrl = latestRound.AlbumArtUrl,
                    previewUrl = latestRound.PreviewUrl,
                    candidates,
                    submittedByPlayerId = pooled?.SubmittedByPlayerId,
                    timerSeconds = WhoPickedItVoteSeconds
                });
            }
            else if (latestRound != null && latestRound.Status == RoundStatus.Complete
                && latestRound.RoundNumber == room.CurrentRound)
            {
                await Clients.Caller.SendAsync("WhoPickedItRevealed", await BuildWhoPickedItReveal(_db, latestRound));
            }
            else
            {
                var connectedPlayers = await _db.Players.CountAsync(p => p.RoomId == room.Id && p.IsConnected);
                var submittedCount = await _db.PooledSongs.CountAsync(p => p.RoomId == room.Id);
                await Clients.Caller.SendAsync("PoolUpdated", new { submitted = submittedCount, needed = connectedPlayers });
            }
        }
        else if (room.Mode == RoomMode.MusicalConfessions)
        {
            if (room.CurrentConfessionIndex != null)
            {
                var confession = await _db.Confessions.Where(c => c.RoomId == room.Id)
                    .OrderBy(c => c.RevealOrder).Skip(room.CurrentConfessionIndex.Value).FirstOrDefaultAsync();
                if (confession != null)
                {
                    await Clients.Caller.SendAsync("ConfessionShown", new
                    {
                        confessionId = confession.Id,
                        albumArtUrl = confession.AlbumArtUrl,
                        previewUrl = confession.PreviewUrl,
                        text = confession.Text,
                        index = room.CurrentConfessionIndex.Value
                    });
                    if (confession.RevealChoice != ConfessionRevealChoice.Pending)
                    {
                        var confessor = await _db.Players.FindAsync(confession.PlayerId);
                        var message = confession.RevealChoice == ConfessionRevealChoice.Revealed
                            ? $"This confession was submitted by {confessor?.Nickname}."
                            : "This confessor has decided to remain anonymous.";
                        await Clients.Caller.SendAsync("ConfessionRevealChoiceMade", new
                        {
                            confessionId = confession.Id,
                            message,
                            choice = confession.RevealChoice.ToString()
                        });
                    }
                }
            }
            else
            {
                var connectedPlayers = await _db.Players.CountAsync(p => p.RoomId == room.Id && p.IsConnected);
                var submittedCount = await _db.Confessions.CountAsync(c => c.RoomId == room.Id);
                await Clients.Caller.SendAsync("PoolUpdated", new { submitted = submittedCount, needed = connectedPlayers });
            }
        }
        else if (room.Mode == RoomMode.JamSession)
        {
            await Clients.Caller.SendAsync("QueueUpdated", await BuildJamSessionState(room.Id));
        }
    }

    // ---------------------------------------------------------------------
    // Starting the game
    // ---------------------------------------------------------------------

    public async Task StartGame(string code)
    {
        var room = await _db.Rooms.Include(r => r.Players).FirstOrDefaultAsync(r => r.Code == code.ToUpper());
        if (room == null || !IsHost(room)) return;

        room.Status = RoomStatus.InProgress;
        await _db.SaveChangesAsync();
        await BeginRound(room);
    }

    // Shared by StartGame and RestartGame — broadcasts the mode-appropriate
    // "what happens first" event to everyone in the room.
    private async Task BeginRound(Room room)
    {
        await Clients.Group(room.Code).SendAsync("GameStarted", room.Mode.ToString());

        if (room.Mode == RoomMode.JamSession)
        {
            return; // no rounds/picking — the queue + player is the whole experience
        }

        if (room.Mode == RoomMode.WhoPickedIt)
        {
            await Clients.Group(room.Code).SendAsync("AwaitingSubmissions");
            StartPoolTimer(room.Id, room.Code);
        }
        else if (room.Mode == RoomMode.MusicalConfessions)
        {
            await Clients.Group(room.Code).SendAsync("AwaitingSubmissions");
        }
        else
        {
            // FirstOrDefault + a same-room fallback: if nobody happens to be marked
            // connected at this exact instant, still pick someone rather than
            // throwing and silently killing this broadcast — an empty sequence
            // here used to mean the room was stuck forever with no way out.
            var firstPicker = room.Players.Where(p => p.IsConnected).OrderBy(p => p.JoinedAt).FirstOrDefault()
                ?? room.Players.OrderBy(p => p.JoinedAt).FirstOrDefault();
            if (firstPicker == null) return;

            room.CurrentPickerPlayerId = firstPicker.Id;
            await _db.SaveChangesAsync();

            await Clients.Group(room.Code).SendAsync("AwaitingPick", firstPicker.Id);
            StartPickTimer(room.Id, room.Code, firstPicker.Id);
        }
    }

    private const int PickTimerSeconds = 30;

    private void StartPickTimer(Guid roomId, string roomCode, Guid pickerId)
    {
        _timers.StartCountdown(roomId, PickTimerSeconds,
            onTick: async (remaining) => await _hubContext.Clients.Group(roomCode).SendAsync("PickTimerTick", remaining),
            onExpire: () => RunDetached(async (db, hub) => await SkipPickerTurn(db, hub, roomId, pickerId)));
    }

    // Fires when a picker doesn't choose a song within the time limit — they lose
    // their turn and it passes to the next connected player, who gets their own
    // fresh 60s window. Keeps cascading forward rather than getting stuck on
    // one AFK picker.
    private async Task SkipPickerTurn(AppDbContext db, IHubContext<GameHub> hub, Guid roomId, Guid skippedPlayerId)
    {
        var room = await db.Rooms.Include(r => r.Players).FirstOrDefaultAsync(r => r.Id == roomId);
        if (room == null || room.Status != RoomStatus.InProgress) return;

        // Defense in depth: if the picker has already moved on (they picked in
        // time, or a previous cascade already handled this), this callback is
        // stale — acting on it anyway is exactly the class of bug that caused
        // rounds to jump around unexpectedly before.
        if (room.CurrentPickerPlayerId != skippedPlayerId) return;

        var connected = room.Players.Where(p => p.IsConnected).OrderBy(p => p.JoinedAt).ToList();
        if (connected.Count == 0) return; // nobody left to pick — room will be cleaned up eventually

        var skipped = room.Players.FirstOrDefault(p => p.Id == skippedPlayerId);
        var currentIndex = connected.FindIndex(p => p.Id == skippedPlayerId);
        var nextPicker = currentIndex >= 0 ? connected[(currentIndex + 1) % connected.Count] : connected[0];

        room.CurrentPickerPlayerId = nextPicker.Id;
        await db.SaveChangesAsync();

        await hub.Clients.Group(room.Code).SendAsync("PlayerSkippedTurn", new
        {
            playerId = skippedPlayerId,
            nickname = skipped?.Nickname ?? "Someone"
        });
        await hub.Clients.Group(room.Code).SendAsync("AwaitingPick", nextPicker.Id);
        StartPickTimer(roomId, room.Code, nextPicker.Id);
    }

    // ---------------------------------------------------------------------
    // MODE 1 & 4 — Guess the Song / Guess the Album (share the same pick + reveal flow)
    // ---------------------------------------------------------------------

    public async Task PickSong(string code, string trackId, string title, string artist, string albumArt, string previewUrl)
    {
        var room = await _db.Rooms.FirstOrDefaultAsync(r => r.Code == code.ToUpper());
        if (room == null) return;
        if (!ConnectionMap.TryGetValue(Context.ConnectionId, out var info)) return;
        if (room.CurrentPickerPlayerId != info.PlayerId) return; // not this player's turn

        _timers.StopCountdown(room.Id); // picker made it in time — cancel their turn timer
        room.CurrentPickerPlayerId = null;

        room.CurrentRound++;
        var round = new Round
        {
            RoomId = room.Id,
            RoundNumber = room.CurrentRound,
            TrackId = trackId,
            SongTitle = title,
            ArtistName = artist,
            AlbumArtUrl = albumArt,
            PreviewUrl = previewUrl,
            PickerPlayerId = info.PlayerId,
            Status = RoundStatus.Playing,
            StartedAt = DateTime.UtcNow
        };
        _db.Rounds.Add(round);
        room.LastActivityAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        // Guess the Album gets a fixed, longer window: 60s total, with the blur
        // fully clearing at the 35s mark so there's real time to study the cover
        // before guessing, instead of staying blurred the whole round.
        var isAlbumMode = room.Mode == RoomMode.GuessTheAlbum;
        var roundSeconds = isAlbumMode ? 60 : room.TimerSecondsPerRound;
        var blurClearSeconds = isAlbumMode ? 35 : (int?)null;

        await Clients.Group(room.Code).SendAsync("RoundStarted", new
        {
            roundId = round.Id,
            roundNumber = round.RoundNumber,
            albumArtUrl = round.AlbumArtUrl,
            previewUrl = round.PreviewUrl,
            pickerPlayerId = round.PickerPlayerId,
            timerSeconds = roundSeconds
        });

        _timers.StartRoundTimer(room.Code, round.Id, roundSeconds, async () =>
        {
            await RevealRound(round.Id);
        }, blurClearSeconds);
    }

    private async Task RevealRound(Guid roundId)
    {
        await RunDetached(async (db, hub) =>
        {
            var round = await db.Rounds.FindAsync(roundId);
            if (round == null) return;
            var room = await db.Rooms.FindAsync(round.RoomId);
            if (room == null) return;
            if (round.Status != RoundStatus.Playing) return; // already revealed

            round.Status = RoundStatus.Complete;
            await db.SaveChangesAsync();

            await hub.Clients.Group(room.Code).SendAsync("RoundRevealed", new
            {
                roundId = round.Id,
                songTitle = round.SongTitle,
                artistName = round.ArtistName,
                albumArtUrl = round.AlbumArtUrl
            });
        });
    }

    // ---------------------------------------------------------------------
    // Shared chat feed — casual chat, picker hints, and open guessing.
    // Correct guesses are redacted for everyone except the guesser so the
    // real answer can't be read off the chat log by later guessers.
    // ---------------------------------------------------------------------

    public async Task SendChatMessage(string code, Guid? roundId, string text, string type)
    {
        var room = await _db.Rooms.FirstOrDefaultAsync(r => r.Code == code.ToUpper());
        if (room == null) return;
        if (!ConnectionMap.TryGetValue(Context.ConnectionId, out var info)) return;
        var player = await _db.Players.FindAsync(info.PlayerId);
        if (player == null) return;

        var msgType = Enum.Parse<ChatMessageType>(type);
        var sanitized = _filter.Sanitize(text);

        var message = new ChatMessage
        {
            RoomId = room.Id,
            RoundId = roundId,
            PlayerId = player.Id,
            PlayerNickname = player.Nickname,
            Text = sanitized,
            Type = msgType
        };

        var scoredCorrectly = false;
        var round = roundId.HasValue ? await _db.Rounds.FindAsync(roundId.Value) : null;
        var roundIsPlaying = round != null && round.Status == RoundStatus.Playing;

        if (msgType == ChatMessageType.Guess && roundIsPlaying)
        {
            var isCorrect = IsCloseMatch(sanitized, round!.SongTitle ?? "");

            // A player can only score once per round — without this, spamming
            // the right answer in chat pays out every single time.
            if (isCorrect)
            {
                var alreadyScored = await _db.Submissions
                    .AnyAsync(s => s.RoundId == round.Id && s.PlayerId == player.Id && s.IsCorrect);
                if (alreadyScored) isCorrect = false;
            }

            var submission = new Submission
            {
                RoundId = round.Id,
                PlayerId = player.Id,
                GuessText = sanitized,
                IsCorrect = isCorrect
            };

            if (isCorrect)
            {
                var alreadyWon = round.AnyoneGuessedCorrectly;
                submission.PointsAwarded = alreadyWon ? 50 : 100;
                round.AnyoneGuessedCorrectly = true;
                player.Score += submission.PointsAwarded;
                message.IsRedacted = true;
                scoredCorrectly = true;
            }

            _db.Submissions.Add(submission);
            await _db.SaveChangesAsync();

            if (isCorrect)
            {
                // Once everyone who could guess (everyone but the picker) has
                // guessed correctly, there's no reason to keep waiting out the
                // timer — cut the round short and reveal immediately.
                var correctGuesserCount = await _db.Submissions
                    .Where(s => s.RoundId == round.Id && s.IsCorrect)
                    .Select(s => s.PlayerId)
                    .Distinct()
                    .CountAsync();

                var eligibleGuessers = await _db.Players
                    .CountAsync(p => p.RoomId == room.Id && p.IsConnected && p.Id != round.PickerPlayerId);

                if (eligibleGuessers > 0 && correctGuesserCount >= eligibleGuessers)
                {
                    _timers.StopTimer(round.Id);
                    await RevealRound(round.Id);
                }
            }
        }

        // Catch-all leak guard: covers hints that are too revealing, and guesses
        // phrased as full sentences that happen to contain the answer but weren't
        // an exact-enough match to be scored above (e.g. "is it maybe Blinding
        // Lights?"). Either way, the real answer shouldn't sit readable in the
        // chat log for people who haven't guessed yet.
        if (!scoredCorrectly && roundIsPlaying && ContainsAnswer(sanitized, round!.SongTitle ?? ""))
        {
            message.IsRedacted = true;
            message.Text = "[hidden — this message gave away the answer]";
        }

        _db.ChatMessages.Add(message);
        await _db.SaveChangesAsync();

        if (scoredCorrectly)
        {
            await Clients.OthersInGroup(room.Code).SendAsync("ChatMessageReceived", new
            {
                id = message.Id,
                playerId = message.PlayerId,
                playerNickname = message.PlayerNickname,
                text = $"{player.Nickname} guessed correctly!",
                type = "GuessCorrect",
                sentAt = message.SentAt
            });

            await Clients.Caller.SendAsync("ChatMessageReceived", new
            {
                id = message.Id,
                playerId = message.PlayerId,
                playerNickname = message.PlayerNickname,
                text,
                type = "GuessCorrect",
                sentAt = message.SentAt
            });

            await Clients.Group(room.Code).SendAsync("ScoresUpdated", await GetScoreboard(room.Id));
        }
        else if (message.IsRedacted)
        {
            await Clients.Group(room.Code).SendAsync("ChatMessageReceived", new
            {
                id = message.Id,
                playerId = message.PlayerId,
                playerNickname = message.PlayerNickname,
                text = message.Text,
                type = "MessageBlocked",
                sentAt = message.SentAt
            });
        }
        else
        {
            await Clients.Group(room.Code).SendAsync("ChatMessageReceived", new
            {
                id = message.Id,
                playerId = message.PlayerId,
                playerNickname = message.PlayerNickname,
                text = message.Text,
                type = msgType.ToString(),
                sentAt = message.SentAt
            });
        }
    }

    private static bool ContainsAnswer(string text, string answer)
    {
        static string Clean(string s) => new string(s.ToLowerInvariant().Where(char.IsLetterOrDigit).ToArray());
        var cleanAnswer = Clean(answer);
        if (cleanAnswer.Length < 3) return false;
        return Clean(text).Contains(cleanAnswer);
    }

    private static bool IsCloseMatch(string guess, string answer)
    {
        static string Clean(string s) => new string(s.ToLowerInvariant().Where(char.IsLetterOrDigit).ToArray());
        var cleanGuess = Clean(guess);
        var cleanAnswer = Clean(answer);
        if (cleanGuess.Length < 3) return false;
        return cleanGuess == cleanAnswer || cleanAnswer.Contains(cleanGuess);
    }

    // ---------------------------------------------------------------------
    // MODE 2 — Who Picked It (shared pool, no rotating picker)
    // ---------------------------------------------------------------------

    public async Task SubmitPooledSong(string code, string trackId, string title, string artist, string albumArt, string previewUrl)
    {
        var room = await _db.Rooms.Include(r => r.Players).FirstOrDefaultAsync(r => r.Code == code.ToUpper());
        if (room == null) return;
        if (!ConnectionMap.TryGetValue(Context.ConnectionId, out var info)) return;

        var already = await _db.PooledSongs.AnyAsync(p => p.RoomId == room.Id && p.SubmittedByPlayerId == info.PlayerId);
        if (already) return;

        _db.PooledSongs.Add(new PooledSong
        {
            RoomId = room.Id,
            SubmittedByPlayerId = info.PlayerId,
            TrackId = trackId,
            SongTitle = title,
            ArtistName = artist,
            AlbumArtUrl = albumArt,
            PreviewUrl = previewUrl
        });
        await _db.SaveChangesAsync();

        var connectedPlayers = room.Players.Count(p => p.IsConnected);
        var submittedCount = await _db.PooledSongs.CountAsync(p => p.RoomId == room.Id);

        await Clients.Group(room.Code).SendAsync("PoolUpdated", new { submitted = submittedCount, needed = connectedPlayers });

        if (submittedCount >= connectedPlayers)
        {
            _timers.StopCountdown(room.Id); // everyone's in — no reason to keep waiting out the clock
            await DrawNextPooledSong(room.Id);
        }
    }

    private const int PoolSubmitSeconds = 60;

    private void StartPoolTimer(Guid roomId, string roomCode)
    {
        _timers.StartCountdown(roomId, PoolSubmitSeconds,
            onTick: async (remaining) => await _hubContext.Clients.Group(roomCode).SendAsync("PoolTimerTick", remaining),
            onExpire: () => RunDetached(async (db, hub) => await DrawNextPooledSongDetached(db, hub, roomId)));
    }

    private async Task DrawNextPooledSong(Guid roomId) => await RunDetached(async (db, hub) => await DrawNextPooledSongDetached(db, hub, roomId));

    // The actual implementation. Written against an explicit db/hub instead of
    // this._db/this.Clients so it's equally safe called live (from a hub
    // method, via the wrapper above) or from a detached timer callback (the
    // pool-timer auto-start) — one code path, no risk of the disposed-scope
    // bug that used to break Guess the Album's timer expiry. _timers and
    // RevealWhoPickedIt are fine to reference directly here even from a
    // detached context — _timers is a singleton with no per-request scope,
    // and RevealWhoPickedIt creates its own fresh scope internally already.
    private async Task DrawNextPooledSongDetached(AppDbContext db, IHubContext<GameHub> hub, Guid roomId)
    {
        var room = await db.Rooms.FirstOrDefaultAsync(r => r.Id == roomId);
        if (room == null || room.Status != RoomStatus.InProgress) return;

        var available = await db.PooledSongs.Where(p => p.RoomId == roomId && !p.IsUsed).ToListAsync();
        var next = available.OrderBy(_ => Guid.NewGuid()).FirstOrDefault();

        if (next == null)
        {
            room.Status = RoomStatus.Ended;
            await db.SaveChangesAsync();
            await hub.Clients.Group(room.Code).SendAsync("GameEnded", await GetScoreboardWith(db, roomId));
            return;
        }

        next.IsUsed = true;
        room.CurrentRound++;

        var round = new Round
        {
            RoomId = room.Id,
            RoundNumber = room.CurrentRound,
            TrackId = next.TrackId,
            SongTitle = next.SongTitle,
            ArtistName = next.ArtistName,
            AlbumArtUrl = next.AlbumArtUrl,
            PreviewUrl = next.PreviewUrl,
            PooledSongId = next.Id,
            Status = RoundStatus.Voting,
            StartedAt = DateTime.UtcNow
        };
        db.Rounds.Add(round);
        await db.SaveChangesAsync();

        var players = await db.Players.Where(p => p.RoomId == roomId && p.IsConnected).ToListAsync();

        await hub.Clients.Group(room.Code).SendAsync("RoundStarted", new
        {
            roundId = round.Id,
            roundNumber = round.RoundNumber,
            albumArtUrl = round.AlbumArtUrl,
            previewUrl = round.PreviewUrl,
            candidates = players.Select(p => new { p.Id, p.Nickname }),
            submittedByPlayerId = next.SubmittedByPlayerId,
            timerSeconds = WhoPickedItVoteSeconds
        });

        _timers.StartRoundTimer(room.Code, round.Id, WhoPickedItVoteSeconds, async () =>
        {
            await RevealWhoPickedIt(round.Id);
        });
    }

    private const int WhoPickedItVoteSeconds = 35;

    public async Task SubmitVote(string code, Guid roundId, Guid votedForPlayerId)
    {
        if (!ConnectionMap.TryGetValue(Context.ConnectionId, out var info)) return;

        var round = await _db.Rounds.FindAsync(roundId);
        if (round == null || round.PooledSongId == null) return;
        var pooled = await _db.PooledSongs.FindAsync(round.PooledSongId.Value);
        if (pooled == null) return;

        // The submitter already knows the answer — no vote for them.
        if (info.PlayerId == pooled.SubmittedByPlayerId) return;

        var already = await _db.Votes.AnyAsync(v => v.RoundId == roundId && v.VoterId == info.PlayerId);
        if (already) return;

        _db.Votes.Add(new Vote { RoundId = roundId, VoterId = info.PlayerId, VotedForPlayerId = votedForPlayerId });
        await _db.SaveChangesAsync();

        var room = await _db.Rooms.Include(r => r.Players).FirstOrDefaultAsync(r => r.Code == code.ToUpper());
        if (room == null) return;

        var votesCount = await _db.Votes.CountAsync(v => v.RoundId == roundId);
        var eligibleVoters = room.Players.Count(p => p.IsConnected && p.Id != pooled.SubmittedByPlayerId);

        if (votesCount >= eligibleVoters)
        {
            _timers.StopTimer(roundId);
            await RevealWhoPickedIt(roundId);
        }
    }

    private async Task RevealWhoPickedIt(Guid roundId)
    {
        await RunDetached(async (db, hub) =>
        {
            var round = await db.Rounds.FindAsync(roundId);
            if (round == null || round.PooledSongId == null) return;
            if (round.Status != RoundStatus.Voting) return; // already revealed

            var pooled = await db.PooledSongs.FindAsync(round.PooledSongId.Value);
            if (pooled == null) return;

            var room = await db.Rooms.Include(r => r.Players).FirstOrDefaultAsync(r => r.Id == round.RoomId);
            if (room == null) return;

            var votes = await db.Votes.Where(v => v.RoundId == roundId).ToListAsync();
            var correctVoters = votes.Where(v => v.VotedForPlayerId == pooled.SubmittedByPlayerId).ToList();

            foreach (var v in correctVoters)
            {
                var voter = await db.Players.FindAsync(v.VoterId);
                if (voter != null) voter.Score += 75;
            }

            var submitter = await db.Players.FindAsync(pooled.SubmittedByPlayerId);
            if (submitter != null && votes.Count > 0 && correctVoters.Count < votes.Count / 2.0)
            {
                submitter.Score += 100; // rewarded for fooling most of the room
            }

            round.Status = RoundStatus.Complete;
            await db.SaveChangesAsync();

            await hub.Clients.Group(room.Code).SendAsync("WhoPickedItRevealed", await BuildWhoPickedItReveal(db, round));
            await hub.Clients.Group(room.Code).SendAsync("ScoresUpdated", await GetScoreboardWith(db, room.Id));
        });
    }

    // Read-only — just reconstructs the reveal payload from what's already in
    // the DB. Scoring only ever happens once, inside RevealWhoPickedIt itself;
    // this is purely for redisplaying an already-decided reveal to someone who
    // missed the original broadcast.
    private static async Task<object> BuildWhoPickedItReveal(AppDbContext db, Round round)
    {
        var pooled = round.PooledSongId != null ? await db.PooledSongs.FindAsync(round.PooledSongId.Value) : null;
        var submitter = pooled != null ? await db.Players.FindAsync(pooled.SubmittedByPlayerId) : null;
        var room = await db.Rooms.Include(r => r.Players).FirstOrDefaultAsync(r => r.Id == round.RoomId);
        var votes = await db.Votes.Where(v => v.RoundId == round.Id).ToListAsync();

        var playersById = (room?.Players ?? new List<Player>()).ToDictionary(p => p.Id, p => p.Nickname);
        var voteBreakdown = votes.Select(v => new
        {
            voterId = v.VoterId,
            voterNickname = playersById.GetValueOrDefault(v.VoterId, "Someone"),
            votedForPlayerId = v.VotedForPlayerId,
            votedForNickname = playersById.GetValueOrDefault(v.VotedForPlayerId, "Someone")
        }).ToList();

        var votedIds = votes.Select(v => v.VoterId).ToHashSet();
        var afkPlayers = (room?.Players ?? new List<Player>())
            .Where(p => p.IsConnected && p.Id != pooled?.SubmittedByPlayerId && !votedIds.Contains(p.Id))
            .Select(p => new { playerId = p.Id, nickname = p.Nickname })
            .ToList();

        return new
        {
            roundId = round.Id,
            submittedByPlayerId = pooled?.SubmittedByPlayerId,
            submitterNickname = submitter?.Nickname,
            correctVoterIds = votes.Where(v => v.VotedForPlayerId == pooled?.SubmittedByPlayerId).Select(v => v.VoterId),
            voteBreakdown,
            afkPlayers
        };
    }

    // ---------------------------------------------------------------------
    // MODE 3 — Musical Confessions
    // ---------------------------------------------------------------------

    public async Task SubmitConfessionPair(string code, string trackId, string title, string artist,
        string albumArt, string previewUrl, string text)
    {
        var room = await _db.Rooms.Include(r => r.Players).FirstOrDefaultAsync(r => r.Code == code.ToUpper());
        if (room == null) return;
        if (!ConnectionMap.TryGetValue(Context.ConnectionId, out var info)) return;

        var already = await _db.Confessions.AnyAsync(c => c.RoomId == room.Id && c.PlayerId == info.PlayerId);
        if (already) return;

        var sanitizedText = _filter.Sanitize(text);
        _db.Confessions.Add(new Confession
        {
            RoomId = room.Id,
            PlayerId = info.PlayerId,
            TrackId = trackId,
            SongTitle = title,
            ArtistName = artist,
            AlbumArtUrl = albumArt,
            PreviewUrl = previewUrl,
            Text = sanitizedText
        });
        await _db.SaveChangesAsync();

        var connectedPlayers = room.Players.Count(p => p.IsConnected);
        var submittedCount = await _db.Confessions.CountAsync(c => c.RoomId == room.Id);

        await Clients.Group(room.Code).SendAsync("PoolUpdated", new { submitted = submittedCount, needed = connectedPlayers });

        if (submittedCount >= connectedPlayers)
        {
            await BeginConfessionReveal(room.Id);
        }
    }

    private async Task BeginConfessionReveal(Guid roomId)
    {
        var confessions = await _db.Confessions.Where(c => c.RoomId == roomId).ToListAsync();
        var shuffled = confessions.OrderBy(_ => Guid.NewGuid()).ToList();
        for (int i = 0; i < shuffled.Count; i++) shuffled[i].RevealOrder = i;
        await _db.SaveChangesAsync();

        await ShowNextConfession(roomId, 0);
    }

    private const int ConfessionAfkSeconds = 35;

    private async Task ShowNextConfession(Guid roomId, int index)
    {
        var room = await _db.Rooms.FirstOrDefaultAsync(r => r.Id == roomId);
        if (room == null) return;

        var confession = await _db.Confessions
            .Where(c => c.RoomId == roomId)
            .OrderBy(c => c.RevealOrder)
            .Skip(index)
            .FirstOrDefaultAsync();

        if (confession == null)
        {
            room.Status = RoomStatus.Ended;
            await _db.SaveChangesAsync();
            await Clients.Group(room.Code).SendAsync("GameEnded", await GetScoreboard(roomId));
            return;
        }

        room.CurrentConfessionIndex = index;
        await _db.SaveChangesAsync();

        await Clients.Group(room.Code).SendAsync("ConfessionShown", new
        {
            confessionId = confession.Id,
            albumArtUrl = confession.AlbumArtUrl,
            previewUrl = confession.PreviewUrl,
            text = confession.Text,
            index
        });

        var confessor = await _db.Players.FindAsync(confession.PlayerId);
        if (confessor?.ConnectionId != null)
        {
            await Clients.Client(confessor.ConnectionId).SendAsync("YourConfessionIsUp", confession.Id);
        }

        // Starts as soon as the confession's music starts, not after it stops.
        var confessionId = confession.Id;
        _timers.StartCountdown(confessionId, ConfessionAfkSeconds,
            onTick: async (remaining) => await _hubContext.Clients.Group(room.Code).SendAsync("ConfessionAfkTick", new { confessionId, remaining }),
            onExpire: () => RunDetached(async (db, hub) =>
            {
                var c = await db.Confessions.FindAsync(confessionId);
                if (c == null || c.RevealChoice != ConfessionRevealChoice.Pending) return; // already decided

                c.RevealChoice = ConfessionRevealChoice.Anonymous;
                await db.SaveChangesAsync();

                var afkConfessor = await db.Players.FindAsync(c.PlayerId);
                await hub.Clients.Group(room.Code).SendAsync("ConfessorWentAfk", new
                {
                    confessionId,
                    nickname = afkConfessor?.Nickname ?? "This confessor"
                });
                await hub.Clients.Group(room.Code).SendAsync("ConfessionRevealChoiceMade", new
                {
                    confessionId,
                    message = "This confessor went AFK, so they'll stay anonymous.",
                    choice = ConfessionRevealChoice.Anonymous.ToString()
                });
            }));
    }

    public async Task SetConfessionRevealChoice(string code, Guid confessionId, string choice)
    {
        if (!ConnectionMap.TryGetValue(Context.ConnectionId, out var info)) return;

        var confession = await _db.Confessions.FindAsync(confessionId);
        if (confession == null || confession.PlayerId != info.PlayerId) return; // only the confessor decides
        if (confession.RevealChoice != ConfessionRevealChoice.Pending) return; // AFK timeout already resolved it

        _timers.StopCountdown(confessionId);

        confession.RevealChoice = Enum.Parse<ConfessionRevealChoice>(choice);
        await _db.SaveChangesAsync();

        var room = await _db.Rooms.FindAsync(confession.RoomId);
        if (room == null) return;

        var confessor = await _db.Players.FindAsync(confession.PlayerId);
        var message = confession.RevealChoice == ConfessionRevealChoice.Revealed
            ? $"This confession was submitted by {confessor?.Nickname}."
            : "This confessor has decided to remain anonymous.";

        await Clients.Group(room.Code).SendAsync("ConfessionRevealChoiceMade", new
        {
            confessionId,
            message,
            choice = confession.RevealChoice.ToString()
        });
    }

    public async Task NextConfession(string code, int currentIndex)
    {
        var room = await _db.Rooms.FirstOrDefaultAsync(r => r.Code == code.ToUpper());
        if (room == null || !IsHost(room)) return;
        await ShowNextConfession(room.Id, currentIndex + 1);
    }

    // ---------------------------------------------------------------------
    // Shared: advancing rounds, ending the game
    // ---------------------------------------------------------------------

    public async Task NextRound(string code)
    {
        var room = await _db.Rooms.Include(r => r.Players).FirstOrDefaultAsync(r => r.Code == code.ToUpper());
        if (room == null || !IsHost(room)) return;

        if (room.Mode == RoomMode.WhoPickedIt)
        {
            await DrawNextPooledSong(room.Id);
            return;
        }

        if (room.CurrentRound >= room.NumberOfRounds)
        {
            room.Status = RoomStatus.Ended;
            await _db.SaveChangesAsync();
            await Clients.Group(room.Code).SendAsync("GameEnded", await GetScoreboard(room.Id));
            return;
        }

        var players = room.Players.Where(p => p.IsConnected).OrderBy(p => p.JoinedAt).ToList();
        if (players.Count == 0) return; // nobody connected — nothing to advance to

        var lastRound = await _db.Rounds.Where(r => r.RoomId == room.Id)
            .OrderByDescending(r => r.RoundNumber).FirstOrDefaultAsync();
        var lastPickerIndex = lastRound?.PickerPlayerId != null
            ? players.FindIndex(p => p.Id == lastRound.PickerPlayerId)
            : -1;
        var nextPicker = players[(lastPickerIndex + 1) % players.Count];

        room.CurrentPickerPlayerId = nextPicker.Id;
        await _db.SaveChangesAsync();

        await Clients.Group(room.Code).SendAsync("AwaitingPick", nextPicker.Id);
        StartPickTimer(room.Id, room.Code, nextPicker.Id);
    }

    public async Task EndGame(string code)
    {
        var room = await _db.Rooms.FirstOrDefaultAsync(r => r.Code == code.ToUpper());
        if (room == null || !IsHost(room)) return;

        room.Status = RoomStatus.Ended;
        await _db.SaveChangesAsync();
        await Clients.Group(room.Code).SendAsync("GameEnded", await GetScoreboard(room.Id));
    }

    // Resets the room back to the lobby with the same players, same settings,
    // scores back to zero — used by "Play Again".
    public async Task PlayAgain(string code)
    {
        var room = await _db.Rooms.Include(r => r.Players).FirstOrDefaultAsync(r => r.Code == code.ToUpper());
        if (room == null || !IsHost(room)) return;

        await ResetRoomForReplay(room.Id);
        room.Status = RoomStatus.Lobby;
        await _db.SaveChangesAsync();

        var players = await _db.Players.Where(p => p.RoomId == room.Id).ToListAsync();
        await Clients.Group(room.Code).SendAsync("GameReset",
            players.Select(p => ToPlayerDto(p, p.Id.ToString() == room.HostSessionId)).ToList());
    }

    // Same reset, but skips the lobby and jumps straight back into a fresh
    // round of the same mode — used by Musical Confessions' "Next round".
    public async Task RestartGame(string code)
    {
        var room = await _db.Rooms.Include(r => r.Players).FirstOrDefaultAsync(r => r.Code == code.ToUpper());
        if (room == null || !IsHost(room)) return;

        await ResetRoomForReplay(room.Id);
        room.Status = RoomStatus.InProgress;
        await _db.SaveChangesAsync();
        await BeginRound(room);
    }

    private async Task ResetRoomForReplay(Guid roomId)
    {
        var roundIds = await _db.Rounds.Where(r => r.RoomId == roomId).Select(r => r.Id).ToListAsync();
        foreach (var id in roundIds) _timers.StopTimer(id);

        // Submissions/Votes aren't cascade-deleted with their Room (only Rounds are),
        // so they need to be cleared out by hand before the Rounds themselves go.
        var submissions = await _db.Submissions.Where(s => roundIds.Contains(s.RoundId)).ToListAsync();
        var votes = await _db.Votes.Where(v => roundIds.Contains(v.RoundId)).ToListAsync();
        var chatMessages = await _db.ChatMessages.Where(c => c.RoomId == roomId).ToListAsync();
        var confessions = await _db.Confessions.Where(c => c.RoomId == roomId).ToListAsync();
        var pooledSongs = await _db.PooledSongs.Where(p => p.RoomId == roomId).ToListAsync();
        var rounds = await _db.Rounds.Where(r => r.RoomId == roomId).ToListAsync();

        _db.Submissions.RemoveRange(submissions);
        _db.Votes.RemoveRange(votes);
        _db.ChatMessages.RemoveRange(chatMessages);
        _db.Confessions.RemoveRange(confessions);
        _db.PooledSongs.RemoveRange(pooledSongs);
        _db.Rounds.RemoveRange(rounds);

        var players = await _db.Players.Where(p => p.RoomId == roomId).ToListAsync();
        foreach (var p in players) p.Score = 0;

        var room = await _db.Rooms.FindAsync(roomId);
        if (room != null) room.CurrentRound = 0;

        await _db.SaveChangesAsync();
    }

    // ---------------------------------------------------------------------
    // Jam Session — friends-only live listening room
    // ---------------------------------------------------------------------

    // Anyone connected can add — this is a shared queue, not a host-curated one.
    public async Task AddToQueue(string code, string videoId, string title, string channelTitle, string thumbnailUrl)
    {
        var room = await _db.Rooms.FirstOrDefaultAsync(r => r.Code == code.ToUpper() && r.Mode == RoomMode.JamSession);
        if (room == null) return;
        if (!ConnectionMap.TryGetValue(Context.ConnectionId, out var info)) return;
        var player = await _db.Players.FindAsync(info.PlayerId);
        if (player == null) return;

        var maxOrder = await _db.QueueItems.Where(q => q.RoomId == room.Id)
            .Select(q => (int?)q.SortOrder).MaxAsync() ?? -1;

        var item = new QueueItem
        {
            RoomId = room.Id,
            VideoId = videoId,
            Title = _filter.Sanitize(title),
            ChannelTitle = channelTitle,
            ThumbnailUrl = thumbnailUrl,
            AddedByPlayerId = player.Id,
            AddedByNickname = player.Nickname,
            SortOrder = maxOrder + 1
        };
        _db.QueueItems.Add(item);
        room.LastActivityAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        await Clients.Group(room.Code).SendAsync("QueueUpdated", await BuildJamSessionState(room.Id));

        // Nothing currently playing (fresh room, or queue just ran dry) — start
        // the very first add immediately rather than leaving it sitting queued
        // with nobody realizing they need to hit play.
        if (room.CurrentQueueItemId == null)
        {
            await AdvanceToNext(room, autoplay: true);
        }
    }

    // The person who added a track, or the host, can pull it back out.
    public async Task RemoveFromQueue(string code, Guid queueItemId)
    {
        var room = await _db.Rooms.FirstOrDefaultAsync(r => r.Code == code.ToUpper() && r.Mode == RoomMode.JamSession);
        if (room == null) return;
        if (!ConnectionMap.TryGetValue(Context.ConnectionId, out var info)) return;

        var item = await _db.QueueItems.FindAsync(queueItemId);
        if (item == null || item.RoomId != room.Id) return;
        if (item.AddedByPlayerId != info.PlayerId && !IsHost(room)) return;

        var wasCurrent = room.CurrentQueueItemId == item.Id;
        _db.QueueItems.Remove(item);
        await _db.SaveChangesAsync();
        SkipVotes.TryRemove(item.Id, out _);

        if (wasCurrent)
        {
            await AdvanceToNext(room, autoplay: room.IsPlaying);
        }
        else
        {
            await Clients.Group(room.Code).SendAsync("QueueUpdated", await BuildJamSessionState(room.Id));
        }
    }

    // Host has direct Play/Pause/Skip; everyone else votes. Threshold is a
    // simple majority of connected non-host players — unanimous would let a
    // single AFK/idle listener block a skip forever.
    public async Task VoteSkip(string code, Guid queueItemId)
    {
        var room = await _db.Rooms.FirstOrDefaultAsync(r => r.Code == code.ToUpper() && r.Mode == RoomMode.JamSession);
        if (room == null) return;
        if (!ConnectionMap.TryGetValue(Context.ConnectionId, out var info)) return;
        if (IsHost(room)) return; // host already has a direct skip button
        if (room.CurrentQueueItemId != queueItemId) return; // stale click from a track that's already moved on

        var votes = SkipVotes.GetOrAdd(queueItemId, _ => new HashSet<Guid>());
        lock (votes)
        {
            votes.Add(info.PlayerId);
        }

        var nonHostConnected = await _db.Players
            .Where(p => p.RoomId == room.Id && p.IsConnected && p.Id.ToString() != room.HostSessionId)
            .CountAsync();
        if (nonHostConnected == 0) return;

        var threshold = (nonHostConnected / 2) + 1;
        int voteCount;
        lock (votes)
        {
            voteCount = votes.Count;
        }

        await Clients.Group(room.Code).SendAsync("SkipVoteUpdated", queueItemId, voteCount, threshold);

        if (voteCount >= threshold)
        {
            SkipVotes.TryRemove(queueItemId, out _);
            await AdvanceToNext(room, autoplay: true);
        }
    }

    // Host-only: move an "up next" item earlier or later in the queue by
    // swapping SortOrder with its neighbor. Only operates over not-yet-played
    // items (the currently-playing item isn't part of this ordering).
    public async Task MoveQueueItem(string code, Guid queueItemId, bool moveUp)
    {
        var room = await _db.Rooms.FirstOrDefaultAsync(r => r.Code == code.ToUpper() && r.Mode == RoomMode.JamSession);
        if (room == null || !IsHost(room)) return;

        var upNext = await _db.QueueItems
            .Where(q => q.RoomId == room.Id && !q.IsPlayed && (room.CurrentQueueItemId == null || q.Id != room.CurrentQueueItemId))
            .OrderBy(q => q.SortOrder)
            .ToListAsync();

        var index = upNext.FindIndex(q => q.Id == queueItemId);
        if (index == -1) return;

        var swapIndex = moveUp ? index - 1 : index + 1;
        if (swapIndex < 0 || swapIndex >= upNext.Count) return;

        var a = upNext[index];
        var b = upNext[swapIndex];
        (a.SortOrder, b.SortOrder) = (b.SortOrder, a.SortOrder);

        await _db.SaveChangesAsync();
        await Clients.Group(room.Code).SendAsync("QueueUpdated", await BuildJamSessionState(room.Id));
    }

    public async Task PlayPause(string code, bool isPlaying, double positionSeconds)
    {
        var room = await _db.Rooms.FirstOrDefaultAsync(r => r.Code == code.ToUpper() && r.Mode == RoomMode.JamSession);
        if (room == null || !IsHost(room)) return;

        room.IsPlaying = isPlaying;
        room.PlaybackPositionSeconds = positionSeconds;
        room.PlaybackUpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        await Clients.Group(room.Code).SendAsync("PlaybackStateChanged", BuildPlaybackState(room));
    }

    public async Task SeekPlayback(string code, double positionSeconds)
    {
        var room = await _db.Rooms.FirstOrDefaultAsync(r => r.Code == code.ToUpper() && r.Mode == RoomMode.JamSession);
        if (room == null || !IsHost(room)) return;

        room.PlaybackPositionSeconds = positionSeconds;
        room.PlaybackUpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        await Clients.Group(room.Code).SendAsync("PlaybackStateChanged", BuildPlaybackState(room));
    }

    // Called explicitly by the host (skip button) or automatically by the
    // host's own client when its player reports the track actually ended —
    // either way it only ever runs on the host's say-so, so there's one
    // source of truth instead of every client racing to advance the queue.
    public async Task SkipNext(string code)
    {
        var room = await _db.Rooms.FirstOrDefaultAsync(r => r.Code == code.ToUpper() && r.Mode == RoomMode.JamSession);
        if (room == null || !IsHost(room)) return;

        await AdvanceToNext(room, autoplay: true);
    }

    private async Task AdvanceToNext(Room room, bool autoplay)
    {
        if (room.CurrentQueueItemId != null)
        {
            var current = await _db.QueueItems.FindAsync(room.CurrentQueueItemId.Value);
            if (current != null) current.IsPlayed = true;
            SkipVotes.TryRemove(room.CurrentQueueItemId.Value, out _);
        }

        var next = await _db.QueueItems
            .Where(q => q.RoomId == room.Id && !q.IsPlayed)
            .OrderBy(q => q.SortOrder)
            .FirstOrDefaultAsync();

        room.CurrentQueueItemId = next?.Id;
        room.PlaybackPositionSeconds = 0;
        room.IsPlaying = next != null && autoplay;
        room.PlaybackUpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        await Clients.Group(room.Code).SendAsync("QueueUpdated", await BuildJamSessionState(room.Id));
    }

    private object BuildPlaybackState(Room room) => new
    {
        currentQueueItemId = room.CurrentQueueItemId,
        positionSeconds = room.PlaybackPositionSeconds,
        isPlaying = room.IsPlaying,
        updatedAt = room.PlaybackUpdatedAt
    };

    private async Task<object> BuildJamSessionState(Guid roomId)
    {
        var room = await _db.Rooms.FindAsync(roomId);
        var currentId = room?.CurrentQueueItemId;

        // "Up Next" excludes the currently-playing item — it stays IsPlayed=false
        // until the queue advances past it, so without this it would show up in
        // both the player header and the queue list at once.
        var queue = await _db.QueueItems
            .Where(q => q.RoomId == roomId && !q.IsPlayed && (currentId == null || q.Id != currentId))
            .OrderBy(q => q.SortOrder)
            .Select(q => new
            {
                id = q.Id,
                videoId = q.VideoId,
                title = q.Title,
                channelTitle = q.ChannelTitle,
                thumbnailUrl = q.ThumbnailUrl,
                addedByPlayerId = q.AddedByPlayerId,
                addedByNickname = q.AddedByNickname
            })
            .ToListAsync();

        QueueItem? current = room?.CurrentQueueItemId != null
            ? await _db.QueueItems.FindAsync(room.CurrentQueueItemId.Value)
            : null;

        int skipVoteCount = 0;
        int skipVoteThreshold = 0;
        if (current != null && room != null)
        {
            if (SkipVotes.TryGetValue(current.Id, out var votes))
            {
                lock (votes) { skipVoteCount = votes.Count; }
            }
            var nonHostConnected = await _db.Players
                .Where(p => p.RoomId == room.Id && p.IsConnected && p.Id.ToString() != room.HostSessionId)
                .CountAsync();
            skipVoteThreshold = (nonHostConnected / 2) + 1;
        }

        return new
        {
            queue,
            current = current == null ? null : new
            {
                id = current.Id,
                videoId = current.VideoId,
                title = current.Title,
                channelTitle = current.ChannelTitle,
                thumbnailUrl = current.ThumbnailUrl,
                addedByNickname = current.AddedByNickname,
                skipVoteCount,
                skipVoteThreshold
            },
            playback = room == null ? null : BuildPlaybackState(room)
        };
    }

    // ---------------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------------

    private async Task<string> GenerateUniqueCode()
    {
        string code;
        do
        {
            code = RoomCodeGenerator.Generate();
        } while (await _db.Rooms.AnyAsync(r => r.Code == code));
        return code;
    }

    private async Task<object> GetScoreboard(Guid roomId) => await GetScoreboardWith(_db, roomId);

    private static async Task<object> GetScoreboardWith(AppDbContext db, Guid roomId)
    {
        var room = await db.Rooms.FindAsync(roomId);
        var players = await db.Players.Where(p => p.RoomId == roomId).OrderByDescending(p => p.Score).ToListAsync();
        return players.Select(p => new
        {
            id = p.Id,
            nickname = p.Nickname,
            score = p.Score,
            isHost = room != null && p.Id.ToString() == room.HostSessionId
        }).ToList();
    }

    private static object ToRoomDto(Room r) => new
    {
        id = r.Id,
        code = r.Code,
        mode = r.Mode.ToString(),
        isPublic = r.IsPublic,
        maxPlayers = r.MaxPlayers,
        numberOfRounds = r.NumberOfRounds,
        timerSecondsPerRound = r.TimerSecondsPerRound,
        languageTag = r.LanguageTag,
        status = r.Status.ToString(),
        currentRound = r.CurrentRound,
        hostPlayerId = r.HostSessionId
    };

    private static object ToPlayerDto(Player p, bool isHost) => new
    {
        id = p.Id,
        nickname = p.Nickname,
        score = p.Score,
        sessionToken = p.SessionToken,
        isHost,
        isConnected = p.IsConnected
    };
}
