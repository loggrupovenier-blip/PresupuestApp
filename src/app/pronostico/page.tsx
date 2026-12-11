"use client";
import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { Aviso, AvisoBox, Barra, BotonArchivo, EscenarioBar } from "@/components/ui";
import { api, fmt0, fmt2, hojaAObjetos, leerLibro, parseFecha } from "@/lib/util";
import { generarPdf, Metrica } from "@/lib/pdfPronostico";

type Fila = { "Año-Mes": string; "hl pronosticado": number; "Escenario Pesimista": number; "Escenario Optimista": number };
interface Resultado { ets: Record<string, Fila[]>; arima: Record<string, Fila[]>; metricas: Metrica[]; log: string[] }
interface Guardado extends Resultado { anio: number }
interface Registro { empresa: string; fecha: string; hl: number }

export default function Pronostico() {
  const [archivo, setArchivo] = useState<string>("");
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [anio, setAnio] = useState(2026);
  const [res, setRes] = useState<Resultado | null>(null);
  const [aviso, setAviso] = useState<Aviso>(null);
  const [corriendo, setCorriendo] = useState(false);

  async function cargar(f: File) {
    try {
      const filas = hojaAObjetos(await leerLibro(f));
      const norm = filas.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.trim().toLowerCase(), v])));
      const falta = ["periodo", "empresa", "unidad de negocio", "hl"].filter((c) => !(norm[0] && c in norm[0]));
      if (falta.length) throw new Error(`El archivo no contiene las columnas requeridas: ${falta.join(", ")}`);
      // Se agrupa en el navegador (empresa + mes) para enviar pocos datos al servidor.
      const acum = new Map<string, Registro>();
      for (const r of norm) {
        const d = parseFecha(r["periodo"]); const hl = Number(r["hl"]);
        if (!d || !Number.isFinite(hl)) continue;
        const fecha = `${d.y}-${String(d.m).padStart(2, "0")}-01`;
        const k = `${r["empresa"]}|${fecha}`;
        const a = acum.get(k);
        if (a) a.hl += hl; else acum.set(k, { empresa: String(r["empresa"]), fecha, hl });
      }
      const regs = [...acum.values()];
      if (!regs.length) throw new Error("No se encontraron filas válidas (período y HL).");
      setRegistros(regs); setArchivo(f.name); setRes(null);
      setAviso({ tipo: "ok", texto: `${f.name}: ${regs.length} registros mensuales, ${new Set(regs.map((r) => r.empresa)).size} empresas.` });
    } catch (e) { setAviso({ tipo: "err", texto: (e as Error).message }); }
  }

  async function ejecutar() {
    setCorriendo(true); setAviso({ tipo: "info", texto: "Ajustando modelos ETS y ARIMA… puede tardar hasta un minuto." }); setRes(null);
    try {
      const r = await api<Resultado>("/api/pronostico", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ anio, registros }) });
      setRes(r); setAviso({ tipo: "ok", texto: "Pronóstico completado. Ya podés exportar o guardar el resultado." });
    } catch (e) { setAviso({ tipo: "err", texto: (e as Error).message }); }
    setCorriendo(false);
  }

  function exportarExcel() {
    if (!res) return;
    for (const [nombre, datos] of [["Pronostico_ETS.xlsx", res.ets], ["Pronostico_ARIMA.xlsx", res.arima]] as const) {
      if (!Object.keys(datos).length) continue;
      const wb = XLSX.utils.book_new();
      for (const [emp, filas] of Object.entries(datos)) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(filas), emp.slice(0, 31));
      XLSX.writeFile(wb, nombre);
    }
  }
  function exportarPdf() { if (res) generarPdf(res.metricas, anio).save("Informe_Modelos_ARIMA_ETS.pdf"); }

  const empresas = useMemo(() => (res ? Object.keys({ ...res.ets, ...res.arima }) : []), [res]);

  return (
    <>
      <Barra titulo="Proyección de ventas" acento="var(--pronostico)" />
      <main className="cuerpo" style={{ "--accent": "var(--pronostico)" } as React.CSSProperties}>
        <section className="panel">
          <h2>Datos históricos</h2>
          <div className="fila">
            <BotonArchivo texto="Elegir Excel de ventas" onFile={cargar} />
            <span className="estado">{archivo || "Columnas requeridas: periodo, empresa, unidad de negocio, hl"}</span>
          </div>
          <div className="fila" style={{ marginTop: 12 }}>
            <div className="campo"><label>Año de proyección</label>
              <select value={anio} onChange={(e) => setAnio(Number(e.target.value))}>{[2026, 2027, 2028, 2029, 2030, 2031, 2032].map((a) => <option key={a}>{a}</option>)}</select></div>
            <button className="btn primario" disabled={!registros.length || corriendo} onClick={ejecutar}>{corriendo ? "Calculando…" : "Ejecutar pronóstico"}</button>
            <button className="btn" disabled={!res} onClick={exportarExcel}>Exportar Excel</button>
            <button className="btn" disabled={!res?.metricas.length} onClick={exportarPdf}>Exportar PDF</button>
          </div>
          <div style={{ marginTop: 12 }}><AvisoBox aviso={aviso} /></div>
        </section>

        <EscenarioBar<Guardado>
          modulo="pronostico" anio={anio}
          obtener={() => ({ ...(res as Resultado), anio })}
          aplicar={(d) => { setRes(d); setAnio(d.anio); }}
          nota="Se guarda el resultado del pronóstico. Costos variables puede leerlo directamente desde acá."
        />

        {res && (
          <>
            {res.metricas.length > 0 && (
              <section className="panel">
                <h2>Métricas de ajuste</h2>
                <p className="estado" style={{ marginTop: 0 }}>Elegí primero por MAPE: más bajo es mejor. RMSE y AICc desempatan.</p>
                <div className="scroll"><table className="t"><thead><tr><th>Empresa</th><th className="txt">Modelo</th><th>MAPE %</th><th>RMSE</th><th>AICc</th></tr></thead>
                  <tbody>{res.metricas.map((m, i) => <tr key={i}><td>{m.Empresa}</td><td className="txt">{m.Modelo}</td><td>{fmt2(m.MAPE)}</td><td>{fmt2(m.RMSE)}</td><td>{m.AICc == null ? "-" : fmt2(m.AICc)}</td></tr>)}</tbody></table></div>
              </section>
            )}
            {empresas.map((emp) => (
              <details className="panel" open key={emp}>
                <summary>{emp}</summary>
                {(["ets", "arima"] as const).map((k) => res[k][emp] && (
                  <div key={k}>
                    <div className="sub">{k === "ets" ? "ETS" : "ARIMA"}</div>
                    <div className="scroll"><table className="t"><thead><tr><th className="txt">Año-Mes</th><th>HL pronosticado</th><th>Escenario pesimista</th><th>Escenario optimista</th></tr></thead>
                      <tbody>{res[k][emp].map((f) => <tr key={f["Año-Mes"]}><td>{f["Año-Mes"].slice(0, 7)}</td><td>{fmt0(f["hl pronosticado"])}</td><td>{fmt0(f["Escenario Pesimista"])}</td><td>{fmt0(f["Escenario Optimista"])}</td></tr>)}</tbody></table></div>
                  </div>
                ))}
              </details>
            ))}
            <details className="panel"><summary>Registro del proceso</summary><pre className="estado" style={{ whiteSpace: "pre-wrap", margin: 0 }}>{res.log.join("\n")}</pre></details>
          </>
        )}
      </main>
    </>
  );
}
