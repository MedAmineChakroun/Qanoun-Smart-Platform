using System.ComponentModel.DataAnnotations;

namespace _9anoun_backend.DTO
{
    public class ForgotPasswordRequest
    {
        [Required, EmailAddress, StringLength(256)] public string Email { get; set; } = string.Empty;
    }

    public class ResetPasswordRequest
    {
        [Required, EmailAddress, StringLength(256)] public string Email { get; set; } = string.Empty;
        [Required, StringLength(2000)] public string Token { get; set; } = string.Empty;
        [Required, StringLength(100, MinimumLength = 8)] public string Password { get; set; } = string.Empty;
    }

    public class UpdateProfileRequest
    {
        [Required, StringLength(100, MinimumLength = 2)] public string FullName { get; set; } = string.Empty;
        public bool EmailNotifications { get; set; }
    }

    public class ChangePasswordRequest
    {
        [Required, StringLength(100)] public string CurrentPassword { get; set; } = string.Empty;
        [Required, StringLength(100, MinimumLength = 8)] public string NewPassword { get; set; } = string.Empty;
    }

    public class DeleteAccountRequest
    {
        [Required, StringLength(100)] public string Password { get; set; } = string.Empty;
        public bool DeletePosts { get; set; }
    }

    public class DomainsRequest
    {
        [Required] public string[] Domains { get; set; } = Array.Empty<string>();
    }
}
