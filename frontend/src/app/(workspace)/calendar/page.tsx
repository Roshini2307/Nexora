'use client';

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarGrid, type CalendarItem } from '@/components/calendar/calendar-grid';
import { Skeleton } from '@/components/ui/feedback';
import { Select } from '@/components/ui/input';
import { apiFetch } from '@/lib/api';
import type { ProjectRecord, TaskRecord } from '@/types/nexora';

export default function CalendarPage() {
  const [typeFilter, setTypeFilter] = useState('');

  const { data: tasks = [], isLoading: loadingTasks } = useQuery({
    queryKey: ['tasks', 'calendar'],
    queryFn: () => apiFetch<TaskRecord[]>('/tasks'),
  });

  const { data: projects = [], isLoading: loadingProjects } = useQuery({
    queryKey: ['projects', 'calendar'],
    queryFn: () => apiFetch<ProjectRecord[]>('/projects'),
  });

  const items = useMemo<CalendarItem[]>(() => {
    const out: CalendarItem[] = [];

    for (const t of tasks) {
      if (!t.dueDate) continue;
      if (typeFilter === 'PROJECT' && t.taskType !== 'PROJECT') continue;
      if (typeFilter === 'INDEPENDENT' && t.taskType !== 'INDEPENDENT') continue;
      if (typeFilter === 'MILESTONE') continue;

      out.push({
        id: t.id,
        title: t.title,
        date: t.dueDate,
        kind: 'TASK',
        href: `/tasks/${t.id}`,
        status: t.status,
        isIndependent: t.taskType === 'INDEPENDENT',
      });
    }

    if (!typeFilter || typeFilter === 'MILESTONE' || typeFilter === 'PROJECT') {
      for (const p of projects) {
        if (p.dueDate) {
          out.push({
            id: p.id,
            title: `Project Due: ${p.name}`,
            date: p.dueDate,
            kind: 'PROJECT',
            href: `/projects/${p.id}`,
            status: p.status,
          });
        }
      }
    }

    return out;
  }, [tasks, projects, typeFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-nexora-text">
            Schedule &amp; Deadlines
          </h1>
          <p className="mt-1 text-sm text-nexora-textSecondary">
            Monthly and weekly calendar across project tasks, independent tasks, and project deadlines.
          </p>
        </div>

        <Select
          aria-label="Filter calendar items"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="w-48"
        >
          <option value="">All Items</option>
          <option value="PROJECT">Project Tasks &amp; Deadlines</option>
          <option value="INDEPENDENT">Independent Tasks</option>
          <option value="MILESTONE">Project Deadlines</option>
        </Select>
      </div>

      {loadingTasks || loadingProjects ? (
        <Skeleton className="h-[520px]" />
      ) : (
        <CalendarGrid items={items} />
      )}
    </div>
  );
}
