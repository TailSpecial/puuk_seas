import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from '../localization/useLanguage';
import ShuffleIcon from './ShuffleIcon';
import CollectionDownloadIcon from './CollectionDownloadIcon';

export function CollectionPlayButton({
  label,
  accessibilityLabel = label,
  onPress,
  disabled = false,
  playing = false,
  style,
}) {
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
      <Ionicons name={playing ? 'pause' : 'play'} size={17} color="#221410" />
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
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <CollectionDownloadIcon complete={downloadReady} color={downloadReady ? '#221410' : '#fff'} />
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
        <ShuffleIcon size={20} color="#fff" />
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

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  playButton: {
    width: '46%',
    flexShrink: 1,
    maxWidth: 220,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderRadius: 999,
  },
  iconAction: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filledAction: { backgroundColor: '#FFDAB9' },
  actionDisabled: { opacity: 0.4 },
  playLabel: {
    flexShrink: 1,
    color: '#221410',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
});
