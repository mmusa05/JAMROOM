namespace Jamroom.Api.Models;

public class Room
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Code { get; set; } = "";
    public RoomMode Mode { get; set; }
    public bool IsPublic { get; set; }
    public int MaxPlayers { get; set; } = 10;
    public int NumberOfRounds { get; set; } = 5;
    public int TimerSecondsPerRound { get; set; } = 30;

    // Display-only label so players (especially strangers in public rooms) know what
    // language to expect for music, guesses, and confessions. Never enforced/restricted.
    public string LanguageTag { get; set; } = "English";

    public RoomStatus Status { get; set; } = RoomStatus.Lobby;

    // The current host's Player.Id as a string. Mutable — updates on host migration.
    public string? HostSessionId { get; set; }

    public int CurrentRound { get; set; } = 0;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime LastActivityAt { get; set; } = DateTime.UtcNow;

    // Guess the Song / Guess the Album: who's currently expected to pick, while
    // no Round exists yet for them to have picked into. Cleared once PickSong
    // succeeds. This only exists so a client that mounts after AwaitingPick was
    // broadcast (or reconnects mid-pick) can still learn who the picker is,
    // instead of that one-shot broadcast being the only source of truth.
    public Guid? CurrentPickerPlayerId { get; set; }

    // Musical Confessions: index (into RevealOrder) of the confession currently
    // being shown, so a client that mounts after ConfessionShown was already
    // broadcast can still learn what's on screen right now.
    public int? CurrentConfessionIndex { get; set; }

    public List<Player> Players { get; set; } = new();
    public List<Round> Rounds { get; set; } = new();
    public List<PooledSong> PooledSongs { get; set; } = new();
    public List<Confession> Confessions { get; set; } = new();
    public List<ChatMessage> ChatMessages { get; set; } = new();
    public List<QueueItem> QueueItems { get; set; } = new();

    // --- Jam Session playback state (only meaningful when Mode == JamSession) ---
    // Position is stored as "position at PlaybackUpdatedAt", not live-ticking —
    // clients compute the current position themselves (position + elapsed since
    // PlaybackUpdatedAt if IsPlaying), the same shared-clock pattern used for
    // round timers elsewhere in this app.
    public Guid? CurrentQueueItemId { get; set; }
    public double PlaybackPositionSeconds { get; set; } = 0;
    public bool IsPlaying { get; set; } = false;
    public DateTime PlaybackUpdatedAt { get; set; } = DateTime.UtcNow;
}
