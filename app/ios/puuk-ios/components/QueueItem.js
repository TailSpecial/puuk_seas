import { musicLabel } from '../shared/localization/musicLabel';
import { useTranslation } from '../shared/localization/useLanguage';
import React, { useMemo, useContext, useLayoutEffect } from 'react';
import {
  StyleSheet,
  TouchableOpacity,
  ActionSheetIOS,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  cancelAnimation,
  runOnJS,
  ReduceMotion,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import TrackCard from '../shared/components/TrackCard';
import { TrackMenuContext } from '../shared/components/TrackRowMenu';
import { describeWaveTrace } from '../shared/domain/waveTrace';
import {
  getSelectableArtists,
  normalizeCredits,
} from '../shared/domain/artistCredits';
import { useTheme, useThemedStyles } from '../shared/theme';

export default function QueueItem({
  item,
  rowHeight,
  exit,
  onExitEnd,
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
  onArtistPress,
  onAlbumPress,
}) {
  const translate = useTranslation();
  const { colors, motion } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { damping, stiffness, mass } = motion.springSnappy;
  const menus = useContext(TrackMenuContext);
  const translation = useSharedValue(0);
  const lift = useSharedValue(0);
  const exitProgress = useSharedValue(0);
  const fadeOnly = Boolean(exit?.fadeOnly);
  useLayoutEffect(() => {
    if (!exit) {
      exitProgress.value = 0;
      return;
    }
    let active = true;
    const finish = () => {
      if (!active) return;
      active = false;
      onExitEnd(exit);
    };
    exitProgress.value = withTiming(1, {
      duration: fadeOnly ? 150 : 280,
      reduceMotion: fadeOnly ? ReduceMotion.Never : ReduceMotion.System,
    }, finished => {
      if (finished) runOnJS(finish)();
    });
    return () => {
      cancelAnimation(exitProgress);
      finish();
    };
  }, [exit, exitProgress, fadeOnly, onExitEnd]);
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
    height: fadeOnly ? rowHeight : rowHeight * (1 - Math.max(0, (exitProgress.value - 0.18) / 0.82)),
    opacity: 1 - Math.min(1, exitProgress.value / (fadeOnly ? 1 : 0.8)),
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
      { title: translate('playNext'), action: () => menus?.onPlayNext(item) },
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
      pointerEvents={exit ? 'none' : 'auto'}
      accessibilityElementsHidden={Boolean(exit)}
      style={[
        styles.row,
        { overflow: exit ? 'hidden' : 'visible', zIndex: dragging ? 100 : 0 },
        animatedStyle,
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.dragHighlight, liftOverlayStyle]}
      />
      <TrackCard track={item} upcoming style={styles.card} swipeEnabled={!dragging && !exit} onPress={onPress}
          swipeRemove={{
            icon: 'trash', color: colors.danger,
            label: translate('removeFromQueue'), caption: translate('remove'), onPress: onRemove,
          }}
          meta={item.queueOrigin === 'manual' ? translate('addedByYou').replace(/^[ ·•]+/, '') : undefined}
          onPressEllipsis={openMenu} menuControl={(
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
          )} />
    </Animated.View>
  );
}

const createStyles = ({ colors, radii }) =>
  StyleSheet.create({
    row: { borderRadius: radii.md },
    card: { paddingLeft: 0, paddingRight: 0 },
    dragHighlight: {
      backgroundColor: colors.glassBorder,
      borderRadius: radii.md,
    },
    handle: {
      width: 44,
      height: 48,
      justifyContent: 'center',
      alignItems: 'flex-end',
    },
  });
