namespace _9anoun_backend.Services
{
    // Contrôle d'une photo reçue, sans base de données. Le site l'a déjà recadrée et réduite : ici, on refuse tout le reste.
    public static class PhotoFile
    {
        public const int MaxBytes = 400_000;
        public const int MaxSide = 1024;   // pixels

        // null si le fichier dépasse MaxBytes : la lecture s'arrête, quelle que soit la taille annoncée.
        public static async Task<byte[]?> ReadAsync(Stream body, CancellationToken ct = default)
        {
            using var buffer = new MemoryStream();
            var chunk = new byte[16_384];
            int read;
            while ((read = await body.ReadAsync(chunk.AsMemory(), ct)) > 0)
            {
                if (buffer.Length + read > MaxBytes) return null;
                buffer.Write(chunk, 0, read);
            }
            return buffer.ToArray();
        }

        // Vraie image JPEG, de 1 à MaxSide pixels de côté. Les dimensions sont lues dans l'en-tête, sans décoder l'image.
        public static bool IsValid(byte[] d)
        {
            if (d.Length < 100 || d[0] != 0xFF || d[1] != 0xD8 || d[^2] != 0xFF || d[^1] != 0xD9) return false;
            var i = 2;
            while (i + 9 < d.Length)
            {
                if (d[i] != 0xFF) return false;
                var marker = d[i + 1];
                if (marker == 0xFF) { i++; continue; }                  // octet de remplissage
                var length = (d[i + 2] << 8) + d[i + 3];
                if (marker == 0xDA || length < 2) return false;         // l'image commence sans dimensions
                if (marker is >= 0xC0 and <= 0xCF and not (0xC4 or 0xC8 or 0xCC))
                {
                    var height = (d[i + 5] << 8) + d[i + 6];
                    var width = (d[i + 7] << 8) + d[i + 8];
                    return width is > 0 and <= MaxSide && height is > 0 and <= MaxSide;
                }
                i += 2 + length;
            }
            return false;
        }
    }
}
