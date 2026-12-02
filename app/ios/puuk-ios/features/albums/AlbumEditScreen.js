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
  StyleSheet,
  DeviceEventEmitter,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import CoverImage from '../../shared/media/CoverImage';
import { authFetch, parseApiErrorMessage } from '../../shared/api/api';
import { normalizeAlbum } from '../../shared/domain/artistCredits';
import ArtistCreditsEditor from '../../shared/components/ArtistCreditsEditor';
import { useTheme, useThemedStyles } from '../../shared/theme';

const createStyles = ({ colors, radii, spacing, typography }) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 52,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xxs,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    backButton: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: spacing.xs,
    },
    headerTitle: {
      ...typography.headline,
      color: colors.textPrimary,
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: spacing.gutter,
      paddingTop: spacing.md,
      gap: spacing.md,
      paddingBottom: 80,
    },
    warningBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      padding: spacing.sm,
      borderRadius: radii.md,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
    },
    warningText: {
      ...typography.footnote,
      color: colors.textSecondary,
      flex: 1,
    },
    fieldGroup: {
      gap: spacing.xs,
    },
    label: {
      ...typography.footnote,
      color: colors.textSecondary,
      fontWeight: '600',
    },
    input: {
      minHeight: 46,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.sm,
      borderRadius: radii.sm,
      backgroundColor: colors.surfaceRaised,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.glassBorder,
      ...typography.body,
      color: colors.textPrimary,
      justifyContent: 'center',
    },
    creditsValueText: {
      ...typography.body,
      color: colors.textPrimary,
    },
    coverSection: {
      alignItems: 'center',
      gap: spacing.md,
      marginTop: spacing.xs,
    },
    coverWrapper: {
      width: 200,
      height: 200,
      borderRadius: radii.artworkLarge,
      overflow: 'hidden',
      backgroundColor: colors.surfaceRaised,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
    },
    coverImage: {
      width: '100%',
      height: '100%',
    },
    coverPlaceholder: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    coverButtons: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    coverBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      minHeight: 44,
      paddingHorizontal: spacing.md,
      borderRadius: radii.full,
      backgroundColor: colors.surfaceRaised,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
    },
    coverBtnText: {
      ...typography.footnote,
      color: colors.textPrimary,
      fontWeight: '600',
    },
    coverBtnDangerText: {
      ...typography.footnote,
      color: colors.danger,
      fontWeight: '600',
    },
    saveButton: {
      minHeight: 50,
      borderRadius: radii.full,
      backgroundColor: colors.accent,
      justifyContent: 'center',
      alignItems: 'center',
      marginTop: spacing.xs,
    },
    saveButtonDisabled: {
      opacity: 0.6,
    },
    saveButtonText: {
      ...typography.headline,
      color: colors.onAccent,
      fontWeight: '700',
    },
  });

export default function AlbumEditScreen({ route, navigation }) {
  const language = useLanguage();
  const translate = useTranslation();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { albumId, album: initialAlbum } = route.params;

  const edited = useRef({});
  const mark = (field, setter) => (value) => {
    edited.current[field] = true;
    setter(value);
  };
  const [title, setTitle] = useState(initialAlbum?.title || '');
  const [credits, setCredits] = useState(normalizeAlbum(initialAlbum));
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [year, setYear] = useState(
    initialAlbum?.year ? String(initialAlbum.year) : '',
  );

  const [coverAction, setCoverAction] = useState('keep');
  const [coverPreview, setCoverPreview] = useState(
    initialAlbum?.coverArt || null,
  );
  const [coverBase64, setCoverBase64] = useState(null);

  const [trackCount, setTrackCount] = useState(initialAlbum?.track_count || 0);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    authFetch(`/api/albums/${albumId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || !data.album) return;
        const a = data.album;
        if (!edited.current.title) setTitle(a.title || '');
        if (!edited.current.credits) setCredits(normalizeAlbum(a));
        if (!edited.current.year) setYear(a.year ? String(a.year) : '');
        if (!edited.current.cover) setCoverPreview(a.coverArt || null);
        setTrackCount(a.track_count || (data.tracks ? data.tracks.length : 0));
      })
      .catch(() => {});
  }, [albumId]);

  const handlePickCover = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        translate('permissionRequired'),
        translate('photoPermission'),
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
      setCoverAction('replace');
    }
  };

  const handleRemoveCover = () => {
    setCoverBase64(null);
    edited.current.cover = true;
    setCoverPreview(null);
    setCoverAction(coverAction === 'remove' ? 'keep' : 'remove');
  };

  const handleSave = async () => {
    if (!title.trim()) {
      Alert.alert(translate('error'), translate('albumTitleRequired'));
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        title: title.trim(),
        year: year.trim() || null,
        cover_action: coverAction,
        cover_base64: coverAction === 'replace' ? coverBase64 : null,
      };

      const res = await authFetch(`/api/albums/${albumId}`, {
        method: 'PATCH',
        body: payload,
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(
          parseApiErrorMessage(errData, translate('albumUpdateFailed')),
        );
      }

      const result = await res.json();
      DeviceEventEmitter.emit('PUUK_ALBUM_UPDATED', {
        previousAlbumId: Number(albumId),
        album: result.album,
      });

      if (result.status === 'partial') {
        Alert.alert(
          translate('partiallySaved'),
          translate('albumTracksUpdateFailed', {
            tracks: translate('trackCount', {
              count: result.failed_tracks?.length || 0,
            }),
          }),
          [{ text: translate('ok'), onPress: () => navigation.goBack() }],
        );
      } else {
        Alert.alert(
          translate('done'),
          result.merged
            ? translate('albumsMerged')
            : translate('albumUpdated'),
          [{ text: translate('ok'), onPress: () => navigation.goBack() }],
        );
      }
    } catch (e) {
      const msg =
        e?.message ||
        (typeof e === 'string'
          ? e
          : parseApiErrorMessage(e, translate('albumUpdateFailed')));
      Alert.alert(
        translate('error'),
        localizedErrorMessage(msg, translate('albumUpdateFailed'), language),
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel={translate('back')}
          >
            <Ionicons
              name="chevron-back"
              size={26}
              color={colors.textPrimary}
            />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {translate('editAlbum')}
          </Text>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.warningBox}>
            <Ionicons
              name="information-circle-outline"
              size={18}
              color={colors.accent}
            />
            <Text style={styles.warningText}>
              {translate('albumTagWriteHint', {
                count: trackCount > 0 ? ` (${trackCount})` : '',
              })}
            </Text>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>{translate('albumTitleLabel')}</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={mark('title', setTitle)}
              placeholder={translate('albumTitle')}
              placeholderTextColor={colors.textTertiary}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>{translate('albumArtists')}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={translate('editArtists')}
              style={styles.input}
              onPress={() => {
                edited.current.credits = true;
                setCreditsOpen(true);
              }}
            >
              <Text style={styles.creditsValueText}>
                {translate('editCreditsFrom', {
                  artists:
                    credits?.artists?.map((a) => a.name).join(', ') ||
                    translate('addArtists'),
                })}
              </Text>
            </TouchableOpacity>
            <ArtistCreditsEditor
              visible={creditsOpen}
              onClose={() => setCreditsOpen(false)}
              entity={credits}
              entityId={albumId}
              scope="album"
              onSaved={(dto) => {
                edited.current.credits = true;
                setCredits(normalizeAlbum(dto));
                Alert.alert(
                  translate('saved'),
                  translate('creditsAlreadySaved'),
                );
              }}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>{translate('year')}</Text>
            <TextInput
              style={styles.input}
              value={year}
              onChangeText={mark('year', setYear)}
              placeholder="1997"
              placeholderTextColor={colors.textTertiary}
              keyboardType="numbers-and-punctuation"
            />
          </View>

          <View style={styles.coverSection}>
            <TouchableOpacity
              style={styles.coverWrapper}
              activeOpacity={0.85}
              onPress={handlePickCover}
              accessibilityRole="button"
              accessibilityLabel={translate('choose')}
            >
              {coverPreview ? (
                <CoverImage source={coverPreview} style={styles.coverImage} />
              ) : (
                <View style={styles.coverPlaceholder}>
                  <Ionicons
                    name="image-outline"
                    size={36}
                    color={colors.textTertiary}
                  />
                </View>
              )}
            </TouchableOpacity>

            <View style={styles.coverButtons}>
              <TouchableOpacity
                style={styles.coverBtn}
                onPress={handlePickCover}
                accessibilityRole="button"
              >
                <Ionicons
                  name="image-outline"
                  size={16}
                  color={colors.textPrimary}
                />
                <Text style={styles.coverBtnText}>{translate('choose')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.coverBtn}
                onPress={handleRemoveCover}
                accessibilityRole="button"
              >
                <Ionicons
                  name="trash-outline"
                  size={16}
                  color={colors.danger}
                />
                <Text style={styles.coverBtnDangerText}>
                  {translate('remove')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.saveButton, isSaving && styles.saveButtonDisabled]}
            onPress={handleSave}
            disabled={isSaving}
            activeOpacity={0.85}
            accessibilityRole="button"
          >
            {isSaving ? (
              <ActivityIndicator color={colors.onAccent} />
            ) : (
              <Text style={styles.saveButtonText}>
                {translate('saveAlbum')}
              </Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
