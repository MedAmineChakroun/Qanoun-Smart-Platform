using _9anoun_backend.Models;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace _9anoun_backend.Data
{
    public class AppDbContext : IdentityDbContext<ApplicationUser>
    {
        public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

        public DbSet<LawyerProfile> LawyerProfiles => Set<LawyerProfile>();

        // Ajouts : forum (questions des citoyens, réponses des avocats) et newsletter
        public DbSet<ForumQuestion> ForumQuestions => Set<ForumQuestion>();
        public DbSet<ForumAnswer> ForumAnswers => Set<ForumAnswer>();
        public DbSet<NewsletterSubscriber> NewsletterSubscribers => Set<NewsletterSubscriber>();

        // Tableaux de bord : signalements du forum et articles favoris
        public DbSet<ForumReport> ForumReports => Set<ForumReport>();
        public DbSet<FavoriteArticle> FavoriteArticles => Set<FavoriteArticle>();

        // Photos de profil
        public DbSet<UserPhoto> UserPhotos => Set<UserPhoto>();

        // Avis sur les réponses du chat
        public DbSet<ChatFeedback> ChatFeedbacks => Set<ChatFeedback>();

        protected override void OnModelCreating(ModelBuilder builder)
        {
            base.OnModelCreating(builder);

            builder.Entity<ApplicationUser>(e => e.Property(u => u.SuspensionReason).HasMaxLength(500));

            builder.Entity<LawyerProfile>(e =>
            {
                e.Property(l => l.Domains).HasMaxLength(200);
                // Unique parmi les avocats VÉRIFIÉS : un imposteur ne peut pas bloquer le numéro d'un vrai avocat.
                e.HasIndex(l => l.BarNumber).IsUnique().HasFilter("[IsVerified] = 1");
                e.Property(l => l.BarNumber).HasMaxLength(50);
                e.Property(l => l.Section).HasMaxLength(20);
                e.Property(l => l.Governorate).HasMaxLength(20);
                e.Property(l => l.VerifiedById).HasMaxLength(450);
                e.Property(l => l.VerificationNote).HasMaxLength(500);
                e.Property(l => l.RejectionReason).HasMaxLength(500);
                // Jeton de concurrence : si le code change pendant une saisie, l'enregistrement est refusé.
                e.Property(l => l.CodeHash).HasMaxLength(200).IsConcurrencyToken();
                e.HasOne(l => l.User)
                 .WithOne(u => u.LawyerProfile)
                 .HasForeignKey<LawyerProfile>(l => l.UserId);
            });

            // ----- Forum -----
            builder.Entity<ForumQuestion>(e =>
            {
                e.Property(q => q.Title).HasMaxLength(150);
                e.Property(q => q.Body).HasMaxLength(4000);
                e.Property(q => q.Category).HasMaxLength(20);
                e.Property(q => q.HiddenReason).HasMaxLength(500);
                e.HasIndex(q => q.CreatedAt);
                e.HasOne(q => q.Author)
                 .WithMany()
                 .HasForeignKey(q => q.AuthorId)
                 .OnDelete(DeleteBehavior.Restrict);
            });

            builder.Entity<ForumAnswer>(e =>
            {
                e.Property(a => a.Body).HasMaxLength(4000);
                e.Property(a => a.HiddenReason).HasMaxLength(500);
                e.HasOne(a => a.Question)
                 .WithMany(q => q.Answers)
                 .HasForeignKey(a => a.QuestionId)
                 .OnDelete(DeleteBehavior.Cascade);
                e.HasOne(a => a.Lawyer)
                 .WithMany()
                 .HasForeignKey(a => a.LawyerId)
                 .OnDelete(DeleteBehavior.Restrict); // évite les suppressions en cascade multiples (SQL Server)
            });

            // SQL Server refuse deux chemins de suppression en cascade vers une même table :
            // seule la question supprime ses signalements, le reste est fait par ForumCleaner.
            builder.Entity<ForumReport>(e =>
            {
                e.Property(r => r.Reason).HasMaxLength(20);
                e.Property(r => r.Comment).HasMaxLength(500);
                e.HasIndex(r => r.ResolvedAt);
                e.HasOne(r => r.Question).WithMany().HasForeignKey(r => r.QuestionId).OnDelete(DeleteBehavior.Cascade);
                e.HasOne(r => r.Answer).WithMany().HasForeignKey(r => r.AnswerId).OnDelete(DeleteBehavior.NoAction);
                e.HasOne(r => r.Reporter).WithMany().HasForeignKey(r => r.ReporterId).OnDelete(DeleteBehavior.NoAction);
            });

            // ----- Articles favoris -----
            builder.Entity<FavoriteArticle>(e =>
            {
                e.Property(f => f.ArticleId).HasMaxLength(60);
                e.HasIndex(f => new { f.UserId, f.ArticleId }).IsUnique();
                e.HasOne(f => f.User).WithMany().HasForeignKey(f => f.UserId).OnDelete(DeleteBehavior.Cascade);
            });

            // ----- Photos de profil -----
            builder.Entity<UserPhoto>(e =>
            {
                e.HasIndex(p => p.UserId).IsUnique();
                e.HasOne(p => p.User).WithMany().HasForeignKey(p => p.UserId).OnDelete(DeleteBehavior.Cascade);
            });

            // ----- Avis sur le chat -----
            builder.Entity<ChatFeedback>(e =>
            {
                e.Property(f => f.Id).ValueGeneratedNever();
                e.Property(f => f.Question).HasMaxLength(2000);
                e.Property(f => f.Answer).HasMaxLength(6000);
                e.HasIndex(f => f.CreatedAt);
                e.HasOne(f => f.User).WithMany().HasForeignKey(f => f.UserId).OnDelete(DeleteBehavior.Cascade);
            });

            // ----- Newsletter -----
            builder.Entity<NewsletterSubscriber>(e =>
            {
                e.HasIndex(s => s.Token).IsUnique();
                e.HasIndex(s => s.Email).IsUnique();
                e.Property(s => s.Email).HasMaxLength(256);
                e.HasOne(s => s.User)
                 .WithMany()
                 .HasForeignKey(s => s.UserId)
                 .OnDelete(DeleteBehavior.SetNull); // supprimer un compte garde l'abonnement, sans lien
            });
        }
    }
}
