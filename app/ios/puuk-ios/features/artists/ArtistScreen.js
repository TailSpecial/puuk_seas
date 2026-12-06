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
import React, { useState, useCallback, useRef, useEffect } from 'react';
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
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import CoverImage from '../../shared/media/CoverImage';
import { subscribeArtistCreditsUpdated } from '../../shared/domain/artistCreditEvents';
import { SERVER_URL } from '../../shared/api/api';
import { getTrackId, normalizeTrack } from '../../shared/domain/trackAdapter';
import { getArtistDetail } from '../../shared/api/artists';

const POPULAR_TRACK_PREVIEW_COUNT = 5;
const ALBUM_PREVIEW_COUNT = 6;
const HEADER_HEIGHT = 48;
const DISCLOSURE_DURATION = 420;
const DISCLOSURE_DECAY = 5;

function disclosureEasing(progress) {
  'worklet';
  return (1 - 2 ** (-DISCLOSURE_DECAY * progress)) / (1 - 2 ** -DISCLOSURE_DECAY);
}

const DISCLOSURE_LAYOUT = LinearTransition.duration(DISCLOSURE_DURATION)
  .easing(disclosureEasing)
  .reduceMotion(ReduceMotion.System);
const DISCLOSURE_ENTER = FadeIn.duration(320).reduceMotion(ReduceMotion.System);
const DISCLOSURE_EXIT = FadeOut.duration(200).reduceMotion(ReduceMotion.System);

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

function SectionDisclosure({ expanded, label, onPress, testID, preview, previewStyle, reduceMotion }) {
  const rotation = useSharedValue(expanded ? 180 : 0);

  useEffect(() => {
    const target = expanded ? 180 : 0;
    rotation.set(reduceMotion ? target : withTiming(target, {
      duration: DISCLOSURE_DURATION,
      easing: disclosureEasing,
      reduceMotion: ReduceMotion.System,
    }));
  }, [expanded, reduceMotion, rotation]);
  const arrowStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.get()}deg` }],
  }));

  return (
    <Animated.View layout={reduceMotion ? undefined : DISCLOSURE_LAYOUT}>
      <TouchableOpacity
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded }}
        onPress={onPress}
        style={[styles.disclosure, preview && previewStyle]}
      >
        {preview && (
          <View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[StyleSheet.absoluteFill, styles.disclosurePreview]}
          >
            {preview}
            <LinearGradient
              colors={['#00000077', '#000000D1', '#000000']}
              locations={[0, 0.5, 1]}
              style={StyleSheet.absoluteFill}
            />
          </View>
        )}
        <Animated.View pointerEvents="none" style={arrowStyle}>
          <Ionicons name="chevron-down" size={20} color="#fff" accessible={false} />
        </Animated.View>
      </TouchableOpacity>
    </Animated.View>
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
}) {
  const translate = useTranslation();
  const language = useLanguage();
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

  useEffect(() => subscribeArtistCreditsUpdated(() => fetchArtist()), [fetchArtist]);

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
      >
        <Ionicons name="chevron-back" size={28} color="#fff" />
      </TouchableOpacity>
      <View style={styles.headerSpacer} pointerEvents="none" />
      {SHARE_LINKS_ENABLED && artist && !showLoading && !errorMessage && (
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={translate('shareArtist')} onPress={() => presentShareEntity(artist, 'artist')} style={styles.headerButton}>
          <Ionicons name="share-outline" size={22} color="#fff" />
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
        >
          <Ionicons name="create-outline" size={22} color="#fff" />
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
            color="#6C3AED"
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
          <Ionicons name="alert-circle-outline" size={36} color="#8e8e93" />
          <Text style={styles.stateText}>{translate('artistNotFound')}</Text>
          <Text style={styles.stateSubText}>{translate('artistProfileUnavailable')}</Text>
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
        <View style={styles.center} testID="offline-state" accessibilityRole="alert">
          <Ionicons name="cloud-offline-outline" size={36} color="#8e8e93" />
          <Text style={styles.stateText}>{translate('offlineNetwork')}</Text>
          <Text style={styles.stateSubText}>{translate('checkInternetRetry')}</Text>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={fetchArtist}
            accessibilityRole="button"
            accessibilityLabel={translate('retry')}
          >
            <Text style={styles.actionButtonText}>{translate('retry')}</Text>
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
          <Ionicons name="alert-circle-outline" size={36} color="#8e8e93" />
          <Text style={styles.stateText}>{localizedErrorMessage(errorMessage.message, translate('artistLoadFailed'), language)}</Text>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={fetchArtist}
            accessibilityRole="button"
            accessibilityLabel={translate('retry')}
          >
            <Text style={styles.actionButtonText}>{translate('retry')}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const artistName = musicLabel(artist?.name, translate);
  const tracksExpanded = expandedTracksArtist === artistId;
  const albumsExpanded = expandedAlbumsArtist === artistId;
  const nextTrack = popularTracks[POPULAR_TRACK_PREVIEW_COUNT];
  const nextAlbums = albums.slice(ALBUM_PREVIEW_COUNT, ALBUM_PREVIEW_COUNT + 2);
  const sectionLayout = reduceMotion ? undefined : DISCLOSURE_LAYOUT;
  const enterSection = reduceMotion ? undefined : DISCLOSURE_ENTER;
  const exitSection = reduceMotion ? undefined : DISCLOSURE_EXIT;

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

  const renderAlbum = (album, index) => {
    const title = musicLabel(album.title, translate) || translate('unknownAlbum');
    const year = album.year ? String(album.year) : null;
    const label = translate('namedAlbum', { title });
    return (
      <View key={String(album.id ?? index)} style={styles.albumColumn}>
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
          <CoverImage source={album.coverArt} style={styles.albumCover} />
          <Text style={styles.albumTitle} numberOfLines={2} ellipsizeMode="tail">
            {title}
          </Text>
          {year && <Text style={styles.albumYear}>{year}</Text>}
        </AlbumPreviewMenu>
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

        <Animated.View style={styles.section} layout={sectionLayout}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>{translate('popularTracks')}</Text>
          {popularTracks.length > 0 ? (
            <View style={styles.tracksContainer}>
              {popularTracks.slice(0, POPULAR_TRACK_PREVIEW_COUNT).map((track) => renderTrack(track))}
              {tracksExpanded && nextTrack && (
                <Animated.View style={styles.tracksContainer} entering={enterSection} exiting={exitSection}>
                  {popularTracks.slice(POPULAR_TRACK_PREVIEW_COUNT).map((track) => renderTrack(track))}
                </Animated.View>
              )}
              {nextTrack && (
                <SectionDisclosure
                  testID="artist-toggle-tracks"
                  expanded={tracksExpanded}
                  label={translate(tracksExpanded ? 'collapsePopularTracks' : 'allPopularTracks')}
                  onPress={() => setExpandedTracksArtist((current) => current === artistId ? null : artistId)}
                  preview={tracksExpanded ? null : renderTrack(nextTrack, true)}
                  reduceMotion={reduceMotion}
                />
              )}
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
        </Animated.View>

        <Animated.View style={styles.section} layout={sectionLayout}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>{translate('albums')}</Text>
          {albums.length > 0 ? (
            <>
              <View style={styles.albumsContainer}>
                {albums.slice(0, ALBUM_PREVIEW_COUNT).map(renderAlbum)}
              </View>
              {albumsExpanded && nextAlbums.length > 0 && (
                <Animated.View
                  style={[styles.albumsContainer, styles.continuedAlbums]}
                  entering={enterSection}
                  exiting={exitSection}
                >
                  {albums.slice(ALBUM_PREVIEW_COUNT)
                    .map((album, index) => renderAlbum(album, index + ALBUM_PREVIEW_COUNT))}
                </Animated.View>
              )}
              {nextAlbums.length > 0 && (
                <SectionDisclosure
                  testID="artist-toggle-albums"
                  expanded={albumsExpanded}
                  label={translate(albumsExpanded ? 'collapseArtistAlbums' : 'allArtistAlbums')}
                  onPress={() => setExpandedAlbumsArtist((current) => current === artistId ? null : artistId)}
                  reduceMotion={reduceMotion}
                  previewStyle={styles.albumDisclosure}
                  preview={albumsExpanded ? null : (
                    <View style={styles.albumsContainer}>
                      {nextAlbums.map((album, index) => (
                        <View key={String(album.id ?? index)} style={styles.albumColumn}>
                          <CoverImage source={album.coverArt} style={styles.albumCover} />
                        </View>
                      ))}
                    </View>
                  )}
                />
              )}
            </>
          ) : (
            <View style={styles.emptyContainer} testID="no-albums-state">
              <Text style={styles.emptyText}>{translate('noAlbums')}</Text>
            </View>
          )}
        </Animated.View>

        {artist?.profile && (
          <Animated.View style={styles.profileInfo} layout={sectionLayout}>
            <ArtistProfileInfo key={`${artist.profile.provider}:${artist.profile.provider_id}`} profile={artist.profile} />
          </Animated.View>
        )}
        <Animated.View style={styles.footerSpacer} layout={sectionLayout} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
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
  stateText: {
    color: '#8e8e93',
    fontSize: 15,
    textAlign: 'center',
  },
  stateSubText: {
    color: '#666',
    fontSize: 13,
    textAlign: 'center',
    maxWidth: 260,
  },
  actionButton: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#1c1c1e',
    marginTop: 8,
  },
  actionButtonText: {
    color: '#fff',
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
    color: '#fff',
  },
  artistStats: {
    textAlign: 'center',
    fontSize: 13,
    color: '#d1c5c1',
    marginTop: 4,
  },
  heroActions: {
    alignSelf: 'stretch',
    marginTop: 12,
  },
  section: {
    marginTop: 14,
    paddingHorizontal: 16,
    overflow: 'hidden',
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 8,
  },
  tracksContainer: {
    gap: 2,
  },
  disclosure: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  disclosurePreview: {
    bottom: 12,
    overflow: 'hidden',
  },
  albumDisclosure: {
    height: 52,
    marginTop: 16,
  },
  albumsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 16,
  },
  continuedAlbums: {
    marginTop: 16,
  },
  albumColumn: {
    width: '48.5%',
  },
  albumCover: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 8,
    backgroundColor: '#1c1c1e',
    marginBottom: 6,
  },
  albumTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff',
  },
  albumYear: {
    fontSize: 13,
    color: '#a6a6ab',
    marginTop: 2,
  },
  emptyContainer: {
    paddingVertical: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 14,
    color: '#8e8e93',
  },
  profileInfo: { paddingHorizontal: 16 },
  footerSpacer: {
    height: 100,
  },
});
