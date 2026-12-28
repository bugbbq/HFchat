import { ActionIcon, Autocomplete, Button, Group, Menu, Text, TextInput } from '@mantine/core';
import { IconArrowForwardUp, IconDotsVertical, IconTrash } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { Dialog } from './Dialog.jsx';
import { baseCall } from './calls.js';
import { chat, keep, moveChat, open, removeChat } from './messages.js';
import { fail, good } from './notes.jsx';
import { createStore, useStore } from './store.js';

const asked = createStore({ what: null, call: null });
export const newChat = () => asked.set({ what: 'new', call: null });
/** The "more" button for one chat. */
export const ChatMenu = ({ call, ...rest }) => (
  <Menu position="bottom-end" shadow="md" width={220}>
    <Menu.Target><ActionIcon variant="subtle" color="gray" aria-label={`More for ${call}`} title="More" {...rest}><IconDotsVertical size={18} stroke={1.5} /></ActionIcon></Menu.Target>
    <Menu.Dropdown>
      <Menu.Item leftSection={<IconArrowForwardUp size={16} stroke={1.5} />} onClick={() => asked.set({ what: 'move', call })}>Move to another chat</Menu.Item>
      <Menu.Item color="red" leftSection={<IconTrash size={16} stroke={1.5} />} onClick={() => asked.set({ what: 'delete', call })}>Delete chat</Menu.Item>
    </Menu.Dropdown>
  </Menu>);

/** The questions those choices ask. Shown once, for whichever chat was picked. */
export function ChatDialogs() {
  const { what, call } = useStore(asked, s => s), chats = useStore(chat, s => s.chats), [to, set] = useState(''), [bad, setBad] = useState(''), close = () => asked.set({ what: null });
  useEffect(() => { set(''); setBad(''); }, [what, call]);
  const move = e => {
    e.preventDefault(); const c = baseCall(to);
    if (!c) return setBad('Enter a callsign, such as W4XAB'); if (c === call) return setBad('It is already in that chat');
    close(); moveChat(call, c).then(() => good(`The messages from ${call} are now with ${c}`), fail("The chat couldn't be moved"));
  };
  const start = e => { e.preventDefault(); const c = baseCall(to); if (!c) return setBad('Enter a callsign, such as W4XAB'); close(); keep(c).then(() => open(c), fail("The chat couldn't be added")); };
  return <>
    <Dialog opened={what === 'new'} onClose={close} title="New chat" centered><form onSubmit={start}>
      <TextInput label="Callsign" description="Earlier messages from this station come along. Nothing is sent." placeholder="Such as W4XAB" value={to} error={bad} onChange={e => { set(e.currentTarget.value.toUpperCase()); setBad(''); }} maxLength={16} spellCheck={false} data-autofocus />
      <Group justify="flex-end" mt="lg"><Button variant="default" onClick={close}>Cancel</Button><Button type="submit">Add chat</Button></Group></form></Dialog>
    <Dialog opened={what === 'move'} onClose={close} title={`Move the chat with ${call}`} centered><form onSubmit={move}>
      <Autocomplete label="Move to" description="Pick a chat, or type any callsign." data={chats.map(c => c.call).filter(c => c !== call)} value={to} error={bad} onChange={v => { set(v.toUpperCase()); setBad(''); }} maxLength={16} spellCheck={false} data-autofocus />
      <Text size="sm" c="dimmed" mt="sm">Every message in it joins that chat, in order of time. Contacts you logged stay as they are.</Text>
      <Group justify="flex-end" mt="lg"><Button variant="default" onClick={close}>Cancel</Button><Button type="submit">Move</Button></Group></form></Dialog>
    <Dialog opened={what === 'delete'} onClose={close} title={`Delete the chat with ${call}?`} centered>
      <Text size="sm">This removes every saved message with them, on all bands. Contacts you logged stay in your log. It can't be undone.</Text>
      <Group justify="flex-end" mt="lg"><Button variant="default" onClick={close}>Keep</Button><Button color="red" onClick={() => { close(); removeChat(call).catch(fail("That couldn't be deleted")); }}>Delete chat</Button></Group></Dialog>
  </>;
}
