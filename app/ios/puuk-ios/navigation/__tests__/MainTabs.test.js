import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { AccessibilityInfo, DeviceEventEmitter, StyleSheet } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as Haptics from 'expo-haptics';
import { NavigationContainer } from '@react-navigation/native';
import MainTabsScreen from '../MainTabs';
import AppHeader from '../../shared/components/AppHeader';
import { DEFAULT_ACCENT, ThemeProvider, palette } from '../../shared/theme';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  updateSetting,
} from '../../shared/storage/settings';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
}));
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock('react-native-safe-area-context', () => {
  const mock = require('react-native-safe-area-context/jest/mock').default;
  return {
    ...mock,
    useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
  };
});
jest.mock('../../shared/components/AppHeader', () => ({
  __esModule: true,
  default: 'AppHeader',
  APP_HEADER_HEIGHT: 64,
}));
jest.mock('../../features/catalog/HomeScreen', () => 'HomeScreen');
jest.mock('../../features/search/SearchScreen', () => 'SearchScreen');
jest.mock('../../features/library/LibraryScreen', () => 'LibraryScreen');

const PROPS = {
  tracks: [],
  isPlaying: false,
  currentTrack: null,
  isPlayerVisible: false,
  currentUser: { id: 1, is_authenticated: true },
  onOpenAuthModal: () => {},
};

async function renderTabs(element = <MainTabsScreen {...PROPS} />) {
  let renderer;
  await act(async () => {
    renderer = TestRenderer.create(
      <NavigationContainer>{element}</NavigationContainer>,
    );
  });
  const root = renderer.root;
  const host = () =>
    root.findAll((node) => typeof node.props.onTabSelected === 'function')[0];
  const tab = (title) =>
    root.findAll((node) => node.props.screenKey && node.props.title === title)[0];
  let provenance = 0;
  const select = async (title) => {
    provenance += 1;
    await act(async () =>
      host().props.onTabSelected({
        nativeEvent: {
          selectedScreenKey: tab(title).props.screenKey,
          provenance,
          actionOrigin: 'user',
        },
      }),
    );
  };
  const header = () => root.findByType(AppHeader).parent;
  return { renderer, root, host, tab, select, header };
}

describe('MainTabsScreen on the system tab bar', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    SecureStore.getItemAsync.mockResolvedValue(JSON.stringify(DEFAULT_SETTINGS));
    await loadSettings();
    jest
      .spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled')
      .mockResolvedValue(false);
    jest
      .spyOn(AccessibilityInfo, 'addEventListener')
      .mockReturnValue({ remove: jest.fn() });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('configures a dark native tab bar with SF Symbols and the theme accent', async () => {
    const { renderer, host, tab, header } = await renderTabs();

    expect(host().props.colorScheme).toBe('dark');
    expect(host().props.ios).toMatchObject({
      tabBarTintColor: DEFAULT_ACCENT,
      tabBarMinimizeBehavior: 'never',
    });

    const icons = {
      Home: ['house', 'house.fill'],
      Search: ['magnifyingglass', 'magnifyingglass'],
      Library: ['square.stack', 'square.stack.fill'],
    };
    for (const [title, [icon, selectedIcon]] of Object.entries(icons)) {
      const { ios } = tab(title).props;
      expect(ios.icon).toEqual({ type: 'sfSymbol', name: icon });
      expect(ios.selectedIcon).toEqual({ type: 'sfSymbol', name: selectedIcon });
      // Screens pad themselves; UIKit must not add its own insets.
      expect(ios.overrideScrollViewContentInsetAdjustmentBehavior).toBe(false);
    }

    // Home runs under a transparent header that floats over every tab.
    expect(StyleSheet.flatten(header().props.style)).toMatchObject({
      position: 'absolute',
      backgroundColor: 'transparent',
    });

    await act(async () => renderer.unmount());
  });

  it('follows a new accent colour inside ThemeProvider', async () => {
    const { renderer, host } = await renderTabs(
      <ThemeProvider>
        <MainTabsScreen {...PROPS} />
      </ThemeProvider>,
    );
    await act(async () => updateSetting('accentColor', '#5AC8FA'));
    expect(host().props.ios.tabBarTintColor).toBe('#5AC8FA');
    await act(async () => renderer.unmount());
  });

  it('gives haptics, scrolls the open tab to the top and pads Search below a solid header', async () => {
    const scrollHome = jest.fn();
    const sub = DeviceEventEmitter.addListener(
      'PUUK_SCROLL_TO_TOP_HOME',
      scrollHome,
    );
    const { renderer, root, select, header } = await renderTabs();

    await select('Home');
    expect(scrollHome).toHaveBeenCalledTimes(1);
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);

    await select('Search');
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(2);
    expect(scrollHome).toHaveBeenCalledTimes(1);
    expect(StyleSheet.flatten(header().props.style)).toMatchObject({
      position: 'absolute',
      backgroundColor: palette.background,
    });
    const searchScene = root.findByType('SearchScreen').parent;
    expect(StyleSheet.flatten(searchScene.props.style).paddingTop).toBe(47 + 64);

    sub.remove();
    await act(async () => renderer.unmount());
  });

  it('stays silent when haptics are turned off', async () => {
    await updateSetting('hapticsEnabled', false);
    const { renderer, select } = await renderTabs();
    await select('Search');
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
    await act(async () => renderer.unmount());
  });
  test('passes genre catalog, offline state, retry and navigation context to SearchScreen', async () => {
    const catalog = { families: [{ id: 'electronic' }], styles: [] };
    const onRetryGenreCatalog = jest.fn();
    const onPlayGenre = jest.fn();
    const { renderer, root } = await renderTabs(
      <MainTabsScreen
        {...PROPS}
        genreCatalog={catalog}
        genreCatalogLoading
        onRetryGenreCatalog={onRetryGenreCatalog}
        genreCatalogError={false}
        genreOffline
        onPlayGenre={onPlayGenre}
      />,
    );
    const search = root.findByType('SearchScreen');
    expect(search.props).toMatchObject({
      genreCatalog: catalog,
      genreCatalogLoading: true,
      genreCatalogError: false,
      genreOffline: true,
      onRetryGenreCatalog,
      onPlayGenre,
      isFocused: false,
    });
    expect(search.props.onOpenGenre).toEqual(expect.any(Function));
    await act(async () => renderer.unmount());
  });
});
