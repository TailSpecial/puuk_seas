import { useTranslation } from '../../shared/localization/useLanguage';
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GlassSurface, useTheme, useThemedStyles } from '../../shared/theme';
import { TRACK_STATUS } from '../../utils/preloadScheduler';

const ACTION_HIT_SLOP = { top: 8, bottom: 8, left: 6, right: 6 };

/**
 * Компактный ненавязчивый баннер сетевого статуса и ошибок подготовки треков.
 * Не прерывает текущий трек, заменяет спам модальных Alert'ов.
 */
export default function PlayerNetworkBanner({
  current,
  next,
  networkStatus = 'good',
  nextTrackStatus = TRACK_STATUS.IDLE,
  onRetry,
  onRetryCurrent,
  onRetryNext,
  onSkip,
}) {
  const translate = useTranslation();
  const { colors, radii } = useTheme();
  const styles = useThemedStyles(createStyles);

  // Подготовка после нажатия «Повторить».
  if (current?.status === 'recovering') {
    return (
      <GlassSurface
        variant="control"
        radius={radii.full}
        tintColor={colors.warning}
        style={styles.bannerContainer}
        accessible={true}
        accessibilityRole="alert"
        accessibilityLabel={translate('loadingTrack')}
        testID="network-banner-recovering"
      >
        <View style={styles.contentRow}>
          <Ionicons
            name="sync-outline"
            size={16}
            color={colors.warning}
            style={styles.icon}
          />
          <Text style={styles.warningText} numberOfLines={1}>
            {translate('loadingTrackProgress')}
          </Text>
        </View>
      </GlassSurface>
    );
  }

  // During startup the header spinner takes precedence over next-track errors.
  if (current?.status === 'starting') return null;

  // 2. Текущий поток завис (stall)
  if (current?.status === 'stalled') {
    return (
      <GlassSurface
        variant="control"
        radius={radii.full}
        tintColor={colors.warning}
        style={styles.bannerContainer}
        accessible={true}
        accessibilityRole="alert"
        accessibilityLabel={translate('bufferingStream')}
        testID="network-banner-stalled"
      >
        <View style={styles.contentRow}>
          <Ionicons
            name="alert-circle-outline"
            size={16}
            color={colors.warning}
            style={styles.icon}
          />
          <Text style={styles.warningText} numberOfLines={1}>
            {translate('buffering')}
          </Text>
        </View>
      </GlassSurface>
    );
  }

  // 3. Ошибка воспроизведения текущего трека (высший приоритет)
  const isCurrentError = current?.status === 'error' || Boolean(current?.error);
  if (isCurrentError) {
    const kind = current?.error?.kind;
    const isRetryable = current?.error?.retryable !== false;
    let message = translate('playbackFailed');
    if (kind === 'auth') {
      message = translate('playbackAuthFailed');
    } else if (kind === 'not_found') {
      message = translate('trackUnavailable');
    } else if (kind === 'timeout') {
      message = translate('playbackTimedOut');
    } else if (kind === 'transient') {
      message = translate('playbackNetworkError');
    }

    const retryHandler = onRetryCurrent || onRetry;

    return (
      <GlassSurface
        variant="control"
        radius={radii.lg}
        tintColor={colors.danger}
        style={[styles.bannerContainer, styles.currentErrorBanner]}
        accessible={true}
        accessibilityRole="alert"
        accessibilityLabel={message}
        testID="network-banner-error"
      >
        <View style={styles.contentRow}>
          <Ionicons
            name="alert-circle-outline"
            size={16}
            color={colors.danger}
            style={styles.icon}
          />
          <Text style={styles.errorText}>{message}</Text>
        </View>
        {(isRetryable && retryHandler) || onSkip ? (
          <View style={[styles.actionsRow, styles.currentActionsRow]}>
            {isRetryable && retryHandler && (
              <TouchableOpacity
                style={styles.actionButton}
                onPress={retryHandler}
                activeOpacity={0.7}
                hitSlop={ACTION_HIT_SLOP}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={translate('retry')}
              >
                <Text style={styles.actionText}>{translate('retry')}</Text>
              </TouchableOpacity>
            )}
            {onSkip && (
              <TouchableOpacity
                style={[styles.actionButton, styles.skipButton]}
                onPress={onSkip}
                activeOpacity={0.7}
                hitSlop={ACTION_HIT_SLOP}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={translate('skip')}
              >
                <Text style={[styles.actionText, styles.skipText]}>
                  {translate('skip')}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        ) : null}
      </GlassSurface>
    );
  }

  // 4. Ошибка подготовки следующего трека (только если текущий трек исправен)
  const isNextError =
    next?.status === TRACK_STATUS.FAILED ||
    Boolean(next?.error) ||
    nextTrackStatus === TRACK_STATUS.FAILED ||
    (!current && networkStatus === 'error');

  if (isNextError) {
    const nextRetryHandler = onRetryNext || onRetry;
    const message = translate('nextTrackLoadFailed');

    return (
      <GlassSurface
        variant="control"
        radius={radii.full}
        tintColor={colors.danger}
        style={styles.bannerContainer}
        accessible={true}
        accessibilityRole="alert"
        accessibilityLabel={message}
        testID="network-banner-next-error"
      >
        <View style={styles.contentRow}>
          <Ionicons
            name="alert-circle-outline"
            size={16}
            color={colors.danger}
            style={styles.icon}
          />
          <Text style={styles.errorText} numberOfLines={1}>
            {message}
          </Text>
        </View>
        <View style={styles.actionsRow}>
          {nextRetryHandler && (
            <TouchableOpacity
              style={styles.actionButton}
              onPress={nextRetryHandler}
              activeOpacity={0.7}
              hitSlop={ACTION_HIT_SLOP}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={translate('retry')}
            >
              <Text style={styles.actionText}>{translate('retry')}</Text>
            </TouchableOpacity>
          )}
          {onSkip && (
            <TouchableOpacity
              style={[styles.actionButton, styles.skipButton]}
              onPress={onSkip}
              activeOpacity={0.7}
              hitSlop={ACTION_HIT_SLOP}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={translate('skip')}
            >
              <Text style={[styles.actionText, styles.skipText]}>
                {translate('skip')}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </GlassSurface>
    );
  }

  return null;
}

const createStyles = ({ colors, radii, spacing, typography }) =>
  StyleSheet.create({
    bannerContainer: {
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      marginVertical: spacing.xxs,
      maxWidth: '92%',
    },
    currentErrorBanner: {
      flexDirection: 'column',
      gap: spacing.xs,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.md,
    },
    contentRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexShrink: 1,
    },
    icon: {
      marginRight: spacing.xs,
    },
    errorText: {
      ...typography.footnote,
      fontWeight: '600',
      color: colors.textPrimary,
      flexShrink: 1,
    },
    warningText: {
      ...typography.footnote,
      fontWeight: '600',
      color: colors.warning,
      flexShrink: 1,
    },
    actionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginLeft: spacing.sm,
      gap: spacing.xs,
    },
    currentActionsRow: {
      marginLeft: 0,
    },
    actionButton: {
      minHeight: 32,
      paddingHorizontal: spacing.sm,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: colors.surfacePressed,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.glassBorder,
      borderRadius: radii.full,
    },
    actionText: {
      ...typography.footnote,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    skipButton: {
      backgroundColor: colors.surface,
      borderColor: colors.danger,
    },
    skipText: {
      color: colors.danger,
    },
  });
