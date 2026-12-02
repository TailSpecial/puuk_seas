import { musicLabel } from '../../shared/localization/musicLabel';
import { useLanguage, useTranslation } from '../../shared/localization/useLanguage';
import { localizedErrorMessage } from '../../shared/localization/errorMessage';
import TrackRowMenu from '../../shared/components/TrackRowMenu';
import AlbumPreviewMenu from '../../shared/components/AlbumPreviewMenu';
import { SHARE_LINKS_ENABLED, presentShareEntity } from '../../utils/shareLinks';
import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import CoverImage from '../../shared/media/CoverImage';
import { subscribeArtistCreditsUpdated } from '../../shared/domain/artistCreditEvents';
import { SERVER_URL } from '../../shared/api/api';
import {
  areTrackIdsEqual,
  getTrackId,
  normalizeTrack,
} from '../../shared/domain/trackAdapter';
import { getArtistDetail } from '../../shared/api/artists';
import { GlassSurface, useTheme, useThemedStyles } from '../../shared/theme';

function shuffleList(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatDuration(seconds) {
  if (typeof seconds !== 'number' || Number.isNaN(seconds) || seconds < 0) {
    return '';
  }
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function formatStats(artist, translate) {
  const parts = [];
  if (typeof artist?.track_count === 'number') {
    parts.push(translate('trackCount', { count: artist.track_count }));
  }
  if (typeof artist?.album_count === 'number') {
    parts.push(translate('albumCount', { count: artist.album_count }));
  }
  return parts.join(' · ');
}

const createStyles = ({ colors, radii, spacing, typography }) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 52,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xxs,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    headerButton: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: {
      flex: 1,
      ...typography.headline,
      color: colors.textPrimary,
      marginHorizontal: spacing.xxs,
    },
    headerSpacer: {
      width: 44,
    },
    center: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: spacing.xl,
      gap: spacing.sm,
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
      marginBottom: spacing.xxs,
    },
    stateText: {
      ...typography.title3,
      color: colors.textPrimary,
      textAlign: 'center',
    },
    stateSubText: {
      ...typography.subhead,
      color: colors.textSecondary,
      textAlign: 'center',
      maxWidth: 280,
    },
    actionButton: {
      minHeight: 44,
      paddingHorizontal: spacing.lg,
      borderRadius: radii.full,
      backgroundColor: colors.surfaceRaised,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      justifyContent: 'center',
      alignItems: 'center',
      marginTop: spacing.xs,
    },
    actionButtonText: {
      ...typography.callout,
      color: colors.textPrimary,
      fontWeight: '600',
    },
    retryButtonText: {
      ...typography.callout,
      color: colors.accent,
      fontWeight: '600',
    },
    scrollContent: {
      paddingBottom: spacing.xxxl,
    },
    artistHero: {
      alignItems: 'center',
      paddingTop: spacing.xl,
      paddingBottom: spacing.lg,
      paddingHorizontal: spacing.gutter,
    },
    avatarImage: {
      width: 156,
      height: 156,
      borderRadius: radii.full,
      backgroundColor: colors.surfaceRaised,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      marginBottom: spacing.md,
    },
    avatarPlaceholder: {
      width: 156,
      height: 156,
      borderRadius: radii.full,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: spacing.md,
    },
    artistName: {
      ...typography.title1,
      color: colors.textPrimary,
      textAlign: 'center',
    },
    artistStats: {
      ...typography.subhead,
      color: colors.textSecondary,
      marginTop: spacing.xs,
      textAlign: 'center',
    },
    heroActionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      width: '100%',
      marginTop: spacing.lg,
    },
    primaryActionButton: {
      flex: 1,
      minHeight: 48,
      borderRadius: radii.full,
      backgroundColor: colors.accent,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
    },
    primaryActionText: {
      ...typography.headline,
      color: colors.onAccent,
    },
    secondaryActionGlass: {
      flex: 1,
    },
    secondaryActionButton: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
    },
    secondaryActionText: {
      ...typography.headline,
      color: colors.textPrimary,
    },
    bulkButton: {
      marginTop: spacing.sm,
    },
    section: {
      marginTop: spacing.lg,
    },
    sectionTitle: {
      ...typography.title2,
      color: colors.textPrimary,
      paddingHorizontal: spacing.gutter,
      marginBottom: spacing.sm,
    },
    tracksContainer: {
      gap: 2,
    },
    trackRow: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 56,
      paddingVertical: spacing.xs,
      paddingHorizontal: spacing.gutter,
    },
    trackRowCurrent: {
      backgroundColor: colors.accentSoft,
    },
    trackNumber: {
      ...typography.subhead,
      fontVariant: ['tabular-nums'],
      fontWeight: '600',
      color: colors.textTertiary,
      width: 24,
      textAlign: 'center',
      marginRight: spacing.xs,
    },
    trackNumberCurrent: {
      color: colors.accent,
    },
    trackThumb: {
      width: 48,
      height: 48,
      borderRadius: radii.artwork,
      backgroundColor: colors.surfaceRaised,
      marginRight: spacing.sm,
    },
    trackInfo: {
      flex: 1,
      marginRight: spacing.xs,
    },
    trackTitle: {
      ...typography.headline,
      color: colors.textPrimary,
      marginBottom: 2,
    },
    trackTitleCurrent: {
      color: colors.accent,
    },
    trackMeta: {
      ...typography.subhead,
      color: colors.textSecondary,
    },
    trackDuration: {
      ...typography.footnote,
      fontVariant: ['tabular-nums'],
      color: colors.textTertiary,
      marginRight: spacing.xxs,
    },
    playingIcon: {
      marginRight: spacing.xxs,
    },
    ellipsisBtn: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: -spacing.xs,
    },
    albumsContainer: {
      gap: spacing.xxs,
    },
    albumRow: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 68,
      paddingVertical: spacing.xs,
      paddingHorizontal: spacing.gutter,
    },
    albumCover: {
      width: 56,
      height: 56,
      borderRadius: radii.artwork,
      backgroundColor: colors.surfaceRaised,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      marginRight: spacing.sm,
    },
    albumInfo: {
      flex: 1,
      marginRight: spacing.xs,
    },
    albumTitle: {
      ...typography.headline,
      color: colors.textPrimary,
      marginBottom: 2,
    },
    albumYear: {
      ...typography.subhead,
      color: colors.textSecondary,
    },
    emptyContainer: {
      marginHorizontal: spacing.gutter,
      paddingVertical: spacing.lg,
      paddingHorizontal: spacing.md,
      borderRadius: radii.md,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyText: {
      ...typography.subhead,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    footerSpacer: {
      height: 120,
    },
  });

export default function ArtistScreen({
  route,
  navigation,
  onPlayTrack,
  onPlayTrackList,
  onPressEllipsis,
  onPressEdit,
  currentUser,
  currentTrack = null,
  isPlaying = false,
}) {
  const translate = useTranslation();
  const language = useLanguage();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const artistId = route?.params?.artistId || route?.params?.id;
  const effectiveUser = currentUser ?? route?.params?.currentUser;
  const isAdmin = effectiveUser?.role === 'admin';

  const [artist, setArtist] = useState(null);
  const [popularTracks, setPopularTracks] = useState([]);
  const [albums, setAlbums] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState(null);
  const [isNotFound, setIsNotFound] = useState(false);
  const [isOffline, setIsOffline] = useState(false);

  const abortControllerRef = useRef(null);
  const latestRequestIdRef = useRef(0);

  const fetchArtist = useCallback(async () => {
    if (!artistId) {
      setIsNotFound(true);
      setIsLoading(false);
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const requestId = ++latestRequestIdRef.current;

    setIsLoading(true);
    setErrorMessage(null);
    setIsNotFound(false);
    setIsOffline(false);

    try {
      const data = await getArtistDetail(artistId, {
        signal: controller.signal,
      });
      if (requestId !== latestRequestIdRef.current) {
        return;
      }
      if (!data || !data.artist) {
        setIsNotFound(true);
        return;
      }
      setArtist(data.artist);

      const rawTracks = Array.isArray(data.popular_tracks)
        ? data.popular_tracks.slice(0, 10)
        : [];
      const normalized = rawTracks
        .map((t) => normalizeTrack(t, { serverUrl: SERVER_URL }))
        .filter(Boolean);
      setPopularTracks(normalized);

      const rawAlbums = Array.isArray(data.albums) ? data.albums : [];
      setAlbums(rawAlbums);
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted) {
        return;
      }
      if (requestId !== latestRequestIdRef.current) {
        return;
      }
      const status = err?.status || err?.response?.status;
      const msg = String(err?.message || '');
      if (
        status === 404 ||
        msg.includes('404') ||
        msg.toLowerCase().includes('not found') ||
        msg.includes('не найден')
      ) {
        setIsNotFound(true);
      } else if (
        err?.type === 'offline' ||
        err?.isOffline ||
        err?.code === 'OFFLINE' ||
        msg.toLowerCase() === 'offline' ||
        msg.includes('The Internet connection appears to be offline')
      ) {
        setIsOffline(true);
      } else {
        setErrorMessage({ message: msg });
      }
    } finally {
      if (requestId === latestRequestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [artistId]);

  useFocusEffect(
    useCallback(() => {
      fetchArtist();
      return () => {
        if (abortControllerRef.current) {
          abortControllerRef.current.abort();
        }
        latestRequestIdRef.current += 1;
      };
    }, [fetchArtist]),
  );

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      latestRequestIdRef.current += 1;
    };
  }, []);

  useEffect(
    () => subscribeArtistCreditsUpdated(() => fetchArtist()),
    [fetchArtist],
  );

  const handlePlayPopular = useCallback(() => {
    if (popularTracks.length === 0) return;
    if (typeof onPlayTrackList === 'function') {
      onPlayTrackList(popularTracks, 0);
    } else if (typeof onPlayTrack === 'function') {
      onPlayTrack(popularTracks[0]);
    }
  }, [popularTracks, onPlayTrackList, onPlayTrack]);

  const handleShufflePopular = useCallback(() => {
    if (popularTracks.length === 0) return;
    const shuffled = shuffleList(popularTracks);
    if (typeof onPlayTrackList === 'function') {
      onPlayTrackList(shuffled, 0);
    } else if (typeof onPlayTrack === 'function') {
      onPlayTrack(shuffled[0]);
    }
  }, [popularTracks, onPlayTrackList, onPlayTrack]);

  const renderHeader = () => (
    <View style={styles.header}>
      <TouchableOpacity
        testID="artist-back-button"
        onPress={() => navigation?.goBack?.()}
        style={styles.headerButton}
        accessibilityRole="button"
        accessibilityLabel={translate('back')}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
      </TouchableOpacity>
      <Text
        testID="artist-header-title"
        style={styles.headerTitle}
        numberOfLines={1}
        ellipsizeMode="tail"
      >
        {musicLabel(artist?.name, translate) || ''}
      </Text>
      {SHARE_LINKS_ENABLED && artist && !isLoading && !errorMessage && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={translate('shareArtist')}
          onPress={() => presentShareEntity(artist, 'artist')}
          style={styles.headerButton}
        >
          <Ionicons name="share-outline" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
      )}
      {isAdmin ? (
        <TouchableOpacity
          testID="artist-admin-edit-button"
          style={styles.headerButton}
          onPress={() => {
            if (onPressEdit) {
              onPressEdit(artist);
            } else if (navigation?.navigate) {
              navigation.navigate('ArtistEdit', { artistId, artist });
            }
          }}
          accessibilityRole="button"
          accessibilityLabel={translate('editArtist')}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons
            name="create-outline"
            size={22}
            color={colors.textPrimary}
          />
        </TouchableOpacity>
      ) : (
        <View style={styles.headerSpacer} />
      )}
    </View>
  );

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        {renderHeader()}
        <View style={styles.center} testID="loading-state">
          <ActivityIndicator
            color={colors.accent}
            size="large"
            accessibilityLabel={translate('loadingArtist')}
          />
        </View>
      </SafeAreaView>
    );
  }

  if (isNotFound) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        {renderHeader()}
        <View style={styles.center} testID="not-found-state">
          <View style={styles.stateIconCircle}>
            <Ionicons
              name="alert-circle-outline"
              size={32}
              color={colors.textSecondary}
            />
          </View>
          <Text style={styles.stateText}>{translate('artistNotFound')}</Text>
          <Text style={styles.stateSubText}>
            {translate('artistProfileUnavailable')}
          </Text>
          {navigation?.goBack ? (
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => navigation.goBack()}
              accessibilityRole="button"
              accessibilityLabel={translate('back')}
            >
              <Text style={styles.actionButtonText}>{translate('back')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </SafeAreaView>
    );
  }

  if (isOffline) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        {renderHeader()}
        <View
          style={styles.center}
          testID="offline-state"
          accessibilityRole="alert"
        >
          <View style={styles.stateIconCircle}>
            <Ionicons
              name="cloud-offline-outline"
              size={32}
              color={colors.warning}
            />
          </View>
          <Text style={styles.stateText}>{translate('offlineNetwork')}</Text>
          <Text style={styles.stateSubText}>
            {translate('checkInternetRetry')}
          </Text>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={fetchArtist}
            accessibilityRole="button"
            accessibilityLabel={translate('retry')}
          >
            <Text style={styles.retryButtonText}>{translate('retry')}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (errorMessage) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        {renderHeader()}
        <View style={styles.center} testID="error-state">
          <View style={styles.stateIconCircle}>
            <Ionicons
              name="alert-circle-outline"
              size={32}
              color={colors.danger}
            />
          </View>
          <Text style={styles.stateText}>
            {localizedErrorMessage(
              errorMessage.message,
              translate('artistLoadFailed'),
              language,
            )}
          </Text>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={fetchArtist}
            accessibilityRole="button"
            accessibilityLabel={translate('retry')}
          >
            <Text style={styles.retryButtonText}>{translate('retry')}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const statsText = formatStats(artist, translate);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {renderHeader()}
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.artistHero}>
          {artist?.artwork_url ? (
            <CoverImage
              source={artist.artwork_url}
              style={styles.avatarImage}
              testID="artist-artwork"
              accessibilityRole="image"
              accessibilityLabel={
                musicLabel(artist?.name, translate) || translate('artistCover')
              }
            />
          ) : (
            <View
              style={styles.avatarPlaceholder}
              testID="artist-no-artwork"
              accessibilityRole="image"
              accessibilityLabel={translate('noArtistCover')}
            >
              <Ionicons name="person" size={56} color={colors.textTertiary} />
            </View>
          )}
          <Text
            testID="artist-hero-name"
            style={styles.artistName}
            numberOfLines={2}
            ellipsizeMode="tail"
          >
            {musicLabel(artist?.name, translate)}
          </Text>
          {statsText ? (
            <Text style={styles.artistStats}>{statsText}</Text>
          ) : null}

          {popularTracks.length > 0 && (
            <View style={styles.heroActionRow}>
              <TouchableOpacity
                style={styles.primaryActionButton}
                activeOpacity={0.8}
                onPress={handlePlayPopular}
                accessibilityRole="button"
                accessibilityLabel={translate('listen')}
                testID="artist-play-button"
              >
                <Ionicons name="play" size={18} color={colors.onAccent} />
                <Text style={styles.primaryActionText}>
                  {translate('listen')}
                </Text>
              </TouchableOpacity>
              <GlassSurface
                variant="control"
                interactive
                style={styles.secondaryActionGlass}
              >
                <TouchableOpacity
                  style={styles.secondaryActionButton}
                  activeOpacity={0.8}
                  onPress={handleShufflePopular}
                  accessibilityRole="button"
                  accessibilityLabel={translate('shuffle')}
                  testID="artist-shuffle-button"
                >
                  <Ionicons
                    name="shuffle"
                    size={18}
                    color={colors.textPrimary}
                  />
                  <Text style={styles.secondaryActionText}>
                    {translate('shuffle')}
                  </Text>
                </TouchableOpacity>
              </GlassSurface>
            </View>
          )}

          {isAdmin && artist && (
            <TouchableOpacity
              testID="artist-bulk-button"
              style={[styles.actionButton, styles.bulkButton]}
              accessibilityRole="button"
              accessibilityLabel={translate('correctArtist')}
              onPress={() =>
                navigation.navigate('ArtistCreditBulk', {
                  artistId,
                  artistName: artist.name,
                })
              }
            >
              <Text style={styles.actionButtonText}>
                {translate('correctArtist')}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* ── Popular Tracks (Top 10 sorted by API, no artist link) ── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{translate('popularTracks')}</Text>
          {popularTracks.length > 0 ? (
            <View style={styles.tracksContainer}>
              {popularTracks.map((track, index) => {
                const trackId = getTrackId(track) ?? index;
                const isCurrent = areTrackIdsEqual(track, currentTrack);
                const durationText = formatDuration(track.duration);
                const metaParts = [];
                if (track.album) {
                  metaParts.push(musicLabel(track.album, translate));
                }
                if (
                  typeof track.play_count === 'number' &&
                  track.play_count > 0
                ) {
                  metaParts.push(
                    translate('playCount', { count: track.play_count }),
                  );
                }
                const trackMetaText = metaParts.join(' · ');

                return (
                  <TrackRowMenu
                    key={String(trackId)}
                    track={track}
                    testID={`track-row-${trackId}`}
                    style={[
                      styles.trackRow,
                      isCurrent && styles.trackRowCurrent,
                    ]}
                    activeOpacity={0.6}
                    onPress={() => onPlayTrack && onPlayTrack(track)}
                    accessibilityRole="button"
                    accessibilityLabel={translate('playItem', {
                      title:
                        musicLabel(track.title, translate) ||
                        translate('trackLowercase'),
                    })}
                  >
                    <Text
                      style={[
                        styles.trackNumber,
                        isCurrent && styles.trackNumberCurrent,
                      ]}
                    >
                      {index + 1}
                    </Text>
                    {track.coverArt ? (
                      <CoverImage
                        source={track.coverArt}
                        style={styles.trackThumb}
                      />
                    ) : null}
                    <View style={styles.trackInfo}>
                      <Text
                        style={[
                          styles.trackTitle,
                          isCurrent && styles.trackTitleCurrent,
                        ]}
                        numberOfLines={1}
                        ellipsizeMode="tail"
                      >
                        {musicLabel(track.title, translate)}
                      </Text>
                      {trackMetaText ? (
                        <Text
                          style={styles.trackMeta}
                          numberOfLines={1}
                          ellipsizeMode="tail"
                        >
                          {trackMetaText}
                        </Text>
                      ) : null}
                    </View>
                    {isCurrent && isPlaying && (
                      <Ionicons
                        name="volume-high"
                        size={18}
                        color={colors.accent}
                        style={styles.playingIcon}
                      />
                    )}
                    {durationText ? (
                      <Text style={styles.trackDuration}>{durationText}</Text>
                    ) : null}
                    {onPressEllipsis ? (
                      <TouchableOpacity
                        testID={`track-ellipsis-${trackId}`}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        onPress={() => onPressEllipsis(track)}
                        style={styles.ellipsisBtn}
                        accessibilityRole="button"
                        accessibilityLabel={translate('trackOptions')}
                      >
                        <Ionicons
                          name="ellipsis-horizontal"
                          size={20}
                          color={colors.textSecondary}
                        />
                      </TouchableOpacity>
                    ) : null}
                  </TrackRowMenu>
                );
              })}
            </View>
          ) : (
            <View
              style={styles.emptyContainer}
              testID={
                (artist?.track_count ?? 0) === 0
                  ? 'no-tracks-state'
                  : 'no-popular-tracks-state'
              }
            >
              <Text style={styles.emptyText}>
                {(artist?.track_count ?? 0) === 0
                  ? translate('noTracks')
                  : translate('noPopularTracks')}
              </Text>
            </View>
          )}
        </View>

        {/* ── Albums (open via navigation.navigate('Album', {albumId, albumTitle, coverArt})) ── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{translate('albums')}</Text>
          {albums.length > 0 ? (
            <View style={styles.albumsContainer}>
              {albums.map((album, index) => {
                const albumId = album.id ?? index;
                return (
                  <AlbumPreviewMenu
                    key={String(albumId)}
                    album={album}
                    testID={`album-row-${albumId}`}
                    style={styles.albumRow}
                    activeOpacity={0.65}
                    onPress={() => {
                      if (navigation?.navigate) {
                        navigation.navigate('Album', {
                          albumId: album.id,
                          albumTitle: album.title,
                          coverArt: album.coverArt,
                        });
                      }
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={translate('namedAlbum', {
                      title: musicLabel(album.title, translate) || '',
                    })}
                  >
                    <CoverImage
                      source={album.coverArt}
                      style={styles.albumCover}
                    />
                    <View style={styles.albumInfo}>
                      <Text
                        style={styles.albumTitle}
                        numberOfLines={1}
                        ellipsizeMode="tail"
                      >
                        {musicLabel(album.title, translate)}
                      </Text>
                      {Boolean(album.year) && (
                        <Text
                          style={styles.albumYear}
                          numberOfLines={1}
                          ellipsizeMode="tail"
                        >
                          {String(album.year)}
                        </Text>
                      )}
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={colors.textTertiary}
                    />
                  </AlbumPreviewMenu>
                );
              })}
            </View>
          ) : (
            <View style={styles.emptyContainer} testID="no-albums-state">
              <Text style={styles.emptyText}>{translate('noAlbums')}</Text>
            </View>
          )}
        </View>

        <View style={styles.footerSpacer} />
      </ScrollView>
    </SafeAreaView>
  );
}
