# Stash Assistant: release checklist

Run this top to bottom for **every** deploy of the assistant, demo or production. Do not skip a step because the change looks small.
It takes about 20 minutes. The details behind each step are in `stash-assistant/docs/hosting.md` and
`stash-assistant/docs/security-runbook.md`.

Commands below are the ones to run every time. Anything you only do when something went wrong is written in plain words, never as a
command to paste.

## 1. The gate

In a clean checkout of the exact commit you will deploy:

```bash
cd stash-assistant
npm ci
npm run test:release
```

`test:release` runs the type check, every test in UTC, every test again in Pacific/Auckland, then the production build. It stops at the
first failure. The last line must be `== test:release: all four steps passed`. If any step failed, stop here: fix it, commit, start again.

Also check the commit you are deploying contains what is live now (another session may have deployed since you started):

```bash
curl -s https://<service domain>/api/health
git merge-base --is-ancestor <version from that answer> HEAD && echo "contains the live commit"
```

If it does not print `contains the live commit`, stop: rebase onto the live commit first, or you will roll someone else's work back.

## 2. A backup before the deploy

Safe while the server runs. In `railway ssh`, then `cd /app`:

```bash
npm run backup -- /app/data/backups/before-deploy-$(date -u +%Y%m%dT%H%M%SZ).sqlite
```

It must print `Backed up N user(s) ... (integrity: ok)`. If it failed, do not deploy: look at the free space first (the detailed health
view, `ops.disk`).

## 3. Deploy

Deploy outside the busy hours (not 12:30 to 14:00 or 20:00 to 21:00 UK time, when the scheduler sends most).

- Merge into the branch Railway deploys from. With "Wait for CI" on (see "Owner must do"), Railway builds only after the `assistant`
  workflow has passed.
- If Railway did not start a deployment by itself within a few minutes, start one from the service's Deployments tab.
- Watch the build and the deploy log until the new deployment says it is active.

## 4. Health, and the version is the commit

```bash
curl -s https://<service domain>/api/health
git rev-parse --short=12 HEAD
curl -s -H "X-Health-Secret: $HEALTH_SECRET" https://<service domain>/api/health
```

- The first answer says `"status":"ok"` and its `version` equals the second line.
- The detailed answer says `"clock":"real"`, a recent `ticker.lastRunAgeSeconds`, and `"problems":[]`.

If the version is not the commit, the deploy did not take: look at the deploy log before anything else.

## 5. One test text

From your own phone, text the service on the channel people use (WhatsApp or iMessage): `hi`. A reply must come within a minute. Then
one money question you know the answer to, for example `what did I spend today`.

## 6. The logs

In the deploy log of the new deployment:

- no line containing `Stash did not start`;
- `Simulator and control panel: off` (production) and `Clock: real time`;
- `Bank linking: UK Plaid ready`, with `Plaid production` on production and `Plaid sandbox` on the demo;
- `whatsapp templates: N of M set` (on production `missing:` must name nothing);
- `Backups: daily on the volume, off-box on` on production;
- no `warn` line you have not seen before. Read each one: they name settings, never values.

## 7. The monitor is green

- The uptime monitor on `/api/health` shows the service up.
- Ten minutes after the deploy, check the detailed health view again: still `"status":"ok"` and `"problems":[]`. (The backup, disk and
  send checks only count from ten minutes after a start, so a deploy is never failed by them.)

## 8. Clean up one-off settings

Open the service's Variables tab: `RUN_BEFORE_START` must not be there. If it is, delete it now and redeploy, or that command runs again
at every start. Also check a rollback did not bring it back.

## If something is wrong

- **The new build does not start or is unhealthy:** roll back from the Deployments tab (the last good deployment, the three dots,
  Rollback). The data on the volume is not rolled back. If the deploy log showed `The database is being upgraded from version N`, the
  old build cannot open the upgraded database: restore the `pre-upgrade-vN-<time>.sqlite` copy it named, with `npm run restore`
  (`stash-assistant/docs/security-runbook.md` section 4), and accept that everything since the upgrade is lost, or roll forward with a fix.
- **Replies are wrong but the service is up:** roll back the same way. Then write down what was wrong before you try again.
- **Data must be put back:** only with `npm run restore`, never by copying a file over the database (security runbook section 4).

## Owner must do (dashboard steps nobody else can)

1. **Railway, "Wait for CI":** the service's Settings, the deploy trigger for its branch, turn on "Wait for CI". Without it a push
   deploys whether the tests passed, failed or never ran.
2. **GitHub branch protection** on the branch Railway deploys from: require a pull request, and require the `assistant` workflow's
   jobs (`typecheck`, the four parts of `tests (UTC, …)`, the four parts of `tests (Pacific/Auckland, …)`, `build and hosting checks`)
   to pass before merging.
3. **GitHub Actions billing:** the workflow does not run while Actions is blocked by billing. Fix the billing in the account's
   Settings, Billing and plans. Until then, step 1 of this checklist (`npm run test:release`) is the only gate, so never skip it.
4. **An uptime monitor** on `https://<service domain>/api/health` that alerts on anything but 200, and `ALERT_WEBHOOK_URL` set to a chat
   channel you read.
5. **Off-box backup:** a private bucket at another provider (Cloudflare R2, Backblaze B2 or AWS S3) with a 30-day lifecycle rule, a key
   for that bucket only, and the `BACKUP_S3_*` settings. Then rehearse one restore on a scratch service.
