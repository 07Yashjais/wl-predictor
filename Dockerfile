# syntax=docker/dockerfile:1
#
# One image for every WL Predictor service. The command picks the role:
#   api      node apps/api/dist/server.js            (default)
#   worker   node apps/worker/dist/main.js
#   bot      node apps/bot/dist/main.js
#   web      pnpm --filter @wl/web exec next start -p 3000 -H 0.0.0.0
#   migrate  pnpm --filter @wl/db exec prisma migrate deploy
# docker-compose.prod.yml wires them together.

FROM node:24-slim
# Prisma's query engine needs OpenSSL.
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && npm install -g pnpm@12.26.0 \
 && mkdir /app && chown node:node /app
USER node
WORKDIR /app

# Dependencies first, so editing source doesn't reinstall them.
COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json tsconfig.base.json ./
COPY --chown=node:node apps/api/package.json apps/api/
COPY --chown=node:node apps/bot/package.json apps/bot/
COPY --chown=node:node apps/worker/package.json apps/worker/
COPY --chown=node:node apps/web/package.json apps/web/
COPY --chown=node:node packages/core/package.json packages/core/
COPY --chown=node:node packages/db/package.json packages/db/
COPY --chown=node:node packages/predictor/package.json packages/predictor/
COPY --chown=node:node packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile

COPY --chown=node:node . .

# Next.js bakes these in at build time (they are public values, never secrets).
# API_URL is where the website's /api proxy sends requests; "api" is the service name in docker-compose.prod.yml.
ARG API_URL=http://api:4000
ARG NEXT_PUBLIC_TELEGRAM_BOT=WL_Predictor_Bot
ARG NEXT_PUBLIC_CONTACT_EMAIL=
ENV API_URL=$API_URL \
    NEXT_PUBLIC_TELEGRAM_BOT=$NEXT_PUBLIC_TELEGRAM_BOT \
    NEXT_PUBLIC_CONTACT_EMAIL=$NEXT_PUBLIC_CONTACT_EMAIL
# prisma generate reads DATABASE_URL's shape but never connects.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build pnpm build

# Set after the build: NODE_ENV=production during install would skip the dev tools the build needs.
ENV NODE_ENV=production
EXPOSE 4000
CMD ["node", "apps/api/dist/server.js"]
