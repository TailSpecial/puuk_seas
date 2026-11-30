import { useLanguage, useTranslation } from '../../shared/localization/useLanguage';
import { musicLabel } from '../../shared/localization/musicLabel';
import { translateMessage } from '../../shared/localization/translations';
import TrackRowMenu from '../../shared/components/TrackRowMenu';
import AlbumPreviewMenu from '../../shared/components/AlbumPreviewMenu';
import EntityPreviewMenu from '../../shared/components/EntityPreviewMenu';
import { saveRatingWithFeedback, showRatingError } from '../downloads/ratingFeedback';
import { overlayFavorites } from '../../offline/collections/runtime';
import {
  projectFavoriteTracks,
  getRatingOverlay,
  waitForOutboxDrain,
} from '../../offline/outbox/runtime';
import {
  FAVORITES_COLLECTION,
  getOfflineSession,
  isOfflineSessionCurrent,
  readCollection,
} from '../../offline';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActionSheetIOS,
  RefreshControl,
  ActivityIndicator,
  DeviceEventEmitter,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  FadeInDown,
  FadeInRight,
  LinearTransition,
} from 'react-native-reanimated';

import CoverImage from '../../shared/media/CoverImage';
import { authFetch, SERVER_URL } from '../../shared/api/api';
import {
  fetchCatalogWithCache,
  setCachedCatalog,
  removeCachedCatalog,
  DEFAULT_TTL_MS,
} from '../../shared/api/apiCache';
import {
  getSettings,
  addSettingsListener,
} from '../../shared/storage/settings';
import {
  getTrackId,
  areTrackIdsEqual,
  normalizeTrack,
} from '../../shared/domain/trackAdapter';

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);
const playlistManagementActions = [
  { id: 'rename', label: 'rename', image: 'pencil' },
  {
    id: 'delete',
    label: 'deletePlaylist',
    image: 'trash',
    attributes: { destructive: true },
  },
];
const playlistActions = [
  { id: 'open', label: 'openPlaylist', image: 'arrow.up.right' },
  ...playlistManagementActions,
];

// Normalize track items: ensures canonical identity, coverArt URI fallback, and preserved fields
const normalizeTracks = (data) => {
  const items = Array.isArray(data) ? data : [];
  return items
    .map((track) => normalizeTrack(track, { serverUrl: SERVER_URL }))
    .filter(Boolean);
};

// Normalize playlists list
const normalizePlaylists = (data) => {
  return Array.isArray(data)
    ? data.filter((pl) => pl != null && typeof pl === 'object')
    : [];
};

// Relative time formatting for history
function formatRelativeTime(dateStr, language) {
  if (!dateStr) return '';
  try {
    const date = new Date(dateStr);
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

const LibraryTrackItemRow = React.memo(function LibraryTrackItemRow({
  track,
  index,
  showTime,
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
      as={AnimatedTouchable}
      layout={LinearTransition.springify()}
      entering={FadeInDown.delay(index * 25).duration(300)}
      style={[
        styles.trackRow,
        isCurrentPlaying && {
          backgroundColor: '#1b1816',
          borderWidth: 1,
          borderColor: 'rgba(255, 218, 185, 0.25)',
        },
      ]}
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
          {showTime && track.played_at && (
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
        onPress={handleFavorite}
        style={styles.trackLikeBtn}
      >
        <Ionicons
          name={isLiked ? 'heart' : 'heart-outline'}
          size={20}
          color={isLiked ? accentColor : '#555'}
        />
      </TouchableOpacity>

      <TouchableOpacity
        hitSlop={{ top: 12, bottom: 12, left: 10, right: 12 }}
        onPress={handleEllipsis}
        style={styles.trackEllipsisBtn}
      >
        <Ionicons name="ellipsis-horizontal" size={18} color="#666" />
      </TouchableOpacity>
    </TrackRowMenu>
  );
});

export default function LibraryScreen({
  navigation,
  isPlaying,
  currentTrack,
  onPlayTrack,
  onPlayTrackList,
  onPressEllipsis,
  currentUser,
  onOpenAuthModal,
}) {
  const translate = useTranslation();
  const [accentColor, setAccentColor] = useState(
    () => getSettings().accentColor || '#FFDAB9',
  );
  const [favorites, setFavorites] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [savedAlbums, setSavedAlbums] = useState([]);
  const [history, setHistory] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const scrollViewRef = useRef(null);
  const libraryAbortRef = useRef(null);
  const userGenerationRef = useRef(0);

  useEffect(() => {
    const unsub = addSettingsListener((s) => {
      if (s.accentColor) setAccentColor(s.accentColor);
    });
    return unsub;
  }, []);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(
      'PUUK_SCROLL_TO_TOP_LIBRARY',
      () => {
        scrollViewRef.current?.scrollTo({ y: 0, animated: true });
      },
    );
    return () => sub.remove();
  }, []);

  // Загрузка данных библиотеки (избранное, плейлисты, история) со Stale-While-Revalidate кэшированием

  const fetchLibraryData = useCallback(
    async (forceRefresh = false) => {
      if (!currentUser) {
        setFavorites([]);
        setPlaylists([]);
      setSavedAlbums([]);
        setHistory([]);
        setIsLoading(false);
        setIsRefreshing(false);
        if (libraryAbortRef.current) {
          libraryAbortRef.current.abort();
          libraryAbortRef.current = null;
        }
        return;
      }

      userGenerationRef.current += 1;
      const currentGeneration = userGenerationRef.current;

      if (libraryAbortRef.current) {
        libraryAbortRef.current.abort();
      }
      const controller = new AbortController();
      libraryAbortRef.current = controller;

      const session = getOfflineSession();
      const canUpdate = () =>
        !controller.signal.aborted &&
        userGenerationRef.current === currentGeneration &&
        getOfflineSession() === session &&
        (!session || isOfflineSessionCurrent(session));
      if (session) {
        const snapshot = await readCollection(
          session,
          FAVORITES_COLLECTION,
        ).catch(() => null);
        if (!canUpdate()) return;
        if (snapshot) {
          const projected = overlayFavorites(snapshot.tracks, await getRatingOverlay(session));
          if (!canUpdate()) return;
          setFavorites(projected);
          setIsLoading(false);
        }
      }

      try {
        await Promise.allSettled([
          (async () => {
            if (session) await waitForOutboxDrain(session);
            if (!canUpdate()) return;
            return fetchCatalogWithCache('/api/favorites', {
            key: 'favorites',
            userId: currentUser.id,
            serverUrl: SERVER_URL,
            ttlMs: DEFAULT_TTL_MS.favorites,
            forceRefresh,
            signal: controller.signal,
            transform: normalizeTracks,
            onData: async (data) => {
              const projected = session
                ? overlayFavorites(
                    Array.isArray(data) ? data : [],
                    await getRatingOverlay(session),
                  )
                : data;
              if (canUpdate()) {
                setFavorites(Array.isArray(projected) ? projected : []);
                setIsLoading(false);
              }
            },
            });
          })(),
          fetchCatalogWithCache('/api/playlists', {
            key: 'playlists',
            userId: currentUser.id,
            serverUrl: SERVER_URL,
            ttlMs: DEFAULT_TTL_MS.playlists,
            forceRefresh,
            signal: controller.signal,
            transform: normalizePlaylists,
            onData: (data) => {
              if (canUpdate()) {
                setPlaylists(Array.isArray(data) ? data : []);
                setIsLoading(false);
              }
            },
          }),
          (async () => {
            const response = await authFetch('/api/albums/saved', { signal: controller.signal });
            if (!response.ok) return;
            const albums = await response.json();
            if (canUpdate()) setSavedAlbums(Array.isArray(albums) ? albums : []);
          })(),
          fetchCatalogWithCache('/api/history', {
            key: 'history',
            userId: currentUser.id,
            serverUrl: SERVER_URL,
            ttlMs: DEFAULT_TTL_MS.history,
            forceRefresh,
            signal: controller.signal,
            transform: normalizeTracks,
            onData: (data) => {
              if (canUpdate()) {
                setHistory(Array.isArray(data) ? data : []);
                setIsLoading(false);
              }
            },
          }),
        ]);
      } catch (err) {
        if (
          err?.name !== 'AbortError' &&
          !err?.message?.includes('AbortError')
        ) {
          console.warn(
            '[LibraryScreen] Failed to load user library data:',
            err?.message || err,
          );
        }
      } finally {
        if (canUpdate()) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [currentUser],
  );

  useEffect(() => {
    if (!currentUser) {
      setFavorites([]);
      setPlaylists([]);
      setSavedAlbums([]);
      setHistory([]);
      setIsLoading(false);
      setIsRefreshing(false);
      return;
    }
    // Очищаем списки предыдущего пользователя при смене учетной записи
    setFavorites([]);
    setPlaylists([]);
    setSavedAlbums([]);
    setHistory([]);
    setIsLoading(true);
    fetchLibraryData(false);
    return () => {
      if (libraryAbortRef.current) {
        libraryAbortRef.current.abort();
      }
    };
  }, [fetchLibraryData, currentUser?.id]);

  const onRefresh = useCallback(() => {
    setIsRefreshing(true);
    fetchLibraryData(true);
  }, [fetchLibraryData]);

  // Create new playlist
  const handleCreatePlaylist = useCallback(() => {
    Alert.prompt(
      translate('newPlaylist'),
      translate('newPlaylistPrompt'),
      [
        { text: translate('cancel'), style: 'cancel' },
        {
          text: translate('create'),
          onPress: async (name) => {
            const trimmed = name?.trim();
            if (!trimmed) return;
            try {
              const res = await authFetch('/api/playlists', {
                method: 'POST',
                body: { name: trimmed },
              });
              if (res.ok) {
                await removeCachedCatalog('playlists', {
                  userId: currentUser?.id,
                  serverUrl: SERVER_URL,
                });
                fetchLibraryData(true);
              } else {
                Alert.alert(translate('error'), translate('createPlaylistFailed'));
              }
            } catch (e) {
              Alert.alert(translate('error'), translate('createPlaylistNetworkError'));
            }
          },
        },
      ],
      'plain-text',
    );
  }, [fetchLibraryData, translate]);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(
      'PUUK_CREATE_PLAYLIST',
      handleCreatePlaylist,
    );
    return () => sub.remove();
  }, [handleCreatePlaylist]);

  // Track deleted from library (TrackEditScreen): drop it from local lists and cache
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(
      'PUUK_TRACK_DELETED',
      ({ id }) => {
        setFavorites((prev) => {
          const next = prev.filter((t) => !areTrackIdsEqual(t, id));
          setCachedCatalog('favorites', next, {
            userId: currentUser?.id,
            serverUrl: SERVER_URL,
          }).catch(() => {});
          return next;
        });
        setHistory((prev) => {
          const next = prev.filter((t) => !areTrackIdsEqual(t, id));
          setCachedCatalog('history', next, {
            userId: currentUser?.id,
            serverUrl: SERVER_URL,
          }).catch(() => {});
          return next;
        });
      },
    );
    return () => sub.remove();
  }, [currentUser?.id]);

  // Track updated in library (TrackEditScreen): update in local lists and cache
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(
      'PUUK_TRACK_UPDATED',
      (updated) => {
        setFavorites((prev) => {
          const next = prev.map((t) =>
            areTrackIdsEqual(t, updated) ? { ...t, ...updated } : t,
          );
          setCachedCatalog('favorites', next, {
            userId: currentUser?.id,
            serverUrl: SERVER_URL,
          }).catch(() => {});
          return next;
        });
        setHistory((prev) => {
          const next = prev.map((t) =>
            areTrackIdsEqual(t, updated) ? { ...t, ...updated } : t,
          );
          setCachedCatalog('history', next, {
            userId: currentUser?.id,
            serverUrl: SERVER_URL,
          }).catch(() => {});
          return next;
        });
      },
    );
    return () => sub.remove();
  }, [currentUser?.id]);

  // Playlist management menu (rename, delete)
  const handlePlaylistLongPress = (playlist) => {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: [
          translate('cancel'),
          ...playlistManagementActions.map(({ label }) => translate(label)),
        ],
        destructiveButtonIndex: 2,
        cancelButtonIndex: 0,
        title: playlist.name,
      },
      (buttonIndex) =>
        selectPlaylistAction(
          playlist,
          playlistManagementActions[buttonIndex - 1]?.id,
        ),
    );
  };

  const selectPlaylistAction = (playlist, action) => {
    if (action === 'rename') {
      Alert.prompt(
        translate('rename'),
        translate('renamePlaylistPrompt'),
        [
          { text: translate('cancel'), style: 'cancel' },
          {
            text: translate('save'),
            onPress: async (newName) => {
              const trimmed = newName?.trim();
              if (!trimmed) return;
              try {
                const res = await authFetch(
                  `/api/playlists/${playlist.id}`,
                  {
                    method: 'PATCH',
                    body: { name: trimmed },
                  },
                );
                if (res.ok) {
                  await removeCachedCatalog('playlists', {
                    userId: currentUser?.id,
                    serverUrl: SERVER_URL,
                  });
                  fetchLibraryData(true);
                }
              } catch (e) {
                Alert.alert(translate('error'), translate('updatePlaylistFailed'));
              }
            },
          },
        ],
        'plain-text',
        playlist.name,
      );
    } else if (action === 'delete') {
      Alert.alert(
        translate('deletePlaylistQuestion'),
        translate('deletePlaylistPrompt', { name: playlist.name }),
        [
          { text: translate('cancel'), style: 'cancel' },
          {
            text: translate('delete'),
            style: 'destructive',
            onPress: async () => {
              try {
                const res = await authFetch(
                  `/api/playlists/${playlist.id}`,
                  {
                    method: 'DELETE',
                  },
                );
                if (res.ok) {
                  await removeCachedCatalog('playlists', {
                    userId: currentUser?.id,
                    serverUrl: SERVER_URL,
                  });
                  fetchLibraryData(true);
                }
              } catch (e) {
                Alert.alert(translate('error'), translate('deletePlaylistFailed'));
              }
            },
          },
        ],
      );
    }
  };

  // Переключение лайка из библиотеки
  const handleToggleFavorite = async (track) => {
    const trackId = getTrackId(track);
    if (trackId === null) return;

    const isCurrentlyLiked = favorites.some((t) => areTrackIdsEqual(t, track));
    if (isCurrentlyLiked) {
      const updated = favorites.filter((t) => !areTrackIdsEqual(t, track));
      setFavorites(updated);
      setCachedCatalog('favorites', updated, {
        userId: currentUser?.id,
        serverUrl: SERVER_URL,
      }).catch(() => {});
      try {
        const session = getOfflineSession();
        if (session) await saveRatingWithFeedback(session, track, 'neutral');
        else
          await authFetch(
            `/api/tracks/${encodeURIComponent(String(trackId))}/like`,
            { method: 'DELETE' },
          );
      } catch (e) {
        console.warn('Failed to remove favorite:', e);
        setFavorites(favorites);
        setCachedCatalog('favorites', favorites, { userId: currentUser?.id, serverUrl: SERVER_URL }).catch(() => {});
        showRatingError();
      }
    } else {
      const updated = [
        track,
        ...favorites.filter((t) => !areTrackIdsEqual(t, track)),
      ];
      setFavorites(updated);
      setCachedCatalog('favorites', updated, {
        userId: currentUser?.id,
        serverUrl: SERVER_URL,
      }).catch(() => {});
      try {
        const session = getOfflineSession();
        if (session) await saveRatingWithFeedback(session, track, 'like');
        else
          await authFetch(
            `/api/tracks/${encodeURIComponent(String(trackId))}/like`,
            { method: 'POST' },
          );
      } catch (e) {
        console.warn('Failed to add favorite:', e);
        setFavorites(favorites);
        setCachedCatalog('favorites', favorites, { userId: currentUser?.id, serverUrl: SERVER_URL }).catch(() => {});
        showRatingError();
      }
    }
  };

  // ─── Track Row Render ──────────────────────────────────────────
  const renderTrackItem = (track, index, showTime = false) => {
    const isCurrentPlaying = areTrackIdsEqual(currentTrack, track);
    const isLiked = favorites.some((f) => areTrackIdsEqual(f, track));
    const trackKey = getTrackId(track) ?? index;

    return (
      <LibraryTrackItemRow
        key={`${trackKey}-${index}`}
        track={track}
        index={index}
        showTime={showTime}
        isCurrentPlaying={isCurrentPlaying}
        isPlaying={isPlaying}
        isLiked={isLiked}
        accentColor={accentColor}
        onPlayTrack={onPlayTrack}
        onToggleFavorite={handleToggleFavorite}
        onPressEllipsis={onPressEllipsis}
      />
    );
  };

  const renderAlbumCard = (album) => (
    <AlbumPreviewMenu
      key={`album-${album.id}`}
      album={album}
      accessibilityRole="button"
      style={styles.playlistCard}
      onPress={() => navigation.navigate('Album', { albumId: album.id })}
    >
      <View style={styles.playlistCardCover}>
        <CoverImage source={album.coverArt} style={styles.playlistCardImage} />
      </View>
      <Text style={styles.playlistCardTitle} numberOfLines={1}>{musicLabel(album.title, translate)}</Text>
      <Text style={styles.playlistCardSubtitle} numberOfLines={1}>{musicLabel(album.album_artist || album.artist, translate)}</Text>
    </AlbumPreviewMenu>
  );

  // ─── Playlist Card Render ────────────────────────────────────
  const renderPlaylistCard = (playlist, index) => (
    <EntityPreviewMenu
      as={AnimatedTouchable}
      key={`pl-${playlist.id}-${index}`}
      preview={{
        title: playlist.name,
        subtitle: playlist.track_count
          ? translate('trackCount', { count: playlist.track_count })
          : translate('playlist'),
        symbol: 'music.note.list',
      }}
      actions={playlistActions.map(({ label, ...action }) => ({ ...action, title: translate(label) }))}
      onSelect={(action) => selectPlaylistAction(playlist, action)}
      accessibilityRole="button"
      entering={FadeInRight.delay((index + 2) * 40).duration(350)}
      style={styles.playlistCard}
      activeOpacity={0.7}
      onPress={() =>
        navigation.navigate('Playlist', {
          playlistId: playlist.id,
          playlistName: playlist.name,
        })
      }
      onOpenFallback={() => handlePlaylistLongPress(playlist)}
    >
      <View style={styles.playlistCardCover}>
        <CoverImage
          source={playlist.coverArt}
          style={styles.playlistCardImage}
        />
        <View style={styles.playlistCardOverlayIcon}>
          <Ionicons name="musical-notes" size={20} color="#fff" />
        </View>
      </View>
      <Text style={styles.playlistCardTitle} numberOfLines={1}>
        {playlist.name}
      </Text>
      <Text style={styles.playlistCardSubtitle} numberOfLines={1}>
        {playlist.track_count
          ? translate('trackCount', { count: playlist.track_count })
          : translate('playlist')}
      </Text>
    </EntityPreviewMenu>
  );

  return (
    <View style={styles.container}>
      {isLoading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator color={accentColor} size="large" />
        </View>
      ) : (
        <ScrollView
          ref={scrollViewRef}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: currentTrack ? 100 : 70 },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={onRefresh}
              tintColor={accentColor}
            />
          }
        >
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={translate('downloaded')} onPress={() => navigation.navigate('Downloaded')} style={{ minHeight: 48, justifyContent: 'center', marginBottom: 12 }}>
            <Text style={styles.sectionTitle}>{translate('downloaded')} ›</Text>
          </TouchableOpacity>
          {/* ─── Section: Playlists ─── */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{translate('playlists')}</Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalScroll}
          >
            {/* 1. Create Playlist Card */}
            <TouchableOpacity
              style={styles.createPlaylistCard}
              activeOpacity={0.7}
              onPress={handleCreatePlaylist}
            >
              <View style={styles.createPlaylistDashed}>
                <Ionicons name="add" size={32} color={accentColor} />
              </View>
              <Text style={styles.createPlaylistText}>{translate('create')}</Text>
            </TouchableOpacity>

            {/* 2. Favorites Playlist Card */}
            <EntityPreviewMenu
              as={AnimatedTouchable}
              preview={{
                title: translate('favorites'),
                subtitle: translate('trackCount', { count: favorites.length }),
                symbol: 'heart.fill',
              }}
              accessibilityRole="button"
              entering={FadeInRight.delay(40).duration(350)}
              style={styles.playlistCard}
              activeOpacity={0.7}
              onPress={() =>
                navigation.navigate('Playlist', {
                  playlistId: 'favorites',
                  playlistName: translate('favorites'),
                })
              }
            >
              <View style={[styles.playlistCardCover, styles.favoritesCover]}>
                {favorites.length > 0 && favorites[0]?.coverArt ? (
                  <>
                    <CoverImage
                      source={favorites[0].coverArt}
                      style={styles.playlistCardImage}
                    />
                    <View style={styles.favoritesBadge}>
                      <Ionicons name="heart" size={18} color={accentColor} />
                    </View>
                  </>
                ) : (
                  <View style={styles.favoritesPlaceholder}>
                    <Ionicons name="heart" size={42} color={accentColor} />
                  </View>
                )}
              </View>
              <Text style={styles.playlistCardTitle} numberOfLines={1}>{translate('favorites')}</Text>
              <Text style={styles.playlistCardSubtitle} numberOfLines={1}>
                {translate('trackCount', { count: favorites.length })}
              </Text>
            </EntityPreviewMenu>

            {/* 3. User Playlists */}
            {savedAlbums.map(renderAlbumCard)}
            {playlists.map((pl, idx) => renderPlaylistCard(pl, idx))}
          </ScrollView>

          {/* ─── Section: Recently Played ─── */}
          {history.length > 0 && (
            <View style={styles.historySection}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>{translate('recentlyPlayed')}</Text>
              </View>

              {history.map((track, idx) => renderTrackItem(track, idx, true))}
            </View>
          )}

          <View style={{ height: 120 }} />
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#ffffff',
    letterSpacing: -0.3,
  },
  horizontalScroll: {
    gap: 14,
    paddingBottom: 6,
  },
  createPlaylistCard: {
    width: 130,
    alignItems: 'center',
  },
  createPlaylistDashed: {
    width: 130,
    height: 130,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#32323a',
    borderStyle: 'dashed',
    backgroundColor: '#121216',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  createPlaylistText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  playlistCard: {
    width: 130,
  },
  playlistCardCover: {
    width: 130,
    height: 130,
    borderRadius: 14,
    backgroundColor: '#1c1c22',
    overflow: 'hidden',
    marginBottom: 8,
    position: 'relative',
  },
  playlistCardImage: {
    width: '100%',
    height: '100%',
  },
  playlistCardOverlayIcon: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  playlistCardTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 2,
  },
  playlistCardSubtitle: {
    color: '#8E8E93',
    fontSize: 12,
  },
  favoritesCover: {
    backgroundColor: '#1c1917',
    borderWidth: 1,
    borderColor: 'rgba(255, 218, 185, 0.15)',
  },
  favoritesPlaceholder: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1c1917',
  },
  favoritesBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 218, 185, 0.2)',
  },
  historySection: {
    marginTop: 26,
  },
  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#111115',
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
    fontSize: 13,
    color: '#8E8E93',
  },
  trackTimeAgo: {
    fontSize: 12,
    color: '#666',
    marginLeft: 4,
  },
  trackLikeBtn: {
    padding: 6,
  },
  trackEllipsisBtn: {
    padding: 6,
  },
});
