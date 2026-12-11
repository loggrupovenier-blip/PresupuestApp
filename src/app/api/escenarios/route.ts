import { NextResponse } from "next/server";
import { asegurarEsquema, sql } from "@/lib/db";
import { exigirSesion } from "@/lib/auth";

const MODULOS = ["costos_fijos", "costos_variables", "pronostico"];

// GET /api/escenarios?modulo=costos_fijos  -> lista (sin el JSON pesado)
export async function GET(req: Request) {
  const no = await exigirSesion();
  if (no) return no;
  try {
    const modulo = new URL(req.url).searchParams.get("modulo") || "";
    if (!MODULOS.includes(modulo)) return NextResponse.json({ error: "Módulo inválido" }, { status: 400 });
    await asegurarEsquema();
    const filas = await sql()`SELECT id, nombre, anio, actualizado FROM escenarios WHERE modulo = ${modulo} ORDER BY actualizado DESC LIMIT 200`;
    return NextResponse.json({ escenarios: filas });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

// POST { modulo, nombre, anio, data }  -> crea o sobrescribe por (modulo, nombre)
export async function POST(req: Request) {
  const no = await exigirSesion();
  if (no) return no;
  try {
    const { modulo, nombre, anio, data } = await req.json();
    if (!MODULOS.includes(modulo)) return NextResponse.json({ error: "Módulo inválido" }, { status: 400 });
    if (!nombre || typeof nombre !== "string") return NextResponse.json({ error: "Falta el nombre" }, { status: 400 });
    await asegurarEsquema();
    const filas = await sql()`
      INSERT INTO escenarios (modulo, nombre, anio, data)
      VALUES (${modulo}, ${nombre.trim()}, ${anio ?? null}, ${JSON.stringify(data)}::jsonb)
      ON CONFLICT (modulo, nombre) DO UPDATE SET data = EXCLUDED.data, anio = EXCLUDED.anio, actualizado = now()
      RETURNING id`;
    return NextResponse.json({ id: filas[0].id });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
