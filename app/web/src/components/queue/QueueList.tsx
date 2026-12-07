import { TrackCard } from '../common/TrackCard';
import React from 'react';
import { Trash2, Music } from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import styles from './QueueList.module.css';

export const QueueList: React.FC = () => {
  const queue = usePlayerStore((state) => state.queue);
  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const currentIndex = usePlayerStore(s => s.currentTrackIndex);
  const playTrack = usePlayerStore((state) => state.playTrack);
  const removeFromQueue = usePlayerStore((state) => state.removeFromQueue);

  if (queue.length === 0) {
    return (
      <div className={styles.emptyWrap}>
        <Music size={28} className={styles.emptyIcon} />
        <span className={styles.emptyTitle}>Очередь воспроизведения пуста</span>
        <span className={styles.emptySubtitle}>Добавьте треки из каталога или альбома</span>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <div className={styles.trackList}>
        {queue.map((track, index) => (
          <TrackCard key={`${track.id}-${index}`} track={track} selected={index === currentIndex && currentTrack?.id === track.id}
            onPlay={() => void playTrack(track, undefined, undefined, index)} showDuration
            extraActions={[{ label: 'Удалить из очереди', run: () => removeFromQueue(index) }]} />
        ))}
      </div>
    </div>
  );
};

export const ClearQueueButton: React.FC = () => {
  const queue = usePlayerStore((state) => state.queue);
  const clearQueue = usePlayerStore((state) => state.clearQueue);

  if (queue.length === 0) return null;

  return (
    <button
      type="button"
      className={styles.clearBtn}
      onClick={clearQueue}
      title="Очистить очередь"
    >
      <Trash2 size={13} />
      <span>Очистить</span>
    </button>
  );
};
