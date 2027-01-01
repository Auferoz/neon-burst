/**
 * What the computers with the Windows app share (app_state, one row). The app
 * merges; this only makes sure that nobody saves over something they never saw.
 */

/** D1 takes rows of up to 2 MB. */
export const MAX_STATE_BYTES = 1_900_000;

export interface AppState {
  revision: number;
  /** The JSON as it was saved. */
  data: string;
}

export async function getAppState(db: D1Database): Promise<AppState | null> {
  return db.prepare('SELECT revision, data FROM app_state WHERE id = 1').first<AppState>();
}

export async function getAppRevision(db: D1Database): Promise<number> {
  const row = await db.prepare('SELECT revision FROM app_state WHERE id = 1').first<{ revision: number }>();
  return row?.revision ?? 0;
}

/**
 * Saves `data` only if `revision` is still the last one (0: nothing saved yet).
 * One statement, so of two computers that save at once only one gets through.
 * Returns the new revision, or null when it was not the last one.
 */
export async function putAppState(db: D1Database, revision: number, data: string): Promise<number | null> {
  const save = revision === 0
    ? db.prepare('INSERT INTO app_state (id, revision, data) VALUES (1, 1, ?) ON CONFLICT(id) DO NOTHING').bind(data)
    : db.prepare(
      "UPDATE app_state SET data = ?, revision = revision + 1, updated_at = datetime('now') WHERE id = 1 AND revision = ?"
    ).bind(data, revision);
  const result = await save.run();
  return (result.meta.changes ?? 0) > 0 ? revision + 1 : null;
}
