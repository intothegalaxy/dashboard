/**
 * Converts any uploaded image file (including animated GIF, animated WebP, APNG, PNG, JPG)
 * into a crisp, non-animated static sticker data URL resized to fit within `maxSize`.
 */
export async function convertFileToStaticSticker(
  file: File,
  maxSize = 192
): Promise<{ name: string; dataUrl: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const srcW = img.naturalWidth || img.width || maxSize;
    const srcH = img.naturalHeight || img.height || maxSize;
    const scale = Math.min(1, maxSize / Math.max(srcW, srcH));
    const dstW = Math.max(1, Math.round(srcW * scale));
    const dstH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = dstW;
    canvas.height = dstH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('브라우저 캔버스를 사용할 수 없습니다.');
    }

    ctx.clearRect(0, 0, dstW, dstH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // Drawing onto canvas captures a single static frame (stops GIF/WebP animation)
    ctx.drawImage(img, 0, 0, dstW, dstH);

    // Prefer lightweight WebP; falls back to PNG if unsupported (e.g. older iOS Safari)
    let dataUrl = canvas.toDataURL('image/webp', 0.85);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/png');
    }

    const baseName = file.name.replace(/\.[^.]+$/, '').slice(0, 24) || '스티커';
    return { name: baseName, dataUrl };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('이미지를 읽을 수 없습니다.'));
    img.src = src;
  });
}

export function estimateStickerBytes(dataUrls: string[]): number {
  let total = 0;
  for (const url of dataUrls) {
    total += url.length;
  }
  return total;
}
