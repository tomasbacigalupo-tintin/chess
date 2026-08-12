import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const databasePath = process.env.DATABASE_PATH
  ? path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.DATABASE_PATH)
  : path.join(process.cwd(), "data", "chess-coach.db");
fs.mkdirSync(path.dirname(databasePath), { recursive: true });

const globalForDb = globalThis as unknown as { chessDb?: Database.Database };
export const db = globalForDb.chessDb ?? new Database(databasePath, { timeout: 10000 });
if (process.env.NODE_ENV !== "production") globalForDb.chessDb = db;

db.pragma("journal_mode = WAL");
db.pragma("busy_timeout = 10000");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL CHECK(type IN ('sync','analysis')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','analyzing','completed','error')),
  game_id INTEGER,
  progress INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  started_at TEXT,
  completed_at TEXT,
  UNIQUE(type, game_id),
  FOREIGN KEY(game_id) REFERENCES games(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chess_uuid TEXT NOT NULL UNIQUE,
  played_at TEXT NOT NULL,
  url TEXT NOT NULL,
  pgn TEXT NOT NULL,
  color TEXT NOT NULL,
  result TEXT NOT NULL,
  my_rating INTEGER,
  opponent_rating INTEGER,
  opponent_name TEXT,
  time_control TEXT,
  time_class TEXT,
  eco TEXT,
  opening TEXT,
  analysis_status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS games_played_at_idx ON games(played_at);
CREATE TABLE IF NOT EXISTS mistakes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id INTEGER NOT NULL,
  ply INTEGER NOT NULL,
  move_number INTEGER NOT NULL,
  fen TEXT NOT NULL,
  played_move TEXT NOT NULL,
  played_san TEXT,
  best_move TEXT NOT NULL,
  best_san TEXT,
  evaluation_before INTEGER NOT NULL,
  evaluation_after INTEGER NOT NULL,
  eval_loss INTEGER NOT NULL,
  severity TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Sin clasificar',
  confidence REAL NOT NULL DEFAULT 0,
  heuristic_reason TEXT,
  pv TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(game_id, ply),
  FOREIGN KEY(game_id) REFERENCES games(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS mistakes_category_idx ON mistakes(category);
CREATE TABLE IF NOT EXISTS training_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  type TEXT NOT NULL,
  duration INTEGER NOT NULL,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS exercise_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mistake_id INTEGER NOT NULL,
  correct INTEGER NOT NULL,
  attempted_move TEXT,
  attempted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(mistake_id) REFERENCES mistakes(id) ON DELETE CASCADE
);
`);

const mistakeColumns = new Set((db.prepare("PRAGMA table_info(mistakes)").all() as { name: string }[]).map((column) => column.name));
if (!mistakeColumns.has("opponent_reply_move")) {
  db.exec("ALTER TABLE mistakes ADD COLUMN opponent_reply_move TEXT");
}

export function getSetting(key: string) {
  return (db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined)?.value;
}

export function setSetting(key: string, value: string) {
  db.prepare(`INSERT INTO settings(key,value,updated_at) VALUES(?,?,CURRENT_TIMESTAMP)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=CURRENT_TIMESTAMP`).run(key, value);
}
