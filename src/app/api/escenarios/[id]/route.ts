import { NextResponse } from "next/server";
import { asegurarEsquema, sql } from "@/lib/db";
import { exigirSesion } from "@/lib/auth";

export async function GET(_: Request, { params }: { params: { id: string } }) {
  const no = await exigirSesion();
  if (no) return no;
  try {
    await asegurarEsquema();
    const filas = await sql()`SELECT id, modulo, nombre, anio, data FROM escenarios WHERE id = ${Number(params.id)}`;
    if (!filas.length) return NextResponse.json({ error: "No existe" }, { status: 404 });
    return NextResponse.json(filas[0]);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function DELETE(_: Request, { params }: { params: { id: string } }) {
  const no = await exigirSesion();
  if (no) return no;
  try {
    await asegurarEsquema();
    await sql()`DELETE FROM escenarios WHERE id = ${Number(params.id)}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
