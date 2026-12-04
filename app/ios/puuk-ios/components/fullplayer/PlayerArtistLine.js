import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from '../../shared/localization/useLanguage';
import { formatPlaybackRate } from '../../utils/playbackSpeed';

export default function PlayerArtistLine({ playbackRate = 1, children }) {
  const translate = useTranslation();
  const rate = playbackRate === 1 ? null : formatPlaybackRate(playbackRate);

  return (
    <View style={styles.row}>
      <View style={styles.artist}>{children}</View>
      {rate && (
        <View style={styles.badge}>
          <Text
            style={styles.rate}
            numberOfLines={1}
            accessibilityLabel={translate('playbackSpeedValue', { rate })}
          >
            {rate}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  artist: { flexShrink: 1, minWidth: 0 },
  badge: {
    flexShrink: 0,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    backgroundColor: 'rgba(255,255,255,0.13)',
  },
  rate: {
    color: '#e5e5ea',
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.3,
  },
});
