# Nexora — Persistent Implementation Checklist

> Single source of truth for phase-by-phase build progress against `Nexora_Project_Specification.docx` (v1.0).

## Phase 0: Foundation
- [x] Read specification completely & extract requirements checklist
- [x] Confirm architecture, folder structure & resolve ambiguities (`docs/architecture/decisions.md`)
- [x] Root repository files (`.gitignore`, `README.md`, `package.json`)
- [x] Infrastructure (`infrastructure/compose/docker-compose.yml`, Dockerfiles, monitoring/deployment placeholders)
- [x] Database workspace (`database/prisma/schema.prisma`, `database/README.md`, `database/prisma/seed.ts`)
- [x] Backend NestJS skeleton (`backend/`) with Prisma connection, Swagger/OpenAPI, validation pipe, health endpoint
- [x] Frontend Next.js + Tailwind + shadcn/ui foundation (`frontend/`) with Nexora dark design tokens
- [x] Verify DB connection, migrations, seed, and `/api/v1/health`

## Phase 1: Identity and Access
- [x] Auth module (`POST /auth/login`, `POST /auth/logout`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/accept-invite`, `GET /auth/me`, `GET /auth/csrf`)
- [x] Server-managed PostgreSQL sessions + HttpOnly/SameSite cookies + CSRF + rate limiting
- [x] Users & Workspace module (`GET /users`, `POST /users/invite`, `PATCH /users/:id`, `GET /workspaces/current/members`, `PATCH /workspaces/current`)
- [x] Profile update (`PATCH /auth/profile`, avatar upload/selection, preferences)
- [x] Backend RBAC Guards (`Admin`, `Manager`, `Employee`) & workspace isolation checks
- [x] Frontend auth screens (`/login`, `/register` / invite acceptance, `/forgot-password`, `/reset-password`)
- [x] Protected workspace routing & auth provider
- [x] Unit & integration tests for auth, RBAC, and cross-workspace isolation

## Phase 2: Core UI Shell
- [x] Nexora visual design system matching Efficio visual authority (near-black `#050708`–`#0B1115`, cyan/teal lighting `#55CBE8`/`#178CA4`, glass cards `rgba(25,64,75,0.40)`, selective pink-purple CTA `#D83FD2 -> #9B45F5`)
- [x] Custom Nexora SVG logo & brand header ("Work smarter. Move forward.")
- [x] Persistent desktop left sidebar + mobile collapsible drawer + top bar (search, notifications bell, profile menu)
- [x] Reusable UI primitives (Card, Button, Badge, Status/Priority indicator with icon+text, Dialog, Sheet, Table, Tabs, Skeleton, EmptyState, Toast)
- [x] Dashboard shell & responsive layout verification (desktop, tablet, mobile)

## Phase 3: Projects
- [x] Backend Projects module (`GET/POST /projects`, `GET/PATCH /projects/:id`, `POST /projects/:id/archive`, `POST/DELETE /projects/:id/members`)
- [x] Backend Milestones module (`GET/POST /projects/:id/milestones`, `PATCH/DELETE /milestones/:id`) with documented completion calculation
- [x] Project-scoped Tasks creation, assignment, subtasks, status/priority/progress, filtering
- [x] Frontend Projects directory (`/projects`) with filters, cards, create/edit modal
- [x] Frontend Project Detail (`/projects/[id]`) with Overview, Milestones, Members, Board (Kanban via dnd-kit), List, and Calendar tabs

## Phase 4: Independent Tasks
- [x] Backend support for `projectId = null` & `milestoneId = null` tasks with strict consistency validation
- [x] Reassignment, status transitions, priority, due dates, subtasks
- [x] Frontend `/independent-tasks` (list + Kanban board + filters + create/edit)
- [x] Frontend `/my-tasks` (personal workload, status groupings, priority, quick status/progress updates)
- [x] Frontend `/tasks/[id]` unified Task Detail view (description, assignee, dates, priority, status, progress, subtasks)

## Phase 5: Daily Work Updates & Progress
- [x] Backend Daily Updates module (`GET/POST /tasks/:id/updates`, `PATCH /updates/:id/review`, correction/audit trail)
- [x] Enforce update-to-existing-task rule (dated updates, author, progress, workCompleted, remainingWork, blockers)
- [x] Manager review workflow (acknowledge, request clarification, review note)
- [x] Activity Log generation (`activity_logs`) for create, update, assignment, status, review, and permission events
- [x] Frontend Daily Updates timeline, submit update drawer/form, manager review controls, and audit activity log viewer

## Phase 6: Collaboration & Realtime
- [x] Comments & `@mentions` on tasks and projects (`GET/POST /tasks/:id/comments`, `GET/POST /projects/:id/comments`)
- [x] Attachments with MIME/size validation & access-controlled upload/download (`POST /attachments/upload`, `GET /attachments/:id/download`, `DELETE /attachments/:id`)
- [x] Task dependencies (`BLOCKS` / `BLOCKED_BY`, cycle detection)
- [x] In-app notifications (`GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`)
- [x] Authenticated Socket.IO gateway emitting live task, daily update, comment, and notification events
- [x] Frontend Collaboration panels, Notifications page & topbar bell, Team directory (`/team`), Settings (`/settings`)

## Phase 7: Insights (Dashboards, Calendar, Reports)
- [x] Role-specific Dashboards (`/dashboard`): Admin/Manager overview vs Employee personal overview with Recharts visualizations
- [x] Global Calendar (`/calendar`) showing tasks, milestones, and deadlines in monthly & weekly views
- [x] Reports (`/reports`) filtered by date range, project, employee, status, and priority + CSV export & printable PDF summary

## Phase 8: Hardening, Testing & Launch Readiness
- [x] Accessibility audit (keyboard nav, focus rings, ARIA labels, contrast, reduced-motion, non-color-only indicators)
- [x] Responsive QA across desktop, tablet, and mobile breakpoints (no horizontal overflow)
- [x] Security audit (CSRF, rate-limiting, RBAC enforcement, file upload safety, no secret leaks)
- [x] Comprehensive backend unit + integration tests, frontend tests, and end-to-end Playwright user journeys
- [x] Production Dockerfiles, backup/restore documentation, OpenAPI export, and final verification
