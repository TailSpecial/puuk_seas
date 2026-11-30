import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, withTiming, runOnJS, Easing, cancelAnimation } from 'react-native-reanimated';
import { GestureDetector } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import { parseLyricsResult } from '../../../offline/lyrics/provider';
import { getTrackId } from '../../../shared/domain/trackAdapter';
import { TopBlurOverlay, BottomBlurOverlay } from '../BlurOverlays';
import ReactLyricsBody, { LYRIC_LINE_STYLE } from './ReactLyricsBody';
import SwiftLyricsBody, { hasSwiftLyrics } from './SwiftLyricsBody';

const createLyricsStyles = ({
  width,
  height,
  insets,
  isEffectivelyCompact,
}) => ({
  appleLyricsContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: width,
    height: height,
    backgroundColor: 'transparent',
  },
  lyricsMiniHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 30,
    height: 40,
  },
  lyricsMiniArtSpacer: {
    width: 44,
    height: 44,
    marginRight: 16,
  },
  lyricsMiniTextContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  lyricsMiniTitle: {
    color: '#fff',
    fontSize: 15,
    fontWeight: 'bold',
    letterSpacing: -0.25,
  },
  lyricsMiniArtist: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 12,
    letterSpacing: -0.125,
  },
  syncedLyricsWrapper: {
    flex: 1,
    width: width,
    height: height,
    overflow: 'hidden',
  },
  syncedLyricsList: {
    width: width,
    paddingTop: (insets?.top || 47) + 115,
    paddingBottom: isEffectivelyCompact
      ? (insets?.bottom || 34) + 160
      : (insets?.bottom || 34) + 235,
    paddingHorizontal: 30,
  },
  lyricsScrollView: {
    width: width,
    height: height,
  },
  lyricLine: LYRIC_LINE_STYLE,
  noLyricsText: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 18,
    textAlign: 'center',
    marginTop: 100,
  },
  lyricsHeartBtn: {
    padding: 6,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  plainLyricsWrapper: {
    paddingVertical: 10,
    paddingBottom: 40,
  },
  plainSectionTitle: {
    color: '#FFDAB9',
    fontSize: 14,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1.2,
    marginTop: 22,
    marginBottom: 8,
  },
  plainLyricText: {
    color: '#ffffff',
    fontSize: 21,
    fontWeight: '600',
    lineHeight: 34,
    letterSpacing: -0.3,
    marginVertical: 4,
    textAlign: 'left',
  },
  plainStanzaSpacer: {
    height: 18,
  },
});

const AppleLyricsView = ({
  lyricsResult,
  player,
  sourceAttemptId,
  isLyricsView,
  isLyricsMounted,
  currentTrack,
  currentTime: fallbackTime,
  isPlayerVisible,
  isQueueVisible,
  seekTo,
  onToggleLike,
  trackIsLiked,
  displayTitle,
  displayArtist,
  insets,
  width,
  height,
  contentAnimatedStyle,
  lyricsTransition,
  lyricsRotation,
  lyricsViewAnimatedStyle,
  lyricsMiniHeaderAnimatedStyle,
  lyricsMiniTextAnimatedStyle,
  lyricsMiniHeartAnimatedStyle,
  lyricsContentAnimatedStyle,
  setIsLyricsView,
  setIsLyricsMounted,
  lyricsHeaderSwipeGesture,
  onExitCompactMode,
  onLyricsCompactChange,
  onRegisterResetTimer,
  isControlsInteractionActive = false,
}) => {
  const trackId = getTrackId(currentTrack);
  const parsed = useMemo(() => parseLyricsResult(lyricsResult, trackId), [lyricsResult, trackId]);
  const isLyricsMountedRef = useRef(false);
  isLyricsMountedRef.current = isLyricsMounted;

  const [isLyricsCompact, setIsLyricsCompact] = useState(false);
  const isLyricsCompactRef = useRef(false);
  isLyricsCompactRef.current = isLyricsCompact;
  const isEffectivelyCompact = isLyricsView && isLyricsCompact;
  const inactivityTimerRef = useRef(null);
  const controlsInteractionRef = useRef(isControlsInteractionActive);
  controlsInteractionRef.current = isControlsInteractionActive;

  useEffect(() => {
    if (onLyricsCompactChange) {
      onLyricsCompactChange(isLyricsCompact);
    }
  }, [isLyricsCompact, onLyricsCompactChange]);

  useEffect(() => {
    if (isLyricsView) {
      setIsLyricsMounted(true);
      isLyricsMountedRef.current = true;
      cancelAnimation(lyricsTransition);
      cancelAnimation(lyricsRotation);
      lyricsTransition.value = withTiming(1, {
        duration: 750,
        easing: Easing.bezier(0.16, 1, 0.3, 1),
      });
      lyricsRotation.value = withTiming(360, {
        duration: 850,
        easing: Easing.out(Easing.back(1)),
      });
    } else {
      cancelAnimation(lyricsTransition);
      cancelAnimation(lyricsRotation);
      if (!isPlayerVisible) {
        lyricsTransition.value = 0;
        lyricsRotation.value = 0;
        setIsLyricsMounted(false);
        isLyricsMountedRef.current = false;
        return;
      }
      if (isLyricsMountedRef.current) {
        lyricsTransition.value = withTiming(
          0,
          {
            duration: 500,
            easing: Easing.bezier(0.16, 1, 0.3, 1),
          },
          (finished) => {
            if (finished) {
              runOnJS(setIsLyricsMounted)(false);
            }
          },
        );
        lyricsRotation.value = withTiming(0, {
          duration: 500,
          easing: Easing.out(Easing.cubic),
        });
      } else {
        lyricsTransition.value = 0;
        lyricsRotation.value = 0;
        setIsLyricsMounted(false);
        isLyricsMountedRef.current = false;
      }
    }
  }, [
    isLyricsView,
    isPlayerVisible,
    lyricsTransition,
    lyricsRotation,
    setIsLyricsMounted,
  ]);

  const resetInactivityTimer = useCallback(() => {
    if (inactivityTimerRef.current) clearTimeout(inactivityTimerRef.current);
    if (isLyricsView && !isLyricsCompactRef.current && !controlsInteractionRef.current) {
      inactivityTimerRef.current = setTimeout(() => {
        isLyricsCompactRef.current = true;
        setIsLyricsCompact(true);
      }, 3000);
    }
  }, [isLyricsView]);

  useEffect(() => {
    resetInactivityTimer();
  }, [isControlsInteractionActive, resetInactivityTimer]);

  useEffect(() => {
    if (isLyricsView) {
      isLyricsCompactRef.current = false;
      setIsLyricsCompact(false);
      resetInactivityTimer();
    } else {
      isLyricsCompactRef.current = false;
      setIsLyricsCompact(false);
      if (inactivityTimerRef.current) {
        clearTimeout(inactivityTimerRef.current);
      }
    }
  }, [trackId, isLyricsView, resetInactivityTimer]);

  const exitCompactMode = useCallback(() => {
    isLyricsCompactRef.current = false;
    setIsLyricsCompact(false);
    resetInactivityTimer();
  }, [resetInactivityTimer]);

  const onExitCompactModeRef = useRef(onExitCompactMode);
  onExitCompactModeRef.current = onExitCompactMode;
  useEffect(() => {
    if (onExitCompactModeRef.current) {
      onExitCompactModeRef.current(exitCompactMode);
    }
  }, [exitCompactMode]);

  const onRegisterResetTimerRef = useRef(onRegisterResetTimer);
  onRegisterResetTimerRef.current = onRegisterResetTimer;
  useEffect(() => {
    if (onRegisterResetTimerRef.current) {
      onRegisterResetTimerRef.current(resetInactivityTimer);
    }
  }, [resetInactivityTimer]);

  useEffect(() => () => clearTimeout(inactivityTimerRef.current), []);
  const internalLyricsOverlaysStyle = useAnimatedStyle(() => {
    if (!lyricsTransition) return { opacity: 1 };
    const val =
      typeof lyricsTransition.value === 'number' ? lyricsTransition.value : 1;
    const clamped = Math.max(0.2, Math.min(0.85, val));
    const opacity = (clamped - 0.2) / 0.65;
    return { opacity };
  });

  const styles = useMemo(
    () =>
      createLyricsStyles({
        width,
        height,
        insets,
        isEffectivelyCompact,
      }),
    [width, height, insets?.top, insets?.bottom, isEffectivelyCompact],
  );
  const renderedHeader = useMemo(() => (
    <GestureDetector gesture={lyricsHeaderSwipeGesture}>
      <Animated.View style={[styles.lyricsMiniHeader, lyricsMiniHeaderAnimatedStyle, {
        zIndex: 20, position: 'absolute', top: 0, left: 0, right: 0,
        paddingTop: (insets?.top || 47) + 10, height: (insets?.top || 47) + 64,
        backgroundColor: 'transparent', paddingHorizontal: 30,
      }]}>
        <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}
          onPress={() => setIsLyricsView(false)} activeOpacity={0.8}>
          <View style={styles.lyricsMiniArtSpacer} />
          <Animated.View style={[styles.lyricsMiniTextContainer, lyricsMiniTextAnimatedStyle]}>
            <Text style={styles.lyricsMiniTitle} numberOfLines={1}>{displayTitle}</Text>
            <Text style={styles.lyricsMiniArtist} numberOfLines={1}>{displayArtist}</Text>
          </Animated.View>
        </TouchableOpacity>
        <Animated.View style={lyricsMiniHeartAnimatedStyle}>
          <TouchableOpacity onPress={() => onToggleLike && onToggleLike()}
            hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }} style={styles.lyricsHeartBtn}>
            <Ionicons name={trackIsLiked ? 'heart' : 'heart-outline'} size={24}
              color={trackIsLiked ? '#ff2d55' : '#e5e5ea'} />
          </TouchableOpacity>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  ), [lyricsHeaderSwipeGesture, styles, lyricsMiniHeaderAnimatedStyle,
    lyricsMiniTextAnimatedStyle, lyricsMiniHeartAnimatedStyle, insets?.top,
    setIsLyricsView, displayTitle, displayArtist, onToggleLike, trackIsLiked]);

  return (
    <>
      {(isPlayerVisible || isLyricsView || isLyricsMounted) && (
        <Animated.View
          style={[
            styles.appleLyricsContainer,
            contentAnimatedStyle,
            lyricsViewAnimatedStyle,
            {
              position: 'absolute',
              top: 0,
              left: 0,
              width: width,
              height: height,
              zIndex: 5,
            },
          ]}
          pointerEvents={
            !isPlayerVisible || isQueueVisible || !isLyricsView
              ? 'none'
              : 'auto'
          }
        >
          {/* Header changes with track/actions, never with audio position. */}
          {renderedHeader}

          {/* Body */}
          <Animated.View
            style={[
              { flex: 1, width: '100%', overflow: 'hidden' },
              lyricsContentAnimatedStyle,
            ]}
          >
            {hasSwiftLyrics ? (
              <SwiftLyricsBody
                key={trackId} parsed={parsed} loading={lyricsResult?.state === 'loading'}
                player={player} sourceAttemptId={sourceAttemptId} fallbackTime={fallbackTime}
                visible={isPlayerVisible && isLyricsView && !isQueueVisible}
                compact={isEffectivelyCompact} insets={insets} seekTo={seekTo}
                onDragStart={() => clearTimeout(inactivityTimerRef.current)}
                onInteractionEnd={resetInactivityTimer}
              />
            ) : (
              <ReactLyricsBody parsed={parsed} lyricsResult={lyricsResult} trackId={trackId}
                player={player} sourceAttemptId={sourceAttemptId} fallbackTime={fallbackTime}
                isLyricsView={isLyricsView} isLyricsMounted={isLyricsMounted}
                isPlayerVisible={isPlayerVisible} isQueueVisible={isQueueVisible} seekTo={seekTo}
                insets={insets} width={width} height={height} styles={styles}
                isEffectivelyCompact={isEffectivelyCompact} inactivityTimerRef={inactivityTimerRef}
                isLyricsCompactRef={isLyricsCompactRef} resetInactivityTimer={resetInactivityTimer} />
            )}
          </Animated.View>

          {/* Top and Bottom Blur Vignettes */}
          <Animated.View
            style={[StyleSheet.absoluteFill, internalLyricsOverlaysStyle]}
            pointerEvents="none"
          >
            <TopBlurOverlay insets={insets} />
            <BottomBlurOverlay insets={insets} />
          </Animated.View>
        </Animated.View>
      )}
    </>
  );
};

export default React.memo(AppleLyricsView);
