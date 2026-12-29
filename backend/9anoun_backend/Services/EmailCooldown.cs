using System.Collections.Concurrent;

namespace _9anoun_backend.Services
{
    // Pas plus d'un message du même type toutes les deux minutes vers une même adresse :
    // personne ne peut remplir la boîte de quelqu'un en cliquant sur « mot de passe oublié ».
    public class EmailCooldown
    {
        public static readonly TimeSpan Delay = TimeSpan.FromMinutes(2);
        private readonly ConcurrentDictionary<string, DateTime> _last = new();

        public bool TryStart(string kind, string email) => TryStart(kind, email, DateTime.UtcNow);

        public bool TryStart(string kind, string email, DateTime now)
        {
            foreach (var old in _last.Where(p => now - p.Value >= Delay)) _last.TryRemove(old);
            return _last.TryAdd($"{kind}|{email.Trim().ToLowerInvariant()}", now);
        }
    }
}
