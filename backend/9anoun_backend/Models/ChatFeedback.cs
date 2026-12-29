namespace _9anoun_backend.Models
{
    // Avis d'une personne sur une réponse du chat. Enregistré seulement si elle clique sur « utile » ou « pas utile ».
    // L'administrateur voit la question et la réponse, jamais le nom.
    public class ChatFeedback
    {
        public Guid Id { get; set; }   // identifiant du message, créé par le site
        public string UserId { get; set; } = string.Empty;
        public ApplicationUser User { get; set; } = null!;
        public bool Helpful { get; set; }
        public string Question { get; set; } = string.Empty;
        public string Answer { get; set; } = string.Empty;
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
