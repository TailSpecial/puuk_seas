export function artistSourceLabel(profile, translate) {
  switch (profile.provider) {
    case 'deezer':
      return 'Deezer';
    case 'apple-music':
      return 'Apple Music';
    case 'spotify':
      return 'Spotify';
    case 'soundcloud':
      return 'SoundCloud';
    case 'wikimedia-commons':
      return 'Wikimedia Commons';
    case 'wikipedia-ru':
    case 'wikipedia-en':
      return profile.portrait_credit ? 'Wikimedia Commons' : translate('wikipediaSource');
    default:
      return 'TheAudioDB';
  }
}
