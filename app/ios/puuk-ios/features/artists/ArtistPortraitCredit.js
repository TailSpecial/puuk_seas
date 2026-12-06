import React from 'react';
import { Linking, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { useTranslation } from '../../shared/localization/useLanguage';

const catalogLinks = [
  [/^https:\/\/www\.deezer\.com\/artist\/\d+$/, 'Deezer'],
  [/^https:\/\/music\.apple\.com\/us\/artist\/\d+$/, 'Apple Music'],
  [/^https:\/\/open\.spotify\.com\/artist\/[A-Za-z0-9]{22}$/, 'Spotify'],
  [/^https:\/\/soundcloud\.com\/[A-Za-z0-9_-]+$/, 'SoundCloud'],
];

export default function ArtistPortraitCredit({ credit }) {
  const translate = useTranslation();
  const isCommons = /^https:\/\/commons\.wikimedia\.org\/\?curid=\d+$/.test(credit?.url);
  const source = catalogLinks.find(([pattern]) => pattern.test(credit?.url))?.[1];
  if (!isCommons && !source) return null;

  return (
    <TouchableOpacity accessibilityRole="link" style={styles.link}
      onPress={() => { Linking.openURL(credit.url).catch(() => {}); }}>
      <Text style={styles.label}>
        {isCommons
          ? translate('artistPhotoCredit', { author: credit.author, license: credit.license })
          : translate('artistPhotoSource', { source })}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  link: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 },
  label: { color: '#b8b8bd', fontSize: 12, textAlign: 'center' },
});
