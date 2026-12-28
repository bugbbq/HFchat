import { Alert, Anchor, Button, Group, Text, TextInput, Textarea } from '@mantine/core';
import { IconAlertTriangle, IconChevronDown, IconChevronUp, IconPlayerStopFilled, IconSend } from '@tabler/icons-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Dialog, dialogs } from './Dialog.jsx';
import { Tools } from './Tools.jsx';
import { TAGS, expand } from './macros.js';
import { HEARD, chat, open } from './messages.js';
import { mhz } from './modes.js';
import { fail } from './notes.jsx';
import { pick, rx } from './receiver.js';
import { drafts } from './respond.js';
import { details, sessions } from './sessions.js';
import { ask, settings, useStore } from './store.js';
import { blocked, clock, measure, send, stop, tx, type } from './transmit.js';
import { compose, cq } from './wording.js';

const StopButton = props => { const phase = useStore(tx, s => s.phase); return <Button color="red" leftSection={<IconPlayerStopFilled size={16} />} onClick={stop} disabled={phase === 'stopping'} {...props}>Stop</Button>; };

/** While sending with a dialog open, the message box is out of reach, so Stop shows on top. The warning shows only if the radio won't go back to receive. */
export function OnAir() {
  const busy = useStore(tx, s => s.phase !== 'idle'), stuck = useStore(tx, s => s.stuck), covered = useStore(dialogs, s => s.open > 0);
  if (stuck) return <div className="stuck" role="alert"><IconAlertTriangle size={24} stroke={1.5} /><Text fw={600}>HFchat can't put the radio back on receive. Take it off transmit by hand.</Text></div>;
  return busy && covered ? <StopButton className="stop" size="md" /> : null;
}

/** The message box. While it is being sent, the text out so far is marked, and what is still to come can be changed. */
function Box({ value, sent, live, onSend, ...rest }) {
  const area = useRef(), copy = useRef();
  // The marked copy lies exactly over the real text, which is made see-through but keeps its cursor.
  useLayoutEffect(() => {
    if (!live) return;
    const a = area.current, c = copy.current, s = getComputedStyle(a);
    for (const k of ['font', 'letterSpacing', 'lineHeight', 'padding', 'textIndent', 'tabSize']) c.style[k] = s[k];
    c.style.width = `${a.clientWidth}px`; c.style.inset = `${a.clientTop}px auto auto ${a.clientLeft}px`; c.style.height = `${a.clientHeight}px`; c.scrollTop = a.scrollTop;
  });
  return (
    <div className="box" data-live={live || undefined}>
      <Textarea ref={area} autosize minRows={1} maxRows={6} maxLength={2000} value={value} aria-label="Message" {...rest} onScroll={() => { if (copy.current) copy.current.scrollTop = area.current.scrollTop; }}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); onSend(); } }} />
      {live && <div className="copy" ref={copy} aria-hidden="true"><span className="out">{value.slice(0, sent)}</span>{value.slice(sent)}{'\u200b'}</div>}
    </div>);
}
// What is known about a contact, for variables in macros. Reports count only from the current session.
const filled = new Map(), OURS = { MYNAME: 'name', MYQTH: 'qth', MYLOC: 'grid', ANTENNA: 'antenna' };
let version = ''; ask('version').then(v => { version = v; });
function facts(to) {
  const s = settings.get(), { rig } = rx.get(), c = chat.get(), thread = to && c.view === to ? c.thread : [], all = details(thread), now = details(sessions(thread).at(-1)?.messages ?? []), past = c.contacts.find(x => x.call === to) ?? {};
  return { CALL: to, NAME: all.name || past.name, QTH: past.qth, LOC: all.grid || past.grid, RST: now.rst_sent, MYRST: now.rst_rcvd, MYCALL: s.call, MYNAME: s.name, MYQTH: s.qth, MYLOC: s.grid, ANTENNA: s.antenna, MODE: s.mode, FREQ: rig.freq && mhz(rig.freq), BAND: rig.band, VER: `HFchat ${version}`, ...filled.get(to) };
}
/** Asks for whatever a macro needs that isn't known yet. */
function Gaps({ want, close }) {
  const [v, set] = useState({}); useEffect(() => { set({}); }, [want]); const names = want?.missing ?? [], ready = names.every(n => v[n]?.trim());
  return <Dialog opened={!!want} onClose={close} title="Fill in the rest" centered><form onSubmit={e => { e.preventDefault(); if (!ready) return; close(); want.done(Object.fromEntries(names.map(n => [n, v[n].trim()]))); }}>
    {names.map((n, i) => <TextInput key={n} mt={i ? 'md' : 0} label={TAGS[n][0]} description={OURS[n] ? 'Saved in Setup, under Station.' : null} placeholder={n === 'RST' ? 'Such as 599' : undefined} maxLength={60} data-autofocus={!i || undefined} value={v[n] ?? ''} onChange={e => set({ ...v, [n]: e.currentTarget.value })} />)}
    <Group justify="flex-end" mt="lg"><Button variant="default" onClick={close}>Cancel</Button><Button type="submit" disabled={!ready}>{want?.now ? 'Send' : 'Put in message box'}</Button></Group></form></Dialog>;
}
export function Composer({ to, openSettings }) {
  const s = useStore(settings, x => x), r = useStore(rx, x => x), t = useStore(tx, x => x), key = to ?? HEARD, draft = useStore(drafts, x => x[key] ?? ''), hearing = useStore(chat, x => x.active), [time, setTime] = useState(0), [gaps, askGaps] = useState(null);
  const busy = t.phase !== 'idle', live = busy && t.chat === key, value = live ? t.typed : draft, no = busy ? null : blocked(s, r, t), ready = expand(value, facts(to)), full = s.call && !live ? compose(ready.text, { to, mine: s.call, mode: s.mode }).text : '', long = time > s.limit;
  useEffect(() => { if (busy) return; let on = true; const w = setTimeout(async () => { const x = await measure(s.mode, full); if (on) setTime(x); }, 250); return () => { on = false; clearTimeout(w); }; }, [full, s.mode, busy]);
  const elsewhere = !busy && to && r.signals.filter(x => x.call === to).sort((a, b) => b.last - a.last)[0], moved = elsewhere && (elsewhere.mode !== s.mode || Math.abs(elsewhere.hz - s.hz) > 25) ? elsewhere : null;
  const go = async (words, keep = '', canned = false) => {
    if (tx.get().phase !== 'idle' || !words.trim() || (words === value && long)) return;
    drafts.set({ [key]: keep }); const left = await send(words, to, key, canned); if (left) drafts.set({ [key]: [left, drafts.get()[key]].filter(Boolean).join(' ') });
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
      if (to && /^\s*CQ\b/i.test(text)) { open(HEARD); return send(text, null, HEARD, true); }  // a call to everyone isn't part of this chat
      go(text, draft, true);
    });
  };
  const hint = live ? (t.phase === 'starting' ? 'Getting ready to send' : t.phase === 'stopping' ? 'Going back to receive' : t.full ? "That's your time limit. The rest stays here for the next message." : t.closed ? 'Finishing. Anything more stays here for the next message.' : 'On the air. Keep typing to add more.')
    : busy ? (t.chat === 'tune' ? 'Sending a steady tone' : t.chat === 'test' ? 'Sending the test' : t.to ? `On the air to ${t.to}` : 'On the air') : full && hearing ? 'Someone is still sending here. Wait until they finish, then press Send.' : ready.missing.length ? 'HFchat will ask for what it needs before sending' : full ? <>Goes out as: {full.length > 90 ? `${full.slice(0, 60)}…${full.slice(-26)}` : full}</> : `Sends on ${mhz(r.rig.freq ?? 0)} MHz in ${s.mode} at ${s.hz} Hz`;
  return (<>
    <form onSubmit={e => { e.preventDefault(); fill(value, true, x => go(x === value ? value : x)); }}>
      {t.problem && <Alert color="red" icon={<IconAlertTriangle size={18} />} mb="xs" py="xs" withCloseButton closeButtonLabel="Dismiss" onClose={() => tx.set({ problem: '' })}>{t.problem}</Alert>}
      {no ? <Group justify="space-between" mih={36}><Text size="sm">{no.why}.</Text>{no.setup && <Button size="xs" variant="default" onClick={() => openSettings(no.setup)}>Set up</Button>}</Group> : <>
        {moved && <Text size="sm" mb="xs">{to} is on {moved.mode} at {moved.hz} Hz, not where you're tuned. <Anchor component="button" type="button" size="sm" onClick={() => pick(moved)}>Go there</Anchor></Text>}
        <Group gap="xs" align="flex-end" wrap="nowrap">
          <Box value={value} live={live} sent={t.sent} onChange={e => { const v = e.currentTarget.value; live ? type(v) : drafts.set({ [key]: v }); }} onSend={() => !busy && fill(value, true, x => go(x === value ? value : x))} placeholder={to ? `Message ${to}` : 'Message anyone listening'} />
          {!to && !busy && <Button variant="default" onClick={() => go(cq(s.call, s.mode), draft, true)}>Call CQ</Button>}
          {busy ? <StopButton w={104} px="xs" /> : <Button type="submit" w={104} px="xs" leftSection={<IconSend size={16} stroke={1.5} />} disabled={long || !full}>Send</Button>}</Group></>}
      <Group justify="space-between" mt={6} gap="xs" wrap="nowrap">
        <Button size="compact-xs" variant="subtle" color="gray" className="toggle" style={{ flex: 'none' }} aria-expanded={s.tools} aria-controls="tools" rightSection={s.tools ? <IconChevronUp size={16} stroke={1.5} /> : <IconChevronDown size={16} stroke={1.5} />} onClick={() => settings.set({ tools: !s.tools })}>Macros and sound</Button>
        {!no && <><Text size="xs" c="dimmed" role={busy ? 'status' : undefined} flex={1} truncate>{hint}</Text>
          {busy ? t.phase === 'on' && <Text size="xs" c="dimmed" className="num">{clock(t.left)} left</Text> : full && time > 0 && <Text size="xs" c={long ? 'red' : 'dimmed'} className="num">{long ? `${clock(time)}, over your ${clock(s.limit)} limit` : `Takes ${clock(time)}`}</Text>}</>}</Group>
      {s.tools && <Tools use={macro} no={!!no} />}
    </form><Gaps want={gaps} close={() => askGaps(null)} /></>);
}
