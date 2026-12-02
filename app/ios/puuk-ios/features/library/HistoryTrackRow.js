import React, { useCallback } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import TrackRowMenu from '../../shared/components/TrackRowMenu';
import CoverImage from '../../shared/media/CoverImage';
import { useLanguage, useTranslation } from '../../shared/localization/useLanguage';
import { musicLabel } from '../../shared/localization/musicLabel';
import { translateMessage } from '../../shared/localization/translations';
import { libraryColors } from './libraryTheme';

// Relative time formatting for history
function formatRelativeTime(dateStr, language) {
  if (!dateStr) return '';
  try {
    const utcDate = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(dateStr)
      ? dateStr.replace(' ', 'T') + 'Z' : dateStr;
    const date = new Date(utcDate);
    if (!Number.isFinite(date.getTime())) return '';
    const now = new Date();
    const diffSec = Math.floor((now - date) / 1000);

    if (diffSec < 60) return translateMessage('justNow', language);
    if (diffSec < 3600) return translateMessage('minutesAgo', language, { count: Math.floor(diffSec / 60) });
    if (diffSec < 86400) return translateMessage('hoursAgo', language, { count: Math.floor(diffSec / 3600) });
    if (diffSec < 172800) return translateMessage('yesterday', language);
    return date.toLocaleDateString(language, { day: 'numeric', month: 'short' });
  } catch (e) {
    return '';
  }
}

export default React.memo(function HistoryTrackRow({
  track,
  isCurrentPlaying,
  isPlaying,
  isLiked,
  accentColor,
  onPlayTrack,
  onToggleFavorite,
  onPressEllipsis,
}) {
  const language = useLanguage();
  const translate = useTranslation();
  const handlePlay = useCallback(() => {
    if (onPlayTrack) onPlayTrack(track);
  }, [onPlayTrack, track]);

  const handleFavorite = useCallback(() => {
    if (onToggleFavorite) onToggleFavorite(track);
  }, [onToggleFavorite, track]);

  const handleEllipsis = useCallback(() => {
    if (onPressEllipsis) onPressEllipsis(track);
  }, [onPressEllipsis, track]);

  return (
    <TrackRowMenu
      track={track}
      style={styles.trackRow}
      activeOpacity={0.65}
      onPress={handlePlay}
    >
      <CoverImage source={track.coverArt} style={styles.trackImage} />

      <View style={styles.trackInfo}>
        <Text
          style={[
            styles.trackTitle,
            isCurrentPlaying && { color: accentColor },
          ]}
          numberOfLines={1}
        >
          {musicLabel(track.title, translate)}
        </Text>
        <View style={styles.trackMetaRow}>
          <Text style={styles.trackArtist} numberOfLines={1}>
            {musicLabel(track.artist, translate)}
          </Text>
          {track.played_at && (
            <Text style={styles.trackTimeAgo}>
              • {formatRelativeTime(track.played_at, language)}
            </Text>
          )}
        </View>
      </View>

      {isCurrentPlaying && isPlaying && (
        <Ionicons
          name="volume-high"
          size={18}
          color={accentColor}
          style={{ marginRight: 8 }}
        />
      )}

      <TouchableOpacity
        hitSlop={{ top: 12, bottom: 12, left: 10, right: 10 }}
        accessibilityRole="button"
        accessibilityLabel={translate(isLiked ? 'removeFromFavorites' : 'addToFavorites')}
        onPress={handleFavorite}
        style={styles.trackLikeBtn}
      >
        <Ionicons
          name={isLiked ? 'heart' : 'heart-outline'}
          size={20}
          color={isLiked ? accentColor : libraryColors.secondaryText}
        />
      </TouchableOpacity>

      <TouchableOpacity
        hitSlop={{ top: 12, bottom: 12, left: 10, right: 12 }}
        accessibilityRole="button"
        accessibilityLabel={translate('trackOptions')}
        onPress={handleEllipsis}
        style={styles.trackEllipsisBtn}
      >
        <Ionicons name="ellipsis-horizontal" size={18} color={libraryColors.secondaryText} />
      </TouchableOpacity>
    </TrackRowMenu>
  );
});

const styles = StyleSheet.create({
  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: libraryColors.surface,
    borderRadius: 12,
    marginBottom: 8,
  },
  trackImage: {
    width: 46,
    height: 46,
    borderRadius: 8,
    backgroundColor: '#1c1c22',
    marginRight: 12,
  },
  trackInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  trackTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 3,
  },
  trackMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  trackArtist: {
    flexShrink: 1,
    fontSize: 13,
    color: libraryColors.secondaryText,
  },
  trackTimeAgo: {
    fontSize: 12,
    color: libraryColors.secondaryText,
    marginLeft: 4,
  },
  trackLikeBtn: {
    padding: 6,
  },
  trackEllipsisBtn: {
    padding: 6,
  },
});
