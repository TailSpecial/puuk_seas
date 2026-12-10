import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from '../localization/useLanguage';
import ShuffleIcon from './ShuffleIcon';
import CollectionDownloadIcon from './CollectionDownloadIcon';
import { GlassSurface, useTheme, useThemedStyles } from '../theme';

// Round icon action: glass when idle, accent fill when it marks a done state.
function IconSurface({ filled, children }) {
  const styles = useThemedStyles(createStyles);
  if (filled) return children;
  return (
    <GlassSurface variant="control" interactive style={styles.iconSurface}>
      {children}
    </GlassSurface>
  );
}

export function CollectionPlayButton({
  label,
  accessibilityLabel = label,
  onPress,
  disabled = false,
  playing = false,
  style,
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.playButton,
        styles.filledAction,
        disabled && styles.actionDisabled,
        style,
      ]}
    >
      <Ionicons name={playing ? 'pause' : 'play'} size={17} color={colors.onAccent} />
      <Text style={styles.playLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

export default function CollectionActions({
  trackCount,
  onPlay,
  onShuffle,
  onDownload,
  downloadLabel = 'downloadPlaylist',
  downloadedLabel = 'playlistDownloaded',
  downloadReady,
  downloadPending,
  downloadDisabled,
  progress,
  libraryAction,
}) {
  const translate = useTranslation();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.actions}>
      {onDownload && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={translate(downloadReady ? downloadedLabel : downloadLabel)}
          accessibilityState={{
            busy: downloadPending,
            disabled: downloadDisabled,
          }}
          accessibilityValue={!downloadReady && progress
            ? { text: translate('downloadProgress', { ready: progress.ready, total: progress.total }) }
            : undefined}
          disabled={downloadDisabled}
          onPress={onDownload}
          style={[
            styles.iconAction,
            downloadReady && styles.filledAction,
            downloadDisabled && !downloadReady && !downloadPending &&
              styles.actionDisabled,
          ]}
        >
          {downloadPending && !downloadReady ? (
            <IconSurface>
              <ActivityIndicator size="small" color={colors.textPrimary} />
            </IconSurface>
          ) : (
            <IconSurface filled={downloadReady}>
              <CollectionDownloadIcon
                complete={downloadReady}
                color={downloadReady ? colors.onAccent : colors.textPrimary}
              />
            </IconSurface>
          )}
        </TouchableOpacity>
      )}
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={translate('shufflePlaylist')}
        accessibilityState={{ disabled: trackCount < 2 }}
        disabled={trackCount < 2}
        onPress={onShuffle}
        style={[styles.iconAction, trackCount < 2 && styles.actionDisabled]}
      >
        <IconSurface>
          <ShuffleIcon size={20} color={colors.textPrimary} />
        </IconSurface>
      </TouchableOpacity>
      <CollectionPlayButton
        label={translate('playPlaylist')}
        disabled={trackCount === 0}
        onPress={onPlay}
      />
      {libraryAction}
    </View>
  );
}

const createStyles = ({ colors, radii, spacing, typography }) =>
  StyleSheet.create({
    actions: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
    },
    playButton: {
      width: '46%',
      flexShrink: 1,
      maxWidth: 220,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xxs,
      paddingHorizontal: spacing.xs,
      paddingVertical: spacing.xs,
      borderRadius: radii.full,
    },
    iconAction: {
      width: 44,
      height: 44,
      borderRadius: radii.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconSurface: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    filledAction: { backgroundColor: colors.accent },
    actionDisabled: { opacity: 0.4 },
    playLabel: {
      ...typography.subhead,
      flexShrink: 1,
      color: colors.onAccent,
      fontWeight: '600',
      textAlign: 'center',
    },
  });
