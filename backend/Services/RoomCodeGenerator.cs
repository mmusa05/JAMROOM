namespace Jamroom.Api.Services;

public static class RoomCodeGenerator
{
    // No 0/O/1/I — avoids ambiguity when a friend reads the code out loud.
    private const string Chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static readonly Random Rng = new();

    public static string Generate()
    {
        return new string(Enumerable.Range(0, 6).Select(_ => Chars[Rng.Next(Chars.Length)]).ToArray());
    }
}
