import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { StyleSheet } from 'react-native';
import PlayerNetworkBanner from '../PlayerNetworkBanner';
import { GlassSurface, palette } from '../../../shared/theme';
import { TRACK_STATUS } from '../../../utils/preloadScheduler';

jest.mock('@expo/vector-icons', () => ({
  Ionicons: 'Ionicons',
}));

describe('PlayerNetworkBanner', () => {
  it('returns null when nextTrackStatus is DOWNLOADING (no "Подготовка следующего трека" banner)', () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <PlayerNetworkBanner
          networkStatus="good"
          nextTrackStatus={TRACK_STATUS.DOWNLOADING}
          isBufferingSlow={false}
        />,
      );
    });

    expect(renderer.toJSON()).toBeNull();
  });

  it('returns null in default/idle state', () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <PlayerNetworkBanner
          networkStatus="good"
          nextTrackStatus={TRACK_STATUS.IDLE}
        />,
      );
    });

    expect(renderer.toJSON()).toBeNull();
  });

  it('renders error banner when networkStatus is error or nextTrackStatus is FAILED', () => {
    const onRetry = jest.fn();
    const onSkip = jest.fn();

    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <PlayerNetworkBanner
          networkStatus="error"
          nextTrackStatus={TRACK_STATUS.FAILED}
          networkError="Сбой загрузки"
          onRetry={onRetry}
          onSkip={onSkip}
        />,
      );
    });

    const root = renderer.root;
    const textNodes = root.findAllByType('Text');
    const texts = textNodes.map((n) => n.props.children);
    expect(texts).toContain('Could not load the next track');
    expect(texts).toContain('Retry');
    expect(texts).toContain('Skip');

    // Trigger action buttons
    const retryBtn = root.find((n) => n.props?.onPress === onRetry);
    const skipBtn = root.find((n) => n.props?.onPress === onSkip);
    expect(retryBtn).toBeTruthy();
    expect(skipBtn).toBeTruthy();

    act(() => {
      retryBtn.props.onPress();
    });
    expect(onRetry).toHaveBeenCalled();

    act(() => {
      skipBtn.props.onPress();
    });
    expect(onSkip).toHaveBeenCalled();
  });

  it('shows loading while preparing an explicit retry', () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <PlayerNetworkBanner
          current={{ status: 'recovering', error: null }}
          networkStatus="slow"
        />,
      );
    });

    const root = renderer.root;
    const textNodes = root.findAllByType('Text');
    const texts = textNodes.map((n) => n.props.children);
    expect(texts).toContain('Loading track…');
    // Retry is already pending.
    const retryButtons = root.findAll(
      (n) => n.props?.accessibilityLabel === 'Retry',
    );
    expect(retryButtons.length).toBe(0);
  });

  it('shows buffering without a retry action for the active stream', () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <PlayerNetworkBanner
          current={{ status: 'stalled' }}
          onRetryCurrent={jest.fn()}
        />,
      );
    });
    expect(renderer.root.findAllByType('Text').map(node => node.props.children))
      .toContain('Buffering…');
    expect(renderer.root.findAll(node => node.props?.accessibilityRole === 'button'))
      .toHaveLength(0);
  });

  it('renders safe category error strings for current track errors without raw text', () => {
    const errorKinds = [
      { kind: 'auth', expected: 'Authentication failed' },
      { kind: 'not_found', expected: 'Track unavailable', retryable: false },
      { kind: 'timeout', expected: 'Playback timed out' },
      { kind: 'transient', expected: 'Network error during playback' },
      { kind: 'playback', expected: 'Playback failed' },
    ];

    for (const { kind, expected, retryable } of errorKinds) {
      let renderer;
      const onRetryCurrent = jest.fn();
      const onSkip = jest.fn();

      act(() => {
        renderer = TestRenderer.create(
          <PlayerNetworkBanner
            current={{
              status: 'error',
              error: {
                kind,
                retryable: retryable ?? true,
                message: 'https://secret.token.com/leak/error',
              },
            }}
            networkStatus="error"
            onRetryCurrent={onRetryCurrent}
            onSkip={onSkip}
          />,
        );
      });

      const root = renderer.root;
      const textNodes = root.findAllByType('Text');
      const texts = textNodes.map((n) => n.props.children);

      expect(texts).toContain(expected);
      // Ensure no raw message or URL leak
      expect(texts.some((t) => String(t).includes('secret.token'))).toBe(false);

      if (retryable === false) {
        expect(texts).not.toContain('Retry');
      } else {
        expect(texts).toContain('Retry');
        const retryBtn = root.find((n) => n.props?.onPress === onRetryCurrent);
        act(() => {
          retryBtn.props.onPress();
        });
        expect(onRetryCurrent).toHaveBeenCalled();
      }
    }
  });

  it('renders next-failure banner and routes retry to onRetryNext when current track is healthy', () => {
    const onRetryCurrent = jest.fn();
    const onRetryNext = jest.fn();
    const onSkip = jest.fn();

    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <PlayerNetworkBanner
          current={{ status: 'playing', error: null }}
          next={{ status: TRACK_STATUS.FAILED, error: { kind: 'network' } }}
          nextTrackStatus={TRACK_STATUS.FAILED}
          networkStatus="error"
          onRetryCurrent={onRetryCurrent}
          onRetryNext={onRetryNext}
          onSkip={onSkip}
        />,
      );
    });

    const root = renderer.root;
    const textNodes = root.findAllByType('Text');
    const texts = textNodes.map((n) => n.props.children);
    expect(texts).toContain('Could not load the next track');
    expect(texts).toContain('Retry');

    const retryBtn = root.find((n) => n.props?.onPress === onRetryNext);
    act(() => {
      retryBtn.props.onPress();
    });
    expect(onRetryNext).toHaveBeenCalled();
    expect(onRetryCurrent).not.toHaveBeenCalled();
  });

  it('prioritizes current track error over next track failure', () => {
    const onRetryCurrent = jest.fn();
    const onRetryNext = jest.fn();

    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <PlayerNetworkBanner
          current={{
            status: 'error',
            error: { kind: 'timeout', retryable: true },
          }}
          next={{ status: TRACK_STATUS.FAILED, error: { kind: 'network' } }}
          networkStatus="error"
          onRetryCurrent={onRetryCurrent}
          onRetryNext={onRetryNext}
        />,
      );
    });

    const root = renderer.root;
    const textNodes = root.findAllByType('Text');
    const texts = textNodes.map((n) => n.props.children);

    expect(texts).toContain('Playback timed out');
    expect(texts).not.toContain('Could not load the next track');

    const retryBtn = root.find((n) => n.props?.onPress === onRetryCurrent);
    act(() => {
      retryBtn.props.onPress();
    });
    expect(onRetryCurrent).toHaveBeenCalled();
    expect(onRetryNext).not.toHaveBeenCalled();
  });
});

test('never renders arbitrary compatibility error text or secrets', () => {
  let renderer;
  act(() => {
    renderer = TestRenderer.create(
      <PlayerNetworkBanner
        networkStatus="error"
        networkError="credential=privatevalue"
      />,
    );
  });
  expect(JSON.stringify(renderer.toJSON())).not.toContain('privatevalue');
  expect(JSON.stringify(renderer.toJSON())).toContain(
    'Could not load the next track',
  );
  act(() => renderer.unmount());
});

test('current startup has loading priority over next failure', () => {
  let renderer;
  act(() => {
    renderer = TestRenderer.create(
      <PlayerNetworkBanner
        current={{ status: 'starting' }}
        next={{ status: TRACK_STATUS.FAILED }}
      />,
    );
  });
  expect(renderer.toJSON()).toBeNull();
  act(() => renderer.unmount());
});

test('uses GlassSurface control capsules with warning and danger palette tokens plus icon and text', () => {
  let renderer;
  act(() => {
    renderer = TestRenderer.create(
      <PlayerNetworkBanner current={{ status: 'stalled' }} />,
    );
  });
  const warningSurface = renderer.root.findByType(GlassSurface);
  expect(warningSurface.props.variant).toBe('control');
  expect(warningSurface.props.tintColor).toBe(palette.warning);
  expect(renderer.root.findByType('Ionicons').props.color).toBe(palette.warning);
  expect(
    StyleSheet.flatten(renderer.root.findByType('Text').props.style).color,
  ).toBe(palette.warning);
  act(() => renderer.unmount());

  act(() => {
    renderer = TestRenderer.create(
      <PlayerNetworkBanner current={{ status: 'recovering' }} />,
    );
  });
  expect(renderer.root.findByType(GlassSurface).props.tintColor).toBe(
    palette.warning,
  );
  expect(renderer.root.findByType('Ionicons').props.color).toBe(palette.warning);
  act(() => renderer.unmount());

  act(() => {
    renderer = TestRenderer.create(
      <PlayerNetworkBanner
        current={{ status: 'error', error: { kind: 'timeout', retryable: true } }}
        onRetryCurrent={jest.fn()}
        onSkip={jest.fn()}
      />,
    );
  });
  const errorSurface = renderer.root.findByType(GlassSurface);
  expect(errorSurface.props.variant).toBe('control');
  expect(errorSurface.props.tintColor).toBe(palette.danger);
  expect(renderer.root.findByType('Ionicons').props.color).toBe(palette.danger);
  const errorText = renderer.root
    .findAllByType('Text')
    .find((node) => node.props.children === 'Playback timed out');
  expect(StyleSheet.flatten(errorText.props.style).color).toBe(
    palette.textPrimary,
  );
  act(() => renderer.unmount());
});
