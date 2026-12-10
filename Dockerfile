# syntax=docker/dockerfile:1
FROM node:20-alpine AS base

FROM base AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund

COPY prisma ./prisma/
RUN npx prisma generate

FROM base AS prisma-cli
RUN apk add --no-cache libc6-compat
WORKDIR /opt/prisma-cli
COPY package.json ./
RUN --mount=type=cache,target=/root/.npm \
    PRISMA_VER=$(node -p "require('./package.json').dependencies.prisma") && \
    npm install --no-save --no-audit --no-fund "prisma@${PRISMA_VER}"

FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

RUN --mount=type=cache,target=/app/.next/cache \
    npx next build

FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
ENV PATH="/opt/prisma-cli/node_modules/.bin:${PATH}"

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=prisma-cli /opt/prisma-cli /opt/prisma-cli

USER nextjs

EXPOSE 3000

CMD ["node", "server.js"]
