import { ActionIcon, Button, Checkbox, Code, Group, Menu, Progress, Slider, Switch, Text, TextInput, Textarea } from '@mantine/core';
import { IconCheck, IconChevronDown, IconChevronUp, IconPencil, IconPlus, IconVariable, IconWaveSine } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { Dialog } from './Dialog.jsx';
import { TxButton } from './TxButton.jsx';
import { STARTERS, TAGS, expand, retail } from './macros.js';
import { chat } from './messages.js';
import { onScale, rx, setSquelch } from './receiver.js';
import { createStore, settings, useStore } from './store.js';
import { compose, ending } from './wording.js';
import { setDrive, setDriveByBand, tune, tx } from './transmit.js';

const editing = createStore({ id: null });
/** Opens the editor for one macro, or for a new one with 'new'. */
export const editMacro = id => editing.set({ id });
const macros = () => settings.get().macros ?? STARTERS;

/** Puts a variable where the cursor is in a field. */
function InsertTag({ into, text, set }) {
  const insert = tag => { const a = into.current, at = a?.selectionStart ?? text.length, end = a?.selectionEnd ?? at; set(text.slice(0, at) + tag + text.slice(end)); setTimeout(() => { a?.focus(); a?.setSelectionRange(at + tag.length, at + tag.length); }, 60); };
  return <Menu position="bottom-start" shadow="md" width={330}><Menu.Target><Button mt="xs" size="xs" variant="default" leftSection={<IconVariable size={16} stroke={1.5} />}>Insert variable</Button></Menu.Target>
    <Menu.Dropdown mah={300} style={{ overflow: 'auto' }}>{Object.entries(TAGS).map(([t, [what]]) => <Menu.Item key={t} onClick={() => insert(`<${t}>`)} rightSection={<Code>{`<${t}>`}</Code>}>{what}</Menu.Item>)}</Menu.Dropdown></Menu>;
}
export function MacroEditor() {
  const id = useStore(editing, s => s.id), [f, set] = useState({ title: '', text: '', now: true }), [bad, setBad] = useState({}), area = useRef(), close = () => editing.set({ id: null }), old = macros().find(m => m.id === id);
  useEffect(() => { if (id) { set(old ?? { title: '', text: '', now: true }); setBad({}); } }, [id]);
  const save = e => {
    e.preventDefault(); const { unknown } = expand(f.text, {}), b = { title: f.title.trim() ? '' : 'Give it a name', text: !f.text.trim() ? 'Enter what it sends' : unknown.length ? `HFchat doesn't have ${unknown.join(', ')}. Pick from Insert variable.` : '' };
    if (b.title || b.text) return setBad(b);
    const m = { id: old?.id ?? crypto.randomUUID(), title: f.title.trim(), text: f.text.trim(), now: f.now }; settings.set({ macros: old ? macros().map(x => (x.id === id ? m : x)) : [...macros(), m] }); close();
  };
  return (
    <Dialog opened={!!id} onClose={close} title={old ? 'Edit macro' : 'New macro'} size="lg"><form onSubmit={save}>
      <TextInput label="Name" description="Shown on the button." value={f.title} error={bad.title} maxLength={20} data-autofocus onChange={e => set({ ...f, title: e.currentTarget.value })} />
      <Textarea ref={area} mt="md" label="What it sends" description="It's sent just as you write it. Use variables to add callsigns." autosize minRows={3} maxRows={8} maxLength={1000} value={f.text} error={bad.text} spellCheck={false} onChange={e => set({ ...f, text: e.currentTarget.value })} />
      <InsertTag into={area} text={f.text} set={text => set({ ...f, text })} />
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
const CALLS = '<CALL> de <MYCALL> k', PLAIN = { k: 'k', btu: 'btu', [CALLS]: CALLS, '': 'Nothing' };
function Tail({ known, to }) {
  const tail = useStore(settings, s => s.tail), own = useStore(settings, s => s.ownTail), busy = useStore(tx, s => s.phase !== 'idle'), [on, edit] = useState(false), says = t => (t ? ending(t, to ? known : { ...known, CALL: 'N0CALL' }) : 'Nothing');
  const list = [['k'], ['btu'], [CALLS, 'With both callsigns'], ...(own in PLAIN ? [] : [[own, 'My own']]), ['']];
  return <Group gap="xs" mt="sm" wrap="nowrap"><Text size="sm" id="tail" style={{ flex: 'none' }}>End messages with</Text><Menu position="top-start" width={340} shadow="md"><Menu.Target><Button size="xs" variant="default" miw={0} disabled={busy} aria-describedby="tail" rightSection={<IconChevronDown size={14} stroke={1.5} />}>{says(tail)}</Button></Menu.Target><Menu.Dropdown>
    {list.map(([t, name]) => <Menu.Item key={t} aria-current={t === tail || undefined} leftSection={t === tail ? <IconCheck size={16} stroke={2} /> : <span style={{ width: 16, display: 'block' }} />} rightSection={name && <Text size="xs" c="dimmed">{name}</Text>} onClick={() => endWith(t)}>{says(t)}</Menu.Item>)}
    <Menu.Divider /><Menu.Item leftSection={<IconPencil size={16} stroke={1.5} />} onClick={() => edit(true)}>Edit my own ending</Menu.Item></Menu.Dropdown></Menu><OwnEnding opened={on} close={() => edit(false)} known={known} to={to} /></Group>;
}
const endWith = tail => settings.set({ tail, macros: ['k', 'btu'].includes(tail) ? retail(macros(), tail) : settings.get().macros });
/** The operator's own ending, with what a message would look like. */
function OwnEnding({ opened, close, known, to }) {
  const [text, set] = useState(''), [bad, setBad] = useState(''), field = useRef(); useEffect(() => { if (opened) { set(settings.get().ownTail); setBad(''); } }, [opened]);
  const who = to ?? 'N0CALL', all = { ...known, CALL: who }, out = compose('Solid copy here, the new antenna works well.', { to: who, mine: known.MYCALL || 'N0CALL', mode: 'PSK31', tail: ending(text, all) }).text, at = out.indexOf('well.') + 5;
  const save = e => { e.preventDefault(); e.stopPropagation(); const { unknown } = expand(text, {}); if (!text.trim() || unknown.length) return setBad(text.trim() ? `HFchat doesn't have ${unknown.join(', ')}. Pick from Insert variable.` : 'Enter an ending, or pick Nothing from the list'); settings.set({ ownTail: text.trim() }); endWith(text.trim()); close(); };
  return <Dialog opened={opened} onClose={close} title="My own ending" size="lg"><form onSubmit={save}>
    <TextInput ref={field} label="End messages with" data-autofocus value={text} error={bad} maxLength={120} spellCheck={false} onChange={e => set(e.currentTarget.value)} /><InsertTag into={field} text={text} set={set} />
    <div className="sample"><Text size="xs" c="dimmed" mb={4}>A message to {who} would go out as</Text><Text size="sm">{out.slice(0, at)}<Text span inherit fw={600}>{out.slice(at)}</Text></Text></div>
    <Text size="xs" c="dimmed" mt="sm">If a message already ends with k, kn, sk or btu, HFchat adds nothing. JTTY marks the end itself.</Text>
    <Group justify="flex-end" mt="lg"><Button variant="default" onClick={close}>Cancel</Button><Button type="submit">Save</Button></Group></form></Dialog>;
}
/** What opens while only listening: nothing in it sends. */
export const ListenTools = () => <div className="tools" data-few id="tools"><Squelch /></div>;
/** What opens under the message box: macros, the sound level with a tone to set it by, and the squelch. */
export function Tools({ use, no, known, to }) {
  const list = useStore(settings, s => s.macros) ?? STARTERS, drive = useStore(settings, s => s.drive), tuning = useStore(tx, s => s.phase !== 'idle' && s.chat === 'tune');
  return (
    <div className="tools" id="tools">
      <section aria-label="Macros"><Group justify="space-between" mb={6}><Text size="sm" fw={600} component="h3">Macros</Text><Text size="xs" c="dimmed" id="how">Click to send, right-click to edit</Text></Group>
        <Group gap={6}>{list.map(m => <TxButton key={m.id} from={`macro ${m.id}`} during size="xs" variant="default" aria-describedby="how" title={m.text} onClick={() => use(m)} onContextMenu={e => { e.preventDefault(); editMacro(m.id); }}>{m.title}</TxButton>)}
          <ActionIcon size={30} variant="subtle" aria-label="New macro" title="New macro" onClick={() => editMacro('new')}><IconPlus size={18} stroke={1.5} /></ActionIcon></Group><Tail known={known} to={to} /></section>
      <section aria-label="Sound level"><Group justify="space-between" mb={6}><Text size="sm" fw={600} component="h3"><DriveTitle /></Text><Text size="xs" c="dimmed" className="num">{drive}%</Text></Group>
        <Group gap="md" wrap="nowrap"><Slider flex={1} value={drive} onChange={setDrive} min={1} max={100} label={v => `${v}%`} thumbLabel="Sound level" />
          <TxButton from="tune" w={90} px="xs" size="xs" variant="default" leftSection={<IconWaveSine size={16} stroke={1.5} />} disabled={no} title="Sends a steady tone, for up to a minute" onClick={tune}>Tune</TxButton></Group>
        <Text size="xs" c="dimmed" mt={6}>{tuning ? 'Raise the level until the ALC meter just moves, then back off a little.' : 'Tune sends a steady tone while you set the level.'}</Text><DriveByBand mt={8} /></section>
      <Squelch />
    </div>);
}
