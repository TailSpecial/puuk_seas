import { useLanguage, useTranslation } from '../localization/useLanguage';
import { localizedErrorMessage } from '../localization/errorMessage';
import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Modal,
  Pressable,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { GlassSurface, useTheme, useThemedStyles } from '../theme';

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

export default function SyncStatusModal({
  visible,
  onClose,
  onRetry,
  isServerUnavailable,
  isNetworkError,
  errors = [],
}) {
  const translate = useTranslation();
  const language = useLanguage();
  const { colors, radii, motion } = useTheme();
  const styles = useThemedStyles(createStyles);
  const reduceMotion = useReduceMotion();
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const translateY = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) {
      opacity.setValue(0);
      scale.setValue(1);
      translateY.setValue(0);
      return;
    }

    opacity.setValue(0);
    if (reduceMotion) {
      scale.setValue(1);
      translateY.setValue(0);
      const animation = Animated.timing(opacity, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      });
      animation.start();
      return () => animation.stop();
    }

    scale.setValue(0.94);
    translateY.setValue(12);
    const animation = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 160,
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        ...motion.springSnappy,
        useNativeDriver: true,
      }),
      Animated.spring(translateY, {
        toValue: 0,
        ...motion.springSnappy,
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [visible, reduceMotion, motion.springSnappy, opacity, scale, translateY]);

  if (!visible) return null;

  const handleRetry = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    } catch {}
    if (onRetry) onRetry();
    if (onClose) onClose();
  };

  const title = isServerUnavailable
    ? translate('serverUnavailable')
    : isNetworkError
      ? translate('connectionError')
      : translate('syncingData');

  const message = isServerUnavailable
    ? translate('syncServerUnavailable')
    : isNetworkError
      ? translate('syncConnectionFailed')
      : translate('syncUpdateFailed');

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <Animated.View style={[styles.backdrop, { opacity }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={translate('close')}
        />
        <Animated.View
          style={[
            styles.cardWrapper,
            { transform: [{ translateY }, { scale }] },
          ]}
        >
          <GlassSurface
            variant="panel"
            radius={radii.lg}
            style={styles.card}
            testID="sync-status-modal-card"
            accessibilityViewIsModal
          >
            <View style={styles.iconContainer}>
              <Ionicons
                name={
                  isServerUnavailable
                    ? 'cloud-offline-outline'
                    : 'wifi-outline'
                }
                size={32}
                color={colors.warning}
              />
            </View>

            <Text style={styles.title}>{title}</Text>
            <Text style={styles.message}>{message}</Text>

            {errors.length > 1 && (
              <View style={styles.errorsList}>
                {errors.map(({ id, error }) => (
                  <View key={id} style={styles.errorRow}>
                    <Ionicons
                      name="alert-circle-outline"
                      size={14}
                      color={colors.warning}
                      style={styles.errorIcon}
                    />
                    <Text style={styles.errorItem}>
                      {error?.messageKey
                        ? translate(error.messageKey)
                        : localizedErrorMessage(
                            error?.message,
                            translate(
                              error?.isTimeout
                                ? 'serverTimedOut'
                                : 'updateDataFailed',
                            ),
                            language,
                          )}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            <TouchableOpacity
              style={styles.retryButton}
              onPress={handleRetry}
              activeOpacity={0.8}
              accessibilityRole="button"
              testID="sync-modal-retry-button"
            >
              <Text style={styles.retryButtonText}>{translate('retry')}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.closeButton}
              onPress={onClose}
              activeOpacity={0.7}
              accessibilityRole="button"
              testID="sync-modal-close-button"
            >
              <Text style={styles.closeButtonText}>{translate('close')}</Text>
            </TouchableOpacity>
          </GlassSurface>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const createStyles = ({ colors, radii, spacing, typography }) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: colors.scrim,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: spacing.xl,
    },
    cardWrapper: {
      width: '100%',
      maxWidth: 360,
    },
    card: {
      width: '100%',
      padding: spacing.xl,
      alignItems: 'center',
    },
    iconContainer: {
      width: 56,
      height: 56,
      borderRadius: radii.full,
      backgroundColor: colors.surfacePressed,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.glassBorder,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: spacing.md,
    },
    title: {
      ...typography.title3,
      color: colors.textPrimary,
      textAlign: 'center',
      marginBottom: spacing.xs,
    },
    message: {
      ...typography.subhead,
      color: colors.textSecondary,
      textAlign: 'center',
      marginBottom: spacing.lg,
    },
    errorsList: {
      width: '100%',
      marginBottom: spacing.md,
      paddingTop: spacing.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.hairline,
      gap: spacing.xs,
    },
    errorRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
    },
    errorIcon: {
      marginTop: 2,
      marginRight: spacing.xs,
    },
    errorItem: {
      ...typography.footnote,
      color: colors.warning,
      flex: 1,
    },
    retryButton: {
      width: '100%',
      minHeight: 48,
      borderRadius: radii.full,
      backgroundColor: colors.accent,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: spacing.md,
      marginBottom: spacing.xs,
    },
    retryButtonText: {
      ...typography.headline,
      color: colors.onAccent,
    },
    closeButton: {
      width: '100%',
      minHeight: 44,
      justifyContent: 'center',
      alignItems: 'center',
    },
    closeButtonText: {
      ...typography.callout,
      color: colors.textSecondary,
    },
  });
