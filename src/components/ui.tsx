"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { aNumero, api } from "@/lib/util";

export function Barra({ titulo, acento }: { titulo?: string; acento?: string }) {
  async function salir() {
    await fetch("/api/logout", { method: "POST" });
    window.location.href = "/login";
  }
  return (
    <header className="barra" style={acento ? ({ borderTop: `4px solid ${acento}` } as React.CSSProperties) : undefined}>
      <Link href="/" className="marca">PresupuestApp</Link>
      {titulo && <span className="ruta">/ {titulo}</span>}
      <span className="sep" />
      {titulo && <Link href="/" className="btn">Menú principal</Link>}
      <button className="btn" onClick={salir}>Salir</button>
    </header>
  );
}

export type Aviso = { tipo: "ok" | "err" | "info"; texto: string } | null;
export function AvisoBox({ aviso }: { aviso: Aviso }) {
  if (!aviso) return null;
  return <div className={`aviso ${aviso.tipo === "info" ? "" : aviso.tipo}`} role="status">{aviso.texto}</div>;
}

/** Celda numérica editable: confirma con Enter o al salir del campo. */
export function NumCell({ valor, onCommit, entero }: { valor: number; onCommit: (n: number) => void; entero?: boolean }) {
  const [t, setT] = useState(String(valor));
  useEffect(() => setT(String(valor)), [valor]);
  function commit() {
    const n = aNumero(t);
    if (n == null || (entero && !Number.isFinite(n))) { setT(String(valor)); return; }
    if (n !== valor) onCommit(n);
  }
  return (
    <input className="celda" inputMode="decimal" value={t} onChange={(e) => setT(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") { setT(String(valor)); (e.target as HTMLInputElement).blur(); } }} />
  );
}

interface Item { id: number; nombre: string; anio: number | null; actualizado: string }

/** Guardar / cargar escenarios en Neon. */
export function EscenarioBar<T>({ modulo, anio, obtener, aplicar, nota }: {
  modulo: "costos_fijos" | "costos_variables" | "pronostico"; anio: number | string;
  obtener: () => T; aplicar: (d: T) => void; nota?: string;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const [nombre, setNombre] = useState("");
  const [sel, setSel] = useState("");
  const [msg, setMsg] = useState<Aviso>(null);
  const [ocupado, setOcupado] = useState(false);

  async function listar() {
    try { setItems((await api<{ escenarios: Item[] }>(`/api/escenarios?modulo=${modulo}`)).escenarios); }
    catch (e) { setMsg({ tipo: "err", texto: (e as Error).message }); }
  }
  useEffect(() => { listar(); /* eslint-disable-next-line */ }, []);

  async function guardar() {
    if (!nombre.trim()) return setMsg({ tipo: "err", texto: "Escribí un nombre para guardar el escenario." });
    setOcupado(true);
    try {
      await api("/api/escenarios", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modulo, nombre, anio: Number(anio), data: obtener() }) });
      setMsg({ tipo: "ok", texto: `Escenario '${nombre}' guardado.` });
      await listar();
    } catch (e) { setMsg({ tipo: "err", texto: (e as Error).message }); }
    setOcupado(false);
  }
  async function cargar() {
    if (!sel) return;
    setOcupado(true);
    try {
      const r = await api<{ nombre: string; data: T }>(`/api/escenarios/${sel}`);
      aplicar(r.data); setNombre(r.nombre);
      setMsg({ tipo: "ok", texto: `Escenario '${r.nombre}' cargado.` });
    } catch (e) { setMsg({ tipo: "err", texto: (e as Error).message }); }
    setOcupado(false);
  }
  async function borrar() {
    if (!sel || !confirm("¿Eliminar este escenario guardado?")) return;
    try { await api(`/api/escenarios/${sel}`, { method: "DELETE" }); setSel(""); await listar(); setMsg({ tipo: "ok", texto: "Escenario eliminado." }); }
    catch (e) { setMsg({ tipo: "err", texto: (e as Error).message }); }
  }
  return (
    <section className="panel">
      <h2>Escenarios guardados</h2>
      <div className="fila">
        <div className="campo"><label>Nombre</label><input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="ej.: Presupuesto 2026 base" /></div>
        <button className="btn primario" disabled={ocupado} onClick={guardar}>Guardar escenario</button>
        <span style={{ width: 16 }} />
        <select value={sel} onChange={(e) => setSel(e.target.value)} aria-label="Escenarios guardados">
          <option value="">— elegir guardado —</option>
          {items.map((i) => <option key={i.id} value={i.id}>{i.nombre}{i.anio ? ` (${i.anio})` : ""} · {new Date(i.actualizado).toLocaleDateString("es-AR")}</option>)}
        </select>
        <button className="btn" disabled={!sel || ocupado} onClick={cargar}>Cargar</button>
        <button className="btn peligro" disabled={!sel} onClick={borrar}>Eliminar</button>
      </div>
      {nota && <div className="estado" style={{ marginTop: 6 }}>{nota}</div>}
      <div style={{ marginTop: msg ? 10 : 0 }}><AvisoBox aviso={msg} /></div>
    </section>
  );
}

/** Botón que abre un selector de archivos. */
export function BotonArchivo({ texto, accept = ".xlsx,.xls", onFile }: { texto: string; accept?: string; onFile: (f: File) => void }) {
  return (
    <label className="btn" style={{ cursor: "pointer" }}>
      {texto}
      <input type="file" accept={accept} hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
    </label>
  );
}
