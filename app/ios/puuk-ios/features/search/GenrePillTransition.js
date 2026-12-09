import React, { useEffect, useRef } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation, Easing, Extrapolation, interpolate, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { genreArtwork } from './genreArtwork';

const expand = { duration: 420, easing: Easing.bezier(0.25, 0.7, 0.25, 1) };
const collapse = { duration: 360, easing: Easing.inOut(Easing.ease) };
const fade = { duration: 180, easing: Easing.out(Easing.ease) };

export default function GenrePillTransition({ transition, onCovered, onDismissed, onPosterError }) {
  const { id, item, origin, width, height, reveal, closing = false } = transition;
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
      const animation = closing ? opacity : progress;
      animation.set(withTiming(1, closing ? fade : expand, finished => {
        if (finished) scheduleOnRN(onCovered, id);
      }));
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
      const animation = closing ? progress : opacity;
      animation.set(withTiming(0, closing ? collapse : fade, finished => {
        if (finished) scheduleOnRN(onDismissed, id);
      }));
    });
    return () => cancelAnimationFrame(frame);
  }, [closing, id, onDismissed, opacity, progress, reveal]);

  const frame = useDerivedValue(() => {
    const p = progress.get();
    return {
      left: origin.x * (1 - p),
      top: origin.y * (1 - p),
      width: origin.width + (width - origin.width) * p,
      height: origin.height + (height - origin.height) * p,
      borderRadius: origin.width / 2 * (1 - p),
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
    return {
      opacity: posterReady.get() * interpolate(progress.get(), [0.45, 1], [0, 1], Extrapolation.CLAMP),
      transform: [{ translateX: -left }, { translateY: -top }],
    };
  });

  return (
    <View onLayout={() => { laidOut.current = true; startCover(); }} collapsable={false} style={styles.overlay}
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
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 10, elevation: 10, overflow: 'hidden' },
  clip: { position: 'absolute', overflow: 'hidden', backgroundColor: '#292727' },
  artwork: { position: 'absolute', top: 0, left: 0 },
});
