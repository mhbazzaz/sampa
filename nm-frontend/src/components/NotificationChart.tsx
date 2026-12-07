import type { ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { Card, CardHeader } from '@/components/Card';

export const OUTCOME_SERIES = [
  { key: 'succeeded', label: 'Succeeded', color: '#059669' },
  { key: 'failed', label: 'Failed', color: '#dc2626' },
];

interface Props {
  title: string;
  subtitle: string;
  data: Record<string, string | number>[];
  categoryKey: string;
  series: { key: string; label: string; color: string }[];
  direction?: 'horizontal' | 'vertical';
  stacked?: boolean;
  formatCategory?: (value: string) => string;
  action?: ReactNode;
}

export function NotificationChart({
  title,
  subtitle,
  data,
  categoryKey,
  series,
  direction = 'horizontal',
  stacked = false,
  formatCategory,
  action,
}: Props) {
  const horizontal = direction === 'horizontal';
  const hasData = data.some((row) => series.some(({ key }) => Number(row[key]) > 0));

  return (
    <Card>
      <CardHeader title={title} subtitle={subtitle} action={action} />
      <div className="p-3 sm:p-5" role="group" aria-label={title}>
        {hasData ? (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart
              data={data}
              layout={direction}
              margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
            >
              <CartesianGrid
                stroke="#e2e8f0"
                strokeDasharray="3 3"
                vertical={!horizontal}
                horizontal={horizontal}
              />
              {horizontal ? (
                <>
                  <XAxis
                    dataKey={categoryKey}
                    tickFormatter={formatCategory}
                    minTickGap={20}
                    tick={{ fontSize: 11 }}
                  />
                  <YAxis width={42} allowDecimals={false} tick={{ fontSize: 11 }} />
                </>
              ) : (
                <>
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis
                    type="category"
                    dataKey={categoryKey}
                    width={110}
                    tickFormatter={formatCategory}
                    tick={{ fontSize: 11 }}
                  />
                </>
              )}
              <Tooltip />
              {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
              {series.map(({ key, label, color }) => (
                <Bar
                  key={key}
                  dataKey={key}
                  name={label}
                  fill={color}
                  stackId={stacked ? 'total' : undefined}
                  maxBarSize={32}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <p className="flex h-[280px] items-center justify-center text-sm text-slate-500">
            No matching activity
          </p>
        )}
      </div>
    </Card>
  );
}
