using Microsoft.EntityFrameworkCore;
using Jamroom.Api.Data;

namespace Jamroom.Api.Services;

// Rooms expire and are cleaned up after 24 hours of inactivity.
public class RoomCleanupService : BackgroundService
{
    private readonly IServiceProvider _services;

    public RoomCleanupService(IServiceProvider services)
    {
        _services = services;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            using (var scope = _services.CreateScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                var cutoff = DateTime.UtcNow.AddHours(-24);
                var stale = await db.Rooms.Where(r => r.LastActivityAt < cutoff).ToListAsync(stoppingToken);
                if (stale.Count > 0)
                {
                    db.Rooms.RemoveRange(stale);
                    await db.SaveChangesAsync(stoppingToken);
                }
            }

            try
            {
                await Task.Delay(TimeSpan.FromHours(1), stoppingToken);
            }
            catch (TaskCanceledException)
            {
                // Shutting down — exit the loop.
            }
        }
    }
}
