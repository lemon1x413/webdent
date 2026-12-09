# Built from the repository root: docker build -f apps/api/Dockerfile .
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
# prisma generate picks the import extension from tsconfig, so it must be here before npm ci.
COPY tsconfig.base.json ./
COPY apps/api/tsconfig.json apps/api/tsconfig.build.json apps/api/
COPY apps/api/prisma apps/api/prisma
COPY apps/api/prisma.config.ts apps/api/
COPY apps/api/src/common/env.ts apps/api/src/common/
# postinstall runs prisma generate; it reads the schema only, so a placeholder URL is enough.
RUN DATABASE_URL=postgresql://build@localhost/build npm ci --workspace @webdent/api --include-workspace-root
COPY apps/api apps/api
RUN npm run build --workspace @webdent/api

# Runtime dependencies only. The Prisma client is already compiled into dist, so its
# generate step (and the dev-only prisma CLI) is not needed here.
FROM node:24-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace @webdent/api --omit=dev --ignore-scripts

FROM node:24-slim
ENV NODE_ENV=production UPLOADS_DIR=/data/uploads
WORKDIR /app
COPY --from=deps /app/node_modules node_modules
COPY --from=build /app/apps/api/dist apps/api/dist
COPY apps/api/package.json apps/api/
# The uploads volume is created from this folder, so the API user can write to it.
RUN mkdir -p /data/uploads && chown node:node /data/uploads
WORKDIR /app/apps/api
USER node
EXPOSE 3001
CMD ["node", "dist/src/main"]
