using System.Text;
using _9anoun_backend.Models;
using Microsoft.AspNetCore.Identity;

namespace _9anoun_backend.Data
{
    // Crée un compte administrateur depuis l'ordinateur qui héberge l'API. C'est le SEUL moyen d'obtenir ce rôle :
    // aucune page ni route ne le donne. Relancée avec la même adresse, la commande change le mot de passe.
    public static class AdminCommand
    {
        public const string Name = "creer-admin";

        public static async Task<int> RunAsync(IServiceProvider services)
        {
            Console.OutputEncoding = Encoding.UTF8;
            using var scope = services.CreateScope();
            var users = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();

            Console.Write("Adresse e-mail de l'administrateur : ");
            var email = (Console.ReadLine() ?? string.Empty).Trim();
            if (!email.Contains('@') || email.Contains(' ')) return Fail("adresse e-mail invalide.");

            var user = await users.FindByEmailAsync(email);
            if (user is not null && await users.IsInRoleAsync(user, Roles.Lawyer))
                return Fail("ce compte est un compte d'avocat. Un avocat ne peut pas se vérifier lui-même : utilisez une autre adresse.");

            Console.WriteLine("Mot de passe : 8 caractères au moins, avec une majuscule, une minuscule, un chiffre et un caractère spécial.");
            var password = ReadHidden("Mot de passe (il ne s'affiche pas) : ");
            if (password != ReadHidden("Le même mot de passe : ")) return Fail("les deux mots de passe sont différents.");

            IdentityResult result;
            var created = user is null;
            if (user is null)
            {
                user = new ApplicationUser { UserName = email, Email = email, FullName = "Administrateur" };
                result = await users.CreateAsync(user, password);
            }
            else
            {
                result = await users.ResetPasswordAsync(user, await users.GeneratePasswordResetTokenAsync(user), password);
            }

            if (result.Succeeded && !await users.IsInRoleAsync(user, Roles.Admin))
                result = await users.AddToRoleAsync(user, Roles.Admin);
            if (result.Succeeded)
            {
                // un administrateur bloqué ou suspendu retrouve l'accès
                user.SuspendedAt = null;
                user.SuspensionReason = null;
                user.LockoutEnd = null;
                user.AccessFailedCount = 0;
                result = await users.UpdateAsync(user);
            }
            if (!result.Succeeded) return Fail(string.Join(" ", result.Errors.Select(e => e.Description)));

            Console.WriteLine();
            Console.WriteLine(created
                ? $"Compte administrateur créé : {email}"
                : $"Le compte {email} est administrateur. Son mot de passe a été remplacé.");
            return 0;
        }

        private static int Fail(string message)
        {
            Console.WriteLine();
            Console.WriteLine($"ARRÊT : {message}");
            return 1;
        }

        private static string ReadHidden(string prompt)
        {
            Console.Write(prompt);
            if (Console.IsInputRedirected) return Console.ReadLine() ?? string.Empty;

            var text = new StringBuilder();
            while (true)
            {
                var key = Console.ReadKey(intercept: true);
                if (key.Key == ConsoleKey.Enter) break;
                if (key.Key == ConsoleKey.Backspace)
                {
                    if (text.Length > 0) text.Length--;
                }
                else if (!char.IsControl(key.KeyChar))
                {
                    text.Append(key.KeyChar);
                }
            }
            Console.WriteLine();
            return text.ToString();
        }
    }
}
