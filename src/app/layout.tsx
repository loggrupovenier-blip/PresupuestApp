import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "PresupuestApp", description: "Simulador de costos y proyección de ventas" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
