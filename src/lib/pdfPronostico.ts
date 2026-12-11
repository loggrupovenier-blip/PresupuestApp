import { jsPDF } from "jspdf";

export interface Metrica { Empresa: string; Modelo: string; MAPE: number; RMSE: number; AICc: number | null }

const BLOQUES: [string, string][] = [
  ["Modelo ARIMA (AutoRegressive Integrated Moving Average)",
   "¿Qué es? Modelo estadístico de series temporales que pronostica valores futuros a partir de los patrones del pasado, combinando componentes autorregresivos (AR), de integración (I) y de medias móviles (MA).\n¿Cuándo se utiliza? Cuando la serie presenta dependencia temporal y posibles tendencias.\nObjetivo: modelar la dependencia temporal y generar predicciones precisas a corto y mediano plazo usando solo la información histórica."],
  ["Modelo ETS (Error-Trend-Seasonality)",
   "¿Qué es? Familia de modelos de suavizado exponencial que descompone la serie en Error, Tendencia y Estacionalidad.\n¿Cuándo se utiliza? Cuando la serie tiene patrones regulares y se busca un modelo suave y adaptativo, sin necesidad de estacionarizar.\nObjetivo: producir pronósticos que respondan rápido a los cambios recientes, manteniendo la estructura de tendencia y estacionalidad."],
  ["MAPE (Mean Absolute Percentage Error)",
   "Porcentaje promedio de error entre valores reales y pronosticados. Interpretación: <10% excelente; 10%-20% bueno; 20%-50% aceptable; >50% pobre. Más chico = mejor. Es la primera métrica para elegir modelo."],
  ["RMSE (Root Mean Squared Error)",
   "Raíz cuadrada del promedio de los errores al cuadrado, en las mismas unidades de la variable (hl). Penaliza más los desvíos grandes. Más chico = mejor."],
  ["AICc (Akaike Information Criterion corregido)",
   "Equilibra ajuste y complejidad del modelo, penalizando el exceso de parámetros. Sirve para elegir sin sobreajustar. Más chico = mejor."],
];

export function generarPdf(metricas: Metrica[], anio: number): jsPDF {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth() - 100;
  let y = 60;
  const salto = (h: number) => { if (y + h > 780) { doc.addPage(); y = 60; } };
  const parrafo = (t: string, size = 10, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal"); doc.setFontSize(size);
    for (const linea of doc.splitTextToSize(t, W) as string[]) { salto(size + 4); doc.text(linea, 50, y); y += size + 4; }
  };
  parrafo("Informe comparativo de modelos ARIMA y ETS", 16, true); y += 6;
  parrafo(`Modelos de series temporales usados para pronosticar las ventas mensuales (en hectolitros). Año de proyección: ${anio}.`);
  y += 8;
  for (const [t, c] of BLOQUES) { salto(60); parrafo(t, 12, true); parrafo(c); y += 8; }

  salto(120); parrafo("Comparación de métricas (promedio de todas las empresas)", 12, true); y += 4;
  const prom = (m: string, k: "MAPE" | "RMSE" | "AICc") => {
    const v = metricas.filter((x) => x.Modelo === m && x[k] != null).map((x) => x[k] as number);
    return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(2) : "-";
  };
  const filas = [["Métrica", "ETS", "ARIMA"], ...(["MAPE", "RMSE", "AICc"] as const).map((k) => [k, prom("ETS", k), prom("ARIMA", k)])];
  for (const [i, f] of filas.entries()) {
    doc.setFont("helvetica", i === 0 ? "bold" : "normal"); doc.setFontSize(10);
    f.forEach((c, j) => doc.text(c, 50 + j * 130, y));
    y += 16;
  }
  return doc;
}
