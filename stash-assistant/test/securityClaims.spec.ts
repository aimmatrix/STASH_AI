// Security run S7.2: the claims test. docs/security-page.md (the public security page, DRAFT) promises things; each promise carries a code
// note `<!-- claim: <id> -->` (or `<!-- claim: <id> switch=NAME -->`, `switch=A+B` when it needs both). CLAIMS below maps every id to the
// guard spec(s) that prove it. This file fails when:
//   - the page names a claim the table does not know (a new promise with no guard behind it);
//   - a table entry has no guard, or names a guard file that does not exist or holds no test;
//   - the table keeps a claim the page no longer makes (a stale entry);
//   - a claim's switch on the page differs from the table's, or names a switch the code never reads;
//   - the page (as published: code notes removed) uses a banned phrase;
//   - while send money exists in the code (src/bank/plaidPayments.ts), the page states the OLD P3 promise ("Stash cannot move your
//     money", "can only read your bank", "read-only", "no way to move money"): owner answer 192 (16 Nov 2026) made P3 "Stash never
//     moves money without your approval at your bank";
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
  // P3: never moves money without your approval at your bank (owner answer 192), not a tool for fraud. Always true: bank/plaid.ts stays
  // read-only and the one payments file refuses every call unless SEND_MONEY_ENABLED=1 (readOnlyBank.spec.ts); a payment is only set up
  // after the person asks and says YES, and they approve it in their own bank's app (sendMoney.spec.ts).
  'never-without-approval': { guards: ['readOnlyBank.spec.ts', 'sendMoney.spec.ts'] },
  'payment-set-up': { guards: ['sendMoney.spec.ts'], switches: ['SEND_MONEY_ENABLED'] },
  'no-test-tools-live': { guards: ['simulatorLiveGuard.spec.ts'] },
  'scam-warning': { guards: ['scamGuard.spec.ts'], switches: ['SCAM_GUARD_ENABLED'] },
  'scam-hold': { guards: ['sendMoneySecurity.spec.ts'], switches: ['SCAM_GUARD_ENABLED'] },
  // P4: someone holding the phone
  'face-id': { guards: ['passkey.spec.ts', 'verifyRoutes.spec.ts', 'securityS4.spec.ts'], switches: ['PASSKEY_ENABLED'] },
  'face-id-public-key': { guards: ['passkey.spec.ts'], switches: ['PASSKEY_ENABLED'] },
  'everyday-no-check': { guards: ['securityS4.spec.ts'], switches: ['PASSKEY_ENABLED'] },
  'payback-hold': { guards: ['securityS4.spec.ts'], switches: ['PASSKEY_ENABLED'] },
  'change-notices': { guards: ['securityS4.spec.ts', 'privateMode.spec.ts', 'dataView.spec.ts'], switches: ['PASSKEY_ENABLED'] },
  'second-app-notice': { guards: ['secondAppNotice.spec.ts'], switches: ['SECOND_APP_NOTICE_ENABLED'] },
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

/**
 * The OLD P3 promise and its close variants. False while send money exists (owner answer 192: Stash can set a payment up, and the person
 * approves it at their bank), so the page may not say them then. "without your approval" after the words is the new promise, allowed.
 * Read on the page as published, like BANNED.
 */
const NOT_ABLE = String.raw`(?:cannot|can ?not|can't|can’t|could never|will never|is not able to|isn't able to|is unable to|has no way to)`;
const MONEY_WORD = String.raw`(?:your\s+|any\s+|the\s+)?(?:money|funds|cash)`;
export const OLD_P3: RegExp[] = [
  // "Stash cannot move your money", and the list form "Stash cannot:\n- Move money, make a payment..."
  new RegExp(String.raw`\b${NOT_ABLE}[\s:\-–]*(?:ever\s+)?(?:move|send|transfer|touch|pay out)\s+${MONEY_WORD}(?!\s+without your approval)`, 'i'),
  new RegExp(String.raw`\bnever\s+(?:moves?|sends?|transfers?|touch(?:es)?)\s+${MONEY_WORD}(?!\s+without your approval)`, 'i'),
  /\bno (?:way|path|means) (?:for (?:stash|us|it) )?to (?:move|send|transfer) (?:your |any )?(?:money|funds)/i,
  /\bcan only read\b/i,
  /\bread[- ]only\b/i,
];

/** Send money is in the code: the one payments file exists, or the code reads its switch. */
const sendMoneyInCode = (srcText: string): boolean =>
  existsSync(join(ROOT, 'src', 'bank', 'plaidPayments.ts')) || /['"]SEND_MONEY_ENABLED['"]/.test(srcText);

/** The honest limits (brief section 0) the page must say. */
const LIMITS: RegExp[] = [
  /not end-to-end encrypted/i,       // chat is carried and read
  /can't hide or delete them/i,      // delivered messages stay on the phone
  /broke into the running server/i,  // a break-in to the running server can read live data
  /passcode/i,                       // Face ID versus the phone's own passcode
  /unless you turn private mode on/i, // figures already sent can be read
  // P3 after owner answer 192: an unlocked phone plus the bank's app can approve a payment set up in chat; Stash cannot approve one.
  /could approve a payment set up in chat/i,
  /cannot approve anything itself/i,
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

/**
 * Every problem with a page against a table. Empty means the page and the table agree. `sendMoney` (default true, the fail-safe side):
 * send money exists in the code, so the old P3 promise is refused too.
 */
export function claimProblems(page: string, table: Record<string, Claim>, guardExists: (f: string) => boolean, sendMoney = true): string[] {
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
  if (sendMoney) {
    for (const re of OLD_P3) {
      if (re.test(text)) problems.push(`the page states the old P3 promise (${re.source}); with send money it is "Stash never moves money without your approval at your bank"`);
    }
  }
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

  it('send money exists in the code, so the old P3 promise is refused on the page (the rule is live, not skipped)', () => {
    const src = srcFiles(join(ROOT, 'src')).map((f) => readFileSync(f, 'utf8')).join('\n');
    expect(sendMoneyInCode(src)).toBe(true);
    expect(claimProblems(page, CLAIMS, guardFileOk, sendMoneyInCode(src))).toEqual([]);
    for (const re of OLD_P3) expect(published(page), re.source).not.toMatch(re);
    // The new promise is on the page, as an always-true line (no switch).
    expect(published(page)).toMatch(/Stash never moves money without your approval at your bank\./);
    expect(claimsOn(page).filter((c) => c.id === 'never-without-approval').every((c) => c.switches.length === 0)).toBe(true);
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
  const base = '# Page\n\nStash never moves money without your approval at your bank. <!-- claim: never-without-approval -->\n';
  const table: Record<string, Claim> = { 'never-without-approval': { guards: ['readOnlyBank.spec.ts', 'sendMoney.spec.ts'] } };

  it('a page and table that agree: no problem', () => {
    expect(claimProblems(base, table, guardFileOk)).toEqual([]);
  });

  it('a claim the table does not know', () => {
    const page = `${base}We are great. <!-- claim: new-promise -->\n`;
    expect(claimProblems(page, table, guardFileOk).join('\n')).toMatch(/"new-promise" is not in the table/);
  });

  it('a claim with no guard, and a guard file that does not exist', () => {
    expect(claimProblems(base, { 'never-without-approval': { guards: [] } }, guardFileOk).join('\n')).toMatch(/has no guard/);
    expect(claimProblems(base, { 'never-without-approval': { guards: ['noSuchGuard.spec.ts'] } }, guardFileOk).join('\n')).toMatch(/does not exist/);
  });

  it('a stale table entry, and a switch that differs from the table', () => {
    expect(claimProblems(base, { ...table, gone: { guards: ['readOnlyBank.spec.ts'] } }, guardFileOk).join('\n')).toMatch(/"gone", which the page no longer claims/);
    const marked = base.replace('never-without-approval -->', 'never-without-approval switch=PASSKEY_ENABLED -->');
    expect(claimProblems(marked, table, guardFileOk).join('\n')).toMatch(/marked switch=PASSKEY_ENABLED/);
  });

  it('each banned phrase is caught on the page, but not inside a code note, and "not end-to-end encrypted" is allowed', () => {
    for (const phrase of ['Fully end-to-end encrypted.', 'Bank-level security.', "We don't store your data.", 'Zero risk.', 'Bank-grade encryption.']) {
      expect(claimProblems(`${base}${phrase}\n`, table, guardFileOk).join('\n'), phrase).toMatch(/banned phrase/);
    }
    expect(claimProblems(`${base}<!-- never write zero risk -->\nYour chat is not end-to-end encrypted to us.\n`, table, guardFileOk)).toEqual([]);
  });

  it('while send money exists, the old P3 promise and its close variants are caught; the new promise is not; a code note may name them', () => {
    const OLD = [
      'Stash cannot move your money.', 'Stash cannot move your money. It can only read your bank.', "Stash can't move money.",
      'Stash can’t move your money.', 'Stash can not move any money.', 'We will never move your money.', 'Stash never moves your money.',
      'Stash never moves money.', 'It never touches your money.', 'Stash cannot:\n- Move money, make a payment or send a transfer.',
      'There is no way to move money in our code.', 'There is no path to move your money.', 'Stash is read-only.',
      'Your bank link is read only.', "Your bank's consent screen says Stash can only read.", 'Stash is unable to transfer your funds.',
    ];
    for (const phrase of OLD) {
      expect(claimProblems(`${base}${phrase}\n`, table, guardFileOk).join('\n'), phrase).toMatch(/old P3 promise/);
      // The default is the fail-safe side: send money exists unless told otherwise.
      expect(claimProblems(`${base}${phrase}\n`, table, guardFileOk, true).join('\n'), phrase).toMatch(/old P3 promise/);
      // With no send money in the code at all, the old promise is true again and is not refused.
      expect(claimProblems(`${base}${phrase}\n`, table, guardFileOk, false), phrase).toEqual([]);
    }
    for (const ok of [
      'Stash never moves money without your approval at your bank. Stash itself cannot approve a payment.',
      'Stash cannot:\n- Move money without your approval at your bank, or approve a payment for you.',
      'Linking your bank lets Stash read it, nothing more, and Stash only sets a payment up when you ask it to in chat.',
      'If someone has your phone unlocked and can also get into your bank\'s app, they could approve a payment set up in chat.',
      '<!-- the old wording was "Stash cannot move your money" (read-only) -->',
    ]) expect(claimProblems(`${base}${ok}\n`, table, guardFileOk), ok).toEqual([]);
  });
});
