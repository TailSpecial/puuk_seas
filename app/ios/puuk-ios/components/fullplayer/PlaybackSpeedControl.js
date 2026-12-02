import { useTranslation } from '../../shared/localization/useLanguage';
import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Dimensions,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Slider from '@react-native-community/slider';
import Animated, {
  ReduceMotion,
  runOnJS,
  runOnUI,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {
  MIN_PLAYBACK_RATE,
  MAX_PLAYBACK_RATE,
  PLAYBACK_RATE_STEP,
  normalizePlaybackRate,
} from '../../utils/playbackSpeed';
import { normalizeReverbMix } from '../../utils/reverb';
import { GlassSurface, useTheme, useThemedStyles } from '../../shared/theme';
import ReverbVisualizer, { REVERB_VISUAL_HEIGHT } from './ReverbVisualizer';

const PANEL_WIDTH = 320;
const PANEL_HEIGHT = 200 + REVERB_VISUAL_HEIGHT;
const REDUCE_MOTION_NEVER = ReduceMotion?.Never ?? 'never';

const formatRate = (rate) => `${Number(rate.toFixed(3))}×`;

function useLiveValue(value, normalize, onChange) {
  const [display, setDisplay] = useState(value);
  const latest = useRef(value);
  const previewPending = useRef(false);
  useEffect(() => {
    latest.current = value;
    previewPending.current = false;
    setDisplay(value);
  }, [value]);

  const change = (input, commit = true) => {
    const next = normalize(input);
    if (next === null || !onChange) return;
    latest.current = next;
    previewPending.current = !commit;
    setDisplay(next);
    if (commit) onChange(next);
    else onChange(next, { commit: false });
  };
  return {
    display,
    change,
    stepBy: (delta) => change(latest.current + delta),
    commit: () => {
      if (previewPending.current) change(latest.current);
    },
  };
}

function AdjustmentSlider({
  control,
  min,
  max,
  step,
  reset,
  title,
  formatted,
  sliderLabel,
  decreaseLabel,
  increaseLabel,
  resetLabel,
  disabled = false,
  children,
}) {
  const styles = useThemedStyles(createStyles);
  const { display, change, stepBy } = control;
  const percent = Math.max(0, Math.min(100, ((display - min) / (max - min)) * 100));
  const isModified = !disabled && display !== reset;
  return (
    <>
      <View style={styles.heading}>
        <Pressable
          onPress={() => stepBy(-step)}
          disabled={disabled || display <= min}
          accessibilityRole="button"
          accessibilityLabel={decreaseLabel}
          accessibilityState={{ disabled: disabled || display <= min }}
          style={({ pressed }) => [
            styles.stepButton,
            pressed && styles.stepPressed,
            (disabled || display <= min) && styles.stepDimmed,
          ]}
        >
          <Text style={styles.stepText}>−</Text>
        </Pressable>
        <Pressable
          onPress={() => change(reset)}
          accessibilityRole="button"
          disabled={disabled}
          accessibilityLabel={disabled ? `${title} ${formatted}` : resetLabel}
          accessibilityState={{ disabled }}
          style={styles.valueButton}
        >
          <Text style={[styles.value, isModified && styles.valueModified]}>
            {title ? `${title} · ${formatted}` : formatted}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => stepBy(step)}
          disabled={disabled || display >= max}
          accessibilityRole="button"
          accessibilityLabel={increaseLabel}
          accessibilityState={{ disabled: disabled || display >= max }}
          style={({ pressed }) => [
            styles.stepButton,
            pressed && styles.stepPressed,
            (disabled || display >= max) && styles.stepDimmed,
          ]}
        >
          <Text style={styles.stepText}>+</Text>
        </Pressable>
      </View>
      {children}
      <View style={[styles.sliderRow, disabled && styles.stepDimmed]}>
        <View pointerEvents="none" style={styles.track}>
          <View
            style={[
              styles.trackFill,
              disabled && styles.trackFillDisabled,
              { width: `${percent}%` },
            ]}
          />
          <View
            style={[
              styles.thumb,
              { left: `${percent}%` },
            ]}
          />
        </View>
        <Slider
          disabled={disabled}
          accessibilityState={{ disabled }}
          accessibilityLabel={sliderLabel}
          accessibilityValue={{ min, max, now: display, text: formatted }}
          minimumValue={min}
          maximumValue={max}
          step={step}
          value={display}
          onValueChange={(value) => change(value, false)}
          onSlidingComplete={(value) => change(value)}
          minimumTrackTintColor="transparent"
          maximumTrackTintColor="transparent"
          thumbTintColor="transparent"
          style={styles.slider}
        />
      </View>
    </>
  );
}

const PlaybackSpeedControl = React.memo(function PlaybackSpeedControl({
  rate,
  reverbControl,
  onChange,
  onOpen,
  onVisibilityChange,
}) {
  const translate = useTranslation();
  const { colors, radii, motion } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { damping, stiffness, mass } = motion.springSnappy;
  const [visible, setVisible] = useState(false);
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const mountedRef = useRef(true);
  const reduceMotionRef = useRef(false);
  const reduceMotionValue = useSharedValue(0);
  const speed = useLiveValue(rate, normalizePlaybackRate, onChange);
  const reverb = useLiveValue(
    reverbControl?.mix ?? 0,
    normalizeReverbMix,
    reverbControl?.onChange,
  );
  let reverbHint;
  if (!reverbControl) reverbHint = translate('reverbBuildRequired');
  else if (reverbControl.unavailable)
    reverbHint = translate('reverbUnavailable');
  const panelHeight = PANEL_HEIGHT + (reverbHint ? 44 : 0);
  const buttonRef = useRef(null);
  const [anchor, setAnchor] = useState(null);
  const popoverProgress = useSharedValue(0);
  const popoverOpacity = useSharedValue(0);
  const popoverStyle = useAnimatedStyle(() => {
    if (reduceMotionValue.value) {
      return {
        opacity: popoverOpacity.value,
        transform: [{ translateY: 0 }, { scale: 1 }],
      };
    }
    return {
      opacity: popoverOpacity.value,
      transform: [
        {
          translateY:
            (1 - popoverProgress.value) *
            (anchor?.y >= panelHeight + 20 ? 6 : -6),
        },
        { scale: 0.94 + 0.06 * popoverProgress.value },
      ],
    };
  });
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: popoverOpacity.value,
  }));

  useEffect(() => {
    let acceptInitial = true;
    const applyReduceMotion = (enabled) => {
      const next = Boolean(enabled);
      reduceMotionRef.current = next;
      reduceMotionValue.value = next ? 1 : 0;
    };
    const subscription = AccessibilityInfo.addEventListener?.(
      'reduceMotionChanged',
      (value) => {
        acceptInitial = false;
        applyReduceMotion(value);
      },
    );
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((value) => {
        if (acceptInitial && value) applyReduceMotion(true);
      })
      .catch(() => {});
    return () => {
      acceptInitial = false;
      subscription?.remove?.();
    };
  }, [reduceMotionValue]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  useEffect(() => {
    onVisibilityChange?.(visible);
    if (visible) return () => onVisibilityChange?.(false);
  }, [visible, onVisibilityChange]);
  const finishClose = () => {
    if (!mountedRef.current) return;
    setVisible(false);
    setClosing(false);
    closingRef.current = false;
  };
  const close = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    speed.commit();
    reverb.commit();
    const reduced = reduceMotionRef.current;
    runOnUI(() => {
      'worklet';
      if (reduced) {
        popoverProgress.value = 1;
        popoverOpacity.value = withTiming(
          0,
          { duration: 150, reduceMotion: REDUCE_MOTION_NEVER },
          (finished) => {
            if (finished) runOnJS(finishClose)();
          },
        );
      } else {
        popoverProgress.value = withTiming(0, {
          duration: 150,
          reduceMotion: ReduceMotion.System,
        });
        popoverOpacity.value = withTiming(
          0,
          { duration: 150, reduceMotion: ReduceMotion.System },
          (finished) => {
            if (finished) runOnJS(finishClose)();
          },
        );
      }
    })();
  };
  const window = Dimensions.get('window');
  const panelWidth = Math.min(PANEL_WIDTH, window.width - 24);
  const isModified = speed.display !== 1 || reverb.display > 0;
  return (
    <>
      <View ref={buttonRef} collapsable={false}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={translate('playbackSpeedValue', { rate: formatRate(speed.display) })}
          accessibilityHint={translate('audioControlsHint')}
          onPress={() => {
            onOpen?.();
            buttonRef.current?.measureInWindow((x, y, width, height) => {
              setAnchor({ x, y, width, height });
              setVisible(true);
            });
          }}
          style={({ pressed }) => [
            styles.button,
            pressed && styles.pressed,
          ]}
        >
          <GlassSurface
            variant="control"
            interactive
            radius={radii.full}
            tintColor={isModified ? undefined : colors.scrim}
            style={styles.pill}
            testID="speed-control-pill"
          >
            {isModified && (
              <View
                pointerEvents="none"
                style={[StyleSheet.absoluteFill, styles.pillActiveFill]}
              />
            )}
            <Text
              style={[
                styles.buttonText,
                isModified && styles.buttonTextActive,
              ]}
              maxFontSizeMultiplier={1.3}
            >
              {formatRate(speed.display)}
            </Text>
          </GlassSurface>
        </Pressable>
      </View>
      {visible && (
        <Modal
          visible={visible}
          transparent
          animationType="none"
          onShow={() => {
            if (closingRef.current) return;
            const reduced = reduceMotionRef.current;
            runOnUI(() => {
              'worklet';
              popoverOpacity.value = 0;
              if (reduced) {
                popoverProgress.value = 1;
                popoverOpacity.value = withTiming(1, {
                  duration: 150,
                  reduceMotion: REDUCE_MOTION_NEVER,
                });
              } else {
                popoverProgress.value = 0;
                popoverProgress.value = withSpring(1, {
                  damping,
                  stiffness,
                  mass,
                  reduceMotion: ReduceMotion.System,
                });
                popoverOpacity.value = withTiming(1, {
                  duration: 120,
                  reduceMotion: ReduceMotion.System,
                });
              }
            })();
          }}
          onRequestClose={close}
        >
          <View style={styles.overlay}>
            <Animated.View
              pointerEvents="none"
              style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}
            />
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={close}
              disabled={closing}
              accessibilityLabel={translate('closeAudioControls')}
              accessibilityRole="button"
            />
            <Animated.View
              style={[
                styles.panel,
                {
                  width: panelWidth,
                  height: panelHeight,
                  left: Math.max(
                    12,
                    Math.min(
                      anchor.x + anchor.width / 2 - panelWidth / 2,
                      window.width - panelWidth - 12,
                    ),
                  ),
                  top:
                    anchor.y >= panelHeight + 20
                      ? anchor.y - panelHeight - 8
                      : Math.max(
                          12,
                          Math.min(
                            anchor.y + anchor.height + 8,
                            window.height - panelHeight - 12,
                          ),
                        ),
                },
                popoverStyle,
              ]}
              accessibilityViewIsModal
              pointerEvents={closing ? 'none' : 'auto'}
            >
              <GlassSurface
                variant="panel"
                radius={radii.lg}
                tintColor={colors.scrim}
                style={styles.panelSurface}
                testID="speed-control-panel"
              >
                <AdjustmentSlider
                  control={speed}
                  min={MIN_PLAYBACK_RATE}
                  max={MAX_PLAYBACK_RATE}
                  step={PLAYBACK_RATE_STEP}
                  reset={1}
                  title={translate('speed')}
                  formatted={formatRate(speed.display)}
                  sliderLabel={translate('playbackSpeed')}
                  decreaseLabel={translate('decreaseSpeed')}
                  increaseLabel={translate('increaseSpeed')}
                  resetLabel={translate('resetSpeed', { rate: formatRate(speed.display) })}
                />
                <View style={styles.sectionDivider} />
                <AdjustmentSlider
                  control={reverb}
                  min={0}
                  max={100}
                  step={1}
                  reset={0}
                  title={translate('reverb')}
                  formatted={`${reverb.display}%`}
                  sliderLabel={translate('reverb')}
                  decreaseLabel={translate('decreaseReverb')}
                  increaseLabel={translate('increaseReverb')}
                  resetLabel={translate('resetReverb', { amount: reverb.display })}
                  disabled={Boolean(reverbHint)}
                >
                  <ReverbVisualizer mix={reverbHint ? 0 : reverb.display} />
                </AdjustmentSlider>
                {reverbHint && (
                  <Text style={styles.unavailableText}>{reverbHint}</Text>
                )}
              </GlassSurface>
            </Animated.View>
          </View>
        </Modal>
      )}
    </>
  );
});

export default PlaybackSpeedControl;

const createStyles = ({ colors, radii, spacing, typography }) =>
  StyleSheet.create({
    button: {
      minWidth: 44,
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pill: {
      height: 32,
      minWidth: 40,
      paddingHorizontal: spacing.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pillActiveFill: {
      backgroundColor: colors.accent,
      borderRadius: radii.full,
    },
    pressed: { opacity: 0.7 },
    buttonText: {
      ...typography.callout,
      fontWeight: '600',
      color: colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    buttonTextActive: {
      color: colors.onAccent,
    },
    overlay: { flex: 1 },
    backdrop: {
      backgroundColor: colors.scrim,
    },
    panel: {
      position: 'absolute',
      borderRadius: radii.lg,
      shadowColor: colors.background,
      shadowOpacity: 0.35,
      shadowRadius: 18,
      shadowOffset: { width: 0, height: 8 },
      elevation: 10,
    },
    panelSurface: {
      flex: 1,
      paddingHorizontal: spacing.xs,
      paddingTop: spacing.xxs,
      paddingBottom: spacing.xs,
    },
    sectionDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.hairline,
      marginHorizontal: spacing.sm,
      marginVertical: 2,
    },
    unavailableText: {
      ...typography.footnote,
      color: colors.textSecondary,
      textAlign: 'center',
      paddingHorizontal: spacing.xs,
    },
    heading: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    valueButton: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 44,
    },
    value: {
      ...typography.headline,
      color: colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    valueModified: {
      color: colors.accent,
    },
    sliderRow: { height: 44, justifyContent: 'center' },
    track: {
      position: 'absolute',
      left: spacing.md,
      right: spacing.md,
      height: 16,
      borderRadius: radii.full,
      backgroundColor: colors.surfacePressed,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.glassBorder,
    },
    trackFill: {
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      borderRadius: radii.full,
      backgroundColor: colors.accent,
    },
    trackFillDisabled: {
      backgroundColor: colors.textTertiary,
    },
    thumb: {
      position: 'absolute',
      width: 26,
      height: 26,
      borderRadius: radii.full,
      backgroundColor: colors.textPrimary,
      top: -6,
      marginLeft: -13,
      shadowColor: colors.background,
      shadowOpacity: 0.25,
      shadowRadius: 4,
      shadowOffset: { width: 0, height: 2 },
    },
    stepButton: {
      width: 44,
      height: 44,
      borderRadius: radii.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepPressed: {
      backgroundColor: colors.surfacePressed,
    },
    stepDimmed: { opacity: 0.35 },
    stepText: {
      ...typography.title2,
      fontWeight: '400',
      color: colors.textPrimary,
    },
    slider: { width: '100%', height: 44 },
  });
