import { useEffect, useRef, useState } from 'react';
import { authFetch } from '../../shared/api/api';
import { getTrackId } from '../../shared/domain/trackAdapter';

function colorKey(track) {
  const id = getTrackId(track);
  return id === null || track.cover_color ? null : JSON.stringify([String(id), track.cover_version]);
}

export default function usePlayerCoverColors(current, next, visible) {
  const currentKey = colorKey(current);
  const nextKey = colorKey(next);
  const requests = useRef(new Map());
  const [colors, setColors] = useState({});

  useEffect(() => {
    const active = requests.current;
    return () => {
      for (const controller of active.values()) controller.abort();
      active.clear();
    };
  }, []);

  useEffect(() => {
    const wanted = new Set([currentKey, nextKey].filter(Boolean));
    for (const [key, controller] of requests.current) {
      if (!visible || !wanted.has(key)) {
        controller.abort();
        requests.current.delete(key);
      }
    }
    for (const key of wanted) {
      if (!visible || colors[key] || requests.current.has(key)) continue;
      const controller = new AbortController();
      requests.current.set(key, controller);
      const [id] = JSON.parse(key);
      authFetch(`/api/color/${encodeURIComponent(id)}`, { signal: controller.signal })
        .then(response => response?.ok ? response.json() : null)
        .then(data => {
          if (!controller.signal.aborted && data?.color) {
            setColors(previous => ({ ...previous, [key]: data.color }));
          }
        })
        .catch(() => {});
    }
    setColors(previous => {
      const retained = Object.entries(previous).filter(([key]) => wanted.has(key));
      return retained.length === Object.keys(previous).length ? previous : Object.fromEntries(retained);
    });
  }, [currentKey, nextKey, visible, colors]);

  return [current?.cover_color || colors[currentKey], next?.cover_color || colors[nextKey]];
}
