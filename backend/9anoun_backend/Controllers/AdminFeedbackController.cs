using _9anoun_backend.Data;
using _9anoun_backend.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace _9anoun_backend.Controllers;

// Avis reçus sur le chat, sans le nom des personnes.
[ApiController]
[Authorize(Roles = Roles.Admin)]
[Route("api/admin/feedback")]
public class AdminFeedbackController : ControllerBase
{
    private const int Most = 100;

    private readonly AppDbContext _db;

    public AdminFeedbackController(AppDbContext db) => _db = db;

    // GET /api/admin/feedback?helpful=false
    [HttpGet]
    public async Task<IActionResult> List(bool helpful = false) => Ok(new
    {
        helpful = await _db.ChatFeedbacks.CountAsync(f => f.Helpful),
        notHelpful = await _db.ChatFeedbacks.CountAsync(f => !f.Helpful),
        items = await _db.ChatFeedbacks.AsNoTracking()
            .Where(f => f.Helpful == helpful)
            .OrderByDescending(f => f.CreatedAt)
            .Take(Most)
            .Select(f => new { f.Id, f.Helpful, f.Question, f.Answer, f.CreatedAt })
            .ToListAsync()
    });

    // DELETE /api/admin/feedback/{id} : avis lu, à retirer de la liste
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Remove(Guid id)
    {
        await _db.ChatFeedbacks.Where(f => f.Id == id).ExecuteDeleteAsync();
        return NoContent();
    }
}
