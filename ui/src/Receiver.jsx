import { Alert, Anchor, Badge, Button, Group, Progress, Text } from '@mantine/core';
import { IconAlertTriangle, IconTarget } from '@tabler/icons-react';
import { useEffect, useRef } from 'react';
import { BandMenu } from './App.jsx';
import { chat, follow } from './messages.js';
import { ModeSelect } from './ModeSelect.jsx';
import { MODES, callingHz, hasSpot, mhz } from './modes.js';
import { fail } from './notes.jsx';
import { SPAN, goTo, nudge, paint, pick, pickAt, rx, select } from './receiver.js';
import { tx } from './transmit.js';
import { reportHere } from './report.js';
import { settings, useLook, useRetro, useStore } from './store.js';

const pct = hz => `${hz / SPAN * 100}%`;
// Labels that would overlap go on the next line down.
function rows(signals) {
  const ends = [];
  return signals.map(s => { const at = s.hz / SPAN, w = .1; let r = ends.findIndex(e => at - w / 2 > e); if (r < 0) r = ends.length < 4 ? ends.length : ends.indexOf(Math.min(...ends)); ends[r] = at + w / 2; return { ...s, row: r }; });
}
function Labels() {
  const signals = useStore(rx, s => s.signals), mine = useStore(settings, s => s.call), mode = useStore(settings, s => s.mode), hz = useStore(settings, s => s.hz);
  return rows(signals).map(s => (
    <button key={s.id} type="button" className="sig" data-on={s.on} data-tuned={s.mode === mode && Math.abs(s.hz - hz) < 20} style={{ left: `clamp(70px, ${pct(s.hz)}, calc(100% - 70px))`, top: 26 + s.row * 28 }}
      onClick={e => { e.stopPropagation(); pick(s); }} aria-label={`${s.call ?? 'Unknown station'}, ${s.mode}, ${s.hz} hertz${s.on ? '' : ', stopped'}`}>
      <b>{s.call === mine && mine ? 'You' : s.call ?? '?'}</b> {s.mode}</button>));
}
export function Receiver({ openSettings }) {
  const canvas = useRef(), mode = useStore(settings, s => s.mode), hz = useStore(settings, s => s.hz);
  const { note, warn, checking, rig, level, hidden, snr, last } = useStore(rx, s => s), active = useStore(chat, s => s.active), copy = useStore(chat, s => s.copy), rst = reportHere(copy, last), sending = useStore(tx, s => s.phase !== 'idle');
  const dark = useLook() === 'dark', retro = useRetro(); useEffect(() => paint(canvas.current, dark, retro), [dark, retro]);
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
        <div className="snr" title="Signal-to-noise ratio, with the noise taken in 2500 Hz, as in WSJT-X"><Text size="xs" c="dimmed" lh={1.3}>{snr === null && last !== null ? 'Last signal' : 'Signal'}</Text><Text size="sm" fw={600} lh={1.3} c={snr === null ? 'dimmed' : undefined} className="num">{last === null ? 'None yet' : `${last} dB SNR`}</Text></div>
        {rst && <div className="snr" title="HFchat's estimate: how many letters are clear, and how strong the signal is. The tone isn't measured."><Text size="xs" c="dimmed" lh={1.3}>RST</Text><Text size="sm" fw={600} lh={1.3} c={snr === null ? 'dimmed' : undefined} className="num">about {rst}</Text></div>}
        <Text size="sm" c="dimmed" ml="auto" role="status">{warn ? '' : sending ? 'Not listening while you send' : note}</Text>
        {!sending && <Progress value={level * 100} w={96} size="sm" aria-label="Sound from the radio" />}
      </Group>
      {warn && <Alert color="red" icon={<IconAlertTriangle size={18} />} py="xs" radius={0}><Group justify="space-between"><Text size="sm">{note}</Text><Anchor component="button" size="sm" c="inherit" td="underline" onClick={openSettings}>Sound settings</Anchor></Group></Alert>}
      <div className="water" ref={water}><div className="fall" role="slider" tabIndex={0} aria-label="Signal to decode, in hertz" aria-valuemin={100} aria-valuemax={2900} aria-valuenow={hz} onKeyDown={keys}
        onClick={e => { const r = e.currentTarget.getBoundingClientRect(); pickAt((e.clientX - r.left) / r.width * SPAN); }}>
        <canvas ref={canvas} width={1024} height={160} data-held={sending || undefined} />
        {[500, 1000, 1500, 2000, 2500].map(f => <span key={f} className="hz" style={{ left: pct(f) }}>{f}</span>)}
        <div className="cursor" style={{ left: pct(hz - width / 2), width: pct(width) }} />
      </div><Labels /></div>
    </section>);
}
