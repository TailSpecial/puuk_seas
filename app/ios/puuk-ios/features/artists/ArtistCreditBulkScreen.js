import { useLanguage, useTranslation } from '../../shared/localization/useLanguage';
import { localizedErrorMessage } from '../../shared/localization/errorMessage';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ArtistCreditsEditor from '../../shared/components/ArtistCreditsEditor';
import {
  applyArtistReplacement,
  previewArtistReplacement,
} from '../../shared/api/artistCredits';

export default function ArtistCreditBulkScreen({
  route,
  navigation,
  currentUser,
}) {
  const translate = useTranslation();
  const language = useLanguage();
  const names = (credits) =>
    (credits || []).map((credit) => credit.name).join(', ') || translate('noArtists');
  const { artistId, artistName } = route.params;
  const isAdmin = (currentUser ?? route.params.currentUser)?.role === 'admin';
  const [scope, setScope] = useState('tracks');
  const [selectors, setSelectors] = useState([]);
  const [draftArtists, setDraftArtists] = useState([]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const changeScope = (next) => {
    setScope(next);
    setPreview(null);
    setResult(null);
    setError('');
  };
  const saveDraft = (next, namedDraft) => {
    setSelectors(next);
    setDraftArtists(
      namedDraft ||
        next.map((entry) => ({
          ...entry,
          name:
            entry.name ||
            draftArtists.find((artist) => artist.id === entry.id)?.name ||
            entry.id,
        })),
    );
    setPreview(null);
    setResult(null);
    setError('');
  };
  const previewChanges = async () => {
    setBusy(true);
    setError('');
    setPreview(null);
    setResult(null);
    try {
      setPreview(await previewArtistReplacement(artistId, scope, selectors));
    } catch (e) {
      setError(
        e.status === 403
          ? translate('creditEditForbidden')
          : localizedErrorMessage(e?.message, translate('creditPreviewFailed'), language),
      );
    } finally {
      setBusy(false);
    }
  };
  const applyChanges = async () => {
    if (!preview || busy) return;
    setBusy(true);
    setError('');
    try {
      setResult(await applyArtistReplacement(artistId, preview.operation_id));
    } catch (e) {
      if (e.status === 409) {
        setPreview(null);
        setError(
          translate('creditPreviewStale'),
        );
      } else
        setError(
          e.status === 403
            ? translate('creditEditForbidden')
            : localizedErrorMessage(e?.message, translate('creditApplyFailed'), language),
        );
    } finally {
      setBusy(false);
    }
  };
  if (!isAdmin)
    return (
      <SafeAreaView style={styles.container}>
        <Text style={styles.error} accessibilityRole="alert">{translate('creditEditForbidden')}</Text>
        <Button title={translate('back')} onPress={() => navigation.goBack()} />
      </SafeAreaView>
    );
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Button
          title={translate('back')}
          onPress={() => navigation.goBack()}
          disabled={busy}
        />
        <Text style={styles.heading}>{translate('correctArtist')}</Text>
        <Text style={styles.text}>
          {translate('creditReplaceExact', { name: artistName })}
        </Text>
        <Text style={styles.muted}>{translate('creditScopeHint')}</Text>
        <View style={styles.row}>
          <Button
            title={translate('tracks')}
            onPress={() => changeScope('tracks')}
            selected={scope === 'tracks'}
            disabled={busy}
          />
          <Button
            title={translate('albums')}
            onPress={() => changeScope('albums')}
            selected={scope === 'albums'}
            disabled={busy}
          />
        </View>
        <Text style={styles.text}>
          {translate('newCredits', { artists: draftArtists.length ? names(draftArtists) : translate('removeCreditMatch') })}
        </Text>
        <Button
          title={translate('editCredits')}
          onPress={() => setEditorOpen(true)}
          disabled={busy}
        />
        <Button
          title={translate('preview')}
          onPress={previewChanges}
          disabled={busy}
        />
        {!!error && (
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        )}
        {busy && <ActivityIndicator accessibilityLabel={translate('loading')} />}
        {preview && !result && (
          <View testID="bulk-preview">
            <Text style={styles.heading}>{translate('preview')}</Text>
            <Text style={styles.text}>
              {translate('creditPreviewCounts', { matched: preview.matched_count, changed: preview.changed_count })}
            </Text>
            {preview.entries.map((entry) => (
              <View
                key={`${entry.entity_type}-${entry.entity_id}`}
                style={styles.entry}
              >
                <Text style={styles.muted}>
                  {entry.entity_type === 'track' ? translate('track') : translate('album')}:{' '}
                  {entry.entity_id}
                </Text>
                <Text style={styles.text}>{translate('previousCredits', { artists: names(entry.before) })}</Text>
                <Text style={styles.text}>{translate('updatedCredits', { artists: names(entry.after) })}</Text>
              </View>
            ))}
            <Button
              title={translate('applyCreditCorrection')}
              onPress={applyChanges}
              disabled={busy}
            />
          </View>
        )}
        {result && (
          <View testID="bulk-result">
            <Text style={styles.text}>
              {translate('creditCorrectionDone', { count: result.changed_count })}
            </Text>
            <Text style={styles.muted}>{translate('artistOrphanedHint')}</Text>
          </View>
        )}
      </ScrollView>
      <ArtistCreditsEditor
        visible={editorOpen}
        onClose={() => setEditorOpen(false)}
        entity={{ artists: draftArtists }}
        onSaveDraft={saveDraft}
      />
    </SafeAreaView>
  );
}
function Button({ title, onPress, disabled, selected }) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!disabled, selected: !!selected }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, selected && styles.selected]}
    >
      <Text style={styles.text}>{title}</Text>
    </TouchableOpacity>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  content: { padding: 20, paddingBottom: 50, gap: 12 },
  heading: { color: '#fff', fontSize: 22, fontWeight: '700' },
  text: { color: '#fff', fontSize: 16 },
  muted: { color: '#aaa', fontSize: 14 },
  error: { color: '#ff8888', fontSize: 16 },
  row: { flexDirection: 'row', gap: 12 },
  button: {
    padding: 12,
    minHeight: 44,
    backgroundColor: '#1c1c1e',
    borderRadius: 8,
    justifyContent: 'center',
  },
  selected: { backgroundColor: '#6043ae' },
  entry: {
    paddingVertical: 12,
    gap: 5,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#555',
  },
});
