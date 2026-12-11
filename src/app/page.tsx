import Link from "next/link";
import { Barra } from "@/components/ui";

const MODULOS = [
  { href: "/pronostico", color: "var(--pronostico)", titulo: "Proyección de ventas", texto: "Pronostica los hectolitros mensuales por empresa con modelos ETS y ARIMA, compara su precisión y guarda el resultado." },
  { href: "/costos-variables", color: "var(--variables)", titulo: "Costos variables", texto: "Convierte ventas y retiros proyectados en viajes, personal, uso de autoelevadores y flota, y arma el plan de cuentas." },
  { href: "/costos-fijos", color: "var(--fijos)", titulo: "Costos fijos", texto: "Proyecta el gasto histórico con inflación mensual, aplica ajustes presupuestarios y exporta el resultado." },
  { href: "/gastos-reales", color: "var(--reales)", titulo: "Gastos reales", texto: "Unifica los costos reales de Venier, Venbiere y CV Trade, asigna el paquete de cada egreso según el maestro y exporta un único Excel." },
];

export default function Inicio() {
  return (
    <>
      <Barra />
      <main className="cuerpo menu">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="Grupo Venier" className="logo-home" />
        <h1>PresupuestApp</h1>
        <p className="lema">Elegí un módulo. La proyección de ventas alimenta a los costos variables: podés cargar el pronóstico guardado sin pasar por Excel.</p>
        {MODULOS.map((m) => (
          <Link key={m.href} href={m.href} className="modulo" style={{ "--c": m.color } as React.CSSProperties}>
            <span className="barra-c" />
            <div><h2>{m.titulo}</h2><p>{m.texto}</p></div>
            <span className="ir">Abrir</span>
          </Link>
        ))}
        <p className="pie">Versión Web 2.0 - Creada por Matías Santini</p>
      </main>
    </>
  );
}
