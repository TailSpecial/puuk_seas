import { useTranslation } from '../../shared/localization/useLanguage';
import React, { useRef, useCallback, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Platform,
  DeviceEventEmitter,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { areTrackIdsEqual } from '../../shared/domain/trackAdapter';
import { useTheme, useThemedStyles } from '../../shared/theme';
import CatalogTrackRow from './CatalogTrackRow';
import YourMixCard from './YourMixCard';
import GenreMixesSection from './GenreMixesSection';
import RecentlyListenedSection from './RecentlyListenedSection';
import { useRecentlyListened } from './useRecentlyListened';

const createStyles = ({ colors, spacing, typography }) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    headerScrim: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      zIndex: 5,
    },
    scrollContent: {
      paddingTop: 0,
      paddingBottom: 70,
    },
    scrollContentWithPlayer: {
      paddingTop: 0,
      paddingBottom: 100,
    },
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      paddingHorizontal: spacing.gutter,
      marginTop: spacing.xs,
      marginBottom: spacing.sm,
    },
    sectionTitle: {
      ...typography.title2,
      color: colors.textPrimary,
    },
    loadingMoreContainer: {
      paddingVertical: spacing.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    bottomSpacer: {
      height: 120,
    },
  });

const SectionHeader = ({ title, styles }) => (
  <View style={styles.sectionHeader}>
    <Text style={styles.sectionTitle}>{title}</Text>
  </View>
);

export default function HomeScreen({
  tracks = [],
  isPlaying,
  currentTrack,
  onPlayTrack,
  onPlayTrackList,
  onStartWave,
  onAddToPlaylist,
  onPressEllipsis,
  onLoadMoreTracks,
  hasMoreTracks,
  isLoadingMoreTracks,
  currentUser,
  navigation,
  genreMixes,
  isVisible = true,
}) {
  const translate = useTranslation();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const flatListRef = useRef(null);
  const insets = React.useContext(SafeAreaInsetsContext);
  const topInset = insets?.top || (Platform.OS === 'ios' ? 44 : 0);
  const headerScrimHeight = topInset + 84;

  const {
    tracks: recentlyListenedTracks,
    isLoading: isRecentlyListenedLoading,
  } = useRecentlyListened({ currentUser });

  const handleEndReached = useCallback(() => {
    if (
      hasMoreTracks &&
      !isLoadingMoreTracks &&
      typeof onLoadMoreTracks === 'function'
    ) {
      onLoadMoreTracks();
    }
  }, [hasMoreTracks, isLoadingMoreTracks, onLoadMoreTracks]);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(
      'PUUK_SCROLL_TO_TOP_HOME',
      () => {
        flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
      },
    );
    return () => sub.remove();
  }, []);

  const renderItem = useCallback(
    ({ item, index }) => (
      <CatalogTrackRow
        track={item}
        onPress={onPlayTrack}
        animationIndex={index}
        onPressEllipsis={onAddToPlaylist || onPressEllipsis}
        isCurrent={areTrackIdsEqual(item, currentTrack)}
        isPlaying={Boolean(isPlaying)}
      />
    ),
    [onPlayTrack, onAddToPlaylist, onPressEllipsis, currentTrack, isPlaying],
  );

  const keyExtractor = useCallback(
    (item, index) => String(item.id || item.track_id || index),
    [],
  );

  const handleEllipsisTrack = onAddToPlaylist || onPressEllipsis;
  const hasTracks = tracks.length > 0;
  const hasCurrentTrack = Boolean(currentTrack);

  const waveCard = useMemo(
    () => <YourMixCard onPress={onStartWave} isVisible={isVisible} />,
    [onStartWave, isVisible],
  );

  const genreMixesSection = useMemo(
    () => (
      <GenreMixesSection
        currentUser={currentUser}
        navigation={navigation}
        onPlayTrackList={onPlayTrackList}
        sections={genreMixes}
      />
    ),
    [currentUser, navigation, onPlayTrackList, genreMixes],
  );

  const ListHeader = useMemo(
    () => (
      <>
        {waveCard}
        {genreMixesSection}
        <RecentlyListenedSection
          tracks={recentlyListenedTracks}
          isLoading={isRecentlyListenedLoading}
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          onPlayTrack={onPlayTrack}
          onPressEllipsis={handleEllipsisTrack}
        />
        {hasTracks && <SectionHeader title={translate('tracks')} styles={styles} />}
      </>
    ),
    [
      waveCard,
      genreMixesSection,
      recentlyListenedTracks,
      isRecentlyListenedLoading,
      currentTrack,
      isPlaying,
      onPlayTrack,
      handleEllipsisTrack,
      hasTracks,
      translate,
      styles,
    ],
  );

  const ListFooter = useMemo(
    () => (
      <>
        {isLoadingMoreTracks && (
          <View style={styles.loadingMoreContainer}>
            <ActivityIndicator size="small" color={colors.accent} />
          </View>
        )}
        <View style={styles.bottomSpacer} />
      </>
    ),
    [isLoadingMoreTracks, colors.accent, styles],
  );

  return (
    <View style={styles.container} testID="home-screen">
      <FlatList
        ref={flatListRef}
        data={tracks}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        ListHeaderComponent={ListHeader}
        ListFooterComponent={ListFooter}
        contentContainerStyle={
          hasCurrentTrack ? styles.scrollContentWithPlayer : styles.scrollContent
        }
        showsVerticalScrollIndicator={false}
        onEndReached={handleEndReached}
        onEndReachedThreshold={0.5}
        initialNumToRender={15}
        maxToRenderPerBatch={10}
        windowSize={5}
        removeClippedSubviews={Platform.OS !== 'android'}
      />
      <View
        pointerEvents="none"
        style={[styles.headerScrim, { height: headerScrimHeight }]}
        testID="home-header-scrim"
      >
        <LinearGradient
          colors={[
            'rgba(0, 0, 0, 0.85)',
            'rgba(0, 0, 0, 0.65)',
            'rgba(0, 0, 0, 0.35)',
            'rgba(0, 0, 0, 0.08)',
            'transparent',
          ]}
          locations={[0, 0.35, 0.65, 0.88, 1.0]}
          style={StyleSheet.absoluteFill}
        />
      </View>
    </View>
  );
}
