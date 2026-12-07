CREATE TABLE IF NOT EXISTS telegram_album_detachments (
    track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
    album_id INTEGER NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
    PRIMARY KEY (track_id, album_id)
);

CREATE TABLE IF NOT EXISTS telegram_album_replacements (
    token TEXT PRIMARY KEY,
    album_id INTEGER NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
    track_ids TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_telegram_album_replacements_album ON telegram_album_replacements(album_id);
