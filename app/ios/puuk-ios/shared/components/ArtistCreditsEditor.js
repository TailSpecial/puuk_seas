import React, { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getArtists } from '../api/artists';
import { setAlbumArtists, setTrackArtists } from '../api/artistCredits';
import { localizedErrorMessage } from '../localization/errorMessage';
import { useLanguage, useTranslation } from '../localization/useLanguage';
import { addSettingsListener, getSettings } from '../storage/settings';
import TrackCardSwipe from './TrackCardSwipe';

const palette = {
  background: '#151416',
  surface: '#201F22',
  control: '#2B292D',
  line: '#39373B',
  text: '#F6F4F4',
  secondary: '#B3AFB4',
  danger: '#FF9491',
};

const getAccent = () => getSettings().accentColor || '#FFDAB9';
const hasId = (artist) => artist.id != null && String(artist.id).trim() !== '';
const nameKey = (name) => name.trim().normalize('NFKC').toLowerCase();
const artistKey = (artist) =>
  hasId(artist) ? `id:${artist.id}` : `name:${nameKey(artist.name)}`;
const containsArtist = (artists, artist) =>
  artists.some(
    (item) =>
      artistKey(item) === artistKey(artist) ||
      nameKey(item.name) === nameKey(artist.name),
  );

export default function ArtistCreditsEditor({
  visible,
  onClose,
  entity,
  entityId,
  scope,
  onSaved,
  onSaveDraft,
}) {
  const translate = useTranslation();
  const language = useLanguage();
  const insets = useSafeAreaInsets();
  const accent = useSyncExternalStore(addSettingsListener, getAccent);
  const [draft, setDraft] = useState({ artists: [], removed: null });
  const [revision, setRevision] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(null);
  const [saving, setSaving] = useState(false);
  const baseline = useRef([]);
  const layouts = useRef(new Map());
  const pendingSave = useRef(false);
  const scrollGesture = useMemo(() => Gesture.Native(), []);

  const open = () => {
    const artists = (entity?.artists || []).map(({ id, name }) => ({
      id,
      name,
    }));
    baseline.current = artists;
    layouts.current.clear();
    setDraft({ artists, removed: null });
    setRevision(entity?.artists_revision ?? 0);
    setSearchOpen(false);
    setError('');
    setConflict(null);
  };

  const closeSearch = () => {
    Keyboard.dismiss();
    setSearchOpen(false);
  };

  const requestClose = () => {
    if (pendingSave.current) return;
    if (searchOpen) {
      closeSearch();
      return;
    }

    const initial = baseline.current;
    const changed =
      draft.artists.length !== initial.length ||
      draft.artists.some((artist, index) => artist !== initial[index]);
    if (changed) {
      Alert.alert(
        translate('creditsDiscardTitle'),
        translate('creditsDiscardMessage'),
        [
          { text: translate('cancel'), style: 'cancel' },
          {
            text: translate('creditsDiscardAction'),
            style: 'destructive',
            onPress: onClose,
          },
        ],
      );
    } else {
      onClose();
    }
  };

  const add = ({ id, name }) => {
    if (pendingSave.current) return;
    const artist = id == null ? { name } : { id, name };
    setDraft((current) =>
      containsArtist(current.artists, artist)
        ? current
        : {
            ...current,
            artists: [...current.artists, artist],
          },
    );
    closeSearch();
  };

  const remove = (key) => {
    if (pendingSave.current) return;
    setDraft((current) => {
      const index = current.artists.findIndex(
        (artist) => artistKey(artist) === key,
      );
      if (index < 0) return current;
      const artists = [...current.artists];
      const [artist] = artists.splice(index, 1);
      return { artists, removed: { artist, index } };
    });
  };

  const undoRemove = () => {
    if (pendingSave.current) return;
    setDraft((current) => {
      if (!current.removed) return current;
      const { artist, index } = current.removed;
      const artists = [...current.artists];
      if (!containsArtist(artists, artist)) artists.splice(index, 0, artist);
      return { artists, removed: null };
    });
  };

  const move = (key, destination) => {
    if (pendingSave.current) return;
    setDraft((current) => {
      const index = current.artists.findIndex(
        (artist) => artistKey(artist) === key,
      );
      if (
        index < 0 ||
        index === destination ||
        destination < 0 ||
        destination >= current.artists.length
      ) {
        return current;
      }
      const artists = [...current.artists];
      const [artist] = artists.splice(index, 1);
      artists.splice(destination, 0, artist);
      return { ...current, artists };
    });
  };

  const drop = (key, offset) => {
    const origin = layouts.current.get(key);
    if (!origin) return;
    const center = origin.y + origin.height / 2 + offset;
    const index = draft.artists.findIndex(
      (artist) => artistKey(artist) === key,
    );
    let next = index;
    draft.artists.forEach((artist, position) => {
      const row = layouts.current.get(artistKey(artist));
      if (!row) return;
      const midpoint = row.y + row.height / 2;
      if (offset > 0 && position > index && center > midpoint) next = position;
      if (offset < 0 && position < index && center < midpoint && next === index)
        next = position;
    });
    move(key, next);
  };

  const save = async () => {
    if (pendingSave.current || conflict) return;
    pendingSave.current = true;
    setSaving(true);
    setError('');
    try {
      const input = draft.artists.map((artist) =>
        hasId(artist) ? { id: String(artist.id) } : { name: artist.name },
      );
      if (onSaveDraft) {
        onSaveDraft(
          input,
          draft.artists.map((artist) => ({ ...artist })),
        );
      } else {
        const result =
          scope === 'track'
            ? await setTrackArtists(entityId, input, revision)
            : await setAlbumArtists(entityId, input, revision);
        onSaved(scope === 'track' ? result : result.album);
      }
      onClose();
    } catch (issue) {
      if (issue.code === 'artists_revision_conflict') {
        setConflict({
          artists: issue.artists || [],
          revision: issue.current_revision,
        });
      } else {
        setError(
          localizedErrorMessage(
            issue?.message,
            translate('saveCreditsFailed'),
            language,
          ),
        );
      }
    } finally {
      pendingSave.current = false;
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      onShow={open}
      onRequestClose={requestClose}
      animationType="slide"
    >
      <GestureHandlerRootView style={styles.root}>
        <KeyboardAvoidingView
          style={styles.root}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View
            style={[
              styles.root,
              {
                paddingTop: insets.top,
                paddingLeft: insets.left,
                paddingRight: insets.right,
              },
            ]}
            accessibilityElementsHidden={searchOpen}
            importantForAccessibility={
              searchOpen ? 'no-hide-descendants' : 'auto'
            }
          >
            <View style={styles.header}>
              <IconButton
                icon="chevron-back"
                label={translate('cancel')}
                onPress={requestClose}
                disabled={saving}
              />
              <View style={styles.heading}>
                <Text accessibilityRole="header" style={styles.title}>
                  {translate(scope === 'album' ? 'albumArtists' : 'artists')}
                </Text>
                {!!entity?.title && (
                  <Text style={styles.muted} numberOfLines={2}>
                    {entity.title}
                  </Text>
                )}
              </View>
              <View style={styles.headerSpace} />
            </View>

            <GestureDetector gesture={scrollGesture}>
              <ScrollView
                style={styles.list}
                contentContainerStyle={styles.content}
                keyboardShouldPersistTaps="handled"
              >
                {draft.artists.length ? (
                  <View style={styles.group}>
                    {draft.artists.map((artist, index) => {
                      const key = artistKey(artist);
                      return (
                        <ArtistRow
                          key={key}
                          artist={artist}
                          index={index}
                          count={draft.artists.length}
                          disabled={saving}
                          scrollGesture={scrollGesture}
                          onLayout={(event) =>
                            layouts.current.set(key, event.nativeEvent.layout)
                          }
                          onDrop={drop}
                          onMove={move}
                          onRemove={() => remove(key)}
                        />
                      );
                    })}
                  </View>
                ) : (
                  <Text style={[styles.group, styles.empty]}>
                    {translate('creditsEmpty')}
                  </Text>
                )}
                {!!draft.artists.length && (
                  <Text style={styles.muted}>
                    {translate(
                      draft.artists.length === 1
                        ? 'creditsSwipeHint'
                        : 'creditsOrderHint',
                    )}
                  </Text>
                )}
                {!!error && (
                  <Text accessibilityRole="alert" style={styles.error}>
                    {error}
                  </Text>
                )}
                {conflict && (
                  <View style={styles.conflict}>
                    <Text accessibilityRole="alert" style={styles.error}>
                      {translate('creditsConflict', {
                        artists:
                          conflict.artists
                            .map((artist) => artist.name)
                            .join(', ') || translate('noArtistsLowercase'),
                      })}
                    </Text>
                    <CreditsButton
                      title={translate('refreshCreditRevision')}
                      onPress={() => {
                        setRevision(conflict.revision);
                        setConflict(null);
                      }}
                    />
                  </View>
                )}
              </ScrollView>
            </GestureDetector>

            <View
              style={[
                styles.dock,
                { paddingBottom: Math.max(insets.bottom, 14) },
              ]}
            >
              {draft.removed && (
                <View style={styles.undoRow}>
                  <Text
                    accessibilityLiveRegion="polite"
                    style={styles.undoMessage}
                  >
                    {translate('creditsRemoved', {
                      name: draft.removed.artist.name,
                    })}
                  </Text>
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={undoRemove}
                    disabled={saving}
                    style={styles.undoButton}
                  >
                    <Text style={[styles.buttonLabel, { color: accent }]}>
                      {translate('undo')}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
              <View style={styles.buttonRow}>
                <CreditsButton
                  icon="add"
                  title={translate('creditsAdd')}
                  label={translate('addArtists')}
                  disabled={saving}
                  onPress={() => setSearchOpen(true)}
                />
                <CreditsButton
                  title={translate('save')}
                  label={translate('saveCreditsToPuuk')}
                  color={accent}
                  busy={saving}
                  disabled={saving || !!conflict}
                  onPress={save}
                />
              </View>
            </View>
          </View>
          {searchOpen && (
            <ArtistSearch
              accent={accent}
              artists={draft.artists}
              insets={insets}
              onAdd={add}
              onClose={closeSearch}
            />
          )}
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

function ArtistRow({
  artist,
  index,
  count,
  disabled,
  scrollGesture,
  onLayout,
  onDrop,
  onMove,
  onRemove,
}) {
  const translate = useTranslation();
  const key = artistKey(artist);
  const label = translate('creditsRemoveArtist', { name: artist.name });
  const verticalOffset = useSharedValue(0);
  const dragging = useSharedValue(false);
  const canMove = !disabled && count > 1;
  const reorder = Gesture.Pan()
    .enabled(canMove)
    .maxPointers(1)
    .activeOffsetY([-5, 5])
    .failOffsetX([-14, 14])
    .blocksExternalGesture(scrollGesture)
    .onStart(() => {
      dragging.value = true;
    })
    .onUpdate(({ translationY }) => {
      verticalOffset.value = translationY;
    })
    .onFinalize(({ translationY }, success) => {
      if (success) runOnJS(onDrop)(key, translationY);
      dragging.value = false;
      verticalOffset.value = 0;
    });
  const position = useAnimatedStyle(() => ({
    transform: [{ translateY: verticalOffset.value }],
    zIndex: dragging.value ? 1 : 0,
    opacity: dragging.value ? 0.94 : 1,
  }));
  const accessibilityActions = [
    ...(index > 0
      ? [
          {
            name: 'decrement',
            label: translate('moveArtistUp', { name: artist.name }),
          },
        ]
      : []),
    ...(index < count - 1
      ? [
          {
            name: 'increment',
            label: translate('moveArtistDown', { name: artist.name }),
          },
        ]
      : []),
  ];
  return (
    <Animated.View
      onLayout={onLayout}
      style={[index > 0 && styles.separator, position]}
    >
      <TrackCardSwipe
        enabled={!disabled}
        dismissOnAction
        trailing={[
          {
            icon: 'trash-outline',
            color: '#A13D42',
            label,
            caption: translate('creditsRemoveShort'),
            onPress: onRemove,
          },
        ]}
      >
        <View style={styles.artistRow}>
          <Text style={styles.artistName}>{artist.name}</Text>
          <IconButton
            icon="trash-outline"
            label={label}
            onPress={onRemove}
            disabled={disabled}
          />
          <GestureDetector gesture={reorder}>
            <View
              collapsable={false}
              accessible={canMove}
              accessibilityRole="adjustable"
              accessibilityLabel={translate('creditsReorderArtist', {
                name: artist.name,
              })}
              accessibilityValue={{ min: 1, now: index + 1, max: count }}
              accessibilityActions={canMove ? accessibilityActions : []}
              onAccessibilityAction={({ nativeEvent }) => {
                if (!canMove) return;
                if (nativeEvent.actionName === 'decrement')
                  onMove(key, index - 1);
                if (nativeEvent.actionName === 'increment')
                  onMove(key, index + 1);
              }}
              style={styles.iconButton}
            >
              <Ionicons
                name="reorder-three-outline"
                size={22}
                color={canMove ? palette.secondary : palette.line}
              />
            </View>
          </GestureDetector>
        </View>
      </TrackCardSwipe>
    </Animated.View>
  );
}

function ArtistSearch({ accent, artists, insets, onAdd, onClose }) {
  const translate = useTranslation();
  const language = useLanguage();
  const [query, setQuery] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState(null);
  const term = query.trim();
  const current =
    response?.term === term && response.attempt === attempt ? response : null;
  const results = current?.results || [];
  const normalized = nameKey(term);
  const allowNew =
    current &&
    !results.some((artist) => nameKey(artist.name) === normalized) &&
    !containsArtist(artists, { name: term });

  React.useEffect(() => {
    if (!term) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(async () => {
      try {
        const results = await getArtists(term, { signal });
        if (!signal.aborted) setResponse({ term, attempt, results });
      } catch (issue) {
        if (!signal.aborted) {
          const error = localizedErrorMessage(
            issue?.message,
            translate('findArtistsFailed'),
            language,
          );
          setResponse({ term, attempt, error });
        }
      }
    }, 240);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term, attempt, translate, language]);

  return (
    <View style={styles.overlay}>
      <Pressable
        accessible={false}
        importantForAccessibility="no"
        style={StyleSheet.absoluteFill}
        onPress={onClose}
      />
      <View
        accessibilityViewIsModal
        style={[
          styles.sheet,
          {
            paddingBottom: Math.max(insets.bottom, 14),
            paddingLeft: Math.max(insets.left, 20),
            paddingRight: Math.max(insets.right, 20),
          },
        ]}
      >
        <View style={styles.sheetHeader}>
          <Text accessibilityRole="header" style={styles.sheetTitle}>
            {translate('creditsAddArtist')}
          </Text>
          <IconButton
            icon="close"
            label={translate('close')}
            onPress={onClose}
          />
        </View>
        <ScrollView
          style={styles.results}
          contentContainerStyle={styles.resultContent}
          keyboardShouldPersistTaps="handled"
        >
          {!term && (
            <Text style={styles.muted}>{translate('creditsSearchHint')}</Text>
          )}
          {!!term && !current && (
            <View style={styles.searchStatus} accessibilityLiveRegion="polite">
              <ActivityIndicator size="small" color={accent} />
              <Text style={styles.muted}>{translate('searching')}</Text>
            </View>
          )}
          {!!current?.error && (
            <View style={styles.conflict}>
              <Text accessibilityRole="alert" style={styles.error}>
                {current.error}
              </Text>
              <CreditsButton
                title={translate('retry')}
                onPress={() => setAttempt((value) => value + 1)}
              />
            </View>
          )}
          {!!current && !current.error && (
            <Text style={styles.muted} accessibilityLiveRegion="polite">
              {translate(results.length ? 'creditsCatalog' : 'noSearchResults')}
            </Text>
          )}
          {results.map((artist) => {
            const alreadyAdded = containsArtist(artists, artist);
            return (
              <TouchableOpacity
                key={artistKey(artist)}
                accessibilityRole="button"
                accessibilityLabel={
                  alreadyAdded
                    ? translate('creditsAlreadyInDraft', { name: artist.name })
                    : translate('addNamedArtist', { name: artist.name })
                }
                accessibilityState={{ disabled: alreadyAdded }}
                disabled={alreadyAdded}
                onPress={() => onAdd(artist)}
                style={styles.resultRow}
              >
                <Text style={[styles.resultName, alreadyAdded && styles.muted]}>
                  {artist.name}
                </Text>
                {alreadyAdded ? (
                  <Text style={styles.muted}>
                    {translate('creditsInDraft')}
                  </Text>
                ) : (
                  <Ionicons name="add" size={21} color={palette.text} />
                )}
              </TouchableOpacity>
            );
          })}
          {!!allowNew && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={translate('addArtistName', { name: term })}
              onPress={() => onAdd({ name: term })}
              style={[styles.resultRow, styles.separator]}
            >
              <Text style={[styles.resultName, { color: accent }]}>
                {translate('creditsAddNewName', { name: term })}
              </Text>
              <Ionicons name="add" size={21} color={accent} />
            </TouchableOpacity>
          )}
        </ScrollView>
        <View style={styles.searchField}>
          <Text style={styles.muted}>{translate('artistName')}</Text>
          <TextInput
            accessibilityLabel={translate('searchArtists')}
            autoFocus
            autoCorrect={false}
            placeholder={translate('artistName')}
            placeholderTextColor={palette.secondary}
            style={styles.input}
            value={query}
            onChangeText={(text) => {
              if (text.trim() !== term) setResponse(null);
              setQuery(text);
            }}
            returnKeyType="search"
          />
        </View>
      </View>
    </View>
  );
}

function IconButton({ icon, label, onPress, disabled }) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={styles.iconButton}
    >
      <Ionicons
        name={icon}
        size={21}
        color={disabled ? palette.line : palette.secondary}
      />
    </TouchableOpacity>
  );
}

function CreditsButton({ title, label, icon, color, busy, onPress, disabled }) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label || title}
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        color && { backgroundColor: color },
        disabled && styles.disabled,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={palette.background} />
      ) : (
        <>
          {!!icon && <Ionicons name={icon} size={20} color={palette.text} />}
          <Text style={[styles.buttonLabel, color && styles.primaryLabel]}>
            {title}
          </Text>
        </>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.background },
  header: {
    minHeight: 62,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
  },
  heading: { flex: 1, alignItems: 'center', gap: 3 },
  headerSpace: { width: 44 },
  title: {
    color: palette.text,
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  muted: { color: palette.secondary, fontSize: 13 },
  iconButton: {
    width: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: { flex: 1 },
  content: { padding: 20, gap: 10 },
  group: {
    backgroundColor: palette.surface,
    borderRadius: 14,
    paddingHorizontal: 12,
  },
  empty: { color: palette.secondary, paddingVertical: 15 },
  separator: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.line,
  },
  artistRow: {
    minHeight: 67,
    alignItems: 'center',
    flexDirection: 'row',
    gap: 2,
    backgroundColor: palette.surface,
    paddingVertical: 5,
  },
  artistName: {
    flex: 1,
    color: palette.text,
    fontSize: 17,
    fontWeight: '600',
    paddingVertical: 7,
  },
  dock: {
    paddingHorizontal: 20,
    paddingTop: 10,
    gap: 8,
    backgroundColor: '#19181B',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.line,
  },
  buttonRow: { flexDirection: 'row', gap: 8 },
  button: {
    flexGrow: 1,
    flexBasis: 0,
    minHeight: 46,
    gap: 6,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: palette.control,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  buttonLabel: {
    color: palette.text,
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '650',
    textAlign: 'center',
  },
  primaryLabel: { color: '#2C1E19' },
  disabled: { opacity: 0.6 },
  undoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: palette.control,
    paddingLeft: 12,
    borderRadius: 10,
  },
  undoMessage: {
    flex: 1,
    paddingVertical: 6,
    color: palette.text,
    fontSize: 13,
  },
  undoButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  error: { color: palette.danger, fontSize: 14 },
  conflict: { gap: 8 },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  sheet: {
    gap: 7,
    maxHeight: '90%',
    flexShrink: 1,
    backgroundColor: '#232126',
    borderTopLeftRadius: 23,
    borderTopRightRadius: 23,
    paddingTop: 7,
  },
  sheetHeader: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  sheetTitle: { flex: 1, color: palette.text, fontSize: 18, fontWeight: '700' },
  searchField: { gap: 7, flexShrink: 0 },
  input: {
    minHeight: 46,
    color: palette.text,
    backgroundColor: palette.background,
    fontSize: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#514C54',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  results: { flexGrow: 0, flexShrink: 1 },
  resultContent: { paddingTop: 5 },
  searchStatus: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 46,
    paddingVertical: 7,
  },
  resultName: { flex: 1, color: palette.text, fontSize: 16 },
});
