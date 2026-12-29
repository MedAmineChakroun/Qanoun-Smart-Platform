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

// Vérification des avocats par l'administrateur. Il compare avec l'annuaire de l'Ordre, puis :
//   - crée un code et l'envoie au contact PUBLIÉ PAR L'ORDRE (jamais à l'adresse saisie par l'inscrit) :
//     lui-même, ou par la plateforme s'il recopie l'adresse e-mail de l'annuaire ;
//   - ou approuve avec une note (carte professionnelle confirmée par l'Ordre, renouvellement annuel) ;
//   - ou refuse, ou retire une vérification, avec un motif.
[ApiController]
[Authorize(Roles = Roles.Admin)]
[Route("api/admin/lawyers")]
public class AdminLawyersController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly IPasswordHasher<ApplicationUser> _hasher;
    private readonly EmailQueue _emails;
    private readonly EmailTemplates _templates;
    private readonly EmailTransport _transport;

    public AdminLawyersController(AppDbContext db, IPasswordHasher<ApplicationUser> hasher, EmailQueue emails, EmailTemplates templates,
        EmailTransport transport)
    {
        _db = db;
        _hasher = hasher;
        _emails = emails;
        _templates = templates;
        _transport = transport;
    }

    // GET /api/admin/lawyers : les 1 000 inscriptions les plus récentes.
    [HttpGet]
    public async Task<IActionResult> List()
    {
        var now = DateTime.UtcNow;
        var profiles = await _db.LawyerProfiles
            .AsNoTracking()
            .Include(l => l.User)
            .OrderByDescending(l => l.CreatedAt)
            .Take(1000)
            .ToListAsync();
        var shared = profiles.GroupBy(l => l.BarNumber, StringComparer.OrdinalIgnoreCase)
            .Where(g => g.Count() > 1).Select(g => g.Key).ToHashSet(StringComparer.OrdinalIgnoreCase);
        return Ok(profiles.Select(l => View(l, now, shared.Contains(l.BarNumber))));
    }

    // POST /api/admin/lawyers/5/code : le code n'est renvoyé qu'une fois, seule son empreinte est gardée.
    [HttpPost("{id:int}/code")]
    public async Task<IActionResult> CreateCode(int id, CreateCodeRequest request)
    {
        var profile = await FindAsync(id);
        if (profile is null) return Missing();
        var now = DateTime.UtcNow;
        if (LawyerVerification.StatusOf(profile, now) == LawyerVerification.Verified)
            return BadRequest(new { errors = new[] { "This lawyer is already verified." } });
        if (await NumberTakenAsync(profile)) return NumberTaken();

        var code = LawyerVerification.NewCode();
        LawyerVerification.SetCode(profile, _hasher.HashPassword(profile.User, code), AdminId, now);
        if (!await SaveAsync()) return Changed();

        var sendTo = request.SendTo?.Trim();
        var sent = !string.IsNullOrEmpty(sendTo)
                   && _emails.Add(_templates.LawyerCode(sendTo, profile.User.FullName, code, profile.CodeExpiresAt!.Value));
        // emailMode : sans service d'envoi, la page dit à l'administrateur que rien n'est parti.
        return Ok(new { code, expiresAt = profile.CodeExpiresAt, sentTo = sent ? sendTo : null, emailMode = _transport.Mode });
    }

    // POST /api/admin/lawyers/5/approve : sans code, ou pour renouveler une vérification.
    [HttpPost("{id:int}/approve")]
    public async Task<IActionResult> Approve(int id, ApproveLawyerRequest request)
    {
        var profile = await FindAsync(id);
        if (profile is null) return Missing();
        if (await NumberTakenAsync(profile)) return NumberTaken();

        var now = DateTime.UtcNow;
        LawyerVerification.Approve(profile, AdminId, request.Note.Trim(), now);
        return await SaveAsync() ? Ok(View(profile, now, false)) : Changed();
    }

    // POST /api/admin/lawyers/5/reject : refuse une demande ou retire une vérification.
    [HttpPost("{id:int}/reject")]
    public async Task<IActionResult> Reject(int id, RejectLawyerRequest request)
    {
        var profile = await FindAsync(id);
        if (profile is null) return Missing();

        LawyerVerification.Reject(profile, AdminId, request.Reason.Trim());
        return await SaveAsync() ? Ok(View(profile, DateTime.UtcNow, false)) : Changed();
    }

    // Faux si l'avocat ou un autre administrateur a modifié le profil entre-temps.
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

    private string AdminId => User.FindFirstValue(ClaimTypes.NameIdentifier)!;

    private Task<LawyerProfile?> FindAsync(int id) =>
        _db.LawyerProfiles.Include(l => l.User).FirstOrDefaultAsync(l => l.Id == id);

    private Task<bool> NumberTakenAsync(LawyerProfile p) =>
        _db.LawyerProfiles.AnyAsync(l => l.Id != p.Id && l.IsVerified && l.BarNumber == p.BarNumber);

    private IActionResult Missing() => NotFound(new { errors = new[] { "Lawyer profile not found." } });

    private IActionResult NumberTaken() => Conflict(new { errors = new[] { "This bar number is already registered." } });

    private static object View(LawyerProfile p, DateTime now, bool sharedNumber) => new
    {
        id = p.Id,
        status = LawyerVerification.StatusOf(p, now),
        fullName = p.User.FullName,
        email = p.User.Email,
        photoId = p.User.PhotoId,
        barNumber = p.BarNumber,
        sharedNumber,
        section = p.Section,
        governorate = p.Governorate,
        createdAt = p.CreatedAt,
        reason = p.RejectionReason,
        note = p.VerificationNote,
        codeExpiresAt = p.CodeExpiresAt,
        verifiedAt = p.VerifiedAt,
        verifiedUntil = p.VerifiedUntil
    };
}
