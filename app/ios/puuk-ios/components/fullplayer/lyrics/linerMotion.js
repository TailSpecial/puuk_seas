// The recording is 30 fps. Relative to the first bright glyph, the outgoing
// row starts to lift about 16 frames early and settles about 6 frames later.
export function buildLyricStops(lines) {
  const starts = lines.map((line, row) => ({ time: line.time, row }))
    .filter(stop => Number.isFinite(stop.time))
    .sort((a, b) => a.time - b.time || a.row - b.row)
    .filter((stop, i, sorted) => stop.time !== sorted[i + 1]?.time);
  return starts.map(({ time, row }, i) => ({
    row,
    start: time - Math.min(0.53, (time - (starts[i - 1]?.time ?? 0)) / 2),
    end: time + Math.min(0.22, ((starts[i + 1]?.time ?? Infinity) - time) / 2),
  }));
}

export function movingStop(stops, seconds) {
  'worklet';
  let low = 0, high = stops.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (stops[mid].start <= seconds) low = mid + 1;
    else high = mid;
  }
  return low - 1;
}

export function linerTime(stops, seconds) {
  'worklet';
  const index = movingStop(stops, seconds);
  return index < 0 ? -Infinity : Math.min(seconds, stops[index].end);
}

// Mirror of LinerTransition.progress in the Swift renderer. Knots are digitized
// vertical displacements of the outgoing row, with the surrounding rows delayed.
const rowCurves = [
  [0, 0.0, 0.005, 0.014, 0.023, 0.039, 0.055, 0.085, 0.133, 0.187, 0.288, 0.48, 0.694, 0.809, 0.877, 0.928, 0.959, 0.975, 0.986, 0.992, 1],
  [0, 0.003, 0.014, 0.014, 0.022, 0.038, 0.053, 0.069, 0.101, 0.151, 0.219, 0.33, 0.536, 0.716, 0.821, 0.874, 0.919, 0.948, 0.963, 0.979, 1],
  [0, 0.014, 0.014, 0.014, 0.022, 0.038, 0.053, 0.069, 0.1, 0.134, 0.186, 0.262, 0.397, 0.609, 0.761, 0.859, 0.906, 0.937, 0.963, 0.979, 1],
];
export function linerProgress(seconds, start, end, distance) {
  'worklet';
  const p = (seconds - start) / Math.max(0.001, end - start);
  const positions = rowCurves[Math.min(2, distance)];
  const x = Math.max(0, Math.min(1, p)) * (positions.length - 1);
  const i = Math.min(positions.length - 2, Math.floor(x));
  return positions[i] + (positions[i + 1] - positions[i]) * (x - i);
}
