using System.Security.Claims;
using _9anoun_backend.Data;
using _9anoun_backend.DTO;
using _9anoun_backend.Models;
using _9anoun_backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace _9anoun_backend.Controllers;

// Forum : le citoyen pose une question, l'avocat VÉRIFIÉ y répond. La lecture est ouverte à tous.
[ApiController]
[Route("api/forum")]
public class ForumController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly ForumCleaner _cleaner;
    private readonly EmailQueue _emails;
    private readonly EmailTemplates _templates;

    public ForumController(AppDbContext db, ForumCleaner cleaner, EmailQueue emails, EmailTemplates templates)
    {
        _db = db;
        _cleaner = cleaner;
        _emails = emails;
        _templates = templates;
    }

    // GET /api/forum/questions : les 200 questions les plus récentes.
    [HttpGet("questions")]
    public async Task<IActionResult> List()
    {
        var items = await _db.ForumQuestions
            .AsNoTracking()
            .Where(q => q.HiddenAt == null)
            .OrderByDescending(q => q.CreatedAt)
            .Take(200)
            .Select(q => new
            {
                id = q.Id,
                title = q.Title,
                body = q.Body,
                category = q.Category,
                authorName = q.Author.FullName,
                createdAt = q.CreatedAt,
                answersCount = q.Answers.Count(a => a.HiddenAt == null)
            })
            .ToListAsync();
        return Ok(items);
    }

    // GET /api/forum/questions/5 : une question et ses réponses (la plus ancienne d'abord).
    [HttpGet("questions/{id:int}")]
    public async Task<IActionResult> GetOne(int id)
    {
        var now = DateTime.UtcNow;
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);   // vide pour un visiteur
        var question = await _db.ForumQuestions
            .AsNoTracking()
            .Where(q => q.Id == id && q.HiddenAt == null)
            .Select(q => new
            {
                id = q.Id,
                title = q.Title,
                body = q.Body,
                category = q.Category,
                authorName = q.Author.FullName,
                createdAt = q.CreatedAt,
                mine = userId != null && q.AuthorId == userId,
                answersCount = q.Answers.Count(a => a.HiddenAt == null),
                answers = q.Answers
                    .Where(a => a.HiddenAt == null)
                    .OrderBy(a => a.CreatedAt)
                    .Select(a => new
                    {
                        id = a.Id,
                        body = a.Body,
                        mine = userId != null && a.LawyerId == userId,
                        lawyerName = a.Lawyer.FullName,
                        // l'avocat répond en tant que professionnel : sa photo est publique, pas celle du citoyen
                        lawyerPhotoId = a.Lawyer.SuspendedAt == null ? a.Lawyer.PhotoId : null,
                        // état actuel : le badge disparaît si la vérification est retirée ou dépassée
                        lawyerVerified = a.Lawyer.SuspendedAt == null
                                         && a.Lawyer.LawyerProfile != null
                                         && a.Lawyer.LawyerProfile.IsVerified
                                         && a.Lawyer.LawyerProfile.VerifiedUntil > now,
                        createdAt = a.CreatedAt
                    })
            })
            .FirstOrDefaultAsync();

        return question is null ? NotFound(new { errors = new[] { "Question not found." } }) : Ok(question);
    }

    // POST /api/forum/questions : réservé au rôle Citoyen.
    [Authorize(Roles = Roles.Citoyen)]
    [HttpPost("questions")]
    public async Task<IActionResult> Ask(CreateQuestionRequest request)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier)!;
        var category = request.Category.Trim().ToLowerInvariant();

        var question = new ForumQuestion
        {
            AuthorId = userId,
            Title = request.Title.Trim(),
            Body = request.Body.Trim(),
            Category = ForumRules.Categories.Contains(category) ? category : "autre"
        };
        _db.ForumQuestions.Add(question);
        await _db.SaveChangesAsync();

        return CreatedAtAction(nameof(GetOne), new { id = question.Id }, new
        {
            id = question.Id,
            title = question.Title,
            body = question.Body,
            category = question.Category,
            authorName = User.FindFirstValue(ClaimTypes.Name) ?? string.Empty,
            createdAt = question.CreatedAt,
            answersCount = 0
        });
    }

    // POST /api/forum/questions/5/answers : réservé aux avocats vérifiés (contrôle dans la base, pas dans le jeton).
    [Authorize(Roles = Roles.Lawyer)]
    [HttpPost("questions/{id:int}/answers")]
    public async Task<IActionResult> Answer(int id, CreateAnswerRequest request)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier)!;
        var profile = await _db.LawyerProfiles.AsNoTracking().FirstOrDefaultAsync(l => l.UserId == userId);
        if (profile is null || LawyerVerification.StatusOf(profile, DateTime.UtcNow) != LawyerVerification.Verified)
            return StatusCode(StatusCodes.Status403Forbidden, new { errors = new[] { "Lawyer account not verified." } });

        var question = await _db.ForumQuestions
            .AsNoTracking()
            .Where(q => q.Id == id && q.HiddenAt == null)
            .Select(q => new { q.Title, q.Author.Email, Notify = q.Author.EmailNotifications && q.Author.DeletedAt == null && q.Author.SuspendedAt == null })
            .FirstOrDefaultAsync();
        if (question is null) return NotFound(new { errors = new[] { "Question not found." } });

        var answer = new ForumAnswer
        {
            QuestionId = id,
            LawyerId = userId,
            Body = request.Body.Trim()
        };
        _db.ForumAnswers.Add(answer);
        await _db.SaveChangesAsync();
        if (question.Notify) _emails.Add(_templates.NewAnswer(question.Email!, question.Title, id));

        return Ok(new
        {
            id = answer.Id,
            body = answer.Body,
            lawyerName = User.FindFirstValue(ClaimTypes.Name) ?? string.Empty,
            lawyerVerified = true,
            mine = true,
            createdAt = answer.CreatedAt
        });
    }

    // POST /api/forum/questions/5/seen : l'auteur a lu sa question, les réponses ne sont plus « nouvelles ».
    [Authorize]
    [HttpPost("questions/{id:int}/seen")]
    public async Task<IActionResult> Seen(int id)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier)!;
        DateTime? now = DateTime.UtcNow;
        await _db.ForumQuestions.Where(q => q.Id == id && q.AuthorId == userId)
            .ExecuteUpdateAsync(s => s.SetProperty(q => q.AuthorSeenAt, now));
        return NoContent();
    }

    // DELETE /api/forum/questions/5 : l'auteur supprime sa question, avec ses réponses.
    [Authorize]
    [HttpDelete("questions/{id:int}")]
    public async Task<IActionResult> DeleteQuestion(int id)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier)!;
        if (!await _db.ForumQuestions.AnyAsync(q => q.Id == id && q.AuthorId == userId))
            return NotFound(new { errors = new[] { "Question not found." } });
        await using var transaction = await _db.Database.BeginTransactionAsync();
        await _cleaner.DeleteQuestionsAsync(_db.ForumQuestions.Where(q => q.Id == id && q.AuthorId == userId));
        await transaction.CommitAsync();
        return NoContent();
    }

    // DELETE /api/forum/answers/5 : l'avocat supprime sa réponse.
    [Authorize]
    [HttpDelete("answers/{id:int}")]
    public async Task<IActionResult> DeleteAnswer(int id)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier)!;
        if (!await _db.ForumAnswers.AnyAsync(a => a.Id == id && a.LawyerId == userId))
            return NotFound(new { errors = new[] { "Message not found." } });
        await using var transaction = await _db.Database.BeginTransactionAsync();
        await _cleaner.DeleteAnswersAsync(_db.ForumAnswers.Where(a => a.Id == id && a.LawyerId == userId));
        await transaction.CommitAsync();
        return NoContent();
    }

    // POST /api/forum/questions/5/report
    [Authorize]
    [HttpPost("questions/{id:int}/report")]
    public async Task<IActionResult> ReportQuestion(int id, ReportRequest request)
    {
        if (!await _db.ForumQuestions.AnyAsync(q => q.Id == id && q.HiddenAt == null))
            return NotFound(new { errors = new[] { "Question not found." } });
        return await ReportAsync(id, null, request);
    }

    // POST /api/forum/answers/5/report
    [Authorize]
    [HttpPost("answers/{id:int}/report")]
    public async Task<IActionResult> ReportAnswer(int id, ReportRequest request)
    {
        var questionId = await _db.ForumAnswers.Where(a => a.Id == id && a.HiddenAt == null)
            .Select(a => (int?)a.QuestionId).FirstOrDefaultAsync();
        return questionId is null
            ? NotFound(new { errors = new[] { "Message not found." } })
            : await ReportAsync(questionId.Value, id, request);
    }

    // Un seul signalement ouvert par personne et par message : répéter le geste ne remplit pas la liste.
    private async Task<IActionResult> ReportAsync(int questionId, int? answerId, ReportRequest request)
    {
        if (!ForumRules.ReportReasons.Contains(request.Reason))
            return BadRequest(new { errors = new[] { "Unknown reason." } });
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier)!;
        var already = await _db.ForumReports.AnyAsync(r =>
            r.ReporterId == userId && r.QuestionId == questionId && r.AnswerId == answerId && r.ResolvedAt == null);
        if (!already)
        {
            var comment = request.Comment?.Trim();
            _db.ForumReports.Add(new ForumReport
            {
                QuestionId = questionId,
                AnswerId = answerId,
                ReporterId = userId,
                Reason = request.Reason,
                Comment = string.IsNullOrEmpty(comment) ? null : comment
            });
            await _db.SaveChangesAsync();
        }
        return NoContent();
    }
}
