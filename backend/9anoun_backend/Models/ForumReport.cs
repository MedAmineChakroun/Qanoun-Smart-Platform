namespace _9anoun_backend.Models
{
    // Signalement d'une question ou d'une réponse du forum par un utilisateur connecté.
    public class ForumReport
    {
        public int Id { get; set; }

        // Toujours renseignée : la question signalée, ou celle à laquelle appartient la réponse signalée.
        public int QuestionId { get; set; }
        public ForumQuestion Question { get; set; } = null!;

        // Renseignée seulement si le signalement vise une réponse.
        public int? AnswerId { get; set; }
        public ForumAnswer? Answer { get; set; }

        public string ReporterId { get; set; } = string.Empty;
        public ApplicationUser Reporter { get; set; } = null!;

        // insulte | donnees | publicite | faux | autre
        public string Reason { get; set; } = "autre";
        public string? Comment { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? ResolvedAt { get; set; }   // vide : l'administrateur ne l'a pas encore traité
    }
}
