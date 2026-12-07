import { musicLabel } from '../../shared/localization/musicLabel';
import { useTranslation } from '../../shared/localization/useLanguage';
import {
  getOfflineSession,
  isOfflineSessionCurrent,
  readCollection,
  subscribeOfflineIndex,
} from '../../offline';
import {
  saveOfflineCollection,
  removeOfflineCollection,
  isCollectionSaved,
} from '../../offline/collections';
import {
  SHARE_LINKS_ENABLED,
  presentShareEntity,
} from '../../utils/shareLinks';
import React, { useState, useCallback, useEffect, useRef } from 'react';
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
import { useFocusEffect } from '@react-navigation/native';
import TrackCard from '../../shared/components/TrackCard';
import CoverImage from '../../shared/media/CoverImage';
import useTrackCoverColors from '../../shared/media/useTrackCoverColors';
import CollectionActions from '../../shared/components/CollectionActions';
import CollectionCoverGradient from '../../shared/components/CollectionCoverGradient';
import CollectionOptions from '../../shared/components/CollectionOptions';
import SaveCollectionButton from '../../shared/components/SaveCollectionButton';
import { subscribeArtistCreditsUpdated } from '../../shared/domain/artistCreditEvents';
import { authFetch, SERVER_URL } from '../../shared/api/api';
import {
  getTrackId,
  normalizeTrack,
} from '../../shared/domain/trackAdapter';
import {
  normalizeAlbum,
  getSelectableArtists,
} from '../../shared/domain/artistCredits';
import ArtistSelector from '../../shared/components/ArtistSelector';
import useCollectionProgress from '../downloads/useCollectionProgress';
import { useTheme, useThemedStyles } from '../../shared/theme';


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
      ...typography.headline,
      color: colors.textPrimary,
      flex: 1,
      marginHorizontal: spacing.xxs,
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
    stateTitle: {
      ...typography.headline,
      color: colors.textPrimary,
      textAlign: 'center',
    },
    stateText: {
      ...typography.subhead,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    retryButton: {
      marginTop: spacing.xs,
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
      color: colors.accent,
      fontWeight: '600',
    },
    listContent: {
      paddingBottom: spacing.lg,
    },
    albumHeader: {
      gap: spacing.md,
      paddingHorizontal: spacing.sm,
      paddingTop: spacing.lg,
      paddingBottom: spacing.sm,
      marginBottom: spacing.xxs,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    albumOverview: { alignItems: 'center' },
    track: { paddingRight: spacing.sm },
    coverImage: {
      width: 216,
      height: 216,
      borderRadius: radii.artworkLarge,
      backgroundColor: colors.surfaceRaised,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      marginBottom: spacing.lg,
    },
    albumTitleText: {
      ...typography.title1,
      color: colors.textPrimary,
      textAlign: 'center',
    },
    albumArtistControl: {
      alignSelf: 'center',
      justifyContent: 'center',
      alignItems: 'center',
    },
    artistText: {
      ...typography.subhead,
      fontWeight: '600',
      color: colors.accent,
      textAlign: 'center',
    },
    albumMetaText: {
      ...typography.subhead,
      color: colors.textSecondary,
      marginTop: spacing.xxs,
      textAlign: 'center',
    },
    footerSpacer: {
      height: 120,
    },
  });

function formatReleaseDate(value) {
  const date = String(value ?? '').trim();
  const full = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/.exec(date);
  if (full) return `${full[3]}.${full[2]}.${full[1]}`;
  const month = /^(\d{4})-(\d{2})$/.exec(date);
  return month ? `${month[2]}.${month[1]}` : date;
}

export default function AlbumScreen({
  route,
  navigation,
  onPlayTrackList,
  onPressEllipsis,
  currentTrack = null,
  isPlaying = false,
}) {
  const translate = useTranslation();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { albumId, albumTitle, coverArt } = route.params;
  const session = getOfflineSession();
  const key = { kind: 'album', collectionId: albumId };
  const [saved, setSaved] = useState(false);
  const [album, setAlbum] = useState(null);
  const [tracks, setTracks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const progress = useCollectionProgress(session, key, tracks, saved);
  const [downloadRequest, setDownloadRequest] = useState(null);
  const pendingDownload = useRef(null);

  const requestRef = useRef(0);
  const snapshotRevision = useRef(0);
  useEffect(() => {
    if (!session) return;
    let active = true;
    const unsubscribe = subscribeOfflineIndex((event) => {
      if (
        event.type !== 'collection' ||
        event.session !== session ||
        event.kind !== 'album' ||
        String(event.collectionId) !== String(albumId)
      )
        return;
      const revision = ++snapshotRevision.current;
      readCollection(session, { kind: 'album', collectionId: albumId })
        .then((snapshot) => {
          if (
            !snapshot ||
            !active ||
            revision !== snapshotRevision.current ||
            !isOfflineSessionCurrent(session)
          )
            return;
          setTracks(
            snapshot.tracks
              .map((t) => normalizeTrack(t, { serverUrl: SERVER_URL }))
              .filter(Boolean),
          );
          setLoadFailed(false);
          setIsLoading(false);
        })
        .catch(() => {});
    });
    return () => {
      active = false;
      snapshotRevision.current += 1;
      unsubscribe();
    };
  }, [session, albumId]);

  useEffect(() => () => { requestRef.current += 1; }, [albumId, session]);
  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener('PUUK_ALBUM_UPDATED', (update) => {
      if (String(update.previousAlbumId) !== String(albumId) || !Array.isArray(update.tracks)) return;
      if (session && !isOfflineSessionCurrent(session)) return;
      ++requestRef.current;
      ++snapshotRevision.current;
      setAlbum(normalizeAlbum(update.album));
      setTracks(update.tracks.map((track) => normalizeTrack(track, { serverUrl: SERVER_URL })).filter(Boolean));
      setLoadFailed(false);
      setIsLoading(false);
    });
    return () => subscription.remove();
  }, [albumId, session]);
  const fetchAlbum = useCallback(async () => {
    const request = ++requestRef.current;
    const revision = snapshotRevision.current;
    const current = () =>
      revision === snapshotRevision.current &&
      request === requestRef.current &&
      (!session || isOfflineSessionCurrent(session));
    setIsLoading(true);
    setLoadFailed(false);
    try {
      let snapshot = null;
      if (session) {
        snapshot = await readCollection(session, key);
        if (!current()) return;
        if (snapshot) {
          setTracks(
            snapshot.tracks
              .map((t) => normalizeTrack(t, { serverUrl: SERVER_URL }))
              .filter(Boolean),
          );
          setIsLoading(false);
        }
      }
      const response = await authFetch(`/api/albums/${albumId}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (!Array.isArray(data.tracks))
        throw new Error('Invalid album response');
      if (!current()) return;
      setAlbum(normalizeAlbum(data.album));
      const rawTracks = data.tracks;
      if (session && (await isCollectionSaved(session, key)))
        await saveOfflineCollection(session, key, {
          title: data.album?.title || albumTitle,
          tracks: rawTracks,
        }, { requireSaved: true, replaceSnapshot: true, expectedUpdatedAt: snapshot?.updatedAt ?? null, guard: current });
      if (!current()) return;
      const normalizedTracks = rawTracks
        .map((t) => normalizeTrack(t, { serverUrl: SERVER_URL }))
        .filter(Boolean);
      setTracks(normalizedTracks);
    } catch (error) {
      if (!current()) return;
      console.error('Fetch album detail error:', error);
      if ((!session || !(await readCollection(session, key))) && current())
        setLoadFailed(true);
    } finally {
      if (current()) setIsLoading(false);
    }
  }, [albumId, session, albumTitle]);

  // Загрузка при открытии и обновление при возврате из редактора альбома.
  useFocusEffect(
    useCallback(() => {
      fetchAlbum();
      return () => {
        requestRef.current += 1;
      };
    }, [fetchAlbum]),
  );

  useEffect(
    () => subscribeArtistCreditsUpdated(() => fetchAlbum()),
    [fetchAlbum],
  );

  useEffect(() => {
    setSaved(false);
    if (!session) return;
    let active = true;
    isCollectionSaved(session, key)
      .then((selected) => {
        if (active && isOfflineSessionCurrent(session)) setSaved(selected);
      })
      .catch(() => {});
    return () => {
      active = false;
      if (pendingDownload.current?.session === session && pendingDownload.current.albumId === albumId)
        pendingDownload.current = null;
    };
  }, [session, albumId]);
  const sameDownloadTarget = (request) =>
    Boolean(request && request.session === session && request.albumId === albumId);
  const downloadPending = sameDownloadTarget(downloadRequest);
  const downloadReady = tracks.length > 0 && Boolean(
    progress && tracks.every((track) => progress.readyIds.has(String(getTrackId(track)))),
  );
  const downloadDisabled = !session || tracks.length === 0 || downloadReady || downloadPending;
  const resolvedTitle = musicLabel(album?.title || albumTitle, translate) || translate('unknownAlbum');
  const updateDownload = async (remove = false) => {
    if (sameDownloadTarget(pendingDownload.current) ||
        (remove ? !session || !saved : downloadDisabled)) return;
    const request = { session, albumId };
    pendingDownload.current = request;
    setDownloadRequest(request);
    const current = () => isOfflineSessionCurrent(session) && pendingDownload.current === request;
    const showError = () => Alert.alert(translate(remove ? 'removeDownloadFailed' : 'albumDownloadFailed'));
    try {
      const ok = remove
        ? await removeOfflineCollection(session, key)
        : await saveOfflineCollection(session, key, { title: resolvedTitle, tracks }, { includeExcluded: true });
      if (!current()) return;
      if (ok) setSaved(!remove);
      else showError();
    } catch {
      if (current()) showError();
    } finally {
      if (pendingDownload.current === request) {
        pendingDownload.current = null;
        setDownloadRequest(null);
      }
    }
  };
  const artwork = album?.coverArt || coverArt;
  const coverTrack = album?.cover_id != null
    ? tracks.find((track) => String(getTrackId(track)) === String(album.cover_id))
    : artwork ? tracks.find((track) => track.coverArt === artwork) : tracks[0];
  const resolvedCover = artwork || coverTrack?.coverArt;
  const [coverColor] = useTrackCoverColors(coverTrack, null, !isLoading && !loadFailed);
  const renderTrack = ({ item, index }) => (
    <TrackCard track={item} number={!album?.has_custom_order && item.track_number ? String(item.track_number).split('/')[0] : index + 1}
      style={styles.track}
      menuProps={{ previewArtwork: resolvedCover || item.coverArt, previewAlbumTitle: resolvedTitle }}
      onPress={() => onPlayTrackList(tracks, index)} onPressEllipsis={onPressEllipsis} />
  );

  const albumArtist = album?.artists?.length
    ? album.artists.map((artist) => artist.name).join(', ')
    : album?.album_artist || album?.artist;
  const selectableArtists = getSelectableArtists(album);
  const showShare = SHARE_LINKS_ENABLED && album && !isLoading && !loadFailed;
  const albumOptions = [
    { id: 'edit', label: 'editAlbum', image: 'pencil' },
    ...(showShare ? [{ id: 'share', label: 'shareAlbum', image: 'square.and.arrow.up' }] : []),
    ...(session && saved && !downloadPending ? [{
      id: 'remove_download', label: 'removeDownload', image: 'arrow.down.circle', attributes: { destructive: true },
    }] : []),
  ];
  const selectAlbumOption = (action) => {
    if (action === 'edit') navigation.navigate('AlbumEdit', { albumId, album });
    if (action === 'share' && showShare) presentShareEntity(album, 'album');
    if (action === 'remove_download') void updateDownload(true);
  };

  const trackCount = translate('trackCount', { count: album?.track_count ?? tracks.length });
  const releaseDate = formatReleaseDate(album?.year);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <CollectionCoverGradient color={coverColor} testID="album-cover-gradient" />
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.headerButton}
          accessibilityRole="button"
          accessibilityLabel={translate('back')}
        >
          <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
        </TouchableOpacity>
        {(isLoading || loadFailed) && (
          <Text style={styles.headerTitle} numberOfLines={1}>{resolvedTitle}</Text>
        )}
        <CollectionOptions title={resolvedTitle} actions={albumOptions} onSelect={selectAlbumOption} />
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      ) : loadFailed ? (
        <View style={styles.center}>
          <View style={styles.stateIconCircle}>
            <Ionicons
              name="alert-circle-outline"
              size={32}
              color={colors.danger}
            />
          </View>
          <Text style={styles.stateTitle}>{translate('albumLoadFailed')}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={fetchAlbum}
            accessibilityRole="button"
            accessibilityLabel={translate('retry')}
          >
            <Text style={styles.retryText}>{translate('retry')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={tracks}
          keyExtractor={(item, index) =>
            `${getTrackId(item) ?? index}-${index}`
          }
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            <View style={styles.albumHeader}>
              <View style={styles.albumOverview}>
                <CoverImage source={resolvedCover} version={coverTrack?.cover_version} style={styles.coverImage} />
                <Text accessibilityRole="header" style={styles.albumTitleText}>{resolvedTitle}</Text>
                {albumArtist && (selectableArtists.length > 0 ? (
                  <ArtistSelector
                    entity={album}
                    identity={albumId}
                    display={albumArtist}
                    onSelect={(artistId) => navigation.navigate('ArtistDetail', { artistId })}
                    controlStyle={styles.albumArtistControl}
                    textStyle={styles.artistText}
                  />
                ) : <Text style={styles.artistText}>{musicLabel(albumArtist, translate)}</Text>)}
                <Text style={styles.albumMetaText}>
                  {releaseDate ? `${releaseDate} · ${trackCount}` : trackCount}
                </Text>
              </View>
              <CollectionActions
                trackCount={tracks.length}
                onPlay={() => onPlayTrackList(tracks, 0)}
                onShuffle={() => onPlayTrackList(tracks, 0, { shuffle: true })}
                onDownload={() => updateDownload()}
                downloadLabel="downloadAlbum"
                downloadedLabel="albumDownloaded"
                downloadReady={downloadReady}
                downloadPending={downloadPending}
                downloadDisabled={downloadDisabled}
                progress={progress}
                libraryAction={typeof album?.is_saved === 'boolean' && (
                  <SaveCollectionButton key={String(albumId)} kind="albums" collectionId={albumId} saved={album.is_saved} allowRemoval />
                )}
              />
            </View>
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <View style={styles.stateIconCircle}>
                <Ionicons
                  name="musical-notes-outline"
                  size={30}
                  color={colors.textTertiary}
                />
              </View>
              <Text style={styles.stateText}>{translate('albumEmpty')}</Text>
            </View>
          }
          renderItem={renderTrack}
          ListFooterComponent={<View style={styles.footerSpacer} />}
        />
      )}
    </SafeAreaView>
  );
}
