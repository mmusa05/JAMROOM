using Microsoft.EntityFrameworkCore;
using Jamroom.Api.Models;

namespace Jamroom.Api.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<Room> Rooms => Set<Room>();
    public DbSet<Player> Players => Set<Player>();
    public DbSet<Round> Rounds => Set<Round>();
    public DbSet<PooledSong> PooledSongs => Set<PooledSong>();
    public DbSet<ChatMessage> ChatMessages => Set<ChatMessage>();
    public DbSet<Submission> Submissions => Set<Submission>();
    public DbSet<Vote> Votes => Set<Vote>();
    public DbSet<Confession> Confessions => Set<Confession>();
    public DbSet<QueueItem> QueueItems => Set<QueueItem>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Room>().HasIndex(r => r.Code).IsUnique();

        // Store enums as strings so the .db file is human-readable if you open it
        // in a SQLite browser during development.
        modelBuilder.Entity<Room>().Property(r => r.Mode).HasConversion<string>();
        modelBuilder.Entity<Room>().Property(r => r.Status).HasConversion<string>();
        modelBuilder.Entity<Round>().Property(r => r.Status).HasConversion<string>();
        modelBuilder.Entity<ChatMessage>().Property(c => c.Type).HasConversion<string>();
        modelBuilder.Entity<Confession>().Property(c => c.RevealChoice).HasConversion<string>();
    }
}
