// Shows the radio's frequency and mode as they change. Read-only. Usage: node rig/watch.js [HOST] [PORT]
import { Rig } from './rig.js';

const [host = '127.0.0.1', port = '4532'] = process.argv.slice(2);
let rig;
try { rig = new Rig({ host, port }); } catch (e) { console.error(e.message); process.exit(1); }
console.log('Read-only: this cannot transmit or change your radio. Press Ctrl+C to stop.');
rig.on('change', s => console.log(new Date().toLocaleTimeString(), s.status === 'connected'
  ? `${(s.freq / 1e6).toFixed(6)} MHz  ${s.band ?? 'outside the ham bands'}  ${s.mode}` : s.message));
rig.start();
process.on('SIGINT', () => { rig.removeAllListeners(); rig.stop(); process.exit(0); });
