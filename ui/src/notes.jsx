import { notifications } from '@mantine/notifications';
const close = { closeButtonProps: { 'aria-label': 'Dismiss' } };
export const good = message => notifications.show({ ...close, message, color: 'teal' });
/** For .catch(): shows what went wrong under a title. */
export const fail = title => e => notifications.show({ ...close, title, message: e.message ?? String(e), color: 'red', autoClose: 10000 });
