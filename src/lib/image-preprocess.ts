/**
 * Client-side Image Preprocessing (PRD §14):
 * - Auto-resize large mobile photos while preserving handwriting detail
 * - Optional manual rotation
 * - Enhanced version: contrast boost + shadow reduction + mild brightness normalization
 * - Keeps original version intact so lecturer can toggle Original | Enhanced
 */
export interface PreprocessedImage {
  originalBase64: string;
  enhancedBase64: string;
  mimeType: string;
  filename: string;
  previewUrl: string;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Format gambar tidak dapat dirender di browser.'));
    img.src = src;
  });
}

export async function preprocessAnswerFile(
  file: File,
  rotateDeg: 0 | 90 | 180 | 270 = 0
): Promise<PreprocessedImage> {
  const dataUrl = await readFileAsDataUrl(file);
  const rawBase64 = dataUrl.split(',')[1] || '';

  // Non-raster files (PDF / HEIC if unsupported by browser canvas) pass through cleanly
  if (
    file.type === 'application/pdf' ||
    file.name.toLowerCase().endsWith('.pdf') ||
    file.name.toLowerCase().endsWith('.heic')
  ) {
    return {
      originalBase64: rawBase64,
      enhancedBase64: rawBase64,
      mimeType: file.type || 'application/octet-stream',
      filename: file.name,
      previewUrl: dataUrl,
    };
  }

  try {
    const img = await loadImage(dataUrl);
    const maxDim = 1800;
    let width = img.naturalWidth;
    let height = img.naturalHeight;
    if (width > maxDim || height > maxDim) {
      const scale = maxDim / Math.max(width, height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    }

    const rotated = rotateDeg === 90 || rotateDeg === 270;
    const canvasW = rotated ? height : width;
    const canvasH = rotated ? width : height;

    // 1. Original (resized + rotated)
    const origCanvas = document.createElement('canvas');
    origCanvas.width = canvasW;
    origCanvas.height = canvasH;
    const origCtx = origCanvas.getContext('2d');
    if (!origCtx) throw new Error('Canvas tidak tersedia');

    origCtx.save();
    origCtx.translate(canvasW / 2, canvasH / 2);
    origCtx.rotate((rotateDeg * Math.PI) / 180);
    origCtx.drawImage(img, -width / 2, -height / 2, width, height);
    origCtx.restore();

    const originalDataUrl = origCanvas.toDataURL('image/jpeg', 0.88);

    // 2. Enhanced (shadow reduction + contrast boost for handwritten ink)
    const enhCanvas = document.createElement('canvas');
    enhCanvas.width = canvasW;
    enhCanvas.height = canvasH;
    const enhCtx = enhCanvas.getContext('2d');
    if (!enhCtx) throw new Error('Canvas tidak tersedia');

    enhCtx.drawImage(origCanvas, 0, 0);
    const imgData = enhCtx.getImageData(0, 0, canvasW, canvasH);
    const d = imgData.data;

    // Auto-level contrast + gentle shadow lift
    const contrast = 1.24;
    const brightness = 10;
    for (let i = 0; i < d.length; i += 4) {
      let r = (d[i] - 128) * contrast + 128 + brightness;
      let g = (d[i + 1] - 128) * contrast + 128 + brightness;
      let b = (d[i + 2] - 128) * contrast + 128 + brightness;

      // Lift light paper background slightly to reduce uneven camera shadow
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum > 185) {
        r = Math.min(255, r + 14);
        g = Math.min(255, g + 14);
        b = Math.min(255, b + 14);
      }

      d[i] = Math.max(0, Math.min(255, r));
      d[i + 1] = Math.max(0, Math.min(255, g));
      d[i + 2] = Math.max(0, Math.min(255, b));
    }
    enhCtx.putImageData(imgData, 0, 0);

    const enhancedDataUrl = enhCanvas.toDataURL('image/jpeg', 0.9);

    return {
      originalBase64: originalDataUrl.split(',')[1] || rawBase64,
      enhancedBase64: enhancedDataUrl.split(',')[1] || rawBase64,
      mimeType: 'image/jpeg',
      filename: file.name,
      previewUrl: enhancedDataUrl,
    };
  } catch {
    return {
      originalBase64: rawBase64,
      enhancedBase64: rawBase64,
      mimeType: file.type || 'image/jpeg',
      filename: file.name,
      previewUrl: dataUrl,
    };
  }
}
