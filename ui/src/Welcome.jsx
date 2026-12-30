import { Button, CloseButton, Group, Popover, Progress, Stack, Text, Title } from '@mantine/core';
import { useEffect, useState } from 'react';
import { Dialog } from './Dialog.jsx';
import { RadioSetup } from './RadioSetup.jsx';
import { CallField, SoundSource } from './Settings.jsx';
import { HEARD, open } from './messages.js';
import { good } from './notes.jsx';
import { rx } from './receiver.js';
import { settings, useStore } from './store.js';

function Hearing() {
  const level = useStore(rx, s => s.level), listening = useStore(rx, s => s.listening);
  return <div><Text size="sm" fw={500} mb={6}>Sound coming in</Text><Progress value={listening ? level * 100 : 0} aria-label="Sound from the radio" /><Text size="xs" c="dimmed" mt={6}>With the radio on, this should move. If it stays still, try another sound input.</Text></div>;
}
const SETUP = [
  { title: 'Welcome to HFchat', body: <Stack><Text size="sm">HFchat turns keyboard-to-keyboard radio into chats. Three quick steps get you listening, and then there's a short tour. You can change everything later under <b>Setup</b>.</Text><CallField /></Stack> },
  { title: 'Hear your radio', body: <Stack><SoundSource /><Hearing /><Text size="sm" c="dimmed">No radio at hand? Choose a practice recording from the list to try things out.</Text></Stack> },
  { title: 'Connect your radio', body: <Stack><Text size="sm">This lets HFchat show the frequency and change bands. You can listen without it. Nothing is transmitted here.</Text><RadioSetup /></Stack> },
];
const TOUR = [
  { at: '.water', side: 'bottom', title: 'The waterfall', text: 'Every signal on the band shows up here, newest at the top. HFchat names the ones it recognizes. Click a name to read that station, or click any signal to tune to it.' },
  { at: '.heard', side: 'right', title: 'On the band', text: 'Everyone being heard right now: who is calling you, who is calling CQ, and who is talking. Listen in, or respond to start a chat.' },
  { at: '.chats', side: 'right', title: 'Chats', text: 'Your own conversations, one for each callsign, across all bands and modes. A blue number means someone wrote to you.' },
  { at: '.spots', side: 'left', title: 'Spots', text: 'Stations other people have heard lately, also on other bands. Point at one and choose Tune to move your radio there. That never transmits.' },
  { at: '.thread', side: 'top', title: 'Messages', text: 'What you hear appears here as it arrives. Once you respond to someone, you write at the bottom, like in any messaging app.' },
  { at: '.menubar', side: 'bottom', title: 'When you want to send', text: "HFchat can't transmit until you turn that on in Setup > Transmit. Try it with a dummy load and low power first. There's always a Stop button while you send." },
];

/** Points at one part of the window. */
function Spot({ step, children, onClose }) {
  const [box, set] = useState(null);
  useEffect(() => {
    const look = () => { const r = document.querySelector(step.at)?.getBoundingClientRect(); if (r) set(b => (b && b.left === r.left && b.top === r.top && b.width === r.width && b.height === r.height ? b : { left: r.left, top: r.top, width: r.width, height: r.height })); };
    document.querySelector(step.at)?.scrollIntoView({ block: 'nearest' }); look(); const t = setInterval(look, 200); return () => clearInterval(t);      // the lists grow and shrink as stations come and go
  }, [step]);
  useEffect(() => { const key = e => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key); }, [onClose]);
  if (!box) return null;
  return <><div className="shade" /><Popover opened position={step.side} withArrow arrowSize={12} width={400} withRoles={false} shadow="xl" trapFocus middlewares={{ shift: { padding: 12, mainAxis: true, crossAxis: true }, flip: true, inline: false }} zIndex={310} key={step.at}>
    <Popover.Target><div className="spot" style={box} /></Popover.Target><Popover.Dropdown role="dialog" aria-label={step.title}>{children}</Popover.Dropdown></Popover></>;
}
export function Welcome({ opened, close }) {
  const [n, go] = useState(0), all = SETUP.length + TOUR.length, last = n === all - 1;
  useEffect(() => { if (opened) { go(0); } }, [opened]);
  useEffect(() => { if (opened && n === SETUP.length) open(HEARD); }, [n, opened]);
  if (!opened) return null;
  const end = () => { settings.set({ welcomed: true }); close(); if (!last) good('You can go through this any time from Help > Getting started'); };
  const step = n < SETUP.length ? SETUP[n] : TOUR[n - SETUP.length];
  const foot = <Group justify="space-between" mt="lg" wrap="nowrap"><Text size="xs" c="dimmed" className="num">Step {n + 1} of {all}</Text>
    <Group gap="xs" wrap="nowrap">{!last && <Button size="sm" variant="subtle" onClick={end}>{n ? 'Skip the rest' : 'Skip'}</Button>}{n > 0 && <Button size="sm" variant="default" onClick={() => go(n - 1)}>Back</Button>}<Button size="sm" data-autofocus={n >= SETUP.length || undefined} onClick={() => (last ? end() : go(n + 1))}>{last ? 'Start listening' : n === SETUP.length - 1 ? 'Take the tour' : 'Next'}</Button></Group></Group>;
  if (n < SETUP.length) return <Dialog opened onClose={end} title={step.title} size="lg" closeOnClickOutside={false}><div key={n}>{step.body}</div>{foot}</Dialog>;
  return <Spot step={step} onClose={end}><Group justify="space-between" wrap="nowrap" mb={4}><Title order={2} size="sm">{step.title}</Title><CloseButton size="sm" aria-label="Close the tour" onClick={end} /></Group><Text size="sm">{step.text}</Text>{foot}</Spot>;
}
