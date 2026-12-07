import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import {
  AccessibilityInfo,
  DeviceEventEmitter,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as Haptics from 'expo-haptics';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import { BottomTabBarHeightCallbackContext } from '@react-navigation/bottom-tabs';
import MainTabsScreen, { FloatingTabBar } from '../MainTabs';
import {
  DEFAULT_ACCENT,
  GlassSurface,
  ThemeProvider,
  deriveAccent,
  motion,
  palette,
  spacing,
} from '../../shared/theme';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  updateSetting,
} from '../../shared/storage/settings';

let mockReducedMotion = false;
const mockWithSpring = jest.fn((to) => to);
const mockWithTiming = jest.fn((to) => to);
let capturedNavigatorProps = null;
let capturedScreens = [];

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
}));

jest.mock('expo-blur', () => ({
  BlurView: 'BlurView',
}));

jest.mock('@expo/vector-icons', () => ({
  Ionicons: 'Ionicons',
}));

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
}));

jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, style, pointerEvents, ...rest }) => (
      <View
        testID="safe-area-header"
        style={style}
        pointerEvents={pointerEvents}
        {...rest}
      >
        {children}
      </View>
    ),
    useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
  };
});

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => true,
}));

jest.mock('@react-navigation/bottom-tabs', () => {
  const React = require('react');
  const { View } = require('react-native');
  const BottomTabBarHeightCallbackContext = React.createContext(undefined);

  function createBottomTabNavigator() {
    function Screen() {
      return null;
    }

    function Navigator({ children, tabBar, screenOptions, layout, screenListeners }) {
      const [index, setIndex] = React.useState(0);
      capturedNavigatorProps = { screenOptions };
      const screens = React.Children.toArray(children).filter(Boolean);
      capturedScreens = screens;

      const routes = screens.map((child) => ({
        key: child.props.name,
        name: child.props.name,
        params: undefined,
      }));
      const descriptors = {};
      screens.forEach((child) => {
        descriptors[child.props.name] = {
          options: child.props.options || {},
          route: { key: child.props.name, name: child.props.name },
        };
      });

      const navigation = {
        emit: jest.fn(({ type, target }) => {
          const screen = screens.find((s) => s.props.name === target);
          if (type === 'tabPress') {
            const route = routes.find((r) => r.name === target);
            screenListeners?.({
              route,
              navigation: { isFocused: () => routes[index]?.name === target },
            })?.tabPress?.();
            screen?.props.listeners?.tabPress?.();
          }
          return { defaultPrevented: false };
        }),
        navigate: jest.fn((routeName) => {
          const nextIdx = routes.findIndex((r) => r.name === routeName);
          if (nextIdx >= 0) {
            setIndex(nextIdx);
            const screen = screens[nextIdx];
            screen?.props.listeners?.focus?.();
          }
        }),
      };

      const activeScreen = screens[index];
      const scene = (
        <View testID="active-tab-scene">
          {typeof activeScreen?.props.children === 'function'
            ? activeScreen.props.children({ navigation })
            : null}
        </View>
      );
      return (
        <View testID="mock-tab-navigator">
          {layout ? layout({ state: { index, routes }, children: scene }) : scene}
          {tabBar?.({
            state: { index, routes },
            descriptors,
            navigation,
          })}
        </View>
      );
    }

    return { Navigator, Screen };
  }

  return {
    createBottomTabNavigator,
    BottomTabBarHeightCallbackContext,
  };
});

jest.mock('react-native-gesture-handler', () => {
  const { View } = require('react-native');
  return {
    GestureDetector: ({ gesture, children }) => (
      <View
        testID={
          gesture?.axis === 'x' ? 'content-swipe-detector' : 'dock-gesture-detector'
        }
        gesture={gesture}
      >
        {children}
      </View>
    ),
    Gesture: {
      Pan: () => {
        const g = {
          activeOffsetY: () => g,
          activeOffsetX: () => {
            g.axis = 'x';
            return g;
          },
          failOffsetY: () => g,
          enabled: (value) => {
            g.isEnabled = value;
            return g;
          },
          onUpdate: () => g,
          onEnd: (handler) => {
            g.endHandler = handler;
            return g;
          },
          onFinalize: () => g,
        };
        return g;
      },
    },
  };
});

jest.mock('react-native-reanimated', () => {
  const { View, Text } = require('react-native');
  return {
    __esModule: true,
    default: {
      View,
      Text,
      createAnimatedComponent: (Comp) => Comp,
    },
    useSharedValue: (init) => {
      const React = require('react');
      return React.useRef({ value: init }).current;
    },
    useAnimatedStyle: (fn) => fn(),
    useReducedMotion: () => mockReducedMotion,
    withSpring: (...args) => mockWithSpring(...args),
    withTiming: (...args) => mockWithTiming(...args),
    runOnJS: (fn) => fn,
    interpolate: (_v, _i, output) => output[0],
    Easing: {
      bezier: () => () => 0,
      out: () => () => 0,
      cubic: () => 0,
    },
    ReduceMotion: { System: 'system' },
  };
});

jest.mock('../../features/catalog/HomeScreen', () => {
  const { View } = require('react-native');
  return (props) => <View testID="mock-home-screen" {...props} />;
});
jest.mock('../../features/search/SearchScreen', () => {
  const { View } = require('react-native');
  return (props) => <View testID="mock-search-screen" {...props} />;
});
jest.mock('../../features/library/LibraryScreen', () => {
  const { View } = require('react-native');
  return (props) => <View testID="mock-library-screen" {...props} />;
});

describe('MainTabsScreen and FloatingTabBar', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    mockReducedMotion = false;
    capturedNavigatorProps = null;
    capturedScreens = [];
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

  it('renders floating Liquid Glass dock without ThemeProvider, preserves lazy/detach, swipe gesture, and Home transparent header', async () => {
    const onExpand = jest.fn();
    const onDismiss = jest.fn();
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <MainTabsScreen
          tracks={[]}
          isPlaying={false}
          currentTrack={{ id: 1, title: 'Song' }}
          onExpand={onExpand}
          onDismiss={onDismiss}
          isPlayerVisible={false}
          currentUser={{ id: 1, is_authenticated: true }}
          onOpenAuthModal={jest.fn()}
        />,
      );
    });

    const root = renderer.root;
    expect(capturedNavigatorProps.screenOptions.lazy).toBe(false);
    expect(capturedNavigatorProps.screenOptions.detachInactiveScreens).toBe(
      false,
    );
    expect(capturedNavigatorProps.screenOptions.headerShown).toBe(false);
    expect(capturedScreens).toHaveLength(3);

    // Home header stays transparent and overlaid
    const headerSafeArea = root.findByProps({ testID: 'safe-area-header' });
    expect(StyleSheet.flatten(headerSafeArea.props.style)).toMatchObject({
      backgroundColor: 'transparent',
      position: 'absolute',
    });

    // Floating dock uses GlassSurface variant="chrome" with spacing.lg horizontal padding
    const dockOuter = root.findByProps({ testID: 'floating-tab-bar' });
    expect(dockOuter.props.pointerEvents).toBe('box-none');
    expect(StyleSheet.flatten(dockOuter.props.style)).toMatchObject({
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.sm,
    });

    const dockGlass = root
      .findAllByType(GlassSurface)
      .find((node) => node.props.testID === 'floating-dock-surface');
    expect(dockGlass).toBeTruthy();
    expect(dockGlass.props.variant).toBe('chrome');
    expect(dockGlass.props.interactive).toBe(true);

    // GestureDetector wraps the dock with tabBarSwipeGesture
    const gestureDetector = root.findByProps({
      testID: 'dock-gesture-detector',
    });
    act(() =>
      gestureDetector.props.gesture.endHandler({
        translationY: -60,
        velocityY: 0,
      }),
    );
    act(() =>
      gestureDetector.props.gesture.endHandler({
        translationY: 60,
        velocityY: 0,
      }),
    );
    expect(onExpand).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);

    // Active tab (Home) is selected with theme accent and accentSoft pill
    const homeTab = root.findByProps({ testID: 'tab-button-home' });
    const searchTab = root.findByProps({ testID: 'tab-button-search' });
    const libraryTab = root.findByProps({ testID: 'tab-button-library' });

    expect(homeTab.props.accessibilityRole).toBe('tab');
    expect(homeTab.props.accessibilityState).toEqual({ selected: true });
    expect(homeTab.props.accessibilityLabel).toBe('Home');
    expect(searchTab.props.accessibilityState).toEqual({ selected: false });
    expect(searchTab.props.accessibilityLabel).toBe('Search');
    expect(libraryTab.props.accessibilityState).toEqual({ selected: false });
    expect(libraryTab.props.accessibilityLabel).toBe('Library');

    const homeLabel = homeTab.findByType(Text);
    const searchLabel = searchTab.findByType(Text);
    expect(StyleSheet.flatten(homeLabel.props.style).color).toBe(
      DEFAULT_ACCENT,
    );
    expect(StyleSheet.flatten(searchLabel.props.style).color).toBe(
      palette.textSecondary,
    );

    const activePill = root.findByProps({ testID: 'floating-dock-active-pill' });
    expect(StyleSheet.flatten(activePill.props.style).backgroundColor).toBe(
      deriveAccent(DEFAULT_ACCENT).accentSoft,
    );

    await act(async () => renderer.unmount());
  });

  it('switches tabs with motion.spring pill animation, haptics, scroll-to-top, and theme accent inside ThemeProvider', async () => {
    const scrollListener = jest.fn();
    const sub = DeviceEventEmitter.addListener(
      'PUUK_SCROLL_TO_TOP_HOME',
      scrollListener,
    );
    const customAccent = '#5AC8FA';

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider>
          <MainTabsScreen
            tracks={[]}
            isPlaying={false}
            currentTrack={null}
            isPlayerVisible={false}
            currentUser={{ id: 1, is_authenticated: true }}
            onOpenAuthModal={jest.fn()}
          />
        </ThemeProvider>,
      );
    });

    await act(async () => updateSetting('accentColor', customAccent));

    // Without currentTrack, dock clears home indicator inset (34pt)
    const dockOuter = renderer.root.findByProps({ testID: 'floating-tab-bar' });
    expect(StyleSheet.flatten(dockOuter.props.style).paddingBottom).toBe(34);

    // Repeat tap on active Home tab emits scroll-to-top + haptics
    const homeTab = renderer.root.findByProps({ testID: 'tab-button-home' });
    await act(async () => homeTab.props.onPress());
    expect(scrollListener).toHaveBeenCalledTimes(1);
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);

    // Tap Search tab switches selected tab, animates pill with motion.spring, and makes header solid
    mockWithSpring.mockClear();
    const searchTab = renderer.root.findByProps({ testID: 'tab-button-search' });
    await act(async () => searchTab.props.onPress());

    expect(
      renderer.root.findByProps({ testID: 'tab-button-search' }).props
        .accessibilityState,
    ).toEqual({ selected: true });
    expect(
      renderer.root.findByProps({ testID: 'tab-button-home' }).props
        .accessibilityState,
    ).toEqual({ selected: false });
    expect(mockWithSpring).toHaveBeenCalledWith(
      1,
      expect.objectContaining(motion.spring),
    );

    const searchLabel = renderer.root
      .findByProps({ testID: 'tab-button-search' })
      .findByType(Text);
    expect(StyleSheet.flatten(searchLabel.props.style).color).toBe(customAccent);

    const pillStyle = StyleSheet.flatten(
      renderer.root.findByProps({ testID: 'floating-dock-active-pill' }).props
        .style,
    );
    expect(pillStyle.backgroundColor).toBe(
      deriveAccent(customAccent).accentSoft,
    );

    const headerSafeArea = renderer.root.findByProps({
      testID: 'safe-area-header',
    });
    // The header floats over every tab; Search and Library scenes start below it.
    expect(StyleSheet.flatten(headerSafeArea.props.style)).toMatchObject({
      backgroundColor: palette.background,
      position: 'absolute',
    });
    const searchScene = capturedScreens.find((screen) => screen.props.name === 'Search');
    expect(StyleSheet.flatten(searchScene.props.options.sceneStyle).paddingTop).toBeGreaterThan(47);

    sub.remove();
    await act(async () => renderer.unmount());
  });

  it('uses one adaptive interactive native surface with a non-intercepting selection lens', async () => {
    isLiquidGlassAvailable.mockReturnValueOnce(true);
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider>
          <FloatingTabBar
            state={{
              index: 1,
              routes: [
                { key: 'a', name: 'Home' },
                { key: 'b', name: 'Search' },
              ],
            }}
            descriptors={{}}
            navigation={{}}
          />
        </ThemeProvider>,
      );
    });
    const glasses = renderer.root
      .findAllByType(View)
      .filter((v) => v.props.glassEffectStyle);
    expect(glasses).toHaveLength(1);
    expect(glasses[0].props).toMatchObject({
      glassEffectStyle: 'regular',
      colorScheme: 'auto',
      isInteractive: true,
    });
    const track = renderer.root.findByProps({ accessibilityRole: 'tablist' });
    act(() =>
      track.props.onLayout({ nativeEvent: { layout: { width: 280 } } }),
    );
    const lens = renderer.root.findByProps({
      testID: 'floating-dock-active-pill',
    });
    expect(lens.props.pointerEvents).toBe('none');
    expect(StyleSheet.flatten(lens.props.style)).toMatchObject({
      width: 140,
      transform: [{ translateX: 140 }, { scaleX: 1 }],
    });
    act(() => renderer.unmount());
  });

  it('switches to the neighbouring tab on a decisive horizontal swipe', async () => {
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <MainTabsScreen
          tracks={[]}
          isPlaying={false}
          currentTrack={null}
          isPlayerVisible={false}
          currentUser={{ id: 1, is_authenticated: true }}
          onOpenAuthModal={jest.fn()}
        />,
      );
    });
    const swipe = () =>
      renderer.root.findByProps({ testID: 'content-swipe-detector' }).props
        .gesture;
    const selected = (name) =>
      renderer.root.findByProps({ testID: `tab-button-${name}` }).props
        .accessibilityState.selected;

    expect(swipe().isEnabled).toBe(true);

    // A short drag is not a decision.
    await act(async () => swipe().endHandler({ translationX: -30, velocityX: -100 }));
    expect(selected('home')).toBe(true);

    // Swipe left: next tab. Swipe right: back.
    await act(async () => swipe().endHandler({ translationX: -120, velocityX: -200 }));
    expect(selected('search')).toBe(true);
    await act(async () => swipe().endHandler({ translationX: 20, velocityX: 900 }));
    expect(selected('home')).toBe(true);

    // No tab before the first one.
    await act(async () => swipe().endHandler({ translationX: 140, velocityX: 0 }));
    expect(selected('home')).toBe(true);

    await act(async () => renderer.unmount());
  });

  it('disables tab swipes while the full player is open', async () => {
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <MainTabsScreen
          tracks={[]}
          isPlaying={false}
          currentTrack={null}
          isPlayerVisible={true}
          currentUser={{ id: 1, is_authenticated: true }}
          onOpenAuthModal={jest.fn()}
        />,
      );
    });
    expect(
      renderer.root.findByProps({ testID: 'content-swipe-detector' }).props
        .gesture.isEnabled,
    ).toBe(false);
    await act(async () => renderer.unmount());
  });

  it('skips pill spring animation under Reduce Motion, blocks pointerEvents when player is visible, and reports tabBar height', async () => {
    mockReducedMotion = true;
    const onHeightChange = jest.fn();
    const mockNav = {
      emit: jest.fn(() => ({ defaultPrevented: false })),
      navigate: jest.fn(),
    };
    const routes = [
      { key: 'Home', name: 'Home' },
      { key: 'Search', name: 'Search' },
      { key: 'Library', name: 'Library' },
    ];
    const descriptors = {
      Home: { options: { tabBarLabel: 'Home' } },
      Search: { options: { tabBarLabel: 'Search' } },
      Library: { options: { tabBarLabel: 'Library' } },
    };

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <BottomTabBarHeightCallbackContext.Provider value={onHeightChange}>
          <FloatingTabBar
            state={{ index: 0, routes }}
            descriptors={descriptors}
            navigation={mockNav}
            isPlayerVisible={true}
            bottomPadding={12}
          />
        </BottomTabBarHeightCallbackContext.Provider>,
      );
    });

    const dockOuter = renderer.root.findByProps({ testID: 'floating-tab-bar' });
    expect(dockOuter.props.pointerEvents).toBe('none');

    act(() => {
      dockOuter.props.onLayout({ nativeEvent: { layout: { height: 70 } } });
    });
    expect(onHeightChange).toHaveBeenCalledWith(70);

    mockWithSpring.mockClear();
    await act(async () => {
      renderer.update(
        <BottomTabBarHeightCallbackContext.Provider value={onHeightChange}>
          <FloatingTabBar
            state={{ index: 2, routes }}
            descriptors={descriptors}
            navigation={mockNav}
            isPlayerVisible={false}
            bottomPadding={12}
          />
        </BottomTabBarHeightCallbackContext.Provider>,
      );
    });

    // Under Reduce Motion, pill jumps directly to tab 2 without spring animation
    expect(mockWithSpring).not.toHaveBeenCalled();
    expect(
      renderer.root.findByProps({ testID: 'floating-tab-bar' }).props
        .pointerEvents,
    ).toBe('box-none');
    expect(
      renderer.root.findByProps({ testID: 'tab-button-library' }).props
        .accessibilityState,
    ).toEqual({ selected: true });

    await act(async () => renderer.unmount());
  });
});
