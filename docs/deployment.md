# Deploying the Kairo server

Kairo needs **one always-on process** and **a persistent disk** for its SQLite database. It uses very little CPU, so the smallest paid instance on most hosts is enough.

## Required environment

| Variable | Why |
|---|---|
| `KAIRO_ACCESS_TOKEN` | The password the app uses to reach your server. Generate with `openssl rand -base64 32`. |
| `KAIRO_SECRET` | Encrypts the keys and passwords you save. Keep it stable: changing it makes saved keys unreadable. |
| `KAIRO_DATA_DIR` | Where the database lives. Point it at the persistent disk (`/data` in Docker). |
| `KAIRO_TIMEZONE` | Default time zone for briefs and reminders, e.g. `Asia/Kolkata`. You can change it in the app. |

## Docker on any VPS

```bash
git clone https://github.com/Crynge/kairo-assistant.git && cd kairo-assistant
cp apps/server/.env.example apps/server/.env   # fill in the two secrets
docker compose up -d
curl http://localhost:8787/api/health
```

Put it behind HTTPS with Caddy, Nginx or a Cloudflare Tunnel before connecting your phone over the internet.

## Render

The repo includes a [`render.yaml`](../render.yaml) blueprint that builds the Docker image, attaches a 1 GB disk at `/data` and generates both secrets. Copy `KAIRO_ACCESS_TOKEN` from the Render dashboard into the app. Persistent disks need a paid Render plan.

## Railway or Fly.io

Deploy `apps/server` with its Dockerfile, add a volume mounted at `/data`, and set the variables above.

## Home server or Raspberry Pi

```bash
npm --prefix apps/server ci
npm run build:server
KAIRO_ACCESS_TOKEN=... KAIRO_SECRET=... npm run start:server
```

Use Tailscale to reach it privately from your phone, or a Cloudflare Tunnel for a public HTTPS address. Keep it running with `systemd` or `pm2`.

## Updating

```bash
git pull && docker compose up -d --build
```

Database migrations run automatically on start.
