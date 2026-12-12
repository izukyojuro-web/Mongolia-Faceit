/**
 * Client-side avatar image processor:
 * Validates PNG/JPEG/WEBP/GIF files, center-crops to a square,
 * and compresses down to 256x256 JPEG/WebP data URL for fast sync.
 */
export async function processAvatarFile(
  file: File,
  isMn: boolean
): Promise<{ ok: true; dataUrl: string } | { ok: false; error: string }> {
  const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);
  if (!allowedTypes.has(file.type.toLowerCase())) {
    return {
      ok: false,
      error: isMn
        ? 'Зөвхөн PNG, JPG, WEBP эсвэл GIF зураг оруулна уу.'
        : 'Please upload a PNG, JPG, WEBP, or GIF image.',
    };
  }
  if (file.size > 10 * 1024 * 1024) {
    return {
      ok: false,
      error: isMn ? 'Зургийн хэмжээ 10MB-аас бага байх ёстой.' : 'Image file must be under 10MB.',
    };
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => {
      resolve({
        ok: false,
        error: isMn ? 'Зураг уншиж чадсангүй.' : 'Could not read image file.',
      });
    };
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        resolve({
          ok: false,
          error: isMn ? 'Зураг хоосон байна.' : 'Empty image file.',
        });
        return;
      }

      // Preserve animated GIF directly if small enough
      if (file.type.toLowerCase() === 'image/gif' && rawUrl.length <= 550_000) {
        resolve({ ok: true, dataUrl: rawUrl });
        return;
      }

      const img = new Image();
      img.onerror = () => {
        resolve({
          ok: false,
          error: isMn ? 'Зургийн формат буруу байна.' : 'Invalid image file.',
        });
      };
      img.onload = () => {
        const targetSize = 256;
        const canvas = document.createElement('canvas');
        canvas.width = targetSize;
        canvas.height = targetSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            ok: false,
            error: isMn ? 'Зураг боловсруулж чадсангүй.' : 'Could not process image.',
          });
          return;
        }

        const minSide = Math.min(img.width, img.height);
        const sx = Math.max(0, (img.width - minSide) / 2);
        const sy = Math.max(0, (img.height - minSide) / 2);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize);

        let dataUrl = canvas.toDataURL('image/webp', 0.88);
        if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 400_000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        }
        resolve({ ok: true, dataUrl });
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Client-side scoreboard proof screenshot processor:
 * Validates PNG/JPEG/WEBP/GIF files and scales down proportionally to max 1280px wide
 * without cropping so scoreboard rows remain sharp.
 */
export async function processProofScreenshotFile(
  file: File,
  isMn: boolean
): Promise<{ ok: true; dataUrl: string } | { ok: false; error: string }> {
  const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);
  if (!allowedTypes.has(file.type.toLowerCase())) {
    return {
      ok: false,
      error: isMn
        ? 'Зөвхөн PNG, JPG, WEBP эсвэл GIF зураг оруулна уу.'
        : 'Please upload a PNG, JPG, WEBP, or GIF screenshot.',
    };
  }
  if (file.size > 12 * 1024 * 1024) {
    return {
      ok: false,
      error: isMn ? 'Зургийн хэмжээ 12MB-аас бага байх ёстой.' : 'Screenshot must be under 12MB.',
    };
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => {
      resolve({
        ok: false,
        error: isMn ? 'Зураг уншиж чадсангүй.' : 'Could not read screenshot file.',
      });
    };
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        resolve({
          ok: false,
          error: isMn ? 'Зураг хоосон байна.' : 'Empty screenshot file.',
        });
        return;
      }

      const img = new Image();
      img.onerror = () => {
        resolve({
          ok: false,
          error: isMn ? 'Зургийн формат буруу байна.' : 'Invalid screenshot format.',
        });
      };
      img.onload = () => {
        const maxWidth = 1280;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            ok: false,
            error: isMn ? 'Зураг боловсруулж чадсангүй.' : 'Could not process screenshot.',
          });
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        let dataUrl = canvas.toDataURL('image/webp', 0.82);
        if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 900_000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        }
        if (dataUrl.length > 1_400_000) {
          resolve({
            ok: false,
            error: isMn
              ? 'Зургийн хэмжээ хэт том байна. Арай жижиг screenshot оруулна уу.'
              : 'Processed screenshot is still too large. Try a smaller image.',
          });
          return;
        }
        resolve({ ok: true, dataUrl });
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}
