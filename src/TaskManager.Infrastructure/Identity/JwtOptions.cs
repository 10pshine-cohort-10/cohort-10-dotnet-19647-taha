using Microsoft.IdentityModel.Tokens;

namespace TaskManager.Infrastructure.Identity;

public sealed class JwtOptions
{
    public const string SectionName = "Jwt";

    public string Issuer { get; set; } = string.Empty;

    public string Audience { get; set; } = string.Empty;

    public string Key { get; set; } = string.Empty;

    public int ExpiryMinutes { get; set; } = 60;

    public SymmetricSecurityKey CreateSigningKey()
    {
        if (string.IsNullOrWhiteSpace(Key))
        {
            throw new InvalidOperationException("JWT signing key is not configured.");
        }

        byte[] keyBytes;
        try
        {
            keyBytes = Convert.FromBase64String(Key);
        }
        catch (FormatException exception)
        {
            throw new InvalidOperationException("JWT signing key must be a base64-encoded value.", exception);
        }

        if (keyBytes.Length < 32)
        {
            throw new InvalidOperationException("JWT signing key must contain at least 32 bytes.");
        }

        return new SymmetricSecurityKey(keyBytes);
    }

    public bool IsValid()
    {
        if (string.IsNullOrWhiteSpace(Issuer) ||
            string.IsNullOrWhiteSpace(Audience) ||
            ExpiryMinutes <= 0)
        {
            return false;
        }

        try
        {
            CreateSigningKey();
            return true;
        }
        catch (InvalidOperationException)
        {
            return false;
        }
    }
}
