import { TrackCard } from '../../common/TrackCard';
import type { Track } from '../../../types/track';
import styles from '../HomeScreen.module.css';

export function RecommendationShelf({ tracks, onTrackClick }: { tracks: Track[]; onTrackClick: (track: Track) => void }) {
  return (
    <section className={styles.recommendationShelf}>
      <h3 className={styles.shelfTitle}>Вам может понравиться</h3>
      <div className={styles.shelfCardsContainer}>
        {tracks.map(track => <TrackCard key={track.id} track={track} onPlay={onTrackClick} />)}
      </div>
    </section>
  );
}
