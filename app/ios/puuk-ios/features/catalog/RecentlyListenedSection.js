import { useTranslation } from '../../shared/localization/useLanguage';
import { musicLabel } from '../../shared/localization/musicLabel';
import React, { useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
// Gesture-aware carousels keep their horizontal swipe instead of handing it
// to the tab-switch pan in MainTabs.
import { ScrollView as GestureScrollView, FlatList as GestureFlatList } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import TrackRowMenu from '../../shared/components/TrackRowMenu';
import CoverImage from '../../shared/media/CoverImage';
import { areTrackIdsEqual, getTrackId } from '../../shared/domain/trackAdapter';
import { spacing as themeSpacing, useTheme, useThemedStyles } from '../../shared/theme';

const COLUMN_GAP = themeSpacing.sm;

const createStyles = ({ colors, radii, spacing, typography }) =>
  StyleSheet.create({
    container: {
      marginBottom: spacing.xl,
    },
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-end',
      paddingHorizontal: spacing.gutter,
      marginBottom: spacing.sm,
    },
    headerTitleCol: {
      flex: 1,
    },
    sectionTitle: {
      ...typography.title2,
      color: colors.textPrimary,
    },
    scrollList: {
      paddingHorizontal: spacing.gutter,
      paddingBottom: spacing.xxs,
    },
    separator: {
      width: COLUMN_GAP,
    },
    column: {
      flexDirection: 'column',
      gap: spacing.xs,
    },
    trackRow: {
      minHeight: 64,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: radii.md,
      paddingLeft: spacing.xs,
      paddingRight: spacing.xxs,
      paddingVertical: spacing.xs,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
    },
    trackRowCurrent: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accentGlow,
    },
    coverWrapper: {
      width: 48,
      height: 48,
      borderRadius: radii.artwork,
      backgroundColor: colors.surfaceRaised,
      overflow: 'hidden',
      position: 'relative',
      justifyContent: 'center',
      alignItems: 'center',
    },
    coverImage: {
      width: '100%',
      height: '100%',
    },
    playbackBadge: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: colors.scrim,
      justifyContent: 'center',
      alignItems: 'center',
    },
    trackInfo: {
      flex: 1,
      marginLeft: spacing.sm,
      marginRight: spacing.xxs,
      justifyContent: 'center',
    },
    trackTitle: {
      ...typography.headline,
      color: colors.textPrimary,
    },
    trackTitleCurrent: {
      color: colors.accent,
    },
    trackArtist: {
      ...typography.subhead,
      color: colors.textSecondary,
      marginTop: 2,
    },
    ellipsisButton: {
      width: 44,
      height: 44,
      justifyContent: 'center',
      alignItems: 'center',
    },
    skeletonBox: {
      backgroundColor: colors.surfaceRaised,
    },
    skeletonText: {
      borderRadius: radii.xs,
      backgroundColor: colors.surfaceRaised,
    },
    skeletonTitle: {
      width: '70%',
      height: 15,
    },
    skeletonSubtitle: {
      width: '45%',
      height: 12,
      marginTop: spacing.xs,
    },
    skeletonPeek: {
      width: 50,
    },
  });

/**
 * Splits tracks into columns where each column contains 2 tracks stacked vertically.
 *
 * @param {Array<Object>} tracks
 * @param {number} [rowsCount=2]
 * @returns {Array<Array<Object>>}
 */
export function chunkTracksIntoColumns(tracks, rowsCount = 2) {
  if (!Array.isArray(tracks) || tracks.length === 0) return [];
  const columns = [];
  for (let i = 0; i < tracks.length; i += rowsCount) {
    columns.push(tracks.slice(i, i + rowsCount));
  }
  return columns;
}

// Alias for backward compatibility
export const chunkTracksIntoPages = chunkTracksIntoColumns;

/**
 * Single track row inside a column (width ~85% of screen).
 */
export const RecentlyListenedTrackRow = React.memo(function RecentlyListenedTrackRow({
  track,
  currentTrack,
  isPlaying,
  onPlayTrack,
  onPressEllipsis,
}) {
  const translate = useTranslation();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const isCurrent = areTrackIdsEqual(track, currentTrack);
  const trackId = getTrackId(track);

  const handlePress = useCallback(() => {
    if (onPlayTrack) {
      onPlayTrack(track);
    }
  }, [onPlayTrack, track]);

  const handleEllipsis = useCallback(
    (e) => {
      e?.stopPropagation?.();
      if (onPressEllipsis) {
        onPressEllipsis(track);
      }
    },
    [onPressEllipsis, track],
  );

  const title = musicLabel(track.title, translate) || translate('unknownTrack');
  const artist = musicLabel(track.artist, translate) || translate('unknownArtist');

  return (
    <TrackRowMenu
      track={track}
      style={[styles.trackRow, isCurrent && styles.trackRowCurrent]}
      activeOpacity={0.75}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={translate('playItemBy', { title: title, artist: artist })}
      testID={`recently-listened-card-${trackId}`}
    >
      <View style={styles.coverWrapper}>
        <CoverImage source={track.coverArt} style={styles.coverImage} />

        {isCurrent && (
          <View
            style={styles.playbackBadge}
            accessibilityLabel={isPlaying ? translate('playing') : translate('paused')}
            testID={`recently-listened-${isPlaying ? 'playing' : 'paused'}-${trackId}`}
          >
            <Ionicons
              name={isPlaying ? 'play' : 'pause'}
              size={18}
              color={colors.accent}
            />
          </View>
        )}
      </View>

      <View style={styles.trackInfo}>
        <Text
          style={[styles.trackTitle, isCurrent && styles.trackTitleCurrent]}
          numberOfLines={1}
        >
          {title}
        </Text>
        <Text style={styles.trackArtist} numberOfLines={1}>
          {artist}
        </Text>
      </View>

      <TouchableOpacity
        style={styles.ellipsisButton}
        activeOpacity={0.7}
        onPress={handleEllipsis}
        accessibilityRole="button"
        accessibilityLabel={translate('actionsForTrack', { title: title })}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        testID={`recently-listened-ellipsis-${trackId}`}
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

// Alias for backwards compatibility
export const RecentlyListenedCard = RecentlyListenedTrackRow;

export default function RecentlyListenedSection({
  tracks = [],
  isLoading = false,
  currentTrack = null,
  isPlaying = false,
  onPlayTrack,
  onPressEllipsis,
}) {
  const translate = useTranslation();
  const styles = useThemedStyles(createStyles);
  const windowDims = useWindowDimensions();
  const screenWidth = windowDims?.width || 390;

  // Each column is ~85% of screen width, leaving ~12-15% peek of next column
  const columnWidth = useMemo(() => {
    return Math.round(screenWidth * 0.85);
  }, [screenWidth]);

  const columns = useMemo(() => {
    return chunkTracksIntoColumns(tracks, 2);
  }, [tracks]);

  const hasTracks = Array.isArray(tracks) && tracks.length > 0;

  const renderColumn = useCallback(
    ({ item: columnTracks, index: colIndex }) => (
      <View
        style={[styles.column, { width: columnWidth }]}
        testID={`recently-listened-column-${colIndex}`}
      >
        {columnTracks.map((track) => (
          <RecentlyListenedTrackRow
            key={String(getTrackId(track))}
            track={track}
            currentTrack={currentTrack}
            isPlaying={isPlaying}
            onPlayTrack={onPlayTrack}
            onPressEllipsis={onPressEllipsis}
          />
        ))}
      </View>
    ),
    [columnWidth, currentTrack, isPlaying, onPlayTrack, onPressEllipsis, styles],
  );

  const keyExtractor = useCallback(
    (column, colIdx) => {
      const ids = column.map((t) => getTrackId(t)).join('_');
      return ids || String(colIdx);
    },
    [],
  );

  const ItemSeparator = useCallback(
    () => <View style={styles.separator} />,
    [styles],
  );

  // Empty state: render null (no header, no margins)
  if (!isLoading && !hasTracks) {
    return null;
  }

  return (
    <View style={styles.container} testID="recently-listened-section">
      <View style={styles.sectionHeader}>
        <View style={styles.headerTitleCol}>
          <Text style={styles.sectionTitle}>{translate('recentlyListened')}</Text>
        </View>
      </View>

      {isLoading && !hasTracks ? (
        <GestureScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollList}
        >
          <View
            style={[styles.column, { width: columnWidth }]}
            testID="recently-listened-skeleton"
          >
            {[1, 2].map((key) => (
              <View key={key} style={styles.trackRow}>
                <View style={[styles.coverWrapper, styles.skeletonBox]} />
                <View style={styles.trackInfo}>
                  <View style={[styles.skeletonText, styles.skeletonTitle]} />
                  <View style={[styles.skeletonText, styles.skeletonSubtitle]} />
                </View>
              </View>
            ))}
          </View>
          <View style={styles.separator} />
          {/* Peek of next column */}
          <View style={[styles.column, styles.skeletonPeek]}>
            {[1, 2].map((key) => (
              <View key={key} style={styles.trackRow}>
                <View style={[styles.coverWrapper, styles.skeletonBox]} />
              </View>
            ))}
          </View>
        </GestureScrollView>
      ) : (
        <GestureFlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={columns}
          keyExtractor={keyExtractor}
          renderItem={renderColumn}
          ItemSeparatorComponent={ItemSeparator}
          contentContainerStyle={styles.scrollList}
          snapToInterval={columnWidth + COLUMN_GAP}
          decelerationRate="fast"
          snapToAlignment="start"
        />
      )}
    </View>
  );
}
