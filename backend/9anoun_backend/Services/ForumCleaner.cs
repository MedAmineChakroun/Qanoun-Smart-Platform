using _9anoun_backend.Data;
using _9anoun_backend.Models;
using Microsoft.EntityFrameworkCore;

namespace _9anoun_backend.Services
{
    // Supprime des messages du forum avec leurs signalements, dans l'ordre accepté par SQL Server.
    public class ForumCleaner
    {
        private readonly AppDbContext _db;

        public ForumCleaner(AppDbContext db) => _db = db;

        // Les réponses partent avec la question (suppression en cascade).
        public async Task DeleteQuestionsAsync(IQueryable<ForumQuestion> questions)
        {
            var ids = await questions.Select(q => q.Id).ToListAsync();
            foreach (var id in ids)
            {
                await _db.ForumReports.Where(r => r.QuestionId == id).ExecuteDeleteAsync();
                await _db.ForumQuestions.Where(q => q.Id == id).ExecuteDeleteAsync();
            }
        }

        public async Task DeleteAnswersAsync(IQueryable<ForumAnswer> answers)
        {
            var ids = await answers.Select(a => a.Id).ToListAsync();
            foreach (var id in ids)
            {
                await _db.ForumReports.Where(r => r.AnswerId == id).ExecuteDeleteAsync();
                await _db.ForumAnswers.Where(a => a.Id == id).ExecuteDeleteAsync();
            }
        }
    }
}
