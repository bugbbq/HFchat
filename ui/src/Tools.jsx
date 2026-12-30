import { ActionIcon, Button, Checkbox, Code, Group, Menu, Progress, SegmentedControl, Slider, Switch, Text, TextInput, Textarea } from '@mantine/core';
import { IconChevronDown, IconChevronUp, IconPlus, IconVariable, IconWaveSine } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { Dialog } from './Dialog.jsx';
import { TxButton } from './TxButton.jsx';
import { STARTERS, TAGS, expand, retail } from './macros.js';
import { chat } from './messages.js';
import { onScale, rx, setSquelch } from './receiver.js';
import { createStore, settings, useStore } from './store.js';
import { setDrive, setDriveByBand, tune, tx } from './transmit.js';

const editing = createStore({ id: null });
/** Opens the editor for one macro, or for a new one with 'new'. */
export const editMacro = id => editing.set({ id });
const macros = () => settings.get().macros ?? STARTERS;

export function MacroEditor() {
  const id = useStore(editing, s => s.id), [f, set] = useState({ title: '', text: '', now: true }), [bad, setBad] = useState({}), area = useRef(), close = () => editing.set({ id: null }), old = macros().find(m => m.id === id);
  useEffect(() => { if (id) { set(old ?? { title: '', text: '', now: true }); setBad({}); } }, [id]);
  const insert = tag => { const a = area.current, at = a?.selectionStart ?? f.text.length, end = a?.selectionEnd ?? at; set({ ...f, text: f.text.slice(0, at) + tag + f.text.slice(end) }); setTimeout(() => { a?.focus(); a?.setSelectionRange(at + tag.length, at + tag.length); }, 60); };
  const save = e => {
    e.preventDefault(); const { unknown } = expand(f.text, {}), b = { title: f.title.trim() ? '' : 'Give it a name', text: !f.text.trim() ? 'Enter what it sends' : unknown.length ? `HFchat doesn't have ${unknown.join(', ')}. Pick from Insert variable.` : '' };
    if (b.title || b.text) return setBad(b);
    const m = { id: old?.id ?? crypto.randomUUID(), title: f.title.trim(), text: f.text.trim(), now: f.now }; settings.set({ macros: old ? macros().map(x => (x.id === id ? m : x)) : [...macros(), m] }); close();
  };
  return (
    <Dialog opened={!!id} onClose={close} title={old ? 'Edit macro' : 'New macro'} size="lg"><form onSubmit={save}>
      <TextInput label="Name" description="Shown on the button." value={f.title} error={bad.title} maxLength={20} data-autofocus onChange={e => set({ ...f, title: e.currentTarget.value })} />
      <Textarea ref={area} mt="md" label="What it sends" description="It's sent just as you write it. Use variables to add callsigns." autosize minRows={3} maxRows={8} maxLength={1000} value={f.text} error={bad.text} spellCheck={false} onChange={e => set({ ...f, text: e.currentTarget.value })} />
      <Menu position="bottom-start" shadow="md" width={330}><Menu.Target><Button mt="xs" size="xs" variant="default" leftSection={<IconVariable size={16} stroke={1.5} />}>Insert variable</Button></Menu.Target>
        <Menu.Dropdown mah={300} style={{ overflow: 'auto' }}>{Object.entries(TAGS).map(([t, [what]]) => <Menu.Item key={t} onClick={() => insert(`<${t}>`)} rightSection={<Code>{`<${t}>`}</Code>}>{what}</Menu.Item>)}</Menu.Dropdown></Menu>
      <Text size="xs" c="dimmed" mt={6}>The names are the same as in fldigi.</Text>
      <Switch mt="md" label="Send as soon as it's clicked" description="Turn this off to put the text in the message box first, so you can change it." checked={f.now} onChange={e => set({ ...f, now: e.currentTarget.checked })} />
      <Group justify="space-between" mt="lg">{old ? <Button variant="subtle" color="red" onClick={() => { settings.set({ macros: macros().filter(m => m.id !== id) }); close(); }}>Delete macro</Button> : <span />}<Group><Button variant="default" onClick={close}>Cancel</Button><Button type="submit">Save</Button></Group></Group></form></Dialog>);
}
/** Opens and closes the panel under the message box. */
export function ToolsButton({ children }) {
  const on = useStore(settings, s => s.tools), Icon = on ? IconChevronUp : IconChevronDown;
  return <Button size="compact-xs" variant="subtle" color="gray" style={{ flex: 'none' }} aria-expanded={on} aria-controls="tools" rightSection={<Icon size={16} stroke={1.5} />} onClick={() => settings.set({ tools: !on })}>{children}</Button>;
}
/** How good a signal must be before its text shows, with the present signal on the same scale above it. */
function Squelch() {
  const value = useStore(settings, s => s.squelch), jtty = useStore(settings, s => s.mode === 'JTTY'), now = useStore(rx, s => Math.round(onScale(s.steady))), peak = useStore(rx, s => Math.round(onScale(s.peak))), active = useStore(chat, s => s.active), hidden = useStore(rx, s => s.hidden);
  if (jtty) return <section aria-label="Squelch"><Text size="sm" fw={600} component="h3" mb={6}>Squelch</Text><Text size="xs" c="dimmed">JTTY checks each piece of text itself, so it needs no squelch.</Text></section>;
  return <section aria-label="Squelch"><Group justify="space-between" mb={6}><Text size="sm" fw={600} component="h3">Squelch</Text><Text size="xs" c="dimmed" className="num">{value}%</Text></Group>
    <div className="level"><Progress value={now} color={hidden ? 'gray' : 'blue'} size="md" mb={4} transitionDuration={200} aria-label="Quality of the signal now" /><i style={{ left: `${peak}%` }} title={`Highest in the last 15 seconds: ${peak}%`} /></div>
    <Slider value={value} onChange={setSquelch} min={0} max={100} step={5} marks={[{ value: 50 }]} label={v => (v === 50 ? 'Usual setting' : `${v}%`)} thumbLabel="Squelch" />
    <Text size="xs" c="dimmed" mt={6}>{active && hidden ? "There's a signal, but it's below this level." : value < 25 ? 'This low, noise shows up as stray letters.' : `Highest in the last 15 seconds: ${peak}%. Between signals, set the handle just above that.`}</Text></section>;
}
/** "Sound level", or "Sound level on 20m in PSK31" when each has its own. */
export function DriveTitle() { const band = useStore(rx, s => s.rig.band), own = useStore(settings, s => s.driveByBand), mode = useStore(settings, s => s.mode); return own && band ? `Sound level on ${band} in ${mode}` : 'Sound level'; }
export function DriveByBand(props) {
  const s = useStore(settings, x => x), band = useStore(rx, x => x.rig.band);
  return <Checkbox size="xs" label="Save per band and mode" checked={s.driveByBand} onChange={e => setDriveByBand(e.currentTarget.checked)} description={s.driveByBand && band && !s.drives[`${band} ${s.mode}`] ? `Nothing saved for ${band} in ${s.mode} yet, so this is the last level you used.` : undefined} {...props} />;
}
/** How a message ends when it is the other station's turn. Macros that end the old way change along, where the operator can see it. */
function Tail() {
  const tail = useStore(settings, s => s.tail), busy = useStore(tx, s => s.phase !== 'idle');
  return <Group gap="xs" mt="sm"><Text size="sm" id="tail">End messages with</Text><SegmentedControl size="xs" aria-labelledby="tail" disabled={busy} value={tail} onChange={to => settings.set({ tail: to, macros: retail(macros(), to) })} data={[{ value: 'k', label: 'K' }, { value: 'btu', label: 'BTU' }]} /></Group>;
}
/** What opens while only listening: nothing in it sends. */
export const ListenTools = () => <div className="tools" data-few id="tools"><Squelch /></div>;
/** What opens under the message box: macros, the sound level with a tone to set it by, and the squelch. */
export function Tools({ use, no }) {
  const list = useStore(settings, s => s.macros) ?? STARTERS, drive = useStore(settings, s => s.drive), tuning = useStore(tx, s => s.phase !== 'idle' && s.chat === 'tune');
  return (
    <div className="tools" id="tools">
      <section aria-label="Macros"><Group justify="space-between" mb={6}><Text size="sm" fw={600} component="h3">Macros</Text><Text size="xs" c="dimmed" id="how">Click to send, right-click to edit</Text></Group>
        <Group gap={6}>{list.map(m => <TxButton key={m.id} from={`macro ${m.id}`} during size="xs" variant="default" aria-describedby="how" title={m.text} onClick={() => use(m)} onContextMenu={e => { e.preventDefault(); editMacro(m.id); }}>{m.title}</TxButton>)}
          <ActionIcon size={30} variant="subtle" aria-label="New macro" title="New macro" onClick={() => editMacro('new')}><IconPlus size={18} stroke={1.5} /></ActionIcon></Group><Tail /></section>
      <section aria-label="Sound level"><Group justify="space-between" mb={6}><Text size="sm" fw={600} component="h3"><DriveTitle /></Text><Text size="xs" c="dimmed" className="num">{drive}%</Text></Group>
        <Group gap="md" wrap="nowrap"><Slider flex={1} value={drive} onChange={setDrive} min={1} max={100} label={v => `${v}%`} thumbLabel="Sound level" />
          <TxButton from="tune" w={90} px="xs" size="xs" variant="default" leftSection={<IconWaveSine size={16} stroke={1.5} />} disabled={no} title="Sends a steady tone, for up to a minute" onClick={tune}>Tune</TxButton></Group>
        <Text size="xs" c="dimmed" mt={6}>{tuning ? 'Raise the level until the ALC meter just moves, then back off a little.' : 'Tune sends a steady tone while you set the level.'}</Text><DriveByBand mt={8} /></section>
      <Squelch />
    </div>);
}
