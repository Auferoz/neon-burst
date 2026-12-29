-- The day a movie was watched (YYYY-MM-DD), sent by the NeonBurst Windows app. Only adds a column:
-- NULL means nobody knows, and the list then goes by the day the movie was added.
ALTER TABLE movies_watched ADD COLUMN watched_on TEXT;
