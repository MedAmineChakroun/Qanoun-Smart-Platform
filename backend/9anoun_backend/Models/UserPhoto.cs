namespace _9anoun_backend.Models
{
    // Photo de profil (JPEG). Table à part : les listes de comptes ne chargent jamais les images.
    // L'identifiant change à chaque photo ; il est impossible à deviner et sert d'adresse : /api/photos/{id}.
    public class UserPhoto
    {
        public Guid Id { get; set; } = Guid.NewGuid();
        public string UserId { get; set; } = string.Empty;
        public ApplicationUser User { get; set; } = null!;
        public byte[] Data { get; set; } = Array.Empty<byte>();
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
