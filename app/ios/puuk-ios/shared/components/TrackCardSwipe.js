import React, { forwardRef, useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation, runOnJS, useAnimatedReaction, useAnimatedStyle,
  useDerivedValue, useSharedValue, withSpring,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import {
  actionGeometry, expandedDistance, releaseLevel, restingDistance, swipeIntent,
  EDGE_PAN_THRESHOLD, LEFT_SWIPE_ZONE, RIGHT_SWIPE_ZONE,
  SWIPE_DIAMETER, SWIPE_INSET, SWIPE_PITCH,
} from './trackSwipeMotion';

// The reference covers about 90% of the remaining stretch in 300 ms.
const CAPSULE_SPRING = { mass: 1, stiffness: 169, damping: 26, overshootClamping: true };
const ROW_SPRING = { mass: 1, stiffness: 330, damping: 34, overshootClamping: true };
const BUTTON_SPRING = { mass: 1, stiffness: 300, damping: 24 };
const NO_ACTIONS = [];

function SwipeButton({ action, index, side, geometry, offset, enabled, onClose }) {
  const progress = useSharedValue(0);
  const primary = index === 0;
  const anchor = SWIPE_INSET + index * SWIPE_PITCH;
  const edge = side > 0 ? 'left' : 'right';
  useAnimatedReaction(
    () => offset.value * side > anchor + SWIPE_DIAMETER * 0.55,
    (visible, previous) => {
      if (visible !== previous) progress.value = withSpring(visible ? 1 : 0, BUTTON_SPRING);
    },
  );
  const position = useAnimatedStyle(() => ({
    opacity: Math.max(0, Math.min(1, progress.value)) * (primary ? 1 : geometry.value.secondaryOpacity),
    transform: [
      { translateX: primary ? 0 : side * geometry.value.extra },
      { scale: Math.max(0, progress.value) },
    ],
  }));
  const capsule = useAnimatedStyle(() => ({
    width: SWIPE_DIAMETER + (primary ? geometry.value.extension : 0),
  }));
  const glyph = useAnimatedStyle(() => ({
    transform: [{ translateX: primary ? side * geometry.value.iconShift : 0 }],
  }));
  const caption = useAnimatedStyle(() => ({
    opacity: primary ? geometry.value.primaryCaption : 1,
    transform: [{ translateX: primary ? side * geometry.value.iconShift : 0 }],
  }));

  return (
    <Animated.View
      style={[styles.buttonSlot, { [edge]: anchor, zIndex: primary ? 1 : 0 }, position]}
      pointerEvents={enabled ? 'auto' : 'none'}
      accessibilityElementsHidden={!enabled}
      importantForAccessibility={enabled ? 'auto' : 'no-hide-descendants'}
    >
      <Pressable
        accessibilityRole="button" accessibilityLabel={action.label} disabled={!enabled}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]} hitSlop={{ left: 4, right: 4 }}
        onPress={() => {
          if (!enabled) return;
          // During the return spring the capsule can still cover the button's center.
          const { extension, extra } = geometry.value;
          if (!primary && extension - extra >= index * SWIPE_PITCH - SWIPE_DIAMETER / 2) return;
          if (onClose()) action.onPress();
        }}
      >
        <Animated.View style={[styles.circle, { [edge]: 0, backgroundColor: action.color }, capsule]} />
        <Animated.View style={[styles.glyph, glyph]}>
          <Ionicons name={action.icon} size={22} color="#fff" />
        </Animated.View>
        <Animated.View style={[styles.caption, caption]}>
          <Text style={styles.label} numberOfLines={1} adjustsFontSizeToFit>{action.caption}</Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

function ActionTray({ actions, side, offset, expansion, level, close }) {
  const count = actions.length;
  const visibleWidth = useAnimatedStyle(() => ({ width: Math.max(0, side * offset.value) }));
  const geometry = useDerivedValue(() => actionGeometry(
    Math.max(0, side * offset.value), count, Math.max(0, side * expansion.value),
  ));
  return (
    <Animated.View pointerEvents="box-none" style={[styles.tray, side > 0 ? styles.left : styles.right, visibleWidth]}>
      {actions.map((action, index) => (
        <SwipeButton key={index} action={action} index={index} side={side}
          geometry={geometry} offset={offset} enabled={side * level > index} onClose={close} />
      ))}
    </Animated.View>
  );
}

export default forwardRef(function TrackCardSwipe({
  leading = NO_ACTIONS, trailing = NO_ACTIONS, enabled = true, dismissOnAction = false, fromEdges = false, children,
}, ref) {
  const drag = useSharedValue(0);
  const start = useSharedValue(0);
  const width = useSharedValue(0);
  const settled = useSharedValue(0);
  const armed = useSharedValue(0);
  const expansion = useSharedValue(0);
  const [mounted, setMounted] = useState(false);
  const [level, setLevel] = useState(0);
  const openLevel = useRef(0);
  const publishLevel = useCallback((next) => {
    openLevel.current = next;
    setLevel(next);
  }, []);
  const leadingCount = leading.length;
  const trailingCount = trailing.length;
  const primary = useRef(null);
  const heldForRemoval = useRef(false);
  useLayoutEffect(() => {
    primary.current = { leading: leading[0]?.onPress, trailing: trailing[0]?.onPress };
  }, [leading, trailing]);
  const performPrimary = useCallback((side) => {
    const action = side > 0 ? primary.current.leading : primary.current.trailing;
    heldForRemoval.current = dismissOnAction;
    action?.();
  }, [dismissOnAction]);
  const offset = useDerivedValue(() => {
    const progress = expansion.value;
    const count = progress > 0 ? leadingCount : trailingCount;
    return drag.value * (1 - Math.abs(progress)) + expandedDistance(width.value, count) * progress;
  });

  const close = useCallback(() => {
    if (!openLevel.current) return false;
    publishLevel(0);
    settled.value = 0;
    drag.value = withSpring(0, ROW_SPRING, (finished) => {
      if (finished) runOnJS(setMounted)(false);
    });
    return true;
  }, [drag, settled, publishLevel]);
  useImperativeHandle(ref, () => ({ close }), [close]);

  const closeForAction = useCallback(() => {
    if (!dismissOnAction) return close();
    if (!openLevel.current) return false;
    heldForRemoval.current = true;
    publishLevel(0);
    return true;
  }, [close, dismissOnAction, publishLevel]);

  // Undo can restore the same mounted cell before its exit has finished.
  useLayoutEffect(() => {
    if (!enabled || !heldForRemoval.current) return;
    heldForRemoval.current = false;
    drag.value = 0;
    expansion.value = 0;
    settled.value = 0;
    publishLevel(0);
    setMounted(false);
  }, [enabled, drag, expansion, settled, publishLevel]);

  const makePan = useCallback(() => Gesture.Pan()
    .enabled(enabled)
    .failOffsetY([-10, 10])
    .onStart(({ translationX }) => {
      cancelAnimation(drag);
      start.value = drag.value - translationX;
      runOnJS(setMounted)(true);
      runOnJS(publishLevel)(0);
    })
    .onUpdate(({ translationX }) => {
      const intent = swipeIntent(start.value + translationX, width.value, leadingCount, trailingCount, armed.value);
      drag.value = intent.travel;
      if (intent.armed !== armed.value) {
        armed.value = intent.armed;
        expansion.value = withSpring(intent.armed, CAPSULE_SPRING);
      }
    })
    .onEnd(({ translationX, velocityX }, success) => {
      const release = swipeIntent(start.value + translationX, width.value, leadingCount, trailingCount, armed.value);
      const commit = success && armed.value !== 0 && release.armed === armed.value;
      if (commit) {
        runOnJS(performPrimary)(armed.value);
        if (dismissOnAction) {
          armed.value = 0;
          return;
        }
      }
      armed.value = 0;
      expansion.value = withSpring(0, CAPSULE_SPRING);
      let next = settled.value;
      if (success) next = commit ? 0 : releaseLevel(release.travel, velocityX, leadingCount, trailingCount);
      settled.value = next;
      runOnJS(publishLevel)(next);
      drag.value = withSpring(Math.sign(next) * restingDistance(Math.abs(next)), {
        ...ROW_SPRING, velocity: success && !commit ? Math.max(-1200, Math.min(1200, velocityX)) : 0,
      }, (finished) => {
        if (finished && next === 0) runOnJS(setMounted)(false);
      });
    }), [enabled, dismissOnAction, leadingCount, trailingCount, armed, expansion, drag, width, settled, start, publishLevel, performPrimary]);

  const gesture = useMemo(() => {
    if (!fromEdges) return makePan().activeOffsetX([-10, 10]);
    // Native hit testing checks the initial touch only. A drag can then cross the whole row.
    return Gesture.Race(
      makePan().hitSlop(LEFT_SWIPE_ZONE).activeOffsetX(EDGE_PAN_THRESHOLD).failOffsetX(-EDGE_PAN_THRESHOLD),
      makePan().hitSlop(RIGHT_SWIPE_ZONE).activeOffsetX(-EDGE_PAN_THRESHOLD).failOffsetX(EDGE_PAN_THRESHOLD),
    );
  }, [fromEdges, makePan]);

  const move = useAnimatedStyle(() => ({
    transform: [{ translateX: offset.value }],
    borderRadius: 22 * Math.min(1, Math.abs(offset.value) / SWIPE_DIAMETER),
  }));
  const surface = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.abs(offset.value) / SWIPE_DIAMETER) }));

  return (
    <GestureDetector gesture={gesture}>
      <View style={styles.clip} onLayout={(event) => { width.value = event.nativeEvent.layout.width; }}>
        {mounted && leadingCount > 0 && (
          <ActionTray actions={leading} side={1} offset={offset} expansion={expansion} level={level} close={closeForAction} />
        )}
        {mounted && trailingCount > 0 && (
          <ActionTray actions={trailing} side={-1} offset={offset} expansion={expansion} level={level} close={closeForAction} />
        )}
        <Animated.View style={[styles.foreground, move]}>
          <Animated.View pointerEvents="none" style={[styles.surface, surface]} />
          {children}
        </Animated.View>
      </View>
    </GestureDetector>
  );
});

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  tray: { position: 'absolute', top: 0, bottom: 0, overflow: 'hidden' },
  left: { left: 0 },
  right: { right: 0 },
  foreground: { zIndex: 2, overflow: 'hidden', borderCurve: 'continuous' },
  surface: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 2, backgroundColor: '#121212', borderRadius: 22, borderCurve: 'continuous' },
  buttonSlot: { position: 'absolute', top: 0, bottom: 2, width: SWIPE_DIAMETER, justifyContent: 'center' },
  button: { height: 66, justifyContent: 'flex-start', paddingTop: 3 },
  pressed: { opacity: 0.7 },
  circle: { position: 'absolute', top: 3, height: SWIPE_DIAMETER, borderRadius: SWIPE_DIAMETER / 2 },
  glyph: { width: SWIPE_DIAMETER, height: SWIPE_DIAMETER, alignItems: 'center', justifyContent: 'center' },
  caption: { width: SWIPE_PITCH, marginLeft: (SWIPE_DIAMETER - SWIPE_PITCH) / 2, marginTop: 3 },
  label: { color: '#aaaab0', fontSize: 11, lineHeight: 14, textAlign: 'center', fontWeight: '500' },
});
