import '@mantine/core/styles.css';
import '@mantine/notifications/styles.css';
import '@fontsource/vt323/latin-400.css';
import '@fontsource/press-start-2p/latin-400.css';
import './style.css';
import './retro.css';
import { MantineProvider } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';
import { start } from './receiver.js';
import './following.js';
import { startSpots } from './spots.js';
import { useLook, useRetro } from './store.js';
import { retroTheme, theme, variables } from './theme.js';

function Root() {
  const look = useLook(), retro = useRetro(); useLayoutEffect(() => { document.documentElement.toggleAttribute('data-retro', retro); }, [retro]);
  return <MantineProvider theme={retro ? retroTheme : theme} cssVariablesResolver={variables} forceColorScheme={look}><Notifications position="top-right" /><App /></MantineProvider>;
}
createRoot(document.getElementById('root')).render(<Root />);
start(); startSpots();
