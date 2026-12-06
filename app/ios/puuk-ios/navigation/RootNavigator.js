import React from 'react';
import { useWindowDimensions } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import MainTabsScreen from './MainTabs';
import AlbumScreen from '../features/albums/AlbumScreen';
import AlbumEditScreen from '../features/albums/AlbumEditScreen';
import PlaylistScreen from '../features/playlists/PlaylistScreen';
import PlaylistEditScreen from '../features/playlists/PlaylistEditScreen';
import DownloadedScreen from '../features/downloads/DownloadedScreen';
import TrackEditScreen from '../features/library/TrackEditScreen';
import ListeningHistoryScreen from '../features/library/ListeningHistoryScreen';
import { LibraryListeningProvider } from '../features/library/LibraryListeningContext';
import SearchTracksScreen from '../features/search/SearchTracksScreen';
import { SearchHistoryProvider } from '../features/search/useSearchHistory';
import { TrackSwipeEdgesContext } from '../shared/components/TrackCard';
import { trackListBackGestureRange } from '../shared/components/trackSwipeMotion';
import { SERVER_URL } from '../shared/api/api';
import { useTranslation } from '../shared/localization/useLanguage';
import ArtistScreen from '../features/artists/ArtistScreen';
import ArtistCreditBulkScreen from '../features/artists/ArtistCreditBulkScreen';
import ArtistArtworkEditScreen from '../features/artists/ArtistArtworkEditScreen';

import EqualizerScreen from '../features/equalizer/EqualizerScreen';
import SettingsScreen from '../features/auth/SettingsScreen';
import AppearanceScreen from '../features/auth/AppearanceScreen';
import AccountScreen from '../features/auth/AccountScreen';
import { OfflineSettingsScreen } from '../features/auth/OfflineSettings';

const Stack = createNativeStackNavigator();

function trackListLayout({ children }) {
  return <TrackSwipeEdgesContext.Provider value={true}>{children}</TrackSwipeEdgesContext.Provider>;
}

const RootNavigator = React.memo(function RootNavigator({
  tracks,
  isPlaying,
  currentTrack,
  playTrack,
  playTrackList,
  startWave,
  isModalOpen,
  setTrackToManage,
  onAddToPlaylist,
  onEditTrack,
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
  const { width } = useWindowDimensions();
  // The full-screen pop starts between the row actions. iOS also has a separate screen-edge pop.
  const trackListOptions = React.useMemo(() => ({
    fullScreenGestureEnabled: true,
    gestureResponseDistance: trackListBackGestureRange(width),
  }), [width]);
  const screens = (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="MainTabs">
        {(props) => (
          <MainTabsScreen
            {...props}
            tracks={tracks}
            isPlaying={isPlaying}
            currentTrack={currentTrack}
            playTrack={playTrack}
            playTrackList={playTrackList}
            startWave={startWave}
            isModalOpen={isModalOpen}
            setTrackToManage={setTrackToManage}
            currentUser={currentUser}
            onOpenAuthModal={onOpenAuthModal}
            expandProgress={expandProgress}
            isPlayerVisible={isPlayerVisible}
            onExpand={onExpand}
            dismissProgress={dismissProgress}
            dismissDragY={dismissDragY}
            onDismiss={onDismiss}
            onLoadMoreTracks={onLoadMoreTracks}
            hasMoreTracks={hasMoreTracks}
            isLoadingMoreTracks={isLoadingMoreTracks}
            onRefreshTracks={onRefreshTracks}
            syncStatus={syncStatus}
            onRetry={onRetry}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="Settings">
        {(props) => <SettingsScreen {...props} currentUser={currentUser} />}
      </Stack.Screen>
      <Stack.Screen name="Appearance" component={AppearanceScreen} />
      <Stack.Screen name="Account">
        {(props) => <AccountScreen {...props} currentUser={currentUser} />}
      </Stack.Screen>
      <Stack.Screen name="Equalizer" component={EqualizerScreen} />
      <Stack.Screen name="OfflineSettings" component={OfflineSettingsScreen} />
      <Stack.Screen name="ArtistCreditBulk">
        {(props) => (
          <ArtistCreditBulkScreen {...props} currentUser={currentUser} />
        )}
      </Stack.Screen>
      <Stack.Screen name="ArtistEdit">
        {(props) => (
          <ArtistArtworkEditScreen {...props} currentUser={currentUser} />
        )}
      </Stack.Screen>
      <Stack.Screen name="AlbumEdit" component={AlbumEditScreen} />
      <Stack.Screen name="PlaylistEdit">
        {(props) => <PlaylistEditScreen {...props} currentUser={currentUser} />}
      </Stack.Screen>
      <Stack.Screen
        name="TrackEdit"
        component={TrackEditScreen}
        options={{ presentation: 'fullScreenModal' }}
      />
      <Stack.Group screenLayout={trackListLayout} screenOptions={trackListOptions}>
        <Stack.Screen name="Album">
          {(props) => (
            <AlbumScreen
              {...props}
              onPlayTrackList={playTrackList}
              onPressEllipsis={setTrackToManage}
            />
          )}
        </Stack.Screen>
        <Stack.Screen name="ArtistDetail">
          {(props) => (
            <ArtistScreen
              {...props}
              currentUser={currentUser}
              onPlayTrack={playTrack}
              onPlayTrackList={playTrackList}
              onPressEllipsis={setTrackToManage}
            />
          )}
        </Stack.Screen>
        <Stack.Screen name="Playlist">
          {(props) => (
            <PlaylistScreen
              {...props}
              currentUser={currentUser}
              onPlayTrackList={playTrackList}
              onAddToPlaylist={onAddToPlaylist}
              onEditTrack={onEditTrack}
            />
          )}
        </Stack.Screen>
        <Stack.Screen name="Downloaded">
          {(props) => <DownloadedScreen {...props} isCovered={isModalOpen || isPlayerVisible} onPlayTrackList={playTrackList} />}
        </Stack.Screen>
        <Stack.Screen name="ListeningHistory" options={{
          headerShown: true,
          title: translate('recentlyPlayed'),
          headerStyle: { backgroundColor: '#000' },
          headerTintColor: '#F6F6F6',
          headerBackButtonDisplayMode: 'minimal',
          headerShadowVisible: false,
        }}>
          {() => (
            <ListeningHistoryScreen
              userId={currentUser?.id}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              onPlayTrack={playTrack}
              onPressEllipsis={setTrackToManage}
            />
          )}
        </Stack.Screen>
        <Stack.Screen name="SearchTracks" options={{
          headerShown: true,
          title: translate('searchAllTracks'),
          headerStyle: { backgroundColor: '#000' },
          headerTintColor: '#F6F6F6',
          headerBackButtonDisplayMode: 'minimal',
          headerShadowVisible: false,
        }}>
          {(props) => (
            <SearchTracksScreen
              {...props}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              onPlayTrack={playTrack}
              onPressEllipsis={setTrackToManage}
            />
          )}
        </Stack.Screen>
      </Stack.Group>
    </Stack.Navigator>
  );
  return (
    <LibraryListeningProvider key={currentUser?.id ?? 'guest'} userId={currentUser?.id}>
      <SearchHistoryProvider key={SERVER_URL} userId={currentUser?.id} serverUrl={SERVER_URL}>
        {screens}
      </SearchHistoryProvider>
    </LibraryListeningProvider>
  );
});

export default RootNavigator;
