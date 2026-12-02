import React, { useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  interpolate,
  Easing,
  useReducedMotion,
  ReduceMotion,
} from 'react-native-reanimated';
import { GlassGroup, GlassSurface, useTheme, useThemedStyles } from '../theme';
import { useTranslation } from '../localization/useLanguage';
import SyncHeaderIndicator from './SyncHeaderIndicator';

const useSafeReducedMotion =
  typeof useReducedMotion === 'function' ? useReducedMotion : () => false;

const CONTROL_SIZE = 44;

const TABS = [
  { key: 'Home', index: 0, title: 'puuk' },
  { key: 'Search', index: 1, title: 'search' },
  { key: 'Library', index: 2, title: 'library' },
];

const TAB_INDEX_MAP = {
  Home: 0,
  Search: 1,
  Library: 2,
};

const SLIDE_DISTANCE = 36;

const createStyles = ({ colors, radii, spacing, typography }) =>
  StyleSheet.create({
    headerContainer: {
      minHeight: 64,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.xs,
      gap: spacing.sm,
      backgroundColor: 'transparent',
    },
    titleArea: {
      flex: 1,
      minHeight: 48,
      justifyContent: 'center',
      overflow: 'hidden',
    },
    headerTitle: {
      ...typography.largeTitle,
      color: colors.textPrimary,
    },
    rightContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    controlButton: {
      width: CONTROL_SIZE,
      height: CONTROL_SIZE,
      borderRadius: radii.full,
      justifyContent: 'center',
      alignItems: 'center',
    },
    controlGlass: {
      width: CONTROL_SIZE,
      height: CONTROL_SIZE,
      justifyContent: 'center',
      alignItems: 'center',
    },
  });

function TabTitleItem({ title, index, activeIndex, styles }) {
  const animatedStyle = useAnimatedStyle(() => {
    const diff = activeIndex.value - index;
    const translateX = -diff * SLIDE_DISTANCE;
    const opacity = Math.max(0, 1 - Math.abs(diff) * 2);

    return {
      position: 'absolute',
      left: 0,
      right: 0,
      transform: [{ translateX }],
      opacity,
    };
  });

  return (
    <Animated.View style={animatedStyle} pointerEvents="none">
      <Text
        style={styles.headerTitle}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.78}
        maxFontSizeMultiplier={1.3}
      >
        {title}
      </Text>
    </Animated.View>
  );
}

export default function AppHeader({
  activeTab = 'Home',
  title,
  currentUser,
  onOpenAuthModal,
  onAddPlaylist,
  rightActions,
  syncStatus,
  onRetry,
}) {
  const translate = useTranslation();
  const { colors, spacing } = useTheme();
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useSafeReducedMotion();

  const targetIndex = TAB_INDEX_MAP[activeTab] ?? 0;
  const activeIndex = useSharedValue(targetIndex);

  useEffect(() => {
    if (reducedMotion) {
      activeIndex.value = targetIndex;
      return;
    }
    activeIndex.value = withTiming(targetIndex, {
      duration: 190,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion?.System ?? 'system',
    });
  }, [targetIndex, reducedMotion, activeIndex]);

  // Плавное появление кнопки создания плейлиста только на вкладке Медиатека (индекс 2)
  const isLibraryTab = activeTab === 'Library';
  const addBtnAnimatedStyle = useAnimatedStyle(() => {
    const diff = Math.abs(activeIndex.value - 2);
    const opacity = Math.max(0, 1 - diff * 2.5);
    const scale = interpolate(activeIndex.value, [1.5, 2], [0.85, 1], 'clamp');

    return {
      opacity,
      transform: [{ scale }],
    };
  });

  return (
    <View style={styles.headerContainer}>
      <View style={styles.titleArea}>
        {title ? (
          <Text
            style={styles.headerTitle}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.78}
            maxFontSizeMultiplier={1.3}
          >
            {title}
          </Text>
        ) : (
          TABS.map((tab) => (
            <TabTitleItem
              key={tab.key}
              title={
                tab.key === 'Home'
                  ? tab.title
                  : translate(tab.title).toLowerCase()
              }
              index={tab.index}
              activeIndex={activeIndex}
              styles={styles}
            />
          ))
        )}
      </View>

      <GlassGroup spacing={spacing.xs} style={styles.rightContainer}>
        {onAddPlaylist && (
          <Animated.View
            style={addBtnAnimatedStyle}
            pointerEvents={isLibraryTab ? 'auto' : 'none'}
          >
            <TouchableOpacity
              style={styles.controlButton}
              onPress={onAddPlaylist}
              accessibilityRole="button"
              accessibilityLabel={translate('newPlaylist')}
              accessible={isLibraryTab}
              activeOpacity={0.7}
              hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
            >
              <GlassSurface
                variant="control"
                interactive
                style={styles.controlGlass}
              >
                <Ionicons name="add" size={24} color={colors.textPrimary} />
              </GlassSurface>
            </TouchableOpacity>
          </Animated.View>
        )}

        {rightActions}

        <SyncHeaderIndicator syncStatus={syncStatus} onRetry={onRetry} />

        {onOpenAuthModal && (
          <TouchableOpacity
            style={styles.controlButton}
            onPress={onOpenAuthModal}
            activeOpacity={0.7}
            hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
            accessibilityRole="button"
            accessibilityLabel={translate('profile')}
          >
            <GlassSurface
              variant="control"
              interactive
              style={styles.controlGlass}
            >
              <Ionicons
                name={
                  currentUser?.is_authenticated
                    ? 'person-circle'
                    : 'person-circle-outline'
                }
                size={26}
                color={
                  currentUser?.is_authenticated
                    ? colors.accent
                    : colors.textSecondary
                }
              />
            </GlassSurface>
          </TouchableOpacity>
        )}
      </GlassGroup>
    </View>
  );
}
