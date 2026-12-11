-- Opcional: la app crea esta tabla sola la primera vez que guardás algo.
CREATE TABLE IF NOT EXISTS escenarios (
  id          SERIAL PRIMARY KEY,
  modulo      TEXT        NOT NULL,   -- 'costos_fijos' | 'costos_variables' | 'pronostico'
  nombre      TEXT        NOT NULL,
  anio        INTEGER,
  data        JSONB       NOT NULL,
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (modulo, nombre)
);
CREATE INDEX IF NOT EXISTS idx_escenarios_modulo ON escenarios (modulo, actualizado DESC);
