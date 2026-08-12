# Jaque Diario

Aplicación personal para convertir las partidas de Chess.com en entrenamiento accionable. Importa el historial de `TomasBacigalupo`, analiza cada posición con Stockfish en un worker persistente y transforma los errores detectados en ejercicios sobre posiciones reales.

## Ejecutar

Requiere Node.js 20 o posterior.

```bash
npm install
npm run dev
```

Abrí [http://localhost:3000](http://localhost:3000). `npm run dev` levanta la interfaz y el worker. En la primera ejecución, el worker crea `data/chess-coach.db`, sincroniza todo el historial y encola cada partida. La interfaz no se bloquea durante el análisis.

Variables opcionales (ver `.env.example`):

- `CHESS_COM_USERNAME`: usuario; por defecto `TomasBacigalupo`.
- `DATABASE_PATH`: archivo SQLite; por defecto `data/chess-coach.db`.
- `STOCKFISH_DEPTH`: profundidad UCI; por defecto 14. Bajarla acelera el historial a costa de precisión.

## Cómo se calculan los errores

Para cada jugada propia, el worker evalúa con Stockfish la posición antes y después. La evaluación posterior se invierte al punto de vista del jugador que movió. La diferencia positiva es la pérdida de evaluación:

- imprecisión: desde 0,60 peones;
- error: desde 1,20 peones;
- blunder: desde 2,50 peones.

El umbral se ajusta en posiciones ya completamente ganadas para evitar alertas poco útiles. Los mates usan una puntuación interna alta y conservan la variante UCI. Se guardan FEN, jugada realizada, mejor jugada, evaluaciones, pérdida, variante y URL.

La calidad de una jugada la determina Stockfish, nunca un LLM. Las categorías son heurísticas independientes y versionadas: respuesta óptima del rival, cambios materiales, ataques dobles, ataques descubiertos, mates, capturas/jaques forzantes y fase de la partida. Cada etiqueta guarda confianza y explicación. Las decisiones tranquilas inferiores se separan entre apertura, final y estrategia; las variantes concretas se marcan como cálculo. `Sin clasificar` queda reservado exclusivamente para datos inválidos o evidencia realmente insuficiente, y no se usa como categoría genérica.

Los scores de mate de Stockfish no se promedian como centipeones: la interfaz muestra por separado el promedio numérico y la cantidad de mates. La respuesta óptima del rival se persiste para que futuras reclasificaciones mantengan la evidencia original.

## Cómo se calculan las fortalezas

La página `Mis fortalezas` usa puntuación ajedrecística (victoria 1, tabla ½) para comparar aperturas, colores y ritmos dentro del historial propio. Exige muestras mínimas y muestra si la evidencia es alta, media o exploratoria. También compara las últimas 100 partidas analizadas con las 100 anteriores para detectar errores cuya frecuencia está disminuyendo y mide la precisión en ejercicios cuando existen intentos suficientes.

Estas conclusiones son relativas al historial de la cuenta: no afirman superioridad frente a otros jugadores ni convierten automáticamente la ausencia de un error en una fortaleza.

## Datos y procesos

- Chess.com: PGN, fecha, URL, colores, resultados, ratings, ritmo, control de tiempo y ECO/apertura.
- Stockfish 18 Lite WASM: evaluación, mejor jugada y variante principal.
- Heurísticas locales: clasificación explicable de patrones.
- SQLite: juegos, cola, errores, sesiones y resultados de ejercicios; UUID de Chess.com evita duplicados.

La cola tiene estados `pending`, `analyzing`, `completed` y `error`. Un cambio de versión del modelo de análisis puede reencolar partidas sin volver a importarlas. La sincronización futura recorre los archivos públicos y `INSERT OR IGNORE` conserva únicamente partidas nuevas.

## Verificación

```bash
npm run typecheck
npm run lint
npm run build
```

Para desplegar, conviene reemplazar SQLite por PostgreSQL y ejecutar `src/worker/index.ts` como servicio persistente separado. El esquema SQL y las consultas están aislados en `src/lib/db.ts`, por lo que esa migración no altera la UI ni el contrato de las rutas.
