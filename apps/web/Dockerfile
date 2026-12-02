# ==============================================================================
# Orb Web - Google Cloud Run Dockerfile
# Multi-stage production build using pnpm workspaces
# API_ORIGIN is baked into the Next.js /api/* rewrites at build time and kept
# in the runtime environment.
# Sessions are checked by calling the API, so no signing secret is needed here.
# ==============================================================================

FROM node:22-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
ENV NEXT_TELEMETRY_DISABLED=1
RUN corepack enable

# ------------------------------------------------------------------------------
# Stage 1: Build
# ------------------------------------------------------------------------------
FROM base AS builder
WORKDIR /app

# Copy root monorepo workspace files
COPY pnpm-lock.yaml* pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/config/package.json ./packages/config/
COPY apps/web/package.json ./apps/web/

# Install all workspace dependencies
RUN pnpm install --frozen-lockfile

# Copy sources
COPY packages/shared/ ./packages/shared/
COPY packages/config/ ./packages/config/
COPY apps/web/ ./apps/web/

ARG API_ORIGIN
RUN test -n "$API_ORIGIN" || (echo "API_ORIGIN build arg is required" && exit 1)
ENV API_ORIGIN=$API_ORIGIN
ENV NODE_ENV=production

# Build shared packages and web
RUN pnpm --filter @orb/shared build
RUN pnpm --filter @orb/config build
RUN pnpm --filter @orb/web build

# Reinstall without development dependencies for the runtime image
RUN CI=true pnpm install --frozen-lockfile --prod --ignore-scripts

# ------------------------------------------------------------------------------
# Stage 2: Production Runner
# ------------------------------------------------------------------------------
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
# next start reloads next.config.mjs, which requires API_ORIGIN, and server-side
# fetches read it too, so it is needed at runtime as well as build time.
ARG API_ORIGIN
ENV API_ORIGIN=$API_ORIGIN

# Create non-root system user
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 orbweb

COPY --from=builder --chown=orbweb:nodejs /app/pnpm-workspace.yaml ./
COPY --from=builder --chown=orbweb:nodejs /app/package.json ./
COPY --from=builder --chown=orbweb:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=orbweb:nodejs /app/packages ./packages
COPY --from=builder --chown=orbweb:nodejs /app/apps/web ./apps/web

USER orbweb
WORKDIR /app/apps/web

EXPOSE 8080

CMD ["sh", "-c", "exec node_modules/.bin/next start -H 0.0.0.0 -p ${PORT}"]
