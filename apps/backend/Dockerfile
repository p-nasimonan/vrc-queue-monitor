# ---- Dependencies (build-time; includes dev deps for tsc) ----
FROM node:22-alpine AS deps
WORKDIR /app
RUN npm install -g pnpm@10.30.0
COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml ./
COPY apps/backend/package.json ./apps/backend/
RUN pnpm install --frozen-lockfile --filter vrc-queue-monitor-backend || pnpm install --filter vrc-queue-monitor-backend

# ---- Build ----
FROM deps AS build
WORKDIR /app
COPY apps/backend/tsconfig.json ./apps/backend/
COPY apps/backend/tsconfig.build.json ./apps/backend/
COPY apps/backend/src ./apps/backend/src
RUN cd apps/backend && ./node_modules/.bin/tsc -p tsconfig.build.json

# ---- Production (runtime-only dependencies) ----
FROM node:22-alpine AS production
WORKDIR /app

RUN addgroup -g 1001 appgroup && adduser -u 1001 -G appgroup -S appuser

COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml ./
COPY apps/backend/package.json ./apps/backend/
RUN npm install -g pnpm@10.30.0
RUN pnpm install --prod --frozen-lockfile --filter vrc-queue-monitor-backend || pnpm install --prod --filter vrc-queue-monitor-backend

# Compiled application
COPY --from=build --chown=appuser:appgroup /app/apps/backend/dist ./apps/backend/dist

USER appuser
WORKDIR /app/apps/backend

CMD ["node", "dist/main.js"]
