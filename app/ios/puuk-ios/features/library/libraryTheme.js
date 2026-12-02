import convert from 'color-convert';
import { DEFAULT_ACCENT, palette, useTheme } from '../../shared/theme';

export const libraryColors = {
  background: palette.background,
  surface: palette.surface,
  selectedSurface: palette.surfaceRaised,
  text: palette.textPrimary,
  secondaryText: palette.textSecondary,
  tertiaryText: palette.textTertiary,
  selection: DEFAULT_ACCENT,
};

function relativeLuminance(hex) {
  const [red, green, blue] = convert.hex.rgb(hex).map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return red * 0.2126 + green * 0.7152 + blue * 0.0722;
}

const librarySurfaceLuminance = relativeLuminance(palette.surface);

export function useLibraryAccent() {
  const { colors } = useTheme();
  const accent = colors.accent;
  const contrast =
    (relativeLuminance(accent) + 0.05) / (librarySurfaceLuminance + 0.05);
  return contrast >= 4.5 ? accent : DEFAULT_ACCENT;
}
