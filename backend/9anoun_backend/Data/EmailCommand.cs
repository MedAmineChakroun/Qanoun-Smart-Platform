using System.Text;
using _9anoun_backend.Services;

namespace _9anoun_backend.Data
{
    // Envoie un message d'essai avec les réglages enregistrés par 5-emails.bat et affiche l'erreur exacte s'il échoue.
    public static class EmailCommand
    {
        public const string Name = "tester-email";

        public static async Task<int> RunAsync(IServiceProvider services, string[] args)
        {
            Console.OutputEncoding = Encoding.UTF8;
            var to = args.SkipWhile(a => a != Name).Skip(1).FirstOrDefault() ?? string.Empty;
            if (!to.Contains('@')) return Fail("adresse e-mail invalide.");

            var transport = services.GetRequiredService<EmailTransport>();
            if (transport.Mode != "smtp") return Fail("aucun service d'e-mail n'est enregistré.");
            try
            {
                await transport.SendAsync(services.GetRequiredService<EmailTemplates>().Test(to));
            }
            catch (Exception e)
            {
                return Fail(e.InnerException is null ? e.Message : $"{e.Message} {e.InnerException.Message}");
            }
            Console.WriteLine($"Message d'essai envoyé à {to}. Regardez aussi dans les indésirables.");
            return 0;
        }

        private static int Fail(string message)
        {
            Console.WriteLine($"ÉCHEC : {message}");
            return 1;
        }
    }
}
