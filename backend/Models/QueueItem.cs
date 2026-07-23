namespace Jamroom.Api.Models;

// One song in a Jam Session's shared queue. YouTube-backed: VideoId is a
// YouTube video id, playable via the IFrame Player API (no quota cost to
// play — only searching costs quota).
public class QueueItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid RoomId { get; set; }

    public string VideoId { get; set; } = "";
    public string Title { get; set; } = "";
    public string ChannelTitle { get; set; } = "";
    public string ThumbnailUrl { get; set; } = "";

    public Guid AddedByPlayerId { get; set; }
    public string AddedByNickname { get; set; } = "";

    // Position in the queue; lower plays first. Gaps are fine (we only sort).
    public int SortOrder { get; set; }

    public bool IsPlayed { get; set; } = false;
    public DateTime AddedAt { get; set; } = DateTime.UtcNow;
}
