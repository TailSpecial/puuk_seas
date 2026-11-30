import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

export const REVERB_VISUAL_HEIGHT = 132;
const WIDTH = 280;
const FLOOR_Y = 94;
const CAMERA_DISTANCE = 190;
const TILT = Math.PI / 7;
const PITCH_SIN = Math.sin(TILT);
const PITCH_COS = Math.cos(TILT);
const TAU = 2 * Math.PI;
const SIDES = 14;
const LEVELS = [0, 0.25, 0.5, 0.75, 1];
const REFLECTIONS = [0.55, 0.8, 1];

function project(x, y, z) {
  const depth = y * PITCH_SIN + z * PITCH_COS;
  const scale = CAMERA_DISTANCE / (CAMERA_DISTANCE - depth);
  return {
    x: WIDTH / 2 + x * scale,
    y: FLOOR_Y - (y * PITCH_COS - z * PITCH_SIN) * scale,
    depth,
  };
}

function ring(radius, y, angle, count) {
  return Array.from({ length: count }, (_, index) => {
    const theta = angle + (index / count) * TAU;
    return project(radius * Math.cos(theta), y, radius * Math.sin(theta));
  });
}

function path(points) {
  return points
    .map(
      ({ x, y }, index) =>
        `${index === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`,
    )
    .join('');
}

function chamber(spread) {
  const angle = -0.3 + 1.25 * spread;
  const rings = LEVELS.map((level) =>
    ring(
      9 + spread * (13 + 30 * level ** 1.4),
      level * (12 + 47 * spread),
      angle,
      SIDES,
    ),
  );
  const panels = rings[0]
    .map((base, side) => {
      const next = (side + 1) % SIDES;
      return {
        side,
        depth: (base.depth + rings[0][next].depth) / 2,
        outline:
          path([
            ...rings.map((vertices) => vertices[side]),
            ...rings.map((vertices) => vertices[next]).reverse(),
          ]) + 'Z',
      };
    })
    .sort((a, b) => a.depth - b.depth);

  return {
    panels,
    grid: rings
      .slice(1, -1)
      .map((vertices) => path(vertices) + 'Z')
      .join(''),
    rim: path(rings.at(-1)) + 'Z',
  };
}

const ReverbVisualizer = React.memo(function ReverbVisualizer({ mix }) {
  const spread = Math.sqrt(mix / 100);
  const geometry = spread > 0 ? chamber(spread) : null;

  return (
    <View
      style={styles.stage}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="reverb-visualizer"
    >
      <Svg
        width="100%"
        height={REVERB_VISUAL_HEIGHT}
        viewBox={`0 0 ${WIDTH} ${REVERB_VISUAL_HEIGHT}`}
      >
        <Defs>
          <RadialGradient
            id="reverb-room-light"
            cx="50%"
            cy="71%"
            rx="48%"
            ry="70%"
          >
            <Stop offset="0" stopColor="#6550ba" stopOpacity={spread * 0.45} />
            <Stop offset="1" stopColor="#6550ba" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect
          width={WIDTH}
          height={REVERB_VISUAL_HEIGHT}
          fill="url(#reverb-room-light)"
        />
        {geometry &&
          REFLECTIONS.map((radius) => (
            <Path
              key={radius}
              d={path(ring(radius * (17 + 41 * spread), 0, 0, 40)) + 'Z'}
              fill="none"
              stroke="#9c86f8"
              strokeWidth={1}
              strokeOpacity={spread * (0.7 - radius * 0.46)}
            />
          ))}
        <Circle
          cx={WIDTH / 2}
          cy={FLOOR_Y}
          r={5 + 4 * spread}
          fill="#a992ff"
          opacity={0.13 + spread * 0.16}
        />
        <Circle cx={WIDTH / 2} cy={FLOOR_Y} r={2.6} fill="#f3edff" />
        {geometry && (
          <>
            {geometry.panels.map(({ side, depth, outline }) => {
              const light = Math.max(0, depth / 22);
              return (
                <Path
                  key={side}
                  d={outline}
                  fill="#906ff1"
                  fillOpacity={spread * (0.04 + light * 0.18)}
                  stroke="#c9b8ff"
                  strokeOpacity={spread * (0.27 + light * 0.42)}
                  strokeWidth={0.75}
                />
              );
            })}
            <Path
              d={geometry.grid}
              fill="none"
              stroke="#bfa7ff"
              strokeWidth={0.7}
              strokeOpacity={spread * 0.46}
            />
            <Path
              testID="reverb-chamber-rim"
              d={geometry.rim}
              fill="none"
              stroke="#e4d9ff"
              strokeWidth={1.3}
              strokeOpacity={spread}
            />
          </>
        )}
      </Svg>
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
    borderColor: '#3c364a',
    backgroundColor: '#191720',
    overflow: 'hidden',
  },
});
