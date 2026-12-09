import {
  DEFAULT_COVER_PALETTE,
  NEUTRAL_AMBIENT_PALETTE,
  deriveAmbientPalette,
  deriveCoverPalette,
  getRelativeLuminance,
  hexToRgba,
  isChromaticCoverColor,
  parseHexColor,
  rgbToHsl,
} from '../coverPalette';

const HEX_RE = /^#[\dA-F]{6}$/;

describe('coverPalette', () => {
  test('falls back to the warm sunset default when cover color is missing or invalid', () => {
    for (const input of [null, undefined, '', '   ', 'orange', '#12345', '#GGGGGG', 42]) {
      const palette = deriveCoverPalette(input);
      expect(palette).toBe(DEFAULT_COVER_PALETTE);
      expect(palette.isDefault).toBe(true);
      expect(palette.key).toBe('default');
    }
  });

  test('falls back to the warm sunset default for near-black, pure white, and near-gray colors', () => {
    for (const input of [
      '#000000',
      '#0D0D0F',
      '#181412',
      '#1A0805',
      '#4A4A4A',
      '#7A7572',
      '#808080',
      '#D8D8D8',
      '#F7F5F2',
      '#FFFFFF',
    ]) {
      expect(isChromaticCoverColor(input)).toBe(false);
      expect(deriveCoverPalette(input)).toBe(DEFAULT_COVER_PALETTE);
    }
  });

  test('derives 4 coordinated dark-safe colors + baseTop for vibrant covers across hues', () => {
    const inputs = ['#2463EB', '#1DB954', '#E11D48', '#8B5CF6', '#FF6B1A', '#06B6D4'];
    for (const hex of inputs) {
      const palette = deriveCoverPalette(hex);
      expect(palette.isDefault).toBe(false);
      expect(palette.primary).toMatch(HEX_RE);
      expect(palette.highlight).toMatch(HEX_RE);
      expect(palette.deep).toMatch(HEX_RE);
      expect(palette.adjacent).toMatch(HEX_RE);
      expect(palette.baseTop).toMatch(HEX_RE);
      // Distinct roles for liquid depth.
      expect(palette.primary).not.toBe(palette.deep);
      expect(palette.primary).not.toBe(palette.adjacent);
      expect(palette.highlight).not.toBe(palette.deep);
      expect(getRelativeLuminance(palette.deep)).toBeLessThan(
        getRelativeLuminance(palette.primary),
      );
      expect(getRelativeLuminance(palette.primary)).toBeLessThanOrEqual(
        getRelativeLuminance(palette.highlight),
      );
    }
  });

  test('expands 3-digit shorthand hex and preserves hue family', () => {
    const shortBlue = deriveCoverPalette('  #26f ');
    const fullBlue = deriveCoverPalette('#2266FF');
    expect(shortBlue).toEqual(fullBlue);

    const parsed = parseHexColor(shortBlue.primary);
    const { h } = rgbToHsl(parsed.r, parsed.g, parsed.b);
    // Blue hue stays in the blue range (~210-235 deg).
    expect(h).toBeGreaterThanOrEqual(200);
    expect(h).toBeLessThanOrEqual(245);
  });

  test('tames overly bright yellows, cyans, limes, and pastels so white text stays readable', () => {
    for (const brightHex of ['#FFFF00', '#FFE84A', '#00FFFF', '#B8F2FF', '#CCFF33', '#FFCCEE']) {
      const palette = deriveCoverPalette(brightHex);
      expect(palette.isDefault).toBe(false);
      // Relative luminance caps guarantee comfortable contrast under white text.
      expect(getRelativeLuminance(palette.primary)).toBeLessThanOrEqual(0.23);
      expect(getRelativeLuminance(palette.highlight)).toBeLessThanOrEqual(0.37);
      expect(getRelativeLuminance(palette.adjacent)).toBeLessThanOrEqual(0.19);
      expect(getRelativeLuminance(palette.deep)).toBeLessThanOrEqual(0.06);
      expect(getRelativeLuminance(palette.baseTop)).toBeLessThanOrEqual(0.03);
    }
  });

  test('lifts dark saturated covers (e.g. deep navy) so they remain visibly glowing on dark OLED', () => {
    const navy = deriveCoverPalette('#0E1A4A');
    expect(navy.isDefault).toBe(false);
    expect(getRelativeLuminance(navy.primary)).toBeGreaterThanOrEqual(0.035);
    expect(getRelativeLuminance(navy.highlight)).toBeGreaterThan(
      getRelativeLuminance(navy.primary),
    );
  });

  test('shifts warm/yellow adjacent hue toward amber/crimson rather than olive green', () => {
    const gold = deriveCoverPalette('#F5C400');
    const adjParsed = parseHexColor(gold.adjacent);
    const { h } = rgbToHsl(adjParsed.r, adjParsed.g, adjParsed.b);
    expect(h).toBeLessThan(45);
  });

  test('hexToRgba formats valid colors and falls back safely for invalid input', () => {
    expect(hexToRgba('#FF8000', 0.5)).toBe('rgba(255, 128, 0, 0.5)');
    expect(hexToRgba('#0f8', 1.5)).toBe('rgba(0, 255, 136, 1)');
    expect(hexToRgba('invalid', 0.4)).toBe('rgba(0, 0, 0, 0.4)');
  });
});

describe('deriveAmbientPalette', () => {
  test('a chromatic colour gives the same palette as a cover', () => {
    expect(deriveAmbientPalette('#8B7CFF')).toEqual(deriveCoverPalette('#8B7CFF'));
  });

  test('a white or grey accent gets graphite, a missing colour keeps the sunset', () => {
    expect(deriveAmbientPalette('#FFFFFF')).toBe(NEUTRAL_AMBIENT_PALETTE);
    expect(deriveAmbientPalette('#808080')).toBe(NEUTRAL_AMBIENT_PALETTE);
    expect(deriveAmbientPalette(null)).toBe(DEFAULT_COVER_PALETTE);
    expect(deriveAmbientPalette('not a colour')).toBe(DEFAULT_COVER_PALETTE);
  });
});
