import React, { forwardRef, useImperativeHandle, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from '../localization/useLanguage';

const WIDTH = 62;
export default forwardRef(function TrackCardSwipe({ liked, onLike, onPlaylist, onNext, children }, ref) {
  const translate = useTranslation();
  const offset = useSharedValue(0);
  const start = useSharedValue(0);
  const [level, setLevel] = useState(0);
  const close = () => {
    offset.value = withTiming(0);
    setLevel(0);
    return level !== 0;
  };
  useImperativeHandle(ref, () => ({ close }));
  const gesture = Gesture.Pan()
    .activeOffsetX([-14, 14])
    .failOffsetY([-10, 10])
    .onStart(() => {
      start.value = offset.value;
    })
    .onUpdate(({ translationX }) => {
      offset.value = Math.max(0, Math.min(3 * WIDTH, start.value - translationX));
    })
    .onFinalize((_, success) => {
      const next = success
        ? offset.value < WIDTH * 0.45
          ? 0
          : offset.value < WIDTH * 1.65
            ? 1
            : 3
        : level;
      offset.value = withTiming(next * WIDTH);
      runOnJS(setLevel)(next);
    });
  const move = useAnimatedStyle(() => ({ transform: [{ translateX: -offset.value }] }));
  const reveal = useAnimatedStyle(() => ({ width: offset.value }));
  const actions = [
    [
      liked ? 'heart' : 'heart-outline',
      liked ? 'removeFromFavorites' : 'addToFavorites',
      'favorites',
      onLike,
    ],
    ['list-outline', 'addToPlaylist', 'playlist', onPlaylist],
    ['play-skip-forward-outline', 'playNext', 'queueNextShort', onNext],
  ];
  return (
    <View style={styles.clip}>
      <Animated.View style={[styles.tray, reveal]}>
        {actions.map(([icon, label, caption, action], index) => (
          <TouchableOpacity
            key={index}
            accessible={index >= 3 - level}
            disabled={index < 3 - level}
            accessibilityRole="button"
            accessibilityLabel={translate(label)}
            style={[styles.action, index === 2 && styles.primary]}
            onPress={() => {
              close();
              action();
            }}
          >
            <Ionicons name={icon} size={21} color={index === 2 ? '#ffdbbe' : '#fff'} />
            <Text style={styles.caption} numberOfLines={1} adjustsFontSizeToFit>
              {translate(caption)}
            </Text>
          </TouchableOpacity>
        ))}
      </Animated.View>
      <GestureDetector gesture={gesture}>
        <Animated.View style={move}>{children}</Animated.View>
      </GestureDetector>
    </View>
  );
});
const styles = StyleSheet.create({
  clip: { overflow: 'hidden', borderRadius: 12 },
  tray: {
    position: 'absolute',
    top: 0,
    bottom: 2,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  action: { width: WIDTH, alignItems: 'center', justifyContent: 'center', backgroundColor: '#323235' },
  caption: { fontSize: 11, marginTop: 3, color: '#fff' },
  primary: { backgroundColor: '#43352d' },
});
