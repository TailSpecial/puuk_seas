import { useLanguage, useTranslation } from '../localization/useLanguage';
import { localizedErrorMessage } from '../localization/errorMessage';
import React, { useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { getArtists } from '../api/artists';
import { setAlbumArtists, setTrackArtists } from '../api/artistCredits';

export default function ArtistCreditsEditor({ visible, onClose, entity, entityId, scope, onSaved, onSaveDraft }) {
  const translate = useTranslation();
  const language = useLanguage();
  const [draft, setDraft] = useState([]);
  const [revision, setRevision] = useState(0);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(null);
  const [busy, setBusy] = useState(false);
  const open = () => {
    setDraft((entity?.artists || []).map(({ id, name }) => ({ id, name })));
    setRevision(entity?.artists_revision ?? 0);
    setQuery(''); setResults([]); setError(''); setConflict(null);
  };
  const add = (item) => {
    if (!draft.some((entry) => (item.id && entry.id === item.id) || entry.name === item.name)) setDraft([...draft, item]);
    setQuery(''); setResults([]);
  };
  const move = (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= draft.length) return;
    const next = [...draft]; [next[index], next[target]] = [next[target], next[index]]; setDraft(next);
  };
  const search = async () => {
    if (!query.trim()) return;
    setBusy(true); setError('');
    try { setResults(await getArtists(query)); } catch (e) { setError(localizedErrorMessage(e?.message, translate('findArtistsFailed'), language)); } finally { setBusy(false); }
  };
  const save = async () => {
    setBusy(true); setError('');
    try {
      const input = draft.map((item) => item.id ? { id: item.id } : { name: item.name });
      if (onSaveDraft) { onSaveDraft(input, draft.map((item) => ({ ...item }))); onClose(); return; }
      const result = scope === 'track' ? await setTrackArtists(entityId, input, revision) : await setAlbumArtists(entityId, input, revision);
      onSaved(scope === 'track' ? result : result.album);
      onClose();
    } catch (e) {
      if (e.code === 'artists_revision_conflict') setConflict({ artists: e.artists || [], revision: e.current_revision });
      else setError(localizedErrorMessage(e?.message, translate('saveCreditsFailed'), language));
    } finally { setBusy(false); }
  };
  return <Modal visible={visible} onShow={open} onRequestClose={onClose} animationType="slide">
    <View style={styles.container}>
      <Text style={styles.heading}>{translate('artists')}</Text>
      <Text style={styles.text}>{translate('creditsStorageInfo')}</Text>
      <ScrollView keyboardShouldPersistTaps="handled">
        {draft.map((item, index) => <View style={styles.row} key={item.id || item.name}>
          <Text style={[styles.text, styles.name]}>{item.name}</Text>
          <Button label={translate('moveArtistUp', { name: item.name })} title="↑" onPress={() => move(index, -1)} />
          <Button label={translate('moveArtistDown', { name: item.name })} title="↓" onPress={() => move(index, 1)} />
          <Button label={translate('removeNamedArtist', { name: item.name })} title="×" onPress={() => setDraft(draft.filter((_, i) => i !== index))} />
        </View>)}
        <TextInput accessibilityLabel={translate('searchArtists')} style={styles.input} value={query} onChangeText={setQuery} placeholder={translate('artistName')} placeholderTextColor="#888" />
        <Button title={translate('find')} onPress={search} disabled={busy} />
        {results.map((item) => <Button key={item.id} title={translate('addNamedArtist', { name: item.name })} onPress={() => add({ id: item.id, name: item.name })} />)}
        {!!query.trim() && <Button title={translate('addArtistName', { name: query.trim() })} onPress={() => add({ name: query.trim() })} />}
        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        {conflict && <View><Text accessibilityRole="alert" style={styles.error}>{translate('creditsConflict', { artists: conflict.artists.map((a) => a.name).join(', ') || translate('noArtistsLowercase') })}</Text><Button title={translate('refreshCreditRevision')} onPress={() => { setRevision(conflict.revision); setConflict(null); }} /></View>}
      </ScrollView>
      {busy && <ActivityIndicator />}
      <Button title={translate('saveCreditsToPuuk')} onPress={save} disabled={busy || !!conflict} />
      <Button title={translate('cancel')} onPress={onClose} disabled={busy} />
    </View>
  </Modal>;
}
function Button({ title, label, onPress, disabled }) { return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label || title} disabled={disabled} onPress={onPress} style={styles.button}><Text style={styles.text}>{title}</Text></TouchableOpacity>; }
const styles = StyleSheet.create({ container: { flex: 1, backgroundColor: '#000', padding: 24, paddingTop: 60 }, heading: { color: '#fff', fontSize: 22, fontWeight: '700', marginBottom: 12 }, text: { color: '#fff', fontSize: 16 }, row: { flexDirection: 'row', alignItems: 'center' }, name: { flex: 1 }, button: { padding: 12, minHeight: 44, justifyContent: 'center' }, input: { color: '#fff', backgroundColor: '#222', padding: 12, borderRadius: 8, marginTop: 16 }, error: { color: '#ff8888', padding: 12 } });
