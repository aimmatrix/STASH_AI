// Security run S7.2: the claims test. docs/security-page.md (the public security page, DRAFT) promises things; each promise carries a code
// note `<!-- claim: <id> -->` (or `<!-- claim: <id> switch=NAME -->`, `switch=A+B` when it needs both). CLAIMS below maps every id to the
// guard spec(s) that prove it. This file fails when:
//   - the page names a claim the table does not know (a new promise with no guard behind it);
//   - a table entry has no guard, or names a guard file that does not exist or holds no test;
//   - the table keeps a claim the page no longer makes (a stale entry);
//   - a claim's switch on the page differs from the table's, or names a switch the code never reads;
//   - the page (as published: code notes removed) uses a banned phrase;
//   - the honest limits (brief section 0) are missing from the page.
// A claim that depends on a switch is true only while that switch is on: the owner publishes a line only when its switch is on in
// production (no security-run switch is on today).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..');
const PAGE = join(ROOT, 'docs', 'security-page.md');

interface Claim {
  /** The test files (under test/) that fail the moment this claim stops being true. */
  guards: string[];
  /** The switches that must be on for the claim to be true (none: always true). */
  switches?: string[];
}

/** The one table: claim id -> its guards (and switches). */
export const CLAIMS: Record<string, Claim> = {
  // P1: AI
  'not-trained': { guards: ['providerGuard.spec.ts', 'safetyAnswers.spec.ts'], switches: ['PROVIDER_GUARD'] },
  'checked-providers': { guards: ['providerGuard.spec.ts'], switches: ['PROVIDER_GUARD'] },
  'least-to-ai': { guards: ['modelSafe.spec.ts', 'isolationSweep.spec.ts'] },
  'secrets-not-to-ai': { guards: ['modelSafe.spec.ts', 'secretTurn.spec.ts'] },
  'secrets-not-kept': { guards: ['secretTurn.spec.ts'], switches: ['SECRET_GUARD_ENABLED'] },
  // P2: private to you
  'only-you': { guards: ['isolationSweep.spec.ts'] },
  encrypted: { guards: ['sqliteStore.spec.ts', 'bankSync.spec.ts', 'rekey.spec.ts'] },
  'clean-logs': { guards: ['logs.spec.ts', 'structuredLogs.spec.ts', 'isolationSweep.spec.ts'] },
  'message-words-30-days': { guards: ['recordRetention.spec.ts', 'retentionReport.spec.ts'], switches: ['RECORD_RETENTION'] },
  'bank-payments-400-days': { guards: ['recordRetention.spec.ts'], switches: ['RECORD_RETENTION'] },
  'lapsed-90-days': { guards: ['recordRetention.spec.ts'], switches: ['RECORD_RETENTION'] },
  'backups-30-days': { guards: ['run9Retention.spec.ts'] },
  'lists-encrypted': { guards: ['sealedSideFiles.spec.ts'], switches: ['SEAL_SIDE_FILES'] },
  'private-pages': { guards: ['pageHeaders.spec.ts'] },
  // P3: cannot move money, not a tool for fraud
  'cannot-move-money': { guards: ['readOnlyBank.spec.ts'] },
  'no-test-tools-live': { guards: ['simulatorLiveGuard.spec.ts'] },
  'scam-warning': { guards: ['scamGuard.spec.ts'], switches: ['SCAM_GUARD_ENABLED'] },
  // P4: someone holding the phone
  'face-id': { guards: ['passkey.spec.ts', 'verifyRoutes.spec.ts', 'securityS4.spec.ts'], switches: ['PASSKEY_ENABLED'] },
  'face-id-public-key': { guards: ['passkey.spec.ts'], switches: ['PASSKEY_ENABLED'] },
  'everyday-no-check': { guards: ['securityS4.spec.ts'], switches: ['PASSKEY_ENABLED'] },
  'payback-hold': { guards: ['securityS4.spec.ts'], switches: ['PASSKEY_ENABLED'] },
  'change-notices': { guards: ['securityS4.spec.ts', 'privateMode.spec.ts', 'dataView.spec.ts'], switches: ['PASSKEY_ENABLED'] },
  'quiet-number': { guards: ['securityS4.spec.ts', 'isolationSweep.spec.ts'], switches: ['DORMANT_GUARD'] },
  'private-mode': { guards: ['privateMode.spec.ts', 'isolationSweep.spec.ts'], switches: ['PASSKEY_ENABLED'] },
  'emergency-stop': { guards: ['lockdownCli.spec.ts', 'rekey.spec.ts'] },
  // The person's own controls
  delete: { guards: ['stop.spec.ts', 'sqliteStore.spec.ts', 'deleteRace.spec.ts'] },
  'remove-bank': { guards: ['run9MultiBank.spec.ts'], switches: ['MULTI_BANK_ENABLED'] },
  stop: { guards: ['stop.spec.ts'] },
  'data-view': { guards: ['dataView.spec.ts'], switches: ['DATA_VIEW_ENABLED'] },
  export: { guards: ['dataView.spec.ts', 'isolationSweep.spec.ts'], switches: ['DATA_VIEW_ENABLED', 'PASSKEY_ENABLED'] },
  'safety-answers': { guards: ['safetyAnswers.spec.ts'], switches: ['SAFETY_ANSWERS_ENABLED'] },
};

/**
 * Phrases the page must never use (brief S7.1). "end-to-end encrypted" is allowed only as "not end-to-end encrypted" (the honest limit).
 * Read on the page as published: code notes (HTML comments) removed.
 */
export const BANNED: RegExp[] = [
  /(?<!not )end[- ]to[- ]end[- ]encrypt/i,
  /bank[- ](level|grade)/i,
  /military[- ]grade/i,
  /we (don't|do not|never) (store|keep|hold) (your|any) data/i,
  /zero[- ]risk/i,
  /\bno risk\b/i,
  /risk[- ]free/i,
  /100\s?% (secure|safe)/i,
  /\b(completely|totally|fully|perfectly) (secure|safe)\b/i,
  /unhackable/i,
];

/** The honest limits (brief section 0) the page must say. */
const LIMITS: RegExp[] = [
  /not end-to-end encrypted/i,       // chat is carried and read
  /can't hide or delete them/i,      // delivered messages stay on the phone
  /broke into the running server/i,  // a break-in to the running server can read live data
  /passcode/i,                       // Face ID versus the phone's own passcode
  /unless you turn private mode on/i, // figures already sent can be read
];

const CLAIM_NOTE = /<!--\s*claim:\s*([a-z0-9-]+)(?:\s+switch=([A-Z0-9_+]+))?\s*-->/g;

interface PageClaim { id: string; switches: string[]; line: number }

/** Every claim note on a page, in order. */
export function claimsOn(page: string): PageClaim[] {
  const out: PageClaim[] = [];
  page.split('\n').forEach((text, i) => {
    for (const m of text.matchAll(CLAIM_NOTE)) {
      out.push({ id: m[1], switches: m[2] ? m[2].split('+').filter(Boolean).sort() : [], line: i + 1 });
    }
  });
  return out;
}

/** The page as a reader sees it: every HTML comment removed. */
const published = (page: string): string => page.replace(/<!--[\s\S]*?-->/g, '');

/** Every problem with a page against a table. Empty means the page and the table agree. */
export function claimProblems(page: string, table: Record<string, Claim>, guardExists: (f: string) => boolean): string[] {
  const problems: string[] = [];
  const onPage = claimsOn(page);
  const ids = new Set(onPage.map((c) => c.id));
  for (const c of onPage) {
    const entry = table[c.id];
    if (!entry) { problems.push(`line ${c.line}: claim "${c.id}" is not in the table`); continue; }
    const want = [...(entry.switches ?? [])].sort();
    if (want.join('+') !== c.switches.join('+')) {
      problems.push(`line ${c.line}: claim "${c.id}" is marked switch=${c.switches.join('+') || '(none)'}, the table says ${want.join('+') || '(none)'}`);
    }
  }
  for (const [id, entry] of Object.entries(table)) {
    if (!ids.has(id)) problems.push(`the table has "${id}", which the page no longer claims`);
    if (entry.guards.length === 0) problems.push(`claim "${id}" has no guard`);
    for (const g of entry.guards) if (!guardExists(g)) problems.push(`claim "${id}": guard test/${g} does not exist or holds no test`);
  }
  const text = published(page);
  for (const re of BANNED) if (re.test(text)) problems.push(`the page uses a banned phrase (${re.source})`);
  return problems;
}

const guardFileOk = (f: string): boolean => {
  const p = join(ROOT, 'test', f);
  return /^[A-Za-z0-9.]+\.spec\.ts$/.test(f) && existsSync(p) && /\bit(\.each\([\s\S]*?\))?\(/.test(readFileSync(p, 'utf8'));
};

const srcFiles = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? srcFiles(p) : p.endsWith('.ts') ? [p] : [];
});

describe('S7.2 the public claims and the guards that prove them', () => {
  const page = readFileSync(PAGE, 'utf8');

  it('the page makes claims, and every one carries a code note the table knows, with a guard that exists', () => {
    expect(claimsOn(page).length).toBeGreaterThanOrEqual(Object.keys(CLAIMS).length);
    expect(claimProblems(page, CLAIMS, guardFileOk)).toEqual([]);
  });

  it('every switch a claim depends on is one the code really reads (a typo in the table or on the page fails here)', () => {
    const src = srcFiles(join(ROOT, 'src')).map((f) => readFileSync(f, 'utf8')).join('\n');
    const switches = new Set(Object.values(CLAIMS).flatMap((c) => c.switches ?? []));
    expect(switches.size).toBeGreaterThan(0);
    for (const s of switches) {
      expect(src, s).toMatch(new RegExp(`\\.${s}\\s*===\\s*'1'|['"]${s}['"]`));
    }
  });

  it('the honest limits (brief section 0) are on the page, in its own section', () => {
    const text = published(page);
    expect(text).toMatch(/^## Where our protection stops$/m);
    for (const re of LIMITS) expect(text, re.source).toMatch(re);
  });

  it('no claim sits in the honest-limits section (a limit is never a promise)', () => {
    const start = page.indexOf('## Where our protection stops');
    const end = page.indexOf('\n## ', start + 1);
    expect(start).toBeGreaterThan(0);
    expect(claimsOn(page.slice(start, end < 0 ? undefined : end))).toEqual([]);
  });
});

describe('S7.2 the checker itself fails when it should', () => {
  const base = '# Page\n\nStash cannot move your money. <!-- claim: cannot-move-money -->\n';
  const table: Record<string, Claim> = { 'cannot-move-money': { guards: ['readOnlyBank.spec.ts'] } };

  it('a page and table that agree: no problem', () => {
    expect(claimProblems(base, table, guardFileOk)).toEqual([]);
  });

  it('a claim the table does not know', () => {
    const page = `${base}We are great. <!-- claim: new-promise -->\n`;
    expect(claimProblems(page, table, guardFileOk).join('\n')).toMatch(/"new-promise" is not in the table/);
  });

  it('a claim with no guard, and a guard file that does not exist', () => {
    expect(claimProblems(base, { 'cannot-move-money': { guards: [] } }, guardFileOk).join('\n')).toMatch(/has no guard/);
    expect(claimProblems(base, { 'cannot-move-money': { guards: ['noSuchGuard.spec.ts'] } }, guardFileOk).join('\n')).toMatch(/does not exist/);
  });

  it('a stale table entry, and a switch that differs from the table', () => {
    expect(claimProblems(base, { ...table, gone: { guards: ['readOnlyBank.spec.ts'] } }, guardFileOk).join('\n')).toMatch(/"gone", which the page no longer claims/);
    const marked = base.replace('cannot-move-money -->', 'cannot-move-money switch=PASSKEY_ENABLED -->');
    expect(claimProblems(marked, table, guardFileOk).join('\n')).toMatch(/marked switch=PASSKEY_ENABLED/);
  });

  it('each banned phrase is caught on the page, but not inside a code note, and "not end-to-end encrypted" is allowed', () => {
    for (const phrase of ['Fully end-to-end encrypted.', 'Bank-level security.', "We don't store your data.", 'Zero risk.', 'Bank-grade encryption.']) {
      expect(claimProblems(`${base}${phrase}\n`, table, guardFileOk).join('\n'), phrase).toMatch(/banned phrase/);
    }
    expect(claimProblems(`${base}<!-- never write zero risk -->\nYour chat is not end-to-end encrypted to us.\n`, table, guardFileOk)).toEqual([]);
  });
});
