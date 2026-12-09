// Derives a cohesive, dark-mode-safe ambient palette from a track's cover_color
// hex string. No network requests and no image decoding — pure color math.

export const DEFAULT_COVER_PALETTE = Object.freeze({
  primary: '#E04E14',
  highlight: '#FF9E42',
  deep: '#4D1206',
  adjacent: '#B8233A',
  baseTop: '#2B0B04',
  isDefault: true,
  key: 'default',
});

// Graphite atmosphere for an accent with no hue of its own (white, grey).
export const NEUTRAL_AMBIENT_PALETTE = Object.freeze({
  primary: '#3C3C45',
  highlight: '#787883',
  deep: '#141418',
  adjacent: '#2C2C35',
  baseTop: '#0B0B0E',
  isDefault: false,
  key: 'neutral',
});

const MAX_LUMINANCE = {
  primary: 0.22,
  highlight: 0.36,
  deep: 0.055,
  adjacent: 0.18,
  baseTop: 0.025,
};

const MIN_PRIMARY_LUMINANCE = 0.04;
const NEAR_BLACK_MAX_CHANNEL = 30;
const MIN_LIGHTNESS = 0.08;
const MIN_CHROMA = 0.07;
const MIN_SATURATION = 0.1;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function wrapHue(deg) {
  return ((deg % 360) + 360) % 360;
}

function linearChannel(byte) {
  const c = byte / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/**
 * Parses a #RGB or #RRGGBB hex string into normalized { hex, r, g, b }.
 * Returns null for invalid inputs.
 */
export function parseHexColor(input) {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(trimmed)) return null;
  let hex = trimmed.toUpperCase();
  if (hex.length === 4) {
    hex = '#' + [...hex.slice(1)].map((ch) => ch + ch).join('');
  }
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return { hex, r, g, b };
}

/**
 * Converts RGB bytes (0..255) to an uppercase #RRGGBB hex string.
 */
export function rgbToHex(r, g, b) {
  const toHex = (channel) =>
    clamp(Math.round(channel), 0, 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Converts a valid hex color to an rgba(...) string.
 */
export function hexToRgba(hex, alpha = 1) {
  const parsed = parseHexColor(hex);
  const clampedAlpha = clamp(Number.isFinite(alpha) ? alpha : 1, 0, 1);
  if (!parsed) return `rgba(0, 0, 0, ${clampedAlpha})`;
  return `rgba(${parsed.r}, ${parsed.g}, ${parsed.b}, ${clampedAlpha})`;
}

/**
 * Computes WCAG 2.1 relative luminance (0..1) for RGB bytes or a hex string.
 */
export function getRelativeLuminance(color) {
  let rgb = color;
  if (typeof color === 'string') {
    rgb = parseHexColor(color);
  }
  if (!rgb) return 0;
  const r = linearChannel(rgb.r);
  const g = linearChannel(rgb.g);
  const b = linearChannel(rgb.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Converts RGB bytes (0..255) to { h: 0..360, s: 0..1, l: 0..1, chroma: 0..1 }.
 */
export function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const chroma = max - min;
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;
  if (chroma > 0) {
    s = chroma / (1 - Math.abs(2 * l - 1));
    if (max === rn) {
      h = ((gn - bn) / chroma + (gn < bn ? 6 : 0)) * 60;
    } else if (max === gn) {
      h = ((bn - rn) / chroma + 2) * 60;
    } else {
      h = ((rn - gn) / chroma + 4) * 60;
    }
  }
  return { h: wrapHue(h), s, l, chroma };
}

/**
 * Converts HSL ({ h: 0..360, s: 0..1, l: 0..1 }) to RGB bytes { r, g, b }.
 */
export function hslToRgb(h, s, l) {
  const hue = wrapHue(h);
  const sat = clamp(s, 0, 1);
  const light = clamp(l, 0, 1);
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;

  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (hue < 60) {
    rp = c;
    gp = x;
  } else if (hue < 120) {
    rp = x;
    gp = c;
  } else if (hue < 180) {
    gp = c;
    bp = x;
  } else if (hue < 240) {
    gp = x;
    bp = c;
  } else if (hue < 300) {
    rp = x;
    bp = c;
  } else {
    rp = c;
    bp = x;
  }

  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255),
  };
}

/**
 * Returns true if the parsed color has enough brightness and chroma to drive
 * a cover-themed palette instead of falling back to the warm sunset default.
 */
export function isChromaticCoverColor(input) {
  const parsed = typeof input === 'string' ? parseHexColor(input) : input;
  if (!parsed) return false;
  const maxChannel = Math.max(parsed.r, parsed.g, parsed.b);
  if (maxChannel < NEAR_BLACK_MAX_CHANNEL) return false;
  const { s, l, chroma } = rgbToHsl(parsed.r, parsed.g, parsed.b);
  if (l < MIN_LIGHTNESS) return false;
  if (chroma < MIN_CHROMA || s < MIN_SATURATION) return false;
  return true;
}

/**
 * Resolves an HSL color to #RRGGBB while keeping WCAG relative luminance inside
 * [minLuminance, maxLuminance] so white foreground text remains legible even
 * for bright yellows, cyans, or pastels, and dark blues stay visible on OLED.
 */
function hslToSafeHex(h, s, l, maxLuminance, minLuminance = 0) {
  let targetL = clamp(l, 0.04, 0.85);
  let rgb = hslToRgb(h, s, targetL);
  let lum = getRelativeLuminance(rgb);

  if (lum > maxLuminance) {
    let low = 0.04;
    let high = targetL;
    for (let i = 0; i < 12; i += 1) {
      const mid = (low + high) / 2;
      const midLum = getRelativeLuminance(hslToRgb(h, s, mid));
      if (midLum > maxLuminance) {
        high = mid;
      } else {
        low = mid;
      }
    }
    targetL = low;
    rgb = hslToRgb(h, s, targetL);
  } else if (minLuminance > 0 && lum < minLuminance) {
    let low = targetL;
    let high = Math.min(0.62, targetL + 0.3);
    for (let i = 0; i < 10; i += 1) {
      const mid = (low + high) / 2;
      const midLum = getRelativeLuminance(hslToRgb(h, s, mid));
      if (midLum < minLuminance) {
        low = mid;
      } else {
        high = mid;
      }
    }
    targetL = high;
    rgb = hslToRgb(h, s, targetL);
  }

  return rgbToHex(rgb.r, rgb.g, rgb.b);
}

/**
 * Chooses an aesthetically pleasing neighboring hue shift around the wheel:
 * warm/yellow covers shift toward amber/crimson (avoiding muddy olive),
 * while cool covers drift toward richer teal/indigo/magenta.
 */
function adjacentHue(h) {
  if (h < 80 || h >= 340) {
    return wrapHue(h - 26);
  }
  return wrapHue(h + 32);
}

/**
 * Derives a 4-color atmospheric palette (+ dark tinted baseTop) from a track's
 * cover_color hex string. Missing, invalid, near-black, or near-gray colors
 * return DEFAULT_COVER_PALETTE (warm sunset palette matching the original hero).
 */
export function deriveCoverPalette(coverColor) {
  const parsed = parseHexColor(coverColor);
  if (!parsed || !isChromaticCoverColor(parsed)) {
    return DEFAULT_COVER_PALETTE;
  }

  const { h, s, l } = rgbToHsl(parsed.r, parsed.g, parsed.b);

  const primarySat = clamp(s * 0.92 + 0.12, 0.44, 0.86);
  const primaryLight = clamp(l * 0.65 + 0.14, 0.28, 0.48);

  const highlightHue = wrapHue(h + (h >= 40 && h <= 85 ? -8 : 12));
  const highlightSat = clamp(primarySat + 0.08, 0.52, 0.92);
  const highlightLight = clamp(primaryLight + 0.16, 0.44, 0.64);

  const deepHue = wrapHue(h - 10);
  const deepSat = clamp(primarySat * 0.88, 0.4, 0.8);
  const deepLight = clamp(primaryLight * 0.44, 0.12, 0.22);

  const adjHue = adjacentHue(h);
  const adjSat = clamp(primarySat * 0.9, 0.42, 0.82);
  const adjLight = clamp(primaryLight * 0.88, 0.24, 0.44);

  const baseTopSat = clamp(primarySat * 0.72, 0.34, 0.68);
  const baseTopLight = 0.1;

  const primary = hslToSafeHex(
    h,
    primarySat,
    primaryLight,
    MAX_LUMINANCE.primary,
    MIN_PRIMARY_LUMINANCE,
  );
  const highlight = hslToSafeHex(
    highlightHue,
    highlightSat,
    highlightLight,
    MAX_LUMINANCE.highlight,
    0.09,
  );
  const deep = hslToSafeHex(
    deepHue,
    deepSat,
    deepLight,
    MAX_LUMINANCE.deep,
  );
  const adjacent = hslToSafeHex(
    adjHue,
    adjSat,
    adjLight,
    MAX_LUMINANCE.adjacent,
    0.03,
  );
  const baseTop = hslToSafeHex(
    deepHue,
    baseTopSat,
    baseTopLight,
    MAX_LUMINANCE.baseTop,
  );

  return {
    primary,
    highlight,
    deep,
    adjacent,
    baseTop,
    isDefault: false,
    key: `${primary}:${adjacent}:${deep}`,
  };
}

/**
 * Palette for any colour that drives the Home backdrop: a chromatic cover or
 * the theme accent. A valid colour without hue (a white or grey accent) gets
 * graphite instead of the unrelated sunset default; a missing one keeps it.
 */
export function deriveAmbientPalette(color) {
  const parsed = parseHexColor(color);
  if (parsed && !isChromaticCoverColor(parsed)) return NEUTRAL_AMBIENT_PALETTE;
  return deriveCoverPalette(color);
}
