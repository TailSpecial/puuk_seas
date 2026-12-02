import React, { useCallback } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import TrackRowMenu from '../../shared/components/TrackRowMenu';
import CoverImage from '../../shared/media/CoverImage';
import { useLanguage, useTranslation } from '../../shared/localization/useLanguage';
import { musicLabel } from '../../shared/localization/musicLabel';
import { translateMessage } from '../../shared/localization/translations';
import { useTheme, useThemedStyles } from '../../shared/theme';

const createStyles = ({ colors, radii, spacing, typography }) =>
  StyleSheet.create({
    trackRow: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 56,
      paddingVertical: spacing.xs,
      paddingLeft: spacing.sm,
      paddingRight: spacing.xxs,
      backgroundColor: colors.surface,
      borderRadius: radii.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      marginBottom: spacing.xs,
    },
    trackRowCurrent: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accentGlow,
    },
    trackImage: {
      width: 48,
      height: 48,
      borderRadius: radii.artwork,
      backgroundColor: colors.surfaceRaised,
      marginRight: spacing.sm,
    },
    trackInfo: {
      flex: 1,
      justifyContent: 'center',
      marginRight: spacing.xxs,
    },
    trackTitle: {
      ...typography.headline,
      color: colors.textPrimary,
      marginBottom: 2,
    },
    trackMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    trackArtist: {
      flexShrink: 1,
      ...typography.subhead,
      color: colors.textSecondary,
    },
    trackTimeAgo: {
      ...typography.footnote,
      color: colors.textTertiary,
      marginLeft: spacing.xxs,
    },
    playingIcon: {
      marginRight: spacing.xxs,
    },
    actionButton: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });

// Relative time formatting for history
function formatRelativeTime(dateStr, language) {
  if (!dateStr) return '';
  try {
    const utcDate = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(dateStr)
      ? dateStr.replace(' ', 'T') + 'Z'
      : dateStr;
    const date = new Date(utcDate);
    if (!Number.isFinite(date.getTime())) return '';
    const now = new Date();
    const diffSec = Math.floor((now - date) / 1000);

    if (diffSec < 60) return translateMessage('justNow', language);
    if (diffSec < 3600)
      return translateMessage('minutesAgo', language, {
        count: Math.floor(diffSec / 60),
      });
    if (diffSec < 86400)
      return translateMessage('hoursAgo', language, {
        count: Math.floor(diffSec / 3600),
      });
    if (diffSec < 172800) return translateMessage('yesterday', language);
    return date.toLocaleDateString(language, {
      day: 'numeric',
      month: 'short',
    });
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
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const effectiveAccent = accentColor || colors.accent;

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
      style={[styles.trackRow, isCurrentPlaying && styles.trackRowCurrent]}
      activeOpacity={0.65}
      onPress={handlePlay}
    >
      <CoverImage source={track.coverArt} style={styles.trackImage} />

      <View style={styles.trackInfo}>
        <Text
          style={[
            styles.trackTitle,
            isCurrentPlaying && { color: effectiveAccent },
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
          color={effectiveAccent}
          style={styles.playingIcon}
        />
      )}

      <TouchableOpacity
        hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
        accessibilityRole="button"
        accessibilityLabel={translate(
          isLiked ? 'removeFromFavorites' : 'addToFavorites',
        )}
        onPress={handleFavorite}
        style={styles.actionButton}
      >
        <Ionicons
          name={isLiked ? 'heart' : 'heart-outline'}
          size={20}
          color={isLiked ? effectiveAccent : colors.textSecondary}
        />
      </TouchableOpacity>

      <TouchableOpacity
        hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
        accessibilityRole="button"
        accessibilityLabel={translate('trackOptions')}
        onPress={handleEllipsis}
        style={styles.actionButton}
      >
        <Ionicons
          name="ellipsis-horizontal"
          size={20}
          color={colors.textSecondary}
        />
      </TouchableOpacity>
    </TrackRowMenu>
  );
});
