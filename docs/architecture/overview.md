# Nexora — System Architecture Overview

## Modular Monolith & Layer Separation

1. **Frontend (`frontend/`)**:
   - Next.js App Router + React + TypeScript + Tailwind CSS
   - Route groups: `(auth)` (login, register/invite acceptance, forgot/reset password) and `(workspace)` (dashboard, projects, independent tasks, my tasks, task details, team, calendar, reports, notifications, settings).
   - Server state via TanStack Query; Kanban drag-and-drop via `dnd-kit`; charts via Recharts; live updates via Socket.IO client.
   - Owns zero database credentials and enforces no authoritative business permissions on the client alone.

2. **Backend (`backend/`)**:
   - NestJS modular monolith exposing versioned REST endpoints (`/api/v1/*`), OpenAPI/Swagger (`/api/docs`), and authenticated Socket.IO gateway (`/realtime`).
   - Global `SessionAuthGuard` + `RolesGuard` + `ThrottlerGuard` + `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`).
   - Every query is scoped by the authenticated user's `workspaceId` and verified against workspace/project membership and `WorkspaceRole` (`ADMIN`, `MANAGER`, `EMPLOYEE`).

3. **Database (`database/`)**:
   - PostgreSQL 16/18 with Prisma ORM (`database/prisma/schema.prisma`, `migrations/`, `seed.ts`).
   - `tasks.project_id` nullable distinguishes project work (`PROJECT`) from standalone work (`INDEPENDENT`), with `milestone_id` restricted strictly to project tasks in the same project.
   - `daily_work_updates` attach to existing tasks and maintain an auditable timeline (`correction_of_id`, `review_status`, `activity_logs`).
