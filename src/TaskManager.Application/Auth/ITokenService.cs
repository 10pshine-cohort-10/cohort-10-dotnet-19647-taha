using TaskManager.Domain.Entities;

namespace TaskManager.Application.Auth;

public interface ITokenService
{
    AccessToken CreateToken(User user, IEnumerable<string> roles);
}
