import React, { useState } from 'react';
import { Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useLanguage, useTranslation } from '../../shared/localization/useLanguage';
import { artistSourceLabel } from '../../shared/localization/artistSource';

export default function ArtistProfileInfo({ profile }) {
  const language = useLanguage();
  const translate = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const bio = language === 'ru'
    ? profile.biography_ru || profile.biography
    : profile.biography || profile.biography_ru;
  const details = [profile.genre, profile.origin].filter(Boolean).join(' · ');
  const longBio = bio?.length > 360;
  const source = artistSourceLabel({ provider: profile.provider }, translate);
  const sourceUrl = /^https:\/\/(?:(?:ru|en)\.wikipedia\.org\/\?curid=|music\.apple\.com\/us\/artist\/)\d+$/.test(profile.source_url)
    ? profile.source_url
    : null;
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>{translate('aboutArtist')}</Text>
      <Text style={styles.title}>{profile.title}</Text>
      {details ? <Text style={styles.details}>{details}</Text> : null}
      {bio ? <Text style={styles.body}>{longBio && !expanded ? bio.slice(0, 360).trimEnd() + '…' : bio}</Text> : null}
      {longBio && (
        <TouchableOpacity style={styles.toggle} accessibilityRole="button"
          accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)}>
          <Text style={styles.title}>{translate(expanded ? 'collapseBiography' : 'fullBiography')}</Text>
        </TouchableOpacity>
      )}
      {sourceUrl ? (
        <TouchableOpacity style={styles.toggle} accessibilityRole="link"
          onPress={() => { Linking.openURL(sourceUrl).catch(() => {}); }}>
          <Text style={styles.details}>{source}</Text>
        </TouchableOpacity>
      ) : <Text style={styles.details}>{source}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { alignSelf: 'stretch', marginTop: 16, gap: 5 },
  heading: { color: '#fff', fontSize: 20, fontWeight: '700' },
  title: { color: '#fff', fontSize: 15, fontWeight: '600' },
  details: { color: '#aaa', fontSize: 13 },
  body: { color: '#eee', fontSize: 15, lineHeight: 21 },
  toggle: { justifyContent: 'center', minHeight: 44 },
});
