namespace _9anoun_backend.Models
{
    public static class Roles
    {
        public const string Citoyen = "Citoyen";
        public const string Lawyer = "Lawyer";

        // Vérifie les avocats. Ce rôle n'est jamais donné par l'inscription : voir Data/AdminCommand.cs.
        public const string Admin = "Admin";
    }
}
