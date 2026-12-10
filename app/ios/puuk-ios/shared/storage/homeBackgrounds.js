// Home backdrop modes drawn by the native Metal background (PuukAmbientView `mode`).
export const HOME_BACKGROUNDS = ['lava', 'silk', 'waves'];
export const DEFAULT_HOME_BACKGROUND = 'lava';

export const normalizeHomeBackground = (value) =>
  HOME_BACKGROUNDS.includes(value) ? value : DEFAULT_HOME_BACKGROUND;
