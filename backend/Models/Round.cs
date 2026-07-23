namespace Jamroom.Api.Models;

public class Round
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid RoomId { get; set; }
    public int RoundNumber { get; set; }

    public string? TrackId { get; set; }

    // NOTE: for Guess the Album, this field is repurposed to hold the ALBUM title
    // (not a track title) so we don't need a separate column — the mode determines
    // how it's interpreted on both ends.
    public string? SongTitle { get; set; }

    public string? ArtistName { get; set; }
    public string? AlbumArtUrl { get; set; }
    public string? PreviewUrl { get; set; }

    // Guess the Song / Guess the Album: who picked this round's song.
    public Guid? PickerPlayerId { get; set; }

    // Who Picked It: which pooled submission this round drew from.
    public Guid? PooledSongId { get; set; }

    public RoundStatus Status { get; set; } = RoundStatus.Picking;
    public DateTime? StartedAt { get; set; }

    // Tracks whether anyone has already guessed correctly this round,
    // so later correct guesses are worth fewer points.
    public bool AnyoneGuessedCorrectly { get; set; } = false;
}
