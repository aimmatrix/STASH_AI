"""Staged release rollout: deploy exactly one function, probe, then continue.

Default prints the plan. --apply performs production writes. Stops on any failed
CLI command or unexpected auth response. Does not invoke authenticated senders.
"""
import argparse
import json
import subprocess
import urllib.error
import urllib.request
from pathlib import Path

PROJECT = 'inilmwnucqhxdnznlidt'
# Explicit reviewed scope. The first three have already passed staged probes.
FUNCTIONS = [
 'analyze-bank-statement', 'sync-entitlement',
 'lifecycle-push', 'notify-card-payments', 'notify-merchant-nudge',
 'personality-engine', 'payday-autosave', 'truelayer-cron-sync',
 'notify-large-transaction', 'notify-card-alerts', 'summer-week-close',
 'family-pro-reconcile', 'notify-runway-daily', 'challenge-daily-eval',
 'notify-family-limits', 'atlas-checkin', 'promo-expiry',
 'promo-announce', 'promo-announce-email',
]
parser = argparse.ArgumentParser()
parser.add_argument('--apply', action='store_true')
parser.add_argument('--start-at', choices=FUNCTIONS)
args = parser.parse_args()
functions = FUNCTIONS[FUNCTIONS.index(args.start_at):] if args.start_at else FUNCTIONS
if not args.apply:
    print('\n'.join(functions))
    raise SystemExit(0)
log_dir = Path('/tmp/stash-staged-release')
log_dir.mkdir(exist_ok=True)
for name in functions:
    print(f'Deploying one function: {name}', flush=True)
    with (log_dir / f'{name}.log').open('w') as log:
        subprocess.run(['supabase', 'functions', 'deploy', name, '--project-ref', PROJECT, '--use-api'],
                       stdout=log, stderr=subprocess.STDOUT, check=True)
    request = urllib.request.Request(
        f'https://{PROJECT}.supabase.co/functions/v1/{name}',
        data=b'{}', method='POST', headers={'Content-Type': 'application/json',
                                         'Authorization': 'Bearer release-audit-invalid'})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            status = response.status
    except urllib.error.HTTPError as error:
        status = error.code
    if status != 401:
        raise RuntimeError(f'{name}: expected auth rejection 401, got {status}; rollout stopped')
    live = json.loads(subprocess.check_output(['supabase', 'functions', 'list', '--project-ref', PROJECT, '-o', 'json'], stderr=subprocess.DEVNULL))
    deployed = next(row for row in live if row['slug'] == name)
    if deployed['status'] != 'ACTIVE':
        raise RuntimeError(f'{name}: not ACTIVE; rollout stopped')
    with (log_dir / 'verified.jsonl').open('a') as log:
        log.write(json.dumps({'function': name, 'version': deployed['version'], 'status': deployed['status'], 'auth_probe': status})+'\n')
    print(f'PASS {name}: ACTIVE version {deployed["version"]}, auth probe {status}', flush=True)
