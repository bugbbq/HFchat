import { ActionIcon, Group, Loader, Select } from '@mantine/core';
import { IconRefresh } from '@tabler/icons-react';
import { useEffect } from 'react';
import { ask, createStore, settings, useStore } from './store.js';

/** The World Radio League logbooks the saved key can write to. list is null until they have been read. */
export const wrl = createStore({ list: null, busy: false, problem: '' });
export async function loadLogbooks() {
  if (wrl.get().busy) return;
  wrl.set({ busy: true, problem: '' });
  try {
    const list = await ask('logbooks'), now = settings.get().wrlBook, same = list.find(b => b.id === now?.id);
    wrl.set({ list, busy: false, problem: list.length ? '' : 'This account has no open logbook. Create one on worldradioleague.com, then refresh.' });
    // Keep the choice while it exists; with only one logbook there is nothing to choose.
    settings.set({ wrlBook: same ?? (list.length === 1 ? list[0] : null) });
  } catch (e) { wrl.set({ busy: false, problem: e.message }); }
}
export function forgetLogbooks() { wrl.set({ list: null, problem: '' }); settings.set({ wrlBook: null }); }

export function WrlLogbook({ value, onChange, error, ...rest }) {
  const { list, busy, problem } = useStore(wrl, s => s), known = list ?? (value ? [value] : []);
  useEffect(() => { if (!wrl.get().list) loadLogbooks(); }, []);
  return (
    <Select label="World Radio League logbook" placeholder={busy ? 'Reading your logbooks' : 'Choose a logbook'} data={known.map(b => ({ value: b.id, label: b.name }))} value={known.some(b => b.id === value?.id) ? value.id : null} error={error || problem || null}
      allowDeselect={false} searchable={known.length > 8} nothingFoundMessage="No logbook with that name" disabled={!known.length} onChange={id => onChange(known.find(b => b.id === id) ?? null)} inputContainer={input => <Group gap="xs" wrap="nowrap" align="flex-end"><div style={{ flex: 1 }}>{input}</div>
        <ActionIcon variant="default" size="input-sm" aria-label="Refresh the list of logbooks" title="Refresh the list" onClick={loadLogbooks} disabled={busy}>{busy ? <Loader size="xs" /> : <IconRefresh size={16} stroke={1.5} />}</ActionIcon></Group>} {...rest} />);
}
