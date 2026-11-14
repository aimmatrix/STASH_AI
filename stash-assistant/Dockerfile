# Stash Assistant: one always-on Node process (docs/hosting.md is the runbook).
#
#   docker build --build-arg GIT_SHA="$(git rev-parse HEAD)" -t stash-assistant .
#   docker run -p 8080:8080 -e PORT=8080 -v stash-data:/app/data -e STORE_KEY=... -e PUBLIC_BASE_URL=... stash-assistant
#
# Settings come from the host's environment variables (names in .env.example). No .env file and no
# secret is ever copied in, and SIMULATOR is never set here: this image is the live server.
FROM node:22-slim

WORKDIR /app

# tsx (which runs the TypeScript) is a devDependency, so the dev packages are installed too, exactly as
# the lock file says. The test and type-check tools are then taken out again (about 90 MB the server
# never loads); --no-save leaves package.json and package-lock.json as they are.
COPY package.json package-lock.json ./
RUN npm ci --include=dev --no-audit --no-fund \
 && npm rm --no-save --no-audit --no-fund vitest typescript @types/node \
 && npm cache clean --force

COPY tsconfig.json ./
COPY scripts ./scripts
COPY src ./src
COPY web ./web

# Everything the service keeps (data/stash.sqlite and a few plain files) lives in /app/data: mount a
# persistent disk there. The image does not declare that mount itself, on purpose: the host attaches
# the disk, and Railway refuses to build a Dockerfile that declares one.
RUN chmod 755 scripts/docker-entrypoint.sh && mkdir -p data && chown node:node data

# The commit shown by GET /api/health. Railway passes RAILWAY_GIT_COMMIT_SHA to a build that declares it.
ARG GIT_SHA=
ARG RAILWAY_GIT_COMMIT_SHA=
ENV GIT_SHA=${GIT_SHA:-${RAILWAY_GIT_COMMIT_SHA}} \
    HOST=0.0.0.0 \
    CLOCK_MODE=real

# PORT is left to the host (Railway sets it); with none the server listens on 4400.
EXPOSE 4400

USER node

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 4400) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]

# Exec form and no npm or shell wrapper left running: node is PID 1, so SIGTERM reaches it and the
# shutdown save runs. The entrypoint only prepares the data folder, then execs this command.
ENTRYPOINT ["/app/scripts/docker-entrypoint.sh"]
CMD ["node", "--import", "tsx", "src/server/index.ts"]
