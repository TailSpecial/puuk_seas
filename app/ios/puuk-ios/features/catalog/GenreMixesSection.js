import { useTranslation } from '../../shared/localization/useLanguage';
import { formatMixTitle } from '../../shared/localization/formatMixTitle';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  DeviceEventEmitter,
} from 'react-native';
// Gesture-aware carousels keep their horizontal swipe instead of handing it
// to the tab-switch pan in MainTabs.
import { ScrollView as GestureScrollView } from 'react-native-gesture-handler';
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
    scrollList: {
      paddingHorizontal: spacing.gutter,
      gap: spacing.sm,
      paddingBottom: spacing.xxs,
    },
    card: {
      width: 144,
    },
    coverWrapper: {
      width: 144,
      height: 144,
      borderRadius: radii.artworkLarge,
      backgroundColor: colors.surfaceRaised,
      overflow: 'hidden',
      position: 'relative',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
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
      padding: spacing.xs,
    },
    fallbackGenreText: {
      ...typography.footnote,
      fontWeight: '600',
      color: colors.textSecondary,
      marginTop: spacing.xs,
      textAlign: 'center',
    },
    countBadge: {
      position: 'absolute',
      top: spacing.xs,
      left: spacing.xs,
      paddingHorizontal: spacing.xs,
      paddingVertical: 2,
      borderRadius: radii.xs,
      backgroundColor: colors.scrim,
    },
    countBadgeText: {
      ...typography.caption,
      color: colors.textPrimary,
    },
    playButtonTouch: {
      position: 'absolute',
      bottom: 0,
      right: 0,
      width: 44,
      height: 44,
      padding: spacing.xs,
      justifyContent: 'flex-end',
      alignItems: 'flex-end',
    },
    playButtonGlass: {
      width: 34,
      height: 34,
      justifyContent: 'center',
      alignItems: 'center',
    },
    playIconOffset: {
      marginLeft: 2,
    },
    cardTitle: {
      ...typography.callout,
      fontWeight: '600',
      color: colors.textPrimary,
      marginTop: spacing.xs,
    },
    cardSubtitle: {
      ...typography.footnote,
      color: colors.textSecondary,
      marginTop: 2,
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
}) {
  const translate = useTranslation();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const title = formatMixTitle(section, translate);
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
      style={styles.card}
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
      <View style={styles.coverWrapper}>
        {coverArt ? (
          <CoverImage source={coverArt} style={styles.coverImage} />
        ) : (
          <View style={styles.fallbackCover}>
            <Ionicons name="disc-outline" size={42} color={colors.accent} />
            {Boolean(section.genre) && (
              <Text style={styles.fallbackGenreText} numberOfLines={1}>
                {section.genre}
              </Text>
            )}
          </View>
        )}

        {/* Track count badge */}
        {trackCount > 0 && (
          <View style={styles.countBadge}>
            <Text style={styles.countBadgeText}>{trackCount}</Text>
          </View>
        )}

        {/* Play button overlay */}
        <TouchableOpacity
          style={styles.playButtonTouch}
          activeOpacity={0.8}
          onPress={handlePlay}
          accessibilityRole="button"
          accessibilityLabel={translate('playNamed', { title })}
          testID={`genre-mix-play-${section.id || index}`}
        >
          <GlassSurface
            variant="control"
            style={styles.playButtonGlass}
          >
            <Ionicons
              name="play"
              size={15}
              color={colors.textPrimary}
              style={styles.playIconOffset}
            />
          </GlassSurface>
        </TouchableOpacity>
      </View>

      <Text style={styles.cardTitle} numberOfLines={1}>
        {title}
      </Text>
      <Text style={styles.cardSubtitle} numberOfLines={1}>
        {translate('madeForYou')}
      </Text>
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

      <GestureScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollList}
      >
        {sections.map((section, index) => (
          <GenreMixCard
            key={section.id || `section-${index}`}
            section={section}
            index={index}
            hapticsEnabled={hapticsEnabled}
            onPress={handleOpenMix}
            onPlayPress={handlePlayMix}
          />
        ))}
      </GestureScrollView>
    </View>
  );
}
