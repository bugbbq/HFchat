import { ActionIcon, Alert, Anchor, Badge, Button, Group, Popover, Progress, SegmentedControl, Slider, Switch, Text } from '@mantine/core';
import { IconAdjustmentsHorizontal, IconAlertTriangle, IconArrowsHorizontal, IconCheck, IconTarget } from '@tabler/icons-react';
import { useEffect, useRef } from 'react';
import { BandMenu } from './App.jsx';
import { onShow } from './decibels.js';
import { chat, follow } from './messages.js';
import { ModeSelect } from './ModeSelect.jsx';
import { MODES, callingHz, hasSpot, mhz } from './modes.js';
import { fail } from './notes.jsx';
import { goTo, nudge, paint, pick, pickAt, rx, select, setAfc, setSpan } from './receiver.js';
import { tx } from './transmit.js';
import { reportHere } from './report.js';
import { settings, useLook, useRetro, useStore } from './store.js';

const pct = hz => `${hz / settings.get().span * 100}%`;
// Labels that would overlap go on the next line down.
function rows(signals) {
  const ends = [];
  return signals.map(s => { const at = s.hz / settings.get().span, w = .1; let r = ends.findIndex(e => at - w / 2 > e); if (r < 0) r = ends.length < 4 ? ends.length : ends.indexOf(Math.min(...ends)); ends[r] = at + w / 2; return { ...s, row: r }; });
}
function Labels() {
  useStore(settings, s => s.span); const signals = useStore(rx, s => s.signals), mine = useStore(settings, s => s.call), mode = useStore(settings, s => s.mode), hz = useStore(settings, s => s.hz);
  return rows(signals).map(s => (
    <button key={s.id} type="button" className="sig" data-on={s.on} data-tuned={s.mode === mode && Math.abs(s.hz - hz) < 20} style={{ left: `clamp(70px, ${pct(s.hz)}, calc(100% - 70px))`, top: 26 + s.row * 28 }}
      onClick={e => { e.stopPropagation(); pick(s); }} aria-label={`${s.call ?? 'Unknown station'}, ${s.mode}, ${s.hz} hertz${s.on ? '' : ', stopped'}`}>
      <b>{s.call === mine && mine ? 'You' : s.call ?? '?'}</b> {s.mode}</button>));
}
// SWR and ALC while sending. The number's color says whether it is good; a high one has a sign as well. The limits are from, and up.
const INK = { green: 'light-dark(#2b8a3e,#8ce99a)', yellow: 'light-dark(#8f5b00,#ffd43b)', red: 'light-dark(#c92a2a,#ff6b6b)' };
const SWR = [[3, 'red'], [2, 'yellow'], [1, 'green']], ALC = [[.5, 'red'], [.25, 'yellow'], [0, 'green']], SAYS = { green: 'good', yellow: 'high', red: 'too high' };
function Meter({ name, value, text, limits, none }) {
  const color = value === null ? null : limits.find(([from]) => value >= from)[1];
  return <div className="meter" role="group" aria-label={`${name} ${color ? `${text}, ${SAYS[color]}` : none}`}><Text size="xs" c="dimmed" lh={1.3}>{name}</Text>
    {color ? <span className="num" style={{ color: INK[color] }}>{text}{color !== 'green' && <IconAlertTriangle size={15} stroke={2.2} aria-hidden />}</span> : <Text size="sm" c="dimmed" lh={1.3}>{none}</Text>}</div>;
}
function Meters() {
  const m = useStore(rx, s => s.meters), flrig = useStore(settings, s => s.rigBy === 'flrig'); if (!m || (m.swr === null && m.alc === null)) return null;
  return <><Meter name="SWR" value={m.swr} text={m.swr?.toFixed(2)} limits={SWR} none="Not from this radio" /><Meter name="ALC" value={m.alc} text={`${Math.round(m.alc * 100)}%`} limits={ALC} none={flrig ? 'Not from Flrig' : 'Not from this radio'} /></>;
}
/** How much of the band the waterfall shows, and how weak a signal it shows. */
function View() {
  const span = useStore(settings, s => s.span), gain = useStore(settings, s => s.gain);
  return <Popover position="bottom-end" width={310} shadow="md" trapFocus returnFocus><Popover.Target><ActionIcon className="adjust" variant="default" size={28} aria-label="Adjust the waterfall" title="Adjust the waterfall"><IconAdjustmentsHorizontal size={17} stroke={1.5} /></ActionIcon></Popover.Target><Popover.Dropdown>
    <Text size="sm" fw={500} id="span" mb={4}>Width</Text><SegmentedControl fullWidth size="xs" aria-labelledby="span" value={String(span)} onChange={v => setSpan(Number(v))} data={[['3000', '3 kHz'], ['3500', '3.5 kHz'], ['4000', '4 kHz']].map(([value, label]) => ({ value, label }))} />
    {span > 3000 && <Text size="xs" c="dimmed" mt={6}>Your radio's filter must be this wide too, or the right side stays dark.</Text>}
    <Group justify="space-between" mt="md"><Text size="sm" fw={500}>Sensitivity</Text><Switch size="sm" label="Automatic" labelPosition="left" checked={gain === null} onChange={e => settings.set({ gain: e.currentTarget.checked ? null : 0 })} /></Group>
    {gain !== null && <><Slider mt="sm" value={gain} onChange={v => settings.set({ gain: v })} min={-20} max={20} marks={[{ value: 0 }]} label={null} thumbLabel="Sensitivity" /><Group justify="space-between" mt={6}><Text size="xs" c="dimmed">Strong signals only</Text><Text size="xs" c="dimmed">Show weak ones</Text></Group></>}
  </Popover.Dropdown></Popover>;
}
export function Receiver({ openSettings }) {
  const canvas = useRef(), mode = useStore(settings, s => s.mode), hz = useStore(settings, s => s.hz);
  const { note, warn, checking, rig, level, hidden, snr, last } = useStore(rx, s => s), active = useStore(chat, s => s.active), copy = useStore(chat, s => s.copy), rst = reportHere(copy, last), sending = useStore(tx, s => s.phase !== 'idle');
  const span = useStore(settings, s => s.span), afc = useStore(settings, s => s.afc), reach = useStore(settings, s => s.reach), db = useStore(settings, s => s.db), top = last === null ? null : onShow(last, mode);
  const dark = useLook() === 'dark', retro = useRetro(); useEffect(() => paint(canvas.current, dark, retro, span), [dark, retro, span]);
  const width = MODES[mode].width, meet = rig.status === 'connected' && rig.band ? callingHz(mode, rig.band) : null, on = rig.status === 'connected', away = meet && Math.abs(rig.freq - meet) > 500;
  const keys = e => { const d = { ArrowLeft: -1, ArrowRight: 1, PageDown: -10, PageUp: 10 }[e.key] * settings.get().keys; if (d && e.target === e.currentTarget) { e.preventDefault(); nudge(d); } };
  // One notch of a wheel is one step; a touchpad sends many small ones that add up.
  const water = useRef(), rolled = useRef(0), quiet = useRef(sending); quiet.current = sending;
  useEffect(() => {
    const el = water.current, roll = e => {
      const step = settings.get().wheel; if (!step || e.ctrlKey || e.metaKey) return; e.preventDefault(); if (quiet.current) return;
      const by = -(Math.abs(e.deltaX) > Math.abs(e.deltaY) ? -e.deltaX : e.deltaY) * (e.deltaMode ? 33 : 1); if (by * rolled.current < 0) rolled.current = 0; rolled.current += by;
      const n = Math.trunc(rolled.current / 100); if (n) { rolled.current -= n * 100; nudge(n * step); }
    };
    el.addEventListener('wheel', roll, { passive: false }); return () => el.removeEventListener('wheel', roll);
  }, []);
  return (
    <section className="rx" aria-label="Receiver">
      <Group px="md" py="xs" gap="md">
        <Group gap="sm" className="rig" role="status" wrap="nowrap">{on && <BandMenu />}
          <div><Text fw={600} size={on ? 'lg' : 'sm'} lh={1.3} className="num">{on ? `${(rig.freq / 1e6).toFixed(6)} MHz` : 'No radio connection'}</Text>
            <Text size="xs" c="dimmed" lh={1.3}>{!on ? rig.message : [rig.band ? '' : 'Outside the ham bands', rig.mode, /LSB/.test(rig.mode ?? '') ? 'Most digital signals need USB or DATA-U' : ''].filter(Boolean).join(' · ')}</Text></div></Group>
        <Group gap="xs" wrap="nowrap"><Text size="sm" fw={500} aria-hidden>Mode</Text>
          <ModeSelect size="sm" w={170} value={mode} onChange={m => { select(m, hz); follow({ mode: m, hz: settings.get().hz }); }} />
          {meet && away && <Button size="sm" onClick={() => goTo(mode, rig.band).catch(fail("The radio didn't move"))} leftSection={<IconTarget size={18} stroke={1.5} />}>Go to {hasSpot(mode, rig.band) ? mode : 'digital'} spot, {mhz(meet)}</Button>}</Group>
        <Badge variant="light" tt="none" color={sending ? 'red' : active || checking ? 'blue' : 'gray'}>{sending ? 'Sending' : checking ? 'Checking the mode' : active ? (hidden ? 'Below the squelch' : 'Receiving') : 'No signal here'}</Badge>
        {sending ? <Meters /> : <><div className="snr" title={`Signal-to-noise ratio, ${db === 'fldigi' ? 'on the scale fldigi uses' : 'with the noise taken in 2500 Hz, as in WSJT-X'}`}><Text size="xs" c="dimmed" lh={1.3}>{snr === null && last !== null ? 'Last signal' : 'Signal'}</Text><Text size="sm" fw={600} lh={1.3} c={snr === null ? 'dimmed' : undefined} className="num">{last === null ? 'None yet' : `${top} dB SNR`}</Text></div>
        {rst && <div className="snr" title="HFchat's estimate: how many letters are clear, and how strong the signal is. The tone isn't measured."><Text size="xs" c="dimmed" lh={1.3}>RST</Text><Text size="sm" fw={600} lh={1.3} c={snr === null ? 'dimmed' : undefined} className="num">about {rst}</Text></div>}
        <Button size="xs" variant={afc ? 'light' : 'default'} aria-pressed={afc} title={afc ? `Stays on a signal that drifts, and finds one within ${reach} Hz of where you tune` : 'Stays exactly where you tune'} leftSection={afc ? <IconCheck size={16} stroke={2} /> : <IconArrowsHorizontal size={16} stroke={1.5} />} onClick={() => setAfc(!afc)}>AFC</Button></>}
        <Text size="sm" c="dimmed" ml="auto" role="status">{warn ? '' : sending ? 'Not listening while you send' : note}</Text>
        {!sending && <Progress value={level * 100} w={96} size="sm" aria-label="Sound from the radio" />}
      </Group>
      {warn && <Alert color="red" icon={<IconAlertTriangle size={18} />} py="xs" radius={0}><Group justify="space-between"><Text size="sm">{note}</Text><Anchor component="button" size="sm" c="inherit" td="underline" onClick={openSettings}>Sound settings</Anchor></Group></Alert>}
      <div className="water" ref={water}><div className="fall" role="slider" tabIndex={0} aria-label="Signal to decode, in hertz" aria-valuemin={100} aria-valuemax={span - 100} aria-valuenow={hz} onKeyDown={keys}
        onClick={e => { const r = e.currentTarget.getBoundingClientRect(); pickAt((e.clientX - r.left) / r.width * span); }}>
        <canvas ref={canvas} width={1024} height={160} data-held={sending || undefined} />
        {[500, 1000, 1500, 2000, 2500, 3000, 3500].filter(f => f < span).map(f => <span key={f} className="hz" style={{ left: pct(f) }}>{f}</span>)}
        <div className="cursor" style={{ left: pct(hz - width / 2), width: pct(width) }} />
      </div><Labels /><View /></div>
    </section>);
}
