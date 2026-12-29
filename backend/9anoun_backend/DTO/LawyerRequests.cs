using System.ComponentModel.DataAnnotations;

namespace _9anoun_backend.DTO
{
    // L'avocat corrige les informations que l'administrateur compare avec l'annuaire de l'Ordre.
    public class CorrectLawyerRequest
    {
        [Required, StringLength(50)] public string BarNumber { get; set; } = string.Empty;
        [Required] public string Section { get; set; } = string.Empty;
        [Required] public string Governorate { get; set; } = string.Empty;
    }

    public class ConfirmCodeRequest
    {
        [Required, StringLength(20)] public string Code { get; set; } = string.Empty;
    }

    // Approbation sans code : la note dit comment l'identité a été vérifiée.
    public class ApproveLawyerRequest
    {
        [Required, StringLength(500, MinimumLength = 10)] public string Note { get; set; } = string.Empty;
    }

    public class RejectLawyerRequest
    {
        [Required, StringLength(500, MinimumLength = 10)] public string Reason { get; set; } = string.Empty;
    }
}
