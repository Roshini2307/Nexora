# Nexora PostgreSQL Backup & Restore Procedures

## Backup

Run `pg_dump` in custom format (`-Fc`) against your configured database:

```bash
pg_dump -h localhost -p 5432 -U nexora -Fc -f nexora-backup-$(date +%Y%m%d-%H%M%S).dump nexora
```

Or on Windows PowerShell:

```powershell
.\database\scripts\backup.ps1 -Host 127.0.0.1 -Port 5433 -User nexora -Database nexora
```

## Restore

1. Ensure target database exists (`createdb -U nexora nexora`).
2. Restore with `pg_restore --clean --if-exists`:

```bash
pg_restore -h localhost -p 5432 -U nexora -d nexora --clean --if-exists nexora-backup.dump
```

3. Verify schema parity with `npm --prefix backend run prisma:migrate:deploy` (or `npx prisma migrate status --schema=../database/prisma/schema.prisma`).
