namespace _9anoun_backend.Services
{
    // Réglages « Email » : rangés dans les user-secrets par 5-emails.bat, jamais dans un fichier du projet.
    public class EmailOptions
    {
        public string? Host { get; set; }
        public int Port { get; set; } = 587;
        public string? User { get; set; }
        public string? Password { get; set; }
        public string? From { get; set; }
        public string FromName { get; set; } = "Qanoun-AI";

        public bool IsConfigured =>
            !string.IsNullOrWhiteSpace(Host) && !string.IsNullOrWhiteSpace(User)
            && !string.IsNullOrWhiteSpace(Password) && !string.IsNullOrWhiteSpace(From);
    }
}
