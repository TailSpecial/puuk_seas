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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import TrackRowMenu from '../../shared/components/TrackRowMenu';
import CoverImage from '../../shared/media/CoverImage';
import { subscribeArtistCreditsUpdated } from '../../shared/domain/artistCreditEvents';
import { authFetch, SERVER_URL } from '../../shared/api/api';
import {
  areTrackIdsEqual,
  getTrackId,
  normalizeTrack,
} from '../../shared/domain/trackAdapter';
import {
  normalizeAlbum,
  getSelectableArtists,
} from '../../shared/domain/artistCredits';
import ArtistSelector from '../../shared/components/ArtistSelector';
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
      alignItems: 'center',
      paddingTop: spacing.xl,
      paddingBottom: spacing.lg,
      paddingHorizontal: spacing.gutter,
    },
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
    albumMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      flexWrap: 'wrap',
      marginTop: spacing.xs,
    },
    albumArtistControl: {
      alignSelf: 'center',
      justifyContent: 'center',
      alignItems: 'center',
    },
    albumArtistText: {
      ...typography.subhead,
      fontWeight: '600',
      color: colors.accent,
      textAlign: 'center',
    },
    albumMetaText: {
      ...typography.subhead,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    albumMetaBlock: {
      marginTop: spacing.xs,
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
      color: colors.textTertiary,
      width: 28,
      marginRight: spacing.xs,
    },
    trackNumberCurrent: {
      color: colors.accent,
      fontWeight: '600',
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
    ellipsisButton: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: -spacing.xs,
    },
    footerSpacer: {
      height: 120,
    },
  });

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

  useEffect(
    () => () => {
      requestRef.current += 1;
    },
    [albumId, session],
  );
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
        await saveOfflineCollection(
          session,
          key,
          {
            title: data.album?.title || albumTitle,
            tracks: rawTracks,
          },
          {
            requireSaved: true,
            replaceSnapshot: true,
            expectedUpdatedAt: snapshot?.updatedAt ?? null,
          },
        );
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
    if (!session) return;
    isCollectionSaved(session, key)
      .then(setSaved)
      .catch(() => {});
  }, [session, albumId]);
  const toggleCollection = async () => {
    if (!session) return;
    if (saved) await removeOfflineCollection(session, key);
    else
      await saveOfflineCollection(session, key, {
        title: album?.title || albumTitle,
        tracks,
      });
    if (isOfflineSessionCurrent(session)) setSaved(!saved);
  };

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

  const resolvedTitle = musicLabel(album?.title || albumTitle, translate);
  const resolvedCover = album?.coverArt || coverArt;
  const renderTrack = ({ item, index }) => {
    const isCurrent = areTrackIdsEqual(item, currentTrack);
    const title = musicLabel(item.title, translate);
    return (
      <TrackRowMenu
        track={item}
        previewArtwork={resolvedCover || item.coverArt}
        previewAlbumTitle={resolvedTitle}
        style={[styles.trackRow, isCurrent && styles.trackRowCurrent]}
        activeOpacity={0.6}
        onPress={() => onPlayTrackList(tracks, index)}
      >
        <Text
          style={[styles.trackNumber, isCurrent && styles.trackNumberCurrent]}
        >
          {item.track_number
            ? String(item.track_number).split('/')[0]
            : index + 1}
        </Text>
        <View style={styles.trackInfo}>
          <Text
            style={[styles.trackTitle, isCurrent && styles.trackTitleCurrent]}
            numberOfLines={1}
          >
            {title}
          </Text>
          <Text style={styles.trackArtist} numberOfLines={1}>
            {musicLabel(item.artist, translate)}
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
        <TouchableOpacity
          style={styles.ellipsisButton}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          onPress={() => onPressEllipsis && onPressEllipsis(item)}
          accessibilityRole="button"
          accessibilityLabel={translate('actionsForTrack', { title })}
        >
          <Ionicons
            name="ellipsis-horizontal"
            size={20}
            color={colors.textSecondary}
          />
        </TouchableOpacity>
      </TrackRowMenu>
    );
  };

  const albumArtist = album?.artists?.length
    ? album.artists.map((artist) => artist.name).join(', ')
    : album?.album_artist || album?.artist;
  const selectableArtists = getSelectableArtists(album);
  const metaParts = [];
  if (albumArtist) metaParts.push(musicLabel(albumArtist, translate));
  if (album?.year) metaParts.push(String(album.year));
  if (album?.track_count)
    metaParts.push(translate('trackCount', { count: album.track_count }));

  const secondaryMetaParts = [];
  if (album?.year) secondaryMetaParts.push(String(album.year));
  if (album?.track_count)
    secondaryMetaParts.push(
      translate('trackCount', { count: album.track_count }),
    );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.headerButton}
          accessibilityRole="button"
          accessibilityLabel={translate('back')}
        >
          <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {resolvedTitle}
        </Text>
        <TouchableOpacity
          onPress={() => navigation.navigate('AlbumEdit', { albumId, album })}
          style={styles.headerButton}
          accessibilityRole="button"
          accessibilityLabel={translate('editAlbum')}
        >
          <Ionicons
            name="create-outline"
            size={22}
            color={colors.textPrimary}
          />
        </TouchableOpacity>
        {SHARE_LINKS_ENABLED && album && !isLoading && !loadFailed && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={translate('shareAlbum')}
            onPress={() => presentShareEntity(album, 'album')}
            style={styles.headerButton}
          >
            <Ionicons
              name="share-outline"
              size={22}
              color={colors.textPrimary}
            />
          </TouchableOpacity>
        )}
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
              <CoverImage source={resolvedCover} style={styles.coverImage} />
              <Text style={styles.albumTitleText}>{resolvedTitle}</Text>
              {selectableArtists.length > 0 && albumArtist ? (
                <View style={styles.albumMetaRow}>
                  <ArtistSelector
                    entity={album}
                    identity={albumId}
                    display={albumArtist}
                    onSelect={(artistId) =>
                      navigation.navigate('ArtistDetail', { artistId })
                    }
                    controlStyle={styles.albumArtistControl}
                    textStyle={styles.albumArtistText}
                  />
                  {secondaryMetaParts.map((part, idx) => (
                    <React.Fragment key={`${idx}-${part}`}>
                      <Text style={styles.albumMetaText}> · </Text>
                      <Text style={styles.albumMetaText}>{part}</Text>
                    </React.Fragment>
                  ))}
                </View>
              ) : (
                metaParts.length > 0 && (
                  <Text style={[styles.albumMetaText, styles.albumMetaBlock]}>
                    {metaParts.join(' · ')}
                  </Text>
                )
              )}

              {tracks.length > 0 && (
                <View style={styles.actionRow}>
                  <TouchableOpacity
                    style={styles.primaryActionButton}
                    activeOpacity={0.8}
                    onPress={handlePlayAll}
                    accessibilityRole="button"
                    accessibilityLabel={translate('listen')}
                    testID="album-play-button"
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
                      testID="album-shuffle-button"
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

              {session && (
                <TouchableOpacity
                  style={styles.downloadPill}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  onPress={toggleCollection}
                >
                  <Ionicons
                    name={
                      saved
                        ? 'checkmark-circle-outline'
                        : 'arrow-down-circle-outline'
                    }
                    size={18}
                    color={saved ? colors.accent : colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.downloadPillText,
                      saved && styles.downloadPillTextSaved,
                    ]}
                  >
                    {saved
                      ? translate('removeDownload')
                      : translate('downloadAlbum')}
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
