# syntax=docker/dockerfile:1
# Eventora API (Express 5 + Prisma 7). Build: docker build -t eventora-api .
# Debian slim (not alpine): Prisma's schema engine needs glibc + OpenSSL.

FROM node:22-bookworm-slim AS base
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
ENV PNPM_HOME=/pnpm CI=true NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /app

# ---- dependencies (cached until package.json / lockfile change) ----
FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store pnpm install --frozen-lockfile

# ---- build ----
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# pnpm 10 skips dependency install scripts, so Prisma fetches its engines on first use.
# Trigger that here (as root, at build time) so the runtime image needs no download.
# `prisma generate` only needs a syntactically valid URL.
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" pnpm exec prisma version \
 && DATABASE_URL="postgresql://build:build@localhost:5432/build" pnpm run build

# ---- runtime ----
FROM base AS runtime
ENV NODE_ENV=production PORT=5000
# Full node_modules on purpose: `prisma migrate deploy` (a devDependency) runs at container start.
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/prisma ./prisma
COPY --chown=node:node package.json prisma.config.ts ./
COPY --chown=node:node docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod 0755 /usr/local/bin/docker-entrypoint.sh

USER node
EXPOSE 5000
HEALTHCHECK --interval=15s --timeout=5s --start-period=60s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||5000)+'/api/v1/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "dist/src/server.js"]
