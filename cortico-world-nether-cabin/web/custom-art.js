// Shared allowlist, validation and URL helpers for Wooden Cabin custom artwork.
// Cabin scope covers 12 slots: wallpaper, portal, and all 10 customizable block art slots.

export const BLOCK_ART_SLOTS = [
  'block-oak',
  'block-grass',
  'block-lantern',
  'block-fish',
  'block-workbench',
  'block-chest',
  'block-cushion',
  'block-cakebox',
  'block-bookshelf',
  'block-crystal',
];

export const CUSTOM_ART_SLOTS = ['wallpaper', 'portal', ...BLOCK_ART_SLOTS];
const SLOT_SET = new Set(CUSTOM_ART_SLOTS);

export const CUSTOM_ART_LABELS = {
  wallpaper: '木屋壁纸',
  portal: '地狱门',
  'block-oak': '橡木块',
  'block-grass': '草方块',
  'block-lantern': '红石灯',
  'block-fish': '小鱼桶',
  'block-workbench': '工作台',
  'block-chest': '星空宝箱',
  'block-cushion': '云朵软垫',
  'block-cakebox': '草莓甜点箱',
  'block-bookshelf': '书架块',
  'block-crystal': '紫水晶块',
};

export const CUSTOM_ART_LIMITS = {
  wallpaper: 6 * 1024 * 1024,
  default: 1.5 * 1024 * 1024,
};

export function isCustomArtSlot(slot) {
  return typeof slot === 'string' && SLOT_SET.has(slot);
}

export function customArtMaxBytes(slot) {
  return slot === 'wallpaper' ? CUSTOM_ART_LIMITS.wallpaper : CUSTOM_ART_LIMITS.default;
}

export function patchCustomArt(patch, previous = {}) {
  const result = {};
  for (const slot of SLOT_SET) {
    const prev = previous?.[slot];
    if (Number.isSafeInteger(prev) && prev > 0) result[slot] = prev;
  }
  if (!patch || typeof patch !== 'object') return result;
  for (const [slot, val] of Object.entries(patch)) {
    if (!SLOT_SET.has(slot)) continue;
    if (val == null || val === false || val === 0 || val === '') delete result[slot];
    else if (Number.isSafeInteger(val) && val > 0) result[slot] = val;
  }
  return result;
}

export function customArtUrl(customArt, slot) {
  if (!isCustomArtSlot(slot)) return '';
  const stamp = customArt?.[slot];
  return Number.isSafeInteger(stamp) && stamp > 0 ? `/custom-art/${slot}?v=${stamp}` : '';
}

export function detectImageFormat(bytes) {
  if (!bytes || bytes.length < 12) return null;
  // PNG
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
      && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) {
    return { ext: '.png', mime: 'image/png' };
  }
  // JPEG
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' };
  }
  // WebP (RIFF....WEBP)
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
      && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
    return { ext: '.webp', mime: 'image/webp' };
  }
  // GIF87a / GIF89a
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38
      && (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61) {
    return { ext: '.gif', mime: 'image/gif' };
  }
  return null;
}
