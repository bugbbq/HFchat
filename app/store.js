// Chat history: one file on this computer. A chat is every message with the same callsign, on any band or mode.
import { DatabaseSync } from 'node:sqlite';

const SENT = ['qrz', 'wrl', 'cloudlog', 'log4om', 'udp'];
const text = (v, max) => (v === null || v === undefined ? null : String(v).slice(0, max));
const number = v => (Number.isFinite(v) ? v : null);

const before = (days, now) => { if (!Number.isInteger(days) || days < 1 || days > 36500) throw new Error('Choose how long to keep messages'); return now - days * 86400000; };

export class Store {
  constructor(file) {
    this.db = new DatabaseSync(file);
    this.db.exec(`PRAGMA journal_mode = WAL; PRAGMA secure_delete = ON;
      CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, t INTEGER NOT NULL, call TEXT, me INTEGER NOT NULL DEFAULT 0,
        text TEXT NOT NULL, guess TEXT, unread INTEGER NOT NULL DEFAULT 0, freq INTEGER, band TEXT, mode TEXT, hz REAL) STRICT;
      CREATE TABLE IF NOT EXISTS contacts (id INTEGER PRIMARY KEY, call TEXT NOT NULL, t_on INTEGER NOT NULL, t_off INTEGER NOT NULL, freq INTEGER, band TEXT, mode TEXT NOT NULL,
        rst_sent TEXT, rst_rcvd TEXT, name TEXT, qth TEXT, grid TEXT, notes TEXT, my_call TEXT NOT NULL, my_grid TEXT, qrz TEXT, wrl TEXT) STRICT;
      CREATE TABLE IF NOT EXISTS chats (call TEXT PRIMARY KEY, t INTEGER NOT NULL) STRICT;
      CREATE INDEX IF NOT EXISTS by_call ON messages (call, t); CREATE INDEX IF NOT EXISTS by_time ON messages (t);`);
    if (!this.db.prepare('PRAGMA table_info(messages)').all().some(c => c.name === 'doubt')) this.db.exec('ALTER TABLE messages ADD COLUMN doubt TEXT');
    const add = (table, column, type) => { if (!this.db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === column)) this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`); };
    add('messages', 'snr', 'INTEGER'); add('chats', 'emoji', 'TEXT'); add('chats', 'fav', 'INTEGER NOT NULL DEFAULT 0');
    // Up to 0.7 every station heard had a chat. Those stay; from now on only the operator adds one.
    if (this.db.prepare('PRAGMA user_version').get().user_version < 1) this.db.exec('INSERT OR IGNORE INTO chats (call, t) SELECT call, max(t) FROM messages WHERE call IS NOT NULL GROUP BY call; PRAGMA user_version = 1');
    // "Aside" messages came from a station but weren't for the operator, such as a CQ. The chat list leaves them out.
    add('messages', 'aside', 'INTEGER NOT NULL DEFAULT 0');
    if (this.db.prepare('PRAGMA user_version').get().user_version < 2) this.db.exec("UPDATE messages SET aside = 1, unread = 0 WHERE NOT me AND (text LIKE 'CQ %' OR text LIKE '% CQ CQ %'); PRAGMA user_version = 2");
    const has = new Set(this.db.prepare('PRAGMA table_info(contacts)').all().map(c => c.name));
    for (const s of SENT) if (!has.has(s)) this.db.exec(`ALTER TABLE contacts ADD COLUMN ${s} TEXT`);
    const q = sql => this.db.prepare(sql);
    this.q = {
      save: q(`INSERT INTO messages (id, t, call, me, text, guess, unread, freq, band, mode, hz, doubt, snr, aside) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (id) DO UPDATE SET call = excluded.call, me = excluded.me, text = excluded.text, guess = excluded.guess, unread = excluded.unread, doubt = excluded.doubt, snr = excluded.snr, aside = excluded.aside`),
      // SQLite takes the other columns from the row that holds max(t).
      chats: q(`SELECT c.call, c.emoji, c.fav, max(m.t) AS t, m.text, m.me, count(m.id) AS count, coalesce(sum(m.unread), 0) AS unread FROM chats c LEFT JOIN messages m ON m.call = c.call AND NOT m.aside
        GROUP BY c.call ORDER BY c.fav DESC, max(coalesce(max(m.t), 0), c.t) DESC`),
      keep: q('INSERT INTO chats (call, t) VALUES (?, ?) ON CONFLICT (call) DO UPDATE SET t = excluded.t'), drop: q('DELETE FROM chats WHERE call = ?'), chat: q('SELECT * FROM chats WHERE call = ?'), mark: q('UPDATE chats SET emoji = ?, fav = ? WHERE call = ?'),
      thread: q('SELECT * FROM (SELECT * FROM messages WHERE call = ? ORDER BY t DESC LIMIT 1000) ORDER BY t'),
      heard: q('SELECT * FROM (SELECT * FROM messages ORDER BY t DESC LIMIT 200) ORDER BY t'),
      bands: q('SELECT DISTINCT band FROM messages WHERE call = ? AND band IS NOT NULL'),
      find: q("SELECT DISTINCT call FROM messages WHERE call IS NOT NULL AND (call LIKE ?1 ESCAPE '!' OR text LIKE ?1 ESCAPE '!')"),
      move: q('UPDATE messages SET call = ?, guess = NULL, unread = 0, aside = 0 WHERE id = ?'),
      moveChat: q('UPDATE messages SET call = ?, guess = NULL WHERE call = ?'),
      seen: q('UPDATE messages SET unread = 0 WHERE call = ? AND unread'),
      remove: q('DELETE FROM messages WHERE id = ?'),
      removeChat: q('DELETE FROM messages WHERE call = ?'),
      removeUnsorted: q('DELETE FROM messages WHERE call IS NULL OR call NOT IN (SELECT call FROM chats)'),
      old: q('SELECT count(*) AS n FROM messages WHERE t < ?'), expire: q('DELETE FROM messages WHERE t < ?'),
      empty: q('DELETE FROM chats WHERE NOT fav AND t < ? AND call NOT IN (SELECT call FROM messages WHERE call IS NOT NULL)'),
      log: q(`INSERT INTO contacts (call, t_on, t_off, freq, band, mode, rst_sent, rst_rcvd, name, qth, grid, notes, my_call, my_grid) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
      contacts: q('SELECT * FROM contacts ORDER BY t_on DESC'),
      contact: q('SELECT * FROM contacts WHERE id = ?'),
      removeContact: q('DELETE FROM contacts WHERE id = ?'),
    };
  }
  save(m) {
    this.q.save.run(text(m.id, 64), Math.round(m.t), text(m.call, 16), m.me ? 1 : 0, text(m.text, 100000), text(m.guess, 16), m.unread ? 1 : 0,
      number(m.freq) === null ? null : Math.round(m.freq), text(m.band, 16), text(m.mode, 32), number(m.hz), text(m.doubt, 100000), number(m.snr) === null ? null : Math.round(m.snr), m.aside ? 1 : 0);
  }
  /** Puts a station on the chat list, or takes it off without touching its messages. */
  keep(call, t = Date.now()) { if (!text(call, 16)?.trim()) throw new Error('A callsign is missing'); this.q.keep.run(text(call, 16), t); }
  /** Sets a chat's emoji (null for none), or whether it is a favourite. */
  mark(call, { emoji, fav } = {}) { const c = this.q.chat.get(text(call, 16)); if (c) this.q.mark.run(emoji === undefined ? c.emoji : text(emoji, 32), (fav ?? c.fav) ? 1 : 0, c.call); }
  drop(call) { this.q.drop.run(text(call, 16)); }
  chats() { return this.q.chats.all(); }
  thread(call) { return this.q.thread.all(text(call, 16)); }
  heard() { return this.q.heard.all(); }
  bands(call) { return this.q.bands.all(text(call, 16)).map(r => r.band); }
  find(words) { return this.q.find.all(`%${String(words).slice(0, 200).replace(/[!%_]/g, '!$&')}%`).map(r => r.call); }
  move(id, call) { this.keep(call); this.q.move.run(text(call, 16), text(id, 64)); }
  moveChat(from, to) { if (!text(from, 16)?.trim() || !text(to, 16)?.trim()) throw new Error('A callsign is missing'); const old = this.q.chat.get(text(from, 16)); this.keep(to); const now = this.q.chat.get(text(to, 16)); if (old) this.mark(to, { emoji: now.emoji ?? old.emoji, fav: now.fav || old.fav }); this.q.moveChat.run(text(to, 16), text(from, 16)); this.drop(from); }
  seen(call) { this.q.seen.run(text(call, 16)); }
  remove(id) { this.q.remove.run(text(id, 64)); }
  removeChat(call) { this.drop(call); this.q.removeChat.run(text(call, 16)); this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); }
  removeUnsorted() { this.q.removeUnsorted.run(); this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); }
  /** How many messages are older than this many days. */
  expiring(days, now = Date.now()) { return this.q.old.get(before(days, now)).n; }
  /** Deletes them, and the chats that leaves empty, except favourites. The log of contacts is never touched. Returns how many messages and chats went. */
  expire(days, now = Date.now()) {
    const t = before(days, now), n = Number(this.q.expire.run(t).changes) + Number(this.q.empty.run(t).changes);
    if (n) this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); return n;
  }
  /** Saves a contact and returns it. The columns in SENT are null until sent there, then 'sent' or the reason it failed. */
  log(c) {
    for (const k of ['call', 'mode', 'my_call']) if (!text(c[k], 16)?.trim()) throw new Error(`The contact has no ${k === 'my_call' ? 'callsign for you' : k === 'call' ? 'callsign' : 'mode'}`);
    if (!Number.isFinite(c.t_on) || !Number.isFinite(c.t_off) || c.t_off < c.t_on) throw new Error('The contact ends before it starts');
    const opt = (k, max) => text(c[k], max)?.trim() || null;
    const { lastInsertRowid: id } = this.q.log.run(opt('call', 16), Math.round(c.t_on), Math.round(c.t_off), number(c.freq) === null ? null : Math.round(c.freq), opt('band', 16), opt('mode', 32),
      opt('rst_sent', 10), opt('rst_rcvd', 10), opt('name', 100), opt('qth', 100), opt('grid', 8), opt('notes', 2000), opt('my_call', 16), opt('my_grid', 8));
    return this.contact(Number(id));
  }
  contacts() { return this.q.contacts.all(); }
  contact(id) { return this.q.contact.get(Number(id)); }
  removeContact(id) { this.q.removeContact.run(Number(id)); }
  uploaded(id, service, result) { if (SENT.includes(service)) this.db.prepare(`UPDATE contacts SET ${service} = ? WHERE id = ?`).run(text(result, 300), Number(id)); }
  close() { this.db.close(); }
}
