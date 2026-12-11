import * as XLSX from "xlsx";

export const r2 = (x: number) => Number((Number.isFinite(x) ? x : 0).toFixed(2));
export const fmt2 = (x: number) =>
  (Number.isFinite(x) ? x : 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmt0 = (x: number) => (Number.isFinite(x) ? x : 0).toLocaleString("es-AR", { maximumFractionDigits: 0 });

/** Convierte texto del usuario ("1.234,56", "1,234.56", "12.5") a número. */
export function aNumero(t: string): number | null {
  let s = t.trim().replace(/\s/g, "").replace("%", "");
  if (s === "") return null;
  const coma = s.lastIndexOf(","), punto = s.lastIndexOf(".");
  if (coma > -1 && punto > -1) s = coma > punto ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (coma > -1) s = s.replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export async function leerLibro(file: File, conFechas = false): Promise<XLSX.WorkBook> {
  const buf = await file.arrayBuffer();
  return XLSX.read(buf, { type: "array", cellDates: conFechas });
}

export function hojaAObjetos(wb: XLSX.WorkBook, nombre?: string): Record<string, unknown>[] {
  const ws = wb.Sheets[nombre ?? wb.SheetNames[0]];
  if (!ws) throw new Error(`No existe la hoja '${nombre}'.`);
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: null });
}

/** Fecha desde serial de Excel, texto ISO, dd/mm/yyyy o yyyy/mm/dd. */
export function parseFecha(v: unknown): { y: number; m: number; d: number } | null {
  if (v == null || v === "") return null;
  if (typeof v === "number") {
    const dt = new Date(Math.round((v - 25569) * 86400000));
    return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) return { y: +m[1], m: +m[2], d: +m[3] };
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (m) return { y: +m[3], m: +m[2], d: +m[1] };
  m = s.match(/^(\d{4})[-/](\d{1,2})$/);
  if (m) return { y: +m[1], m: +m[2], d: 1 };
  return null;
}

export function descargarLibro(wb: XLSX.WorkBook, nombre: string) {
  XLSX.writeFile(wb, nombre);
}

export const texto = (v: unknown) => (v == null ? "" : typeof v === "number" ? String(v) : String(v).trim());

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
  return j as T;
}
