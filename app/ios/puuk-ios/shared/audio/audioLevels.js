import {
  makeMutable,
  withSequence,
  withTiming,
  Easing,
} from 'react-native-reanimated';

// Music-reactive levels. The player's native audio tap delivers PCM buffers;
// each one is reduced on the JS thread to a loudness value and a beat flag and
// published as UI-thread values that animations read without re-rendering.

const createValue =
  typeof makeMutable === 'function' ? makeMutable : (value) => ({ value });

/** Smoothed loudness, 0..1, normalized to the recent peak level. */
export const audioEnergy = createValue(0);
/** Beat transient: jumps to 1 on a detected beat and decays to 0. */
export const audioPulse = createValue(0);

const APPLY_INTERVAL_MS = 33; // ~30 Hz is plenty for visuals
const MAX_POINTS = 256; // subsample long buffers; loudness needs few points
const BEAT_RATIO = 1.32; // loudness jump over the running average
const BEAT_GAP_MS = 240; // no more than ~250 BPM worth of pulses

export function createAudioAnalyzer() {
  let average = 0;
  let ceiling = 0.05;
  let lastBeatAt = -Infinity;

  return {
    analyze(sample, now) {
      const frames = sample?.channels?.[0]?.frames;
      if (!frames || frames.length === 0) return null;
      const step = Math.max(1, Math.floor(frames.length / MAX_POINTS));
      let sum = 0;
      let count = 0;
      for (let i = 0; i < frames.length; i += step) {
        const value = frames[i];
        sum += value * value;
        count += 1;
      }
      const rms = Math.sqrt(sum / count);
      // Automatic gain: quiet and loud masters both use the full range.
      ceiling = Math.max(rms, ceiling * 0.997, 0.02);
      const energy = Math.min(1, (rms / ceiling) ** 1.5);
      const beat =
        average > 0.004 &&
        rms > average * BEAT_RATIO &&
        now - lastBeatAt >= BEAT_GAP_MS;
      if (beat) lastBeatAt = now;
      average = average === 0 ? rms : average * 0.9 + rms * 0.1;
      return { energy, beat };
    },
  };
}

const analyzer = createAudioAnalyzer();
let lastAppliedAt = 0;

export function ingestAudioSample(sample) {
  const now = Date.now();
  const result = analyzer.analyze(sample, now);
  if (!result) return;
  if (result.beat) {
    audioPulse.value = withSequence(
      withTiming(1, { duration: 70, easing: Easing.out(Easing.quad) }),
      withTiming(0, { duration: 460, easing: Easing.out(Easing.quad) }),
    );
  }
  if (now - lastAppliedAt < APPLY_INTERVAL_MS) return;
  lastAppliedAt = now;
  audioEnergy.value = withTiming(result.energy, { duration: 120 });
}

export function resetAudioLevels() {
  audioEnergy.value = withTiming(0, { duration: 500 });
  audioPulse.value = withTiming(0, { duration: 300 });
}
