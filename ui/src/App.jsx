import { ActionIcon, Badge, Button, Divider, Group, Menu, Text, Title } from '@mantine/core';
import { IconChevronDown, IconMessages, IconMoon, IconNotebook, IconSettings, IconSun, IconUser } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { ChatDialogs } from './ChatMenu.jsx';
import { OnAir } from './Composer.jsx';
import { Logbook } from './Logbook.jsx';
import { Receiver } from './Receiver.jsx';
import { Settings } from './Settings.jsx';
import { Sidebar } from './Sidebar.jsx';
import { Thread } from './Thread.jsx';
import { BANDS, callingHz, mhz } from './modes.js';
import { fail } from './notes.jsx';
import { goTo, rx } from './receiver.js';
import { settings, useLook, useStore } from './store.js';

const COLORS = { '160m': 'red', '80m': 'orange', '60m': 'orange', '40m': 'yellow', '30m': 'lime', '20m': 'green', '17m': 'teal', '15m': 'cyan', '12m': 'blue', '10m': 'indigo', '6m': 'violet', '2m': 'grape', '70cm': 'pink' };
export const Band = ({ band, ...rest }) => (band ? <Badge variant="light" color={COLORS[band] ?? 'gray'} tt="none" {...rest}>{band}</Badge> : null);

function Clock({ label, utc }) {
  const [now, tick] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => tick(new Date()), 1000); return () => clearInterval(t); }, []);
  return <div><Text size="xs" c="dimmed" lh={1.3}>{label}</Text><Text size="sm" fw={500} lh={1.3} className="num">{utc ? now.toISOString().slice(11, 19) : now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</Text></div>;
}
function LookButton() {
  const dark = useLook() === 'dark', label = dark ? 'Switch to light mode' : 'Switch to dark mode';
  return <ActionIcon variant="default" size="input-sm" aria-label={label} title={label} onClick={() => settings.set({ look: dark ? 'light' : 'dark' })}>{dark ? <IconSun size={18} stroke={1.5} /> : <IconMoon size={18} stroke={1.5} />}</ActionIcon>;
}
function BandMenu() {
  const rig = useStore(rx, s => s.rig), tuning = useStore(rx, s => s.tuning), mode = useStore(settings, s => s.mode), on = rig.status === 'connected';
  return (
    <Menu position="bottom-start" width={250} shadow="md">
      <Menu.Target><Button variant="default" disabled={!on} loading={tuning} rightSection={<IconChevronDown size={16} stroke={1.5} />} aria-label="Change band">{rig.band ?? 'Band'}</Button></Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>Go to the usual {mode} spot</Menu.Label>
        {BANDS.map(b => { const f = callingHz(mode, b); return <Menu.Item key={b} disabled={!f} onClick={() => goTo(mode, b).catch(fail("The radio didn't move"))} leftSection={<Band band={b} w={56} />} rightSection={<Text size="sm" className="num">{f ? mhz(f) : 'none'}</Text>} />; })}
      </Menu.Dropdown>
    </Menu>);
}
export function App() {
  const [panel, show] = useState(null), call = useStore(settings, s => s.call), rig = useStore(rx, s => s.rig), on = rig.status === 'connected';
  return (
    <div className="app">
      <header className="top">
        <Group gap="xs" wrap="nowrap"><IconMessages size={28} stroke={1.5} color="var(--mantine-primary-color-filled)" /><Title order={1} size="h3">Ragchew</Title></Group><Divider orientation="vertical" />
        <Group gap="sm" className="rig" role="status" wrap="nowrap">
          {on && <BandMenu />}
          <div><Text fw={600} size={on ? 'lg' : 'sm'} lh={1.3} className="num">{on ? `${(rig.freq / 1e6).toFixed(6)} MHz` : 'No radio connection'}</Text>
            <Text size="xs" c="dimmed" lh={1.3}>{!on ? rig.message : [rig.band ? '' : 'Outside the ham bands', rig.mode, /LSB/.test(rig.mode ?? '') ? 'Most digital signals need USB or DATA-U' : ''].filter(Boolean).join(' · ')}</Text></div>
        </Group>
        <Clock label="UTC" utc /><Clock label="Local" />
        <Group gap="xs" wrap="nowrap"><Button variant={call ? 'light' : 'filled'} leftSection={<IconUser size={16} stroke={1.5} />} onClick={() => show('station')}>{call || 'Set your callsign'}</Button>
          <Button variant="default" leftSection={<IconNotebook size={16} stroke={1.5} />} onClick={() => show('log')}>Log</Button>
          <Button variant="default" leftSection={<IconSettings size={16} stroke={1.5} />} onClick={() => show('radio')}>Settings</Button><LookButton /></Group>
      </header>
      <Receiver openSettings={() => show('radio')} />
      <main><Sidebar /><Thread openSettings={show} /></main>
      <OnAir /><ChatDialogs /><Settings tab={panel === 'log' ? null : panel} close={() => show(null)} /><Logbook opened={panel === 'log'} close={() => show(null)} openSettings={() => show('logging')} />
    </div>);
}
