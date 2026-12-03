jest.mock('react-native-reanimated', () => ({
  makeMutable: (value) => ({ value }),
  withTiming: (to) => to,
  withSequence: (...steps) => steps[steps.length - 1],
  Easing: { out: () => () => 0, quad: () => 0 },
}));

import { createAudioAnalyzer } from '../audioLevels';

const tone = (amplitude, length = 1024) => ({
  channels: [
    {
      frames: Array.from({ length }, (_, i) =>
        amplitude * Math.sin((i / length) * Math.PI * 16),
      ),
    },
  ],
});

describe('createAudioAnalyzer', () => {
  it('ignores empty buffers', () => {
    const analyzer = createAudioAnalyzer();
    expect(analyzer.analyze({ channels: [] }, 0)).toBeNull();
    expect(analyzer.analyze(undefined, 0)).toBeNull();
  });

  it('keeps a steady signal beat-free and near full energy', () => {
    const analyzer = createAudioAnalyzer();
    let result;
    for (let i = 0; i < 40; i += 1) result = analyzer.analyze(tone(0.3), i * 33);
    expect(result.beat).toBe(false);
    expect(result.energy).toBeGreaterThan(0.8);
  });

  it('flags a beat on a loudness jump, then waits before the next one', () => {
    const analyzer = createAudioAnalyzer();
    for (let i = 0; i < 20; i += 1) analyzer.analyze(tone(0.1), i * 33);
    expect(analyzer.analyze(tone(0.4), 1000).beat).toBe(true);
    // Another hit 100 ms later is inside the minimum gap.
    analyzer.analyze(tone(0.1), 1050);
    expect(analyzer.analyze(tone(0.5), 1100).beat).toBe(false);
  });

  it('normalizes quiet masters to the recent peak instead of staying dim', () => {
    const analyzer = createAudioAnalyzer();
    let result;
    for (let i = 0; i < 200; i += 1) result = analyzer.analyze(tone(0.03), i * 33);
    expect(result.energy).toBeGreaterThan(0.5);
  });
});
