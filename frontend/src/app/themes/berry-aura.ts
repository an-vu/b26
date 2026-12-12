import { hexChannels, paperColor } from './appearance-values';

type Rgb = [number, number, number];

/** Berry's own colors: the dock's cyan, blue and purple, and pearl pink. */
const BERRY: readonly Rgb[] = [[0, 178, 215], [49, 133, 252], [166, 76, 230], [231, 169, 200]];
/** Tuned in Berry Aura Lab (look "Pearl", December 2026). Vivid: pastel to full color. Tint: how far a colored board replaces Berry's colors with its own neighbors. */
const VIVID = .62;
const TINT = .8;
const WHITE: Rgb = [255, 255, 255];
const PAPER: Rgb = [249, 248, 246];
const NIGHT_PAPER: Rgb = [48, 48, 46];
const NIGHT: Rgb = [24, 26, 25];

const mix = (a: Rgb, b: Rgb, amount: number): Rgb => a.map((value, i) => Math.round(value + (b[i] - value) * amount)) as Rgb;
const luminance = ([r, g, b]: Rgb): number => (.2126 * r + .7152 * g + .0722 * b) / 255;
const isNeutral = (color: Rgb): boolean => Math.max(...color) - Math.min(...color) < 24;
const toHex = (color: Rgb): string => '#' + color.map(value => value.toString(16).padStart(2, '0')).join('');

function hueAndSaturation([r, g, b]: Rgb): [number, number] {
  const [red, green, blue] = [r / 255, g / 255, b / 255];
  const max = Math.max(red, green, blue), min = Math.min(red, green, blue), lightness = (max + min) / 2, spread = max - min;
  if (!spread) return [0, 0];
  const hue = max === red ? ((green - blue) / spread) % 6 : max === green ? (blue - red) / spread + 2 : (red - green) / spread + 4;
  return [(hue * 60 + 360) % 360, spread / (1 - Math.abs(2 * lightness - 1))];
}

function fromHsl(hue: number, saturation: number, lightness: number): Rgb {
  const h = ((hue % 360) + 360) % 360, s = Math.max(0, Math.min(1, saturation)), l = Math.max(0, Math.min(1, lightness));
  const chroma = (1 - Math.abs(2 * l - 1)) * s, second = chroma * (1 - Math.abs((h / 60) % 2 - 1)), lift = l - chroma / 2;
  const [r, g, b] = h < 60 ? [chroma, second, 0] : h < 120 ? [second, chroma, 0] : h < 180 ? [0, chroma, second]
    : h < 240 ? [0, second, chroma] : h < 300 ? [second, 0, chroma] : [chroma, 0, second];
  return [r, g, b].map(value => Math.round((value + lift) * 255)) as Rgb;
}

/**
 * The four colors of Berry's pearl wallpaper for one board color and color mode.
 *
 * On the default paper they are Berry's own colors. On a dark page they are brighter, so they
 * glow instead of sinking in. On a colored board they lean toward that color's neighbors (a hue
 * to either side, a pale highlight and a deeper shade) so the wallpaper shows on any color.
 */
export function berryAuraColors(background: string, dark: boolean): [string, string, string, string] {
  const paper = paperColor(background);
  const board = hexChannels(paper) ?? PAPER;
  // Mirrors nightColor(): the page color a dark board actually shows.
  const base = !dark ? board : paper === '#f9f8f6' ? NIGHT_PAPER : mix(NIGHT, board, .38);
  const darkBase = luminance(base) < .38;
  const berry = BERRY.map(color => darkBase
    ? mix(mix(color, WHITE, .18), base, (1 - VIVID) * .35)
    : mix(color, WHITE, (1 - VIVID) * .55));

  let colors: Rgb[];
  if (isNeutral(board)) {
    // Mid gray needs paler colors than white does to stand out.
    const midGray = luminance(base) > .38 && luminance(base) < .7;
    colors = midGray ? berry.map(color => mix(color, WHITE, .35)) : berry;
  } else {
    const [hue, saturation] = hueAndSaturation(board), rich = .55 + VIVID * .45;
    const own = darkBase
      ? [fromHsl(hue + 28, saturation * rich, .64), fromHsl(hue - 36, saturation * rich, .62),
         fromHsl(hue + 8, saturation * rich, .74), fromHsl(hue - 12, Math.min(1, saturation * 1.05) * rich, .52)]
      : [fromHsl(hue + 36, Math.min(1, saturation * 1.05) * rich, .72), fromHsl(hue - 36, Math.min(1, saturation * 1.05) * rich, .66),
         fromHsl(hue + 10, .7 * rich, .92), fromHsl(hue - 14, saturation * rich, .36)];
    colors = berry.map((color, i) => mix(color, own[i], TINT));
  }
  return colors.map(toHex) as [string, string, string, string];
}
