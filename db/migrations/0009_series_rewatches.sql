-- Seasons watched again in another year. Only adds a table: series_watched keeps the first time,
-- with its state and its episodes. watched_on is NULL when only the year is known.
CREATE TABLE IF NOT EXISTS series_rewatches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  trakt_slug TEXT NOT NULL,
  season_number INTEGER NOT NULL,
  year_watched INTEGER NOT NULL,
  watched_on TEXT,
  platform TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  UNIQUE (trakt_slug, season_number, year_watched)
);
