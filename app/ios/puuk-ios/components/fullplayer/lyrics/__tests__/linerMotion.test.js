import { buildLyricStops, linerProgress, linerTime, movingStop } from '../linerMotion';

test('tracks the three measured row positions during lift and settling', () => {
  const cue = 73 / 30;
  const [stop] = buildLyricStops([{ time: cue }]);
  // Rectified source pixels at 30 fps. The last three columns follow the
  // outgoing, incoming, and next visible lyric respectively.
  for (const [frame, ...positions] of [
    [64, 4, 4, 4], [68, 17, 14, 12], [70, 42, 29, 22], [71, 53, 45, 33],
    [73, 62, 60, 56], [77, 69, 69, 69], [80, 70, 72, 72],
  ]) {
    positions.forEach((y, row) => {
      const travel = [70, 72, 72][row];
      const p = linerProgress(frame / 30, stop.start, stop.end, row);
      expect(Math.abs(travel * p - y)).toBeLessThan(3);
    });
  }
});

test('short intervals meet without overlapping, and seeking resamples the same transition', () => {
  const stops = buildLyricStops([{ time: 2.1 }, { time: 2 }, { time: null }, { time: 2 }]);
  expect(stops.map(stop => stop.row)).toEqual([3, 0]);
  expect(stops[0].end).toBeCloseTo(stops[1].start);
  for (const [seconds, index] of [[0, -1], [1.9, 0], [3, 1], [2, 0]]) {
    expect(movingStop(stops, seconds)).toBe(index);
  }
  expect(linerProgress(20, 2, 3, 4)).toBe(1);
  expect(linerProgress(0, 2, 3, 4)).toBe(0);
});


test('keeps the visual clock at rest between transitions and resumes on backward seeks', () => {
  const stops = buildLyricStops([{ time: 2 }, { time: 6 }]);
  expect(linerTime(stops, 1)).toBe(-Infinity);
  for (const time of [stops[0].end, 3, 5, stops[1].start, 6, 7, 3, 2, 1]) {
    const visualTime = linerTime(stops, time);
    const i = movingStop(stops, time);
    expect(movingStop(stops, visualTime)).toBe(i);
    if (i >= 0) {
      const stop = stops[i];
      for (const distance of [0, 1, 2]) {
        expect(linerProgress(visualTime, stop.start, stop.end, distance))
          .toBe(linerProgress(time, stop.start, stop.end, distance));
      }
    }
  }
  expect(linerTime(stops, 3)).toBe(linerTime(stops, 5));
});
