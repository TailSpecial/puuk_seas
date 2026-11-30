import React, { useMemo } from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { requireNativeViewManager, requireOptionalNativeModule } from 'expo-modules-core';
import { useTranslation } from '../../../shared/localization/useLanguage';
import { parsePlainLyrics } from './plainLyrics';

export const hasSwiftLyrics = Platform.OS === 'ios' &&
  process.env.EXPO_PUBLIC_LYRICS_RENDERER !== 'react-native' &&
  Boolean(requireOptionalNativeModule('PuukLyrics'));
const LyricsView = hasSwiftLyrics ? requireNativeViewManager('PuukLyrics') : null;

function encodeDocument(parsed, loading) {
  if (loading) return JSON.stringify({ mode: 'loading', rows: [] });
  if (parsed.isSynced && parsed.lines.length) {
    const rows = parsed.lines.map(({ time, text, segments }) => ({ time, text, segments }));
    return JSON.stringify({ mode: 'synced', rows });
  }
  const rows = parsePlainLyrics(parsed.plainText);
  return JSON.stringify({ mode: rows.length ? 'plain' : 'empty', rows });
}

export default function SwiftLyricsBody({ parsed, loading, player, sourceAttemptId, fallbackTime,
  visible, compact, insets, seekTo, onDragStart, onInteractionEnd }) {
  const translate = useTranslation();
  const { fontScale } = useWindowDimensions();
  // Fabric compares this immutable prop once per document. No lyrics cross the boundary on a clock tick.
  const document = useMemo(() => encodeDocument(parsed, loading), [parsed, loading]);
  return <LyricsView style={{ flex: 1 }} document={document} player={player ?? null}
    attempt={sourceAttemptId ?? ''} position={player ? 0 : (fallbackTime || 0)} visible={visible}
    topInset={insets?.top ?? 0} bottomInset={insets?.bottom || 34} compact={compact}
    fontScale={fontScale} emptyText={translate('lyricsNotFound')} seekHint={translate('seekLyric')}
    onLinePress={({ nativeEvent }) => {
      if (visible && nativeEvent.attempt === (sourceAttemptId ?? '')) seekTo?.(nativeEvent.time);
    }}
    onDragStart={onDragStart} onInteractionEnd={onInteractionEnd} />;
}
