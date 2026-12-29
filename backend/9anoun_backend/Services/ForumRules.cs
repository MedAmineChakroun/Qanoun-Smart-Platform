namespace _9anoun_backend.Services
{
    // Listes communes au forum, au tableau de bord de l'avocat et à la modération.
    public static class ForumRules
    {
        public static readonly string[] Categories = { "famille", "travail", "penal", "immobilier", "societes", "civil", "autre" };

        public static readonly string[] ReportReasons = { "insulte", "donnees", "publicite", "faux", "autre" };

        // « famille,travail » -> ["famille", "travail"], sans valeur inconnue ni doublon.
        public static string[] ParseDomains(string? text) => CleanDomains((text ?? string.Empty).Split(','));

        public static string[] CleanDomains(IEnumerable<string> values) => Categories.Where(c => values.Contains(c)).ToArray();
    }
}
