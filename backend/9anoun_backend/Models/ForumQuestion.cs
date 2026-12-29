namespace _9anoun_backend.Models
{
    // Question posée par un citoyen.
    public class ForumQuestion
    {
        public int Id { get; set; }

        public string AuthorId { get; set; } = string.Empty;
        public ApplicationUser Author { get; set; } = null!;

        public string Title { get; set; } = string.Empty;
        public string Body { get; set; } = string.Empty;

        // famille | travail | penal | immobilier | societes | civil | autre
        public string Category { get; set; } = "autre";

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        // Masquée par l'administrateur : visible seulement dans l'espace de son auteur, avec le motif.
        public DateTime? HiddenAt { get; set; }
        public string? HiddenReason { get; set; }

        // Dernière lecture par l'auteur : les réponses plus récentes sont « nouvelles ».
        public DateTime? AuthorSeenAt { get; set; }

        public List<ForumAnswer> Answers { get; set; } = new();
    }
}
