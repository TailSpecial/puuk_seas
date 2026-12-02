import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { AccessibilityInfo } from 'react-native';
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
import { deriveAccent } from './accent';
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
) {
  const colors = { ...palette, ...deriveAccent(accentColor) };
  let material = glassMaterial;
  if (reduced) material = 'solid';
  else if (material === 'liquid' && !liquidGlassAvailable) material = 'frosted';
  return {
    colors,
    radii,
    spacing,
    typography,
    motion,
    material,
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

export function ThemeProvider({ children }) {
  const [settings, setSettings] = useState(getSettings);
  const [reduced, setReduced] = useState(false);
  const [liquidGlassAvailable] = useState(supportsLiquidGlass);
  useEffect(() => {
    const unsubscribe = addSettingsListener(setSettings);
    setSettings(getSettings());
    return unsubscribe;
  }, []);
  useEffect(() => {
    let acceptInitial = true;
    const subscription = AccessibilityInfo.addEventListener(
      'reduceTransparencyChanged',
      (value) => {
        acceptInitial = false;
        setReduced(value);
      },
    );
    AccessibilityInfo.isReduceTransparencyEnabled()
      .then((value) => {
        if (acceptInitial) setReduced(value);
      })
      .catch(() => {});
    return () => {
      acceptInitial = false;
      subscription.remove();
    };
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
      ),
    [
      accentColor,
      glassMaterial,
      miniPlayerCoverTint,
      reduced,
      liquidGlassAvailable,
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
