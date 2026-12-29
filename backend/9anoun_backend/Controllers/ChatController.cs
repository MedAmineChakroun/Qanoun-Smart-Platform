using System.Net;
using System.Net.Http.Json;
using _9anoun_backend.DTO;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace _9anoun_backend.Controllers;

// Chat juridique : le frontend appelle cette route (jeton ASP.NET déjà validé par [Authorize]),
// qui transmet la question au service d'IA (FastAPI + RAG, dossier ia/) avec une clé de service.
// Le navigateur ne parle jamais directement au service d'IA.
[ApiController]
[Route("api/chat")]
[Authorize]
public class ChatController : ControllerBase
{
    private readonly IHttpClientFactory _http;
    private readonly IConfiguration _config;
    private readonly ILogger<ChatController> _log;

    public ChatController(IHttpClientFactory http, IConfiguration config, ILogger<ChatController> log)
    {
        _http = http;
        _config = config;
        _log = log;
    }

    // POST /api/chat/ask { question, conversation_id, history: [{ question, answer }] } -> { answer, sources, lang, mode }
    // "chat" (Program.cs) : un utilisateur ne peut avoir qu'une question en cours (sinon 429).
    [EnableRateLimiting("chat")]
    [HttpPost("ask")]
    public async Task<IActionResult> Ask(AskRequest request, CancellationToken ct)
    {
        var apiKey = _config["AiService:ApiKey"];
        if (string.IsNullOrWhiteSpace(apiKey))
        {
            _log.LogError("AiService:ApiKey n'est pas configurée.");
            return StatusCode(500, new { errors = new[] { "AI service key is not configured." } });
        }

        using var message = new HttpRequestMessage(HttpMethod.Post, "ask")
        {
            Content = JsonContent.Create(new
            {
                question = request.Question.Trim(),
                conversation_id = request.ConversationId,
                history = request.History.Select(turn => new { question = turn.Question, answer = turn.Answer })
            })
        };
        message.Headers.Add("X-Api-Key", apiKey);

        HttpResponseMessage response;
        try
        {
            response = await _http.CreateClient("ai").SendAsync(message, ct);
        }
        catch (TaskCanceledException) when (!ct.IsCancellationRequested)
        {
            // délai du HttpClient dépassé : le modèle est trop lent
            return StatusCode(504, new { errors = new[] { "The AI service took too long to answer." } });
        }
        catch (HttpRequestException ex)
        {
            _log.LogWarning(ex, "Service d'IA injoignable.");
            return StatusCode(502, new { errors = new[] { "The AI service is unreachable." } });
        }

        using (response)
        {
            if (response.IsSuccessStatusCode)
            {
                // on renvoie tel quel le JSON { answer, sources, lang, mode }
                var json = await response.Content.ReadAsStringAsync(ct);
                return Content(json, "application/json");
            }

            // La question de l'utilisateur n'est jamais écrite dans les journaux.
            _log.LogWarning("Service d'IA : réponse {Status}.", (int)response.StatusCode);
            return response.StatusCode switch
            {
                HttpStatusCode.TooManyRequests => StatusCode(429, new { errors = new[] { "The AI service is busy." } }),
                HttpStatusCode.UnprocessableEntity or HttpStatusCode.BadRequest =>
                    BadRequest(new { errors = new[] { "The question was rejected by the AI service." } }),
                // 401 de l'IA = clé de service fausse (problème de configuration, pas de l'utilisateur) ; 503 = service en cours de démarrage
                _ => StatusCode(502, new { errors = new[] { "The AI service failed." } })
            };
        }
    }
}
