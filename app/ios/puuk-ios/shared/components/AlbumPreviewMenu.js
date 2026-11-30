import { useTranslation } from '../localization/useLanguage';
import { musicLabel } from '../localization/musicLabel';
import React from 'react';
import EntityPreviewMenu from './EntityPreviewMenu';
import {
  SHARE_LINKS_ENABLED,
  presentShareEntity,
} from '../../utils/shareLinks';

export default function AlbumPreviewMenu({ album, ...rowProps }) {
  const translate = useTranslation();
  const albumActions = [
    { id: 'open', title: translate('openAlbum'), image: 'arrow.up.right' },
    ...(SHARE_LINKS_ENABLED
      ? [{ id: 'share', title: translate('share'), image: 'square.and.arrow.up' }]
      : []),
  ];
  return (
    <EntityPreviewMenu
      {...rowProps}
      actions={albumActions}
      preview={{
        title: musicLabel(album.title, translate) || translate('unknownAlbum'),
        subtitle: musicLabel(album.album_artist || album.artist, translate),
        detail: album.year ? String(album.year) : undefined,
        symbol: 'opticaldisc',
      }}
      onSelect={(action) => {
        if (action === 'share') presentShareEntity(album, 'album');
      }}
    />
  );
}
