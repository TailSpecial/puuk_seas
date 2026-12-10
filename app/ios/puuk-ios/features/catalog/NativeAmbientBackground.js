import React, { useEffect, useMemo, useState } from 'react';
import { DeviceEventEmitter, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { deriveAmbientPalette } from '../../shared/color/coverPalette';
import { getSettings } from '../../shared/storage/settings';
import {
  HOME_BACKGROUNDS,
  normalizeHomeBackground,
} from '../../shared/storage/homeBackgrounds';
import { useTheme } from '../../shared/theme';
import { palette as themePalette } from '../../shared/theme/tokens';
import {
  NativeAmbientView,
  getNativeAmbientStatus,
  isNativeAmbientAvailable,
  readShaderState,
} from './nativeAmbient';

const NativeView = NativeAmbientView;

export { getNativeAmbientStatus, isNativeAmbientAvailable };

// If the Metal shader fails to compile on a device, fall back to the
// Reanimated background instead of leaving Home black.
function useShaderFailed() {
  const [failed, setFailed] = useState(() => readShaderState() === 'failed');
  useEffect(() => {
    if (failed || !NativeView) return undefined;
    const timers = [600, 2000, 5000].map((delay) =>
      setTimeout(() => {
        if (readShaderState() === 'failed') setFailed(true);
      }, delay),
    );
    return () => timers.forEach(clearTimeout);
  }, [failed]);
  return failed;
}

// Light readability vignette: preserves top header contrast, leaves the hero
// open to show the Metal shader colour, and deepens the lower track list to
// near-black with a whisper of cover atmosphere behind the glass dock.
const VIGNETTE_COLORS = [
  'rgba(0, 0, 0, 0.16)',
  'rgba(0, 0, 0, 0)',
  'rgba(0, 0, 0, 0.12)',
  'rgba(0, 0, 0, 0.62)',
  'rgba(0, 0, 0, 0.86)',
  'rgba(0, 0, 0, 0.94)',
];
const VIGNETTE_LOCATIONS = [0, 0.22, 0.48, 0.72, 0.88, 1];
const VIGNETTE_START = { x: 0.5, y: 0 };
const VIGNETTE_END = { x: 0.5, y: 1 };

function NativeAmbientBackground({
  coverColor = null,
  isVisible = true,
  isPlaying = false,
  isCovered = false,
  isPlayingShared,
}) {
  const shaderFailed = useShaderFailed();
  const { reduceMotion: themeReduceMotion } = useTheme();
  const reduceMotion = Boolean(themeReduceMotion);

  const [mode, setMode] = useState(() =>
    normalizeHomeBackground(getSettings().homeBackground),
  );

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(
      'PUUK_SETTINGS_CHANGED',
      (next) => {
        const nextMode =
          next?.homeBackground ??
          (next?.key === 'homeBackground' ? next.value : undefined);
        if (HOME_BACKGROUNDS.includes(nextMode)) {
          setMode(nextMode);
        }
      },
    );
    setMode(normalizeHomeBackground(getSettings().homeBackground));
    return () => sub.remove();
  }, []);

  const derived = useMemo(() => deriveAmbientPalette(coverColor), [coverColor]);
  const palette = useMemo(
    () => ({
      primary: derived.primary,
      highlight: derived.highlight,
      deep: derived.deep,
      adjacent: derived.adjacent,
      base: derived.baseTop,
    }),
    [
      derived.primary,
      derived.highlight,
      derived.deep,
      derived.adjacent,
      derived.baseTop,
    ],
  );

  if (!NativeView) return null;
  if (shaderFailed) {
    // Lazy: the Reanimated fallback is only needed when Metal fails.
    const HomeAmbientBackground = require('./HomeAmbientBackground').default;
    return (
      <HomeAmbientBackground
        coverColor={coverColor}
        isVisible={isVisible}
        isPlayingShared={isPlayingShared}
      />
    );
  }

  return (
    <View
      style={[StyleSheet.absoluteFill, styles.container]}
      pointerEvents="none"
      accessibilityElementsHidden={true}
      importantForAccessibility="no-hide-descendants"
      testID="native-ambient-background"
    >
      <NativeView
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
        mode={mode}
        palette={palette}
        primaryColor={palette.primary}
        highlightColor={palette.highlight}
        deepColor={palette.deep}
        adjacentColor={palette.adjacent}
        baseColor={palette.base}
        playing={!!isPlaying}
        active={Boolean(isVisible && !isCovered)}
        reduceMotion={reduceMotion}
        reactive
        testID="native-ambient-view"
      />
      <LinearGradient
        colors={VIGNETTE_COLORS}
        locations={VIGNETTE_LOCATIONS}
        start={VIGNETTE_START}
        end={VIGNETTE_END}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
        testID="home-ambient-readability-vignette"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    backgroundColor: themePalette.background,
    zIndex: 0,
  },
});

export default React.memo(NativeAmbientBackground);
