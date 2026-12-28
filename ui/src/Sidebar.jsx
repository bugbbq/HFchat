import { Badge, Button, Group, ScrollArea, Text, TextInput, UnstyledButton } from '@mantine/core';
import { IconSearch } from '@tabler/icons-react';
import { HEARD, chat, open, search } from './messages.js';
import { pick, rx } from './receiver.js';
import { when } from './sessions.js';
import { settings, useStore } from './store.js';

const Row = ({ title, side, text, current, badge, dim, ...rest }) => (
  <UnstyledButton className="row" aria-current={current} data-dim={dim || undefined} {...rest}>
    <Group justify="space-between" gap={6} wrap="nowrap"><b>{title}{badge ? <Badge size="sm" radius="sm" ml={8} aria-label={`${badge} new`}>{badge}</Badge> : null}</b><span className="side">{side}</span></Group>
    <Text size="sm" c="dimmed" truncate>{text}</Text></UnstyledButton>);

function Heard() {
  const signals = useStore(rx, s => s.signals), listening = useStore(rx, s => s.listening), view = useStore(chat, s => s.view), heard = useStore(chat, s => s.heard), live = useStore(chat, s => s.live);
  const mode = useStore(settings, s => s.mode), hz = useStore(settings, s => s.hz), mine = useStore(settings, s => s.call), unsorted = heard.filter(m => !m.call && !m.me && m.id !== live?.id).length;
  const list = [...signals].sort((a, b) => b.on - a.on || a.hz - b.hz);
  return (
    <section className="panel heard" aria-label="Heard">
      <Group justify="space-between" px="sm" py={8}><h2>Heard</h2>
        <Button size="compact-xs" variant={view === HEARD ? 'light' : 'default'} onClick={() => open(HEARD)}>All messages{unsorted ? ` (${unsorted} unsorted)` : ''}</Button></Group>
      <ScrollArea.Autosize mah="34vh" scrollbars="y" type="auto">
        {list.map(s => <Row key={s.id} dim={!s.on} current={s.mode === mode && Math.abs(s.hz - hz) < 20} title={mine && s.call === mine ? 'You' : s.call ?? 'Unknown station'} side={`${s.mode} · ${s.hz}`} text={s.text.trim().slice(-90) || 'Reading'} onClick={() => pick(s)} />)}
        {!list.length && <Text size="sm" c="dimmed" px="sm" pb="sm">{listening ? 'No signals found yet. Stations on this part of the band appear here.' : 'Not listening.'}</Text>}
      </ScrollArea.Autosize>
    </section>);
}
export function Sidebar() {
  const { chats, hits, words, view } = useStore(chat, s => s), shown = chats.filter(c => !hits || hits.includes(c.call));
  return (
    <nav aria-label="Stations and chats"><Heard />
      <section className="panel chats" aria-label="Chats">
        <TextInput m="sm" size="sm" value={words} onChange={e => search(e.currentTarget.value)} leftSection={<IconSearch size={15} />} placeholder="Search calls and messages" aria-label="Search calls and messages" />
        <ScrollArea flex={1} scrollbars="y" type="auto">
          {shown.map(c => { const w = when(c.t); return <Row key={c.call} current={view === c.call} title={c.call} badge={c.unread} side={w.day === 'Today' ? w.time : w.day} text={(c.me ? 'You: ' : '') + c.text.replace(/\s+/g, ' ')} onClick={() => open(c.call)} />; })}
          {!shown.length && <Text size="sm" c="dimmed" px="sm">{words.trim() ? 'No chats match that search.' : 'Chats appear here when Ragchew hears a clear callsign on the signal you picked.'}</Text>}
        </ScrollArea>
      </section></nav>);
}
