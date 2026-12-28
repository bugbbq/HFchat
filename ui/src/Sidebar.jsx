import { Badge, Button, Group, ScrollArea, Text, TextInput, Title, UnstyledButton } from '@mantine/core';
import { IconSearch } from '@tabler/icons-react';
import { ChatMenu } from './ChatMenu.jsx';
import { HEARD, chat, open, search } from './messages.js';
import { pick, rx } from './receiver.js';
import { when } from './sessions.js';
import { settings, useStore } from './store.js';

const Row = ({ title, side, text, current, badge, dim, ...rest }) => (
  <UnstyledButton className="row" aria-current={current} data-dim={dim || undefined} {...rest}>
    <Group justify="space-between" gap="xs" wrap="nowrap"><Group gap="xs" wrap="nowrap"><Text size="sm" fw={600} className="name" truncate>{title}</Text>{badge ? <Badge size="sm" circle={badge < 10} aria-label={`${badge} new`}>{badge}</Badge> : null}</Group><Text size="xs" c="dimmed" className="num">{side}</Text></Group>
    <Text size="xs" c="dimmed" truncate>{text}</Text></UnstyledButton>);

function Heard() {
  const signals = useStore(rx, s => s.signals), listening = useStore(rx, s => s.listening), view = useStore(chat, s => s.view), heard = useStore(chat, s => s.heard), live = useStore(chat, s => s.live);
  const mode = useStore(settings, s => s.mode), hz = useStore(settings, s => s.hz), mine = useStore(settings, s => s.call), unsorted = heard.filter(m => !m.call && !m.me && m.id !== live?.id).length;
  const list = [...signals].sort((a, b) => b.on - a.on || a.hz - b.hz);
  return (
    <section className="heard" aria-label="Heard">
      <Group justify="space-between" className="head"><Title order={2} size="sm">Heard</Title>
        <Button size="compact-xs" variant={view === HEARD ? 'light' : 'default'} onClick={() => open(HEARD)}>All messages{unsorted ? ` (${unsorted} unsorted)` : ''}</Button></Group>
      <ScrollArea.Autosize mah="32vh" scrollbars="y" type="auto"><div className="list">
        {list.map(s => <Row key={s.id} dim={!s.on} current={s.mode === mode && Math.abs(s.hz - hz) < 20} title={mine && s.call === mine ? 'You' : s.call ?? 'Unknown station'} side={`${s.mode} · ${s.hz}`} text={s.text.trim().slice(-90) || 'Reading'} onClick={() => pick(s)} />)}
        {!list.length && <Text size="sm" c="dimmed" px="xs">{listening ? 'No signals found yet. Stations on this part of the band appear here.' : 'Not listening.'}</Text>}</div>
      </ScrollArea.Autosize>
    </section>);
}
export function Sidebar() {
  const { chats, hits, words, view } = useStore(chat, s => s), shown = chats.filter(c => !hits || hits.includes(c.call));
  return (
    <nav aria-label="Stations and chats"><Heard />
      <section className="chats" aria-label="Chats">
        <Title order={2} size="sm" className="head">Chats</Title>
        <TextInput mx="md" mb="xs" size="sm" value={words} onChange={e => search(e.currentTarget.value)} leftSection={<IconSearch size={16} stroke={1.5} />} placeholder="Search calls and messages" aria-label="Search calls and messages" />
        <ScrollArea flex={1} scrollbars="y" type="auto"><div className="list">
          {shown.map(c => { const w = when(c.t); return <div className="chat" key={c.call}><Row current={view === c.call} title={c.call} badge={c.unread} side={w.day === 'Today' ? w.time : w.day} text={(c.me ? 'You: ' : '') + c.text.replace(/\s+/g, ' ')} onClick={() => open(c.call)} /><ChatMenu call={c.call} className="more" /></div>; })}
          {!shown.length && <Text size="sm" c="dimmed" px="xs">{words.trim() ? 'No chats match that search.' : 'Chats appear here when Ragchew hears a clear callsign on the signal you picked.'}</Text>}</div>
        </ScrollArea>
      </section></nav>);
}
