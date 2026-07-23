using System.Collections.Concurrent;
using Microsoft.AspNetCore.SignalR;
using Jamroom.Api.Hubs;

namespace Jamroom.Api.Services;

// Drives per-round countdowns server-side (so every client sees the same state),
// broadcasting a tick once a second with the remaining time and, for the blur-reveal
// modes, how blurred the album art should currently be (100 = fully blurred, 0 = clear).
public class RoomTimerService
{
    private readonly ConcurrentDictionary<Guid, CancellationTokenSource> _timers = new();
    private readonly IHubContext<GameHub> _hub;

    public RoomTimerService(IHubContext<GameHub> hub)
    {
        _hub = hub;
    }

    public void StartRoundTimer(string roomCode, Guid roundId, int totalSeconds, Func<Task> onExpire, int? blurClearSeconds = null)
    {
        StopTimer(roundId);
        var cts = new CancellationTokenSource();
        _timers[roundId] = cts;
        var blurWindow = blurClearSeconds ?? totalSeconds;

        _ = Task.Run(async () =>
        {
            try
            {
                var remaining = totalSeconds;
                while (remaining >= 0 && !cts.IsCancellationRequested)
                {
                    var elapsed = totalSeconds - remaining;
                    var blurPercent = blurWindow > 0
                        ? Math.Clamp(100 - (int)(elapsed / (double)blurWindow * 100), 0, 100)
                        : 0;

                    await _hub.Clients.Group(roomCode).SendAsync("RoundTimerTick", new
                    {
                        roundId,
                        remainingSeconds = remaining,
                        blurPercent
                    }, cts.Token);

                    if (remaining == 0) break;
                    await Task.Delay(1000, cts.Token);
                    remaining--;
                }

                if (!cts.IsCancellationRequested)
                {
                    await onExpire();
                }
            }
            catch (TaskCanceledException)
            {
                // Timer was stopped early — e.g. everyone has already voted or guessed.
            }
            finally
            {
                _timers.TryRemove(roundId, out _);
            }
        });
    }

    public void StopTimer(Guid roundId)
    {
        if (_timers.TryRemove(roundId, out var cts))
        {
            cts.Cancel();
        }
    }

    // A leaner countdown for contexts that aren't a scored round with blur reveal —
    // picker turns, AFK windows, vote windows. Same shape, no blur math, caller
    // decides what each tick/expiry broadcasts.
    private readonly ConcurrentDictionary<Guid, CancellationTokenSource> _countdowns = new();

    public void StartCountdown(Guid key, int totalSeconds, Func<int, Task> onTick, Func<Task> onExpire)
    {
        StopCountdown(key);
        var cts = new CancellationTokenSource();
        _countdowns[key] = cts;

        _ = Task.Run(async () =>
        {
            try
            {
                var remaining = totalSeconds;
                while (remaining >= 0 && !cts.IsCancellationRequested)
                {
                    await onTick(remaining);
                    if (remaining == 0) break;
                    await Task.Delay(1000, cts.Token);
                    remaining--;
                }

                if (!cts.IsCancellationRequested)
                {
                    await onExpire();
                }
            }
            catch (TaskCanceledException)
            {
                // Stopped early — e.g. the picker chose in time, or everyone voted.
            }
            finally
            {
                // Only remove OUR entry — if a cascade (e.g. SkipPickerTurn)
                // already started a newer countdown under this same key before
                // this task got here, blindly removing-by-key would delete that
                // newer one instead, leaving it running but untracked: nothing
                // could ever StopCountdown it again, so it would fire its own
                // expiry regardless of what actually happened in the meantime.
                ((ICollection<KeyValuePair<Guid, CancellationTokenSource>>)_countdowns)
                    .Remove(new KeyValuePair<Guid, CancellationTokenSource>(key, cts));
            }
        });
    }

    public void StopCountdown(Guid key)
    {
        if (_countdowns.TryRemove(key, out var cts))
        {
            cts.Cancel();
        }
    }
}
