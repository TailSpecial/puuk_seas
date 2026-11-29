import React from 'react';
import EntityPreviewMenu from './EntityPreviewMenu';
import {
  SHARE_LINKS_ENABLED,
  presentShareEntity,
} from '../../utils/shareLinks';

const albumActions = [
  { id: 'open', title: 'Открыть альбом', image: 'arrow.up.right' },
  ...(SHARE_LINKS_ENABLED
    ? [{ id: 'share', title: 'Поделиться', image: 'square.and.arrow.up' }]
    : []),
];

export default function AlbumPreviewMenu({ album, ...rowProps }) {
  return (
    <EntityPreviewMenu
      {...rowProps}
      actions={albumActions}
      preview={{
        title: album.title || 'Unknown Album',
        subtitle: album.album_artist || album.artist,
        detail: album.year ? String(album.year) : undefined,
        symbol: 'opticaldisc',
      }}
      onSelect={(action) => {
        if (action === 'share') presentShareEntity(album, 'album');
      }}
    />
  );
}
