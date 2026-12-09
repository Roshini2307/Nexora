'use client';

import React from 'react';
import Link from 'next/link';
import { FolderKanban, Layers, MessageSquare } from 'lucide-react';
import { ProgressBar, UserAvatar } from '@/components/ui/feedback';
import { Select } from '@/components/ui/input';
import { TaskPriorityBadge, TaskStatusBadge } from '@/components/ui/status-badge';
import { cn, formatDate } from '@/lib/utils';
import type { TaskRecord, TaskStatus } from '@/types/nexora';

export function TaskListTable({
  tasks,
  onStatusChange,
  showProjectColumn = true,
}: {
  tasks: TaskRecord[];
  onStatusChange?: (taskId: string, nextStatus: TaskStatus) => void;
  showProjectColumn?: boolean;
}) {
  return (
    <div className="nexora-surface overflow-hidden p-0">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-blue-400/20 bg-[#040C24]/90 text-xs uppercase tracking-wider text-nexora-textMuted">
            <tr>
              <th className="px-4 py-3.5 font-semibold">Task</th>
              {showProjectColumn && (
                <th className="px-4 py-3.5 font-semibold">Context</th>
              )}
              <th className="px-4 py-3.5 font-semibold">Assignee</th>
              <th className="px-4 py-3.5 font-semibold">Priority</th>
              <th className="px-4 py-3.5 font-semibold">Status</th>
              <th className="px-4 py-3.5 font-semibold min-w-[140px]">Progress</th>
              <th className="px-4 py-3.5 font-semibold">Due Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-blue-400/10">
            {tasks.map((task) => {
              const isOverdue =
                task.dueDate &&
                new Date(task.dueDate).getTime() < Date.now() &&
                task.status !== 'DONE';

              return (
                <tr
                  key={task.id}
                  className="transition-colors hover:bg-blue-500/[0.08]"
                >
                  <td className="px-4 py-3.5">
                    <Link
                      href={`/tasks/${task.id}`}
                      className="font-semibold text-white hover:text-nexora-brightBlue block"
                    >
                      {task.title}
                    </Link>
                    {task._count && (
                      <div className="mt-1 flex items-center gap-3 text-[11px] text-nexora-textMuted">
                        <span>{task._count.dailyUpdates} updates</span>
                        {task._count.comments > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <MessageSquare className="h-3 w-3" />
                            {task._count.comments}
                          </span>
                        )}
                      </div>
                    )}
                  </td>

                  {showProjectColumn && (
                    <td className="px-4 py-3.5">
                      {task.project ? (
                        <Link
                          href={`/projects/${task.project.id}`}
                          className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/15 border border-blue-400/30 px-2.5 py-1 text-xs font-medium text-blue-200 hover:bg-blue-500/25"
                        >
                          <FolderKanban className="h-3.5 w-3.5" />
                          {task.project.name}
                        </Link>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 border border-indigo-400/30 px-2.5 py-1 text-xs font-medium text-indigo-200">
                          <Layers className="h-3.5 w-3.5" />
                          Independent
                        </span>
                      )}
                    </td>
                  )}

                  <td className="px-4 py-3.5">
                    {task.assignedTo ? (
                      <div className="flex items-center gap-2">
                        <UserAvatar
                          name={task.assignedTo.name}
                          avatarUrl={task.assignedTo.avatarUrl}
                          size="sm"
                        />
                        <span className="text-xs text-nexora-textSecondary">
                          {task.assignedTo.name}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs text-nexora-textMuted">Unassigned</span>
                    )}
                  </td>

                  <td className="px-4 py-3.5">
                    <TaskPriorityBadge priority={task.priority} />
                  </td>

                  <td className="px-4 py-3.5">
                    {onStatusChange ? (
                      <Select
                        aria-label={`Status for ${task.title}`}
                        value={task.status}
                        onChange={(e) =>
                          onStatusChange(task.id, e.target.value as TaskStatus)
                        }
                        className="h-8 w-36 text-xs"
                      >
                        <option value="TODO">To Do</option>
                        <option value="IN_PROGRESS">In Progress</option>
                        <option value="IN_REVIEW">In Review</option>
                        <option value="BLOCKED">Blocked</option>
                        <option value="DONE">Done</option>
                      </Select>
                    ) : (
                      <TaskStatusBadge status={task.status} />
                    )}
                  </td>

                  <td className="px-4 py-3.5">
                    <ProgressBar value={task.progress} showLabel />
                  </td>

                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span
                      className={cn(
                        'text-xs',
                        isOverdue
                          ? 'text-rose-300 font-semibold'
                          : 'text-nexora-textSecondary',
                      )}
                    >
                      {formatDate(task.dueDate)}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
