using System.Security.Cryptography;
using _9anoun_backend.Models;

namespace _9anoun_backend.Services
{
    // Règles de la vérification d'un avocat, sans base de données ni HTTP.
    //   pending   -> en attente : l'administrateur n'a encore rien décidé
    //   code_sent -> un code a été créé, l'avocat doit le saisir
    //   verified  -> peut répondre au forum, pendant 12 mois
    //   expired   -> vérifié il y a plus de 12 mois : à revérifier, ne peut plus répondre
    //   rejected  -> refusé ou retiré, avec un motif
    public static class LawyerVerification
    {
        public const string Pending = "pending";
        public const string CodeSent = "code_sent";
        public const string Verified = "verified";
        public const string Expired = "expired";
        public const string Rejected = "rejected";

        public const int ValidityMonths = 12;
        public const int CodeDays = 7;
        public const int MaxAttempts = 5;
        public const string ByCode = "code";

        public static readonly string[] Sections = { "cassation", "appel", "stage" };

        public static readonly string[] Governorates =
        {
            "tunis", "ariana", "ben-arous", "manouba", "nabeul", "zaghouan", "bizerte", "beja",
            "jendouba", "kef", "siliana", "sousse", "monastir", "mahdia", "sfax", "kairouan",
            "kasserine", "sidi-bouzid", "gabes", "medenine", "tataouine", "gafsa", "tozeur", "kebili"
        };

        public static string StatusOf(LawyerProfile p, DateTime now)
        {
            if (p.IsVerified) return p.VerifiedUntil > now ? Verified : Expired;
            if (p.RejectionReason is not null) return Rejected;
            return HasUsableCode(p, now) ? CodeSent : Pending;
        }

        public static bool HasUsableCode(LawyerProfile p, DateTime now) =>
            p.CodeHash is not null && p.CodeExpiresAt > now && p.CodeAttempts < MaxAttempts;

        // Huit chiffres tirés par un générateur sûr. Cinq essais au plus : impossible à deviner.
        public static string NewCode() => RandomNumberGenerator.GetInt32(0, 100_000_000).ToString("D8");

        // « 1234-5678 » ou « 1234 5678 » -> « 12345678 »
        public static string CleanCode(string? code) => new((code ?? string.Empty).Where(char.IsAsciiDigit).ToArray());

        public static void SetCode(LawyerProfile p, string codeHash, string adminId, DateTime now)
        {
            p.IsVerified = false;
            p.VerifiedAt = null;
            p.VerifiedUntil = null;
            p.VerificationNote = null;
            p.RejectionReason = null;
            p.VerifiedById = adminId;
            p.CodeHash = codeHash;
            p.CodeExpiresAt = now.AddDays(CodeDays);
            p.CodeAttempts = 0;
        }

        public static void Approve(LawyerProfile p, string? adminId, string note, DateTime now)
        {
            ClearCode(p);
            p.RejectionReason = null;
            p.IsVerified = true;
            p.VerifiedAt = now;
            p.VerifiedUntil = now.AddMonths(ValidityMonths);
            p.VerifiedById = adminId;
            p.VerificationNote = note;
        }

        public static void Reject(LawyerProfile p, string adminId, string reason)
        {
            Reset(p);
            p.VerifiedById = adminId;
            p.RejectionReason = reason;
        }

        // L'avocat corrige ses informations : tout ce qui a été vérifié avant ne vaut plus.
        public static void Correct(LawyerProfile p, string barNumber, string section, string governorate)
        {
            Reset(p);
            p.BarNumber = barNumber;
            p.Section = section;
            p.Governorate = governorate;
        }

        private static void Reset(LawyerProfile p)
        {
            ClearCode(p);
            p.IsVerified = false;
            p.VerifiedAt = null;
            p.VerifiedUntil = null;
            p.VerifiedById = null;
            p.VerificationNote = null;
            p.RejectionReason = null;
        }

        private static void ClearCode(LawyerProfile p)
        {
            p.CodeHash = null;
            p.CodeExpiresAt = null;
            p.CodeAttempts = 0;
        }
    }
}
