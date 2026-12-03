import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { markTabTrace } from '../../shared/diagnostics/tabTrace';
import Storage from 'expo-sqlite/kv-store';
import { SERVER_URL } from '../../shared/api/api';
import { getCacheKey } from '../../shared/api/apiCache';
import { getTrackId } from '../../shared/domain/trackAdapter';

const key = 'search-history';
const empty = { queries: [], findings: [] };
const maxEntries = 5;
const queryKey = (text) => text.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const SearchHistory = createContext({ history: empty, save: () => {} });

export const useSearchHistory = () => useContext(SearchHistory);

export function findingKey({ type, item }) {
  const id = type === 'track' ? getTrackId(item) : type === 'artist' ? item.artist_id ?? item.id : item.id;
  return `${type}-${id}`;
}

function putFirst(items, entry, identity) {
  return [entry, ...items.filter((item) => identity(item) !== identity(entry))].slice(0, maxEntries);
}

export function SearchHistoryProvider({ userId, serverUrl, children }) {
  const [history, setHistory] = useState(null);
  const snapshot = useRef(empty);
  const pending = useRef(Promise.resolve());
  const lifecycle = useRef(null);
  const storageKey = getCacheKey(key, serverUrl, userId);

  useEffect(() => {
    if (userId == null) return;
    const controller = new AbortController();
    lifecycle.current = controller;
    markTabTrace('search-history-read');
    pending.current = Storage.getItemAsync(storageKey).then((cached) => {
      if (controller.signal.aborted) return;
      const stored = JSON.parse(cached);
      snapshot.current = {
        queries: Array.isArray(stored?.queries) ? stored.queries.filter((text) => typeof text === 'string') : [],
        findings: Array.isArray(stored?.findings) ? stored.findings.filter((entry) => entry?.item) : [],
      };
      markTabTrace('search-history-restored');
      setHistory(snapshot.current);
    }).catch(() => {
      if (!controller.signal.aborted) setHistory(empty);
    });
    return () => controller.abort();
  }, [userId, storageKey]);

  function save(query, finding) {
    const text = query.trim();
    if (userId == null || (!text && !finding)) return;
    const signal = lifecycle.current?.signal;
    pending.current = pending.current.then(() => {
      if (!signal || signal.aborted || SERVER_URL !== serverUrl) return;
      const previous = snapshot.current;
      snapshot.current = {
        queries: text ? putFirst(previous.queries, text, queryKey) : previous.queries,
        findings: finding ? putFirst(previous.findings, finding, findingKey) : previous.findings,
      };
      setHistory(snapshot.current);
      return Storage.setItemAsync(storageKey, JSON.stringify(snapshot.current));
    }).catch(() => {});
  }

  return <SearchHistory.Provider value={{ history: history ?? empty, isRestoring: userId != null && history === null, save }}>{children}</SearchHistory.Provider>;
}
