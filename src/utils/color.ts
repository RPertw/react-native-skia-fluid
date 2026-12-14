import type { FluidRgb, FluidRgba } from '../types';

/**
 * Converts a hex color (#RGB, #RRGGBB, or #RRGGBBAA) to normalized RGB [0..1].
 */
export function hexToRgb(hex: string): FluidRgb {
  const [r, g, b] = hexToRgba(hex);
  return [r, g, b];
}

/**
 * Converts a hex color (#RGB, #RGBA, #RRGGBB, #RRGGBBAA) to normalized RGBA [0..1].
 */
export function hexToRgba(hex: string): FluidRgba {
  let clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    clean = clean
      .split('')
      .map((c) => c + c)
      .join('') + 'ff';
  } else if (clean.length === 4) {
    clean = clean
      .split('')
      .map((c) => c + c)
      .join('');
  } else if (clean.length === 6) {
    clean += 'ff';
  } else if (clean.length !== 8) {
    return [0, 0, 0, 1];
  }

  const num = Number.parseInt(clean, 16);
  if (Number.isNaN(num)) {
    return [0, 0, 0, 1];
  }

  return [
    ((num >>> 24) & 255) / 255,
    ((num >>> 16) & 255) / 255,
    ((num >>> 8) & 255) / 255,
    (num & 255) / 255,
  ];
}
