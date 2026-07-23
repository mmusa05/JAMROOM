namespace Jamroom.Api.Models;

// The shared feed used for casual chat, picker hints (Guess the Song), and
// open guessing (Guess the Song / Guess the Album).
public class ChatMessage
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid RoomId { get; set; }
    public Guid? RoundId { get; set; }
    public Guid PlayerId { get; set; }
    public string PlayerNickname { get; set; } = "";
    public string Text { get; set; } = "";
    public DateTime SentAt { get; set; } = DateTime.UtcNow;
    public ChatMessageType Type { get; set; } = ChatMessageType.Chat;

    // True when this was a correct guess and the real text has been hidden
    // from everyone except the guesser, to avoid spoiling the answer.
    public bool IsRedacted { get; set; } = false;
}
