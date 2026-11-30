const fallbackLabels = new Map([
  ['Unknown Track', 'unknownTrack'],
  ['Unknown Artist', 'unknownArtist'],
  ['Unknown Album', 'unknownAlbum'],
  ['Неизвестный исполнитель', 'unknownArtist'],
  ['Неизвестный альбом', 'unknownAlbum'],
  ['My Wave', 'myWave'],
  ['Various Artists', 'variousArtists'],
]);

export function musicLabel(value, translate) {
  const key = fallbackLabels.get(value);
  return key ? translate(key) : value;
}
