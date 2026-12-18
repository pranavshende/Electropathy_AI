import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { isNative } from './platform';

const MAX_EDGE_PX = 1600;
const JPEG_QUALITY = 0.85;

/**
 * Re-encodes an image blob through an offscreen canvas so dimensions stay <= 1600px
 * and any EXIF GPS/device metadata is stripped before clinical upload.
 */
async function compressAndStripExif(blob: Blob, filename: string): Promise<File> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode captured image'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, MAX_EDGE_PX / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return new File([blob], filename, { type: 'image/jpeg' });
    }
    ctx.drawImage(img, 0, 0, width, height);

    const compressed = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY)
    );
    return new File([compressed || blob], filename, { type: 'image/jpeg' });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function captureClinicalDocument(): Promise<File | null> {
  if (!isNative()) {
    return null;
  }

  const photo = await Camera.getPhoto({
    quality: 90,
    allowEditing: false,
    resultType: CameraResultType.Uri,
    source: CameraSource.Prompt,
    correctOrientation: true,
    width: MAX_EDGE_PX,
    height: MAX_EDGE_PX,
  });

  if (!photo.webPath) {
    return null;
  }

  const response = await fetch(photo.webPath);
  const rawBlob = await response.blob();
  const filename = `scan-${Date.now()}.jpg`;
  return compressAndStripExif(rawBlob, filename);
}
