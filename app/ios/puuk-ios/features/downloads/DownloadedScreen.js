import { useCollectionCover } from '../../shared/media/collectionCover';
import React, { useContext, useMemo, useState } from 'react';
import {
  Alert,
  SectionList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import TrackCard, { TrackCardContext } from '../../shared/components/TrackCard';
import EntityPreviewMenu from '../../shared/components/EntityPreviewMenu';
import CoverImage from '../../shared/media/CoverImage';
import { getOfflineCoverUri } from '../../offline/artwork';
import { removeOfflineCollection } from '../../offline/collections';
import { isOfflineSessionCurrent, removeDownloadedTrack } from '../../offline';
import { musicLabel } from '../../shared/localization/musicLabel';
import { useLanguage, useTranslation } from '../../shared/localization/useLanguage';
import { GlassSurface, useTheme, useThemedStyles } from '../../shared/theme';
import useDownloaded from './useDownloaded';

const createStyles = ({ colors, radii, spacing, typography }) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      paddingHorizontal: spacing.gutter,
      paddingTop: spacing.xs,
      paddingBottom: 140,
    },
    back: {
      minHeight: 44,
      minWidth: 44,
      justifyContent: 'center',
      alignItems: 'flex-start',
      alignSelf: 'flex-start',
      marginLeft: -spacing.xs,
      paddingLeft: spacing.xs,
    },
    overview: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.xxs,
      marginBottom: spacing.md,
    },
    cover: {
      width: 82,
      height: 82,
      borderRadius: radii.sm,
      borderCurve: 'continuous',
      backgroundColor: colors.surface,
    },
    heading: {
      ...typography.title1,
      flex: 1,
      color: colors.textPrimary,
    },
    summaryCard: {
      backgroundColor: colors.surface,
      borderRadius: radii.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      padding: spacing.md,
      marginBottom: spacing.md,
      gap: spacing.xs,
    },
    stateCard: {
      backgroundColor: colors.surface,
      borderRadius: radii.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      paddingVertical: spacing.xl,
      paddingHorizontal: spacing.lg,
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.xs,
    },
    stateIconCircle: {
      width: 64,
      height: 64,
      borderRadius: radii.full,
      backgroundColor: colors.surfaceRaised,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      alignItems: 'center',
      justifyContent: 'center',
    },
    settingsGlass: {
      marginTop: spacing.xs,
      alignSelf: 'flex-start',
    },
    settingsButton: {
      minHeight: 44,
      paddingHorizontal: spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
    },
    card: {
      backgroundColor: colors.surface,
      paddingHorizontal: spacing.md,
      borderLeftWidth: StyleSheet.hairlineWidth,
      borderRightWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
    },
    cardHeader: {
      borderTopLeftRadius: radii.md,
      borderTopRightRadius: radii.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      paddingTop: spacing.md,
      paddingBottom: spacing.xs,
      marginTop: spacing.md,
    },
    cardFooter: {
      borderBottomLeftRadius: radii.md,
      borderBottomRightRadius: radii.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      paddingBottom: spacing.sm,
    },
    control: {
      minHeight: 44,
      justifyContent: 'center',
    },
    track: {
      minHeight: 56,
      justifyContent: 'center',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.hairline,
      paddingVertical: spacing.xs,
    },
    sectionTitle: {
      ...typography.title3,
      color: colors.textPrimary,
      flexShrink: 1,
    },
    title: {
      ...typography.headline,
      color: colors.textPrimary,
      flexShrink: 1,
    },
    titlePending: {
      color: colors.textSecondary,
    },
    note: {
      ...typography.subhead,
      color: colors.textSecondary,
      marginVertical: 2,
    },
    stateNote: {
      ...typography.subhead,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    statusPending: {
      color: colors.textTertiary,
    },
    statusFailed: {
      color: colors.danger,
    },
    warning: {
      ...typography.subhead,
      color: colors.warning,
      marginVertical: spacing.xxs,
    },
    action: {
      ...typography.callout,
      color: colors.accent,
      fontWeight: '600',
    },
    removeAction: {
      ...typography.callout,
      color: colors.danger,
      fontWeight: '600',
    },
  });

export const formatBytes = (bytes, ru = false) => {
  const amount = ((bytes || 0) / 1024 ** 3).toFixed(2);
  if (!ru) return `${amount} GiB`;
  const grouped = amount.replace(/\B(?=(\d{3})+\.)/g, '\u00a0');
  return `${grouped.replace('.', ',')} ГиБ`;
};
export function reasonText(reason, ru) {
  const messages = {
    queued: ['Queued', 'В очереди'],
    transferring: ['Downloading', 'Загрузка'],
    verifying: ['Verifying', 'Проверка'],
    failed: ['Download failed', 'Ошибка загрузки'],
    cancelled: ['Download cancelled', 'Загрузка отменена'],
    ready: ['Ready', 'Готово'],
    space: ['Waiting for space', 'Ожидание свободного места'],
    network: ['Waiting for network', 'Ожидание сети'],
    retry: ['Waiting to retry', 'Ожидание повторной попытки'],
    unsupported: [
      'Downloads are not supported in this build',
      'Загрузки не поддерживаются в этой сборке',
    ],
    unavailable: ['Currently unavailable', 'Сейчас недоступно'],
    'insufficient-candidates': [
      'Not enough recommendations',
      'Недостаточно рекомендаций',
    ],
  };
  return messages[reason]?.[ru ? 1 : 0] || '';
}
export default function DownloadedScreen({
  navigation,
  onPlayTrackList,
  isCovered = false,
}) {
  const player = useContext(TrackCardContext);
  const favoritesCover = useCollectionCover('favorites');
  const downloadsCover = useCollectionCover('downloads');
  const focused = useIsFocused();
  const data = useDownloaded(focused && !isCovered);
  const [busy, setBusy] = useState(null);
  const ru = useLanguage() === 'ru';
  const translate = useTranslation();
  const { colors } = useTheme();
  const s = useThemedStyles(createStyles);
  const text = (en, russian) => (ru ? russian : en);
  const remove = async (item) => {
    setBusy(item.key.collectionId);
    try {
      const ok = await removeOfflineCollection(data.session, item.key);
      if (!ok && isOfflineSessionCurrent(data.session)) throw new Error();
    } catch (_) {
      Alert.alert(
        text('Could not remove download', 'Не удалось удалить загрузку'),
      );
    } finally {
      setBusy(null);
    }
  };
  const sections = useMemo(
    () =>
      (data?.collections || []).map((collection) => {
        const ready = [];
        const readyIndexes = collection.tracks.map((track, index) => {
          if (collection.progress.tracks[index]?.state !== 'ready') return -1;
          ready.push(track);
          return ready.length - 1;
        });
        return {
          key: `${collection.key.kind}:${collection.key.collectionId}`,
          collection,
          data: collection.tracks,
          ready,
          readyIndexes,
        };
      }),
    [data?.collections],
  );

  const collectionTitle = (item) =>
    item.key.kind === 'favorites'
      ? text('Favorites', 'Избранное')
      : item.title || text('Untitled', 'Без названия');
  const header = (
    <>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={text('Back', 'Назад')}
        onPress={() => navigation.goBack()}
        style={s.back}
      >
        <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
      </TouchableOpacity>
      <View style={s.overview}>
        <CoverImage source={downloadsCover} style={s.cover} accessible={false} />
        <Text accessibilityRole="header" style={s.heading}>
          {text('Downloaded', 'Скачанное')}
        </Text>
      </View>
      {!data ? (
        <View style={s.stateCard}>
          <View style={s.stateIconCircle}>
            <Ionicons
              name="cloud-offline-outline"
              size={28}
              color={colors.textTertiary}
            />
          </View>
          <Text style={s.stateNote}>
            {text(
              'Offline library is unavailable. Sign in to access downloads.',
              'Офлайн-библиотека недоступна. Войдите, чтобы открыть загрузки.',
            )}
          </Text>
        </View>
      ) : (
        <>
          <View style={s.summaryCard}>
            {data.downloadStatus === 'unsupported' && (
              <Text style={s.warning}>{reasonText('unsupported', ru)}</Text>
            )}
            {data.budget && (
              <Text style={s.note}>
                {text('On this device', 'На устройстве')}:{' '}
                {formatBytes(data.usedBytes ?? data.budget.usedBytes, ru)} /{' '}
                {formatBytes(data.budget.limitBytes, ru)}
              </Text>
            )}
            {data.budget?.overLimitBytes > 0 && (
              <Text style={s.warning}>
                {text(
                  'Over the limit. Remove selected downloads below or change the limit in settings.',
                  'Лимит превышен. Удалите выбранные загрузки ниже или измените лимит в настройках.',
                )}
              </Text>
            )}
            {data.wave && (
              <Text style={s.note}>
                {text('My Wave ready', 'Запас «Моей Волны»')}:{' '}
                {Math.floor(data.wave.readyMinutes)} / {data.wave.targetMinutes}{' '}
                {text('min', 'мин')}
                {reasonText(data.wave.pauseReason, ru)
                  ? ` · ${reasonText(data.wave.pauseReason, ru)}`
                  : ''}
              </Text>
            )}
            {!!reasonText(data.budget?.pauseReason, ru) && (
              <Text style={s.warning}>
                {reasonText(data.budget.pauseReason, ru)}
              </Text>
            )}
            <GlassSurface
              variant="control"
              interactive
              style={s.settingsGlass}
            >
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => navigation.navigate('OfflineSettings')}
                style={s.settingsButton}
              >
                <Ionicons
                  name="options-outline"
                  size={16}
                  color={colors.accent}
                />
                <Text style={s.action}>
                  {text('Storage settings', 'Настройки памяти')}
                </Text>
              </TouchableOpacity>
            </GlassSurface>
          </View>
          {data.collections.length === 0 && (
            <View style={s.stateCard}>
              <View style={s.stateIconCircle}>
                <Ionicons
                  name="arrow-down-circle-outline"
                  size={28}
                  color={colors.textTertiary}
                />
              </View>
              <Text style={s.stateNote}>
                {text(
                  'No downloads yet. Save an album or playlist to listen offline.',
                  'Пока нет загрузок. Сохраните альбом или плейлист для прослушивания без сети.',
                )}
              </Text>
            </View>
          )}
        </>
      )}
    </>
  );
  return (
    <SafeAreaView style={s.container} edges={['top']}>
      <SectionList
        sections={sections}
        keyExtractor={(track, index) => `${track.id}:${index}`}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={s.content}
        ListHeaderComponent={header}
        renderSectionHeader={({ section: { collection } }) => {
          const { key, progress } = collection;
          const title = collectionTitle(collection);
          const isAlbum = key.kind === 'album';
          const isFavorites = key.kind === 'favorites';
          const open = () =>
            isAlbum
              ? navigation.navigate('Album', {
                  albumId: key.collectionId,
                  albumTitle: title,
                })
              : navigation.navigate('Playlist', {
                  playlistId: isFavorites ? 'favorites' : key.collectionId,
                  playlistName: title,
                });
          return (
            <View style={[s.card, s.cardHeader]}>
              <EntityPreviewMenu
                accessibilityRole="button"
                style={s.control}
                accessibilityLabel={`${title}, ${progress.ready} / ${progress.total}`}
                onPress={open}
                preview={{
                  title,
                  subtitle: `${progress.ready} / ${progress.total} ${text('ready', 'готово')}`,
                  symbol: isAlbum
                    ? 'opticaldisc'
                    : isFavorites
                      ? 'heart.fill'
                      : 'music.note.list',
                }}
                previewArtwork={isFavorites
                  ? favoritesCover
                  : getOfflineCoverUri(collection.tracks[0]?.coverArt)}
              >
                <Text style={s.sectionTitle}>{title}</Text>
                <Text style={s.note}>
                  {progress.ready} / {progress.total} {text('ready', 'готово')}
                </Text>
              </EntityPreviewMenu>
              {progress.total === 0 && (
                <Text style={s.note}>
                  {text(
                    'No tracks in this collection.',
                    'В этой коллекции пока нет треков.',
                  )}
                </Text>
              )}
              {progress.total > progress.ready && (
                <Text style={s.note}>
                  {text(
                    'Some tracks are not ready yet.',
                    'Некоторые треки ещё не готовы.',
                  )}
                </Text>
              )}
            </View>
          );
        }}
        renderItem={({ item: track, index, section }) => {
          const state =
            section.collection.progress.tracks[index]?.state || 'queued';
          const status =
            reasonText(state, ru) ||
            text('Status unavailable', 'Статус недоступен');
          return (
            <View style={s.card}>
            <TrackCard track={track} meta={status} disabled={state !== 'ready'}
              swipeRemove={{
                icon: 'trash', color: colors.danger, label: translate('removeDownload'), caption: translate('remove'),
                onPress: async () => {
                  try {
                    const undo = await removeDownloadedTrack(data.session, track.id ?? track.track_id);
                    if (undo) player?.showUndo('downloadRemoved', undo);
                  } catch { Alert.alert(translate('removeFailed')); }
                },
              }}
              menuProps={{ previewArtwork: getOfflineCoverUri(track.coverArt) }}
              accessibilityLabel={state === 'ready'
                ? `${text('Play', 'Воспроизвести')} ${musicLabel(track.title, translate)}, ${musicLabel(track.artist, translate) || ''}`
                : `${musicLabel(track.title, translate)}, ${musicLabel(track.artist, translate) || ''}, ${status}`}
              onPress={() => onPlayTrackList(section.ready, section.readyIndexes[index])} />
            </View>
          );
        }}
        renderSectionFooter={({ section: { collection } }) => (
          <View style={[s.card, s.cardFooter]}>
            {collection.key.kind !== 'favorites' && (
              <TouchableOpacity
                accessibilityRole="button"
                style={s.control}
                accessibilityLabel={`${text('Remove download', 'Удалить загрузку')}: ${collectionTitle(collection)}`}
                disabled={busy !== null}
                onPress={() => remove(collection)}
              >
                <Text style={s.removeAction}>
                  {busy === collection.key.collectionId
                    ? text('Removing…', 'Удаление…')
                    : text('Remove from device', 'Удалить с устройства')}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      />
    </SafeAreaView>
  );
}
