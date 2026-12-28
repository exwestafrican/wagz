# Envoye backend

NestJS backend for Envoye and Fahari. The backend runs in Docker against a local Supabase stack. The frontend (`wagmi-frontend`) runs on the host with `pnpm dev`.

## Prerequisites

- Docker with the Compose plugin. On Linux, use Docker Engine. On macOS, use Docker Desktop.
- Node.js 24 and pnpm
- `psql` (the PostgreSQL client)
- `make` and `openssl`

### Linux

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo apt-get install -y docker-compose-plugin postgresql-client make openssl
sudo usermod -aG docker "$USER"
newgrp docker
```

Check that Docker is running with `docker info`. On a VM without systemd, start the daemon yourself with `sudo dockerd`.

## First-time setup

1. Create `.env` and install dependencies.

   ```bash
   cp .env.example .env
   pnpm install
   ```

2. Generate a local ES256 signing key, start Supabase, and copy its secret key into `.env`.

   ```bash
   (umask 077; echo '[]' > supabase/signing_keys.json)
   pnpm supabase gen signing-key --algorithm ES256 --append
   pnpm supabase start
   pnpm supabase status
   ```

   The backend verifies sign-in tokens with this key. `supabase/signing_keys.json` is gitignored, and the Supabase CLI will not run until the file exists.

   Set `SUPABASE_KEY` in `.env` to the **Secret** value (`sb_secret_...`) from `pnpm supabase status`.

3. Create the Prisma database user, generate the local certificate nginx needs, and apply migrations.

   ```bash
   make setup-prisma
   make setup-ssl
   pnpm prisma migrate deploy
   ```

   `make setup-ssl` asks for your sudo password. The certificate is written to `/etc/letsencrypt/live/api.envoye.co/`.

4. Create the uploads folder. The app container runs as uid 1001.

   ```bash
   mkdir -p uploads
   sudo chown 1001:1001 uploads
   ```

5. On Linux, make `host.docker.internal` resolve inside the app container. The app uses that name to reach Supabase and the local mail server. Save this as `docker-compose.linux.yml` outside the repo, for example in `/tmp`:

   ```yaml
   services:
     app:
       extra_hosts:
         - "host.docker.internal:host-gateway"
   ```

6. Build and start the backend.

   ```bash
   # Linux
   docker compose -f docker-compose.local.yml -f /tmp/docker-compose.linux.yml up -d --build

   # macOS
   docker compose -f docker-compose.local.yml up -d --build
   ```

   `pnpm start:container-dev` also starts this stack in the foreground, but it does not include the Linux override.

7. Create the Envoye workspace and its admin user.

   ```bash
   docker exec -it envoye-nest-app node dist/src/cli.js setup --email <yourEmail>
   ```

   For a Fahari admin, use `create-super-admin --email <email> --firstname <name> --lastname <name>` the same way.

8. Check that the backend is healthy.

   ```bash
   curl http://localhost/health
   ```

## Repeat starts

Once setup is done, skip creating `.env`, generating the signing key, `make setup-prisma`, `make setup-ssl`, the uploads folder, and the workspace command. Supabase keeps its data between restarts.

```bash
pnpm supabase start
pnpm prisma migrate deploy   # only needed after pulling new migrations
docker compose -f docker-compose.local.yml -f /tmp/docker-compose.linux.yml up -d
```

Add `--build` only when the backend code changed. Recreate `/tmp/docker-compose.linux.yml` if the machine was rebooted. On macOS, leave out that second `-f`.

To stop everything:

```bash
docker compose -f docker-compose.local.yml down
pnpm supabase stop
```

## Frontend

In the `wagmi-frontend` repo:

```bash
pnpm install
pnpm dev
```

Open http://localhost:3000 for Envoye or http://fahari.localhost:3000 for Fahari. The frontend calls `http://localhost` by default, which nginx forwards to the backend.

## Local services

| Service | URL |
| --- | --- |
| API through nginx | http://localhost |
| API directly | http://localhost:3001 |
| Swagger | http://localhost/api |
| Supabase API | http://127.0.0.1:54321 |
| Postgres | `127.0.0.1:54322` |
| Supabase Studio | http://127.0.0.1:54323 |
| Mail inbox | http://127.0.0.1:54324 |

Sign-in codes and other emails sent in development appear in the mail inbox. In production, app emails go through ZeptoMail.

## Troubleshooting

- **`pnpm supabase start` fails with `error running container: exit 1` on Linux.** Containers may be unable to reach each other because the host still uses `iptables-legacy` rules with a default `FORWARD DROP` policy. Switch Docker to the legacy backend and restart it:

  ```bash
  sudo pkill dockerd
  sudo update-alternatives --set iptables /usr/sbin/iptables-legacy
  sudo update-alternatives --set ip6tables /usr/sbin/ip6tables-legacy
  sudo nft delete table ip filter
  sudo nft delete table ip nat
  sudo nft delete table ip raw
  sudo dockerd
  ```

  Only delete those nft tables if Docker created them and nothing else on the machine relies on them.

- **The app cannot reach the database or Supabase on Linux.** Confirm the `extra_hosts` override is included in the `docker compose` command.
- **`failed to read signing keys`.** Create `supabase/signing_keys.json` with the commands in step 2.
- **Sign-in succeeds but later requests return 403.** Check that `http://127.0.0.1:54321/auth/v1/.well-known/jwks.json` lists a key. If it is empty, generate the signing key from step 2, then run `pnpm supabase stop` and `pnpm supabase start`. After changing keys, restart the backend with `docker restart envoye-nest-app` so it picks up the new key.
- **Permission denied on a script.** Run `chmod +x scripts/*.sh`.

## Database changes

See [prisma/README.md](prisma/README.md) for the migration workflow. After a schema change, rebuild the app container with `--build`.

## Tests and checks

Tests start their own Postgres containers, so Docker must be running.

```bash
pnpm prisma generate
pnpm test
pnpm check:types
pnpm lint
pnpm check:format
```

## Operations

- Run-books: [run-books/](run-books/)
- Server setup and certificate renewal: [scripts/instances/](scripts/instances/)
- `docker-compose.yml` is the production stack and pulls the published image. Use `docker-compose.local.yml` for development.

## References

- [Configuring Supabase for local development](https://www.reddit.com/r/Supabase/comments/1m87gqb/how_to_configure_supabases_local_development/)
- [Prisma model fields](https://www.prisma.io/docs/orm/reference/prisma-schema-reference#model-fields)
- [Example of creating a schema](https://github.com/exwestafrican/wagz/pull/15#issue-3751650684)
