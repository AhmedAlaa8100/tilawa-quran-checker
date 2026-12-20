// Shared chart pieces for recharts, coloured with Astryx data tokens.
import type {ReactNode} from 'react';
import {Card} from '@astryxdesign/core/Card';
import {VStack} from '@astryxdesign/core/Stack';
import {Text} from '@astryxdesign/core/Text';

export const C = {
  ours: 'var(--color-data-categorical-green, #0B991F)',
  base: 'var(--color-data-categorical-blue, #0171E3)',
  alt: 'var(--color-data-categorical-orange, #EB6E00)',
  purple: 'var(--color-data-categorical-purple, #6B1EFD)',
  teal: 'var(--color-data-categorical-teal, #0F8A8A)',
  red: 'var(--color-data-categorical-red, #D92D20)',
  neutral: 'var(--color-data-neutral, #8A8F98)',
};
export const GRID = 'var(--color-border, rgba(5, 54, 89, 0.1))';
export const TICK = {fontSize: 12, fill: 'var(--color-text-secondary, #445564)'};
export const pctTick = (v: number) => `${Math.round(v * 100)}%`;

type Entry = {name?: string; value?: number | string; color?: string; payload?: Record<string, unknown>};

export function ChartTooltip({
  active,
  payload,
  label,
  format = v => `${(v * 100).toFixed(1)}%`,
}: {
  active?: boolean;
  payload?: Entry[];
  label?: ReactNode;
  format?: (v: number) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <Card padding={3} elevation="med">
      <VStack gap={1}>
        <Text type="label">{label}</Text>
        {payload.map((p, i) => (
          <Text key={i} type="supporting" color="secondary">
            {p.name}: {typeof p.value === 'number' ? format(p.value) : p.value}
          </Text>
        ))}
      </VStack>
    </Card>
  );
}
