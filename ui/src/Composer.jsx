import { ActionIcon, Alert, Anchor, Button, Group, Progress, Text, Textarea } from '@mantine/core';
import { IconAlertTriangle, IconBroadcast, IconPlayerStopFilled, IconSend } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { mhz } from './modes.js';
import { pick, rx } from './receiver.js';
import { settings, useStore } from './store.js';
import { blocked, clock, cq, frame, measure, send, stop, tx } from './transmit.js';

const drafts = new Map();                                    // unsent text, for each chat

/** Shown over everything for as long as the radio is, or may be, on transmit. */
export function OnAir() {
  const { phase, seconds, since, to, stuck } = useStore(tx, s => s), [now, tick] = useState(0);
  useEffect(() => { if (phase !== 'on') return; const t = setInterval(() => tick(Date.now()), 200); tick(Date.now()); return () => clearInterval(t); }, [phase]);
  if (phase === 'idle') return null;
  const gone = phase === 'on' ? Math.max(0, Math.min(seconds, (now - since) / 1000)) : 0;
  return (
    <div className="onair" role="alert"><Group gap="md" wrap="nowrap"><IconBroadcast size={28} stroke={1.5} />
      <div style={{ flex: 1 }}><Text fw={600}>{stuck ? "Can't put the radio back on receive. Turn it off transmit by hand." : phase === 'starting' ? 'Getting ready to send' : phase === 'stopping' ? 'Going back to receive' : `On the air${to ? `, sending to ${to}` : ''}`}</Text>
        {phase === 'on' && <Group gap="sm" wrap="nowrap"><Progress flex={1} color="white" bg="rgba(255,255,255,.3)" value={gone / seconds * 100} transitionDuration={200} aria-label="Sent so far" /><Text size="sm" className="num">{clock(gone)} of {clock(seconds)}</Text></Group>}</div>
      <Button size="lg" variant="white" color="red" leftSection={<IconPlayerStopFilled size={20} />} onClick={stop} disabled={phase === 'stopping'}>Stop</Button></Group></div>);
}
export function Composer({ to, openSettings }) {
  const s = useStore(settings, x => x), r = useStore(rx, x => x), t = useStore(tx, x => x), key = to ?? '', [text, setText] = useState(drafts.get(key) ?? ''), [time, setTime] = useState(0);
  const write = v => { drafts.set(key, v); setText(v); }; useEffect(() => { setText(drafts.get(key) ?? ''); }, [key]);
  const no = blocked(s, r, t), full = s.call ? frame(text, to, s.call, s.mode) : '', busy = t.phase !== 'idle', long = time > s.limit;
  useEffect(() => { let on = true; const w = setTimeout(async () => { const x = await measure(s.mode, full); if (on) setTime(x); }, 250); return () => { on = false; clearTimeout(w); }; }, [full, s.mode]);
  const elsewhere = to && r.signals.filter(x => x.call === to).sort((a, b) => b.last - a.last)[0], moved = elsewhere && (elsewhere.mode !== s.mode || Math.abs(elsewhere.hz - s.hz) > 25) ? elsewhere : null;
  if (no) return <Group justify="space-between"><Text size="sm" c="dimmed">{no.why}.</Text>{no.setup && <Button size="xs" variant="default" onClick={() => openSettings(no.setup)}>Set up</Button>}</Group>;
  const go = async words => { if (busy || long || !words.trim()) return; if (await send(words, to)) { drafts.delete(key); setText(''); } };
  return (
    <form onSubmit={e => { e.preventDefault(); go(text); }}>
      {t.problem && <Alert color="red" icon={<IconAlertTriangle size={18} />} mb="xs" py="xs" withCloseButton onClose={() => tx.set({ problem: '' })}>{t.problem}</Alert>}
      {moved && <Text size="sm" mb="xs">{to} is on {moved.mode} at {moved.hz} Hz, not where you're tuned. <Anchor component="button" type="button" size="sm" onClick={() => pick(moved)}>Go there</Anchor></Text>}
      <Group gap="xs" align="flex-end" wrap="nowrap"><Textarea flex={1} autosize minRows={1} maxRows={5} maxLength={1500} value={text} onChange={e => write(e.currentTarget.value)} placeholder={to ? `Message ${to}` : 'Message anyone listening'} aria-label="Message"
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); go(text); } }} />
        {!to && <Button variant="default" disabled={busy} onClick={() => go(cq(s.call, s.mode))}>Call CQ</Button>}
        <ActionIcon type="submit" size="input-sm" aria-label="Send" title="Send" disabled={busy || long || !full}><IconSend size={18} stroke={1.5} /></ActionIcon></Group>
      <Group justify="space-between" mt={6} gap="xs"><Text size="xs" c="dimmed">{full ? <>Goes out as: {full.length > 90 ? `${full.slice(0, 60)}…${full.slice(-26)}` : full}</> : `Sends on ${mhz(r.rig.freq)} MHz in ${s.mode} at ${s.hz} Hz`}</Text>
        {full && time > 0 && <Text size="xs" c={long ? 'red' : 'dimmed'} className="num">{long ? `${clock(time)}, over your ${clock(s.limit)} limit` : `Takes ${clock(time)}`}</Text>}</Group>
    </form>);
}
