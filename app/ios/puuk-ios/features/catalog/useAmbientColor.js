import { useEffect, useState } from 'react';
import { isChromaticCoverColor } from '../../shared/color/coverPalette';

// Pauses shorter than this (buffering, switching tracks) keep the cover colour.
export const AMBIENT_REST_DELAY_MS = 1200;

/**
 * Colour behind Home: the playing track's cover, or the theme accent at rest
 * (paused, nothing loaded) and for covers without a usable hue. Playback
 * switches to the cover at once; rest waits AMBIENT_REST_DELAY_MS.
 */
export function useAmbientColor({ coverColor, accentColor, isPlaying }) {
  const [settled, setSettled] = useState(!isPlaying);
  useEffect(() => {
    if (isPlaying) return undefined;
    const timer = setTimeout(() => setSettled(true), AMBIENT_REST_DELAY_MS);
    return () => {
      clearTimeout(timer);
      setSettled(false);
    };
  }, [isPlaying]);
  const resting = !isPlaying && settled;
  return !resting && isChromaticCoverColor(coverColor)
    ? coverColor
    : accentColor;
}
