using System.Data.Common;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using TaskManager.Infrastructure.Persistence;

namespace TaskManager.Tests.TestSupport;

// A real relational database, held in memory by SQLite, so query filters, keys and
// delete behaviour act the way they do on SQL Server. The connection has to stay
// open for the lifetime of the test: when the last connection closes, SQLite throws
// the database away. Each instance of this class is one isolated database.
public sealed class SqliteTestDatabase : IDisposable
{
    private readonly DbConnection _connection;

    public SqliteTestDatabase()
    {
        _connection = new SqliteConnection("DataSource=:memory:");
        _connection.Open();

        using var context = CreateContext();
        context.Database.EnsureCreated();
    }

    public AppDbContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlite(_connection)
            .EnableSensitiveDataLogging()
            .Options;

        return new AppDbContext(options);
    }

    public void Dispose() => _connection.Dispose();
}
