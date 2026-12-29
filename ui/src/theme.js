import { createTheme } from '@mantine/core';
// Mantine's own theme, with the shades moved where its text would miss the contrast people need to read it (WCAG AA, 4.5 to 1).
export const theme = createTheme({ primaryShade: { light: 8, dark: 8 } });
const solid = names => Object.fromEntries(names.flatMap(([n, s]) => [[`--mantine-color-${n}-filled`, `var(--mantine-color-${n}-${s})`], [`--mantine-color-${n}-filled-hover`, `var(--mantine-color-${n}-${s === 9 ? 8 : 9})`]]));
// The text of light chips and buttons, darker than Mantine's in light mode.
const deep = names => Object.fromEntries(names.map(n => [`--mantine-color-${n}-light-color`, `color-mix(in srgb, var(--mantine-color-${n}-9) 65%, black)`]));
export const variables = () => ({
  variables: {},
  light: { '--mantine-color-dimmed': 'var(--mantine-color-gray-7)', '--mantine-color-placeholder': 'var(--mantine-color-gray-6)', '--mantine-color-error': 'var(--mantine-color-red-9)', '--mantine-color-red-text': 'var(--mantine-color-red-9)', ...solid([['red', 9], ['teal', 9]]), ...deep(['red', 'orange', 'yellow', 'lime', 'green', 'teal', 'cyan', 'blue', 'indigo', 'violet', 'grape', 'pink', 'gray']) },
  dark: { '--mantine-color-dimmed': 'var(--mantine-color-dark-1)', '--mantine-color-placeholder': 'var(--mantine-color-dark-2)', '--mantine-color-error': 'var(--mantine-color-red-4)', '--mantine-color-red-text': 'var(--mantine-color-red-4)', '--mantine-color-anchor': 'var(--mantine-color-blue-4)', ...solid([['red', 9]]) },
});

// The 8-bit look, in the colours of an old game console. Its fonts are Press Start 2P and VT323, both under the SIL Open Font License.
const retro = (a, b, c, d) => [a, a, a, b, b, b, c, c, c, d];
export const retroTheme = createTheme({
  ...theme, fontFamily: '"VT323", monospace', fontFamilyMonospace: '"Press Start 2P", monospace', headings: { fontFamily: '"Press Start 2P", monospace' }, defaultRadius: 0,
  radius: { xs: '0', sm: '0', md: '0', lg: '0', xl: '0' }, fontSizes: { xs: '16px', sm: '18px', md: '20px', lg: '22px', xl: '24px' }, lineHeights: { xs: '1.2', sm: '1.2', md: '1.25', lg: '1.3', xl: '1.3' },
  colors: { blue: retro('#d4ecfc', '#6cb8fc', '#0058d8', '#0040a0'), red: retro('#fcd8d0', '#fc9078', '#c82000', '#a81000'), dark: ['#fcfcfc', '#d0d0e0', '#a8a8c0', '#7878a0', '#585888', '#404068', '#202048', '#101030', '#080818', '#000000'], gray: ['#fcfcfc', '#ececec', '#d8d8d8', '#bcbcbc', '#a0a0a0', '#787878', '#606060', '#484848', '#303030', '#101010'] },
});
