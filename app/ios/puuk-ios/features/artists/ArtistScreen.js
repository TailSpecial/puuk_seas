import { musicLabel } from '../../shared/localization/musicLabel';
import { useLanguage, useTranslation } from '../../shared/localization/useLanguage';
import { localizedErrorMessage } from '../../shared/localization/errorMessage';
import TrackCard from '../../shared/components/TrackCard';
import ArtistProfileInfo from './ArtistProfileInfo';
import ArtistPortraitCredit from './ArtistPortraitCredit';
import CollectionActions from '../../shared/components/CollectionActions';
import SaveCollectionButton from '../../shared/components/SaveCollectionButton';
import AlbumPreviewMenu from '../../shared/components/AlbumPreviewMenu';
import { SHARE_LINKS_ENABLED, presentShareEntity } from '../../utils/shareLinks';
import React, { useState, useCallback, useRef, useEffect, useLayoutEffect } from 'react';
import {
  AccessibilityInfo,
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import MaskedView from '@react-native-masked-view/masked-view';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import CoverImage from '../../shared/media/CoverImage';
import { subscribeArtistCreditsUpdated } from '../../shared/domain/artistCreditEvents';
import { SERVER_URL } from '../../shared/api/api';
import {
  getTrackId,
  normalizeTrack,
} from '../../shared/domain/trackAdapter';
import { getArtistDetail } from '../../shared/api/artists';
import { useTheme, useThemedStyles } from '../../shared/theme';

const POPULAR_TRACK_PREVIEW_COUNT = 5;
const ALBUM_PREVIEW_COUNT = 6;
const HEADER_HEIGHT = 48;
const DISCLOSURE_DURATION = 480;

function disclosureEasing(progress) {
  'worklet';
  const remaining = 1 - progress;
  // The squared remainder makes the velocity reach zero at the end.
  return 1 - remaining * remaining * 2 ** -progress;
}

const DISCLOSURE_TIMING = {
  duration: DISCLOSURE_DURATION,
  easing: disclosureEasing,
  reduceMotion: ReduceMotion.System,
};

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

function ArtistHero({ artwork, portraitCredit, name, stats, children }) {
  const styles = useThemedStyles(createStyles);
  const [artworkFailed, setArtworkFailed] = useState(false);
  const hasArtwork = typeof artwork === 'string' && Boolean(artwork.trim()) && !artworkFailed;

  return (
    <View testID={hasArtwork ? undefined : 'artist-no-artwork'}>
      {hasArtwork && (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.portraitFrame}
        >
          <CoverImage
            source={artwork}
            style={styles.portrait}
            resizeMode="cover"
            testID="artist-artwork"
            onError={() => setArtworkFailed(true)}
          />
          <LinearGradient
            colors={['#00000000', '#00000024', '#000000A6', '#000000EC', '#000000']}
            locations={[0.16, 0.38, 0.64, 0.85, 1]}
            style={StyleSheet.absoluteFill}
          />
        </View>
      )}
      {!hasArtwork && (
        <SafeAreaView edges={['top']} pointerEvents="none">
          <View style={styles.headerPlaceholder} />
        </SafeAreaView>
      )}
      <View style={[styles.heroContent, hasArtwork && styles.heroContentWithArtwork]}>
        <Text
          testID="artist-hero-name"
          style={styles.artistName}
          numberOfLines={2}
          ellipsizeMode="tail"
          accessibilityRole="header"
          accessibilityLabel={name}
        >
          {name}
        </Text>
        {stats ? <Text style={styles.artistStats}>{stats}</Text> : null}
        {children}
        {hasArtwork && portraitCredit && <ArtistPortraitCredit credit={portraitCredit} />}
      </View>
    </View>
  );
}

function SectionContinuation({
  expanded, reduceMotion, style, spacing, footerHeight, testID, renderContent, footer,
}) {
  const styles = useThemedStyles(createStyles);
  const [retained, setRetained] = useState(expanded);
  const [contentHeight, setContentHeight] = useState(0);
  const open = useRef(expanded);
  const height = useSharedValue(footerHeight);
  const animatedStyle = useAnimatedStyle(() => ({ height: height.get() }));
  const naturalHeight = reduceMotion && expanded;

  useLayoutEffect(() => {
    open.current = expanded;
    if (expanded) setRetained(true);
    return () => { open.current = null; };
  }, [expanded]);

  const releaseContent = useCallback(() => {
    if (open.current === false) {
      setRetained(false);
    }
  }, []);

  useEffect(() => {
    if (!expanded && !retained) return;
    const target = footerHeight + (expanded ? contentHeight : 0);
    if (reduceMotion || contentHeight === 0) {
      height.set(target);
      if (!expanded) releaseContent();
      return;
    }
    height.set(withTiming(target, DISCLOSURE_TIMING, (finished) => {
      if (finished && !expanded) scheduleOnRN(releaseContent);
    }));
  }, [contentHeight, expanded, footerHeight, height, reduceMotion, releaseContent, retained]);

  return (
    <Animated.View
      style={[
        styles.continuation,
        { marginTop: spacing },
        naturalHeight ? { paddingBottom: footerHeight } : reduceMotion ? { height: footerHeight } : animatedStyle,
      ]}
    >
      <MaskedView
        style={naturalHeight ? undefined : StyleSheet.absoluteFill}
        pointerEvents={expanded ? 'box-none' : 'none'}
        accessibilityElementsHidden={!expanded}
        importantForAccessibility={expanded ? 'auto' : 'no-hide-descendants'}
        maskElement={(
          <View style={styles.continuationMask}>
            <View style={styles.opaqueMask} />
            {!naturalHeight && (
              <LinearGradient
                colors={['#000', '#00000075', '#00000015', '#00000000']}
                locations={[0, 0.16, 0.55, 0.78]}
                style={{ height: footerHeight }}
              />
            )}
          </View>
        )}
      >
        <View
          testID={testID}
          style={[!naturalHeight && styles.continuationContent, style]}
          onLayout={({ nativeEvent }) => setContentHeight(nativeEvent.layout.height)}
        >
          {renderContent(expanded || (!reduceMotion && retained), expanded)}
        </View>
      </MaskedView>
      <View pointerEvents="box-none" style={[styles.continuationFooter, { height: footerHeight }]}>
        {footer}
      </View>
    </Animated.View>
  );
}

function SectionDisclosure({ expanded, label, onPress, testID, reduceMotion }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const rotation = useSharedValue(expanded ? 180 : 0);

  useEffect(() => {
    const target = expanded ? 180 : 0;
    rotation.set(reduceMotion ? target : withTiming(target, DISCLOSURE_TIMING));
  }, [expanded, reduceMotion, rotation]);
  const arrowStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.get()}deg` }],
  }));

  return (
    <TouchableOpacity
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded }}
      onPress={onPress}
      style={styles.disclosure}
    >
      <Animated.View pointerEvents="none" style={arrowStyle}>
        <Ionicons name="chevron-down" size={20} color={colors.textPrimary} accessible={false} />
      </Animated.View>
    </TouchableOpacity>
  );
}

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
  const [expandedTracksArtist, setExpandedTracksArtist] = useState(null);
  const [expandedAlbumsArtist, setExpandedAlbumsArtist] = useState(null);
  const [reduceMotion, setReduceMotion] = useState(true);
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

  useEffect(() => {
    let useInitialPreference = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      useInitialPreference = false;
      setReduceMotion(enabled);
    });
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (useInitialPreference) setReduceMotion(enabled);
    }).catch(() => {});
    return () => {
      useInitialPreference = false;
      subscription.remove();
    };
  }, []);

  // Keep the scroll view mounted when refreshing the same artist on return from an album.
  const showLoading = isLoading && (!artist || artist.id !== artistId);
  const renderHeader = () => (
    <View style={styles.header} pointerEvents="box-none">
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
      <View style={styles.headerSpacer} pointerEvents="none" />
      {SHARE_LINKS_ENABLED && artist && !showLoading && !errorMessage && (
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={translate('shareArtist')} onPress={() => presentShareEntity(artist, 'artist')} style={styles.headerButton}>
          <Ionicons name="share-outline" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
      )}
      {isAdmin && (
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
      )}
    </View>
  );

  if (showLoading) {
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

  const artistName = musicLabel(artist?.name, translate);
  const tracksExpanded = expandedTracksArtist === artistId;
  const albumsExpanded = expandedAlbumsArtist === artistId;
  const moreTracks = popularTracks.slice(POPULAR_TRACK_PREVIEW_COUNT);
  const moreAlbums = albums.slice(ALBUM_PREVIEW_COUNT);

  const renderTrack = (track, preview = false) => {
    const trackId = getTrackId(track);
    const playCount = track.play_count;
    const meta = [
      musicLabel(track.album, translate),
      typeof playCount === 'number' && playCount > 0
        ? translate('playCount', { count: playCount })
        : null,
    ].filter(Boolean).join(' · ');
    return (
      <TrackCard
        key={String(trackId)}
        track={track}
        playTestID={preview ? undefined : `track-row-${trackId}`}
        menuTestID={preview ? undefined : `track-ellipsis-${trackId}`}
        meta={meta}
        detail={formatDuration(track.duration)}
        onPress={onPlayTrack}
        onPressEllipsis={onPressEllipsis}
        disabled={preview}
        showFavoriteButton={!preview}
      />
    );
  };

  const renderAlbum = (album, index, preview = false) => {
    const title = musicLabel(album.title, translate) || translate('unknownAlbum');
    const year = album.year ? String(album.year) : null;
    const label = translate('namedAlbum', { title });
    const content = (
      <>
        <CoverImage source={album.coverArt} style={styles.albumCover} />
        <Text style={styles.albumTitle} numberOfLines={2} ellipsizeMode="tail">
          {title}
        </Text>
        {year && <Text style={styles.albumYear}>{year}</Text>}
      </>
    );
    return (
      <View key={String(album.id ?? index)} style={styles.albumColumn}>
        {preview ? content : (
          <AlbumPreviewMenu
            album={album}
            testID={`album-row-${album.id ?? index}`}
            activeOpacity={0.65}
            onPress={() => navigation?.navigate?.('Album', {
              albumId: album.id,
              albumTitle: album.title,
              coverArt: album.coverArt,
            })}
            accessibilityRole="button"
            accessibilityLabel={year ? `${label}, ${year}` : label}
          >
            {content}
          </AlbumPreviewMenu>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={styles.overlayHeader} pointerEvents="box-none">
        <LinearGradient
          pointerEvents="none"
          colors={['#00000099', '#00000066', '#00000000']}
          style={StyleSheet.absoluteFill}
        />
        {renderHeader()}
      </SafeAreaView>
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <ArtistHero
          key={artist?.artwork_url}
          artwork={artist?.artwork_url}
          portraitCredit={artist?.portrait_credit}
          name={artistName}
          stats={formatStats(artist, translate)}
        >
          <View style={styles.heroActions}>
            <CollectionActions
              trackCount={onPlayTrackList ? popularTracks.length : 0}
              onPlay={() => onPlayTrackList(popularTracks, 0)}
              onShuffle={() => onPlayTrackList(popularTracks, 0, { shuffle: true })}
              libraryAction={typeof artist?.is_saved === 'boolean' && (
                <SaveCollectionButton
                  key={String(artistId)}
                  kind="artists"
                  collectionId={artistId}
                  saved={artist.is_saved}
                  allowRemoval
                />
              )}
            />
          </View>
        </ArtistHero>

        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>{translate('popularTracks')}</Text>
          {popularTracks.length > 0 ? (
            <>
              <View style={styles.tracksContainer}>
                {popularTracks.slice(0, POPULAR_TRACK_PREVIEW_COUNT).map((track) => renderTrack(track))}
              </View>
              {moreTracks.length > 0 && (
                <SectionContinuation
                  key={artistId}
                  expanded={tracksExpanded}
                  reduceMotion={reduceMotion}
                  style={styles.tracksContainer}
                  spacing={2}
                  footerHeight={44}
                  testID="artist-remaining-tracks"
                  renderContent={(showAll, interactive) =>
                    (showAll ? moreTracks : moreTracks.slice(0, 1)).map((track) => renderTrack(track, !interactive))}
                  footer={(
                    <SectionDisclosure
                      testID="artist-toggle-tracks"
                      expanded={tracksExpanded}
                      label={translate(tracksExpanded ? 'collapsePopularTracks' : 'allPopularTracks')}
                      onPress={() => setExpandedTracksArtist((current) => current === artistId ? null : artistId)}
                      reduceMotion={reduceMotion}
                    />
                  )}
                />
              )}
            </>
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

        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>{translate('albums')}</Text>
          {albums.length > 0 ? (
            <>
              <View style={styles.albumsContainer}>
                {albums.slice(0, ALBUM_PREVIEW_COUNT).map((album, index) => renderAlbum(album, index))}
              </View>
              {moreAlbums.length > 0 && (
                <SectionContinuation
                  key={artistId}
                  expanded={albumsExpanded}
                  reduceMotion={reduceMotion}
                  style={styles.albumsContainer}
                  spacing={16}
                  footerHeight={52}
                  testID="artist-remaining-albums"
                  renderContent={(showAll, interactive) => (showAll ? moreAlbums : moreAlbums.slice(0, 2))
                    .map((album, index) => renderAlbum(album, index + ALBUM_PREVIEW_COUNT, !interactive))}
                  footer={(
                    <SectionDisclosure
                      testID="artist-toggle-albums"
                      expanded={albumsExpanded}
                      label={translate(albumsExpanded ? 'collapseArtistAlbums' : 'allArtistAlbums')}
                      onPress={() => setExpandedAlbumsArtist((current) => current === artistId ? null : artistId)}
                      reduceMotion={reduceMotion}
                    />
                  )}
                />
              )}
            </>
          ) : (
            <View style={styles.emptyContainer} testID="no-albums-state">
              <Text style={styles.emptyText}>{translate('noAlbums')}</Text>
            </View>
          )}
        </View>

        {artist?.profile && (
          <View style={styles.profileInfo}>
            <ArtistProfileInfo key={`${artist.profile.provider}:${artist.profile.provider_id}`} profile={artist.profile} />
          </View>
        )}
        <View style={styles.footerSpacer} />
      </ScrollView>
    </View>
  );
}

const createStyles = ({ colors, radii, spacing, typography }) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    height: HEADER_HEIGHT,
  },
  overlayHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 1,
  },
  headerPlaceholder: {
    height: HEADER_HEIGHT,
  },
  headerButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSpacer: { flex: 1 },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 12,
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
  retryButtonText: {
    ...typography.callout,
    color: colors.accent,
    fontWeight: '600',
  },
  stateText: {
    color: colors.textSecondary,
    fontSize: 15,
    textAlign: 'center',
  },
  stateSubText: {
    color: colors.textTertiary,
    fontSize: 13,
    textAlign: 'center',
    maxWidth: 260,
  },
  actionButton: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceRaised,
    marginTop: 8,
  },
  actionButtonText: {
    color: colors.textPrimary,
    fontWeight: '600',
    fontSize: 15,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  portraitFrame: {
    height: 336,
  },
  portrait: {
    width: '100%',
    height: '100%',
  },
  heroContent: {
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 18,
  },
  heroContentWithArtwork: {
    marginTop: -98,
    paddingTop: 0,
  },
  artistName: {
    textAlign: 'center',
    fontSize: 36,
    fontWeight: '800',
    letterSpacing: -1.5,
    color: colors.textPrimary,
  },
  artistStats: {
    textAlign: 'center',
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 4,
  },
  heroActions: {
    alignSelf: 'stretch',
    marginTop: 12,
  },
  section: {
    marginTop: 14,
    paddingHorizontal: 16,
  },
  continuation: { overflow: 'hidden' },
  continuationMask: { flex: 1 },
  opaqueMask: { flex: 1, backgroundColor: '#000' },
  continuationFooter: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  continuationContent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 8,
  },
  tracksContainer: {
    gap: 2,
  },
  disclosure: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  albumsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 16,
  },
  albumColumn: {
    width: '48.5%',
  },
  albumCover: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radii.artwork,
    backgroundColor: colors.surfaceRaised,
    marginBottom: 6,
  },
  albumTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  albumYear: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 2,
  },
  emptyContainer: {
    paddingVertical: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  profileInfo: { paddingHorizontal: 16 },
  footerSpacer: {
    height: 100,
  },
});
