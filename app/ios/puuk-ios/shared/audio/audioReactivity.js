import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

// Who wants music-reactive visuals, and the hook that turns the player's audio
// sampling on only for them. Kept free of Reanimated so the player controller
// can use it anywhere; the level math lives in ./audioLevels and loads lazily.

let consumers = 0;
const changeListeners = new Set();

/** Visuals call this while on screen; returns a release function. */
export function requestAudioReactivity() {
  consumers += 1;
  changeListeners.forEach((listener) => listener(consumers > 0));
  let released = false;
  return () => {
    if (released) return;
    released = true;
    consumers = Math.max(0, consumers - 1);
    changeListeners.forEach((listener) => listener(consumers > 0));
  };
}

export function isAudioReactivityRequested() {
  return consumers > 0;
}

export function onAudioReactivityChange(listener) {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

// Keep the tap installed briefly after the last consumer leaves, so scrolling
// the card in and out does not reinstall it on every pass.
const RELEASE_DELAY_MS = 2500;

const loadLevels = () => require('./audioLevels');

/**
 * Turns the player's audio sampling on only while a visual wants it and the
 * app is in the foreground; feeds samples into audioEnergy/audioPulse.
 */
export function useAudioReactivitySampling(player, isPlaying) {
  const [wanted, setWanted] = useState(isAudioReactivityRequested);
  const [appActive, setAppActive] = useState(
    () => AppState.currentState === 'active' || AppState.currentState == null,
  );
  const [samplingOn, setSamplingOn] = useState(false);
  const everSampledRef = useRef(false);

  useEffect(() => onAudioReactivityChange(setWanted), []);
  useEffect(() => {
    const subscription = AppState.addEventListener?.('change', (state) =>
      setAppActive(state === 'active'),
    );
    return () => subscription?.remove?.();
  }, []);

  const supported =
    typeof player?.setAudioSamplingEnabled === 'function' &&
    typeof player?.addListener === 'function' &&
    player?.isAudioSamplingSupported !== false;
  const enabled = supported && wanted && appActive;

  useEffect(() => {
    if (enabled) {
      setSamplingOn(true);
      return undefined;
    }
    if (!appActive) {
      setSamplingOn(false); // never sample in the background
      return undefined;
    }
    const timer = setTimeout(() => setSamplingOn(false), RELEASE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [enabled, appActive]);

  useEffect(() => {
    if (!samplingOn || !supported) return undefined;
    const levels = loadLevels();
    let subscription = null;
    try {
      subscription = player.addListener(
        'audioSampleUpdate',
        levels.ingestAudioSample,
      );
      player.setAudioSamplingEnabled(true);
      everSampledRef.current = true;
    } catch {
      subscription?.remove?.();
      return undefined;
    }
    return () => {
      subscription?.remove?.();
      try {
        player.setAudioSamplingEnabled(false);
      } catch {
        // player already released
      }
      levels.resetAudioLevels();
    };
  }, [samplingOn, supported, player]);

  // No samples arrive while paused: let the visuals settle instead of freezing.
  useEffect(() => {
    if (!isPlaying && everSampledRef.current) loadLevels().resetAudioLevels();
  }, [isPlaying]);
}
