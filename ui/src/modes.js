// Modes, bands and where people gather for each. Frequencies are what the radio's dial shows, in USB, in MHz.
const psk = { '160m': 1.838, '80m': 3.58, '40m': 7.07, '30m': 10.142, '20m': 14.07, '17m': 18.1, '15m': 21.07, '12m': 24.92, '10m': 28.12, '6m': 50.29, '2m': 144.144 };
// Dial frequencies from the Olivia group, with the signal at 1500 Hz. Contestia has no list of its own and shares these.
const olivia = { '160m': 1.8255, '80m': 3.5815, '40m': 7.0715, '30m': 10.1415, '20m': 14.0715, '17m': 18.1015, '15m': 21.0715, '12m': 24.9215, '10m': 28.1215 };
// The WSJT-X team's suggestions with 3.2.0-rc1. They expect to change some.
const jtty = { '160m': 1.838, '80m': 3.575, '40m': 7.09, '30m': 10.14, '20m': 14.09, '17m': 18.1, '15m': 21.09, '12m': 24.92, '10m': 28.09, '6m': 50.16, '2m': 144.16 };

// FSQ's own calling frequencies, from its operating rules for the Americas.
const fsq = { '80m': 3.594, '40m': 7.104, '30m': 10.144, '20m': 14.104 };
// The part of each band where RTTY is usual, clear of the other modes' spots.
const rtty = { '80m': 3.5825, '40m': 7.0825, '20m': 14.0825, '15m': 21.0825, '10m': 28.0825 };

/**
 * width in Hz; quiet: seconds without text that end a message; slow: a gap in the signal ends one, after `gap` seconds; wpm: about
 * how many words a minute; calling: where its users meet. Modes without a list of their own use the general digital area.
 */
export const MODES = {}, GROUPS = [];
/** `usual`: the sizes most people use, which lead the family's menu, the commonest first. */
function group(name, about, usual, list) { const first = usual.map(u => `${name} ${u}`.replace(/(PSK) /, '$1')), all = list.map(m => m[0]); GROUPS.push({ name, about, usual: first[0] ?? all[0], modes: [...first, ...all.filter(m => !first.includes(m))] }); for (const [mode, width, wpm, more] of list) MODES[mode] = { width, wpm, quiet: Math.round(10 + 180 / wpm), ...more }; }
const own = { slow: true, gap: 6, quiet: 25, calling: olivia }, tones = { slow: true, gap: 3 };
const all = (list, more) => list.map(([m, w, s, extra]) => [m, w, s, { ...more, ...extra }]);
group('PSK', 'Narrow and simple', ['31', '63'], all([['PSK31', 31, 39], ['PSK63', 63, 73], ['PSK125', 125, 130], ['PSK250', 250, 210], ['PSK500', 500, 306]], { calling: psk, quiet: 10 }));
group('QPSK', 'PSK with error correction', ['31'], all([['QPSK31', 31, 38], ['QPSK63', 63, 71], ['QPSK125', 125, 126], ['QPSK250', 250, 205]], { calling: psk, quiet: 10 }));
group('JTTY', 'New, for weak signals', [], [['JTTY', 125, 26, { quiet: 12, gap: .5, slow: true, calling: jtty }]]);
group('Olivia', 'Very sturdy, slow', ['8/250', '16/500', '8/500', '32/1000'], all([['Olivia 4/125', 125, 10], ['Olivia 4/250', 250, 19], ['Olivia 4/500', 500, 37], ['Olivia 8/125', 125, 7], ['Olivia 8/250', 250, 15], ['Olivia 8/500', 500, 28], ['Olivia 8/1000', 1000, 54], ['Olivia 16/500', 500, 19], ['Olivia 16/1000', 1000, 37], ['Olivia 32/1000', 1000, 24], ['Olivia 64/2000', 2000, 28]], own));
group('Contestia', "Olivia's faster cousin, capitals only", ['8/250', '8/500'], all([['Contestia 4/125', 125, 19], ['Contestia 4/250', 250, 37], ['Contestia 4/500', 500, 70], ['Contestia 8/125', 125, 15], ['Contestia 8/250', 250, 28], ['Contestia 8/500', 500, 54], ['Contestia 16/250', 250, 19], ['Contestia 16/500', 500, 37], ['Contestia 16/1000', 1000, 70], ['Contestia 32/1000', 1000, 45], ['Contestia 64/500', 500, 15]], own));
group('RTTY', 'The classic, capitals only', ['45'], all([['RTTY 45', 250, 49], ['RTTY 50', 250, 53], ['RTTY 75', 250, 76]], { calling: rtty, quiet: 10 }));
group('THOR', 'Good through static and fading', ['11', '8', '22'], all([['THOR 4', 140, 10], ['THOR 5', 190, 14], ['THOR 8', 280, 20], ['THOR 11', 200, 28], ['THOR 16', 280, 39], ['THOR 22', 390, 53], ['THOR 25x4', 1750, 46, { gap: 5 }], ['THOR 50x1', 900, 85, { gap: 5 }], ['THOR 50x2', 1750, 85, { gap: 5 }], ['THOR 100', 1800, 147]], tones));
group('MFSK', 'Good over long distances', ['16', '32'], all([['MFSK 4', 125, 14], ['MFSK 8', 250, 26], ['MFSK 11', 175, 29], ['MFSK 16', 250, 41], ['MFSK 22', 350, 55], ['MFSK 31', 255, 60], ['MFSK 32', 500, 77], ['MFSK 64', 1000, 127], ['MFSK 128', 2000, 203]], tones));
group('DominoEX', 'Easy to tune', ['5', '4', '11'], all([['DominoEX 4', 140, 21], ['DominoEX 5', 190, 28], ['DominoEX 8', 280, 40], ['DominoEX 11', 200, 53], ['DominoEX 16', 285, 73], ['DominoEX 22', 390, 94], ['DominoEX 44', 1550, 152], ['DominoEX 88', 1600, 220]], tones));
group('FSQ', 'Short messages. Every speed is read.', ['3', '4.5'], all([['FSQ 2', 285, 15], ['FSQ 3', 285, 23], ['FSQ 4.5', 285, 30], ['FSQ 6', 285, 44]], { ...tones, calling: fsq }));
group('IFKP', "FSQ's chattier cousin", ['1'], all([['IFKP 0.5', 380, 16], ['IFKP 1', 380, 30], ['IFKP 2', 380, 58]], tones));
group('MT63', 'Wide, very sturdy', ['1000L', '2000L'], all([['MT63 500S', 500, 38], ['MT63 500L', 500, 33], ['MT63 1000S', 1000, 70], ['MT63 1000L', 1000, 62], ['MT63 2000S', 2000, 125], ['MT63 2000L', 2000, 112]], { slow: true, gap: 4 }));
export const BANDS = ['160m', '80m', '40m', '30m', '20m', '17m', '15m', '12m', '10m', '6m', '2m'];
/** Has this mode a frequency of its own on this band? */
export const hasSpot = (mode, band) => !!MODES[mode]?.calling?.[band];
export const callingHz = (mode, band) => { const f = MODES[mode] && (MODES[mode].calling?.[band] ?? olivia[band] ?? psk[band]); return f ? Math.round(f * 1e6) : null; };
export const engineName = mode => mode.replace(' ', '-'), modeName = name => name.replace('-', ' ');
export const mhz = hz => (hz / 1e6).toFixed(4).replace(/0$/, '');
