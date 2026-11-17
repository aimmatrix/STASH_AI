#!/bin/sh
# Container start for the Stash Assistant image (Dockerfile; runbook in docs/hosting.md).
#
# 1. The image runs as the non-root user `node`. Some hosts mount the data disk owned by root (Railway
#    does, and needs RAILWAY_RUN_UID=0 so the container starts as root). When started as root, this
#    gives /app/data to `node` and drops to it: the server itself never runs as root.
# 2. RUN_BEFORE_START, when set, is one command run before the server starts, for the jobs that need
#    the server stopped (only one process may open the database). Remove it once it has run. It is
#    stopped after RUN_BEFORE_START_SECONDS (240): the host's health check waits 300 seconds for the
#    server (railway.json), and a start that misses it is thrown away, leaving nothing running.
# 3. The server is exec'd, so it is PID 1 and SIGTERM reaches it (the shutdown save).
set -eu

DATA_DIR=/app/data

if [ "$(id -u)" = "0" ]; then
  mkdir -p "$DATA_DIR"
  # Hardening R6 (OPS-16): only when the folder itself is root-owned (a fresh disk). Once it is node's, a restart does not walk the
  # whole volume (the database and every backup) again.
  if [ "$(stat -c %u "$DATA_DIR")" = "0" ]; then
    chown -R node:node "$DATA_DIR"
  fi
  export HOME=/home/node
  exec setpriv --reuid=node --regid=node --init-groups "$0" "$@"
fi

if [ ! -w "$DATA_DIR" ]; then
  echo "Stash did not start: $DATA_DIR is not writable by user $(id -u). Mount the data disk there; on Railway also set RAILWAY_RUN_UID=0 (the server still runs as the node user)." >&2
  exit 1
fi

# On Railway with no volume at /app/data everything saved is lost at the next deploy.
if [ -n "${RAILWAY_ENVIRONMENT_NAME:-}" ] && [ "${RAILWAY_VOLUME_MOUNT_PATH:-}" != "$DATA_DIR" ]; then
  echo "Stash did not start: mount a Railway volume at $DATA_DIR so saved data survives a deploy." >&2
  exit 1
fi

if [ -n "${RUN_BEFORE_START:-}" ]; then
  limit="${RUN_BEFORE_START_SECONDS:-240}"
  echo "RUN_BEFORE_START is set: running it (for at most $limit seconds) before the server starts. Remove the variable afterwards." >&2
  if timeout --kill-after=10 "$limit" sh -c "$RUN_BEFORE_START"; then
    :
  else
    code=$?
    echo "Stash did not start: RUN_BEFORE_START failed (exit code $code; 124 means it ran out of time). Check the maintenance command before restarting." >&2
    exit "$code"
  fi
fi

exec "$@"
