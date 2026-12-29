using System.ComponentModel.DataAnnotations;

namespace _9anoun_backend.DTO
{
    public class RegisterRequest
    {
        [Required, StringLength(100, MinimumLength = 2)] public string FullName { get; set; } = string.Empty;
        [Required, EmailAddress, StringLength(256)] public string Email { get; set; } = string.Empty;
        [Required, StringLength(100, MinimumLength = 8)] public string Password { get; set; } = string.Empty;
        [Required] public string Role { get; set; } = "Citoyen";   // "Citoyen" or "Lawyer"
        public string? BarNumber { get; set; }                      // required if Lawyer
        public string? Section { get; set; }                        // required if Lawyer : cassation | appel | stage
        public string? Governorate { get; set; }                    // required if Lawyer : tunis, sfax…
    }
}
