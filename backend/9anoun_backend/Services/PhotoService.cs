using _9anoun_backend.Data;
using _9anoun_backend.Models;
using Microsoft.EntityFrameworkCore;

namespace _9anoun_backend.Services
{
    // Photo de profil : une par compte. ApplicationUser.PhotoId en garde l'identifiant pour l'afficher à côté du nom.
    public class PhotoService
    {
        private readonly AppDbContext _db;

        public PhotoService(AppDbContext db) => _db = db;

        // null si deux envois se croisent : l'index unique a refusé le second.
        public async Task<Guid?> SetAsync(string userId, byte[] data)
        {
            await using var transaction = await _db.Database.BeginTransactionAsync();
            await _db.UserPhotos.Where(p => p.UserId == userId).ExecuteDeleteAsync();
            var photo = new UserPhoto { UserId = userId, Data = data };
            _db.UserPhotos.Add(photo);
            try
            {
                await _db.SaveChangesAsync();
            }
            catch (DbUpdateException)
            {
                return null;
            }
            await SetIdAsync(userId, photo.Id);
            await transaction.CommitAsync();
            return photo.Id;
        }

        public async Task RemoveAsync(string userId)
        {
            await SetIdAsync(userId, null);
            await _db.UserPhotos.Where(p => p.UserId == userId).ExecuteDeleteAsync();
        }

        private Task<int> SetIdAsync(string userId, Guid? id) =>
            _db.Users.Where(u => u.Id == userId).ExecuteUpdateAsync(s => s.SetProperty(u => u.PhotoId, id));
    }
}
