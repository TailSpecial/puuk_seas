import { useTranslation } from '../localization/useLanguage';
import { musicLabel } from '../localization/musicLabel';
import { SHARE_LINKS_ENABLED, presentShareEntity } from '../../utils/shareLinks';
import React, { useContext, useEffect, useRef, useState } from 'react';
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
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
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

export default function TrackContextMenuModal({
  visible,
  track,
  onClose,
  onAddToPlaylist,
  onEditTrack,
  onPlayNext,
}) {
  const translate = useTranslation();
  const { colors, radii, spacing, motion } = useTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useContext(SafeAreaInsetsContext);
  const reduceMotion = useReduceMotion();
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

    translateY.setValue(32);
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

  if (!track) return null;

  const menuItems = [
    ...(SHARE_LINKS_ENABLED
      ? [
          {
            key: 'share',
            title: translate('share'),
            icon: 'share-outline',
            action: (selectedTrack) => presentShareEntity(selectedTrack, 'track'),
          },
        ]
      : []),
    ...(onPlayNext
      ? [
          {
            key: 'playNext',
            title: translate('playNext'),
            icon: 'play-skip-forward-outline',
            action: onPlayNext,
          },
        ]
      : []),
    {
      key: 'addToPlaylist',
      title: translate('addToPlaylist'),
      icon: 'list',
      action: onAddToPlaylist,
    },
    {
      key: 'editTrack',
      title: translate('editTrack'),
      icon: 'create-outline',
      action: onEditTrack,
    },
  ];

  const sheetBottomMargin = Math.max(insets?.bottom ?? 0, spacing.sm);

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="none"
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
            style={styles.menuContainer}
            accessibilityViewIsModal
            testID="track-context-menu-sheet"
          >
            <View
              style={styles.grabber}
              accessibilityElementsHidden
              importantForAccessibility="no"
              testID="sheet-grabber"
            />
            <View style={styles.header}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {musicLabel(track.title, translate)}
              </Text>
              <Text style={styles.headerArtist} numberOfLines={1}>
                {musicLabel(track.artist, translate)}
              </Text>
            </View>

            <View style={styles.menuList}>
              {menuItems.map((item, index) => (
                <React.Fragment key={item.key}>
                  {index > 0 && <View style={styles.divider} />}
                  <TouchableOpacity
                    style={styles.menuItem}
                    accessibilityRole="button"
                    activeOpacity={0.65}
                    onPress={() => {
                      onClose();
                      item.action(track);
                    }}
                  >
                    <Ionicons
                      name={item.icon}
                      size={22}
                      color={item.destructive ? colors.danger : colors.textPrimary}
                      style={styles.menuIcon}
                    />
                    <Text
                      style={[
                        styles.menuText,
                        item.destructive && styles.menuTextDestructive,
                      ]}
                      numberOfLines={1}
                    >
                      {item.title}
                    </Text>
                  </TouchableOpacity>
                </React.Fragment>
              ))}
            </View>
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
      marginHorizontal: spacing.xs,
    },
    menuContainer: {
      paddingTop: spacing.xs,
      paddingBottom: spacing.sm,
    },
    grabber: {
      alignSelf: 'center',
      width: 36,
      height: 5,
      borderRadius: radii.full,
      backgroundColor: colors.glassShine,
      marginBottom: spacing.sm,
    },
    header: {
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    headerTitle: {
      ...typography.headline,
      color: colors.textPrimary,
    },
    headerArtist: {
      ...typography.subhead,
      color: colors.textSecondary,
      marginTop: spacing.xxs,
    },
    menuList: {
      paddingTop: spacing.xxs,
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.hairline,
      marginLeft: spacing.lg,
    },
    menuItem: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 50,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.lg,
    },
    menuIcon: {
      marginRight: spacing.md,
    },
    menuText: {
      ...typography.body,
      color: colors.textPrimary,
      flex: 1,
    },
    menuTextDestructive: {
      color: colors.danger,
    },
  });
