import { DEFAULT_ACCENT } from './tokens';

function linearChannel(byte) {
  const c = byte / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(rgb) {
  const [r, g, b] = rgb.map(linearChannel);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Keep the chosen hue on regular glass. Check a light and a dark platter
// (including selection fill), and adjust towards black/white only as needed.
export function glassAccentAppearance(hex) {
  const rgb = hex
    .slice(1)
    .match(/../g)
    .map((pair) => parseInt(pair, 16));
  function against(gray, endpoint) {
    const background = linearChannel(gray);
    for (let step = 0; step <= 20; step++) {
      const mixed = rgb.map((c) =>
        Math.round(c + ((endpoint - c) * step) / 20),
      );
      const ink = relativeLuminance(mixed);
      if (
        (Math.max(ink, background) + 0.05) /
          (Math.min(ink, background) + 0.05) >=
        4.5
      ) {
        return (
          '#' +
          mixed
            .map((c) => c.toString(16).padStart(2, '0'))
            .join('')
            .toUpperCase()
        );
      }
    }
    return endpoint === 0 ? '#000' : '#FFF';
  }
  return { light: against(216, 0), dark: against(68, 255) };
}

export function deriveAccent(hex) {
  const valid =
    typeof hex === 'string' && /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(hex);
  let accent = valid ? hex.toUpperCase() : DEFAULT_ACCENT;
  if (accent.length === 4) {
    accent = '#' + [...accent.slice(1)].map((digit) => digit + digit).join('');
  }
  const rgb = accent
    .slice(1)
    .match(/../g)
    .map((pair) => parseInt(pair, 16));
  const luminance = relativeLuminance(rgb);
  const strong = rgb.map((byte) =>
    Math.round(byte * 0.88)
      .toString(16)
      .padStart(2, '0'),
  );
  return {
    accent,
    accentStrong: '#' + strong.join('').toUpperCase(),
    accentSoft: `rgba(${rgb.join(',')},0.14)`,
    accentGlow: `rgba(${rgb.join(',')},0.45)`,
    onAccent:
      (luminance + 0.05) / 0.05 >= 1.05 / (luminance + 0.05) ? '#000' : '#FFF',
  };
}
