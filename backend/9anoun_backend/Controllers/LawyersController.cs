using System.Security.Claims;
using _9anoun_backend.Data;
using _9anoun_backend.DTO;
using _9anoun_backend.Models;
using _9anoun_backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace _9anoun_backend.Controllers;

// L'avocat connecté suit sa vérification, corrige ses informations et saisit le code reçu.
[ApiController]
[Authorize(Roles = Roles.Lawyer)]
[Route("api/lawyers/me")]
public class LawyersController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly IPasswordHasher<ApplicationUser> _hasher;

    public LawyersController(AppDbContext db, IPasswordHasher<ApplicationUser> hasher)
    {
        _db = db;
        _hasher = hasher;
    }

    // GET /api/lawyers/me
    [HttpGet]
    public async Task<IActionResult> Get()
    {
        var profile = await FindMineAsync();
        return profile is null ? MissingProfile() : Ok(View(profile, DateTime.UtcNow));
    }

    // PUT /api/lawyers/me : la demande repart « en attente » et un code déjà créé ne vaut plus.
    [HttpPut]
    public async Task<IActionResult> Correct(CorrectLawyerRequest request)
    {
        var profile = await FindMineAsync();
        if (profile is null) return MissingProfile();
        var now = DateTime.UtcNow;
        if (LawyerVerification.StatusOf(profile, now) == LawyerVerification.Verified)
            return BadRequest(new { errors = new[] { "A verified profile cannot be changed." } });

        var number = request.BarNumber.Trim();
        if (number.Length == 0) return BadRequest(new { errors = new[] { "BarNumber is required for lawyers." } });
        if (!LawyerVerification.Sections.Contains(request.Section))
            return BadRequest(new { errors = new[] { "Unknown section." } });
        if (!LawyerVerification.Governorates.Contains(request.Governorate))
            return BadRequest(new { errors = new[] { "Unknown governorate." } });
        if (await _db.LawyerProfiles.AnyAsync(l => l.Id != profile.Id && l.IsVerified && l.BarNumber == number))
            return BadRequest(new { errors = new[] { "This bar number is already registered." } });

        LawyerVerification.Correct(profile, number, request.Section, request.Governorate);
        return await SaveAsync() ? Ok(View(profile, now)) : Changed();
    }

    // POST /api/lawyers/me/code : saisie du code envoyé au contact publié par l'Ordre.
    [HttpPost("code")]
    public async Task<IActionResult> Confirm(ConfirmCodeRequest request)
    {
        var profile = await FindMineAsync();
        if (profile is null) return MissingProfile();
        var now = DateTime.UtcNow;
        if (!LawyerVerification.HasUsableCode(profile, now))
            return BadRequest(new { errors = new[] { "No active code." } });

        // L'essai est compté dans la base AVANT la comparaison : des envois simultanés ne donnent pas d'essais en plus.
        var counted = await _db.LawyerProfiles
            .Where(l => l.Id == profile.Id && l.CodeHash == profile.CodeHash
                        && l.CodeAttempts < LawyerVerification.MaxAttempts)
            .ExecuteUpdateAsync(s => s.SetProperty(l => l.CodeAttempts, l => l.CodeAttempts + 1));
        if (counted == 0) return BadRequest(new { errors = new[] { "No active code." } });

        var code = LawyerVerification.CleanCode(request.Code);
        if (_hasher.VerifyHashedPassword(profile.User, profile.CodeHash!, code) == PasswordVerificationResult.Failed)
        {
            await _db.Entry(profile).ReloadAsync();
            var left = Math.Max(0, LawyerVerification.MaxAttempts - profile.CodeAttempts);
            return BadRequest(new { errors = new[] { left > 0 ? "Wrong code." : "Too many attempts." }, attemptsLeft = left });
        }

        if (await _db.LawyerProfiles.AnyAsync(l => l.Id != profile.Id && l.IsVerified && l.BarNumber == profile.BarNumber))
            return Conflict(new { errors = new[] { "This bar number is already registered." } });

        LawyerVerification.Approve(profile, profile.VerifiedById, LawyerVerification.ByCode, now);
        // CodeAttempts a changé dans la base sans passer par l'objet suivi : on force son écriture.
        _db.Entry(profile).Property(p => p.CodeAttempts).IsModified = true;
        return await SaveAsync() ? Ok(View(profile, now)) : Changed();
    }

    // GET /api/lawyers/me/dashboard : questions sans réponse dans ses domaines, et ses propres réponses.
    [HttpGet("dashboard")]
    public async Task<IActionResult> Dashboard()
    {
        var profile = await FindMineAsync();
        if (profile is null) return MissingProfile();
        var domains = ForumRules.ParseDomains(profile.Domains);

        // 200 questions sans réponse au plus : le tri par domaine se fait ici, sans liste envoyée à la base.
        var waiting = await _db.ForumQuestions
            .AsNoTracking()
            .Where(q => q.HiddenAt == null && !q.Answers.Any(a => a.HiddenAt == null))
            .OrderBy(q => q.CreatedAt)
            .Take(200)
            .Select(q => new { id = q.Id, title = q.Title, body = q.Body, category = q.Category, authorName = q.Author.FullName, createdAt = q.CreatedAt, answersCount = 0 })
            .ToListAsync();
        var answers = await _db.ForumAnswers
            .AsNoTracking()
            .Where(a => a.LawyerId == profile.UserId)
            .OrderByDescending(a => a.CreatedAt)
            .Select(a => new
            {
                id = a.Id,
                questionId = a.QuestionId,
                title = a.Question.Title,
                category = a.Question.Category,
                body = a.Body,
                createdAt = a.CreatedAt,
                hidden = a.HiddenAt != null || a.Question.HiddenAt != null,
                hiddenReason = a.HiddenReason
            })
            .ToListAsync();
        return Ok(new
        {
            profile = View(profile, DateTime.UtcNow),
            domains,
            unanswered = waiting.Where(q => domains.Length == 0 || domains.Contains(q.category)),
            answers
        });
    }

    // PUT /api/lawyers/me/domains { "domains": ["famille", "travail"] } : liste vide = tous les domaines.
    [HttpPut("domains")]
    public async Task<IActionResult> SetDomains(DomainsRequest request)
    {
        var profile = await FindMineAsync();
        if (profile is null) return MissingProfile();
        var domains = ForumRules.CleanDomains(request.Domains);
        profile.Domains = domains.Length == 0 ? null : string.Join(',', domains);
        return await SaveAsync() ? Ok(new { domains }) : Changed();
    }

    // Faux si l'administrateur ou un autre onglet a modifié le profil entre-temps.
    private async Task<bool> SaveAsync()
    {
        try
        {
            await _db.SaveChangesAsync();
            return true;
        }
        catch (DbUpdateException)
        {
            return false;
        }
    }

    private IActionResult Changed() => Conflict(new { errors = new[] { "The profile has changed. Try again." } });

    private async Task<LawyerProfile?> FindMineAsync()
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        return await _db.LawyerProfiles.Include(l => l.User).FirstOrDefaultAsync(l => l.UserId == userId);
    }

    private IActionResult MissingProfile() => NotFound(new { errors = new[] { "Lawyer profile not found." } });

    private static object View(LawyerProfile p, DateTime now) => new
    {
        status = LawyerVerification.StatusOf(p, now),
        fullName = p.User.FullName,
        barNumber = p.BarNumber,
        section = p.Section,
        governorate = p.Governorate,
        reason = p.RejectionReason,
        codeExpiresAt = p.CodeExpiresAt,
        verifiedAt = p.VerifiedAt,
        verifiedUntil = p.VerifiedUntil
    };
}
