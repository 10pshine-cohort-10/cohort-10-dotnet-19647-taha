using TaskManager.Domain.Entities;

namespace TaskManager.Tests.TestSupport;

internal static class TestUsers
{
    public static User Create(string name)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);

        var email = $"{name.ToLowerInvariant()}@example.com";
        return new User
        {
            Id = Guid.NewGuid(),
            UserName = email,
            NormalizedUserName = email.ToUpperInvariant(),
            Email = email,
            NormalizedEmail = email.ToUpperInvariant(),
            FullName = name,
        };
    }
}
