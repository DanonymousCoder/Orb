# ==============================================================================
# Orb API - Google Cloud Run Dockerfile
# Multi-stage production build using pnpm workspaces
# ==============================================================================

FROM node:22-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

# ------------------------------------------------------------------------------
# Stage 1: Build & Prune Dependencies
# ------------------------------------------------------------------------------
FROM base AS builder
WORKDIR /app

# Copy root monorepo workspace files
COPY pnpm-lock.yaml* pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/rules/package.json ./packages/rules/
COPY packages/config/package.json ./packages/config/
COPY apps/api/package.json ./apps/api/

# Install all workspace dependencies
RUN pnpm install --frozen-lockfile

# Copy sources
COPY packages/shared/ ./packages/shared/
COPY packages/rules/ ./packages/rules/
COPY packages/config/ ./packages/config/
COPY apps/api/ ./apps/api/

# Build shared packages and api
RUN pnpm --filter @orb/shared build
RUN pnpm --filter @orb/rules build
RUN pnpm --filter @orb/config build
RUN pnpm --filter @orb/api build

# Reinstall without development dependencies for the runtime image
RUN CI=true pnpm install --frozen-lockfile --prod --ignore-scripts

# ------------------------------------------------------------------------------
# Stage 2: Production Runner
# ------------------------------------------------------------------------------
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080

RUN corepack enable

# Create non-root system user
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 orbapi

COPY --from=builder --chown=orbapi:nodejs /app/pnpm-workspace.yaml ./
COPY --from=builder --chown=orbapi:nodejs /app/package.json ./
COPY --from=builder --chown=orbapi:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=orbapi:nodejs /app/packages ./packages
COPY --from=builder --chown=orbapi:nodejs /app/apps/api ./apps/api

USER orbapi

EXPOSE 8080

CMD ["node", "apps/api/dist/index.js"]
