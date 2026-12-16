import { Platform } from 'react-native';

export const COLORS = {
  // Editorial Warm-Paper Fintech Palette (Ramp / Mercury / Apple Wallet inspired)
  canvas: '#F6F5F1',
  surface: '#FFFFFF',
  surfaceMuted: '#ECEAE3',
  surfaceSubtle: '#FAF9F5',
  surfaceDark: '#161615',
  surfaceDarkElevated: '#232321',

  // Hairlines
  border: '#E5E3DC',
  borderSubtle: '#EEECE6',
  borderStrong: '#CFCCC2',

  // Ink Hierarchy
  ink: '#111110',
  inkSecondary: '#474641',
  inkMuted: '#76746C',
  inkFaint: '#A09E95',
  inkOnDark: '#FAFAF8',
  inkOnDarkMuted: '#9E9C94',

  // Primary Action (Obsidian)
  obsidian: '#111110',
  obsidianPressed: '#262624',
  onObsidian: '#FFFFFF',

  // Restrained Semantic Accents (low-saturation editorial tones)
  emerald: '#0F766E',
  emeraldBright: '#10B981',
  emeraldBg: '#F0FDFA',
  emeraldBorder: '#CCFBF1',

  amber: '#B45309',
  amberBg: '#FEFCE8',
  amberBorder: '#FDE68A',

  crimson: '#B91C1C',
  crimsonBg: '#FEF2F2',
  crimsonBorder: '#FECACA',
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const RADIUS = {
  xs: 6,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const MONO_FONT = Platform.select({
  ios: 'Menlo',
  // Android's default monospace font omits the Philippine Peso glyph (₱ / U+20B1),
  // so use Android's clean sans-serif-medium paired with tabular-nums instead.
  android: 'sans-serif-medium',
  default: 'ui-monospace, SFMono-Regular, Menlo, monospace',
});

export const CODE_FONT = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'ui-monospace, SFMono-Regular, Menlo, monospace',
});
