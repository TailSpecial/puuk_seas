import React from 'react';
import { ActionSheetIOS, Text, TouchableOpacity } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import * as SecureStore from 'expo-secure-store';
import {
  LanguageRow,
  usePageSettings,
} from '../../../features/auth/SettingsPage';
import {
  getSettings,
  loadSettings,
  updateSetting,
} from '../../storage/settings';
import { TRANSLATIONS } from '../translations';
import { useTranslation } from '../useLanguage';
import { localizedErrorMessage } from '../errorMessage';

jest.mock('expo-secure-store', () => {
  let value;
  return {
    getItemAsync: jest.fn(async () => value),
    setItemAsync: jest.fn(async (_, nextValue) => {
      value = nextValue;
    }),
  };
});
jest.mock('../../api/api', () => ({
  DEFAULT_SERVER_URL: 'https://puuk.test',
  setServerUrl: jest.fn(),
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));

function LanguageSettings() {
  const { language } = usePageSettings();
  return <LanguageRow lang={language} />;
}

const Labels = React.memo(function Labels() {
  const translate = useTranslation();
  return (
    <>
      <Text>{translate('library')}</Text>
      <Text>{translate('searchPlaceholder')}</Text>
      <Text>{translate('yourMix')}</Text>
      <Text>{translate('trackCount', { count: 22 })}</Text>
      <Text>{translate('queueEmpty')}</Text>
    </>
  );
});

test('выбор русского в настройках обновляет открытые экраны и сохраняется', async () => {
  const sheet = jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => {});
  let renderer;
  const hasText = (label) =>
    renderer.root
      .findAllByType(Text)
      .some((text) => text.props.children === label);
  try {
    await act(async () => {
      await updateSetting('language', 'en');
    });
    await act(async () => {
      renderer = TestRenderer.create(
        <>
          <LanguageSettings />
          <Labels />
        </>,
      );
    });
    expect(hasText('Library')).toBe(true);

    act(() => renderer.root.findByType(TouchableOpacity).props.onPress());
    const [options, onSelect] = sheet.mock.lastCall;
    const russianIndex = options.options.findIndex((option) =>
      option.startsWith('Russian'),
    );
    expect(russianIndex).toBeGreaterThan(0);
    await act(async () => {
      await onSelect(russianIndex);
    });

    expect(hasText('Язык приложения')).toBe(true);
    expect(hasText('Русский')).toBe(true);
    expect(hasText('Медиатека')).toBe(true);
    expect(hasText('Треки, исполнители, альбомы…')).toBe(true);
    expect(hasText('your mix')).toBe(true);
    expect(hasText('22 трека')).toBe(true);
    expect(hasText('Очередь пуста')).toBe(true);

    const saved = SecureStore.setItemAsync.mock.lastCall[1];
    expect(JSON.parse(saved).language).toBe('ru');

    await act(async () => {
      await updateSetting('language', 'en');
      SecureStore.getItemAsync.mockResolvedValueOnce(saved);
      await loadSettings();
    });
    expect(getSettings().language).toBe('ru');
    expect(hasText('Медиатека')).toBe(true);

    act(() => renderer.root.findByType(TouchableOpacity).props.onPress());
    await act(async () => {
      await sheet.mock.lastCall[1](1);
    });
    expect(hasText('Library')).toBe(true);
    expect(hasText('22 tracks')).toBe(true);
    expect(hasText('The queue is empty')).toBe(true);
    expect(hasText('Очередь пуста')).toBe(false);
  } finally {
    if (renderer) await act(async () => renderer.unmount());
    sheet.mockRestore();
  }
});

test('каждая подпись из словаря есть на русском', () => {
  expect(Object.keys(TRANSLATIONS.ru).sort()).toEqual(
    Object.keys(TRANSLATIONS.en).sort(),
  );
  for (const message of Object.values(TRANSLATIONS.en)) {
    expect(message).not.toMatch(/[А-Яа-яЁё]/);
  }
});

test('использует локальный перевод, если сервер вернул ошибку на другом языке', () => {
  expect(
    localizedErrorMessage('Не удалось сохранить', 'Could not save', 'en'),
  ).toBe('Could not save');
  expect(
    localizedErrorMessage('Could not save', 'Не удалось сохранить', 'ru'),
  ).toBe('Не удалось сохранить');
  expect(localizedErrorMessage('File not found', 'Could not save', 'en')).toBe(
    'File not found',
  );
});

test('переводы загружаются без Intl.PluralRules и склоняют счётчики треков', () => {
  const pluralRules = Intl.PluralRules;
  Intl.PluralRules = undefined;
  try {
    jest.isolateModules(() => {
      const { translateMessage } = require('../translations');
      for (const [count, expected] of [
        [0, '0 треков'],
        [1, '1 трек'],
        [4, '4 трека'],
        [11, '11 треков'],
        [14, '14 треков'],
        [21, '21 трек'],
        [22, '22 трека'],
      ]) {
        expect(translateMessage('trackCount', 'ru', { count })).toBe(expected);
      }
      expect(translateMessage('trackCount', 'en', { count: 1 })).toBe(
        '1 track',
      );
      expect(translateMessage('trackCount', 'en', { count: 21 })).toBe(
        '21 tracks',
      );
    });
  } finally {
    Intl.PluralRules = pluralRules;
  }
});
