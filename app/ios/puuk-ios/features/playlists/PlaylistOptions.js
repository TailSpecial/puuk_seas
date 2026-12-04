import React from 'react';
import { ActionSheetIOS, Alert, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MenuView } from '@react-native-menu/menu';
import { hasNativePreviewMenu } from '../../shared/components/EntityPreviewMenu';
import { useTranslation } from '../../shared/localization/useLanguage';

export default function PlaylistOptions({ title, actions, onSelect }) {
  const translate = useTranslation();
  if (!actions.length) return null;
  const label = translate('actionsFor', { title });
  const items = actions.map(({ label: key, ...action }) => ({ ...action, title: translate(key) }));
  const icon = <Ionicons name="ellipsis-horizontal" size={23} color="#fff" />;

  if (hasNativePreviewMenu()) {
    return (
      <MenuView actions={items} themeVariant="dark" shouldOpenOnLongPress={false}
        onPressAction={({ nativeEvent }) => onSelect(nativeEvent.event)}
      >
        <View style={styles.button} accessibilityRole="button" accessibilityLabel={label}>
          {icon}
        </View>
      </MenuView>
    );
  }
  const open = () => {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions({
        title,
        options: [translate('cancel'), ...items.map((item) => item.title)],
        cancelButtonIndex: 0,
        destructiveButtonIndex: items.flatMap((item, index) => item.attributes?.destructive ? [index + 1] : []),
        userInterfaceStyle: 'dark',
      }, (index) => {
        const action = items[index - 1];
        if (action) onSelect(action.id);
      });
    } else {
      Alert.alert(title, undefined, [
        ...items.map((item) => ({
          text: item.title,
          style: item.attributes?.destructive ? 'destructive' : 'default',
          onPress: () => onSelect(item.id),
        })),
        { text: translate('cancel'), style: 'cancel' },
      ], { cancelable: true });
    }
  };
  return (
    <TouchableOpacity style={styles.button} accessibilityRole="button" accessibilityLabel={label} onPress={open}>
      {icon}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
