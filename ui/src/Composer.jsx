import { Alert, Anchor, Button, Group, Text, Textarea } from '@mantine/core';
import { IconAlertTriangle, IconPlayerStopFilled, IconSend } from '@tabler/icons-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { dialogs } from './Dialog.jsx';
import { mhz } from './modes.js';
import { pick, rx } from './receiver.js';
import { createStore, settings, useStore } from './store.js';
import { blocked, clock, measure, send, stop, tx, type } from './transmit.js';
import { compose, cq } from './wording.js';

const drafts = createStore({});                              // unsent text, for each chat
const StopButton = props => { const phase = useStore(tx, s => s.phase); return <Button color="red" leftSection={<IconPlayerStopFilled size={16} />} onClick={stop} disabled={phase === 'stopping'} {...props}>Stop</Button>; };

/** While sending with a dialog open, the message box is out of reach, so Stop shows on top. The warning shows only if the radio won't go back to receive. */
export function OnAir() {
  const busy = useStore(tx, s => s.phase !== 'idle'), stuck = useStore(tx, s => s.stuck), covered = useStore(dialogs, s => s.open > 0);
  if (stuck) return <div className="stuck" role="alert"><IconAlertTriangle size={24} stroke={1.5} /><Text fw={600}>Ragchew can't put the radio back on receive. Take it off transmit by hand.</Text></div>;
  return busy && covered ? <StopButton className="stop" size="md" /> : null;
}

/** The message box. While it is being sent, the text out so far is marked, and what is still to come can be changed. */
function Box({ value, sent, live, onSend, ...rest }) {
  const area = useRef(), copy = useRef();
  // The marked copy lies exactly over the real text, which is made see-through but keeps its cursor.
  useLayoutEffect(() => {
    if (!live) return;
    const a = area.current, c = copy.current, s = getComputedStyle(a);
    for (const k of ['font', 'letterSpacing', 'lineHeight', 'padding', 'textIndent', 'tabSize']) c.style[k] = s[k];
    c.style.width = `${a.clientWidth}px`; c.style.inset = `${a.clientTop}px auto auto ${a.clientLeft}px`; c.style.height = `${a.clientHeight}px`; c.scrollTop = a.scrollTop;
  });
  return (
    <div className="box" data-live={live || undefined}>
      <Textarea ref={area} autosize minRows={1} maxRows={6} maxLength={2000} value={value} aria-label="Message" {...rest} onScroll={() => { if (copy.current) copy.current.scrollTop = area.current.scrollTop; }}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); onSend(); } }} />
      {live && <div className="copy" ref={copy} aria-hidden="true"><span className="out">{value.slice(0, sent)}</span>{value.slice(sent)}{'\u200b'}</div>}
    </div>);
}
export function Composer({ to, openSettings }) {
  const s = useStore(settings, x => x), r = useStore(rx, x => x), t = useStore(tx, x => x), key = to ?? '*', draft = useStore(drafts, x => x[key] ?? ''), [time, setTime] = useState(0);
  const busy = t.phase !== 'idle', live = busy && t.chat === key, value = live ? t.typed : draft, no = busy ? null : blocked(s, r, t), full = s.call ? compose(value, { to, mine: s.call, mode: s.mode }).text : '', long = time > s.limit;
  useEffect(() => { if (busy) return; let on = true; const w = setTimeout(async () => { const x = await measure(s.mode, full); if (on) setTime(x); }, 250); return () => { on = false; clearTimeout(w); }; }, [full, s.mode, busy]);
  if (no) return <Group justify="space-between"><Text size="sm" c="dimmed">{no.why}.</Text>{no.setup && <Button size="xs" variant="default" onClick={() => openSettings(no.setup)}>Set up</Button>}</Group>;
  const elsewhere = !busy && to && r.signals.filter(x => x.call === to).sort((a, b) => b.last - a.last)[0], moved = elsewhere && (elsewhere.mode !== s.mode || Math.abs(elsewhere.hz - s.hz) > 25) ? elsewhere : null;
  const go = async (words, keep = '', canned = false) => {
    if (busy || !words.trim() || (words === value && long)) return;
    drafts.set({ [key]: keep }); const left = await send(words, to, key, canned); if (left) drafts.set({ [key]: [left, keep].filter(Boolean).join(' ') });
  };
  const hint = live ? (t.phase === 'starting' ? 'Getting ready to send' : t.phase === 'stopping' ? 'Going back to receive' : t.full ? "That's your time limit. The rest stays here for the next message." : t.closed ? 'Finishing. Anything more stays here for the next message.' : 'On the air. Keep typing to add more.')
    : busy ? (t.chat === 'test' ? 'Sending the test' : t.to ? `On the air to ${t.to}` : 'On the air') : full ? <>Goes out as: {full.length > 90 ? `${full.slice(0, 60)}…${full.slice(-26)}` : full}</> : `Sends on ${mhz(r.rig.freq)} MHz in ${s.mode} at ${s.hz} Hz`;
  return (
    <form onSubmit={e => { e.preventDefault(); go(value); }}>
      {t.problem && <Alert color="red" icon={<IconAlertTriangle size={18} />} mb="xs" py="xs" withCloseButton onClose={() => tx.set({ problem: '' })}>{t.problem}</Alert>}
      {moved && <Text size="sm" mb="xs">{to} is on {moved.mode} at {moved.hz} Hz, not where you're tuned. <Anchor component="button" type="button" size="sm" onClick={() => pick(moved)}>Go there</Anchor></Text>}
      <Group gap="xs" align="flex-end" wrap="nowrap">
        <Box value={value} live={live} sent={t.sent} onChange={e => { const v = e.currentTarget.value; live ? type(v) : drafts.set({ [key]: v }); }} onSend={() => go(value)} placeholder={to ? `Message ${to}` : 'Message anyone listening'} />
        {!to && !busy && <Button variant="default" onClick={() => go(cq(s.call, s.mode), draft, true)}>Call CQ</Button>}
        {busy ? <StopButton w={104} px="xs" /> : <Button type="submit" w={104} px="xs" leftSection={<IconSend size={16} stroke={1.5} />} disabled={long || !full}>Send</Button>}</Group>
      <Group justify="space-between" mt={6} gap="xs" wrap="nowrap"><Text size="xs" c="dimmed" role={busy ? 'status' : undefined}>{hint}</Text>
        {busy ? t.phase === 'on' && <Text size="xs" c="dimmed" className="num">{clock(t.left)} left</Text> : full && time > 0 && <Text size="xs" c={long ? 'red' : 'dimmed'} className="num">{long ? `${clock(time)}, over your ${clock(s.limit)} limit` : `Takes ${clock(time)}`}</Text>}</Group>
    </form>);
}
