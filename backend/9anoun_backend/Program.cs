using System.Security.Claims;
using System.Text;
using System.Threading.RateLimiting;
using _9anoun_backend.Data;
using _9anoun_backend.Models;
using _9anoun_backend.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;

var builder = WebApplication.CreateBuilder(args);

// « dotnet run -- creer-admin » (4-administrateur.bat) : crée un administrateur puis s'arrête, sans ouvrir de port.
var createAdmin = args.Contains(AdminCommand.Name);
if (createAdmin) builder.Logging.ClearProviders();   // sinon le journal se mélange aux questions posées à l'écran

// « dotnet run -- tester-email adresse » (5-emails.bat) : envoie un message d'essai puis s'arrête.
var testEmail = args.Contains(EmailCommand.Name);
if (testEmail) builder.Logging.ClearProviders();

// CORS - Allow React frontend
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowReact", policy =>
    {
        policy
            .WithOrigins((builder.Configuration["Site:Url"] ?? "http://localhost:5173").TrimEnd('/'))
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

// Database
builder.Services.AddDbContext<AppDbContext>(o =>
    o.UseSqlServer(
        builder.Configuration.GetConnectionString("Default")
    ));

// Identity
builder.Services.AddIdentity<ApplicationUser, IdentityRole>(o =>
{
    o.Password.RequiredLength = 8;
    o.User.RequireUniqueEmail = true;

    // cinq mots de passe faux de suite : compte bloqué 15 minutes
    o.Lockout.AllowedForNewUsers = true;
    o.Lockout.MaxFailedAccessAttempts = 5;
    o.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
})
.AddEntityFrameworkStores<AppDbContext>()
.AddDefaultTokenProviders();

// lien « mot de passe oublié » : une heure (un jour par défaut)
builder.Services.Configure<DataProtectionTokenProviderOptions>(o => o.TokenLifespan = TimeSpan.FromHours(1));

// JWT : la clé n'est jamais dans le dépôt. Elle est lue dans les « user-secrets » (créée par le script d'installation).
var jwt = builder.Configuration.GetSection("Jwt");
if ((jwt["Key"] ?? string.Empty).Length < 32)
{
    throw new InvalidOperationException(
        "Jwt:Key est absente ou trop courte (32 caractères au moins). Lancez 1-installer.bat, ou : " +
        "dotnet user-secrets set \"Jwt:Key\" \"<clé aléatoire>\"");
}

builder.Services.AddAuthentication(o =>
{
    o.DefaultAuthenticateScheme =
        JwtBearerDefaults.AuthenticationScheme;

    o.DefaultChallengeScheme =
        JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(o =>
{
    o.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidateAudience = true,
        ValidateLifetime = true,
        ValidateIssuerSigningKey = true,

        ValidIssuer = jwt["Issuer"],
        ValidAudience = jwt["Audience"],

        IssuerSigningKey = new SymmetricSecurityKey(
            Encoding.UTF8.GetBytes(jwt["Key"]!)
        )
    };

    // Un jeton vaut 60 minutes. On vérifie donc dans la base que le compte existe toujours, qu'il n'est pas suspendu
    // et que son mot de passe n'a pas changé depuis : sinon la personne resterait connectée jusqu'à une heure.
    o.Events = new JwtBearerEvents
    {
        OnTokenValidated = async context =>
        {
            var id = context.Principal?.FindFirstValue(ClaimTypes.NameIdentifier);
            var stamp = context.Principal?.FindFirstValue(TokenService.StampClaim);
            var db = context.HttpContext.RequestServices.GetRequiredService<AppDbContext>();
            var valid = stamp is not null && await db.Users.AnyAsync(u =>
                u.Id == id && u.SecurityStamp == stamp && u.SuspendedAt == null && u.DeletedAt == null);
            if (!valid) context.Fail("Session annulée.");
        }
    };
});

// Services
builder.Services.AddScoped<TokenService>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<AccountService>();
builder.Services.AddScoped<ForumCleaner>();
builder.Services.AddScoped<PhotoService>();

// E-mails : une file, vidée en arrière-plan
builder.Services.Configure<EmailOptions>(builder.Configuration.GetSection("Email"));
builder.Services.AddSingleton<EmailQueue>();
builder.Services.AddSingleton<EmailTransport>();
builder.Services.AddSingleton<EmailTemplates>();
builder.Services.AddSingleton<EmailCooldown>();
builder.Services.AddHostedService<EmailSender>();


// appels vers le service d'IA (FastAPI, dossier ia/). Le navigateur ne le contacte jamais.
builder.Services.AddHttpClient("ai", client =>
{
    client.BaseAddress = new Uri(builder.Configuration["AiService:BaseUrl"] ?? "http://127.0.0.1:8000/");
    client.Timeout = TimeSpan.FromSeconds(270);   // le modèle tourne sur processeur : jusqu'à ~2 minutes par réponse
});

// une question à la fois par utilisateur (le modèle d'IA ne traite qu'une requête à la fois).
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("chat", httpContext => RateLimitPartition.GetConcurrencyLimiter(
        httpContext.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? "anonymous",
        _ => new ConcurrencyLimiterOptions { PermitLimit = 1, QueueLimit = 0 }));

    // connexion, inscription, mot de passe, lettre : 30 demandes par minute et par adresse IP
    options.AddPolicy("auth", httpContext => RateLimitPartition.GetFixedWindowLimiter(
        httpContext.Connection.RemoteIpAddress?.ToString() ?? "inconnue",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 30, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
});

// Controllers + Swagger
builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();

builder.Services.AddSwaggerGen(c =>
{
    c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header
    });

    c.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme
            {
                Reference = new OpenApiReference
                {
                    Type = ReferenceType.SecurityScheme,
                    Id = "Bearer"
                }
            },
            Array.Empty<string>()
        }
    });
});

var app = builder.Build();

if (testEmail)
{
    Environment.ExitCode = await EmailCommand.RunAsync(app.Services, args);
    return;
}

// Swagger
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

// Middleware
// en développement le frontend appelle http://localhost:5290 ; une redirection vers https
// ferait échouer la requête préalable (CORS) du navigateur.
if (!app.Environment.IsDevelopment())
{
    app.UseHttpsRedirection();
}

app.UseCors("AllowReact");

app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();   // après l'authentification (la limite est par utilisateur)

app.MapControllers();

// En développement : la base et ses tables sont créées ou mises à jour au démarrage (inutile de lancer dotnet ef).
if (app.Environment.IsDevelopment())
{
    using var scope = app.Services.CreateScope();
    await scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.MigrateAsync();
}

// Seed Identity roles
await DbSeeder.SeedRolesAsync(app.Services);

if (createAdmin)
{
    Environment.ExitCode = await AdminCommand.RunAsync(app.Services);
    return;
}

app.Run();
