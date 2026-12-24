# syntax=docker/dockerfile:1
# ============================================================
# LuxeCommerce — Multi-stage Dockerfile (Next.js 16 standalone + worker)
# Build:  docker build --build-arg DOCKER_BUILD=true -t luxecommerce .
# ============================================================

FROM node:20-alpine AS base
# Pin pnpm 10.x — pnpm 12+ không còn đọc "pnpm.overrides" trong package.json
# và sẽ fail với ERR_PNPM_LOCKFILE_CONFIG_MISMATCH khi --frozen-lockfile.
RUN corepack enable && corepack prepare pnpm@10.17.0 --activate
WORKDIR /app

# ---------- deps: cài toàn bộ dependencies (kể cả dev cho build & worker) ----------
FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

# ---------- builder: build Next.js standalone ----------
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV DOCKER_BUILD=true
# NEXT_PUBLIC_* được inline vào client bundle lúc build -> cần build args khi deploy thật.
# Thiếu args -> fallback placeholder (xem lib/supabase/client.ts), app build được nhưng
# client-side Supabase sẽ không kết nối được cho tới khi rebuild với args đúng.
ARG NEXT_PUBLIC_SUPABASE_URL=""
ARG NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=""
ARG SUPABASE_SERVICE_ROLE_KEY=""
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL
ENV NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
ENV SUPABASE_SERVICE_ROLE_KEY=$SUPABASE_SERVICE_ROLE_KEY
RUN pnpm build

# ---------- runner: production image (web + worker dùng chung) ----------
FROM node:20-alpine AS runner
RUN corepack enable && corepack prepare pnpm@10.17.0 --activate
WORKDIR /app
ENV NODE_ENV=production

# Non-root user
RUN addgroup -S nodejs && adduser -S nextjs -G nodejs

# Standalone Next.js server
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Source + full node_modules cho BullMQ worker (tsx scripts/worker.ts)
COPY --from=deps --chown=nextjs:nodejs /app/node_modules ./node_modules
COPY --chown=nextjs:nodejs package.json pnpm-lock.yaml tsconfig.json ./
COPY --chown=nextjs:nodejs lib ./lib
COPY --chown=nextjs:nodejs scripts ./scripts

USER nextjs
EXPOSE 3000
ENV PORT=3000 HOSTNAME=0.0.0.0

# Mặc định chạy web server; worker override bằng command trong compose
CMD ["node", "server.js"]
