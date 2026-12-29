import { Group, Input, InputBase, Menu, Text } from '@mantine/core';
import { IconCheck, IconSelector } from '@tabler/icons-react';
import { GROUPS, MODES } from './modes.js';

const Item = ({ mode, name = mode, note, value, onChange }) => (
  <Menu.Item onClick={() => onChange(mode)} aria-current={mode === value || undefined} rightSection={<Group gap={6} wrap="nowrap"><Text size="xs" c="dimmed" className="num">{note ?? `${MODES[mode].wpm} wpm, ${MODES[mode].width} Hz`}</Text><IconCheck size={14} style={{ visibility: mode === value ? 'visible' : 'hidden' }} aria-label={mode === value ? 'Chosen' : undefined} /></Group>}>
    <Text size="sm" c="bright" fw={mode === value ? 600 : undefined} style={{ whiteSpace: 'nowrap' }}>{name}</Text></Menu.Item>);
/** Picks a mode: first the family, then its version, with the one most people use on top. */
export function ModeSelect({ value, onChange, label, error, ...rest }) {
  return (
    <Menu position="bottom-start" width={370} shadow="md">
      <Menu.Target><InputBase component="button" type="button" className="mode" styles={{ input: { color: 'var(--mantine-color-bright)' } }} aria-label={`Mode, ${value || 'none'}`} label={label} error={error} pointer rightSection={<IconSelector size={16} stroke={1.5} />} rightSectionPointerEvents="none" {...rest}>{value || <Input.Placeholder>Choose a mode</Input.Placeholder>}</InputBase></Menu.Target>
      <Menu.Dropdown className="modes">
        {GROUPS.map(g => { const here = g.modes.includes(value); return g.modes.length === 1 ? <Item key={g.name} mode={g.modes[0]} note={g.about} value={value} onChange={onChange} /> : (
          <Menu.Sub key={g.name} position="right-start"><Menu.Sub.Target><Menu.Sub.Item aria-current={here || undefined}>
            <Group justify="space-between" gap="md" wrap="nowrap"><Text size="sm" c="bright" fw={here ? 600 : undefined}>{g.name}</Text><Text size="xs" c="dimmed">{g.about}</Text></Group></Menu.Sub.Item></Menu.Sub.Target>
            <Menu.Sub.Dropdown className="sizes" miw={320}>
              {g.modes.map(m => <Item key={m} mode={m} name={m === g.usual ? <>{m} <Text span size="xs" c="blue">Start here</Text></> : m} value={value} onChange={onChange} />)}</Menu.Sub.Dropdown></Menu.Sub>); })}
      </Menu.Dropdown>
    </Menu>);
}
