CREATE TABLE IF NOT EXISTS artist_name_aliases (
    normalized_name TEXT PRIMARY KEY,
    artist_id TEXT NOT NULL REFERENCES artists(id) ON DELETE CASCADE
);
