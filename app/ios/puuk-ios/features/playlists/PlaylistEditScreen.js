import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, DeviceEventEmitter, ScrollView, StyleSheet,
  Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { authFetch } from '../../shared/api/api';
import { useTranslation } from '../../shared/localization/useLanguage';
import { getTrackId } from '../../shared/domain/trackAdapter';
import TrackOrderEditor, { TrackOrderButton } from '../../shared/components/TrackOrderEditor';
import { getOfflineSession } from '../../offline';
import { refreshSavedCollection } from '../../offline/collections';
import { canManagePlaylist, invalidatePlaylistCatalog, playlistPath } from './playlistManagement';

const trackId = (track) => String(getTrackId(track));
const hasEntryIds = (tracks) => tracks.every((track) => Number.isSafeInteger(track.playlist_entry_id));
const orderKey = (track) => track.playlist_entry_id == null ? trackId(track) : `entry:${track.playlist_entry_id}`;

export default function PlaylistEditScreen({ route, navigation, currentUser }) {
  const translate = useTranslation();
  const { playlistId, playlistName } = route.params;
  const path = playlistPath(playlistId);
  const [name, setName] = useState(playlistName ?? '');
  const [playlist, setPlaylist] = useState(null);
  const [tracks, setTracks] = useState([]);
  const [editingOrder, setEditingOrder] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const nameEdited = useRef(false);

  useEffect(() => {
    const request = new AbortController();
    setLoading(true);
    setLoadFailed(false);
    (async () => {
      try {
        const response = await authFetch(path, { signal: request.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (request.signal.aborted) return;
        if (!data.playlist || !Array.isArray(data.tracks)) throw new Error('Invalid playlist response');
        setPlaylist(data.playlist);
        setTracks(data.tracks.filter((track) => getTrackId(track) !== null));
        if (!nameEdited.current) setName(data.playlist.name ?? '');
      } catch {
        if (!request.signal.aborted) setLoadFailed(true);
      } finally {
        if (!request.signal.aborted) setLoading(false);
      }
    })();
    return () => request.abort();
  }, [path, reload]);

  const editable = !loading && !loadFailed && canManagePlaylist(playlist, currentUser);
  const canReorder = editable && tracks.length > 1 && (
    hasEntryIds(tracks) || new Set(tracks.map(trackId)).size === tracks.length
  );
  const saveNameDisabled = !editable || savingName || !name.trim() || name.trim() === playlist?.name;
  const saveName = async () => {
    if (saveNameDisabled) return;
    setSavingName(true);
    try {
      const response = await authFetch(path, { method: 'PATCH', body: { name: name.trim() } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      await invalidatePlaylistCatalog(currentUser.id);
      DeviceEventEmitter.emit('PUUK_PLAYLIST_METADATA_CHANGED');
      DeviceEventEmitter.emit('PUUK_PLAYLIST_CHANGED', playlistId, { name: name.trim() });
      navigation.goBack();
    } catch {
      Alert.alert(translate('error'), translate('updatePlaylistFailed'));
    } finally {
      setSavingName(false);
    }
  };
  const saveOrder = async (draft, _original, signal) => {
    const body = hasEntryIds(draft)
      ? { entry_ids: draft.map((track) => track.playlist_entry_id) }
      : { track_ids: draft.map(trackId) };
    const response = await authFetch(`${path}/tracks/order`, { method: 'PUT', body, signal });
    if (response.status === 400 || response.status === 409) return null;
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return draft;
  };
  const applySavedOrder = (orderedTracks) => {
    setTracks(orderedTracks);
    setEditingOrder(false);
    DeviceEventEmitter.emit('PUUK_PLAYLIST_CHANGED', playlistId, { tracks: orderedTracks });
    const session = getOfflineSession();
    if (session) {
      void refreshSavedCollection(session, { kind: 'playlist', collectionId: playlistId }, {
        title: playlist.name,
        tracks: orderedTracks,
      }).catch(() => {});
    }
    void invalidatePlaylistCatalog(currentUser.id).then(() => DeviceEventEmitter.emit('PUUK_PLAYLIST_METADATA_CHANGED'));
  };
  const retry = () => setReload((count) => count + 1);

  if (editingOrder) {
    return (
      <TrackOrderEditor
        tracks={tracks}
        identify={orderKey}
        saveOrder={saveOrder}
        onCancel={() => setEditingOrder(false)}
        onSaved={applySavedOrder}
        onConflict={() => { setEditingOrder(false); retry(); }}
      />
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.back} accessibilityRole="button"
          accessibilityLabel={translate('back')} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={28} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.title} accessibilityRole="header">{translate('editPlaylist')}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>{translate('playlistTitleLabel')}</Text>
        <TextInput
          accessibilityLabel={translate('playlistTitleLabel')}
          editable={editable && !savingName}
          value={name}
          onChangeText={(value) => { nameEdited.current = true; setName(value); }}
          style={styles.input}
        />
        {loading && <ActivityIndicator color="#FFDAB9" />}
        {loadFailed && (
          <TouchableOpacity accessibilityRole="button" onPress={retry} style={styles.retry}>
            <Text style={styles.saveText}>{translate('retry')}</Text>
          </TouchableOpacity>
        )}
        {canReorder && !savingName && <TrackOrderButton onPress={() => setEditingOrder(true)} />}
        <TouchableOpacity accessibilityRole="button" disabled={saveNameDisabled}
          onPress={saveName} style={[styles.save, saveNameDisabled && styles.disabled]}>
          {savingName ? <ActivityIndicator color="#221410" /> : <Text style={styles.saveText}>{translate('save')}</Text>}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  header: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#252525',
  },
  back: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 20, fontWeight: '700', color: '#fff' },
  content: { padding: 20, gap: 12 },
  label: { color: '#aaa', fontSize: 14, fontWeight: '600' },
  input: {
    minHeight: 46, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10,
    backgroundColor: '#141414', borderWidth: StyleSheet.hairlineWidth, borderColor: '#333',
    color: '#fff', fontSize: 16,
  },
  save: { minHeight: 44, borderRadius: 999, backgroundColor: '#FFDAB9', alignItems: 'center', justifyContent: 'center' },
  retry: { minHeight: 44, borderRadius: 10, backgroundColor: '#FFDAB9', alignItems: 'center', justifyContent: 'center' },
  saveText: { color: '#221410', fontSize: 15, fontWeight: '700' },
  disabled: { opacity: 0.4 },
});
