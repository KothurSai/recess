# Single-service image: the API serves the built web app and Socket.IO on one port.

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN npm ci --no-audit --no-fund
COPY tsconfig.base.json ./
COPY scripts scripts
COPY packages packages
COPY apps apps
# Shown in the footer. Hosts that pass their settings to the build (Render does) fill it in.
ARG VITE_CONTACT_EMAIL
ENV VITE_CONTACT_EMAIL=$VITE_CONTACT_EMAIL
# Address of the always-on waiting room; shared links go through it.
ARG VITE_SHARE_URL
ENV VITE_SHARE_URL=$VITE_SHARE_URL
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
# Keep the heap well inside small (512 MB) free instances.
ENV NODE_ENV=production PORT=4000 SERVE_WEB_DIST=/app/apps/web/dist NODE_OPTIONS=--max-old-space-size=384
WORKDIR /app
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/package.json ./
COPY --from=build /app/packages/shared/package.json packages/shared/
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/apps/server/package.json apps/server/
COPY --from=build /app/apps/server/dist apps/server/dist
COPY --from=build /app/apps/server/drizzle apps/server/drizzle
COPY --from=build /app/apps/web/dist apps/web/dist
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- "http://127.0.0.1:${PORT:-4000}/api/health" || exit 1
# Migrations run automatically on boot (idempotent).
CMD ["node", "apps/server/dist/index.js"]
