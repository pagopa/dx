FROM node:24-alpine@sha256:da569d43a16b0fb87cfd57abdbf55e8bf7175a19683ebca4328bbddb68061a4c

RUN apk add --no-cache libc6-compat

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml nx.json tsconfig.json ./
COPY .pnpmfile.cjs ./
COPY patches ./patches
COPY apps/dx-metrics/package.json ./apps/dx-metrics/
COPY packages/dx-metrics-core/package.json ./packages/dx-metrics-core/

# Corepack is no longer bundled with Node.js >= 25, so pnpm is installed with
# get-pnpm, which resolves the version pinned in package.json (`packageManager`).
ENV PNPM_HOME=/opt/pnpm
ENV PATH="$PNPM_HOME/bin:$PATH"

RUN npx --yes get-pnpm@latest --no-modify-path && \
    pnpm install --frozen-lockfile --filter dx-metrics...

COPY apps/dx-metrics ./apps/dx-metrics
COPY packages/dx-metrics-core ./packages/dx-metrics-core

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

WORKDIR /app/apps/dx-metrics

RUN npm run build && \
    cp -R /app/apps/dx-metrics/.next/standalone/. /app/

WORKDIR /app

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

USER nextjs

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "apps/dx-metrics/server.js"]
