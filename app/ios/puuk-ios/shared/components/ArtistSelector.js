import { useTranslation } from '../localization/useLanguage';
import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import Constants from 'expo-constants';
import { MenuView } from '@react-native-menu/menu';
import {
  getSelectableArtists,
  normalizeCredits,
} from '../domain/artistCredits';

export default function ArtistSelector({
  entity,
  identity,
  display,
  onSelect,
  controlStyle,
  textStyle,
  triggerTestID,
  numberOfLines,
  disabled,
  onAlbumSelect,
}) {
  const translate = useTranslation();
  const artists = getSelectableArtists({
    artists: normalizeCredits(
      entity?.artists,
      entity?.artist_id,
      entity?.album_artist || entity?.artist,
    ),
  });
  const target = JSON.stringify([
    identity,
    entity?.artists_revision,
    artists,
    entity?.album_id,
    entity?.album,
  ]);
  const currentTarget = useRef(target);
  currentTarget.current = target;
  const [openedTarget, setOpenedTarget] = useState(null);
  useEffect(() => {
    setOpenedTarget(null);
  }, [target]);
  const close = () => setOpenedTarget(null);
  const label =
    artists.length > 1
      ? translate('chooseNamedArtist', { name: display })
      : translate('artistPage', { name: display });
  if (!artists.length || !onSelect || disabled)
    return (
      <Text
        style={textStyle}
        numberOfLines={numberOfLines}
        ellipsizeMode="tail"
      >
        {display}
      </Text>
    );
  const hasNativeMenu =
    Platform.OS === 'ios' &&
    Constants.appOwnership !== 'expo' &&
    Constants.executionEnvironment !== 'storeClient';
  if (hasNativeMenu) {
    const artistActions = artists.map((artist) => ({
      id: `artist:${artist.id}`,
      title: artist.name,
    }));
    const actions = [
      {
        id: artists.length === 1 ? artistActions[0].id : 'artists',
        title: translate('goToArtist'),
        image: 'go-to-artist-singing',
        ...(artists.length === 1
          ? { subtitle: artists[0].name }
          : { subactions: artistActions }),
      },
      ...(entity?.album_id && onAlbumSelect
        ? [
            {
              id: 'album',
              title: translate('goToAlbum'),
              subtitle: entity.album || undefined,
              image: 'square.stack',
            },
          ]
        : []),
    ];
    const content = (
      <Text
        style={textStyle}
        numberOfLines={numberOfLines}
        ellipsizeMode="tail"
      >
        {display}
      </Text>
    );
    return (
      <MenuView
        key={target}
        actions={actions}
        themeVariant="dark"
        shouldOpenOnLongPress={false}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        onPressAction={({ nativeEvent }) => {
          if (currentTarget.current !== target) return;
          if (nativeEvent.event === 'album') {
            onAlbumSelect?.(entity.album_id);
            return;
          }
          const selected = artists.find(
            (artist) => `artist:${artist.id}` === nativeEvent.event,
          );
          if (selected) onSelect(selected.id);
        }}
      >
        <View
          testID={triggerTestID}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={translate('artistMenuHint')}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          style={controlStyle}
        >
          {content}
        </View>
      </MenuView>
    );
  }
  return (
    <>
      <TouchableOpacity
        testID={triggerTestID}
        accessibilityRole="button"
        accessibilityLabel={label}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        style={controlStyle}
        onPress={() =>
          artists.length === 1
            ? onSelect(artists[0].id)
            : setOpenedTarget(target)
        }
      >
        <Text
          style={textStyle}
          numberOfLines={numberOfLines}
          ellipsizeMode="tail"
        >
          {display}
        </Text>
      </TouchableOpacity>
      <Modal
        visible={openedTarget === target}
        transparent
        animationType="fade"
        onRequestClose={close}
      >
        <TouchableWithoutFeedback onPress={close} accessible={false}>
          <View style={styles.overlay}>
            <TouchableWithoutFeedback accessible={false}>
              <View style={styles.menu} accessibilityViewIsModal>
                <Text style={styles.heading}>{translate('chooseArtist')}</Text>
                <ScrollView style={styles.list}>
                  {artists.map((artist) => (
                    <TouchableOpacity
                      key={artist.id}
                      accessibilityRole="button"
                      accessibilityLabel={translate('artistPage', { name: artist.name })}
                      style={styles.item}
                      onPress={() => {
                        if (
                          openedTarget === target &&
                          currentTarget.current === target
                        ) {
                          close();
                          onSelect(artist.id);
                        }
                      }}
                    >
                      <Text style={styles.text}>{artist.name}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={translate('cancel')}
                  style={styles.item}
                  onPress={close}
                >
                  <Text style={styles.text}>{translate('cancel')}</Text>
                </TouchableOpacity>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </>
  );
}
const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  menu: {
    backgroundColor: '#1c1c1e',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingTop: 16,
    paddingBottom: 40,
    maxHeight: '80%',
  },
  heading: {
    color: '#aaa',
    fontSize: 14,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  list: { flexGrow: 0 },
  item: { paddingVertical: 16, paddingHorizontal: 20 },
  text: { color: '#fff', fontSize: 16 },
});
