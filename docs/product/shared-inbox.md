# Shared inbox

Product rules for shared inboxes. Check these before making a field optional in `prisma/schemas/shared-inbox.prisma`. A field should be nullable only when a rule here says when it is empty.

## Rules

- A shared inbox always belongs to one workspace.
- A shared inbox always has an email address and a name.
- A shared inbox is always created by a teammate. It keeps that creator even if the teammate later leaves the workspace.
- A workspace cannot have two shared inboxes with the same email address. Letter case does not make two addresses different.
- Only an admin of the workspace can add a shared inbox.
- Every active teammate in a workspace can see that workspace's shared inboxes.
- A shared inbox always has a connection status. A newly added inbox is waiting for Gmail (`PENDING_CONNECTION`).
- Every active teammate in a workspace can see whether a shared inbox is connected to Gmail.
- When an admin starts connecting Gmail, Envoye keeps that attempt so only that admin can finish it.
- A Gmail connect attempt is valid for 10 minutes. After that the attempt cannot be used.
- An already finished Gmail connect attempt cannot be used again.
- A shared inbox credential exists only after an admin successfully connects Gmail.
- Credentials are not part of the shared inbox record teammates list.

## Optional fields

- `connectedAt` is empty until an admin successfully connects Gmail.
- `connectedById` is empty until an admin successfully connects Gmail. After that it keeps the connecting teammate, the same way `createdById` keeps the creator.
- `consumedAt` on a Gmail connect attempt is empty until the attempt is finished, whether the connect succeeds or fails.
