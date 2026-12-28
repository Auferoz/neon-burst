/**
 * Games service — D1 database queries
 */

import { fetchIgdbMedia } from './igdbGame';
import { parseGameMedia, type GameMedia } from '../utils/igdbMedia';

export interface Game {
  id: number;
  title: string;
  released: string;
  companie: string;
  poster: string;
  trailer: string;
  artworks: string;
  genre: string;
  estado: string;
  logros_obt: number;
  logros_total: number;
  console_pc: string;
  igdb_id: number | null;
  first_year_played: number | null;
  description: string;
  rating_metacritic: number | null;
  rating_opencritic: number | null;
  rating_personal: number | null;
  is_demo: number;
  is_early_access: number;
  is_testing: number;
  media_json: string | null;
  media_fetched_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DatePlayed {
  id: number;
  game_id: number;
  year: number;
  fecha_inicio: string;
  fecha_final: string;
  horas: number;
}

export interface GameWithYears extends Game {
  years_played: number[];
  horas_total: number;
  latest_fecha_inicio: string;
}

export interface GameWithDates extends Game {
  dates_played: DatePlayed[];
  horas_total: number;
}

/** What to tell the user when a write hit a unique index; null for any other error. */
export function duplicateMessage(e: unknown): string | null {
  const message = e instanceof Error ? e.message : String(e);
  if (message.includes('UNIQUE constraint failed: games.')) return 'Ya existe un juego con ese título (con la misma marca de Demo)';
  if (message.includes('UNIQUE constraint failed: dates_played.')) return 'Hay dos fechas del historial con el mismo año e inicio';
  return null;
}

export async function getAllGames(db: D1Database): Promise<GameWithYears[]> {
  const { results: games } = await db.prepare(
    'SELECT * FROM games ORDER BY title ASC'
  ).all<Game>();

  const { results: dateRows } = await db.prepare(
    'SELECT game_id, year, fecha_inicio, horas FROM dates_played ORDER BY year DESC, fecha_inicio DESC'
  ).all<{ game_id: number; year: number; fecha_inicio: string; horas: number }>();

  const yearsByGame = new Map<number, number[]>();
  const horasByGame = new Map<number, number>();
  const latestFechaByGame = new Map<number, string>();
  for (const row of dateRows) {
    const arr = yearsByGame.get(row.game_id) || [];
    arr.push(row.year);
    yearsByGame.set(row.game_id, arr);
    horasByGame.set(row.game_id, (horasByGame.get(row.game_id) || 0) + (row.horas || 0));
    if (!latestFechaByGame.has(row.game_id) && row.fecha_inicio) {
      latestFechaByGame.set(row.game_id, row.fecha_inicio);
    }
  }

  return games.map(g => ({
    ...g,
    years_played: [...new Set(yearsByGame.get(g.id) || [])],
    horas_total: horasByGame.get(g.id) || 0,
    latest_fecha_inicio: latestFechaByGame.get(g.id) || '',
  }));
}

export async function getGameById(db: D1Database, id: number): Promise<GameWithDates | null> {
  const game = await db.prepare(
    'SELECT * FROM games WHERE id = ?'
  ).bind(id).first<Game>();

  if (!game) return null;

  const { results: dates } = await db.prepare(
    'SELECT * FROM dates_played WHERE game_id = ? ORDER BY year DESC'
  ).bind(id).all<DatePlayed>();

  const horas_total = dates.reduce((sum, d) => sum + (d.horas || 0), 0);

  return { ...game, dates_played: dates, horas_total };
}

export interface GameDetail extends GameWithDates {
  /** Galería de IGDB; null si todavía no se pudo traer (la página cae a trailer/artworks). */
  media: GameMedia | null;
}

/**
 * Detalle para la ficha: `getGameById` + galería de IGDB cargada on-demand.
 * La primera visita (con `igdb_id` y sin `media_fetched_at`) pide la galería y la
 * guarda; después se sirve de D1. Se mantiene aparte de `getGameById` para que
 * guardar el formulario (create/update) no espere a IGDB.
 */
export async function getGameDetail(db: D1Database, id: number): Promise<GameDetail | null> {
  const game = await getGameById(db, id);
  if (!game) return null;

  let media = parseGameMedia(game.media_json);

  if (!game.media_fetched_at && game.igdb_id) {
    const fresh = await fetchIgdbMedia(game.igdb_id);
    if (fresh) {
      media = fresh;
      try {
        await db.prepare(
          "UPDATE games SET media_json = ?, media_fetched_at = datetime('now') WHERE id = ?"
        ).bind(JSON.stringify(fresh), id).run();
      } catch (e) {
        console.error(`[games] media update for ${id} failed:`, e);
      }
    }
  }

  return { ...game, media };
}

export async function createGame(
  db: D1Database,
  data: Partial<Omit<Game, 'id' | 'created_at' | 'updated_at'>> & { title: string; estado: string; dates_played?: Omit<DatePlayed, 'id' | 'game_id'>[] }
): Promise<GameWithDates> {
  const result = await db.prepare(`
    INSERT INTO games (title, released, companie, poster, trailer, artworks, genre, estado, logros_obt, logros_total, console_pc, igdb_id, first_year_played, description, rating_metacritic, rating_opencritic, rating_personal, is_demo, is_early_access, is_testing)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    data.title, data.released || '', data.companie || '', data.poster || '', data.trailer || '',
    data.artworks || '', data.genre || '', data.estado, data.logros_obt || 0,
    data.logros_total || 0, data.console_pc || '', data.igdb_id || null, data.first_year_played || null,
    data.description || '', data.rating_metacritic || null, data.rating_opencritic || null,
    data.rating_personal || null,
    data.is_demo || 0, data.is_early_access || 0, data.is_testing || 0
  ).run();

  const gameId = result.meta.last_row_id;

  if (data.dates_played?.length) {
    for (const d of data.dates_played) {
      await db.prepare(
        'INSERT OR IGNORE INTO dates_played (game_id, year, fecha_inicio, fecha_final, horas) VALUES (?, ?, ?, ?, ?)'
      ).bind(gameId, d.year, d.fecha_inicio || '', d.fecha_final || '', d.horas || 0).run();
    }
  }

  return (await getGameById(db, gameId as number))!;
}

export async function updateGame(
  db: D1Database,
  id: number,
  data: Partial<Omit<Game, 'id' | 'created_at' | 'updated_at'>> & { dates_played?: Omit<DatePlayed, 'id' | 'game_id'>[] }
): Promise<GameWithDates | null> {
  const { dates_played, horas_total, years_played, latest_fecha_inicio, ...gameData } = data as Record<string, unknown>;

  const allowedColumns = new Set([
    'title', 'released', 'companie', 'poster', 'trailer', 'artworks', 'genre',
    'estado', 'logros_obt', 'logros_total', 'console_pc', 'igdb_id',
    'first_year_played', 'description', 'rating_metacritic', 'rating_opencritic', 'rating_personal',
    'is_demo', 'is_early_access', 'is_testing',
  ]);

  if (!(await getGameById(db, id))) return null;

  const statements: D1PreparedStatement[] = [];
  const fields: string[] = [];
  const values: unknown[] = [];

  for (const [key, value] of Object.entries(gameData)) {
    if (value !== undefined && allowedColumns.has(key)) {
      fields.push(`${key} = ?`);
      values.push(value);
    }
  }

  // Si cambia el igdb_id, la galería guardada ya no corresponde: se limpia para
  // que la ficha la vuelva a pedir. Con el mismo id no se toca (SET ve la fila vieja).
  if (gameData.igdb_id !== undefined && allowedColumns.has('igdb_id')) {
    const newIgdb = gameData.igdb_id;
    fields.push('media_json = CASE WHEN igdb_id IS ? THEN media_json ELSE NULL END');
    values.push(newIgdb);
    fields.push('media_fetched_at = CASE WHEN igdb_id IS ? THEN media_fetched_at ELSE NULL END');
    values.push(newIgdb);
  }

  if (fields.length > 0) {
    fields.push("updated_at = datetime('now')");
    values.push(id);
    statements.push(db.prepare(
      `UPDATE games SET ${fields.join(', ')} WHERE id = ?`
    ).bind(...values));
  }

  if (dates_played !== undefined) {
    statements.push(db.prepare('DELETE FROM dates_played WHERE game_id = ?').bind(id));
    for (const d of dates_played as Omit<DatePlayed, 'id' | 'game_id'>[]) {
      statements.push(db.prepare(
        'INSERT INTO dates_played (game_id, year, fecha_inicio, fecha_final, horas) VALUES (?, ?, ?, ?, ?)'
      ).bind(id, d.year, d.fecha_inicio || '', d.fecha_final || '', d.horas || 0));
    }
  }

  // Todo o nada: si una fecha falla, el historial anterior no se pierde.
  if (statements.length > 0) await db.batch(statements);

  return getGameById(db, id);
}

export async function deleteGame(db: D1Database, id: number): Promise<boolean> {
  await db.prepare('DELETE FROM dates_played WHERE game_id = ?').bind(id).run();
  const result = await db.prepare('DELETE FROM games WHERE id = ?').bind(id).run();
  return result.meta.changes > 0;
}
