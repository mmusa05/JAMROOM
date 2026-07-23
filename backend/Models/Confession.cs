namespace Jamroom.Api.Models;

// Musical Confessions: each player picks their own song and writes their own
// confession, submitted privately and simultaneously. Song and confession stay
// paired together — that's why this entity carries its own song fields rather
// than referencing a shared Round.
public class Confession
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid RoomId { get; set; }
    public Guid PlayerId { get; set; }

    public string TrackId { get; set; } = "";
    public string SongTitle { get; set; } = "";
    public string ArtistName { get; set; } = "";
    public string AlbumArtUrl { get; set; } = "";
    public string PreviewUrl { get; set; } = "";
    public string Text { get; set; } = "";

    public int RevealOrder { get; set; }

    // Pending until the confessor makes their live Reveal / Remain Anonymous
    // choice at the moment their card comes forward.
    public ConfessionRevealChoice RevealChoice { get; set; } = ConfessionRevealChoice.Pending;
}
