-- Películas por ver. Al agregar una como vista, sale de esta lista.
CREATE TABLE IF NOT EXISTS movies_wanted (
  tmdb_id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  year INTEGER,
  released TEXT NOT NULL DEFAULT '',
  poster TEXT NOT NULL DEFAULT '',
  overview TEXT NOT NULL DEFAULT '',
  added_at TEXT NOT NULL DEFAULT (datetime('now'))
);
