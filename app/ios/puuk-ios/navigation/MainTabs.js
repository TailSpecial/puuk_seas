import { useTranslation } from '../shared/localization/useLanguage';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, StyleSheet, DeviceEventEmitter } from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import {
  DarkTheme,
  ThemeProvider as NavigationThemeProvider,
  useIsFocused,
} from '@react-navigation/native';
import { createNativeBottomTabNavigator } from '@react-navigation/bottom-tabs/unstable';
import * as Haptics from 'expo-haptics';

import { experiment, tracingTabs, markTabTrace } from '../shared/diagnostics/tabTrace';
import AppHeader, { APP_HEADER_HEIGHT } from '../shared/components/AppHeader';
import TabContentPlaceholder from '../shared/components/TabContentPlaceholder';
import HomeScreen from '../features/catalog/HomeScreen';
import SearchScreen from '../features/search/SearchScreen';
import LibraryScreen from '../features/library/LibraryScreen';
import { getSettings, addSettingsListener } from '../shared/storage/settings';
import { useTheme, useThemedStyles } from '../shared/theme';

// The system tab bar: on iOS 26 it is Liquid Glass with the same draggable
// selection lens as UISegmentedControl.
const Tab = createNativeBottomTabNavigator();

const sfSymbol = (name, focusedName = name) => ({ focused }) => ({
  type: 'sfSymbol',
  name: focused ? focusedName : name,
});
const HOME_ICON = sfSymbol('house', 'house.fill');
const SEARCH_ICON = sfSymbol('magnifyingglass');
const LIBRARY_ICON = sfSymbol('square.stack', 'square.stack.fill');

const createStyles = ({ colors }) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      zIndex: 10,
      backgroundColor: 'transparent',
    },
    headerSolid: {
      backgroundColor: colors.background,
    },
    scene: {
      flex: 1,
      backgroundColor: colors.background,
    },
  });

function TabCommitTrace({ tab }) {
  React.useLayoutEffect(() => {
    markTabTrace('route-commit', { tab });
    const frame = requestAnimationFrame(() => markTabTrace('js-frame-after-commit', { tab }));
    return () => cancelAnimationFrame(frame);
  }, [tab]);
  return null;
}

// Let the navigator paint the selected tab before starting its first heavy render.
function useFirstTabFrame(focused) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!focused || ready) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setReady(true));
    });
    return () => cancelAnimationFrame(frame);
  }, [focused, ready]);
  return ready;
}

function HomeTab({ isCovered, ...props }) {
  const focused = useIsFocused();
  const ready = useFirstTabFrame(focused);
  const insets = useSafeAreaInsets();
  React.useLayoutEffect(() => {
    if (ready) markTabTrace('home-content-commit');
  }, [ready]);
  if (!ready) {
    return <TabContentPlaceholder heroHeight={insets.top + APP_HEADER_HEIGHT + 215} covers />;
  }
  return <HomeScreen {...props} isVisible={focused && !isCovered} />;
}

function LibraryTab(props) {
  const focused = useIsFocused();
  const ready = useFirstTabFrame(focused);
  return <LibraryScreen {...props} isActive={focused} canLoad={ready} />;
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
  isPlayerVisible,
  onLoadMoreTracks,
  hasMoreTracks,
  isLoadingMoreTracks,
  onRefreshTracks,
  syncStatus,
  onRetry,
  genreCatalog,
  genreCatalogLoading,
  genreCatalogError,
  genreOffline,
  onRetryGenreCatalog,
  onOpenGenreFamily,
  returningGenreId,
  onPlayGenre,
}) {
  const translate = useTranslation();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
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

  // Dark navigation theme: UIKit draws dark Liquid Glass and the scenes'
  // native containers stay black between tabs.
  const navigationTheme = useMemo(
    () => ({
      ...DarkTheme,
      colors: {
        ...DarkTheme.colors,
        primary: colors.accent,
        background: colors.background,
        card: colors.background,
        text: colors.textPrimary,
        border: colors.hairline,
      },
    }),
    [colors.accent, colors.background, colors.textPrimary, colors.hairline],
  );

  const screenListeners = useCallback(
    ({ route, navigation }) => ({
      tabPress: () => {
        if (tracingTabs) markTabTrace('tab-press', { tab: route.name, reselect: navigation.isFocused() });
        if (hapticsEnabled) Haptics.selectionAsync().catch(() => {});
        if (route.name !== 'Search' && navigation.isFocused()) {
          DeviceEventEmitter.emit(`PUUK_SCROLL_TO_TOP_${route.name.toUpperCase()}`);
        }
      },
    }),
    [hapticsEnabled],
  );

  const handleCreatePlaylist = useCallback(() => {
    DeviceEventEmitter.emit('PUUK_CREATE_PLAYLIST');
  }, []);

  // Search and Library start below the floating header; Home runs under it.
  const insetScene = useMemo(
    () => [styles.scene, { paddingTop: insets.top + APP_HEADER_HEIGHT }],
    [styles.scene, insets.top],
  );

  const renderHome = useCallback(
    (tabProps) => (
      <View style={styles.scene}>
        <HomeTab
          {...tabProps}
          isCovered={isModalOpen || isPlayerVisible}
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
      </View>
    ),
    [
      styles.scene,
      isModalOpen,
      isPlayerVisible,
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
      <View style={insetScene}>
        <SearchScreen
          {...tabProps}
          isPlaying={isPlaying}
          currentTrack={currentTrack}
          onPlayTrack={playTrack}
          onPressEllipsis={setTrackToManage}
          genreCatalog={genreCatalog}
          genreCatalogLoading={genreCatalogLoading}
          genreCatalogError={genreCatalogError}
          genreOffline={genreOffline}
          onRetryGenreCatalog={onRetryGenreCatalog}
          returningGenreId={returningGenreId}
          onOpenGenre={(item, source) => {
            const stack = tabProps.navigation.getParent();
            if (item.kind === 'style') {
              const parent = genreCatalog?.families?.find(family => family.id === item.parent_id) ?? null;
              stack?.navigate('GenreStyle', { style: item, parent });
            } else if (onOpenGenreFamily) {
              onOpenGenreFamily(item, source);
            } else {
              stack?.navigate('GenreFamily', { family: item });
            }
          }}
          onPlayGenre={onPlayGenre}
          isFocused={tabProps.navigation.isFocused()}
        />
      </View>
    ),
    [
      insetScene,
      isPlaying,
      currentTrack,
      playTrack,
      setTrackToManage,
      genreCatalog,
      genreCatalogLoading,
      genreCatalogError,
      genreOffline,
      onRetryGenreCatalog,
      onOpenGenreFamily,
      returningGenreId,
      onPlayGenre,
    ],
  );

  const renderLibrary = useCallback(
    (tabProps) => (
      <View style={insetScene}>
        <LibraryTab
          {...tabProps}
          key={currentUser?.id ?? 'guest'}
          isPlaying={isPlaying}
          currentTrack={currentTrack}
          onPlayTrack={playTrack}
          onPressEllipsis={setTrackToManage}
          currentUser={currentUser}
        />
      </View>
    ),
    [insetScene, isPlaying, currentTrack, playTrack, setTrackToManage, currentUser],
  );

  const renderLayout = ({ state, children }) => {
    const activeTab = state.routes[state.index].name;
    return (
      <View style={styles.container}>
        {children}
        {tracingTabs && <TabCommitTrace tab={activeTab} />}
        <SafeAreaView
          edges={['top']}
          pointerEvents={activeTab === 'Home' ? 'box-none' : 'auto'}
          style={[styles.header, activeTab !== 'Home' && styles.headerSolid]}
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
      </View>
    );
  };

  return (
    <NavigationThemeProvider value={navigationTheme}>
      <Tab.Navigator
        layout={renderLayout}
        screenListeners={screenListeners}
        screenOptions={{
          headerShown: false,
          lazy: false,
          tabBarActiveTintColor: colors.chromeAccent,
          // The mini player sits under the tab bar, so the bar keeps its size.
          tabBarMinimizeBehavior: 'none',
          // Screens pad themselves for the header and the tab bar.
          overrideScrollViewContentInsetAdjustmentBehavior: false,
        }}
      >
        <Tab.Screen
          name="Home"
          options={{ tabBarLabel: translate('home'), tabBarIcon: HOME_ICON }}
        >
          {renderHome}
        </Tab.Screen>
        <Tab.Screen
          name="Search"
          options={{
            lazy: experiment === 'lazy-search',
            tabBarLabel: translate('search'),
            tabBarIcon: SEARCH_ICON,
          }}
        >
          {renderSearch}
        </Tab.Screen>
        <Tab.Screen
          name="Library"
          options={{
            lazy: true,
            tabBarLabel: translate('library'),
            tabBarIcon: LIBRARY_ICON,
          }}
        >
          {renderLibrary}
        </Tab.Screen>
      </Tab.Navigator>
    </NavigationThemeProvider>
  );
});

export default MainTabsScreen;
