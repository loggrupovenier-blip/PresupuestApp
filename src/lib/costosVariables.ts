import * as XLSX from "xlsx";
import defaults from "./defaults.json";
import { fmt0, fmt2, r2 } from "./util";

export type Emp = "Venier" | "Venbiere";
export const EMPRESAS: Emp[] = ["Venier", "Venbiere"];
export const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"];
export type Serie = number[];
type Grupo = Record<string, Serie>;

export interface Estado {
  anio: number;
  ventas: Record<Emp, Record<string, number>>;   // clave "YYYY-M"
  retiros: Record<Emp, Record<string, number>>;
  feriados: string[];                            // "YYYY-MM-DD"
  t1: Record<Emp, { hl: Serie; costo_km: Serie; km: Serie }>;
  t2: Record<Emp, Grupo>;
  ae: Record<Emp, Grupo>;
  personal: Record<Emp, Grupo>;
  almacen: Record<Emp, Grupo>;
  flota: Record<Emp, Grupo>;
  saleTres: Record<Emp, "Si" | "No">;
}

const clon = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const fill = (v: number): Serie => Array(12).fill(v);

export function estadoInicial(anio = 2026): Estado {
  const d = clon(defaults) as unknown as Record<string, Record<Emp, Grupo>>;
  return {
    anio,
    ventas: { Venier: {}, Venbiere: {} },
    retiros: { Venier: {}, Venbiere: {} },
    feriados: [],
    t1: {
      Venier: { hl: fill(228), costo_km: fill(1000), km: fill(500) },
      Venbiere: { hl: fill(228), costo_km: fill(1000), km: fill(500) },
    },
    t2: d.t2_data, ae: d.ae_data, personal: d.personal_data, almacen: d.almacen_data, flota: d.flota_data,
    saleTres: { Venier: "Si", Venbiere: "Si" },
  };
}

// ---------- Filas de tabla ----------
export type Formato = "n2" | "int" | "raw";
export interface Edit { grupo: "t1" | "t2" | "ae" | "personal" | "almacen" | "flota"; clave: string; entero?: boolean }
export interface Fila {
  concepto: string; vals: number[]; total: number | null; fmt: Formato;
  edit?: Edit; rojo?: boolean; destacada?: boolean; avg?: boolean;
}

function fila(concepto: string, vals: number[], tot: "sum" | "avg" | null, fmt: Formato, edit?: Edit, extra?: Partial<Fila>): Fila {
  let total: number | null = null;
  if (tot === "sum") total = vals.reduce((a, b) => a + b, 0);
  if (tot === "avg") total = vals.reduce((a, b) => a + b, 0) / vals.length;
  return { concepto, vals, total, fmt, edit, avg: tot === "avg", ...extra };
}

export function formatear(x: number, f: Formato) {
  if (f === "int") return fmt0(x);
  if (f === "n2") return fmt2(x);
  return String(Number(x.toFixed(4)));
}
/** Formato de total: los promedios siempre con 2 decimales. */
export function formatearTotal(f: Fila) {
  if (f.total == null) return "";
  return f.avg ? fmt2(f.total) : formatear(f.total, f.fmt);
}
const prom = (concepto: string, vals: number[], fmt: Formato, edit?: Edit, extra?: Partial<Fila>) =>
  fila(concepto, vals, "avg", fmt, edit, extra);

// ---------- Días laborales (lunes a sábado menos feriados) ----------
export function diasLaborales(anio: number, mes: number, feriados: string[]): number {
  const dim = new Date(anio, mes, 0).getDate();
  let dias = 0;
  for (let d = 1; d <= dim; d++) if (new Date(anio, mes - 1, d).getDay() !== 0) dias++;
  for (const f of new Set(feriados)) {
    const [y, m, d] = f.split("-").map(Number);
    if (y === anio && m === mes && new Date(y, m - 1, d).getDay() !== 0) dias--;
  }
  return Math.max(dias, 0);
}

// ---------- Cálculo completo ----------
export interface Resultado {
  ventas: Record<Emp, number[]>;
  retiros: Record<Emp, (number | null)[]>;
  ratios: Record<Emp, number[]>;           // porcentaje
  t1: Record<Emp, Fila[]>; t2: Record<Emp, Fila[]>; ae: Record<Emp, Fila[]>;
  personal: Record<Emp, Fila[]>; almacen: Record<Emp, Fila[]>; flota: Record<Emp, Fila[]>;
}

const M = Array.from({ length: 12 }, (_, i) => i);

export function calcular(e: Estado): Resultado {
  const R = { ventas: {}, retiros: {}, ratios: {}, t1: {}, t2: {}, ae: {}, personal: {}, almacen: {}, flota: {} } as unknown as Resultado;
  const dias = M.map((m) => diasLaborales(e.anio, m + 1, e.feriados));

  for (const emp of EMPRESAS) {
    const key = (m: number) => `${e.anio}-${m + 1}`;
    const ventas = M.map((m) => e.ventas[emp][key(m)] ?? 0);
    const retiros = M.map((m) => e.retiros[emp][key(m)] ?? null);
    R.ventas[emp] = ventas; R.retiros[emp] = retiros;
    R.ratios[emp] = M.map((m) => (retiros[m] != null && ventas[m] ? (retiros[m]! / ventas[m]) * 100 : 0));
    const v = ventas.map(r2);                       // lo que se ve en la tabla
    const obj = retiros.map((r) => r2(r ?? 0));

    // ---- T1 ----
    const t1 = e.t1[emp];
    const vpd = M.map((m) => (dias[m] && obj[m] && t1.hl[m] > 0 ? Math.ceil(obj[m] / (t1.hl[m] * dias[m])) : 0));
    const viajes = M.map((m) => vpd[m] * dias[m]);
    const costoT1 = M.map((m) => r2(viajes[m] * t1.km[m] * t1.costo_km[m]));
    R.t1[emp] = [
      fila("Dias Laborales", dias, "sum", "int"),
      prom("Hl Cargados por Camion IP", t1.hl, "raw", { grupo: "t1", clave: "hl", entero: true }),
      fila("Objetivo de Retiro Hl", obj, "sum", "n2"),
      prom("Viaje Promedio Diario", vpd, "int"),
      fila("Total de Viajes en el Mes", viajes, "sum", "int"),
      prom("Costo por KM", t1.costo_km.map(r2), "n2", { grupo: "t1", clave: "costo_km" }),
      prom("Km promedio por viaje", t1.km.map(r2), "n2", { grupo: "t1", clave: "km" }),
      fila("Costo Viajes T1", costoT1, "sum", "n2", undefined, { destacada: true }),
    ];

    // ---- T2 ----
    const t2 = e.t2[emp];
    const objPal = M.map((m) => (v[m] && t2.ratio_paleta_hl[m] ? v[m] * t2.ratio_paleta_hl[m] * (1 - t2.venta_mostrador[m]) : 0));
    const diasRep = t2.dias_laborales_reparto_t2;
    const vVar = M.map((m) => (objPal[m] && t2.ob_objetivo[m] && diasRep[m] > 0 ? Math.ceil(objPal[m] / t2.ob_objetivo[m] / diasRep[m]) : 0));
    const vMax = M.map((m) => { const fijo = t2.viaje_diario_fijo[m]; return Math.ceil(vVar[m] || fijo ? Math.max(vVar[m], fijo) : 0); });
    const vMes = M.map((m) => Math.ceil(vMax[m] * diasRep[m]));
    const km = M.map((m) => (t2.paletas_km[m] && objPal[m] ? t2.paletas_km[m] * objPal[m] : t2.km_promedio[m]));
    const costoViaje = M.map((m) => (t2.costo_km[m] && km[m] ? t2.costo_km[m] * km[m] : 0));
    R.t2[emp] = [
      fila("Días Laborales", dias, "sum", "int"),
      fila("Dias Laborales de Reparto", diasRep, "sum", "int", { grupo: "t2", clave: "dias_laborales_reparto_t2", entero: true }),
      prom("Camiones", t2.camiones, "raw", { grupo: "t2", clave: "camiones" }),
      prom("Ratio Paleta/HL", t2.ratio_paleta_hl, "raw", { grupo: "t2", clave: "ratio_paleta_hl" }),
      prom("% Venta Mostrador", t2.venta_mostrador, "raw", { grupo: "t2", clave: "venta_mostrador" }),
      fila("Objetivo en Paletas", objPal.map(r2), "sum", "n2"),
      prom("Paletas Cargadas por Camion", t2.paletas_camion, "raw", { grupo: "t2", clave: "paletas_camion" }),
      prom("OB - Objetivo", t2.ob_objetivo, "raw", { grupo: "t2", clave: "ob_objetivo" }),
      prom("Viaje Promedio Diario s/ Planner", t2.viaje_diario_fijo, "raw", { grupo: "t2", clave: "viaje_diario_fijo" }),
      prom("Viaje Promedio Diario s/ Volumen", vVar, "int"),
      prom("Viaje Promedio Diario Máximo", vMax, "int", undefined, { rojo: M.some((m) => vMax[m] > t2.camiones[m]) }),
      fila("Viajes Promedio Mensual", vMes, "sum", "int"),
      prom("Km / Paleta", t2.paletas_km, "raw", { grupo: "t2", clave: "paletas_km" }),
      prom("Costo por Km", t2.costo_km.map(r2), "n2", { grupo: "t2", clave: "costo_km" }),
      prom("Km Promedio", km.map(r2), "n2"),
      fila("Costo Viaje T2", costoViaje.map(r2), "sum", "n2", undefined, { destacada: true }),
    ];

    // ---- AE ----
    const ae = e.ae[emp];
    const horas = M.map((m) => (v[m] && ae.fnp[m] ? Math.trunc(v[m] / ae.fnp[m]) : 0));
    const costoAE = M.map((m) => horas[m] * ae.costo_hora[m]);
    R.ae[emp] = [
      prom(`FNP - ${emp}`, ae.fnp, "raw", { grupo: "ae", clave: "fnp" }),
      fila("Horas Proyectadas AE", horas, "sum", "int"),
      prom("Costos por Hs AE", ae.costo_hora.map(r2), "n2", { grupo: "ae", clave: "costo_hora" }),
      fila("Costos por Uso de AE", costoAE.map(r2), "sum", "n2", undefined, { destacada: true }),
    ];

    // ---- Personal distribución ----
    const p = e.personal[emp];
    const volCaja = objPal.map((o) => r2(o) * 120);
    const horasNec = M.map((m) => (p.tlp[m] > 0 ? volCaja[m] / p.tlp[m] : 0));
    const personas = M.map((m) => {
      let x: number;
      if (e.saleTres[emp] === "Si") x = vMax[m] * 3;
      else x = p.tiempo_ruta_maximo[m] > 0 && diasRep[m] > 0 ? horasNec[m] / (diasRep[m] * p.tiempo_ruta_maximo[m]) : 0;
      return Math.ceil(x);
    });
    const personasExig = M.map((m) => Math.ceil(vMax[m] * 3));
    const distrib = M.map((m) => p.chofer[m] + p.ayudantes[m]);
    const dispon = M.map((m) => Math.max(Math.floor(distrib[m] - p.personal_vacaciones_promedio[m]), 0));
    const costoDist = M.map((m) => r2(p.chofer[m] * p.sueldo_chofer[m] + p.ayudantes[m] * p.sueldo_ayudante[m]));
    R.personal[emp] = [
      fila("Volumen Paletas Proyectado", objPal.map(r2), "sum", "n2"),
      fila("Volumen Caja Equivalente Proyectado", volCaja.map(r2), "sum", "n2"),
      prom("TLP (año pasado)", p.tlp.map(r2), "n2", { grupo: "personal", clave: "tlp" }),
      fila("Horas Necesarias", horasNec.map(r2), "sum", "n2"),
      prom("Tiempo en Ruta Maximo", p.tiempo_ruta_maximo.map(r2), "n2", { grupo: "personal", clave: "tiempo_ruta_maximo" }),
      fila("Cargas Proyectadas", vMes, "sum", "n2"),
      fila("Días Laborales de reparto", diasRep, "sum", "int"),
      prom("Personas Necesarias", personas, "int"),
      prom("Personas Necesarias S/ Exigencias", personasExig, "int"),
      prom("Personal Disponible", dispon, "int"),
      prom("Chofer", p.chofer, "raw", { grupo: "personal", clave: "chofer", entero: true }),
      prom("Ayudantes", p.ayudantes, "raw", { grupo: "personal", clave: "ayudantes", entero: true }),
      prom("Personal de Distribucion", distrib, "raw"),
      prom("Personal de Vacaciones Promedio por Semana", p.personal_vacaciones_promedio, "raw", { grupo: "personal", clave: "personal_vacaciones_promedio" }),
      prom("Sueldo Promedio de Chofer", p.sueldo_chofer.map(r2), "n2", { grupo: "personal", clave: "sueldo_chofer" }),
      prom("Sueldo Promedio de Ayudante", p.sueldo_ayudante.map(r2), "n2", { grupo: "personal", clave: "sueldo_ayudante" }),
      fila("Costo de Personal de Distribucion", costoDist, "sum", "n2", undefined, { destacada: true }),
    ];

    // ---- Almacén ----
    const a = e.almacen[emp];
    const hNec = M.map((m) => (a.wnp[m] > 0 ? v[m] / a.wnp[m] : 0));
    const persNec = M.map((m) => {
      const x = a.promedio_horas_semanal[m] > 0 && dias[m] > 0
        ? (hNec[m] - a.horas_temporales[m] - a.horas_extras[m]) / (a.promedio_horas_semanal[m] * dias[m]) - a.supervisor[m] : 0;
      return x > 0 ? Math.ceil(x) : 0;
    });
    const sobrante = M.map((m) => Math.floor(dispon[m] - (e.saleTres[emp] === "Si" ? personasExig[m] : personas[m])));
    const persAlm = M.map((m) => a.autoelevadoristas[m] + a.picking_manana[m] + a.clasificacion_envases[m] + a.reempaque[m]);
    const almDisp = M.map((m) => Math.floor(persAlm[m] - a.personal_vacaciones_promedio[m]));
    const almTotal = M.map((m) => almDisp[m] + sobrante[m]);
    const costoAlm = M.map((m) => r2(persAlm[m] * a.sueldo_promedio_almacen[m]));
    const ed = (clave: string, entero = false): Edit => ({ grupo: "almacen", clave, entero });
    R.almacen[emp] = [
      fila("Volumen de Ventas Hl Proyectado", v, "sum", "n2"),
      prom("WNP", a.wnp, "raw", ed("wnp")),
      fila("Horas Necesarias", hNec.map(r2), "sum", "n2"),
      fila("Dias Laborales", dias, "sum", "int"),
      prom("Promedio Ponderado de Horas Semanal Almacen", a.promedio_horas_semanal, "raw", ed("promedio_horas_semanal")),
      prom("Horas de Temporales de Almacen", a.horas_temporales, "raw", ed("horas_temporales")),
      prom("Horas Extras Almacen", a.horas_extras, "raw", ed("horas_extras")),
      prom("Supervisor Almacen", a.supervisor, "raw", ed("supervisor")),
      prom("Personal Necesario", persNec, "int"),
      prom("Personal Sobrante de distribucion", sobrante, "int"),
      prom("Autoelevadoristas", a.autoelevadoristas, "raw", ed("autoelevadoristas")),
      prom("Picking Mañana", a.picking_manana, "raw", ed("picking_manana")),
      prom("Clasificación de Envases", a.clasificacion_envases, "raw", ed("clasificacion_envases")),
      prom("Reempaque", a.reempaque, "raw", ed("reempaque")),
      prom("Personal de Almacen", persAlm, "raw"),
      prom("Personal de Vacaciones Promedio por Semana", a.personal_vacaciones_promedio, "raw", ed("personal_vacaciones_promedio")),
      prom("Personal de Almacen Disponible", almDisp, "int"),
      prom("Personal en Almacen Total", almTotal, "int"),
      prom("Sueldo Promedio de Almacen", a.sueldo_promedio_almacen.map(r2), "n2", ed("sueldo_promedio_almacen")),
      fila("Costo de Personal de Almacen", costoAlm, "sum", "n2", undefined, { destacada: true }),
    ];

    // ---- Flota ----
    const fl = e.flota[emp];
    const defs: [string, string][] = [["Seguro", "seguro"], ["VTV", "vtv"], ["UTA", "uta"], ["Satelital", "satelital"], ["Satelital AE", "satelital_ae"]];
    const filasFlota = defs.map(([c, k]) => fila(c, fl[k].map(r2), "sum", "n2", { grupo: "flota", clave: k }));
    const sub = M.map((m) => defs.reduce((s, [, k]) => s + fl[k][m], 0));
    filasFlota.push(fila("COSTOS DE FLOTA (SUBTOTAL)", sub.map(r2), "sum", "n2", undefined, { destacada: true }));
    R.flota[emp] = filasFlota;
  }
  return R;
}

// ---------- Cargas desde Excel / pronóstico ----------
/** Lee una hoja con columnas 'Año-Mes' y 'hl pronosticado' y devuelve {"YYYY-M": valor}. */
export function serieDesdeFilas(filas: Record<string, unknown>[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of filas) {
    const am = String(r["Año-Mes"] ?? "");
    const y = Number(am.slice(0, 4)), m = Number(am.slice(5, 7)), val = Number(r["hl pronosticado"]);
    if (y && m && Number.isFinite(val)) out[`${y}-${m}`] = val;
  }
  return out;
}

export function empresaDeHoja(nombre: string): Emp | null {
  const n = nombre.toUpperCase();
  if (n.includes("VENBIERE")) return "Venbiere";
  if (n.includes("VENIER")) return "Venier";
  return null;
}

// ---------- Plantilla de datos ----------
const PLANTILLA: { hoja: string; grupo: Edit["grupo"]; filas: [string, string, boolean?][] }[] = [
  { hoja: "T1", grupo: "t1", filas: [["Hl Cargados por Camion IP", "hl", true], ["Costo por KM", "costo_km"], ["Km promedio por viaje", "km"]] },
  { hoja: "T2", grupo: "t2", filas: [["Dias Laborales de Reparto", "dias_laborales_reparto_t2", true], ["Camiones", "camiones"], ["Ratio Paleta/HL", "ratio_paleta_hl"], ["% Venta Mostrador", "venta_mostrador"], ["Paletas Cargadas por Camion", "paletas_camion"], ["OB - Objetivo", "ob_objetivo"], ["Viaje Promedio Diario s/ Planner", "viaje_diario_fijo"], ["Km / Paleta", "paletas_km"], ["Costo por Km", "costo_km"]] },
  { hoja: "AE", grupo: "ae", filas: [["FNP - {emp}", "fnp"], ["Costos por Hs AE", "costo_hora"]] },
  { hoja: "Personal_Distribucion", grupo: "personal", filas: [["TLP (año pasado)", "tlp"], ["Tiempo en Ruta Maximo", "tiempo_ruta_maximo"], ["Chofer", "chofer"], ["Ayudantes", "ayudantes"], ["Personal de Vacaciones Promedio por Semana", "personal_vacaciones_promedio"], ["Sueldo Promedio de Chofer", "sueldo_chofer"], ["Sueldo Promedio de Ayudante", "sueldo_ayudante"]] },
  { hoja: "Personal_Almacen", grupo: "almacen", filas: [["WNP", "wnp"], ["Promedio Ponderado de Horas Semanal Almacen", "promedio_horas_semanal"], ["Horas de Temporales de Almacen", "horas_temporales"], ["Horas Extras Almacen", "horas_extras"], ["Supervisor Almacen", "supervisor"], ["Autoelevadoristas", "autoelevadoristas"], ["Picking Mañana", "picking_manana"], ["Clasificación de Envases", "clasificacion_envases"], ["Reempaque", "reempaque"], ["Personal de Vacaciones Promedio por Semana", "personal_vacaciones_promedio"], ["Sueldo Promedio de Almacen", "sueldo_promedio_almacen"]] },
  { hoja: "Flota", grupo: "flota", filas: [["Seguro", "seguro"], ["VTV", "vtv"], ["UTA", "uta"], ["Satelital", "satelital"], ["Satelital AE", "satelital_ae"]] },
];

function serieDe(e: Estado, g: Edit["grupo"], emp: Emp, clave: string): Serie {
  if (g === "t1") return e.t1[emp][clave as "hl" | "costo_km" | "km"];
  return (e[g] as Record<Emp, Grupo>)[emp][clave];
}
export function setCelda(e: Estado, ed: Edit, emp: Emp, mes: number, valor: number) {
  serieDe(e, ed.grupo, emp, ed.clave)[mes] = ed.entero ? Math.trunc(valor) : valor;
}

export function plantillaAWorkbook(e: Estado): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  for (const h of PLANTILLA) {
    const aoa: (string | number)[][] = [["Empresa", "Concepto", ...MESES, "Mes"]];
    for (const emp of EMPRESAS) for (const [concepto, clave] of h.filas)
      aoa.push([emp, concepto.replace("{emp}", emp), ...serieDe(e, h.grupo, emp, clave), ""]);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), h.hoja);
  }
  return wb;
}

export function aplicarPlantilla(e: Estado, wb: XLSX.WorkBook) {
  for (const h of PLANTILLA) if (!wb.SheetNames.includes(h.hoja)) throw new Error(`La hoja '${h.hoja}' no se encuentra en el archivo.`);
  for (const h of PLANTILLA) {
    const filas = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[h.hoja], { header: 1, defval: null }).slice(1);
    for (const r of filas) {
      const emp = r[0] as Emp, concepto = String(r[1] ?? "");
      if (!EMPRESAS.includes(emp)) continue;
      const def = h.filas.find(([c]) => c.replace("{emp}", emp) === concepto);
      if (!def) continue;
      for (let m = 0; m < 12; m++) {
        const n = Number(r[2 + m]);
        if (r[2 + m] != null && r[2 + m] !== "" && Number.isFinite(n)) setCelda(e, { grupo: h.grupo, clave: def[1], entero: def[2] }, emp, m, n);
      }
    }
  }
}

// ---------- Exportaciones ----------
const num = (v: number, z = "#,##0.00"): XLSX.CellObject => ({ t: "n", v, z });

export function exportarInterfaz(e: Estado, R: Resultado): XLSX.WorkBook {
  const filas: (XLSX.CellObject | string | null)[][] = [];
  const t = (s: string) => filas.push([s]);
  t(`RESUMEN COMPLETO - AÑO ${e.anio}`); filas.push([]);
  const principales: [string, (emp: Emp) => (XLSX.CellObject | string)[]][] = [
    ["Volumen de Ventas Proyectado HL", (emp) => [...R.ventas[emp].map((x) => num(r2(x))), num(r2(R.ventas[emp].reduce((a, b) => a + r2(b), 0)))]],
    ["Objetivos de Retiro HL", (emp) => [...R.retiros[emp].map((x) => (x == null ? "" : num(r2(x)))), num(r2(R.retiros[emp].reduce((a: number, b) => a + r2(b ?? 0), 0)))]],
    ["Retiro / Volumen Vendido HL", (emp) => [...R.ratios[emp].map((x) => num(Number((x / 100).toFixed(4)), "0.00%")), ""]],
  ];
  for (const [titulo, f] of principales) {
    t(titulo); filas.push(["Empresa", ...MESES, "Total"]);
    for (const emp of EMPRESAS) filas.push([emp, ...f(emp)]);
    filas.push([]);
  }
  const secciones: [string, keyof Resultado][] = [
    ["PROYECCION DE VIAJES T1", "t1"], ["PROYECCION DE VIAJES T2", "t2"], ["PROYECCIÓN DE USO AE", "ae"],
    ["PROYECCIÓN DE PERSONAL DISTRIBUCIÓN", "personal"], ["PROYECCIÓN DE PERSONAL ALMACÉN", "almacen"], ["COSTOS DE FLOTA", "flota"],
  ];
  for (const [titulo, k] of secciones) {
    t(titulo);
    for (const emp of EMPRESAS) {
      if (k === "personal") filas.push([`${emp} - ¿Sale de a 3 el camion siempre? ${e.saleTres[emp]}`]);
      filas.push([emp]); filas.push(["Concepto", ...MESES, "Total"]);
      for (const f of (R[k] as Record<Emp, Fila[]>)[emp]) filas.push([f.concepto, ...f.vals.map((x) => num(x)), f.total == null ? "" : num(f.total)]);
      filas.push([]);
    }
  }
  const ws = XLSX.utils.aoa_to_sheet(filas as never);
  ws["!cols"] = [{ wch: 44 }, ...Array(13).fill({ wch: 14 })];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Resumen_Completo");
  return wb;
}

const MAPEO_FLOTA: Record<string, [string, string, string]> = {
  Seguro: ["DISTRIBUCIÓN", "SEGUROS Y PATENTES", "SEGURO RODADOS"],
  VTV: ["DISTRIBUCIÓN", "REPARACIONES Y MANTENIMIENTO", "OTROS"],
  UTA: ["DISTRIBUCIÓN", "OTROS GASTOS FIJOS", "OTROS"],
  Satelital: ["DISTRIBUCIÓN", "SERVICIOS TERCERIZADOS", "RASTREO SATELITAL"],
  "Satelital AE": ["OPERACIONES", "SERVICIOS TERCERIZADOS", "RASTREO SATELITAL"],
};

export function planDeCuentas(e: Estado, R: Resultado) {
  const filas: Record<string, string | number>[] = [];
  const get = (rows: Fila[], c: string, m: number) => rows.find((f) => f.concepto === c)?.vals[m] ?? 0;
  for (const emp of EMPRESAS) for (let m = 0; m < 12; m++) {
    const am = `${e.anio}/${String(m + 1).padStart(2, "0")}`;
    const mk = (paq: string, cc: string, rubro: string, egreso: string, cuenta: string, costo: number) =>
      filas.push({ "Año/Mes": am, Empresa: emp, Paquetes: paq, "Descripción Centro Costo": cc, "Descripción Rubro": rubro,
        "Descripción Egreso": egreso, "Descripción Cuenta Acreedora": cuenta, "Total Cpbte.": costo,
        "Inflacion Mensual Proyectada interanual": "", "Variacion Presupuestaria": "", "Costo Proyectado": costo });
    mk("Transport", "ACARREO", "SERVICIOS TERCIARIZADOS", "COSTOS SUBCONTRATACION FLOTA", "proyeccion viaje T1", get(R.t1[emp], "Costo Viajes T1", m));
    mk("Logistics Support", "DISTRIBUCIÓN", "COMBUSTIBLE Y LUBRICANTES", "COMBUSTIBLE", "proyeccion viaje T2", get(R.t2[emp], "Costo Viaje T2", m));
    mk("Logistics Support", "OPERACIÓN", "COMBUSTIBLE Y LUBRICANTES", "COMBUSTIBLE", "proyeccion de uso AE", get(R.ae[emp], "Costos por Uso de AE", m));
    mk("People", "DISTRIBUCIÓN", "SALARIOS", "SUELDO BRUTO", "EMPLEADOS", get(R.personal[emp], "Costo de Personal de Distribucion", m));
    mk("People", "OPERACIONES", "SALARIOS", "SUELDO BRUTO", "EMPLEADOS", get(R.almacen[emp], "Costo de Personal de Almacen", m));
    for (const [c, [cc, rubro, egreso]] of Object.entries(MAPEO_FLOTA)) mk("Mantenimiento", cc, rubro, egreso, c, get(R.flota[emp], c, m));
  }
  const cmp = (a: string | number, b: string | number) => (a < b ? -1 : a > b ? 1 : 0);
  return filas.sort((a, b) => cmp(a.Empresa, b.Empresa) || cmp(a["Año/Mes"], b["Año/Mes"]) || cmp(a["Descripción Cuenta Acreedora"], b["Descripción Cuenta Acreedora"]));
}
