using _9anoun_backend.Services;
using Microsoft.AspNetCore.Authorization;
using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using _9anoun_backend.DTO;


namespace _9anoun_backend.Controllers;
[ApiController]
[Route("api/[controller]")]
public class AuthController : ControllerBase
{
    private readonly IAuthService _auth;

    public AuthController(IAuthService auth) => _auth = auth;

    [EnableRateLimiting("auth")]
    [HttpPost("register")]
    public async Task<IActionResult> Register(RegisterRequest request)
    {
        var (data, errors) = await _auth.RegisterAsync(request);
        return data is null ? BadRequest(new { errors }) : Ok(data);
    }

    [EnableRateLimiting("auth")]
    [HttpPost("login")]
    public async Task<IActionResult> Login(LoginRequest request)
    {
        var (data, errors) = await _auth.LoginAsync(request);
        return data is null ? Unauthorized(new { errors }) : Ok(data);
    }

    // POST /api/auth/forgot-password { "email": "..." } : toujours 200, que le compte existe ou non.
    [EnableRateLimiting("auth")]
    [HttpPost("forgot-password")]
    public async Task<IActionResult> ForgotPassword(ForgotPasswordRequest request)
    {
        await _auth.ForgotPasswordAsync(request.Email);
        return Ok(new { sent = true });
    }

    // POST /api/auth/reset-password : avec le lien reçu par e-mail, valable une heure.
    [EnableRateLimiting("auth")]
    [HttpPost("reset-password")]
    public async Task<IActionResult> ResetPassword(ResetPasswordRequest request)
    {
        var errors = await _auth.ResetPasswordAsync(request);
        return errors.Length > 0 ? BadRequest(new { errors }) : NoContent();
    }

    [Authorize]
    [HttpGet("me")]
    public IActionResult Me() => Ok(new
    {
        id = User.FindFirstValue(ClaimTypes.NameIdentifier),
        name = User.FindFirstValue(ClaimTypes.Name),
        email = User.FindFirstValue(ClaimTypes.Email),
        roles = User.FindAll(ClaimTypes.Role).Select(r => r.Value)
    });
}