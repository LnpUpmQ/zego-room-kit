import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
let db = null;
export function initDb(dbPath) {
  if (db) { db.close(); db = null; }
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.exec(`CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    room_id TEXT NOT NULL, action TEXT NOT NULL, operator TEXT NOT NULL,
    request TEXT NOT NULL, response TEXT NOT NULL, zego_code INTEGER, success INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_audit_room_id ON audit_logs(room_id);`);
  return db;
}
export function getDb() { if (!db) throw new Error("db not initialized"); return db; }
export function recordAudit({ roomId, action, operator, request, response, zegoCode, success }) {
  const safeRequest = { ...request }; delete safeRequest.Signature;
  getDb().prepare(`INSERT INTO audit_logs (room_id, action, operator, request, response, zego_code, success) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(roomId, action, operator, JSON.stringify(safeRequest), JSON.stringify(response ?? {}), zegoCode ?? null, success ? 1 : 0);
}
export function listAudit({ roomId, limit = 50 } = {}) {
  const lim = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);
  if (roomId) return getDb().prepare("SELECT * FROM audit_logs WHERE room_id = ? ORDER BY id DESC LIMIT ?").all(roomId, lim);
  return getDb().prepare("SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?").all(lim);
}
