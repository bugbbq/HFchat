import { Badge, Button, Group, Menu, Text, UnstyledButton } from '@mantine/core';
import { IconChevronDown, IconNotebook, IconSettings } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { Logbook } from './Logbook.jsx';
import { Receiver } from './Receiver.jsx';
import { Settings } from './Settings.jsx';
import { Sidebar } from './Sidebar.jsx';
import { Thread } from './Thread.jsx';
import { BANDS, callingHz, mhz } from './modes.js';
import { fail } from './notes.jsx';
import { goTo, rx } from './receiver.js';
import { settings, useStore } from './store.js';

export const Band = ({ band, ...rest }) => (band ? <Badge className="band" data-band={band} radius="sm" size="sm" tt="none" {...rest}>{band}</Badge> : null);

function Clock({ label, utc }) {
  const [now, tick] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => tick(new Date()), 1000); return () => clearInterval(t); }, []);
  return <div className={utc ? 'clock utc' : 'clock'}><span>{label}</span><b>{utc ? now.toISOString().slice(11, 19) : now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</b></div>;
}
function BandMenu() {
  const rig = useStore(rx, s => s.rig), tuning = useStore(rx, s => s.tuning), mode = useStore(settings, s => s.mode), on = rig.status === 'connected';
  return (
    <Menu position="bottom-start" width={250} shadow="md">
      <Menu.Target><Button variant="default" size="xs" disabled={!on} loading={tuning} rightSection={<IconChevronDown size={14} />} aria-label="Change band">{rig.band ?? 'Band'}</Button></Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>Go to the usual {mode} spot</Menu.Label>
        {BANDS.map(b => { const f = callingHz(mode, b); return <Menu.Item key={b} disabled={!f} onClick={() => goTo(mode, b).catch(fail("The radio didn't move"))} leftSection={<Band band={b} w={48} />} rightSection={<Text ff="monospace" size="sm">{f ? mhz(f) : 'none'}</Text>} />; })}
      </Menu.Dropdown>
    </Menu>);
}
export function App() {
  const [panel, show] = useState(null), call = useStore(settings, s => s.call), rig = useStore(rx, s => s.rig), on = rig.status === 'connected';
  return (
    <div className="app">
      <header className="panel top">
        <div><Text size="xs" c="dimmed" ff="monospace" lh={1.2}>Ragchew</Text>
          <UnstyledButton className={call ? 'mycall' : 'mycall unset'} onClick={() => show('station')}>{call || 'Set your callsign'}</UnstyledButton></div>
        <Group gap="sm" className="rig" role="status" wrap="nowrap">
          {on && <BandMenu />}
          <div><div className={on ? 'freq' : 'freq off'}>{on ? `${(rig.freq / 1e6).toFixed(6)} MHz` : 'No radio connection'}</div>
            <Text size="xs" c="dimmed" lh={1.3}>{!on ? rig.message : [rig.band ? '' : 'Outside the ham bands', rig.mode, /LSB/.test(rig.mode ?? '') ? 'Most digital signals need USB or DATA-U' : ''].filter(Boolean).join(' · ')}</Text></div>
        </Group>
        <Clock label="UTC" utc /><Clock label="Local" />
        <Group gap="xs"><Button variant="default" leftSection={<IconNotebook size={16} />} onClick={() => show('log')}>Log</Button>
          <Button variant="default" leftSection={<IconSettings size={16} />} onClick={() => show('station')}>Settings</Button></Group>
      </header>
      <Receiver openSettings={() => show('radio')} />
      <main><Sidebar /><Thread openSettings={show} /></main>
      <Settings tab={panel === 'log' ? null : panel} close={() => show(null)} /><Logbook opened={panel === 'log'} close={() => show(null)} openSettings={() => show('logging')} />
    </div>);
}
