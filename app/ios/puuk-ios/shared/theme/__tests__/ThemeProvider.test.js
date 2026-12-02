import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { AccessibilityInfo, Text, View } from 'react-native';
import { isLiquidGlassAvailable, isGlassEffectAPIAvailable } from 'expo-glass-effect';
import { BlurView } from 'expo-blur';
import * as SecureStore from 'expo-secure-store';
import {
  DEFAULT_SETTINGS,
  getSettings,
  loadSettings,
  updateSetting,
} from '../../storage/settings';
import {
  ThemeProvider,
  useTheme,
  useThemedStyles,
  GlassGroup,
  GlassSurface,
} from '..';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
}));
jest.mock('expo-blur', () => ({ BlurView: 'BlurView' }));

let tree;
let theme;
let reduceTransparencyChanged;
let remove;
const stylesFactory = jest.fn(() => ({}));

function Probe() {
  theme = useTheme();
  useThemedStyles(stylesFactory);
  return (
    <GlassGroup spacing={8}>
      <GlassSurface variant="chrome" interactive>
        <Text>Track</Text>
      </GlassSurface>
    </GlassGroup>
  );
}

beforeEach(async () => {
  jest.clearAllMocks();
  SecureStore.getItemAsync.mockResolvedValue(JSON.stringify(DEFAULT_SETTINGS));
  await loadSettings();
  isLiquidGlassAvailable.mockReturnValue(false);
  jest
    .spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled')
    .mockResolvedValue(false);
  remove = jest.fn();
  jest
    .spyOn(AccessibilityInfo, 'addEventListener')
    .mockImplementation((event, callback) => {
      expect(event).toBe('reduceTransparencyChanged');
      reduceTransparencyChanged = callback;
      return { remove };
    });
});

afterEach(async () => {
  if (tree) await act(async () => tree.unmount());
  tree = null;
  jest.restoreAllMocks();
});

async function mount() {
  await act(async () => {
    tree = TestRenderer.create(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
  });
}

test('returns a stable default theme outside a provider', async () => {
  await act(async () => {
    tree = TestRenderer.create(<Probe />);
  });
  expect(theme.preferences).toEqual({
    accentColor: DEFAULT_SETTINGS.accentColor,
    glassMaterial: 'liquid',
    miniPlayerCoverTint: false,
  });
  expect(theme.material).toBe('frosted');
});

test('uses frosted when the runtime lacks native glass APIs', async () => {
  isLiquidGlassAvailable.mockReturnValue(true);
  isGlassEffectAPIAvailable.mockReturnValueOnce(false);
  await mount();
  expect(theme.material).toBe('frosted');
  expect(theme.liquidGlassAvailable).toBe(false);
});

test('uses frosted chrome when liquid is unavailable and restores the requested material after Reduce Transparency', async () => {
  await mount();
  expect(tree.root.findByType(BlurView).props.tint).toBe(
    'systemChromeMaterialDark',
  );
  expect(theme.material).toBe('frosted');
  const initialTheme = theme;
  await act(async () => updateSetting('language', 'ru'));
  expect(theme).toBe(initialTheme);
  expect(stylesFactory).toHaveBeenCalledTimes(1);
  await act(async () => reduceTransparencyChanged(true));
  expect(theme.material).toBe('solid');
  expect(tree.root.findAllByType(BlurView)).toHaveLength(0);
  expect(theme.preferences.glassMaterial).toBe('liquid');
  await act(async () => reduceTransparencyChanged(false));
  expect(theme.material).toBe('frosted');
  await act(async () => tree.unmount());
  tree = null;
  expect(remove).toHaveBeenCalledTimes(1);
});

test('uses regular native glass when available and respects explicitly selected materials', async () => {
  isLiquidGlassAvailable.mockReturnValue(true);
  await mount();
  expect(theme.material).toBe('liquid');
  expect(
    tree.root
      .findAllByType(View)
      .some(
        ({ props }) =>
          props.glassEffectStyle === 'regular' && props.isInteractive,
      ),
  ).toBe(true);
  expect(
    tree.root.findAllByType(View).some(({ props }) => props.spacing === 8),
  ).toBe(true);
  for (const selected of ['frosted', 'solid']) {
    await act(async () => updateSetting('glassMaterial', selected));
    expect(theme.material).toBe(selected);
  }
});

test('honors an initial Reduce Transparency setting and ignores an older async query after a new event', async () => {
  isLiquidGlassAvailable.mockReturnValue(true);
  AccessibilityInfo.isReduceTransparencyEnabled.mockResolvedValueOnce(true);
  await mount();
  expect(theme.material).toBe('solid');
  await act(async () => tree.unmount());
  let resolveQuery;
  AccessibilityInfo.isReduceTransparencyEnabled.mockReturnValueOnce(
    new Promise((resolve) => {
      resolveQuery = resolve;
    }),
  );
  await mount();
  await act(async () => reduceTransparencyChanged(true));
  await act(async () => resolveQuery(false));
  expect(theme.material).toBe('solid');
});

test.each([
  [{ accentColor: '#123', language: 'ru' }, '#112233'],
  [
    {
      accentColor: 'bad',
      glassMaterial: 'paper',
      miniPlayerCoverTint: 'false',
    },
    DEFAULT_SETTINGS.accentColor,
  ],
])(
  'hydrates legacy and invalid preferences in an already mounted provider',
  async (saved, accent) => {
    await mount();
    SecureStore.getItemAsync.mockResolvedValueOnce(JSON.stringify(saved));
    await act(async () => loadSettings());
    expect(theme.preferences).toEqual({
      accentColor: accent,
      glassMaterial: 'liquid',
      miniPlayerCoverTint: false,
    });
    if (saved.language) expect(getSettings().language).toBe(saved.language);
  },
);
