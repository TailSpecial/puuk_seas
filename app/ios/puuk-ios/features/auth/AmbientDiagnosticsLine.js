import React, { useEffect, useState } from 'react';
import { Text } from 'react-native';
import {
  getNativeAmbientStatus,
  isNativeAmbientAvailable,
} from '../catalog/nativeAmbient';

// Temporary on-device diagnostics for the native Home background: one line a
// tester can screenshot. Refreshes once a second while the settings are open.
export function formatAmbientStatus(status) {
  if (!isNativeAmbientAvailable) return 'Metal: нет нативного модуля (JS-фон)';
  if (!status) return 'Metal: статус недоступен';
  const parts = [
    `Metal: ${status.shader ?? '?'}`,
    `кадров ${status.frames ?? 0}`,
    `видов ${status.views ?? 0}`,
  ];
  if (status.skip) parts.push(`пропуск ${status.skip}`);
  if (status.block) parts.push(`стоп ${status.block}`);
  if (typeof status.lastDrawAgo === 'number' && status.lastDrawAgo >= 0)
    parts.push(`последний ${Math.round(status.lastDrawAgo)}с назад`);
  parts.push(
    `play ${status.playing ? 1 : 0} act ${status.active ? 1 : 0} app ${status.appActive ? 1 : 0} win ${status.window ? 1 : 0} pause ${status.paused ? 1 : 0}`,
  );
  if (status.size) parts.push(`вид ${status.size}`);
  if (status.render) parts.push(`рендер ${status.render}`);
  if (status.tex && status.tex !== status.render) parts.push(`tex ${status.tex}`);
  if (status.primary) parts.push(status.primary);
  if (status.px || status.pxTop) {
    parts.push(`px ${status.px || '?'}/${status.pxTop || '?'}`);
  }
  if (typeof status.mtkWin === 'boolean') {
    const alpha =
      typeof status.mtkAlpha === 'number'
        ? Number(status.mtkAlpha.toFixed(2))
        : '?';
    parts.push(
      `mtk h${status.mtkHidden ? 1 : 0} a${alpha} op${status.mtkOpaque ? 1 : 0} w${status.mtkWin ? 1 : 0}`,
    );
  }
  if (status.hiddenBy) parts.push(`скрыт ${status.hiddenBy}`);
  if (status.clippedBy) parts.push(`обрезан ${status.clippedBy}`);
  if (status.coveredBy) parts.push(`перекрыт ${status.coveredBy}`);
  if (
    typeof status.mtkWin === 'boolean' &&
    !status.hiddenBy &&
    !status.clippedBy &&
    !status.coveredBy
  ) {
    parts.push('слой чист');
  }
  parts.push(`звук ${Math.round(status.meterSeq ?? 0)}`);
  if (status.shaderError) parts.push(`ошибка: ${status.shaderError}`);
  return parts.join(' · ');
}

export default function AmbientDiagnosticsLine({ style }) {
  const [status, setStatus] = useState(() => getNativeAmbientStatus());
  useEffect(() => {
    if (!isNativeAmbientAvailable) return undefined;
    const timer = setInterval(() => setStatus(getNativeAmbientStatus()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <Text style={style} selectable testID="ambient-diagnostics">
      {formatAmbientStatus(status)}
    </Text>
  );
}
