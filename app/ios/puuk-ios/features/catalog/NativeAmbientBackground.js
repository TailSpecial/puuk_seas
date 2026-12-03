import React, { useEffect, useMemo, useState } from 'react';
import { DeviceEventEmitter, StyleSheet, View } from 'react-native';
import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { LinearGradient } from 'expo-linear-gradient';
import { deriveCoverPalette } from '../../shared/color/coverPalette';
import { getSettings } from '../../shared/storage/settings';
import { useTheme } from '../../shared/theme';
import { palette as themePalette } from '../../shared/theme/tokens';

let NativeView = null;
try {
  const ambientModule = requireOptionalNativeModule('PuukAmbient');
  if (
    ambientModule &&
    typeof ambientModule.isSupported === 'function' &&
    ambientModule.isSupported() === true
  ) {
    NativeView = requireNativeView('PuukAmbient') ?? null;
  }
} catch {
  NativeView = null;
}

export const isNativeAmbientAvailable = Boolean(NativeView);

// Same vertical readability vignette as HomeAmbientBackground: preserves top
// header contrast, lets the hero breathe, and deepens the lower track list
// to near-black with a whisper of cover atmosphere behind the glass dock.
const VIGNETTE_COLORS = [
  'rgba(0, 0, 0, 0.16)',
  'rgba(0, 0, 0, 0.04)',
  'rgba(0, 0, 0, 0.28)',
  'rgba(0, 0, 0, 0.68)',
  'rgba(0, 0, 0, 0.88)',
  'rgba(0, 0, 0, 0.94)',
];
const VIGNETTE_LOCATIONS = [0, 0.24, 0.5, 0.72, 0.88, 1];
const VIGNETTE_START = { x: 0.5, y: 0 };
const VIGNETTE_END = { x: 0.5, y: 1 };

function normalizeHomeBackground(value) {
  return value === 'silk' ? 'silk' : 'lava';
}

function NativeAmbientBackground({
  coverColor = null,
  isVisible = true,
  isPlaying = false,
  isCovered = false,
}) {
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
        if (nextMode === 'lava' || nextMode === 'silk') {
          setMode(nextMode);
        }
      },
    );
    setMode(normalizeHomeBackground(getSettings().homeBackground));
    return () => sub.remove();
  }, []);

  const derived = useMemo(() => deriveCoverPalette(coverColor), [coverColor]);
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

  return (
    <View
      style={[StyleSheet.absoluteFillObject, styles.container]}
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
        style={StyleSheet.absoluteFillObject}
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
