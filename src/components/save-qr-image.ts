import { Platform } from 'react-native';

/** Saving a QR code as a picture works in the browser; in the app a screenshot does the job. */
export const canSaveQrImage = Platform.OS === 'web';

/**
 * Downloads the QR code inside `container` (the DOM element around a react-native-qrcode-svg code)
 * as a PNG: white background with a margin, so scanners read it, and a caption underneath for
 * printing. Web only; the SVG is drawn onto a canvas because the QR libraries can't export there.
 */
export async function saveQrImage(container: unknown, fileName: string, caption: string, size = 1024) {
  if (!canSaveQrImage || !(container instanceof HTMLElement)) return;
  const svg = container.querySelector('svg');
  if (!svg) return;

  const image = new Image();
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  await image.decode();

  const margin = Math.round(size / 8);
  const captionHeight = caption ? Math.round(size / 8) : 0;
  const canvas = document.createElement('canvas');
  canvas.width = size + 2 * margin;
  canvas.height = size + 2 * margin + captionHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Sharp modules when the small on-screen SVG is scaled up
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, margin, margin, size, size);
  if (caption) {
    ctx.fillStyle = '#000000';
    ctx.font = `${Math.round(size / 18)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(caption, canvas.width / 2, size + margin + captionHeight / 2, canvas.width - margin);
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
