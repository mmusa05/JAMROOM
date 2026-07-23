using Microsoft.AspNetCore.Mvc;
using Jamroom.Api.Services;

namespace Jamroom.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class SearchController : ControllerBase
{
    private readonly DeezerService _deezer;

    public SearchController(DeezerService deezer)
    {
        _deezer = deezer;
    }

    [HttpGet]
    public async Task<IActionResult> Search([FromQuery] string q)
    {
        var results = await _deezer.SearchAsync(q);
        return Ok(results);
    }
}
