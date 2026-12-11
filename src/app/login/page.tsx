"use client";
import { useState } from "react";

export default function Login() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true); setError("");
    const r = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
    if (r.ok) window.location.href = "/";
    else { setError((await r.json().catch(() => ({}))).error || "No se pudo iniciar sesión."); setOcupado(false); }
  }
  return (
    <main className="login panel">
      <h1 style={{ fontSize: "1.5rem", marginBottom: 14 }}>PresupuestApp</h1>
      <form onSubmit={entrar} className="fila" style={{ flexDirection: "column", alignItems: "stretch" }}>
        <label htmlFor="pw" className="estado">Contraseña</label>
        <input id="pw" type="password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <div className="aviso err">{error}</div>}
        <button className="btn primario" disabled={ocupado || !password}>Ingresar</button>
      </form>
    </main>
  );
}
