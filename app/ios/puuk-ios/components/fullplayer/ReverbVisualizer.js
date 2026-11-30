import React from 'react';
import { StyleSheet, View } from 'react-native';

export const REVERB_VISUAL_HEIGHT = 108;
const CENTER_X = 100;
const SOURCE_Y = 76;
const TILT = 0.29;
const RING_HEIGHTS = [0, 0.25, 0.5, 0.75, 1];
const RIB_ANGLES = [0, 30, 55, 90, 125, 150, 180];
const ECHO_RINGS = [0, 1, 2];

function ringStyle(y, radius, tilt) {
  return {
    left: CENTER_X - radius,
    top: y - radius,
    width: radius * 2,
    height: radius * 2,
    borderRadius: radius,
    transform: [{ scaleY: tilt }],
  };
}

function ribStyle(angle, bottomRadius, topRadius, height) {
  const x = Math.cos(angle);
  const y = Math.sin(angle) * TILT;
  const bottomX = CENTER_X + bottomRadius * x;
  const bottomY = SOURCE_Y + bottomRadius * y;
  const dx = (topRadius - bottomRadius) * x;
  const dy = (topRadius - bottomRadius) * y - height;
  const width = Math.hypot(dx, dy);
  return {
    width,
    left: bottomX + dx / 2 - width / 2,
    top: bottomY + dy / 2,
    transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
  };
}

const ReverbVisualizer = React.memo(function ReverbVisualizer({ mix }) {
  const amount = mix / 100;
  const spread = Math.sqrt(amount);
  const baseRadius = 8 + 16 * spread;
  const topRadius = 14 + 47 * spread;
  const height = 12 + 36 * spread;

  return (
    <View
      style={styles.stage}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="reverb-visualizer"
    >
      <View style={styles.drawing}>
        {ECHO_RINGS.map((index) => {
          const radius = 14 + (36 + 19 * index) * spread;
          const strength = Math.max(0, spread - index * 0.22);
          return (
            <View
              key={index}
              style={[
                styles.echo,
                ringStyle(SOURCE_Y, radius, 0.23),
                { opacity: strength * 0.46 },
              ]}
            />
          );
        })}
        {RIB_ANGLES.map((degrees) => (
          <View
            key={degrees}
            style={[
              styles.rib,
              ribStyle(
                (degrees * Math.PI) / 180,
                baseRadius,
                topRadius,
                height,
              ),
              { opacity: spread * 0.48 },
            ]}
          />
        ))}
        {RING_HEIGHTS.map((position) => {
          const radius = baseRadius + (topRadius - baseRadius) * position;
          return (
            <View
              key={position}
              style={[
                styles.ring,
                ringStyle(SOURCE_Y - height * position, radius, TILT),
                { opacity: spread * (0.45 + position * 0.55) },
              ]}
            />
          );
        })}
        <View style={[styles.source, { opacity: 0.58 + amount * 0.42 }]} />
      </View>
    </View>
  );
});

export default ReverbVisualizer;

const styles = StyleSheet.create({
  stage: {
    height: REVERB_VISUAL_HEIGHT,
    marginHorizontal: 8,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#41404b',
    backgroundColor: '#1b1a22',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  drawing: { width: CENTER_X * 2, height: REVERB_VISUAL_HEIGHT },
  echo: { position: 'absolute', borderWidth: 2, borderColor: '#a28cfa' },
  ring: { position: 'absolute', borderWidth: 2, borderColor: '#d4c6ff' },
  rib: { position: 'absolute', height: 1, backgroundColor: '#b4a1ff' },
  source: {
    position: 'absolute',
    left: CENTER_X - 3,
    top: SOURCE_Y - 3,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#eee8ff',
    shadowColor: '#b4a1ff',
    shadowOpacity: 0.85,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 0 },
  },
});
