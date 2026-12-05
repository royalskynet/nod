---
title: Run without containers
description: Boot the Nod server on a machine without Docker using NOD_NO_CONTAINERS, with the browser and workspace unavailable.
sidebar:
  order: 6
---

Set `NOD_NO_CONTAINERS=1` to start the Nod server on a machine that has no Docker. Nod then skips the container browser and the Docker workspace instead of failing to start.

## Limits

- No workspace sandbox: tasks cannot run shell commands in an isolated container, and workspace files are unavailable.
- No browser: browser and computer actions report that they are unavailable.
- Everything else, including the API and the `/api/health` endpoint, works as usual.

## Start

Provide a Postgres database yourself, then start the server with the flag:

```sh
NOD_NO_CONTAINERS=1 DATABASE_URL=postgres://user:password@127.0.0.1:5432/nod pnpm exec tsx src/server/index.ts
```

`scripts/no-containers/` carries a self-contained check that starts an embedded Postgres on `127.0.0.1:54329`, boots the server with the flag, and polls `/api/health`:

```sh
(cd scripts/no-containers && npm install)
bash scripts/no-containers/boot-check.sh
```

The check gives Postgres 60 seconds to report its database URL and gives the server 90 seconds to return a healthy response. `BOOT_PG_TIMEOUT_SECONDS` and `BOOT_HEALTH_TIMEOUT_SECONDS` change those limits. If the embedded Postgres data directory already belongs to a running Postgres, the check uses it and leaves it running when the check exits; otherwise it stops the Postgres it started.
