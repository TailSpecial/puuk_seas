import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { LinearGradient } from 'expo-linear-gradient';
import convert from 'color-convert';
import { useTheme, useThemedStyles } from '../../shared/theme';
import { t } from '../../shared/storage/settings';

const spectrum = ['#F00', '#FF0', '#0F0', '#0FF', '#00F', '#F0F', '#F00'];
const clamp = (value, max) => Math.max(0, Math.min(max, value));

export default function AccentPalette({
  accent,
  lang,
  onSave,
  onCancel,
  onDrag,
  onPreview,
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [[hue, saturation, brightness], setColor] = useState(() =>
    convert.hex.hsv.raw(accent),
  );
  const [size, setSize] = useState({ width: 0, height: 0 });
  const hex = '#' + convert.hsv.hex(hue % 360, saturation, brightness);
  useEffect(() => onPreview?.(hex), [hex, onPreview]);
  const touchColor = ({ nativeEvent: { locationX, locationY } }) => {
    if (!size.width || !size.height) return;
    setColor([
      clamp(locationX / size.width, 1) * 360,
      (1 - clamp(locationY / size.height, 1)) * 100,
      brightness,
    ]);
  };

  return (
    <View style={styles.palette}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t('hueSaturation', lang)}
        accessibilityValue={{
          text: `${Math.round(hue)}°, ${Math.round(saturation)}%`,
        }}
        accessibilityActions={[
          { name: 'increment', label: t('nextHue', lang) },
          {
            name: 'decrement',
            label: t('previousHue', lang),
          },
          {
            name: 'saturate',
            label: t('increaseSaturation', lang),
          },
          {
            name: 'desaturate',
            label: t('decreaseSaturation', lang),
          },
        ]}
        onAccessibilityAction={({ nativeEvent: { actionName } }) => {
          if (actionName === 'increment')
            setColor([(hue + 5) % 360, saturation, brightness]);
          if (actionName === 'decrement')
            setColor([(hue + 355) % 360, saturation, brightness]);
          if (actionName === 'saturate')
            setColor([hue, clamp(saturation + 5, 100), brightness]);
          if (actionName === 'desaturate')
            setColor([hue, clamp(saturation - 5, 100), brightness]);
        }}
        style={styles.field}
        onLayout={({ nativeEvent: { layout } }) => setSize(layout)}
        onStartShouldSetResponder={() => true}
        onResponderGrant={(event) => {
          onDrag?.(true);
          touchColor(event);
        }}
        onResponderMove={touchColor}
        onResponderTerminationRequest={() => false}
        onResponderRelease={() => onDrag?.(false)}
        onResponderTerminate={() => onDrag?.(false)}
      >
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <LinearGradient
            colors={spectrum}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
          <LinearGradient
            colors={['rgba(255,255,255,0)', '#FFF']}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: colors.background,
                opacity: 1 - brightness / 100,
              },
            ]}
          />
          <View
            style={[
              styles.cursor,
              {
                left: clamp(
                  (size.width * hue) / 360 - 10,
                  Math.max(0, size.width - 20),
                ),
                top: clamp(
                  size.height * (1 - saturation / 100) - 10,
                  Math.max(0, size.height - 20),
                ),
                backgroundColor: hex,
              },
            ]}
          />
        </View>
      </View>
      <View style={styles.row}>
        <Text style={styles.label}>{t('brightness', lang)}</Text>
        <Slider
          style={styles.slider}
          minimumValue={0}
          maximumValue={100}
          value={brightness}
          accessibilityLabel={t('brightness', lang)}
          accessibilityValue={{ text: `${Math.round(brightness)}%` }}
          minimumTrackTintColor={
            '#' + convert.hsv.hex(hue % 360, saturation, 100)
          }
          tapToSeek
          onValueChange={(value) => setColor([hue, saturation, value])}
        />
      </View>
      <View style={styles.row}>
        <View style={[styles.preview, { backgroundColor: hex }]} />
        <View style={styles.actions}>
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.action}
            onPress={onCancel}
          >
            <Text style={styles.label}>{t('cancel', lang)}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.action}
            onPress={() => onSave(hex)}
          >
            <Text style={styles.save}>{t('done', lang)}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

function createStyles({ colors, radii, spacing, typography }) {
  return StyleSheet.create({
    palette: { paddingVertical: spacing.xs, gap: spacing.xxs },
    field: { height: 144, overflow: 'hidden', borderRadius: radii.sm },
    cursor: {
      position: 'absolute',
      width: 20,
      height: 20,
      borderRadius: radii.full,
      borderWidth: 3,
      borderColor: colors.textPrimary,
      shadowColor: colors.background,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.8,
      shadowRadius: 2,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    label: { ...typography.callout, color: colors.textSecondary },
    slider: { height: 44, flex: 1 },
    preview: {
      width: 30,
      height: 30,
      borderRadius: radii.full,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.textSecondary,
    },
    actions: { flexDirection: 'row', gap: spacing.xs },
    action: {
      minHeight: 44,
      minWidth: 44,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.xs,
    },
    save: { ...typography.headline, color: colors.textPrimary },
  });
}
