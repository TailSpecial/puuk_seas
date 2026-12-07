import { useTranslation } from '../../shared/localization/useLanguage';
import { formatMixTitle } from '../../shared/localization/formatMixTitle';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  DeviceEventEmitter,
  useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInRight, ReduceMotion } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import CoverImage from '../../shared/media/CoverImage';
import EntityPreviewMenu from '../../shared/components/EntityPreviewMenu';
import { GlassSurface, useTheme, useThemedStyles } from '../../shared/theme';
import { fetchPersonalizedRecommendations } from '../../shared/api/recommendations';
import {
  getSettings,
  addSettingsListener,
} from '../../shared/storage/settings';
import {
  getAuthToken,
  addAuthListener,
  getCachedUser,
  isNetworkError,
} from '../../shared/api/api';
import { getCachedCatalog, setCachedCatalog } from '../../shared/api/apiCache';
import { syncStateManager } from '../../shared/sync/syncState';
import { HOME_TILE_GAP, homeTileSize } from './homeTileSize';

export { formatMixTitle };

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

function withSystemReduceMotion(animation) {
  return typeof animation?.reduceMotion === 'function' && ReduceMotion?.System
    ? animation.reduceMotion(ReduceMotion.System)
    : animation;
}

const createStyles = ({ colors, radii, spacing, typography }) =>
  StyleSheet.create({
    container: {
      marginBottom: spacing.xl,
    },
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-end',
      paddingHorizontal: spacing.gutter,
      marginBottom: spacing.sm,
    },
    headerTitleCol: {
      flex: 1,
    },
    sectionTitle: {
      ...typography.title2,
      color: colors.textPrimary,
    },
    sectionSubtitle: {
      ...typography.footnote,
      fontWeight: '500',
      color: colors.textSecondary,
      marginTop: 2,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      paddingHorizontal: spacing.gutter,
      gap: HOME_TILE_GAP,
    },
    coverWrapper: {
      borderRadius: radii.md,
      backgroundColor: colors.surfaceRaised,
      overflow: 'hidden',
      position: 'relative',
    },
    coverImage: {
      width: '100%',
      height: '100%',
    },
    fallbackCover: {
      width: '100%',
      height: '100%',
      backgroundColor: colors.surface,
      justifyContent: 'center',
      alignItems: 'center',
    },
    // Keeps the label readable on light covers.
    labelScrim: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: '62%',
    },
    tileLabel: {
      ...typography.footnote,
      fontWeight: '600',
      color: colors.textPrimary,
      position: 'absolute',
      left: spacing.xs + 2,
      right: spacing.xs,
      bottom: spacing.xs,
    },
    playButtonTouch: {
      position: 'absolute',
      top: 0,
      right: 0,
      width: 44,
      height: 44,
      padding: spacing.xxs + 2,
      justifyContent: 'flex-start',
      alignItems: 'flex-end',
    },
    playButtonGlass: {
      width: 30,
      height: 30,
      justifyContent: 'center',
      alignItems: 'center',
    },
    playIconOffset: {
      marginLeft: 2,
    },
  });

// Memory cache across component remounts / tab switches
let memoryCachedSections = null;

/**
 * Single card for a personalized genre mix.
 */
export const GenreMixCard = React.memo(function GenreMixCard({
  section,
  index,
  hapticsEnabled = true,
  onPress,
  onPlayPress,
  size = homeTileSize(390),
}) {
  const translate = useTranslation();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const title = formatMixTitle(section, translate);
  // The section header already says these are mixes; the tile names the genre.
  const genre = typeof section.genre === 'string' ? section.genre.trim() : '';
  const label = genre ? genre.charAt(0).toUpperCase() + genre.slice(1) : title;
  const coverArt = section.tracks?.[0]?.coverArt;
  const trackCount = section.tracks?.length || 0;
  const trackCountLabel = translate('trackCount', { count: trackCount });

  const handleCardPress = useCallback(() => {
    if (hapticsEnabled) {
      Haptics.selectionAsync().catch(() => {});
    }
    if (onPress) onPress(section);
  }, [hapticsEnabled, onPress, section]);

  const handlePlay = useCallback(
    (e) => {
      e?.stopPropagation?.();
      if (hapticsEnabled) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      }
      if (onPlayPress) {
        onPlayPress(section);
      } else if (onPress) {
        onPress(section);
      }
    },
    [hapticsEnabled, onPlayPress, onPress, section],
  );

  return (
    <EntityPreviewMenu
      as={AnimatedTouchable}
      entering={withSystemReduceMotion(
        FadeInRight.delay(Math.min(index * 40, 300)).duration(300),
      )}
      style={{ width: size }}
      activeOpacity={0.75}
      onPress={handleCardPress}
      preview={{
        title,
        subtitle: translate('madeForYou'),
        detail: trackCountLabel,
        symbol: 'music.note.list',
      }}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${translate('madeForYou')}, ${trackCountLabel}`}
      testID={`genre-mix-card-${section.id || index}`}
    >
      <View style={[styles.coverWrapper, { width: size, height: size }]}>
        {coverArt ? (
          <CoverImage source={coverArt} style={styles.coverImage} />
        ) : (
          <View style={styles.fallbackCover}>
            <Ionicons name="disc-outline" size={36} color={colors.accent} />
          </View>
        )}

        <LinearGradient
          colors={['transparent', colors.scrim, colors.scrim]}
          locations={[0, 0.6, 1]}
          style={styles.labelScrim}
          pointerEvents="none"
        />
        <Text style={styles.tileLabel} numberOfLines={2}>
          {label}
        </Text>

        <TouchableOpacity
          style={styles.playButtonTouch}
          activeOpacity={0.8}
          onPress={handlePlay}
          accessibilityRole="button"
          accessibilityLabel={translate('playNamed', { title })}
          testID={`genre-mix-play-${section.id || index}`}
        >
          <GlassSurface variant="control" style={styles.playButtonGlass}>
            <Ionicons
              name="play"
              size={14}
              color={colors.textPrimary}
              style={styles.playIconOffset}
            />
          </GlassSurface>
        </TouchableOpacity>
      </View>
    </EntityPreviewMenu>
  );
});

export default function GenreMixesSection({
  currentUser,
  navigation,
  onPlayTrackList,
  sections: propSections,
}) {
  const styles = useThemedStyles(createStyles);
  const { width: screenWidth } = useWindowDimensions();
  const tileSize = homeTileSize(screenWidth);
  const [sections, setSections] = useState(() => {
    if (Array.isArray(propSections)) return propSections;
    if (Array.isArray(memoryCachedSections)) return memoryCachedSections;
    return [];
  });
  const [hapticsEnabled, setHapticsEnabled] = useState(
    () => getSettings().hapticsEnabled ?? true,
  );
  const abortControllerRef = useRef(null);

  useEffect(() => {
    const unsub = addSettingsListener((s) => {
      if (typeof s.hapticsEnabled === 'boolean')
        setHapticsEnabled(s.hapticsEnabled);
    });
    return unsub;
  }, []);

  // Synchronize when propSections changes
  useEffect(() => {
    if (Array.isArray(propSections)) {
      setSections(propSections);
    }
  }, [propSections]);

  const translate = useTranslation();

  const loadRecommendations = useCallback(
    async (isForced = false) => {
      if (propSections !== undefined) return;

      const token = await getAuthToken();
      if (!token && !currentUser && !getCachedUser()) {
        setSections([]);
        return;
      }

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      // Сначала читаем локальный кэш, если секции ещё не загружены в память
      let cached = null;
      if (!memoryCachedSections && !isForced) {
        try {
          cached = await getCachedCatalog('genre_mixes', {
            ttlMs: 10 * 60 * 1000,
          });
          if (controller.signal.aborted) return;
          if (cached && Array.isArray(cached.data) && cached.data.length > 0) {
            memoryCachedSections = cached.data;
            setSections(cached.data);
            if (!cached.isStale) {
              return;
            }
          }
        } catch {}
      }

      syncStateManager.startOperation('genre_mixes', {
        retryFn: () => loadRecommendations(true),
      });

      try {
        const response = await fetchPersonalizedRecommendations({
          limit: 20,
          sections: 3,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          const resultSections = Array.isArray(response.sections)
            ? response.sections
            : [];
          memoryCachedSections = resultSections;
          setSections(resultSections);
          setCachedCatalog('genre_mixes', resultSections).catch(() => {});
          syncStateManager.finishOperation('genre_mixes', { success: true });
        }
      } catch (e) {
        if (e?.name === 'AbortError' || controller.signal.aborted) {
          syncStateManager.cancelOperation('genre_mixes');
          return;
        }
        console.warn('[GenreMixesSection error]', e);
        if (!memoryCachedSections) {
          setSections([]);
        }
        syncStateManager.finishOperation('genre_mixes', {
          success: false,
          status: e?.status,
          isServer: e?.status >= 500,
          isNetwork: isNetworkError(e),
          messageKey:
            e?.status >= 500
              ? 'serverTemporarilyUnavailable'
              : 'mixesLoadFailed',
        });
      }
    },
    [currentUser, propSections],
  );

  useEffect(() => {
    loadRecommendations();

    const unsubAuth = addAuthListener(() => {
      loadRecommendations();
    });

    const subRefresh = DeviceEventEmitter.addListener(
      'PUUK_REFRESH_RECOMMENDATIONS',
      loadRecommendations,
    );

    return () => {
      unsubAuth();
      subRefresh.remove();
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [loadRecommendations]);

  const handleOpenMix = useCallback(
    (section) => {
      const mixTitle = formatMixTitle(section, translate);
      if (navigation && typeof navigation.navigate === 'function') {
        navigation.navigate('Playlist', {
          playlistId: section.id,
          playlistName: mixTitle,
          tracks: section.tracks,
          genreMix: { genre: section.genre, title: section.title },
          coverArt: section.tracks?.[0]?.coverArt,
          isReadOnly: true,
        });
      } else if (onPlayTrackList && section.tracks?.length > 0) {
        onPlayTrackList(section.tracks, 0);
      }
    },
    [navigation, onPlayTrackList, translate],
  );

  const handlePlayMix = useCallback(
    (section) => {
      if (onPlayTrackList && section.tracks?.length > 0) {
        onPlayTrackList(section.tracks, 0);
      } else {
        handleOpenMix(section);
      }
    },
    [onPlayTrackList, handleOpenMix],
  );

  // If no sections are available, don't occupy empty space
  if (!sections || sections.length === 0) {
    return null;
  }

  return (
    <View style={styles.container} testID="genre-mixes-section">
      <View style={styles.sectionHeader}>
        <View style={styles.headerTitleCol}>
          <Text style={styles.sectionTitle}>{translate('genreMixes')}</Text>
          <Text style={styles.sectionSubtitle}>{translate('madeForYou')}</Text>
        </View>
      </View>

      <View style={styles.grid}>
        {sections.map((section, index) => (
          <GenreMixCard
            key={section.id || `section-${index}`}
            section={section}
            index={index}
            hapticsEnabled={hapticsEnabled}
            onPress={handleOpenMix}
            onPlayPress={handlePlayMix}
            size={tileSize}
          />
        ))}
      </View>
    </View>
  );
}
