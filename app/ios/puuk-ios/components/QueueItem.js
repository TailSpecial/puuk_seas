import { musicLabel } from '../shared/localization/musicLabel';
import { useTranslation } from '../shared/localization/useLanguage';
import React, { useMemo } from 'react';
import {
  View,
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
import TrackCard from '../shared/components/TrackCard';
import { describeWaveTrace } from '../shared/domain/waveTrace';
import {
  getSelectableArtists,
  normalizeCredits,
} from '../shared/domain/artistCredits';

export default function QueueItem({
  item,
  rowHeight,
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
  const translation = useSharedValue(0);
  const lift = useSharedValue(0);
  const drag = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY([-4, 4])
        .onStart(() => {
          lift.value = withSpring(1, { reduceMotion: ReduceMotion.System });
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
            reduceMotion: ReduceMotion.System,
          });
          lift.value = withSpring(0, { reduceMotion: ReduceMotion.System });
          if (!success) runOnJS(onDragEnd)(item, false);
        }),
    [item, lift, translation, onDragStart, onDragUpdate, onDragEnd],
  );
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: dragging
          ? translation.value + dragScroll.value
          : withSpring(shift, {
              damping: 25,
              stiffness: 260,
              reduceMotion: ReduceMotion.System,
            }),
      },
      { scale: 1 + lift.value * 0.025 },
    ],
    backgroundColor: `rgba(255,255,255,${lift.value * 0.12})`,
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
        { height: rowHeight, zIndex: dragging ? 100 : 0 },
        animatedStyle,
      ]}
    >
      <ReanimatedSwipeable
        enabled={!dragging}
        overshootRight={false}
        rightThreshold={55}
        renderRightActions={() => (
          <TouchableOpacity style={styles.remove} onPress={onRemove} accessibilityRole="button"
            accessibilityLabel={translate('removeFromQueue')}>
            <Ionicons name="trash-outline" size={22} color="white" />
          </TouchableOpacity>
        )}
      >
        <TrackCard track={item} upcoming swipe={false} onPress={() => onPress()}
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
                  size={27}
                  color="rgba(255,255,255,0.48)"
                />
              </TouchableOpacity>
            </Animated.View>
          </GestureDetector>
          )} />
      </ReanimatedSwipeable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { borderRadius: 12 },
  handle: {
    width: 44,
    height: 48,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  remove: { width: 72, borderRadius: 12, backgroundColor: '#713136', alignItems: 'center', justifyContent: 'center' },
});
