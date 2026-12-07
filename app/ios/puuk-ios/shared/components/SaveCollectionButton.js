import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, DeviceEventEmitter, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { authFetch, getAuthSessionGeneration } from '../api/api';
import { useTranslation } from '../localization/useLanguage';

export default function SaveCollectionButton({ kind, collectionId, saved, allowRemoval = false }) {
  const translate = useTranslation();
  const [confirmed, setConfirmed] = useState(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef(null);
  useEffect(() => () => pending.current?.abort(), []);
  const inLibrary = confirmed ?? saved;
  const disabled = saving || (inLibrary && !allowRemoval);
  const updateLibrary = async () => {
    if (disabled || pending.current) return;
    const request = new AbortController();
    const generation = getAuthSessionGeneration();
    const current = () => !request.signal.aborted && generation === getAuthSessionGeneration();
    pending.current = request;
    setSaving(true);
    setFailed(false);
    try {
      const id = encodeURIComponent(String(collectionId));
      const response = await authFetch(`/api/${kind}/${id}/library`, {
        method: inLibrary ? 'DELETE' : 'PUT',
        signal: request.signal,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (!current()) return;
      setConfirmed(!inLibrary);
      DeviceEventEmitter.emit('PUUK_LIBRARY_COLLECTION_CHANGED');
    } catch {
      if (current()) setFailed(true);
    } finally {
      pending.current = null;
      if (!request.signal.aborted) setSaving(false);
    }
  };
  const label = inLibrary
    ? (failed ? 'retryRemoveCollection' : allowRemoval ? 'removeCollectionFromLibrary' : 'collectionInLibrary')
    : (failed ? 'retryAddCollection' : 'addCollectionToLibrary');
  return (
    <TouchableOpacity style={styles.button} onPress={updateLibrary}
      accessibilityRole="button" accessibilityLabel={translate(label)}
      accessibilityState={{ busy: saving, disabled, selected: inLibrary }}
      disabled={disabled}>
      {saving
        ? <ActivityIndicator size="small" color="#fff" />
        : <Ionicons name={failed ? 'refresh' : inLibrary ? 'checkmark' : 'add'} size={25} color={inLibrary ? '#FFDAB9' : '#fff'} />}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
