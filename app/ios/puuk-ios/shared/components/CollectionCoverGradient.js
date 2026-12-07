import React from 'react';
import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import convert from 'color-convert';

function coverGradient(color) {
  if (typeof color !== 'string' || !/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(color))
    return ['#202024', '#101012', '#000'];
  const [hue, saturation, light] = convert.hex.hsl(color);
  return [
    '#' + convert.hsl.hex(hue, saturation * 0.62, 18 + light * 0.13),
    '#' + convert.hsl.hex(hue, saturation * 0.48, 10),
    '#000',
  ];
}

export default function CollectionCoverGradient({ color, testID }) {
  return (
    <LinearGradient
      testID={testID}
      pointerEvents="none"
      colors={coverGradient(color)}
      locations={[0, 0.58, 1]}
      style={styles.gradient}
    />
  );
}

const styles = StyleSheet.create({
  gradient: { position: 'absolute', top: 0, left: 0, right: 0, height: 410 },
});
