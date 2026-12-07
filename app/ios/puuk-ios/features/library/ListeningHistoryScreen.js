import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, DeviceEventEmitter, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { authFetch, getAuthSessionGeneration, SERVER_URL } from '../../shared/api/api';
import { fetchCatalogWithCache, removeCachedCatalog, DEFAULT_TTL_MS } from '../../shared/api/apiCache';
import { areTrackIdsEqual, getTrackId, normalizeTrack } from '../../shared/domain/trackAdapter';
import { useLanguage, useTranslation } from '../../shared/localization/useLanguage';
import { useLibraryListening } from './LibraryListeningContext';
import { useLibraryAccent } from './libraryTheme';
import { useTheme, useThemedStyles } from '../../shared/theme';
import TrackCard, { TrackCardContext } from '../../shared/components/TrackCard';
import { translateMessage } from '../../shared/localization/translations';

function formatRelativeTime(dateStr, language) {
  if (!dateStr) return '';
  try {
    const utcDate = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(dateStr)
      ? dateStr.replace(' ', 'T') + 'Z' : dateStr;
    const date = new Date(utcDate);
    if (!Number.isFinite(date.getTime())) return '';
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

const createStyles = ({ colors, radii, spacing, typography }) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    list: {
      paddingHorizontal: spacing.gutter,
      paddingTop: spacing.sm,
    },
    emptyContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: spacing.xxxl,
      gap: spacing.xs,
    },
    note: {
      ...typography.subhead,
      color: colors.textSecondary,
      textAlign: 'center',
      marginVertical: spacing.xs,
    },
    status: {
      alignItems: 'center',
      paddingVertical: spacing.md,
      gap: spacing.xs,
    },
    loadingFooter: {
      paddingVertical: spacing.md,
      alignItems: 'center',
    },
    retry: {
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
      fontWeight: '600',
    },
  });

const isPage = (page) => Array.isArray(page?.items) && 'next_cursor' in page;

function normalizePage(page) {
  return {
    ...page,
    items: page.items
      .map((track) => normalizeTrack(track, { serverUrl: SERVER_URL }))
      .filter(Boolean),
  };
}

export default function ListeningHistoryScreen({
  userId,
  currentTrack,
  isPlaying,
  onPlayTrack,
  onPressEllipsis,
}) {
  const translate = useTranslation();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const language = useLanguage();
  const accentColor = useLibraryAccent();
  const { bottom } = useSafeAreaInsets();
  const { history, favorites, toggleFavorite } = useLibraryListening();
  const likedIds = useMemo(
    () => new Set(favorites.map((track) => String(getTrackId(track)))),
    [favorites],
  );
  const [page, setPage] = useState(null);
  const [loading, setLoading] = useState(null);
  const [failedRequest, setFailedRequest] = useState(null);
  const request = useRef(null);

  const load = useCallback(
    async (cursor = null, forceRefresh = false) => {
      if (userId == null || request.current) return;
      const controller = new AbortController();
      request.current = controller;
      setLoading(forceRefresh && !cursor ? 'refresh' : 'load');
      setFailedRequest(null);
      try {
        if (!cursor) {
          const result = await fetchCatalogWithCache('/api/history/plays', {
            key: 'history-plays',
            userId,
            serverUrl: SERVER_URL,
            ttlMs: DEFAULT_TTL_MS.history,
            forceRefresh,
            signal: controller.signal,
            validate: isPage,
            transform: normalizePage,
            onData: (data, meta) => {
              if (!controller.signal.aborted) {
                setPage((previous) =>
                  meta?.fromCache && previous ? previous : data,
                );
              }
            },
          });
          if (result?.error) throw result.error;
        } else {
          const query = new URLSearchParams(cursor);
          const response = await authFetch(`/api/history/plays?${query}`, {
            signal: controller.signal,
          });
          if (!response.ok) throw new Error('History page unavailable');
          const next = await response.json();
          if (!isPage(next)) throw new Error('Invalid history page');
          if (!controller.signal.aborted) {
            const normalized = normalizePage(next);
            setPage((previous) => ({
              items: [...previous.items, ...normalized.items],
              next_cursor: next.next_cursor,
            }));
          }
        }
      } catch {
        if (!controller.signal.aborted) setFailedRequest({ cursor });
      } finally {
        if (request.current === controller) {
          request.current = null;
          setLoading(null);
        }
      }
    },
    [userId],
  );

  useEffect(() => {
    load();
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, [load]);

  useEffect(() => {
    const deleted = DeviceEventEmitter.addListener(
      'PUUK_TRACK_DELETED',
      ({ id }) => {
        setPage(
          (current) =>
            current && {
              ...current,
              items: current.items.filter((item) => !areTrackIdsEqual(item, id)),
            },
        );
      },
    );
    const updated = DeviceEventEmitter.addListener(
      'PUUK_TRACK_UPDATED',
      (track) => {
        setPage(
          (current) =>
            current && {
              ...current,
              items: current.items.map((item) =>
                areTrackIdsEqual(item, track)
                  ? {
                      ...item,
                      ...track,
                      history_id: item.history_id,
                      played_at: item.played_at,
                    }
                  : item,
              ),
            },
        );
      },
    );
    return () => {
      deleted.remove();
      updated.remove();
    };
  }, []);

  const player = useContext(TrackCardContext);
  const [hidden, setHidden] = useState(() => new Set());
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('PUUK_HISTORY_CHANGED', change => {
      if (change.userId !== userId) return;
      const { item, visible } = change;
      setHidden(previous => {
        const next = new Set(previous);
        if (visible) next.delete(item.history_id);
        else next.add(item.history_id);
        return next;
      });
      if (visible) {
        setPage(previous => {
          if (!previous || previous.items.some(row => row.history_id === item.history_id)) return previous;
          return { ...previous, items: [...previous.items, item].sort((a, b) =>
            Date.parse(b.played_at) - Date.parse(a.played_at) || b.history_id - a.history_id) };
        });
      }
    });
    return () => sub.remove();
  }, [userId]);
  const toggleVisibility = async (item, visible) => {
    const generation = getAuthSessionGeneration();
    const response = await authFetch(`/api/history/plays/${item.history_id}`, {
      method: 'PUT', body: { visible },
    });
    if (!response.ok) throw new Error();
    if (generation !== getAuthSessionGeneration()) return;
    await Promise.all(['history', 'history-plays'].map(key =>
      removeCachedCatalog(key, { userId, serverUrl: SERVER_URL })));
    if (generation !== getAuthSessionGeneration()) return;
    DeviceEventEmitter.emit('PUUK_HISTORY_CHANGED', { userId, item, visible });
    if (!visible) player?.showUndo('historyEntryRemoved', () => toggleVisibility(item, true));
  };
  const tracks = useMemo(() => (page?.items ?? history).filter(item => !hidden.has(item.history_id)),
    [page, history, hidden]);
  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={[
        styles.list,
        { paddingBottom: bottom + (currentTrack ? 120 : 40) },
      ]}
      data={tracks}
      keyExtractor={(track) =>
        track.history_id == null
          ? `recent-${getTrackId(track)}`
          : String(track.history_id)
      }
      renderItem={({ item }) => (
        <TrackCard
          track={item}
          swipe={item.history_id != null}
          swipeRemove={item.history_id != null ? {
            icon: 'trash', color: colors.danger, label: translate('removeHistoryEntry'), caption: translate('remove'),
            onPress: () => toggleVisibility(item, false).catch(() => Alert.alert(translate('removeFailed'))),
          } : undefined}
          meta={formatRelativeTime(item.played_at, language)}
          current={areTrackIdsEqual(currentTrack, item)}
          playing={isPlaying}
          liked={likedIds.has(String(getTrackId(item)))}
          accentColor={accentColor}
          onPress={onPlayTrack}
          onFavorite={toggleFavorite}
          onPressEllipsis={onPressEllipsis}
        />
      )}
      refreshing={loading === 'refresh'}
      onRefresh={() => load(null, true)}
      onEndReached={() => {
        if (page?.next_cursor && !failedRequest) load(page.next_cursor);
      }}
      onEndReachedThreshold={0.4}
      ListEmptyComponent={
        page &&
        !failedRequest && (
          <View style={styles.emptyContainer}>
            <Ionicons
              name="time-outline"
              size={32}
              color={colors.textTertiary}
            />
            <Text style={styles.note}>{translate('historyEmpty')}</Text>
          </View>
        )
      }
      ListFooterComponent={
        failedRequest ? (
          <View style={styles.status}>
            <Text style={styles.note}>{translate('historyLoadFailed')}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => load(failedRequest.cursor, true)}
              style={styles.retry}
            >
              <Text style={[styles.retryText, { color: accentColor }]}>
                {translate('retry')}
              </Text>
            </TouchableOpacity>
          </View>
        ) : loading === 'load' ? (
          <View style={styles.loadingFooter}>
            <ActivityIndicator color={accentColor} />
          </View>
        ) : null
      }
    />
  );
}
