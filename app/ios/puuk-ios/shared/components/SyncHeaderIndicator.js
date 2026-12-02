import { useTranslation } from '../localization/useLanguage';
import React, { useState } from 'react';
import {
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { GlassSurface, useTheme, useThemedStyles } from '../theme';
import { useSyncStatus, syncStateManager } from '../sync/syncState';
import SyncStatusModal from './SyncStatusModal';

const CONTROL_SIZE = 44;

const createStyles = ({ colors, radii }) =>
  StyleSheet.create({
    container: {
      width: CONTROL_SIZE,
      height: CONTROL_SIZE,
      borderRadius: radii.full,
      justifyContent: 'center',
      alignItems: 'center',
    },
    controlGlass: {
      width: CONTROL_SIZE,
      height: CONTROL_SIZE,
      justifyContent: 'center',
      alignItems: 'center',
    },
    controlGlassError: {
      borderColor: colors.warning,
    },
  });

export default function SyncHeaderIndicator({
  accentColor,
  syncStatus: propSyncStatus,
  onRetry: propOnRetry,
}) {
  const translate = useTranslation();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const hookStatus = useSyncStatus();
  const status = propSyncStatus || hookStatus;
  const { isLoading, hasError, isServerUnavailable, isNetworkError, errors } =
    status;

  const [isModalVisible, setIsModalVisible] = useState(false);

  if (!isLoading && !hasError) {
    return null;
  }

  const resolvedAccent = accentColor || colors.accent;

  const handlePress = () => {
    if (hasError) {
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      } catch {}
      setIsModalVisible(true);
    }
  };

  const handleRetry = () => {
    if (propOnRetry) {
      propOnRetry();
    } else {
      syncStateManager.retryFailed();
    }
  };

  const accessibleLabel = isLoading
    ? translate('syncingData')
    : isServerUnavailable
      ? translate('serverUnavailableRetry')
      : translate('syncErrorRetry');

  return (
    <>
      <TouchableOpacity
        style={styles.container}
        onPress={handlePress}
        disabled={isLoading}
        activeOpacity={hasError ? 0.7 : 1}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        accessibilityRole={hasError ? 'button' : 'progressbar'}
        accessibilityLabel={accessibleLabel}
        testID="sync-header-indicator"
      >
        <GlassSurface
          variant="control"
          interactive={hasError}
          tintColor={hasError ? colors.warning : undefined}
          style={[styles.controlGlass, hasError && styles.controlGlassError]}
        >
          {isLoading ? (
            <ActivityIndicator
              size="small"
              color={resolvedAccent}
              testID="sync-indicator-spinner"
            />
          ) : (
            <Ionicons
              name="cloud-offline-outline"
              size={20}
              color={colors.warning}
              testID="sync-indicator-error-icon"
            />
          )}
        </GlassSurface>
      </TouchableOpacity>

      <SyncStatusModal
        visible={isModalVisible}
        onClose={() => setIsModalVisible(false)}
        onRetry={handleRetry}
        isServerUnavailable={isServerUnavailable}
        isNetworkError={isNetworkError}
        errors={errors}
        accentColor={resolvedAccent}
      />
    </>
  );
}
