import { Alert, Button, Divider, Group, Input, PasswordInput, SegmentedControl, Select, Slider, Stack, Switch, Tabs, Text, TextInput } from '@mantine/core';
import { useEffect, useState } from 'react';
import { Dialog } from './Dialog.jsx';
import { WrlLogbook, forgetLogbooks, loadLogbooks } from './WrlLogbook.jsx';
import { baseCall } from './calls.js';
import { refresh } from './messages.js';
import { fail, good } from './notes.jsx';
import { PRACTICE, listen, rx } from './receiver.js';
import { ask, settings, useStore } from './store.js';
import { sendTest, setDrive, tx } from './transmit.js';
import { SITES, useServices } from './services.js';
import { txProblem } from '../../rig/bands.js';

const HELP = {
  qrz: 'On qrz.com, open your logbook, then its Settings, and copy the API key. QRZ asks for an XML subscription or higher to use it.',
  wrl: 'On worldradioleague.com, open Integrations, then Developer API, and generate a key. It is shown only once.',
};
function Key({ site, saved, changed }) {
  const [v, set] = useState(''), [busy, wait] = useState(false), name = SITES[site];
  const put = async value => { wait(true); try { await ask('setKey', site, value); set(''); if (site === 'wrl') { forgetLogbooks(); if (value) loadLogbooks(); } good(value ? `${name} accepted the key` : `${name} key removed`); } catch (e) { fail("The key wasn't saved")(e); } wait(false); changed(); };
  return <form onSubmit={e => { e.preventDefault(); put(v); }}><Input.Wrapper label={`${name} API key`} labelElement="div" description={HELP[site]}><Group gap="xs" wrap="nowrap" mt={6}><PasswordInput flex={1} aria-label={`${name} API key`} placeholder={saved ? 'A key is saved. Enter a new one to replace it.' : 'Paste the key'} value={v} onChange={e => set(e.currentTarget.value)} autoComplete="off" />
    <Button type="submit" disabled={!v.trim()} loading={busy}>Check and save</Button>{saved && <Button variant="default" onClick={() => put('')}>Remove</Button>}</Group></Input.Wrapper></form>;
}
function Station() {
  const s = useStore(settings, x => x), [call, setCall] = useState(s.call), [grid, setGrid] = useState(s.grid);
  const badCall = call.trim() && !baseCall(call), badGrid = grid.trim() && !/^[A-R]{2}\d{2}([A-X]{2})?$/i.test(grid.trim());
  return <Stack><TextInput label="Your callsign" description="Lets HFchat spot people calling you, and tell your own signal from theirs." placeholder="Such as W4XAB" maxLength={16} spellCheck={false} data-autofocus value={call} error={badCall ? "That doesn't look like a callsign" : null}
      onChange={e => { const v = e.currentTarget.value.toUpperCase(); setCall(v); if (!v.trim() || baseCall(v)) { settings.set({ call: baseCall(v) ?? '' }); refresh(); } }} />
    <TextInput label="Your grid square" description="Optional. Goes with the contacts you log." placeholder="Such as EM73" maxLength={6} value={grid} error={badGrid ? 'Such as EM73 or EM73AB' : null} onChange={e => { const v = e.currentTarget.value.toUpperCase(); setGrid(v); if (!v.trim() || /^[A-R]{2}\d{2}([A-X]{2})?$/.test(v.trim())) settings.set({ grid: v.trim() }); }} />
    <TextInput label="Your name" description="Optional, like the next two. Macros can use them." maxLength={60} value={s.name} onChange={e => settings.set({ name: e.currentTarget.value })} />
    <Group grow><TextInput label="Your town" maxLength={60} value={s.qth} onChange={e => settings.set({ qth: e.currentTarget.value })} /><TextInput label="Your antenna" maxLength={60} value={s.antenna} onChange={e => settings.set({ antenna: e.currentTarget.value })} /></Group>
    <div><Text size="sm" fw={500} mb={4}>Color scheme</Text><SegmentedControl data={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'auto', label: 'Auto' }]} value={s.look} onChange={look => settings.set({ look })} /></div></Stack>;
}
function Radio() {
  const s = useStore(settings, x => x), { inputs, source, note, warn } = useStore(rx, x => x), [host, setHost] = useState(s.host), [port, setPort] = useState(s.port), rig = useStore(rx, x => x.rig);
  const data = [{ group: 'Sound inputs', items: inputs.map(d => ({ value: d.id, label: d.label })) }, { group: 'Practice recordings', items: Object.entries(PRACTICE).map(([value, [, label]]) => ({ value, label: `Practice: ${label}` })) }];
  const okPort = /^\d{1,5}$/.test(port) && port > 0 && port < 65536;
  return <Stack><Select label="Sound from the radio" description="On the FTdx10 this is usually called USB Audio CODEC." placeholder="Choose a sound input" data={data} value={source || null} allowDeselect={false} onChange={v => listen(v)} />
    <Text size="sm" c={warn ? 'red' : 'dimmed'} role="status" mt={-8}>{note}</Text><Divider />
    <form onSubmit={e => { e.preventDefault(); if (host.trim() && okPort) { settings.set({ host: host.trim(), port }); radio.connect(host.trim(), port); } }}><Group align="flex-end" gap="xs" wrap="nowrap"><TextInput flex={2} label="rigctld address" value={host} spellCheck={false} onChange={e => setHost(e.currentTarget.value)} /><TextInput flex={1} label="Port" inputMode="numeric" value={port} onChange={e => setPort(e.currentTarget.value.trim())} /><Button type="submit" variant="default" disabled={!host.trim() || !okPort}>Connect</Button></Group></form>
    <Text size="sm" c="dimmed" mt={-8}>{rig.status === 'connected' ? 'Connected to the radio.' : rig.message} HFchat shares rigctld with your other apps. It moves the radio only when you pick a band.</Text></Stack>;
}
function Transmit() {
  const s = useStore(settings, x => x), { outputs, phase, problem } = useStore(tx, x => x), rig = useStore(rx, x => x.rig), here = outputs.some(d => d.id === s.output);
  const why = !s.call ? 'Set your callsign first, under Station.' : !here ? 'Choose the sound output first.' : txProblem(rig, 1500, 31);
  return <Stack><Switch label="Let HFchat transmit" description="While this is off, nothing in HFchat can put your radio on transmit." checked={s.sendOn} onChange={e => settings.set({ sendOn: e.currentTarget.checked })} />
    <Select label="Sound to the radio" description="On the FTdx10 this is usually called USB Audio CODEC. Don't pick your speakers." placeholder="Choose a sound output" data={outputs.map(d => ({ value: d.id, label: d.label }))} value={here ? s.output : null} allowDeselect={false} onChange={id => settings.set({ output: id, outputLabel: outputs.find(d => d.id === id)?.label ?? '' })} />
    <Select label="Longest transmission" description="HFchat always goes back to receive by then. It won't start a message that would take longer." data={[[60, '1 minute'], [120, '2 minutes'], [180, '3 minutes'], [300, '5 minutes'], [540, '9 minutes']].map(([v, label]) => ({ value: String(v), label }))} value={String(s.limit)} allowDeselect={false} onChange={v => settings.set({ limit: Number(v) })} />
    <div><Text size="sm" fw={500}>Sound level</Text><Text size="xs" c="dimmed" mb="xs">Too much makes your signal wide and disturbs others. Start low, and raise it during the test only until the radio's ALC meter begins to move, then back it off a little.</Text>
      <Slider value={s.drive} onChange={setDrive} min={1} max={100} label={v => `${v}%`} thumbLabel="Sound level" /></div>
    <Group justify="space-between" wrap="nowrap" align="flex-start"><Text size="sm" c="dimmed">{s.sendOn && why ? why : 'The test sends a steady tone for 8 seconds, then your callsign. Use a dummy load and low power the first time.'}</Text><Button style={{ flex: 'none' }} variant="default" disabled={!s.sendOn || !!why || phase !== 'idle'} onClick={sendTest}>Send test</Button></Group>
    {problem && <Alert color="red" py="xs">{problem}</Alert>}</Stack>;
}
function Cloud({ saved, changed }) {
  const station = useStore(settings, s => s.cloudStation), [url, setUrl] = useState(''), [v, set] = useState(''), [busy, wait] = useState(false), [list, setList] = useState(null), [problem, bad] = useState('');
  const load = () => ask('stations').then(l => { setList(l); bad(l.length ? '' : 'This account has no station. Create one in Cloudlog first.'); const now = settings.get().cloudStation; settings.set({ cloudStation: l.find(x => x.id === now?.id) ?? l[0] ?? null }); }, e => bad(e.message));
  useEffect(() => { if (saved) load(); }, [saved]);
  const put = async value => { wait(true); try { await ask('setKey', 'cloudlog', value); set(''); setUrl(''); if (value) await load(); else { settings.set({ cloudStation: null }); setList(null); } good(value ? 'Cloudlog accepted the key' : 'Cloudlog key removed'); } catch (e) { fail("Cloudlog wasn't set up")(e); } wait(false); changed(); };
  const known = list ?? (station ? [station] : []);
  return <form onSubmit={e => { e.preventDefault(); put({ url, key: v }); }}><Input.Wrapper label="Cloudlog or Wavelog" labelElement="div" description="Create a key that can read and write, in Cloudlog's menu under API Keys."><Stack gap="xs" mt={6}>
    <TextInput aria-label="Cloudlog address" placeholder={saved ? 'Saved. Enter an address to replace it.' : 'Address, such as https://log.example.org'} value={url} spellCheck={false} onChange={e => setUrl(e.currentTarget.value)} />
    <Group gap="xs" wrap="nowrap"><PasswordInput flex={1} aria-label="Cloudlog API key" placeholder={saved ? 'A key is saved' : 'Paste the key'} value={v} onChange={e => set(e.currentTarget.value)} autoComplete="off" /><Button type="submit" disabled={!v.trim() || !url.trim()} loading={busy}>Check and save</Button>{saved && <Button variant="default" onClick={() => put('')}>Remove</Button>}</Group>
    {/^http:/i.test(url.trim()) && <Text size="xs" c="dimmed">An address with http sends the key unprotected. That is fine inside your home network, but not over the internet.</Text>}
    {saved && <Select label="Cloudlog station" data={known.map(x => ({ value: x.id, label: x.name }))} value={known.some(x => x.id === station?.id) ? station.id : null} error={problem || null} allowDeselect={false} onChange={id => settings.set({ cloudStation: known.find(x => x.id === id) ?? null })} />}</Stack></Input.Wrapper></form>;
}
function Udp({ site, label, description }) {
  const v = useStore(settings, s => s[site]), put = change => settings.set({ [site]: { ...v, ...change } }), okPort = /^\d{1,5}$/.test(v.port) && v.port > 0 && v.port < 65536;
  return <div><Switch label={label} description={description} checked={v.on} onChange={e => put({ on: e.currentTarget.checked })} />
    {v.on && <Group gap="xs" mt="xs" align="flex-start"><TextInput flex={2} label="Address" description="127.0.0.1 is this computer" value={v.host} spellCheck={false} error={v.host.trim() ? null : 'Enter an address'} onChange={e => put({ host: e.currentTarget.value.trim() })} /><TextInput flex={1} label="Port" description="Same as in that program" inputMode="numeric" value={v.port} error={okPort ? null : 'Enter its port'} onChange={e => put({ port: e.currentTarget.value.trim() })} /></Group>}</div>;
}
function Logging() {
  const book = useStore(settings, s => s.wrlBook), { keys, reload: load } = useServices();
  return <Stack>{['qrz', 'wrl'].map(s => <Key key={s} site={s} saved={keys[s]} changed={load} />)}
    {keys.wrl && <WrlLogbook description="New contacts go here. You can pick another one when you log a contact." value={book} onChange={b => settings.set({ wrlBook: b })} />}
    <Divider /><Cloud saved={keys.cloudlog} changed={load} /><Divider />
    <Udp site="log4om" label="Log4OM" description="In Log4OM, open its connection settings and add an inbound UDP connection of the type ADIF_MESSAGE. Use the same port here." />
    <Udp site="udp" label="ADIF over UDP" description="For any other program that listens for logged contacts as ADIF text." /><Divider /><Text size="sm" c="dimmed">Every contact is saved on this computer first. HFchat goes online only to check a key, list your logbooks and send the contacts you choose. Keys are stored encrypted. Programs reached over UDP don't answer, so check there that the contact arrived.</Text></Stack>;
}
export function Settings({ tab, close }) {
  const [now, set] = useState('station'); useEffect(() => { if (tab) set(tab); }, [tab]);
  return <Dialog opened={!!tab} onClose={close} title="Setup" size="lg" centered><Tabs value={now} onChange={set} keepMounted={false}><Tabs.List mb="md"><Tabs.Tab value="station">Station</Tabs.Tab><Tabs.Tab value="radio">Radio and sound</Tabs.Tab><Tabs.Tab value="transmit">Transmit</Tabs.Tab><Tabs.Tab value="logging">Logging</Tabs.Tab></Tabs.List>
    <Tabs.Panel value="station"><Station /></Tabs.Panel><Tabs.Panel value="radio"><Radio /></Tabs.Panel><Tabs.Panel value="transmit"><Transmit /></Tabs.Panel><Tabs.Panel value="logging"><Logging /></Tabs.Panel></Tabs><Group justify="flex-end" mt="lg"><Button onClick={close}>Done</Button></Group></Dialog>;
}
