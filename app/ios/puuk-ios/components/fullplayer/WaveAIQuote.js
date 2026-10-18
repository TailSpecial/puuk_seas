import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSequence,
  runOnJS,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

const AI_QUOTES = [
  'Мои алгоритмы танцуют. Выглядит это как куча бегущих цифр',
  'Ловлю твою волну. Следующий трек идеально впишется',
  'Музыкальный поток под твой персональный ритм',
  'Тонкая настройка рекомендаций в реальном времени',
  'На одной волне с тобой',
  'Ищу скрытые бриллианты в твоём любимом жанре',
];

const WaveAIQuote = () => {
  const [quoteIndex, setQuoteIndex] = useState(0);
  const opacity = useSharedValue(1);

  const cycleNextQuote = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}

    opacity.value = withSequence(
      withTiming(0, { duration: 250 }, (finished) => {
        if (finished) {
          runOnJS(setQuoteIndex)((prev) => (prev + 1) % AI_QUOTES.length);
        }
      }),
      withTiming(1, { duration: 350 })
    );
  };

  useEffect(() => {
    const timer = setInterval(() => {
      opacity.value = withSequence(
        withTiming(0, { duration: 300 }, (finished) => {
          if (finished) {
            runOnJS(setQuoteIndex)((prev) => (prev + 1) % AI_QUOTES.length);
          }
        }),
        withTiming(1, { duration: 400 })
      );
    }, 12000);

    return () => clearInterval(timer);
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={cycleNextQuote}
      style={styles.container}
    >
      {/* Glowing AI badge */}
      <View style={styles.badgeContainer}>
        <View style={styles.badgeHalo} />
        <View style={styles.badgeCore}>
          <Ionicons name="sparkles" size={14} color="#ffffff" style={styles.sparkleIcon} />
          <Text style={styles.badgeText}>AI</Text>
        </View>
      </View>

      {/* Quote text */}
      <Animated.View style={[styles.textContainer, animatedStyle]}>
        <Text style={styles.quoteText} numberOfLines={2}>
          {AI_QUOTES[quoteIndex]}
        </Text>
      </Animated.View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    marginVertical: 12,
  },
  badgeContainer: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  badgeHalo: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 19,
    transform: [{ scale: 1.15 }],
  },
  badgeCore: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  sparkleIcon: {
    marginRight: 2,
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: 0.5,
  },
  textContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  quoteText: {
    color: 'rgba(255, 255, 255, 0.92)',
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
    textAlign: 'center',
  },
});

export default React.memo(WaveAIQuote);
