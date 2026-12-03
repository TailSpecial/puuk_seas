import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from '../localization/useLanguage';

export default function TabContentPlaceholder({ covers = false, heroHeight = 0 }) {
  const translate = useTranslation();
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityState={{ busy: true }}
      accessibilityLabel={translate('loading')}
      pointerEvents="none"
    >
      {heroHeight > 0 && <View style={[styles.hero, { height: heroHeight }]} />}
      <View style={[styles.section, heroHeight > 0 && styles.homeSection]}>
        {covers && (
          <View style={styles.covers}>
            <View style={styles.cover} />
            <View style={styles.cover} />
          </View>
        )}
        <View style={styles.heading} />
        <View style={styles.row} />
        <View style={styles.row} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: '#171311', borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  homeSection: { paddingHorizontal: 20 },
  section: { paddingTop: 8, gap: 8 },
  covers: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  cover: { flex: 1, aspectRatio: 1, backgroundColor: '#1C1C1E', borderRadius: 12 },
  heading: { width: '38%', height: 15, backgroundColor: '#262628', borderRadius: 4 },
  row: { minHeight: 44, backgroundColor: '#1C1C1E', borderRadius: 10 },
});
