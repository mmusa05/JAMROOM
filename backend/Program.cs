using Jamroom.Api.Data;
using Jamroom.Api.Hubs;
using Jamroom.Api.Services;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddSignalR(options =>
{
    options.KeepAliveInterval = TimeSpan.FromSeconds(20);
    options.ClientTimeoutInterval = TimeSpan.FromSeconds(60);
});

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlite(builder.Configuration.GetConnectionString("DefaultConnection") ?? "Data Source=jamroom.db"));

builder.Services.AddHttpClient<DeezerService>();
builder.Services.AddHttpClient<YouTubeService>();
builder.Services.AddSingleton<LanguageFilterService>();
builder.Services.AddSingleton<RoomTimerService>();
builder.Services.AddHostedService<RoomCleanupService>();

builder.Services.AddControllers();

// Only needed in local development, where the React dev server (Vite, port 5173)
// runs separately from the API. In production the frontend is served from the
// same origin (wwwroot), so no CORS is needed at all.
builder.Services.AddCors(options =>
{
    options.AddPolicy("DevFrontend", policy =>
        policy.WithOrigins("http://localhost:5173")
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials());
});

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    db.Database.EnsureCreated();
}

if (app.Environment.IsDevelopment())
{
    app.UseCors("DevFrontend");
}

app.UseDefaultFiles();
app.UseStaticFiles();

app.MapControllers();
app.MapHub<GameHub>("/gamehub");
app.MapFallbackToFile("index.html");

app.Run();
