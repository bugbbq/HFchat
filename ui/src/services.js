// Where contacts can be sent, and which of those are set up.
import { useEffect, useState } from 'react';
import { ask, settings, useStore } from './store.js';

export const SITES = { qrz: 'QRZ', wrl: 'World Radio League', cloudlog: 'Cloudlog', log4om: 'Log4OM', udp: 'ADIF over UDP' };
export const LOCAL = ['log4om', 'udp'];                       // programs that are only handed the contact, and give no answer
/** { keys, ready, reload }: which keys are saved, and which places a contact can go to now. */
export function useServices(when = true) {
  const s = useStore(settings, x => x), [keys, set] = useState({}), reload = () => ask('keys').then(set);
  useEffect(() => { if (when) reload(); }, [when]);
  return { keys, reload, ready: { qrz: !!keys.qrz, wrl: !!keys.wrl, cloudlog: !!(keys.cloudlog && s.cloudStation), log4om: s.log4om.on, udp: s.udp.on } };
}
/** What goes along with a contact, apart from its key. */
export const target = (site, book) => (site === 'wrl' ? book?.id : site === 'cloudlog' ? settings.get().cloudStation?.id : LOCAL.includes(site) ? { host: settings.get()[site].host, port: settings.get()[site].port } : undefined);
