import { DatabaseSync } from 'node:sqlite';

export function database(path = process.env.WAXBOOK_DB || 'waxbook.sqlite') {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS scores(
      week TEXT, player TEXT, score INTEGER, PRIMARY KEY(week,player)
    );
    CREATE INDEX IF NOT EXISTS ranking ON scores(week,score DESC);
    DELETE FROM scores WHERE week < date('now','-14 days');
  `);
  return db;
}
