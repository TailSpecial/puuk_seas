import React from 'react';
import { StyleSheet, View } from 'react-native';
import { GlassView, GlassContainer } from 'expo-glass-effect';
import { BlurView } from 'expo-blur';
import { useTheme } from './ThemeProvider';
import { palette } from './tokens';

export default function GlassSurface({
  variant = 'panel',
  interactive = false,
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
    return (
      <GlassView
        {...viewProps}
        style={[style, shape]}
        glassEffectStyle="regular"
        colorScheme="dark"
        isInteractive={interactive}
        tintColor={tintColor}
      >
        {children}
      </GlassView>
    );
  }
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
