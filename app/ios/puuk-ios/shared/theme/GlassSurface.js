import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GlassView, GlassContainer } from 'expo-glass-effect';
import { BlurView } from 'expo-blur';
import { useTheme } from './ThemeProvider';
import { palette } from './tokens';

// Liquid Glass applies tintColor at full strength, so an opaque cover color
// turned the mini-player into a solid pill. Keep tints translucent.
const LIQUID_TINT_ALPHA = 0.32;
const MATERIALIZE_MS = 180;

export function translucentTint(color, alpha = LIQUID_TINT_ALPHA) {
  if (typeof color !== 'string') return undefined;
  let hex = color.trim();
  if (/^#[\da-f]{3}$/i.test(hex))
    hex = '#' + [...hex.slice(1)].map((c) => c + c).join('');
  if (/^#[\da-f]{6}$/i.test(hex)) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
  }
  return color; // rgba()/named colors already carry their own alpha
}

// The first native layout commits 'none' before UIKit receives the entrance.
// On exit, keep that same native view until its effect has dissolved.
function MaterializingGlass({
  visible,
  glassEffectStyle,
  onLayout,
  children,
  ...props
}) {
  const { reduceMotion: reducedMotion } = useTheme();
  const [laidOut, setLaidOut] = useState(false);
  const { isInteractive, tintColor } = props;
  const lastAppearance = useRef({ isInteractive, tintColor });

  // Expo reinstalls the effect when interactivity changes. Preserve its
  // appearance through an exit (e.g. a tappable sync error becoming idle).
  useLayoutEffect(() => {
    if (visible) lastAppearance.current = { isInteractive, tintColor };
  }, [visible, isInteractive, tintColor]);

  useEffect(() => {
    if (visible || !laidOut) return;
    if (reducedMotion) {
      setLaidOut(false);
      return;
    }
    const timer = setTimeout(() => setLaidOut(false), MATERIALIZE_MS);
    return () => clearTimeout(timer);
  }, [visible, laidOut, reducedMotion]);

  if (!visible && (reducedMotion || !laidOut)) return null;
  return (
    <GlassView
      {...props}
      {...(!visible && lastAppearance.current)}
      pointerEvents={visible ? props.pointerEvents : 'none'}
      accessibilityElementsHidden={
        !visible || props.accessibilityElementsHidden
      }
      onLayout={(event) => {
        if (visible) setLaidOut(true);
        onLayout?.(event);
      }}
      glassEffectStyle={{
        style:
          visible && (laidOut || reducedMotion) ? glassEffectStyle : 'none',
        animate: !reducedMotion,
        animationDuration: MATERIALIZE_MS / 1000,
      }}
    >
      {visible && children}
    </GlassView>
  );
}

export default function GlassSurface({
  variant = 'panel',
  interactive = false,
  overMedia = false,
  colorScheme = 'auto',
  visible,
  tintColor,
  radius,
  style,
  children,
  ...viewProps
}) {
  const { material, radii } = useTheme();
  const shape = {
    borderRadius: radius ?? (variant === 'panel' ? radii.lg : radii.full),
    overflow: 'hidden',
  };
  if (material === 'liquid') {
    const clear = variant === 'control' && overMedia;
    const Surface = visible === undefined ? GlassView : MaterializingGlass;
    return (
      <Surface
        {...viewProps}
        {...(visible === undefined ? {} : { visible })}
        style={[style, shape]}
        glassEffectStyle={clear ? 'clear' : 'regular'}
        colorScheme={colorScheme}
        isInteractive={interactive}
        tintColor={translucentTint(tintColor)}
      >
        {clear && <View pointerEvents="none" style={styles.mediaDimming} />}
        {children}
      </Surface>
    );
  }
  if (visible === false) return null;
  const frosted = material === 'frosted';
  return (
    <View
      {...viewProps}
      style={[style, frosted ? styles.frosted : styles.solid, shape]}
    >
      {frosted && (
        <>
          <BlurView
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
            intensity={80}
            tint={
              variant === 'panel'
                ? 'systemMaterialDark'
                : 'systemChromeMaterialDark'
            }
          />
          <View pointerEvents="none" style={styles.backing} />
        </>
      )}
      {tintColor && (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: tintColor, opacity: 0.18 },
          ]}
        />
      )}
      {frosted && (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, shape, styles.shine]}
        />
      )}
      {children}
    </View>
  );
}

export function GlassGroup({ spacing, style, children }) {
  const { material } = useTheme();
  return material === 'liquid' ? (
    <GlassContainer spacing={spacing} style={style}>
      {children}
    </GlassContainer>
  ) : (
    <View style={style}>{children}</View>
  );
}

const styles = StyleSheet.create({
  mediaDimming: {
    ...StyleSheet.absoluteFill,
    // Keep the rim clear and dim only the footprint of the 20–26 pt glyph.
    backgroundImage: `radial-gradient(circle closest-side, ${palette.scrim} 62%, transparent 100%)`,
  },
  frosted: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.glassBorder,
  },
  backing: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(18,18,20,0.55)',
  },
  shine: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: palette.glassShine,
  },
  solid: {
    backgroundColor: palette.surfaceRaised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.hairline,
  },
});
