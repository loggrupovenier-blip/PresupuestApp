import { parseFecha, texto } from "./util";

export interface FilaProy {
  id: number;
  "Año/Mes": string;
  Empresa: string;
  Paquetes: string;
  "Descripción Centro Costo": string;
  "Descripción Rubro": string;
  "Descripción Egreso": string;
  "Descripción Cuenta Acreedora": string;
  "Total Cpbte.": number;
  "Inflacion Mensual Prc": number;
  "Variacion Presupuest.": number;
  "Costo Proyecto": number;
}

export const COLS_FILTRO = [
  "Año/Mes", "Empresa", "Paquetes", "Descripción Centro Costo", "Descripción Rubro",
  "Descripción Egreso", "Descripción Cuenta Acreedora",
] as const;

export const COLS_AJUSTE = [
  "Año/Mes", "Empresa", "Paquetes", "Descripción Centro Costo", "Descripción Rubro", "Descripción Egreso",
] as const;

export interface Ajuste {
  "Año/Mes": string; Empresa: string; Paquetes: string;
  "Descripción Centro Costo": string; "Descripción Rubro": string; "Descripción Egreso": string;
  variacion: number;
}

export const ajusteVacio = (): Ajuste => ({
  "Año/Mes": "", Empresa: "", Paquetes: "", "Descripción Centro Costo": "",
  "Descripción Rubro": "", "Descripción Egreso": "", variacion: 1,
});

type Obj = Record<string, unknown>;

function colDescripcionPaquete(paquetes: Obj[]): string {
  const cols = Object.keys(paquetes[0] ?? {});
  for (const c of ["Descripción", "Descripcion", "DESCRIPCION", "Nombre", "NOMBRE", "descripción"]) if (cols.includes(c)) return c;
  return cols.length > 1 ? cols[1] : "Codigo";
}

export function validarColumnas(filas: Obj[], requeridas: string[], etiqueta: string) {
  const cols = Object.keys(filas[0] ?? {});
  for (const c of requeridas) if (!cols.includes(c)) throw new Error(`${etiqueta} no contiene la columna '${c}'.`);
}

export function normalizarEmpresa(v: unknown): string {
  const s = texto(v);
  if (s === "1" || s === "3") return "Venier";
  if (s === "2") return "Venbiere";
  return s;
}

export interface EntradaGenerar {
  gastos: Obj[]; egresos: Obj[]; paquetes: Obj[]; inflacion: Obj[]; anio: string;
}

export function generarProyeccion(e: EntradaGenerar): { filas: FilaProy[]; log: string[] } {
  const log: string[] = [];
  const { anio } = e;

  // Año/Mes: año de proyección + mes original de 'Fecha Imp.'
  let reg = e.gastos.map((r) => {
    const f = parseFecha(r["Fecha Imp."]);
    return { r, anioMes: f ? `${anio}/${String(f.m).padStart(2, "0")}` : "" };
  });
  const n0 = reg.length;
  reg = reg.filter(({ r }) => texto(r["Descripción Centro Costo"]) !== "");
  log.push(`Filtro centro de costo vacío: ${n0 - reg.length} registros eliminados`);
  const n1 = reg.length;
  reg = reg.filter(({ r }) => !texto(r["Descripción Cuenta Acreedora"]).toLowerCase().includes("cerv. malteria quilmes saica y g"));
  log.push(`Filtro cuenta acreedora específica: ${n1 - reg.length} registros eliminados`);

  const colDesc = colDescripcionPaquete(e.paquetes);
  const dicPaq = new Map(e.paquetes.map((p) => [texto(p["Codigo"]), texto(p[colDesc])]));
  const dicEgr = new Map(e.egresos.map((p) => [texto(p["Codigo EGRESO"]), texto(p["Codigo PAQUETE"])]));

  // Inflación por 'YYYY/MM'
  const dicInf = new Map<string, number>();
  for (const r of e.inflacion) {
    const f = parseFecha(r["Mes"]);
    const clave = f ? `${f.y}/${String(f.m).padStart(2, "0")}` : texto(r["Mes"]);
    const val = Number(r["Inflacion Mensual Proyectada interanual"]);
    if (Number.isFinite(val)) dicInf.set(clave, val);
  }

  let sinInflacion = 0;
  const grupos = new Map<string, FilaProy>();
  for (const { r, anioMes } of reg) {
    const total = Number(r["Total Cpbte."]);
    if (!(total > 0)) continue;
    const paquete = dicPaq.get(dicEgr.get(texto(r["Egreso"])) ?? "") ?? "";
    let infl = dicInf.get(anioMes);
    if (infl === undefined) { infl = 1.0; sinInflacion++; }
    const fila = {
      "Año/Mes": anioMes, Empresa: normalizarEmpresa(r["Empresa"]), Paquetes: paquete,
      "Descripción Centro Costo": texto(r["Descripción Centro Costo"]),
      "Descripción Rubro": texto(r["Descripción Rubro"]),
      "Descripción Egreso": texto(r["Descripción Egreso"]),
      "Descripción Cuenta Acreedora": texto(r["Descripción Cuenta Acreedora"]),
    };
    // descarta registros con las 5 descripciones vacías
    if (!fila.Paquetes && !fila["Descripción Centro Costo"] && !fila["Descripción Rubro"] && !fila["Descripción Egreso"] && !fila["Descripción Cuenta Acreedora"]) continue;
    const clave = JSON.stringify([...Object.values(fila), infl]);
    const g = grupos.get(clave);
    if (g) g["Total Cpbte."] += total;
    else grupos.set(clave, { id: 0, ...fila, "Total Cpbte.": total, "Inflacion Mensual Prc": infl, "Variacion Presupuest.": 1, "Costo Proyecto": 0 });
  }
  if (sinInflacion) log.push(`${sinInflacion} registros sin dato de inflación: se usó 1.0`);

  const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const filas = [...grupos.values()].sort((a, b) =>
    cmp(a["Año/Mes"], b["Año/Mes"]) || cmp(a.Empresa, b.Empresa) || cmp(a.Paquetes, b.Paquetes) ||
    cmp(a["Descripción Centro Costo"], b["Descripción Centro Costo"]) || cmp(a["Descripción Rubro"], b["Descripción Rubro"]) ||
    cmp(a["Descripción Egreso"], b["Descripción Egreso"]) || cmp(a["Descripción Cuenta Acreedora"], b["Descripción Cuenta Acreedora"]));
  filas.forEach((f, i) => { f.id = i; f["Costo Proyecto"] = recalc(f, 1); });
  log.push(`Registros finales: ${filas.length}`);
  return { filas, log };
}

export const recalc = (f: FilaProy, variacion: number) =>
  Number((f["Total Cpbte."] * f["Inflacion Mensual Prc"] * variacion).toFixed(2));

/** Aplica ajustes: los más específicos (más criterios) primero; cada fila se ajusta una sola vez. */
export function aplicarAjustes(filas: FilaProy[], ajustes: Ajuste[]): { filas: FilaProy[]; ajustadas: number } {
  const salida = filas.map((f) => ({ ...f }));
  const ya = new Array(salida.length).fill(false);
  const n = (a: Ajuste) => COLS_AJUSTE.filter((c) => a[c].trim() !== "").length;
  const ordenados = [...ajustes].sort((a, b) => n(b) - n(a));
  let ajustadas = 0;
  for (const a of ordenados) {
    for (let i = 0; i < salida.length; i++) {
      if (ya[i]) continue;
      const f = salida[i];
      if (COLS_AJUSTE.every((c) => a[c].trim() === "" || f[c].trim().toLowerCase() === a[c].trim().toLowerCase())) {
        f["Variacion Presupuest."] = a.variacion;
        f["Costo Proyecto"] = recalc(f, a.variacion);
        ya[i] = true; ajustadas++;
      }
    }
  }
  return { filas: salida, ajustadas };
}
