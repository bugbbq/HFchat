import { ActionIcon, Badge, Button, Group, ScrollArea, Text, TextInput, Title, UnstyledButton } from '@mantine/core';
import { IconEar, IconPlus, IconSearch } from '@tabler/icons-react';
import { TxButton } from './TxButton.jsx';
import { ChatContext, ChatMenu, Star, newChat } from './ChatMenu.jsx';
import { readable } from './calls.js';
import { said } from './framing.js';
import { ALL, HEARD, chat, open, search } from './messages.js';
import { rx } from './receiver.js';
import { listenIn, openChat, respond } from './respond.js';
import { when } from './sessions.js';
import { hearing, spots } from './spots.js';
import { AIR, age, modeLabel } from './spotting.js';
import { settings, useStore } from './store.js';

const GROUPS = [['with', 'In your chat'], ['you', 'Calling you'], ['cq', 'Calling CQ'], ['talk', 'In conversation'], ['unknown', 'Not identified yet']];
const ago = t => { const s = Math.round((Date.now() - t) / 1000); return s < 60 ? 'Just ended' : `Ended ${Math.floor(s / 60)} min ago`; };
/** One station, or two in conversation, found on the band: who, where, and what the operator can do about it. */
function Station({ s, tuned, practice }) {
  const open = useStore(chat, c => c.view === s.call);
  const emoji = useStore(chat, c => c.chats.find(x => x.call === s.call)?.emoji);
  const who = s.kind === 'me' ? 'You' : s.call ?? 'Unknown station';
  return (
    <li className="station" data-kind={s.kind} data-tuned={tuned || undefined}>
      <Group justify="space-between" gap="xs" wrap="nowrap"><Text size="sm" fw={600} truncate>{emoji && `${emoji} `}{s.kind === 'talk' && s.other ? <>{who} <Text span inherit fw={400} c="dimmed">with</Text> {s.other}</> : who}</Text><Text size="xs" c="dimmed" className="num">{s.on ? `${s.mode} · ${s.hz}` : ago(s.last)}</Text></Group>
      <Group gap={6} mt={6} wrap="nowrap">
        {(s.kind === 'you' || s.kind === 'with') && !open && <Button size="compact-xs" aria-label={`Open chat with ${s.call}`} disabled={practice} onClick={() => openChat(s)}>Open chat</Button>}
        {s.kind === 'cq' && <TxButton from={`respond ${s.call}`} size="compact-xs" aria-label={`Respond to ${s.call}`} disabled={practice} title={practice ? 'Not with a practice recording' : `Calls ${s.call} and opens a chat`} onClick={() => respond(s)}>Respond</TxButton>}
        {s.kind !== 'with' && <Button size="compact-xs" variant="default" aria-label={`${tuned ? 'Listening' : 'Listen in'}, ${who} at ${s.hz} hertz`} aria-pressed={tuned} onClick={() => listenIn(s)}>{tuned ? 'Listening' : 'Listen in'}</Button>}</Group>
    </li>);
}
function Heard() {
  const signals = useStore(rx, s => s.signals), listening = useStore(rx, s => s.listening), practice = useStore(rx, s => s.source.startsWith('practice:')), view = useStore(chat, s => s.view), mode = useStore(settings, s => s.mode), hz = useStore(settings, s => s.hz);
  const away = view !== HEARD && view !== ALL;
  const groups = GROUPS.map(([kind, title]) => ({ title, list: signals.filter(s => (s.kind === 'me' ? 'talk' : s.kind) === kind) })).filter(g => g.list.length);
  return (
    <section className="heard" aria-label="On the band">
      <Group justify="space-between" className="head"><Title order={2} size="sm">On the band</Title></Group>
      {away && <div className="back"><Button fullWidth variant="light" leftSection={<IconEar size={18} stroke={1.5} />} onClick={() => open(HEARD)}>Back to listening</Button></div>}
      <ScrollArea.Autosize mah="max(110px, calc(50vh - 180px))" scrollbars="y" type="auto"><div className="list">
        {groups.map(g => <div key={g.title}><Text size="xs" fw={600} c="dimmed" component="h3" className="group">{g.title}</Text><ul>{g.list.map(s => <Station key={s.id} s={s} practice={practice} tuned={view === HEARD && s.mode === mode && Math.abs(s.hz - hz) < 20} />)}</ul></div>)}
        {!groups.length && <Text size="sm" c="dimmed" px="xs">{listening ? 'No stations found yet. They appear here as soon as one is heard.' : 'Not listening.'}</Text>}</div>
      </ScrollArea.Autosize>
    </section>);
}
/** Says that a station with a chat is on the air: heard here now, or spotted by others in the last ten minutes. */
function OnTheAir({ call }) {
  const show = useStore(settings, s => s.spots), signals = useStore(rx, s => s.signals), band = useStore(rx, s => s.rig.band), list = useStore(spots, s => s.list), now = useStore(spots, s => s.now); if (!show) return null;
  const here = hearing(signals, call), s = list.find(x => x.base === call && now - x.t < AIR); if (!here && !s) return null;
  const old = here ? 'now' : age(s.t, now); return <Text size="xs" fw={600} className="air" id={`air-${call}`} truncate>On the air · {here ? [band, here.mode].filter(Boolean).join(' ') : `${s.band} ${modeLabel(s)}`}, {old === 'now' ? old : `${old} ago`}</Text>;
}
export function Sidebar() {
  const { chats, hits, words, view } = useStore(chat, s => s), shown = chats.filter(c => !hits || hits.includes(c.call)), signs = useStore(settings, s => s.signs);
  return (
    <nav aria-label="Stations and chats"><Heard />
      <section className="chats" aria-label="Chats">
        <Group justify="space-between" className="head"><Title order={2} size="sm">Chats</Title><ActionIcon size="sm" variant="subtle" aria-label="New chat" title="New chat" onClick={newChat}><IconPlus size={18} stroke={1.5} /></ActionIcon></Group>
        {(chats.length > 0 || words) && <TextInput mx="md" mb="xs" size="sm" value={words} onChange={e => search(e.currentTarget.value)} leftSection={<IconSearch size={16} stroke={1.5} />} placeholder="Search chats" aria-label="Search calls and messages" />}
        <ScrollArea flex={1} scrollbars="y" type="auto"><div className="list">
          {shown.map(c => { const w = c.t && when(c.t), on = view === c.call; return <ChatContext key={c.call} call={c.call} fav={c.fav}><div className="chat" data-on={on || undefined}>
            <UnstyledButton className="over" aria-current={on} aria-labelledby={`chat-${c.call} text-${c.call} air-${c.call}`} onClick={() => open(c.call)} />
            <div className="row">
              <Group justify="space-between" gap="xs" wrap="nowrap"><Group gap={6} wrap="nowrap"><Text size="sm" fw={600} c="bright" className="name" id={`chat-${c.call}`} truncate>{c.emoji && <span className="emoji">{c.emoji}</span>}{c.call}</Text><Star call={c.call} fav={c.fav} />{c.unread ? <Badge size="sm" circle={c.unread < 10} aria-label={`${c.unread} new`}>{c.unread}</Badge> : null}</Group><Text size="xs" c="dimmed" className="num">{w ? (w.day === 'Today' ? w.time : w.day) : ''}</Text></Group>
              <Text size="xs" c="dimmed" id={`text-${c.call}`} truncate>{c.text ? (c.me ? 'You: ' : '') + readable((signs ? c.text : said(c.text)).replace(/\s+/g, ' ')) : 'No messages yet'}</Text><OnTheAir call={c.call} /></div><ChatMenu call={c.call} fav={c.fav} className="more" /></div></ChatContext>; })}
          {!shown.length && <Text size="sm" c="dimmed" px="xs">{words.trim() ? 'No chats match that search.' : 'Respond to a station above, or add one with +. Only stations you choose appear here.'}</Text>}</div>
        </ScrollArea>
      </section></nav>);
}
