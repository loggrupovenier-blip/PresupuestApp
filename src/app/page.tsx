import Link from "next/link";
import { redirect } from "next/navigation";
import { haySesion } from "@/lib/auth";
import { Barra } from "@/components/ui";

const MODULOS = [
  { href: "/pronostico", color: "var(--pronostico)", titulo: "Proyección de ventas", texto: "Pronostica los hectolitros mensuales por empresa con modelos ETS y ARIMA, compara su precisión y guarda el resultado." },
  { href: "/costos-variables", color: "var(--variables)", titulo: "Costos variables", texto: "Convierte ventas y retiros proyectados en viajes, personal, uso de autoelevadores y flota, y arma el plan de cuentas." },
  { href: "/costos-fijos", color: "var(--fijos)", titulo: "Costos fijos", texto: "Proyecta el gasto histórico con inflación mensual, aplica ajustes presupuestarios y exporta el resultado." },
];

export const dynamic = "force-dynamic";

export default async function Inicio() {
  if (!(await haySesion())) redirect("/login");
  return (
    <>
      <Barra />
      <main className="cuerpo menu">
        <h1>PresupuestApp</h1>
        <p className="lema">Elegí un módulo. La proyección de ventas alimenta a los costos variables: podés cargar el pronóstico guardado sin pasar por Excel.</p>
        {MODULOS.map((m) => (
          <Link key={m.href} href={m.href} className="modulo" style={{ "--c": m.color } as React.CSSProperties}>
            <span className="barra-c" />
            <div><h2>{m.titulo}</h2><p>{m.texto}</p></div>
            <span className="ir">Abrir</span>
          </Link>
        ))}
        <p className="pie">Versión web 2.0 · Los datos guardados viven en Neon.</p>
      </main>
    </>
  );
}
