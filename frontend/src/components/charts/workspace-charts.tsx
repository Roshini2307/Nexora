'use client';

import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const STATUS_COLORS: Record<string, string> = {
  TODO: '#637CA6',
  IN_PROGRESS: '#4B7BF5',
  IN_REVIEW: '#8B5CF6',
  BLOCKED: '#EF4444',
  DONE: '#2AD88B',
};

const STATUS_LABELS: Record<string, string> = {
  TODO: 'To Do',
  IN_PROGRESS: 'In Progress',
  IN_REVIEW: 'In Review',
  BLOCKED: 'Blocked',
  DONE: 'Done',
};

const TOOLTIP_STYLE = {
  contentStyle: {
    backgroundColor: '#071436',
    border: '1px solid rgba(96, 165, 250, 0.42)',
    borderRadius: '14px',
    color: '#FFFFFF',
    fontSize: '12px',
    boxShadow: '0 14px 32px rgba(1, 4, 16, 0.8)',
  },
  itemStyle: { color: '#FFFFFF', fontWeight: 600 },
  labelStyle: { color: '#7EB2FF', marginBottom: '2px' },
};

export function TaskStatusChart({
  data,
}: {
  data: Array<{ status: string; count: number }>;
}) {
  const formatted = data.map((d) => ({
    ...d,
    label: STATUS_LABELS[d.status] ?? d.status,
    fill: STATUS_COLORS[d.status] ?? '#4B7BF5',
  }));

  return (
    <div className="h-60 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={formatted} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(96,150,255,0.10)" />
          <XAxis
            dataKey="label"
            stroke="#637CA6"
            fontSize={11}
            tickLine={false}
          />
          <YAxis
            stroke="#637CA6"
            fontSize={11}
            allowDecimals={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: 'rgba(75, 123, 245, 0.10)' }}
            contentStyle={TOOLTIP_STYLE.contentStyle}
            itemStyle={TOOLTIP_STYLE.itemStyle}
            labelStyle={TOOLTIP_STYLE.labelStyle}
          />
          <Bar dataKey="count" name="Tasks" radius={[10, 10, 0, 0]} isAnimationActive={false}>
            {formatted.map((entry) => (
              <Cell key={entry.status} fill={entry.fill} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const PRIORITY_COLORS: Record<string, string> = {
  LOW: '#2AD88B',
  MEDIUM: '#4B7BF5',
  HIGH: '#F59E0B',
  URGENT: '#EF4444',
};

export function PriorityDonutChart({
  data,
}: {
  data: Array<{ priority: string; count: number }>;
}) {
  const filtered = data.filter((d) => d.count > 0);
  const display = filtered.length > 0 ? filtered : [{ priority: 'NONE', count: 1 }];

  return (
    <div className="h-60 w-full flex items-center justify-center">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={display}
            dataKey="count"
            nameKey="priority"
            cx="50%"
            cy="46%"
            innerRadius={50}
            outerRadius={76}
            paddingAngle={3}
            isAnimationActive={false}
          >
            {display.map((entry) => (
              <Cell
                key={entry.priority}
                fill={PRIORITY_COLORS[entry.priority] ?? '#1E3A8A'}
                stroke="rgba(3,10,30,0.9)"
              />
            ))}
          </Pie>
          <Tooltip
            contentStyle={TOOLTIP_STYLE.contentStyle}
            itemStyle={TOOLTIP_STYLE.itemStyle}
            labelStyle={TOOLTIP_STYLE.labelStyle}
          />
          <Legend
            verticalAlign="bottom"
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: '11px', color: '#98AFD6' }}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function WorkVelocityAreaChart({
  data,
}: {
  data: Array<{ label: string; count: number }>;
}) {
  return (
    <div className="h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="flowBlueArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4B7BF5" stopOpacity={0.45} />
              <stop offset="100%" stopColor="#071436" stopOpacity={0.0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(96,150,255,0.10)" />
          <XAxis dataKey="label" stroke="#637CA6" fontSize={11} tickLine={false} />
          <YAxis stroke="#637CA6" fontSize={11} allowDecimals={false} tickLine={false} />
          <Tooltip
            contentStyle={TOOLTIP_STYLE.contentStyle}
            itemStyle={TOOLTIP_STYLE.itemStyle}
            labelStyle={TOOLTIP_STYLE.labelStyle}
          />
          <Area
            type="monotone"
            dataKey="count"
            name="Items"
            stroke="#6E9BFF"
            strokeWidth={2.2}
            fill="url(#flowBlueArea)"
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
