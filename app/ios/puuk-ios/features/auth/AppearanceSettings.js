import React, { useContext, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ACCENT_PRESETS,
  deriveAccent,
  GlassSurface,
  useTheme,
  useThemedStyles,
} from '../../shared/theme';
import ReducedTransparencyContext from '../../shared/theme/ReducedTransparencyContext';
import { t, updateSetting } from '../../shared/storage/settings';
import AccentPalette from './AccentPalette';

const materials = [
  ['liquid', 'materialLiquid'],
  ['frosted', 'materialFrosted'],
  ['solid', 'materialSolid'],
];
// Keep the sample artwork fixed so the cover tint and interface accent can be compared.
const artwork = ['iris', 'rose', 'amber'].map(
  (id) => ACCENT_PRESETS.find((preset) => preset.id === id).hex,
);

export default function AppearanceSettings({ lang, onDrag }) {
  const { colors, preferences, liquidGlassAvailable } = useTheme();
  const reduced = useContext(ReducedTransparencyContext);
  const styles = useThemedStyles(createStyles);
  const { width, fontScale } = useWindowDimensions();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [draft, setDraft] = useState(null);
  const custom = !ACCENT_PRESETS.some(({ hex }) => hex === colors.accent);
  const preview = draft ? deriveAccent(draft) : colors;
  const closePalette = () => {
    setPaletteOpen(false);
    setDraft(null);
    onDrag?.(false);
  };
  const saveAccent = (value) => {
    closePalette();
    return updateSetting('accentColor', value);
  };

  return (
    <>
      <Text accessibilityRole="header" style={styles.heading}>
        {t('appearance', lang)}
      </Text>
      <View style={styles.card}>
        <Text style={styles.label}>{t('accentColor', lang)}</Text>
        <View style={styles.swatches}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.presetScroll}
            contentContainerStyle={styles.presetRow}
          >
            {ACCENT_PRESETS.map(({ id, hex, labelKey }) => {
              const selected = colors.accent === hex;
              return (
                <TouchableOpacity
                  key={id}
                  accessibilityRole="radio"
                  accessibilityLabel={t(labelKey, lang)}
                  accessibilityState={{ selected }}
                  style={styles.swatchTarget}
                  onPress={() => saveAccent(hex)}
                >
                  <View
                    style={[
                      styles.dot,
                      { backgroundColor: hex },
                      selected && styles.selectedDot,
                    ]}
                  >
                    {selected && (
                      <Ionicons
                        name="checkmark"
                        size={18}
                        color={colors.onAccent}
                      />
                    )}
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          <TouchableOpacity
            accessibilityRole="radio"
            accessibilityLabel={t('customColor', lang)}
            accessibilityState={{ selected: custom, expanded: paletteOpen }}
            style={styles.swatchTarget}
            onPress={() =>
              paletteOpen ? closePalette() : setPaletteOpen(true)
            }
          >
            <View
              style={[
                styles.dot,
                styles.customDot,
                custom && { backgroundColor: colors.accent },
                custom && styles.selectedDot,
              ]}
            >
              <Ionicons
                name={custom ? 'checkmark' : 'color-palette-outline'}
                size={18}
                color={custom ? colors.onAccent : colors.textPrimary}
              />
            </View>
          </TouchableOpacity>
        </View>
        {paletteOpen && (
          <AccentPalette
            accent={colors.accent}
            lang={lang}
            onDrag={onDrag}
            onPreview={setDraft}
            onCancel={closePalette}
            onSave={saveAccent}
          />
        )}

        <View style={styles.divider} />
        <Text style={styles.label}>{t('glassMaterial', lang)}</Text>
        <View
          style={[
            styles.segments,
            (fontScale > 1.35 || width < 330) && styles.stacked,
          ]}
        >
          {materials.map(([id, labelKey]) => {
            const selected = preferences.glassMaterial === id;
            return (
              <TouchableOpacity
                key={id}
                accessibilityRole="radio"
                accessibilityLabel={t(labelKey, lang)}
                accessibilityState={{ selected }}
                onPress={() => updateSetting('glassMaterial', id)}
                style={[styles.segment, selected && styles.selectedSegment]}
              >
                <Text
                  style={[
                    styles.segmentLabel,
                    selected && styles.selectedLabel,
                  ]}
                >
                  {t(labelKey, lang)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {!liquidGlassAvailable && (
          <Text style={styles.note}>
            {t(
              !reduced && preferences.glassMaterial === 'liquid'
                ? 'liquidUsesFrosted'
                : 'liquidRequiresIOS',
              lang,
            )}
          </Text>
        )}
        {reduced && (
          <Text style={styles.note}>{t('reducedUsesSolid', lang)}</Text>
        )}

        <View style={styles.divider} />
        <View style={styles.toggleRow}>
          <Text style={[styles.label, styles.flex]}>
            {t('miniPlayerCoverTint', lang)}
          </Text>
          <Switch
            hitSlop={8}
            accessibilityLabel={t('miniPlayerCoverTint', lang)}
            value={preferences.miniPlayerCoverTint}
            onValueChange={(value) =>
              updateSetting('miniPlayerCoverTint', value)
            }
            trackColor={{ true: colors.accent, false: colors.surfacePressed }}
          />
        </View>

        <GlassSurface
          variant="chrome"
          style={styles.preview}
          tintColor={preferences.miniPlayerCoverTint ? artwork[0] : undefined}
          accessible
          accessibilityLabel={t('miniPlayerPreview', lang)}
          accessibilityRole="image"
        >
          <LinearGradient
            colors={artwork}
            start={{ x: 0, y: 1 }}
            end={{ x: 1, y: 0 }}
            style={styles.art}
          >
            <Ionicons name="disc-outline" size={25} color={colors.background} />
          </LinearGradient>
          <View style={styles.flex}>
            <Text style={styles.previewTitle} maxFontSizeMultiplier={1.3}>
              {t('miniPlayer', lang)}
            </Text>
            <View style={styles.progress}>
              <View
                style={[
                  styles.progressFill,
                  { backgroundColor: preview.accent },
                ]}
              />
            </View>
          </View>
          <View style={[styles.play, { backgroundColor: preview.accent }]}>
            <Ionicons name="play" size={16} color={preview.onAccent} />
          </View>
        </GlassSurface>
      </View>
    </>
  );
}

function createStyles({ colors, radii, spacing, typography }) {
  return StyleSheet.create({
    heading: {
      ...typography.headline,
      color: colors.textPrimary,
      marginLeft: spacing.xxs,
      marginBottom: spacing.xs,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radii.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      padding: spacing.md,
      marginBottom: spacing.lg,
    },
    label: { ...typography.body, color: colors.textPrimary },
    swatches: {
      flexDirection: 'row',
      alignItems: 'center',
      marginHorizontal: -spacing.xs,
      marginTop: spacing.xxs,
    },
    presetScroll: { flexShrink: 1 },
    presetRow: { flexGrow: 1, justifyContent: 'space-between' },
    swatchTarget: {
      minWidth: 44,
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dot: {
      width: 30,
      height: 30,
      borderRadius: radii.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    selectedDot: { borderWidth: 2, borderColor: colors.textPrimary },
    customDot: {
      backgroundColor: colors.surfacePressed,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.glassShine,
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.hairline,
      marginVertical: spacing.sm,
    },
    segments: {
      flexDirection: 'row',
      padding: spacing.xxs,
      backgroundColor: colors.background,
      borderRadius: radii.sm,
      marginTop: spacing.xs,
    },
    stacked: { flexDirection: 'column' },
    segment: {
      flex: 1,
      minHeight: 44,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: spacing.xxs,
      borderRadius: radii.xs,
    },
    selectedSegment: {
      backgroundColor: colors.surfacePressed,
      borderColor: colors.glassBorder,
      borderWidth: StyleSheet.hairlineWidth,
    },
    segmentLabel: {
      ...typography.footnote,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    selectedLabel: { color: colors.textPrimary, fontWeight: '600' },
    note: {
      ...typography.footnote,
      color: colors.textSecondary,
      marginTop: spacing.xs,
    },
    toggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 44,
    },
    flex: { flex: 1 },
    preview: {
      padding: spacing.xs,
      paddingRight: spacing.sm,
      marginTop: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    art: {
      width: 40,
      height: 40,
      borderRadius: radii.artwork,
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewTitle: { ...typography.callout, color: colors.textPrimary },
    progress: {
      backgroundColor: colors.glassShine,
      height: 3,
      borderRadius: radii.full,
      marginTop: spacing.xxs,
      overflow: 'hidden',
    },
    progressFill: { height: '100%', width: '42%' },
    play: {
      width: 32,
      height: 32,
      borderRadius: radii.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
}
