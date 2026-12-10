import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { listPlayableTracks } from './index';
import { ownerKey } from './session';
import { offlineDatabase } from './storage';
import { readWavePlan } from './wavePlan';

const emptyCatalog = () => ({ version: '', families: [], styles: [], memberships: {} });

async function database() {
  const db = await offlineDatabase();
  db.execSync('CREATE TABLE IF NOT EXISTS genre_projection (owner TEXT PRIMARY KEY, catalog TEXT NOT NULL)');
  return db;
}

export async function saveGenreProjection(catalog, session, assertCurrent, canWrite) {
  const db = await database();
  assertCurrent();
  if (canWrite()) db.runSync('INSERT OR REPLACE INTO genre_projection VALUES (?,?)',
    ownerKey(session.owner), JSON.stringify(catalog));
}

async function localIndex(session, assertCurrent) {
  const db = await database();
  assertCurrent();
  const row = db.getFirstSync('SELECT catalog FROM genre_projection WHERE owner=?', ownerKey(session.owner));
  if (!row) return { catalog: emptyCatalog(), tracks: [] };
  const projection = JSON.parse(row.catalog);
  const [playable, plan] = await Promise.all([listPlayableTracks(session), readWavePlan(session)]);
  assertCurrent();
  const blocked = new Set((plan?.blocked ?? []).map(String));
  const parents = new Map(projection.styles.map(style => [style.id, style.parent_id]));
  const styleCounts = new Map();
  const familyCounts = new Map();
  const memberships = Object.create(null);
  const tracks = [];
  for (const track of playable) {
    const id = String(track.id);
    const styles = projection.memberships[id];
    if (blocked.has(id) || memberships[id] || !Array.isArray(styles) || !styles.length) continue;
    memberships[id] = [...new Set(styles)];
    tracks.push(track);
    const families = new Set();
    for (const style of memberships[id]) {
      styleCounts.set(style, (styleCounts.get(style) ?? 0) + 1);
      if (parents.get(style)) families.add(parents.get(style));
    }
    for (const family of families) familyCounts.set(family, (familyCounts.get(family) ?? 0) + 1);
  }
  const counted = (entries, counts) => entries.filter(entry => counts.has(entry.id))
    .map(entry => ({ ...entry, track_count: counts.get(entry.id) }))
    .sort((a, b) => b.track_count - a.track_count || a.id.localeCompare(b.id));
  const ranks = new Map((plan?.starts ?? []).map((id, rank) => [String(id), rank]));
  tracks.sort((a, b) => (ranks.get(String(a.id)) ?? Infinity) - (ranks.get(String(b.id)) ?? Infinity)
    || String(a.id).localeCompare(String(b.id)));
  return { catalog: { version: projection.version, memberships,
    families: counted(projection.families, familyCounts), styles: counted(projection.styles, styleCounts) }, tracks };
}

export async function localGenreCatalog(session, assertCurrent) {
  return (await localIndex(session, assertCurrent)).catalog;
}

export async function localGenrePage(request, session, assertCurrent) {
  const { catalog, tracks } = await localIndex(session, assertCurrent);
  const { kind, id, run_id, limit, cursor, exclude_ids = [] } = request;
  const styles = new Set(catalog.styles.filter(style => kind === 'style'
    ? style.id === id : style.parent_id === id).map(style => style.id));
  const excluded = new Set(exclude_ids.map(String));
  const candidates = tracks.filter(track => !excluded.has(String(track.id))
    && catalog.memberships[track.id].some(style => styles.has(style)));
  // Bind the offset to this activation, scope and ordered inventory. A removed
  // file or changed ranking must never move an old offset onto a different row.
  const snapshot = JSON.stringify([ownerKey(session.owner), session.activationId, catalog.version, run_id,
    kind, id, limit, [...excluded].sort(), candidates.map(track => track.id)]);
  const prefix = bytesToHex(sha256(utf8ToBytes(snapshot))) + '.';
  let offset = 0;
  if (cursor != null) {
    offset = Number(String(cursor).slice(prefix.length));
    if (!Number.isSafeInteger(offset) || offset <= 0 || offset >= candidates.length || cursor !== prefix + offset) {
      throw Object.assign(new Error('Stale genre cursor'), { status: 409 });
    }
  }
  const end = offset + limit;
  const exhausted = end >= candidates.length;
  return { tracks: candidates.slice(offset, end), exhausted, next_cursor: exhausted ? null : prefix + end };
}
