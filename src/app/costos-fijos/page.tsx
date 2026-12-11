"use client";
import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { Aviso, AvisoBox, Barra, BotonArchivo, EscenarioBar } from "@/components/ui";
import {
  Ajuste, ajusteVacio, aplicarAjustes, COLS_AJUSTE, COLS_FILTRO, EntradaGenerar, FilaProy, generarProyeccion, recalc, validarColumnas,
} from "@/lib/costosFijos";
import { fmt0, fmt2, hojaAObjetos, leerLibro } from "@/lib/util";

type Obj = Record<string, unknown>;
const POR_PAGINA = 100;
interface Guardado { anio: string; filas: FilaProy[]; ajustes: Ajuste[] }

export default function CostosFijos() {
  const [gastos, setGastos] = useState<Obj[] | null>(null);
  const [egresos, setEgresos] = useState<Obj[] | null>(null);
  const [paquetes, setPaquetes] = useState<Obj[] | null>(null);
  const [inflacion, setInflacion] = useState<Obj[] | null>(null);
  const [etiquetas, setEtiquetas] = useState({ gastos: "", maestros: "", inflacion: "" });
  const [anio, setAnio] = useState("2026");
  const [base, setBase] = useState<FilaProy[]>([]);           // proyección completa
  const [filtros, setFiltros] = useState<Record<string, string>>({});
  const [filtrosAplicados, setFiltrosAplicados] = useState<Record<string, string>>({});
  const [seleccion, setSeleccion] = useState<Set<number>>(new Set());
  const [pagina, setPagina] = useState(0);
  const [ajustes, setAjustes] = useState<Ajuste[]>([ajusteVacio()]);
  const [aviso, setAviso] = useState<Aviso>(null);

  const visibles = useMemo(() => base.filter((f) =>
    Object.entries(filtrosAplicados).every(([c, v]) => !v.trim() || String((f as unknown as Obj)[c] ?? "").toLowerCase().includes(v.trim().toLowerCase()))), [base, filtrosAplicados]);
  const totales = useMemo(() => {
    const o = visibles.reduce((s, f) => s + f["Total Cpbte."], 0), p = visibles.reduce((s, f) => s + f["Costo Proyecto"], 0);
    return { o, p, v: o > 0 ? (p / o - 1) * 100 : 0 };
  }, [visibles]);
  const valoresUnicos = useMemo(() => Object.fromEntries(COLS_FILTRO.map((c) => [c, [...new Set(base.map((f) => String((f as unknown as Obj)[c])))].filter(Boolean).sort()])), [base]);
  const paginas = Math.max(1, Math.ceil(visibles.length / POR_PAGINA));
  const pag = Math.min(pagina, paginas - 1);

  async function leer(f: File, que: "gastos" | "maestros" | "inflacion") {
    try {
      const wb = await leerLibro(f);
      if (que === "gastos") {
        const filas = hojaAObjetos(wb);
        validarColumnas(filas, ["Fecha Imp.", "Egreso", "Descripción Centro Costo", "Descripción Rubro", "Descripción Egreso", "Descripción Cuenta Acreedora", "Total Cpbte.", "Empresa"], "El Excel de gastos");
        setGastos(filas); setEtiquetas((t) => ({ ...t, gastos: `${f.name} (${filas.length} registros)` }));
      } else if (que === "maestros") {
        const eg = hojaAObjetos(wb, "Egresos"), pq = hojaAObjetos(wb, "Paquetes");
        validarColumnas(eg, ["Codigo EGRESO", "Codigo PAQUETE"], "La hoja 'Egresos'");
        validarColumnas(pq, ["Codigo"], "La hoja 'Paquetes'");
        setEgresos(eg); setPaquetes(pq); setEtiquetas((t) => ({ ...t, maestros: `${f.name} (Egresos: ${eg.length}, Paquetes: ${pq.length})` }));
      } else {
        let infl = hojaAObjetos(wb);
        for (const alt of ["Inflación Mensual Proyectada interanual", "Inflacion interanual"])
          infl = infl.map((r) => (alt in r ? { ...r, "Inflacion Mensual Proyectada interanual": r[alt] } : r));
        validarColumnas(infl, ["Mes", "Inflacion Mensual Proyectada interanual"], "El archivo de inflación");
        setInflacion(infl); setEtiquetas((t) => ({ ...t, inflacion: `${f.name} (${infl.length} meses)` }));
      }
      setAviso({ tipo: "ok", texto: `${f.name} cargado correctamente.` });
    } catch (e) { setAviso({ tipo: "err", texto: (e as Error).message }); }
  }

  function generar() {
    if (!gastos) return setAviso({ tipo: "err", texto: "Primero cargá el Excel de gastos." });
    if (!egresos || !paquetes) return setAviso({ tipo: "err", texto: "Primero cargá los archivos maestros." });
    if (!inflacion) return setAviso({ tipo: "err", texto: "Primero cargá la proyección de inflación." });
    try {
      const { filas, log } = generarProyeccion({ gastos, egresos, paquetes, inflacion, anio } as EntradaGenerar);
      setBase(filas); setFiltros({}); setFiltrosAplicados({}); setSeleccion(new Set()); setPagina(0);
      setAviso({ tipo: "ok", texto: `Proyección generada con ${filas.length} registros. ${log.join(" · ")}` });
    } catch (e) { setAviso({ tipo: "err", texto: (e as Error).message }); }
  }

  function editarVariacion(id: number) {
    const f = base.find((x) => x.id === id)!;
    const t = prompt("Variación presupuestaria (0.0 a 2.0):", String(f["Variacion Presupuest."]));
    if (t == null) return;
    const n = Number(t.replace(",", "."));
    if (!Number.isFinite(n) || n < 0 || n > 2) return setAviso({ tipo: "err", texto: "El valor debe ser un número entre 0.0 y 2.0." });
    setBase((b) => b.map((x) => (x.id === id ? { ...x, "Variacion Presupuest.": n, "Costo Proyecto": recalc(x, n) } : x)));
  }

  function eliminarSeleccion() {
    if (!seleccion.size) return setAviso({ tipo: "err", texto: "No seleccionaste ningún registro." });
    if (!confirm(`¿Eliminar ${seleccion.size} registro(s)?`)) return;
    setBase((b) => b.filter((f) => !seleccion.has(f.id)));
    setSeleccion(new Set());
  }

  function realizarAjustes() {
    if (!base.length) return setAviso({ tipo: "err", texto: "Primero generá la proyección." });
    const { filas, ajustadas } = aplicarAjustes(base, ajustes);
    setBase(filas);
    setAviso({ tipo: "ok", texto: `Ajustes aplicados a ${ajustadas} registros.` });
  }

  function exportar() {
    if (!visibles.length) return setAviso({ tipo: "err", texto: "No hay datos para exportar." });
    const cols = [...COLS_FILTRO, "Total Cpbte.", "Inflacion Mensual Prc", "Variacion Presupuest.", "Costo Proyecto"];
    const filas = visibles.map((f) => cols.map((c) => (f as unknown as Obj)[c]));
    const ws = XLSX.utils.aoa_to_sheet([cols, ...filas] as never);
    const rango = XLSX.utils.decode_range(ws["!ref"]!);
    for (let r = 1; r <= rango.e.r; r++) for (const [c, z] of [[7, "#,##0.00"], [8, "0.0000"], [9, "0.0000"], [10, "#,##0.00"]] as const) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })]; if (cell) cell.z = z;
    }
    ws["!cols"] = cols.map((c, i) => ({ wch: i < 7 ? 28 : 18 }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Proyeccion_Gastos");
    XLSX.writeFile(wb, `Proyeccion_Gastos_${anio}.xlsx`);
  }

  function setAj(i: number, campo: keyof Ajuste, v: string) {
    setAjustes((a) => a.map((x, j) => (j === i ? { ...x, [campo]: campo === "variacion" ? Math.max(0, Number(v) || 0) : v } : x)));
  }
  function reiniciar() {
    if (base.length && !confirm("Se perderán todos los datos cargados. ¿Continuar?")) return;
    setGastos(null); setEgresos(null); setPaquetes(null); setInflacion(null); setEtiquetas({ gastos: "", maestros: "", inflacion: "" });
    setBase([]); setFiltros({}); setFiltrosAplicados({}); setSeleccion(new Set()); setAjustes([ajusteVacio()]); setAviso(null);
  }

  const pagina_filas = visibles.slice(pag * POR_PAGINA, (pag + 1) * POR_PAGINA);

  return (
    <>
      <Barra titulo="Costos fijos" acento="var(--fijos)" />
      <main className="cuerpo" style={{ "--accent": "var(--fijos)" } as React.CSSProperties}>
        <section className="panel">
          <h2>1 · Archivos de origen</h2>
          <div className="fila">
            <BotonArchivo texto="Excel de gastos" onFile={(f) => leer(f, "gastos")} />
            <BotonArchivo texto="Archivos maestros" onFile={(f) => leer(f, "maestros")} />
            <BotonArchivo texto="Proyección de inflación" onFile={(f) => leer(f, "inflacion")} />
            <button className="btn" onClick={reiniciar}>Empezar de nuevo</button>
          </div>
          <ul className="estado" style={{ margin: "8px 0 0", paddingLeft: 18 }}>
            <li className={etiquetas.gastos ? "ok" : ""}>Gastos: {etiquetas.gastos || "sin cargar"}</li>
            <li className={etiquetas.maestros ? "ok" : ""}>Maestros: {etiquetas.maestros || "sin cargar"}</li>
            <li className={etiquetas.inflacion ? "ok" : ""}>Inflación: {etiquetas.inflacion || "sin cargar"}</li>
          </ul>
          <div className="fila" style={{ marginTop: 12 }}>
            <div className="campo"><label>Año de proyección</label>
              <select value={anio} onChange={(e) => setAnio(e.target.value)}>{["2026", "2027", "2028", "2029", "2030", "2031", "2032", "2033"].map((a) => <option key={a}>{a}</option>)}</select></div>
            <button className="btn primario" onClick={generar}>Generar proyección</button>
            <button className="btn" disabled={!base.length} onClick={exportar}>Exportar a Excel</button>
          </div>
          <div style={{ marginTop: 12 }}><AvisoBox aviso={aviso} /></div>
        </section>

        <EscenarioBar<Guardado>
          modulo="costos_fijos" anio={anio}
          obtener={() => ({ anio, filas: base, ajustes })}
          aplicar={(d) => { setAnio(d.anio); setBase(d.filas); setAjustes(d.ajustes?.length ? d.ajustes : [ajusteVacio()]); setSeleccion(new Set()); setFiltrosAplicados({}); setFiltros({}); }}
          nota="Guarda la proyección ya generada y los ajustes, así no hace falta volver a subir los Excel."
        />

        <section className="panel">
          <h2>2 · Proyección de gastos</h2>
          <div className="fila" style={{ marginBottom: 10 }}>
            {COLS_FILTRO.map((c) => (
              <div className="campo" key={c}>
                <label>{c}</label>
                <input type="text" list={`dl-${c}`} value={filtros[c] ?? ""} style={{ width: 150 }}
                  onChange={(e) => setFiltros({ ...filtros, [c]: e.target.value })} />
                <datalist id={`dl-${c}`}>{(valoresUnicos[c] as string[] | undefined)?.slice(0, 500).map((v) => <option key={v} value={v} />)}</datalist>
              </div>
            ))}
          </div>
          <div className="fila" style={{ marginBottom: 10 }}>
            <button className="btn primario" onClick={() => { setFiltrosAplicados(filtros); setPagina(0); }}>Aplicar filtro</button>
            <button className="btn" onClick={() => { setFiltros({}); setFiltrosAplicados({}); setPagina(0); }}>Limpiar filtro</button>
            <button className="btn" onClick={() => setSeleccion(new Set(visibles.map((f) => f.id)))}>Seleccionar todo ({visibles.length})</button>
            <button className="btn" onClick={() => setSeleccion(new Set())}>Quitar selección</button>
            <button className="btn peligro" onClick={eliminarSeleccion}>Eliminar seleccionados ({seleccion.size})</button>
          </div>

          <div className="scroll" style={{ maxHeight: "62vh" }}>
            <table className="t">
              <thead><tr><th style={{ minWidth: 0, width: 36 }}></th>{COLS_FILTRO.map((c) => <th key={c} className="txt">{c}</th>)}
                <th>Total Cpbte.</th><th>Inflación mensual</th><th>Variación presup.</th><th>Costo proyecto</th></tr></thead>
              <tbody>
                {pagina_filas.map((f) => (
                  <tr key={f.id} className={seleccion.has(f.id) ? "sel" : ""}>
                    <td style={{ minWidth: 0 }}><input type="checkbox" aria-label="Seleccionar fila" checked={seleccion.has(f.id)}
                      onChange={() => setSeleccion((s) => { const n = new Set(s); n.has(f.id) ? n.delete(f.id) : n.add(f.id); return n; })} /></td>
                    {COLS_FILTRO.map((c) => <td key={c} className="txt">{String((f as unknown as Obj)[c])}</td>)}
                    <td>{fmt2(f["Total Cpbte."])}</td><td>{f["Inflacion Mensual Prc"].toFixed(4)}</td>
                    <td className="edit" title="Doble clic para editar" onDoubleClick={() => editarVariacion(f.id)} style={{ cursor: "pointer" }}>{f["Variacion Presupuest."].toFixed(2)}</td>
                    <td>{fmt2(f["Costo Proyecto"])}</td>
                  </tr>
                ))}
                {!pagina_filas.length && <tr><td colSpan={12} className="txt" style={{ padding: 20, textAlign: "center" }}>Todavía no hay registros. Cargá los tres archivos y generá la proyección.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="fila" style={{ marginTop: 10, justifyContent: "space-between" }}>
            <div className="estado">Registros: {fmt0(visibles.length)} · Total original: ${fmt2(totales.o)} · Total proyectado: ${fmt2(totales.p)} · Variación: {fmt2(totales.v)}%</div>
            <div className="fila">
              <button className="btn" disabled={pag === 0} onClick={() => setPagina(pag - 1)}>Anterior</button>
              <span className="estado">Página {pag + 1} de {paginas}</span>
              <button className="btn" disabled={pag >= paginas - 1} onClick={() => setPagina(pag + 1)}>Siguiente</button>
            </div>
          </div>
        </section>

        <section className="panel">
          <h2>3 · Ajustes presupuestarios</h2>
          <p className="estado" style={{ marginTop: 0 }}>Cada fila ajusta los registros que coinciden con los criterios completados (los vacíos no filtran). Si un registro coincide con varias filas, gana la más específica.</p>
          <div className="scroll">
            <table className="t">
              <thead><tr>{COLS_AJUSTE.map((c) => <th key={c} className="txt">{c}</th>)}<th>Variación</th><th></th></tr></thead>
              <tbody>
                {ajustes.map((a, i) => (
                  <tr key={i}>
                    {COLS_AJUSTE.map((c) => (
                      <td key={c} className="txt edit"><input className="celda ancho" style={{ minWidth: 130 }} list={`dl-${c}`} value={a[c]} onChange={(e) => setAj(i, c, e.target.value)} /></td>
                    ))}
                    <td className="edit"><input className="celda" type="number" min={0} step={0.01} value={a.variacion} onChange={(e) => setAj(i, "variacion", e.target.value)} /></td>
                    <td><button className="btn peligro" onClick={() => setAjustes((x) => (x.length > 1 ? x.filter((_, j) => j !== i) : [ajusteVacio()]))}>Quitar</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="fila" style={{ marginTop: 10 }}>
            <button className="btn" onClick={() => setAjustes([...ajustes, ajusteVacio()])}>+ Agregar fila</button>
            <button className="btn primario" onClick={realizarAjustes}>Realizar ajuste en presupuesto</button>
          </div>
        </section>
      </main>
    </>
  );
}
