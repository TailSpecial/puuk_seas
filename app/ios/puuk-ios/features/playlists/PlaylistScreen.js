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
import { getRatingOverlay, waitForOutboxDrain } from '../../offline/outbox/runtime';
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
import { SafeAreaView } from 'react-native-safe-area-context';
import { authFetch, SERVER_URL } from '../../shared/api/api';
import {
  getTrackId,
  areTrackIdsEqual,
  normalizeTrack,
} from '../../shared/domain/trackAdapter';
import CoverImage from '../../shared/media/CoverImage';
import {
  FAVORITES_COLLECTION,
  getOfflineSession,
  isOfflineSessionCurrent,
  readCollection,
  subscribeOfflineIndex,
} from '../../offline';
import { saveFavoriteOffline } from '../../offline/foreground';
import PlaylistTrackMenu from './PlaylistTrackMenu';
import useCollectionProgress from '../downloads/useCollectionProgress';
import { GlassSurface, useTheme, useThemedStyles } from '../../shared/theme';

function shuffleList(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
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
    backButton: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: spacing.xs,
    },
    headerTitle: {
      ...typography.headline,
      color: colors.textPrimary,
      flex: 1,
    },
    center: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    listContent: {
      paddingBottom: spacing.lg,
    },
    playlistHeader: {
      alignItems: 'center',
      paddingTop: spacing.xl,
      paddingBottom: spacing.lg,
      paddingHorizontal: spacing.gutter,
    },
    coverImage: {
      width: 204,
      height: 204,
      borderRadius: radii.artworkLarge,
      backgroundColor: colors.surfaceRaised,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      marginBottom: spacing.lg,
    },
    coverPlaceholder: {
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: colors.surface,
    },
    favoritesCoverPlaceholder: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accentGlow,
    },
    playlistTitleText: {
      ...typography.title1,
      color: colors.textPrimary,
      textAlign: 'center',
      marginBottom: spacing.xxs,
    },
    playlistSubtitleText: {
      ...typography.subhead,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    actionRow: {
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
    downloadPill: {
      marginTop: spacing.sm,
      minHeight: 44,
      paddingHorizontal: spacing.md,
      borderRadius: radii.full,
      backgroundColor: colors.surfaceRaised,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
    },
    downloadPillText: {
      ...typography.subhead,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    downloadPillTextSaved: {
      color: colors.accent,
    },
    progressText: {
      ...typography.footnote,
      color: colors.textTertiary,
      marginTop: spacing.xs,
      textAlign: 'center',
    },
    downloadButton: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    trackRow: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 56,
      paddingVertical: spacing.xs,
      paddingLeft: spacing.gutter,
      paddingRight: spacing.sm,
    },
    trackRowCurrent: {
      backgroundColor: colors.accentSoft,
    },
    trackBody: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 48,
    },
    trackMenu: {
      flex: 1,
      flexDirection: 'row',
    },
    trackThumb: {
      width: 48,
      height: 48,
      borderRadius: radii.artwork,
      marginRight: spacing.sm,
      backgroundColor: colors.surfaceRaised,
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
    trackArtist: {
      ...typography.subhead,
      color: colors.textSecondary,
    },
    playingIcon: {
      marginRight: spacing.xxs,
    },
    emptyState: {
      paddingTop: spacing.xxxl,
      paddingHorizontal: spacing.gutter,
      alignItems: 'center',
      gap: spacing.sm,
    },
    emptyIconCircle: {
      width: 72,
      height: 72,
      borderRadius: radii.full,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyStateText: {
      ...typography.subhead,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    footerSpacer: {
      height: 120,
    },
  });

const PlaylistTrackRow = React.memo(function PlaylistTrackRow({
  track,
  index,
  isFavorites,
  isCurrent,
  isPlaying,
  isSaved,
  isSaving,
  downloadsDisabled,
  onPlay,
  onSave,
  onAddToPlaylist,
  onEditTrack,
  onRemove,
}) {
  const translate = useTranslation();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const downloadControl = onSave && (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={
        isSaved
          ? translate('trackDownloaded', {
              title: musicLabel(track.title, translate),
            })
          : translate('downloadNamed', {
              title: musicLabel(track.title, translate),
            })
      }
      disabled={downloadsDisabled || isSaved}
      onPress={() => onSave(track)}
      style={styles.downloadButton}
    >
      {isSaving ? (
        <ActivityIndicator color={colors.accent} />
      ) : (
        <Ionicons
          name={isSaved ? 'checkmark-circle-outline' : 'download-outline'}
          size={20}
          color={isSaved ? colors.accent : colors.textSecondary}
        />
      )}
    </TouchableOpacity>
  );

  return (
    <View style={[styles.trackRow, isCurrent && styles.trackRowCurrent]}>
      <PlaylistTrackMenu
        track={track}
        isFavorites={isFavorites}
        onAddToPlaylist={onAddToPlaylist}
        onEditTrack={onEditTrack}
        onRemove={onRemove}
        accessory={downloadControl}
        menuStyle={styles.trackMenu}
        style={styles.trackBody}
        activeOpacity={0.6}
        accessibilityRole="button"
        accessibilityLabel={translate('playItem', {
          title: musicLabel(track.title, translate),
        })}
        onPress={() => onPlay(index)}
      >
        {track.coverArt && (
          <CoverImage source={track.coverArt} style={styles.trackThumb} />
        )}
        <View style={styles.trackInfo}>
          <Text
            style={[styles.trackTitle, isCurrent && styles.trackTitleCurrent]}
            numberOfLines={1}
          >
            {musicLabel(track.title, translate)}
          </Text>
          <Text style={styles.trackArtist} numberOfLines={1}>
            {musicLabel(track.artist, translate)}
          </Text>
        </View>
        {isCurrent && isPlaying && (
          <Ionicons
            name="volume-high"
            size={18}
            color={colors.accent}
            style={styles.playingIcon}
          />
        )}
      </PlaylistTrackMenu>
    </View>
  );
});

const trackKey = (item, index) =>
  item.playlist_entry_id == null
    ? `${getTrackId(item) ?? index}-${index}`
    : `entry:${item.playlist_entry_id}`;

export default function PlaylistScreen({
  route,
  navigation,
  onPlayTrackList,
  onAddToPlaylist,
  onEditTrack,
  currentTrack = null,
  isPlaying = false,
}) {
  const translate = useTranslation();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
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
  const playlistName = isFavorites
    ? translate('favorites')
    : genreMix
      ? formatMixTitle(genreMix, translate)
      : suppliedPlaylistName;
  const customSubtitle = genreMix ? translate('madeForYou') : suppliedSubtitle;
  const hasInitialTracks =
    Array.isArray(initialTracks) && initialTracks.length > 0;
  const isCustomOrReadOnly = Boolean(isReadOnly || hasInitialTracks);
  const [tracks, setTracks] = useState(hasInitialTracks ? initialTracks : []);
  const [isLoading, setIsLoading] = useState(!hasInitialTracks);

  const [savingId, setSavingId] = useState(null);
  const offlineSession = getOfflineSession();
  const collectionKey = { kind: 'playlist', collectionId: playlistId };
  const [savedCollection, setSavedCollection] = useState(false);
  const [hasCompleteSnapshot, setHasCompleteSnapshot] = useState(false);
  const progress = useCollectionProgress(
    offlineSession,
    isFavorites ? FAVORITES_COLLECTION : collectionKey,
    tracks,
    isFavorites || savedCollection,
  );
  const [isImported, setIsImported] = useState(false);
  const lastImport = useRef([]);
  const snapshotRevision = useRef(0);
  useEffect(() => {
    if (!offlineSession || isCustomOrReadOnly) return;
    let active = true;
    const key = isFavorites
      ? FAVORITES_COLLECTION
      : { kind: 'playlist', collectionId: playlistId };
    const unsubscribe = subscribeOfflineIndex((event) => {
      if (
        event.type !== 'collection' ||
        event.session !== offlineSession ||
        event.kind !== key.kind ||
        String(event.collectionId) !== String(key.collectionId)
      )
        return;
      const revision = ++snapshotRevision.current;
      (async () => {
        const snapshot = await readCollection(offlineSession, key);
        if (!snapshot) return;
        const raw = isFavorites
          ? overlayFavorites(
              snapshot.tracks,
              await getRatingOverlay(offlineSession),
            )
          : snapshot.tracks;
        if (
          !active ||
          revision !== snapshotRevision.current ||
          !isOfflineSessionCurrent(offlineSession)
        )
          return;
        setTracks(
          raw
            .map((t) => normalizeTrack(t, { serverUrl: SERVER_URL }))
            .filter(Boolean),
        );
        setHasCompleteSnapshot(true);
        setIsLoading(false);
      })().catch(() => {});
    });
    return () => {
      active = false;
      snapshotRevision.current += 1;
      unsubscribe();
    };
  }, [offlineSession, playlistId, isFavorites, isCustomOrReadOnly]);

  useEffect(() => {
    if (!offlineSession || isFavorites || isCustomOrReadOnly) return;
    isCollectionSaved(offlineSession, collectionKey)
      .then(setSavedCollection)
      .catch(() => {});
  }, [offlineSession, playlistId, isFavorites, isCustomOrReadOnly]);
  const toggleCollection = async () => {
    if (!offlineSession) return;
    if (savedCollection)
      await removeOfflineCollection(offlineSession, collectionKey);
    else
      await saveOfflineCollection(offlineSession, collectionKey, {
        title: playlistName,
        tracks,
      });
    if (isOfflineSessionCurrent(offlineSession))
      setSavedCollection(!savedCollection);
  };
  const saveOffline = useCallback(
    async (track) => {
      if (!offlineSession || savingId !== null) return;
      setSavingId(String(getTrackId(track)));
      try {
        if (await saveFavoriteOffline(offlineSession, track)) return;
        if (isOfflineSessionCurrent(offlineSession))
          Alert.alert(translate('trackDownloadFailed'));
      } catch {
        if (isOfflineSessionCurrent(offlineSession))
          Alert.alert(translate('trackDownloadFailed'));
      } finally {
        if (isOfflineSessionCurrent(offlineSession)) setSavingId(null);
      }
    },
    [offlineSession, savingId, translate],
  );

  useEffect(() => {
    const controller = new AbortController();
    setHasCompleteSnapshot(false);
    setIsImported(false);
    lastImport.current = [];
    if (!hasInitialTracks) {
      fetchPlaylist(controller.signal);
    }
    return () => controller.abort();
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
          signal: controller.signal,
          retry: 0,
        });
        if (!response.ok) return;
        const data = await response.json();
        if (controller.signal.aborted || !Array.isArray(data.tracks)) return;
        const refreshed = data.tracks
          .map((track) => normalizeTrack(track, { serverUrl: SERVER_URL }))
          .filter(Boolean);
        const known = new Set(
          lastImport.current.map((track) => track.playlist_entry_id),
        );
        const added = refreshed.filter(
          (track) => !known.has(track.playlist_entry_id),
        );
        lastImport.current = refreshed;
        setTracks(refreshed);
        if (added.length)
          DeviceEventEmitter.emit('PUUK_PLAYLIST_POSITIONS_READY', {
            refreshed,
            added,
          });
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

  const fetchPlaylist = async (signal) => {
    const revision = snapshotRevision.current;
    setIsLoading(true);
    try {
      if (isFavorites) {
        const canUpdate = () =>
          !signal.aborted &&
          revision === snapshotRevision.current &&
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
        if (saved) {
          const projected = overlayFavorites(
            saved.tracks,
            await getRatingOverlay(offlineSession),
          );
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
        showTracks(projected);
      } else {
        const saved = offlineSession
          ? await readCollection(offlineSession, collectionKey).catch(
              () => null,
            )
          : null;
        if (
          saved &&
          !signal.aborted &&
          isOfflineSessionCurrent(offlineSession)
        ) {
          setTracks(
            saved.tracks
              .map((t) => normalizeTrack(t, { serverUrl: SERVER_URL }))
              .filter(Boolean),
          );
          setHasCompleteSnapshot(true);
          setIsLoading(false);
        }
        const response = await (offlineSession
          ? authFetch(`/api/playlists/${playlistId}`, { signal })
          : authFetch(`/api/playlists/${playlistId}`));
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (signal.aborted) return;
        if (!Array.isArray(data?.tracks))
          throw new Error('Invalid playlist response');
        const raw = data.tracks;
        setHasCompleteSnapshot(true);
        if (
          offlineSession &&
          (await isCollectionSaved(offlineSession, collectionKey))
        )
          await saveOfflineCollection(
            offlineSession,
            collectionKey,
            {
              title: playlistName,
              tracks: raw,
            },
            {
              requireSaved: true,
              replaceSnapshot: true,
              expectedUpdatedAt: saved?.updatedAt ?? null,
            },
          );
        if (
          signal.aborted ||
          revision !== snapshotRevision.current ||
          (offlineSession && !isOfflineSessionCurrent(offlineSession))
        )
          return;
        const nextTracks = raw
          .map((t) => normalizeTrack(t, { serverUrl: SERVER_URL }))
          .filter(Boolean);
        if (data.playlist?.is_imported) {
          lastImport.current = nextTracks;
          setIsImported(true);
        }
        setTracks(nextTracks);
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
                    await saveRatingWithFeedback(
                      offlineSession,
                      trackOrId,
                      'neutral',
                    );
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
                  prev.filter((t) =>
                    entryId == null
                      ? !areTrackIdsEqual(t, trackId)
                      : t.playlist_entry_id !== entryId,
                  ),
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

  const handlePlayAll = useCallback(() => {
    if (tracks.length > 0 && typeof onPlayTrackList === 'function') {
      onPlayTrackList(tracks, 0);
    }
  }, [tracks, onPlayTrackList]);

  const handleShufflePlay = useCallback(() => {
    if (tracks.length > 0 && typeof onPlayTrackList === 'function') {
      onPlayTrackList(shuffleList(tracks), 0);
    }
  }, [tracks, onPlayTrackList]);

  const saveTrack = offlineSession && isFavorites ? saveOffline : undefined;
  const removeTrack = isCustomOrReadOnly ? undefined : handleRemoveTrack;
  const readyIds = progress?.readyIds;
  const renderTrack = useCallback(
    ({ item, index }) => {
      const trackId = String(getTrackId(item));
      return (
        <PlaylistTrackRow
          track={item}
          index={index}
          isFavorites={isFavorites}
          isCurrent={areTrackIdsEqual(item, currentTrack)}
          isPlaying={Boolean(isPlaying)}
          isSaved={readyIds?.has(trackId) ?? false}
          isSaving={savingId === trackId}
          downloadsDisabled={savingId !== null}
          onPlay={playAtIndex}
          onSave={saveTrack}
          onAddToPlaylist={onAddToPlaylist}
          onEditTrack={onEditTrack}
          onRemove={removeTrack}
        />
      );
    },
    [
      isFavorites,
      currentTrack,
      isPlaying,
      readyIds,
      savingId,
      playAtIndex,
      saveTrack,
      onAddToPlaylist,
      onEditTrack,
      removeTrack,
    ],
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel={translate('back')}
        >
          <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {playlistName}
        </Text>
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      ) : (
        <FlatList
          data={tracks}
          keyExtractor={trackKey}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            <View style={styles.playlistHeader}>
              {customCoverArt || (hasInitialTracks && tracks[0]?.coverArt) ? (
                <CoverImage
                  source={customCoverArt || tracks[0]?.coverArt}
                  style={styles.coverImage}
                />
              ) : (
                <View
                  style={[
                    styles.coverImage,
                    styles.coverPlaceholder,
                    isFavorites && styles.favoritesCoverPlaceholder,
                  ]}
                >
                  <Ionicons
                    name={isFavorites ? 'heart' : 'list'}
                    size={54}
                    color={isFavorites ? colors.accent : colors.textTertiary}
                  />
                </View>
              )}
              <Text style={styles.playlistTitleText}>{playlistName}</Text>
              <Text style={styles.playlistSubtitleText}>
                {customSubtitle ? `${customSubtitle} • ` : ''}
                {translate('trackCount', { count: tracks.length })}
              </Text>

              {tracks.length > 0 && (
                <View style={styles.actionRow}>
                  <TouchableOpacity
                    style={styles.primaryActionButton}
                    activeOpacity={0.8}
                    onPress={handlePlayAll}
                    accessibilityRole="button"
                    accessibilityLabel={translate('listen')}
                    testID="playlist-play-button"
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
                      onPress={handleShufflePlay}
                      accessibilityRole="button"
                      accessibilityLabel={translate('shuffle')}
                      testID="playlist-shuffle-button"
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

              {offlineSession &&
                !isFavorites &&
                !isCustomOrReadOnly &&
                hasCompleteSnapshot && (
                  <TouchableOpacity
                    style={styles.downloadPill}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    onPress={toggleCollection}
                  >
                    <Ionicons
                      name={
                        savedCollection
                          ? 'checkmark-circle-outline'
                          : 'arrow-down-circle-outline'
                      }
                      size={18}
                      color={
                        savedCollection ? colors.accent : colors.textSecondary
                      }
                    />
                    <Text
                      style={[
                        styles.downloadPillText,
                        savedCollection && styles.downloadPillTextSaved,
                      ]}
                    >
                      {savedCollection
                        ? translate('removeDownload')
                        : translate('downloadPlaylist')}
                    </Text>
                  </TouchableOpacity>
                )}
              {progress && (
                <Text style={styles.progressText}>
                  {translate('downloadProgress', {
                    ready: progress.ready,
                    total: progress.total,
                  })}
                </Text>
              )}
            </View>
          }
          renderItem={renderTrack}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <View style={styles.emptyIconCircle}>
                <Ionicons
                  name={isFavorites ? 'heart-outline' : 'musical-notes-outline'}
                  size={30}
                  color={colors.textTertiary}
                />
              </View>
              <Text style={styles.emptyStateText}>
                {isFavorites
                  ? translate('noFavorites')
                  : translate('emptyPlaylist')}
              </Text>
            </View>
          }
          ListFooterComponent={<View style={styles.footerSpacer} />}
        />
      )}
    </SafeAreaView>
  );
}
