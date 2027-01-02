# Shared inbox

Product rules for shared inboxes. Check these before making a field optional in `prisma/schemas/shared-inbox.prisma`. A field should be nullable only when a rule here says when it is empty.

## Rules

- A shared inbox always belongs to one workspace.
- A shared inbox always has an email address and a name.
- A shared inbox is always created by a teammate. It keeps that creator even if the teammate later leaves the workspace.
- A workspace cannot have two shared inboxes with the same email address. Letter case does not make two addresses different.
- Only an admin of the workspace can add a shared inbox.
- Every active teammate in a workspace can see that workspace's shared inboxes.

## Optional fields

None yet. When one is added, record here the situation in which it is empty.
