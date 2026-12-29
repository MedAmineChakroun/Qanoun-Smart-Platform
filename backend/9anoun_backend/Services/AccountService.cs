using _9anoun_backend.Data;
using _9anoun_backend.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace _9anoun_backend.Services
{
    // Suppression d'un compte par son titulaire.
    public class AccountService
    {
        public const string DeletedName = "Compte supprimé";

        private readonly AppDbContext _db;
        private readonly UserManager<ApplicationUser> _users;
        private readonly ForumCleaner _forum;

        public AccountService(AppDbContext db, UserManager<ApplicationUser> users, ForumCleaner forum)
        {
            _db = db;
            _users = users;
            _forum = forum;
        }

        // deletePosts : supprime aussi ses questions (avec leurs réponses) et ses réponses.
        // Sinon elles restent au forum sous le nom « Compte supprimé », sans aucun lien avec la personne.
        public async Task<IdentityResult> DeleteAsync(ApplicationUser user, bool deletePosts)
        {
            await using var transaction = await _db.Database.BeginTransactionAsync();

            await _db.ForumReports.Where(r => r.ReporterId == user.Id).ExecuteDeleteAsync();
            await _db.FavoriteArticles.Where(f => f.UserId == user.Id).ExecuteDeleteAsync();
            await _db.NewsletterSubscribers.Where(s => s.UserId == user.Id || s.Email == user.Email).ExecuteDeleteAsync();
            await _db.LawyerProfiles.Where(l => l.UserId == user.Id).ExecuteDeleteAsync();
            await _db.UserPhotos.Where(p => p.UserId == user.Id).ExecuteDeleteAsync();
            await _db.ChatFeedbacks.Where(f => f.UserId == user.Id).ExecuteDeleteAsync();
            if (deletePosts)
            {
                await _forum.DeleteAnswersAsync(_db.ForumAnswers.Where(a => a.LawyerId == user.Id));
                await _forum.DeleteQuestionsAsync(_db.ForumQuestions.Where(q => q.AuthorId == user.Id));
            }

            var keepRow = await _db.ForumQuestions.AnyAsync(q => q.AuthorId == user.Id)
                          || await _db.ForumAnswers.AnyAsync(a => a.LawyerId == user.Id);
            var result = keepRow ? await AnonymizeAsync(user) : await _users.DeleteAsync(user);
            if (result.Succeeded) await transaction.CommitAsync();
            return result;
        }

        private async Task<IdentityResult> AnonymizeAsync(ApplicationUser user)
        {
            var result = await _users.RemoveFromRolesAsync(user, await _users.GetRolesAsync(user));
            if (!result.Succeeded) return result;

            user.FullName = DeletedName;
            user.Email = user.UserName = $"supprime-{Guid.NewGuid():N}@compte.invalid";
            user.PasswordHash = null;        // plus aucune connexion possible
            user.PhoneNumber = null;
            user.CreatedAt = null;
            user.PhotoId = null;
            user.EmailNotifications = false;
            user.SuspensionReason = null;
            user.DeletedAt = DateTime.UtcNow;
            return await _users.UpdateSecurityStampAsync(user);   // enregistre tout et annule les jetons encore valables
        }
    }
}
