import '@mantine/core/styles.css';
import '@mantine/notifications/styles.css';
import './style.css';
import { MantineProvider, createTheme } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';
import { start } from './receiver.js';
import { settings, useStore } from './store.js';

const theme = createTheme({
  primaryColor: 'amber', primaryShade: { light: 8, dark: 4 }, autoContrast: true, defaultRadius: 'sm', cursorType: 'pointer',
  fontFamily: 'system-ui, "Segoe UI", sans-serif', fontFamilyMonospace: '"JetBrains Mono", Consolas, monospace', headings: { fontFamily: '"JetBrains Mono", Consolas, monospace', fontWeight: '800' },
  colors: {
    amber: ['#fff6e3', '#ffeccb', '#ffd899', '#ffc562', '#ffb432', '#f5a31c', '#dd8f10', '#b87206', '#955500', '#7a4500'],
    dark: ['#e8eef4', '#b3c0cd', '#93a2b2', '#64748b', '#334155', '#253244', '#182130', '#0f151d', '#0b1017', '#070a0e'],
  },
});
function Root() {
  const look = useStore(settings, s => s.look);
  return <MantineProvider theme={theme} forceColorScheme={look === 'light' ? 'light' : 'dark'}><Notifications position="top-right" /><App /></MantineProvider>;
}
createRoot(document.getElementById('root')).render(<Root />);
start();
