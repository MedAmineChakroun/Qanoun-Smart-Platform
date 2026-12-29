using _9anoun_backend.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace _9anoun_backend.Controllers;

// Images des photos de profil. Une balise <img> n'envoie pas de jeton : c'est l'identifiant, impossible à deviner,
// qui protège la photo. L'API ne le donne qu'au titulaire, à l'administrateur et, pour un avocat, sur ses réponses au forum.
[ApiController]
[Route("api/photos")]
public class PhotosController : ControllerBase
{
    private readonly AppDbContext _db;

    public PhotosController(AppDbContext db) => _db = db;

    // GET /api/photos/{id} : une nouvelle photo a un nouvel identifiant, le navigateur peut donc garder celle-ci.
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Get(Guid id)
    {
        var data = await _db.UserPhotos.AsNoTracking().Where(p => p.Id == id).Select(p => p.Data).FirstOrDefaultAsync();
        if (data is null) return NotFound();
        Response.Headers["Cache-Control"] = "private, max-age=86400";
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        return File(data, "image/jpeg");
    }
}
