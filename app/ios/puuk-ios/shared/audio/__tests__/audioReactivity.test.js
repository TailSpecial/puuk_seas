import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { AppState } from 'react-native';
import {
  requestAudioReactivity,
  useAudioReactivitySampling,
} from '../audioReactivity';

jest.mock('../audioLevels', () => ({
  ingestAudioSample: jest.fn(),
  resetAudioLevels: jest.fn(),
}));

const createPlayer = () => {
  const subscription = { remove: jest.fn() };
  return {
    subscription,
    isAudioSamplingSupported: true,
    setAudioSamplingEnabled: jest.fn(),
    addListener: jest.fn(() => subscription),
  };
};

function Probe({ player, isPlaying = true }) {
  useAudioReactivitySampling(player, isPlaying);
  return null;
}

describe('useAudioReactivitySampling', () => {
  let appStateListener;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
      appStateListener = listener;
      return { remove: jest.fn() };
    });
    AppState.currentState = 'active';
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('samples only while a visual asks for it, with a short release delay', () => {
    const player = createPlayer();
    let renderer;
    act(() => { renderer = TestRenderer.create(<Probe player={player} />); });
    expect(player.setAudioSamplingEnabled).not.toHaveBeenCalled();

    let release;
    act(() => { release = requestAudioReactivity(); });
    expect(player.setAudioSamplingEnabled).toHaveBeenLastCalledWith(true);
    expect(player.addListener).toHaveBeenCalledWith(
      'audioSampleUpdate',
      expect.any(Function),
    );

    act(() => { release(); });
    // Scrolling the card away and back must not reinstall the tap at once.
    expect(player.setAudioSamplingEnabled).toHaveBeenCalledTimes(1);
    act(() => { jest.advanceTimersByTime(2600); });
    expect(player.setAudioSamplingEnabled).toHaveBeenLastCalledWith(false);
    expect(player.subscription.remove).toHaveBeenCalled();
    act(() => renderer.unmount());
  });

  it('stops sampling immediately when the app leaves the foreground', () => {
    const player = createPlayer();
    let renderer;
    let release;
    act(() => {
      release = requestAudioReactivity();
      renderer = TestRenderer.create(<Probe player={player} />);
    });
    expect(player.setAudioSamplingEnabled).toHaveBeenLastCalledWith(true);

    act(() => { appStateListener('background'); });
    expect(player.setAudioSamplingEnabled).toHaveBeenLastCalledWith(false);

    act(() => {
      release();
      renderer.unmount();
    });
  });

  it('does nothing for players without sampling support', () => {
    const player = { isAudioSamplingSupported: false, setAudioSamplingEnabled: jest.fn(), addListener: jest.fn() };
    let renderer;
    let release;
    act(() => {
      release = requestAudioReactivity();
      renderer = TestRenderer.create(<Probe player={player} />);
    });
    expect(player.setAudioSamplingEnabled).not.toHaveBeenCalled();
    act(() => {
      release();
      renderer.unmount();
    });
  });
});
