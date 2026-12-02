import { musicLabel } from '../shared/localization/musicLabel';
import { useTranslation } from '../shared/localization/useLanguage';
import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActionSheetIOS,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  runOnJS,
  ReduceMotion,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import CoverImage from '../shared/media/CoverImage';
import { describeWaveTrace } from '../shared/domain/waveTrace';
import {
  getSelectableArtists,
  normalizeCredits,
} from '../shared/domain/artistCredits';
import { useTheme, useThemedStyles } from '../shared/theme';

export default function QueueItem({
  item,
  rowHeight,
  isCurrent = false,
  onPress,
  onRemove,
  onMove,
  onDragStart,
  onDragUpdate,
  onDragEnd,
  dragging,
  dragScroll,
  shift = 0,
  canMoveUp,
  canMoveDown,
  onPlayNext,
  onArtistPress,
  onAlbumPress,
}) {
  const translate = useTranslation();
  const { colors, motion } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { damping, stiffness, mass } = motion.springSnappy;
  const translation = useSharedValue(0);
  const lift = useSharedValue(0);
  const drag = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY([-4, 4])
        .onStart(() => {
          lift.value = withSpring(1, {
            damping,
            stiffness,
            mass,
            reduceMotion: ReduceMotion.System,
          });
          runOnJS(onDragStart)(item);
        })
        .onUpdate((event) => {
          translation.value = event.translationY;
          runOnJS(onDragUpdate)(item, event.translationY);
        })
        .onEnd(() => {
          runOnJS(onDragEnd)(item, true);
        })
        .onFinalize((_event, success) => {
          translation.value = withSpring(0, {
            damping,
            stiffness,
            mass,
            reduceMotion: ReduceMotion.System,
          });
          lift.value = withSpring(0, {
            damping,
            stiffness,
            mass,
            reduceMotion: ReduceMotion.System,
          });
          if (!success) runOnJS(onDragEnd)(item, false);
        }),
    [
      item,
      lift,
      translation,
      damping,
      stiffness,
      mass,
      onDragStart,
      onDragUpdate,
      onDragEnd,
    ],
  );
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: dragging
          ? translation.value + dragScroll.value
          : withSpring(shift, {
              damping,
              stiffness,
              mass,
              reduceMotion: ReduceMotion.System,
            }),
      },
      { scale: 1 + lift.value * 0.025 },
    ],
  }));
  const liftOverlayStyle = useAnimatedStyle(() => ({
    opacity: lift.value,
  }));
  const openMenu = () => {
    const artists = getSelectableArtists({
      artists: normalizeCredits(item.artists, item.artist_id, item.artist),
    });
    const actions = [
      { title: translate('playNext'), action: onPlayNext },
      ...(canMoveUp
        ? [{ title: translate('moveUp'), action: () => onMove(-1) }]
        : []),
      ...(canMoveDown
        ? [{ title: translate('moveDown'), action: () => onMove(1) }]
        : []),
      ...(onArtistPress
        ? artists.map((artist) => ({
            title: translate('goToNamedArtist', { name: artist.name }),
            action: () => onArtistPress(artist.id),
          }))
        : []),
      ...(item.album_id && onAlbumPress
        ? [
            {
              title: translate('goToAlbum'),
              action: () => onAlbumPress(item.album_id),
            },
          ]
        : []),
      { title: translate('removeFromQueue'), action: onRemove },
    ];
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: item.title,
        message: describeWaveTrace(item.wave_trace, translate),
        options: [translate('cancel'), ...actions.map((action) => action.title)],
        cancelButtonIndex: 0,
        destructiveButtonIndex: actions.length,
        userInterfaceStyle: 'dark',
      },
      (selected) => {
        if (selected > 0) actions[selected - 1]?.action();
      },
    );
  };
  return (
    <Animated.View
      style={[
        styles.row,
        isCurrent && styles.rowCurrent,
        { height: rowHeight, zIndex: dragging ? 100 : 0 },
        animatedStyle,
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.dragHighlight, liftOverlayStyle]}
      />
      <ReanimatedSwipeable
        enabled={!dragging}
        overshootRight={false}
        rightThreshold={55}
        onSwipeableWillOpen={onRemove}
        renderRightActions={() => (
          <View style={styles.swipeSpace}>
            <Ionicons name="trash-outline" size={20} color={colors.danger} />
          </View>
        )}
      >
        <View
          style={[
            styles.content,
            dragging && styles.contentDragging,
            { height: rowHeight },
          ]}
        >
          <TouchableOpacity
            style={styles.track}
            onPress={onPress}
            onLongPress={openMenu}
            accessibilityRole="button"
            accessibilityState={{ selected: isCurrent }}
            accessibilityLabel={translate('playItemBy', { title: musicLabel(item.title, translate), artist: musicLabel(item.artist, translate) })}
          >
            <CoverImage source={item.coverArt} style={styles.cover} />
            <View style={styles.info}>
              <View style={styles.titleRow}>
                {isCurrent && (
                  <Ionicons
                    name="musical-notes"
                    size={14}
                    color={colors.accent}
                    style={styles.currentIcon}
                  />
                )}
                <Text
                  numberOfLines={1}
                  style={[styles.title, isCurrent && styles.titleCurrent]}
                >
                  {musicLabel(item.title, translate)}
                </Text>
              </View>
              <Text numberOfLines={1} style={styles.artist}>
                {musicLabel(item.artist, translate)}
                {item.queueOrigin === 'manual' ? (
                  <Text style={styles.manualTag}>{translate('addedByYou')}</Text>
                ) : null}
              </Text>
            </View>
          </TouchableOpacity>
          <GestureDetector gesture={drag}>
            <Animated.View>
              <TouchableOpacity
                onPress={openMenu}
                style={styles.handle}
                accessibilityRole="button"
                accessibilityLabel={translate('actionsFor', { title: musicLabel(item.title, translate) })}
                accessibilityHint={translate('reorderOrOpenMenu')}
              >
                <Ionicons
                  name="reorder-three-outline"
                  size={26}
                  color={colors.textSecondary}
                />
              </TouchableOpacity>
            </Animated.View>
          </GestureDetector>
        </View>
      </ReanimatedSwipeable>
    </Animated.View>
  );
}

const createStyles = ({ colors, radii, spacing, typography }) =>
  StyleSheet.create({
    row: {
      borderRadius: radii.md,
      overflow: 'hidden',
    },
    rowCurrent: {
      backgroundColor: colors.accentSoft,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.accentGlow,
    },
    dragHighlight: {
      backgroundColor: colors.glassBorder,
      borderRadius: radii.md,
    },
    content: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.xs,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    contentDragging: {
      borderBottomColor: 'transparent',
    },
    track: { flex: 1, flexDirection: 'row', alignItems: 'center', minWidth: 0 },
    cover: {
      width: 48,
      height: 48,
      borderRadius: radii.artwork,
      marginRight: spacing.sm,
      backgroundColor: colors.hairline,
    },
    info: { flex: 1, minWidth: 0 },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    currentIcon: {
      marginRight: spacing.xxs,
    },
    title: {
      ...typography.body,
      fontWeight: '500',
      color: colors.textPrimary,
      flexShrink: 1,
    },
    titleCurrent: {
      color: colors.accent,
      fontWeight: '600',
    },
    artist: {
      ...typography.subhead,
      color: colors.textSecondary,
      marginTop: 2,
    },
    manualTag: {
      color: colors.accent,
    },
    handle: {
      minWidth: 44,
      height: 48,
      justifyContent: 'center',
      alignItems: 'flex-end',
    },
    swipeSpace: {
      width: 72,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
