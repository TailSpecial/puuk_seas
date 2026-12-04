import { formatMixTitle } from '../../shared/localization/formatMixTitle';
import { musicLabel } from '../../shared/localization/musicLabel';
import { useTranslation } from '../../shared/localization/useLanguage';
import { saveRatingWithFeedback, showRatingError } from '../downloads/ratingFeedback';
import {
  saveOfflineCollection,
  removeOfflineCollection,
  isCollectionSaved,
} from '../../offline/collections';
import { overlayFavorites } from '../../offline/collections/runtime';
import { captureFavoritesSnapshotGuard, favoritesAfterRatingEvent, getRatingOverlay, waitForOutboxDrain } from '../../offline/outbox/runtime';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
  DeviceEventEmitter,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import convert from 'color-convert';
import { SafeAreaView } from 'react-native-safe-area-context';
import { authFetch, SERVER_URL } from '../../shared/api/api';
import {
  getSettings,
  addSettingsListener,
} from '../../shared/storage/settings';
import {
  getTrackId,
  areTrackIdsEqual,
  normalizeTrack,
} from '../../shared/domain/trackAdapter';
import CoverImage from '../../shared/media/CoverImage';
import useTrackCoverColors from '../../shared/media/useTrackCoverColors';
import ShuffleIcon from '../../shared/components/ShuffleIcon';
import {
  FAVORITES_COLLECTION,
  getOfflineSession,
  isOfflineSessionCurrent,
  readCollection,
  subscribeOfflineIndex,
} from '../../offline';
import PlaylistDownloadIcon from './PlaylistDownloadIcon';
import PlaylistOptions from './PlaylistOptions';
import PlaylistTrackMenu from './PlaylistTrackMenu';
import { playlistManagementActions, presentPlaylistManagement } from './playlistManagement';
import useCollectionProgress from '../downloads/useCollectionProgress';

const PLAYLIST_INSET = 12;
const REMOVE_PLAYLIST_DOWNLOAD = {
  id: 'remove_download',
  label: 'removeDownload',
  image: 'arrow.down.circle',
  attributes: { destructive: true },
};

function playlistGradient(color) {
  if (typeof color !== 'string' || !/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(color))
    return ['#202024', '#101012', '#000'];
  const [hue, saturation, light] = convert.hex.hsl(color);
  return [
    '#' + convert.hsl.hex(hue, saturation * 0.62, 18 + light * 0.13),
    '#' + convert.hsl.hex(hue, saturation * 0.48, 10),
    '#000',
  ];
}

const PlaylistTrackRow = React.memo(function PlaylistTrackRow({
  track,
  index,
  isFavorites,
  alignActions,
  onPlay,
  onAddToPlaylist,
  onEditTrack,
  onRemove,
}) {
  const translate = useTranslation();

  return (
    <PlaylistTrackMenu track={track} isFavorites={isFavorites} onAddToPlaylist={onAddToPlaylist}
      onEditTrack={onEditTrack} onRemove={onRemove}
      style={alignActions ? styles.trackInset : undefined}
      accessibilityLabel={translate('playItem', { title: musicLabel(track.title, translate) })}
      onPress={() => onPlay(index)} />
  );
});

const trackKey = (item, index) =>
  item.playlist_entry_id == null
    ? `${getTrackId(item) ?? index}-${index}`
    : `entry:${item.playlist_entry_id}`;

export default function PlaylistScreen({
  route,
  navigation,
  currentUser,
  onPlayTrackList,
  onAddToPlaylist,
  onEditTrack,
}) {
  const translate = useTranslation();
  const {
    playlistId,
    playlistName: suppliedPlaylistName,
    genreMix,
    tracks: initialTracks,
    subtitle: suppliedSubtitle,
    coverArt: customCoverArt,
    isReadOnly,
  } = route?.params || {};
  const isFavorites = playlistId === 'favorites';
  const hasInitialTracks =
    Array.isArray(initialTracks) && initialTracks.length > 0;
  const isCustomOrReadOnly = Boolean(isReadOnly || hasInitialTracks);
  const isRegularPlaylist = !isFavorites && !isCustomOrReadOnly;
  const [playlistDetails, setPlaylistDetails] = useState(null);
  const details = playlistDetails?.playlistId === playlistId ? playlistDetails : null;
  const playlistName = isFavorites ? translate('favorites')
    : genreMix ? formatMixTitle(genreMix, translate) : details?.name ?? suppliedPlaylistName;
  const customSubtitle = genreMix ? translate('madeForYou') : suppliedSubtitle;
  const [tracks, setTracks] = useState(hasInitialTracks ? initialTracks : []);
  const [isLoading, setIsLoading] = useState(!hasInitialTracks);
  const coverTrack = tracks[0];
  const coverSource = customCoverArt || ((isFavorites || isRegularPlaylist || hasInitialTracks) && coverTrack?.coverArt);
  const [coverColor] = useTrackCoverColors(
    isRegularPlaylist && coverSource && coverSource === coverTrack?.coverArt ? coverTrack : null,
    null,
    isRegularPlaylist && !isLoading,
  );
  const [accentColor, setAccentColor] = useState(
    () => getSettings().accentColor || '#FFDAB9',
  );

  useEffect(() => {
    const unsub = addSettingsListener((s) => {
      if (s.accentColor) setAccentColor(s.accentColor);
    });
    return unsub;
  }, []);

  const [downloadRequest, setDownloadRequest] = useState(null);
  const pendingDownload = useRef(null);
  const offlineSession = getOfflineSession();
  const collectionKey = isFavorites ? FAVORITES_COLLECTION : { kind: 'playlist', collectionId: playlistId };
  const [savedCollection, setSavedCollection] = useState(false);
  const [hasCompleteSnapshot, setHasCompleteSnapshot] = useState(false);
  const progress = useCollectionProgress(
    offlineSession,
    collectionKey,
    tracks,
    isFavorites || savedCollection,
  );
  const [isImported, setIsImported] = useState(false);
  const lastImport = useRef([]);
  const snapshotRevision = useRef(0);
  const remoteFavorites = useRef(null);
  useEffect(() => {
    if (!offlineSession || isCustomOrReadOnly) return;
    let active = true;
    const key = isFavorites ? FAVORITES_COLLECTION : { kind: 'playlist', collectionId: playlistId };
    const unsubscribe = subscribeOfflineIndex((event) => {
      if (isFavorites && event.session === offlineSession && ['rating', 'rating-overlay', 'ratings-refreshed'].includes(event.type)) {
        if (event.type === 'ratings-refreshed') ++snapshotRevision.current;
        setTracks(previous => favoritesAfterRatingEvent(previous, event)
          .map(track => normalizeTrack(track, { serverUrl: SERVER_URL })).filter(Boolean));
        setIsLoading(false);
        return;
      }
      if (event.type !== 'collection' || event.session !== offlineSession ||
          event.kind !== key.kind || String(event.collectionId) !== String(key.collectionId)) return;
      if (isFavorites && event.snapshotChanged === false) return;
      const revision = ++snapshotRevision.current;
      (async () => {
        const snapshot = await readCollection(offlineSession, key);
        if (!snapshot) return;
        const raw = isFavorites ? overlayFavorites(snapshot.tracks, await getRatingOverlay(offlineSession)) : snapshot.tracks;
        if (!active || revision !== snapshotRevision.current || !isOfflineSessionCurrent(offlineSession)) return;
        setTracks(raw.map((t) => normalizeTrack(t, { serverUrl: SERVER_URL })).filter(Boolean));
        setHasCompleteSnapshot(true);
        setIsLoading(false);
      })().catch(() => {});
    });
    return () => { active = false; snapshotRevision.current += 1; unsubscribe(); };
  }, [offlineSession, playlistId, isFavorites, isCustomOrReadOnly]);

  useEffect(() => {
    if (!offlineSession || isFavorites || isCustomOrReadOnly) return;
    let active = true;
    setSavedCollection(false);
    isCollectionSaved(offlineSession, collectionKey)
      .then((saved) => {
        if (active && isOfflineSessionCurrent(offlineSession)) setSavedCollection(saved);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [offlineSession, playlistId, isFavorites, isCustomOrReadOnly]);
  const downloadReady = tracks.length > 0 && Boolean(
    progress && tracks.every((track) => progress.readyIds.has(String(getTrackId(track)))),
  );
  const sameDownloadTarget = (request) =>
    Boolean(request && request.session === offlineSession && request.playlistId === playlistId);
  const downloadPending = sameDownloadTarget(downloadRequest);
  const canDownload = Boolean(offlineSession && (isFavorites || (isRegularPlaylist && hasCompleteSnapshot)));
  const downloadDisabled = !canDownload || tracks.length === 0 || downloadReady || downloadPending;

  const updateDownload = async (remove = false) => {
    if (sameDownloadTarget(pendingDownload.current) ||
        (remove ? !offlineSession || !savedCollection : downloadDisabled)) return;
    const request = { session: offlineSession, playlistId };
    const snapshot = remoteFavorites.current?.session === offlineSession
      ? remoteFavorites.current.tracks
      : null;
    pendingDownload.current = request;
    setDownloadRequest(request);
    const failed = () => Alert.alert(translate(remove ? 'removePlaylistDownloadFailed' : 'playlistDownloadFailed'));
    try {
      const options = isFavorites ? {
        includeExcluded: true,
        replaceSnapshot: false,
        initializeSnapshot: snapshot !== null,
        snapshotTracks: snapshot ?? tracks,
        guard: captureFavoritesSnapshotGuard(offlineSession),
      } : { includeExcluded: true };
      const ok = remove
        ? await removeOfflineCollection(offlineSession, collectionKey)
        : await saveOfflineCollection(offlineSession, collectionKey, { title: playlistName, tracks }, options);
      if (!isOfflineSessionCurrent(offlineSession) || pendingDownload.current !== request) return;
      if (!ok) failed();
      else if (!isFavorites) setSavedCollection(!remove);
    } catch {
      if (isOfflineSessionCurrent(offlineSession) && pendingDownload.current === request) failed();
    } finally {
      if (pendingDownload.current === request) {
        pendingDownload.current = null;
        setDownloadRequest(null);
      }
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    setHasCompleteSnapshot(false);
    setIsImported(false);
    lastImport.current = [];
    if (!hasInitialTracks) {
      fetchPlaylist(controller.signal);
    }
    let refresh;
    const subscription = DeviceEventEmitter.addListener('PUUK_PLAYLIST_CHANGED', id => {
      if (String(id) !== String(playlistId)) return;
      controller.abort();
      refresh?.abort();
      refresh = new AbortController();
      fetchPlaylist(refresh.signal, false);
    });
    return () => { controller.abort(); refresh?.abort(); subscription.remove(); };
  }, [playlistId, hasInitialTracks, offlineSession]);

  useEffect(() => {
    if (!isImported) return;
    const controller = new AbortController();
    let loading = false;
    const timer = setInterval(async () => {
      if (loading) return;
      loading = true;
      try {
        const response = await authFetch(`/api/playlists/${playlistId}`, {
          signal: controller.signal, retry: 0,
        });
        if (!response.ok) return;
        const data = await response.json();
        if (controller.signal.aborted || !Array.isArray(data.tracks)) return;
        const refreshed = data.tracks.map((track) => normalizeTrack(track, { serverUrl: SERVER_URL })).filter(Boolean);
        const known = new Set(lastImport.current.map((track) => track.playlist_entry_id));
        const added = refreshed.filter((track) => !known.has(track.playlist_entry_id));
        lastImport.current = refreshed;
        setTracks(refreshed);
        if (added.length) DeviceEventEmitter.emit('PUUK_PLAYLIST_POSITIONS_READY', { refreshed, added });
      } catch {
        // The last loaded playlist is still available while the network recovers.
      } finally {
        loading = false;
      }
    }, 5000);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [isImported, playlistId, offlineSession]);

  const fetchPlaylist = async (signal, showLoading = true) => {
    const revision = snapshotRevision.current;
    if (showLoading) setIsLoading(true);
    try {
      if (isFavorites) {
        const canUpdate = () =>
          !signal.aborted && revision === snapshotRevision.current &&
          getOfflineSession() === offlineSession &&
          (!offlineSession || isOfflineSessionCurrent(offlineSession));
        const showTracks = (raw) =>
          setTracks(
            raw
              .map((t) => normalizeTrack(t, { serverUrl: SERVER_URL }))
              .filter(Boolean),
          );
        const saved = offlineSession
          ? await readCollection(offlineSession, FAVORITES_COLLECTION).catch(
              () => null,
            )
          : null;
        if (!canUpdate()) return;
        if (saved && showLoading) {
          const projected = overlayFavorites(saved.tracks, await getRatingOverlay(offlineSession));
          if (!canUpdate()) return;
          showTracks(projected);
          setIsLoading(false);
        }
        if (offlineSession) await waitForOutboxDrain(offlineSession);
        if (!canUpdate()) return;
        const response = await (offlineSession
          ? authFetch('/api/favorites', { signal, retry: 0 })
          : authFetch('/api/favorites'));
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (!Array.isArray(data) || !canUpdate()) return;
        const projected = offlineSession
          ? overlayFavorites(data, await getRatingOverlay(offlineSession))
          : data;
        if (!canUpdate()) return;
        remoteFavorites.current = { session: offlineSession, tracks: data };
        showTracks(projected);
      } else {
        const saved = offlineSession
          ? await readCollection(offlineSession, collectionKey).catch(
              () => null,
            )
          : null;
        if (
          saved && showLoading &&
          !signal.aborted &&
          isOfflineSessionCurrent(offlineSession)
        ) {
          setTracks(
            saved.tracks
              .map((t) => normalizeTrack(t, { serverUrl: SERVER_URL }))
              .filter(Boolean),
          );
          if (saved.title) setPlaylistDetails((previous) =>
            previous?.playlistId === playlistId ? previous : { playlistId, name: saved.title },
          );
          setHasCompleteSnapshot(true);
          setIsLoading(false);
        }
        const response = await (offlineSession
          ? authFetch(`/api/playlists/${playlistId}`, { signal })
          : authFetch(`/api/playlists/${playlistId}`));
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (signal.aborted || revision !== snapshotRevision.current ||
            (offlineSession && !isOfflineSessionCurrent(offlineSession))) return;
        if (!Array.isArray(data?.tracks))
          throw new Error('Invalid playlist response');
        const raw = data.tracks;
        const remoteName = data.playlist?.name ?? playlistName;
        setPlaylistDetails({ ...data.playlist, playlistId, name: remoteName });
        setHasCompleteSnapshot(true);
        if (
          offlineSession &&
          (await isCollectionSaved(offlineSession, collectionKey))
        )
          await saveOfflineCollection(offlineSession, collectionKey, {
            title: remoteName,
            tracks: raw,
          }, {
            requireSaved: true,
            replaceSnapshot: true,
            expectedUpdatedAt: saved?.updatedAt ?? null,
            guard: () => !signal.aborted && revision === snapshotRevision.current,
          });
        if (signal.aborted || revision !== snapshotRevision.current || (offlineSession && !isOfflineSessionCurrent(offlineSession))) return;
        const tracks = raw.map((t) => normalizeTrack(t, { serverUrl: SERVER_URL })).filter(Boolean);
        if (data.playlist?.is_imported) {
          lastImport.current = tracks;
          setIsImported(true);
        }
        setTracks(tracks);
      }
    } catch (error) {
      if (
        !signal.aborted &&
        (!offlineSession || isOfflineSessionCurrent(offlineSession))
      ) {
        console.error('Fetch playlist tracks error:', error);
      }
    } finally {
      if (
        !signal.aborted &&
        (!offlineSession || isOfflineSessionCurrent(offlineSession))
      )
        setIsLoading(false);
    }
  };

  const handleRemoveTrack = useCallback(
    async (trackOrId) => {
      const trackId = getTrackId(trackOrId);
      const entryId = isFavorites ? null : trackOrId?.playlist_entry_id;
      if (trackId === null) return;

      Alert.alert(
        isFavorites ? translate('removeFavorite') : translate('removeTrack'),
        isFavorites
          ? translate('removeFavoritePrompt')
          : translate('removeTrackPrompt'),
        [
          { text: translate('cancel'), style: 'cancel' },
          {
            text: translate('remove'),
            style: 'destructive',
            onPress: async () => {
              try {
                if (isFavorites) {
                  if (offlineSession)
                    await saveRatingWithFeedback(offlineSession, trackOrId, 'neutral');
                  else
                    await authFetch(
                      `/api/${entryId == null ? `tracks/${encodeURIComponent(String(trackId))}` : `entries/${entryId}`}/like`,
                      { method: 'DELETE' },
                    );
                } else {
                  await authFetch(
                    `/api/playlists/${encodeURIComponent(String(playlistId))}/${entryId == null ? `tracks/${encodeURIComponent(String(trackId))}` : `entries/${entryId}`}`,
                    {
                      method: 'DELETE',
                    },
                  );
                }
                setTracks((prev) =>
                  prev.filter((t) => entryId == null ? !areTrackIdsEqual(t, trackId) : t.playlist_entry_id !== entryId),
                );
              } catch (e) {
                console.error('Remove track error', e);
                if (isFavorites) showRatingError();
              }
            },
          },
        ],
      );
    },
    [isFavorites, offlineSession, playlistId, translate],
  );

  const playAtIndex = useCallback(
    (index) => onPlayTrackList(tracks, index),
    [onPlayTrackList, tracks],
  );
  const canManagePlaylist = isRegularPlaylist && details?.user_id != null && currentUser?.id != null && (
    String(details.user_id) === String(currentUser.id) ||
    (currentUser.role === 'admin' && !details.is_imported)
  );
  const playlistOptions = [
    ...(canManagePlaylist ? playlistManagementActions : []),
    ...(isRegularPlaylist && offlineSession && savedCollection && !downloadPending ? [REMOVE_PLAYLIST_DOWNLOAD] : []),
  ];
  const selectPlaylistOption = (action) => {
    if (action === REMOVE_PLAYLIST_DOWNLOAD.id) {
      void updateDownload(true);
      return;
    }
    if (!canManagePlaylist) return;
    presentPlaylistManagement({ id: playlistId, name: playlistName }, action, {
      translate,
      userId: currentUser.id,
      onChange: (selection, name) => {
        DeviceEventEmitter.emit('PUUK_PLAYLIST_METADATA_CHANGED');
        if (selection === 'rename') {
          setPlaylistDetails((previous) => previous?.playlistId === playlistId ? { ...previous, name } : previous);
          DeviceEventEmitter.emit('PUUK_PLAYLIST_CHANGED', playlistId);
        } else {
          if (offlineSession)
            void removeOfflineCollection(offlineSession, collectionKey).catch(() => {});
          navigation.goBack();
        }
      },
    });
  };
  const removeTrack = isCustomOrReadOnly ? undefined : handleRemoveTrack;
  const renderTrack = useCallback(
    ({ item, index }) => (
      <PlaylistTrackRow
        track={item}
        index={index}
        isFavorites={isFavorites}
        alignActions={isFavorites || isRegularPlaylist}
        onPlay={playAtIndex}
        onAddToPlaylist={onAddToPlaylist}
        onEditTrack={onEditTrack}
        onRemove={removeTrack}
      />
    ),
    [
      isFavorites,
      isRegularPlaylist,
      playAtIndex,
      onAddToPlaylist,
      onEditTrack,
      removeTrack,
    ],
  );
  const coverStyle = isFavorites ? styles.favoritesCover : styles.coverImage;
  const cover = coverSource ? (
    <CoverImage source={coverSource} version={coverSource === coverTrack?.coverArt ? coverTrack.cover_version : undefined} style={coverStyle} />
  ) : (
    <View
      style={[
        coverStyle,
        styles.coverPlaceholder,
        isFavorites && styles.favoritesCoverPlaceholder,
      ]}
    >
      <Ionicons
        name={isFavorites ? 'heart' : 'list'}
        size={isFavorites ? 30 : 52}
        color={isFavorites ? accentColor : '#555'}
      />
    </View>
  );
  const trackCount = (
    <Text style={styles.playlistSubtitleText}>
      {customSubtitle ? `${customSubtitle} • ` : ''}
      {translate('trackCount', { count: tracks.length })}
    </Text>
  );
  const playlistActions = (
    <View style={styles.actions}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={translate('playPlaylist')}
        disabled={tracks.length === 0}
        onPress={() => playAtIndex(0)}
        style={[
          styles.action,
          styles.playAction,
          tracks.length === 0 && styles.actionDisabled,
        ]}
      >
        <Ionicons name="play" size={17} color="#221410" />
        <Text style={[styles.actionLabel, styles.playLabel]}>
          {translate('playPlaylist')}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={translate('shufflePlaylist')}
        disabled={tracks.length < 2}
        onPress={() => onPlayTrackList(tracks, 0, { shuffle: true })}
        style={[
          styles.action,
          isRegularPlaylist && styles.translucentAction,
          styles.shuffleAction,
          tracks.length < 2 && styles.actionDisabled,
        ]}
      >
        <ShuffleIcon size={18} color="#fff" />
        <Text style={styles.actionLabel}>
          {translate('shufflePlaylist')}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={translate(downloadReady ? 'playlistDownloaded' : 'downloadPlaylist')}
        accessibilityState={{
          busy: downloadPending,
          disabled: downloadDisabled,
        }}
        accessibilityValue={!downloadReady && progress
          ? { text: translate('downloadProgress', { ready: progress.ready, total: progress.total }) }
          : undefined}
        disabled={downloadDisabled}
        onPress={() => updateDownload()}
        style={[
          styles.action,
          isRegularPlaylist && styles.translucentAction,
          styles.downloadAction,
          downloadReady && styles.playAction,
          downloadDisabled && !downloadReady && !downloadPending &&
            styles.actionDisabled,
        ]}
      >
        {downloadPending && !downloadReady ? (
          <ActivityIndicator size="small" color="#fff" />
        ) : (
          <PlaylistDownloadIcon complete={downloadReady} color={downloadReady ? '#221410' : '#fff'} />
        )}
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {isRegularPlaylist && (
        <LinearGradient
          testID="playlist-cover-gradient"
          pointerEvents="none"
          colors={playlistGradient(coverColor)}
          locations={[0, 0.58, 1]}
          style={styles.coverGradient}
        />
      )}
      <View style={[styles.header, isFavorites && styles.inset, isRegularPlaylist && styles.regularTopBar]}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={isRegularPlaylist ? styles.regularBackButton : styles.backButton}
          accessibilityRole="button"
          accessibilityLabel={translate('back')}
        >
          <Ionicons name="chevron-back" size={28} color="#fff" />
        </TouchableOpacity>
        {((!isFavorites && !isRegularPlaylist) || isLoading) && (
          <Text style={styles.headerTitle} numberOfLines={1}>
            {playlistName}
          </Text>
        )}
        {isRegularPlaylist && (
          <PlaylistOptions title={playlistName} actions={playlistOptions} onSelect={selectPlaylistOption} />
        )}
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={accentColor} size="large" />
        </View>
      ) : (
        <FlatList
          data={tracks}
          keyExtractor={trackKey}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={isFavorites ? (
            <View style={[styles.favoritesHeader, styles.inset]}>
              <View style={styles.favoritesOverview}>
                {cover}
                <View style={styles.favoritesSummary}>
                  <Text accessibilityRole="header" style={styles.favoritesTitle}>
                    {playlistName}
                  </Text>
                  {trackCount}
                </View>
              </View>
              {playlistActions}
            </View>
          ) : (
            <View style={isRegularPlaylist ? [styles.regularHeader, styles.inset] : styles.playlistHeader}>
              <View style={styles.playlistOverview}>
                {cover}
                <Text accessibilityRole="header" style={styles.playlistTitleText}>{playlistName}</Text>
                {trackCount}
              </View>
              {isRegularPlaylist && playlistActions}
            </View>
          )}
          renderItem={renderTrack}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyStateText}>
                {isFavorites
                  ? translate('noFavorites')
                  : translate('emptyPlaylist')}
              </Text>
            </View>
          }
          ListFooterComponent={<View style={{ height: 120 }} />}
        />
      )}
    </SafeAreaView>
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
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#1c1c1e',
  },
  regularTopBar: {
    justifyContent: 'space-between',
    paddingHorizontal: PLAYLIST_INSET,
    paddingVertical: 0,
    borderBottomWidth: 0,
  },
  regularBackButton: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  coverGradient: { position: 'absolute', top: 0, left: 0, right: 0, height: 410 },
  backButton: {
    marginRight: 16,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
    flex: 1,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingBottom: 20,
  },
  playlistHeader: {
    paddingVertical: 24,
  },
  playlistOverview: { alignItems: 'center' },
  regularHeader: {
    gap: 16,
    paddingTop: 4,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ffffff12',
    marginBottom: 5,
  },
  favoritesHeader: {
    gap: 10,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#1c1c1e',
    marginBottom: 5,
  },
  inset: { paddingHorizontal: PLAYLIST_INSET },
  trackInset: { paddingRight: PLAYLIST_INSET },
  favoritesOverview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
  },
  action: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#252525',
  },
  translucentAction: { backgroundColor: '#ffffff17' },
  shuffleAction: { flex: 1.24 },
  downloadAction: {
    flex: 0,
    width: 44,
    alignSelf: 'center',
    padding: 0,
  },
  playAction: { backgroundColor: '#FFDAB9' },
  actionDisabled: { opacity: 0.4 },
  actionLabel: {
    flexShrink: 1,
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  playLabel: { color: '#221410' },
  favoritesCover: {
    width: 82,
    height: 82,
    borderRadius: 10,
    backgroundColor: '#1c1c1e',
  },
  favoritesSummary: { flex: 1, minWidth: 0 },
  favoritesTitle: {
    color: '#fff',
    fontSize: 24,
    fontWeight: 'bold',
    letterSpacing: -0.5,
    marginBottom: 4,
  },
  coverImage: {
    width: 180,
    height: 180,
    borderRadius: 14,
    backgroundColor: '#1c1c1e',
    marginBottom: 16,
  },
  coverPlaceholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  favoritesCoverPlaceholder: {
    backgroundColor: '#1c1917',
    borderWidth: 1,
    borderColor: 'rgba(255, 218, 185, 0.18)',
  },
  playlistTitleText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    textAlign: 'center',
    paddingHorizontal: 20,
    marginBottom: 4,
  },
  playlistSubtitleText: {
    fontSize: 14,
    color: '#8E8E93',
  },
  emptyState: {
    paddingTop: 50,
    alignItems: 'center',
  },
  emptyStateText: {
    color: '#8e8e93',
    fontSize: 16,
  },
});
