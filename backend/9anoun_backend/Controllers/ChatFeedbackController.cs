using System.Security.Claims;
using _9anoun_backend.Data;
using _9anoun_backend.DTO;
using _9anoun_backend.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace _9anoun_backend.Controllers;

// Avis sur les réponses du chat. Rien n'est enregistré tant que la personne ne clique pas.
[ApiController]
[Authorize]
[Route("api/chat/feedback")]
public class ChatFeedbackController : ControllerBase
{
    private const int PerDay = 50;   // avis par personne et par jour

    private readonly AppDbContext _db;

    public ChatFeedbackController(AppDbContext db) => _db = db;

    private string UserId => User.FindFirstValue(ClaimTypes.NameIdentifier)!;

    // POST /api/chat/feedback { id, helpful, question, answer }
    [HttpPost]
    public async Task<IActionResult> Save(ChatFeedbackRequest request)
    {
        var id = request.Id!.Value;
        var feedback = await _db.ChatFeedbacks.FirstOrDefaultAsync(f => f.Id == id);
        if (feedback is null)
        {
            var since = DateTime.UtcNow.AddDays(-1);
            if (await _db.ChatFeedbacks.CountAsync(f => f.UserId == UserId && f.CreatedAt >= since) >= PerDay)
                return BadRequest(new { errors = new[] { "Too many reviews today." } });
            feedback = new ChatFeedback { Id = id, UserId = UserId };
            _db.ChatFeedbacks.Add(feedback);
        }
        else if (feedback.UserId != UserId)
        {
            return NotFound(new { errors = new[] { "Review not found." } });   // avis d'une autre personne
        }

        feedback.Helpful = request.Helpful!.Value;
        feedback.Question = request.Question.Trim();
        feedback.Answer = request.Answer.Trim();
        try
        {
            await _db.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            return Conflict(new { errors = new[] { "The review was not saved. Try again." } });   // deux clics en même temps
        }
        return NoContent();
    }

    // DELETE /api/chat/feedback/{id} : la personne retire son avis
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Remove(Guid id)
    {
        await _db.ChatFeedbacks.Where(f => f.Id == id && f.UserId == UserId).ExecuteDeleteAsync();
        return NoContent();
    }
}
