import { ActionIcon, Anchor, Badge, Button, Divider, Group, SegmentedControl, Text, TextInput, Title, Tooltip } from '@mantine/core';
import { IconArrowForwardUp, IconCheck, IconEar, IconNotebook, IconTrash } from '@tabler/icons-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Band } from './App.jsx';
import { ChatContext, ChatMenu, QrzButton } from './ChatMenu.jsx';
import { Composer } from './Composer.jsx';
import { Dialog } from './Dialog.jsx';
import { LogContact } from './LogContact.jsx';
import { TxButton } from './TxButton.jsx';
import { ListenTools, ToolsButton } from './Tools.jsx';
import { addressed, baseCall, readable, callingCq } from './calls.js';
import { noise, runs } from './copy.js';
import { framed } from './framing.js';
import { ALL, HEARD, chat, clearUnsorted, discard, move, open, spot } from './messages.js';
import { mhz } from './modes.js';
import { fail } from './notes.jsx';
import { rx } from './receiver.js';
import { report } from './report.js';
import { respond } from './respond.js';
import { ended, latest, loggedAs, sessions, when } from './sessions.js';
import { settings, useStore } from './store.js';
import { dictionary, suggest } from './suggest.js';
import list from './words.json';
import { tx } from './transmit.js';

function MoveForm({ m }) {
  const [call, set] = useState(m.call ? '' : m.guess ?? ''), [bad, setBad] = useState('');
  return <form className="move" onSubmit={e => { e.preventDefault(); const c = baseCall(call); c ? move(m.id, c).catch(fail("The message couldn't be moved")) : setBad('Enter a callsign, such as W4XAB'); }}>
    <TextInput size="xs" value={call} error={bad} onChange={e => { set(e.currentTarget.value.toUpperCase()); setBad(''); }} placeholder="Callsign" maxLength={16} spellCheck={false} aria-label="Callsign of the sender" autoFocus={!!m.call} />
    <Button size="xs" type="submit" variant="default">Move to chat</Button>{!m.call && <Button size="xs" variant="subtle" color="gray" onClick={() => discard(m.id)}>Discard</Button>}</form>;
}
/** Received text, with the letters that may be wrong marked. */
let words = null;
const Marked = ({ text, doubt }) => runs(text, doubt).map((r, i) => (r.unsure ? <span key={i} className="unsure">{r.text}</span> : r.text));
function Copy({ text, doubt }) {
  const on = useStore(settings, s => s.suggest); if (!doubt?.includes('?')) return readable(text);
  const out = []; let from = 0;
  for (const s of on ? suggest(text, doubt, words ??= dictionary(list)) : []) {
    out.push(<Marked key={from} text={text.slice(from, s.at)} doubt={doubt.slice(from, s.at)} />, <Tooltip key={`s${s.at}`} label={`Received as “${readable(s.read)}”. Suggested by HFchat.`} position="top" openDelay={150}><span className="guess">{s.word}</span></Tooltip>); from = s.end;
  }
  return <>{out}<Marked text={text.slice(from)} doubt={doubt.slice(from)} /></>;
}
/** What someone said. The callsigns and sign-offs around it are left out, or shown faintly if the operator wants them. */
function Words({ m, live }) {
  const signs = useStore(settings, s => s.signs), { text } = m, doubt = m.doubt?.length === text.length ? m.doubt : null, [from, to] = !m.call && !m.me ? [0, text.length] : framed(text, live), bit = (a, b) => <Copy text={text.slice(a, b)} doubt={doubt?.slice(a, b)} />;
  if (!to) return <span className="signs">{bit(0)}</span>;                     // nothing but callsigns: still worth showing
  return signs ? <>{from > 0 && <span className="signs">{bit(0, from)}</span>}{bit(from, to)}{to < text.length && <span className="signs">{bit(to)}</span>}</> : bit(from, live ? text.length : to);
}
/** `side` colours what other people say to each other; blue stays for the operator. `other` is who an overheard message was for. */
function Bubble({ m, live, heard, sort, side, other }) {
  const [moving, setMoving] = useState(false), mine = useStore(settings, s => s.call), hail = heard && mine && !m.me && m.text.toUpperCase().includes(mine), dest = heard && !m.me && m.call ? addressed(m.text) : null, sorted = m.call || m.me;
  const name = m.me ? (m.call ? `You to ${m.call}` : 'You') : m.call ?? (live ? 'Receiving' : 'Unknown station');
  return (
    <div className="m" data-me={m.me ? true : undefined} data-live={live || undefined} data-side={side || undefined}>
      {(heard || !sorted || hail || other) && <div className="who">{(heard || !sorted) && <Text size="sm" fw={500}>{name}{dest && dest !== m.call && dest !== mine && <Text span inherit fw={400} c="dimmed"> to {dest}</Text>}</Text>}
        {other && <Text size="sm" c="dimmed">Overheard, to {other}</Text>}
        {hail && <Badge size="sm" tt="none">Calling you</Badge>}{m.practice && <Text size="xs" c="dimmed">Practice, not saved</Text>}</div>}
      <div className="line"><Tooltip label={`${when(m.t).time}${m.snr === null || m.snr === undefined ? '' : `, ${m.snr} dB SNR${report([m]) ? `, RST about ${report([m])}` : ''}`}${m.doubt?.includes('?') ? '. Faded, dotted letters may be wrong.' : ''}`} position={m.me ? 'left' : 'right'} openDelay={300}><p><Words m={m} live={live} /></p></Tooltip>
        {!heard && !live && !moving && <ActionIcon className="act" variant="subtle" color="gray" aria-label="Move to another chat" title="Move to another chat" onClick={() => setMoving(true)}><IconArrowForwardUp size={17} /></ActionIcon>}</div>
      {(moving || (sort && !sorted && !live && !m.practice)) && <MoveForm m={m} />}
    </div>);
}
function Break({ s, call, log }) {
  const w = when(s.start), contacts = useStore(chat, c => c.contacts), done = call && loggedAs(s, contacts.filter(c => c.call === call));
  return (
    <div className="break"><Divider label={<span><Text span inherit fw={600} c="var(--mantine-color-text)">{w.day}</Text> {w.time}</span>} labelPosition="center" mb="xs" />
      <Group gap="xs" justify="center"><Band band={s.band} /><Text size="xs" c="dimmed">{[s.mode, s.freq && `${mhz(s.freq)} MHz`].filter(Boolean).join(' · ')}</Text>
        {call && (done ? <Badge variant="light" color="gray" tt="none" leftSection={<IconCheck size={12} />}>Logged</Badge> : <Anchor component="button" size="xs" onClick={() => log(s)}>Log contact</Anchor>)}</Group></div>);
}
/** The end of a contact, when it is time to log it. */
function End({ s, call, how, log }) {
  const contacts = useStore(chat, c => c.contacts), done = loggedAs(s, contacts.filter(c => c.call === call));
  return <div className="break end"><Divider label={`${how === 'sk' ? 'Signed off' : 'Ended'} ${when(s.end).time}`} labelPosition="center" mb="xs" />
    <Group justify="center">{done ? <Badge variant="light" color="gray" tt="none" leftSection={<IconCheck size={12} />}>Logged</Badge> : <Button size="xs" variant="default" leftSection={<IconNotebook size={16} stroke={1.5} />} onClick={() => log(s)}>Log contact</Button>}</Group></div>;
}
/** The bar in place of the message box while listening to others: what can be done, and that nothing goes out. */
function ListenBar({ calls, write }) {
  const at = useStore(settings, s => s), mine = at.call;
  return <><Group justify="space-between" gap="xs"><Group gap="xs" wrap="nowrap"><IconEar size={20} stroke={1.5} aria-hidden /><div><Text size="sm" fw={500}>You're only listening</Text><Text size="xs" c="dimmed">Respond to start a chat with one of them.</Text></div></Group>
    <Group gap="xs"><Button size="xs" variant="subtle" onClick={write}>Write to everyone here</Button>{calls.map(call => <TxButton key={call} from={`respond ${call}`} size="xs" disabled={!mine} onClick={() => respond({ call, mode: at.mode, hz: at.hz })}>Respond to {call}</TxButton>)}</Group></Group><Group mt={6}><ToolsButton>Squelch</ToolsButton></Group>{at.tools && <ListenTools />}</>;
}
export function Thread({ openSettings }) {
  const { view, thread: theirs, heard, practice, live, problem, chats, active } = useStore(chat, s => s), listening = useStore(rx, s => s.listening), playing = useStore(rx, s => s.source.startsWith('practice:')), freq = useStore(rx, s => s.rig.freq), busy = useStore(tx, s => s.phase !== 'idle' && s.chat === HEARD);
  const mode = useStore(settings, s => s.mode), hz = useStore(settings, s => s.hz), mine = useStore(settings, s => s.call), [sure, ask] = useState(false), [logging, log] = useState(null), [writing, write] = useState(false), box = useRef(), stuck = useRef(true);
  const all = view === ALL, tap = view === HEARD, here = { mode, hz, freq: playing ? null : freq, practice: playing };
  // A CQ is for everyone: it is under On the band, Live and History, not in the chat. One the operator moved here stays.
  const thread = useMemo(() => theirs.filter(m => m.me || !m.aside || !callingCq(m.text, mine)), [theirs, mine]);
  // What was read here before the operator came is shown only if it is recent.
  const since = useMemo(Date.now, [view, mode, hz, here.freq]);
  // After a contact has ended, a few stray letters are most likely noise. They must not push its end off the screen and back.
  const before = all || tap ? null : sessions(thread.filter(m => m.id !== live?.id && (m.me || !noise(m)))).at(-1), signedOff = !!before && !!ended(before);
  // In a chat, text whose sender isn't clear yet shows at the end, so nothing is missed.
  const extra = live && (all || tap || live.call === view || (!live.call && !live.me)) && (all || !live.noise) && (all || tap || live.me || !callingCq(live.text, mine)) && !(signedOff && !live.call && !live.me && live.text.replace(/\s/g, '').length < 12) ? live : null, every = [...heard, ...practice].sort((a, b) => a.t - b.t);
  const saved = (all ? every : tap ? latest(spot(every, here), since) : thread).filter(m => m.id !== live?.id && (all || m.me || !noise(m))), shown = extra ? [...saved, extra] : saved, groups = sessions(shown);
  // Whoever is heard first goes on the left, whoever answers on the right.
  const sides = tap ? [...new Set(shown.filter(m => m.call && !m.me).map(m => m.call))] : [], recent = [...new Set(shown.filter(m => m.call && !m.me && m.t > Date.now() - 600000).map(m => m.call))].slice(-2);
  const bottom = () => { if (stuck.current && box.current) box.current.scrollTop = box.current.scrollHeight; };
  useEffect(() => { stuck.current = true; write(false); }, [view, mode, hz]);
  useEffect(() => { const o = new ResizeObserver(bottom); o.observe(box.current); return () => o.disconnect(); }, []);
  useLayoutEffect(bottom);
  const loose = all && saved.some(m => !chats.some(c => c.call === m.call)), bar = tap && recent.length > 0 && !busy && !writing;
  const [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick(n => n + 1), 20000); return () => clearInterval(t); }, []);
  const self = chats.find(c => c.call === view), strength = all || tap ? null : [...theirs].reverse().find(m => !m.me && m.snr !== null && m.snr !== undefined)?.snr ?? null, rst = strength === null ? null : report((sessions(theirs).at(-1)?.messages ?? []).filter(m => m.call === view));
  const title = all ? 'History' : tap ? (recent.length ? `Listening to ${recent.join(' and ')}` : 'Listening') : view;
  const about = all ? 'Everything HFchat has read on the signals you picked, newest last' : tap ? `${mode} at ${hz} Hz${active ? '' : ', no signal right now'}` : `${groups.filter(g => g.messages.some(m => m.call === view)).length || 'No'} saved ${groups.length === 1 ? 'session' : 'sessions'}, all bands and modes${strength === null ? '' : `. Last heard at ${strength} dB SNR${rst ? `, RST about ${rst}` : ''}`}`;
  return (
    <section className="thread" data-listening={tap || undefined} aria-labelledby="title">
      <ChatContext call={all || tap ? null : view} fav={self?.fav}><header><Group gap="sm" wrap="nowrap">{(tap || all) && <IconEar size={24} stroke={1.5} aria-hidden />}<div><Group gap="xs" wrap="nowrap"><Title order={2} size="h4" id="title">{self?.emoji && <span className="emoji">{self.emoji}</span>}{title}</Title>{!all && !tap && <QrzButton call={view} />}</Group><Text size="sm" c="dimmed">{about}</Text></div></Group>
        {!all && !tap ? <ChatMenu call={view} fav={self?.fav} /> : <Group gap="sm" wrap="nowrap">{all && loose && <Button variant="subtle" color="red" size="xs" leftSection={<IconTrash size={16} stroke={1.5} />} onClick={() => ask(true)}>Clear history</Button>}
          <SegmentedControl size="sm" aria-label="What to show" value={view} onChange={open} data={[{ value: HEARD, label: 'Live' }, { value: ALL, label: 'History' }]} /></Group>}</header></ChatContext>
      <div className="log" ref={box} role="log" aria-live="off" tabIndex={0} aria-label="Messages" onScroll={e => { const b = e.currentTarget; stuck.current = b.scrollHeight - b.scrollTop - b.clientHeight < 80; }}>
        {groups.map(s => <div className="session" key={s.id}><Break s={s} call={!all && !tap && s.messages.some(m => m.call === view) ? view : null} log={log} />
          {s.messages.map(m => { const to = !m.me && mine && !all && !tap ? addressed(m.text) : null, other = to && to !== mine ? to : null;
            return <Bubble key={m.id} m={m} live={m === extra} heard={all || tap} sort={all} other={other} side={other ? 'a' : tap && !m.me && m.call ? (sides.indexOf(m.call) === 1 ? 'b' : sides.indexOf(m.call) === 0 ? 'a' : 'c') : null} />; })}
          {!all && !tap && s.messages.some(m => m.call === view) && (!extra || s !== groups.at(-1)) && ended(s) && <End s={s} call={view} how={ended(s)} log={log} />}</div>)}
        {!groups.length && <Text c="dimmed" ta="center" m="auto" maw={420}>{!all && !tap ? theirs.length ? 'No messages between you yet. Their CQs are under History.' : 'Nothing from this station is saved yet.' : tap && spot(every, here).length ? 'Nothing read here in the last 10 minutes. What came before is under History.' : listening ? 'Nothing read here yet. Choose Listen in next to a station, or click a signal on the waterfall.' : "Choose your radio's sound input in Setup, or try a practice recording there."}</Text>}
      </div>
      {!all && <footer>{problem && <Text size="xs" c="red" mb="xs">{problem}</Text>}{bar ? <ListenBar calls={playing ? [] : recent.filter(c => c !== mine)} write={() => write(true)} /> : <Composer key={view} to={tap ? null : view} openSettings={openSettings} />}</footer>}
      <Dialog opened={sure} onClose={() => ask(false)} title="Clear the history?">
        <Text size="sm">This removes every message that isn't in one of your chats. Your chats are kept. It can't be undone.</Text>
        <Group justify="flex-end" mt="lg"><Button variant="default" onClick={() => ask(false)}>Keep</Button><Button color="red" onClick={() => { ask(false); clearUnsorted().catch(fail("That couldn't be deleted")); }}>Clear history</Button></Group></Dialog>
      <LogContact session={logging} call={view} close={() => log(null)} openSettings={openSettings} />
    </section>);
}
