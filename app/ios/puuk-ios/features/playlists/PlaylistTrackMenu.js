import { useTranslation } from '../../shared/localization/useLanguage';
import { musicLabel } from '../../shared/localization/musicLabel';
import React, { useContext } from 'react';
import { ActionSheetIOS, Alert, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MenuView } from '@react-native-menu/menu';
import TrackCard from '../../shared/components/TrackCard';
import { hasNativeTrackMenu, TrackMenuContext } from '../../shared/components/TrackRowMenu';
import { SHARE_LINKS_ENABLED, presentShareEntity } from '../../utils/shareLinks';
import { useTheme } from '../../shared/theme';

export default function PlaylistTrackMenu({
  track,
  isFavorites,
  onAddToPlaylist,
  onEditTrack,
  onRemove,
  ...playbackProps
}) {
  const translate = useTranslation();
  const { colors } = useTheme();
  const menu = useContext(TrackMenuContext);
  const actions = [
    SHARE_LINKS_ENABLED && {
      id: 'share',
      title: translate('share'),
      image: 'square.and.arrow.up',
    },
    menu?.onPlayNext && {
      id: 'play_next',
      title: translate('playNext'),
      image: 'text.line.first.and.arrowtriangle.forward',
    },
    onAddToPlaylist && {
      id: 'add_to_playlist',
      title: translate('addToPlaylist'),
      image: 'add-to-playlist',
    },
    onEditTrack && {
      id: 'edit_track',
      title: translate('editTrack'),
      image: 'pencil',
    },
    onRemove && {
      id: 'remove',
      title: isFavorites ? translate('removeFromFavorites') : translate('removeFromPlaylist'),
      image: 'trash',
      attributes: { destructive: true },
    },
  ].filter(Boolean);

  const selectAction = (id) => {
    if (id === 'play_next') return menu.onPlayNext(track);
    if (id === 'share') return presentShareEntity(track, 'track');
    if (id === 'add_to_playlist') return onAddToPlaylist?.(track);
    if (id === 'edit_track') return onEditTrack?.(track);
    if (id === 'remove') return onRemove?.(track);
  };

  const label = translate('actionsFor', { title: musicLabel(track.title, translate) });
  const icon = (
    <Ionicons name="ellipsis-horizontal" size={20} color={colors.textSecondary} />
  );

  const openFallbackMenu = () => {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: [translate('cancel'), ...actions.map((action) => action.title)],
          cancelButtonIndex: 0,
          destructiveButtonIndex: actions.flatMap((action, index) =>
            action.attributes?.destructive ? [index + 1] : [],
          ),
          userInterfaceStyle: 'dark',
        },
        (index) => selectAction(actions[index - 1]?.id),
      );
      return;
    }

    Alert.alert(
      track.title,
      undefined,
      [
        ...actions.map((action) => ({
          text: action.title,
          style: action.attributes?.destructive ? 'destructive' : 'default',
          onPress: () => selectAction(action.id),
        })),
        { text: translate('cancel'), style: 'cancel' },
      ],
      { cancelable: true },
    );
  };

  const menuControl =
    actions.length > 0 &&
    (hasNativeTrackMenu() ? (
      <MenuView
        actions={actions}
        themeVariant="dark"
        shouldOpenOnLongPress={false}
        onPressAction={({ nativeEvent }) => selectAction(nativeEvent.event)}
      >
        <View style={styles.button} accessibilityRole="button" accessibilityLabel={label}>
          {icon}
        </View>
      </MenuView>
    ) : (
      <TouchableOpacity
        onPress={openFallbackMenu}
        style={styles.button}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        {icon}
      </TouchableOpacity>
    ));
  return (
    <TrackCard
      {...playbackProps}
      track={track}
      liked={isFavorites || track.is_liked}
      showFavoriteButton={!isFavorites}
      menuControl={menuControl || undefined}
      menuProps={{ actions, onSelect: selectAction, onOpenFallback: openFallbackMenu }}
    />
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
