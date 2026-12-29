import { Group, Select, Text } from '@mantine/core';
import { IconCheck } from '@tabler/icons-react';
import { GROUPS, MODES } from './modes.js';

const DATA = GROUPS.map(g => ({ group: `${g.name}: ${g.about}`, items: g.modes })), plain = s => s.toLowerCase().replace(/[\s/-]/g, '');
// "mfsk16", "thor 16" and "olivia" all find their modes, and so does a word from a group's description.
const find = ({ options, search }) => { const q = plain(search); return options.map(g => (plain(g.group).includes(q) ? g : { ...g, items: g.items.filter(o => plain(o.label).includes(q)) })).filter(g => g.items.length); };
const option = ({ option: { value }, checked }) => (
  <Group justify="space-between" gap="xs" wrap="nowrap" w="100%"><Text size="sm" fw={checked ? 600 : undefined}>{value}</Text>
    <Group gap={6} wrap="nowrap"><Text size="xs" c="dimmed" className="num">{MODES[value].wpm} wpm, {MODES[value].width} Hz</Text><IconCheck size={14} style={{ visibility: checked ? 'visible' : 'hidden' }} /></Group></Group>);
/** Picks a mode, from a list grouped by family that can be searched. */
export const ModeSelect = props => <Select data={DATA} filter={find} searchable selectFirstOptionOnChange allowDeselect={false} nothingFoundMessage="No such mode" renderOption={option} maxDropdownHeight={420} comboboxProps={{ width: 300, position: 'bottom-start', shadow: 'md' }} onFocus={e => e.currentTarget.select()} {...props} />;
