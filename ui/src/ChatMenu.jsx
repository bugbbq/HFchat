import { ActionIcon, Autocomplete, Button, SimpleGrid, Group, Menu, Text, TextInput } from '@mantine/core';
import { IconArrowForwardUp, IconDotsVertical, IconExternalLink, IconMoodSmile, IconStar, IconStarFilled, IconStarOff, IconTrash } from '@tabler/icons-react';
import { useEffect, useId, useState } from 'react';
import { Dialog } from './Dialog.jsx';
import { baseCall } from './calls.js';
import { chat, keep, mark, moveChat, open, removeChat } from './messages.js';
import { fail, good } from './notes.jsx';
import { ask, createStore, useStore } from './store.js';

const asked = createStore({ what: null, call: null });
export const newChat = () => asked.set({ what: 'new', call: null });
const favor = (call, fav) => mark(call, { fav: !fav }).catch(fail("That couldn't be saved"));
const lookUp = call => ask('qrz', baseCall(call) ?? call).catch(fail("The QRZ page couldn't be opened"));
/** Opens a station's page on QRZ in the browser. */
export const QrzButton = ({ call }) => <Button size="compact-xs" variant="light" aria-label={`Look up ${call} on QRZ`} title={`Look up ${call} on QRZ`} rightSection={<IconExternalLink size={13} stroke={1.75} />} onClick={() => lookUp(call)}>QRZ</Button>;
const Choices = ({ call, fav }) => (
  <Menu.Dropdown>
    <Menu.Item leftSection={<IconExternalLink size={16} stroke={1.5} />} onClick={() => lookUp(call)}>Look up on QRZ</Menu.Item><Menu.Divider />
    <Menu.Item leftSection={<IconMoodSmile size={16} stroke={1.5} />} onClick={() => asked.set({ what: 'emoji', call })}>Choose an emoji</Menu.Item>
    <Menu.Item leftSection={fav ? <IconStarOff size={16} stroke={1.5} /> : <IconStar size={16} stroke={1.5} />} onClick={() => favor(call, fav)}>{fav ? 'Remove from favorites' : 'Add to favorites'}</Menu.Item><Menu.Divider />
    <Menu.Item leftSection={<IconArrowForwardUp size={16} stroke={1.5} />} onClick={() => asked.set({ what: 'move', call })}>Move to another chat</Menu.Item>
    <Menu.Item color="red" leftSection={<IconTrash size={16} stroke={1.5} />} onClick={() => asked.set({ what: 'delete', call })}>Delete chat</Menu.Item>
  </Menu.Dropdown>);
// One of these menus is open at a time. Mantine keeps a right click on a chat from every other menu, so those are told with a click beside them.
const shown = createStore({ id: null });
const useOne = () => { const id = useId(), opened = useStore(shown, s => s.id === id); return { opened, onChange: on => (on ? (document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })), shown.set({ id })) : shown.get().id === id && shown.set({ id: null })) }; };
/** The "more" button for one chat. */
export const ChatMenu = ({ call, fav, ...rest }) => (
  <Menu {...useOne()} position="bottom-end" shadow="md" width={220}>
    <Menu.Target><ActionIcon variant="subtle" color="gray" aria-label={`More for ${call}`} title="More" {...rest}><IconDotsVertical size={18} stroke={1.5} /></ActionIcon></Menu.Target><Choices call={call} fav={fav} /></Menu>);
/** The same menu, where the mouse is, on a right click anywhere in its child. */
export const ChatContext = ({ call, fav, children }) => { const one = useOne(); return call ? <Menu {...one} shadow="md" width={220}><Menu.ContextMenu>{children}</Menu.ContextMenu><Choices call={call} fav={fav} /></Menu> : children; };
/** A star that is always there on a favorite, and appears under the mouse on the others. */
export const Star = ({ call, fav }) => {
  const what = fav ? 'Remove from favorites' : 'Add to favorites', Icon = fav ? IconStarFilled : IconStar;
  return <ActionIcon className="star" size={20} variant="transparent" data-fav={fav ? true : undefined} aria-label={`${what}: ${call}`} title={what} onClick={() => favor(call, fav)}><Icon className={fav ? 'fav' : undefined} size={fav ? 14 : 16} stroke={1.5} /></ActionIcon>;
};

const EMOJI = [['📻', 'Radio'], ['📡', 'Antenna'], ['🎙️', 'Microphone'], ['⚡', 'Lightning'], ['🔋', 'Battery'], ['🛰️', 'Satellite'], ['🗼', 'Tower'], ['🌍', 'Globe'], ['⭐', 'Star'], ['❤️', 'Heart'], ['🔥', 'Fire'], ['🏆', 'Trophy'], ['👋', 'Wave'], ['😀', 'Smile'], ['😎', 'Cool'], ['🤠', 'Cowboy'], ['🧙', 'Wizard'], ['🎅', 'Santa'], ['🐶', 'Dog'], ['🐱', 'Cat'], ['🐻', 'Bear'], ['🦊', 'Fox'], ['🐢', 'Turtle'], ['🦅', 'Eagle'], ['🐟', 'Fish'], ['🐝', 'Bee'], ['🌲', 'Tree'], ['🌻', 'Sunflower'], ['🏔️', 'Mountain'], ['🏖️', 'Beach'], ['⛺', 'Tent'], ['🏠', 'House'], ['🚚', 'Truck'], ['🏍️', 'Motorcycle'], ['✈️', 'Airplane'], ['⛵', 'Sailboat'], ['🚂', 'Train'], ['🎣', 'Fishing'], ['🎸', 'Guitar'], ['⚽', 'Football'], ['♟️', 'Chess'], ['🍺', 'Beer'], ['☕', 'Coffee'], ['🍕', 'Pizza'], ['🌮', 'Taco'], ['🧀', 'Cheese'], ['🛠️', 'Tools'], ['💻', 'Computer']];
/** The first emoji in some text, whole, or null. */
const emojiIn = text => [...new Intl.Segmenter().segment(text)].map(s => s.segment).find(s => /\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|\u20e3/u.test(s)) ?? null;
function EmojiPicker({ call, close }) {
  const now = useStore(chat, s => s.chats.find(c => c.call === call)?.emoji), [bad, setBad] = useState(''), pick = emoji => { close(); mark(call, { emoji }).catch(fail("That couldn't be saved")); };
  return <><SimpleGrid cols={8} spacing={4}>{EMOJI.map(([e, name]) => <ActionIcon key={e} size={44} variant={e === now ? 'light' : 'subtle'} color={e === now ? 'blue' : 'gray'} aria-label={name} title={name} aria-pressed={e === now} onClick={() => pick(e)}><span className="pick" aria-hidden>{e}</span></ActionIcon>)}</SimpleGrid>
    <TextInput mt="md" label="Or any other" description="On Windows, press the Windows key and the period key to pick one." value="" error={bad} onChange={e => { const x = emojiIn(e.currentTarget.value); x ? pick(x) : setBad("That isn't an emoji"); }} />
    <Group justify="space-between" mt="lg">{now ? <Button variant="subtle" color="red" onClick={() => pick(null)}>Remove emoji</Button> : <span />}<Button variant="default" onClick={close}>Cancel</Button></Group></>;
}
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
    <Dialog opened={what === 'emoji'} onClose={close} title={`Emoji for ${call}`}><EmojiPicker call={call} close={close} /></Dialog>
    <Dialog opened={what === 'new'} onClose={close} title="New chat"><form onSubmit={start}>
      <TextInput label="Callsign" description="Earlier messages from this station come along. Nothing is sent." placeholder="Such as W4XAB" value={to} error={bad} onChange={e => { set(e.currentTarget.value.toUpperCase()); setBad(''); }} maxLength={16} spellCheck={false} data-autofocus />
      <Group justify="flex-end" mt="lg"><Button variant="default" onClick={close}>Cancel</Button><Button type="submit">Add chat</Button></Group></form></Dialog>
    <Dialog opened={what === 'move'} onClose={close} title={`Move the chat with ${call}`}><form onSubmit={move}>
      <Autocomplete label="Move to" description="Pick a chat, or type any callsign." data={chats.map(c => c.call).filter(c => c !== call)} value={to} error={bad} onChange={v => { set(v.toUpperCase()); setBad(''); }} maxLength={16} spellCheck={false} data-autofocus />
      <Text size="sm" c="dimmed" mt="sm">Every message in it joins that chat, in order of time. Contacts you logged stay as they are.</Text>
      <Group justify="flex-end" mt="lg"><Button variant="default" onClick={close}>Cancel</Button><Button type="submit">Move</Button></Group></form></Dialog>
    <Dialog opened={what === 'delete'} onClose={close} title={`Delete the chat with ${call}?`}>
      <Text size="sm">This removes every saved message with them, on all bands. Contacts you logged stay in your log. It can't be undone.</Text>
      <Group justify="flex-end" mt="lg"><Button variant="default" onClick={close}>Keep</Button><Button color="red" onClick={() => { close(); removeChat(call).catch(fail("That couldn't be deleted")); }}>Delete chat</Button></Group></Dialog>
  </>;
}
