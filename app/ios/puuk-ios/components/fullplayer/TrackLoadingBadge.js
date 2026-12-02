import { useTranslation } from '../../shared/localization/useLanguage';
import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  LinearTransition,
  FadeIn,
  FadeOut,
  Easing,
} from 'react-native-reanimated';
import { GlassSurface, useTheme, useThemedStyles } from '../../shared/theme';

function useReduceMotion() {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let acceptInitial = true;
    const subscription = AccessibilityInfo.addEventListener?.(
      'reduceMotionChanged',
      (value) => {
        acceptInitial = false;
        setReduceMotion(Boolean(value));
      },
    );
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((value) => {
        if (acceptInitial && value) setReduceMotion(true);
      })
      .catch(() => {});
    return () => {
      acceptInitial = false;
      subscription?.remove?.();
    };
  }, []);

  return reduceMotion;
}

export default function TrackLoadingBadge({
  isLoading = false,
  isBufferingSlow = false,
  networkStatus = 'good',
}) {
  const translate = useTranslation();
  const { colors, radii } = useTheme();
  const styles = useThemedStyles(createStyles);
  const reduceMotion = useReduceMotion();
  const isSlow = Boolean(isBufferingSlow || networkStatus === 'slow');
  // Background preloading and network quality do not mean the current track is loading.
  const isVisible = Boolean(isLoading || isBufferingSlow);

  if (!isVisible) {
    return null;
  }

  return (
    <Animated.View
      layout={
        reduceMotion
          ? undefined
          : LinearTransition.duration(200).easing(Easing.bezier(0.25, 1, 0.5, 1))
      }
      entering={FadeIn.duration(200)}
      exiting={FadeOut.duration(150)}
      pointerEvents="none"
      accessibilityRole="progressbar"
      accessibilityLabel={
        isSlow ? translate('bufferingSlow') : translate('loadingTrack')
      }
    >
      <GlassSurface
        variant="control"
        radius={radii.full}
        tintColor={isSlow ? colors.warning : colors.scrim}
        style={[
          styles.badgeBase,
          isSlow ? styles.badgeSlow : styles.badgeNormal,
        ]}
        testID="track-loading-badge-surface"
      >
        <ActivityIndicator
          size="small"
          color={isSlow ? colors.warning : colors.textPrimary}
          style={styles.spinner}
        />
        {isSlow && (
          <>
            <Ionicons
              name="warning-outline"
              size={13}
              color={colors.warning}
              style={styles.warningIcon}
            />
            <Animated.Text
              entering={FadeIn.duration(200)}
              exiting={FadeOut.duration(150)}
              style={styles.textSlow}
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
            >
              {translate('slowConnection')}
            </Animated.Text>
          </>
        )}
      </GlassSurface>
    </Animated.View>
  );
}

const createStyles = ({ colors, spacing, typography }) =>
  StyleSheet.create({
    badgeBase: {
      height: 32,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
    },
    badgeNormal: {
      width: 32,
      paddingHorizontal: 0,
    },
    badgeSlow: {
      paddingHorizontal: spacing.sm,
    },
    spinner: {
      transform: [{ scale: 0.75 }],
    },
    warningIcon: {
      marginLeft: spacing.xxs,
    },
    textSlow: {
      ...typography.footnote,
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '600',
      letterSpacing: -0.2,
      color: colors.warning,
      marginLeft: spacing.xxs,
    },
  });
