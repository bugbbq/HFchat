import { Badge, Button, Group, Menu, Text, Title } from '@mantine/core';
import { IconChevronDown, IconMessages, IconUser } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { ChatDialogs } from './ChatMenu.jsx';
import { OnAir } from './Composer.jsx';
import { Dialog } from './Dialog.jsx';
import { Logbook } from './Logbook.jsx';
import { MenuBar } from './MenuBar.jsx';
import { Receiver } from './Receiver.jsx';
import { Settings } from './Settings.jsx';
import { Sidebar } from './Sidebar.jsx';
import { Thread } from './Thread.jsx';
import { MacroEditor } from './Tools.jsx';
import { BANDS, callingHz, hasSpot, mhz } from './modes.js';
import { fail } from './notes.jsx';
import { getConditions, useConditions } from './conditions.js';
import { goTo, rx } from './receiver.js';
import { ask, settings, useStore } from './store.js';
import { Welcome } from './Welcome.jsx';
import { checkUpdates } from './updates.jsx';

const COLORS = { '160m': 'red', '80m': 'orange', '60m': 'orange', '40m': 'yellow', '30m': 'lime', '20m': 'green', '17m': 'teal', '15m': 'cyan', '12m': 'blue', '10m': 'indigo', '6m': 'violet', '2m': 'grape', '70cm': 'pink' };
export const Band = ({ band, ...rest }) => (band ? <Badge variant="light" color={COLORS[band] ?? 'gray'} tt="none" {...rest}>{band}</Badge> : null);

function Clock({ label, utc }) {
  const [now, tick] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => tick(new Date()), 1000); return () => clearInterval(t); }, []);
  return <div className="clock"><Text size="sm" c="dimmed" lh={1.3}>{label}</Text><Text size="sm" fw={500} lh={1.3} className="num">{utc ? now.toISOString().slice(11, 19) : now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</Text></div>;
}
export function BandMenu() {
  const now = useConditions(), rig = useStore(rx, s => s.rig), tuning = useStore(rx, s => s.tuning), mode = useStore(settings, s => s.mode), on = rig.status === 'connected';
  return (
    <Menu position="bottom-start" width={290} shadow="md" onOpen={getConditions}>
      <Menu.Target><Button variant="default" disabled={!on} loading={tuning} rightSection={<IconChevronDown size={16} stroke={1.5} />} aria-label={`${rig.band ?? 'Band'}, change band`}>{rig.band ?? 'Band'}</Button></Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>{BANDS.some(b => hasSpot(mode, b)) ? `Go to the usual ${mode} spot` : `${mode} has no spots of its own. These are the usual digital ones.`}</Menu.Label>
        {BANDS.map(b => { const f = callingHz(mode, b); return <Menu.Item key={b} disabled={!f} onClick={() => goTo(mode, b).catch(fail("The radio didn't move"))} leftSection={<Band band={b} w={56} />} rightSection={now?.bands[b] ? <span className="cond" data-is={now.bands[b]}>{now.bands[b]}</span> : <span className="cond" data-is="" />}><Group gap={8} wrap="nowrap"><Text size="sm" w={62} ta="right" className="num">{f ? mhz(f) : 'none'}</Text>{f && !hasSpot(mode, b) && BANDS.some(x => hasSpot(mode, x)) ? <Text size="xs" c="dimmed">digital</Text> : null}</Group></Menu.Item>; })}
        {now && <Menu.Label>{now.day ? 'Daytime' : 'Nighttime'} conditions by N0NBH, hamqsl.com</Menu.Label>}
      </Menu.Dropdown>
    </Menu>);
}
function About({ opened, close }) {
  const [v, set] = useState(''); useEffect(() => { ask('version').then(set); }, []);
  return <Dialog opened={opened} onClose={close} title="About HFchat"><Text size="sm">Version {v}</Text><Text size="sm" mt="xs">Created by <b>AI4ZD</b></Text><Text size="sm" mt="sm">Casual chat for amateur radio digital modes. It is free software under the GNU GPL, version 3 or later, and comes with no warranty. It includes modem code from fldigi, by Dave Freese W1HKJ, Pawel Jalocha SP9VRC and others, and Hamlib for the radio.</Text>
    <Text size="sm" mt="sm">Your chats and log stay on this computer. HFchat goes online only to log the contacts you choose, and to look for and get new versions and band conditions if you let it.</Text><Group justify="flex-end" mt="lg"><Button onClick={close}>Close</Button></Group></Dialog>;
}
export function App() {
  const [panel, show] = useState(() => (settings.get().welcomed ? null : 'welcome')), call = useStore(settings, s => s.call), close = () => show(null), tab = ['log', 'about', 'welcome'].includes(panel) ? null : panel, first = panel === 'welcome';
  useEffect(() => { if (first) return; const t = setTimeout(checkUpdates, 4000); return () => clearTimeout(t); }, [first]);
  return (
    <div className="app">
      <div className="top" role="region" aria-label="HFchat">
        <Group gap="xs" wrap="nowrap"><IconMessages size={24} stroke={1.5} color="var(--mantine-color-anchor)" aria-hidden /><Title order={1} size="h4">HFchat</Title></Group><MenuBar show={show} />
        <Group gap="md" wrap="nowrap" ml="auto"><Clock label="UTC" utc /><Clock label="Local" />
          <Button size="xs" variant={call ? 'default' : 'filled'} leftSection={<IconUser size={16} stroke={1.5} />} onClick={() => show('station')}>{call || 'Set your callsign'}</Button></Group>
      </div>
      <Receiver openSettings={() => show('radio')} />
      <main><Sidebar /><Thread openSettings={show} /></main>
      <OnAir /><ChatDialogs /><MacroEditor /><Settings tab={tab} close={close} /><Logbook opened={panel === 'log'} close={close} openSettings={() => show('logging')} /><About opened={panel === 'about'} close={close} /><Welcome opened={first} close={close} />
    </div>);
}
