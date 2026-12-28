import { ActionIcon, Anchor, Badge, Button, Divider, Group, Text, TextInput, Title, Tooltip } from '@mantine/core';
import { IconArrowForwardUp, IconCheck, IconTrash } from '@tabler/icons-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Band } from './App.jsx';
import { ChatMenu } from './ChatMenu.jsx';
import { Composer } from './Composer.jsx';
import { Dialog } from './Dialog.jsx';
import { LogContact } from './LogContact.jsx';
import { baseCall } from './calls.js';
import { HEARD, chat, clearUnsorted, discard, move, open } from './messages.js';
import { mhz } from './modes.js';
import { fail } from './notes.jsx';
import { rx } from './receiver.js';
import { loggedAs, sessions, when } from './sessions.js';
import { settings, useStore } from './store.js';

function MoveForm({ m }) {
  const [call, set] = useState(m.call ? '' : m.guess ?? ''), [bad, setBad] = useState('');
  return <form className="move" onSubmit={e => { e.preventDefault(); const c = baseCall(call); c ? move(m.id, c).catch(fail("The message couldn't be moved")) : setBad('Enter a callsign, such as W4XAB'); }}>
    <TextInput size="xs" value={call} error={bad} onChange={e => { set(e.currentTarget.value.toUpperCase()); setBad(''); }} placeholder="Callsign" maxLength={16} spellCheck={false} aria-label="Callsign of the sender" autoFocus={!!m.call} />
    <Button size="xs" type="submit" variant="default">Move to chat</Button>{!m.call && <Button size="xs" variant="subtle" color="gray" onClick={() => discard(m.id)}>Discard</Button>}</form>;
}
function Bubble({ m, live, heard }) {
  const [moving, setMoving] = useState(false), mine = useStore(settings, s => s.call), hail = mine && !m.me && m.text.toUpperCase().includes(mine), sorted = m.call || m.me;
  const name = m.me ? (m.call ? `You to ${m.call}` : 'You') : m.call ?? (live ? 'Receiving' : 'Unknown station');
  return (
    <div className="m" data-me={m.me ? true : undefined} data-live={live || undefined}>
      {(heard || !sorted || hail) && <div className="who">{(heard || !sorted) && (m.call && !m.practice ? <Anchor component="button" size="sm" fw={500} onClick={() => open(m.call)}>{name}</Anchor> : <Text size="sm" fw={500}>{name}</Text>)}
        {hail && <Badge size="sm" tt="none">Calling you</Badge>}{m.practice && <Text size="xs" c="dimmed">Practice, not saved</Text>}</div>}
      <div className="line"><Tooltip label={when(m.t).time} position={m.me ? 'left' : 'right'} openDelay={300}><p>{m.text}</p></Tooltip>
        {!heard && !live && !moving && <ActionIcon className="act" variant="subtle" color="gray" aria-label="Move to another chat" title="Move to another chat" onClick={() => setMoving(true)}><IconArrowForwardUp size={17} /></ActionIcon>}</div>
      {(moving || (heard && !sorted && !live && !m.practice)) && <MoveForm m={m} />}
    </div>);
}
function Break({ s, call, log }) {
  const w = when(s.start), contacts = useStore(chat, c => c.contacts), done = call && loggedAs(s, contacts.filter(c => c.call === call));
  return (
    <div className="break"><Divider label={<span><Text span inherit fw={600} c="var(--mantine-color-text)">{w.day}</Text> {w.time}</span>} labelPosition="center" mb="xs" />
      <Group gap="xs" justify="center"><Band band={s.band} /><Text size="xs" c="dimmed">{[s.mode, s.freq && `${mhz(s.freq)} MHz`].filter(Boolean).join(' · ')}</Text>
        {call && (done ? <Badge variant="light" color="gray" tt="none" leftSection={<IconCheck size={12} />}>Logged</Badge> : <Anchor component="button" size="xs" onClick={() => log(s)}>Log contact</Anchor>)}</Group></div>);
}
export function Thread({ openSettings }) {
  const { view, thread, heard, practice, live, problem } = useStore(chat, s => s), listening = useStore(rx, s => s.listening), all = view === HEARD;
  const mode = useStore(settings, s => s.mode), hz = useStore(settings, s => s.hz), [sure, ask] = useState(false), [logging, log] = useState(null), box = useRef(), stuck = useRef(true);
  // In a chat, text whose sender isn't clear yet shows at the end, so nothing is missed.
  const extra = live && (all || live.call === view || (!live.call && !live.me)) ? live : null;
  const saved = (all ? [...heard, ...practice].sort((a, b) => a.t - b.t) : thread).filter(m => m.id !== live?.id), groups = sessions(extra ? [...saved, extra] : saved);
  useEffect(() => { stuck.current = true; }, [view]);
  useLayoutEffect(() => { if (stuck.current && box.current) box.current.scrollTop = box.current.scrollHeight; });
  const canClear = saved.some(m => !m.call);
  return (
    <section className="thread" aria-labelledby="title">
      <header><div><Title order={2} size="h4" id="title">{all ? 'All messages' : view}</Title><Text size="sm" c="dimmed">{all ? `Following ${mode} at ${hz} Hz. Only the signal you pick is saved.` : `${groups.filter(g => g.messages.some(m => m.call === view)).length || 'No'} saved ${groups.length === 1 ? 'session' : 'sessions'}, all bands and modes`}</Text></div>
        {!all ? saved.length > 0 && <ChatMenu call={view} /> : canClear && <Button variant="subtle" color="gray" size="xs" leftSection={<IconTrash size={16} stroke={1.5} />} onClick={() => ask(true)}>Clear unsorted</Button>}</header>
      <div className="log" ref={box} role="log" aria-live="off" tabIndex={0} aria-label="Messages" onScroll={e => { const b = e.currentTarget; stuck.current = b.scrollHeight - b.scrollTop - b.clientHeight < 80; }}>
        {groups.map(s => <div className="session" key={s.id}><Break s={s} call={!all && s.messages.some(m => m.call === view) ? view : null} log={log} />{s.messages.map(m => <Bubble key={m.id} m={m} live={m === extra} heard={all} />)}</div>)}
        {!groups.length && <Text c="dimmed" ta="center" m="auto" maw={420}>{!all ? 'Nothing from this station is saved yet.' : listening ? 'Nothing decoded yet. Click a station on the waterfall or in the Heard list.' : "Choose your radio's sound input in Settings, or try a practice recording there."}</Text>}
      </div>
      <footer>{problem && <Text size="xs" c="red" mb="xs">{problem}</Text>}<Composer to={all ? null : view} openSettings={openSettings} /></footer>
      <Dialog opened={sure} onClose={() => ask(false)} title="Clear unsorted messages?" centered>
        <Text size="sm">This removes every message that isn't in a chat. Your chats are kept. It can't be undone.</Text>
        <Group justify="flex-end" mt="lg"><Button variant="default" onClick={() => ask(false)}>Keep</Button><Button color="red" onClick={() => { ask(false); clearUnsorted().catch(fail("That couldn't be deleted")); }}>Clear them</Button></Group></Dialog>
      <LogContact session={logging} call={view} close={() => log(null)} openSettings={openSettings} />
    </section>);
}
