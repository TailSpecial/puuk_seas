import { DeviceEventEmitter } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import {
  DEFAULT_SETTINGS,
  getSettings,
  loadSettings,
  t,
  updateSetting,
} from '../settings';

const mockStore = new Map();

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key) => mockStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key, val) => {
    mockStore.set(key, String(val));
  }),
  deleteItemAsync: jest.fn(async (key) => {
    mockStore.delete(key);
  }),
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
}));

describe('shared/storage/settings - homeBackground normalization', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    mockStore.clear();
    mockStore.set('puuk_app_settings', JSON.stringify(DEFAULT_SETTINGS));
    await loadSettings();
    jest.clearAllMocks();
  });

  test('defaults to lava', () => {
    expect(DEFAULT_SETTINGS.homeBackground).toBe('lava');
    expect(getSettings().homeBackground).toBe('lava');
  });

  test.each([
    ['invalid-mode', 'lava'],
    ['', 'lava'],
    [null, 'lava'],
    [42, 'lava'],
    [undefined, 'lava'],
    ['lava', 'lava'],
    ['silk', 'silk'],
    ['waves', 'waves'],
  ])('normalizes persisted homeBackground %p to %p on loadSettings', async (stored, expected) => {
    const payload = { ...DEFAULT_SETTINGS };
    if (stored === undefined) {
      delete payload.homeBackground;
    } else {
      payload.homeBackground = stored;
    }
    mockStore.set('puuk_app_settings', JSON.stringify(payload));

    const loaded = await loadSettings();
    expect(loaded.homeBackground).toBe(expected);
    expect(getSettings().homeBackground).toBe(expected);
  });

  test('updateSetting persists valid values, normalizes invalid values to lava, and notifies listeners', async () => {
    const events = [];
    const sub = DeviceEventEmitter.addListener('PUUK_SETTINGS_CHANGED', (payload) =>
      events.push(payload),
    );
    try {
      const updated = await updateSetting('homeBackground', 'silk');
      expect(updated.homeBackground).toBe('silk');
      expect(getSettings().homeBackground).toBe('silk');
      expect(JSON.parse(mockStore.get('puuk_app_settings')).homeBackground).toBe(
        'silk',
      );
      expect(events[events.length - 1]).toMatchObject({
        key: 'homeBackground',
        value: 'silk',
        homeBackground: 'silk',
      });

      const waves = await updateSetting('homeBackground', 'waves');
      expect(waves.homeBackground).toBe('waves');
      expect(events[events.length - 1]).toMatchObject({
        key: 'homeBackground',
        value: 'waves',
        homeBackground: 'waves',
      });

      const normalized = await updateSetting('homeBackground', 'aurora');
      expect(normalized.homeBackground).toBe('lava');
      expect(getSettings().homeBackground).toBe('lava');
      expect(JSON.parse(mockStore.get('puuk_app_settings')).homeBackground).toBe(
        'lava',
      );
      expect(events[events.length - 1]).toMatchObject({
        key: 'homeBackground',
        value: 'lava',
        homeBackground: 'lava',
      });
    } finally {
      sub.remove();
    }
  });

  test('provides English and Russian translations for all home background keys', () => {
    expect(t('homeBackground', 'en')).toBe('Home background');
    expect(t('homeBackground', 'ru')).toBe('Фон главной');
    expect(t('homeBackgroundLava', 'en')).toBe('Lava');
    expect(t('homeBackgroundLava', 'ru')).toBe('Лава');
    expect(t('homeBackgroundSilk', 'en')).toBe('Silk');
    expect(t('homeBackgroundSilk', 'ru')).toBe('Шёлк');
    expect(t('homeBackgroundWaves', 'en')).toBe('Waves');
    expect(t('homeBackgroundWaves', 'ru')).toBe('Волны');
    expect(t('homeBackgroundHint', 'en')).toBe(
      'Moves with the music in the colours of the cover',
    );
    expect(t('homeBackgroundHint', 'ru')).toBe(
      'Двигается под музыку в цветах обложки',
    );
    expect(t('homeBackgroundStill', 'en')).toBe(
      'Background stays still while Reduce Motion is on',
    );
    expect(t('homeBackgroundStill', 'ru')).toBe(
      'Пока включено «Уменьшение движения», фон неподвижен',
    );
  });
});
