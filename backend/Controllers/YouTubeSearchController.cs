using Microsoft.AspNetCore.Mvc;
using Jamroom.Api.Services;

namespace Jamroom.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class YouTubeSearchController : ControllerBase
{
    private readonly YouTubeService _youtube;

    public YouTubeSearchController(YouTubeService youtube)
    {
        _youtube = youtube;
    }

    [HttpGet]
    public async Task<IActionResult> Search([FromQuery] string q)
    {
        if (!_youtube.IsConfigured)
        {
            // 200 with an explicit flag rather than an error status — this is an
            // expected, common state (no API key set up yet), not a server fault.
            return Ok(new { configured = false, results = new object[0] });
        }

        var results = await _youtube.SearchAsync(q);
        return Ok(new { configured = true, results });
    }
}
