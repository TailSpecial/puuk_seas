import { DEFAULT_OFFLINE_BUDGET_BYTES, DEFAULT_WAVE_RESERVE_MINUTES, normalizeOfflineSetting } from '../../offline/policy';
import * as SecureStore from 'expo-secure-store';
import { DeviceEventEmitter } from 'react-native';
import { DEFAULT_SERVER_URL } from '../api/api';
import { TRANSLATIONS, translateMessage } from '../localization/translations';
import { normalizeTrack } from '../domain/trackAdapter';
import { DEFAULT_ACCENT } from '../theme/tokens';
import { deriveAccent } from '../theme/accent';
import { DEFAULT_HOME_BACKGROUND, normalizeHomeBackground } from './homeBackgrounds';

const SETTINGS_KEY = 'puuk_app_settings';

export const DEFAULT_SETTINGS = {
  language: 'en', // 'en' | 'ru'
  accentColor: DEFAULT_ACCENT,
  glassMaterial: 'liquid', // 'liquid' | 'frosted' | 'solid'
  homeBackground: DEFAULT_HOME_BACKGROUND, // see HOME_BACKGROUNDS
  miniPlayerCoverTint: false,
  audioQuality: 'high', // 'high' (320k) | 'medium' (256k) | 'low' (128k)
  hapticsEnabled: true,
  soundCheck: true,
  smoothLyricScroll: false,
  crossfade: false,
  genreMixEndMode: 'suggest',
  allowCellularDownloads: true,
  offlineBudgetBytes: DEFAULT_OFFLINE_BUDGET_BYTES,
  waveReserveMinutes: DEFAULT_WAVE_RESERVE_MINUTES,
  serverUrl: DEFAULT_SERVER_URL,
};

const normalizeLanguage = (language) => language === 'ru' ? 'ru' : DEFAULT_SETTINGS.language;

const GLASS_MATERIALS = ['liquid', 'frosted', 'solid'];

// Appearance values come from storage or UI; invalid ones fall back to defaults.
const normalizeAppearanceSetting = (key, value) => {
  if (key === 'accentColor') return deriveAccent(value).accent;
  if (key === 'glassMaterial')
    return GLASS_MATERIALS.includes(value) ? value : DEFAULT_SETTINGS.glassMaterial;
  if (key === 'homeBackground') return normalizeHomeBackground(value);
  if (key === 'miniPlayerCoverTint') return value === true;
  return value;
};

let cachedSettings = { ...DEFAULT_SETTINGS };

export { TRANSLATIONS };

export function t(key, language = cachedSettings.language, values) {
  return translateMessage(key, language, values);
}

const SECURE_STORE_OPTIONS = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export const getSettings = () => ({ ...cachedSettings });

const notifySettingsChanged = (change) =>
  DeviceEventEmitter.emit('PUUK_SETTINGS_CHANGED', { ...cachedSettings, ...change });

let pendingSave = Promise.resolve();

export const loadSettings = async () => {
  try {
    const raw = await SecureStore.getItemAsync(SETTINGS_KEY, SECURE_STORE_OPTIONS);
    if (raw) {
      const parsed = JSON.parse(raw);
      cachedSettings = { ...DEFAULT_SETTINGS, ...parsed };
      cachedSettings.language = normalizeLanguage(cachedSettings.language);
      if (!['suggest', 'parent', 'stop'].includes(cachedSettings.genreMixEndMode)) cachedSettings.genreMixEndMode = 'suggest';
      for (const key of ['offlineBudgetBytes', 'waveReserveMinutes'])
        cachedSettings[key] = normalizeOfflineSetting(key, cachedSettings[key]);
      for (const key of [
        'accentColor',
        'glassMaterial',
        'homeBackground',
        'miniPlayerCoverTint',
      ])
        cachedSettings[key] = normalizeAppearanceSetting(key, cachedSettings[key]);
    }
  } catch (e) {
    console.warn('[Settings load error]', e);
  }
  notifySettingsChanged();
  return { ...cachedSettings };
};

export const updateSetting = async (key, value) => {
  value =
    key === 'language'
      ? normalizeLanguage(value)
      : normalizeAppearanceSetting(key, normalizeOfflineSetting(key, value));
  if (key === 'genreMixEndMode' && !['suggest', 'parent', 'stop'].includes(value)) value = 'suggest';
  cachedSettings[key] = value;
  const snapshot = JSON.stringify(cachedSettings);
  pendingSave = pendingSave
    .then(() => SecureStore.setItemAsync(SETTINGS_KEY, snapshot, SECURE_STORE_OPTIONS))
    .catch((error) => console.warn('[Settings save error]', error));
  notifySettingsChanged({ key, value });
  await pendingSave;
  return { ...cachedSettings };
};

export const addSettingsListener = (callback) => {
  const sub = DeviceEventEmitter.addListener('PUUK_SETTINGS_CHANGED', callback);
  return () => sub.remove();
};

const LAST_TRACK_KEY = 'puuk_last_track_v1';
let cachedLastTrack = null;

export const getSavedLastTrack = async () => {
  if (cachedLastTrack) return cachedLastTrack;
  try {
    const raw = await SecureStore.getItemAsync(
      LAST_TRACK_KEY,
      SECURE_STORE_OPTIONS,
    );
    if (raw) {
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (parseErr) {
        console.warn('[Last track parse error]', parseErr);
        await clearSavedLastTrack();
        return null;
      }
      const normalized = normalizeTrack(parsed, {
        serverUrl: cachedSettings.serverUrl || DEFAULT_SERVER_URL,
      });
      if (normalized) {
        cachedLastTrack = normalized;
        return cachedLastTrack;
      }
      // If stored data has no valid identifier, clear corrupt record
      await clearSavedLastTrack();
      return null;
    }
  } catch (e) {
    console.warn('[Last track read error]', e);
  }
  return null;
};

export const clearSavedLastTrack = async () => {
  cachedLastTrack = null;
  try {
    await SecureStore.deleteItemAsync(LAST_TRACK_KEY, SECURE_STORE_OPTIONS);
  } catch (e) {
    console.warn('[Last track clear error]', e);
  }
};

export const setSavedLastTrack = async (track) => {
  const normalized = normalizeTrack(track, {
    serverUrl: cachedSettings.serverUrl || DEFAULT_SERVER_URL,
  });
  if (!normalized) {
    await clearSavedLastTrack();
    return null;
  }
  cachedLastTrack = normalized;
  try {
    await SecureStore.setItemAsync(
      LAST_TRACK_KEY,
      JSON.stringify(normalized),
      SECURE_STORE_OPTIONS,
    );
  } catch (e) {
    console.warn('[Last track save error]', e);
  }
  return cachedLastTrack;
};
