import React, { useEffect } from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
  Easing,
} from 'react-native-reanimated';

const { width, height } = Dimensions.get('window');

/**
 * WaveAuraBackground
 * Recreates the ethereal fluid glowing aurora background of Yandex Music «Моя волна».
 * Organic glowing blobs pulse and rotate smoothly on the UI thread.
 */
const WaveAuraBackground = ({ isPlaying = true, accentColor = '#7C3AED' }) => {
  // Shared values for organic floating fluid motion
  const blob1X = useSharedValue(0);
  const blob1Y = useSharedValue(0);
  const blob1Scale = useSharedValue(1);

  const blob2X = useSharedValue(0);
  const blob2Y = useSharedValue(0);
  const blob2Scale = useSharedValue(1);

  const blob3Scale = useSharedValue(1);
  const blob3Rotate = useSharedValue(0);

  useEffect(() => {
    // Blob 1: upper fluid motion
    blob1X.value = withRepeat(
      withSequence(
        withTiming(45, { duration: 6000, easing: Easing.inOut(Easing.sin) }),
        withTiming(-35, { duration: 7000, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 5500, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      true
    );
    blob1Y.value = withRepeat(
      withSequence(
        withTiming(-40, { duration: 6500, easing: Easing.inOut(Easing.quad) }),
        withTiming(50, { duration: 8000, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 6000, easing: Easing.inOut(Easing.quad) })
      ),
      -1,
      true
    );
    blob1Scale.value = withRepeat(
      withSequence(
        withTiming(1.22, { duration: 5000, easing: Easing.inOut(Easing.sin) }),
        withTiming(0.88, { duration: 6500, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      true
    );

    // Blob 2: lower/center fluid motion
    blob2X.value = withRepeat(
      withSequence(
        withTiming(-50, { duration: 7500, easing: Easing.inOut(Easing.sin) }),
        withTiming(40, { duration: 6800, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 6000, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      true
    );
    blob2Y.value = withRepeat(
      withSequence(
        withTiming(45, { duration: 7200, easing: Easing.inOut(Easing.quad) }),
        withTiming(-40, { duration: 6400, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 7000, easing: Easing.inOut(Easing.quad) })
      ),
      -1,
      true
    );
    blob2Scale.value = withRepeat(
      withSequence(
        withTiming(1.3, { duration: 6000, easing: Easing.inOut(Easing.sin) }),
        withTiming(0.9, { duration: 7500, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      true
    );

    // Blob 3: subtle rotation & rhythm pulse
    blob3Rotate.value = withRepeat(
      withTiming(360, { duration: 24000, easing: Easing.linear }),
      -1,
      false
    );
    blob3Scale.value = withRepeat(
      withSequence(
        withTiming(isPlaying ? 1.15 : 1.05, { duration: 3500, easing: Easing.inOut(Easing.quad) }),
        withTiming(0.95, { duration: 4000, easing: Easing.inOut(Easing.quad) })
      ),
      -1,
      true
    );
  }, [isPlaying]);

  const blob1Style = useAnimatedStyle(() => ({
    transform: [
      { translateX: blob1X.value },
      { translateY: blob1Y.value },
      { scale: blob1Scale.value },
    ],
  }));

  const blob2Style = useAnimatedStyle(() => ({
    transform: [
      { translateX: blob2X.value },
      { translateY: blob2Y.value },
      { scale: blob2Scale.value },
    ],
  }));

  const blob3Style = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${blob3Rotate.value}deg` },
      { scale: blob3Scale.value },
    ],
  }));

  return (
    <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
      {/* Deep dark violet foundation */}
      <LinearGradient
        colors={['#100726', '#1D0C3E', '#2D115C', '#130626']}
        locations={[0, 0.35, 0.7, 1]}
        style={StyleSheet.absoluteFillObject}
      />

      {/* Fluid Light Blob 1 (Top Center / Indigo Aura) */}
      <Animated.View
        style={[
          styles.blob,
          styles.blob1,
          blob1Style,
        ]}
      >
        <LinearGradient
          colors={['#6366F1', '#4F46E5', '#312E81']}
          style={StyleSheet.absoluteFillObject}
        />
      </Animated.View>

      {/* Fluid Light Blob 2 (Center / Deep Violet Glowing Wave) */}
      <Animated.View
        style={[
          styles.blob,
          styles.blob2,
          blob2Style,
        ]}
      >
        <LinearGradient
          colors={['#8B5CF6', '#7C3AED', '#4C1D95']}
          style={StyleSheet.absoluteFillObject}
        />
      </Animated.View>

      {/* Fluid Light Blob 3 (Organic Glow behind Artist & Cover) */}
      <Animated.View
        style={[
          styles.blob,
          styles.blob3,
          blob3Style,
        ]}
      >
        <LinearGradient
          colors={['#A855F7', '#6D28D9', '#2E1065']}
          style={StyleSheet.absoluteFillObject}
        />
      </Animated.View>

      {/* Secondary accent shimmer */}
      <Animated.View
        style={[
          styles.blob,
          styles.blobAccent,
          blob1Style,
        ]}
      >
        <LinearGradient
          colors={['rgba(59, 130, 246, 0.45)', 'rgba(147, 51, 234, 0.35)', 'transparent']}
          style={StyleSheet.absoluteFillObject}
        />
      </Animated.View>

      {/* Blur overlay for smooth organic liquid dispersion */}
      <BlurView intensity={70} tint="dark" style={StyleSheet.absoluteFillObject} />

      {/* Subtle vignette for high contrast on controls and typography */}
      <LinearGradient
        colors={['rgba(10, 5, 24, 0.4)', 'transparent', 'rgba(10, 5, 24, 0.75)']}
        locations={[0, 0.5, 1]}
        style={StyleSheet.absoluteFillObject}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  blob: {
    position: 'absolute',
    borderRadius: 999,
    opacity: 0.65,
  },
  blob1: {
    width: width * 0.95,
    height: width * 0.95,
    top: height * 0.08,
    left: width * 0.05,
  },
  blob2: {
    width: width * 1.1,
    height: width * 1.1,
    top: height * 0.28,
    left: -width * 0.1,
  },
  blob3: {
    width: width * 0.85,
    height: width * 0.85,
    top: height * 0.18,
    alignSelf: 'center',
    opacity: 0.55,
  },
  blobAccent: {
    width: width * 0.75,
    height: width * 0.75,
    top: height * 0.45,
    right: -width * 0.15,
    opacity: 0.4,
  },
});

export default React.memo(WaveAuraBackground);
