import React from 'react';
import TrackCard from '../../shared/components/TrackCard';
import { areTrackIdsEqual } from '../../shared/domain/trackAdapter';
import { musicLabel } from '../../shared/localization/musicLabel';
import { useTranslation } from '../../shared/localization/useLanguage';

export default function SearchTrackCard({ track, currentTrack, onPlayTrack, ...props }) {
  const translate = useTranslation();
  return (
    <TrackCard
      {...props}
      track={track}
      onPress={onPlayTrack}
      current={areTrackIdsEqual(currentTrack, track)}
      accessibilityLabel={translate('playTrackBy', {
        title: musicLabel(track.title, translate),
        artist: musicLabel(track.artist, translate),
      })}
    />
  );
}
