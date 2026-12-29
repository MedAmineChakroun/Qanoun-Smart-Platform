using System.Net;
using System.Net.Mail;
using System.Text;
using System.Threading.Channels;
using Microsoft.Extensions.Options;

namespace _9anoun_backend.Services
{
    public record EmailMessage(string To, string Subject, string Body);

    // File d'attente : une page répond tout de suite, l'e-mail part ensuite. Elle est en mémoire :
    // un message pas encore envoyé est perdu si l'API s'arrête.
    public class EmailQueue
    {
        private readonly Channel<EmailMessage> _channel = Channel.CreateBounded<EmailMessage>(5000);

        // Faux si la file est pleine.
        public bool Add(EmailMessage message) => _channel.Writer.TryWrite(message);

        public IAsyncEnumerable<EmailMessage> ReadAllAsync(CancellationToken ct) => _channel.Reader.ReadAllAsync(ct);
    }

    // Envoie UN message. Trois modes :
    //   smtp    -> service configuré par 5-emails.bat ;
    //   dossier -> pas de service, en développement : le message est écrit dans e-mails-de-test/ ;
    //   aucun   -> pas de service, hors développement : rien ne part, une erreur est écrite dans le journal.
    public class EmailTransport
    {
        public const string Folder = "e-mails-de-test";
        private static int _counter;

        private readonly EmailOptions _options;
        private readonly IHostEnvironment _env;

        public EmailTransport(IOptions<EmailOptions> options, IHostEnvironment env)
        {
            _options = options.Value;
            _env = env;
        }

        public string Mode => _options.IsConfigured ? "smtp" : _env.IsDevelopment() ? "dossier" : "aucun";

        public async Task SendAsync(EmailMessage message, CancellationToken ct = default)
        {
            switch (Mode)
            {
                case "smtp":
                    await SendSmtpAsync(message, ct);
                    break;
                case "dossier":
                    await WriteFileAsync(message, ct);
                    break;
                default:
                    throw new InvalidOperationException("Aucun service d'e-mail n'est configuré (5-emails.bat).");
            }
        }

        private async Task SendSmtpAsync(EmailMessage message, CancellationToken ct)
        {
            using var mail = new MailMessage
            {
                From = new MailAddress(_options.From!, _options.FromName, Encoding.UTF8),
                Subject = message.Subject,
                SubjectEncoding = Encoding.UTF8,
                Body = message.Body,
                BodyEncoding = Encoding.UTF8,
                IsBodyHtml = false
            };
            mail.To.Add(new MailAddress(message.To));

            // EnableSsl : la connexion passe en chiffré (STARTTLS, port 587). Le port 465 n'est pas géré par SmtpClient.
            using var client = new SmtpClient(_options.Host, _options.Port)
            {
                EnableSsl = true,
                UseDefaultCredentials = false,
                Credentials = new NetworkCredential(_options.User, _options.Password)
            };
            await client.SendMailAsync(mail, ct);
        }

        private async Task WriteFileAsync(EmailMessage message, CancellationToken ct)
        {
            var folder = Path.Combine(_env.ContentRootPath, Folder);
            Directory.CreateDirectory(folder);
            var number = Interlocked.Increment(ref _counter);
            var file = Path.Combine(folder, $"{DateTime.Now:yyyyMMdd-HHmmss}-{number:D3}.txt");
            var text = $"À : {message.To}\r\nObjet : {message.Subject}\r\n\r\n{message.Body.ReplaceLineEndings("\r\n")}\r\n";
            await File.WriteAllTextAsync(file, text, new UTF8Encoding(true), ct);
        }
    }

    // Vide la file en arrière-plan. Un échec est noté dans le journal et n'arrête jamais l'API.
    public class EmailSender : BackgroundService
    {
        private readonly EmailQueue _queue;
        private readonly EmailTransport _transport;
        private readonly ILogger<EmailSender> _log;

        public EmailSender(EmailQueue queue, EmailTransport transport, ILogger<EmailSender> log)
        {
            _queue = queue;
            _transport = transport;
            _log = log;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            await foreach (var message in _queue.ReadAllAsync(stoppingToken))
            {
                for (var attempt = 1; attempt <= 2; attempt++)
                {
                    try
                    {
                        await _transport.SendAsync(message, stoppingToken);
                        break;
                    }
                    catch (Exception e) when (!stoppingToken.IsCancellationRequested)
                    {
                        // Ni l'adresse ni le texte dans le journal : le message peut contenir un lien secret.
                        _log.LogError("E-mail « {Subject} » non envoyé (essai {Attempt}/2) : {Error}", message.Subject, attempt, e.Message);
                        if (attempt == 1) await Task.Delay(TimeSpan.FromSeconds(5), stoppingToken);
                    }
                }
            }
        }
    }
}
