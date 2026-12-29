import { Button, Group, Progress, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useEffect, useState } from 'react';
import { fail, good } from './notes.jsx';
import { ask, settings, useStore } from './store.js';
import { tx } from './transmit.js';

const ID = 'update', page = () => ask('download').catch(fail("The download page couldn't be opened"));
const card = (title, message, onClose = () => {}) => { const o = { id: ID, autoClose: false, title, message, onClose, closeButtonProps: { 'aria-label': 'Dismiss' } }; notifications.hide(ID); setTimeout(() => notifications.show(o), 50); };
const seen = version => settings.set({ updateSeen: version });

function Loading({ version }) {
  const [s, set] = useState({ phase: 'loading', part: 0 }); useEffect(() => { const t = setInterval(() => ask('updateState').then(set, () => {}), 300); return () => clearInterval(t); }, []);
  const part = Math.round(s.part * 100), text = s.phase === 'loading' ? `Downloading, ${part}%` : 'Checking and unpacking';
  return <><Text size="sm" role="status">{text}. You can go on using HFchat.</Text><Progress mt="xs" value={s.phase === 'loading' ? part : 100} animated={s.phase !== 'loading'} aria-label={`HFchat ${version}, downloaded`} />
    {s.phase === 'loading' && <Button size="xs" mt="xs" variant="default" onClick={() => ask('stopUpdate')}>Stop</Button>}</>;
}
function Ready() {
  const busy = useStore(tx, s => s.phase !== 'idle'), [going, go] = useState(false);
  return <><Text size="sm">HFchat closes and opens again by itself. Your chats, log and settings stay as they are.</Text><Group gap="xs" mt="xs">
    <Button size="xs" disabled={busy} loading={going} onClick={() => { go(true); ask('applyUpdate').catch(e => { go(false); fail("HFchat wasn't updated")(e); }); }}>Restart now</Button><Button size="xs" variant="default" onClick={() => notifications.hide(ID)}>Later</Button></Group></>;
}
const ready = version => card(`HFchat ${version} is ready`, <Ready />);
async function get(version) {
  seen(version); card(`Getting HFchat ${version}`, <Loading version={version} />);
  try { const s = await ask('getUpdate'); ready(s.version); }
  catch (e) { card(`HFchat ${version} wasn't installed`, <><Text size="sm">{e.message} You still have the version you had.</Text><Group gap="xs" mt="xs"><Button size="xs" onClick={() => get(version)}>Try again</Button><Button size="xs" variant="default" onClick={page}>Open the download page</Button></Group></>); }
}
async function offer(version) {
  const why = await ask('canUpdate').catch(() => null);
  card(`HFchat ${version} is out`, <><Text size="sm">{why ? `This copy can't update itself. ${why}${/[.]$/.test(why) ? '' : '.'}` : 'Your chats and settings carry over to the new version.'}</Text><Group gap="xs" mt="xs">
    {why ? <Button size="xs" onClick={() => { seen(version); page(); }}>Open the download page</Button> : <Button size="xs" onClick={() => get(version)}>Update now</Button>}
    {!why && <Button size="xs" variant="default" onClick={page}>What's new</Button>}<Button size="xs" variant="subtle" onClick={() => { seen(version); notifications.hide(ID); }}>Not now</Button></Group></>, () => seen(version));
}
/** Looks for a newer version. By itself it tells of each version once, and keeps quiet when there is none or no internet. */
export async function checkUpdates(asked = false) {
  if (!asked) {
    const r = await ask('updateResult').catch(() => null);
    if (r?.ok) good(`HFchat is now version ${r.to}`); else if (r) fail(`HFchat ${r.to} wasn't installed`)({ message: `You still have version ${r.from}. ${r.why ?? ''}` });
    if (!settings.get().updates) return;
  }
  try {
    const s = await ask('updateState'); if (s.phase === 'ready') return asked && ready(s.version); if (s.phase !== 'none') return card(`Getting HFchat ${s.version ?? ''}`, <Loading version={s.version} />);
    const v = await ask('update'); if (v && (asked || v !== settings.get().updateSeen)) offer(v); else if (asked) good('You have the latest version');
  } catch (e) { if (asked) fail("HFchat couldn't check for a new version")(e); }
}
