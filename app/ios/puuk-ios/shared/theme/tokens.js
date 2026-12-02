export const palette = {
  background: '#000000',
  surface: '#0E0E10',
  surfaceRaised: '#17171A',
  surfacePressed: '#1F1F23',
  hairline: 'rgba(255,255,255,0.08)',
  glassBorder: 'rgba(255,255,255,0.12)',
  glassShine: 'rgba(255,255,255,0.22)',
  textPrimary: 'rgba(255,255,255,0.96)',
  textSecondary: 'rgba(255,255,255,0.64)',
  textTertiary: 'rgba(255,255,255,0.38)',
  danger: '#FF5A5F',
  warning: '#FFC24B',
  success:'#4FE3A1',
  scrim: 'rgba(0,0,0,0.55)',
};

export const radii = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 24,
  xl: 32,
  full: 9999,
  artwork: 8,
  artworkLarge: 14,
};
export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
  gutter: 20,
};

export const typography = {
  largeTitle: {
    fontSize: 34,
    lineHeight: 41,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  title1: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  title2: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  title3: {
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  headline: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  body: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '400',
    letterSpacing: -0.1,
  },
  callout: { fontSize: 15, lineHeight: 20, fontWeight: '500' },
  subhead: { fontSize: 14, lineHeight: 19, fontWeight: '400' },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  caption: {
    fontSize: 11,
    lineHeight: 13,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
};

export const motion = {
  spring: { damping: 28, stiffness: 220, mass: 0.8 },
  springSnappy: { damping: 24, stiffness: 320, mass: 0.6 },
  press: { scale: 0.96, duration: 120 },
};

export const DEFAULT_ACCENT = '#FF8A65';
export const ACCENT_PRESETS = [
  { id: 'coral', hex: DEFAULT_ACCENT, labelKey: 'accentCoral' },
  { id: 'peach', hex: '#FFDAB9', labelKey: 'accentPeach' },
  { id: 'amber', hex: '#FFB547', labelKey: 'accentAmber' },
  { id: 'lime', hex: '#B8F25C', labelKey: 'accentLime' },
  { id: 'mint', hex: '#4FE3C1', labelKey: 'accentMint' },
  { id: 'sky', hex: '#5AC8FA', labelKey: 'accentSky' },
  { id: 'iris', hex: '#8B7CFF', labelKey: 'accentIris' },
  { id: 'rose', hex: '#FF6B9A', labelKey: 'accentRose' },
];
