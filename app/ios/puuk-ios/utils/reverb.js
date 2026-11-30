export function normalizeReverbMix(value) {
  return Number.isFinite(value)
    ? Math.min(100, Math.max(0, Math.round(value)))
    : null;
}
