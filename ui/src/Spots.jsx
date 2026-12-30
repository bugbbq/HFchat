import { ActionIcon, Badge, Button, Group, Select, Text, Title, UnstyledButton, VisuallyHidden } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { IconBroadcast, IconCheck, IconCloudOff, IconFilterOff, IconLayoutSidebarRightCollapse, IconLayoutSidebarRightExpand, IconRefresh, IconSortAscending, IconSortDescending } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { Band } from './App.jsx';
import { ALL, HEARD, chat, open } from './messages.js';
import { BANDS, GROUPS } from './modes.js';
import { fail } from './notes.jsx';
import { goToSpot, rx } from './receiver.js';
import { listenIn } from './respond.js';
import { canRefresh, due, hearing, refreshSpots, spots } from './spots.js';
import { age, checked, familyOf, modeLabel, pickSpots } from './spotting.js';
import { settings, useStore } from './store.js';

const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const WAITING = 'PSK Reporter allows an update every 5 minutes', SOURCE = 'Spots come from PSK Reporter, pskreporter.info';
/** What the refresh button and the lines beside it say, from second to second. */
function useRefresh() {
  const s = useStore(spots, x => x), every = useStore(settings, x => x.spotsEvery), [now, tick] = useState(Date.now); useEffect(() => { const t = setInterval(() => tick(Date.now()), 1000); return () => clearInterval(t); }, []);
  const t = due(s, every), ready = canRefresh(s, now), m = Math.floor((now - s.at) / 60000), left = t === null ? null : clock(t - now);
  return { busy: s.busy, ready, left, title: ready ? 'Refresh the spots' : s.busy ? 'Refreshing' : WAITING, state: s.busy ? 'Updating' : s.problem ? "Couldn't update" : !s.at ? 'Not updated yet' : m < 1 ? 'Updated just now' : `Updated ${m} min ago`, next: s.busy ? 'This takes a few seconds' : left === null ? 'Refreshes when you ask' : s.problem ? `Trying again in ${left}` : `Next in ${left}` };
}
function Filter({ known, label, all, items, counts, total, value, onChange, width, name = v => v }) {
  return <Select className={value ? 'filter active' : 'filter'} size="xs" label={label} value={value || 'all'} data={[{ value: 'all', label: 'All' }, ...items.map(v => ({ value: v, label: v }))]} allowDeselect={false} maxDropdownHeight={480} comboboxProps={{ width, position: 'bottom-start', shadow: 'md' }} rightSectionWidth={24}
    onChange={v => onChange(v === 'all' ? '' : v)} renderOption={({ option: { value: v }, checked }) => { const n = v === 'all' ? total : counts[v] ?? 0, later = !n && known && v !== 'all' && !known.has(v); return (
      <Group justify="space-between" wrap="nowrap" gap="xs" flex={1}><Text size="sm" fw={checked ? 600 : undefined} component="span">{v === 'all' ? all : name(v)}</Text><Group gap={6} wrap="nowrap">{checked && <IconCheck size={14} aria-hidden />}<span className="count" data-none={!n || undefined} title={later ? 'Not checked lately. Choose it, and HFchat asks about it next.' : undefined}>{later ? <><span aria-hidden>–</span><VisuallyHidden>not checked lately</VisuallyHidden></> : n}</span></Group></Group>); }} />;
}
function Row({ s, now }) {
  const signals = useStore(rx, x => x.signals), rig = useStore(rx, x => x.rig), moving = useStore(rx, x => x.tuning), practice = useStore(rx, x => x.source.startsWith('practice:')), hz = useStore(settings, x => x.hz), mode = useStore(settings, x => x.mode), view = useStore(chat, c => c.view), emoji = useStore(chat, c => c.chats.find(x => x.call === s.base)?.emoji);
  const here = hearing(signals, s.base), on = rig.status === 'connected', tuned = view === HEARD && !practice && (here ? here.mode === mode && Math.abs(here.hz - hz) < 20 : on && familyOf(mode) === s.family && Math.abs(rig.freq + hz - s.freq) < 60);
  const go = () => { if (view !== HEARD) open(HEARD); if (here) listenIn(here); else goToSpot(s).catch(fail("The radio didn't move")); };
  const why = practice ? 'Not with a practice recording' : !here && !on ? "The radio isn't connected" : here ? 'You can hear this station now' : `Moves the radio to ${(s.freq / 1e6).toFixed(4)} MHz, ${s.mode}. Nothing is sent.`;
  return <li className="spotted" data-tuned={tuned || undefined}><Band band={s.band} /><Text size="sm" fw={600} c="bright" truncate>{emoji && <span className="emoji">{emoji}</span>}{s.call}</Text><Text size="xs" c="dimmed" className="num" ta="right">{age(s.t, now)}</Text>
    <Text size="xs" c="dimmed" className="what" truncate title={[modeLabel(s), s.place].filter(Boolean).join(' · ')}>{[modeLabel(s), s.place].filter(Boolean).join(' · ')}</Text>
    {tuned ? <Badge className="go" variant="default" size="lg" tt="none" fw={500}>Listening</Badge> : <Button className="go" size="compact-xs" disabled={practice || moving || (!here && !on)} title={why} aria-label={`${here ? 'Listen in to' : 'Tune to'} ${s.call}, ${s.band}, ${modeLabel(s)}`} onClick={go}>{here ? 'Listen in' : 'Tune'}</Button>}</li>;
}
const Empty = ({ icon: Icon, title, children, action }) => <div className="none"><Icon size={34} stroke={1.5} aria-hidden /><Text size="sm" fw={600} c="bright">{title}</Text><Text size="sm" c="dimmed">{children}</Text>{action}</div>;
const clear = () => settings.set({ spotBand: '', spotMode: '' });
/** Stations that others have heard, beside what is heard here. It can be folded to a strip with a number for each band. */
export function Spots() {
  const { list, now, at, busy, problem, asked } = useStore(spots, s => s), show = useStore(settings, s => s.spots), wide = useStore(settings, s => s.spotsOpen), band = useStore(settings, s => s.spotBand), family = useStore(settings, s => s.spotMode), sort = useStore(settings, s => s.spotSort), flip = useStore(settings, s => s.spotFlip), every = useStore(settings, s => s.spotsEvery), view = useStore(chat, c => c.view);
  const small = useMediaQuery('(max-width: 1079px)', false, { getInitialValueInEffect: false }), [over, lay] = useState(false), refresh = useRefresh(), fold = useRef(), used = useRef(false), shown = small ? over : wide;
  useEffect(() => { if (used.current) fold.current?.focus(); used.current = false; }, [shown]);
  if (!show || (view !== HEARD && view !== ALL)) return null;
  const turn = to => { used.current = true; if (small) lay(to); else settings.set({ spotsOpen: to }); }, p = pickSpots(list, { band, family, sort, flip }), n = p.shown.length, all = list.length, filtered = !!(band || family), known = checked(asked, now), later = family && !n && at > 0 && !known.has(family), hidden = filtered && !n && all > 0;
  const strip = <section className="spots" data-folded aria-label="Spots"><ActionIcon ref={shown ? null : fold} variant="subtle" color="gray" aria-label="Open spots" title="Open spots" aria-expanded={false} onClick={() => turn(true)}><IconLayoutSidebarRightExpand size={20} stroke={1.5} /></ActionIcon><Title order={2} size="xs">Spots</Title>
    <div className="tallies">{hidden ? <UnstyledButton className="tally" data-hidden title="Your filters are hiding every spot" onClick={() => turn(true)}><IconFilterOff size={16} stroke={1.5} aria-hidden /><Text size="xs">0 of {all}</Text></UnstyledButton>
      : BANDS.filter(b => p.bands[b]).map(b => <UnstyledButton key={b} className="tally" data-on={b === band || undefined} aria-label={`${p.bands[b]} ${b}, show ${p.bands[b] === 1 ? 'this spot' : 'these spots'}`} onClick={() => { settings.set({ spotBand: b }); turn(true); }}><b className="num">{p.bands[b]}</b><Band band={b} /></UnstyledButton>)}
      {!all && <Text size="xs" c="dimmed" className="tally" data-none>None yet</Text>}</div>
    <ActionIcon variant="subtle" color="gray" mt="auto" aria-label="Refresh spots" title={refresh.title} loading={refresh.busy} disabled={!refresh.ready && !refresh.busy} onClick={refreshSpots}><IconRefresh size={18} stroke={1.5} /></ActionIcon>{refresh.left !== null && <Text size="xs" c="dimmed" className="num">{refresh.busy ? '…' : refresh.left}</Text>}</section>;
  if (!shown) return strip;
  const Direction = flip === (sort === 'band') ? IconSortDescending : IconSortAscending, way = sort === 'band' ? (flip ? '2m first' : '160m first') : flip ? 'Oldest first' : 'Newest first', other = sort === 'band' ? (flip ? '160m first' : '2m first') : flip ? 'newest first' : 'oldest first';
  const pane = <section className="spots" data-over={small || undefined} aria-label="Spots" onKeyDown={e => { if (small && e.key === 'Escape' && !e.defaultPrevented) turn(false); }}>
    <Group justify="space-between" wrap="nowrap" className="top-line"><Group gap="xs" wrap="nowrap" title={SOURCE}><IconBroadcast size={18} stroke={1.5} aria-hidden /><Title order={2} size="md">Spots</Title><span className="count">{filtered && n !== all ? `${n} of ${all}` : all}</span></Group><ActionIcon ref={fold} variant="subtle" color="gray" aria-label="Collapse spots" title="Collapse spots" aria-expanded onClick={() => turn(false)}><IconLayoutSidebarRightCollapse size={20} stroke={1.5} /></ActionIcon></Group>
    <div className="filters"><Filter label="Band" all="All bands" items={BANDS} counts={p.bands} total={p.inMode} value={band} onChange={v => settings.set({ spotBand: v })} width={180} name={b => <Band band={b} />} />
      <Filter known={known} label="Mode" all="All modes" items={GROUPS.map(g => g.name)} counts={p.families} total={p.inBand} value={family} onChange={v => settings.set({ spotMode: v })} width={190} />
      <div className="sorts"><Select size="xs" label="Sort by" value={sort} data={[{ value: 'new', label: sort === 'new' && flip ? 'Oldest' : 'Newest' }, { value: 'band', label: 'Band' }]} allowDeselect={false} rightSectionWidth={24} comboboxProps={{ shadow: 'md' }} onChange={v => settings.set({ spotSort: v, spotFlip: false })} /><ActionIcon variant="default" size={30} aria-label={`${way}. Change to ${other}`} title={`${way}. Click for ${other}.`} onClick={() => settings.set({ spotFlip: !flip })}><Direction size={17} stroke={1.5} /></ActionIcon></div></div>
    <div className="spot-list" tabIndex={n ? 0 : undefined} role={n ? 'region' : undefined} aria-label={n ? 'Spotted stations' : undefined}>{n ? <ul>{p.shown.map(s => <Row key={s.base} s={s} now={now} />)}</ul>
      : later ? <Empty icon={IconBroadcast} title={`${family} hasn't been checked lately`} action={<Button size="xs" mt="xs" onClick={clear}>Clear filters</Button>}>PSK Reporter answers about three modes at a time. {every || busy ? `HFchat asks about ${family} next.` : `Press Refresh to ask about ${family}.`}</Empty>
      : hidden ? <Empty icon={IconFilterOff} title={`No ${[family, 'spots'].filter(Boolean).join(' ')}${band ? ` on ${band}` : ''}`} action={<Button size="xs" mt="xs" onClick={clear}>Clear filters</Button>}>{all === 1 ? 'Your filters are hiding 1 spot.' : `Your filters are hiding ${all} spots.`}</Empty>
      : problem ? <Empty icon={IconCloudOff} title="Spots aren't available">PSK Reporter can't be reached right now.{every ? ' HFchat keeps trying.' : ''}</Empty>
      : busy && !at ? <Empty icon={IconBroadcast} title="Looking for spots">This takes a few seconds.</Empty>
      : !at ? <Empty icon={IconBroadcast} title="No spots yet">{every ? 'They appear here in a moment.' : 'Press Refresh to see who is on the air.'}</Empty>
      : <Empty icon={IconBroadcast} title="No spots right now">Nobody has been spotted in your modes in the last 15 minutes.{every ? ' HFchat keeps checking.' : ''}</Empty>}</div>
    <Group justify="space-between" wrap="nowrap" className="foot"><div><Text size="xs" c={problem && !busy ? 'red' : 'dimmed'}>{refresh.state}</Text><Text size="xs" c="dimmed" className="num">{refresh.next}</Text></div><Button size="xs" variant="default" leftSection={<IconRefresh size={16} stroke={1.5} />} title={refresh.title} loading={refresh.busy} disabled={!refresh.ready && !refresh.busy} onClick={refreshSpots}>Refresh</Button></Group></section>;
  return small ? <>{strip}{pane}</> : pane;
}
