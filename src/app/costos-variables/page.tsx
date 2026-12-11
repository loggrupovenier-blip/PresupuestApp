"use client";
import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { Aviso, AvisoBox, Barra, BotonArchivo, EscenarioBar, NumCell } from "@/components/ui";
import {
  aplicarPlantilla, calcular, Emp, EMPRESAS, empresaDeHoja, Estado, estadoInicial, exportarInterfaz, Fila, formatear, formatearTotal,
  MESES, planDeCuentas, plantillaAWorkbook, serieDesdeFilas, setCelda,
} from "@/lib/costosVariables";
import { api, fmt2, hojaAObjetos, leerLibro, parseFecha, r2 } from "@/lib/util";

type Seccion = "t1" | "t2" | "ae" | "personal" | "almacen" | "flota";
const SECCIONES: [Seccion, string][] = [
  ["t1", "Proyección de viajes T1"], ["t2", "Proyección de viajes T2"], ["ae", "Proyección de uso AE"],
  ["personal", "Proyección de personal de distribución"], ["almacen", "Proyección de personal de almacén"], ["flota", "Costos de flota"],
];
interface ItemPron { id: number; nombre: string; anio: number | null }
interface DatosPron { ets: Record<string, Record<string, unknown>[]>; arima: Record<string, Record<string, unknown>[]> }

function Tabla({ filas, onEdit }: { filas: Fila[]; onEdit: (f: Fila, mes: number, v: number) => void }) {
  return (
    <div className="scroll">
      <table className="t">
        <thead><tr><th>Concepto</th>{MESES.map((m) => <th key={m}>{m}</th>)}<th>Total</th></tr></thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.concepto} className={f.rojo ? "rojo" : f.destacada ? "dest" : ""}>
              <td title={f.rojo ? "Algún mes supera la cantidad de camiones disponibles" : undefined}>{f.concepto}</td>
              {f.vals.map((v, m) => f.edit
                ? <td key={m} className="edit"><NumCell valor={v} entero={f.edit.entero} onCommit={(n) => onEdit(f, m, n)} /></td>
                : <td key={m}>{formatear(v, f.fmt)}</td>)}
              <td className="tot">{formatearTotal(f)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function CostosVariables() {
  const [est, setEst] = useState<Estado>(() => estadoInicial());
  const [empresaSel, setEmpresaSel] = useState<"Venier" | "Venbiere" | "Ambas">("Ambas");
  const [zoom, setZoom] = useState(100);
  const [aviso, setAviso] = useState<Aviso>(null);
  const [pron, setPron] = useState<ItemPron[]>([]);
  const [pronSel, setPronSel] = useState("");
  const [modelo, setModelo] = useState<"ets" | "arima">("ets");

  const R = useMemo(() => calcular(est), [est]);
  const mostrar: Emp[] = empresaSel === "Ambas" ? EMPRESAS : [empresaSel];

  useEffect(() => {
    document.documentElement.style.setProperty("--zoom", String(zoom / 100));
    return () => { document.documentElement.style.setProperty("--zoom", "1"); };
  }, [zoom]);
  useEffect(() => {
    api<{ escenarios: ItemPron[] }>("/api/escenarios?modulo=pronostico").then((r) => setPron(r.escenarios)).catch(() => {});
  }, []);

  const mutar = (fn: (e: Estado) => void) => setEst((prev) => { const n = structuredClone(prev); fn(n); return n; });
  const err = (e: unknown) => setAviso({ tipo: "err", texto: (e as Error).message });

  async function cargarSerie(f: File, destino: "ventas" | "retiros") {
    try {
      const wb = await leerLibro(f);
      const nuevo: Partial<Record<Emp, Record<string, number>>> = {};
      for (const hoja of wb.SheetNames) {
        const emp = empresaDeHoja(hoja);
        if (emp) nuevo[emp] = serieDesdeFilas(hojaAObjetos(wb, hoja));
      }
      if (!Object.keys(nuevo).length) throw new Error("No encontré hojas de VENIER o VENBIERE con las columnas 'Año-Mes' y 'hl pronosticado'.");
      mutar((e) => { for (const emp of EMPRESAS) if (nuevo[emp]) Object.assign(e[destino][emp], nuevo[emp]); });
      setAviso({ tipo: "ok", texto: `${destino === "ventas" ? "Venta" : "Retiro"} proyectado cargado desde ${f.name}.` });
    } catch (e) { err(e); }
  }

  async function desdePronostico(destino: "ventas" | "retiros") {
    if (!pronSel) return setAviso({ tipo: "err", texto: "Elegí un pronóstico guardado." });
    try {
      const r = await api<{ data: DatosPron; nombre: string }>(`/api/escenarios/${pronSel}`);
      const origen = r.data[modelo] ?? {};
      mutar((e) => {
        for (const [hoja, filas] of Object.entries(origen)) {
          const emp = empresaDeHoja(hoja);
          if (emp) Object.assign(e[destino][emp], serieDesdeFilas(filas));
        }
      });
      setAviso({ tipo: "ok", texto: `${destino === "ventas" ? "Ventas" : "Retiros"} cargados desde '${r.nombre}' (${modelo.toUpperCase()}).` });
    } catch (e) { err(e); }
  }

  async function cargarFeriados(f: File) {
    try {
      const filas = hojaAObjetos(await leerLibro(f));
      const fechas = filas.map((r) => parseFecha(r["Fecha"])).filter((d): d is NonNullable<typeof d> => !!d)
        .map((d) => `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`);
      if (!fechas.length) throw new Error("El archivo debe tener una columna 'Fecha' con fechas válidas.");
      mutar((e) => { e.feriados = fechas; });
      setAviso({ tipo: "ok", texto: `${fechas.length} feriados cargados.` });
    } catch (e) { err(e); }
  }

  async function cargarPlantilla(f: File) {
    try {
      const wb = await leerLibro(f);
      const n = structuredClone(est); aplicarPlantilla(n, wb); setEst(n);
      setAviso({ tipo: "ok", texto: "Plantilla de datos cargada correctamente." });
    } catch (e) { err(e); }
  }

  const editar = (emp: Emp) => (f: Fila, mes: number, v: number) => mutar((e) => setCelda(e, f.edit!, emp, mes, v));
  function setRatio(emp: Emp, mes: number, pct: number) {
    mutar((e) => { e.retiros[emp][`${e.anio}-${mes + 1}`] = (pct / 100) * r2(e.ventas[emp][`${e.anio}-${mes + 1}`] ?? 0); });
  }
  function restaurar() {
    if (confirm("Se restauran todos los valores a los predeterminados y se borran ventas, retiros y feriados. ¿Continuar?")) { setEst(estadoInicial(est.anio)); setZoom(100); }
  }

  const sumaV = (emp: Emp) => R.ventas[emp].reduce((a, b) => a + r2(b), 0);
  const sumaR = (emp: Emp) => R.retiros[emp].reduce((a: number, b) => a + r2(b ?? 0), 0);

  return (
    <>
      <Barra titulo="Costos variables" acento="var(--variables)" />
      <main className="cuerpo" style={{ "--accent": "var(--variables)" } as React.CSSProperties}>
        <section className="panel">
          <div className="fila">
            <div className="campo"><label>Año</label>
              <select value={est.anio} onChange={(e) => mutar((s) => { s.anio = Number(e.target.value); })}>{[2026, 2027, 2028, 2029, 2030, 2031, 2032].map((a) => <option key={a}>{a}</option>)}</select></div>
            <div className="campo"><label>Empresa</label>
              <select value={empresaSel} onChange={(e) => setEmpresaSel(e.target.value as typeof empresaSel)}><option>Venier</option><option>Venbiere</option><option value="Ambas">Seleccionar Ambas</option></select></div>
            <div className="campo"><label>Zoom</label>
              <button className="btn" onClick={() => setZoom((z) => Math.max(70, z - 2))}>−</button>
              <button className="btn" onClick={() => setZoom((z) => Math.min(130, z + 2))}>+</button>
              <button className="btn" onClick={() => setZoom(100)}>{zoom}%</button></div>
          </div>
          <div className="fila" style={{ marginTop: 12 }}>
            <BotonArchivo texto="Venta proyectada" onFile={(f) => cargarSerie(f, "ventas")} />
            <BotonArchivo texto="Retiro proyectado" onFile={(f) => cargarSerie(f, "retiros")} />
            <BotonArchivo texto="Feriados" onFile={cargarFeriados} />
            <button className="btn" onClick={restaurar}>Restaurar todo</button>
          </div>
          <div className="fila" style={{ marginTop: 12 }}>
            <span className="estado">Desde pronóstico guardado:</span>
            <select value={pronSel} onChange={(e) => setPronSel(e.target.value)} aria-label="Pronóstico guardado">
              <option value="">— elegir —</option>{pron.map((p) => <option key={p.id} value={p.id}>{p.nombre}{p.anio ? ` (${p.anio})` : ""}</option>)}
            </select>
            <select value={modelo} onChange={(e) => setModelo(e.target.value as "ets" | "arima")} aria-label="Modelo"><option value="ets">ETS</option><option value="arima">ARIMA</option></select>
            <button className="btn" onClick={() => desdePronostico("ventas")}>Usar como ventas</button>
            <button className="btn" onClick={() => desdePronostico("retiros")}>Usar como retiros</button>
          </div>
          <div className="fila" style={{ marginTop: 12 }}>
            <button className="btn primario" onClick={() => XLSX.writeFile(exportarInterfaz(est, R), `Resumen_Completo_${est.anio}.xlsx`)}>Exportar interfaz</button>
            <button className="btn primario" onClick={() => {
              const ws = XLSX.utils.json_to_sheet(planDeCuentas(est, R)); const wb = XLSX.utils.book_new();
              XLSX.utils.book_append_sheet(wb, ws, "Plan de cuentas"); XLSX.writeFile(wb, `Plan_de_Cuentas_${est.anio}.xlsx`);
            }}>Exportar plan de cuentas</button>
            <button className="btn" onClick={() => XLSX.writeFile(plantillaAWorkbook(est), "Plantilla_Datos.xlsx")}>Descargar plantilla de datos</button>
            <BotonArchivo texto="Cargar plantilla de datos" onFile={cargarPlantilla} />
          </div>
          <div style={{ marginTop: aviso ? 12 : 0 }}><AvisoBox aviso={aviso} /></div>
          <div className="estado" style={{ marginTop: 8 }}>Las celdas amarillas se pueden editar (Enter o salir del campo para confirmar). Feriados cargados: {est.feriados.length}.</div>
        </section>

        <EscenarioBar<Estado> modulo="costos_variables" anio={est.anio} obtener={() => est} aplicar={(d) => setEst(d)}
          nota="Guarda todo: ventas, retiros, feriados y cada valor editable de las seis secciones." />

        <section className="panel">
          <h2>Volumen y retiros proyectados (HL)</h2>
          {([["Volumen de ventas proyectado HL", "v"], ["Objetivos de retiro HL", "r"], ["Retiro / volumen vendido (editable)", "p"]] as const).map(([titulo, tipo]) => (
            <div key={tipo}>
              <div className="sub">{titulo}</div>
              <div className="scroll"><table className="t">
                <thead><tr><th>Empresa</th>{MESES.map((m) => <th key={m}>{m}</th>)}<th>Total</th></tr></thead>
                <tbody>{mostrar.map((emp) => (
                  <tr key={emp}><td>{emp}</td>
                    {Array.from({ length: 12 }, (_, m) => tipo === "v" ? <td key={m}>{fmt2(R.ventas[emp][m])}</td>
                      : tipo === "r" ? <td key={m}>{R.retiros[emp][m] == null ? "" : fmt2(R.retiros[emp][m]!)}</td>
                      : <td key={m} className="edit"><NumCell valor={Number(R.ratios[emp][m].toFixed(2))} onCommit={(n) => setRatio(emp, m, n)} /></td>)}
                    <td className="tot">{tipo === "v" ? fmt2(sumaV(emp)) : tipo === "r" ? fmt2(sumaR(emp)) : ""}</td></tr>
                ))}</tbody></table></div>
            </div>
          ))}
          <div className="estado" style={{ marginTop: 6 }}>La tercera tabla está en porcentaje: al cambiarla se recalcula el retiro de ese mes.</div>
        </section>

        {SECCIONES.map(([k, titulo]) => (
          <details className="panel" open key={k}>
            <summary>{titulo}</summary>
            {mostrar.map((emp) => (
              <div key={emp}>
                <div className="fila" style={{ margin: "12px 0 6px" }}>
                  <span className="sub" style={{ margin: 0 }}>{emp}</span>
                  {k === "personal" && (
                    <div className="campo"><label>¿Sale de a 3 el camión siempre?</label>
                      <select value={est.saleTres[emp]} onChange={(e) => mutar((s) => { s.saleTres[emp] = e.target.value as "Si" | "No"; })}><option>Si</option><option>No</option></select></div>
                  )}
                </div>
                <Tabla filas={R[k][emp]} onEdit={editar(emp)} />
              </div>
            ))}
          </details>
        ))}
      </main>
    </>
  );
}
