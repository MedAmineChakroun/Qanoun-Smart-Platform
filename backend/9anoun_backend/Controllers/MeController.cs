using System.Security.Claims;
using System.Text.RegularExpressions;
using _9anoun_backend.Data;
using _9anoun_backend.DTO;
using _9anoun_backend.Models;
using _9anoun_backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace _9anoun_backend.Controllers;

// Espace de l'utilisateur connecté, quel que soit son profil : compte, questions, articles favoris.
[ApiController]
[Authorize]
[Route("api/me")]
public class MeController : ControllerBase
{
    private const int MaxFavorites = 500;
    private static readonly Regex ArticleId = new("^[A-Z]{2,5}-[0-9a-z-]{1,40}$", RegexOptions.CultureInvariant);

    private readonly AppDbContext _db;
    private readonly UserManager<ApplicationUser> _users;
    private readonly IAuthService _auth;
    private readonly AccountService _accounts;
    private readonly EmailQueue _emails;
    private readonly EmailTemplates _templates;
    private readonly PhotoService _photos;

    public MeController(AppDbContext db, UserManager<ApplicationUser> users, IAuthService auth,
        AccountService accounts, EmailQueue emails, EmailTemplates templates, PhotoService photos)
    {
        _db = db;
        _users = users;
        _auth = auth;
        _accounts = accounts;
        _emails = emails;
        _templates = templates;
        _photos = photos;
    }

    private string UserId => User.FindFirstValue(ClaimTypes.NameIdentifier)!;

    // ---------- Compte ----------

    // GET /api/me
    [HttpGet]
    public async Task<IActionResult> Profile()
    {
        var user = await _users.FindByIdAsync(UserId);
        if (user is null) return Unauthorized();
        return Ok(new
        {
            fullName = user.FullName,
            email = user.Email,
            roles = await _users.GetRolesAsync(user),
            createdAt = user.CreatedAt,
            emailNotifications = user.EmailNotifications,
            photoId = user.PhotoId,
            // Le nom d'un avocat est ce que l'administrateur a comparé avec l'annuaire : il ne le change pas seul.
            canRename = !User.IsInRole(Roles.Lawyer),
            canDelete = !User.IsInRole(Roles.Admin),
            posts = await _db.ForumQuestions.CountAsync(q => q.AuthorId == UserId)
                    + await _db.ForumAnswers.CountAsync(a => a.LawyerId == UserId)
        });
    }

    // PUT /api/me : renvoie une nouvelle session, car le nom est écrit dans le jeton.
    [HttpPut]
    public async Task<IActionResult> Update(UpdateProfileRequest request)
    {
        var user = await _users.FindByIdAsync(UserId);
        if (user is null) return Unauthorized();
        var name = request.FullName.Trim();
        if (name.Length < 2) return Error("The field FullName must be a string with a minimum length of 2.");
        if (name != user.FullName && User.IsInRole(Roles.Lawyer)) return Error("A lawyer cannot change the name.");

        user.FullName = name;
        user.EmailNotifications = request.EmailNotifications;
        var result = await _users.UpdateAsync(user);
        return result.Succeeded ? Ok(await _auth.CreateSessionAsync(user)) : Errors(result);
    }

    // POST /api/me/password : les autres appareils sont déconnectés, celui-ci reçoit une nouvelle session.
    [EnableRateLimiting("auth")]
    [HttpPost("password")]
    public async Task<IActionResult> ChangePassword(ChangePasswordRequest request)
    {
        var user = await _users.FindByIdAsync(UserId);
        if (user is null) return Unauthorized();
        var result = await _users.ChangePasswordAsync(user, request.CurrentPassword, request.NewPassword);
        if (!result.Succeeded) return Errors(result);
        _emails.Add(_templates.PasswordChanged(user.Email!));
        return Ok(await _auth.CreateSessionAsync(user));
    }

    // POST /api/me/delete : suppression définitive, confirmée par le mot de passe.
    [EnableRateLimiting("auth")]
    [HttpPost("delete")]
    public async Task<IActionResult> Delete(DeleteAccountRequest request)
    {
        var user = await _users.FindByIdAsync(UserId);
        if (user is null) return Unauthorized();
        if (User.IsInRole(Roles.Admin)) return Error("An administrator account cannot be deleted here.");
        if (!await _users.CheckPasswordAsync(user, request.Password)) return Error("Incorrect password.");
        var result = await _accounts.DeleteAsync(user, request.DeletePosts);
        return result.Succeeded ? NoContent() : Errors(result);
    }

    // PUT /api/me/photo : le corps de la requête est l'image JPEG, déjà recadrée par le site.
    [EnableRateLimiting("auth")]
    [HttpPut("photo")]
    public async Task<IActionResult> SetPhoto(CancellationToken ct)
    {
        var data = await PhotoFile.ReadAsync(Request.Body, ct);
        if (data is null) return Error("The photo is too large.");
        if (!PhotoFile.IsValid(data)) return Error("The photo is not a valid JPEG image.");
        var photoId = await _photos.SetAsync(UserId, data);
        return photoId is null
            ? Conflict(new { errors = new[] { "The profile has changed. Try again." } })
            : Ok(new { photoId });
    }

    // DELETE /api/me/photo : retour aux initiales.
    [HttpDelete("photo")]
    public async Task<IActionResult> RemovePhoto()
    {
        await _photos.RemoveAsync(UserId);
        return NoContent();
    }

    // ---------- Pastilles en haut du tableau de bord ----------

    // GET /api/me/notifications : ce qui attend la personne, selon son profil.
    [HttpGet("notifications")]
    public async Task<IActionResult> Notifications()
    {
        var now = DateTime.UtcNow;
        if (User.IsInRole(Roles.Admin))
        {
            var soon = now.AddDays(30);
            var profiles = await _db.LawyerProfiles.AsNoTracking().ToListAsync();
            return Ok(new
            {
                reports = await _db.ForumReports.CountAsync(r => r.ResolvedAt == null),
                pending = profiles.Count(p => LawyerVerification.StatusOf(p, now) == LawyerVerification.Pending),
                toRenew = profiles.Count(p => p.IsVerified && (p.VerifiedUntil == null || p.VerifiedUntil < soon))
            });
        }
        if (User.IsInRole(Roles.Lawyer))
        {
            var profile = await _db.LawyerProfiles.AsNoTracking().FirstOrDefaultAsync(l => l.UserId == UserId);
            var domains = ForumRules.ParseDomains(profile?.Domains);
            var waiting = await _db.ForumQuestions
                .AsNoTracking()
                .Where(q => q.HiddenAt == null && !q.Answers.Any(a => a.HiddenAt == null))
                .OrderBy(q => q.CreatedAt)
                .Take(200)
                .Select(q => q.Category)
                .ToListAsync();
            return Ok(new
            {
                unanswered = waiting.Count(c => domains.Length == 0 || domains.Contains(c)),
                verification = profile is null ? LawyerVerification.Pending : LawyerVerification.StatusOf(profile, now)
            });
        }
        return Ok(new
        {
            newAnswers = await _db.ForumAnswers.CountAsync(a =>
                a.Question.AuthorId == UserId && a.HiddenAt == null && a.Question.HiddenAt == null
                && (a.Question.AuthorSeenAt == null || a.CreatedAt > a.Question.AuthorSeenAt))
        });
    }

    // ---------- Questions du citoyen ----------

    // GET /api/me/questions : y compris celles masquées par l'administrateur, avec le motif.
    [HttpGet("questions")]
    public async Task<IActionResult> Questions() => Ok(await _db.ForumQuestions
        .AsNoTracking()
        .Where(q => q.AuthorId == UserId)
        .OrderByDescending(q => q.CreatedAt)
        .Select(q => new
        {
            id = q.Id,
            title = q.Title,
            body = q.Body,
            category = q.Category,
            createdAt = q.CreatedAt,
            answersCount = q.Answers.Count(a => a.HiddenAt == null),
            newAnswers = q.Answers.Count(a => a.HiddenAt == null && (q.AuthorSeenAt == null || a.CreatedAt > q.AuthorSeenAt)),
            hidden = q.HiddenAt != null,
            hiddenReason = q.HiddenReason
        })
        .ToListAsync());

    // GET /api/me/answers : les 12 dernières réponses reçues, avec la photo de l'avocat.
    [HttpGet("answers")]
    public async Task<IActionResult> Answers() => Ok(await _db.ForumAnswers
        .AsNoTracking()
        .Where(a => a.Question.AuthorId == UserId && a.HiddenAt == null && a.Question.HiddenAt == null)
        .OrderByDescending(a => a.CreatedAt)
        .Take(12)
        .Select(a => new
        {
            id = a.Id,
            questionId = a.QuestionId,
            title = a.Question.Title,
            category = a.Question.Category,
            body = a.Body,
            authorName = a.Lawyer.FullName,
            photoId = a.Lawyer.SuspendedAt == null ? a.Lawyer.PhotoId : null,
            createdAt = a.CreatedAt
        })
        .ToListAsync());

    // ---------- Articles favoris ----------

    // GET /api/me/favorites : identifiants, le plus récent d'abord. Le site a déjà les textes.
    [HttpGet("favorites")]
    public async Task<IActionResult> Favorites() => Ok(await _db.FavoriteArticles
        .AsNoTracking()
        .Where(f => f.UserId == UserId)
        .OrderByDescending(f => f.CreatedAt)
        .Select(f => f.ArticleId)
        .ToListAsync());

    // PUT /api/me/favorites/CT-14-bis
    [HttpPut("favorites/{articleId}")]
    public async Task<IActionResult> AddFavorite(string articleId)
    {
        if (!ArticleId.IsMatch(articleId)) return Error("Unknown article.");
        if (await _db.FavoriteArticles.AnyAsync(f => f.UserId == UserId && f.ArticleId == articleId)) return NoContent();
        if (await _db.FavoriteArticles.CountAsync(f => f.UserId == UserId) >= MaxFavorites) return Error("Too many favorites.");

        _db.FavoriteArticles.Add(new FavoriteArticle { UserId = UserId, ArticleId = articleId });
        try
        {
            await _db.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            // Deux clics simultanés : l'index unique a refusé le second, l'article est bien dans les favoris.
        }
        return NoContent();
    }

    // DELETE /api/me/favorites/CT-14-bis
    [HttpDelete("favorites/{articleId}")]
    public async Task<IActionResult> RemoveFavorite(string articleId)
    {
        await _db.FavoriteArticles.Where(f => f.UserId == UserId && f.ArticleId == articleId).ExecuteDeleteAsync();
        return NoContent();
    }

    private IActionResult Error(string message) => BadRequest(new { errors = new[] { message } });

    private IActionResult Errors(IdentityResult result) => BadRequest(new { errors = result.Errors.Select(e => e.Description) });
}
