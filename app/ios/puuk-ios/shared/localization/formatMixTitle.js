import { translateMessage } from './translations';

/**
 * Formats genre mix title (e.g. "Rock Mix" or section title).
 */
export function formatMixTitle(
  section,
  translate = (key, values) => translateMessage(key, 'en', values),
) {
  if (!section) return translate('mix');
  if (
    section.genre &&
    typeof section.genre === 'string' &&
    section.genre.trim()
  ) {
    const trimmed = section.genre.trim();
    // Capitalize first letter if needed
    const genreName = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
    return translate('genreMix', { genre: genreName });
  }
  return section.title || translate('mix');
}
