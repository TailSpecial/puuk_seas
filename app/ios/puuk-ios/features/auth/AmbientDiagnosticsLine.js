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
  if (status.primary) parts.push(status.primary);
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
