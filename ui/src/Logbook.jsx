import { ActionIcon, Button, Group, Table, Text } from '@mantine/core';
import { IconCheck, IconDownload, IconTrash } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { Dialog } from './Dialog.jsx';
import { Band } from './App.jsx';
import { exportLog } from './MenuBar.jsx';
import { send } from './LogContact.jsx';
import { WrlLogbook } from './WrlLogbook.jsx';
import { chat, refresh } from './messages.js';
import { fail } from './notes.jsx';
import { SITES, useServices } from './services.js';
import { ask, settings, useStore } from './store.js';

function Sent({ c, site, ready, book }) {
  const [busy, set] = useState(false);
  if (c[site] === 'sent') return <Text size="sm" c="dimmed"><IconCheck size={14} /> Sent</Text>;
  return <Button size="compact-xs" variant="default" disabled={!ready} loading={busy} title={c[site] ?? undefined} onClick={async () => { set(true); await send(c, [site], book).catch(fail("It wasn't sent")); set(false); }}>{c[site] ? 'Try again' : 'Send'}</Button>;
}
export function Logbook({ opened, close, openSettings }) {
  const contacts = useStore(chat, s => s.contacts), { ready: keys } = useServices(opened), [gone, ask4] = useState(null), book = useStore(settings, s => s.wrlBook), sites = Object.keys(SITES).filter(s => keys[s] || contacts.some(c => c[s])), waiting = keys.wrl && contacts.some(c => c.wrl !== 'sent');
  useEffect(() => { if (opened) { refresh(); } }, [opened]);
  return (
    <Dialog opened={opened} onClose={close} title="Contact log" size="auto">
      <Group justify="space-between" mb="sm" miw={680}><Text size="sm" c="dimmed">{!contacts.length ? '' : contacts.length === 1 ? '1 contact' : `${contacts.length} contacts`}{contacts.length > 0 && ', times in UTC'}</Text>
        <Group gap="xs"><Button size="xs" variant="default" onClick={openSettings}>Set up where contacts go</Button><Button size="xs" leftSection={<IconDownload size={16} stroke={1.5} />} disabled={!contacts.length} onClick={exportLog}>Export ADIF</Button></Group></Group>
      {waiting && <WrlLogbook maw={360} mb="md" label="Send to this World Radio League logbook" value={book} onChange={b => settings.set({ wrlBook: b })} />}
      {contacts.length ? <Table highlightOnHover><Table.Thead><Table.Tr>{['Callsign', 'Date and time', 'Band', 'Mode', 'Sent', 'Got', 'Name', ...sites.map(s => SITES[s])].map(h => <Table.Th key={h}>{h}</Table.Th>)}<Table.Td />{null}</Table.Tr></Table.Thead>
        <Table.Tbody>{contacts.map(c => <Table.Tr key={c.id}><Table.Td fw={600}>{c.call}</Table.Td><Table.Td className="num">{new Date(c.t_on).toISOString().slice(0, 16).replace('T', ' ')}</Table.Td><Table.Td><Band band={c.band} /></Table.Td><Table.Td>{c.mode}</Table.Td><Table.Td>{c.rst_sent}</Table.Td><Table.Td>{c.rst_rcvd}</Table.Td><Table.Td>{c.name}</Table.Td>
          {sites.map(s => <Table.Td key={s}><Sent c={c} site={s} ready={keys[s] && (s !== 'wrl' || !!book)} book={book} /></Table.Td>)}
          <Table.Td><ActionIcon variant="subtle" color="gray" aria-label={`Delete the contact with ${c.call}`} onClick={() => ask4(c)}><IconTrash size={16} stroke={1.5} /></ActionIcon></Table.Td></Table.Tr>)}</Table.Tbody></Table>
        : <Text c="dimmed" ta="center" py="xl">No contacts logged yet. Have a conversation, then choose Log contact in the chat to see it here.</Text>}
      <Dialog opened={!!gone} onClose={() => ask4(null)} title={`Delete the contact with ${gone?.call}?`}><Text size="sm">It's removed from HFchat's log only. Copies already sent elsewhere stay there.</Text>
        <Group justify="flex-end" mt="lg"><Button variant="default" onClick={() => ask4(null)}>Keep</Button><Button color="red" onClick={() => { ask('removeContact', gone.id).then(refresh); ask4(null); }}>Delete contact</Button></Group></Dialog>
    </Dialog>);
}
