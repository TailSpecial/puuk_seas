import { TrackCard, type TrackAction } from '../common/TrackCard';
import React, { useMemo } from 'react';
import { Play, Shuffle, Music2, Loader2 } from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import type { Track } from '../../types/track';
import { SortableTracklist } from '../playlists/SortableTracklist';
import styles from './CollectionDetail.module.css';
import { AuthorizedImage } from '../common/AuthorizedImage';

function pluralTracks(count: number): string {
  if (count % 10 === 1 && count % 100 !== 11) return `${count} трек`;
  if ([2, 3, 4].includes(count % 10) && ![12, 13, 14].includes(count % 100)) {
    return `${count} трека`;
  }
  return `${count} треков`;
}

/* ============================================================
   Tracklist — right-hand column, numbered rows like the mockup
   ============================================================ */

interface TracklistProps {
  tracks: Track[];
  isLoading?: boolean;
  emptyLabel?: string;
  numbered?: boolean;
  getActions?: (track: Track) => TrackAction[];
}

export const Tracklist: React.FC<TracklistProps> = ({
  tracks,
  isLoading,
  emptyLabel = 'Пусто',
  numbered, getActions,
}) => {
  const play = (track: Track, index: number) => {
    const player = usePlayerStore.getState();
    if (player.isShuffled) player.toggleShuffle();
    void player.playTrack(track, tracks, 'collection', index);
  };

  if (isLoading) {
    return (
      <div className={styles.tracklistState}>
        <Loader2 size={16} className={styles.spinner} />
        <span>Загрузка треков…</span>
      </div>
    );
  }

  if (tracks.length === 0) {
    return (
      <div className={styles.tracklistState}>
        <Music2 size={18} />
        <span>{emptyLabel}</span>
      </div>
    );
  }

  return (
    <ol className={styles.tracklist}>
      {tracks.map((track, index) => (
        <li key={track.playlist_entry_id ?? `${track.id}-${index}`}>
          <TrackCard track={track} number={numbered ? track.track_number?.toString().split('/')[0] || index + 1 : undefined}
            onPlay={() => play(track, index)} extraActions={getActions?.(track)} showDuration />
        </li>
      ))}
    </ol>
  );
};

/* ============================================================
   Cover — CD jewel case visual, fed by the collection artwork
   ============================================================ */

interface CoverProps {
  coverUrl?: string;
}

const Cover: React.FC<CoverProps> = ({ coverUrl }) => {
  return (
    <div className={`${styles.coverBase} ${styles.coverHero}`}>
      {coverUrl ? (
        <AuthorizedImage src={coverUrl} alt="" className={styles.coverImg} />
      ) : (
        <div className={styles.coverFallback}>
          <Music2 size={44} />
        </div>
      )}
    </div>
  );
};

/* ============================================================
   CollectionDetail — the two-column stage from the reference
   ============================================================ */

export interface CollectionDetailProps {
  name: string;
  numbered?: boolean;
  subtitle?: string;
  coverUrl?: string;
  tracks: Track[];
  isLoading?: boolean;
  emptyLabel?: string;
  /** Extra controls rendered next to the collection title (e.g. actions menu) */
  headerActions?: React.ReactNode;
  /** Owner-only: optimistic removal of a track from a saved playlist */
  canRemoveTracks?: boolean;
  onRemoveTrack?: (track: Track) => void;
  /** Owner-only: drag-and-drop reorder of a saved playlist */
  canReorder?: boolean;
  playlistId?: string;
}

export const CollectionDetail: React.FC<CollectionDetailProps> = ({
  name, numbered,
  subtitle,
  coverUrl,
  tracks,
  isLoading,
  emptyLabel,
  headerActions,
  canRemoveTracks,
  onRemoveTrack,
  canReorder,
  playlistId,
}) => {
  const playTrack = usePlayerStore((state) => state.playTrack);
  const toggleShuffle = usePlayerStore((state) => state.toggleShuffle);
  const isShuffled = usePlayerStore((state) => state.isShuffled);

  const totalDuration = useMemo(() => {
    const sum = tracks.reduce((acc, t) => acc + (t.duration || 0), 0);
    if (!sum) return null;
    const hours = Math.floor(sum / 3600);
    const mins = Math.round((sum % 3600) / 60);
    return hours > 0 ? `${hours} ч ${mins} мин` : `${mins} мин`;
  }, [tracks]);

  const handlePlay = () => {
    if (tracks.length === 0) return;
    if (isShuffled) toggleShuffle();
    playTrack(tracks[0], tracks, 'collection');
  };

  const handleShuffle = () => {
    if (tracks.length === 0) return;
    toggleShuffle();
    const randomIndex = Math.floor(Math.random() * tracks.length);
    playTrack(tracks[randomIndex], tracks, 'collection');
  };

  const getActions = (track: Track): TrackAction[] => canRemoveTracks && onRemoveTrack
    ? [{ label: 'Удалить из плейлиста', run: () => onRemoveTrack(track) }] : [];

  return (
    <div className={styles.detailStage}>
      <aside className={styles.detailRail}>
        <Cover coverUrl={coverUrl} />

        <div className={styles.detailTitleRow}>
          <h2 className={styles.detailTitle} title={name}>
            {name}
          </h2>
          {headerActions}
        </div>

        <p className={styles.detailSubtitle}>
          <span>{pluralTracks(tracks.length)}</span>
          {totalDuration && (
            <>
              <span className={styles.detailDot}>·</span>
              <span>{totalDuration}</span>
            </>
          )}
          {subtitle && (
            <>
              <span className={styles.detailDot}>·</span>
              <span>{subtitle}</span>
            </>
          )}
        </p>

        <div className={styles.transportRow}>
          <button
            type="button"
            className={styles.playBtn}
            onClick={handlePlay}
            disabled={tracks.length === 0}
          >
            <Play size={15} fill="currentColor" />
            <span>Воспроизвести</span>
          </button>

          <button
            type="button"
            className={`${styles.shuffleBtn} ${isShuffled ? styles.shuffleBtnActive : ''}`}
            onClick={handleShuffle}
            disabled={tracks.length === 0}
          >
            <Shuffle size={15} />
            <span>Перемешать</span>
          </button>
        </div>
      </aside>

      <section className={styles.detailTracklistCol}>
        {canReorder && playlistId ? (
          <SortableTracklist
            tracks={tracks}
            playlistId={playlistId}
            getActions={getActions}
          />
        ) : (
          <Tracklist
            numbered={numbered}
            tracks={tracks}
            isLoading={isLoading}
            emptyLabel={emptyLabel}
            getActions={getActions}
          />
        )}
      </section>
    </div>
  );
};
