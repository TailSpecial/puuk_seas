CREATE TABLE IF NOT EXISTS artist_profiles (
    artist_id TEXT PRIMARY KEY REFERENCES artists(id) ON DELETE CASCADE,
    provider_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    genre TEXT,
    origin TEXT,
    biography TEXT,
    biography_ru TEXT
);
