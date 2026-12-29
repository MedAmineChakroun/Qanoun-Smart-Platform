namespace _9anoun_backend.Models
{
    // Article de loi gardé par un utilisateur. Le texte reste dans le site : seul l'identifiant est enregistré (« CT-14-bis »).
    public class FavoriteArticle
    {
        public int Id { get; set; }
        public string UserId { get; set; } = string.Empty;
        public ApplicationUser User { get; set; } = null!;
        public string ArticleId { get; set; } = string.Empty;
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
