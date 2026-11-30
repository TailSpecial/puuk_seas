import React from 'react';
import {
  ActionSheetIOS,
  Alert,
  Platform,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MenuView } from '@react-native-menu/menu';
import TrackRowMenu, {
  hasNativeTrackMenu,
} from '../../shared/components/TrackRowMenu';
import {
  SHARE_LINKS_ENABLED,
  presentShareEntity,
} from '../../utils/shareLinks';

export default function PlaylistTrackMenu({
  track,
  isFavorites,
  onAddToPlaylist,
  onEditTrack,
  onRemove,
  accessory,
  ...playbackProps
}) {
  const actions = [
    SHARE_LINKS_ENABLED && {
      id: 'share',
      title: 'Поделиться',
      image: 'square.and.arrow.up',
    },
    onAddToPlaylist && {
      id: 'add_to_playlist',
      title: 'Add to Playlist',
      image: 'add-to-playlist',
    },
    onEditTrack && {
      id: 'edit_track',
      title: 'Edit Track',
      image: 'pencil',
    },
    onRemove && {
      id: 'remove',
      title: isFavorites ? 'Remove from Favorites' : 'Remove from Playlist',
      image: 'trash',
      attributes: { destructive: true },
    },
  ].filter(Boolean);

  const selectAction = (id) => {
    if (id === 'share') return presentShareEntity(track, 'track');
    if (id === 'add_to_playlist') return onAddToPlaylist?.(track);
    if (id === 'edit_track') return onEditTrack?.(track);
    if (id === 'remove') return onRemove?.(track);
  };

  const label = `Действия с ${track.title}`;
  const icon = <Ionicons name="ellipsis-horizontal" size={20} color="#aaa" />;

  const openFallbackMenu = () => {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ['Cancel', ...actions.map((action) => action.title)],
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
        { text: 'Cancel', style: 'cancel' },
      ],
      { cancelable: true },
    );
  };

  return (
    <>
      <TrackRowMenu
        {...playbackProps}
        track={track}
        actions={actions}
        onSelect={selectAction}
        onOpenFallback={openFallbackMenu}
      />
      {accessory}
      {actions.length > 0 &&
        (hasNativeTrackMenu() ? (
          <MenuView
            actions={actions}
            themeVariant="dark"
            shouldOpenOnLongPress={false}
            onPressAction={({ nativeEvent }) => selectAction(nativeEvent.event)}
          >
            <View
              style={styles.button}
              accessibilityRole="button"
              accessibilityLabel={label}
            >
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
        ))}
    </>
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
