import { Alert } from 'react-native';
import { authFetch, SERVER_URL } from '../../shared/api/api';
import { removeCachedCatalog } from '../../shared/api/apiCache';

export const playlistManagementActions = [
  { id: 'rename', label: 'rename', image: 'pencil' },
  { id: 'delete', label: 'deletePlaylist', image: 'trash', attributes: { destructive: true } },
];

export function presentPlaylistManagement(playlist, action, { translate, userId, onChange }) {
  const path = `/api/playlists/${encodeURIComponent(String(playlist.id))}`;
  const mutate = async (options, errorLabel, name) => {
    try {
      const response = await authFetch(path, options);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      await removeCachedCatalog('playlists', { userId, serverUrl: SERVER_URL }).catch(() => {});
      onChange(action, name);
    } catch {
      Alert.alert(translate('error'), translate(errorLabel));
    }
  };
  if (action === 'rename') {
    Alert.prompt(
      translate('rename'),
      translate('renamePlaylistPrompt'),
      [
        { text: translate('cancel'), style: 'cancel' },
        {
          text: translate('save'),
          onPress: (value) => {
            const name = value?.trim();
            if (name) return mutate({ method: 'PATCH', body: { name } }, 'updatePlaylistFailed', name);
          },
        },
      ],
      'plain-text',
      playlist.name,
    );
  } else if (action === 'delete') {
    Alert.alert(
      translate('deletePlaylistQuestion'),
      translate('deletePlaylistPrompt', { name: playlist.name }),
      [
        { text: translate('cancel'), style: 'cancel' },
        {
          text: translate('delete'),
          style: 'destructive',
          onPress: () => mutate({ method: 'DELETE' }, 'deletePlaylistFailed'),
        },
      ],
    );
  }
}
