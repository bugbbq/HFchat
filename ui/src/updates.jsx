import { Button, Group, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { fail, good } from './notes.jsx';
import { ask, settings } from './store.js';

const ID = 'update';
function show(version) {
  const done = () => { settings.set({ updateSeen: version }); notifications.hide(ID); };
  notifications.show({ id: ID, autoClose: false, title: `HFchat ${version} is out`, closeButtonProps: { 'aria-label': 'Dismiss' }, onClose: () => settings.set({ updateSeen: version }),
    message: <><Text size="sm">Your chats and settings carry over to the new version.</Text><Group gap="xs" mt="xs"><Button size="xs" onClick={() => { ask('download').then(done, fail("The download page couldn't be opened")); }}>Open the download page</Button><Button size="xs" variant="default" onClick={done}>Not now</Button></Group></> });
}
/** Looks for a newer version. By itself it tells of each version once, and keeps quiet when there is none or no internet. */
export async function checkUpdates(asked = false) {
  if (!asked && !settings.get().updates) return;
  try { const v = await ask('update'); if (v && (asked || v !== settings.get().updateSeen)) show(v); else if (asked) good('You have the latest version'); } catch (e) { if (asked) fail("HFchat couldn't check for a new version")(e); }
}
