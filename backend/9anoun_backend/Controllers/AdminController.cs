using System.Globalization;
using _9anoun_backend.Data;
using _9anoun_backend.DTO;
using _9anoun_backend.Models;
using _9anoun_backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace _9anoun_backend.Controllers;

// Tableau de bord de l'administrateur : chiffres, utilisateurs, lettre d'information.
[ApiController]
[Authorize(Roles = Roles.Admin)]
[Route("api/admin")]
public class AdminController : ControllerBase
{
    private const int PageSize = 25;
    private const int ActivityDays = 366;   // douze mois entiers, même une année bissextile

    private readonly AppDbContext _db;
    private readonly UserManager<ApplicationUser> _users;
    private readonly EmailQueue _emails;
    private readonly EmailTemplates _templates;
    private readonly EmailTransport _transport;
    private readonly PhotoService _photos;

    public AdminController(AppDbContext db, UserManager<ApplicationUser> users, EmailQueue emails,
        EmailTemplates templates, EmailTransport transport, PhotoService photos)
    {
        _db = db;
        _users = users;
        _emails = emails;
        _templates = templates;
        _transport = transport;
        _photos = photos;
    }

    // GET /api/admin/dashboard
    [HttpGet("dashboard")]
    public async Task<IActionResult> Dashboard()
    {
        var now = DateTime.UtcNow;
        var soon = now.AddDays(30);
        var start = Local(now).Date.AddDays(1 - ActivityDays).AddHours(-1);

        var accounts = _db.Users.AsNoTracking().Where(u => u.DeletedAt == null);
        var profiles = await _db.LawyerProfiles.AsNoTracking().ToListAsync();
        var states = profiles.Select(p => LawyerVerification.StatusOf(p, now)).ToList();
        var visible = _db.ForumQuestions.AsNoTracking().Where(q => q.HiddenAt == null);

        // Un an d'activité, jour par jour : le site choisit la période affichée sans rappeler l'API.
        var signups = await accounts.Where(u => u.CreatedAt >= start).Select(u => u.CreatedAt!.Value).ToListAsync();
        var questions = await visible.Where(q => q.CreatedAt >= start).Select(q => new { q.CreatedAt, q.Category }).ToListAsync();
        var answers = await _db.ForumAnswers.AsNoTracking()
            .Where(a => a.HiddenAt == null && a.Question.HiddenAt == null && a.CreatedAt >= start)
            .Select(a => a.CreatedAt).ToListAsync();

        return Ok(new
        {
            users = new
            {
                total = await accounts.CountAsync(),
                citizens = await CountRoleAsync(Roles.Citoyen),
                lawyers = profiles.Count,
                suspended = await accounts.CountAsync(u => u.SuspendedAt != null)
            },
            lawyers = new
            {
                pending = states.Count(s => s == LawyerVerification.Pending),
                codeSent = states.Count(s => s == LawyerVerification.CodeSent),
                verified = states.Count(s => s == LawyerVerification.Verified),
                toRenew = profiles.Count(p => p.IsVerified && (p.VerifiedUntil == null || p.VerifiedUntil < soon))
            },
            forum = new
            {
                questions = await visible.CountAsync(),
                unanswered = await visible.CountAsync(q => !q.Answers.Any(a => a.HiddenAt == null)),
                hidden = await _db.ForumQuestions.CountAsync(q => q.HiddenAt != null)
                         + await _db.ForumAnswers.CountAsync(a => a.HiddenAt != null),
                reports = await _db.ForumReports.CountAsync(r => r.ResolvedAt == null)
            },
            newsletter = new
            {
                confirmed = await _db.NewsletterSubscribers.CountAsync(s => s.ConfirmedAt != null),
                waiting = await _db.NewsletterSubscribers.CountAsync(s => s.ConfirmedAt == null)
            },
            chat = new
            {
                helpful = await _db.ChatFeedbacks.CountAsync(f => f.Helpful),
                notHelpful = await _db.ChatFeedbacks.CountAsync(f => !f.Helpful)
            },
            activity = new
            {
                today = Day(now),
                signups = PerDay(signups),         // { "2026-12-25": 3, … } ; un jour absent vaut zéro
                questions = PerDay(questions.Select(q => q.CreatedAt)),
                answers = PerDay(answers),
                categories = questions.GroupBy(q => new { Day = Day(q.CreatedAt), q.Category })
                    .Select(g => new { day = g.Key.Day, category = g.Key.Category, count = g.Count() })
            },
            recent = await visible
                .OrderByDescending(q => q.CreatedAt)
                .Take(8)
                .Select(q => new
                {
                    id = q.Id,
                    title = q.Title,
                    body = q.Body,
                    category = q.Category,
                    authorName = q.Author.FullName,
                    photoId = q.Author.PhotoId,
                    createdAt = q.CreatedAt,
                    answersCount = q.Answers.Count(a => a.HiddenAt == null)
                })
                .ToListAsync(),
            emailMode = _transport.Mode   // smtp | dossier | aucun
        });
    }

    // Tunisie : UTC+1 toute l'année.
    private static DateTime Local(DateTime utc) => utc.AddHours(1);
    private static string Day(DateTime utc) => Local(utc).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    private static Dictionary<string, int> PerDay(IEnumerable<DateTime> dates) => dates.GroupBy(Day).ToDictionary(g => g.Key, g => g.Count());

    // ---------- Utilisateurs ----------

    // GET /api/admin/users?search=amira&page=1
    [HttpGet("users")]
    public async Task<IActionResult> Users(string? search = null, int page = 1)
    {
        var query = _db.Users.AsNoTracking().Where(u => u.DeletedAt == null);
        var text = search?.Trim();
        if (!string.IsNullOrEmpty(text)) query = query.Where(u => u.FullName.Contains(text) || u.Email!.Contains(text));

        var total = await query.CountAsync();
        page = Math.Clamp(page, 1, Math.Max(1, (total + PageSize - 1) / PageSize));
        var rows = await query
            .OrderByDescending(u => u.CreatedAt).ThenBy(u => u.Email)
            .Skip((page - 1) * PageSize).Take(PageSize)
            .Select(u => new
            {
                id = u.Id,
                fullName = u.FullName,
                email = u.Email,
                photoId = u.PhotoId,
                createdAt = u.CreatedAt,
                suspendedAt = u.SuspendedAt,
                suspensionReason = u.SuspensionReason,
                isAdmin = _db.UserRoles.Any(l => l.UserId == u.Id && _db.Roles.Any(r => r.Id == l.RoleId && r.Name == Roles.Admin)),
                isLawyer = _db.UserRoles.Any(l => l.UserId == u.Id && _db.Roles.Any(r => r.Id == l.RoleId && r.Name == Roles.Lawyer)),
                questions = _db.ForumQuestions.Count(q => q.AuthorId == u.Id),
                answers = _db.ForumAnswers.Count(a => a.LawyerId == u.Id)
            })
            .ToListAsync();
        return Ok(new { total, page, pageSize = PageSize, items = rows });
    }

    // POST /api/admin/users/{id}/suspend : la personne est déconnectée tout de suite. Ses messages restent au forum.
    [HttpPost("users/{id}/suspend")]
    public async Task<IActionResult> Suspend(string id, ReasonRequest request)
    {
        var user = await _users.FindByIdAsync(id);
        if (user is null || user.DeletedAt is not null) return NotFound(new { errors = new[] { "User not found." } });
        if (await _users.IsInRoleAsync(user, Roles.Admin))
            return BadRequest(new { errors = new[] { "An administrator cannot be suspended." } });

        user.SuspendedAt = DateTime.UtcNow;
        user.SuspensionReason = request.Reason.Trim();
        await _users.UpdateSecurityStampAsync(user);
        return NoContent();
    }

    // POST /api/admin/users/{id}/reactivate
    [HttpPost("users/{id}/reactivate")]
    public async Task<IActionResult> Reactivate(string id)
    {
        var user = await _users.FindByIdAsync(id);
        if (user is null || user.DeletedAt is not null) return NotFound(new { errors = new[] { "User not found." } });

        user.SuspendedAt = null;
        user.SuspensionReason = null;
        await _users.UpdateAsync(user);
        return NoContent();
    }

    // DELETE /api/admin/users/{id}/photo : photo déplacée. La personne peut en mettre une autre.
    [HttpDelete("users/{id}/photo")]
    public async Task<IActionResult> RemovePhoto(string id)
    {
        await _photos.RemoveAsync(id);
        return NoContent();
    }

    // ---------- Lettre d'information ----------

    // GET /api/admin/newsletter
    [HttpGet("newsletter")]
    public async Task<IActionResult> Newsletter() => Ok(new
    {
        emailMode = _transport.Mode,
        subscribers = await _db.NewsletterSubscribers
            .AsNoTracking()
            .OrderByDescending(s => s.SubscribedAt)
            .Take(5000)
            .Select(s => new { id = s.Id, email = s.Email, subscribedAt = s.SubscribedAt, confirmed = s.ConfirmedAt != null })
            .ToListAsync()
    });

    // POST /api/admin/newsletter/send : seulement aux adresses confirmées, chacune avec son lien de désabonnement.
    [HttpPost("newsletter/send")]
    public async Task<IActionResult> SendNewsletter(SendNewsletterRequest request)
    {
        if (_transport.Mode == "aucun") return BadRequest(new { errors = new[] { "No e-mail service is configured." } });
        var targets = await _db.NewsletterSubscribers
            .AsNoTracking()
            .Where(s => s.ConfirmedAt != null)
            .Select(s => new { s.Email, s.Token })
            .ToListAsync();
        if (targets.Count == 0) return BadRequest(new { errors = new[] { "No confirmed subscriber." } });

        var queued = targets.Count(s => _emails.Add(_templates.Newsletter(s.Email, request.Subject, request.Body, s.Token)));
        return Ok(new { queued });
    }

    // DELETE /api/admin/newsletter/12
    [HttpDelete("newsletter/{id:int}")]
    public async Task<IActionResult> RemoveSubscriber(int id)
    {
        await _db.NewsletterSubscribers.Where(s => s.Id == id).ExecuteDeleteAsync();
        return NoContent();
    }

    private Task<int> CountRoleAsync(string name) => (
        from link in _db.UserRoles
        join role in _db.Roles on link.RoleId equals role.Id
        where role.Name == name
        select link.UserId).CountAsync();
}
