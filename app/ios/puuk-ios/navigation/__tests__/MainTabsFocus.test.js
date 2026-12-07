// Real navigator, floating dock: header, scene focus and first-frame placeholders stay in sync.
import React from 'react';
import { DeviceEventEmitter, StyleSheet } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { NavigationContainer } from '@react-navigation/native';
import MainTabs from '../MainTabs';
import TabContentPlaceholder from '../../shared/components/TabContentPlaceholder';
import AppHeader from '../../shared/components/AppHeader';
import HomeScreen from '../../features/catalog/HomeScreen';
import LibraryScreen from '../../features/library/LibraryScreen';
import { palette } from '../../shared/theme';

jest.mock('../../features/catalog/HomeScreen', () => 'HomeScreen');
jest.mock('../../features/search/SearchScreen', () => 'SearchScreen');
jest.mock('../../features/library/LibraryScreen', () => 'LibraryScreen');
jest.mock('../../shared/components/AppHeader', () => ({
  __esModule: true, default: 'AppHeader', APP_HEADER_HEIGHT: 64,
}));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-reanimated', () => {
  const { View, Text } = require('react-native');
  return {
    __esModule: true,
    default: { View, Text, createAnimatedComponent: (Comp) => Comp },
    useSharedValue: (init) => require('react').useRef({ value: init }).current,
    useAnimatedStyle: (fn) => fn(),
    useReducedMotion: () => false,
    withSpring: (to) => to,
    withTiming: (to) => to,
    runOnJS: (fn) => fn,
    interpolate: (_v, _i, output) => output[0],
    Easing: { bezier: () => () => 0 },
    ReduceMotion: { System: 'system' },
  };
});
jest.mock('react-native-gesture-handler', () => ({
  Gesture: { Pan: () => {
    const gesture = {};
    for (const method of ['enabled', 'activeOffsetX', 'activeOffsetY', 'failOffsetY', 'onUpdate', 'onEnd', 'onFinalize']) {
      gesture[method] = () => gesture;
    }
    return gesture;
  } },
  GestureDetector: ({ children }) => children,
}));
jest.mock('expo-haptics', () => ({ selectionAsync: async () => {} }));

test('cold launch and tab presses keep the header and scene focus in sync', async () => {
  jest.useFakeTimers();
  const advanceFrames = () => act(() => jest.advanceTimersByTime(64));
  let tree;
  await act(async () => {
    tree = TestRenderer.create(<NavigationContainer><MainTabs /></NavigationContainer>);
  });
  const root = tree.root;
  const header = () => root.findByType(AppHeader).props.activeTab;
  const press = async (name) => {
    const button = root.findByProps({ testID: `tab-button-${name.toLowerCase()}` });
    await act(async () => button.props.onPress());
  };
  const scroll = jest.fn();
  const sub = DeviceEventEmitter.addListener('PUUK_SCROLL_TO_TOP_LIBRARY', scroll);
  try {
    expect(header()).toBe('Home');
    const { state, descriptors } = root.findByProps({ testID: 'floating-tab-bar' }).parent.props;
    const homeScene = descriptors[state.routes[state.index].key].options.sceneStyle;
    expect(StyleSheet.flatten(homeScene)?.backgroundColor).toBe(palette.background);
    expect(root.findAllByType(LibraryScreen)).toHaveLength(0);
    expect(root.findAllByType(TabContentPlaceholder)).toHaveLength(1);
    expect(root.findAllByType(HomeScreen)).toHaveLength(0);
    await press('Search');
    expect(header()).toBe('Search');
    advanceFrames();
    expect(root.findAllByType(HomeScreen)).toHaveLength(0);
    await press('Library');
    expect(header()).toBe('Library');
    expect(root.findByType(LibraryScreen).props.isActive).toBe(true);
    expect(root.findByType(LibraryScreen).props.canLoad).toBe(false);
    await press('Search');
    advanceFrames();
    expect(root.findByType(LibraryScreen).props.canLoad).toBe(false);
    await press('Library');
    advanceFrames();
    expect(root.findByType(LibraryScreen).props.canLoad).toBe(true);
    expect(scroll).not.toHaveBeenCalled();
    await press('Library');
    expect(scroll).toHaveBeenCalledTimes(1);
    await press('Home');
    advanceFrames();
    expect(root.findByType(HomeScreen).props.isVisible).toBe(true);
    expect(root.findByType(LibraryScreen).props.isActive).toBe(false);
    await press('Library');
    expect(root.findByType(LibraryScreen).props.canLoad).toBe(true);
    await press('Home');
    expect(root.findAllByType(TabContentPlaceholder)).toHaveLength(0);
  } finally {
    sub.remove();
    await act(async () => tree.unmount());
    jest.useRealTimers();
  }
});
