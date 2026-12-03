import { useTranslation } from '../../shared/localization/useLanguage';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, {
  Defs,
  LinearGradient as SvgLinearGradient,
  RadialGradient,
  Stop,
  Polygon,
  Rect,
} from 'react-native-svg';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
  withSpring,
  cancelAnimation,
  Easing,
  FadeInDown,
  ReduceMotion,
  useAnimatedReaction,
  useReducedMotion,
  runOnJS,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { deriveCoverPalette, hexToRgba } from '../../shared/color/coverPalette';

const AnimatedView = Animated.createAnimatedComponent(View);
const RAY_BREATH_HALF_MS = 3800;

function withSystemReduceMotion(animation) {
  return typeof animation?.reduceMotion === 'function' && ReduceMotion?.System
    ? animation.reduceMotion(ReduceMotion.System)
    : animation;
}

/**
 * Filter-free, palette-tinted celestial light shafts rasterized once onto a
 * static GPU texture. Provides a subtle focal beam over HomeAmbientBackground
 * without any SVG Gaussian blur filters or opaque backdrop.
 */
const HeroLightRays = React.memo(function HeroLightRays({
  width,
  height,
  palette,
}) {
  const apexX = width * 0.5;
  const beamEndY = Math.round(height * 0.86);

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      shouldRasterizeIOS
      renderToHardwareTextureAndroid
    >
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Defs>
          <RadialGradient
            id="your-mix-top-flare"
            cx={apexX}
            cy={0}
            r={width * 0.56}
            gradientUnits="userSpaceOnUse"
          >
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
            <Stop
              offset="22%"
              stopColor={palette.highlight}
              stopOpacity="0.28"
            />
            <Stop offset="55%" stopColor={palette.primary} stopOpacity="0.12" />
            <Stop offset="100%" stopColor={palette.primary} stopOpacity="0" />
          </RadialGradient>

          <SvgLinearGradient
            id="your-mix-ray-center"
            x1="0.5"
            y1="0"
            x2="0.5"
            y2="1"
          >
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.26" />
            <Stop
              offset="30%"
              stopColor={palette.highlight}
              stopOpacity="0.18"
            />
            <Stop offset="70%" stopColor={palette.primary} stopOpacity="0.06" />
            <Stop offset="100%" stopColor={palette.primary} stopOpacity="0" />
          </SvgLinearGradient>

          <SvgLinearGradient
            id="your-mix-ray-side"
            x1="0.5"
            y1="0"
            x2="0.5"
            y2="1"
          >
            <Stop
              offset="0%"
              stopColor={palette.highlight}
              stopOpacity="0.16"
            />
            <Stop offset="45%" stopColor={palette.primary} stopOpacity="0.08" />
            <Stop offset="100%" stopColor={palette.primary} stopOpacity="0" />
          </SvgLinearGradient>
        </Defs>

        {/* Soft left & right angled shafts */}
        <Polygon
          points={`${apexX - 34},0 ${apexX - 8},0 ${apexX - 110},${beamEndY} ${apexX - 210},${beamEndY}`}
          fill="url(#your-mix-ray-side)"
        />
        <Polygon
          points={`${apexX + 8},0 ${apexX + 34},0 ${apexX + 210},${beamEndY} ${apexX + 110},${beamEndY}`}
          fill="url(#your-mix-ray-side)"
        />

        {/* Central light shaft */}
        <Polygon
          points={`${apexX - 28},0 ${apexX + 28},0 ${apexX + 108},${beamEndY} ${apexX - 108},${beamEndY}`}
          fill="url(#your-mix-ray-center)"
        />

        {/* Subtle top focal flare */}
        <Rect
          x="0"
          y="0"
          width={width}
          height={Math.round(height * 0.72)}
          fill="url(#your-mix-top-flare)"
        />
      </Svg>
    </View>
  );
});

function startRayBreath(rayBreath) {
  'worklet';
  rayBreath.value = withRepeat(
    withSequence(
      withTiming(1, {
        duration: RAY_BREATH_HALF_MS,
        easing: Easing.inOut(Easing.sin),
      }),
      withTiming(0, {
        duration: RAY_BREATH_HALF_MS,
        easing: Easing.inOut(Easing.sin),
      }),
    ),
    -1,
    false,
  );
}

function settleRayBreath(rayBreath) {
  'worklet';
  cancelAnimation(rayBreath);
  rayBreath.value = withTiming(0, { duration: 600 });
}

export default function YourMixCard({
  onPress,
  isVisible = true,
  scrollY,
  coverColor = null,
  isPlayingShared,
}) {
  const translate = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const W = windowWidth || 390;
  const H = windowHeight || 844;

  const palette = useMemo(() => deriveCoverPalette(coverColor), [coverColor]);
  const reducedMotion = Boolean(useReducedMotion());
  const [isScrolledAway, setScrolledAway] = useState(false);

  const pressScale = useSharedValue(1);
  // Single subtle breathing loop for the filter-free focal light shafts.
  const rayBreath = useSharedValue(0);

  // Decorative motion runs only while the hero is actually on screen.
  const animate = Boolean(isVisible) && !isScrolledAway && !reducedMotion;

  const loopsAllowed = useSharedValue(animate ? 1 : 0);
  useEffect(() => {
    loopsAllowed.value = animate ? 1 : 0;
  }, [animate, loopsAllowed]);
  useEffect(() => () => cancelAnimation(rayBreath), [rayBreath]);

  // The rays breathe only while music plays and the hero is on screen; an idle
  // Home stays still and costs no frames. Play/pause never re-renders the card.
  useAnimatedReaction(
    () =>
      (isPlayingShared && isPlayingShared.value ? 2 : 0) + loopsAllowed.value,
    (state, previous) => {
      if (state === previous) return;
      if (state === 3) startRayBreath(rayBreath);
      else if (previous === 3) settleRayBreath(rayBreath);
    },
    [isPlayingShared],
  );

  const topHeaderOffset = (insets?.top || 44) + 64;
  // The hero takes most of the first screen: ~58% of the height.
  const cardHeight = Math.max(topHeaderOffset + 300, Math.round(H * 0.58));
  const contentTop = topHeaderOffset + 30;
  const contentBottom = 24;

  // Call useAnimatedReaction by name so the Reanimated Babel plugin transforms
  // its callbacks into worklets.
  useAnimatedReaction(
    () => (scrollY ? scrollY.value > cardHeight : false),
    (away, previous) => {
      if (away !== previous) runOnJS(setScrolledAway)(away);
    },
    [cardHeight],
  );

  // Overscroll stretch: keeps the hero light shafts anchored to the top edge
  // with zero seam when the user pulls the list down.
  const animatedCardStyle = useAnimatedStyle(() => {
    const stretch = scrollY ? Math.max(0, -scrollY.value) : 0;
    const stretchScale = 1 + stretch / cardHeight;
    return {
      transform: [
        { translateY: -stretch / 2 },
        { scale: pressScale.value * stretchScale },
      ],
    };
  }, [cardHeight]);

  const animatedRaysStyle = useAnimatedStyle(() => ({
    opacity: 0.72 + 0.22 * rayBreath.value,
    transform: [{ scaleY: 0.98 + 0.04 * rayBreath.value }],
  }));

  const handlePressIn = () => {
    if (reducedMotion) return;
    pressScale.value = withSpring(0.98, { damping: 20, stiffness: 260 });
  };

  const handlePressOut = () => {
    if (reducedMotion) {
      pressScale.value = 1;
      return;
    }
    pressScale.value = withSpring(1, { damping: 20, stiffness: 240 });
  };

  const starting = useRef(false);
  const [isStarting, setStarting] = useState(false);
  const handlePress = async () => {
    if (!onPress || starting.current) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    starting.current = true;
    setStarting(true);
    try {
      await onPress();
    } finally {
      starting.current = false;
      setStarting(false);
    }
  };

  const titleShadowColor = useMemo(
    () => hexToRgba(palette.deep, 0.72),
    [palette.deep],
  );

  return (
    <Animated.View
      entering={withSystemReduceMotion(FadeInDown.duration(600).springify())}
      style={styles.cardOuter}
    >
      <TouchableOpacity
        activeOpacity={1}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={handlePress}
        style={styles.touchable}
        accessibilityRole="button"
        accessibilityLabel={translate('yourMix')}
        accessibilityState={{ busy: isStarting, disabled: isStarting }}
        disabled={isStarting}
        testID="your-mix-card"
      >
        <AnimatedView
          style={[styles.cardInner, { height: cardHeight }, animatedCardStyle]}
          testID="your-mix-backdrop"
        >
          {/* Subtle palette-tinted light shafts over the full-screen ambient backdrop */}
          <AnimatedView
            style={[StyleSheet.absoluteFill, animatedRaysStyle]}
            pointerEvents="none"
            testID="your-mix-light-rays"
          >
            <HeroLightRays width={W} height={cardHeight} palette={palette} />
          </AnimatedView>

          {/* Centered Title Typography & Static Play Control */}
          <View
            style={[
              styles.contentContainer,
              { paddingTop: contentTop, paddingBottom: contentBottom },
            ]}
          >
            <Text
              style={[styles.titleText, { textShadowColor: titleShadowColor }]}
              maxFontSizeMultiplier={1.2}
            >
              {translate('yourMix')}
            </Text>
            <View style={styles.playButton} testID="your-mix-play-button">
              {isStarting ? (
                <ActivityIndicator color={palette.deep} />
              ) : (
                <Ionicons
                  name="play"
                  size={30}
                  color={palette.deep}
                  style={styles.playGlyph}
                />
              )}
            </View>
          </View>
        </AnimatedView>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cardOuter: {
    width: '100%',
    marginBottom: 16,
  },
  touchable: {
    width: '100%',
  },
  cardInner: {
    width: '100%',
    backgroundColor: 'transparent',
    justifyContent: 'center',
    alignItems: 'center',
  },
  contentContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  playButton: {
    marginTop: 22,
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playGlyph: {
    marginLeft: 4,
  },
  titleText: {
    fontSize: 50,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -1.4,
    textAlign: 'center',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 14,
  },
});
