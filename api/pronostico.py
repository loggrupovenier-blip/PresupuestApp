"""Función serverless de Vercel: pronóstico de ventas (ETS + SARIMAX).

Recibe JSON:  { "anio": 2026, "registros": [ {"empresa": "...", "fecha": "YYYY-MM-DD", "hl": 123.4}, ... ] }
Devuelve JSON con resultados ETS, ARIMA, métricas y un log de proceso.
La lógica es la misma de pronostico_ventas.py (versión escritorio).
"""
import hashlib
import hmac
import json
import os
import time
import warnings
from datetime import datetime
from http.server import BaseHTTPRequestHandler
from math import sqrt

import numpy as np
import pandas as pd

warnings.filterwarnings("ignore")


def mape(y, yhat):
    y = np.asarray(y, dtype=float)
    yhat = np.asarray(yhat, dtype=float)
    eps = np.finfo(np.float64).eps
    return float(np.mean(np.abs(yhat - y) / np.maximum(np.abs(y), eps)))


def rmse(y, yhat):
    y = np.asarray(y, dtype=float)
    yhat = np.asarray(yhat, dtype=float)
    return float(sqrt(np.mean((y - yhat) ** 2)))


def calcular(anio, registros):
    from statsmodels.tsa.holtwinters import ExponentialSmoothing
    from statsmodels.tsa.statespace.sarimax import SARIMAX

    log = []
    df = pd.DataFrame(registros)
    if df.empty or not {"empresa", "fecha", "hl"}.issubset(df.columns):
        raise ValueError("Los datos deben tener las columnas empresa, fecha y hl.")
    df["fecha"] = pd.to_datetime(df["fecha"])
    df["hl"] = pd.to_numeric(df["hl"], errors="coerce")
    df = df.groupby(["empresa", "fecha"], as_index=False)["hl"].sum()
    log.append(f"Datos cargados: {len(df)} registros, {df['empresa'].nunique()} empresas")

    inicio = df["fecha"].max() + pd.DateOffset(months=1)
    fin = datetime(int(anio), 12, 1)
    if inicio > fin:
        raise ValueError(
            f"La fecha de inicio del pronóstico ({inicio:%Y-%m}) es posterior al año seleccionado ({anio}). No hay períodos a pronosticar."
        )
    fechas = pd.date_range(inicio, fin, freq="MS")
    pasos = len(fechas)
    log.append(f"Período de pronóstico: {inicio:%Y-%m} a {fin:%Y-%m} ({pasos} períodos)")

    ets_res, arima_res, metricas = {}, {}, []

    for empresa in df["empresa"].unique():
        log.append(f"Procesando empresa: {empresa}")
        d = df[df["empresa"] == empresa].set_index("fecha").asfreq("MS")
        d["hl"] = d["hl"].astype(float).interpolate(limit_direction="both")
        if len(d) < 24:
            log.append(f"ADVERTENCIA: {empresa} tiene solo {len(d)} meses de datos (mínimo 24). Se omite.")
            continue
        std = float(d["hl"].std())
        ets_fit = arima_fit = None

        try:
            ets_fit = ExponentialSmoothing(
                d["hl"], trend="add", seasonal="add", seasonal_periods=12, initialization_method="estimated"
            ).fit(optimized=True)
            vals = np.round(np.asarray(ets_fit.forecast(steps=pasos)), 0)
            ets_res[empresa] = [
                {"Año-Mes": f.strftime("%Y-%m-%d"), "hl pronosticado": float(v),
                 "Escenario Pesimista": float(np.round(v - std, 0)), "Escenario Optimista": float(np.round(v + std, 0))}
                for f, v in zip(fechas, vals)
            ]
        except Exception as e:  # noqa: BLE001
            log.append(f"Error en modelo ETS para {empresa}: {e}")

        try:
            arima_fit = SARIMAX(
                d["hl"], order=(1, 1, 1), seasonal_order=(0, 1, 1, 12),
                enforce_stationarity=False, enforce_invertibility=False,
            ).fit(disp=False, method="lbfgs")
            vals = np.round(np.asarray(arima_fit.forecast(steps=pasos)), 0)
            arima_res[empresa] = [
                {"Año-Mes": f.strftime("%Y-%m-%d"), "hl pronosticado": float(v),
                 "Escenario Pesimista": float(np.round(v - std, 0)), "Escenario Optimista": float(np.round(v + std, 0))}
                for f, v in zip(fechas, vals)
            ]
        except Exception as e:  # noqa: BLE001
            log.append(f"Error en modelo ARIMA para {empresa}: {e}")

        try:
            if ets_fit is not None and arima_fit is not None:
                y = d["hl"].values[12:]
                n = len(d)
                k_ets = len(ets_fit.params) if hasattr(ets_fit, "params") else 0
                k_ari = arima_fit.df_model if hasattr(arima_fit, "df_model") else 0
                f_ets = np.asarray(ets_fit.fittedvalues)[12:]
                f_ari = np.asarray(arima_fit.fittedvalues)[12:]
                aicc_ets = ets_fit.aic + (2 * (k_ets**2 + k_ets)) / (n - k_ets - 1) if k_ets > 0 else float("nan")
                aicc_ari = arima_fit.aic + (2 * (k_ari**2 + k_ari)) / (n - k_ari - 1) if k_ari > 0 else float("nan")
                for modelo, f, a in (("ETS", f_ets, aicc_ets), ("ARIMA", f_ari, aicc_ari)):
                    metricas.append({
                        "Empresa": empresa, "Modelo": modelo,
                        "MAPE": mape(y, f) * 100, "RMSE": rmse(y, f),
                        "AICc": None if a != a else float(a),
                    })
        except Exception as e:  # noqa: BLE001
            log.append(f"Error calculando métricas para {empresa}: {e}")

    log.append("Procesamiento completado")
    return {"ets": ets_res, "arima": arima_res, "metricas": metricas, "log": log}


def sesion_valida(cabecera_cookie):
    """Misma verificación que src/lib/session.ts: cookie pa_session = '<exp>.<hmac-sha256(exp)>'."""
    secreto = os.environ.get("SESSION_SECRET", "")
    if not secreto or not cabecera_cookie:
        return False
    token = ""
    for parte in cabecera_cookie.split(";"):
        k, _, v = parte.strip().partition("=")
        if k == "pa_session":
            token = v
    exp, _, firma = token.partition(".")
    if not exp.isdigit() or not firma or int(exp) < time.time() * 1000:
        return False
    esperado = hmac.new(secreto.encode(), exp.encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(esperado, firma)


class handler(BaseHTTPRequestHandler):
    def _enviar(self, codigo, cuerpo):
        datos = json.dumps(cuerpo, ensure_ascii=False).encode("utf-8")
        self.send_response(codigo)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(datos)))
        self.end_headers()
        self.wfile.write(datos)

    def do_POST(self):
        if not sesion_valida(self.headers.get("Cookie")):
            return self._enviar(401, {"error": "No autorizado"})
        try:
            largo = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(largo) or b"{}")
            self._enviar(200, calcular(body.get("anio", datetime.now().year), body.get("registros", [])))
        except Exception as e:  # noqa: BLE001
            self._enviar(400, {"error": str(e)})
