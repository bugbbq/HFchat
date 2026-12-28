import { ActionIcon, Anchor, Button, Group, Modal, Text, TextInput, Tooltip } from '@mantine/core';
import { IconArrowForwardUp, IconCheck, IconTrash } from '@tabler/icons-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Band } from './App.jsx';
import { LogContact } from './LogContact.jsx';
import { baseCall } from './calls.js';
import { HEARD, chat, clearUnsorted, discard, move, open, removeChat } from './messages.js';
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
      {(heard || !sorted || hail) && <div className="who">{(heard || !sorted) && (m.call && !m.practice ? <Anchor component="button" onClick={() => open(m.call)}>{name}</Anchor> : <b>{name}</b>)}
        {hail && <span className="hail">Calling you</span>}{m.practice && <span>Practice, not saved</span>}</div>}
      <div className="line"><Tooltip label={when(m.t).time} position={m.me ? 'left' : 'right'} openDelay={300}><p>{m.text}</p></Tooltip>
        {!heard && !live && !m.me && !moving && <ActionIcon className="act" variant="subtle" color="gray" aria-label="Move to another chat" title="Not from this station? Move it" onClick={() => setMoving(true)}><IconArrowForwardUp size={17} /></ActionIcon>}</div>
      {(moving || (heard && !sorted && !live && !m.practice)) && <MoveForm m={m} />}
    </div>);
}
function Break({ s, call, log }) {
  const w = when(s.start), contacts = useStore(chat, c => c.contacts), done = call && loggedAs(s, contacts.filter(c => c.call === call));
  return (
    <div className="break" role="separator"><div><b>{w.day}</b> {w.time}</div>
      <Group gap={7} justify="center"><Band band={s.band} /><span>{[s.mode, s.freq && `${mhz(s.freq)} MHz`].filter(Boolean).join(' · ')}</span>
        {call && (done ? <span className="logged"><IconCheck size={14} /> Logged</span> : <Anchor component="button" size="xs" onClick={() => log(s)}>Log contact</Anchor>)}</Group></div>);
}
export function Thread({ openSettings }) {
  const { view, thread, heard, practice, live, problem } = useStore(chat, s => s), listening = useStore(rx, s => s.listening), all = view === HEARD;
  const mode = useStore(settings, s => s.mode), hz = useStore(settings, s => s.hz), [sure, ask] = useState(false), [logging, log] = useState(null), box = useRef(), stuck = useRef(true);
  // In a chat, text whose sender isn't clear yet shows at the end, so nothing is missed.
  const extra = live && (all || live.call === view || (!live.call && !live.me)) ? live : null;
  const saved = (all ? [...heard, ...practice].sort((a, b) => a.t - b.t) : thread).filter(m => m.id !== live?.id), groups = sessions(extra ? [...saved, extra] : saved);
  useEffect(() => { stuck.current = true; }, [view]);
  useLayoutEffect(() => { if (stuck.current && box.current) box.current.scrollTop = box.current.scrollHeight; });
  const canClear = all ? saved.some(m => !m.call) : saved.length > 0;
  return (
    <section className="panel thread" aria-labelledby="title">
      <header><div><h1 id="title">{all ? 'All messages' : view}</h1><Text size="sm" c="dimmed">{all ? `Following ${mode} at ${hz} Hz. Only the signal you pick is saved.` : `${groups.filter(g => g.messages.some(m => m.call === view)).length || 'No'} saved ${groups.length === 1 ? 'session' : 'sessions'}, all bands and modes`}</Text></div>
        {canClear && <Button variant="subtle" color="gray" size="xs" leftSection={<IconTrash size={15} />} onClick={() => ask(true)}>{all ? 'Clear unsorted' : 'Delete chat'}</Button>}</header>
      <div className="log" ref={box} role="log" aria-live="off" tabIndex={0} aria-label="Messages" onScroll={e => { const b = e.currentTarget; stuck.current = b.scrollHeight - b.scrollTop - b.clientHeight < 80; }}>
        {groups.map(s => <div className="session" key={s.id}><Break s={s} call={!all && s.messages.some(m => m.call === view) ? view : null} log={log} />{s.messages.map(m => <Bubble key={m.id} m={m} live={m === extra} heard={all} />)}</div>)}
        {!groups.length && <Text c="dimmed" ta="center" m="auto" maw={420}>{!all ? 'Nothing from this station is saved yet.' : listening ? 'Nothing decoded yet. Click a station on the waterfall or in the Heard list.' : "Choose your radio's sound input in Settings, or try a practice recording there."}</Text>}
      </div>
      <footer>{problem ? <Text size="xs" c="red">{problem}</Text> : "Receive only. This version can't transmit."}</footer>
      <Modal opened={sure} onClose={() => ask(false)} title={all ? 'Clear unsorted messages?' : `Delete the chat with ${view}?`} centered>
        <Text size="sm">{all ? "This removes every message that isn't in a chat. Your chats are kept." : 'This removes every saved message with them, on all bands. Contacts you logged stay in your log.'} It can't be undone.</Text>
        <Group justify="flex-end" mt="lg"><Button variant="default" onClick={() => ask(false)}>Keep</Button><Button color="red" onClick={() => { ask(false); (all ? clearUnsorted() : removeChat(view)).catch(fail("That couldn't be deleted")); }}>{all ? 'Clear them' : 'Delete chat'}</Button></Group></Modal>
      <LogContact session={logging} call={view} close={() => log(null)} openSettings={openSettings} />
    </section>);
}
