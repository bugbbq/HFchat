import { Button } from '@mantine/core';
import { notifications } from '@mantine/notifications';
const close = { closeButtonProps: { 'aria-label': 'Dismiss' } };
export const good = message => notifications.show({ ...close, message, color: 'teal' });
/** For .catch(): shows what went wrong under a title. */
export const fail = title => e => notifications.show({ ...close, title, message: e.message ?? String(e), color: 'red', autoClose: 10000 });
/** Something HFchat did by itself, with a button that undoes it. */
export function tell(title, message, label, undo) {
  const id = 'did'; notifications.hide(id);
  notifications.show({ ...close, id, title, color: 'blue', autoClose: 12000, message: <>{message}<br /><Button mt={6} size="compact-sm" variant="default" onClick={() => { notifications.hide(id); undo(); }}>{label}</Button></> });
}
