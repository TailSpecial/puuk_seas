import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authFetch, parseApiErrorMessage } from '../../shared/api/api';
import { localizedErrorMessage } from '../../shared/localization/errorMessage';
import {
  useLanguage,
  useTranslation,
} from '../../shared/localization/useLanguage';
import CoverImage from '../../shared/media/CoverImage';
import { colors } from './trackEditScreenStyles';

export default function TrackEditSearchSheet({
  kind,
  accentColor,
  initialQuery,
  onQueryChange,
  onClose,
  onSelect,
}) {
  const insets = useSafeAreaInsets();
  const translate = useTranslation();
  const language = useLanguage();
  const isLyrics = kind === 'lyrics';
  const [query, setQuery] = useState(initialQuery);
  const [submission, setSubmission] = useState(() =>
    initialQuery.trim() ? { term: initialQuery.trim() } : null,
  );
  const [response, setResponse] = useState(null);
  const currentResponse = response?.submission === submission ? response : null;
  const isSearching = submission !== null && currentResponse === null;
  const results = currentResponse?.results ?? [];
  const error = currentResponse?.error;

  useEffect(() => {
    if (!submission) return;
    const controller = new AbortController();
    const { signal } = controller;
    const endpoint = isLyrics ? '/api/lyrics/search' : '/api/metadata/search';
    const failure = translate(
      isLyrics ? 'lyricsSearchFailed' : 'metadataSearchFailed',
    );

    const searchDirectLrclib = async () => {
      const directController = new AbortController();
      const onParentAbort = () => directController.abort();
      signal.addEventListener('abort', onParentAbort, { once: true });
      const timer = setTimeout(() => directController.abort(), 12000);
      try {
        const directRes = await fetch(
          `https://lrclib.net/api/search?q=${encodeURIComponent(submission.term)}`,
          {
            signal: directController.signal,
            headers: { Accept: 'application/json' },
          },
        );
        if (!directRes.ok) return null;
        const raw = await directRes.json();
        if (!Array.isArray(raw)) return null;
        return raw.map((item) => ({
          id: item.id,
          trackName: item.trackName || item.name || '',
          artistName: item.artistName || '',
          albumName: item.albumName || '',
          duration: item.duration || 0,
          syncedLyrics: item.syncedLyrics || '',
          plainLyrics: item.plainLyrics || '',
          hasWordSync: Boolean(item.hasWordSync),
          lyricsfile: item.lyricsfile || undefined,
        }));
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
        signal.removeEventListener('abort', onParentAbort);
      }
    };

    const search = async () => {
      let data = null;
      let serverError = null;
      try {
        const res = await authFetch(
          `${endpoint}?q=${encodeURIComponent(submission.term)}`,
          { signal, timeout: isLyrics ? 8000 : 30000 },
        );
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(parseApiErrorMessage(errData, failure));
        }
        const parsed = await res.json();
        data = Array.isArray(parsed) ? parsed : [];
      } catch (e) {
        serverError = e;
      }

      if (!signal.aborted && isLyrics && (!data || data.length === 0)) {
        const direct = await searchDirectLrclib();
        if (direct && (direct.length > 0 || !serverError)) {
          data = direct;
          serverError = null;
        }
      }

      if (signal.aborted) return;
      if (data) {
        setResponse({ submission, results: data });
      } else {
        setResponse({
          submission,
          error: localizedErrorMessage(serverError?.message, failure, language),
        });
      }
    };
    void search();
    return () => controller.abort();
  }, [submission, isLyrics, language, translate]);

  const submit = () => {
    const term = query.trim();
    if (!term || isSearching) return;
    Keyboard.dismiss();
    setSubmission({ term });
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}
      >
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
        <View
          accessibilityViewIsModal
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 14) }]}
        >
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>
              {translate(isLyrics ? 'lyricsSource' : 'trackEditMetadataSource')}
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={translate('close')}
              style={styles.close}
              onPress={onClose}
            >
              <Ionicons name="close" size={22} color={colors.secondary} />
            </TouchableOpacity>
          </View>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={
              Platform.OS === 'ios' ? 'interactive' : 'on-drag'
            }
          >
            <Text style={styles.label}>
              {translate('trackEditSearchQuery')}
            </Text>
            <View style={styles.searchRow}>
              <TextInput
                accessibilityLabel={translate('trackEditSearchQuery')}
                style={styles.searchInput}
                autoCorrect={false}
                value={query}
                onChangeText={(text) => {
                  setQuery(text);
                  setSubmission(null);
                  onQueryChange(text);
                }}
                placeholder={translate(
                  isLyrics ? 'lyricsSearchPlaceholder' : 'metadataPlaceholder',
                )}
                placeholderTextColor={colors.secondary}
                returnKeyType="search"
                onSubmitEditing={submit}
              />
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={translate('find')}
                accessibilityState={{
                  busy: isSearching,
                  disabled: isSearching || !query.trim(),
                }}
                style={styles.searchButton}
                onPress={submit}
                disabled={isSearching || !query.trim()}
              >
                {isSearching ? (
                  <ActivityIndicator color={accentColor} />
                ) : (
                  <Text style={styles.searchButtonLabel}>
                    {translate('find')}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
            {error ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {error}
              </Text>
            ) : currentResponse && results.length === 0 ? (
              <Text accessibilityLiveRegion="polite" style={styles.label}>
                {translate(isLyrics ? 'noSearchResults' : 'metadataNotFound')}
              </Text>
            ) : null}
            {results.map((result, index) => {
                const title = isLyrics ? result.trackName : result.title;
                const hasWordSync = Boolean(result.has_word_sync || result.hasWordSync);
                const subtitle = isLyrics
                  ? [
                      result.artistName,
                      result.albumName,
                      hasWordSync
                        ? 'KARAOKE'
                        : translate(
                            result.syncedLyrics ? 'syncedLyrics' : 'plainLyrics',
                          ),
                    ]
                  : [result.artist, result.album, result.year];
                return (
                  <TouchableOpacity
                    key={index}
                    accessibilityRole="button"
                    style={styles.result}
                    onPress={() => onSelect(result)}
                  >
                    {!isLyrics && (
                      <CoverImage
                        source={result.cover_url}
                        style={styles.thumbnail}
                      />
                    )}
                    <View style={styles.resultInfo}>
                      <Text style={styles.resultTitle}>{title}</Text>
                      <Text style={styles.label}>
                        {subtitle.filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                    <Text style={[styles.apply, { color: accentColor }]}>
                      {translate('apply')}
                    </Text>
                  </TouchableOpacity>
                );
              })}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 23,
    borderTopRightRadius: 23,
    maxHeight: '90%',
    flexShrink: 1,
    paddingHorizontal: 20,
    paddingTop: 6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 54,
  },
  title: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  close: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 44,
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: colors.control,
  },
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  content: {
    gap: 8,
    paddingTop: 8,
  },
  label: {
    color: colors.secondary,
    fontSize: 13,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
    marginBottom: 4,
  },
  searchInput: {
    flex: 1,
    minHeight: 44,
    color: colors.text,
    fontSize: 16,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outline,
    backgroundColor: colors.background,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  searchButton: {
    minWidth: 64,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: colors.control,
  },
  searchButtonLabel: {
    minWidth: 44,
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  error: {
    color: colors.danger,
    fontSize: 14,
  },
  result: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 8,
    backgroundColor: colors.control,
    borderRadius: 10,
  },
  thumbnail: {
    width: 42,
    height: 42,
    borderRadius: 6,
  },
  resultInfo: {
    flex: 1,
    gap: 3,
  },
  resultTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  apply: {
    flexShrink: 1,
    maxWidth: '34%',
    fontSize: 13,
    fontWeight: '600',
  },
});
