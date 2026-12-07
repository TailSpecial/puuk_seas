import React, { useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
  ReduceMotion,
} from 'react-native-reanimated';
import { GlassGroup, GlassSurface, useTheme, useThemedStyles } from '../theme';
import { useTranslation } from '../localization/useLanguage';
import SyncHeaderIndicator from './SyncHeaderIndicator';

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

export const APP_HEADER_HEIGHT = 64;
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
  const { colors, spacing, material, reduceMotion: reducedMotion } = useTheme();
  const styles = useThemedStyles(createStyles);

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

  const overMedia = activeTab === 'Home';
  const profileColor =
    overMedia && material === 'liquid'
      ? colors.textPrimary
      : currentUser?.is_authenticated
        ? colors.chromeAccent
        : colors.chromeSecondary;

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

      <GlassGroup spacing={spacing.sm} style={styles.rightContainer}>
        {onAddPlaylist && (
          <GlassSurface
            variant="control"
            interactive
            visible={activeTab === 'Library'}
            style={styles.controlGlass}
          >
            <TouchableOpacity
              style={styles.controlButton}
              onPress={onAddPlaylist}
              accessibilityRole="button"
              accessibilityLabel={translate('newPlaylist')}
              activeOpacity={0.7}
              hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
            >
              <Ionicons name="add" size={24} color={colors.chromeLabel} />
            </TouchableOpacity>
          </GlassSurface>
        )}

        {rightActions}

        <SyncHeaderIndicator
          syncStatus={syncStatus}
          onRetry={onRetry}
          overMedia={overMedia}
        />

        {onOpenAuthModal && (
          <GlassSurface
            variant="control"
            interactive
            overMedia={overMedia}
            style={styles.controlGlass}
          >
            <TouchableOpacity
              style={styles.controlButton}
              onPress={onOpenAuthModal}
              activeOpacity={0.7}
              hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
              accessibilityRole="button"
              accessibilityLabel={translate('profile')}
            >
              <Ionicons
                name={
                  currentUser?.is_authenticated
                    ? 'person-circle'
                    : 'person-circle-outline'
                }
                size={26}
                color={profileColor}
              />
            </TouchableOpacity>
          </GlassSurface>
        )}
      </GlassGroup>
    </View>
  );
}
