'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { Calendar, FolderKanban, GripVertical, Layers, MessageSquare } from 'lucide-react';
import { ProgressBar, UserAvatar } from '@/components/ui/feedback';
import { TaskPriorityBadge, TaskStatusBadge } from '@/components/ui/status-badge';
import { cn, formatDate } from '@/lib/utils';
import type { TaskRecord, TaskStatus } from '@/types/nexora';

const COLUMNS: Array<{ status: TaskStatus; label: string }> = [
  { status: 'TODO', label: 'To Do' },
  { status: 'IN_PROGRESS', label: 'In Progress' },
  { status: 'IN_REVIEW', label: 'In Review' },
  { status: 'BLOCKED', label: 'Blocked' },
  { status: 'DONE', label: 'Done' },
];

function TaskKanbanCard({
  task,
  isOverlay = false,
}: {
  task: TaskRecord;
  isOverlay?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
    data: { task },
  });

  const style = transform
    ? { transform: CSS.Translate.toString(transform) }
    : undefined;

  const isOverdue =
    task.dueDate &&
    new Date(task.dueDate).getTime() < Date.now() &&
    task.status !== 'DONE';

  return (
    <div
      ref={isOverlay ? undefined : setNodeRef}
      style={isOverlay ? undefined : style}
      className={cn(
        'group rounded-2xl border border-blue-400/20 bg-gradient-to-br from-[#0F2C6B]/80 to-[#07163B]/92 p-3.5 shadow-[0_14px_30px_-14px_rgba(1,4,16,0.85),inset_0_1px_0_rgba(147,197,253,0.16)] transition hover:border-blue-300/45',
        isDragging && !isOverlay && 'opacity-40',
        isOverlay && 'border-blue-300/70 shadow-nexora-glow',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <TaskPriorityBadge priority={task.priority} />
        <button
          type="button"
          aria-label={`Drag ${task.title}`}
          {...(isOverlay ? {} : { ...attributes, ...listeners })}
          className="rounded-lg p-1 text-nexora-textMuted hover:bg-blue-500/15 hover:text-white cursor-grab active:cursor-grabbing"
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>
      </div>

      <Link
        href={`/tasks/${task.id}`}
        className="mt-2 block text-sm font-semibold text-white hover:text-nexora-brightBlue line-clamp-2"
      >
        {task.title}
      </Link>

      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-nexora-textSecondary">
        {task.project ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/15 border border-blue-400/30 px-2 py-0.5 text-blue-200">
            <FolderKanban className="h-3 w-3" />
            {task.project.name}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 border border-indigo-400/30 px-2 py-0.5 text-indigo-200">
            <Layers className="h-3 w-3" />
            Independent
          </span>
        )}
      </div>

      <div className="mt-3">
        <ProgressBar value={task.progress} showLabel />
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 pt-2.5 border-t border-blue-400/15">
        <div className="flex items-center gap-2 min-w-0">
          {task.assignedTo ? (
            <>
              <UserAvatar
                name={task.assignedTo.name}
                avatarUrl={task.assignedTo.avatarUrl}
                size="sm"
              />
              <span className="truncate text-xs text-nexora-textSecondary">
                {task.assignedTo.name.split(' ')[0]}
              </span>
            </>
          ) : (
            <span className="text-xs text-nexora-textMuted">Unassigned</span>
          )}
        </div>

        <div className="flex items-center gap-2.5 text-[11px] text-nexora-textMuted">
          {task._count && task._count.comments > 0 && (
            <span className="inline-flex items-center gap-1">
              <MessageSquare className="h-3 w-3" />
              {task._count.comments}
            </span>
          )}
          {task.dueDate && (
            <span
              className={cn(
                'inline-flex items-center gap-1',
                isOverdue && 'text-rose-300 font-medium',
              )}
            >
              <Calendar className="h-3 w-3" />
              {formatDate(task.dueDate)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function KanbanColumn({
  status,
  label,
  tasks,
}: {
  status: TaskStatus;
  label: string;
  tasks: TaskRecord[];
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex min-w-[270px] flex-1 flex-col rounded-[20px] border bg-[#040C24]/80 p-3 transition-colors',
        isOver
          ? 'border-blue-400/60 bg-[#0D265C]/45'
          : 'border-blue-400/20',
      )}
    >
      <div className="mb-3 flex items-center justify-between px-1">
        <TaskStatusBadge status={status} />
        <span className="rounded-full bg-blue-500/15 border border-blue-400/25 px-2.5 py-0.5 text-xs font-semibold text-blue-100 tabular-nums">
          {tasks.length}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-3 min-h-[160px]">
        {tasks.length === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-blue-400/20 p-4 text-xs text-nexora-textMuted">
            Drop tasks into {label}
          </div>
        ) : (
          tasks.map((task) => <TaskKanbanCard key={task.id} task={task} />)
        )}
      </div>
    </div>
  );
}

export function TaskBoard({
  tasks,
  onStatusChange,
}: {
  tasks: TaskRecord[];
  onStatusChange: (taskId: string, nextStatus: TaskStatus) => void;
}) {
  const [activeTask, setActiveTask] = useState<TaskRecord | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  function handleDragStart(event: DragStartEvent) {
    const task = tasks.find((t) => t.id === event.active.id);
    if (task) setActiveTask(task);
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveTask(null);
    const { active, over } = event;
    if (!over) return;
    const taskId = String(active.id);
    const nextStatus = String(over.id) as TaskStatus;
    const current = tasks.find((t) => t.id === taskId);
    if (current && current.status !== nextStatus) {
      onStatusChange(taskId, nextStatus);
    }
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="flex gap-4 overflow-x-auto pb-3">
        {COLUMNS.map((col) => (
          <KanbanColumn
            key={col.status}
            status={col.status}
            label={col.label}
            tasks={tasks.filter((t) => t.status === col.status)}
          />
        ))}
      </div>

      <DragOverlay>
        {activeTask ? <TaskKanbanCard task={activeTask} isOverlay /> : null}
      </DragOverlay>
    </DndContext>
  );
}
