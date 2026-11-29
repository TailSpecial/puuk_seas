import React, { createContext, useContext, useRef } from 'react';
import { Platform, TouchableOpacity } from 'react-native';
import Constants from 'expo-constants';
import { MenuView } from '@react-native-menu/menu';
import {
  formatTrackShareUrl,
  SHARE_LINKS_ENABLED,
  presentShareEntity,
} from '../../utils/shareLinks';
import {
  getSelectableArtists,
  normalizeCredits,
} from '../domain/artistCredits';

export const TrackMenuContext = createContext(null);

export function hasNativeTrackMenu() {
  return (
    Platform.OS === 'ios' &&
    Constants.appOwnership !== 'expo' &&
    Constants.executionEnvironment !== 'storeClient'
  );
}

export default function TrackRowMenu({
  track,
  as: Row = TouchableOpacity,
  menuStyle,
  actions,
  onSelect,
  onOpenFallback,
  ...rowProps
}) {
  const handlers = useContext(TrackMenuContext);
  const menuWasShown = useRef(false);
  if (
    Platform.OS !== 'ios' ||
    (!handlers && !actions) ||
    actions?.length === 0
  ) {
    return <Row {...rowProps} />;
  }

  const openFallback =
    onOpenFallback ??
    (handlers?.onOpenFallback && (() => handlers.onOpenFallback(track)));
  const accessibleRow = openFallback && {
    accessibilityActions: [
      { name: 'track_actions', label: 'Действия с треком' },
    ],
    onAccessibilityAction: ({ nativeEvent }) => {
      if (nativeEvent.actionName === 'track_actions') openFallback();
    },
  };
  if (!hasNativeTrackMenu()) {
    return <Row {...rowProps} {...accessibleRow} onLongPress={openFallback} />;
  }

  const trackActions =
    actions ??
    [
      SHARE_LINKS_ENABLED && {
        id: 'share',
        title: 'Поделиться',
        image: 'square.and.arrow.up',
      },
      {
        id: 'play_next',
        title: 'Играть следующим',
        image: 'text.line.first.and.arrowtriangle.forward',
      },
      {
        id: 'enqueue',
        title: 'В конец очереди',
        image: 'text.line.last.and.arrowtriangle.forward',
      },
      { id: 'add_to_playlist', title: 'Add to Playlist', image: 'plus.circle' },
      { id: 'edit_track', title: 'Edit Track', image: 'pencil' },
    ].filter(Boolean);

  const artists = getSelectableArtists({
    artists: normalizeCredits(track.artists, track.artist_id, track.artist),
  });
  const artistActions = handlers?.onArtistPress
    ? artists.map((artist) => ({
        id: `artist:${artist.id}`,
        title: artist.name,
        image: 'mic',
      }))
    : [];
  const albumAction = track.album_id &&
    handlers?.onAlbumPress && {
      id: 'album',
      title: 'Перейти к альбому',
      subtitle: track.album || undefined,
      image: 'square.stack',
    };
  const artistAction = artistActions.length > 0 && {
    id: artistActions.length === 1 ? artistActions[0].id : 'artists',
    title: 'Перейти к исполнителю',
    image: 'mic',
    ...(artistActions.length > 1 ? { subactions: artistActions } : {}),
  };
  const menuActions = [
    ...trackActions,
    ...[albumAction, artistAction].filter(Boolean),
  ];

  const selectAction = ({ nativeEvent: { event } }) => {
    if (event === 'album') return handlers?.onAlbumPress?.(track.album_id);
    const artist = artists.find(({ id }) => event === `artist:${id}`);
    if (artist) return handlers?.onArtistPress?.(artist.id);
    if (onSelect) return onSelect(event);
    if (event === 'share') return presentShareEntity(track, 'track');
    if (event === 'play_next') return handlers?.onPlayNext?.(track);
    if (event === 'enqueue') return handlers?.onEnqueue?.(track);
    if (event === 'add_to_playlist') return handlers?.onAddToPlaylist?.(track);
    if (event === 'edit_track') return handlers?.onEditTrack?.(track);
  };

  let dragUrl;
  if (SHARE_LINKS_ENABLED) {
    try {
      dragUrl = formatTrackShareUrl(track);
    } catch {
      // Some local tracks have no shareable catalog ID.
    }
  }

  return (
    <MenuView
      style={menuStyle}
      actions={menuActions}
      themeVariant="dark"
      shouldOpenOnLongPress
      puukDragUrl={dragUrl}
      onOpenMenu={() => {
        menuWasShown.current = true;
      }}
      onPressAction={selectAction}
    >
      <Row
        {...rowProps}
        {...accessibleRow}
        onPressIn={(event) => {
          menuWasShown.current = false;
          rowProps.onPressIn?.(event);
        }}
        onPress={(event) => {
          // VoiceOver activation has no touch identifier or press-in event.
          if (!menuWasShown.current || event?.nativeEvent?.identifier == null) {
            rowProps.onPress?.(event);
          }
        }}
      />
    </MenuView>
  );
}
