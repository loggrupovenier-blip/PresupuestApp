# PresupuestApp (versión web)

Adaptación web de PresupuestApp: **Next.js** (interfaz + API) en **Vercel**, base de datos en **Neon** (Postgres) y código en **GitHub**.

| Módulo | Dónde corre el cálculo |
|---|---|
| Costos fijos | En el navegador (lee y exporta Excel ahí mismo) |
| Costos variables | En el navegador |
| Proyección de ventas (ETS + ARIMA) | Función Python en Vercel (`api/pronostico.py`) |
| Escenarios guardados | Neon, tabla `escenarios` (se crea sola) |

## Puesta en marcha

### 1. GitHub
```bash
cd presupuestapp
git init && git add . && git commit -m "PresupuestApp web"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/presupuestapp.git
git push -u origin main
```

### 2. Neon
1. Creá un proyecto en https://console.neon.tech.
2. En **Connect**, copiá la cadena de conexión (la *pooled*, termina en `?sslmode=require`).
3. No hace falta crear tablas: la app crea `escenarios` la primera vez que guardás. (Si preferís hacerlo a mano, está en `db/schema.sql`.)

### 3. Vercel
1. **Add New → Project** e importá el repositorio. Framework: Next.js (se detecta solo).
2. En **Settings → Environment Variables** cargá:
   - `DATABASE_URL`: la cadena de Neon.
   - `APP_PASSWORD`: la contraseña con la que van a entrar.
   - `SESSION_SECRET`: texto largo aleatorio (`openssl rand -hex 32`).
3. **Deploy**. Cada `git push` a `main` vuelve a desplegar.

### Desarrollo local
```bash
npm install
cp .env.example .env.local   # completar valores
npm i -g vercel && vercel dev # levanta Next.js Y la función Python
```
Con `npm run dev` solo anda todo menos la proyección de ventas (la función Python necesita `vercel dev`).

## Qué cambió respecto a la versión de escritorio
- **Archivos:** se eligen desde el navegador y las exportaciones se descargan. No hay rutas de disco.
- **Escenarios en Neon:** cada módulo tiene "Guardar escenario / Cargar". En Costos fijos se guarda la proyección generada, así no hay que volver a subir los Excel.
- **Pronóstico → Costos variables:** en Costos variables podés elegir un pronóstico guardado (ETS o ARIMA) y usarlo como ventas o retiros, sin pasar por Excel. También se sigue pudiendo cargar el Excel.
- **Login:** una contraseña única (`APP_PASSWORD`). Se verifica en cada página, en la API de escenarios y en la función Python (no se usa `middleware.ts`, porque Vercel no lo permite junto con funciones Python).
- Costos variables calcula siempre ambas empresas; el selector solo muestra u oculta.
- El porcentaje de retiro editado a mano ahora se conserva (antes se perdía al cambiar de año).
- "Personal de vacaciones" acepta decimales al editar (antes truncaba a entero).
- Feriados repetidos en el Excel se cuentan una sola vez.
- Filtros de Costos fijos: coincidencia de texto simple (antes era expresión regular). La tabla se muestra de a 100 filas.
- Pronóstico: los meses faltantes en la serie se interpolan en vez de romper el modelo.
- El PDF del informe se genera en el navegador (jsPDF) con el mismo contenido conceptual.

## Límites a tener en cuenta
- **Función Python:** `statsmodels + scipy + pandas` pesan bastante. Vercel permite hasta ~500 MB por función Python; si el deploy falla por tamaño, la alternativa es mover solo `pronostico.py` a otro servicio (Render, Railway, Modal) y apuntar la página a esa URL.
- **Duración:** `vercel.json` fija 60 s para el pronóstico (máximo del plan Hobby). Con 2 empresas tarda unos segundos.
- **Tamaño de guardado:** Vercel limita el cuerpo de una solicitud a 4,5 MB. Un escenario de Costos fijos con decenas de miles de filas agrupadas podría superarlo; en uso normal no.
- `xlsx` se instala desde `cdn.sheetjs.com` (es la fuente oficial; la de npm está desactualizada).
