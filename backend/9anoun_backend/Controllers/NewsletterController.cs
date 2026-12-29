using System.Security.Claims;
using _9anoun_backend.Data;
using _9anoun_backend.DTO;
using _9anoun_backend.Models;
using _9anoun_backend.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace _9anoun_backend.Controllers;

[ApiController]
[Route("api/[controller]")]
public class NewsletterController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly EmailQueue _emails;
    private readonly EmailTemplates _templates;
    private readonly EmailCooldown _cooldown;

    public NewsletterController(AppDbContext db, EmailQueue emails, EmailTemplates templates, EmailCooldown cooldown)
    {
        _db = db;
        _emails = emails;
        _templates = templates;
        _cooldown = cooldown;
    }

    // POST /api/newsletter/subscribe   { "email": "..." }
    // Ouvert à tous. Si la requête porte un jeton valide (Authorization: Bearer ...) et que
    // l'adresse est celle du compte, l'abonnement est relié à ce compte (UserId).
    // L'adresse ne reçoit la lettre qu'après avoir été confirmée : personne ne peut abonner quelqu'un d'autre.
    [EnableRateLimiting("auth")]
    [HttpPost("subscribe")]
    public async Task<IActionResult> Subscribe(NewsletterRequest request)
    {
        var email = request.Email.Trim().ToLowerInvariant();

        var tokenEmail = User.FindFirstValue(ClaimTypes.Email)?.ToLowerInvariant();
        var linkedUserId = tokenEmail == email ? User.FindFirstValue(ClaimTypes.NameIdentifier) : null;

        var existing = await _db.NewsletterSubscribers.FirstOrDefaultAsync(s => s.Email == email);
        if (existing is not null)
        {
            // Abonné d'abord en visiteur, puis connecté : on relie l'abonnement au compte.
            if (existing.UserId is null && linkedUserId is not null)
            {
                existing.UserId = linkedUserId;
                await _db.SaveChangesAsync();
            }
            if (existing.ConfirmedAt is null) SendConfirmation(existing);
            return Ok(new { email, alreadySubscribed = existing.ConfirmedAt is not null });
        }

        var subscriber = new NewsletterSubscriber { Email = email, UserId = linkedUserId };
        _db.NewsletterSubscribers.Add(subscriber);
        try
        {
            await _db.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            // Deux requêtes simultanées avec la même adresse : l'index unique a refusé la seconde.
            return Ok(new { email, alreadySubscribed = false });
        }
        SendConfirmation(subscriber);
        return Ok(new { email, alreadySubscribed = false });
    }

    // POST /api/newsletter/confirm { "token": "..." } : lien reçu par e-mail.
    [HttpPost("confirm")]
    public async Task<IActionResult> Confirm(NewsletterTokenRequest request)
    {
        var subscriber = Guid.TryParse(request.Token, out var token)
            ? await _db.NewsletterSubscribers.FirstOrDefaultAsync(s => s.Token == token)
            : null;
        if (subscriber is null) return NotFound(new { errors = new[] { "This link is no longer valid." } });
        subscriber.ConfirmedAt ??= DateTime.UtcNow;
        await _db.SaveChangesAsync();
        return Ok(new { email = subscriber.Email });
    }

    // POST /api/newsletter/unsubscribe { "token": "..." } : l'adresse est effacée. Un lien déjà utilisé donne la même réponse.
    [HttpPost("unsubscribe")]
    public async Task<IActionResult> Unsubscribe(NewsletterTokenRequest request)
    {
        if (Guid.TryParse(request.Token, out var token))
            await _db.NewsletterSubscribers.Where(s => s.Token == token).ExecuteDeleteAsync();
        return NoContent();
    }

    private void SendConfirmation(NewsletterSubscriber subscriber)
    {
        if (_cooldown.TryStart("lettre", subscriber.Email)) _emails.Add(_templates.NewsletterConfirm(subscriber.Email, subscriber.Token));
    }
}
