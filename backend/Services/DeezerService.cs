using System.Net.Http.Json;
using Jamroom.Api.Dtos;

namespace Jamroom.Api.Services;

// Proxies song search to Deezer's public API (free, no developer account needed).
// Called server-side only — Deezer's API doesn't support CORS for browser calls,
// which is exactly why this proxy exists.
public class DeezerService
{
    private readonly HttpClient _http;

    public DeezerService(HttpClient http)
    {
        _http = http;
        _http.BaseAddress = new Uri("https://api.deezer.com/");
    }

    public async Task<List<TrackDto>> SearchAsync(string query, int limit = 15)
    {
        if (string.IsNullOrWhiteSpace(query)) return new List<TrackDto>();

        var response = await _http.GetFromJsonAsync<DeezerSearchResponse>(
            $"search?q={Uri.EscapeDataString(query)}&limit={limit}");

        if (response?.data == null) return new List<TrackDto>();

        return response.data
            .Where(t => !string.IsNullOrEmpty(t.preview))
            .Select(t => new TrackDto
            {
                TrackId = t.id.ToString(),
                Title = t.title,
                Artist = t.artist?.name ?? "Unknown Artist",
                AlbumArtUrl = t.album?.cover_medium ?? t.album?.cover ?? "",
                AlbumTitle = t.album?.title ?? t.title,
                PreviewUrl = t.preview ?? ""
            })
            .ToList();
    }

    // Shapes matching Deezer's raw JSON response — only what we actually use.
    private class DeezerSearchResponse
    {
        public List<DeezerTrack>? data { get; set; }
    }

    private class DeezerTrack
    {
        public long id { get; set; }
        public string title { get; set; } = "";
        public string? preview { get; set; }
        public DeezerArtist? artist { get; set; }
        public DeezerAlbum? album { get; set; }
    }

    private class DeezerArtist
    {
        public string? name { get; set; }
    }

    private class DeezerAlbum
    {
        public string? title { get; set; }
        public string? cover { get; set; }
        public string? cover_medium { get; set; }
    }
}
