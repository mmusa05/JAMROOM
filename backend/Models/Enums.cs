namespace Jamroom.Api.Models;

public enum RoomMode
{
    GuessTheSong,
    MusicalConfessions,
    WhoPickedIt,
    GuessTheAlbum,
    JamSession
}

public enum RoomStatus
{
    Lobby,
    InProgress,
    Ended
}

public enum RoundStatus
{
    Picking,
    Playing,
    Voting,
    Revealing,
    Complete
}

public enum ChatMessageType
{
    Chat,
    Hint,
    Guess
}

public enum ConfessionRevealChoice
{
    Pending,
    Revealed,
    Anonymous
}
