import { localizedErrorMessage } from '../../shared/localization/errorMessage';
import { useLanguage, useTranslation } from '../../shared/localization/useLanguage';
import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  DeviceEventEmitter,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import CoverImage from '../../shared/media/CoverImage';
import {
  authFetch,
  SERVER_URL,
  parseApiErrorMessage,
} from '../../shared/api/api';
import { getTrackId, normalizeTrack } from '../../shared/domain/trackAdapter';
import { useTheme, useThemedStyles } from '../../shared/theme';
import { createTrackEditStyles } from './trackEditScreenStyles';
import ArtistCreditsEditor from '../../shared/components/ArtistCreditsEditor';

export default function TrackEditScreen({ route, navigation }) {
  const language = useLanguage();
  const translate = useTranslation();
  const { colors } = useTheme();
  const styles = useThemedStyles(createTrackEditStyles);
  const errorCopy = (message, key) => localizedErrorMessage(message, translate(key), language);
  const routeTrack = route?.params?.track;
  const track =
    normalizeTrack(routeTrack, { serverUrl: SERVER_URL }) || routeTrack || {};
  const trackId = getTrackId(routeTrack);

  const edited = useRef({});
  const mark = (field, setter) => (value) => { edited.current[field] = true; setter(value); };

  // Track field states
  const [title, setTitle] = useState(track.title || '');
  const [credits, setCredits] = useState(track);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const artist = credits.artist || '';
  const [album, setAlbum] = useState(track.album || '');
  const initialPosition =
    track.track_number !== undefined && track.track_number !== null && track.track_number !== ''
      ? String(track.track_number)
      : (track.album_track_position !== undefined && track.album_track_position !== null
          ? String(track.album_track_position)
          : '');
  const [albumPosition, setAlbumPosition] = useState(initialPosition);
  const [lyrics, setLyrics] = useState('');

  // Cover states
  const originalCover =
    track.coverArt ||
    (trackId !== null
      ? `${SERVER_URL}/api/cover/${encodeURIComponent(String(trackId))}`
      : null);
  const [coverPreview, setCoverPreview] = useState(originalCover);
  const [coverUrl, setCoverUrl] = useState(null);
  const [coverBase64, setCoverBase64] = useState(null);
  const [coverAction, setCoverAction] = useState('keep');

  // Internet metadata search states
  const [metadataQuery, setMetadataQuery] = useState(
    `${track.artist || ''} ${track.title || ''}`.trim(),
  );
  const [isSearchingMetadata, setIsSearchingMetadata] = useState(false);
  const [metadataResults, setMetadataResults] = useState([]);

  // Lyrics search states
  const [lyricsQuery, setLyricsQuery] = useState(
    `${track.artist || ''} ${track.title || ''}`.trim(),
  );
  const [isSearchingLyrics, setIsSearchingLyrics] = useState(false);
  const [lyricsResults, setLyricsResults] = useState([]);

  // Saving state
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (trackId === null) return;
    // Fetch fresh track details from server (album, lyrics, etc.)
    authFetch(`/api/tracks/${encodeURIComponent(String(trackId))}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          if (data.title && !edited.current.title) setTitle(data.title);
          if (!edited.current.credits) setCredits(normalizeTrack(data, { serverUrl: SERVER_URL }) || data);
          if (!edited.current.album && data.album && data.album !== 'Unknown Album')
            setAlbum(data.album);
          if (!edited.current.albumPosition) {
            const fetchedPos =
              data.track_number !== undefined && data.track_number !== null && data.track_number !== ''
                ? String(data.track_number)
                : (data.album_track_position !== undefined && data.album_track_position !== null
                    ? String(data.album_track_position)
                    : '');
            if (fetchedPos) setAlbumPosition(fetchedPos);
          }
          if (data.lyrics && !edited.current.lyrics) setLyrics(data.lyrics);
          if (data.coverArt && !edited.current.cover) {
            // Append timestamp to avoid cached image if refreshed
            setCoverPreview(data.coverArt);
          }
        }
      })
      .catch(() => {});
  }, [trackId]);

  // Pick cover from photo library ("добавить обложку сам")
  const handlePickImage = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          translate('permissionRequired'),
          translate('photoPermissionTrack'),
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        edited.current.cover = true;
        setCoverPreview(asset.uri);
        setCoverBase64(
          asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : null,
        );
        setCoverUrl(null);
        setCoverAction('replace');
      }
    } catch (e) {
      console.warn('Image picker error:', e);
      Alert.alert(translate('error'), translate('imagePickFailed'));
    }
  };

  // Revert cover to original
  const handleRevertCover = () => {
    edited.current.cover = true;
    setCoverPreview(originalCover);
    setCoverUrl(null);
    setCoverBase64(null);
    setCoverAction('keep');
  };

  // Remove cover
  const handleRemoveCover = () => {
    setCoverBase64(null);
    setCoverUrl(null);
    edited.current.cover = true;
    setCoverPreview(null);
    setCoverAction(coverAction === 'remove' ? 'keep' : 'remove');
  };

  // Search metadata from internet (iTunes / Deezer)
  const handleSearchMetadata = async () => {
    const q = metadataQuery.trim();
    if (!q) {
      Alert.alert(
        translate('emptyQuery'),
        translate('metadataSearchPrompt'),
      );
      return;
    }
    setIsSearchingMetadata(true);
    try {
      const res = await authFetch(
        `/api/metadata/search?q=${encodeURIComponent(q)}`,
      );
      if (res.ok) {
        const data = await res.json();
        setMetadataResults(data);
        if (!data || data.length === 0) {
          Alert.alert(translate('notFound'), translate('metadataNotFound'));
        }
      } else {
        const errData = await res.json().catch(() => ({}));
        Alert.alert(
          translate('error'),
          errorCopy(parseApiErrorMessage(errData), 'metadataSearchFailed'),
        );
      }
    } catch (e) {
      Alert.alert(translate('error'), translate('metadataSearchNetworkError'));
    } finally {
      setIsSearchingMetadata(false);
    }
  };

  // Apply downloaded metadata result
  const handleApplyMetadata = (result) => {
    if (result.title) mark('title', setTitle)(result.title);
    if (result.album) mark('album', setAlbum)(result.album);
    if (result.track_number) {
      mark('albumPosition', setAlbumPosition)(String(result.track_number));
    }
    if (result.cover_url) {
      edited.current.cover = true;
      setCoverPreview(result.cover_url);
      setCoverUrl(result.cover_url);
      setCoverBase64(null);
      setCoverAction('replace');
    }
    const combined = `${result.artist || ''} ${result.title || ''}`.trim();
    if (combined) {
      setLyricsQuery(combined);
    }
    setMetadataResults([]);
  };

  // Search lyrics from LRCLIB
  const handleSearchLyrics = async () => {
    const q = lyricsQuery.trim();
    if (!q) return;
    setIsSearchingLyrics(true);
    try {
      const res = await authFetch(
        `/api/lyrics/search?q=${encodeURIComponent(q)}`,
      );
      if (res.ok) {
        const data = await res.json();
        setLyricsResults(data || []);
      } else {
        const errData = await res.json().catch(() => ({}));
        Alert.alert(
          translate('error'),
          errorCopy(parseApiErrorMessage(errData), 'lyricsSearchFailed'),
        );
      }
    } catch (e) {
      Alert.alert(translate('error'), translate('lyricsSearchFailed'));
    } finally {
      setIsSearchingLyrics(false);
    }
  };

  // Apply chosen lyric
  const handleSelectLyric = (result) => {
    const best = result.syncedLyrics || result.plainLyrics || '';
    mark('lyrics', setLyrics)(best);
    setLyricsResults([]);
  };

  // Save all changes
  const handleSave = async () => {
    if (trackId === null) {
      Alert.alert(translate('error'), translate('invalidTrackId'));
      return;
    }
    if (!title.trim()) {
      Alert.alert(translate('error'), translate('trackTitleRequired'));
      return;
    }

    setIsSaving(true);
    try {
      const rawPos = albumPosition.trim();
      const posMatch = rawPos.match(/^\s*(\d+)/);
      const parsedPos = posMatch ? parseInt(posMatch[1], 10) : null;

      const payload = {
        title: title.trim(),
        album: album.trim() || 'Unknown Album',
        lyrics: lyrics || '',
        track_number: rawPos || null,
        album_track_position: parsedPos,
        cover_action: coverAction,
        cover_url: coverAction === 'replace' ? coverUrl : null,
        cover_base64: coverAction === 'replace' ? coverBase64 : null,
      };

      const res = await authFetch(
        `/api/tracks/${encodeURIComponent(String(trackId))}`,
        {
          method: 'PATCH',
          body: payload,
        },
      );

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(
          parseApiErrorMessage(errData, translate('updateTrackFailed')),
        );
      }

      // Notify rest of the app about update
      DeviceEventEmitter.emit('PUUK_TRACK_UPDATED', {
        ...track,
        ...credits,
        id: trackId,
        track_id: trackId,
        title: title.trim(),
        album: album.trim() || 'Unknown Album',
        track_number: rawPos || null,
        album_track_position: parsedPos,
        coverArt:
          coverAction === 'remove' ? null : coverPreview || track.coverArt,
      });

      Alert.alert(translate('success'), translate('trackUpdated'), [
        { text: translate('ok'), onPress: () => navigation.goBack() },
      ]);
    } catch (e) {
      const msg =
        e?.message ||
        (typeof e === 'string'
          ? e
          : parseApiErrorMessage(e, translate('updateTrackFailed')));
      Alert.alert(translate('error'), errorCopy(msg, 'updateTrackFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  const hasCustomCover = coverAction !== 'keep';

  // Delete track from library (irreversible: Qdrant vector, audio file, DB row)
  const handleDelete = () => {
    if (trackId === null) {
      Alert.alert(translate('error'), translate('invalidTrackId'));
      return;
    }
    Alert.alert(
      translate('deleteTrack'),
      translate('deleteTrackPrompt', { title: title.trim() || track.title }),
      [
        { text: translate('cancel'), style: 'cancel' },
        {
          text: translate('delete'),
          style: 'destructive',
          onPress: async () => {
            setIsDeleting(true);
            try {
              const res = await authFetch(
                `/api/tracks/${encodeURIComponent(String(trackId))}`,
                { method: 'DELETE' },
              );
              if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(
                  parseApiErrorMessage(errData, translate('deleteTrackFailed')),
                );
              }
              DeviceEventEmitter.emit('PUUK_TRACK_DELETED', {
                id: trackId,
                track_id: trackId,
              });
              navigation.goBack();
            } catch (e) {
              const msg =
                e?.message ||
                (typeof e === 'string'
                  ? e
                  : parseApiErrorMessage(e, translate('deleteTrackFailed')));
              Alert.alert(translate('error'), errorCopy(msg, 'deleteTrackFailed'));
            } finally {
              setIsDeleting(false);
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel={translate('back')}
          >
            <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {translate('editTrack')}
          </Text>
          <TouchableOpacity
            style={styles.deleteButton}
            onPress={handleDelete}
            disabled={isDeleting || isSaving}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={translate('deleteTrack')}
          >
            {isDeleting ? (
              <ActivityIndicator size="small" color={colors.danger} />
            ) : (
              <Ionicons name="trash-outline" size={22} color={colors.danger} />
            )}
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* ─── Cover Art Section ─── */}
          <View style={styles.coverSection}>
            <TouchableOpacity
              style={styles.coverImageWrapper}
              activeOpacity={0.85}
              onPress={handlePickImage}
              accessibilityRole="button"
              accessibilityLabel={translate('choosePhoto')}
            >
              {coverPreview ? (
                <CoverImage source={coverPreview} style={styles.coverImage} />
              ) : (
                <View style={styles.coverPlaceholder}>
                  <Ionicons
                    name="image-outline"
                    size={40}
                    color={colors.textTertiary}
                  />
                </View>
              )}
              <View style={styles.coverOverlayBadge}>
                <Ionicons name="camera" size={18} color={colors.textPrimary} />
              </View>
            </TouchableOpacity>

            <View style={styles.coverActionsRow}>
              <TouchableOpacity
                style={styles.coverActionButton}
                onPress={handlePickImage}
                activeOpacity={0.7}
                accessibilityRole="button"
              >
                <Ionicons name="image-outline" size={16} color={colors.accent} />
                <Text style={styles.coverActionText}>
                  {translate('choosePhoto')}
                </Text>
              </TouchableOpacity>

              {coverPreview && (
                <TouchableOpacity
                  style={styles.coverRevertButton}
                  onPress={handleRemoveCover}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                >
                  <Ionicons name="trash-outline" size={16} color={colors.danger} />
                  <Text style={styles.coverRemoveText}>
                    {translate('remove')}
                  </Text>
                </TouchableOpacity>
              )}

              {hasCustomCover && (
                <TouchableOpacity
                  style={styles.coverRevertButton}
                  onPress={handleRevertCover}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                >
                  <Ionicons
                    name="reload-outline"
                    size={16}
                    color={colors.textSecondary}
                  />
                  <Text style={styles.coverRevertText}>
                    {translate('reset')}
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            {coverAction === 'replace' && (
              <Text style={[styles.coverStatusText, { color: colors.accent }]}>
                {translate('newCoverReady')}
              </Text>
            )}
            {coverAction === 'remove' && (
              <Text style={[styles.coverStatusText, { color: colors.danger }]}>
                {translate('coverWillBeRemoved')}
              </Text>
            )}
          </View>

          {/* ─── Auto-fill Metadata from Internet ─── */}
          <View style={styles.cardSection}>
            <View style={styles.sectionHeaderRow}>
              <Ionicons name="globe-outline" size={18} color={colors.accent} />
              <Text style={styles.sectionTitle}>
                {translate('metadataAutofill')}
              </Text>
            </View>
            <Text style={styles.sectionSubtitle}>
              {translate('metadataAutofillDescription')}
            </Text>

            <View style={styles.searchRow}>
              <TextInput
                style={[styles.input, styles.inputFlex]}
                value={metadataQuery}
                onChangeText={setMetadataQuery}
                placeholder={translate('metadataPlaceholder')}
                placeholderTextColor={colors.textTertiary}
                autoCorrect={false}
              />
              <TouchableOpacity
                style={styles.searchButton}
                onPress={handleSearchMetadata}
                disabled={isSearchingMetadata}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={translate('find')}
              >
                {isSearchingMetadata ? (
                  <ActivityIndicator color={colors.onAccent} size="small" />
                ) : (
                  <Ionicons name="search" size={20} color={colors.onAccent} />
                )}
              </TouchableOpacity>
            </View>

            {metadataResults.length > 0 && (
              <View style={styles.resultsContainer}>
                <View style={styles.resultsHeader}>
                  <Text style={styles.resultsCountText}>
                    {translate('metadataMatches', {
                      count: metadataResults.length,
                    })}
                  </Text>
                  <TouchableOpacity
                    style={styles.closeResultsButton}
                    onPress={() => setMetadataResults([])}
                    accessibilityRole="button"
                  >
                    <Text style={styles.closeResultsText}>
                      {translate('close')}
                    </Text>
                  </TouchableOpacity>
                </View>

                {metadataResults.map((res, idx) => (
                  <TouchableOpacity
                    key={`meta-${idx}`}
                    style={styles.metadataResultItem}
                    activeOpacity={0.7}
                    onPress={() => handleApplyMetadata(res)}
                  >
                    <CoverImage
                      source={res.cover_url}
                      style={styles.resultThumb}
                    />
                    <View style={styles.resultInfo}>
                      <Text style={styles.resultTitle} numberOfLines={1}>
                        {res.title}
                      </Text>
                      <Text style={styles.resultMeta} numberOfLines={1}>
                        {res.artist} {res.album ? `• ${res.album}` : ''}{' '}
                        {res.year ? `(${res.year})` : ''}
                      </Text>
                    </View>
                    <View style={styles.applyBadge}>
                      <Text style={styles.applyBadgeText}>
                        {translate('apply')}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>

          {/* ─── Track Fields ─── */}
          <View style={styles.fieldsContainer}>
            <Text style={styles.label}>{translate('trackTitleLabel')}</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={mark('title', setTitle)}
              placeholder={translate('trackTitle')}
              placeholderTextColor={colors.textTertiary}
            />

            <Text style={styles.label}>{translate('artist')}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={translate('editArtists')}
              onPress={() => {
                edited.current.credits = true;
                setCreditsOpen(true);
              }}
              style={styles.input}
            >
              <Text style={styles.creditsValueText}>
                {translate('editCreditsFrom', {
                  artists: artist || translate('addArtists'),
                })}
              </Text>
            </TouchableOpacity>
            <ArtistCreditsEditor
              visible={creditsOpen}
              onClose={() => setCreditsOpen(false)}
              entity={credits}
              entityId={trackId}
              scope="track"
              onSaved={(dto) => {
                edited.current.credits = true;
                setCredits(dto);
                Alert.alert(
                  translate('saved'),
                  translate('creditsAlreadySaved'),
                );
              }}
            />

            <Text style={styles.label}>{translate('album')}</Text>
            <TextInput
              style={styles.input}
              value={album}
              onChangeText={mark('album', setAlbum)}
              placeholder={translate('albumName')}
              placeholderTextColor={colors.textTertiary}
            />

            <Text style={styles.label}>{translate('albumPosition')}</Text>
            <TextInput
              style={styles.input}
              value={albumPosition}
              onChangeText={mark('albumPosition', setAlbumPosition)}
              placeholder={translate('albumPositionPlaceholder')}
              placeholderTextColor={colors.textTertiary}
              keyboardType="numbers-and-punctuation"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          {/* ─── Lyrics Section ─── */}
          <View style={styles.cardSection}>
            <View style={styles.sectionHeaderRow}>
              <Ionicons
                name="musical-notes-outline"
                size={18}
                color={colors.accent}
              />
              <Text style={styles.sectionTitle}>
                {translate('lyricsSource')}
              </Text>
            </View>

            <View style={styles.searchRow}>
              <TextInput
                style={[styles.input, styles.inputFlex]}
                value={lyricsQuery}
                onChangeText={setLyricsQuery}
                placeholder={translate('lyricsSearchPlaceholder')}
                placeholderTextColor={colors.textTertiary}
                autoCorrect={false}
              />
              <TouchableOpacity
                style={styles.searchButton}
                onPress={handleSearchLyrics}
                disabled={isSearchingLyrics}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={translate('find')}
              >
                {isSearchingLyrics ? (
                  <ActivityIndicator color={colors.onAccent} size="small" />
                ) : (
                  <Ionicons name="search" size={20} color={colors.onAccent} />
                )}
              </TouchableOpacity>
            </View>

            {lyricsResults.length > 0 && (
              <View style={styles.resultsContainer}>
                {lyricsResults.slice(0, 5).map((res, idx) => (
                  <TouchableOpacity
                    key={`lyric-${idx}`}
                    style={styles.resultItem}
                    onPress={() => handleSelectLyric(res)}
                  >
                    <Text style={styles.resultTitle}>
                      {res.trackName} - {res.artistName}
                    </Text>
                    <Text style={styles.resultMeta}>
                      [
                      {res.syncedLyrics
                        ? translate('syncedLyrics')
                        : translate('plainLyrics')}
                      ] {res.albumName}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <Text style={[styles.label, styles.lyricsLabel]}>
              {translate('lyricsInput')}
            </Text>
            <TextInput
              style={styles.textArea}
              value={lyrics}
              onChangeText={mark('lyrics', setLyrics)}
              multiline
              placeholder={translate('lyricsEmpty')}
              placeholderTextColor={colors.textTertiary}
              textAlignVertical="top"
            />
          </View>

          {/* ─── Save Button ─── */}
          <TouchableOpacity
            style={[styles.saveButton, isSaving && styles.saveButtonDisabled]}
            onPress={handleSave}
            disabled={isSaving}
            activeOpacity={0.85}
            accessibilityRole="button"
          >
            {isSaving ? (
              <ActivityIndicator color={colors.onAccent} size="small" />
            ) : (
              <Text style={styles.saveButtonText}>
                {translate('saveChanges')}
              </Text>
            )}
          </TouchableOpacity>

          <View style={styles.bottomSpacer} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
