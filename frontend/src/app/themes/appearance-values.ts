import type { BoardAppearance } from '../models/board';

export const BERRY_APPEARANCE: BoardAppearance = {
  themeFamily: 'berry', theme: 'light', backgroundColor: '#f9f8f6',
  radiusStep: 2, spacingStep: 2, pattern: 'none', patternIntensity: 'light',
};

/** Rendering values shared by Board and the site theme; persisted colors stay untouched. */
export function paperColor(color: string): string {
  return color.toLowerCase() === '#ffffff' ? '#f9f8f6' : color;
}
export function nightColor(color: string): string {
  const background = paperColor(color);
  return background === '#f9f8f6' ? '#30302e' : `color-mix(in srgb, ${background} 38%, #181a19)`;
}
/** Red, green and blue (0-255) of #rgb, #rgba, #rrggbb or #rrggbbaa; null for anything else. */
export function hexChannels(color: string): [number, number, number] | null {
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(color.trim())?.[1];
  if (!hex) return null;
  const wide = hex.length <= 4 ? [...hex].map(digit => digit + digit).join('') : hex;
  return [0, 2, 4].map(offset => parseInt(wide.slice(offset, offset + 2), 16)) as [number, number, number];
}
/** Light or dark text for a background. A color that is not hex is treated as the default paper. */
export function foregroundColor(color: string): string {
  const [r, g, b] = (hexChannels(paperColor(color)) ?? hexChannels(BERRY_APPEARANCE.backgroundColor)!).map(channel => {
    const value = channel / 255;
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  });
  return r * .2126 + g * .7152 + b * .0722 < .3 ? '#f9f8f6' : '#30302e';
}
