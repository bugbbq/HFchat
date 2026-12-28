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
