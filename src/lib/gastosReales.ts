import * as XLSX from "xlsx";
import { texto } from "./util";

export type EmpresaReal = "Venier" | "Venbiere" | "CV Trade";
export const EMPRESAS_REALES: EmpresaReal[] = ["Venier", "Venbiere", "CV Trade"];
type Obj = Record<string, unknown>;

export const COLUMNAS_SALIDA = [
  "Serie", "Número", "Concepto", "Fecha Comp.", "Fecha Imp.",
  "Cuenta Acreedora", "Descripción Cuenta Acreedora", "Egreso", "Descripción Egreso",
  "Centro Costo", "Descripción Centro Costo", "Rubro", "Descripción Rubro",
  "Subtotal", "Total Bruto", "Total Cpbte.", "PAQUETE", "Empresa",
] as const;

/** Lee la hoja 'egresos' (sin distinguir mayúsculas) del maestro: Codigo EGRESO -> PAQUETE. */
export function leerMaestro(wb: XLSX.WorkBook): Map<string, string> {
  const hoja = wb.SheetNames.find((n) => n.toLowerCase() === "egresos");
  if (!hoja) throw new Error("El archivo maestro no contiene una hoja llamada 'egresos'.");
  const filas = XLSX.utils.sheet_to_json<Obj>(wb.Sheets[hoja], { defval: null });
  const cols = Object.keys(filas[0] ?? {});
  if (!cols.includes("Codigo EGRESO")) throw new Error("La hoja 'egresos' no contiene la columna 'Codigo EGRESO'.");
  if (!cols.includes("PAQUETE")) throw new Error("La hoja 'egresos' no contiene la columna 'PAQUETE'.");
  const mapa = new Map<string, string>();
  for (const f of filas) {
    const cod = texto(f["Codigo EGRESO"]);
    if (cod === "" || mapa.has(cod)) continue; // si hay duplicados, vale el primero
    mapa.set(cod, texto(f["PAQUETE"]));
  }
  return mapa;
}

export function leerCostos(wb: XLSX.WorkBook): { filas: Obj[]; tieneEgreso: boolean } {
  const filas = XLSX.utils.sheet_to_json<Obj>(wb.Sheets[wb.SheetNames[0]], { defval: null, raw: true });
  return { filas, tieneEgreso: "Egreso" in (filas[0] ?? {}) };
}

export interface Combinado {
  filas: unknown[][];            // en el orden de COLUMNAS_SALIDA
  resumen: { empresa: EmpresaReal; registros: number; total: number }[];
  sinPaquete: number;
}

export function combinar(datos: Partial<Record<EmpresaReal, Obj[]>>, maestro: Map<string, string>): Combinado {
  const filas: unknown[][] = [];
  const resumen: Combinado["resumen"] = [];
  let sinPaquete = 0;
  const iEgreso = COLUMNAS_SALIDA.indexOf("Egreso"), iPaq = COLUMNAS_SALIDA.indexOf("PAQUETE");
  const iTotal = COLUMNAS_SALIDA.indexOf("Total Cpbte."), iEmp = COLUMNAS_SALIDA.indexOf("Empresa");
  for (const emp of EMPRESAS_REALES) {
    const origen = datos[emp];
    if (!origen) continue;
    let total = 0;
    for (const r of origen) {
      const fila = COLUMNAS_SALIDA.map((c) => (r[c] === undefined || r[c] === "" ? null : r[c]));
      fila[iEmp] = emp;
      const egreso = texto(r["Egreso"]);
      fila[iEgreso] = egreso === "" ? null : egreso;
      const paq = maestro.get(egreso) ?? "";
      fila[iPaq] = paq === "" ? null : paq;
      if (paq === "") sinPaquete++;
      const t = Number(fila[iTotal]);
      if (Number.isFinite(t)) total += t;
      filas.push(fila);
    }
    resumen.push({ empresa: emp, registros: origen.length, total });
  }
  return { filas, resumen, sinPaquete };
}

/** Fecha -> número de Excel. Una hora a menos de 2 minutos de la medianoche se toma como medianoche
 *  (SheetJS arrastra desvíos de huso horario de unos segundos). */
function celdaFecha(d: Date): XLSX.CellObject {
  let min = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
  let dia = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000 + 25569;
  if (min < 2) min = 0;
  else if (min > 1438) { min = 0; dia += 1; }
  else min = Math.round(min);
  return { t: "n", v: dia + min / 1440, z: min === 0 ? "dd/mm/yyyy" : "dd/mm/yyyy hh:mm" };
}

export function aLibro(c: Combinado): XLSX.WorkBook {
  const filas = c.filas.map((f) => f.map((v) => (v instanceof Date ? celdaFecha(v) : v)));
  const ws = XLSX.utils.aoa_to_sheet([[...COLUMNAS_SALIDA], ...filas] as never);
  ws["!cols"] = COLUMNAS_SALIDA.map((n) => ({ wch: n.startsWith("Descripción") ? 34 : 16 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Costos");
  return wb;
}
