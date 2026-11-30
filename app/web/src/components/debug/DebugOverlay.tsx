import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Activity, Cpu, Disc, Volume2, AlignLeft, RefreshCw, Waves } from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { WAVE_MAX_BUFFER_SIZE } from '../../store/waveQueue';
import { audioEngine } from '../../engine/AudioEngine';
import styles from './DebugOverlay.module.css';

interface LoudnessSnapshot {
  webAudio: string;
  appliedGainDb: number;
  effectiveGain: number;
  degraded: boolean;
}

function readLoudnessSnapshot(): LoudnessSnapshot {
  return {
    webAudio: audioEngine.getWebAudioStatus(),
    appliedGainDb: audioEngine.getNormalizationGainDb(),
    effectiveGain: audioEngine.getEffectiveGain(),
    degraded: audioEngine.isNormalizationDegraded(),
  };
}

const statusLabels: Readonly<Record<string, string>> = {
  active: 'Активна',
  analyzed: 'Готово',
  closed: 'Закрыт',
  error: 'Ошибка',
  failed: 'Ошибка анализа',
  idle: 'Ожидание',
  interrupted: 'Прерван',
  loading: 'Загрузка',
  paused: 'Пауза',
  pending: 'В очереди',
  playing: 'Воспроизведение',
  processing: 'Анализ',
  running: 'Работает',
  suspended: 'Приостановлен',
  unavailable: 'Недоступна',
};

export const DebugOverlay: React.FC = () => {
  const isDebugOpen = usePlayerStore((state) => state.isDebugOpen);
  const setIsDebugOpen = usePlayerStore((state) => state.setIsDebugOpen);
  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const status = usePlayerStore((state) => state.status);
  const currentTime = usePlayerStore((state) => state.isDebugOpen ? state.currentTime : 0);
  const duration = usePlayerStore((state) => state.duration);
  const volume = usePlayerStore((state) => state.volume);
  const queue = usePlayerStore((state) => state.queue);
  const currentTrackIndex = usePlayerStore((state) => state.currentTrackIndex);
  const isWaveActive = usePlayerStore((state) => state.isWaveActive);
  const isWaveLoading = usePlayerStore((state) => state.isWaveLoading);
  const wavePlayedIds = usePlayerStore((state) => state.wavePlayedIds);
  const lyrics = usePlayerStore((state) => state.lyrics);

  const [audioContextState, setAudioContextState] = useState('unknown');
  const [loudness, setLoudness] = useState<LoudnessSnapshot>(() => readLoudnessSnapshot());

  const upcomingBufferCount = React.useMemo(() => {
    if (!isDebugOpen) return 0;
    const played = new Set(wavePlayedIds);
    return queue.slice(currentTrackIndex + 1).filter(track => track?.id && !played.has(track.id)).length;
  }, [queue, currentTrackIndex, wavePlayedIds, isDebugOpen]);

  useEffect(() => {
    if (isDebugOpen) {
      const refresh = () => {
        setAudioContextState(audioEngine.getAudioContextState());
        setLoudness(readLoudnessSnapshot());
      };
      refresh();
      const interval = setInterval(refresh, 500);
      return () => clearInterval(interval);
    }
  }, [isDebugOpen]);

  return (
    <AnimatePresence>
      {isDebugOpen && (
        <motion.aside
          className={styles.debugPanel}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 20 }}
          transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
          role="dialog"
          aria-label="Диагностика звука"
        >
          <header className={styles.header}>
            <div className={styles.titleRow}>
              <Activity size={16} className={styles.headerIcon} />
              <span className={styles.title}>Диагностика воспроизведения</span>
            </div>
            <button
              type="button"
              className={styles.closeBtn}
              onClick={() => setIsDebugOpen(false)}
              aria-label="Закрыть панель отладки"
            >
              <X size={16} />
            </button>
          </header>

          <div className={styles.contentGrid}>
            <div className={styles.section}>
              <div className={styles.sectionTitle}>
                <Cpu size={14} />
                <span>Схема обработки звука</span>
              </div>
              <div className={styles.statsRow}>
                <span className={styles.statLabel}>Состояние аудиоконтекста</span>
                <span className={`${styles.statValue} ${styles.highlight}`}>
                  {statusLabels[audioContextState] ?? '—'}
                </span>
              </div>
              <div className={styles.statsRow}>
                <span className={styles.statLabel}>Спектральный анализ</span>
                <span className={styles.statValue}>128 полос</span>
              </div>
              <div className={styles.statsRow}>
                <span className={styles.statLabel}>Цепочка обработки</span>
                <span className={styles.statValue}>Источник → усиление → анализ → вывод</span>
              </div>
            </div>

            <div className={styles.section}>
              <div className={styles.sectionTitle}>
                <Disc size={14} />
                <span>Воспроизведение</span>
              </div>
              <div className={styles.statsRow}>
                <span className={styles.statLabel}>Состояние плеера</span>
                <span className={`${styles.statValue} ${styles.statusBadge}`}>
                  {statusLabels[status]}
                </span>
              </div>
              <div className={styles.statsRow}>
                <span className={styles.statLabel}>Идентификатор трека</span>
                <span className={styles.statValue}>{currentTrack?.id || 'нет'}</span>
              </div>
              <div className={styles.statsRow}>
                <span className={styles.statLabel}>Формат</span>
                <span className={styles.statValue}>
                  {currentTrack?.format?.toUpperCase() || 'PCM / MP3'}
                </span>
              </div>
              <div className={styles.statsRow}>
                <span className={styles.statLabel}>Позиция</span>
                <span className={`${styles.statValue} tabular-nums`}>
                  {currentTime.toFixed(2)} с / {duration.toFixed(2)} с
                </span>
              </div>
            </div>

            <div className={styles.section}>
              <div className={styles.sectionTitle}>
                <Volume2 size={14} />
                <span>Громкость и очередь</span>
              </div>
              <div className={styles.statsRow}>
                <span className={styles.statLabel}>Уровень громкости</span>
                <span className={`${styles.statValue} tabular-nums`}>
                  {(volume * 100).toFixed(0)}%
                </span>
              </div>
              <div className={styles.statsRow}>
                <span className={styles.statLabel}>Треков в очереди</span>
                <span className={`${styles.statValue} tabular-nums`}>
                  {queue.length}
                </span>
              </div>
            </div>

            <div className={styles.section}>
              <div className={styles.sectionTitle}>
                <Volume2 size={14} />
                <span>Выравнивание громкости</span>
              </div>
              <div className={styles.statsRow}>
                <span className={styles.statLabel}>Обработка звука</span>
                <span className={`${styles.statValue} ${styles.statusBadge} ${loudness.degraded ? styles.statusWarn : ''}`}>
                  {statusLabels[loudness.webAudio]}
                </span>
              </div>
              <div className={styles.statsRow}>
                <span className={styles.statLabel}>Состояние анализа</span>
                <span className={styles.statValue}>
                  {statusLabels[currentTrack?.loudness_status ?? ''] ?? '—'}
                </span>
              </div>
              <div className={styles.statsRow}>
                <span className={styles.statLabel}>Поправка для трека</span>
                <span className={`${styles.statValue} tabular-nums`}>
                  {currentTrack?.normalization_gain_db != null
                    ? `${currentTrack.normalization_gain_db.toFixed(2)} дБ`
                    : '—'}
                </span>
              </div>
              <div className={styles.statsRow}>
                <span className={styles.statLabel}>Применённая поправка</span>
                <span className={`${styles.statValue} tabular-nums`}>
                  {loudness.appliedGainDb.toFixed(2)} дБ
                </span>
              </div>
              <div className={styles.statsRow}>
                <span className={styles.statLabel}>Итоговый коэффициент</span>
                <span className={`${styles.statValue} tabular-nums`}>
                  ×{loudness.effectiveGain.toFixed(3)}
                </span>
              </div>
              <div className={styles.statsRow}>
                <span className={styles.statLabel}>Режим</span>
                <span className={`${styles.statValue} ${loudness.degraded ? styles.statusWarn : ''}`}>
                  {loudness.webAudio === 'active'
                    ? 'Регулировка усиления'
                    : loudness.degraded
                      ? 'Запасной режим с ограничением до 100%'
                      : 'Запасной режим с понижением громкости'}
                </span>
              </div>
            </div>

            <div className={styles.section}>
              <div className={styles.sectionTitle}>
                <AlignLeft size={14} />
                <span>Кэш текста песни</span>
              </div>
              <div className={styles.statsRow}>
                <span className={styles.statLabel}>Обработано строк</span>
                <span className={`${styles.statValue} tabular-nums`}>
                  {lyrics.length}
                </span>
              </div>
              <div className={styles.statsRow}>
                <span className={styles.statLabel}>Синхронизация</span>
                <span className={styles.statValue}>
                  {lyrics.length > 0 ? 'С точностью до миллисекунд' : 'Ожидание обработки'}
                </span>
              </div>
            </div>

            <div className={styles.section}>
              <div className={styles.sectionTitle}>
                <Waves size={14} />
                <span>Диагностика Моей Волны</span>
              </div>
              <div className={styles.statsRow}>
                <span className={styles.statLabel}>Моя Волна</span>
                <span className={`${styles.statValue} ${styles.statusBadge}`}>
                  {isWaveActive ? 'Включена' : 'Выключена'}
                </span>
              </div>
              <div className={styles.statsRow}>
                <span className={styles.statLabel}>Загрузка</span>
                <span className={`${styles.statValue} ${styles.statusBadge}`}>
                  {isWaveLoading ? 'Идёт загрузка' : 'Ожидание'}
                </span>
              </div>
              <div className={styles.statsRow}>
                <span className={styles.statLabel}>Прослушано треков</span>
                <span className={`${styles.statValue} tabular-nums`}>
                  {wavePlayedIds.length}
                </span>
              </div>
              <div className={styles.statsRow}>
                <span className={styles.statLabel}>В запасе</span>
                <span className={`${styles.statValue} tabular-nums`}>
                  {upcomingBufferCount}
                </span>
              </div>
              <div className={styles.statsRow}>
                <span className={styles.statLabel}>Ёмкость запаса</span>
                <span className={`${styles.statValue} tabular-nums`}>
                  {WAVE_MAX_BUFFER_SIZE}
                </span>
              </div>
            </div>
          </div>

          <footer className={styles.footer}>
            <button
              type="button"
              className={styles.actionBtn}
              onClick={() => audioEngine.play()}
            >
              <RefreshCw size={12} />
              <span>Возобновить воспроизведение</span>
            </button>
            <span className={styles.footerHint}>Клавиша [ ~ ]</span>
          </footer>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
