import React, { useState } from 'react';
import AppearanceSettings from './AppearanceSettings';
import { useTheme, useThemedStyles } from '../../shared/theme';
import { tracingTabs } from '../../shared/diagnostics/tabTrace';
import TabTraceSettings from './TabTraceSettings';
import { View, Text, TouchableOpacity, Switch, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { updateSetting, t } from '../../shared/storage/settings';
import { clearOrdinaryAudioCache } from '../../offline/availability';
import {
  SettingsPage,
  LanguageRow,
  ServerRow,
  usePageSettings,
} from './SettingsPage';
import { createSettingsStyles } from './settingsStyles';

export default function SettingsScreen({ navigation, currentUser }) {
  const settings = usePageSettings();
  const lang = settings.language;
  const { colors } = useTheme();
  const styles = useThemedStyles(createSettingsStyles);
  const motionLabel = t(
    settings.smoothLyricScroll === true ? 'lyricsMotionSmooth' : 'lyricsMotionWave',
    lang,
  );
  const [draggingColor, setDraggingColor] = useState(false);
  const handleClearCache = () => {
    Alert.alert(t('clearCache', lang), t('clearCacheConfirm', lang), [
      { text: t('cancel', lang), style: 'cancel' },
      {
        text: t('clear', lang),
        style: 'destructive',
        onPress: async () => {
          const failureMessage = t('cacheClearFailed', lang);
          try {
            const { freedBytes, failedFiles } = await clearOrdinaryAudioCache();
            let message = t('cacheCleared', lang);
            if (failedFiles && freedBytes) {
              message = t('cacheClearPartial', lang);
            } else if (failedFiles) {
              message = failureMessage;
            }
            Alert.alert(t('clearCache', lang), message);
          } catch {
            Alert.alert(t('clearCache', lang), failureMessage);
          }
        },
      },
    ]);
  };

  return (
    <SettingsPage
      scrollEnabled={!draggingColor}
      navigation={navigation}
      title={t('settingsTitle', lang)}
      lang={lang}
    >
      <TouchableOpacity
        style={styles.profileCard}
        accessibilityRole="button"
        onPress={() => navigation.navigate('Account')}
      >
        <View style={[styles.avatarCircle, { borderColor: colors.accent }]}>
          <Ionicons name="person-outline" size={26} color={colors.accent} />
        </View>
        <Text
          numberOfLines={2}
          style={[styles.profileUsername, styles.profileInfo]}
        >
          {currentUser?.username || t('sectionAccount', lang)}
        </Text>
        <Ionicons
          name="chevron-forward"
          size={18}
          color={colors.textSecondary}
        />
      </TouchableOpacity>
      <AppearanceSettings lang={lang} onDrag={setDraggingColor} />
      <Text accessibilityRole="header" style={styles.sectionHeader}>
        {t('sectionInterface', lang)}
      </Text>
      <View style={styles.groupCard}>
        <LanguageRow lang={lang} />
        <View style={styles.rowDivider} />
        <TouchableOpacity
          style={styles.rowItem}
          accessibilityRole="button"
          accessibilityLabel={t('appearance', lang)}
          accessibilityValue={{ text: motionLabel }}
          onPress={() => navigation.navigate('Appearance')}
        >
          <View style={styles.rowIconBox}>
            <Ionicons
              name="contrast-outline"
              size={18}
              color={colors.textPrimary}
            />
          </View>
          <Text style={styles.rowLabel}>{t('appearance', lang)}</Text>
          <Text numberOfLines={1} style={styles.rowValue}>
            {motionLabel}
          </Text>
          <Ionicons
            name="chevron-forward"
            size={16}
            color={colors.textSecondary}
          />
        </TouchableOpacity>
      </View>

      {/* ── 3. Audio & Playback Section ── */}
      <Text accessibilityRole="header" style={styles.sectionHeader}>
        {t('sectionAudio', lang)}
      </Text>
      <View style={styles.groupCard}>
        {/* Sound Check / Normalization */}
        <View style={styles.rowItem}>
          <View style={styles.rowIconBox}>
            <Ionicons
              name="volume-medium"
              size={18}
              color={colors.textPrimary}
            />
          </View>
          <Text style={styles.rowLabel}>{t('soundCheck', lang)}</Text>
          <Switch
            hitSlop={8}
            accessibilityLabel={t('soundCheck', lang)}
            value={Boolean(settings.soundCheck)}
            onValueChange={(val) => updateSetting('soundCheck', val)}
            trackColor={{ false: colors.surfacePressed, true: colors.accent }}
            ios_backgroundColor={colors.surfacePressed}
          />
        </View>
        <View style={styles.rowDivider} />
        <View style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
          <Text style={{ color: colors.textPrimary, fontSize: 15, fontWeight: '600', marginBottom: 8 }}>{t('genreMixEndTitle', lang)}</Text>
          {['suggest', 'parent', 'stop'].map((mode) => (
            <TouchableOpacity key={mode} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
              accessibilityRole="radio" accessibilityLabel={t(`genreMixEnd${mode}`, lang)} accessibilityState={{ selected: (settings.genreMixEndMode || 'suggest') === mode }}
              onPress={() => updateSetting('genreMixEndMode', mode)}>
              <Text style={{ color: colors.textSecondary, flex: 1 }}>{t(`genreMixEnd${mode}`, lang)}</Text>
              {(settings.genreMixEndMode || 'suggest') === mode && <Ionicons name="checkmark" size={19} color={colors.accent} />}
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.rowDivider} />
        <TouchableOpacity
          accessibilityRole="button"
          style={styles.rowItem}
          onPress={() => navigation.navigate('Equalizer')}
        >
          <View style={styles.rowIconBox}>
            <Ionicons
              name="options-outline"
              size={18}
              color={colors.textPrimary}
            />
          </View>
          <Text style={styles.rowLabel}>{t('equalizer', lang)}</Text>
          <Ionicons
            name="chevron-forward"
            size={16}
            color={colors.textSecondary}
          />
        </TouchableOpacity>
      </View>

      {/* ── 4. Network & Storage Section ── */}
      <Text accessibilityRole="header" style={styles.sectionHeader}>
        {t('sectionNetwork', lang)}
      </Text>
      <View style={styles.groupCard}>
        <TouchableOpacity
          style={styles.rowItem}
          accessibilityRole="button"
          onPress={() => navigation.navigate('OfflineSettings')}
        >
          <View style={styles.rowIconBox}>
            <Ionicons
              name="download-outline"
              size={18}
              color={colors.textPrimary}
            />
          </View>
          <Text style={styles.rowLabel}>{t('offlineTitle', lang)}</Text>
          <Ionicons
            name="chevron-forward"
            size={16}
            color={colors.textSecondary}
          />
        </TouchableOpacity>
        <View style={styles.rowDivider} />
        <ServerRow lang={lang} />
        <View style={styles.rowDivider} />
        {/* Clear Cache */}
        <TouchableOpacity
          style={styles.rowItem}
          accessibilityRole="button"
          onPress={handleClearCache}
          activeOpacity={0.7}
        >
          <View style={styles.rowIconBox}>
            <Ionicons name="trash-outline" size={18} color={colors.danger} />
          </View>
          <Text style={styles.rowLabel}>{t('clearCache', lang)}</Text>
          <Ionicons
            name="chevron-forward"
            size={16}
            color={colors.textSecondary}
          />
        </TouchableOpacity>
      </View>

      {tracingTabs && <TabTraceSettings lang={lang} />}
      <Text style={styles.versionText}>{t('version', lang)}</Text>
    </SettingsPage>
  );
}
