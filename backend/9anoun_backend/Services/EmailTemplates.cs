namespace _9anoun_backend.Services
{
    // Textes des e-mails, en français puis en arabe : la langue de l'utilisateur n'est pas enregistrée dans son compte.
    // Texte simple, sans HTML : rien de ce qu'écrit un utilisateur ne peut devenir du code.
    public class EmailTemplates
    {
        private const string Separator = "\n\n----------------------------------------\n\n";
        private readonly string _site;

        public EmailTemplates(IConfiguration config) => _site = (config["Site:Url"] ?? "http://localhost:5173").TrimEnd('/');

        // Les secrets sont placés après « # » : le navigateur ne les envoie à aucun serveur.
        public EmailMessage PasswordReset(string to, string token) => Build(to,
            "Qanoun-AI : nouveau mot de passe / كلمة مرور جديدة",
            "Bonjour,\n\nVous avez demandé un nouveau mot de passe. Ouvrez ce lien, valable une heure :\n{0}\n\n" +
            "Si vous n'avez rien demandé, ignorez ce message : votre mot de passe ne change pas.",
            "مرحباً،\n\nلقد طلبت كلمة مرور جديدة. افتح هذا الرابط، وهو صالح لمدة ساعة:\n{0}\n\n" +
            "إذا لم تطلب ذلك، تجاهل هذه الرسالة: لن تتغيّر كلمة مرورك.",
            $"{_site}/nouveau-mot-de-passe#email={Uri.EscapeDataString(to)}&token={Uri.EscapeDataString(token)}");

        public EmailMessage PasswordChanged(string to) => Build(to,
            "Qanoun-AI : mot de passe modifié / تم تغيير كلمة المرور",
            "Bonjour,\n\nLe mot de passe de votre compte vient d'être modifié. Les autres appareils ont été déconnectés.\n\n" +
            "Si ce n'est pas vous, choisissez tout de suite un nouveau mot de passe :\n{0}",
            "مرحباً،\n\nتم تغيير كلمة مرور حسابك. تم قطع الاتصال من الأجهزة الأخرى.\n\n" +
            "إذا لم تكن أنت من قام بذلك، اختر فوراً كلمة مرور جديدة:\n{0}",
            $"{_site}/mot-de-passe-oublie");

        public EmailMessage NewAnswer(string to, string title, int questionId) => Build(to,
            "Qanoun-AI : un avocat a répondu / أجاب محامٍ عن سؤالك",
            "Bonjour,\n\nUn avocat vérifié a répondu à votre question « {1} » :\n{0}\n\n" +
            "Pour ne plus recevoir ces messages, décochez les notifications dans votre profil.",
            "مرحباً،\n\nأجاب محامٍ موثّق عن سؤالك « {1} »:\n{0}\n\n" +
            "لإيقاف هذه الرسائل، ألغِ الإشعارات من ملفك الشخصي.",
            $"{_site}/forum/{questionId}", OneLine(title));

        public EmailMessage LawyerCode(string to, string name, string code, DateTime until) => Build(to,
            "Qanoun-AI : code de vérification / رمز التثبّت",
            "Bonjour,\n\nUn compte d'avocat au nom de {1} a été créé sur Qanoun-AI. Si c'est vous, connectez-vous et saisissez ce code : {2}\n{0}\n" +
            "Il est valable jusqu'au {3}.\n\nSi vous n'avez pas créé ce compte, ne donnez ce code à personne et ignorez ce message.",
            "مرحباً،\n\nتم إنشاء حساب محامٍ باسم {1} على منصة Qanoun-AI. إذا كنت أنت، سجّل الدخول وأدخل هذا الرمز: {2}\n{0}\n" +
            "وهو صالح إلى غاية {3}.\n\nإذا لم تنشئ هذا الحساب، لا تعطِ الرمز لأي شخص وتجاهل هذه الرسالة.",
            $"{_site}/avocat/verification", OneLine(name), code, until.ToString("dd/MM/yyyy"));

        public EmailMessage NewsletterConfirm(string to, Guid token) => Build(to,
            "Qanoun-AI : confirmez votre abonnement / أكّد اشتراكك",
            "Bonjour,\n\nPour recevoir la lettre d'information de Qanoun-AI, confirmez votre adresse :\n{0}\n\n" +
            "Si vous n'avez rien demandé, ignorez ce message : vous ne recevrez rien.",
            "مرحباً،\n\nلتلقّي النشرة الإخبارية لمنصة Qanoun-AI، أكّد عنوانك:\n{0}\n\n" +
            "إذا لم تطلب ذلك، تجاهل هذه الرسالة: لن يصلك شيء.",
            $"{_site}/lettre#confirmer={token:N}");

        // Lettre écrite par l'administrateur : son texte tel quel, puis le lien de désabonnement.
        public EmailMessage Newsletter(string to, string subject, string body, Guid token) => new(to, OneLine(subject),
            $"{body.Trim()}{Separator}Se désabonner / إلغاء الاشتراك :\n{_site}/lettre#desabonner={token:N}\n");

        public EmailMessage Test(string to) => new(to, "Qanoun-AI : essai réussi",
            "Bonjour,\n\nCe message confirme que Qanoun-AI peut envoyer des e-mails.\n");

        private static EmailMessage Build(string to, string subject, string fr, string ar, params string[] values) =>
            new(to, subject, string.Format(fr, values) + Separator + string.Format(ar, values) + "\n");

        private static string OneLine(string text) => string.Join(' ', text.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
    }
}
