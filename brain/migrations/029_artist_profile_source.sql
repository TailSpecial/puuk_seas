ALTER TABLE artist_profiles ADD COLUMN provider TEXT NOT NULL DEFAULT 'theaudiodb';
ALTER TABLE artist_profiles ADD COLUMN source_url TEXT;
