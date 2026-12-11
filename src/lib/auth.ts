import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { COOKIE, tokenValido } from "./session";

export async function haySesion(): Promise<boolean> {
  return tokenValido(cookies().get(COOKIE)?.value);
}

/** Para rutas de API: devuelve una respuesta 401 si no hay sesión, o null si todo bien. */
export async function exigirSesion(): Promise<NextResponse | null> {
  return (await haySesion()) ? null : NextResponse.json({ error: "No autorizado" }, { status: 401 });
}
