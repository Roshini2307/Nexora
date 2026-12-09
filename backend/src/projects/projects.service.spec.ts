import { ProjectStatus, TaskStatus } from '@prisma/client';
import { computeProjectMetrics } from './projects.service';

describe('computeProjectMetrics', () => {
  const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const pastDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);

  it('computes ON_TRACK when tasks are healthy and averages progress', () => {
    const result = computeProjectMetrics(
      { status: ProjectStatus.ACTIVE, dueDate: futureDate, progress: 0 },
      [
        { status: TaskStatus.DONE, dueDate: futureDate, progress: 100 },
        { status: TaskStatus.IN_PROGRESS, dueDate: futureDate, progress: 50 },
      ],
    );
    expect(result.health).toBe('ON_TRACK');
    expect(result.stats.computedProgress).toBe(75);
    expect(result.stats.completedTasks).toBe(1);
    expect(result.stats.totalTasks).toBe(2);
  });

  it('computes AT_RISK when an active task is blocked or overdue (<= 30%)', () => {
    const result = computeProjectMetrics(
      { status: ProjectStatus.ACTIVE, dueDate: futureDate, progress: 0 },
      [
        { status: TaskStatus.DONE, dueDate: futureDate, progress: 100 },
        { status: TaskStatus.DONE, dueDate: futureDate, progress: 100 },
        { status: TaskStatus.DONE, dueDate: futureDate, progress: 100 },
        { status: TaskStatus.BLOCKED, dueDate: futureDate, progress: 20 },
      ],
    );
    expect(result.health).toBe('AT_RISK');
    expect(result.stats.blockedTasks).toBe(1);
  });

  it('computes OFF_TRACK when project is past due date or > 30% tasks blocked/overdue', () => {
    const result = computeProjectMetrics(
      { status: ProjectStatus.ACTIVE, dueDate: pastDate, progress: 40 },
      [
        { status: TaskStatus.IN_PROGRESS, dueDate: pastDate, progress: 40 },
        { status: TaskStatus.BLOCKED, dueDate: futureDate, progress: 10 },
      ],
    );
    expect(result.health).toBe('OFF_TRACK');
    expect(result.stats.overdueTasks).toBe(1);
  });
});
