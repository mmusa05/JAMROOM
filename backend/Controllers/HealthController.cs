using Microsoft.AspNetCore.Mvc;

namespace Jamroom.Api.Controllers;

// Pinged by a free external uptime monitor (e.g. UptimeRobot) every ~10-14 minutes
// to keep a free-tier host (like Render) from spinning down between sessions.
[ApiController]
[Route("health")]
public class HealthController : ControllerBase
{
    [HttpGet]
    public IActionResult Get() => Ok(new { status = "ok", time = DateTime.UtcNow });
}
