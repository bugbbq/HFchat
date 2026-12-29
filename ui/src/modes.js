// Modes, bands and where people gather for each. Frequencies are what the radio's dial shows, in USB, in MHz.
const psk = { '160m': 1.838, '80m': 3.58, '40m': 7.07, '30m': 10.142, '20m': 14.07, '17m': 18.1, '15m': 21.07, '12m': 24.92, '10m': 28.12, '6m': 50.29, '2m': 144.144 };
// Dial frequencies from the Olivia group, with the signal at 1500 Hz. Contestia has no list of its own and shares these.
const olivia = { '160m': 1.8255, '80m': 3.5815, '40m': 7.0715, '30m': 10.1415, '20m': 14.0715, '17m': 18.1015, '15m': 21.0715, '12m': 24.9215, '10m': 28.1215 };
// The WSJT-X team's suggestions with 3.2.0-rc1. They expect to change some.
const jtty = { '160m': 1.838, '80m': 3.575, '40m': 7.09, '30m': 10.14, '20m': 14.09, '17m': 18.1, '15m': 21.09, '12m': 24.92, '10m': 28.09, '6m': 50.16, '2m': 144.16 };

/** width in Hz; quiet: seconds without text that end a message; slow: a gap in the signal ends one, after `gap` seconds. */
export const MODES = {
  PSK31: { width: 31, quiet: 10, calling: psk }, PSK63: { width: 63, quiet: 10, calling: psk }, JTTY: { width: 125, quiet: 12, gap: .5, slow: true, calling: jtty },
  'Olivia 8/250': { width: 250, quiet: 25, gap: 6, slow: true, calling: olivia }, 'Olivia 8/500': { width: 500, quiet: 25, gap: 6, slow: true, calling: olivia }, 'Olivia 16/500': { width: 500, quiet: 25, gap: 6, slow: true, calling: olivia },
  'Contestia 8/250': { width: 250, quiet: 25, gap: 6, slow: true, calling: olivia }, 'Contestia 8/500': { width: 500, quiet: 25, gap: 6, slow: true, calling: olivia },
};
export const BANDS = ['160m', '80m', '40m', '30m', '20m', '17m', '15m', '12m', '10m', '6m', '2m'];
export const callingHz = (mode, band) => { const f = MODES[mode]?.calling[band]; return f ? Math.round(f * 1e6) : null; };
export const engineName = mode => mode.replace(' ', '-'), modeName = name => name.replace('-', ' ');
export const mhz = hz => (hz / 1e6).toFixed(4).replace(/0$/, '');
