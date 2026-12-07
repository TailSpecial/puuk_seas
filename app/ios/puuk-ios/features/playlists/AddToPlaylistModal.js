import { useTranslation } from '../../shared/localization/useLanguage';
import React, { useContext, useState, useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Modal,
  Pressable,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Alert,
  DeviceEventEmitter,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { authFetch, getAuthSessionGeneration } from '../../shared/api/api';
import { getTrackId } from '../../shared/domain/trackAdapter';
import { GlassSurface, useTheme, useThemedStyles } from '../../shared/theme';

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

export default function AddToPlaylistModal({ visible, track, onClose, onAdded, currentUser }) {
  const translate = useTranslation();
  const { colors, radii, spacing, motion } = useTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useContext(SafeAreaInsetsContext);
  const reduceMotion = useReduceMotion();
  const posting = useRef(false);
  const [playlists, setPlaylists] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) {
      opacity.setValue(0);
      translateY.setValue(0);
      return;
    }

    opacity.setValue(0);
    if (reduceMotion) {
      translateY.setValue(0);
      const animation = Animated.timing(opacity, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      });
      animation.start();
      return () => animation.stop();
    }

    translateY.setValue(40);
    const animation = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 160,
        useNativeDriver: true,
      }),
      Animated.spring(translateY, {
        toValue: 0,
        ...motion.spring,
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [visible, reduceMotion, motion.spring, opacity, translateY]);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    setIsLoading(true);
    setPlaylists([]);
    (async () => {
      try {
        const response = await authFetch('/api/playlists');
        if (!response.ok) throw new Error();
        const list = await response.json();
        if (active) setPlaylists(currentUser ? list.filter(playlist =>
          String(playlist.user_id) === String(currentUser.id) ||
          (currentUser.role === 'admin' && !playlist.is_imported)) : list);
      } catch {
        if (active) Alert.alert(translate('error'), translate('playlistLoadFailed'));
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => { active = false; };
  }, [visible, currentUser, translate]);

  const handleAddToPlaylist = async (playlist) => {
    const trackId = getTrackId(track);
    if (trackId === null) {
      Alert.alert(translate('error'), translate('invalidTrack'));
      return;
    }
    if (posting.current) return;
    posting.current = true;
    const generation = getAuthSessionGeneration();
    try {
      const response = await authFetch(`/api/playlists/${playlist.id}/tracks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ track_id: trackId }),
      });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (generation !== getAuthSessionGeneration()) return;
      if (data.status === 'already_exists') {
        Alert.alert(translate('notice'), translate('trackAlreadyInPlaylist'));
      } else if (data.status === 'added') {
        const updated = () => DeviceEventEmitter.emit('PUUK_PLAYLIST_CHANGED', playlist.id);
        updated();
        if (onAdded && data.playlist_entry_id != null) {
          onAdded('trackAdded', async () => {
            const result = await authFetch(`/api/playlists/${playlist.id}/entries/${data.playlist_entry_id}`, { method: 'DELETE' });
            if (!result.ok) throw new Error();
            updated();
          });
        } else Alert.alert(translate('success'), translate('trackAdded'));
      } else {
        throw new Error();
      }
      onClose();
    } catch (e) {
      Alert.alert(translate('error'), translate('addTrackFailed'));
    } finally {
      posting.current = false;
    }
  };

  const sheetBottomMargin = Math.max(insets?.bottom ?? 0, spacing.sm);

  return (
    <Modal
      visible={visible}
      animationType="none"
      transparent={true}
      onRequestClose={onClose}
    >
      <Animated.View style={[styles.overlay, { opacity }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={translate('close')}
        />
        <Animated.View
          style={[
            styles.sheetWrapper,
            {
              marginBottom: sheetBottomMargin,
              transform: [{ translateY }],
            },
          ]}
        >
          <GlassSurface
            variant="panel"
            radius={radii.xl}
            style={styles.container}
            accessibilityViewIsModal
            testID="add-to-playlist-sheet"
          >
            <View
              style={styles.grabber}
              accessibilityElementsHidden
              importantForAccessibility="no"
              testID="sheet-grabber"
            />
            <View style={styles.header}>
              <Text style={styles.title}>{translate('addToPlaylist')}</Text>
              <TouchableOpacity
                onPress={onClose}
                style={styles.closeButton}
                accessibilityRole="button"
                accessibilityLabel={translate('close')}
                activeOpacity={0.7}
              >
                <View style={styles.closePill}>
                  <Ionicons name="close" size={20} color={colors.textPrimary} />
                </View>
              </TouchableOpacity>
            </View>

            {isLoading ? (
              <ActivityIndicator color={colors.accent} style={styles.loader} />
            ) : (
              <FlatList
                data={playlists}
                keyExtractor={(item) => item.id.toString()}
                contentContainerStyle={styles.list}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.playlistRow}
                    onPress={() => handleAddToPlaylist(item)}
                    accessibilityRole="button"
                    activeOpacity={0.65}
                  >
                    <Ionicons
                      name="list"
                      size={22}
                      color={colors.textSecondary}
                      style={styles.playlistIcon}
                    />
                    <Text style={styles.playlistName} numberOfLines={1}>
                      {item.name}
                    </Text>
                  </TouchableOpacity>
                )}
                ListEmptyComponent={
                  <View style={styles.empty}>
                    <Ionicons
                      name="list-outline"
                      size={28}
                      color={colors.textTertiary}
                    />
                    <Text style={styles.emptyText}>
                      {translate('noPlaylists')}
                    </Text>
                  </View>
                }
              />
            )}
          </GlassSurface>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const createStyles = ({ colors, radii, spacing, typography }) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: colors.scrim,
      justifyContent: 'flex-end',
    },
    sheetWrapper: {
      height: '62%',
      marginHorizontal: spacing.xs,
    },
    container: {
      flex: 1,
      paddingTop: spacing.xs,
    },
    grabber: {
      alignSelf: 'center',
      width: 36,
      height: 5,
      borderRadius: radii.full,
      backgroundColor: colors.glassShine,
      marginBottom: spacing.xs,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingLeft: spacing.lg,
      paddingRight: spacing.xs,
      paddingBottom: spacing.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    title: {
      ...typography.title3,
      color: colors.textPrimary,
      flex: 1,
    },
    closeButton: {
      minWidth: 44,
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    closePill: {
      width: 32,
      height: 32,
      borderRadius: radii.full,
      backgroundColor: colors.surfacePressed,
      alignItems: 'center',
      justifyContent: 'center',
    },
    loader: {
      marginTop: spacing.lg,
    },
    list: {
      paddingBottom: spacing.lg,
    },
    playlistRow: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 50,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.lg,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    playlistIcon: {
      marginRight: spacing.md,
    },
    playlistName: {
      ...typography.body,
      color: colors.textPrimary,
      flex: 1,
    },
    empty: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: spacing.xl,
      gap: spacing.xs,
    },
    emptyText: {
      ...typography.subhead,
      color: colors.textSecondary,
      textAlign: 'center',
    },
  });
