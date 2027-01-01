-- Lo que comparten las PC con la app NeonBurst: capítulos marcados, series agregadas y experiencia.
-- Una sola fila. `revision` sube con cada cambio, para que una copia vieja nunca pise a una nueva.
CREATE TABLE IF NOT EXISTS app_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
