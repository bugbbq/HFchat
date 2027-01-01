import { Alert, Anchor, Button, CloseButton, Group, Text, TextInput, Textarea } from '@mantine/core';
import { IconAlertTriangle, IconPlayerStopFilled, IconSend } from '@tabler/icons-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Dialog, dialogs } from './Dialog.jsx';
import { TxButton } from './TxButton.jsx';
import { Tools, ToolsButton } from './Tools.jsx';
import { doubtful } from './copy.js';
import { framed } from './framing.js';
import { TAGS, expand } from './macros.js';
import { HEARD, carry, chat, open } from './messages.js';
import { MODES, mhz } from './modes.js';
import { fail } from './notes.jsx';
import { backTo, pick, rx, select } from './receiver.js';
import { report, reportHere } from './report.js';
import { drafts } from './respond.js';
import { onShow } from './decibels.js';
import { details, sessions } from './sessions.js';
import { ask, settings, useStore } from './store.js';
import { blocked, clock, measure, send, stop, tx, type } from './transmit.js';
import { compose, cq, ending, frame } from './wording.js';

const StopButton = props => { const phase = useStore(tx, s => s.phase); return <Button color="red" leftSection={<IconPlayerStopFilled size={16} />} onClick={stop} disabled={phase === 'stopping'} {...props}>Stop</Button>; };

/** While sending with a dialog open, the message box is out of reach, so Stop shows on top. The warning shows only if the radio won't go back to receive. */
export function OnAir() {
  const busy = useStore(tx, s => s.phase !== 'idle'), stuck = useStore(tx, s => s.stuck), covered = useStore(dialogs, s => s.open > 0);
  if (stuck) return <div className="stuck" role="alert"><IconAlertTriangle size={24} stroke={1.5} /><Text fw={600}>HFchat can't put the radio back on receive. Take it off transmit by hand.</Text></div>;
  return busy && covered ? <StopButton className="stop" size="md" /> : null;
}

/**
 * The message box. While its message is being sent, the callsigns HFchat adds show faintly around the text, what is out so far
 * is marked (`out` letters in all, `sent` of the typed ones), and what is still to come can be changed.
 */
function Box({ value, sent, out, live, around, canned = 0, onSend, ...rest }) {
  // In a call or macro HFchat wrote itself, the callsigns are part of the text, so they are found in it.
  const [a, b] = canned ? framed(value.slice(0, canned)) : [0, value.length], edges = [...new Set([0, a, b, canned || value.length, Math.min(sent ?? 0, value.length), value.length])].sort((x, y) => x - y);
  const pieces = edges.slice(1).map((end, i) => ({ text: value.slice(edges[i], end), faint: canned > 0 && end <= canned && (end <= a || edges[i] >= b), out: end <= sent }));
  const area = useRef(), copy = useRef(), ghost = useRef(), { before, after, body } = around ?? { before: '', after: '', body: 0 }, tail = Math.max(0, out - before.length - body);
  // The marked copy lies exactly over the real text, which is made see-through but keeps its cursor.
  useLayoutEffect(() => {
    const a = area.current, c = copy.current, s = getComputedStyle(a);
    for (const k of ['font', 'letterSpacing', 'lineHeight', 'padding', 'tabSize']) c.style[k] = s[k];
    c.style.width = `${a.clientWidth}px`; c.style.inset = `${a.clientTop}px auto auto ${a.clientLeft}px`; c.style.height = `${a.clientHeight}px`; ghost.current.style.inset = `${s.paddingTop} auto auto ${s.paddingLeft}`;
    a.style.textIndent = c.style.textIndent = before ? `${ghost.current.offsetWidth}px` : ''; c.scrollTop = a.scrollTop;
  });
  return (
    <div className="box" data-live={live || undefined}>
      <Textarea ref={area} autosize minRows={1} maxRows={6} maxLength={2000} value={value} aria-label="Message" {...rest} onScroll={() => { if (copy.current) copy.current.scrollTop = area.current.scrollTop; }}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); onSend(); } }} />
      <div className="copy" ref={copy} aria-hidden="true"><span className="ghost first" ref={ghost}><span className="out">{before.slice(0, out)}</span>{before.slice(out)}</span>
        {live && <>{pieces.map((p, i) => <span key={i} className={[p.faint && 'ghost', p.out && 'out'].filter(Boolean).join(' ') || undefined}>{p.text}</span>)}<span className="ghost"><span className="out">{after.slice(0, tail)}</span>{after.slice(tail)}</span></>}{'\u200b'}</div>
    </div>);
}
// What is known about a contact, for variables in macros. Reports count only from the current session.
const filled = new Map(), OURS = { MYNAME: 'name', MYQTH: 'qth', MYLOC: 'grid', ANTENNA: 'antenna' };
let version = ''; ask('version').then(v => { version = v; });
/** The strength of the last thing heard: from this station lately, or on the tuned signal. */
function heardAt(to, thread) {
  const { live } = chat.get(), last = !to ? { snr: rx.get().last, mode: settings.get().mode } : [...thread, ...(live?.call === to ? [live] : [])].filter(m => !m.me && Number.isFinite(m.snr) && m.t > Date.now() - 1800000).at(-1);
  return Number.isFinite(last?.snr) ? String(onShow(last.snr, last.mode)) : undefined;
}
/** The estimate for the report, from what was heard in the last half hour. */
const rstOf = (to, thread) => { const { live, copy } = chat.get(); return to ? report([...thread.filter(m => m.id !== live?.id), ...(live?.call === to ? [live] : [])].filter(m => m.call === to && m.t > Date.now() - 1800000)) : reportHere(copy, rx.get().last); };
function facts(to) {
  const s = settings.get(), { rig } = rx.get(), c = chat.get(), thread = to && c.view === to ? c.thread : [], all = details(thread), now = details(sessions(thread).at(-1)?.messages ?? []), past = c.contacts.find(x => x.call === to) ?? {};
  return { CALL: to, NAME: all.name || past.name, QTH: past.qth, LOC: all.grid || past.grid, SNR: heardAt(to, thread), RST: now.rst_sent || rstOf(to, thread), MYRST: now.rst_rcvd, MYCALL: s.call, MYNAME: s.name, MYQTH: s.qth, MYLOC: s.grid, ANTENNA: s.antenna, MODE: s.mode, FREQ: rig.freq && mhz(rig.freq), BAND: rig.band, VER: `HFchat ${version}`, ...filled.get(to) };
}
/** Asks for whatever a macro needs that isn't known yet. */
function Gaps({ want, close }) {
  const [v, set] = useState({}); useEffect(() => { set({}); }, [want]); const names = want?.missing ?? [], ready = names.every(n => v[n]?.trim());
  return <Dialog opened={!!want} onClose={close} title="Fill in the rest"><form onSubmit={e => { e.preventDefault(); if (!ready) return; close(); want.done(Object.fromEntries(names.map(n => [n, v[n].trim()]))); }}>
    {names.map((n, i) => <TextInput key={n} mt={i ? 'md' : 0} label={TAGS[n][0]} description={OURS[n] ? 'Saved in Setup, under Station.' : null} placeholder={n === 'RST' ? 'Such as 599' : undefined} maxLength={60} data-autofocus={!i || undefined} value={v[n] ?? ''} onChange={e => set({ ...v, [n]: e.currentTarget.value })} />)}
    <Group justify="flex-end" mt="lg"><Button variant="default" onClick={close}>Cancel</Button><Button type="submit" disabled={!ready}>{want?.now ? 'Send' : 'Put in message box'}</Button></Group></form></Dialog>;
}
const STURDY = 'Olivia 8/250', POOR = .1, FAIR = .04, waved = new Map(), changed = new Map(), REQUEST = `Copy is poor here. Can we try ${STURDY} on this frequency?`;
/**
 * Offers a sturdier mode when much of what this station sends is doubtful. The button only writes the question; the operator
 * sends it, and changes mode when the other one has agreed.
 */
function Sturdier({ to, busy }) {
  const mode = useStore(settings, s => s.mode), share = useStore(chat, c => { const from = Date.now() - 900000, all = c.view === to ? c.thread.filter(m => m.t > from && m.mode === mode && m.id !== c.live?.id) : []; return doubtful(c.live?.call === to && c.live.mode === mode ? [...all, c.live] : all); });
  const [on, show] = useState(false), [, redraw] = useState(0);
  useEffect(() => { if (share === null) show(false); else if (share >= POOR) show(true); else if (share < FAIR) show(false); }, [share]);
  if (!on || !/^(PSK|Contestia)/.test(mode) || Date.now() - (waved.get(to) ?? 0) < 3600000) return null;
  const ask = () => drafts.set({ [to]: [(drafts.get()[to] ?? '').trimEnd(), REQUEST].filter(Boolean).join(' ') });
  const change = () => { const hz = Math.max(250, Math.min(2750, settings.get().hz)); carry(to, { mode: STURDY, hz }); changed.set(to, Date.now()); if (drafts.get()[to] === REQUEST) drafts.set({ [to]: '' }); select(STURDY, hz); };
  return <Alert variant="light" color="blue" mb="xs" py="xs" role="status"><Group gap="xs" justify="space-between"><div style={{ flex: '1 1 200px' }}><Text size="sm" fw={500}>Copy from {to} is getting poor</Text><Text size="sm" className="why">{STURDY} corrects errors, but it's {mode === 'PSK31' ? 'less than half as fast' : mode === 'PSK63' ? 'much slower' : 'slower'}. You both have to change.</Text></div>
    <Group gap="xs" wrap="nowrap" style={{ flex: 'none' }}><Button size="xs" variant="default" disabled={busy} onClick={ask}>Write a request</Button><Button size="xs" disabled={busy} onClick={change}>Change to Olivia</Button><CloseButton aria-label="Dismiss" onClick={() => { waved.set(to, Date.now()); redraw(n => n + 1); }} /></Group></Group></Alert>;
}
export function Composer({ to, openSettings }) {
  const s = useStore(settings, x => x), r = useStore(rx, x => x), t = useStore(tx, x => x), key = to ?? HEARD, draft = useStore(drafts, x => x[key] ?? ''), hearing = useStore(chat, x => x.active), [time, setTime] = useState(0), [gaps, askGaps] = useState(null);
  const busy = t.phase !== 'idle', live = busy && t.chat === key, value = live ? t.typed : draft, no = busy ? null : blocked(s, r, t), known = facts(to), end = ending(s.tail, known), ready = expand(value, known), full = s.call && !live ? compose(ready.text, { to, mine: s.call, mode: s.mode, tail: end }).text : '', long = time > s.limit;
  useEffect(() => { if (busy) return; let on = true; const w = setTimeout(async () => { const x = await measure(s.mode, full); if (on) setTime(x); }, 250); return () => { on = false; clearTimeout(w); }; }, [full, s.mode, s.txid, busy]);
  const elsewhere = !busy && to && r.signals.filter(x => x.call === to && x.last > (changed.get(to) ?? 0)).sort((a, b) => b.last - a.last)[0], moved = elsewhere && (elsewhere.mode !== s.mode || Math.abs(elsewhere.hz - s.hz) > 25) ? elsewhere : null;
  // Where this chat left off, if that isn't where the radio is now. While they are being heard, the line above says where instead.
  const last = useStore(chat, c => (to && c.view === to ? c.thread.findLast(m => m.id !== c.live?.id && MODES[m.mode]) : null)), far = last?.freq && r.rig.status === 'connected' && Math.abs(last.freq - r.rig.freq) > 500;
  const back = last && !busy && !elsewhere && (far || last.mode !== s.mode) ? { ...last, freq: r.rig.status === 'connected' ? last.freq : null } : null;
  const go = async (words, keep = '', canned = false, from = 'send') => {
    if (tx.get().phase !== 'idle' || !words.trim() || (words === value && long)) return;
    drafts.set({ [key]: keep }); const left = await send(words, to, key, canned, from, end); if (left) drafts.set({ [key]: [left, drafts.get()[key]].filter(Boolean).join(' ') });
  };
  /** Fills in the variables, asking for any that are missing, and hands on the finished text. */
  const fill = (text, now, use) => {
    const got = expand(text, facts(to)); if (!got.missing.length) return use(got.text);
    if (got.missing.includes('MYCALL')) return openSettings('station'); if (got.missing.includes('CALL')) return fail('Open a chat first')({ message: 'This macro needs the callsign of the station you are talking to.' });
    askGaps({ missing: got.missing, now, done: v => {
      settings.set(Object.fromEntries(Object.entries(v).filter(([n]) => OURS[n]).map(([n, x]) => [OURS[n], x]))); filled.set(to, { ...filled.get(to), ...Object.fromEntries(Object.entries(v).filter(([n]) => !OURS[n])) });
      use(expand(text, facts(to)).text);
    } });
  };
  const macro = m => {
    if (m.now && no) return fail("It can't be sent yet")({ message: `${no.why}.` });
    if (busy && !live) return fail('Already sending')({ message: 'Wait for it to finish, or press Stop.' });
    fill(m.text, m.now, text => {
      if (live) return type(`${tx.get().typed.trimEnd()} ${text}`);                           // joins the message on the air
      if (!m.now) return drafts.set({ [key]: [draft.trimEnd(), text].filter(Boolean).join(' ') });
      if (to && /^\s*CQ\b/i.test(text)) { open(HEARD); return send(text, null, HEARD, true, `macro ${m.id}`); }  // a call to everyone isn't part of this chat
      go(text, draft, true, `macro ${m.id}`);
    });
  };
  const around = live ? frame(value, { to: t.to, mine: s.call, mode: s.mode, bare: t.bare, tail: t.tail }) : null;
  const hint = live ? (t.phase === 'starting' ? 'Getting ready to send' : t.phase === 'stopping' ? 'Going back to receive' : t.full ? "That's your time limit. The rest stays here for the next message." : t.closed ? 'Finishing. Anything more stays here for the next message.' : 'On the air. Keep typing to add more.')
    : busy ? (t.chat === 'tune' ? 'Sending a steady tone' : t.chat === 'test' ? 'Sending the test' : t.to ? `On the air to ${t.to}` : 'On the air') : full && hearing ? 'Someone is still sending here. Wait until they finish, then press Send.' : ready.missing.length ? 'HFchat will ask for what it needs before sending' : full && ready.text !== value ? <>Goes out as: {full.length > 90 ? `${full.slice(0, 60)}…${full.slice(-26)}` : full}</> : `Sends on ${mhz(r.rig.freq ?? 0)} MHz in ${s.mode} at ${s.hz} Hz`;
  return (<>
    <form onSubmit={e => { e.preventDefault(); fill(value, true, x => go(x === value ? value : x)); }}>
      {t.problem && <Alert color="red" icon={<IconAlertTriangle size={18} />} mb="xs" py="xs" withCloseButton closeButtonLabel="Dismiss" onClose={() => tx.set({ problem: '' })}>{t.problem}</Alert>}
      {to && <Sturdier to={to} busy={busy} />}
      {back && <Text size="sm" mb="xs">Your last contact was {back.freq ? `on ${back.band ? `${back.band}, ` : ''}${mhz(back.freq)} MHz in ${back.mode}` : `in ${back.mode}`}. <Anchor component="button" type="button" size="sm" disabled={r.tuning} onClick={() => backTo(back).catch(fail("The radio didn't move"))}>Go back there</Anchor></Text>}
      {no ? <Group justify="space-between" mih={36}><Text size="sm">{no.why}.</Text>{no.setup && <Button size="xs" variant="default" onClick={() => openSettings(no.setup)}>Set up</Button>}</Group> : <>
        {moved && <Text size="sm" mb="xs">{to} is on {moved.mode} at {moved.hz} Hz, not where you're tuned. <Anchor component="button" type="button" size="sm" onClick={() => pick(moved)}>Go there</Anchor></Text>}
        <Group gap="xs" align="flex-end" wrap="nowrap">
          <Box value={value} live={live} sent={t.sent} out={t.out} around={around} canned={live ? t.canned : 0} onChange={e => { const v = e.currentTarget.value; live ? type(v) : drafts.set({ [key]: v }); }} onSend={() => !busy && fill(value, true, x => go(x === value ? value : x))} placeholder={to ? 'Type a message' : 'Message anyone listening'} />
          {!to && (!busy || t.from === 'cq') && <TxButton from="cq" w={104} px="xs" variant="default" onClick={() => go(cq(s.call, s.mode), draft, true, 'cq')}>Call CQ</TxButton>}
          {busy && t.from !== 'cq' ? <StopButton w={104} px="xs" /> : <Button type="submit" w={104} px="xs" leftSection={<IconSend size={16} stroke={1.5} />} disabled={busy || long || !full}>Send</Button>}</Group></>}
      <Group justify="space-between" mt={6} gap="xs" wrap="nowrap">
        <ToolsButton>Macros and controls</ToolsButton>
        {!no && <><Text size="xs" c="dimmed" role={busy ? 'status' : undefined} flex={1} truncate>{hint}</Text>
          {busy ? t.phase === 'on' && <Text size="xs" c="dimmed" className="num">{clock(t.left)} left</Text> : full && time > 0 && <Text size="xs" c={long ? 'red' : 'dimmed'} className="num">{long ? `${clock(time)}, over your ${clock(s.limit)} limit` : `Takes ${clock(time)}`}</Text>}</>}</Group>
      {s.tools && <Tools use={macro} no={!!no} known={known} to={to} />}
    </form><Gaps want={gaps} close={() => askGaps(null)} /></>);
}
