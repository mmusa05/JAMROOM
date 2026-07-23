namespace Jamroom.Api.Dtos;

public class TrackDto
{
    public string TrackId { get; set; } = "";
    public string Title { get; set; } = "";
    public string Artist { get; set; } = "";
    public string AlbumArtUrl { get; set; } = "";

    // Used specifically by Guess the Album — the album this track belongs to.
    public string AlbumTitle { get; set; } = "";

    public string PreviewUrl { get; set; } = "";
}
