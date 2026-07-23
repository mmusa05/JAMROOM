namespace Jamroom.Api.Models;

public class Player
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid RoomId { get; set; }
    public string Nickname { get; set; } = "";

    // Current SignalR connection id, if connected right now.
    public string? ConnectionId { get; set; }

    // Persisted client-side (localStorage) so a refreshed tab can rejoin as the same player.
    public string SessionToken { get; set; } = Guid.NewGuid().ToString("N");

    public int Score { get; set; } = 0;
    public DateTime JoinedAt { get; set; } = DateTime.UtcNow;
    public bool IsConnected { get; set; } = true;
}
