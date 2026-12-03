import { useTranslation } from '../shared/localization/useLanguage';
import React, {
  useState,
  useEffect,
  useCallback,
  useContext,
  useMemo,
  useRef,
} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  DeviceEventEmitter,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { SymbolView } from 'expo-symbols';
import * as Haptics from 'expo-haptics';
import {
  createBottomTabNavigator,
  BottomTabBarHeightCallbackContext,
} from '@react-navigation/bottom-tabs';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useReducedMotion,
  withSpring,
  withTiming,
  runOnJS,
  Easing,
  ReduceMotion,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import AppHeader from '../shared/components/AppHeader';
import HomeScreen from '../features/catalog/HomeScreen';
import SearchScreen from '../features/search/SearchScreen';
import LibraryScreen from '../features/library/LibraryScreen';
import { getSettings, addSettingsListener } from '../shared/storage/settings';
import { GlassSurface, useTheme, useThemedStyles } from '../shared/theme';

const Tab = createBottomTabNavigator();
const DOCK_HEIGHT = 58;
const TAB_ICON_SIZE = 22;

const useSafeReducedMotion =
  typeof useReducedMotion === 'function' ? useReducedMotion : () => false;

const createStyles = ({ colors, radii, spacing, typography }) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    headerBase: {
      zIndex: 10,
    },
    headerHome: {
      backgroundColor: 'transparent',
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
    },
    headerSolid: {
      backgroundColor: colors.background,
      position: 'relative',
    },
    tabsHost: {
      flex: 1,
    },
    dockOuter: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      paddingHorizontal: spacing.lg,
    },
    dockGestureTarget: {
      width: '100%',
    },
    dockCapsule: {
      width: '100%',
      height: DOCK_HEIGHT,
      padding: spacing.xxs,
    },
    tabsTrack: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      position: 'relative',
    },
    activePill: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: 0,
      borderRadius: radii.full,
      backgroundColor: colors.accentSoft,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.accentGlow,
    },
    tabButton: {
      flex: 1,
      height: '100%',
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
      borderRadius: radii.full,
    },
    tabLabel: {
      ...typography.caption,
      textTransform: 'none',
      letterSpacing: 0.1,
      fontWeight: '500',
    },
    tabLabelActive: {
      fontWeight: '600',
    },
  });

export function FloatingTabBar({
  state,
  descriptors,
  navigation,
  tabBarSwipeGesture,
  isPlayerVisible,
  bottomPadding,
}) {
  const { colors, motion, reduceMotion } = useTheme();
  const styles = useThemedStyles(createStyles);
  const initialReduceMotion = useReducedMotion();
  const reducedMotion = reduceMotion ?? initialReduceMotion;
  const onHeightChange = useContext(BottomTabBarHeightCallbackContext);

  const tabCount = Math.max(1, state.routes.length);
  const activeIndexShared = useSharedValue(state.index);
  const trailingIndex = useSharedValue(state.index);
  const [trackWidth, setTrackWidth] = useState(0);
  const slotWidth = trackWidth / tabCount;

  useEffect(() => {
    if (reducedMotion) {
      activeIndexShared.value = state.index;
      trailingIndex.value = state.index;
      return;
    }
    activeIndexShared.value = withSpring(state.index, {
      ...motion.spring,
      reduceMotion: ReduceMotion?.System ?? 'system',
    });
    trailingIndex.value = withSpring(state.index, {
      ...motion.spring,
      mass: motion.spring.mass * 1.4,
      reduceMotion: ReduceMotion?.System ?? 'system',
    });
  }, [
    state.index,
    reducedMotion,
    motion.spring,
    activeIndexShared,
    trailingIndex,
  ]);

  const handleOuterLayout = useCallback(
    (event) => {
      const measuredHeight = event?.nativeEvent?.layout?.height;
      if (typeof measuredHeight === 'number' && measuredHeight > 0) {
        onHeightChange?.(measuredHeight);
      }
    },
    [onHeightChange],
  );

  const handleTrackLayout = useCallback((event) => {
    const measuredWidth = event?.nativeEvent?.layout?.width;
    if (typeof measuredWidth === 'number' && measuredWidth > 0) {
      setTrackWidth((prev) =>
        Math.abs(prev - measuredWidth) < 0.5 ? prev : measuredWidth,
      );
    }
  }, []);

  // The trailing edge catches up to the leading edge, including on reversal.
  // Both springs settle; no animation runs while the selected tab is at rest.
  const pillAnimatedStyle = useAnimatedStyle(() => {
    const lead = activeIndexShared.value;
    const lag = Math.max(-0.2, Math.min(0.2, trailingIndex.value - lead));
    return {
      transform: [
        { translateX: (lead + lag / 2) * slotWidth },
        { scaleX: 1 + Math.abs(lag) },
      ],
    };
  }, [slotWidth]);

  const dockSurface = (
    <View collapsable={false} style={styles.dockGestureTarget}>
      <GlassSurface
        variant="chrome"
        interactive
        style={styles.dockCapsule}
        testID="floating-dock-surface"
      >
        <View
          accessibilityRole="tablist"
          style={styles.tabsTrack}
          onLayout={handleTrackLayout}
        >
          <Animated.View
            pointerEvents="none"
            style={[
              styles.activePill,
              slotWidth > 0
                ? { width: slotWidth }
                : {
                    // Before the first layout: a static slot, no animation.
                    width: `${100 / tabCount}%`,
                    left: `${(state.index * 100) / tabCount}%`,
                  },
              pillAnimatedStyle,
            ]}
            testID="floating-dock-active-pill"
          />
          {state.routes.map((route, index) => {
            const focused = index === state.index;
            const { options = {} } = descriptors[route.key] || {};
            const label =
              typeof options.tabBarLabel === 'string'
                ? options.tabBarLabel
                : typeof options.title === 'string'
                  ? options.title
                  : route.name;
            const tintColor = focused
              ? colors.chromeAccent
              : colors.chromeSecondary;

            const onPress = () => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });

              if (!focused && !event?.defaultPrevented) {
                navigation.navigate(route.name, route.params);
              }
            };

            const onLongPress = () => {
              navigation.emit({
                type: 'tabLongPress',
                target: route.key,
              });
            };

            return (
              <TouchableOpacity
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
                testID={
                  options.tabBarButtonTestID ||
                  `tab-button-${route.name.toLowerCase()}`
                }
                onPress={onPress}
                onLongPress={onLongPress}
                activeOpacity={0.75}
                style={styles.tabButton}
              >
                {options.tabBarIcon?.({
                  focused,
                  color: tintColor,
                  size: TAB_ICON_SIZE,
                })}
                <Text
                  style={[
                    styles.tabLabel,
                    focused && styles.tabLabelActive,
                    { color: tintColor },
                  ]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.3}
                >
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </GlassSurface>
    </View>
  );

  return (
    <View
      style={[styles.dockOuter, { paddingBottom: bottomPadding }]}
      pointerEvents={isPlayerVisible ? 'none' : 'box-none'}
      onLayout={handleOuterLayout}
      testID="floating-tab-bar"
    >
      {tabBarSwipeGesture ? (
        <GestureDetector gesture={tabBarSwipeGesture}>
          {dockSurface}
        </GestureDetector>
      ) : (
        dockSurface
      )}
    </View>
  );
}

const MainTabsScreen = React.memo(function MainTabsScreen({
  tracks,
  isPlaying,
  currentTrack,
  playTrack,
  playTrackList,
  startWave,
  isModalOpen,
  setTrackToManage,
  currentUser,
  onOpenAuthModal,
  expandProgress,
  isPlayerVisible,
  onExpand,
  dismissProgress,
  dismissDragY,
  onDismiss,
  onLoadMoreTracks,
  hasMoreTracks,
  isLoadingMoreTracks,
  onRefreshTracks,
  syncStatus,
  onRetry,
}) {
  const translate = useTranslation();
  const { colors, spacing, motion } = useTheme();
  const styles = useThemedStyles(createStyles);
  const isFocused = useIsFocused();
  const [activeTab, setActiveTab] = useState('Home');
  const [hapticsEnabled, setHapticsEnabled] = useState(
    () => getSettings().hapticsEnabled ?? true,
  );

  useEffect(() => {
    const unsub = addSettingsListener((s) => {
      if (typeof s.hapticsEnabled === 'boolean')
        setHapticsEnabled(s.hapticsEnabled);
    });
    return unsub;
  }, []);

  const handleTabPress = useCallback(
    (tabName) => {
      if (hapticsEnabled) {
        Haptics.selectionAsync().catch(() => {});
      }
      if (activeTab === tabName) {
        DeviceEventEmitter.emit(`PUUK_SCROLL_TO_TOP_${tabName.toUpperCase()}`);
      }
      setActiveTab(tabName);
    },
    [activeTab, hapticsEnabled],
  );

  const handleCreatePlaylist = useCallback(() => {
    DeviceEventEmitter.emit('PUUK_CREATE_PLAYLIST');
  }, []);

  const renderHome = useCallback(
    (tabProps) => (
      <HomeScreen
        {...tabProps}
        isVisible={
          isFocused && !isModalOpen && !isPlayerVisible && activeTab === 'Home'
        }
        tracks={tracks}
        isPlaying={isPlaying}
        currentTrack={currentTrack}
        onPlayTrack={playTrack}
        onPlayTrackList={playTrackList}
        onStartWave={startWave}
        onPressEllipsis={setTrackToManage}
        currentUser={currentUser}
        onOpenAuthModal={onOpenAuthModal}
        accentColor={colors.accent}
        onLoadMoreTracks={onLoadMoreTracks}
        hasMoreTracks={hasMoreTracks}
        isLoadingMoreTracks={isLoadingMoreTracks}
        onRefreshTracks={onRefreshTracks}
      />
    ),
    [
      isFocused,
      isModalOpen,
      isPlayerVisible,
      activeTab,
      tracks,
      isPlaying,
      currentTrack,
      playTrack,
      playTrackList,
      startWave,
      setTrackToManage,
      currentUser,
      onOpenAuthModal,
      colors.accent,
      onLoadMoreTracks,
      hasMoreTracks,
      isLoadingMoreTracks,
      onRefreshTracks,
    ],
  );

  const renderSearch = useCallback(
    (tabProps) => (
      <SearchScreen
        {...tabProps}
        isPlaying={isPlaying}
        currentTrack={currentTrack}
        onPlayTrack={playTrack}
        onAddToPlaylist={setTrackToManage}
        onPressEllipsis={setTrackToManage}
        currentUser={currentUser}
        onOpenAuthModal={onOpenAuthModal}
      />
    ),
    [
      isPlaying,
      currentTrack,
      playTrack,
      setTrackToManage,
      currentUser,
      onOpenAuthModal,
    ],
  );

  const renderLibrary = useCallback(
    (tabProps) => (
      <LibraryScreen
        {...tabProps}
        key={currentUser?.id ?? 'guest'}
        isActive={isFocused && activeTab === 'Library'}
        isPlaying={isPlaying}
        currentTrack={currentTrack}
        onPlayTrack={playTrack}
        onPressEllipsis={setTrackToManage}
        currentUser={currentUser}
      />
    ),
    [
      isFocused,
      activeTab,
      isPlaying,
      currentTrack,
      playTrack,
      setTrackToManage,
      currentUser,
    ],
  );

  const insets = useSafeAreaInsets();
  const dockBottomPadding = currentTrack
    ? spacing.sm
    : Math.max(insets?.bottom || 0, spacing.md);
  const dockTotalHeight = DOCK_HEIGHT + dockBottomPadding;

  const tabBarSwipeGesture = useMemo(() => {
    const expandSpring = motion.spring;
    return Gesture.Pan()
      .activeOffsetY([-8, 8])
      .onUpdate((event) => {
        'worklet';
        if (!currentTrack) return;
        if (event.translationY <= 0) {
          if (dismissDragY) dismissDragY.value = 0;
          if (expandProgress) {
            const prog = Math.min(1, Math.max(0, -event.translationY / 300));
            expandProgress.value = prog;
          }
        } else {
          if (expandProgress) expandProgress.value = 0;
          if (dismissDragY) {
            dismissDragY.value = Math.max(0, event.translationY);
          }
        }
      })
      .onEnd((event) => {
        'worklet';
        if (!currentTrack) return;
        if (event.translationY < -35 || event.velocityY < -200) {
          if (dismissDragY) dismissDragY.value = 0;
          if (expandProgress) {
            expandProgress.value = withSpring(1, expandSpring);
          }
          if (onExpand) {
            runOnJS(onExpand)();
          }
        } else if (event.translationY > 40 || event.velocityY > 200) {
          if (dismissDragY) dismissDragY.value = 0;
          if (dismissProgress) {
            dismissProgress.value = withTiming(1, {
              duration: 250,
              easing: Easing.bezier(0.25, 1, 0.5, 1),
            });
          }
          if (onDismiss) {
            runOnJS(onDismiss)();
          }
        } else {
          if (expandProgress) {
            expandProgress.value = withTiming(0, {
              duration: 250,
              easing: Easing.bezier(0.25, 1, 0.5, 1),
            });
          }
          if (dismissDragY) {
            dismissDragY.value = withSpring(0, {
              damping: 24,
              stiffness: 240,
            });
          }
        }
      })
      .onFinalize((_event, success) => {
        'worklet';
        if (success) return;
        if (expandProgress) {
          expandProgress.value = withTiming(0, { duration: 250 });
        }
        if (dismissDragY) {
          dismissDragY.value = withSpring(0, { damping: 24, stiffness: 240 });
        }
      });
  }, [
    currentTrack,
    expandProgress,
    onExpand,
    dismissProgress,
    dismissDragY,
    onDismiss,
    motion.spring,
  ]);

  // Horizontal swipes on the content switch tabs. The latest tab navigation
  // and state come from the tab bar render, which always receives them.
  const tabNavigationRef = useRef(null);
  const reducedMotion = useSafeReducedMotion();
  const swipeToAdjacentTab = useCallback(
    (direction) => {
      const current = tabNavigationRef.current;
      if (!current) return;
      const { navigation, state } = current;
      const target = state.routes[state.index + direction];
      if (!target) return;
      if (hapticsEnabled) Haptics.selectionAsync().catch(() => {});
      navigation.navigate(target.name, target.params);
    },
    [hapticsEnabled],
  );
  const contentSwipeGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!isPlayerVisible && !isModalOpen)
        .activeOffsetX([-24, 24])
        .failOffsetY([-14, 14])
        .onEnd((event) => {
          'worklet';
          const { translationX, velocityX } = event;
          const decisive =
            Math.abs(translationX) > 70 || Math.abs(velocityX) > 650;
          if (!decisive) return;
          // Swipe left (negative) goes to the next tab, right to the previous.
          runOnJS(swipeToAdjacentTab)(translationX < 0 ? 1 : -1);
        }),
    [isPlayerVisible, isModalOpen, swipeToAdjacentTab],
  );

  const renderTabBar = useCallback(
    (tabBarProps) => {
      tabNavigationRef.current = {
        navigation: tabBarProps.navigation,
        state: tabBarProps.state,
      };
      return (
        <FloatingTabBar
          {...tabBarProps}
          tabBarSwipeGesture={tabBarSwipeGesture}
          isPlayerVisible={isPlayerVisible}
          bottomPadding={dockBottomPadding}
        />
      );
    },
    [tabBarSwipeGesture, isPlayerVisible, dockBottomPadding],
  );

  return (
    <View style={styles.container}>
      <SafeAreaView
        edges={['top']}
        style={[
          styles.headerBase,
          activeTab === 'Home' ? styles.headerHome : styles.headerSolid,
        ]}
        pointerEvents={activeTab === 'Home' ? 'box-none' : 'auto'}
      >
        <AppHeader
          activeTab={activeTab}
          currentUser={currentUser}
          onOpenAuthModal={onOpenAuthModal}
          onAddPlaylist={handleCreatePlaylist}
          syncStatus={syncStatus}
          onRetry={onRetry}
        />
      </SafeAreaView>
      <GestureDetector gesture={contentSwipeGesture}>
        <View style={styles.tabsHost} collapsable={false}>
          <Tab.Navigator
            tabBar={renderTabBar}
            screenOptions={{
              // Tabs slide in the direction of travel, for taps and swipes alike.
              animation: reducedMotion ? 'none' : 'shift',
              lazy: false,
              detachInactiveScreens: false,
              headerShown: false,
              safeAreaInsets: {
                bottom: currentTrack
                  ? spacing.xs
                  : insets?.bottom || spacing.md,
              },
              tabBarStyle: {
                height: dockTotalHeight,
                backgroundColor: 'transparent',
                borderTopWidth: 0,
                elevation: 0,
              },
              tabBarActiveTintColor: colors.accent,
              tabBarInactiveTintColor: colors.textSecondary,
            }}
          >
            <Tab.Screen
              name="Home"
              listeners={{
                tabPress: () => handleTabPress('Home'),
                focus: () => setActiveTab('Home'),
              }}
              options={{
                tabBarLabel: translate('home'),
                tabBarIcon: ({ focused, color, size = TAB_ICON_SIZE }) => (
                  <SymbolView
                    name={focused ? 'house.fill' : 'house'}
                    size={size}
                    tintColor={color}
                    fallback={
                      <Ionicons
                        name={focused ? 'home' : 'home-outline'}
                        color={color}
                        size={size}
                      />
                    }
                  />
                ),
              }}
            >
              {renderHome}
            </Tab.Screen>
            <Tab.Screen
              name="Search"
              listeners={{
                tabPress: () => handleTabPress('Search'),
                focus: () => setActiveTab('Search'),
              }}
              options={{
                tabBarLabel: translate('search'),
                tabBarIcon: ({ focused, color, size = TAB_ICON_SIZE }) => (
                  <SymbolView
                    name="magnifyingglass"
                    size={size}
                    weight={focused ? 'semibold' : 'regular'}
                    tintColor={color}
                    fallback={
                      <Ionicons
                        name={focused ? 'search' : 'search-outline'}
                        color={color}
                        size={size}
                      />
                    }
                  />
                ),
              }}
            >
              {renderSearch}
            </Tab.Screen>
            <Tab.Screen
              name="Library"
              listeners={{
                tabPress: () => handleTabPress('Library'),
                focus: () => setActiveTab('Library'),
              }}
              options={{
                tabBarLabel: translate('library'),
                tabBarIcon: ({ focused, color, size = TAB_ICON_SIZE }) => (
                  <SymbolView
                    name={focused ? 'square.stack.fill' : 'square.stack'}
                    size={size}
                    tintColor={color}
                    fallback={
                      <Ionicons
                        name={focused ? 'albums' : 'albums-outline'}
                        color={color}
                        size={size}
                      />
                    }
                  />
                ),
              }}
            >
              {renderLibrary}
            </Tab.Screen>
          </Tab.Navigator>
        </View>
      </GestureDetector>
    </View>
  );
});

export default MainTabsScreen;
