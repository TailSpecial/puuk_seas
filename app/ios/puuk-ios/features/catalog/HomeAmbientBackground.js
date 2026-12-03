import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import Animated, {
  Easing,
  cancelAnimation,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { audioEnergy, audioPulse } from '../../shared/audio/audioLevels';
import { requestAudioReactivity } from '../../shared/audio/audioReactivity';
import { deriveCoverPalette } from '../../shared/color/coverPalette';

const TWO_PI = Math.PI * 2;
const AMBIENT_DRIFT_DURATION_MS = 24000;
const PLAY_SWIRL_DURATION_MS = 17000;
const PAUSE_SETTLE_DURATION_MS = 650;
const CROSSFADE_DURATION_MS = 800;
const REDUCED_CROSSFADE_MS = 320;
const PLAY_MIX_SPRING = { damping: 24, stiffness: 120, mass: 1 };

function startPlaybackSwirl(phaseA, phaseB, playMix) {
  'worklet';
  const drift = (phaseA.value || 0) % TWO_PI;
  phaseA.value = drift;
  phaseA.value = withRepeat(
    withTiming(drift + TWO_PI, {
      duration: AMBIENT_DRIFT_DURATION_MS,
      easing: Easing.linear,
    }),
    -1,
    false,
  );
  const base = (phaseB.value || 0) % TWO_PI;
  phaseB.value = base;
  phaseB.value = withRepeat(
    withTiming(base + TWO_PI, {
      duration: PLAY_SWIRL_DURATION_MS,
      easing: Easing.linear,
    }),
    -1,
    false,
  );
  playMix.value = withSpring(1, PLAY_MIX_SPRING);
}

function settlePlaybackOnPause(phaseA, phaseB, playMix) {
  'worklet';
  // Paused: the backdrop comes to rest, so an idle Home costs no frames.
  cancelAnimation(phaseA);
  cancelAnimation(phaseB);
  playMix.value = withTiming(0, {
    duration: PAUSE_SETTLE_DURATION_MS,
    easing: Easing.out(Easing.quad),
  });
}

function stopPlaybackMotion(phaseA, phaseB, playMix) {
  'worklet';
  cancelAnimation(phaseA);
  cancelAnimation(phaseB);
  cancelAnimation(playMix);
  playMix.value = 0;
}

/**
 * Filter-free Gaussian-falloff radial gradient blob, rasterized once onto a
 * hardware texture so only transform and opacity animate per frame.
 */
const SoftBlob = React.memo(function SoftBlob({
  gradientId,
  size,
  innerColor,
  midColor,
  outerColor,
  peakOpacity,
}) {
  return (
    <View
      style={{ width: size, height: size }}
      pointerEvents="none"
      shouldRasterizeIOS
      renderToHardwareTextureAndroid
    >
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Defs>
          <RadialGradient
            id={gradientId}
            cx="50%"
            cy="50%"
            rx="50%"
            ry="50%"
          >
            <Stop
              offset="0%"
              stopColor={innerColor}
              stopOpacity={peakOpacity}
            />
            <Stop
              offset="25%"
              stopColor={innerColor}
              stopOpacity={peakOpacity * 0.72}
            />
            <Stop
              offset="50%"
              stopColor={midColor}
              stopOpacity={peakOpacity * 0.34}
            />
            <Stop
              offset="75%"
              stopColor={outerColor}
              stopOpacity={peakOpacity * 0.09}
            />
            <Stop offset="100%" stopColor={outerColor} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect
          x="0"
          y="0"
          width={size}
          height={size}
          fill={`url(#${gradientId})`}
        />
      </Svg>
    </View>
  );
});

/**
 * Complete palette snapshot (opaque tinted base + 4 rasterized liquid blobs).
 * Keeping the base opaque lets the incoming snapshot dissolve linearly over
 * the outgoing snapshot with no brightness dip or flicker.
 */
const PaletteLayer = React.memo(function PaletteLayer({
  palette,
  layerId,
  width,
  height,
  blob1Style,
  blob2Style,
  blob3Style,
  blob4Style,
}) {
  const primarySize = Math.round(width * 1.48);
  const adjacentSize = Math.round(width * 1.42);
  const deepSize = Math.round(width * 1.46);
  const highlightSize = Math.round(width * 1.18);

  return (
    <View
      style={[StyleSheet.absoluteFillObject, styles.paletteBase]}
      pointerEvents="none"
    >
      <LinearGradient
        colors={[palette.baseTop, palette.deep, '#050507', '#000000']}
        locations={[0, 0.28, 0.68, 1]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFillObject}
        pointerEvents="none"
      />

      {/* Blob 1: Primary atmospheric bloom behind header and hero */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.blobAnchor,
          {
            left: Math.round(-width * 0.34),
            top: Math.round(-height * 0.14),
          },
          blob1Style,
        ]}
        testID={`home-ambient-blob-primary-${layerId}`}
      >
        <SoftBlob
          gradientId={`home-blob-primary-${layerId}`}
          size={primarySize}
          innerColor={palette.primary}
          midColor={palette.primary}
          outerColor={palette.deep}
          peakOpacity={0.86}
        />
      </Animated.View>

      {/* Blob 2: Analogous hue current sweeping across hero and genre mixes */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.blobAnchor,
          {
            left: Math.round(width * 0.04),
            top: Math.round(height * 0.04),
          },
          blob2Style,
        ]}
        testID={`home-ambient-blob-adjacent-${layerId}`}
      >
        <SoftBlob
          gradientId={`home-blob-adjacent-${layerId}`}
          size={adjacentSize}
          innerColor={palette.adjacent}
          midColor={palette.adjacent}
          outerColor={palette.primary}
          peakOpacity={0.78}
        />
      </Animated.View>

      {/* Blob 3: Deep atmospheric underglow behind mixes, recent, and dock */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.blobAnchor,
          {
            left: Math.round(-width * 0.28),
            top: Math.round(height * 0.38),
          },
          blob3Style,
        ]}
        testID={`home-ambient-blob-deep-${layerId}`}
      >
        <SoftBlob
          gradientId={`home-blob-deep-${layerId}`}
          size={deepSize}
          innerColor={palette.primary}
          midColor={palette.deep}
          outerColor={palette.adjacent}
          peakOpacity={0.5}
        />
      </Animated.View>

      {/* Blob 4: Luminous focal highlight & beat bloom behind "your mix" */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.blobAnchor,
          {
            left: Math.round((width - highlightSize) / 2),
            top: Math.round(-height * 0.06),
          },
          blob4Style,
        ]}
        testID={`home-ambient-blob-highlight-${layerId}`}
      >
        <SoftBlob
          gradientId={`home-blob-highlight-${layerId}`}
          size={highlightSize}
          innerColor={palette.highlight}
          midColor={palette.primary}
          outerColor={palette.primary}
          peakOpacity={0.74}
        />
      </Animated.View>
    </View>
  );
});

function HomeAmbientBackground({
  coverColor = null,
  isVisible = true,
  isPlayingShared,
}) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const width = windowWidth || 390;
  const height = windowHeight || 844;

  const reducedMotion = Boolean(useReducedMotion());
  const animate = Boolean(isVisible) && !reducedMotion;

  const nextPalette = useMemo(
    () => deriveCoverPalette(coverColor),
    [coverColor],
  );
  const nextLayerIdRef = useRef(1);
  const fadeTokenRef = useRef(0);
  const [layers, setLayers] = useState(() => ({
    current: { id: 1, palette: nextPalette },
    outgoing: null,
  }));

  // 2 shared circular phase oscillators drive all 4 layers with quasi-periodic
  // (24s / 17s) liquid motion. They run only while music plays and Home is on
  // screen; otherwise the backdrop rests and costs no frames.
  const phaseA = useSharedValue(0);
  const phaseB = useSharedValue(0);
  const playMix = useSharedValue(0);
  const loopsAllowed = useSharedValue(animate ? 1 : 0);
  const crossfade = useSharedValue(1);

  const clearOutgoingLayer = useCallback((token) => {
    if (fadeTokenRef.current !== token) return;
    setLayers((prev) => (prev.outgoing ? { ...prev, outgoing: null } : prev));
  }, []);

  // Double-buffered palette crossfade when the track's cover palette changes.
  useEffect(() => {
    if (nextPalette.key === layers.current.palette.key) return;
    const id = ++nextLayerIdRef.current;
    fadeTokenRef.current = id;

    if (!isVisible) {
      cancelAnimation(crossfade);
      crossfade.value = 1;
      setLayers({ current: { id, palette: nextPalette }, outgoing: null });
      return;
    }

    setLayers((prev) => ({
      outgoing: prev.current,
      current: { id, palette: nextPalette },
    }));
    crossfade.value = 0;
    crossfade.value = withTiming(
      1,
      {
        duration: reducedMotion ? REDUCED_CROSSFADE_MS : CROSSFADE_DURATION_MS,
        easing: Easing.out(Easing.cubic),
      },
      (finished) => {
        if (finished) {
          runOnJS(clearOutgoingLayer)(id);
        }
      },
    );
  }, [
    nextPalette,
    layers.current.palette.key,
    isVisible,
    reducedMotion,
    crossfade,
    clearOutgoingLayer,
  ]);

  // Drop any in-flight crossfade buffer immediately when Home leaves screen.
  useEffect(() => {
    if (!isVisible) {
      cancelAnimation(crossfade);
      crossfade.value = 1;
      setLayers((prev) => (prev.outgoing ? { ...prev, outgoing: null } : prev));
    }
  }, [isVisible, crossfade]);

  // Request live audio energy/beat sampling only while the animated backdrop is on screen.
  useEffect(() => (animate ? requestAudioReactivity() : undefined), [animate]);

  useEffect(() => {
    loopsAllowed.value = animate ? 1 : 0;
  }, [animate, loopsAllowed]);

  // 0 = paused/hidden, 1 = paused/visible, 2 = playing/hidden, 3 = playing/visible.
  // Driven on the UI thread so play/pause never re-renders this tree.
  useAnimatedReaction(
    () =>
      (isPlayingShared && isPlayingShared.value ? 2 : 0) + loopsAllowed.value,
    (state, previous) => {
      if (state === previous) return;
      const visible = state % 2 === 1;
      if (state === 3) {
        startPlaybackSwirl(phaseA, phaseB, playMix);
      } else if (previous === 3) {
        if (visible) {
          settlePlaybackOnPause(phaseA, phaseB, playMix);
        } else {
          stopPlaybackMotion(phaseA, phaseB, playMix);
        }
      } else if (!visible) {
        stopPlaybackMotion(phaseA, phaseB, playMix);
      }
    },
    [isPlayingShared],
  );

  // Cancel every UI-thread animation cleanly on unmount.
  useEffect(
    () => () => {
      cancelAnimation(phaseA);
      cancelAnimation(phaseB);
      cancelAnimation(playMix);
      cancelAnimation(crossfade);
    },
    [phaseA, phaseB, playMix, crossfade],
  );

  const currentLayerStyle = useAnimatedStyle(() => ({
    opacity: crossfade.value,
  }));

  const blob1Style = useAnimatedStyle(() => {
    const a = phaseA.value;
    const b = phaseB.value;
    const play = playMix.value;
    const energy = audioEnergy.value;
    const pulse = audioPulse.value;
    const amp = 0.42 + 0.58 * play;
    return {
      opacity: Math.min(
        1,
        0.74 + 0.06 * Math.sin(a) + play * (0.14 * energy + 0.06 * pulse),
      ),
      transform: [
        { translateX: (Math.sin(a) * 26 + Math.cos(b) * 14) * amp },
        { translateY: (Math.cos(a) * 20 - 10 * play * energy) * amp },
        {
          scale:
            1 +
            0.04 * Math.sin(b) * amp +
            play * (0.16 * energy + 0.06 * pulse),
        },
      ],
    };
  });

  const blob2Style = useAnimatedStyle(() => {
    const a = phaseA.value;
    const b = phaseB.value;
    const play = playMix.value;
    const energy = audioEnergy.value;
    const pulse = audioPulse.value;
    const amp = 0.42 + 0.58 * play;
    return {
      opacity: Math.min(
        1,
        0.66 + 0.07 * Math.cos(a) + play * (0.16 * energy + 0.08 * pulse),
      ),
      transform: [
        { translateX: (-Math.cos(b) * 30 + Math.sin(a) * 12) * amp },
        { translateY: (Math.sin(b) * 24 - 14 * play * energy) * amp },
        { rotate: `${(Math.sin(a) * 12 + Math.cos(b) * 8) * amp}deg` },
        {
          scale:
            1 +
            0.04 * Math.cos(a) * amp +
            play * (0.14 * energy + 0.05 * pulse),
        },
      ],
    };
  });

  const blob3Style = useAnimatedStyle(() => {
    const a = phaseA.value;
    const b = phaseB.value;
    const play = playMix.value;
    const energy = audioEnergy.value;
    const pulse = audioPulse.value;
    const amp = 0.4 + 0.6 * play;
    return {
      opacity: Math.min(
        1,
        0.54 + 0.06 * Math.sin(a + 1.4) + play * (0.14 * energy + 0.06 * pulse),
      ),
      transform: [
        { translateX: Math.sin(b + 1.1) * 24 * amp },
        { translateY: -Math.cos(a + 0.7) * 18 * amp },
        {
          scale:
            1 +
            0.03 * Math.sin(a + 2) * amp +
            play * (0.11 * energy + 0.04 * pulse),
        },
      ],
    };
  });

  const blob4Style = useAnimatedStyle(() => {
    const a = phaseA.value;
    const b = phaseB.value;
    const play = playMix.value;
    const energy = audioEnergy.value;
    const pulse = audioPulse.value;
    const amp = 0.35 + 0.65 * play;
    return {
      opacity: Math.min(
        1,
        0.4 +
          0.06 * Math.cos(a + 0.8) +
          play * (0.18 * energy + 0.34 * pulse),
      ),
      transform: [
        { translateX: Math.cos(a + 0.5) * 18 * amp },
        { translateY: (Math.sin(b + 2.1) * 14 - 10 * play * pulse) * amp },
        {
          scale:
            0.96 +
            0.04 * Math.cos(b) * amp +
            play * (0.14 * energy + 0.16 * pulse),
        },
      ],
    };
  });

  return (
    <View
      style={[StyleSheet.absoluteFillObject, styles.container]}
      pointerEvents="none"
      accessibilityElementsHidden={true}
      importantForAccessibility="no-hide-descendants"
      testID="home-ambient-background"
    >
      {layers.outgoing && (
        <View
          key={layers.outgoing.id}
          style={StyleSheet.absoluteFillObject}
          pointerEvents="none"
          testID="home-ambient-outgoing-layer"
        >
          <PaletteLayer
            palette={layers.outgoing.palette}
            layerId={String(layers.outgoing.id)}
            width={width}
            height={height}
            blob1Style={blob1Style}
            blob2Style={blob2Style}
            blob3Style={blob3Style}
            blob4Style={blob4Style}
          />
        </View>
      )}

      <Animated.View
        key={layers.current.id}
        style={[StyleSheet.absoluteFillObject, currentLayerStyle]}
        pointerEvents="none"
        testID="home-ambient-current-layer"
      >
        <PaletteLayer
          palette={layers.current.palette}
          layerId={String(layers.current.id)}
          width={width}
          height={height}
          blob1Style={blob1Style}
          blob2Style={blob2Style}
          blob3Style={blob3Style}
          blob4Style={blob4Style}
        />
      </Animated.View>

      {/* Smooth vertical readability vignette: preserves top header contrast,
          lets the hero breathe, and deepens the lower track list to near-black
          with a whisper of cover atmosphere behind the glass dock. */}
      <LinearGradient
        colors={[
          'rgba(0, 0, 0, 0.16)',
          'rgba(0, 0, 0, 0.04)',
          'rgba(0, 0, 0, 0.28)',
          'rgba(0, 0, 0, 0.68)',
          'rgba(0, 0, 0, 0.88)',
          'rgba(0, 0, 0, 0.94)',
        ]}
        locations={[0, 0.24, 0.5, 0.72, 0.88, 1]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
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
    backgroundColor: '#000000',
    zIndex: 0,
  },
  paletteBase: {
    backgroundColor: '#000000',
  },
  blobAnchor: {
    position: 'absolute',
  },
});

export default React.memo(HomeAmbientBackground);
