using _9anoun_backend.DTO;
using _9anoun_backend.Models;

namespace _9anoun_backend.Services
{
    public interface IAuthService
    {
        Task<(AuthResponse? Data, string[] Errors)> RegisterAsync(RegisterRequest request);
        Task<(AuthResponse? Data, string[] Errors)> LoginAsync(LoginRequest request);
        Task ForgotPasswordAsync(string email);
        Task<string[]> ResetPasswordAsync(ResetPasswordRequest request);
        Task<AuthResponse> CreateSessionAsync(ApplicationUser user);
    }
}
