namespace Jamroom.Api.Services;

// Basic server-side profanity filter applied to nicknames, chat/hint/guess messages,
// and confession text. This is intentionally simple — swap the blocklist for a
// maintained package/word list before shipping to real users.
public class LanguageFilterService
{
    private static readonly string[] Blocklist =
    {
        "fuck", "shit", "bitch", "asshole", "cunt", "nigger", "nigga",
        "faggot", "retard", "whore", "slut", "rape", "kill yourself", "kys"
    };

    private static readonly Dictionary<char, char> LeetMap = new()
    {
        { '0', 'o' }, { '1', 'i' }, { '3', 'e' }, { '4', 'a' },
        { '5', 's' }, { '7', 't' }, { '@', 'a' }, { '$', 's' }
    };

    public string Sanitize(string input)
    {
        if (string.IsNullOrWhiteSpace(input)) return input;
        return ContainsBannedContent(input) ? Mask(input) : input;
    }

    public bool ContainsBannedContent(string input)
    {
        if (string.IsNullOrWhiteSpace(input)) return false;
        var normalized = Normalize(input);
        return Blocklist.Any(normalized.Contains);
    }

    private static string Normalize(string input)
    {
        var lowered = input.ToLowerInvariant();
        var chars = lowered.Select(c => LeetMap.TryGetValue(c, out var replacement) ? replacement : c);
        return new string(chars.ToArray());
    }

    private static string Mask(string input) => new string('*', Math.Max(input.Length, 4));
}
