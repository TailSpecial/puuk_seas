import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import MaskedView from '@react-native-masked-view/masked-view';
import QueuePanel from '../QueuePanel';
import { DEFAULT_ACCENT, GlassSurface, palette } from '../../../shared/theme';
import { queueKey } from '../../../utils/queueIdentity';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../../../shared/media/CoverImage', () => 'CoverImage');
jest.mock('../../../shared/components/ArtistSelector', () => 'ArtistSelector');
jest.mock('../PlayerHeader', () => 'PlayerHeader');
jest.mock('../../QueueItem', () => 'QueueItem');
jest.mock('react-native-gesture-handler', () => {
  const { View, FlatList } = require('react-native');
  return {
    GestureDetector: ({ children }) => <View>{children}</View>,
    FlatList,
  };
});
jest.mock('react-native-reanimated', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View },
    useReducedMotion: jest.fn(() => false),
    useSharedValue: (value) => React.useRef({ value }).current,
  };
});

describe('QueuePanel interactions', () => {
  let renderer;
  const tracks = [2, 3, 4].map((id) => ({
    id,
    title: `Track ${id}`,
    artist: 'Artist',
  }));
  const controls = {
    repeatMode: 'off',
    autoplayEnabled: true,
    move: jest.fn(),
    remove: jest.fn(),
    toggleShuffle: jest.fn(),
    cycleRepeatMode: jest.fn(),
    toggleAutoplay: jest.fn(),
    clear: jest.fn(),
    undo: jest.fn(),
  };
  const playTrack = jest.fn();
  const props = {
    isQueueVisible: true,
    currentTrack: { id: 1, title: 'Current', artist: 'Artist' },
    upNextQueue: tracks,
    controls,
    playTrack,
  };
  const button = (label) =>
    renderer.root
      .findAllByType(TouchableOpacity)
      .find((node) => node.props.accessibilityLabel === label);
  const rows = () => renderer.root.findAllByType('QueueItem');
  beforeEach(async () => {
    jest.clearAllMocks();
    await act(async () => {
      renderer = TestRenderer.create(<QueuePanel {...props} />);
    });
  });
  afterEach(async () => {
    await act(async () => renderer.unmount());
  });

  test('measures the cover before first opening and mounts queue content only when opened', async () => {
    const onCoverLayout = jest.fn();
    await act(async () => {
      renderer.unmount();
      renderer = TestRenderer.create(
        <QueuePanel {...props} isQueueVisible={false} onCoverLayout={onCoverLayout} />,
      );
    });
    expect(renderer.root.findAllByType('PlayerHeader')).toHaveLength(0);
    expect(renderer.root.findAllByType(MaskedView)).toHaveLength(0);
    expect(rows()).toHaveLength(0);
    const header = renderer.root.find(
      node => typeof node.props.onLayout === 'function' &&
        StyleSheet.flatten(node.props.style)?.flexDirection === 'row',
    );
    await act(async () => header.props.onLayout({
      nativeEvent: { layout: { x: 0, y: 23, width: 320, height: 60 } },
    }));
    expect(onCoverLayout).toHaveBeenCalledWith({ x: 0, y: 26, width: 54, height: 54 });

    await act(async () => renderer.update(
      <QueuePanel {...props} upNextQueue={tracks.slice(1)} onCoverLayout={onCoverLayout} />,
    ));
    expect(renderer.root.findAllByType('PlayerHeader')).toHaveLength(1);
    expect(rows().map(row => row.props.item)).toEqual(tracks.slice(1));
  });

  test('reports the compact cover destination and uses a menu button without a border', async () => {
    const onCoverLayout = jest.fn();
    await act(async () => renderer.update(<QueuePanel {...props} onCoverLayout={onCoverLayout} />));
    const header = renderer.root.find((node) => typeof node.props.onLayout === 'function' && StyleSheet.flatten(node.props.style)?.flexDirection === 'row');
    expect(StyleSheet.flatten(header.props.style).marginHorizontal ?? 0).toBe(0);
    expect(StyleSheet.flatten(renderer.root.findByType(MaskedView).props.style).marginHorizontal ?? 0).toBe(0);
    await act(async () => header.props.onLayout({ nativeEvent: { layout: { x: 0, y: 23, width: 320, height: 60 } } }));
    expect(onCoverLayout).toHaveBeenCalledWith({ x: 0, y: 26, width: 54, height: 54 });
    expect(renderer.root.findAllByType('CoverImage')).toHaveLength(0);
    expect(renderer.root.findByType('PlayerHeader').props.styles).toBe(require('../playerStyles').default);
    const sharedHeader = renderer.root.findByType('PlayerHeader');
    expect(sharedHeader.props.styles.topMenuButton).toMatchObject({
      backgroundColor: 'rgba(255, 255, 255, 0.12)',
    });
    expect(sharedHeader.props.styles.topMenuButton.borderWidth).toBeUndefined();
    expect(sharedHeader.props.menuOnly).toBeUndefined();
    expect(sharedHeader.props.handleClose).toBe(props.onClose);
    expect(sharedHeader.props.leadingActions).toBeUndefined();
    expect(sharedHeader.props.onPlaybackRateChange).toBeUndefined();
  });

  test('mode controls invoke the controller, and tapping a song preserves queue context', async () => {
    await act(async () => {
      button('Shuffle queue').props.onPress();
      button('Repeat: off').props.onPress();
      button('Turn off autoplay after the queue').props.onPress();
      rows()[1].props.onPress();
    });
    expect(controls.toggleShuffle).toHaveBeenCalledTimes(1);
    expect(controls.cycleRepeatMode).toHaveBeenCalledTimes(1);
    expect(controls.toggleAutoplay).toHaveBeenCalledTimes(1);
    expect(playTrack).toHaveBeenCalledWith(tracks[1], {
      source: 'queue',
      queueIndex: 1,
    });
  });

  test.each([false, true])('retains the selected occurrence until its exit finishes, reduced motion %s', async reduced => {
    try {
      useReducedMotion.mockReturnValue(reduced);
      const duplicate = { ...tracks[0] };
      await act(async () => renderer.update(<QueuePanel {...props} upNextQueue={[tracks[0], duplicate]} />));
      await act(async () => rows()[1].props.onRemove());
      expect(controls.remove).toHaveBeenCalledWith(queueKey(duplicate));
      expect(controls.remove).not.toHaveBeenCalledWith(queueKey(tracks[0]));
      await act(async () => renderer.update(<QueuePanel {...props} upNextQueue={[tracks[0]]} />));
      expect(rows().map(row => row.props.item)).toEqual([tracks[0], duplicate]);
      const { exit, onExitEnd } = rows()[1].props;
      expect(exit).toMatchObject({ key: queueKey(duplicate), fadeOnly: reduced });
      await act(async () => onExitEnd(exit));
      expect(rows().map(row => row.props.item)).toEqual([tracks[0]]);
    } finally {
      useReducedMotion.mockReturnValue(false);
    }
  });

  test('a second removal and immediate Undo keep playback indices and restore the right row', async () => {
    await act(async () => rows()[0].props.onRemove());
    await act(async () => renderer.update(<QueuePanel {...props} upNextQueue={tracks.slice(1)} />));
    await act(async () => rows()[1].props.onRemove());
    await act(async () => renderer.update(<QueuePanel {...props} upNextQueue={tracks.slice(2)} />));
    expect(rows().map(row => row.props.item)).toEqual(tracks);
    const first = rows()[0].props;
    const second = rows()[1].props;
    await act(async () => rows()[2].props.onPress());
    expect(playTrack).toHaveBeenCalledWith(tracks[2], { source: 'queue', queueIndex: 0 });
    await act(async () => renderer.update(<QueuePanel {...props} upNextQueue={tracks.slice(1)} />));
    expect(rows()[1].props.exit).toBeNull();
    await act(async () => { second.onExitEnd(second.exit); first.onExitEnd(first.exit); });
    expect(rows().map(row => row.props.item)).toEqual(tracks.slice(1));
  });

  test('shows changed playback speed beside the current artist and hides it at 1×', async () => {
    const rateBadge = () =>
      renderer.root.findAllByType(Text).find(
        (node) => node.props.accessibilityLabel === 'Playback speed 0.8×',
      );
    await act(async () =>
      renderer.update(<QueuePanel {...props} playbackRate={0.8} />),
    );
    expect(rateBadge()?.props.children).toBe('0.8×');
    await act(async () =>
      renderer.update(<QueuePanel {...props} playbackRate={1} />),
    );
    expect(rateBadge()).toBeUndefined();
  });

  test('dragging commits occurrence identities, cancellation leaves order unchanged', async () => {
    await act(async () => rows()[0].props.onDragStart(tracks[0]));
    await act(async () => rows()[0].props.onDragUpdate(tracks[0], 72));
    await act(async () => rows()[0].props.onDragEnd(tracks[0], true));
    expect(controls.move).toHaveBeenCalledWith(
      queueKey(tracks[0]),
      queueKey(tracks[1]),
    );
    controls.move.mockClear();
    await act(async () => rows()[0].props.onDragStart(tracks[0]));
    await act(async () => rows()[0].props.onDragUpdate(tracks[0], 72));
    await act(async () => rows()[0].props.onDragEnd(tracks[0], false));
    expect(controls.move).not.toHaveBeenCalled();
  });

  test('keeps track rows stable when opening the queue and only updates rows displaced by drag', async () => {
    const initialRows = rows().map(row => row.props);
    await act(async () => renderer.update(<QueuePanel {...props} isQueueVisible={false} />));
    await act(async () => renderer.update(<QueuePanel {...props} />));
    rows().forEach((row, index) => expect(row.props).toBe(initialRows[index]));

    await act(async () => rows()[0].props.onDragStart(tracks[0]));
    await act(async () => rows()[0].props.onDragUpdate(tracks[0], 72));
    expect(rows()[0].props.dragging).toBe(true);
    expect(rows()[1].props.shift).toBeLessThan(0);
    expect(rows()[2].props).toBe(initialRows[2]);

    await act(async () => rows()[0].props.onDragEnd(tracks[0], false));
    expect(rows()[1].props.shift).toBe(0);
    expect(rows()[2].props).toBe(initialRows[2]);
    expect(controls.move).not.toHaveBeenCalled();
  });

  test('an audio transition cancels an active drag before it can reorder another track', async () => {
    await act(async () => rows()[0].props.onDragStart(tracks[0]));
    await act(async () => rows()[0].props.onDragUpdate(tracks[0], 72));
    await act(async () =>
      renderer.update(<QueuePanel {...props} upNextQueue={tracks.slice(1)} />),
    );
    await act(async () => rows()[0].props.onDragEnd(tracks[0], true));
    expect(controls.move).not.toHaveBeenCalled();
  });

  test('clear invokes the controller and is disabled while an empty queue offers undo', async () => {
    const clear = button('Clear queue');
    expect(clear.props.accessibilityState.disabled).toBe(false);
    await act(async () => clear.props.onPress());
    expect(controls.clear).toHaveBeenCalledTimes(1);

    await act(async () =>
      renderer.update(<QueuePanel {...props} upNextQueue={[]} />),
    );
    expect(button('Clear queue').props.disabled).toBe(true);
    expect(button('Clear queue').props.accessibilityState.disabled).toBe(true);
    expect(
      renderer.root
        .findAllByType(Text)
        .some(
          (node) =>
            node.props.children === 'Similar tracks will play after this one.',
        ),
    ).toBe(true);
    await act(async () =>
      renderer.update(
        <QueuePanel
          {...props}
          upNextQueue={[]}
          controls={{ ...controls, undoMessage: 'Queue cleared' }}
        />,
      ),
    );
    const undo = renderer.root
      .findAllByType(TouchableOpacity)
      .find((node) =>
        node
          .findAllByType(Text)
          .some((text) => text.props.children === 'Undo'),
      );
    await act(async () => undo.props.onPress());
    expect(controls.undo).toHaveBeenCalledTimes(1);
  });

  test('renders dark-tinted GlassSurface panels and controls and accents the current track', async () => {
    await act(async () =>
      renderer.update(
        <QueuePanel
          {...props}
          isLiked={true}
          controls={{ ...controls, undoMessage: 'Track removed' }}
        />,
      ),
    );
    const listSurface = renderer.root.findByProps({ testID: 'queue-list-surface' });
    expect(listSurface.type).toBe(GlassSurface);
    expect(listSurface.props.variant).toBe('panel');
    expect(listSurface.props.tintColor).toBe(palette.scrim);

    const undoNotice = renderer.root.findByProps({ testID: 'queue-undo-notice' });
    expect(undoNotice.type).toBe(GlassSurface);
    expect(undoNotice.props.variant).toBe('panel');
    expect(undoNotice.props.tintColor).toBe(palette.scrim);

    const controlSurfaces = renderer.root
      .findAllByType(GlassSurface)
      .filter((node) => node.props.variant === 'control');
    expect(controlSurfaces).toHaveLength(4);

    const currentTitle = renderer.root
      .findAllByType(Text)
      .find((node) => node.props.children === 'Current');
    expect(StyleSheet.flatten(currentTitle.props.style).color).toBe(DEFAULT_ACCENT);

  });
});
