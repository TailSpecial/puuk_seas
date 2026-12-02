import { useTranslation } from '../../shared/localization/useLanguage';
import { musicLabel } from '../../shared/localization/musicLabel';
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import CoverImage from '../../shared/media/CoverImage';
import { useThemedStyles } from '../../shared/theme';

const createStyles = ({ colors, radii, spacing, typography }) =>
  StyleSheet.create({
    card: {
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      flexDirection: 'row',
      alignItems: 'center',
      paddingLeft: spacing.sm,
    },
    image: {
      width: 40,
      height: 40,
      borderRadius: radii.artwork,
      backgroundColor: colors.surfacePressed,
    },
    info: {
      flex: 1,
      paddingLeft: spacing.sm,
      paddingRight: spacing.xs,
      justifyContent: 'center',
    },
    title: {
      ...typography.callout,
      fontWeight: '600',
      color: colors.textPrimary,
      marginBottom: 1,
    },
    artist: {
      ...typography.footnote,
      color: colors.textSecondary,
    },
  });

const MiniPlayerTrackCard = ({ track, title, artist, width, style, styles }) => {
  const translate = useTranslation();
  const themedStyles = useThemedStyles(createStyles);
  if (!track && !title) return null;

  return (
    <Animated.View
      style={[themedStyles.card, { width }, style]}
      pointerEvents="none"
    >
      <CoverImage
        source={track?.coverArt}
        style={[themedStyles.image, styles?.miniPlayerImage]}
      />
      <View style={[themedStyles.info, styles?.miniPlayerInfo]}>
        <Text
          style={[themedStyles.title, styles?.miniPlayerTitle]}
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
        >
          {musicLabel(title || track?.title, translate) || 'Puuk'}
        </Text>
        <Text
          style={[themedStyles.artist, styles?.miniPlayerArtist]}
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
        >
          {musicLabel(artist || track?.artist, translate) ||
            translate('selectTrack')}
        </Text>
      </View>
    </Animated.View>
  );
};

export default MiniPlayerTrackCard;
