import { useTranslation } from '../../shared/localization/useLanguage';
import { musicLabel } from '../../shared/localization/musicLabel';
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  TextInput,
  Keyboard,
  DeviceEventEmitter,
} from 'react-native';
// Gesture-aware carousels keep their horizontal swipe instead of handing it
// to the tab-switch pan in MainTabs.
import { ScrollView as GestureScrollView } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import TrackRowMenu from '../../shared/components/TrackRowMenu';
import AlbumPreviewMenu from '../../shared/components/AlbumPreviewMenu';
import CoverImage from '../../shared/media/CoverImage';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeInRight,
  ReduceMotion,
} from 'react-native-reanimated';
import { authFetch, SERVER_URL } from '../../shared/api/api';
import {
  getTrackId,
  areTrackIdsEqual,
  normalizeTrack,
} from '../../shared/domain/trackAdapter';
import { GlassSurface, useTheme, useThemedStyles } from '../../shared/theme';

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

function withSystemReduceMotion(animation) {
  return typeof animation?.reduceMotion === 'function' && ReduceMotion?.System
    ? animation.reduceMotion(ReduceMotion.System)
    : animation;
}

const SEARCH_FILTERS = [
  { value: 'all', labelKey: 'libraryAll' },
  { value: 'tracks', labelKey: 'tracks' },
  { value: 'albums', labelKey: 'albums' },
  { value: 'artists', labelKey: 'artists' },
];

const createStyles = ({ colors, radii, spacing, typography }) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    // ── Search Bar ──
    searchBarSection: {
      paddingHorizontal: spacing.gutter,
      paddingTop: spacing.xs,
      paddingBottom: spacing.sm,
    },
    searchBarContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 46,
      paddingLeft: spacing.md,
      paddingRight: spacing.xs,
    },
    searchIcon: {
      marginRight: spacing.xs,
    },
    searchInput: {
      flex: 1,
      ...typography.body,
      color: colors.textPrimary,
      paddingVertical: 0,
    },
    searchClearBtn: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: -spacing.xxs,
    },

    // ── Filter Chips ──
    filterChipsRow: {
      marginBottom: spacing.md,
    },
    filterChipsScroll: {
      gap: spacing.xs,
      paddingVertical: spacing.xxs,
    },
    filterChip: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 38,
      paddingHorizontal: spacing.md,
      borderRadius: radii.full,
      backgroundColor: colors.surfaceRaised,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      gap: spacing.xxs,
    },
    filterChipSelected: {
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accent,
    },
    filterChipText: {
      ...typography.subhead,
      fontWeight: '500',
      color: colors.textSecondary,
    },
    filterChipTextSelected: {
      color: colors.accent,
      fontWeight: '700',
    },

    // ── Scroll ──
    scrollView: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: spacing.gutter,
    },
    bottomSpacer: {
      height: 120,
    },

    // ── Section ──
    resultsWrapper: {
      marginTop: spacing.xxs,
    },
    sectionBlock: {
      marginBottom: spacing.xl,
    },
    sectionTitle: {
      ...typography.title2,
      color: colors.textPrimary,
      marginBottom: spacing.sm,
    },
    horizontalScroll: {
      gap: spacing.sm,
      paddingBottom: spacing.xxs,
    },

    // ── Artist Card ──
    artistCard: {
      width: 96,
      alignItems: 'center',
    },
    artistAvatar: {
      width: 78,
      height: 78,
      borderRadius: radii.full,
      overflow: 'hidden',
      backgroundColor: colors.surfaceRaised,
      marginBottom: spacing.xs,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
    },
    artistImage: {
      width: '100%',
      height: '100%',
    },
    artistPlaceholder: {
      width: '100%',
      height: '100%',
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: colors.surface,
    },
    artistName: {
      ...typography.footnote,
      fontWeight: '600',
      color: colors.textPrimary,
      textAlign: 'center',
      width: '100%',
      marginBottom: 2,
    },
    artistSub: {
      ...typography.footnote,
      color: colors.textTertiary,
      textAlign: 'center',
      width: '100%',
    },

    // ── Album Card ──
    albumCard: {
      width: 132,
    },
    albumCoverContainer: {
      width: 132,
      height: 132,
      borderRadius: radii.artworkLarge,
      backgroundColor: colors.surfaceRaised,
      overflow: 'hidden',
      marginBottom: spacing.xs,
      position: 'relative',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
    },
    albumImage: {
      width: '100%',
      height: '100%',
    },
    albumIconBadge: {
      position: 'absolute',
      bottom: spacing.xs,
      right: spacing.xs,
      width: 28,
      height: 28,
      borderRadius: radii.full,
      backgroundColor: colors.scrim,
      justifyContent: 'center',
      alignItems: 'center',
    },
    albumTitle: {
      ...typography.subhead,
      fontWeight: '600',
      color: colors.textPrimary,
      marginBottom: 2,
      width: '100%',
    },
    albumArtist: {
      ...typography.footnote,
      color: colors.textSecondary,
      width: '100%',
    },

    // ── Results List ──
    resultsList: {
      backgroundColor: colors.surface,
      borderRadius: radii.md,
      overflow: 'hidden',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
    },
    resultRow: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 56,
      paddingLeft: spacing.sm,
      paddingRight: spacing.xxs,
      paddingVertical: spacing.xs,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    resultRowLast: {
      borderBottomWidth: 0,
    },
    resultRowCurrent: {
      backgroundColor: colors.accentSoft,
    },
    resultImage: {
      width: 48,
      height: 48,
      borderRadius: radii.artwork,
      backgroundColor: colors.surfaceRaised,
    },
    resultInfo: {
      flex: 1,
      marginLeft: spacing.sm,
      marginRight: spacing.xxs,
      justifyContent: 'center',
    },
    resultTitle: {
      ...typography.headline,
      color: colors.textPrimary,
      marginBottom: 2,
    },
    resultArtist: {
      ...typography.subhead,
      color: colors.textSecondary,
    },
    playingIcon: {
      marginRight: spacing.xxs,
    },
    ellipsisBtn: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },

    // ── Unified Empty / Initial / Error States ──
    stateContainer: {
      alignItems: 'center',
      paddingTop: 72,
      paddingHorizontal: spacing.gutter,
      gap: spacing.xs,
    },
    stateIconCircle: {
      width: 72,
      height: 72,
      borderRadius: radii.full,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: spacing.xs,
    },
    stateTitle: {
      ...typography.title3,
      color: colors.textPrimary,
      textAlign: 'center',
    },
    errorTitle: {
      ...typography.title3,
      color: colors.danger,
      textAlign: 'center',
    },
    stateHint: {
      ...typography.subhead,
      color: colors.textSecondary,
      textAlign: 'center',
      maxWidth: 280,
    },
    loadingState: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingTop: 64,
      gap: spacing.sm,
    },
    loadingText: {
      ...typography.subhead,
      color: colors.textSecondary,
    },
    retryButton: {
      marginTop: spacing.sm,
      minHeight: 44,
      paddingHorizontal: spacing.lg,
      borderRadius: radii.full,
      backgroundColor: colors.surfaceRaised,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      justifyContent: 'center',
      alignItems: 'center',
    },
    retryText: {
      ...typography.callout,
      fontWeight: '600',
      color: colors.accent,
    },
  });

// ─── Search Result Track Row ─────────────────────────────────────────────
const SearchResultRow = ({
  track,
  onPress,
  index,
  isLast,
  onPressEllipsis,
  isCurrentPlaying,
  isPlaying,
  colors,
  styles,
  translate,
}) => (
  <TrackRowMenu
    track={track}
    as={AnimatedTouchable}
    entering={withSystemReduceMotion(FadeInDown.delay(index * 25).duration(250))}
    style={[
      styles.resultRow,
      isLast && styles.resultRowLast,
      isCurrentPlaying && styles.resultRowCurrent,
    ]}
    activeOpacity={0.65}
    onPress={() => onPress(track)}
    accessibilityRole="button"
    accessibilityLabel={translate('playTrackBy', {
      title: musicLabel(track.title, translate),
      artist: musicLabel(track.artist, translate),
    })}
  >
    <CoverImage source={track.coverArt} style={styles.resultImage} />
    <View style={styles.resultInfo}>
      <Text
        style={[styles.resultTitle, isCurrentPlaying && { color: colors.accent }]}
        numberOfLines={1}
        ellipsizeMode="tail"
      >
        {musicLabel(track.title, translate)}
      </Text>
      <Text style={styles.resultArtist} numberOfLines={1} ellipsizeMode="tail">
        {musicLabel(track.artist, translate)}{' '}
        {track.album &&
        musicLabel(track.album, translate) !== translate('unknownAlbum')
          ? `• ${musicLabel(track.album, translate)}`
          : ''}
      </Text>
    </View>

    {isCurrentPlaying && isPlaying && (
      <Ionicons
        name="volume-high"
        size={18}
        color={colors.accent}
        style={styles.playingIcon}
      />
    )}

    <TouchableOpacity
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      onPress={() => onPressEllipsis && onPressEllipsis(track)}
      style={styles.ellipsisBtn}
      accessibilityRole="button"
      accessibilityLabel={translate('moreOptionsFor', {
        title: musicLabel(track.title, translate),
      })}
    >
      <Ionicons
        name="ellipsis-horizontal"
        size={20}
        color={colors.textSecondary}
      />
    </TouchableOpacity>
  </TrackRowMenu>
);

// ─── Artist Card ──────────────────────────────────────────────────────────
const ArtistCard = ({ artist, onPress, index, colors, styles, translate }) => (
  <AnimatedTouchable
    entering={withSystemReduceMotion(
      FadeInRight.delay(index * 35).duration(280),
    )}
    style={styles.artistCard}
    activeOpacity={0.7}
    onPress={() => onPress(artist)}
    accessibilityRole="button"
    accessibilityLabel={translate('artistCard', {
      name: musicLabel(artist.name, translate),
      tracks: translate('trackCount', { count: artist.track_count ?? 0 }),
    })}
    testID={`artist-card-${artist.artist_id || artist.id}`}
  >
    <View style={styles.artistAvatar}>
      {artist.coverArt ? (
        <CoverImage source={artist.coverArt} style={styles.artistImage} />
      ) : (
        <View style={styles.artistPlaceholder}>
          <Ionicons name="person" size={32} color={colors.accent} />
        </View>
      )}
    </View>
    <Text style={styles.artistName} numberOfLines={1} ellipsizeMode="tail">
      {musicLabel(artist.name, translate)}
    </Text>
    <Text style={styles.artistSub} numberOfLines={1} ellipsizeMode="tail">
      {translate('trackCount', { count: artist.track_count ?? 0 })}
    </Text>
  </AnimatedTouchable>
);

// ─── Album Card ───────────────────────────────────────────────────────────
const AlbumCard = ({ album, onPress, index, colors, styles, translate }) => (
  <AlbumPreviewMenu
    as={AnimatedTouchable}
    album={album}
    entering={withSystemReduceMotion(
      FadeInRight.delay(index * 35).duration(280),
    )}
    style={styles.albumCard}
    activeOpacity={0.7}
    onPress={() => onPress(album)}
    accessibilityRole="button"
    accessibilityLabel={translate('albumCard', {
      title: musicLabel(album.title, translate),
      artist: musicLabel(album.artist, translate),
    })}
    testID={`album-card-${album.id}`}
  >
    <View style={styles.albumCoverContainer}>
      <CoverImage source={album.coverArt} style={styles.albumImage} />
      <View style={styles.albumIconBadge}>
        <Ionicons name="disc-outline" size={16} color={colors.textPrimary} />
      </View>
    </View>
    <Text style={styles.albumTitle} numberOfLines={1} ellipsizeMode="tail">
      {musicLabel(album.title, translate)}
    </Text>
    <Text style={styles.albumArtist} numberOfLines={1} ellipsizeMode="tail">
      {musicLabel(album.artist, translate)}
    </Text>
  </AlbumPreviewMenu>
);

// ─── Main SearchScreen ─────────────────────────────────────────────
export default function SearchScreen({
  navigation,
  onPlayTrack,
  onAddToPlaylist,
  currentTrack,
  isPlaying,
}) {
  const translate = useTranslation();
  const { colors, radii } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [results, setResults] = useState({
    tracks: [],
    albums: [],
    artists: [],
  });
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchError, setSearchError] = useState(null);

  const searchTimerRef = useRef(null);
  const searchInputRef = useRef(null);
  const scrollViewRef = useRef(null);
  const abortControllerRef = useRef(null);
  const latestRequestIdRef = useRef(0);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(
      'PUUK_SCROLL_TO_TOP_SEARCH',
      () => {
        scrollViewRef.current?.scrollTo({ y: 0, animated: true });
      },
    );
    return () => sub.remove();
  }, []);

  // Auto-focus search input on mount
  useEffect(() => {
    const timer = setTimeout(() => {
      searchInputRef.current?.focus();
    }, 400);
    return () => clearTimeout(timer);
  }, []);

  // Cleanup timer and abort in-flight fetch on unmount
  useEffect(() => {
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
      if (abortControllerRef.current) abortControllerRef.current.abort();
      latestRequestIdRef.current += 1;
    };
  }, []);

  // ── Search with debounce and cancellation ──
  const performSearch = useCallback(async (query) => {
    const trimmed = query.trim();
    if (!trimmed) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      latestRequestIdRef.current += 1;
      setResults({ tracks: [], albums: [], artists: [] });
      setActiveFilter('all');
      setIsSearching(false);
      setHasSearched(false);
      setSearchError(null);
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const requestId = ++latestRequestIdRef.current;

    setIsSearching(true);
    setSearchError(null);

    try {
      const response = await authFetch(
        `/api/search?q=${encodeURIComponent(trimmed)}&limit=30`,
        { signal: controller.signal },
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();

      if (requestId !== latestRequestIdRef.current) {
        return;
      }

      let tracks = [];
      let albums = [];
      let artists = [];

      if (Array.isArray(data)) {
        tracks = data
          .map((t) => normalizeTrack(t, { serverUrl: SERVER_URL }))
          .filter(Boolean);
      } else if (data && typeof data === 'object') {
        tracks = (data.tracks || [])
          .map((t) => normalizeTrack(t, { serverUrl: SERVER_URL }))
          .filter(Boolean);
        albums = data.albums || [];
        artists = data.artists || [];
      }

      setResults({ tracks, albums, artists });
      setActiveFilter('all');
      setSearchError(null);
    } catch (error) {
      if (error?.name === 'AbortError' || controller.signal.aborted) {
        return;
      }
      if (requestId !== latestRequestIdRef.current) {
        return;
      }
      console.warn('Search error:', error);
      setResults({ tracks: [], albums: [], artists: [] });
      setSearchError(true);
    } finally {
      if (requestId === latestRequestIdRef.current) {
        setIsSearching(false);
        setHasSearched(true);
      }
    }
  }, []);

  const handleSearchChange = useCallback(
    (text) => {
      setSearchQuery(text);
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
      }
      if (!text.trim()) {
        if (abortControllerRef.current) {
          abortControllerRef.current.abort();
          abortControllerRef.current = null;
        }
        latestRequestIdRef.current += 1;
        setResults({ tracks: [], albums: [], artists: [] });
        setActiveFilter('all');
        setIsSearching(false);
        setHasSearched(false);
        setSearchError(null);
        return;
      }
      searchTimerRef.current = setTimeout(() => {
        performSearch(text);
      }, 350);
    },
    [performSearch],
  );

  const clearSearch = useCallback(() => {
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    latestRequestIdRef.current += 1;
    setSearchQuery('');
    setResults({ tracks: [], albums: [], artists: [] });
    setActiveFilter('all');
    setIsSearching(false);
    setHasSearched(false);
    setSearchError(null);
    searchInputRef.current?.focus();
  }, []);

  const handleSubmitEditing = useCallback(() => {
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
    }
    if (searchQuery.trim()) {
      performSearch(searchQuery);
    }
  }, [performSearch, searchQuery]);

  const handleTrackPress = useCallback(
    (track) => {
      onPlayTrack?.(track, { source: 'search' });
      Keyboard.dismiss();
    },
    [onPlayTrack],
  );

  const handleAlbumPress = useCallback(
    (album) => {
      Keyboard.dismiss();
      navigation?.navigate('Album', {
        albumId: album.id,
        albumTitle: album.title,
        coverArt: album.coverArt,
      });
    },
    [navigation],
  );

  const handleArtistPress = useCallback(
    (artist) => {
      Keyboard.dismiss();
      const artistId = artist?.artist_id || artist?.id;
      if (artistId && navigation?.navigate) {
        navigation.navigate('ArtistDetail', { artistId });
      }
    },
    [navigation],
  );

  const totalResults =
    results.tracks.length + results.albums.length + results.artists.length;

  const availableFilters = useMemo(
    () =>
      SEARCH_FILTERS.filter(
        ({ value }) => value === 'all' || (results[value]?.length ?? 0) > 0,
      ),
    [results],
  );

  const showArtists =
    results.artists.length > 0 &&
    (activeFilter === 'all' || activeFilter === 'artists');
  const showAlbums =
    results.albums.length > 0 &&
    (activeFilter === 'all' || activeFilter === 'albums');
  const showTracks =
    results.tracks.length > 0 &&
    (activeFilter === 'all' || activeFilter === 'tracks');

  return (
    <View style={styles.container}>
      {/* ── Search Bar ── */}
      <Animated.View
        entering={withSystemReduceMotion(FadeInDown.duration(300))}
        style={styles.searchBarSection}
      >
        <GlassSurface
          variant="control"
          radius={radii.full}
          style={styles.searchBarContainer}
        >
          <Ionicons
            name="search"
            size={18}
            color={colors.textSecondary}
            style={styles.searchIcon}
          />
          <TextInput
            ref={searchInputRef}
            style={styles.searchInput}
            placeholder={translate('searchPlaceholder')}
            placeholderTextColor={colors.textTertiary}
            value={searchQuery}
            onChangeText={handleSearchChange}
            onSubmitEditing={handleSubmitEditing}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            accessibilityLabel={translate('searchMusic')}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={clearSearch}
              style={styles.searchClearBtn}
              hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
              accessibilityRole="button"
              accessibilityLabel={translate('clearSearch')}
            >
              <Ionicons
                name="close-circle"
                size={18}
                color={colors.textSecondary}
              />
            </TouchableOpacity>
          )}
        </GlassSurface>
      </Animated.View>

      {/* ── Content ── */}
      <ScrollView
        ref={scrollViewRef}
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: currentTrack ? 100 : 70 },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {/* Initial state — no query */}
        {!searchQuery.trim() && !hasSearched && !isSearching && !searchError && (
          <Animated.View
            entering={withSystemReduceMotion(FadeIn.duration(300))}
            style={styles.stateContainer}
          >
            <View style={styles.stateIconCircle}>
              <Ionicons name="search" size={32} color={colors.textTertiary} />
            </View>
            <Text style={styles.stateTitle}>{translate('findMusic')}</Text>
            <Text style={styles.stateHint}>
              {translate('searchInstructions')}
            </Text>
          </Animated.View>
        )}

        {/* Loading */}
        {isSearching && (
          <Animated.View
            entering={withSystemReduceMotion(FadeIn.duration(200))}
            style={styles.loadingState}
          >
            <ActivityIndicator color={colors.accent} size="small" />
            <Text style={styles.loadingText}>{translate('searching')}</Text>
          </Animated.View>
        )}

        {/* ─── Search Results ─── */}
        {!isSearching && !searchError && hasSearched && totalResults > 0 && (
          <View style={styles.resultsWrapper}>
            {availableFilters.length > 2 && (
              <GestureScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.filterChipsRow}
                contentContainerStyle={styles.filterChipsScroll}
              >
                {availableFilters.map(({ value, labelKey }) => {
                  const isSelected = activeFilter === value;
                  return (
                    <TouchableOpacity
                      key={value}
                      style={[
                        styles.filterChip,
                        isSelected && styles.filterChipSelected,
                      ]}
                      activeOpacity={0.75}
                      hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                      onPress={() => setActiveFilter(value)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      testID={`search-filter-${value}`}
                    >
                      {isSelected && (
                        <Ionicons
                          name="checkmark"
                          size={14}
                          color={colors.accent}
                        />
                      )}
                      <Text
                        style={[
                          styles.filterChipText,
                          isSelected && styles.filterChipTextSelected,
                        ]}
                      >
                        {translate(labelKey)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </GestureScrollView>
            )}

            {/* 1. Artists Section */}
            {showArtists && (
              <View style={styles.sectionBlock}>
                <Text style={styles.sectionTitle}>{translate('artists')}</Text>
                <GestureScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.horizontalScroll}
                >
                  {results.artists.map((artist, idx) => (
                    <ArtistCard
                      translate={translate}
                      key={`art-${artist.artist_id || artist.id || artist.name}-${idx}`}
                      artist={artist}
                      onPress={handleArtistPress}
                      index={idx}
                      colors={colors}
                      styles={styles}
                    />
                  ))}
                </GestureScrollView>
              </View>
            )}

            {/* 2. Albums Section */}
            {showAlbums && (
              <View style={styles.sectionBlock}>
                <Text style={styles.sectionTitle}>{translate('albums')}</Text>
                <GestureScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.horizontalScroll}
                >
                  {results.albums.map((album, idx) => (
                    <AlbumCard
                      translate={translate}
                      key={`alb-${album.id}-${idx}`}
                      album={album}
                      onPress={handleAlbumPress}
                      index={idx}
                      colors={colors}
                      styles={styles}
                    />
                  ))}
                </GestureScrollView>
              </View>
            )}

            {/* 3. Tracks Section */}
            {showTracks && (
              <View style={styles.sectionBlock}>
                <Text style={styles.sectionTitle}>{translate('tracks')}</Text>
                <View style={styles.resultsList}>
                  {results.tracks.map((track, index) => (
                    <SearchResultRow
                      translate={translate}
                      key={`search-${getTrackId(track) ?? index}`}
                      track={track}
                      onPress={handleTrackPress}
                      index={index}
                      isLast={index === results.tracks.length - 1}
                      onPressEllipsis={onAddToPlaylist}
                      isCurrentPlaying={areTrackIdsEqual(currentTrack, track)}
                      isPlaying={isPlaying}
                      colors={colors}
                      styles={styles}
                    />
                  ))}
                </View>
              </View>
            )}
          </View>
        )}

        {/* Empty results */}
        {!isSearching && !searchError && hasSearched && totalResults === 0 && (
          <Animated.View
            entering={withSystemReduceMotion(FadeIn.duration(300))}
            style={styles.stateContainer}
            testID="empty-state"
          >
            <View style={styles.stateIconCircle}>
              <Ionicons
                name="musical-notes-outline"
                size={32}
                color={colors.textTertiary}
              />
            </View>
            <Text style={styles.stateTitle}>
              {translate('noSearchResults')}
            </Text>
            <Text style={styles.stateHint}>
              {translate('searchSuggestions')}
            </Text>
          </Animated.View>
        )}

        {/* Error state */}
        {!isSearching && !!searchError && (
          <Animated.View
            entering={withSystemReduceMotion(FadeIn.duration(300))}
            style={styles.stateContainer}
            testID="error-state"
            accessibilityRole="alert"
          >
            <View style={styles.stateIconCircle}>
              <Ionicons
                name="alert-circle-outline"
                size={32}
                color={colors.danger}
              />
            </View>
            <Text style={styles.errorTitle}>
              {translate('searchUnavailable')}
            </Text>
            <Text style={styles.stateHint}>{translate('searchFailed')}</Text>
            <TouchableOpacity
              style={styles.retryButton}
              onPress={() => performSearch(searchQuery)}
              accessibilityRole="button"
              accessibilityLabel={translate('retrySearch')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={styles.retryText}>{translate('tryAgain')}</Text>
            </TouchableOpacity>
          </Animated.View>
        )}

        {/* Bottom spacer */}
        <View style={styles.bottomSpacer} />
      </ScrollView>
    </View>
  );
}
