using _9anoun_backend.Data;
using _9anoun_backend.DTO;
using _9anoun_backend.Models;
using _9anoun_backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace _9anoun_backend.Controllers;

// Modération du forum. Un message se masque (il peut revenir) ou se supprime (définitif). `kind` : questions | answers.
[ApiController]
[Authorize(Roles = Roles.Admin)]
[Route("api/admin/moderation")]
public class AdminModerationController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly ForumCleaner _forum;

    public AdminModerationController(AppDbContext db, ForumCleaner forum)
    {
        _db = db;
        _forum = forum;
    }

    // GET /api/admin/moderation : messages signalés (non traités) ou masqués.
    [HttpGet]
    public async Task<IActionResult> List()
    {
        var reports = await _db.ForumReports
            .AsNoTracking()
            .Where(r => r.ResolvedAt == null)
            .OrderBy(r => r.CreatedAt)
            .Select(r => new { r.QuestionId, r.AnswerId, r.Reason, r.Comment, Reporter = r.Reporter.FullName, r.CreatedAt })
            .ToListAsync();
        var open = _db.ForumReports.Where(r => r.ResolvedAt == null);

        var questions = await _db.ForumQuestions
            .AsNoTracking()
            .Where(q => q.HiddenAt != null || open.Any(r => r.QuestionId == q.Id && r.AnswerId == null))
            .Select(q => new { q.Id, q.Title, q.Body, Author = q.Author.FullName, q.CreatedAt, q.HiddenAt, q.HiddenReason, Answers = q.Answers.Count })
            .ToListAsync();
        var answers = await _db.ForumAnswers
            .AsNoTracking()
            .Where(a => a.HiddenAt != null || open.Any(r => r.AnswerId == a.Id))
            .Select(a => new { a.Id, a.QuestionId, a.Question.Title, a.Body, Author = a.Lawyer.FullName, a.CreatedAt, a.HiddenAt, a.HiddenReason })
            .ToListAsync();

        var items = questions.Select(q => new
        {
            kind = "questions",
            id = q.Id,
            questionId = q.Id,
            title = q.Title,
            body = q.Body,
            authorName = q.Author,
            createdAt = q.CreatedAt,
            answersCount = q.Answers,
            hidden = q.HiddenAt != null,
            hiddenReason = q.HiddenReason,
            reports = reports.Where(r => r.AnswerId == null && r.QuestionId == q.Id)
                .Select(r => new { reason = r.Reason, comment = r.Comment, reporterName = r.Reporter, createdAt = r.CreatedAt }).ToList()
        }).Concat(answers.Select(a => new
        {
            kind = "answers",
            id = a.Id,
            questionId = a.QuestionId,
            title = a.Title,
            body = a.Body,
            authorName = a.Author,
            createdAt = a.CreatedAt,
            answersCount = 0,
            hidden = a.HiddenAt != null,
            hiddenReason = a.HiddenReason,
            reports = reports.Where(r => r.AnswerId == a.Id)
                .Select(r => new { reason = r.Reason, comment = r.Comment, reporterName = r.Reporter, createdAt = r.CreatedAt }).ToList()
        }));
        return Ok(items);
    }

    // POST /api/admin/moderation/questions/5/hide : le motif est montré à l'auteur. Les signalements sont réglés.
    [HttpPost("{kind}/{id:int}/hide")]
    public Task<IActionResult> Hide(string kind, int id, ReasonRequest request) =>
        SetHiddenAsync(kind, id, DateTime.UtcNow, request.Reason.Trim());

    // POST /api/admin/moderation/questions/5/restore
    [HttpPost("{kind}/{id:int}/restore")]
    public Task<IActionResult> Restore(string kind, int id) => SetHiddenAsync(kind, id, null, null);

    // POST /api/admin/moderation/questions/5/dismiss : signalement sans suite, le message reste visible.
    [HttpPost("{kind}/{id:int}/dismiss")]
    public async Task<IActionResult> Dismiss(string kind, int id)
    {
        if (!IsKnown(kind)) return Missing();
        await ResolveReportsAsync(kind, id);
        return NoContent();
    }

    // DELETE /api/admin/moderation/questions/5 : définitif. Une question part avec ses réponses.
    [HttpDelete("{kind}/{id:int}")]
    public async Task<IActionResult> Delete(string kind, int id)
    {
        if (!IsKnown(kind)) return Missing();
        await using var transaction = await _db.Database.BeginTransactionAsync();
        if (kind == "questions") await _forum.DeleteQuestionsAsync(_db.ForumQuestions.Where(q => q.Id == id));
        else await _forum.DeleteAnswersAsync(_db.ForumAnswers.Where(a => a.Id == id));
        await transaction.CommitAsync();
        return NoContent();
    }

    private static bool IsKnown(string kind) => kind is "questions" or "answers";

    private IActionResult Missing() => NotFound(new { errors = new[] { "Message not found." } });

    private async Task<IActionResult> SetHiddenAsync(string kind, int id, DateTime? hiddenAt, string? reason)
    {
        if (!IsKnown(kind)) return Missing();
        var changed = kind == "questions"
            ? await _db.ForumQuestions.Where(q => q.Id == id)
                .ExecuteUpdateAsync(s => s.SetProperty(q => q.HiddenAt, hiddenAt).SetProperty(q => q.HiddenReason, reason))
            : await _db.ForumAnswers.Where(a => a.Id == id)
                .ExecuteUpdateAsync(s => s.SetProperty(a => a.HiddenAt, hiddenAt).SetProperty(a => a.HiddenReason, reason));
        if (changed == 0) return Missing();
        await ResolveReportsAsync(kind, id);
        return NoContent();
    }

    private Task<int> ResolveReportsAsync(string kind, int id)
    {
        var open = _db.ForumReports.Where(r => r.ResolvedAt == null);
        open = kind == "questions" ? open.Where(r => r.QuestionId == id && r.AnswerId == null) : open.Where(r => r.AnswerId == id);
        DateTime? now = DateTime.UtcNow;
        return open.ExecuteUpdateAsync(s => s.SetProperty(r => r.ResolvedAt, now));
    }
}
