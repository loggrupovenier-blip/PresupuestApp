import os
from fastapi import FastAPI
from fastapi.responses import HTMLResponse

app = FastAPI(title="PresupuestApp")

# ---------- ESTILOS (compartidos) ----------
CSS = """
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
    font-family: Arial, sans-serif;
    background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
    min-height: 100vh;
    display: flex; flex-direction: column;
    align-items: center; justify-content: center;
    padding: 20px;
}
.card {
    background: #fff; border-radius: 12px;
    box-shadow: 0 8px 24px rgba(0,0,0,0.12);
    padding: 40px; max-width: 520px; width: 100%;
    text-align: center;
}
h1 { font-size: 2rem; margin-bottom: 8px; color: #1a1a1a; }
p.sub { font-size: 1.1rem; color: #555; margin-bottom: 28px; }
p.desc { color: #666; margin-bottom: 20px; }
.btn {
    display: block; padding: 18px 20px; color: #fff;
    text-decoration: none; border-radius: 8px;
    font-weight: bold; font-size: 1.05rem; margin-bottom: 14px;
    transition: transform .15s, box-shadow .15s;
}
.btn:hover { transform: translateY(-2px); box-shadow: 0 6px 14px rgba(0,0,0,.2); }
.verde   { background: #4CAF50; } .verde:hover   { background: #45a049; }
.azul    { background: #2196F3; } .azul:hover    { background: #1976d2; }
.naranja { background: #FF9800; } .naranja:hover { background: #fb8c00; }
.rojo    { background: #F44336; } .rojo:hover    { background: #e53935; }
.gris    { background: #607D8B; display: inline-block; padding: 12px 24px; margin-top: 10px; }
.gris:hover { background: #546E7A; }
.salir   { margin-top: 30px; padding-top: 20px; border-top: 1px solid #eee; }
.salir .btn { padding: 12px 20px; font-size: .95rem; }
.footer { margin-top: 24px; font-size: .8rem; color: #666; }
"""

# ---------- PLANTILLA HTML ----------
def pagina(titulo, contenido):
    return f"""<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{titulo} - PresupuestApp</title>
    <style>{CSS}</style>
</head>
<body>
    <div class="card">{contenido}</div>
    <div class="footer">Versión 1.0 &middot; Generado por Matías Santini</div>
</body>
</html>"""

# ---------- HOME ----------
@app.get("/", response_class=HTMLResponse)
async def home():
    contenido = """
    <h1>PresupuestApp</h1>
    <p class="sub">Seleccione un módulo:</p>
    <a href="/costos-fijos" class="btn verde">Simulador de Costos Fijos</a>
    <a href="/costos-variables" class="btn azul">Simulador de Costos Variables</a>
    <a href="/pronostico-ventas" class="btn naranja">Sistema de Proyección de Ventas</a>
    <div class="salir">
        <a href="/salir" class="btn rojo">Salir de la Aplicación</a>
    </div>
    """
    return pagina("Inicio", contenido)

# ---------- MÓDULOS (placeholder por ahora) ----------
def modulo(nombre, descripcion):
    contenido = f"""
    <h1>{nombre}</h1>
    <p class="sub">Este módulo estará disponible próximamente</p>
    <p class="desc">{descripcion}</p>
    <a href="/" class="btn gris">&larr; Volver al inicio</a>
    """
    return pagina(nombre, contenido)

@app.get("/costos-fijos", response_class=HTMLResponse)
async def costos_fijos():
    return modulo("Simulador de Costos Fijos",
                  "Gestión y análisis de los costos fijos de la empresa.")

@app.get("/costos-variables", response_class=HTMLResponse)
async def costos_variables():
    return modulo("Simulador de Costos Variables",
                  "Análisis de volumen de ventas y costos variables.")

@app.get("/pronostico-ventas", response_class=HTMLResponse)
async def pronostico_ventas():
    return modulo("Sistema de Proyección de Ventas",
                  "Proyección y pronóstico de ventas futuras.")

# ---------- SALIR ----------
@app.get("/salir", response_class=HTMLResponse)
async def salir():
    contenido = """
    <h1>¡Gracias por usar PresupuestApp!</h1>
    <p class="sub">Ya podés cerrar esta pestaña.</p>
    <a href="/" class="btn gris">&larr; Volver al inicio</a>
    """
    return pagina("Salir", contenido)

# ---------- HEALTH ----------
@app.get("/health")
async def health():
    return {"status": "ok"}