import React, { useEffect, useRef } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation, Easing, Extrapolation, interpolate, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { FullWindowOverlay } from 'react-native-screens';
import { genreArtwork } from './genreArtwork';

// WWDC23 Spring Parameter Conversion, with a perceptual duration of 0.5 s.
function pillSpring(bounce) {
  const frequency = 2 * Math.PI / 0.5;
  return {
    mass: 1,
    stiffness: frequency ** 2,
    damping: 2 * frequency * (1 - bounce),
    // Hand off once the spring has at most 1% of its initial displacement left.
    energyThreshold: 0.01 ** 2,
  };
}
const openingSpring = pillSpring(0.34);
const closingSpring = pillSpring(0.36);
const fade = { duration: 180, easing: Easing.out(Easing.ease) };

export default function GenrePillTransition({ transition, onCovered, onDismissed, onPosterError }) {
  const { id, item, origin, width, height, viewportX = 0, viewportY = 0, reveal, closing = false } = transition;
  const art = genreArtwork(item);
  const progress = useSharedValue(closing ? 1 : 0);
  const posterReady = useSharedValue(0);
  const opacity = useSharedValue(closing ? 0 : 1);
  const firstFrame = useRef(null);
  const laidOut = useRef(false);
  const loaded = useRef(false);

  function startCover() {
    if (firstFrame.current != null || !laidOut.current || (closing && !loaded.current)) return;
    firstFrame.current = requestAnimationFrame(() => {
      const covered = finished => {
        'worklet';
        if (finished) scheduleOnRN(onCovered, id);
      };
      if (closing) opacity.set(withTiming(1, fade, covered));
      else progress.set(withSpring(1, openingSpring, covered));
    });
  }

  function onPosterLoaded() {
    loaded.current = true;
    posterReady.set(closing ? 1 : withTiming(1, fade));
    startCover();
  }

  useEffect(() => () => {
    cancelAnimationFrame(firstFrame.current);
    firstFrame.current = null;
    cancelAnimation(opacity);
    cancelAnimation(progress);
  }, [opacity, progress]);

  useEffect(() => {
    if (!reveal) return;
    // On return the search screen must have a chance to paint under the overlay.
    const frame = requestAnimationFrame(() => {
      const dismissed = finished => {
        'worklet';
        if (finished) scheduleOnRN(onDismissed, id);
      };
      if (closing) progress.set(withSpring(0, closingSpring, dismissed));
      else opacity.set(withTiming(0, fade, dismissed));
    });
    return () => cancelAnimationFrame(frame);
  }, [closing, id, onDismissed, opacity, progress, reveal]);

  const frame = useDerivedValue(() => {
    const p = progress.get();
    const travel = Math.max(0, p);
    // At the end of closing, compress the pill around its center in the grid.
    const scale = 1 + 2 * Math.min(0, p);
    const frameWidth = (origin.width + (width - origin.width) * travel) * scale;
    const frameHeight = (origin.height + (height - origin.height) * travel) * scale;
    return {
      left: origin.x * (1 - travel) + origin.width * (1 - scale) / 2,
      top: origin.y * (1 - travel) + origin.height * (1 - scale) / 2,
      width: frameWidth,
      height: frameHeight,
      borderRadius: Math.min(frameWidth, frameHeight, origin.width * Math.max(0, 1 - p)) / 2,
    };
  });
  const clipStyle = useAnimatedStyle(() => ({ ...frame.get(), opacity: opacity.get() }));
  const portraitStyle = useAnimatedStyle(() => {
    const { width: frameWidth, height: frameHeight } = frame.get();
    return {
      transform: [
        { translateX: (frameWidth - origin.width) / 2 },
        { translateY: (frameHeight - origin.height) / 2 },
        { scale: Math.max(frameWidth / origin.width, frameHeight / origin.height) * 1.06 },
      ],
    };
  });
  const posterStyle = useAnimatedStyle(() => {
    const { left, top } = frame.get();
    const p = progress.get();
    return {
      opacity: posterReady.get() * interpolate(p, [0.45, 1], [0, 1], Extrapolation.CLAMP),
      transform: [{ translateX: -left }, { translateY: -top }, { scale: Math.max(1, p) }],
    };
  });

  const layer = (
    <View onLayout={() => { laidOut.current = true; startCover(); }} collapsable={false}
      style={[styles.overlay, Platform.OS === 'ios'
        ? { left: viewportX, top: viewportY, width, height }
        : StyleSheet.absoluteFill]}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.clip, clipStyle]} needsOffscreenAlphaCompositing>
        <Animated.Image source={art.portrait} resizeMode="cover" fadeDuration={0}
          style={[styles.artwork, { width: origin.width, height: origin.height }, portraitStyle]} />
        <Animated.Image source={art.still} resizeMode="cover" fadeDuration={0}
          style={[styles.artwork, { width, height }, posterStyle]}
          onLoad={onPosterLoaded}
          onError={closing ? () => onPosterError(id) : undefined} />
      </Animated.View>
    </View>
  );
  // The iOS navigation controller owns its screen views. Attach the floating
  // artwork to UIWindow so it stays above both native screens across the pop.
  return Platform.OS === 'ios' ? (
    <FullWindowOverlay unstable_accessibilityContainerViewIsModal={false}>{layer}</FullWindowOverlay>
  ) : layer;
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', zIndex: 10, elevation: 10, overflow: 'hidden' },
  clip: { position: 'absolute', overflow: 'hidden', backgroundColor: '#292727' },
  artwork: { position: 'absolute', top: 0, left: 0 },
});
