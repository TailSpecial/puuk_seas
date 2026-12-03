import { useLanguage, useTranslation } from '../../shared/localization/useLanguage';
import { musicLabel } from '../../shared/localization/musicLabel';
import { chunkTracksIntoColumns } from '../catalog/RecentlyListenedSection';
import { useLibraryListening } from './LibraryListeningContext';
import { useLibraryAccent } from './libraryTheme';
import { useTheme, useThemedStyles } from '../../shared/theme';
import AlbumPreviewMenu from '../../shared/components/AlbumPreviewMenu';
import EntityPreviewMenu from '../../shared/components/EntityPreviewMenu';
import CatalogTrackRow from '../catalog/CatalogTrackRow';
import useDownloaded from '../downloads/useDownloaded';
import { overlayFavorites } from '../../offline/collections/runtime';
import {
  getRatingOverlay,
  waitForOutboxDrain,
} from '../../offline/outbox/runtime';
import {
  FAVORITES_COLLECTION,
  getOfflineSession,
  isOfflineSessionCurrent,
  readCollection,
} from '../../offline';
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ScrollView,
  useWindowDimensions,
  Alert,
  ActionSheetIOS,
  RefreshControl,
  ActivityIndicator,
  DeviceEventEmitter,
} from 'react-native';
// Gesture-aware carousels keep their horizontal swipe instead of handing it
// to the tab-switch pan in MainTabs.
import { ScrollView as GestureScrollView } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import { SymbolView } from 'expo-symbols';

import CoverImage from '../../shared/media/CoverImage';
import { authFetch, SERVER_URL } from '../../shared/api/api';
import {
  fetchCatalogWithCache,
  setCachedCatalog,
  removeCachedCatalog,
  DEFAULT_TTL_MS,
} from '../../shared/api/apiCache';
import {
  getTrackId,
  areTrackIdsEqual,
  normalizeTrack,
} from '../../shared/domain/trackAdapter';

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
const libraryFilters = [
  { value: 'all', label: 'libraryAll' },
  { value: 'album', label: 'albums' },
  { value: 'playlist', label: 'playlists' },
];
const librarySortLabels = ['librarySortByDate', 'librarySortByName'];
function libraryDate(value) {
  if (!value) return 0;
  // SQLite's CURRENT_TIMESTAMP has no zone suffix and uses UTC.
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)
    ? value.replace(' ', 'T') + 'Z'
    : value;
  return Date.parse(iso) || 0;
}

function LibrarySymbol({ name, fallback, size, color }) {
  const { colors } = useTheme();
  const resolvedColor = color ?? colors.textSecondary;
  return (
    <SymbolView
      name={name}
      size={size}
      weight="medium"
      tintColor={resolvedColor}
      fallback={<Ionicons name={fallback} size={size} color={resolvedColor} />}
    />
  );
}

function LibraryCollectionCard({
  title,
  detail,
  cover,
  symbol,
  fallback,
  accentColor,
  onPress,
  styles,
}) {
  return (
    <EntityPreviewMenu
      preview={{ title, subtitle: detail, symbol }}
      accessibilityRole="button"
      accessibilityLabel={detail ? `${title}, ${detail}` : title}
      activeOpacity={0.7}
      onPress={onPress}
    >
      <View style={styles.playlistCardCover}>
        {cover ? (
          <CoverImage source={cover} style={styles.playlistCardImage} />
        ) : (
          <LibrarySymbol name={symbol} fallback={fallback} size={32} color={accentColor} />
        )}
      </View>
      <Text style={styles.playlistCardTitle} numberOfLines={2}>{title}</Text>
      {!!detail && <Text style={styles.playlistCardSubtitle} numberOfLines={2}>{detail}</Text>}
    </EntityPreviewMenu>
  );
}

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

export default function LibraryScreen({
  navigation,
  currentTrack,
  isPlaying = false,
  onPlayTrack,
  onPressEllipsis,
  currentUser,
  isActive = true,
}) {
  const translate = useTranslation();
  const language = useLanguage();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const actionColor = useLibraryAccent();
  const { favorites, setFavorites, history, setHistory } = useLibraryListening();
  const { width } = useWindowDimensions();
  const recentColumns = useMemo(() => chunkTracksIntoColumns(history.slice(0, 8)), [history]);
  const columnWidth = recentColumns.length > 1 ? Math.round((width - 40) * 0.90) : width - 40;
  const [playlists, setPlaylists] = useState([]);
  const [savedAlbums, setSavedAlbums] = useState([]);
  const [filter, setFilter] = useState('all');
  const [sortIndex, setSortIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const listRef = useRef(null);
  const libraryAbortRef = useRef(null);
  const userGenerationRef = useRef(0);
  const wasActiveRef = useRef(isActive);
  const downloads = useDownloaded(isActive && !!currentUser);
  const offline = useMemo(() => {
    if (!downloads) return null;
    const ready = new Set();
    let cover;
    for (const { progress, tracks } of downloads.collections) {
      progress.tracks.forEach(({ trackId, state }, index) => {
        if (state !== 'ready') return;
        ready.add(trackId);
        cover ||= tracks?.[index]?.coverArt;
      });
    }
    return { count: ready.size, cover };
  }, [downloads]);

  const gridItems = useMemo(() => {
    const albums = filter === 'playlist' ? [] : savedAlbums.map((album) => ({
      type: 'album',
      entity: album,
      key: `album-${album.id}`,
      title: album.title,
      date: libraryDate(album.saved_at),
    }));
    const lists = filter === 'album' ? [] : playlists.map((playlist) => ({
      type: 'playlist',
      entity: playlist,
      key: `playlist-${playlist.id}`,
      title: playlist.name,
      date: libraryDate(playlist.created_at),
    }));
    return [...albums, ...lists].sort(sortIndex === 1
      ? (a, b) => (a.title ?? '').localeCompare(b.title ?? '', language, { sensitivity: 'base' })
      : (a, b) => b.date - a.date);
  }, [filter, savedAlbums, playlists, sortIndex, language]);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(
      'PUUK_SCROLL_TO_TOP_LIBRARY',
      () => {
        listRef.current?.scrollToOffset({ offset: 0, animated: true });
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
    [currentUser, setFavorites, setHistory],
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
  }, [fetchLibraryData, currentUser?.id, setFavorites, setHistory]);

  useEffect(() => {
    if (isActive && !wasActiveRef.current && currentUser) {
      fetchLibraryData();
    }
    wasActiveRef.current = isActive;
  }, [isActive, fetchLibraryData, currentUser]);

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
  }, [currentUser?.id, setFavorites, setHistory]);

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
  }, [currentUser?.id, setFavorites, setHistory]);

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

  const renderAlbumCard = (album) => (
    <AlbumPreviewMenu
      album={album}
      accessibilityRole="button"
      activeOpacity={0.7}
      onPress={() => navigation.navigate('Album', { albumId: album.id })}
    >
      <View style={styles.playlistCardCover}>
        <CoverImage source={album.coverArt} style={styles.playlistCardImage} />
      </View>
      <Text style={styles.playlistCardTitle} numberOfLines={2}>{musicLabel(album.title, translate)}</Text>
      <Text style={styles.playlistCardSubtitle} numberOfLines={1}>{musicLabel(album.album_artist || album.artist, translate)}</Text>
    </AlbumPreviewMenu>
  );

  // ─── Playlist Card Render ────────────────────────────────────
  const renderPlaylistCard = (playlist) => (
    <EntityPreviewMenu
      preview={{
        title: playlist.name,
        subtitle: translate('trackCount', { count: playlist.track_count ?? 0 }),
        symbol: 'music.note.list',
      }}
      actions={playlistActions.map(({ label, ...action }) => ({ ...action, title: translate(label) }))}
      onSelect={(action) => selectPlaylistAction(playlist, action)}
      accessibilityRole="button"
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
        {playlist.coverArt ? (
          <CoverImage source={playlist.coverArt} style={styles.playlistCardImage} />
        ) : (
          <LibrarySymbol name="music.note.list" fallback="musical-notes-outline" size={32} />
        )}
      </View>
      <Text style={styles.playlistCardTitle} numberOfLines={2}>
        {playlist.name}
      </Text>
      <Text style={styles.playlistCardSubtitle} numberOfLines={1}>
        {translate('libraryPlaylistDetail', {
          count: translate('trackCount', { count: playlist.track_count ?? 0 }),
        })}
      </Text>
    </EntityPreviewMenu>
  );

  const openSortOptions = () => {
    ActionSheetIOS.showActionSheetWithOptions({
      title: translate('librarySort'),
      options: [...librarySortLabels.map((label) => translate(label)), translate('cancel')],
      cancelButtonIndex: librarySortLabels.length,
    }, (index) => {
      if (librarySortLabels[index]) setSortIndex(index);
    });
  };

  const favoritesTitle = translate('favorites');
  const savedFilters = (
    <View style={styles.filters}>
      <View style={[styles.groupedSurface, styles.segments]}>
        {libraryFilters.map(({ value, label }) => (
          <TouchableOpacity
            key={value}
            accessibilityRole="button"
            accessibilityState={{ selected: filter === value }}
            activeOpacity={0.65}
            onPress={() => setFilter(value)}
            style={[styles.filterButton, filter === value && styles.filterSelected]}
          >
            <Text style={[styles.filterText, filter === value && styles.filterSelectedText]}>
              {translate(label)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`${translate('librarySort')}, ${translate(librarySortLabels[sortIndex])}`}
        activeOpacity={0.65}
        style={[styles.groupedSurface, styles.sortButton]}
        onPress={openSortOptions}
      >
        <LibrarySymbol name="arrow.up.arrow.down" fallback="swap-vertical" size={15} />
        <Text style={styles.sortText}>{translate(librarySortLabels[sortIndex])}</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={styles.container}>
      {isLoading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator color={actionColor} size="large" />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={gridItems}
          numColumns={2}
          keyExtractor={(item) => item.key}
          columnWrapperStyle={styles.gridRow}
          renderItem={({ item }) => (
            <View style={styles.gridCell}>
              {item.type === 'album' ? renderAlbumCard(item.entity) : renderPlaylistCard(item.entity)}
            </View>
          )}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: currentTrack ? 160 : 120 },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={onRefresh}
              tintColor={actionColor}
            />
          }
          ListHeaderComponent={
            <>
              <View style={[styles.gridRow, styles.featuredRow]}>
                <View style={styles.gridCell}>
                  <LibraryCollectionCard
                    title={favoritesTitle}
                    detail={translate('trackCount', { count: favorites.length })}
                    cover={favorites.find((track) => track.coverArt)?.coverArt}
                    symbol="heart.fill"
                    fallback="heart"
                    accentColor={actionColor}
                    styles={styles}
                    onPress={() => navigation.navigate('Playlist', {
                      playlistId: 'favorites',
                      playlistName: favoritesTitle,
                    })}
                  />
                </View>
                <View style={styles.gridCell}>
                  <LibraryCollectionCard
                    title={translate('downloaded')}
                    detail={offline ? translate('libraryOfflineCount', {
                      count: translate('trackCount', { count: offline.count }),
                    }) : null}
                    cover={offline?.cover}
                    symbol="arrow.down.circle"
                    fallback="arrow-down-circle-outline"
                    accentColor={actionColor}
                    styles={styles}
                    onPress={() => navigation.navigate('Downloaded')}
                  />
                </View>
              </View>
              {history.length > 0 && (
                <View style={styles.historySection}>
                  <View style={styles.sectionHeader}>
                    <Text accessibilityRole="header" style={styles.sectionTitle}>
                      {translate('recentlyListened')}
                    </Text>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={translate('libraryAllHistory')}
                      onPress={() => navigation.navigate('ListeningHistory')}
                      style={styles.historyToggle}
                    >
                      <Text style={[styles.historyToggleText, { color: actionColor }]}>
                        {translate('libraryAllHistory')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <GestureScrollView
                    horizontal
                    scrollsToTop={false}
                    directionalLockEnabled
                    showsHorizontalScrollIndicator={false}
                    scrollEnabled={recentColumns.length > 1}
                    snapToInterval={columnWidth + 8}
                    decelerationRate="fast"
                    contentContainerStyle={styles.recentColumns}
                  >
                    {recentColumns.map((pair) => (
                      <View key={String(getTrackId(pair[0]))} style={[styles.recentList, { width: columnWidth }]}>
                        {pair.map((track) => {
                          const isCurrent = areTrackIdsEqual(track, currentTrack);
                          return (
                            <View
                              key={String(getTrackId(track))}
                              testID={`library-recent-track-${getTrackId(track)}`}
                              style={[
                                styles.groupedSurface,
                                isCurrent && styles.recentTrackCurrent,
                              ]}
                            >
                              <CatalogTrackRow
                                track={track}
                                onPress={onPlayTrack}
                                onPressEllipsis={onPressEllipsis}
                                isCurrent={isCurrent}
                                isPlaying={isPlaying}
                                style={styles.recentTrackRow}
                              />
                            </View>
                          );
                        })}
                      </View>
                    ))}
                  </GestureScrollView>
                </View>
              )}
              <Text accessibilityRole="header" style={[styles.sectionTitle, styles.savedTitle]}>
                {translate('librarySaved')}
              </Text>
              {savedFilters}
            </>
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons
                name={filter === 'album' ? 'disc-outline' : 'musical-notes-outline'}
                size={32}
                color={colors.textTertiary}
              />
              <Text style={styles.emptyText}>
                {translate(filter === 'all' ? 'libraryEmpty' : filter === 'album' ? 'libraryNoAlbums' : 'libraryNoPlaylists')}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const createStyles = ({ colors, radii, spacing, typography }) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    centerContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    scrollContent: {
      paddingHorizontal: spacing.gutter,
      paddingTop: spacing.xs,
    },
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: spacing.xs,
      marginBottom: spacing.xs,
    },
    sectionTitle: {
      flexShrink: 1,
      ...typography.title2,
      color: colors.textPrimary,
    },
    groupedSurface: {
      backgroundColor: colors.surface,
      borderRadius: radii.md,
      borderCurve: 'continuous',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      overflow: 'hidden',
    },
    historySection: {
      marginBottom: spacing.lg,
    },
    historyToggle: {
      minHeight: 44,
      justifyContent: 'center',
      paddingLeft: spacing.xs,
    },
    historyToggleText: {
      ...typography.subhead,
      fontWeight: '600',
    },
    recentColumns: {
      gap: spacing.xs,
    },
    recentList: {
      gap: spacing.xs,
    },
    recentTrackRow: {
      paddingHorizontal: spacing.sm,
    },
    recentTrackCurrent: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accentGlow,
    },
    savedTitle: {
      marginBottom: spacing.sm,
    },
    filters: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs,
      alignItems: 'center',
      marginBottom: spacing.md,
    },
    segments: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 190,
      padding: spacing.xxs,
      gap: 2,
    },
    filterButton: {
      flexGrow: 1,
      flexShrink: 1,
      minHeight: 44,
      minWidth: 44,
      paddingHorizontal: spacing.xs,
      paddingVertical: spacing.xxs,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radii.sm,
      borderCurve: 'continuous',
    },
    filterText: {
      ...typography.footnote,
      color: colors.textSecondary,
      fontWeight: '500',
      textAlign: 'center',
    },
    filterSelected: {
      backgroundColor: colors.accentSoft,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.accentGlow,
    },
    filterSelectedText: {
      color: colors.textPrimary,
      fontWeight: '700',
    },
    sortButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 44,
      minWidth: 44,
      maxWidth: '100%',
      gap: spacing.xxs,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xxs,
      marginLeft: 'auto',
    },
    sortText: {
      flexShrink: 1,
      ...typography.footnote,
      color: colors.textPrimary,
      fontWeight: '600',
    },
    gridRow: {
      marginHorizontal: -6,
      justifyContent: 'center',
    },
    featuredRow: {
      flexDirection: 'row',
    },
    gridCell: {
      width: '50%',
      paddingHorizontal: 6,
      paddingBottom: spacing.lg,
    },
    playlistCardCover: {
      aspectRatio: 1,
      borderRadius: radii.artworkLarge,
      borderCurve: 'continuous',
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      overflow: 'hidden',
      marginBottom: spacing.xs,
      justifyContent: 'center',
      alignItems: 'center',
    },
    playlistCardImage: {
      width: '100%',
      height: '100%',
    },
    playlistCardTitle: {
      ...typography.callout,
      color: colors.textPrimary,
      fontWeight: '600',
      marginBottom: 2,
      textAlign: 'center',
    },
    playlistCardSubtitle: {
      ...typography.footnote,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    emptyContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: spacing.xxl,
      gap: spacing.xs,
    },
    emptyText: {
      ...typography.subhead,
      color: colors.textSecondary,
      textAlign: 'center',
    },
  });
