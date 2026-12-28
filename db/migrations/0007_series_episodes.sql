-- Watched episodes, sent by the NeonBurst Windows app. Only adds a table: series_watched keeps
-- one row per season and stays the source of its state (ongoing / completed).
-- watched_on is NULL for episodes watched before the app started keeping dates.
CREATE TABLE IF NOT EXISTS series_episodes (
  trakt_slug TEXT NOT NULL,
  season_number INTEGER NOT NULL,
  episode_number INTEGER NOT NULL,
  watched_on TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (trakt_slug, season_number, episode_number)
);
