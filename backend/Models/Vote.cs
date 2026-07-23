namespace Jamroom.Api.Models;

// Used for Who Picked It's grid-based voting.
public class Vote
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid RoundId { get; set; }
    public Guid VoterId { get; set; }
    public Guid VotedForPlayerId { get; set; }
}
