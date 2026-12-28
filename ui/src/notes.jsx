import { notifications } from '@mantine/notifications';
export const good = message => notifications.show({ message, color: 'teal' });
/** For .catch(): shows what went wrong under a title. */
export const fail = title => e => notifications.show({ title, message: e.message ?? String(e), color: 'red', autoClose: 10000 });
