using System.Net.Http.Json;
using System.Text.Json.Serialization;
using Jamroom.Api.Dtos;

namespace Jamroom.Api.Services;

// Proxies song search to the YouTube Data API v3, server-side only (keeps the
// API key off the client). This is the ONLY quota-costing part of Jam
// Session — actually playing a video via the IFrame Player API on the
// frontend costs no quota at all, so search is deliberately the one place
// results get cached (see SearchAsync) to stretch the free 10,000
// units/day (a search.list call costs 100 units — roughly 100 searches/day,
// shared across every room).
public class YouTubeService
{
    private readonly HttpClient _http;
    private readonly string? _apiKey;

    // In-memory cache: same query -> same results, no repeat quota cost for
    // the lifetime of the process. Deliberately simple (no expiry) since
    // song search results for a given text query are effectively static.
    private static readonly Dictionary<string, List<YouTubeVideoDto>> _cache = new();
    private static readonly SemaphoreSlim _cacheLock = new(1, 1);

    public YouTubeService(HttpClient http, IConfiguration config)
    {
        _http = http;
        _http.BaseAddress = new Uri("https://www.googleapis.com/youtube/v3/");
        _apiKey = config["YouTube:ApiKey"];
    }

    public bool IsConfigured => !string.IsNullOrWhiteSpace(_apiKey);

    public async Task<List<YouTubeVideoDto>> SearchAsync(string query, int limit = 12)
    {
        if (string.IsNullOrWhiteSpace(query) || !IsConfigured) return new List<YouTubeVideoDto>();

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

        // videoCategoryId=10 -> Music. videoEmbeddable=true filters out results
        // that would fail to actually play in the room (label/uploader disabled
        // embedding) — better to never show them than to let someone queue a
        // video that dies on click. Appending "official audio" biases toward
        // real releases over covers/reactions/lyric-video reuploads; it's a
        // bias, not a guarantee — YouTube has no strict "official only" filter.
        var searchTerm = Uri.EscapeDataString($"{query} official audio");
        var url = $"search?part=snippet&type=video&videoCategoryId=10&videoEmbeddable=true" +
                  $"&maxResults={limit}&q={searchTerm}&key={_apiKey}";

        var response = await _http.GetFromJsonAsync<YouTubeSearchResponse>(url);
        var results = (response?.items ?? new List<YouTubeSearchItem>())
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

        await _cacheLock.WaitAsync();
        try
        {
            _cache[cacheKey] = results;
        }
        finally
        {
            _cacheLock.Release();
        }

        return results;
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
