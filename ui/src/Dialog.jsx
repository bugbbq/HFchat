import { Modal } from '@mantine/core';
import { useEffect } from 'react';
import { createStore } from './store.js';

/** How many dialogs are open. A dialog covers the message box, so the Stop button then shows on top of it. */
export const dialogs = createStore({ open: 0 });
export function Dialog(props) {
  useEffect(() => { if (!props.opened) return; dialogs.set({ open: dialogs.get().open + 1 }); return () => dialogs.set({ open: dialogs.get().open - 1 }); }, [props.opened]);
  // They stay at the top, so that what is under the pointer doesn't move when the height changes.
  return <Modal yOffset="8dvh" closeButtonProps={{ 'aria-label': 'Close' }} {...props} />;
}
