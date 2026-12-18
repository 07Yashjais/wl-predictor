# Deploying WL Predictor

Everything ships as **one Docker image** (`Dockerfile`). The same image runs every service; the command decides which one.

| Service  | What it does                                    | Command                                   |
| -------- | ----------------------------------------------- | ----------------------------------------- |
| `web`    | The website. Proxies `/api/*` to the API.       | `next start` (port 3000)                  |
| `api`    | Fastify API: predictions, login, tracking       | `node apps/api/dist/server.js` (port 4000) |
| `worker` | Re-checks tracked tickets, sends alerts         | `node apps/worker/dist/main.js`           |
| `bot`    | Telegram bot (long polling)                     | `node apps/bot/dist/main.js`              |
| `migrate`| Applies database migrations, then exits         | `prisma migrate deploy`                   |

Plus Postgres, Redis and Caddy (HTTPS). Only Caddy is exposed to the internet.

## Before you start

1. **A server** (any small Linux VPS with Docker and the Compose plugin; 1 GB RAM is tight, 2 GB is comfortable) and **a domain** whose DNS A record points at it.
2. **RapidAPI key** for the PNR status API, with a plan that covers your expected checks. The worker re-checks every tracked ticket, so cost grows with users.
3. **Telegram bot** from @BotFather: its token and username.
4. **Google login for production.** In the Google Cloud console add the authorized redirect URI `https://YOUR-DOMAIN/api/auth/google/callback`. While the consent screen is in *Testing*, only listed test users can log in; publish it to let everyone in.
5. **Secrets.** Generate them on the server, never commit them:

   ```bash
   openssl rand -hex 24      # POSTGRES_PASSWORD
   openssl rand -base64 32   # SESSION_SECRET, PNR_HASH_SALT, PNR_ENCRYPTION_KEY (one each)
   ```

   Keep a copy of `PNR_ENCRYPTION_KEY` somewhere safe. If it is lost or changed, stored encrypted PNRs cannot be read and tracking for those tickets stops.

## Option A: one server with Docker Compose (recommended for launch)

```bash
git clone https://github.com/07Yashjais/wl-predictor.git && cd wl-predictor
cp .env.production.example .env.production
nano .env.production            # fill in every value
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
```

Caddy gets the HTTPS certificate on first request (ports 80 and 443 must be open). Check it:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml ps        # all "running"/"healthy", migrate "exited (0)"
curl https://YOUR-DOMAIN/api/health                                            # {"status":"ok"}
docker compose --env-file .env.production -f docker-compose.prod.yml logs -f worker bot
```

The services **refuse to start** if production settings are missing or weak (default salt, bad encryption key, no `PNR_PROVIDER`), and say which one. Read `logs` if a service keeps restarting.

### Updating

```bash
git pull
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
```

Migrations run automatically before the API, worker and bot start. Containers get SIGTERM on restart and shut down cleanly.

### Backups

All user data is in the `pgdata` volume. Back it up regularly and test a restore:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml exec -T postgres \
  pg_dump -U wl wlpredictor | gzip > wl-$(date +%F).sql.gz
# restore into an empty database:
gunzip -c wl-2026-12-18.sql.gz | docker compose --env-file .env.production -f docker-compose.prod.yml exec -T postgres psql -U wl wlpredictor
```

`predictions_log` and `outcomes` are the training data for the future ML model: don't lose them.

## Option B: managed services

Possible, with more moving parts: the website on Vercel (root directory `apps/web`, env `API_URL=https://your-api-host`), and the API, worker and bot as three services on Railway, Render or Fly.io running the image CI publishes to `ghcr.io/07yashjais/wl-predictor` (one service per command in the table), with managed Postgres (Neon, Supabase) and Redis (Upstash). Things to get right:

- Give the API, worker and bot the same environment as `.env.production.example`, with `DATABASE_URL` and `REDIS_URL` from the providers. Run `prisma migrate deploy` as a release step before the services start.
- Run **exactly one** `bot` instance (two would fight over Telegram updates). The worker can scale, the scan job is safe to run in several copies.
- The API is then reachable from the internet directly, so leave `TRUST_PROXY` unset (it would let clients fake their IP). Per-IP rate limiting will then see the website host's IP, so put a stricter limit in front, or use Option A.
- `API_URL` and `NEXT_PUBLIC_*` are read when the website **builds**, so change them and redeploy.

## What CI does

`.github/workflows/ci.yml` runs on every push and pull request: typecheck, all tests (against a real Postgres) and a full build. It then builds the Docker image; on pushes to `main` it also publishes it to GitHub Container Registry. To show a build badge, add `![CI](https://github.com/07Yashjais/wl-predictor/actions/workflows/ci.yml/badge.svg)` to a README.
