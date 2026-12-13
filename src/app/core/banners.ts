/** Banners a group admin can pick, drawn as SVG in public/banners/. */
export const PRESET_BANNERS = [
  { id: 'mosaique', label: 'Mosaïque' },
  { id: 'sport', label: 'Sport' },
  { id: 'musique', label: 'Musique' },
  { id: 'theatre', label: 'Théâtre' },
  { id: 'amis', label: 'Entre amis' },
  { id: 'anniversaire', label: 'Anniversaire' },
  { id: 'jeux', label: 'Jeux' },
  { id: 'vacances', label: 'Vacances' },
  { id: 'montagnes', label: 'Montagnes' },
  { id: 'nuit-etoilee', label: 'Nuit étoilée' },
] as const;

export const DEFAULT_BANNER = 'mosaique';
/** Value of Group.banner when the admin uploaded their own image. */
export const CUSTOM_BANNER = 'custom';

export function presetBannerSrc(id: string): string {
  const known = PRESET_BANNERS.some((banner) => banner.id === id);
  return `banners/${known ? id : DEFAULT_BANNER}.svg`;
}

/** Uploaded banners are stored as a JPEG data URL, so they must stay small. */
export const MAX_BANNER_CHARS = 700_000;
const WIDTH = 1600;
const HEIGHT = 400;

/**
 * Crops the picture to the banner's shape (centered), scales it to 1600×400
 * and compresses it as JPEG until it fits in MAX_BANNER_CHARS.
 */
export async function resizeBanner(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Choisis un fichier image (JPEG, PNG, WebP…).');
  }
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('Cette image ne peut pas être lue.');
  });
  const scale = Math.max(WIDTH / bitmap.width, HEIGHT / bitmap.height);
  const sourceWidth = WIDTH / scale;
  const sourceHeight = HEIGHT / scale;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Ton navigateur ne permet pas de redimensionner l’image.');
  }
  context.drawImage(
    bitmap,
    (bitmap.width - sourceWidth) / 2,
    (bitmap.height - sourceHeight) / 2,
    sourceWidth,
    sourceHeight,
    0,
    0,
    WIDTH,
    HEIGHT,
  );
  bitmap.close();
  for (const quality of [0.85, 0.75, 0.65, 0.5, 0.4]) {
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= MAX_BANNER_CHARS) {
      return dataUrl;
    }
  }
  throw new Error('Cette image est trop détaillée, essaie une autre image.');
}
