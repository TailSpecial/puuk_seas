import React, { useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import TrackRowMenu from '../../shared/components/TrackRowMenu';
import CoverImage from '../../shared/media/CoverImage';
import { useTranslation } from '../../shared/localization/useLanguage';
import { musicLabel } from '../../shared/localization/musicLabel';

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

const CatalogTrackRow = React.memo(function CatalogTrackRow({
  track,
  onPress,
  animationIndex,
  onPressEllipsis,
  style,
}) {
  const translate = useTranslation();
  const handlePress = useCallback(() => {
    if (onPress) onPress(track);
  }, [onPress, track]);

  const handleEllipsis = useCallback(() => {
    if (onPressEllipsis) onPressEllipsis(track);
  }, [onPressEllipsis, track]);

  return (
    <TrackRowMenu
      track={track}
      as={AnimatedTouchable}
      entering={animationIndex === undefined
        ? undefined
        : FadeInDown.delay(Math.min(animationIndex * 20, 300)).duration(350)}
      style={[styles.libraryRow, style]}
      activeOpacity={0.6}
      onPress={handlePress}
    >
      <CoverImage source={track.coverArt} style={styles.libraryRowImage} />
      <View style={styles.libraryRowInfo}>
        <Text style={styles.libraryRowTitle} numberOfLines={1}>
          {musicLabel(track.title, translate)}
        </Text>
        <Text style={styles.libraryRowArtist} numberOfLines={1}>
          {musicLabel(track.artist, translate)}
        </Text>
      </View>
      <TouchableOpacity
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        onPress={handleEllipsis}
      >
        <Ionicons name="ellipsis-horizontal" size={18} color="#555" />
      </TouchableOpacity>
    </TrackRowMenu>
  );
});

const styles = StyleSheet.create({
  libraryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  libraryRowImage: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: '#1c1c1e',
  },
  libraryRowInfo: {
    flex: 1,
    marginLeft: 14,
    justifyContent: 'center',
  },
  libraryRowTitle: {
    fontSize: 16,
    fontWeight: '500',
    color: '#ffffff',
    marginBottom: 3,
  },
  libraryRowArtist: {
    fontSize: 14,
    color: '#8e8e93',
  },
});

export default CatalogTrackRow;
