using Microsoft.AspNetCore.Identity;

namespace _9anoun_backend.Models
{
    public class ApplicationUser : IdentityUser
    {
        public string FullName { get; set; } = string.Empty;
        public LawyerProfile? LawyerProfile { get; set; }

        public DateTime? CreatedAt { get; set; } = DateTime.UtcNow;   // vide : compte créé avant cet ajout
        public bool EmailNotifications { get; set; } = true;          // prévenir par e-mail d'une réponse au forum

        // Suspendu par l'administrateur : ne peut plus se connecter. À ne pas confondre avec LockoutEnd (Identity),
        // le blocage automatique de 15 minutes après cinq mots de passe faux.
        public DateTime? SuspendedAt { get; set; }
        public string? SuspensionReason { get; set; }

        public Guid? PhotoId { get; set; }   // photo de profil (UserPhoto), vide : initiales

        // Compte supprimé mais dont des messages restent au forum : la ligne est vidée de toute donnée personnelle.
        public DateTime? DeletedAt { get; set; }
    }
}
