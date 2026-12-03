import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  AccessibilityInfo,
  DynamicColorIOS,
  PlatformColor,
} from 'react-native';
import {
  isLiquidGlassAvailable,
  isGlassEffectAPIAvailable,
} from 'expo-glass-effect';
import { addSettingsListener, getSettings } from '../storage/settings';
import {
  DEFAULT_ACCENT,
  palette,
  radii,
  spacing,
  typography,
  motion,
} from './tokens';
import { deriveAccent, glassAccentAppearance } from './accent';
import ReducedTransparencyContext from './ReducedTransparencyContext';

function supportsLiquidGlass() {
  return isLiquidGlassAvailable() && (isGlassEffectAPIAvailable?.() ?? true);
}

function makeTheme(
  accentColor,
  glassMaterial,
  miniPlayerCoverTint,
  reduced,
  liquidGlassAvailable,
  reduceMotion = null,
) {
  const colors = { ...palette, ...deriveAccent(accentColor) };
  let material = glassMaterial;
  if (reduced) material = 'solid';
  else if (material === 'liquid' && !liquidGlassAvailable) material = 'frosted';
  const liquid = material === 'liquid';
  colors.chromeLabel = liquid ? PlatformColor('label') : colors.textPrimary;
  colors.chromeSecondary = liquid
    ? DynamicColorIOS({
        light: 'rgba(0,0,0,0.78)',
        dark: 'rgba(255,255,255,0.82)',
      })
    : colors.textSecondary;
  colors.chromeAccent = liquid
    ? DynamicColorIOS(glassAccentAppearance(colors.accent))
    : colors.accent;
  return {
    colors,
    radii,
    spacing,
    typography,
    motion,
    material,
    reduceMotion,
    liquidGlassAvailable,
    preferences: {
      accentColor: colors.accent,
      glassMaterial,
      miniPlayerCoverTint,
    },
  };
}

const ThemeContext = createContext(
  makeTheme(DEFAULT_ACCENT, 'liquid', false, false, supportsLiquidGlass()),
);

function useAccessibilityPreference(event, query, initial) {
  const [enabled, setEnabled] = useState(initial);
  useEffect(() => {
    let acceptInitial = true;
    const subscription = AccessibilityInfo.addEventListener(event, (value) => {
      acceptInitial = false;
      setEnabled(value);
    });
    query()
      .then((value) => {
        if (acceptInitial) setEnabled(value);
      })
      .catch(() => {});
    return () => {
      acceptInitial = false;
      subscription.remove();
    };
  }, [event, query]);
  return enabled;
}

export function ThemeProvider({ children }) {
  const [settings, setSettings] = useState(getSettings);
  const [liquidGlassAvailable] = useState(supportsLiquidGlass);
  const reduced = useAccessibilityPreference(
    'reduceTransparencyChanged',
    AccessibilityInfo.isReduceTransparencyEnabled,
    false,
  );
  const reduceMotion = useAccessibilityPreference(
    'reduceMotionChanged',
    AccessibilityInfo.isReduceMotionEnabled,
    false,
  );
  useEffect(() => {
    const unsubscribe = addSettingsListener(setSettings);
    setSettings(getSettings());
    return unsubscribe;
  }, []);
  const { accentColor, glassMaterial, miniPlayerCoverTint } = settings;
  const theme = useMemo(
    () =>
      makeTheme(
        accentColor,
        glassMaterial,
        miniPlayerCoverTint,
        reduced,
        liquidGlassAvailable,
        reduceMotion,
      ),
    [
      accentColor,
      glassMaterial,
      miniPlayerCoverTint,
      reduced,
      liquidGlassAvailable,
      reduceMotion,
    ],
  );
  return (
    <ReducedTransparencyContext.Provider value={reduced}>
      <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>
    </ReducedTransparencyContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function useThemedStyles(factory) {
  const theme = useTheme();
  return useMemo(() => factory(theme), [factory, theme]);
}
