import { useTranslation } from '../../shared/localization/useLanguage';
import { musicLabel } from '../../shared/localization/musicLabel';
import React, { useCallback, useContext } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
} from 'react-native';
// Gesture-aware carousels keep their horizontal swipe instead of handing it
// to the tab-switch pan in MainTabs.
import { ScrollView as GestureScrollView, FlatList as GestureFlatList } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import TrackRowMenu from '../../shared/components/TrackRowMenu';
import { TrackCardContext } from '../../shared/components/TrackCard';
import CoverImage from '../../shared/media/CoverImage';
import { areTrackIdsEqual, getTrackId } from '../../shared/domain/trackAdapter';
import { useTheme, useThemedStyles } from '../../shared/theme';
import { HOME_TILE_GAP, homeTileSize } from './homeTileSize';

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
      width: HOME_TILE_GAP,
    },
    coverWrapper: {
      borderRadius: radii.md,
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
      ...StyleSheet.absoluteFill,
      backgroundColor: colors.scrim,
      justifyContent: 'center',
      alignItems: 'center',
    },
    tileFooter: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      marginTop: spacing.xs,
    },
    trackInfo: {
      flex: 1,
      minWidth: 0,
    },
    trackTitle: {
      ...typography.subhead,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    trackTitleCurrent: {
      color: colors.accent,
    },
    trackArtist: {
      ...typography.footnote,
      color: colors.textSecondary,
      marginTop: 1,
    },
    likeButton: {
      width: 24,
      height: 36,
      justifyContent: 'flex-start',
      alignItems: 'center',
    },
    // Narrow glyph column; hitSlop keeps the touch target at 44 pt.
    ellipsisButton: {
      width: 24,
      height: 36,
      marginRight: -spacing.xxs,
      justifyContent: 'flex-start',
      alignItems: 'flex-end',
    },
    skeletonTile: {
      marginRight: HOME_TILE_GAP,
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
      height: 13,
      marginTop: spacing.xs,
    },
    skeletonSubtitle: {
      width: '45%',
      height: 11,
      marginTop: spacing.xxs + 2,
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
 * Square tile for one recently listened track: cover, then title and artist.
 */
export const RecentlyListenedTrackRow = React.memo(function RecentlyListenedTrackRow({
  track,
  currentTrack,
  isPlaying,
  onPlayTrack,
  onPressEllipsis,
  size = homeTileSize(390),
}) {
  const translate = useTranslation();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const player = useContext(TrackCardContext);
  const isCurrent = areTrackIdsEqual(track, currentTrack);
  const trackId = getTrackId(track);
  const isLiked = player?.getLiked?.(track) ?? !!track.is_liked;
  const toggleLike = player?.toggleLike;

  // Same contract as TrackCard: the current track pauses or resumes in place.
  const handlePress = useCallback(() => {
    if (isCurrent && player?.togglePlayPause) player.togglePlayPause();
    else onPlayTrack?.(track);
  }, [isCurrent, player, onPlayTrack, track]);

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
      style={{ width: size }}
      activeOpacity={0.75}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityState={{ selected: isCurrent }}
      accessibilityLabel={
        isCurrent && isPlaying
          ? `${translate('pause')}, ${title}, ${artist}`
          : translate('playItemBy', { title: title, artist: artist })
      }
      accessibilityValue={
        isCurrent ? { text: translate(isPlaying ? 'playing' : 'paused') } : undefined
      }
      testID={`recently-listened-card-${trackId}`}
    >
      <View style={[styles.coverWrapper, { width: size, height: size }]}>
        <CoverImage source={track.coverArt} style={styles.coverImage} />

        {isCurrent && (
          <View
            style={styles.playbackBadge}
            accessibilityLabel={isPlaying ? translate('playing') : translate('paused')}
            testID={`recently-listened-${isPlaying ? 'playing' : 'paused'}-${trackId}`}
          >
            <Ionicons
              name={isPlaying ? 'play' : 'pause'}
              size={22}
              color={colors.accent}
            />
          </View>
        )}
      </View>

      <View style={styles.tileFooter}>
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

        {isLiked && toggleLike && (
          <TouchableOpacity
            style={styles.likeButton}
            onPress={() => toggleLike(track, isLiked)}
            accessibilityRole="button"
            accessibilityLabel={translate('removeFromFavorites')}
            accessibilityState={{ selected: isLiked }}
            hitSlop={{ top: 4, bottom: 4, left: 10, right: 10 }}
          >
            <Ionicons name="heart" size={16} color={colors.accent} />
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.ellipsisButton}
          activeOpacity={0.7}
          onPress={handleEllipsis}
          accessibilityRole="button"
          accessibilityLabel={translate('actionsForTrack', { title: title })}
          hitSlop={{ top: 4, bottom: 4, left: 10, right: 10 }}
          testID={`recently-listened-ellipsis-${trackId}`}
        >
          <Ionicons
            name="ellipsis-horizontal"
            size={18}
            color={colors.textSecondary}
          />
        </TouchableOpacity>
      </View>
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
  const { width: screenWidth } = useWindowDimensions();
  const tileSize = homeTileSize(screenWidth);

  const hasTracks = Array.isArray(tracks) && tracks.length > 0;

  const renderTile = useCallback(
    ({ item: track }) => {
      const isCurrent = areTrackIdsEqual(track, currentTrack);
      return (
        <RecentlyListenedTrackRow
          track={track}
          currentTrack={currentTrack}
          isCurrent={isCurrent}
          isPlaying={isCurrent && Boolean(isPlaying)}
          onPlayTrack={onPlayTrack}
          onPressEllipsis={onPressEllipsis}
          size={tileSize}
        />
      );
    },
    [currentTrack, isPlaying, onPlayTrack, onPressEllipsis, tileSize],
  );

  const keyExtractor = useCallback(
    (track, index) => String(getTrackId(track) ?? index),
    [],
  );

  const getItemLayout = useCallback(
    (_data, index) => ({
      length: tileSize,
      offset: (tileSize + HOME_TILE_GAP) * index,
      index,
    }),
    [tileSize],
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
          scrollEnabled={false}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollList}
          testID="recently-listened-skeleton"
        >
          {[0, 1, 2].map((key) => (
            <View key={key} style={[styles.skeletonTile, { width: tileSize }]}>
              <View
                style={[
                  styles.coverWrapper,
                  styles.skeletonBox,
                  { width: tileSize, height: tileSize },
                ]}
              />
              <View style={[styles.skeletonText, styles.skeletonTitle]} />
              <View style={[styles.skeletonText, styles.skeletonSubtitle]} />
            </View>
          ))}
        </GestureScrollView>
      ) : (
        <GestureFlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={tracks}
          keyExtractor={keyExtractor}
          renderItem={renderTile}
          getItemLayout={getItemLayout}
          ItemSeparatorComponent={ItemSeparator}
          contentContainerStyle={styles.scrollList}
          snapToInterval={tileSize + HOME_TILE_GAP}
          decelerationRate="fast"
          snapToAlignment="start"
          initialNumToRender={4}
          maxToRenderPerBatch={4}
          windowSize={3}
        />
      )}
    </View>
  );
}
