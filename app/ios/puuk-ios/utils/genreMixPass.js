import { getTrackId } from '../shared/domain/trackAdapter';

let sequence = 0;

export function createGenrePass(scope, excluded = []) {
  return {
    scope, excluded, accepted: new Set(excluded.map(String)),
    runId: `genre_${Date.now().toString(36)}_${++sequence}`,
    cursor: null, exhausted: false, offline: null,
  };
}

// A page is speculative until the controller verifies the selection, owner and
// queue epoch. A superseded response must never consume the next cursor.
export async function readGenreBatch(pass, getPage, options, valid, isOffline) {
  let offline = isOffline();
  let next = pass;
  if (pass.offline !== null && offline !== pass.offline)
    next = createGenrePass(pass.scope, [...pass.accepted]);
  for (let attempt = 0; attempt < 3 && valid(); attempt++) {
    if (next.exhausted) return { pass: next, tracks: [] };
    const { scope, runId, cursor, excluded } = next;
    let page;
    try {
      page = await getPage({
        kind: scope.kind, id: scope.id, limit: 32, run_id: runId,
        cursor, exclude_ids: excluded,
      }, { ...options, offline });
    } catch (error) {
      if (!valid()) return null;
      if (offline === isOffline() && !(cursor && error?.status === 409)) throw error;
    }
    if (!valid()) return null;
    if (!page || offline !== isOffline()) {
      offline = isOffline();
      next = createGenrePass(scope, [...pass.accepted]);
      continue;
    }
    const accepted = new Set(next.accepted);
    const tracks = page.tracks.filter(track => {
      const id = getTrackId(track);
      if (id == null || accepted.has(String(id))) return false;
      accepted.add(String(id));
      return true;
    });
    if (!page.exhausted && (!tracks.length || !page.next_cursor || page.next_cursor === cursor))
      throw new Error('Genre mix page made no progress');
    return {
      tracks, pass: { ...next, accepted, offline, cursor: page.next_cursor, exhausted: page.exhausted },
    };
  }
  if (valid()) throw new Error('Genre mix catalog changed while fetching');
  return null;
}
