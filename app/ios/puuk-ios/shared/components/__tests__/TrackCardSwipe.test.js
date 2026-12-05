import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import TrackCardSwipe from '../TrackCardSwipe';
import TrackCard, { TrackCardContext, TrackSwipeEdgesContext } from '../TrackCard';
import QueueItem from '../../../components/QueueItem';
import { TrackMenuContext } from '../TrackRowMenu';
import { withSpring, withTiming } from 'react-native-reanimated';
import { actionGeometry, expandedDistance, releaseLevel, restingDistance, swipeIntent, trackListBackGestureRange, SWIPE_DIAMETER, SWIPE_INSET } from '../trackSwipeMotion';
import 'react-native-gesture-handler/jestSetup';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('react-native-gesture-handler', () => ({
  ...jest.requireActual('react-native-gesture-handler'),
  GestureDetector: 'GestureDetector',
}));
jest.mock('react-native-reanimated', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true, default: { View, createAnimatedComponent: (component) => component },
    useSharedValue: (value) => React.useRef({ value }).current,
    useAnimatedStyle: (style) => style(),
    useDerivedValue: (compute) => ({ get value() { return compute(); } }),
    useAnimatedReaction: jest.fn(),
    ReduceMotion: { System: 'system', Never: 'never' },
    runOnJS: (callback) => callback,
    cancelAnimation: jest.fn(),
    withTiming: jest.fn(),
    withSpring: jest.fn((target, config, done) => { done?.(true); return target; }),
  };
});

it('maps the shared row swipe directions and preserves the chooser as the secondary removal action', () => {
  const track = { id: 'song', title: 'Song', artist: 'Artist' };
  const menus = { onPlayNext: jest.fn(), onAddToPlaylist: jest.fn() };
  const player = { toggleLike: jest.fn() };
  const remove = { icon: 'trash', onPress: jest.fn() };
  const render = swipeRemove => (
    <TrackMenuContext.Provider value={menus}>
      <TrackCardContext.Provider value={player}>
        <TrackCard track={track} swipeRemove={swipeRemove} />
      </TrackCardContext.Provider>
    </TrackMenuContext.Provider>
  );
  let renderer;
  act(() => { renderer = TestRenderer.create(render()); });
  const actions = () => renderer.root.findByType(TrackCardSwipe).props;
  expect(actions().trailing.map(a => a.icon)).toEqual(['play-skip-forward']);
  expect(actions().leading.map(a => a.icon)).toEqual(['list', 'heart-outline']);
  actions().trailing[0].onPress();
  actions().leading[0].onPress();
  actions().leading[1].onPress();
  expect(menus.onPlayNext).toHaveBeenCalledWith(track);
  expect(menus.onAddToPlaylist).toHaveBeenCalledWith(track);
  expect(player.toggleLike).toHaveBeenCalledWith(track, false);
  act(() => { renderer.update(render(remove)); });
  expect(actions().leading.map(a => a.icon)).toEqual(['trash', 'list']);
  expect(actions().leading[0]).toBe(remove);
  expect(actions().trailing).toHaveLength(1);
  act(() => renderer.unmount());
});

it('offers only remove on the trailing edge of an actual queue row', () => {
  const remove = jest.fn();
  let renderer;
  act(() => {
    renderer = TestRenderer.create(
      <QueueItem item={{ id: 'song', title: 'Song' }} rowHeight={70} onRemove={remove} />,
    );
  });
  const { leading = [], trailing } = renderer.root.findByType(TrackCardSwipe).props;
  expect(leading).toHaveLength(0);
  expect(trailing.map(action => action.label)).toEqual(['Remove from Queue']);
  trailing[0].onPress();
  expect(remove).toHaveBeenCalledTimes(1);
  act(() => renderer.unmount());
});

it('reserves the center and the system back edge on nested track lists', () => {
  const render = (nested) => (
    <TrackMenuContext.Provider value={{ onPlayNext: jest.fn(), onAddToPlaylist: jest.fn() }}>
      <TrackCardContext.Provider value={{ toggleLike: jest.fn() }}>
        <TrackSwipeEdgesContext.Provider value={nested}>
          <TrackCard track={{ id: 'song', title: 'Song' }} />
        </TrackSwipeEdgesContext.Provider>
      </TrackCardContext.Provider>
    </TrackMenuContext.Provider>
  );
  let tree;
  act(() => { tree = TestRenderer.create(render(true)); });
  const pans = () => tree.root.findByType('GestureDetector').props.gesture.toGestureArray().map(pan => pan.config);
  const [left, right] = pans();
  expect(pans()).toHaveLength(2);
  expect(left).toMatchObject({ hitSlop: { left: -24, width: 48 }, activeOffsetXEnd: 8, failOffsetXStart: -8 });
  expect(right).toMatchObject({ hitSlop: { right: 0, width: 48 }, activeOffsetXStart: -8, failOffsetXEnd: 8 });
  for (const pan of [left, right]) expect(pan).toMatchObject({ failOffsetYStart: -10, failOffsetYEnd: 10 });
  for (const width of [320, 393, 768]) {
    const back = trackListBackGestureRange(width);
    // The most inset list has a 20 pt margin on each side.
    expect(20 - left.hitSlop.left + left.hitSlop.width).toBeLessThan(back.start);
    expect(back.start).toBeLessThan(width / 2);
    expect(back.end).toBeGreaterThan(width / 2);
    expect(back.end).toBeLessThan(width - 20 - right.hitSlop.width);
  }
  act(() => { tree.update(render(false)); });
  expect(pans()).toHaveLength(1);
  expect(pans()[0].hitSlop).toBeUndefined();
  expect(pans()[0]).toMatchObject({ activeOffsetXStart: -10, activeOffsetXEnd: 10 });
  act(() => tree.unmount());
});

it.each([false, true])('fades the mounted row and completes on the animation callback, fade only %s', fadeOnly => {
  const item = { id: 'song', title: 'Song' };
  const exit = { item, fadeOnly };
  const finish = jest.fn();
  const row = height => <QueueItem item={item} exit={exit} onExitEnd={finish} rowHeight={height} />;
  let renderer;
  withTiming.mockReturnValueOnce(0.5);
  act(() => { renderer = TestRenderer.create(row(70)); });
  act(() => renderer.update(row(72)));
  const node = renderer.root.findAllByType(View).find(view => view.props.accessibilityElementsHidden && view.props.pointerEvents === 'none');
  const style = StyleSheet.flatten(node.props.style);
  expect(style.opacity).toBeGreaterThan(0);
  expect(style.opacity).toBeLessThan(1);
  if (fadeOnly) expect(style.height).toBe(72);
  else expect(style.height).toBeLessThan(72);
  expect(finish).not.toHaveBeenCalled();
  const complete = withTiming.mock.calls.at(-1)[2];
  act(() => complete(true));
  expect(finish).toHaveBeenCalledWith(exit);
  act(() => renderer.unmount());
});

it.each([1, 2, 3])('expands to the inner edge of the open row for %i actions', (count) => {
  const width = 340;
  const full = expandedDistance(width, count);
  const closed = actionGeometry(0, count, 0);
  const open = actionGeometry(full, count, 1);
  expect(closed.extension).toBe(0);
  expect(closed.secondaryOpacity).toBe(1);
  expect(open.extension).toBeCloseTo(full - 2 * SWIPE_INSET - SWIPE_DIAMETER);
  expect(open.iconShift).toBe(open.extension);
  expect(open.secondaryOpacity).toBe(0);
});

it.each([[1, -1], [2, 1], [3, -1]])('stretches continuously before arming with %i buttons', (count, side) => {
  const shelf = restingDistance(count);
  const drag = (distance) => swipeIntent(side * distance, 340, side > 0 ? count : 0, side < 0 ? count : 0, 0);
  for (const extra of [0, 2, 5, 9]) {
    const intent = drag(shelf + extra);
    expect(intent.armed).toBe(0);
    const circle = actionGeometry(Math.abs(intent.travel), count, 0);
    expect(circle.extension).toBeCloseTo(extra);
    expect(circle.iconShift).toBeCloseTo(extra / 2);
    expect(circle.primaryCaption).toBe(1);
  }
  const base = Math.abs(drag(250).travel);
  const full = expandedDistance(340, count);
  const preview = actionGeometry(base, count, 0).extension;
  const end = actionGeometry(full, count, 1).extension;
  for (const progress of [0.001, 0.25, 0.5, 0.8, 0.999]) {
    const distance = base + (full - base) * progress;
    expect(actionGeometry(distance, count, progress).extension)
      .toBeCloseTo(preview + (end - preview) * progress);
  }
});

it('resolves a closing flick without opening actions on the other side', () => {
  expect(releaseLevel(-42, 700, 2, 3)).toBe(0);
  expect(releaseLevel(42, -700, 2, 3)).toBe(0);
  expect(releaseLevel(120, 0, 0, 1)).toBe(0);
});

it('holds the same armed target across further drag and small finger movements', () => {
  expect(swipeIntent(-190, 340, 2, 3, 0).armed).toBe(0);
  const armed = swipeIntent(-195, 340, 2, 3, 0);
  expect(armed.armed).toBe(-1);
  expect(swipeIntent(-300, 340, 2, 3, -1)).toEqual(armed);
  expect(swipeIntent(-188, 340, 2, 3, -1)).toEqual({ armed: -1, travel: -188 });
  expect(swipeIntent(-189, 340, 2, 3, 0).travel).toBe(-189);
  expect(swipeIntent(-180, 340, 2, 3, -1).armed).toBe(0);
  expect(swipeIntent(300, 340, 0, 1, 0)).toEqual({ armed: 0, travel: 0 });
});

async function renderSwipe(queue = false) {
  const action = (name) => ({ icon: 'list', label: name, caption: name, color: '#555', onPress: jest.fn() });
  const next = action('Next');
  const like = action('Favorite');
  const playlist = action('Playlist');
  const remove = action('Remove');
  const ref = React.createRef();
  let tree;
  await act(async () => {
    tree = TestRenderer.create(
      <TrackCardSwipe ref={ref} dismissOnAction={queue} leading={queue ? [] : [like, playlist]} trailing={queue ? [remove] : [next, playlist, like]}>
        <Text>Track</Text>
      </TrackCardSwipe>,
    );
  });
  const handlers = tree.root.findByType('GestureDetector').props.gesture.handlers;
  const active = () => tree.root.findAllByType(Pressable.type ?? Pressable).filter(button => !button.props.disabled);
  const begin = () => act(() => handlers.onStart({ translationX: 0 }));
  const move = (translationX) => act(() => handlers.onUpdate({ translationX }));
  const end = (translationX, success = true, velocityX = 0) =>
    act(() => handlers.onEnd({ translationX, velocityX }, success));
  await act(async () => {
    tree.root.findAllByType(View).find(node => node.props.onLayout)
      .props.onLayout({ nativeEvent: { layout: { width: 340 } } });
  });
  return { active, begin, move, end, next, like, playlist, remove, unmount: () => act(() => tree.unmount()) };
}

it.each([[-210, 'next'], [180, 'like']])('starts one independent spring and commits on release at %i pt', async (travel, key) => {
  const row = await renderSwipe();
  await row.begin();
  const side = Math.sign(travel);
  withSpring.mockClear();
  // Leave the spring mid-flight. Release must work before the visual transition finishes.
  withSpring.mockImplementationOnce(() => 0.35 * side);
  await row.move(travel);
  await row.move(travel + side * 30);
  await row.move(travel);
  expect(withSpring.mock.calls.map(([target]) => target)).toEqual([side]);
  expect(row[key].onPress).not.toHaveBeenCalled();
  await row.end(travel);
  expect(row[key].onPress).toHaveBeenCalledTimes(1);
  expect(row[key === 'next' ? 'like' : 'next'].onPress).not.toHaveBeenCalled();
  expect(row.playlist.onPress).not.toHaveBeenCalled();
  expect(row.active()).toHaveLength(0);
  await row.unmount();
});

it('retracts when the finger returns and keeps a short swipe available for tapping', async () => {
  const row = await renderSwipe();
  await row.begin();
  await row.move(-220);
  await row.move(-60);
  await row.end(-60);
  expect(row.next.onPress).not.toHaveBeenCalled();
  expect(row.active().map(button => button.props.accessibilityLabel)).toEqual(['Next']);
  const tap = row.active()[0].props.onPress;
  await act(() => { tap(); tap(); });
  expect(row.next.onPress).toHaveBeenCalledTimes(1);
  await row.unmount();
});

it('checks the final finger position and never commits a cancelled gesture', async () => {
  const row = await renderSwipe();
  await row.begin();
  await row.move(220);
  await row.end(180, false);
  expect(row.active()).toHaveLength(0);
  await row.begin();
  await row.move(-240);
  await row.end(-65, true, -1500);
  expect(row.active().length).toBeGreaterThan(0);
  expect(row.next.onPress).not.toHaveBeenCalled();
  expect(row.like.onPress).not.toHaveBeenCalled();
  await row.unmount();
});

it('only commits the currently armed side after crossing the row in one gesture', async () => {
  const row = await renderSwipe();
  await row.begin();
  await row.move(-240);
  await row.move(220);
  await row.end(220);
  expect(row.next.onPress).not.toHaveBeenCalled();
  expect(row.like.onPress).toHaveBeenCalledTimes(1);
  await row.unmount();
});

it('commits queue removal only for a full swipe toward its available action', async () => {
  const row = await renderSwipe(true);
  await row.begin();
  await row.move(230);
  await row.end(230);
  await row.begin();
  await row.move(-60);
  await row.end(-60);
  expect(row.active().map(button => button.props.accessibilityLabel)).toEqual(['Remove']);
  expect(row.remove.onPress).not.toHaveBeenCalled();
  await row.begin();
  await row.move(-150);
  withSpring.mockClear();
  await row.end(-150);
  expect(row.remove.onPress).toHaveBeenCalledTimes(1);
  expect(withSpring).not.toHaveBeenCalled();
  await row.unmount();
});
