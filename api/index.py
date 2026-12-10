from fastapi import FastAPI
from fastapi.responses import HTMLResponse

# Inicializamos la app
app = FastAPI(title="PresupuestApp")

# Definimos el HTML y CSS (Todo en uno para evitar problemas de carpetas)
HTML_TEMPLATE = """
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{titulo} - PresupuestApp</title>
    <style>
        * {{ box-sizing: border-box; margin: 0; padding: 0; font-family: Arial, sans-serif; }}
        body {{ background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%); min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 20px; }}
        .contenedor {{ background: #fff; border-radius: 12px; box-shadow: 0 8px 24px rgba(0,0,0,0.12); padding: 40px; max-width: 500px; width: 100%; text-align: center; }}
        h1 {{ font-size: 1.8rem; margin-bottom: 10px; color: #1a1a1a; }}
        p.subtitulo {{ font-size: 1.1rem; color: #555; margin-bottom: 30px; }}
        .btn {{ display: block; width: 100%; padding: 18px 20px; color: white; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 1.1rem; margin-bottom: 15px; border: none; cursor: pointer; transition: transform 0.15s, box-shadow 0.15s; }}
        .btn:hover {{ transform: translateY(-2px); box-shadow: 0 6px 14px rgba(0,0,0,0.2); }}
        .verde {{ background-color: #4CAF50; }} .verde:hover {{ background-color: #45a049; }}
        .azul {{ background-color: #2196F3; }} .azul:hover {{ background-color: #1976d2; }}
        .naranja {{ background-color: #FF9800; }} .naranja:hover {{ background-color: #fb8c00; }}
        .salir-wrapper {{ margin-top: 35px; padding-top: 20px; border-top: 1px solid #eee; }}
        .rojo {{ background-color: #F44336; padding: 12px 20px; font-size: 1rem; }} .rojo:hover {{ background-color: #e53935; }}
        .footer {{ margin-top: 25px; font-size: 0.8rem; color: #888; }}
        .volver {{ background-color: #607D8B; display: inline-block; width: auto; padding: 12px 24px; margin-top: 10px; }}
    </style>
</head>
<body>
    <div class="contenedor">
        {contenido}
        <div class="footer">Versión 1.0 · Generado por Matías Santini</div>
    </div>
</body>
</html>
"""

# --- RUTAS ---

@app.get("/", response_class=HTMLResponse)
async def home():
    contenido = """
        <h1>PresupuestApp</h1>
        <p class="subtitulo">Seleccione un módulo:</p>
        <a href="/costos-fijos" class="btn verde">Simulador de Costos Fijos</a>
        <a href="/costos-variables" class="btn azul">Simulador de Costos Variables</a>
        <a href="/pronostico-ventas" class="btn naranja">Sistema de Proyección de Ventas</a>
        <div class="salir-wrapper">
            <a href="/salir" class="btn rojo">Salir de la Aplicación</a>
        </div>
    """
    return HTML_TEMPLATE.format(titulo="Inicio", contenido=contenido)

@app.get("/costos-fijos", response_class=HTMLResponse)
async def costos_fijos():
    contenido = """
        <h1>Simulador de Costos Fijos</h1>
        <p class="subtitulo">Este módulo estará disponible próximamente</p>
        <p style="margin-bottom: 20px; color:#666;">Aquí migraremos tu lógica de Excel y Tkinter.</p>
        <a href="/" class="btn volver">&larr; Volver al inicio</a>
    """
    return HTML_TEMPLATE.format(titulo="Costos Fijos", contenido=contenido)

@app.get("/costos-variables", response_class=HTMLResponse)
async def costos_variables():
    contenido = """
        <h1>Simulador de Costos Variables</h1>
        <p class="subtitulo">Este módulo estará disponible próximamente</p>
        <a href="/" class="btn volver">&larr; Volver al inicio</a>
    """
    return HTML_TEMPLATE.format(titulo="Costos Variables", contenido=contenido)

@app.get("/pronostico-ventas", response_class=HTMLResponse)
async def pronostico_ventas():
    contenido = """
        <h1>Sistema de Proyección de Ventas</h1>
        <p class="subtitulo">Este módulo estará disponible próximamente</p>
        <a href="/" class="btn volver">&larr; Volver al inicio</a>
    """
    return HTML_TEMPLATE.format(titulo="Pronóstico", contenido=contenido)

@app.get("/salir", response_class=HTMLResponse)
async def salir():
    contenido = """
        <h1>¡Gracias por usar PresupuestApp!</h1>
        <p class="subtitulo">Ya podés cerrar esta pestaña.</p>
        <a href="/" class="btn volver">&larr; Volver al inicio</a>
    """
    return HTML_TEMPLATE.format(titulo="Salir", contenido=contenido)

# Ruta de prueba para ver que el servidor responde
@app.get("/health")
async def health():
    return {"status": "ok"}