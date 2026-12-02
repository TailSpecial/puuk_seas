import React, { useEffect, useState } from 'react';
import {
  ActionSheetIOS,
  Alert,
  Platform,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  getSettings,
  updateSetting,
  addSettingsListener,
  t,
} from '../../shared/storage/settings';
import { setServerUrl } from '../../shared/api/api';
import { useTheme, useThemedStyles } from '../../shared/theme';
import { createSettingsStyles } from './settingsStyles';

export function usePageSettings() {
  const [settings, setSettings] = useState(getSettings);
  useEffect(() => addSettingsListener(setSettings), []);
  return settings;
}

export function SettingsPage({
  navigation,
  title,
  lang,
  children,
  scrollEnabled = true,
}) {
  const { colors, spacing } = useTheme();
  const styles = useThemedStyles(createSettingsStyles);
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.page, { paddingTop: insets.top }]}>
      {navigation && (
        <TouchableOpacity
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel={t('back', lang)}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="chevron-back" size={25} color={colors.textPrimary} />
        </TouchableOpacity>
      )}
      <ScrollView
        scrollEnabled={scrollEnabled}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, spacing.gutter) },
        ]}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
      >
        <Text accessibilityRole="header" style={styles.pageTitle}>
          {title}
        </Text>
        {children}
      </ScrollView>
    </View>
  );
}

export function ServerRow({ lang }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createSettingsStyles);
  const { serverUrl } = usePageSettings();
  const handleChangeServerUrl = () => {
    if (Platform.OS === 'ios') {
      Alert.prompt(
        t('serverUrl', lang),
        t('serverUrlPrompt', lang),
        [
          { text: t('cancel', lang), style: 'cancel' },
          {
            text: t('ok', lang),
            onPress: async (url) => {
              if (!url || !url.trim()) return;
              let formatted = url.trim();
              if (
                !formatted.startsWith('http://') &&
                !formatted.startsWith('https://')
              ) {
                formatted = `http://${formatted}`;
              }
              await updateSetting('serverUrl', formatted);
              setServerUrl(formatted);
            },
          },
        ],
        'plain-text',
        serverUrl,
        'url',
      );
    }
  };

  return (
    <TouchableOpacity
      style={styles.rowItem}
      accessibilityRole="button"
      onPress={handleChangeServerUrl}
      activeOpacity={0.7}
    >
      <View style={styles.rowIconBox}>
        <Ionicons name="cloud-outline" size={18} color={colors.textPrimary} />
      </View>
      <Text style={styles.rowLabel}>{t('serverUrl', lang)}</Text>
      <Text style={[styles.rowValue, { maxWidth: 140 }]} numberOfLines={1}>
        {(serverUrl || '').replace(/^https?:\/\//, '')}
      </Text>
      <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
    </TouchableOpacity>
  );
}

export function LanguageRow({ lang }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createSettingsStyles);
  const handleChangeLanguage = () => {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: [
          t('cancel', lang),
          t('languageEnglish', lang),
          t('languageRussian', lang),
        ],
        cancelButtonIndex: 0,
        title: t('language', lang),
      },
      async (buttonIndex) => {
        if (buttonIndex === 1) await updateSetting('language', 'en');
        if (buttonIndex === 2) await updateSetting('language', 'ru');
      },
    );
  };

  return (
    <TouchableOpacity
      style={styles.rowItem}
      accessibilityRole="button"
      onPress={handleChangeLanguage}
      activeOpacity={0.7}
    >
      <View style={styles.rowIconBox}>
        <Ionicons name="globe-outline" size={18} color={colors.textPrimary} />
      </View>
      <Text style={styles.rowLabel}>{t('language', lang)}</Text>
      <Text style={styles.rowValue}>{t('languageName', lang)}</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
    </TouchableOpacity>
  );
}
