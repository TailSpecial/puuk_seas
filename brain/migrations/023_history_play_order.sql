CREATE INDEX IF NOT EXISTS idx_history_play_order
ON user_history(user_id, julianday(played_at) DESC, id DESC);
