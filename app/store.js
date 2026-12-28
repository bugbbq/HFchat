// Chat history: one file on this computer. A chat is every message with the same callsign, on any band or mode.
import { DatabaseSync } from 'node:sqlite';

const text = (v, max) => (v === null || v === undefined ? null : String(v).slice(0, max));
const number = v => (Number.isFinite(v) ? v : null);

export class Store {
  constructor(file) {
    this.db = new DatabaseSync(file);
    this.db.exec(`PRAGMA journal_mode = WAL; PRAGMA secure_delete = ON;
      CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, t INTEGER NOT NULL, call TEXT, me INTEGER NOT NULL DEFAULT 0,
        text TEXT NOT NULL, guess TEXT, unread INTEGER NOT NULL DEFAULT 0, freq INTEGER, band TEXT, mode TEXT, hz REAL) STRICT;
      CREATE INDEX IF NOT EXISTS by_call ON messages (call, t); CREATE INDEX IF NOT EXISTS by_time ON messages (t);`);
    const q = sql => this.db.prepare(sql);
    this.q = {
      save: q(`INSERT INTO messages (id, t, call, me, text, guess, unread, freq, band, mode, hz) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (id) DO UPDATE SET call = excluded.call, me = excluded.me, text = excluded.text, guess = excluded.guess, unread = excluded.unread`),
      // SQLite takes the other columns from the row that holds max(t).
      chats: q('SELECT call, max(t) AS t, text, me, count(*) AS count, sum(unread) AS unread FROM messages WHERE call IS NOT NULL GROUP BY call ORDER BY t DESC'),
      thread: q('SELECT * FROM (SELECT * FROM messages WHERE call = ? ORDER BY t DESC LIMIT 1000) ORDER BY t'),
      heard: q('SELECT * FROM (SELECT * FROM messages ORDER BY t DESC LIMIT 200) ORDER BY t'),
      bands: q('SELECT DISTINCT band FROM messages WHERE call = ? AND band IS NOT NULL'),
      find: q("SELECT DISTINCT call FROM messages WHERE call IS NOT NULL AND (call LIKE ?1 ESCAPE '!' OR text LIKE ?1 ESCAPE '!')"),
      move: q('UPDATE messages SET call = ?, guess = NULL, unread = 0 WHERE id = ?'),
      seen: q('UPDATE messages SET unread = 0 WHERE call = ? AND unread'),
      remove: q('DELETE FROM messages WHERE id = ?'),
      removeChat: q('DELETE FROM messages WHERE call = ?'),
      removeUnsorted: q('DELETE FROM messages WHERE call IS NULL'),
    };
  }
  save(m) {
    this.q.save.run(text(m.id, 64), Math.round(m.t), text(m.call, 16), m.me ? 1 : 0, text(m.text, 100000), text(m.guess, 16), m.unread ? 1 : 0,
      number(m.freq) === null ? null : Math.round(m.freq), text(m.band, 16), text(m.mode, 32), number(m.hz));
  }
  chats() { return this.q.chats.all(); }
  thread(call) { return this.q.thread.all(text(call, 16)); }
  heard() { return this.q.heard.all(); }
  bands(call) { return this.q.bands.all(text(call, 16)).map(r => r.band); }
  find(words) { return this.q.find.all(`%${String(words).slice(0, 200).replace(/[!%_]/g, '!$&')}%`).map(r => r.call); }
  move(id, call) { this.q.move.run(text(call, 16), text(id, 64)); }
  seen(call) { this.q.seen.run(text(call, 16)); }
  remove(id) { this.q.remove.run(text(id, 64)); }
  removeChat(call) { this.q.removeChat.run(text(call, 16)); this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); }
  removeUnsorted() { this.q.removeUnsorted.run(); this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); }
  close() { this.db.close(); }
}
