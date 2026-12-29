import { Menu, Menubar, Text } from '@mantine/core';
import { useEffect, useRef } from 'react';
import { newChat } from './ChatMenu.jsx';
import { IconCheck } from '@tabler/icons-react';
import { editMacro } from './Tools.jsx';
import { ALL, HEARD, open } from './messages.js';
import { fail, good } from './notes.jsx';
import { checkUpdates } from './updates.jsx';
import { LOOKS, ask, settings, useStore } from './store.js';

const Key = ({ children }) => <Text size="xs" c="dimmed">{children}</Text>;
export const exportLog = () => ask('exportLog').then(n => n && good(`Exported ${n} ${n === 1 ? 'contact' : 'contacts'}`), fail("The log couldn't be exported"));
export function MenuBar({ show }) {
  const s = useStore(settings, x => x), field = useRef(null), mod = /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl+';
  // The Edit menu acts on the box that was in use before the menu took the focus.
  useEffect(() => { const see = e => { if (e.target.matches('input, textarea')) field.current = e.target; }; document.addEventListener('focusin', see); return () => document.removeEventListener('focusin', see); }, []);
  const edit = what => setTimeout(() => { if (field.current?.isConnected) field.current.focus(); ask('edit', what); }, 60), zoom = z => settings.set({ zoom: Math.round(Math.max(.7, Math.min(2, z)) * 10) / 10 });
  useEffect(() => { ask('zoom', s.zoom); }, [s.zoom]);
  useEffect(() => {
    const press = e => { if (!(e.ctrlKey || e.metaKey) || e.altKey) return; const z = settings.get().zoom, go = { '=': () => zoom(z + .1), '+': () => zoom(z + .1), '-': () => zoom(z - .1), 0: () => zoom(1), n: newChat, l: () => show('log'), ',': () => show('station') }[e.key]; if (go) { e.preventDefault(); go(); } };
    window.addEventListener('keydown', press); return () => window.removeEventListener('keydown', press);
  }, []);
  const M = ({ label, children, width = 240 }) => <Menubar.Menu width={width} shadow="md"><Menubar.Target>{label}</Menubar.Target><Menubar.Dropdown>{children}</Menubar.Dropdown></Menubar.Menu>;
  return (
    <Menubar aria-label="Main menu" className="menubar">
      {M({ label: 'File', children: <><Menu.Item onClick={newChat} rightSection={<Key>{mod}N</Key>}>New chat</Menu.Item><Menu.Divider /><Menu.Item onClick={() => show('log')} rightSection={<Key>{mod}L</Key>}>Contact log</Menu.Item><Menu.Item onClick={exportLog}>Export log as ADIF</Menu.Item><Menu.Divider /><Menu.Item onClick={() => ask('quit')}>Exit</Menu.Item></> })}
      {M({ label: 'Edit', children: <>{[['undo', 'Undo', 'Z'], ['redo', 'Redo', 'Y'], null, ['cut', 'Cut', 'X'], ['copy', 'Copy', 'C'], ['paste', 'Paste', 'V'], ['selectAll', 'Select all', 'A']].map((x, i) => (x ? <Menu.Item key={x[0]} onClick={() => edit(x[0])} rightSection={<Key>{mod}{x[2]}</Key>}>{x[1]}</Menu.Item> : <Menu.Divider key={i} />))}</> })}
      {M({ label: 'View', children: <><Menu.Item onClick={() => open(HEARD)}>Listening</Menu.Item><Menu.Item onClick={() => open(ALL)}>History of everything heard</Menu.Item><Menu.Divider />
        <Menu.Item onClick={() => settings.set({ tools: !s.tools })}>{s.tools ? 'Hide' : 'Show'} macros and controls</Menu.Item>
        <Menu.Sub><Menu.Sub.Target><Menu.Sub.Item>Color scheme</Menu.Sub.Item></Menu.Sub.Target><Menu.Sub.Dropdown><Menu.RadioGroup value={s.look} onChange={look => settings.set({ look })}>
          {Object.entries(LOOKS).map(([look, name]) => <Menu.RadioItem key={look} value={look} checkIcon={<IconCheck size={16} stroke={2} />}>{name}</Menu.RadioItem>)}</Menu.RadioGroup></Menu.Sub.Dropdown></Menu.Sub><Menu.Divider />
        <Menu.Item closeMenuOnClick={false} onClick={() => zoom(s.zoom + .1)} rightSection={<Key>{mod}+</Key>}>Larger</Menu.Item><Menu.Item closeMenuOnClick={false} onClick={() => zoom(s.zoom - .1)} rightSection={<Key>{mod}-</Key>}>Smaller</Menu.Item><Menu.Item onClick={() => zoom(1)} rightSection={<Key>{mod}0</Key>}>Normal size ({Math.round(s.zoom * 100)}%)</Menu.Item><Menu.Divider /><Menu.Item onClick={() => ask('fullScreen')}>Full screen</Menu.Item></> })}
      {M({ label: 'Setup', children: <><Menu.Item onClick={() => show('station')} rightSection={<Key>{mod},</Key>}>Station</Menu.Item><Menu.Item onClick={() => show('radio')}>Radio and sound</Menu.Item><Menu.Item onClick={() => show('transmit')}>Transmit</Menu.Item><Menu.Item onClick={() => show('logging')}>Logging</Menu.Item><Menu.Item onClick={() => show('general')}>Look and chats</Menu.Item><Menu.Divider /><Menu.Item onClick={() => { settings.set({ tools: true }); editMacro('new'); }}>New macro</Menu.Item></> })}
      {M({ label: 'Help', children: <><Menu.Item onClick={() => show('welcome')}>Getting started</Menu.Item><Menu.Item onClick={() => checkUpdates(true)}>Check for a new version</Menu.Item><Menu.Divider /><Menu.Item onClick={() => show('about')}>About HFchat</Menu.Item></> })}
    </Menubar>);
}
