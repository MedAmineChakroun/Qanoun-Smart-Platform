using System.ComponentModel.DataAnnotations;

namespace _9anoun_backend.DTO
{
    public class ReportRequest
    {
        [Required] public string Reason { get; set; } = string.Empty;   // insulte | donnees | publicite | faux | autre
        [StringLength(500)] public string? Comment { get; set; }
    }

    // Motif montré à la personne concernée (message masqué, compte suspendu).
    public class ReasonRequest
    {
        [Required, StringLength(500, MinimumLength = 10)] public string Reason { get; set; } = string.Empty;
    }

    public class SendNewsletterRequest
    {
        [Required, StringLength(150, MinimumLength = 5)] public string Subject { get; set; } = string.Empty;
        [Required, StringLength(10000, MinimumLength = 20)] public string Body { get; set; } = string.Empty;
    }

    public class NewsletterTokenRequest
    {
        // Texte, et non Guid : le lecteur JSON de .NET refuse un Guid écrit sans tirets, comme dans les liens des e-mails.
        [Required, StringLength(36)] public string Token { get; set; } = string.Empty;
    }

    // Adresse publiée par l'Ordre, si l'administrateur veut que la plateforme envoie elle-même le code.
    public class CreateCodeRequest
    {
        [EmailAddress, StringLength(256)] public string? SendTo { get; set; }
    }
}
