const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const DEFAULT_DB_FILE = path.join(__dirname, '..', 'data', 'projects.db');

/**
 * Opens (and creates, if needed) the SQLite database.
 * CHECK constraints act as a second line of defence behind API validation.
 */
function createDb(file = process.env.DB_PATH || DEFAULT_DB_FILE) {
  if (file !== ':memory:') {
    fs.mkdirSync(path.dirname(file), { recursive: true });
  }

  const db = new Database(file);
  db.pragma('journal_mode = WAL');

  db.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      title       TEXT NOT NULL CHECK (length(trim(title)) > 0),
      status      TEXT NOT NULL CHECK (status IN ('active', 'completed', 'on_hold')),
      deadline    TEXT,
      budget      REAL NOT NULL CHECK (budget >= 0),
      spentAmount REAL NOT NULL CHECK (spentAmount >= 0),
      createdAt   TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  return db;
}

module.exports = { createDb };
