'use client';

import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, AreaChart, Area,
} from 'recharts';
import { formatINR } from '@/lib/utils';

interface Point {
  label: string;
  [key: string]: string | number;
}

export interface ChartSeries {
  key: string;
  name: string;
  color: string;
}

export const MEMBER_COLORS = ['#2563EB', '#059669', '#7C3AED', '#EA580C', '#0891B2', '#DB2777'];

export function MonthlyBarChart({ data, height = 260 }: { data: Point[]; height?: number }) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} opacity={0.7} />
          <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748B' }} />
          <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(v) => v >= 1000 ? `${Math.round(v / 1000)}k` : String(v)} />
          <Tooltip
            cursor={{ fill: 'rgba(37,99,235,0.08)' }}
            contentStyle={{ borderRadius: 14, border: '1px solid #E2E8F0', background: '#FFFFFF', color: '#0F172A', fontSize: 12 }}
            formatter={(value) => [formatINR(Number(value)), 'Saved']}
          />
          <Bar dataKey="saved" fill="#2563EB" radius={[8, 8, 3, 3]} maxBarSize={38} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CumulativeAreaChart({
  data,
  series,
  height = 260,
}: {
  data: Point[];
  series?: ChartSeries[];
  height?: number;
}) {
  const activeSeries: ChartSeries[] = series && series.length > 0
    ? series
    : [
        { key: 'person1', name: 'Sunand', color: '#2563EB' },
        { key: 'person2', name: 'Sida', color: '#059669' },
      ];

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <defs>
            {activeSeries.map((s) => (
              <linearGradient key={s.key} id={`fill-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity={0.32} />
                <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} opacity={0.7} />
          <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748B' }} />
          <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(v) => v >= 1000 ? `${Math.round(v / 1000)}k` : String(v)} />
          <Tooltip
            contentStyle={{ borderRadius: 14, border: '1px solid #E2E8F0', background: '#FFFFFF', color: '#0F172A', fontSize: 12 }}
            formatter={(value, name) => [formatINR(Number(value)), String(name)]}
          />
          {activeSeries.map((s) => (
            <Area
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.name}
              stroke={s.color}
              strokeWidth={2.5}
              fill={`url(#fill-${s.key})`}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
