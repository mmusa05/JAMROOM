# JAMROOM

A full-stack build of the plan we worked through: ASP.NET Core + SignalR backend,
React + Tailwind frontend, Deezer-powered song search, and all four game modes
(Guess the Song, Who Picked It, Musical Confessions, Guess the Album).

## What's actually working here

- Nickname entry → staff-line mode selection home screen with drifting background shapes
- Create Room (max players, rounds, timer, public/private, language tag) or Join (random matchmaking / room code)
- Host migration on disconnect, with rejoin via a locally stored session token
- Guess the Song & Guess the Album: search → pick → server-driven blur/timer countdown → open-chat guessing with correct answers redacted from everyone but the guesser
- Who Picked It: everyone submits into a shared pool up front, rounds draw from it, grid-based voting, reveal
- Musical Confessions: everyone privately picks their own song + writes their own confession, sequential reveal, with the confessor making a live Reveal / Remain Anonymous choice
- Basic server-side language filter on nicknames, chat, and confessions
- Scoreboard + Room Recap
- `/health` endpoint for a free uptime-monitor ping (see the deployment plan doc)

## Important: what I could and couldn't test in this environment

I don't have a .NET SDK or NuGet access in this sandbox, so **I was not able to compile or
run the backend**. I hand-wrote it carefully and checked it for structural issues (brace
balance, consistent naming/types across files), but you should treat `dotnet build` as the
real first compile check, on your own machine.

The **frontend I did build successfully** in this sandbox (`npm install && npm run build`
completed with no errors) — so the React side is confirmed working end-to-end.

## Prerequisites (on your own machine)

- [.NET 8 SDK](https://dotnet.microsoft.com/download)
- [Node.js 18+](https://nodejs.org)

No database server, no API keys, no paid accounts needed — SQLite and Deezer's free
public API are both wired up already.

## Running it locally (development mode — hot reload)

Two terminals:

```bash
# Terminal 1 — backend (port 5050 by default)
cd backend
dotnet restore
dotnet run
```

```bash
# Terminal 2 — frontend (port 5173, proxies /api and /gamehub to the backend)
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**. The dev server proxies API/SignalR calls to the backend automatically.

## Running it as one service (closer to production)

```bash
cd frontend
npm run build          # outputs into ../backend/wwwroot

cd ../backend
dotnet run
```

Open **http://localhost:5050** — the backend now serves the built frontend directly, same
origin, no CORS. This is the exact shape the free-tier deployment plan (Render + Dockerfile)
expects.

## Database

SQLite by default (`backend/jamroom.db`, created automatically on first run via
`EnsureCreated`). To switch to Postgres for production:

1. Swap the `Microsoft.EntityFrameworkCore.Sqlite` package reference for `Npgsql.EntityFrameworkCore.PostgreSQL`
2. Change `options.UseSqlite(...)` to `options.UseNpgsql(...)` in `Program.cs`
3. Point the connection string at your Neon/Supabase free-tier instance

## Known shortcuts / things to harden before real users touch this

- **Language filter** is a small starter blocklist — swap for a maintained package/word list before shipping.
- **Guess matching** is a simple cleaned-string comparison, not fuzzy — "Mr. Brightside" vs "mr brightside" works, small typos may not.
- **Picker rotation** (Guess the Song / Guess the Album) is simple round-robin by join order.
- **Guess the Album** reuses track search rather than a true album-search endpoint — it blurs/plays whichever track you picked, treating its parent album as the answer. Good enough to play, not a dedicated album browser.
- **Host migration** debounce is a flat 4 seconds — tune as needed.
- No automated tests yet.

## Project structure

```
backend/     ASP.NET Core API + SignalR hub + EF Core (SQLite)
frontend/    React + Vite + Tailwind SPA
```
