import { deriveAccent } from '../accent';
import { DEFAULT_ACCENT } from '../tokens';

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
