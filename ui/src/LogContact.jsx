import { Alert, Anchor, Button, Checkbox, Group, Select, SimpleGrid, TextInput, Textarea } from '@mantine/core';
import { useEffect, useState } from 'react';
import { Dialog } from './Dialog.jsx';
import { baseCall } from './calls.js';
import { refresh } from './messages.js';
import { WrlLogbook } from './WrlLogbook.jsx';
import { ModeSelect } from './ModeSelect.jsx';
import { BANDS } from './modes.js';
import { fail, good } from './notes.jsx';
import { report } from './report.js';
import { LOCAL, SITES, target, useServices } from './services.js';
import { details } from './sessions.js';
import { ask, settings, useStore } from './store.js';

const stamp = t => new Date(t).toISOString().slice(0, 16).replace('T', ' ');
const read = s => (/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(s.trim()) ? Date.parse(`${s.trim().replace(' ', 'T')}:00Z`) : NaN);
/** Sends a saved contact and says how it went. */
export async function send(c, sites, book) {
  for (const s of sites) { const r = await ask('upload', c.id, s, target(s, book)); r === 'sent' ? good(LOCAL.includes(s) ? `${c.call} was passed on to ${s === 'udp' ? 'your other program' : SITES[s]}` : s === 'wrl' && book ? `${c.call} is in ${book.name} on World Radio League` : `${c.call} is in your ${SITES[s]} log`) : fail(s === 'udp' ? "The contact wasn't passed on" : `${SITES[s]} doesn't have this contact yet`)({ message: `${r} It's safe in your HFchat log, where you can try again.` }); }
  refresh();
}
export function LogContact({ session, call, close, openSettings }) {
  const mine = useStore(settings, s => s.call), grid = useStore(settings, s => s.grid), [f, set] = useState(null), { ready: keys } = useServices(!!session), [to, setTo] = useState({}), [errors, setErrors] = useState({}), [busy, setBusy] = useState(false), saved = useStore(settings, s => s.wrlBook), [other, setBook] = useState(null), book = other ?? saved, on = s => !!keys[s] && to[s] !== false, toWrl = on('wrl');
  useEffect(() => {
    if (!session) return;
    const said = details(session.messages), guess = said.rst_sent ? '' : report(session.messages.filter(m => m.call === call)) ?? '';
    set({ call, guess, on: stamp(session.start), off: stamp(session.end), band: session.band ?? '', freq: session.freq ? (session.freq / 1e6).toFixed(6) : '', mode: session.mode, qth: '', notes: '', ...said, rst_sent: said.rst_sent || guess });
    setErrors({}); setBusy(false); setBook(null); setTo({});
  }, [session]);
  const field = (k, label, more) => ({ label, value: f[k] ?? '', error: errors[k], onChange: e => { const v = e?.currentTarget ? e.currentTarget.value : e; set({ ...f, [k]: v ?? '' }); setErrors({ ...errors, [k]: undefined }); }, ...more });
  async function save(e) {
    e.preventDefault();
    // Times are shown to the minute; an untouched one keeps its seconds.
    const from = f.on === stamp(session.start) ? session.start : read(f.on), off = f.off === stamp(session.end) ? session.end : read(f.off), mhz = Number(f.freq), bad = {};
    if (!baseCall(f.call)) bad.call = 'Enter a callsign';
    if (!Number.isFinite(from)) bad.on = 'Such as 2026-12-28 01:49'; if (!Number.isFinite(off)) bad.off = 'Such as 2026-12-28 01:49'; else if (off < from) bad.off = 'This is before the start';
    if (!f.band) bad.band = 'Choose the band'; if (f.freq && !(mhz > 1 && mhz < 500)) bad.freq = 'In MHz, such as 7.0715';
    if (f.grid && !/^[A-R]{2}\d{2}([A-X]{2})?$/i.test(f.grid)) bad.grid = 'Such as EM73';
    if (toWrl && !book) bad.book = 'Choose a logbook, or untick World Radio League';
    setErrors(bad); if (Object.keys(bad).length) return;
    setBusy(true);
    try {
      const c = await ask('log', { call: f.call.trim().toUpperCase(), t_on: from, t_off: off, freq: f.freq ? Math.round(mhz * 1e6) : null, band: f.band, mode: f.mode, rst_sent: f.rst_sent, rst_rcvd: f.rst_rcvd, name: f.name, qth: f.qth, grid: f.grid.toUpperCase(), notes: f.notes, my_call: mine, my_grid: grid });
      good(`Contact with ${c.call} saved in your log`); close(); refresh(); await send(c, Object.keys(SITES).filter(on), book);
    } catch (e) { fail("The contact wasn't logged")(e); setBusy(false); }
  }
  return (
    <Dialog opened={!!session} onClose={close} title="Log contact" size="lg">{f && <form onSubmit={save}>
      {!mine && <Alert color="yellow" mb="md">Set your callsign first, so the log knows who made the contact. <Anchor component="button" type="button" size="sm" onClick={() => { close(); openSettings('station'); }}>Open setup</Anchor></Alert>}
      <SimpleGrid cols={3} spacing="md"><TextInput {...field('call', 'Callsign')} /><TextInput {...field('on', 'Start, UTC')} /><TextInput {...field('off', 'End, UTC')} />
        <Select {...field('band', 'Band', { data: BANDS, allowDeselect: false })} /><TextInput {...field('freq', 'Frequency, MHz')} /><ModeSelect {...field('mode', 'Mode')} />
        <TextInput {...field('rst_sent', 'Report you sent', { placeholder: '599 or -08', maxLength: 10, inputWrapperOrder: ['label', 'input', 'description', 'error'], description: f.guess && f.rst_sent === f.guess ? "HFchat's estimate. Change it if you sent another." : undefined })} /><TextInput {...field('rst_rcvd', 'Report you got', { placeholder: '599 or -08', maxLength: 10 })} /><TextInput {...field('grid', 'Their grid square', { maxLength: 6 })} /></SimpleGrid>
      <SimpleGrid cols={2} spacing="md" mt="md"><TextInput {...field('name', 'Their name', { maxLength: 100 })} /><TextInput {...field('qth', 'Their town', { maxLength: 100 })} /></SimpleGrid>
      <Textarea {...field('notes', 'Notes', { mt: 'md', autosize: true, minRows: 2, maxLength: 2000 })} />
      <Group mt="md" gap="lg">{Object.entries(SITES).filter(([s]) => keys[s]).map(([s, name]) => <Checkbox key={s} label={`Send to ${name}`} checked={on(s)} onChange={e => setTo({ ...to, [s]: e.currentTarget.checked })} />)}
        {!Object.values(keys).some(Boolean) && <Anchor component="button" type="button" size="sm" onClick={() => { close(); openSettings('logging'); }}>Send contacts to an online log or another program</Anchor>}</Group>
      {toWrl && <WrlLogbook mt="md" value={book} error={errors.book} onChange={b => { setBook(b); setErrors({ ...errors, book: undefined }); }} />}
      <Group justify="flex-end" mt="lg"><Button variant="default" onClick={close}>Cancel</Button><Button type="submit" disabled={!mine} loading={busy}>Save contact</Button></Group></form>}</Dialog>);
}
