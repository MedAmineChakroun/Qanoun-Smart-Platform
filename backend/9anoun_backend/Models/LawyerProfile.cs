namespace _9anoun_backend.Models
{
    // Profil d'un avocat et état de sa vérification. L'état affiché est calculé par LawyerVerification.StatusOf.
    public class LawyerProfile
    {
        public int Id { get; set; }
        public string UserId { get; set; } = string.Empty;
        public ApplicationUser User { get; set; } = null!;
        public string BarNumber { get; set; } = string.Empty;

        // Déclarés par l'avocat, à comparer avec l'annuaire de l'Ordre. Vides pour les comptes créés avant cet ajout.
        public string? Section { get; set; }        // cassation | appel | stage
        public string? Governorate { get; set; }    // tunis, sfax…

        // Domaines choisis pour son tableau de bord : « famille,travail ». Sans effet sur la vérification.
        public string? Domains { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public bool IsVerified { get; set; }
        public DateTime? VerifiedAt { get; set; }
        public DateTime? VerifiedUntil { get; set; }    // l'inscription au tableau se revérifie chaque année
        public string? VerifiedById { get; set; }       // administrateur qui a vérifié (ou créé le code)
        public string? VerificationNote { get; set; }   // comment l'identité a été vérifiée ; « code » = code confirmé

        public string? RejectionReason { get; set; }    // montré à l'avocat

        // Code envoyé au contact publié par l'Ordre. Seule son empreinte est gardée.
        public string? CodeHash { get; set; }
        public DateTime? CodeExpiresAt { get; set; }
        public int CodeAttempts { get; set; }
    }
}
