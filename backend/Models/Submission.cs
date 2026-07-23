namespace Jamroom.Api.Models;

// The scoring record behind a Guess-type ChatMessage.
public class Submission
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid RoundId { get; set; }
    public Guid PlayerId { get; set; }
    public string GuessText { get; set; } = "";
    public DateTime SubmittedAt { get; set; } = DateTime.UtcNow;
    public bool IsCorrect { get; set; }
    public int PointsAwarded { get; set; }
}
