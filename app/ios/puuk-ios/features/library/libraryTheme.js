import { useSyncExternalStore } from 'react';
import convert from 'color-convert';
import { getSettings, addSettingsListener } from '../../shared/storage/settings';

export const libraryColors = {
  background: '#000000',
  surface: '#1C1C1E',
  selectedSurface: '#3A3A3C',
  text: '#F6F6F6',
  secondaryText: '#AEAEB2',
  selection: '#FFDAB9',
};

function relativeLuminance(hex) {
  const [red, green, blue] = convert.hex.rgb(hex).map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return red * 0.2126 + green * 0.7152 + blue * 0.0722;
}

const librarySurfaceLuminance = relativeLuminance(libraryColors.surface);

const readAccent = () => getSettings().accentColor || libraryColors.selection;

export function useLibraryAccent() {
  const accent = useSyncExternalStore(addSettingsListener, readAccent);
  const contrast = (relativeLuminance(accent) + 0.05) / (librarySurfaceLuminance + 0.05);
  return contrast >= 4.5 ? accent : libraryColors.selection;
}
