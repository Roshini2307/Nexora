# Nexora — Architectural Decisions & Resolved Ambiguities

This document records design decisions made where the authoritative specification (`Nexora_Project_Specification.docx`, v1.0) left implementation details open.

## 1. Milestone Completion Calculation (Spec §4.3)
- **Rule**: A milestone's computed completion percentage is the **arithmetic mean of `progress` (0–100)** across all non-archived tasks linked to that milestone (`milestoneId = milestone.id`).
- If a milestone has `0` active tasks, its computed completion percentage is `0`.
- Task completion (`status = DONE`) automatically sets or enforces `progress = 100` unless explicitly overridden, while `TODO` defaults to `0` if not yet progressed.
- Both `computedProgress`, `totalTasks`, and `completedTasks` are returned by the API so UI views display deterministic progress bars and counts.

## 2. Session & Authentication Strategy (Spec §4.1, §7, §12)
- **Server-managed sessions in PostgreSQL**: On login or registration acceptance, the backend creates a `Session` record in PostgreSQL with a cryptographically random opaque token (stored as a SHA-256 hash in DB) and an expiration timestamp.
- **HttpOnly Cookies + CSRF Protection**: The session token is issued in an `HttpOnly`, `SameSite=Lax` cookie (`nexora_session`). A companion readable `nexora_csrf` token (or `GET /api/v1/auth/csrf`) is validated via the `x-csrf-token` header on state-changing cookie-authenticated requests (`POST`, `PATCH`, `PUT`, `DELETE`), while `Authorization: Bearer <token>` is also supported for API/Swagger/automated integration clients.
- **Password Hashing**: Uses Node.js `crypto.scrypt` with per-user 16-byte random salt (or `bcryptjs` with cost 12 — we use `bcryptjs` / `argon2`? Actually `bcryptjs` or Node `scrypt` has zero native C++ build friction on Windows while remaining a strong modern salted KDF; we will use `bcryptjs` with salt rounds 12 or `scrypt`!). Let's use `bcryptjs` (pure JS, reliable across Windows/Linux containers) or `argon2`. Wait: Spec §12 says "modern password hashing algorithm". Let's use `scrypt` via Node's native `crypto.scrypt` with 16-byte random salt & timing-safe comparison (`crypto.timingSafeEqual`) — zero native build issues and NIST/OWASP-grade!
- **Rate Limiting**: Auth endpoints (`/auth/login`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/register-invite`) are rate-limited using NestJS Throttler.

## 3. Project Health Calculation (Spec §4.2, §4.7)
- Computed dynamically on the backend from project tasks and due dates:
  - `ON_TRACK`: No overdue tasks and no unresolved blockers.
  - `AT_RISK`: Has overdue tasks or unresolved blockers, OR due date within 3 days with < 75% progress.
  - `CRITICAL` / `OFF_TRACK`: Project itself is past `dueDate` while not `COMPLETED`, OR > 30% of tasks are overdue/blocked.
- Stored/overridable status (`PLANNING`, `ACTIVE`, `ON_HOLD`, `COMPLETED`, `ARCHIVED`) remains distinct from computed `health`.

## 4. File Storage Strategy (Spec §7, §8, §12)
- Backend exposes an abstract `StorageService` supporting:
  1. **Local private storage** (`LOCAL` driver, default for development): files stored outside public static directories in `backend/storage/uploads/` with randomized UUID storage keys.
  2. **S3-compatible presigned/object storage** (`S3` driver): activated via `STORAGE_DRIVER=s3` and S3 environment variables (`S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`).
- All uploads validate file size (max 10 MB) and MIME allowlist (`image/png`, `image/jpeg`, `image/webp`, `application/pdf`, `text/plain`, `text/csv`, `application/vnd.openxmlformats-officedocument.*`), and downloads require authenticated workspace + entity permission checks.

## 5. Prisma Schema Location & Separation (Spec §9, §9.1)
- `database/prisma/schema.prisma`, `database/prisma/migrations/`, and `database/prisma/seed.ts` own the schema and seed definitions.
- `backend/` points Prisma scripts (`--schema=../database/prisma/schema.prisma`) and generates the Prisma client into `backend/node_modules/@prisma/client` so `backend/` owns runtime data-access via `PrismaService` without duplicating schema definitions.

## 6. Notifications & Realtime Delivery (Spec §13)
- Notifications are **persisted in PostgreSQL first** inside or immediately after the triggering operation, and **then** emitted over authenticated Socket.IO rooms (`workspace:<id>`, `user:<id>`).
- Socket.IO handshake validates the session cookie / bearer token against the PostgreSQL `sessions` table and verifies `workspace_members` before joining rooms.
