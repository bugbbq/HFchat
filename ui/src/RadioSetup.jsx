import { Alert, Autocomplete, Button, Group, NumberInput, SegmentedControl, Select, Stack, Text, TextInput } from '@mantine/core';
import { IconRefresh } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { connectRadio, rx } from './receiver.js';
import { ask, settings, useStore } from './store.js';

function State() { const rig = useStore(rx, s => s.rig); return <Text size="sm" role="status" c={rig.status === 'connected' ? undefined : 'dimmed'}>{rig.status === 'connected' ? `Connected. The radio is on ${(rig.freq / 1e6).toFixed(6)} MHz, ${rig.mode}.` : rig.message}</Text>; }
/** A serial port, picked from those on this computer or typed. */
function Port({ ports, find, ...rest }) {
  const label = Object.fromEntries(ports.map(p => [p.port, p.label]));
  return <Group gap="xs" align="flex-end" wrap="nowrap"><Autocomplete flex={1} data={ports.map(p => p.port)} filter={({ options }) => options} spellCheck={false} maxLength={80} {...rest}
    renderOption={({ option }) => <div><Text size="sm">{option.value}</Text>{label[option.value] && <Text size="xs" c="dimmed">{label[option.value]}</Text>}</div>} />
    <Button variant="default" px="sm" onClick={find} aria-label="Look for ports again" title="Look for ports again"><IconRefresh size={18} stroke={1.5} /></Button></Group>;
}
/** HFchat's own connection: which radio, how it is plugged in, and how it is put on transmit. */
function Own() {
  const [r, set] = useState(settings.get().radio), [list, setList] = useState(null), [ports, setPorts] = useState([]), [caps, setCaps] = useState(null), [problem, bad] = useState(''), put = change => set(x => ({ ...x, ...change }));
  const find = () => ask('ports').then(setPorts, () => setPorts([]));
  useEffect(() => { find(); ask('radios').then(setList, e => { setList([]); bad(e.message); }); if (r.model) ask('caps', r.model).then(setCaps, () => {}); }, []);
  const pick = async id => { const model = Number(id), name = list.find(x => x.id === model)?.name ?? ''; bad(''); put({ model, name }); try { const c = await ask('caps', model); setCaps(c); put({ link: c.link, civ: '', baud: c.link === 'serial' && !c.bauds.includes(r.baud) ? c.baud : c.link === 'serial' && model !== r.model ? c.baud : r.baud }); } catch (e) { bad(e.message); } };
  const serial = r.link === 'serial', known = list?.some(x => x.id === r.model) ? list : [...(r.model ? [{ id: r.model, name: r.name, status: '' }] : []), ...(list ?? [])];
  const why = !r.model ? 'Choose your radio.' : serial && !r.device.trim() ? "Choose the radio's serial port." : r.ptt !== 'RIG' && !serial && !r.pttDevice.trim() ? 'Choose the port that puts the radio on transmit.' : r.link === 'usb' || r.link === 'other' ? 'HFchat can\'t set up this kind of connection. Use "Another program" instead.' : '';
  return <form onSubmit={e => { e.preventDefault(); if (why) return; settings.set({ radio: { ...r, device: r.device.trim(), pttDevice: r.pttDevice.trim(), civ: r.civ.trim() } }); connectRadio(); }}><Stack gap="sm">
    <Select label="Your radio" placeholder={list ? 'Type to search' : 'Loading the list'} searchable nothingFoundMessage="No radio by that name" limit={60} data={known.map(x => ({ value: String(x.id), label: x.status && x.status !== 'Stable' ? `${x.name} (${x.status.toLowerCase()})` : x.name }))} value={r.model ? String(r.model) : null} allowDeselect={false} onChange={pick} />
    {serial && <Group align="flex-start" gap="sm" wrap="nowrap"><div style={{ flex: 2 }}><Port label="Serial port" description="With two to choose from, take the one named Enhanced." placeholder="Such as COM5" ports={ports} find={find} value={r.device} onChange={device => put({ device })} /></div>
      <Select flex={1} label="Speed" description="Same as the radio's CAT rate." data={(caps?.bauds ?? [r.baud]).map(b => ({ value: String(b), label: `${b}` }))} value={String(r.baud)} allowDeselect={false} onChange={b => put({ baud: Number(b) })} /></Group>}
    {r.link === 'network' && <TextInput label="Address" description="Leave empty for the usual one on this computer." placeholder="Such as 192.168.1.20:4532" value={r.device} spellCheck={false} onChange={e => put({ device: e.currentTarget.value })} />}
    <Group align="flex-start" gap="sm" grow><Select label="Puts the radio on transmit" data={[{ value: 'RIG', label: 'A CAT command (most radios)' }, { value: 'RTS', label: 'The RTS line' }, { value: 'DTR', label: 'The DTR line' }]} value={r.ptt} allowDeselect={false} onChange={ptt => put({ ptt })} />
      {caps?.icom && <TextInput label="CI-V address" placeholder="Usual" value={r.civ} maxLength={2} spellCheck={false} onChange={e => put({ civ: e.currentTarget.value.toUpperCase() })} />}
      <NumberInput label="Port for other programs" min={1024} max={65535} hideControls value={r.port} onChange={v => put({ port: Number(v) || 4532 })} /></Group>
    {r.ptt !== 'RIG' && <Port label={`Port with the ${r.ptt} line`} placeholder={serial ? 'Same as above' : 'Such as COM6'} ports={ports} find={find} value={r.pttDevice} onChange={pttDevice => put({ pttDevice })} />}
    {problem && <Alert color="red" py="xs">{problem}</Alert>}
    <Group justify="space-between" wrap="nowrap"><div style={{ minWidth: 0 }}>{why ? <Text size="sm" c="dimmed">{why}</Text> : <State />}</div><Button type="submit" disabled={!!why} style={{ flex: 'none' }}>Connect</Button></Group>
    <Text size="xs" c="dimmed">Other programs on this computer can share the radio while HFchat is open: in them, choose Hamlib NET rigctl at 127.0.0.1:{r.port}.</Text></Stack></form>;
}
function Shared() {
  const s = useStore(settings, x => x), [host, setHost] = useState(s.host), [port, setPort] = useState(s.port), ok = /^\d{1,5}$/.test(port) && port > 0 && port < 65536 && host.trim();
  return <form onSubmit={e => { e.preventDefault(); if (ok) { settings.set({ host: host.trim(), port }); connectRadio(); } }}><Stack gap="sm"><Group align="flex-end" gap="xs" wrap="nowrap"><TextInput flex={2} label="rigctld address" value={host} spellCheck={false} onChange={e => setHost(e.currentTarget.value)} /><TextInput flex={1} label="Port" inputMode="numeric" value={port} onChange={e => setPort(e.currentTarget.value.trim())} /><Button type="submit" variant="default" disabled={!ok}>Connect</Button></Group>
    <State /><Text size="xs" c="dimmed">For when you start rigctld yourself, or another program does.</Text></Stack></form>;
}
function Flrig() {
  const s = useStore(settings, x => x), [host, setHost] = useState(s.flrig.host), [port, setPort] = useState(s.flrig.port), ok = /^\d{1,5}$/.test(port) && port > 0 && port < 65536 && /^[\w.-]+$/.test(host.trim());
  return <form onSubmit={e => { e.preventDefault(); if (ok) { settings.set({ flrig: { host: host.trim(), port } }); connectRadio(); } }}><Stack gap="sm"><Group align="flex-end" gap="xs" wrap="nowrap"><TextInput flex={2} label="Flrig address" value={host} spellCheck={false} onChange={e => setHost(e.currentTarget.value)} /><TextInput flex={1} label="Port" inputMode="numeric" value={port} onChange={e => setPort(e.currentTarget.value.trim())} /><Button type="submit" variant="default" disabled={!ok}>Connect</Button></Group>
    <State /><Text size="xs" c="dimmed">Start Flrig first, and set up your radio and its PTT there. 127.0.0.1 is this computer, and 12345 is Flrig's usual port.</Text></Stack></form>;
}
export function RadioSetup() {
  const by = useStore(settings, s => s.rigBy);
  return <Stack gap="sm"><div><Text size="sm" fw={500} mb={4} id="by">Who connects to the radio?</Text><SegmentedControl fullWidth aria-labelledby="by" data={[{ value: 'hfchat', label: 'HFchat' }, { value: 'flrig', label: 'Flrig' }, { value: 'other', label: 'Another program' }]} value={by} onChange={rigBy => { settings.set({ rigBy }); connectRadio(); }} /></div>{by === 'hfchat' ? <Own /> : by === 'flrig' ? <Flrig /> : <Shared />}</Stack>;
}
