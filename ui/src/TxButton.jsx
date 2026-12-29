import { Button } from '@mantine/core';
import { IconPlayerStopFilled } from '@tabler/icons-react';
import { useStore } from './store.js';
import { stop, tx } from './transmit.js';

/** A button that sends. While what it started is going out, it is a Stop button. `from` is what it passes on as the sender. */
export function TxButton({ from, children, onClick, disabled, leftSection, variant, size, title, onContextMenu, during, ...rest }) {
  const on = useStore(tx, s => s.phase !== 'idle' && s.from === from), stopping = useStore(tx, s => s.phase === 'stopping'), busy = useStore(tx, s => s.phase !== 'idle');
  if (on) return <Button size={size} color="red" onClick={stop} disabled={stopping} title="Stop sending" leftSection={<IconPlayerStopFilled size={14} />} data-stop {...rest} aria-label={undefined}>Stop</Button>;
  return <Button size={size} variant={variant} title={title} leftSection={leftSection} onClick={onClick} onContextMenu={onContextMenu} disabled={disabled || (busy && !during)} {...rest}>{children}</Button>;
}
