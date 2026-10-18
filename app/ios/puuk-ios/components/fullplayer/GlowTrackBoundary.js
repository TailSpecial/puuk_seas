import React, { useState, useEffect, useMemo, useRef } from 'react';
import { View, StyleSheet, Dimensions, AppState } from 'react-native';
import Svg, { Path, Rect, G, Defs, LinearGradient, Stop, Filter, FeGaussianBlur } from 'react-native-svg';

import {
  CORNER_RADIUS,
  SVG_HEIGHT,
  SVG_PAD_TOP,
  getBoundaryTotalLength,
  getBoundaryPathD,
} from '../../utils/boundaryGeometry';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const GlowTrackBoundary = React.memo(function GlowTrackBoundary({
  currentTime = 0,
  duration = 0,
  isPlaying = false,
  accentColor = '#FFCC00',
  width = SCREEN_WIDTH,
}) {
  const [isAppActive, setIsAppActive] = useState(() => AppState.currentState === 'active');

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      setIsAppActive(nextState === 'active');
    });
    return () => sub.remove();
  }, []);

  // Плавный расчет прогресса напрямую из currentTime без тяжелого 60fps JS-цикла
  const displayProgress = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;
  const yBottom = CORNER_RADIUS + SVG_PAD_TOP;

  const totalLength = useMemo(() => {
    return getBoundaryTotalLength(width, CORNER_RADIUS);
  }, [width]);

  const pathD = useMemo(() => {
    return getBoundaryPathD(width, CORNER_RADIUS, SVG_PAD_TOP);
  }, [width]);

  const dashOffset = totalLength * (1 - displayProgress);

  if (!isPlaying && displayProgress <= 0) return null;

  return (
    <View style={styles.container} pointerEvents="none">
      <Svg
        width={width}
        height={SVG_HEIGHT}
        viewBox={`0 0 ${width} ${SVG_HEIGHT}`}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      >
        <Defs>
          {/* Сверхширокое высокое рассеянное свечение вверх */}
          <LinearGradient
            id="neonTallAmbientDiffuse"
            x1="0"
            y1={yBottom}
            x2="0"
            y2={0}
            gradientUnits="userSpaceOnUse"
          >
            <Stop offset="0%" stopColor={accentColor} stopOpacity={0.35} />
            <Stop offset="25%" stopColor={accentColor} stopOpacity={0.20} />
            <Stop offset="50%" stopColor={accentColor} stopOpacity={0.08} />
            <Stop offset="75%" stopColor={accentColor} stopOpacity={0.02} />
            <Stop offset="100%" stopColor={accentColor} stopOpacity={0.0} />
          </LinearGradient>

          {/* Широкий неоновый ореол средней дальности */}
          <LinearGradient
            id="neonMidHalo"
            x1="0"
            y1={yBottom}
            x2="0"
            y2={SVG_PAD_TOP}
            gradientUnits="userSpaceOnUse"
          >
            <Stop offset="0%" stopColor={accentColor} stopOpacity={0.65} />
            <Stop offset="35%" stopColor={accentColor} stopOpacity={0.40} />
            <Stop offset="70%" stopColor={accentColor} stopOpacity={0.15} />
            <Stop offset="100%" stopColor={accentColor} stopOpacity={0.0} />
          </LinearGradient>

          {/* Тело линии: мягкий переход цвета акцента без едкого белого пересвета */}
          <LinearGradient
            id="neonTubeBody"
            x1="0"
            y1={yBottom}
            x2="0"
            y2={SVG_PAD_TOP}
            gradientUnits="userSpaceOnUse"
          >
            <Stop offset="0%" stopColor="#ffffff" stopOpacity={0.65} />
            <Stop offset="30%" stopColor={accentColor} stopOpacity={0.85} />
            <Stop offset="100%" stopColor={accentColor} stopOpacity={0.70} />
          </LinearGradient>
        </Defs>

        {/* Базовая направляющая по скругленной границе */}
        <Path
          d={pathD}
          fill="none"
          stroke="rgba(255, 255, 255, 0.08)"
          strokeWidth={1}
        />

        {/* СЛОЙ 1: Высокое атмосферное рассеянное свечение */}
        {displayProgress > 0 ? (
          <Path
            d={pathD}
            fill="none"
            stroke="url(#neonTallAmbientDiffuse)"
            strokeWidth={16}
            strokeDasharray={`${totalLength} ${totalLength}`}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
          />
        ) : null}

        {/* СЛОЙ 2: Мягкий неоновый ореол средней дальности */}
        {displayProgress > 0 ? (
          <Path
            d={pathD}
            fill="none"
            stroke="url(#neonMidHalo)"
            strokeWidth={8}
            strokeDasharray={`${totalLength} ${totalLength}`}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
          />
        ) : null}

        {/* СЛОЙ 3: Тело линии — мягкое и приглушенное, без резкого белого пересвета */}
        {displayProgress > 0 ? (
          <Path
            d={pathD}
            fill="none"
            stroke="url(#neonTubeBody)"
            strokeWidth={2.4}
            strokeOpacity={0.75}
            strokeDasharray={`${totalLength} ${totalLength}`}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
          />
        ) : null}

        {/* СЛОЙ 4: Деликатный мягкий акцентный блик по центру */}
        {displayProgress > 0 ? (
          <Path
            d={pathD}
            fill="none"
            stroke="#ffffff"
            strokeWidth={0.8}
            strokeOpacity={0.4}
            strokeDasharray={`${totalLength} ${totalLength}`}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
          />
        ) : null}
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: SVG_HEIGHT,
    zIndex: 40,
  },
});

export default GlowTrackBoundary;
