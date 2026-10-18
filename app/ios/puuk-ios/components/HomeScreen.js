import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  FlatList,
  Alert,
  ActionSheetIOS,
  DeviceEventEmitter,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  withSequence,
  withDelay,
  withSpring,
  Easing,
  FadeInDown,
  FadeInRight,
} from 'react-native-reanimated';

import CoverImage from './CoverImage';
import { authFetch, SERVER_URL } from '../utils/api';
import { fetchCatalogWithCache, removeCachedCatalog } from '../utils/apiCache';
import { getSettings, addSettingsListener, t } from '../utils/settings';

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

// ─── My Wave Visualizer Bars ─────────────────────────────────────────
const WaveGradientBar = ({ index, isActive, accentColor }) => {
  const height = useSharedValue(24);

  useEffect(() => {
    if (isActive) {
      height.value = withDelay(
        index * 120,
        withRepeat(
          withSequence(
            withTiming(45 + (index % 4) * 15, {
              duration: 450 + (index % 3) * 180,
              easing: Easing.inOut(Easing.quad),
            }),
            withTiming(14 + (index % 3) * 10, {
              duration: 500 + (index % 2) * 150,
              easing: Easing.inOut(Easing.quad),
            })
          ),
          -1,
          true
        )
      );
    } else {
      height.value = withTiming(16 + (index % 3) * 6, { duration: 600 });
    }
  }, [isActive, index]);

  const animatedStyle = useAnimatedStyle(() => ({
    height: height.value,
  }));

  // Alternate gradient colors for visualizer (Yandex yellow & coral/amber tones)
  const barColors = ['#FFCC00', '#FFA000', '#FF7A00', '#FF3B30', '#FFCC00', '#FFD633'];
  const barColor = barColors[index % barColors.length];

  return (
    <Animated.View
      style={[
        {
          width: 5,
          borderRadius: 3,
          backgroundColor: barColor,
          marginHorizontal: 3,
          opacity: isActive ? 0.95 : 0.45,
        },
        animatedStyle,
      ]}
    />
  );
};

const WaveVisualizer = ({ isActive, accentColor }) => (
  <View style={styles.waveVisualizerContainer}>
    {Array.from({ length: 8 }).map((_, i) => (
      <WaveGradientBar key={i} index={i} isActive={isActive} accentColor={accentColor} />
    ))}
  </View>
);

// ─── Section Header ─────────────────────────────────────────────────
const SectionHeader = ({ title, onPress, buttonText = "Все" }) => (
  <View style={styles.sectionHeader}>
    <Text style={styles.sectionTitle}>{title}</Text>
    {onPress && (
      <TouchableOpacity onPress={onPress} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
        <Text style={styles.sectionSeeAll}>{buttonText}</Text>
      </TouchableOpacity>
    )}
  </View>
);

// ─── Cards ──────────────────────────────────────────────────────────
const ItemCard = ({ item, onPress, index, isPlaylist, onLongPress }) => (
  <AnimatedTouchable
    entering={FadeInRight.delay(index * 45).duration(350)}
    style={styles.trackCard}
    activeOpacity={0.75}
    onPress={() => onPress(item)}
    onLongPress={() => onLongPress && onLongPress(item)}
  >
    <View style={styles.cardImageWrapper}>
      <CoverImage source={item.coverArt} style={styles.trackCardImage} />
      <View style={styles.cardPlayBadge}>
        <Ionicons name="play" size={14} color="#121214" style={{ marginLeft: 1 }} />
      </View>
    </View>
    <Text style={styles.trackCardTitle} numberOfLines={1}>
      {isPlaylist ? item.name : item.title}
    </Text>
    {!isPlaylist && (
      <Text style={styles.trackCardArtist} numberOfLines={1}>
        {item.album_artist || item.artist || 'Альбом'}
      </Text>
    )}
    {isPlaylist && (
      <Text style={styles.trackCardArtist} numberOfLines={1}>
        {item.track_count ? `${item.track_count} треков` : 'Плейлист'}
      </Text>
    )}
  </AnimatedTouchable>
);

const LibraryTrackRow = ({
  track,
  onPress,
  index,
  onPressEllipsis,
  isCurrentPlaying,
  isPlaying,
  accentColor,
  onToggleLike,
  isLiked,
}) => (
  <AnimatedTouchable
    entering={FadeInDown.delay(index * 20).duration(300)}
    style={[
      styles.libraryRow,
      isCurrentPlaying && {
        backgroundColor: '#1E1E24',
        borderLeftWidth: 3,
        borderLeftColor: accentColor || '#FFCC00',
      },
    ]}
    activeOpacity={0.7}
    onPress={() => onPress(track)}
  >
    <CoverImage source={track.coverArt} style={styles.libraryRowImage} />
    <View style={styles.libraryRowInfo}>
      <Text
        style={[
          styles.libraryRowTitle,
          isCurrentPlaying && { color: accentColor || '#FFCC00' },
        ]}
        numberOfLines={1}
      >
        {track.title}
      </Text>
      <Text style={styles.libraryRowArtist} numberOfLines={1}>
        {track.artist}
      </Text>
    </View>

    {isCurrentPlaying && isPlaying && (
      <Ionicons
        name="volume-high"
        size={18}
        color={accentColor || '#FFCC00'}
        style={{ marginRight: 10 }}
      />
    )}

    {onToggleLike && (
      <TouchableOpacity
        hitSlop={{ top: 12, bottom: 12, left: 10, right: 10 }}
        onPress={() => onToggleLike(track)}
        style={styles.rowActionBtn}
      >
        <Ionicons
          name={isLiked ? "heart" : "heart-outline"}
          size={20}
          color={isLiked ? (accentColor || '#FFCC00') : '#666'}
        />
      </TouchableOpacity>
    )}

    <TouchableOpacity
      hitSlop={{ top: 12, bottom: 12, left: 10, right: 12 }}
      onPress={() => onPressEllipsis && onPressEllipsis(track)}
      style={styles.rowActionBtn}
    >
      <Ionicons name="ellipsis-horizontal" size={18} color="#777" />
    </TouchableOpacity>
  </AnimatedTouchable>
);

// ─── Main HomeScreen Component ──────────────────────────────────────
export default function HomeScreen({
  tracks = [],
  isPlaying,
  currentTrack,
  onPlayTrack,
  onStartWave,
  navigation,
  onAddToPlaylist,
  onPressEllipsis,
  onToggleLike,
  currentUser,
  onOpenAuthModal,
  onLoadMoreTracks,
  hasMoreTracks,
  isLoadingMoreTracks,
  onRefreshTracks,
}) {
  const scrollViewRef = useRef(null);
  const scrollLockRef = useRef(false);
  const [albums, setAlbums] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [accentColor, setAccentColor] = useState(() => getSettings().accentColor || '#FFCC00');
  const [language, setLanguage] = useState(() => getSettings().language || 'ru');
  const [selectedVibe, setSelectedVibe] = useState('all');

  useEffect(() => {
    const unsub = addSettingsListener((s) => {
      if (s.accentColor) setAccentColor(s.accentColor);
      if (s.language) setLanguage(s.language);
    });
    return unsub;
  }, []);

  const isWaveActive = isPlaying && currentTrack != null;

  // Wave vibe options (inspired by Yandex Music)
  const vibes = [
    { id: 'all', label: language === 'ru' ? 'По настроению' : 'Mood', icon: 'sparkles' },
    { id: 'happy', label: language === 'ru' ? 'Бодрое' : 'Energizing', icon: 'flash' },
    { id: 'calm', label: language === 'ru' ? 'Спокойное' : 'Calm', icon: 'moon' },
    { id: 'favorites', label: language === 'ru' ? 'Моя музыка' : 'Favorites', icon: 'heart' },
    { id: 'new', label: language === 'ru' ? 'Незнакомое' : 'Discover', icon: 'compass' },
  ];

  const handleSelectVibe = (vibeId) => {
    try {
      Haptics.selectionAsync();
    } catch {}
    setSelectedVibe(vibeId);
    if (onStartWave) onStartWave();
  };

  const handleScroll = useCallback(
    (event) => {
      const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
      const isNearBottom =
        layoutMeasurement.height + contentOffset.y >= contentSize.height - 250;

      if (isNearBottom && hasMoreTracks && !isLoadingMoreTracks && typeof onLoadMoreTracks === 'function') {
        if (!scrollLockRef.current) {
          scrollLockRef.current = true;
          onLoadMoreTracks();
          setTimeout(() => {
            scrollLockRef.current = false;
          }, 500);
        }
      }
    },
    [hasMoreTracks, isLoadingMoreTracks, onLoadMoreTracks]
  );

  const libraryAbortRef = useRef(null);

  const fetchLibrary = useCallback(async (forceRefresh = false) => {
    if (!currentUser) {
      setAlbums([]);
      setPlaylists([]);
      setFavorites([]);
      return;
    }

    if (libraryAbortRef.current) {
      libraryAbortRef.current.abort();
    }
    const controller = new AbortController();
    libraryAbortRef.current = controller;

    try {
      await Promise.allSettled([
        fetchCatalogWithCache('/api/albums', {
          key: 'albums',
          userId: currentUser.id,
          serverUrl: SERVER_URL,
          forceRefresh,
          signal: controller.signal,
          onData: (data) => {
            if (!controller.signal.aborted) setAlbums(Array.isArray(data) ? data : []);
          },
        }),
        fetchCatalogWithCache('/api/playlists', {
          key: 'playlists',
          userId: currentUser.id,
          serverUrl: SERVER_URL,
          forceRefresh,
          signal: controller.signal,
          onData: (data) => {
            if (!controller.signal.aborted) setPlaylists(Array.isArray(data) ? data : []);
          },
        }),
        fetchCatalogWithCache('/api/favorites', {
          key: 'favorites',
          userId: currentUser.id,
          serverUrl: SERVER_URL,
          forceRefresh,
          signal: controller.signal,
          onData: (data) => {
            if (!controller.signal.aborted) setFavorites(Array.isArray(data) ? data : []);
          },
        }),
      ]);
    } catch (err) {
      if (err?.name !== 'AbortError') {
        console.warn('[HomeScreen] fetchLibrary error:', err);
      }
    }
  }, [currentUser]);

  useEffect(() => {
    fetchLibrary(false);
    return () => {
      if (libraryAbortRef.current) libraryAbortRef.current.abort();
    };
  }, [fetchLibrary]);

  const handleCreatePlaylist = () => {
    Alert.prompt(
      language === 'ru' ? 'Новый плейлист' : 'New Playlist',
      language === 'ru' ? 'Введите название' : 'Enter playlist name',
      [
        { text: language === 'ru' ? 'Отмена' : 'Cancel', style: 'cancel' },
        {
          text: language === 'ru' ? 'Создать' : 'Create',
          onPress: async (name) => {
            if (!name) return;
            try {
              const res = await authFetch('/api/playlists', {
                method: 'POST',
                body: { name },
              });
              if (res.ok) {
                await removeCachedCatalog('playlists', { userId: currentUser?.id, serverUrl: SERVER_URL });
                fetchLibrary(true);
              }
            } catch (e) {
              Alert.alert('Error', 'Failed to create playlist');
            }
          },
        },
      ]
    );
  };

  const handlePlaylistLongPress = (playlist) => {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: ['Cancel', 'Edit', 'Delete Playlist'],
        destructiveButtonIndex: 2,
        cancelButtonIndex: 0,
        title: playlist.name,
      },
      async (buttonIndex) => {
        if (buttonIndex === 1) {
          Alert.prompt(
            'Edit Playlist',
            'Enter new name',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Save',
                onPress: async (name) => {
                  if (!name) return;
                  try {
                    const res = await authFetch(`/api/playlists/${playlist.id}`, {
                      method: 'PATCH',
                      body: { name },
                    });
                    if (res.ok) {
                      await removeCachedCatalog('playlists', { userId: currentUser?.id, serverUrl: SERVER_URL });
                      fetchLibrary(true);
                    }
                  } catch (e) {
                    Alert.alert('Error', 'Failed to update playlist');
                  }
                },
              },
            ],
            'plain-text',
            playlist.name
          );
        } else if (buttonIndex === 2) {
          Alert.alert(
            'Delete Playlist?',
            `Are you sure you want to delete "${playlist.name}"?`,
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete',
                style: 'destructive',
                onPress: async () => {
                  try {
                    const res = await authFetch(`/api/playlists/${playlist.id}`, {
                      method: 'DELETE',
                    });
                    if (res.ok) {
                      await removeCachedCatalog('playlists', { userId: currentUser?.id, serverUrl: SERVER_URL });
                      fetchLibrary(true);
                    }
                  } catch (e) {
                    Alert.alert('Error', 'Failed to delete playlist');
                  }
                },
              },
            ]
          );
        }
      }
    );
  };

  const handleStartWave = useCallback(() => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}
    if (onStartWave) onStartWave();
  }, [onStartWave]);

  const quickAccessItems = useMemo(() => {
    const items = [];
    playlists.forEach(pl => {
      items.push({
        id: `pl-${pl.id}`,
        title: pl.name,
        coverArt: pl.coverArt,
        onPress: () => navigation.navigate('Playlist', { playlistId: pl.id, playlistName: pl.name }),
      });
    });
    albums.forEach(al => {
      items.push({
        id: `al-${al.id}`,
        title: al.title,
        coverArt: al.coverArt,
        onPress: () => navigation.navigate('Album', { albumId: al.id, albumTitle: al.title, coverArt: al.coverArt }),
      });
    });
    return items;
  }, [playlists, albums, navigation]);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('PUUK_SCROLL_TO_TOP_HOME', () => {
      scrollViewRef.current?.scrollTo({ y: 0, animated: true });
    });
    return () => sub.remove();
  }, []);

  return (
    <View style={styles.container}>
      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: currentTrack ? 110 : 80 },
        ]}
        showsVerticalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={32}
      >
        {/* ─── Spotify Category Chips ─── */}
        <View style={styles.topChipsRow}>
          {['Все', 'Музыка', 'Подкасты'].map((chip, idx) => (
            <TouchableOpacity
              key={chip}
              activeOpacity={0.8}
              style={[
                styles.topChip,
                idx === 0 && { backgroundColor: accentColor || '#FFCC00' },
              ]}
            >
              <Text
                style={[
                  styles.topChipText,
                  idx === 0 && { color: '#121214', fontWeight: '700' },
                ]}
              >
                {chip}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* ─── Yandex Music «Моя волна» (My Wave) Card ─── */}
        <Animated.View entering={FadeInDown.duration(600).springify()}>
          <View style={styles.waveCardOuter}>
            <LinearGradient
              colors={['#2A0845', '#581A8C', '#320B58', '#16052B']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.waveGradientBg}
            >
              {/* Header row */}
              <View style={styles.waveHeaderRow}>
                <View style={styles.waveTitleContainer}>
                  <View style={styles.waveBadge}>
                    <Ionicons name="sparkles" size={14} color="#FFCC00" style={{ marginRight: 6 }} />
                    <Text style={styles.waveBadgeText}>
                      {language === 'ru' ? 'МОЯ ВОЛНА' : 'MY WAVE'}
                    </Text>
                  </View>
                  <Text style={styles.waveSubTitle} numberOfLines={1}>
                    {isWaveActive
                      ? `${language === 'ru' ? 'Сейчас играет: ' : 'Now playing: '}${currentTrack?.artist || ''}`
                      : (language === 'ru' ? 'Бесконечный поток музыки' : 'Endless stream for your taste')}
                  </Text>
                </View>

                {/* Animated visualizer in the card header */}
                <WaveVisualizer isActive={isWaveActive} accentColor={accentColor} />
              </View>

              {/* Center Play Button with signature Yandex styling */}
              <View style={styles.waveCenterSection}>
                <View style={[styles.wavePlayBtnHalo, isWaveActive && styles.wavePlayBtnHaloActive]} />
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={handleStartWave}
                  style={[
                    styles.wavePlayBtn,
                    { backgroundColor: accentColor || '#FFCC00' },
                  ]}
                >
                  <Ionicons
                    name={isWaveActive ? "pause" : "play"}
                    size={32}
                    color="#121214"
                    style={{ marginLeft: isWaveActive ? 0 : 3 }}
                  />
                </TouchableOpacity>
              </View>

              {/* Vibe / Mood Selector Chips */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.vibeChipsContainer}
              >
                {vibes.map((vibe) => {
                  const isActive = selectedVibe === vibe.id;
                  return (
                    <TouchableOpacity
                      key={vibe.id}
                      style={[
                        styles.vibeChip,
                        isActive && styles.vibeChipActive,
                      ]}
                      onPress={() => handleSelectVibe(vibe.id)}
                      activeOpacity={0.7}
                    >
                      <Ionicons
                        name={vibe.icon}
                        size={13}
                        color={isActive ? '#121214' : 'rgba(255, 255, 255, 0.8)'}
                        style={{ marginRight: 6 }}
                      />
                      <Text
                        style={[
                          styles.vibeChipText,
                          isActive && styles.vibeChipTextActive,
                        ]}
                      >
                        {vibe.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </LinearGradient>
          </View>
        </Animated.View>

        {/* ─── Spotify 2-Column Quick Access Grid ─── */}
        <Animated.View entering={FadeInDown.delay(80).duration(500)}>
          <View style={styles.quickGridContainer}>
            {/* Favorites Hero Tile */}
            <TouchableOpacity
              activeOpacity={0.7}
              style={styles.quickGridTile}
              onPress={() =>
                navigation.navigate('Playlist', {
                  playlistId: 'favorites',
                  playlistName: language === 'ru' ? 'Мне нравится' : 'Favorites',
                })
              }
            >
              <LinearGradient
                colors={['#50155A', '#801A45']}
                style={styles.quickGridCover}
              >
                <Ionicons name="heart" size={20} color="#FFCC00" />
              </LinearGradient>
              <Text style={styles.quickGridText} numberOfLines={2}>
                {language === 'ru' ? 'Мне нравится' : 'Favorites'}
              </Text>
            </TouchableOpacity>

            {/* Quick access tiles from user's music */}
            {quickAccessItems.slice(0, 5).map((item) => (
              <TouchableOpacity
                key={item.id}
                activeOpacity={0.7}
                style={styles.quickGridTile}
                onPress={item.onPress}
              >
                <CoverImage source={item.coverArt} style={styles.quickGridCover} />
                <Text style={styles.quickGridText} numberOfLines={2}>
                  {item.title}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </Animated.View>

        {/* ─── Section: Playlists ─── */}
        <Animated.View entering={FadeInDown.delay(120).duration(500)}>
          <SectionHeader
            title={language === 'ru' ? 'Плейлисты' : 'Playlists'}
            onPress={handleCreatePlaylist}
            buttonText={language === 'ru' ? '+ Создать' : '+ Create'}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalList}
          >
            {/* Favorites Hero Card */}
            <TouchableOpacity
              style={styles.favoritesHeroCard}
              activeOpacity={0.8}
              onPress={() =>
                navigation.navigate('Playlist', {
                  playlistId: 'favorites',
                  playlistName: language === 'ru' ? 'Мне нравится' : 'Favorites',
                })
              }
            >
              <LinearGradient
                colors={['#50155A', '#801A45']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.favoritesHeroGradient}
              >
                <View style={styles.favoritesHeartCircle}>
                  <Ionicons name="heart" size={24} color="#FFCC00" />
                </View>
                <View>
                  <Text style={styles.favoritesHeroTitle}>
                    {language === 'ru' ? 'Мне нравится' : 'Favorites'}
                  </Text>
                  <Text style={styles.favoritesHeroCount}>
                    {favorites.length} {language === 'ru' ? 'треков' : 'tracks'}
                  </Text>
                </View>
              </LinearGradient>
            </TouchableOpacity>

            {playlists.map((pl, index) => (
              <ItemCard
                key={`pl-${pl.id}`}
                item={pl}
                onPress={() =>
                  navigation.navigate('Playlist', {
                    playlistId: pl.id,
                    playlistName: pl.name,
                  })
                }
                onLongPress={handlePlaylistLongPress}
                index={index}
                isPlaylist
              />
            ))}
          </ScrollView>
        </Animated.View>

        {/* ─── Section: Albums ─── */}
        {albums.length > 0 && (
          <Animated.View entering={FadeInDown.delay(200).duration(500)}>
            <SectionHeader title={language === 'ru' ? 'Альбомы' : 'Albums'} />
            <FlatList
              data={albums}
              horizontal
              showsHorizontalScrollIndicator={false}
              keyExtractor={(item) => `al-${item.id}`}
              contentContainerStyle={styles.horizontalList}
              renderItem={({ item, index }) => (
                <ItemCard
                  item={item}
                  onPress={() =>
                    navigation.navigate('Album', {
                      albumId: item.id,
                      albumTitle: item.title,
                      coverArt: item.coverArt,
                    })
                  }
                  index={index}
                />
              )}
            />
          </Animated.View>
        )}

        {/* ─── Section: Tracks (Chart / Collection) ─── */}
        {tracks.length > 0 && (
          <Animated.View entering={FadeInDown.delay(300).duration(500)}>
            <SectionHeader title={language === 'ru' ? 'Треки' : 'Tracks'} />
            <View style={styles.libraryList}>
              {tracks.map((track, index) => {
                const isCurrentPlaying = currentTrack?.id === track.id;
                const isLiked = favorites.some((f) => f.id === track.id);
                return (
                  <LibraryTrackRow
                    key={track.id}
                    track={track}
                    onPress={onPlayTrack}
                    index={index}
                    isCurrentPlaying={isCurrentPlaying}
                    isPlaying={isPlaying}
                    accentColor={accentColor}
                    onPressEllipsis={onAddToPlaylist || onPressEllipsis}
                    onToggleLike={onToggleLike}
                    isLiked={isLiked}
                  />
                );
              })}
            </View>
            {isLoadingMoreTracks && (
              <View style={styles.loadingMoreContainer}>
                <ActivityIndicator size="small" color={accentColor || '#FFCC00'} />
              </View>
            )}
          </Animated.View>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#121214',
  },
  scrollContent: {
    paddingTop: 8,
  },

  // ─── My Wave Styles ──────────────────────────────────────────
  waveCardOuter: {
    marginHorizontal: 16,
    marginBottom: 26,
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.45,
    shadowRadius: 18,
    elevation: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  waveGradientBg: {
    padding: 20,
    paddingBottom: 16,
  },
  waveHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  waveTitleContainer: {
    flex: 1,
    paddingRight: 10,
  },
  waveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  waveBadgeText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  waveSubTitle: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.65)',
    fontWeight: '400',
  },
  waveVisualizerContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 48,
    justifyContent: 'center',
  },
  waveCenterSection: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 14,
  },
  wavePlayBtn: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: '#FFCC00',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#FFCC00',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 8,
  },
  vibeChipsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 4,
  },
  vibeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 16,
    marginRight: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  vibeChipActive: {
    backgroundColor: '#FFCC00',
    borderColor: '#FFCC00',
  },
  vibeChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  vibeChipTextActive: {
    color: '#121214',
    fontWeight: '700',
  },

  // ─── Section Header ──────────────────────────────────────────
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingHorizontal: 20,
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  sectionSeeAll: {
    fontSize: 14,
    color: '#8E8E93',
    fontWeight: '600',
  },

  // ─── Horizontal Lists & Cards ────────────────────────────────
  horizontalList: {
    paddingLeft: 20,
    paddingRight: 8,
    paddingBottom: 24,
  },
  trackCard: {
    width: 148,
    marginRight: 12,
  },
  cardImageWrapper: {
    width: 148,
    height: 148,
    borderRadius: 16,
    backgroundColor: '#1C1C20',
    marginBottom: 8,
    overflow: 'hidden',
  },
  trackCardImage: {
    width: '100%',
    height: '100%',
    borderRadius: 16,
  },
  cardPlayBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFCC00',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
    elevation: 3,
  },
  trackCardTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  trackCardArtist: {
    fontSize: 12,
    color: '#8E8E93',
    fontWeight: '400',
  },

  // ─── Favorites Hero Card ─────────────────────────────────────
  favoritesHeroCard: {
    width: 148,
    height: 148,
    borderRadius: 16,
    marginRight: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  favoritesHeroGradient: {
    flex: 1,
    padding: 14,
    justifyContent: 'space-between',
  },
  favoritesHeartCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  favoritesHeroTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  favoritesHeroCount: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.7)',
  },

  // ─── Track List Rows ─────────────────────────────────────────
  libraryList: {
    paddingHorizontal: 20,
  },
  libraryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 12,
    marginBottom: 2,
  },
  libraryRowImage: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: '#1C1C20',
  },
  libraryRowInfo: {
    flex: 1,
    marginLeft: 14,
    justifyContent: 'center',
  },
  libraryRowTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 3,
  },
  libraryRowArtist: {
    fontSize: 13,
    color: '#8E8E93',
  },
  rowActionBtn: {
    padding: 8,
  },
  loadingMoreContainer: {
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topChipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 16,
    gap: 8,
  },
  topChip: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  topChipText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
  quickGridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 20,
    justifyContent: 'space-between',
    marginBottom: 20,
    rowGap: 8,
  },
  quickGridTile: {
    width: '48.5%',
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 6,
    overflow: 'hidden',
  },
  quickGridCover: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#222226',
  },
  quickGridText: {
    flex: 1,
    paddingHorizontal: 8,
    fontSize: 12,
    fontWeight: '700',
    color: '#ffffff',
    lineHeight: 15,
  },
  wavePlayBtnHalo: {
    position: 'absolute',
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: 'rgba(255, 204, 0, 0.15)',
  },
  wavePlayBtnHaloActive: {
    backgroundColor: 'rgba(255, 204, 0, 0.28)',
  },
});
