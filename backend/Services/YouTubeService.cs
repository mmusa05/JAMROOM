using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Jamroom.Api.Dtos;

namespace Jamroom.Api.Services;

// Proxies song search to YouTube server-side.
// Uses keyless YouTube web search by default (no API key or 100-call/day quota),
// and falls back to YouTube Data API v3 with automatic key rotation if any
// YouTube:ApiKeys / YouTube:ApiKey values are configured.
public class YouTubeService
{
    private const int DefaultMaxCallsPerKey = 100;
    private const string YouTubeWebSearchBaseUrl = "https://www.youtube.com/results";
    private const string YouTubeApiSearchBaseUrl = "https://www.googleapis.com/youtube/v3/search";

    private readonly HttpClient _http;
    private readonly ILogger<YouTubeService> _logger;
    private readonly List<string> _apiKeys;
    private readonly int _maxCallsPerKey;

    // In-memory cache: same query -> same results, no repeat requests for
    // the lifetime of the process. Deliberately simple (no expiry) since
    // song search results for a given text query are effectively static.
    private static readonly Dictionary<string, List<YouTubeVideoDto>> _cache = new();
    private static readonly SemaphoreSlim _cacheLock = new(1, 1);

    // Shared across transient YouTubeService instances: tracks per-key call counts
    // and cooldown/exhaustion windows until the next YouTube daily quota reset.
    private static readonly object _keyStateLock = new();
    private static readonly Dictionary<string, KeyUsageState> _keyStates = new(StringComparer.Ordinal);
    private static int _activeKeyIndex;

    public YouTubeService(HttpClient http, IConfiguration config, ILogger<YouTubeService> logger)
    {
        _http = http;
        _logger = logger;
        _apiKeys = LoadApiKeys(config);
        _maxCallsPerKey = Math.Max(1, config.GetValue<int?>("YouTube:MaxCallsPerKey") ?? DefaultMaxCallsPerKey);
    }

    public bool IsConfigured => true;

    public async Task<List<YouTubeVideoDto>> SearchAsync(string query, int limit = 12)
    {
        if (string.IsNullOrWhiteSpace(query)) return new List<YouTubeVideoDto>();

        var cacheKey = query.Trim().ToLowerInvariant();
        await _cacheLock.WaitAsync();
        try
        {
            if (_cache.TryGetValue(cacheKey, out var cached)) return cached;
        }
        finally
        {
            _cacheLock.Release();
        }

        var results = await SearchKeylessAsync(query.Trim(), limit);

        if (results.Count == 0 && _apiKeys.Count > 0)
        {
            results = await SearchWithApiKeysAsync(query.Trim(), limit);
        }

        if (results.Count > 0)
        {
            await _cacheLock.WaitAsync();
            try
            {
                _cache[cacheKey] = results;
            }
            finally
            {
                _cacheLock.Release();
            }
        }

        return results;
    }

    private async Task<List<YouTubeVideoDto>> SearchKeylessAsync(string query, int limit)
    {
        try
        {
            var url = $"{YouTubeWebSearchBaseUrl}?search_query={Uri.EscapeDataString(query)}";
            using var request = new HttpRequestMessage(HttpMethod.Get, url);
            request.Headers.TryAddWithoutValidation(
                "User-Agent",
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36");
            request.Headers.TryAddWithoutValidation("Accept-Language", "en-US,en;q=0.9");

            using var response = await _http.SendAsync(request);
            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning("Keyless YouTube search returned HTTP {StatusCode}.", (int)response.StatusCode);
                return new List<YouTubeVideoDto>();
            }

            var html = await response.Content.ReadAsStringAsync();
            var json = ExtractYtInitialDataJson(html);
            if (json is null)
            {
                _logger.LogWarning("Could not locate ytInitialData in YouTube search HTML.");
                return new List<YouTubeVideoDto>();
            }

            using var doc = JsonDocument.Parse(json);
            var results = new List<YouTubeVideoDto>();
            var seenIds = new HashSet<string>(StringComparer.Ordinal);
            CollectVideoRenderers(doc.RootElement, limit, seenIds, results);
            return results;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Keyless YouTube search failed.");
            return new List<YouTubeVideoDto>();
        }
    }

    private async Task<List<YouTubeVideoDto>> SearchWithApiKeysAsync(string query, int limit)
    {
        var searchTerm = Uri.EscapeDataString(query);
        var baseUrl = $"{YouTubeApiSearchBaseUrl}?part=snippet&type=video&maxResults={limit}&q={searchTerm}";

        for (var attempt = 0; attempt < _apiKeys.Count; attempt++)
        {
            var selection = AcquireNextAvailableKey();
            if (selection is null)
            {
                _logger.LogWarning("All {KeyCount} configured YouTube API keys have reached their quota/call limit.", _apiKeys.Count);
                return new List<YouTubeVideoDto>();
            }

            var (keyIndex, apiKey) = selection.Value;
            using var httpResponse = await _http.GetAsync($"{baseUrl}&key={Uri.EscapeDataString(apiKey)}");

            if (httpResponse.StatusCode is HttpStatusCode.Forbidden or HttpStatusCode.TooManyRequests)
            {
                MarkKeyExhausted(apiKey);
                _logger.LogWarning(
                    "YouTube API key #{KeyNumber} ({MaskedKey}) returned {StatusCode}; switching to next key.",
                    keyIndex + 1,
                    MaskKey(apiKey),
                    (int)httpResponse.StatusCode);
                continue;
            }

            if (!httpResponse.IsSuccessStatusCode)
            {
                _logger.LogError(
                    "YouTube search failed with HTTP {StatusCode} using key #{KeyNumber} ({MaskedKey}).",
                    (int)httpResponse.StatusCode,
                    keyIndex + 1,
                    MaskKey(apiKey));
                return new List<YouTubeVideoDto>();
            }

            var response = await httpResponse.Content.ReadFromJsonAsync<YouTubeSearchResponse>();
            return (response?.items ?? new List<YouTubeSearchItem>())
                .Where(i => i.id?.videoId != null)
                .Select(i => new YouTubeVideoDto
                {
                    VideoId = i.id!.videoId!,
                    Title = i.snippet?.title ?? "Untitled",
                    ChannelTitle = i.snippet?.channelTitle ?? "Unknown Channel",
                    ThumbnailUrl = i.snippet?.thumbnails?.medium?.url
                        ?? i.snippet?.thumbnails?.@default?.url ?? ""
                })
                .ToList();
        }

        _logger.LogWarning("YouTube search failed after trying all {KeyCount} configured API keys.", _apiKeys.Count);
        return new List<YouTubeVideoDto>();
    }

    private static string? ExtractYtInitialDataJson(string html)
    {
        var markerIndex = html.IndexOf("var ytInitialData =", StringComparison.Ordinal);
        if (markerIndex < 0)
            markerIndex = html.IndexOf("ytInitialData =", StringComparison.Ordinal);
        if (markerIndex < 0)
            return null;

        var start = html.IndexOf('{', markerIndex);
        if (start < 0)
            return null;

        var depth = 0;
        var inString = false;
        var escaped = false;

        for (var i = start; i < html.Length; i++)
        {
            var c = html[i];
            if (inString)
            {
                if (escaped)
                {
                    escaped = false;
                }
                else if (c == '\\')
                {
                    escaped = true;
                }
                else if (c == '"')
                {
                    inString = false;
                }
                continue;
            }

            if (c == '"')
            {
                inString = true;
            }
            else if (c == '{')
            {
                depth++;
            }
            else if (c == '}')
            {
                depth--;
                if (depth == 0)
                    return html.Substring(start, i - start + 1);
            }
        }

        return null;
    }

    private static void CollectVideoRenderers(
        JsonElement element,
        int limit,
        HashSet<string> seenIds,
        List<YouTubeVideoDto> results)
    {
        if (results.Count >= limit) return;

        if (element.ValueKind == JsonValueKind.Object)
        {
            if (element.TryGetProperty("videoRenderer", out var videoRenderer) &&
                videoRenderer.ValueKind == JsonValueKind.Object &&
                videoRenderer.TryGetProperty("videoId", out var idProp))
            {
                var videoId = idProp.GetString();
                if (!string.IsNullOrWhiteSpace(videoId) && seenIds.Add(videoId))
                {
                    results.Add(new YouTubeVideoDto
                    {
                        VideoId = videoId,
                        Title = ReadYouTubeText(videoRenderer, "title") ?? "Untitled",
                        ChannelTitle = ReadYouTubeText(videoRenderer, "ownerText")
                            ?? ReadYouTubeText(videoRenderer, "longBylineText")
                            ?? ReadYouTubeText(videoRenderer, "shortBylineText")
                            ?? "Unknown Channel",
                        ThumbnailUrl = ReadThumbnailUrl(videoRenderer, videoId)
                    });
                    if (results.Count >= limit) return;
                }
            }

            foreach (var prop in element.EnumerateObject())
            {
                CollectVideoRenderers(prop.Value, limit, seenIds, results);
                if (results.Count >= limit) return;
            }
        }
        else if (element.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in element.EnumerateArray())
            {
                CollectVideoRenderers(item, limit, seenIds, results);
                if (results.Count >= limit) return;
            }
        }
    }

    private static string? ReadYouTubeText(JsonElement parent, string propertyName)
    {
        if (!parent.TryGetProperty(propertyName, out var obj) || obj.ValueKind != JsonValueKind.Object)
            return null;

        if (obj.TryGetProperty("simpleText", out var simple) && simple.ValueKind == JsonValueKind.String)
            return simple.GetString();

        if (obj.TryGetProperty("runs", out var runs) && runs.ValueKind == JsonValueKind.Array)
        {
            var parts = new List<string>();
            foreach (var run in runs.EnumerateArray())
            {
                if (run.TryGetProperty("text", out var textProp) && textProp.ValueKind == JsonValueKind.String)
                {
                    var text = textProp.GetString();
                    if (!string.IsNullOrEmpty(text)) parts.Add(text);
                }
            }
            if (parts.Count > 0) return string.Concat(parts);
        }

        return null;
    }

    private static string ReadThumbnailUrl(JsonElement videoRenderer, string videoId)
    {
        if (videoRenderer.TryGetProperty("thumbnail", out var thumbObj) &&
            thumbObj.TryGetProperty("thumbnails", out var thumbs) &&
            thumbs.ValueKind == JsonValueKind.Array)
        {
            string? best = null;
            foreach (var t in thumbs.EnumerateArray())
            {
                if (t.TryGetProperty("url", out var urlProp) && urlProp.ValueKind == JsonValueKind.String)
                {
                    best = urlProp.GetString();
                }
            }
            if (!string.IsNullOrWhiteSpace(best)) return best;
        }

        return $"https://i.ytimg.com/vi/{videoId}/mqdefault.jpg";
    }

    private (int Index, string Key)? AcquireNextAvailableKey()
    {
        var nowUtc = DateTime.UtcNow;

        lock (_keyStateLock)
        {
            if (_apiKeys.Count == 0) return null;

            for (var offset = 0; offset < _apiKeys.Count; offset++)
            {
                var idx = (_activeKeyIndex + offset) % _apiKeys.Count;
                var key = _apiKeys[idx];

                if (!_keyStates.TryGetValue(key, out var state))
                {
                    state = new KeyUsageState { ResetAtUtc = GetNextYouTubeResetUtc(nowUtc) };
                    _keyStates[key] = state;
                }

                if (nowUtc >= state.ResetAtUtc)
                {
                    state.CallsMade = 0;
                    state.ExhaustedUntilUtc = null;
                    state.ResetAtUtc = GetNextYouTubeResetUtc(nowUtc);
                }

                if (state.ExhaustedUntilUtc.HasValue && nowUtc < state.ExhaustedUntilUtc.Value)
                    continue;

                if (state.CallsMade >= _maxCallsPerKey)
                {
                    state.ExhaustedUntilUtc = state.ResetAtUtc;
                    continue;
                }

                state.CallsMade++;
                if (state.CallsMade >= _maxCallsPerKey)
                {
                    state.ExhaustedUntilUtc = state.ResetAtUtc;
                    _activeKeyIndex = (idx + 1) % _apiKeys.Count;
                    _logger.LogInformation(
                        "YouTube API key #{KeyNumber} ({MaskedKey}) reached {MaxCalls} calls; next search will rotate.",
                        idx + 1,
                        MaskKey(key),
                        _maxCallsPerKey);
                }
                else
                {
                    _activeKeyIndex = idx;
                }

                return (idx, key);
            }

            return null;
        }
    }

    private static void MarkKeyExhausted(string apiKey)
    {
        var nowUtc = DateTime.UtcNow;
        lock (_keyStateLock)
        {
            if (!_keyStates.TryGetValue(apiKey, out var state))
            {
                state = new KeyUsageState { ResetAtUtc = GetNextYouTubeResetUtc(nowUtc) };
                _keyStates[apiKey] = state;
            }

            state.ExhaustedUntilUtc = state.ResetAtUtc;
        }
    }

    private static List<string> LoadApiKeys(IConfiguration config)
    {
        var keys = new List<string>();
        var seen = new HashSet<string>(StringComparer.Ordinal);

        void AddRaw(string? raw)
        {
            if (string.IsNullOrWhiteSpace(raw)) return;
            foreach (var part in raw.Split(new[] { ',', ';', '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries))
            {
                var trimmed = part.Trim();
                if (!string.IsNullOrEmpty(trimmed) && seen.Add(trimmed))
                    keys.Add(trimmed);
            }
        }

        // Support YouTube:ApiKeys as an array (appsettings.json) or delimited string (env vars)
        var arrayKeys = config.GetSection("YouTube:ApiKeys").Get<string[]>();
        if (arrayKeys is not null)
        {
            foreach (var k in arrayKeys) AddRaw(k);
        }
        AddRaw(config["YouTube:ApiKeys"]);
        AddRaw(config["YouTube:ApiKey"]);

        return keys;
    }

    private static DateTime GetNextYouTubeResetUtc(DateTime nowUtc)
    {
        try
        {
            var ptZone = TimeZoneInfo.FindSystemTimeZoneById("America/Los_Angeles");
            var nowPt = TimeZoneInfo.ConvertTimeFromUtc(nowUtc, ptZone);
            var nextMidnightPt = nowPt.Date.AddDays(1);
            return TimeZoneInfo.ConvertTimeToUtc(nextMidnightPt, ptZone);
        }
        catch (TimeZoneNotFoundException)
        {
            return nowUtc.Date.AddDays(1);
        }
    }

    private static string MaskKey(string key) =>
        key.Length <= 4 ? "****" : $"...{key[^4..]}";

    private sealed class KeyUsageState
    {
        public int CallsMade { get; set; }
        public DateTime ResetAtUtc { get; set; }
        public DateTime? ExhaustedUntilUtc { get; set; }
    }

    private class YouTubeSearchResponse
    {
        public List<YouTubeSearchItem>? items { get; set; }
    }

    private class YouTubeSearchItem
    {
        public YouTubeSearchId? id { get; set; }
        public YouTubeSearchSnippet? snippet { get; set; }
    }

    private class YouTubeSearchId
    {
        public string? videoId { get; set; }
    }

    private class YouTubeSearchSnippet
    {
        public string? title { get; set; }
        public string? channelTitle { get; set; }
        public YouTubeThumbnails? thumbnails { get; set; }
    }

    private class YouTubeThumbnails
    {
        [JsonPropertyName("default")]
        public YouTubeThumbnail? @default { get; set; }
        public YouTubeThumbnail? medium { get; set; }
    }

    private class YouTubeThumbnail
    {
        public string? url { get; set; }
    }
}
