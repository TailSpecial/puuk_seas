import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { ActionSheetIOS, StyleSheet, Text, TouchableOpacity } from 'react-native';
import Constants from 'expo-constants';
import { MenuView } from '@react-native-menu/menu';
import PlaylistTrackMenu from '../PlaylistTrackMenu';
import { palette } from '../../../shared/theme';

jest.mock('@expo/vector-icons', () => ({
  Ionicons: 'Ionicons',
}));
jest.mock('@react-native-menu/menu', () => ({ MenuView: 'MenuView' }));
jest.mock('expo-constants', () => ({ executionEnvironment: 'bare' }));
jest.mock('../../../utils/shareLinks', () => ({
  SHARE_LINKS_ENABLED: false,
  presentShareEntity: jest.fn(),
}));

const track = {
  id: 'track-1',
  title: 'Nightcall',
  artist: 'Kavinsky',
};

describe('PlaylistTrackMenu', () => {
  afterEach(() => {
    Constants.executionEnvironment = 'bare';
    jest.restoreAllMocks();
  });

  test('keeps native MenuView and styles ellipsis icon with theme textSecondary', async () => {
    const onRemove = jest.fn();
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <PlaylistTrackMenu
          track={track}
          onAddToPlaylist={jest.fn()}
          onRemove={onRemove}
        >
          <Text>{track.title}</Text>
        </PlaylistTrackMenu>,
      );
    });

    const menus = renderer.root.findAllByType(MenuView);
    expect(menus.length).toBeGreaterThanOrEqual(2);
    const icon = renderer.root.findByType('Ionicons');
    expect(icon.props.name).toBe('ellipsis-horizontal');
    expect(icon.props.color).toBe(palette.textSecondary);

    await act(async () => renderer.unmount());
  });

  test('uses 44x44 fallback button and dark ActionSheetIOS when native menu is unavailable', async () => {
    Constants.executionEnvironment = 'storeClient';
    const actionSheetSpy = jest
      .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
      .mockImplementation(() => {});

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <PlaylistTrackMenu track={track} onRemove={jest.fn()}>
          <Text>{track.title}</Text>
        </PlaylistTrackMenu>,
      );
    });

    const buttons = renderer.root.findAllByType(TouchableOpacity);
    const menuButton = buttons.find(
      (btn) => btn.props.accessibilityLabel === 'Actions for Nightcall',
    );
    expect(StyleSheet.flatten(menuButton.props.style)).toMatchObject({
      width: 44,
      height: 44,
    });

    await act(async () => {
      menuButton.props.onPress();
    });
    expect(actionSheetSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        userInterfaceStyle: 'dark',
        destructiveButtonIndex: [1],
      }),
      expect.any(Function),
    );

    await act(async () => renderer.unmount());
  });
});
