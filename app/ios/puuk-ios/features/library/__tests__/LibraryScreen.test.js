import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import {
  DeviceEventEmitter,
  RefreshControl,
  ScrollView,
  ActivityIndicator,
  ActionSheetIOS,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import LibraryTab from '../LibraryScreen';
import { LibraryListeningProvider } from '../LibraryListeningContext';
import ListeningHistoryScreen from '../ListeningHistoryScreen';
import useDownloaded from '../../downloads/useDownloaded';
import TrackRowMenu from '../../../shared/components/TrackRowMenu';
import {
  fetchCatalogWithCache,
  setCachedCatalog,
  removeCachedCatalog,
} from '../../../shared/api/apiCache';
import { authFetch } from '../../../shared/api/api';
import { MenuView } from '@react-native-menu/menu';

jest.mock('@react-native-menu/menu', () => ({ MenuView: 'MenuView' }));
jest.mock('expo-constants', () => ({ executionEnvironment: 'bare' }));
jest.mock('../../downloads/useDownloaded', () => ({ __esModule: true, default: jest.fn() }));

jest.mock('../../../shared/api/api', () => ({
  SERVER_URL: 'https://puuk.app',
  authFetch: jest.fn(),
}));

jest.mock('../../../shared/api/apiCache', () => ({
  fetchCatalogWithCache: jest.fn(),
  setCachedCatalog: jest.fn().mockResolvedValue({}),
  removeCachedCatalog: jest.fn().mockResolvedValue(undefined),
  DEFAULT_TTL_MS: {
    favorites: 30000,
    playlists: 60000,
    history: 30000,
  },
}));

jest.mock('../../../shared/storage/settings', () => ({
  getSettings: jest.fn(() => ({ accentColor: '#FFDAB9' })),
  addSettingsListener: jest.fn(() => () => {}),
}));

jest.mock('../../../shared/media/CoverImage', () => 'CoverImage');

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: {
      createAnimatedComponent: (Comp) => Comp,
      View,
    },
    FadeInDown: {
      delay: () => ({ duration: () => ({}) }),
    },
    FadeInRight: {
      delay: () => ({ duration: () => ({}) }),
    },
    LinearTransition: {
      springify: () => ({}),
    },
  };
});

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 34 }) }));

function LibraryScreen({ showHistory = false, ...props }) {
  return (
    <LibraryListeningProvider key={props.currentUser?.id} userId={props.currentUser?.id}>
      <LibraryTab {...props} />
      {showHistory && <ListeningHistoryScreen userId={props.currentUser?.id} {...props} />}
    </LibraryListeningProvider>
  );
}

describe('LibraryScreen', () => {
  const recentRow = (root, id) => root.findAllByType(View)
    .find(({ props }) => props.testID === `library-recent-track-${id}`);

  const mockNavigation = {
    navigate: jest.fn(),
  };

  const sampleFavorites = [
    {
      id: 'fav-1',
      title: 'Favorite Song 1',
      artist: 'Artist 1',
      coverArt: 'https://puuk.app/api/cover/fav-1',
    },
  ];

  const samplePlaylists = [
    {
      id: 'pl-1',
      name: 'Chill Vibes',
      track_count: 5,
      coverArt: 'https://puuk.app/api/cover/pl-1',
    },
  ];

  const sampleHistory = [
    {
      id: 'hist-1',
      title: 'Recent Song 1',
      artist: 'Artist 2',
      played_at: new Date().toISOString(),
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    useDownloaded.mockReturnValue(null);
  });

  it('filters the two-column collection and sorts it by date or name', async () => {
    authFetch.mockResolvedValue({
      ok: true,
      json: async () => [
        { id: 'pl-1', title: 'After Hours', saved_at: '2026-11-30 20:00:00' },
        { id: 2, title: 'Blue' },
      ],
    });
    fetchCatalogWithCache.mockImplementation(async (endpoint, { onData }) => {
      onData(endpoint === '/api/playlists'
        ? [{ ...samplePlaylists[0], created_at: '2026-12-01 20:00:00' }]
        : []);
    });
    const sortSheet = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
      .mockImplementation((_, onSelect) => onSelect(1));
    try {
      let renderer;
      await act(async () => {
        renderer = TestRenderer.create(
          <LibraryScreen navigation={mockNavigation} currentUser={{ id: 1 }} />,
        );
      });
      const list = () => renderer.root.findByType(FlatList).props;
      const keys = () => list().data.map((item) => item.key);
      const favoritesCard = () => renderer.root.findAllByType(MenuView)
        .find(({ props }) => props.puukPreview?.title === 'Favorites');
      expect(list().numColumns).toBe(2);
      expect(keys()).toEqual(['playlist-pl-1', 'album-pl-1', 'album-2']);
      expect(favoritesCard()).toBeDefined();

      const buttons = () => renderer.root.findAllByType(TouchableOpacity);
      act(() => buttons().find(({ props }) => props.accessibilityLabel === 'Sort library, By date').props.onPress());
      expect(keys()).toEqual(['album-pl-1', 'album-2', 'playlist-pl-1']);

      act(() => buttons().find(({ props }) => props.children?.props?.children === 'Albums').props.onPress());
      expect(keys()).toEqual(['album-pl-1', 'album-2']);
      favoritesCard().props.onPressAction({ nativeEvent: { event: 'open' } });
      expect(mockNavigation.navigate).toHaveBeenCalledWith('Playlist', {
        playlistId: 'favorites',
        playlistName: 'Favorites',
      });
    } finally {
      sortSheet.mockRestore();
    }
  });

  it('opens downloads, plays a recent track, and keeps the full history accessible', async () => {
    authFetch.mockResolvedValue({ ok: true, json: async () => [] });
    const recent = [...sampleHistory, ...Array.from({ length: 8 }, (_, i) => ({ id: String(i + 2), title: 'Track ' + (i + 2) }))];
    fetchCatalogWithCache.mockImplementation(async (endpoint, { onData }) => {
      onData(endpoint === '/api/history' ? recent : []);
    });
    const ready = { trackId: 'offline-one', state: 'ready' };
    const offlineCover = 'https://puuk.app/api/cover/offline-one';
    useDownloaded.mockReturnValue({
      collections: [
        {
          progress: { tracks: [{ trackId: 'pending', state: 'queued' }, ready] },
          tracks: [{ coverArt: 'https://puuk.app/api/cover/pending' }, { coverArt: offlineCover }],
        },
        { progress: { tracks: [ready] } },
      ],
    });
    const onPlayTrack = jest.fn();
    const onPressEllipsis = jest.fn();
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <LibraryScreen
          navigation={mockNavigation}
          currentUser={{ id: 1 }}
          onPlayTrack={onPlayTrack}
          onPressEllipsis={onPressEllipsis}
        />,
      );
    });
    const buttons = () => renderer.root.findAllByType(TouchableOpacity);
    const button = (label) => buttons().find(({ props }) => props.accessibilityLabel === label);
    const rail = renderer.root.findAllByType(ScrollView).find(({ props }) => props.horizontal);
    const pairs = rail.props.children.map((column) => column.props.children.map((row) => row.key));
    expect(pairs).toEqual([['hist-1', '2'], ['3', '4'], ['5', '6'], ['7', '8']]);
    expect(recentRow(renderer.root, '9')).toBeUndefined();
    const downloadedCard = button('Downloaded, 1 track offline');
    expect(downloadedCard.findByProps({ source: offlineCover })).toBeDefined();
    act(() => downloadedCard.props.onPress());
    expect(mockNavigation.navigate).toHaveBeenCalledWith('Downloaded');
    const firstRecent = recentRow(renderer.root, 'hist-1');
    const trackRow = firstRecent.findByType(TrackRowMenu);
    expect(trackRow.props.entering).toBeUndefined();
    act(() => trackRow.props.onPress());
    expect(onPlayTrack).toHaveBeenCalledWith(sampleHistory[0]);
    const menuButton = firstRecent.findAllByType(TouchableOpacity)
      .find(({ props }) => props.hitSlop?.top === 12);
    act(() => menuButton.props.onPress());
    expect(onPressEllipsis).toHaveBeenCalledWith(sampleHistory[0]);
    expect(onPlayTrack).toHaveBeenCalledTimes(1);
    act(() => button('All history').props.onPress());
    expect(mockNavigation.navigate).toHaveBeenCalledWith('ListeningHistory');
  });

  it('показывает кэшированные данные мгновенно (SWR) без зависания на индикаторе загрузки', async () => {
    fetchCatalogWithCache.mockImplementation(async (endpoint, options) => {
      if (endpoint === '/api/favorites' && options?.onData) {
        options.onData(sampleFavorites);
      }
      if (endpoint === '/api/playlists' && options?.onData) {
        options.onData(samplePlaylists);
      }
      if (endpoint === '/api/history' && options?.onData) {
        options.onData(sampleHistory);
      }
      return { data: [], fromCache: true, isStale: false };
    });

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <LibraryScreen
          navigation={mockNavigation}
          currentUser={{ id: 1, name: 'Alice' }}
        />,
      );
    });

    // Индикатор загрузки не должен отображаться, так как кэшированные данные уже доступны
    const indicators = renderer.root.findAllByType(ActivityIndicator);
    expect(indicators).toHaveLength(0);

    // Проверяем наличие текста из кэша
    const playlistNodes = renderer.root.findAll(
      (node) => node.props.children === 'Chill Vibes',
    );
    expect(playlistNodes.length).toBeGreaterThan(0);

    const playlistMenu = renderer.root
      .findAllByType(MenuView)
      .find(({ props }) => props.puukPreview?.title === 'Chill Vibes');
    expect(playlistMenu.props.puukPreview.subtitle).toBe('5 tracks');
    expect(playlistMenu.props.actions.map(({ id }) => id)).toEqual([
      'open',
      'rename',
      'delete',
    ]);
    playlistMenu.props.onPressAction({ nativeEvent: { event: 'open' } });
    expect(mockNavigation.navigate).toHaveBeenCalledWith('Playlist', {
      playlistId: 'pl-1',
      playlistName: 'Chill Vibes',
    });

    const historyNodes = renderer.root.findAll(
      (node) => node.props.children === 'Recent Song 1',
    );
    expect(historyNodes.length).toBeGreaterThan(0);
  });

  it('обновляет состояние при поступлении свежих данных по сети', async () => {
    let historyCallback;
    fetchCatalogWithCache.mockImplementation(async (endpoint, options) => {
      if (endpoint === '/api/history') {
        historyCallback = options.onData;
        options.onData([
          { id: 'hist-initial', title: 'Cached Song', artist: 'Artist' },
        ]);
      }
      return { data: [], fromCache: true, isStale: true };
    });

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <LibraryScreen navigation={mockNavigation} currentUser={{ id: 1 }} />,
      );
    });

    expect(
      renderer.root.findAll((n) => n.props.children === 'Cached Song').length,
    ).toBeGreaterThan(0);

    // Приходят свежие данные по сети
    await act(async () => {
      if (historyCallback) {
        historyCallback([
          { id: 'hist-fresh', title: 'Network Fresh Song', artist: 'Artist' },
        ]);
      }
    });

    expect(
      renderer.root.findAll((n) => n.props.children === 'Cached Song').length,
    ).toBe(0);
    expect(
      renderer.root.findAll((n) => n.props.children === 'Network Fresh Song')
        .length,
    ).toBeGreaterThan(0);
  });

  it('частичный сбой одного ресурса (/api/history) не ломает отображение остальных (Promise.allSettled)', async () => {
    fetchCatalogWithCache.mockImplementation(async (endpoint, options) => {
      if (endpoint === '/api/favorites') {
        if (options?.onData) options.onData(sampleFavorites);
        return { data: sampleFavorites };
      }
      if (endpoint === '/api/playlists') {
        if (options?.onData) options.onData(samplePlaylists);
        return { data: samplePlaylists };
      }
      if (endpoint === '/api/history') {
        throw new Error('500 Internal Server Error in history');
      }
      return { data: [] };
    });

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <LibraryScreen navigation={mockNavigation} currentUser={{ id: 1 }} />,
      );
    });

    // Экран не должен зависнуть на ActivityIndicator
    const indicators = renderer.root.findAllByType(ActivityIndicator);
    expect(indicators).toHaveLength(0);

    // Плейлисты и избранное должны успешно отрендериться
    expect(
      renderer.root.findAll((n) => n.props.children === 'Chill Vibes').length,
    ).toBeGreaterThan(0);
    expect(
      renderer.root.findAll((n) => n.props.children === 'Favorites').length,
    ).toBeGreaterThan(0);
  });

  it('pull-to-refresh передаёт forceRefresh=true во все 3 вызова fetchCatalogWithCache', async () => {
    fetchCatalogWithCache.mockImplementation(async (endpoint, options) => {
      if (options?.onData) options.onData([]);
      return { data: [] };
    });

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <LibraryScreen navigation={mockNavigation} currentUser={{ id: 1 }} />,
      );
    });

    fetchCatalogWithCache.mockClear();

    // Находим RefreshControl и вызываем onRefresh
    const refreshControl = renderer.root.findByType(RefreshControl);
    expect(refreshControl).toBeDefined();

    await act(async () => {
      refreshControl.props.onRefresh();
    });

    expect(fetchCatalogWithCache).toHaveBeenCalledTimes(3);
    expect(fetchCatalogWithCache).toHaveBeenCalledWith(
      '/api/favorites',
      expect.objectContaining({ forceRefresh: true, userId: 1 }),
    );
    expect(fetchCatalogWithCache).toHaveBeenCalledWith(
      '/api/playlists',
      expect.objectContaining({ forceRefresh: true, userId: 1 }),
    );
    expect(fetchCatalogWithCache).toHaveBeenCalledWith(
      '/api/history',
      expect.objectContaining({ forceRefresh: true, userId: 1 }),
    );
  });

  it('при смене пользователя активные запросы отменяются и списки очищаются', async () => {
    let capturedUser1Signal;
    fetchCatalogWithCache.mockImplementation(async (endpoint, options) => {
      if (options.userId === 1) {
        capturedUser1Signal = options.signal;
        return new Promise(() => {}); // in flight
      }
      if (options.userId === 2) {
        if (endpoint === '/api/playlists' && options?.onData) {
          options.onData([{ id: 'pl-user2', name: 'User 2 Playlist' }]);
        }
        return { data: [] };
      }
      return { data: [] };
    });

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <LibraryScreen navigation={mockNavigation} currentUser={{ id: 1 }} />,
      );
    });

    expect(capturedUser1Signal).toBeDefined();
    expect(capturedUser1Signal.aborted).toBe(false);

    // Смена пользователя на User 2
    await act(async () => {
      renderer.update(
        <LibraryScreen navigation={mockNavigation} currentUser={{ id: 2 }} />,
      );
    });

    // Запрос User 1 должен быть отменен
    expect(capturedUser1Signal.aborted).toBe(true);

    // В интерфейсе должны быть данные User 2
    expect(
      renderer.root.findAll((n) => n.props.children === 'User 2 Playlist')
        .length,
    ).toBeGreaterThan(0);
  });

  it('при logout (currentUser=null) списки очищаются и запросы не выполняются', async () => {
    fetchCatalogWithCache.mockImplementation(async (endpoint, options) => {
      if (options?.onData) options.onData(samplePlaylists);
      return { data: samplePlaylists };
    });

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <LibraryScreen navigation={mockNavigation} currentUser={{ id: 1 }} />,
      );
    });

    expect(
      renderer.root.findAll((n) => n.props.children === 'Chill Vibes').length,
    ).toBeGreaterThan(0);

    fetchCatalogWithCache.mockClear();

    // Logout
    await act(async () => {
      renderer.update(
        <LibraryScreen navigation={mockNavigation} currentUser={null} />,
      );
    });

    expect(
      renderer.root.findAll((n) => n.props.children === 'Chill Vibes').length,
    ).toBe(0);
    expect(fetchCatalogWithCache).not.toHaveBeenCalled();
  });

  it('показывает лайк из истории в медиатеке и обновляет кэш избранного', async () => {
    authFetch.mockResolvedValue({ ok: true, json: async () => [] });
    fetchCatalogWithCache.mockImplementation(async (endpoint, options) => {
      if (endpoint === '/api/favorites' && options?.onData) {
        options.onData(sampleFavorites);
      }
      if (endpoint === '/api/history' && options?.onData) {
        options.onData(sampleHistory);
      }
      if (endpoint === '/api/history/plays') {
        options.onData({ items: [{ ...sampleHistory[0], history_id: 1 }], next_cursor: null });
      }
      return { data: [] };
    });

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <LibraryScreen showHistory navigation={mockNavigation} currentUser={{ id: 1 }} />,
      );
    });

    expect(
      renderer.root.findAll((n) => n.props.children === 'Recent Song 1').length,
    ).toBeGreaterThan(0);

    const like = (label) => renderer.root.findAllByType(TouchableOpacity)
      .find(({ props }) => props.accessibilityLabel === label);
    await act(async () => { await like('Add to Favorites').props.onPress(); });
    expect(like('Remove from Favorites')).toBeDefined();

    expect(setCachedCatalog).toHaveBeenCalledWith(
      'favorites',
      expect.any(Array),
      expect.objectContaining({ userId: 1 }),
    );
    expect(authFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/tracks/'),
      expect.objectContaining({ method: expect.stringMatching(/POST|DELETE/) }),
    );
  });

  it('loads older plays including repeats and retries the failed page without replacing the list', async () => {
    const cursor = { before_time: '2026-01-02T00:00:00+00:00', before_id: 2 };
    const first = { ...sampleHistory[0], history_id: 2 };
    fetchCatalogWithCache.mockImplementation(async (endpoint, { onData }) => {
      if (endpoint === '/api/history/plays') onData({ items: [first], next_cursor: cursor });
    });
    authFetch.mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({
      ok: true, json: async () => ({ items: [{ ...first, history_id: 1 }], next_cursor: null }),
    });
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <LibraryListeningProvider userId={1}><ListeningHistoryScreen userId={1} /></LibraryListeningProvider>,
      );
    });
    const list = () => renderer.root.findByType(FlatList).props;
    await act(async () => { list().onEndReached(); });
    expect(list().data).toEqual([first]);
    const retry = renderer.root.findAllByType(TouchableOpacity)
      .find(({ props }) => props.children?.props?.children === 'Retry');
    await act(async () => { await retry.props.onPress(); });
    expect(list().data.map(list().keyExtractor)).toEqual(['2', '1']);
    const [url] = authFetch.mock.calls[0];
    expect(new URL(url, 'https://puuk.app').searchParams.get('before_time')).toBe(cursor.before_time);
    expect(authFetch.mock.calls[1][0]).toBe(url);
    act(() => { list().onEndReached(); });
    expect(authFetch).toHaveBeenCalledTimes(2);
  });

  it('событие PUUK_TRACK_DELETED удаляет трек из списков и обновляет кэш', async () => {
    fetchCatalogWithCache.mockImplementation(async (endpoint, options) => {
      if (endpoint === '/api/favorites' && options?.onData) {
        options.onData(sampleFavorites);
      }
      if (endpoint === '/api/history' && options?.onData) {
        options.onData(sampleHistory);
      }
      return { data: [] };
    });

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <LibraryScreen navigation={mockNavigation} currentUser={{ id: 1 }} />,
      );
    });

    expect(
      renderer.root.findAll((n) => n.props.children === 'Recent Song 1').length,
    ).toBeGreaterThan(0);

    // Генерируем событие удаления трека
    await act(async () => {
      DeviceEventEmitter.emit('PUUK_TRACK_DELETED', { id: 'hist-1' });
    });

    expect(
      renderer.root.findAll((n) => n.props.children === 'Recent Song 1').length,
    ).toBe(0);
    expect(setCachedCatalog).toHaveBeenCalledWith(
      'history',
      [],
      expect.objectContaining({ userId: 1 }),
    );
  });

  it('событие PUUK_TRACK_UPDATED обновляет метаданные трека в списках и кэше', async () => {
    fetchCatalogWithCache.mockImplementation(async (endpoint, options) => {
      if (endpoint === '/api/history' && options?.onData) {
        options.onData(sampleHistory);
      }
      return { data: [] };
    });

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <LibraryScreen navigation={mockNavigation} currentUser={{ id: 1 }} />,
      );
    });

    expect(
      renderer.root.findAll((n) => n.props.children === 'Recent Song 1').length,
    ).toBeGreaterThan(0);

    // Генерируем событие обновления трека
    await act(async () => {
      DeviceEventEmitter.emit('PUUK_TRACK_UPDATED', {
        id: 'hist-1',
        title: 'Renamed Song',
      });
    });

    expect(
      renderer.root.findAll((n) => n.props.children === 'Renamed Song').length,
    ).toBeGreaterThan(0);
    expect(setCachedCatalog).toHaveBeenCalledWith(
      'history',
      expect.arrayContaining([
        expect.objectContaining({ id: 'hist-1', title: 'Renamed Song' }),
      ]),
      expect.objectContaining({ userId: 1 }),
    );
  });

  it('нормализует legacy track_id, сохраняет все поля и генерирует fallback coverArt', async () => {
    let historyTransform;
    fetchCatalogWithCache.mockImplementation(async (endpoint, options) => {
      if (endpoint === '/api/history') {
        historyTransform = options.transform;
        const rawTracks = [
          {
            track_id: 'legacy-hist-99',
            title: 'Vintage Track',
            artist: 'Vintage Artist',
            album: 'Cassette Master',
            year: 1989,
            genre: 'Retrowave',
            duration: 240,
            played_at: new Date().toISOString(),
          },
        ];
        const transformed = options.transform(rawTracks);
        if (options.onData) options.onData(transformed);
      }
      return { data: [] };
    });

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <LibraryScreen navigation={mockNavigation} currentUser={{ id: 1 }} />,
      );
    });

    // Check transformation
    expect(historyTransform).toBeDefined();
    const rawSingle = [
      {
        track_id: 'sample-raw-1',
        title: 'Raw Title',
        album: 'Preserved Album',
        year: 2020,
      },
    ];
    const transformed = historyTransform(rawSingle);
    expect(transformed[0].id).toBe('sample-raw-1');
    expect(transformed[0].track_id).toBe('sample-raw-1');
    expect(transformed[0].album).toBe('Preserved Album');
    expect(transformed[0].year).toBe(2020);
    expect(transformed[0].coverArt).toBe(
      'https://puuk.app/api/cover/sample-raw-1',
    );

    // Check rendered elements
    expect(
      renderer.root.findAll((n) => n.props.children === 'Vintage Track').length,
    ).toBeGreaterThan(0);
    const coverImage = renderer.root.findByProps({
      source: 'https://puuk.app/api/cover/legacy-hist-99',
    });
    expect(coverImage).toBeDefined();
  });

  it('корректно формирует fallback coverArt для трека с числовым ID 0', async () => {
    fetchCatalogWithCache.mockImplementation(async (endpoint, options) => {
      if (endpoint === '/api/history') {
        const rawTracks = [
          {
            id: 0,
            title: 'Zero ID Track',
            artist: 'Zero Artist',
            played_at: new Date().toISOString(),
          },
        ];
        const transformed = options.transform
          ? options.transform(rawTracks)
          : rawTracks;
        if (options.onData) options.onData(transformed);
      }
      return { data: [] };
    });

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <LibraryScreen navigation={mockNavigation} currentUser={{ id: 1 }} />,
      );
    });

    expect(
      renderer.root.findAll((n) => n.props.children === 'Zero ID Track').length,
    ).toBeGreaterThan(0);
    const coverImage = renderer.root.findByProps({
      source: 'https://puuk.app/api/cover/0',
    });
    expect(coverImage).toBeDefined();
  });

  it('выделяет подложку недавнего трека только при совпадении ID', async () => {
    fetchCatalogWithCache.mockImplementation(async (endpoint, options) => {
      if (endpoint === '/api/history') {
        const rawTracks = [
          { id: 'track-playing', title: 'Playing Song', artist: 'Artist' },
          { id: 'track-other', title: 'Other Song', artist: 'Artist' },
        ];
        const transformed = options.transform
          ? options.transform(rawTracks)
          : rawTracks;
        if (options.onData) options.onData(transformed);
      }
      return { data: [] };
    });

    // 1. С невалидным / отсутствующим currentTrack (id: null или {})
    let rendererInvalid;
    await act(async () => {
      rendererInvalid = TestRenderer.create(
        <LibraryScreen
          navigation={mockNavigation}
          currentUser={{ id: 1 }}
          currentTrack={{ id: null }}
        />,
      );
    });

    const background = (renderer, id) =>
      StyleSheet.flatten(recentRow(renderer.root, id).props.style).backgroundColor;
    const baseBackground = background(rendererInvalid, 'track-playing');
    expect(background(rendererInvalid, 'track-other')).toBe(baseBackground);

    // 2. С валидным currentTrack в форме track_id, совпадающим с canonical id
    let rendererPlaying;
    await act(async () => {
      rendererPlaying = TestRenderer.create(
        <LibraryScreen
          navigation={mockNavigation}
          currentUser={{ id: 1 }}
          currentTrack={{ track_id: 'track-playing' }}
          isPlaying
        />,
      );
    });

    expect(background(rendererPlaying, 'track-playing')).not.toBe(baseBackground);
    expect(background(rendererPlaying, 'track-other')).toBe(baseBackground);
  });
});
