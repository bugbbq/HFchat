import '@mantine/core/styles.css';
import '@mantine/notifications/styles.css';
import './style.css';
import { MantineProvider } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';
import { start } from './receiver.js';
import { useLook } from './store.js';
import { theme, variables } from './theme.js';

const Root = () => <MantineProvider theme={theme} cssVariablesResolver={variables} forceColorScheme={useLook()}><Notifications position="top-right" /><App /></MantineProvider>;
createRoot(document.getElementById('root')).render(<Root />);
start();
