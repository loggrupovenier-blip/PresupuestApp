import { neon } from "@neondatabase/serverless";

let listo = false;

export function sql() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Falta la variable de entorno DATABASE_URL (cadena de conexión de Neon).");
  return neon(url);
}

export async function asegurarEsquema() {
  if (listo) return;
  const q = sql();
  await q`CREATE TABLE IF NOT EXISTS escenarios (
    id SERIAL PRIMARY KEY,
    modulo TEXT NOT NULL,
    nombre TEXT NOT NULL,
    anio INTEGER,
    data JSONB NOT NULL,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    actualizado TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (modulo, nombre)
  )`;
  listo = true;
}
