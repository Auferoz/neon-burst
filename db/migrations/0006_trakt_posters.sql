-- Pósters de Trakt aparte de los de TMDB: la web prueba primero el de Trakt y, si
-- falla, usa `poster` / `season_posters_json` (TMDB). Los UPDATE copian las URLs de
-- Trakt ya guardadas antes de que db/repair-images.js las reemplace por las de TMDB.
ALTER TABLE movies_cache ADD COLUMN poster_trakt TEXT;
ALTER TABLE series_cache ADD COLUMN poster_trakt TEXT;
ALTER TABLE series_cache ADD COLUMN season_posters_trakt_json TEXT;

UPDATE movies_cache SET poster_trakt = poster WHERE poster LIKE 'https://media.trakt.tv/%';
UPDATE series_cache SET poster_trakt = poster WHERE poster LIKE 'https://media.trakt.tv/%';
UPDATE series_cache SET season_posters_trakt_json = season_posters_json
WHERE season_posters_json LIKE '%"https://media.trakt.tv/%';
