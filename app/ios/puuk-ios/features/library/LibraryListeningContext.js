import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { authFetch, SERVER_URL } from '../../shared/api/api';
import { setCachedCatalog } from '../../shared/api/apiCache';
import { areTrackIdsEqual, getTrackId } from '../../shared/domain/trackAdapter';
import { getOfflineSession } from '../../offline';
import { saveRatingWithFeedback, showRatingError } from '../downloads/ratingFeedback';

const LibraryListeningContext = createContext(null);

export const useLibraryListening = () => useContext(LibraryListeningContext);

export function LibraryListeningProvider({ userId, children }) {
  const [history, setHistory] = useState([]);
  const [favorites, updateFavorites] = useState([]);
  const favoritesRef = useRef(favorites);
  const pending = useRef(new Set());
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const setFavorites = useCallback((update) => {
    const next = typeof update === 'function' ? update(favoritesRef.current) : update;
    favoritesRef.current = next;
    updateFavorites(next);
    return next;
  }, []);

  const toggleFavorite = async (track) => {
    const id = getTrackId(track);
    if (userId == null || id == null || pending.current.has(String(id))) return;
    const liked = favoritesRef.current.some((item) => areTrackIdsEqual(item, track));
    const setLiked = (value) => {
      const updated = setFavorites((previous) => {
        const others = previous.filter((item) => !areTrackIdsEqual(item, track));
        return value ? [track, ...others] : others;
      });
      setCachedCatalog('favorites', updated, { userId, serverUrl: SERVER_URL }).catch(() => {});
    };
    pending.current.add(String(id));
    setLiked(!liked);
    try {
      const session = getOfflineSession();
      if (session) {
        await saveRatingWithFeedback(session, track, liked ? 'neutral' : 'like');
      } else {
        const response = await authFetch(`/api/tracks/${encodeURIComponent(id)}/like`, {
          method: liked ? 'DELETE' : 'POST',
        });
        if (!response.ok) throw new Error('Rating was not saved');
      }
    } catch {
      if (mounted.current) {
        setLiked(liked);
        showRatingError();
      }
    } finally {
      pending.current.delete(String(id));
    }
  };

  return (
    <LibraryListeningContext.Provider value={{ favorites, setFavorites, history, setHistory, toggleFavorite }}>
      {children}
    </LibraryListeningContext.Provider>
  );
}
