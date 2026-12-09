import { randomBytes, scryptSync } from 'node:crypto';
import {
  DailyUpdateReviewStatus,
  DependencyType,
  MembershipStatus,
  MilestoneStatus,
  NotificationType,
  PrismaClient,
  ProjectRole,
  ProjectStatus,
  SubtaskStatus,
  TaskPriority,
  TaskStatus,
  TaskType,
  WorkspaceRole,
} from '../../backend/node_modules/.prisma/client';

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

async function main(): Promise<void> {
  console.log('Seeding Nexora PostgreSQL database...');

  const existingWorkspace = await prisma.workspace.findUnique({
    where: { slug: 'nexora-core' },
  });

  if (existingWorkspace) {
    console.log('Seed already applied (workspace nexora-core exists). Skipping.');
    return;
  }

  const admin = await prisma.user.create({
    data: {
      name: 'Aria Vance',
      email: 'admin@nexora.local',
      passwordHash: hashPassword('NexoraAdmin!2026'),
      jobTitle: 'Workspace Administrator',
      preferences: { theme: 'dark', compactMode: false, emailDigests: true },
    },
  });

  const manager = await prisma.user.create({
    data: {
      name: 'Devon Mercer',
      email: 'manager@nexora.local',
      passwordHash: hashPassword('NexoraManager!2026'),
      jobTitle: 'Engineering & Delivery Manager',
      preferences: { theme: 'dark', compactMode: false, emailDigests: true },
    },
  });

  const elena = await prisma.user.create({
    data: {
      name: 'Elena Rostova',
      email: 'elena@nexora.local',
      passwordHash: hashPassword('NexoraUser!2026'),
      jobTitle: 'Senior Full-Stack Engineer',
      preferences: { theme: 'dark', compactMode: false, emailDigests: true },
    },
  });

  const marcus = await prisma.user.create({
    data: {
      name: 'Marcus Sterling',
      email: 'marcus@nexora.local',
      passwordHash: hashPassword('NexoraUser!2026'),
      jobTitle: 'Product Designer & QA Specialist',
      preferences: { theme: 'dark', compactMode: false, emailDigests: true },
    },
  });

  const workspace = await prisma.workspace.create({
    data: {
      name: 'Nexora Operations',
      slug: 'nexora-core',
      createdById: admin.id,
      settings: {
        tagline: 'Work smarter. Move forward.',
        defaultTimezone: 'UTC',
        requireDailyUpdateReview: true,
      },
    },
  });

  await prisma.workspaceMember.createMany({
    data: [
      {
        workspaceId: workspace.id,
        userId: admin.id,
        role: WorkspaceRole.ADMIN,
        status: MembershipStatus.ACTIVE,
      },
      {
        workspaceId: workspace.id,
        userId: manager.id,
        role: WorkspaceRole.MANAGER,
        status: MembershipStatus.ACTIVE,
      },
      {
        workspaceId: workspace.id,
        userId: elena.id,
        role: WorkspaceRole.EMPLOYEE,
        status: MembershipStatus.ACTIVE,
      },
      {
        workspaceId: workspace.id,
        userId: marcus.id,
        role: WorkspaceRole.EMPLOYEE,
        status: MembershipStatus.ACTIVE,
      },
    ],
  });

  const now = new Date();
  const dayMs = 24 * 60 * 60 * 1000;
  const daysFromNow = (d: number) => new Date(now.getTime() + d * dayMs);

  const projectAlpha = await prisma.project.create({
    data: {
      workspaceId: workspace.id,
      name: 'Aurora Telemetry Portal',
      description:
        'Next-generation real-time operations telemetry dashboard, ingestion pipeline, and client workspace rollout.',
      managerId: manager.id,
      startDate: daysFromNow(-14),
      dueDate: daysFromNow(21),
      status: ProjectStatus.ACTIVE,
      progress: 58,
    },
  });

  const projectBeta = await prisma.project.create({
    data: {
      workspaceId: workspace.id,
      name: 'Q4 Security & SOC2 Readiness',
      description:
        'Access control hardening, audit logging verification, and automated backup restoration drills.',
      managerId: manager.id,
      startDate: daysFromNow(-7),
      dueDate: daysFromNow(10),
      status: ProjectStatus.ACTIVE,
      progress: 35,
    },
  });

  await prisma.projectMember.createMany({
    data: [
      { projectId: projectAlpha.id, userId: manager.id, projectRole: ProjectRole.OWNER },
      { projectId: projectAlpha.id, userId: elena.id, projectRole: ProjectRole.EDITOR },
      { projectId: projectAlpha.id, userId: marcus.id, projectRole: ProjectRole.EDITOR },
      { projectId: projectBeta.id, userId: manager.id, projectRole: ProjectRole.OWNER },
      { projectId: projectBeta.id, userId: elena.id, projectRole: ProjectRole.EDITOR },
      { projectId: projectBeta.id, userId: admin.id, projectRole: ProjectRole.VIEWER },
    ],
  });

  const m1 = await prisma.milestone.create({
    data: {
      projectId: projectAlpha.id,
      name: 'Core Ingestion & Auth Architecture',
      description: 'Establish authenticated API endpoints, schemas, and telemetry collector.',
      startDate: daysFromNow(-14),
      dueDate: daysFromNow(-1),
      status: MilestoneStatus.IN_PROGRESS,
    },
  });

  const m2 = await prisma.milestone.create({
    data: {
      projectId: projectAlpha.id,
      name: 'Dark Glass UI & Interactive Charts',
      description: 'Deliver responsive workspace views, Kanban board, and executive charts.',
      startDate: daysFromNow(0),
      dueDate: daysFromNow(14),
      status: MilestoneStatus.IN_PROGRESS,
    },
  });

  const m3 = await prisma.milestone.create({
    data: {
      projectId: projectBeta.id,
      name: 'Audit & Permission Verification',
      description: 'Verify RBAC guards, CSRF checks, and backup procedures.',
      startDate: daysFromNow(-7),
      dueDate: daysFromNow(7),
      status: MilestoneStatus.AT_RISK,
    },
  });

  const task1 = await prisma.task.create({
    data: {
      workspaceId: workspace.id,
      projectId: projectAlpha.id,
      milestoneId: m1.id,
      taskType: TaskType.PROJECT,
      title: 'Implement PostgreSQL session store & RBAC guards',
      description:
        'Build HttpOnly cookie session tracking with CSRF validation and role-based route protection.',
      assignedById: manager.id,
      assignedToId: elena.id,
      status: TaskStatus.DONE,
      priority: TaskPriority.HIGH,
      startDate: daysFromNow(-12),
      dueDate: daysFromNow(-2),
      progress: 100,
    },
  });

  const task2 = await prisma.task.create({
    data: {
      workspaceId: workspace.id,
      projectId: projectAlpha.id,
      milestoneId: m2.id,
      taskType: TaskType.PROJECT,
      title: 'Build responsive Kanban board with drag-and-drop',
      description:
        'Implement dnd-kit status columns, keyboard accessibility, and optimistic API persistence.',
      assignedById: manager.id,
      assignedToId: elena.id,
      status: TaskStatus.IN_PROGRESS,
      priority: TaskPriority.HIGH,
      startDate: daysFromNow(-3),
      dueDate: daysFromNow(3),
      progress: 65,
    },
  });

  const task3 = await prisma.task.create({
    data: {
      workspaceId: workspace.id,
      projectId: projectAlpha.id,
      milestoneId: m2.id,
      taskType: TaskType.PROJECT,
      title: 'Design high-contrast dark glass chart theme',
      description:
        'Apply cyan/teal lighting tokens and accessible labels across project health and velocity charts.',
      assignedById: manager.id,
      assignedToId: marcus.id,
      status: TaskStatus.IN_REVIEW,
      priority: TaskPriority.MEDIUM,
      startDate: daysFromNow(-5),
      dueDate: daysFromNow(1),
      progress: 90,
    },
  });

  const task4 = await prisma.task.create({
    data: {
      workspaceId: workspace.id,
      projectId: projectBeta.id,
      milestoneId: m3.id,
      taskType: TaskType.PROJECT,
      title: 'Run cross-workspace isolation penetration tests',
      description:
        'Verify no employee or manager from workspace B can access or mutate records in workspace A.',
      assignedById: manager.id,
      assignedToId: elena.id,
      status: TaskStatus.BLOCKED,
      priority: TaskPriority.URGENT,
      startDate: daysFromNow(-4),
      dueDate: daysFromNow(-1), // Intentionally overdue to demonstrate overdue & blocker tracking
      progress: 35,
    },
  });

  // Independent tasks (projectId = null, milestoneId = null)
  const indTask1 = await prisma.task.create({
    data: {
      workspaceId: workspace.id,
      projectId: null,
      milestoneId: null,
      taskType: TaskType.INDEPENDENT,
      title: 'Prepare onboarding walkthrough deck for Q1 hires',
      description:
        'Standalone operational task covering workspace etiquette, daily update workflow, and escalation paths.',
      assignedById: manager.id,
      assignedToId: marcus.id,
      status: TaskStatus.IN_PROGRESS,
      priority: TaskPriority.MEDIUM,
      startDate: daysFromNow(-2),
      dueDate: daysFromNow(2),
      progress: 50,
    },
  });

  const indTask2 = await prisma.task.create({
    data: {
      workspaceId: workspace.id,
      projectId: null,
      milestoneId: null,
      taskType: TaskType.INDEPENDENT,
      title: 'Audit weekly vendor SLA invoices',
      description:
        'Standalone compliance check for cloud hosting and observability tools.',
      assignedById: admin.id,
      assignedToId: elena.id,
      status: TaskStatus.TODO,
      priority: TaskPriority.LOW,
      startDate: daysFromNow(0),
      dueDate: daysFromNow(5),
      progress: 0,
    },
  });

  await prisma.subtask.createMany({
    data: [
      {
        parentTaskId: task2.id,
        title: 'Configure dnd-kit pointer and keyboard sensors',
        status: SubtaskStatus.DONE,
        assigneeId: elena.id,
        sortOrder: 1,
      },
      {
        parentTaskId: task2.id,
        title: 'Persist column moves to PATCH /tasks/:id/status',
        status: SubtaskStatus.IN_PROGRESS,
        assigneeId: elena.id,
        sortOrder: 2,
      },
      {
        parentTaskId: task2.id,
        title: 'Verify mobile column scroll and focus outline',
        status: SubtaskStatus.TODO,
        assigneeId: marcus.id,
        sortOrder: 3,
      },
    ],
  });

  await prisma.taskDependency.create({
    data: {
      taskId: task2.id,
      dependsOnTaskId: task1.id,
      dependencyType: DependencyType.BLOCKS,
    },
  });

  await prisma.dailyWorkUpdate.createMany({
    data: [
      {
        workspaceId: workspace.id,
        taskId: task2.id,
        authorId: elena.id,
        updateDate: daysFromNow(-1),
        progress: 45,
        workCompleted: 'Set up Kanban column containers and status badge accessibility markers.',
        remainingWork: 'Wire optimistic status mutation and test drag transitions.',
        blockers: null,
        reviewStatus: DailyUpdateReviewStatus.ACKNOWLEDGED,
        reviewedById: manager.id,
        reviewedAt: daysFromNow(-1),
        reviewNote: 'Great structure — keep keyboard navigation consistent.',
      },
      {
        workspaceId: workspace.id,
        taskId: task2.id,
        authorId: elena.id,
        updateDate: now,
        progress: 65,
        workCompleted: 'Connected PATCH /tasks/:id/status with rollback on error.',
        remainingWork: 'Finish mobile responsive test and empty column states.',
        blockers: null,
        reviewStatus: DailyUpdateReviewStatus.PENDING,
      },
      {
        workspaceId: workspace.id,
        taskId: task4.id,
        authorId: elena.id,
        updateDate: now,
        progress: 35,
        workCompleted: 'Drafted Supertest suite covering 12 protected endpoints.',
        remainingWork: 'Execute multi-tenant token tests once staging seed fixtures are refreshed.',
        blockers: 'Waiting for staging Redis/DB snapshot rotation window.',
        reviewStatus: DailyUpdateReviewStatus.CLARIFICATION_REQUESTED,
        reviewedById: manager.id,
        reviewedAt: now,
        reviewNote: 'Can we run these tests against an isolated ephemeral DB schema instead?',
      },
      {
        workspaceId: workspace.id,
        taskId: indTask1.id,
        authorId: marcus.id,
        updateDate: now,
        progress: 50,
        workCompleted: 'Outlined 8 core onboarding slides including daily update examples.',
        remainingWork: 'Add screenshots from Nexora dark workspace and share for review.',
        blockers: null,
        reviewStatus: DailyUpdateReviewStatus.PENDING,
      },
    ],
  });

  await prisma.comment.createMany({
    data: [
      {
        workspaceId: workspace.id,
        taskId: task2.id,
        authorId: manager.id,
        body: '@elena Please make sure blocked tasks display a warning icon in addition to the color border.',
        mentions: [elena.id],
      },
      {
        workspaceId: workspace.id,
        projectId: projectAlpha.id,
        authorId: marcus.id,
        body: 'Uploaded updated dark glass token contrast checks for Milestone 2 review.',
        mentions: [],
      },
    ],
  });

  await prisma.activityLog.createMany({
    data: [
      {
        workspaceId: workspace.id,
        actorId: manager.id,
        entityType: 'PROJECT',
        entityId: projectAlpha.id,
        action: 'PROJECT_CREATED',
        afterMetadata: { name: projectAlpha.name, status: projectAlpha.status },
      },
      {
        workspaceId: workspace.id,
        actorId: elena.id,
        entityType: 'TASK',
        entityId: task2.id,
        action: 'DAILY_UPDATE_SUBMITTED',
        afterMetadata: { progress: 65, status: 'IN_PROGRESS' },
      },
      {
        workspaceId: workspace.id,
        actorId: manager.id,
        entityType: 'DAILY_UPDATE',
        entityId: task4.id,
        action: 'CLARIFICATION_REQUESTED',
        afterMetadata: { reviewStatus: 'CLARIFICATION_REQUESTED' },
      },
    ],
  });

  await prisma.notification.createMany({
    data: [
      {
        workspaceId: workspace.id,
        recipientId: elena.id,
        type: NotificationType.CLARIFICATION_REQUESTED,
        entityType: 'TASK',
        entityId: task4.id,
        payload: {
          title: 'Clarification requested on security task',
          message: 'Devon Mercer requested clarification on your daily update for Cross-workspace isolation tests.',
          link: `/tasks/${task4.id}`,
        },
      },
      {
        workspaceId: workspace.id,
        recipientId: marcus.id,
        type: NotificationType.TASK_ASSIGNED,
        entityType: 'TASK',
        entityId: indTask1.id,
        payload: {
          title: 'Independent task assigned',
          message: 'Devon Mercer assigned "Prepare onboarding walkthrough deck for Q1 hires" to you.',
          link: `/tasks/${indTask1.id}`,
        },
      },
      {
        workspaceId: workspace.id,
        recipientId: manager.id,
        type: NotificationType.DAILY_UPDATE_SUBMITTED,
        entityType: 'TASK',
        entityId: task2.id,
        payload: {
          title: 'New daily work update submitted',
          message: 'Elena Rostova logged 65% progress on "Build responsive Kanban board with drag-and-drop".',
          link: `/tasks/${task2.id}`,
        },
      },
    ],
  });

  console.log('Nexora seed completed successfully.');
}

main()
  .catch((error) => {
    console.error('Seed error:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
