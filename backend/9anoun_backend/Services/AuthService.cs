using _9anoun_backend.Data;
using _9anoun_backend.DTO;
using _9anoun_backend.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace _9anoun_backend.Services
{
    public class AuthService : IAuthService
    {
        private readonly UserManager<ApplicationUser> _userManager;
        private readonly TokenService _tokenService;
        private readonly AppDbContext _db;
        private readonly EmailQueue _emails;
        private readonly EmailTemplates _templates;
        private readonly EmailCooldown _cooldown;

        public AuthService(UserManager<ApplicationUser> userManager, TokenService tokenService, AppDbContext db,
            EmailQueue emails, EmailTemplates templates, EmailCooldown cooldown)
        {
            _userManager = userManager;
            _tokenService = tokenService;
            _db = db;
            _emails = emails;
            _templates = templates;
            _cooldown = cooldown;
        }

        public async Task<(AuthResponse? Data, string[] Errors)> RegisterAsync(RegisterRequest request)
        {
            if (request.Role != Roles.Citoyen && request.Role != Roles.Lawyer)
                return (null, new[] { "Role must be Citoyen or Lawyer." });

            var isLawyer = request.Role == Roles.Lawyer;
            var barNumber = request.BarNumber?.Trim() ?? string.Empty;

            if (isLawyer)
            {
                if (barNumber.Length is 0 or > 50)
                    return (null, new[] { "BarNumber is required for lawyers." });
                if (!LawyerVerification.Sections.Contains(request.Section))
                    return (null, new[] { "Unknown section." });
                if (!LawyerVerification.Governorates.Contains(request.Governorate))
                    return (null, new[] { "Unknown governorate." });

                // Seul un avocat VÉRIFIÉ réserve son numéro.
                if (await _db.LawyerProfiles.AnyAsync(l => l.IsVerified && l.BarNumber == barNumber))
                    return (null, new[] { "This bar number is already registered." });
            }

            var user = new ApplicationUser
            {
                UserName = request.Email,
                Email = request.Email,
                FullName = request.FullName.Trim()
            };

            var result = await _userManager.CreateAsync(user, request.Password);
            if (!result.Succeeded)
                return (null, result.Errors.Select(e => e.Description).ToArray());

            await _userManager.AddToRoleAsync(user, request.Role);

            if (isLawyer)
            {
                _db.LawyerProfiles.Add(new LawyerProfile
                {
                    UserId = user.Id,
                    BarNumber = barNumber,
                    Section = request.Section,
                    Governorate = request.Governorate
                });
                await _db.SaveChangesAsync();
            }

            return (await CreateSessionAsync(user), Array.Empty<string>());
        }

        public async Task<(AuthResponse? Data, string[] Errors)> LoginAsync(LoginRequest request)
        {
            var user = await _userManager.FindByEmailAsync(request.Email);

            if (user is null) return (null, new[] { "Invalid email or password." });

            // Cinq erreurs de suite : compte bloqué 15 minutes, même avec le bon mot de passe (réglage dans Program.cs).
            if (await _userManager.IsLockedOutAsync(user)) return (null, new[] { "Account temporarily locked." });
            if (!await _userManager.CheckPasswordAsync(user, request.Password))
            {
                await _userManager.AccessFailedAsync(user);
                return (null, new[] { await _userManager.IsLockedOutAsync(user) ? "Account temporarily locked." : "Invalid email or password." });
            }
            await _userManager.ResetAccessFailedCountAsync(user);

            // Dit seulement à qui connaît le mot de passe.
            if (user.SuspendedAt is not null) return (null, new[] { "Account suspended." });

            return (await CreateSessionAsync(user), Array.Empty<string>());
        }

        // Ne dit jamais si l'adresse existe : la page affiche la même phrase dans tous les cas.
        public async Task ForgotPasswordAsync(string email)
        {
            var user = await _userManager.FindByEmailAsync(email.Trim());
            if (user is null || user.DeletedAt is not null || user.SuspendedAt is not null) return;
            if (!_cooldown.TryStart("mot-de-passe", user.Email!)) return;
            _emails.Add(_templates.PasswordReset(user.Email!, await _userManager.GeneratePasswordResetTokenAsync(user)));
        }

        // Tableau vide si tout s'est bien passé. Le lien ne sert qu'une fois : changer le mot de passe l'annule.
        public async Task<string[]> ResetPasswordAsync(ResetPasswordRequest request)
        {
            var invalid = new[] { "This link is no longer valid." };
            var user = await _userManager.FindByEmailAsync(request.Email.Trim());
            if (user is null || user.DeletedAt is not null || user.SuspendedAt is not null) return invalid;

            var result = await _userManager.ResetPasswordAsync(user, request.Token, request.Password);
            if (!result.Succeeded)
                return result.Errors.Any(e => e.Code == "InvalidToken") ? invalid : result.Errors.Select(e => e.Description).ToArray();

            await _userManager.ResetAccessFailedCountAsync(user);
            await _userManager.SetLockoutEndDateAsync(user, null);
            _emails.Add(_templates.PasswordChanged(user.Email!));
            return Array.Empty<string>();
        }

        public async Task<AuthResponse> CreateSessionAsync(ApplicationUser user)
        {
            var (token, expiresAt, roles) = await _tokenService.CreateTokenAsync(user);
            return new AuthResponse(token, expiresAt, user.Id, user.Email!, user.FullName, roles, user.PhotoId);
        }
    }
}
