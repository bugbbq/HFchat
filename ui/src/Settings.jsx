import { Alert, Button, Checkbox, Divider, Group, Input, PasswordInput, Radio, Select, Slider, Stack, Switch, Tabs, Text, TextInput } from '@mantine/core';
import { hush, jingle } from './jingle.js';
import { useEffect, useState } from 'react';
import { Dialog } from './Dialog.jsx';
import { RadioSetup } from './RadioSetup.jsx';
import { DriveByBand, DriveTitle } from './Tools.jsx';
import { TxButton } from './TxButton.jsx';
import { WrlLogbook, forgetLogbooks, loadLogbooks } from './WrlLogbook.jsx';
import { baseCall } from './calls.js';
import { refresh, tidy } from './messages.js';
import { NEAR, RECEIVE, SEND } from './rsid.js';
import { EVERY } from './spots.js';
import { fail, good } from './notes.jsx';
import { PRACTICE, listen, rx, setReach } from './receiver.js';
import { LOOKS, ask, settings, useStore } from './store.js';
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
export function CallField() {
  const [call, setCall] = useState(settings.get().call), badCall = call.trim() && !baseCall(call);
  return <TextInput label="Your callsign" description="Lets HFchat spot people calling you, and tell your own signal from theirs." placeholder="Such as W4XAB" maxLength={16} spellCheck={false} data-autofocus value={call} error={badCall ? "That doesn't look like a callsign" : null}
      onChange={e => { const v = e.currentTarget.value.toUpperCase(); setCall(v); if (!v.trim() || baseCall(v)) { settings.set({ call: baseCall(v) ?? '' }); refresh(); } }} />;
}
function Station() {
  const s = useStore(settings, x => x), [grid, setGrid] = useState(s.grid);
  const badGrid = grid.trim() && !/^[A-R]{2}\d{2}([A-X]{2})?$/i.test(grid.trim());
  return <Stack><CallField />
    <TextInput label="Your grid square" description="Optional. Goes with the contacts you log." placeholder="Such as EM73" maxLength={6} value={grid} error={badGrid ? 'Such as EM73 or EM73AB' : null} onChange={e => { const v = e.currentTarget.value.toUpperCase(); setGrid(v); if (!v.trim() || /^[A-R]{2}\d{2}([A-X]{2})?$/.test(v.trim())) settings.set({ grid: v.trim() }); }} />
    <TextInput label="Your name" description="Optional, like the next two. Macros can use them." maxLength={60} value={s.name} onChange={e => settings.set({ name: e.currentTarget.value })} />
    <Group grow><TextInput label="Your town" maxLength={60} value={s.qth} onChange={e => settings.set({ qth: e.currentTarget.value })} /><TextInput label="Your antenna" maxLength={60} value={s.antenna} onChange={e => settings.set({ antenna: e.currentTarget.value })} /></Group>
  </Stack>;
}
const AGES = [[1, '1 day'], [7, '1 week'], [30, '1 month'], [365, '1 year']], age = days => AGES.find(([d]) => d === days)?.[1] ?? `${days} days`;
/** Deleting old messages by itself: off at first, and it asks before the first ones go. */
function Tidy() {
  const days = useStore(settings, s => s.tidy), [pick, setPick] = useState(days || 30), [want, ask4] = useState(null);
  const choose = async d => { setPick(d); try { const n = await ask('expiring', d); if (n && (!days || d < days)) ask4({ days: d, n }); else settings.set({ tidy: d }); } catch (e) { fail("That couldn't be checked")(e); } };
  const go = () => { settings.set({ tidy: want.days }); ask4(null); tidy().catch(fail("The old messages couldn't be deleted")); };
  return <div><Checkbox label="Delete old messages" description="The contact log is always kept, and so are chats you marked as favorites, though not their old messages." checked={days > 0} onChange={e => (e.currentTarget.checked ? choose(pick) : settings.set({ tidy: 0 }))} />
    <Select mt="xs" ml={32} maw={200} size="sm" aria-label="Delete messages older than" disabled={!days} data={AGES.map(([d, label]) => ({ value: String(d), label: `After ${label}` }))} value={String(days || pick)} allowDeselect={false} onChange={v => choose(Number(v))} />
    <Dialog opened={!!want} onClose={() => ask4(null)} title="Delete old messages?"><Text size="sm">{want?.n === 1 ? '1 message is' : `${want?.n.toLocaleString()} messages are`} older than {age(want?.days)}. HFchat deletes {want?.n === 1 ? 'it' : 'them'} now, and later ones as they get that old. It can't be undone. Contacts you logged stay in your log.</Text>
      <Group justify="flex-end" mt="lg"><Button variant="default" onClick={() => ask4(null)}>Keep everything</Button><Button color="red" onClick={go}>Delete old messages</Button></Group></Dialog></div>;
}
function General() {
  const s = useStore(settings, x => x);
  return <Stack>
    <Select label="Color scheme" data={Object.entries(LOOKS).map(([value, label]) => ({ value, label }))} value={s.look} allowDeselect={false} onChange={look => settings.set({ look })} />
    <Checkbox className="pixels" label="8-bit mode" checked={s.retro} onChange={e => { settings.set({ retro: e.currentTarget.checked }); e.currentTarget.checked ? jingle({ ...s, sending: tx.get().phase !== 'idle' }) : hush(); }} />
    <Checkbox label="Show callsigns and sign-offs in messages" description="Such as “W4XAB de K7XDE” and the k or sk at the end. They are always sent, whether you see them here or not." checked={s.signs} onChange={e => settings.set({ signs: e.currentTarget.checked })} />
    <Checkbox label="Fill in missing and unclear letters" description="When only one word fits the letters that were clear. The letters filled in stay faded and dotted. Callsigns, numbers and names are left alone." checked={s.fill} onChange={e => settings.set({ fill: e.currentTarget.checked })} />
    <Tidy /><Divider />
    <Switch label="Tell me about new versions" description="When HFchat starts, it asks GitHub for the latest version number. Nothing about you is sent." checked={s.updates} onChange={e => settings.set({ updates: e.currentTarget.checked })} />
    <Switch label="Show band conditions" description="When you open the list of bands, HFchat gets them from hamqsl.com, at most once an hour. Nothing about you is sent." checked={s.conditions} onChange={e => settings.set({ conditions: e.currentTarget.checked })} />
    <div><Switch label="Show spots" description="Stations other people have heard, from PSK Reporter. They show while you are listening, and your chats say who is on the air. PSK Reporter answers about three modes every five minutes, so HFchat asks about the busy ones most often. Nothing about you is sent." checked={s.spots} onChange={e => settings.set({ spots: e.currentTarget.checked })} />
      {s.spots && <Group mt="xs" ml={50} gap="sm"><Text size="sm" id="spots-every">Refresh them</Text><Select size="sm" w={200} aria-labelledby="spots-every" data={EVERY.map(([v, label]) => ({ value: String(v), label }))} value={String(s.spotsEvery)} allowDeselect={false} onChange={v => settings.set({ spotsEvery: Number(v) })} /></Group>}</div></Stack>;
}
export function SoundSource() {
  const { inputs, source, note, warn } = useStore(rx, x => x);
  const data = [{ group: 'Sound inputs', items: inputs.map(d => ({ value: d.id, label: d.label })) }, { group: 'Practice recordings', items: Object.entries(PRACTICE).map(([value, [, label]]) => ({ value, label: `Practice: ${label}` })) }];
  return <><Select label="Sound from the radio" description="On the FTdx10 this is usually called USB Audio CODEC." placeholder="Choose a sound input" data={data} value={source || null} allowDeselect={false} onChange={v => listen(v)} />
    <Text size="sm" c={warn ? 'red' : 'dimmed'} role="status" mt={-8}>{note}</Text></>;
}
const RadioTab = () => <Stack><SoundSource /><Divider /><RadioSetup /></Stack>;
function Transmit() {
  const s = useStore(settings, x => x), { outputs, problem } = useStore(tx, x => x), rig = useStore(rx, x => x.rig), here = outputs.some(d => d.id === s.output);
  const why = !s.call ? 'Set your callsign first, under Station.' : !here ? 'Choose the sound output first.' : txProblem(rig, 1500, 31);
  return <Stack><Switch label="Let HFchat transmit" description="While this is off, nothing in HFchat can put your radio on transmit." checked={s.sendOn} onChange={e => settings.set({ sendOn: e.currentTarget.checked })} />
    <Select label="Sound to the radio" description="On the FTdx10 this is usually called USB Audio CODEC. Don't pick your speakers." placeholder="Choose a sound output" data={outputs.map(d => ({ value: d.id, label: d.label }))} value={here ? s.output : null} allowDeselect={false} onChange={id => settings.set({ output: id, outputLabel: outputs.find(d => d.id === id)?.label ?? '' })} />
    <Select label="Longest transmission" description="HFchat always goes back to receive by then. It won't start a message that would take longer." data={[[60, '1 minute'], [120, '2 minutes'], [180, '3 minutes'], [300, '5 minutes'], [540, '9 minutes']].map(([v, label]) => ({ value: String(v), label }))} value={String(s.limit)} allowDeselect={false} onChange={v => settings.set({ limit: Number(v) })} />
    <div><Text size="sm" fw={500}><DriveTitle /></Text><Text size="xs" c="dimmed" mb="xs">Too much makes your signal wide and disturbs others. Start low, and raise it during the test only until the radio's ALC meter begins to move, then back it off a little.</Text>
      <Slider value={s.drive} onChange={setDrive} min={1} max={100} label={v => `${v}%`} thumbLabel="Sound level" /><DriveByBand mt="sm" /></div>
    <Group justify="space-between" wrap="nowrap" align="flex-start"><Text size="sm" c="dimmed">{s.sendOn && why ? why : 'The test sends a steady tone for 8 seconds, then your callsign. Use a dummy load and low power the first time.'}</Text><TxButton from="test" style={{ flex: 'none' }} variant="default" disabled={!s.sendOn || !!why} onClick={sendTest}>Send test</TxButton></Group>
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
    <Udp site="udp" label="ADIF over UDP" description="For any other program that listens for logged contacts as ADIF text." /><Divider /><Text size="sm" c="dimmed">Every contact is saved on this computer first. HFchat goes online for your log only to check a key, list your logbooks and send the contacts you choose. Keys are stored encrypted. Programs reached over UDP don't answer, so check there that the contact arrived.</Text></Stack>;
}
const pairs = list => list.map(([value, label]) => ({ value: String(value), label })), STEPS = [1, 2, 5, 10, 25, 50].map(n => [n, `${n} Hz`]);
function Signals() {
  const s = useStore(settings, x => x);
  return <Stack><div><Text fw={600} component="h3" m={0}>RSID</Text><Text size="sm" c="dimmed">A short burst of tones that tells the other station's program which mode a message is in.</Text></div>
    <Select label="When a station sends one" description={`HFchat never switches while you are in a chat, writing or sending. Close means within ${NEAR} Hz.`} data={pairs(RECEIVE)} value={s.rxid} allowDeselect={false} onChange={rxid => settings.set({ rxid })} />
    <Select label="Send one before my messages" description="Takes about 2 seconds, or 4 in a few modes. PSK31, RTTY, JTTY and FSQ go out without one, as is usual." data={pairs(SEND)} value={s.txid} allowDeselect={false} onChange={txid => settings.set({ txid })} />
    <Divider /><div><Text fw={600} component="h3" m={0}>Tuning on the waterfall</Text><Text size="sm" c="dimmed">Scroll up or press the right arrow to go higher. Page Up and Page Down go ten times as far as the arrows.</Text></div>
    <Group grow align="flex-start"><Select label="Mouse wheel" data={pairs([[0, 'Off'], ...STEPS])} value={String(s.wheel)} allowDeselect={false} onChange={v => settings.set({ wheel: Number(v) })} /><Select label="Arrow keys" data={pairs(STEPS)} value={String(s.keys)} allowDeselect={false} onChange={v => settings.set({ keys: Number(v) })} /></Group>
    <Select label="Follow signals (AFC)" description="Keeps you on a signal that drifts, or that you didn't hit exactly. Further finds more, but may take you to a neighbor on a busy band. It never moves while you send." data={pairs([[0, 'Off'], ...[25, 50, 100, 200].map(n => [n, `Up to ${n} Hz to either side`])])} value={String(s.reach)} allowDeselect={false} onChange={v => setReach(Number(v))} />
    <Divider /><Radio.Group label="Signal report" description="The dB and the RST that HFchat shows and puts in macros." value={s.db} onChange={db => settings.set({ db })}><Stack gap="sm" mt="sm"><Radio value="fldigi" label="Like fldigi" description="Close to what fldigi shows for the same signal. In PSK31 that is about 20 dB higher, as fldigi takes the noise only next to the signal." /><Radio value="2500" label="In 2500 Hz, like WSJT-X" description="The same scale in every mode, so you can compare them." /></Stack></Radio.Group></Stack>;
}
export function Settings({ tab, close }) {
  const [now, set] = useState('station'); useEffect(() => { if (tab) set(tab); }, [tab]);
  return <Dialog opened={!!tab} onClose={close} title="Setup" size="lg"><Tabs value={now} onChange={set} keepMounted={false} styles={{ tab: { paddingInline: 10 } }}><Tabs.List mb="md"><Tabs.Tab value="station">Station</Tabs.Tab><Tabs.Tab value="radio">Radio and sound</Tabs.Tab><Tabs.Tab value="signals">Signals</Tabs.Tab><Tabs.Tab value="transmit">Transmit</Tabs.Tab><Tabs.Tab value="logging">Logging</Tabs.Tab><Tabs.Tab value="general">Look and chats</Tabs.Tab></Tabs.List>
    <Tabs.Panel value="station"><Station /></Tabs.Panel><Tabs.Panel value="radio"><RadioTab /></Tabs.Panel><Tabs.Panel value="signals"><Signals /></Tabs.Panel><Tabs.Panel value="transmit"><Transmit /></Tabs.Panel><Tabs.Panel value="logging"><Logging /></Tabs.Panel><Tabs.Panel value="general"><General /></Tabs.Panel></Tabs><Group justify="flex-end" mt="lg"><Button onClick={close}>Done</Button></Group></Dialog>;
}
