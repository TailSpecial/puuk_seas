import React, { useContext, useEffect, useMemo, useState } from 'react';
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
import Svg, { Path } from 'react-native-svg';
import {
  ACCENT_PRESETS,
  deriveAccent,
  GlassSurface,
  useTheme,
  useThemedStyles,
} from '../../shared/theme';
import ReducedTransparencyContext from '../../shared/theme/ReducedTransparencyContext';
import {
  addSettingsListener,
  getSettings,
  t,
  updateSetting,
} from '../../shared/storage/settings';
import {
  HOME_BACKGROUNDS,
  normalizeHomeBackground,
} from '../../shared/storage/homeBackgrounds';
import { deriveAmbientPalette, hexToRgba } from '../../shared/color/coverPalette';
import AccentPalette from './AccentPalette';
import AmbientDiagnosticsLine from './AmbientDiagnosticsLine';

const materials = [
  ['liquid', 'materialLiquid'],
  ['frosted', 'materialFrosted'],
  ['solid', 'materialSolid'],
];
const homeBackgrounds = [
  ['lava', 'homeBackgroundLava'],
  ['silk', 'homeBackgroundSilk'],
  ['waves', 'homeBackgroundWaves'],
];
// Keep the sample artwork fixed so the cover tint and interface accent can be compared.
const artwork = ['iris', 'rose', 'amber'].map(
  (id) => ACCENT_PRESETS.find((preset) => preset.id === id).hex,
);

// Static thumbnail of the waves shader: three swells and a glowing crest line.
function WavesPreview({ palette }) {
  return (
    <>
      <LinearGradient
        colors={[
          palette.baseTop,
          hexToRgba(palette.primary, 0.3),
          palette.baseTop,
        ]}
        locations={[0, 0.45, 0.9]}
        style={StyleSheet.absoluteFill}
      />
      <Svg width="100%" height="100%" viewBox="0 0 60 40" preserveAspectRatio="none">
        <Path d="M0 17 Q15 11 30 17 T60 17 V40 H0 Z" fill={palette.primary} fillOpacity={0.3} />
        <Path d="M0 21 Q15 27 30 21 T60 21 V40 H0 Z" fill={palette.adjacent} fillOpacity={0.34} />
        <Path d="M0 26 Q15 21 30 26 T60 26 V40 H0 Z" fill={palette.deep} />
        <Path d="M0 19 Q15 12 30 19 T60 19" fill="none" stroke={palette.highlight} strokeOpacity={0.35} strokeWidth={3.5} />
        <Path d="M0 19 Q15 12 30 19 T60 19" fill="none" stroke={palette.highlight} strokeWidth={1.2} />
      </Svg>
    </>
  );
}

function BackgroundPreviewSwatch({
  mode,
  palette,
  backgroundColor,
  accentColor,
  selected,
  styles,
}) {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={`home-background-preview-${mode}`}
      style={[
        styles.bgSwatch,
        { backgroundColor: palette.baseTop },
        selected && [styles.selectedBgSwatch, { borderColor: accentColor }],
      ]}
    >
      {mode === 'waves' ? (
        <WavesPreview palette={palette} />
      ) : mode === 'lava' ? (
        <>
          <LinearGradient
            colors={[palette.baseTop, palette.deep, backgroundColor]}
            locations={[0, 0.55, 1]}
            start={{ x: 0.15, y: 0 }}
            end={{ x: 0.9, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.lavaBlobPrimary}>
            <LinearGradient
              colors={[
                palette.highlight,
                hexToRgba(palette.primary, 0.85),
                hexToRgba(palette.deep, 0),
              ]}
              locations={[0, 0.52, 1]}
              start={{ x: 0.25, y: 0.2 }}
              end={{ x: 0.9, y: 0.9 }}
              style={StyleSheet.absoluteFill}
            />
          </View>
          <View style={styles.lavaBlobAdjacent}>
            <LinearGradient
              colors={[
                palette.adjacent,
                hexToRgba(palette.primary, 0.65),
                hexToRgba(palette.deep, 0),
              ]}
              locations={[0, 0.56, 1]}
              start={{ x: 0.2, y: 0.2 }}
              end={{ x: 0.9, y: 0.9 }}
              style={StyleSheet.absoluteFill}
            />
          </View>
        </>
      ) : (
        <LinearGradient
          colors={[
            palette.baseTop,
            palette.adjacent,
            palette.highlight,
            palette.primary,
            palette.deep,
          ]}
          locations={[0, 0.28, 0.52, 0.76, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      )}
    </View>
  );
}

export default function AppearanceSettings({ lang, onDrag }) {
  const { colors, preferences, liquidGlassAvailable, reduceMotion } = useTheme();
  const reduced = useContext(ReducedTransparencyContext);
  const styles = useThemedStyles(createStyles);
  const { width, fontScale } = useWindowDimensions();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [draft, setDraft] = useState(null);
  const [homeBackground, setHomeBackground] = useState(() =>
    normalizeHomeBackground(getSettings().homeBackground),
  );
  useEffect(() => {
    const unsub = addSettingsListener((next) => {
      const nextBg =
        next?.homeBackground ??
        (next?.key === 'homeBackground' ? next.value : null);
      if (HOME_BACKGROUNDS.includes(nextBg)) setHomeBackground(nextBg);
    });
    setHomeBackground(normalizeHomeBackground(getSettings().homeBackground));
    return unsub;
  }, []);
  const custom = !ACCENT_PRESETS.some(({ hex }) => hex === colors.accent);
  const preview = draft ? deriveAccent(draft) : colors;
  const bgPalette = useMemo(
    () => deriveAmbientPalette(preview.accent),
    [preview.accent],
  );
  const stacked = fontScale > 1.35 || width < 330;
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
        <View style={[styles.segments, stacked && styles.stacked]}>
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
        <Text style={styles.label}>{t('homeBackground', lang)}</Text>
        <View
          style={[
            styles.segments,
            styles.bgSegments,
            stacked && styles.stacked,
          ]}
        >
          {homeBackgrounds.map(([id, labelKey]) => {
            const selected = homeBackground === id;
            return (
              <TouchableOpacity
                key={id}
                accessibilityRole="radio"
                accessibilityLabel={t(labelKey, lang)}
                accessibilityState={{ selected }}
                activeOpacity={0.8}
                onPress={() => updateSetting('homeBackground', id)}
                style={[
                  styles.segment,
                  styles.bgSegment,
                  stacked && styles.bgSegmentStacked,
                  selected && styles.selectedSegment,
                ]}
              >
                <BackgroundPreviewSwatch
                  mode={id}
                  palette={bgPalette}
                  backgroundColor={colors.background}
                  accentColor={preview.accent}
                  selected={selected}
                  styles={styles}
                />
                <Text
                  style={[
                    styles.segmentLabel,
                    stacked && styles.stackedLabel,
                    selected && styles.selectedLabel,
                  ]}
                >
                  {t(labelKey, lang)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <Text style={styles.note}>{t('homeBackgroundHint', lang)}</Text>
        {Boolean(reduceMotion) && (
          <Text style={styles.note}>{t('homeBackgroundStill', lang)}</Text>
        )}
        <AmbientDiagnosticsLine style={styles.note} />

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
    bgSegments: { gap: spacing.xxs },
    bgSegment: {
      paddingVertical: spacing.xs,
      gap: spacing.xxs,
    },
    bgSegmentStacked: {
      flex: 0,
      flexDirection: 'row',
      justifyContent: 'flex-start',
      paddingHorizontal: spacing.sm,
      gap: spacing.sm,
    },
    stackedLabel: { textAlign: 'left', flexShrink: 1 },
    bgSwatch: {
      width: 60,
      height: 40,
      borderRadius: radii.sm,
      overflow: 'hidden',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.glassBorder,
    },
    selectedBgSwatch: { borderWidth: 1.5 },
    lavaBlobPrimary: {
      position: 'absolute',
      width: 38,
      height: 38,
      borderRadius: radii.full,
      top: -7,
      left: -4,
      overflow: 'hidden',
    },
    lavaBlobAdjacent: {
      position: 'absolute',
      width: 34,
      height: 34,
      borderRadius: radii.full,
      bottom: -8,
      right: -3,
      overflow: 'hidden',
    },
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
