# Nexora

> *Work smarter. Move forward.*

Nexora is a responsive web-based work management platform for organizing **project-based work** (projects, milestones, tasks, subtasks) and **independent tasks** in one unified workspace, complete with dated daily work updates, manager reviews, collaboration, realtime notifications, and role-specific dashboards.

---

## Prerequisites & Supported Runtime Versions

- **Node.js**: `>= 20.11.0` (verified on `v22.14.0`)
- **npm**: `>= 10.0.0` (verified on `10.9.2`)
- **PostgreSQL**: `>= 15` (verified on `18.4`) — local PostgreSQL or Docker Compose
- **Docker & Docker Compose** (optional, recommended for containerized PostgreSQL)

---

## Repository Structure

```text
nexora/
├── frontend/          # Next.js + React + TypeScript + Tailwind CSS UI
├── backend/           # NestJS modular monolith REST API + Socket.IO gateway
├── database/          # Prisma schema, migrations, seeds, ER diagrams & scripts
├── infrastructure/    # Dockerfiles, Docker Compose, deployment & monitoring configs
├── docs/              # Product, API, architecture, database & UI design docs
├── package.json       # Root convenience scripts
└── README.md
```

---

## Installation & Environment Setup

### 1. Install dependencies

```bash
npm --prefix backend install
npm --prefix frontend install
```

### 2. Configure environment variables

Copy the example environment files and customize secrets/connection strings:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

Ensure `DATABASE_URL` in `backend/.env` points to your PostgreSQL database.

### 3. Start PostgreSQL locally

Using Docker Compose:

```bash
docker compose -f infrastructure/compose/docker-compose.yml up -d postgres
```

Or connect to an existing local PostgreSQL instance (see `database/README.md`).

### 4. Run Prisma migrations & seed development data

```bash
npm run db:generate
npm run db:migrate
npm run db:seed
```

Seeded development accounts (for local testing only):
- **Admin**: `admin@nexora.local` / `NexoraAdmin!2026`
- **Manager**: `manager@nexora.local` / `NexoraManager!2026`
- **Employee 1**: `elena@nexora.local` / `NexoraUser!2026`
- **Employee 2**: `marcus@nexora.local` / `NexoraUser!2026`

---

## Running in Development Mode

Start the backend API (`http://localhost:4000/api/v1`) and frontend (`http://localhost:3000`):

```bash
npm run dev:backend
npm run dev:frontend
```

---

## API Documentation (OpenAPI / Swagger)

Once the backend is running, interactive Swagger documentation is available at:

- `http://localhost:4000/api/docs`
- OpenAPI JSON spec: `http://localhost:4000/api/docs-json`

---

## Running Tests

```bash
# Backend unit tests
npm run test:backend

# Backend API integration / e2e tests
npm run test:backend:e2e

# Frontend unit / component & E2E tests
npm run test:frontend
```

---

## Build & Deployment

```bash
npm run build:backend
npm run build:frontend
```

See `infrastructure/deployment/` and `docs/architecture/` for production deployment guidelines, TLS, cookie security, object storage configuration, and PostgreSQL backup/restore procedures.
