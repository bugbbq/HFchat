// The chat list, the message view, and turning a stream of decoded text into saved messages.
import { baseCall, turns, whose } from './calls.js';

const $ = id => document.getElementById(id), HEARD = '*';
const ask = (...a) => chatHistory.ask(...a);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const clock = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const day = t => { const d = new Date(t), n = new Date(); return d.toDateString() === n.toDateString() ? 'Today' : d.toLocaleDateString([], { month: 'short', day: 'numeric', year: d.getFullYear() === n.getFullYear() ? undefined : 'numeric' }); };

/** context() gives { freq, band, mode, hz, quiet, slow, practice, mine, listening } for text arriving now. */
export function createChats(context, problem) {
  let view = HEARD, live = null, active = false, idleSince = 0, lastText = 0, known = [], practice = [], ends = [];
  let saveTimer = 0, drawing = 0, stale = false, liveNode = null;

  // ---- Receiving
  const near = (a, b) => a.mode === b.mode && Math.abs(a.hz - b.hz) < 40;
  const sort = (m, final) => { const w = whose(m.text, { mine: context().mine, known, final }); m.call = w.call; m.me = w.me; m.guess = w.guess; };
  const store = m => {
    if (m.practice) return Promise.resolve();
    m.unread = !!m.call && !m.me && !(view === m.call && document.hasFocus());
    const { id, t, call, me, text, guess, unread, freq, band, mode, hz } = m;
    return ask('save', { id, t, call, me, text, guess, unread, freq, band, mode, hz }).catch(e => problem(`This message couldn't be saved (${e.message}).`));
  };
  const saveSoon = () => { saveTimer ||= setTimeout(async () => { saveTimer = 0; if (live) { await store(live); list(); } }, 1500); };

  async function finish() {
    clearTimeout(saveTimer); saveTimer = 0;
    const m = live; live = null;
    if (!m) return;
    ends = ends.filter(e => !near(e, m) && performance.now() - e.at < 180000);
    const before = lastCall && near(lastCall, m) && lastCall.freq === m.freq && performance.now() - lastCall.at < 180000 ? lastCall.call : null;
    ends.push({ mode: m.mode, hz: m.hz, at: lastText });
    const parts = turns(m.text).map((text, i) => ({ ...m, id: i ? crypto.randomUUID() : m.id, t: m.t + i, text }));
    for (const p of parts) {
      sort(p, true);
      if (!p.call && !p.me && p.text.replace(/\s/g, '').length < 3) { if (!p.practice) await ask('remove', p.id); continue; }   // a click, not a message
      if (!p.call && !p.me) p.guess ??= before;
      if (p.call && !p.me) lastCall = { mode: p.mode, hz: p.hz, freq: p.freq, call: p.call, at: performance.now() };
      if (p.practice) practice.push(p); else await store(p);
    }
    await list(); draw();
  }
  let lastCall = null;

  function received(text, nowActive) {
    const now = performance.now(), c = context();
    if (active && !nowActive) idleSince = now;
    active = nowActive; $('on').classList.toggle('yes', active);
    if (live && now - lastText > c.quiet * 1000) finish();
    text = text.replace(/\r\n?/g, '\n');
    if (!live) text = text.trimStart();
    if (!text) return;
    lastText = now;
    if (!live) live = { id: crypto.randomUUID(), t: Date.now(), text: '', call: null, me: false, guess: null, freq: c.freq, band: c.band, mode: c.mode, hz: c.hz, practice: c.practice };
    const was = live.call; live.text += text;
    sort(live, false); saveSoon();
    if (liveNode?.isConnected && liveNode.dataset.id === live.id && was === live.call) {
      const log = $('log'), end = atEnd();
      liveNode.querySelector('p').textContent = live.text;
      if (end) log.scrollTop = log.scrollHeight;
    } else draw();
  }
  setInterval(() => {
    if (!live) return;
    const now = performance.now(), c = context();
    if ((!active && now - idleSince > (c.slow ? 500 : 2000)) || now - lastText > c.quiet * 1000) finish();
  }, 250);

  // Called when the operator picks another signal. Says how many seconds of past sound to replay, so that
  // nothing already shown is decoded and saved a second time.
  function retune(to) {
    if (live && near(live, to) && Date.now() - live.t < 28000) {
      const m = live; live = null; clearTimeout(saveTimer); saveTimer = 0;
      if (!m.practice) ask('remove', m.id).then(list);
      draw();
    } else finish();
    active = false; $('on').classList.remove('yes');
    const e = ends.find(e => near(e, to));
    return e ? Math.min(30, (performance.now() - e.at) / 1000) : 30;
  }

  // ---- Chat list
  async function list() {
    const words = $('find').value.trim(), [chats, hits, heard] = await Promise.all([ask('chats'), words ? ask('find', words) : null, ask('heard')]);
    known = chats.map(c => c.call);
    const unsorted = heard.filter(m => !m.call && !m.me && m.id !== live?.id).length;
    const row = (key, name, when, last, count) => {
      const b = el('button'), call = el('span', 'call', name);
      b.dataset.key = key; b.setAttribute('aria-current', view === key);
      if (count) { const i = el('i', '', count); i.setAttribute('aria-label', `${count} new`); call.append(i); }
      b.append(call, el('span', 'when', when), el('span', 'last', last)); b.onclick = () => go(key);
      return b;
    };
    const at = $('list').scrollTop, focus = document.activeElement?.closest?.('#list button')?.dataset.key;
    const shown = chats.filter(c => !hits || hits.includes(c.call));
    $('list').replaceChildren(row(HEARD, 'Heard', '', unsorted ? `${unsorted} not in a chat yet` : 'Everything received'),
      ...shown.map(c => row(c.call, c.call, day(c.t) === 'Today' ? clock(c.t) : day(c.t), (c.me ? 'You: ' : '') + c.text.replace(/\s+/g, ' '), c.unread)));
    if (!shown.length) $('list').append(el('p', '', words ? 'No chats match that search.' : 'Chats appear here when Ragchew hears a clear callsign.'));
    $('list').scrollTop = at;
    if (focus) $('list').querySelector(`[data-key="${CSS.escape(focus)}"]`)?.focus();
  }
  function go(key) {
    view = key; stale = false; $('log').replaceChildren(); liveNode = null;
    if (key !== HEARD) ask('seen', key).then(list); else list();
    draw(true);
  }

  // ---- Messages
  const atEnd = () => { const l = $('log'); return l.scrollHeight - l.scrollTop - l.clientHeight < 80; };
  function moveForm(m) {
    const f = el('form'), input = el('input'), go1 = el('button', '', 'Move to chat');
    input.value = m.guess ?? ''; input.placeholder = 'Callsign'; input.maxLength = 16; input.spellcheck = false; input.setAttribute('aria-label', 'Callsign of the sender');
    input.oninput = () => input.setCustomValidity('');
    f.append(input, go1);
    if (!m.call) { const x = el('button', 'quiet', 'Discard'); x.type = 'button'; x.onclick = async () => { await ask('remove', m.id); await list(); draw(false, true); }; f.append(x); }
    f.onsubmit = async e => {
      e.preventDefault();
      const call = baseCall(input.value);
      if (!call) { input.setCustomValidity('Enter a callsign, such as W4XAB'); input.reportValidity(); return; }
      await ask('move', m.id, call); go(call);
    };
    return f;
  }
  function bubble(m) {
    const d = el('div', `m${m.me ? ' me' : ''}${m === live ? ' live' : ''}`), h = el('header'), mine = context().mine; d.dataset.id = m.id;
    if (view === HEARD) {
      if (m.call && !m.practice) { const b = el('button', 'call', m.me ? `You to ${m.call}` : m.call); b.title = `Open the chat with ${m.call}`; b.onclick = () => go(m.call); h.append(b); }
      else h.append(el('span', m.call ? 'call from' : 'call', m.me ? 'You' : m.call ?? (m === live ? 'Receiving' : 'Unknown sender')));
    }
    if (m.band) { const b = el('span', 'band', m.band); b.dataset.b = m.band; h.append(b); }
    h.append(el('span', '', [clock(m.t), m.mode, m.freq && `${(m.freq / 1e6).toFixed(3)} MHz`, m.practice && 'Practice, not saved'].filter(Boolean).join(' · ')));
    if (mine && !m.me && m.text.toUpperCase().includes(mine)) h.append(el('span', 'hail', 'Calling you'));
    if (view !== HEARD && !m.me && m !== live) { const b = el('button', 'quiet', 'Move'); b.title = "Not from this station? Put it in another chat"; b.onclick = () => { b.remove(); const f = moveForm({ ...m, guess: '' }); d.append(f); f.firstChild.focus(); }; h.append(b); }
    d.append(h, el('p', '', m.text));
    if (view === HEARD && !m.call && !m.me && m !== live && !m.practice) d.append(moveForm(m));
    return d;
  }
  async function draw(jump = false, force = false) {
    // Don't pull a form out from under someone who is typing in it.
    if (!jump && !force && $('log').contains(document.activeElement) && document.activeElement.tagName === 'INPUT') { stale = true; return; }
    const turn = ++drawing, key = view, heard = key === HEARD, got = heard ? { messages: await ask('heard') } : await ask('thread', key);
    if (turn !== drawing) return;
    stale = false;
    const end = jump || atEnd(), top = $('log').scrollTop;
    const rows = [...got.messages.filter(m => m.id !== live?.id), ...(heard ? practice : [])].sort((a, b) => a.t - b.t);
    if (live && (heard || live.call === key)) rows.push(live);
    $('title').textContent = heard ? 'Heard' : key;
    $('sub').textContent = heard ? context().tuned : [`Heard on ${got.bands.join(', ') || 'an unknown band'}`, rows.length && `since ${day(rows[0].t).replace('Today', 'today')}`].filter(Boolean).join(', ');
    $('del').textContent = heard ? 'Clear unsorted' : 'Delete chat';
    $('del').hidden = !rows.some(m => !heard || (!m.call && m !== live));
    const out = []; let d = '';
    for (const m of rows) { if (day(m.t) !== d) out.push(el('div', 'day', d = day(m.t))); const b = bubble(m); if (m === live) liveNode = b; out.push(b); }
    if (!rows.length) { const e = el('p', '', !heard ? 'No messages left in this chat.' : context().listening ? 'Nothing decoded yet. Pick the mode, then click a signal in the waterfall.' : "Choose your radio's sound input above to start listening, or try a practice recording."); e.id = 'empty'; out.push(e); }
    $('log').replaceChildren(...out);
    $('log').scrollTop = end ? $('log').scrollHeight : top;
  }
  $('log').addEventListener('focusout', () => setTimeout(() => { if (stale) draw(); }));
  $('find').oninput = list;
  $('del').onclick = () => {
    const heard = view === HEARD, key = view;
    $('sh').textContent = heard ? 'Clear unsorted messages?' : `Delete the chat with ${key}?`;
    $('st').textContent = heard ? "This removes every message that isn't in a chat. Your chats are kept. It can't be undone." : "This removes every saved message with them, on all bands. It can't be undone.";
    $('sb').textContent = heard ? 'Clear them' : 'Delete chat'; $('sure').returnValue = '';
    $('sure').onclose = async () => {
      if ($('sure').returnValue !== 'ok') return;
      if (live && (heard ? !live.call : live.call === key)) { live = null; clearTimeout(saveTimer); saveTimer = 0; }
      if (heard) { practice = practice.filter(m => m.call); await ask('removeUnsorted'); } else await ask('removeChat', key);
      go(HEARD);
    };
    $('sure').showModal();
  };
  window.addEventListener('focus', () => { if (view !== HEARD) ask('seen', view).then(list); });
  window.addEventListener('beforeunload', () => { if (live) store(live); });

  return { received, finish, retune, refresh: () => { list(); draw(); }, forget: () => { ends = []; } };
}
