# Jaque Diario

AplicaciÃ³n personal para convertir las partidas de Chess.com en entrenamiento accionable. Importa el historial de `TomasBacigalupo`, analiza cada posiciÃ³n con Stockfish en un worker persistente y transforma los errores detectados en ejercicios sobre posiciones reales.

## Ejecutar

Requiere Node.js 20 o posterior.

```bash
npm install
npm run dev
```

AbrÃ­ [http://localhost:3000](http://localhost:3000). `npm run dev` levanta la interfaz y el worker. En la primera ejecuciÃ³n, el worker crea `data/chess-coach.db`, sincroniza todo el historial y encola cada partida. La interfaz no se bloquea durante el anÃ¡lisis.

Variables opcionales (ver `.env.example`):

- `CHESS_COM_USERNAME`: usuario; por defecto `TomasBacigalupo`.
- `DATABASE_PATH`: archivo SQLite; por defecto `data/chess-coach.db`.
- `STOCKFISH_DEPTH`: profundidad UCI; por defecto 14. Bajarla acelera el historial a costa de precisiÃ³n.

## CÃ³mo se calculan los errores

Para cada jugada propia, el worker evalÃºa con Stockfish la posiciÃ³n antes y despuÃ©s. La evaluaciÃ³n posterior se invierte al punto de vista del jugador que moviÃ³. La diferencia positiva es la pÃ©rdida de evaluaciÃ³n:

- imprecisiÃ³n: desde 0,60 peones;
- error: desde 1,20 peones;
- blunder: desde 2,50 peones.

El umbral se ajusta en posiciones ya completamente ganadas para evitar alertas poco Ãºtiles. Los mates usan una puntuaciÃ³n interna alta y conservan la variante UCI. Se guardan FEN, jugada realizada, mejor jugada, evaluaciones, pÃ©rdida, variante y URL.

La calidad de una jugada la determina Stockfish, nunca un LLM. Las categorÃ­as son heurÃ­sticas independientes y versionadas: respuesta Ã³ptima del rival, cambios materiales, ataques dobles, ataques descubiertos, mates, capturas/jaques forzantes y fase de la partida. Cada etiqueta guarda confianza y explicaciÃ³n. Las decisiones tranquilas inferiores se separan entre apertura, final y estrategia; las variantes concretas se marcan como cÃ¡lculo. `Sin clasificar` queda reservado exclusivamente para datos invÃ¡lidos o evidencia realmente insuficiente, y no se usa como categorÃ­a genÃ©rica.

Los scores de mate de Stockfish no se promedian como centipeones: la interfaz muestra por separado el promedio numÃ©rico y la cantidad de mates. La respuesta Ã³ptima del rival se persiste para que futuras reclasificaciones mantengan la evidencia original.

## CÃ³mo se calculan las fortalezas

La pÃ¡gina `Mis fortalezas` usa puntuaciÃ³n ajedrecÃ­stica (victoria 1, tabla Â½) para comparar aperturas, colores y ritmos dentro del historial propio. Exige muestras mÃ­nimas y muestra si la evidencia es alta, media o exploratoria. TambiÃ©n compara las Ãºltimas 100 partidas analizadas con las 100 anteriores para detectar errores cuya frecuencia estÃ¡ disminuyendo y mide la precisiÃ³n en ejercicios cuando existen intentos suficientes.

Estas conclusiones son relativas al historial de la cuenta: no afirman superioridad frente a otros jugadores ni convierten automÃ¡ticamente la ausencia de un error en una fortaleza.

## Datos y procesos

- Chess.com: PGN, fecha, URL, colores, resultados, ratings, ritmo, control de tiempo y ECO/apertura.
- Stockfish 18 Lite WASM: evaluaciÃ³n, mejor jugada y variante principal.
- HeurÃ­sticas locales: clasificaciÃ³n explicable de patrones.
- SQLite: juegos, cola, errores, sesiones y resultados de ejercicios; UUID de Chess.com evita duplicados.

La cola tiene estados `pending`, `analyzing`, `completed` y `error`. Un cambio de versiÃ³n del modelo de anÃ¡lisis puede reencolar partidas sin volver a importarlas. La sincronizaciÃ³n futura recorre los archivos pÃºblicos y `INSERT OR IGNORE` conserva Ãºnicamente partidas nuevas.

## VerificaciÃ³n

```bash
npm run typecheck
npm run lint
npm run build
```

Para desplegar, conviene reemplazar SQLite por PostgreSQL y ejecutar `src/worker/index.ts` como servicio persistente separado. El esquema SQL y las consultas estÃ¡n aislados en `src/lib/db.ts`, por lo que esa migraciÃ³n no altera la UI ni el contrato de las rutas.

