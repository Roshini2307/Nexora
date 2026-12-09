# Nexora Entity-Relationship Overview

```mermaid
erDiagram
    workspaces ||--o{ workspace_members : has
    users ||--o{ workspace_members : belongs_to
    users ||--o{ sessions : authenticates
    workspaces ||--o{ projects : contains
    workspaces ||--o{ tasks : contains
    projects ||--o{ project_members : has
    projects ||--o{ milestones : defines
    projects ||--o{ tasks : owns
    milestones ||--o{ tasks : groups
    tasks ||--o{ subtasks : breaks_down
    tasks ||--o{ daily_work_updates : tracks
    tasks ||--o{ comments : has
    tasks ||--o{ attachments : has
    tasks ||--o{ task_dependencies : depends_on
    workspaces ||--o{ activity_logs : audits
    users ||--o{ notifications : receives
```

Key modeling invariants:
- `tasks.project_id` is nullable: non-null indicates project work; null indicates an independent task.
- `tasks.milestone_id` is always null for independent tasks and must belong to `tasks.project_id` when present.
- `daily_work_updates` always attach to an existing task and form an auditable timeline.
