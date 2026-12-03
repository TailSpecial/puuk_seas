import { deriveAccent, glassAccentAppearance } from '../accent';
import { ACCENT_PRESETS, DEFAULT_ACCENT } from '../tokens';

test.each([
  ['#000000', '#FFF'],
  ['#FFFFFF', '#000'],
  ['#757575', '#FFF'],
  ['#767676', '#000'],
  ['#00FF00', '#000'],
  ['#0000FF', '#FFF'],
])('uses the higher WCAG contrast foreground for %s', (hex, foreground) => {
  expect(deriveAccent(hex).onAccent).toBe(foreground);
});

test.each([undefined, null, '', 123, '#abcd', '#12', '#FF8A6G', 'coral'])(
  'uses the default for invalid input %p',
  (value) => expect(deriveAccent(value)).toEqual(deriveAccent(DEFAULT_ACCENT)),
);

test('expands shorthand, darkens RGB channels and preserves the hue in overlays', () => {
  expect(deriveAccent('#aCf')).toEqual({
    accent: '#AACCFF',
    accentStrong: '#96B4E0',
    onAccent: '#000',
    accentSoft: 'rgba(170,204,255,0.14)',
    accentGlow: 'rgba(170,204,255,0.45)',
  });
});

test.each([...ACCENT_PRESETS.map(({ hex }) => hex), '#000000', '#FFFFFF'])(
  'keeps the active tab label legible on light and dark regular glass for %s',
  (hex) => {
    function luminance(color) {
      const [r, g, b] = color
        .slice(1)
        .match(/../g)
        .map((pair) => {
          const c = parseInt(pair, 16) / 255;
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    const { light, dark } = glassAccentAppearance(hex);
    expect(
      (luminance('#D8D8D8') + 0.05) / (luminance(light) + 0.05),
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      (luminance(dark) + 0.05) / (luminance('#444444') + 0.05),
    ).toBeGreaterThanOrEqual(4.5);
  },
);
