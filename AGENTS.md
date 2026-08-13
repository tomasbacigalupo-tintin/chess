<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Jaque Diario — instrucciones para agentes

## Misión del producto

Esta aplicación personal debe responder, usando las partidas de Chess.com de
`TomasBacigalupo`:

> ¿Qué errores concretos repito, con qué frecuencia los cometo, cuáles son mis
> fortalezas y qué debería entrenar para mejorar?

No convertirla en un simple visor de estadísticas. El flujo principal es:
sincronizar partidas, analizarlas con Stockfish, detectar patrones repetidos,
crear ejercicios con posiciones reales y medir la evolución durante seis meses
con una rutina objetivo de 30 minutos diarios.

## Reglas no negociables

- No inventar métricas, evaluaciones ni conclusiones.
- Separar siempre datos de Chess.com, evaluaciones de Stockfish y heurísticas.
- Stockfish decide la calidad de una jugada; no usar un LLM para reemplazarlo.
- Una categoría heurística debe guardar confianza y explicación. Si la evidencia
  no alcanza, usar `Sin clasificar`.
- No usar `Sin clasificar` como categoría genérica por comodidad. Actualmente
  está reservada para datos inválidos o evidencia realmente insuficiente.
- No promediar scores de mate como si fueran centipeones. Mostrar promedio
  numérico y mates por separado.
- Analizar victorias, tablas y derrotas.
- Evitar duplicados y no volver a analizar partidas ya completadas con la misma
  versión del analizador.
- No bloquear la interfaz mientras se sincroniza o analiza el historial.
- Preservar datos locales del usuario. Nunca subir `data/*.db`, archivos `.env`,
  tokens ni credenciales al repositorio.
- La app es personal. No quitar Vercel Deployment Protection ni hacer públicas
  rutas mutables sin implementar autenticación equivalente.

## Estado actual

- Stack local: Next.js 16.3, TypeScript, Tailwind, shadcn/ui,
  `better-sqlite3`, Stockfish 18 Lite WASM y un worker Node persistente.
- Cuenta predeterminada: `TomasBacigalupo`.
- La aplicación funciona localmente y el historial está en
  `data/chess-coach.db`; ese archivo está ignorado por Git.
- `npm run dev` inicia tanto Next.js como `src/worker/index.ts`.
- Hay páginas y APIs para dashboard, errores, fortalezas, entrenamiento,
  estadísticas, revisión semanal, sincronización y ejercicios.
- La lógica de fortalezas está en `src/lib/strengths.ts` y debe presentar
  conclusiones relativas al historial propio, con tamaño de muestra/confianza.
- La clasificación heurística está versionada. Antes de cambiar umbrales o
  categorías, leer `src/lib/analysis.ts` y `src/lib/reclassify.ts`.
- El repositorio remoto es
  `https://github.com/tomasbacigalupo-tintin/chess`, rama `main`.
- Último commit remoto conocido antes de este archivo:
  `4bbcf5e48f07da072673dd124c642c560699c0f2` (`Build personal chess coach`).
- El checkout local `C:\Users\tomas\chess-coach` no estaba inicializado como
  repositorio Git al momento del último handoff. Verificar antes de usar Git.

## Bloqueo de producción conocido

No afirmar que el despliegue está funcional hasta verificarlo end-to-end.

Se creó un proyecto Vercel llamado `chess` bajo el scope
`tomas-projects-ab6e27cf` (`team_wqijPkehKY3qZPbWeW4TZOWJ`) y el alias conocido
es:

`https://chess-tomas-projects-ab6e27cf.vercel.app`

El último intento de inspección devolvió `403 Forbidden`; el conector de Vercel
listó cero equipos y la CLI local no tenía una sesión autenticada. Revalidar el
acceso antes de desplegar o tocar variables de entorno.

La arquitectura actual no es compatible con producción en Vercel:

1. SQLite usa un archivo local que no es persistente entre Functions.
2. `src/worker/index.ts` es un proceso infinito y Vercel no mantiene workers
   residentes.
3. El historial local no está incluido en los deployments, deliberadamente.

La próxima instancia debe completar la migración, no ocultar estas limitaciones.

## Objetivo técnico inmediato para Vercel

Orden recomendado:

1. Confirmar autenticación y enlace del proyecto (`vercel whoami`,
   `.vercel/project.json`, scope y proyecto).
2. Confirmar qué base fue conectada en Vercel Marketplace. La opción prevista es
   Neon Postgres y la variable esperada es `DATABASE_URL`; nunca imprimir su
   valor.
3. Migrar el esquema y las consultas síncronas de `better-sqlite3` a Postgres.
   Preferir `@neondatabase/serverless` con Drizzle y creación lazy del cliente
   para que `next build` no falle al evaluar módulos.
4. Crear migraciones repetibles y un importador explícito para trasladar el
   SQLite local a Postgres sin duplicar partidas.
5. Sustituir el loop residente por ejecución durable/asincrónica. Evaluar Vercel
   Workflow o Queues con documentación de la versión instalada. Cada análisis
   debe ser idempotente y actualizar `pending`, `analyzing`, `completed` o
   `error`.
6. Tener en cuenta que Stockfish WASM puede exceder límites de duración o memoria
   de Functions. Medir una partida real antes de encolar todo el historial. Si no
   es viable, desplegar el worker en un servicio persistente separado manteniendo
   Postgres como fuente de verdad.
7. Desplegar primero a preview, ejecutar migraciones, verificar UI → API → DB →
   análisis, y recién entonces promover exactamente ese artefacto a producción.
8. Conectar el repositorio GitHub a Vercel y comprobar que los pushes a `main`
   generen deployments. En el último control, el commit remoto no tenía estados
   de Vercel asociados.

## Archivos clave

- `src/lib/db.ts`: esquema SQLite, inicialización y acceso a datos.
- `src/lib/chesscom.ts`: importación del archivo público de Chess.com y dedupe.
- `src/lib/analysis.ts`: evaluación, pérdidas y categorías heurísticas.
- `src/lib/reclassify.ts`: reclasificación versionada de errores existentes.
- `src/lib/dashboard.ts`: agregados del dashboard y estadísticas.
- `src/lib/strengths.ts`: fortalezas y evidencia mínima.
- `src/worker/index.ts`: sincronización inicial, cola y análisis Stockfish.
- `src/app/api/sync/route.ts`: disparador de sincronización.
- `src/app/errores/page.tsx`: experiencia de errores y ejercicios.
- `README.md`: comportamiento funcional y definiciones de métricas.

Antes de editar, buscar todos los usos directos de la DB, porque hoy no están
limitados a `src/lib/db.ts`:

```powershell
rg "from ['\"]@/lib/db|better-sqlite3|\.prepare\(|\.transaction\(" src
```

## Desarrollo local

Requiere Node.js 20 o posterior.

```powershell
npm install
npm run dev
```

Variables locales documentadas en `.env.example`:

- `CHESS_COM_USERNAME` (por defecto `TomasBacigalupo`)
- `DATABASE_PATH` (por defecto `data/chess-coach.db`)
- `STOCKFISH_DEPTH` (por defecto 14)

Para iniciar solo la UI o solo el worker:

```powershell
npm run dev:web
npm run worker
```

## Verificación obligatoria

Después de cambios relevantes:

```powershell
npm run typecheck
npm run lint
npm run build
```

Si se inicia un servidor, verificar visualmente al menos dashboard, errores,
fortalezas y una posición de entrenamiento. También comprobar:

- consola del navegador sin errores;
- APIs principales sin respuestas 500;
- progreso de análisis real, no simulado;
- sincronización idempotente;
- una partida completa analizada y persistida;
- denominadores y unidades explícitos en todas las métricas.

En producción, inspeccionar logs/runtime errors y confirmar que el alias responde
con datos persistentes después de una nueva invocación.

## Criterios de clasificación y presentación

- Umbrales actuales: imprecisión desde 0,60 peones, error desde 1,20 y blunder
  desde 2,50, con ajustes para posiciones ya ganadas.
- Para “porcentaje de partidas afectadas”, la interfaz actual usa como
  denominador las partidas con al menos un error detectado. Si se cambia, rotular
  el nuevo denominador en la UI y en la API.
- No inferir causalidad por una sola señal táctica. Una pieza colgada, fork, pin,
  skewer, mate no visto o amenaza ignorada debe tener evidencia comprobable en
  la posición/variante.
- Las fortalezas necesitan muestra mínima y nivel de evidencia. No presentar
  ausencia de errores como fortaleza automáticamente.
- Toda recomendación debe poder rastrearse a partidas, posiciones y estadísticas
  guardadas.

## Forma de trabajar

- Tomar decisiones menores sin detenerse, pero documentar supuestos que cambien
  arquitectura, datos o costos.
- Inspeccionar primero y hacer cambios pequeños y verificables.
- Mantener compatibilidad local durante la migración o documentar claramente el
  corte; no dejar dos backends divergentes sin tests.
- No borrar ni regenerar el historial local.
- Actualizar este archivo y `README.md` si cambia el flujo de arranque,
  persistencia, despliegue o definición de métricas.

