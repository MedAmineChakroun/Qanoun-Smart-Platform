using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace _9anoun_backend.DTO
{
    public class AskRequest
    {
        [Required, StringLength(2000, MinimumLength = 3)]
        public string Question { get; set; } = string.Empty;

        // Le frontend envoie "conversation_id" (snake_case).
        [JsonPropertyName("conversation_id")]
        [StringLength(64)]
        public string? ConversationId { get; set; }

        // Échanges précédents de la discussion, du plus ancien au plus récent : ils servent à comprendre « et sinon ? ».
        [MaxLength(2)]
        public List<ChatTurn> History { get; set; } = new();
    }

    public class ChatTurn
    {
        [Required, StringLength(2000)]
        public string Question { get; set; } = string.Empty;

        [Required, StringLength(2000)]
        public string Answer { get; set; } = string.Empty;
    }

    // Avis sur une réponse du chat. Id est créé par le site : cliquer de nouveau change l'avis, sans en ajouter un second.
    public class ChatFeedbackRequest
    {
        [Required]
        public Guid? Id { get; set; }

        [Required]
        public bool? Helpful { get; set; }

        [Required, StringLength(2000, MinimumLength = 3)]
        public string Question { get; set; } = string.Empty;

        [Required, StringLength(6000)]
        public string Answer { get; set; } = string.Empty;
    }
}
