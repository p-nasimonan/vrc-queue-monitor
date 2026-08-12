FROM node:22-alpine AS base

RUN corepack enable && corepack prepare pnpm@10.30.0 --activate

WORKDIR /app

# Dependencies
# モノレポルートをcontextにするため、ルートのpnpm-lock.yamlを参照できる
FROM base AS deps
COPY apps/frontend/package.json ./package.json
COPY pnpm-lock.yaml* ./
RUN pnpm install --frozen-lockfile --ignore-scripts || pnpm install --ignore-scripts

# Builder
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY apps/frontend/ .

# Generate Panda CSS
RUN pnpm prepare

# Build (静的アセットを dist/ に出力)
RUN pnpm build

# Runner
FROM nginx:1.27-alpine AS runner

RUN apk add --no-cache gettext

COPY --from=builder /app/dist /usr/share/nginx/html
COPY apps/frontend/nginx.conf.template /etc/nginx/templates/nginx.conf.template
COPY apps/frontend/docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh

EXPOSE 80

ENTRYPOINT ["/docker-entrypoint.sh"]
