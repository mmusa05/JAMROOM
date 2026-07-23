namespace Jamroom.Api.Models;

// Who Picked It: every player submits one of these up front. Each round, one is
// drawn at random and marked IsUsed so it isn't replayed.
public class PooledSong
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid RoomId { get; set; }

    // Hidden server-side until the reveal step.
    public Guid SubmittedByPlayerId { get; set; }

    public string TrackId { get; set; } = "";
    public string SongTitle { get; set; } = "";
    public string ArtistName { get; set; } = "";
    public string AlbumArtUrl { get; set; } = "";
    public string PreviewUrl { get; set; } = "";
    public bool IsUsed { get; set; } = false;
}
