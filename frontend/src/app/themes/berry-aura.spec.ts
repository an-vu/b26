import { describe, expect, it } from 'vitest';
import { berryAuraColors } from './berry-aura';
import { hexChannels } from './appearance-values';

const lightness = (color: string) => { const [r, g, b] = hexChannels(color)!; return (.2126 * r + .7152 * g + .0722 * b) / 255; };

describe('Berry pearl wallpaper colors', () => {
  it('locks the tuned colors on the default paper, light and dark', () => {
    // Values copied from Berry Aura Lab, look "Pearl", December 2026.
    expect(berryAuraColors('#f9f8f6', false)).toEqual(['#35c2df', '#5c9efd', '#b971eb', '#ecbbd3']);
    expect(berryAuraColors('#f9f8f6', true)).toEqual(['#2eadc7', '#518de1', '#a464d2', '#d2a6bc']);
    // Pure white is stored by older boards and treated as the same paper.
    expect(berryAuraColors('#ffffff', false)).toEqual(berryAuraColors('#f9f8f6', false));
  });

  it('builds the aura from the neighbors of a colored board so it shows on any color', () => {
    for (const board of ['#ff7f11', '#0dab76', '#00b2d7', '#3185fc', '#a64ce6', '#f0386b']) {
      const light = berryAuraColors(board, false), dark = berryAuraColors(board, true);
      expect(new Set(light).size, board).toBe(4);
      // No longer Berry's blue-purple set: every board gets its own.
      expect(light, board).not.toEqual(berryAuraColors('#f9f8f6', false));
      // Light boards get a pale highlight and a deeper shade around the board color.
      expect(lightness(light[2]), board).toBeGreaterThan(lightness(board));
      expect(lightness(light[3]), board).toBeLessThan(lightness(light[2]));
      // Dark boards glow: every color is clearly lighter than the dark page behind it.
      for (const color of dark) expect(lightness(color), board).toBeGreaterThan(.3);
    }
    // Orange reads as a sunset: gold, pink-red, pale peach, deeper red-orange.
    expect(berryAuraColors('#ff7f11', false)).toEqual(berryAuraColors('#FF7F11', false));
  });

  it('keeps Berry\'s own colors on black and gray boards, paler on mid gray', () => {
    const paper = berryAuraColors('#f9f8f6', false), gray = berryAuraColors('#62625e', false);
    gray.forEach((color, i) => expect(lightness(color)).toBeGreaterThan(lightness(paper[i])));
    // A black board is a dark page in either mode, so it gets the glowing set.
    expect(lightness(berryAuraColors('#30302e', false)[0])).toBeLessThan(lightness(paper[0]));
  });

  it('falls back to the paper colors for a value that is not a hex color', () => {
    expect(berryAuraColors('url(x)', false)).toEqual(berryAuraColors('#f9f8f6', false));
  });
});
