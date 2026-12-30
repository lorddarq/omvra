import type { WaveAgent } from '../../domain/agentWork.ts';

export type WaveTheme = 'light' | 'dark';

/** Red, green, blue and opacity, each from 0 to 1. */
type Color = readonly [number, number, number, number];

export interface WavePalette {
  isLight?: boolean;
  /** The glow, from the card's bottom edge upwards. */
  glow: readonly [Color, Color, Color, Color, Color];
  /** The moving ring: its inner side and its bright front. */
  ring: readonly [Color, Color];
  /** How strong the ring is, from 0 to 1. */
  pulse: number;
  /** Particles: the few bright ones, then the two common kinds. */
  particles: readonly [Color, Color, Color];
  /** Takes the hue from the rainbow, across the card. The colours above then only say how light and how strong. */
  isRainbow?: boolean;
}

function color(hex: string, opacity = 1): Color {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, opacity];
}

/** "Rainbow sample" in the Tailwind Figma file (node 4020:2), as it is drawn there. */
export const RAINBOW: readonly { at: number; color: Color }[] = [
  { at: 0, color: color('#2db8f0') },
  { at: 0.1205, color: color('#499dfc') },
  { at: 0.2169, color: color('#9a70ff') },
  { at: 0.3036, color: color('#eb63ba') },
  { at: 0.4193, color: color('#ff5249') },
  { at: 0.5253, color: color('#fd7b38') },
  { at: 0.6265, color: color('#ffa828') },
  { at: 0.7133, color: color('#fed129') },
  { at: 0.7904, color: color('#c5fd50') },
  { at: 0.8531, color: color('#01fead') },
  { at: 1, color: color('#2db8f0') },
];

// In a rainbow palette this grey stands for the hue itself, a lighter grey for a lighter hue and a darker one for a darker hue.
const HUE = '#808080';

export const WAVE_PALETTES: Record<WaveAgent, Record<WaveTheme, WavePalette>> = {
  claude: {
    dark: {
      glow: [color('#fff3ea'), color('#ffc09f'), color('#e8794f'), color('#8a3d24'), color('#5a2412', 0)],
      ring: [color('#c65a36'), color('#ffd0b4')],
      pulse: 0.62,
      particles: [color('#ffe6d8'), color('#f0916d'), color('#d97757')],
    },
    light: {
      isLight: true,
      glow: [color('#fffaf7'), color('#ffc4a8'), color('#e2683f', 0.96), color('#ee9674', 0.5), color('#ee9674', 0)],
      ring: [color('#e8906f'), color('#d97757')],
      pulse: 0.5,
      particles: [color('#b9482a'), color('#d97757'), color('#e2886a')],
    },
  },
  openai: {
    dark: {
      glow: [color('#e1ffff'), color('#84caff'), color('#265bff'), color('#232b8a'), color('#211862', 0)],
      ring: [color('#5255ff'), color('#7feeff')],
      pulse: 0.62,
      particles: [color('#bcfaff'), color('#658bff'), color('#9a6cff')],
    },
    light: {
      isLight: true,
      glow: [color('#f7fbff'), color('#9cc8ff'), color('#2b62ff', 0.96), color('#7ba2ff', 0.5), color('#7ba2ff', 0)],
      ring: [color('#7b84ff'), color('#3b82ff')],
      pulse: 0.5,
      particles: [color('#1746d8'), color('#3f6dff'), color('#7a5cff')],
    },
  },
  // Black on light cards. On dark ones black cannot be seen, so there it is white.
  opencode: {
    dark: {
      glow: [color('#ffffff'), color('#ffffff'), color('#c9c9ce'), color('#5c5c63'), color('#3f3f46', 0)],
      ring: [color('#8e8e96'), color('#ffffff')],
      pulse: 0.62,
      particles: [color('#ffffff'), color('#d4d4d8'), color('#a1a1aa')],
    },
    light: {
      isLight: true,
      glow: [color('#ffffff'), color('#a6a6ad'), color('#0c0c0e', 0.96), color('#3f3f46', 0.5), color('#3f3f46', 0)],
      ring: [color('#3f3f46'), color('#000000')],
      pulse: 0.5,
      particles: [color('#000000'), color('#18181b'), color('#3f3f46')],
    },
  },
  unknown: {
    dark: {
      glow: [color('#f0f0f0'), color('#b4b4b4'), color(HUE), color('#484848'), color('#303030', 0)],
      ring: [color(HUE), color('#c4c4c4')],
      pulse: 0.62,
      particles: [color('#dcdcdc'), color('#989898'), color(HUE)],
      isRainbow: true,
    },
    light: {
      isLight: true,
      glow: [color('#f6f6f6'), color('#b8b8b8'), color(HUE, 0.96), color('#969696', 0.5), color('#969696', 0)],
      ring: [color(HUE), color(HUE)],
      pulse: 0.5,
      particles: [color('#6c6c6c'), color('#787878'), color(HUE)],
      isRainbow: true,
    },
  },
};
