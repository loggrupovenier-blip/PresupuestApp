"use client";
import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { Aviso, AvisoBox, Barra, BotonArchivo } from "@/components/ui";
import { aLibro, combinar, COLUMNAS_SALIDA, EMPRESAS_REALES, EmpresaReal, leerCostos, leerMaestro } from "@/lib/gastosReales";
import { fmt0, fmt2, leerLibro } from "@/lib/util";

type Obj = Record<string, unknown>;
const VISTA = ["Empresa", "Fecha Imp.", "Egreso", "Descripción Egreso", "Descripción Centro Costo", "Total Cpbte.", "PAQUETE"] as const;

function celda(v: unknown) {
  if (v == null) return "";
  if (v instanceof Date) return v.toLocaleDateString("es-AR", { timeZone: "UTC" });
  if (typeof v === "number") return fmt2(v);
  return String(v);
}

export default function GastosReales() {
  const [datos, setDatos] = useState<Partial<Record<EmpresaReal, Obj[]>>>({});
  const [nombres, setNombres] = useState<Partial<Record<EmpresaReal | "maestro", string>>>({});
  const [maestro, setMaestro] = useState<Map<string, string> | null>(null);
  const [aviso, setAviso] = useState<Aviso>(null);

  async function cargarCostos(emp: EmpresaReal, f: File) {
    try {
      const { filas, tieneEgreso } = leerCostos(await leerLibro(f, true));
      if (!filas.length) throw new Error("El archivo no tiene filas.");
      setDatos((d) => ({ ...d, [emp]: filas }));
      setNombres((n) => ({ ...n, [emp]: `${f.name} (${filas.length} registros)` }));
      setAviso(tieneEgreso
        ? { tipo: "ok", texto: `Costos de ${emp} cargados.` }
        : { tipo: "err", texto: `${f.name} no tiene la columna 'Egreso'. Puede que no sea el formato esperado: los paquetes no se van a asignar.` });
    } catch (e) { setAviso({ tipo: "err", texto: (e as Error).message }); }
  }

  async function cargarMaestro(f: File) {
    try {
      const m = leerMaestro(await leerLibro(f));
      setMaestro(m); setNombres((n) => ({ ...n, maestro: `${f.name} (${m.size} egresos)` }));
      setAviso({ tipo: "ok", texto: "Maestro cargado correctamente." });
    } catch (e) { setAviso({ tipo: "err", texto: (e as Error).message }); }
  }

  const resultado = useMemo(() => (maestro && Object.keys(datos).length ? combinar(datos, maestro) : null), [datos, maestro]);

  function exportar() {
    if (!resultado) return;
    XLSX.writeFile(aLibro(resultado), "Costos_Combinados.xlsx");
  }

  const cargadas = EMPRESAS_REALES.filter((e) => datos[e]).length;
  const idx = VISTA.map((c) => COLUMNAS_SALIDA.indexOf(c));

  return (
    <>
      <Barra titulo="Gastos reales" acento="var(--reales)" />
      <main className="cuerpo" style={{ "--accent": "var(--reales)" } as React.CSSProperties}>
        <section className="panel">
          <h2>Archivos de origen</h2>
          <div className="fila">
            {EMPRESAS_REALES.map((e) => <BotonArchivo key={e} texto={`Cargar costos ${e}`} onFile={(f) => cargarCostos(e, f)} />)}
            <BotonArchivo texto="Cargar maestro" onFile={cargarMaestro} />
          </div>
          <ul className="estado" style={{ margin: "10px 0 0", paddingLeft: 18 }}>
            {EMPRESAS_REALES.map((e) => <li key={e} className={nombres[e] ? "ok" : ""}>{e}: {nombres[e] ?? "sin cargar"}</li>)}
            <li className={nombres.maestro ? "ok" : ""}>Maestro (hoja &lsquo;egresos&rsquo;): {nombres.maestro ?? "sin cargar"}</li>
          </ul>
          <div className="fila" style={{ marginTop: 12 }}>
            <button className="btn primario" disabled={!resultado} onClick={exportar}>Exportar resultados a Excel</button>
            <button className="btn" onClick={() => { setDatos({}); setMaestro(null); setNombres({}); setAviso(null); }}>Empezar de nuevo</button>
          </div>
          {!resultado && <div className="estado" style={{ marginTop: 8 }}>Para exportar hace falta el maestro y al menos un archivo de costos{cargadas ? "" : " (todavía no cargaste ninguno)"}.</div>}
          <div style={{ marginTop: aviso ? 12 : 0 }}><AvisoBox aviso={aviso} /></div>
        </section>

        {resultado && (
          <section className="panel">
            <h2>Resultado</h2>
            <div className="scroll" style={{ maxWidth: 560 }}>
              <table className="t">
                <thead><tr><th>Empresa</th><th>Registros</th><th>Total Cpbte.</th></tr></thead>
                <tbody>
                  {resultado.resumen.map((r) => <tr key={r.empresa}><td>{r.empresa}</td><td>{fmt0(r.registros)}</td><td>{fmt2(r.total)}</td></tr>)}
                  <tr className="dest"><td>Total</td><td>{fmt0(resultado.filas.length)}</td><td>{fmt2(resultado.resumen.reduce((s, r) => s + r.total, 0))}</td></tr>
                </tbody>
              </table>
            </div>
            <div className={`aviso ${resultado.sinPaquete ? "err" : "ok"}`} style={{ marginTop: 12 }}>
              {resultado.sinPaquete
                ? `${fmt0(resultado.sinPaquete)} registros no tienen paquete: su código de egreso no figura en el maestro. Quedan con PAQUETE vacío en el Excel.`
                : "Todos los registros tienen paquete asignado."}
            </div>
            <div className="sub">Vista previa (primeros 50 registros)</div>
            <div className="scroll" style={{ maxHeight: "50vh" }}>
              <table className="t">
                <thead><tr>{VISTA.map((c) => <th key={c} className="txt">{c}</th>)}</tr></thead>
                <tbody>{resultado.filas.slice(0, 50).map((f, i) => (
                  <tr key={i}>{idx.map((j, k) => <td key={k} className="txt">{celda(f[j])}</td>)}</tr>
                ))}</tbody>
              </table>
            </div>
          </section>
        )}
      </main>
    </>
  );
}
