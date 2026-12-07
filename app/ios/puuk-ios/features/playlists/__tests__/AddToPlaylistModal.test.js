import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Animated,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import AddToPlaylistModal from '../AddToPlaylistModal';
import { authFetch } from '../../../shared/api/api';
import {
  DEFAULT_ACCENT,
  GlassSurface,
  palette,
  radii,
  typography,
} from '../../../shared/theme';

jest.mock('../../../shared/api/api', () => ({
  authFetch: jest.fn(),
  getAuthSessionGeneration: () => 1,
}));

describe('AddToPlaylistModal - Stage 8 Slice 5 payload & validation', () => {
  const samplePlaylists = [
    { id: 101, name: 'Driving Vibes' },
    { id: 102, name: 'Night Drive' },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Alert, 'alert');
  });

  afterEach(() => {
    Alert.alert.mockRestore();
  });

  test('отправляет track_id: getTrackId(track) при добавлении трека с legacy track_id', async () => {
    // 1. Initial playlists load
    authFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => samplePlaylists,
    });

    // 2. Add track POST response
    authFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ status: 'added' }),
    });

    const onClose = jest.fn();
    const legacyTrack = {
      track_id: 'legacy-add-99',
      title: 'Legacy Song',
      album: 'Old Album',
    };

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <AddToPlaylistModal
          visible={true}
          track={legacyTrack}
          onClose={onClose}
        />,
      );
    });

    expect(authFetch).toHaveBeenCalledWith('/api/playlists');

    // Click first playlist row
    const rows = renderer.root.findAll(
      (n) =>
        n.props.style &&
        n.props.style.flexDirection === undefined &&
        typeof n.props.onPress === 'function' &&
        n.props.children &&
        Array.isArray(n.props.children),
    );
    const playlistRow = renderer.root.findAll(
      (n) =>
        n.type === TouchableOpacity &&
        n.props.onPress &&
        renderer.root.findAll((c) => c.props.children === 'Driving Vibes')
          .length > 0,
    )[0];

    // Find TouchableOpacity containing Driving Vibes text
    const drivingVibesNode = renderer.root.findByProps({
      children: 'Driving Vibes',
    });
    let clickableRow = drivingVibesNode.parent;
    while (clickableRow && clickableRow.type !== TouchableOpacity) {
      clickableRow = clickableRow.parent;
    }
    expect(clickableRow).toBeDefined();

    await act(async () => {
      await clickableRow.props.onPress();
    });

    expect(authFetch).toHaveBeenCalledWith(
      '/api/playlists/101/tracks',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ track_id: 'legacy-add-99' }),
      }),
    );
    expect(Alert.alert).toHaveBeenCalledWith(
      'Success',
      'Track added to playlist!',
    );
    expect(onClose).toHaveBeenCalled();
  });

  test('выбор плейлиста добавляет трек с ID 0 и отменяет только добавленную запись', async () => {
    authFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => samplePlaylists,
    });
    authFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ status: 'added', playlist_entry_id: 42 }),
    });

    const onClose = jest.fn();
    const zeroTrack = { id: 0, title: 'Zero Track' };
    const onAdded = jest.fn();

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <AddToPlaylistModal
          visible={true}
          track={zeroTrack}
          onAdded={onAdded}
          onClose={onClose}
        />,
      );
    });

    const drivingVibesNode = renderer.root.findByProps({
      children: 'Driving Vibes',
    });
    let clickableRow = drivingVibesNode.parent;
    while (clickableRow && clickableRow.type !== TouchableOpacity) {
      clickableRow = clickableRow.parent;
    }

    await act(async () => {
      await clickableRow.props.onPress();
    });

    expect(authFetch).toHaveBeenCalledWith(
      '/api/playlists/101/tracks',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ track_id: 0 }),
      }),
    );
    expect(onAdded).toHaveBeenCalledWith('trackAdded', expect.any(Function));
    authFetch.mockResolvedValueOnce({ ok: true });
    await onAdded.mock.calls[0][1]();
    expect(authFetch).toHaveBeenLastCalledWith('/api/playlists/101/entries/42', { method: 'DELETE' });
  });

  test('отклоняет добавление невалидного трека без отправки сетевого запроса', async () => {
    authFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => samplePlaylists,
    });

    const onClose = jest.fn();
    const invalidTrack = { id: '', track_id: '   ' };

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <AddToPlaylistModal
          visible={true}
          track={invalidTrack}
          onClose={onClose}
        />,
      );
    });

    const drivingVibesNode = renderer.root.findByProps({
      children: 'Driving Vibes',
    });
    let clickableRow = drivingVibesNode.parent;
    while (clickableRow && clickableRow.type !== TouchableOpacity) {
      clickableRow = clickableRow.parent;
    }

    // Attempt to add invalid track
    await act(async () => {
      await clickableRow.props.onPress();
    });

    // Only initial fetch playlists was called; no POST request was sent!
    expect(authFetch).toHaveBeenCalledTimes(1);
    expect(authFetch).not.toHaveBeenCalledWith(
      expect.stringContaining('/tracks'),
      expect.anything(),
    );
    expect(Alert.alert).toHaveBeenCalledWith('Error', 'Invalid track.');
    expect(onClose).not.toHaveBeenCalled();
  });

  test('renders GlassSurface sheet with grabber, 44pt+ items, theme tokens, and fade-only Reduce Motion', async () => {
    let resolvePlaylists;
    authFetch.mockReturnValueOnce(
      new Promise((resolve) => {
        resolvePlaylists = resolve;
      }),
    );
    const springSpy = jest.spyOn(Animated, 'spring');
    jest
      .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockResolvedValue(true);

    const onClose = jest.fn();
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <AddToPlaylistModal
          visible={true}
          track={{ id: 1, title: 'Song' }}
          onClose={onClose}
        />,
      );
    });

    const sheet = renderer.root.findByProps({ testID: 'add-to-playlist-sheet' });
    expect(sheet.type).toBe(GlassSurface);
    expect(sheet.props.variant).toBe('panel');
    expect(sheet.props.radius).toBe(radii.xl);
    expect(renderer.root.findByProps({ testID: 'sheet-grabber' })).toBeTruthy();

    const spinner = renderer.root.findByType(ActivityIndicator);
    expect(spinner.props.color).toBe(DEFAULT_ACCENT);

    const closeBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((node) => node.props.accessibilityLabel === 'Close');
    expect(closeBtn).toBeTruthy();
    expect(StyleSheet.flatten(closeBtn.props.style)).toMatchObject({
      minWidth: 44,
      minHeight: 44,
    });

    await act(async () => {
      resolvePlaylists({
        ok: true,
        status: 200,
        json: async () => samplePlaylists,
      });
    });

    const playlistLabel = renderer.root.findByProps({
      children: 'Driving Vibes',
    });
    expect(StyleSheet.flatten(playlistLabel.props.style)).toMatchObject({
      fontSize: typography.body.fontSize,
      color: palette.textPrimary,
    });

    let row = playlistLabel.parent;
    while (row && row.type !== TouchableOpacity) {
      row = row.parent;
    }
    expect(StyleSheet.flatten(row.props.style).minHeight).toBeGreaterThanOrEqual(44);
    expect(StyleSheet.flatten(row.props.style).borderBottomColor).toBe(
      palette.hairline,
    );

    springSpy.mockClear();
    await act(async () => {
      renderer.update(
        <AddToPlaylistModal
          visible={false}
          track={{ id: 1, title: 'Song' }}
          onClose={onClose}
        />,
      );
    });
    authFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => samplePlaylists,
    });
    await act(async () => {
      renderer.update(
        <AddToPlaylistModal
          visible={true}
          track={{ id: 1, title: 'Song' }}
          onClose={onClose}
        />,
      );
    });
    expect(springSpy).not.toHaveBeenCalled();

    springSpy.mockRestore();
    AccessibilityInfo.isReduceMotionEnabled.mockRestore();
    await act(async () => renderer.unmount());
  });
});
