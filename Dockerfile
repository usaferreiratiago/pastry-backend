# syntax=docker/dockerfile:1.7

# ---------------------------------------------------------------------------
# Base stage: shared runtime with Node.js and OpenSSL (required by Prisma)
# ---------------------------------------------------------------------------
FROM node:22.23.1-bookworm-slim AS base
WORKDIR /app

ENV NPM_CONFIG_AUDIT=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_UPDATE_NOTIFIER=false

# OpenSSL is required by Prisma Client at build and runtime
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# ---------------------------------------------------------------------------
# Dependencies stage: install dependencies with BuildKit cache
# ---------------------------------------------------------------------------
FROM base AS deps
COPY package.json package-lock.json* ./
COPY prisma ./prisma/

# Skip lifecycle scripts (e.g., prisma generate / husky) during install so
# Prisma runs after config files are copied; fall back to npm install if
# lockfile drift prevents strict npm ci.
RUN --mount=type=cache,target=/root/.npm \
    --mount=type=secret,id=npmrc,target=/root/.npmrc,required=false \
  if [ -f package-lock.json ]; then \
    npm ci --include=dev --ignore-scripts --no-audit --no-fund || npm install --include=dev --ignore-scripts --no-audit --no-fund; \
  else \
    npm install --include=dev --ignore-scripts --no-audit --no-fund; \
  fi

# ---------------------------------------------------------------------------
# Build stage: generate Prisma Client and compile NestJS
# ---------------------------------------------------------------------------
FROM deps AS builder
COPY tsconfig*.json nest-cli.json* ./
COPY prisma*.config.* ./
COPY src ./src

RUN npx prisma generate
RUN npm run build \
  && test -f dist/main.js

# Prune devDependencies while preserving generated Prisma Client artifacts
RUN --mount=type=cache,target=/root/.npm \
  npm prune --omit=dev --no-audit --no-fund

# ---------------------------------------------------------------------------
# Production runtime stage
# ---------------------------------------------------------------------------
FROM base AS runner
ENV NODE_ENV=production
ENV PORT=3000

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nestjs

COPY --chown=nestjs:nodejs --from=builder /app/node_modules ./node_modules
COPY --chown=nestjs:nodejs --from=builder /app/dist ./dist
COPY --chown=nestjs:nodejs --from=builder /app/prisma ./prisma
COPY --chown=nestjs:nodejs --from=builder /app/package.json ./package.json

USER nestjs
EXPOSE 3000
STOPSIGNAL SIGTERM

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/v1/health/live').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "dist/main.js"]
