// Firma/verificación de sesión con Web Crypto (funciona en Edge y Node).
const enc = new TextEncoder();

async function hmac(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(msg));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const COOKIE = "pa_session";

export async function crearToken(): Promise<string> {
  const secret = process.env.SESSION_SECRET || "";
  const exp = Date.now() + 1000 * 60 * 60 * 12; // 12 h
  return `${exp}.${await hmac(secret, String(exp))}`;
}

export async function tokenValido(token?: string): Promise<boolean> {
  const secret = process.env.SESSION_SECRET || "";
  if (!token || !secret) return false;
  const [exp, firma] = token.split(".");
  if (!exp || !firma || Number(exp) < Date.now()) return false;
  const esperado = await hmac(secret, exp);
  if (esperado.length !== firma.length) return false;
  let diff = 0;
  for (let i = 0; i < esperado.length; i++) diff |= esperado.charCodeAt(i) ^ firma.charCodeAt(i);
  return diff === 0;
}
