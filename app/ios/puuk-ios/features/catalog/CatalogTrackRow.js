import React, { useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import TrackRowMenu from '../../shared/components/TrackRowMenu';
import CoverImage from '../../shared/media/CoverImage';
import { useTranslation } from '../../shared/localization/useLanguage';
import { musicLabel } from '../../shared/localization/musicLabel';
import { useTheme, useThemedStyles } from '../../shared/theme';

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

function withSystemReduceMotion(animation) {
  return typeof animation?.reduceMotion === 'function' && ReduceMotion?.System
    ? animation.reduceMotion(ReduceMotion.System)
    : animation;
}

const createStyles = ({ colors, radii, spacing, typography }) =>
  StyleSheet.create({
    libraryRow: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 56,
      paddingHorizontal: spacing.gutter,
      paddingVertical: spacing.xs,
    },
    libraryRowImage: {
      width: 48,
      height: 48,
      borderRadius: radii.artwork,
      backgroundColor: colors.surfaceRaised,
    },
    libraryRowInfo: {
      flex: 1,
      marginLeft: spacing.sm,
      marginRight: spacing.xs,
      justifyContent: 'center',
    },
    libraryRowTitle: {
      ...typography.headline,
      color: colors.textPrimary,
      marginBottom: 2,
    },
    libraryRowTitleCurrent: {
      color: colors.accent,
    },
    libraryRowArtist: {
      ...typography.subhead,
      color: colors.textSecondary,
    },
    playingIcon: {
      marginRight: spacing.xxs,
    },
    ellipsisButton: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: -spacing.xs,
    },
  });

const CatalogTrackRow = React.memo(function CatalogTrackRow({
  track,
  onPress,
  animationIndex,
  onPressEllipsis,
  isCurrent = false,
  isPlaying = false,
  style,
}) {
  const translate = useTranslation();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const handlePress = useCallback(() => {
    if (onPress) onPress(track);
  }, [onPress, track]);

  const handleEllipsis = useCallback(() => {
    if (onPressEllipsis) onPressEllipsis(track);
  }, [onPressEllipsis, track]);

  const title = musicLabel(track.title, translate);
  const entering =
    animationIndex === undefined
      ? undefined
      : withSystemReduceMotion(
          FadeInDown.delay(Math.min(animationIndex * 20, 300)).duration(280),
        );

  return (
    <TrackRowMenu
      track={track}
      as={AnimatedTouchable}
      entering={entering}
      style={[styles.libraryRow, style]}
      activeOpacity={0.6}
      onPress={handlePress}
    >
      <CoverImage source={track.coverArt} style={styles.libraryRowImage} />
      <View style={styles.libraryRowInfo}>
        <Text
          style={[
            styles.libraryRowTitle,
            isCurrent && styles.libraryRowTitleCurrent,
          ]}
          numberOfLines={1}
        >
          {title}
        </Text>
        <Text style={styles.libraryRowArtist} numberOfLines={1}>
          {musicLabel(track.artist, translate)}
        </Text>
      </View>
      {isCurrent && isPlaying && (
        <Ionicons
          name="volume-high"
          size={18}
          color={colors.accent}
          style={styles.playingIcon}
        />
      )}
      <TouchableOpacity
        style={styles.ellipsisButton}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        onPress={handleEllipsis}
        accessibilityRole="button"
        accessibilityLabel={translate('actionsForTrack', { title })}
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

export default CatalogTrackRow;
