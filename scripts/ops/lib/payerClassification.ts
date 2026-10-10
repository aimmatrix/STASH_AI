// Pure payer classification + normalised MRR. No I/O: scripts/ops/payer-report.ts
// reads files and prints; everything decided here is unit-tested on fixtures built
// from the 10 Oct 2026 data pack (__tests__/payerReport.test.ts).
//
// Why this exists: three sources disagreed on 10 Oct. RevenueCat showed 4 active
// subscriptions / GBP 25 MRR; the database had stale mirror rows, an NGN row,
// is_pro=true accounts with no source and tier='free' on payers; PostHog had no
// subscription_started since June. profiles.is_pro / subscription_* are NOT payer
// markers (docs/ops/billing-entitlement-writers-2026-10.md). This classifies each
// account by the STRONGEST evidence available and says which evidence it used.
//
// Evidence ladder, strongest first:
//   revenuecat   a RevenueCat customer/transactions export row (owner export)
//   webhook      the revenuecat_webhook_events ledger (production vs sandbox, latest event)
//   store        store_subscription_evidence (server-written after a production lookup)
//   db_markers   mirror row + profile columns only. Never proof of payment.

export type PayerClass =
  | 'paid'
  | 'trial'
  | 'promotional_or_gifted'
  | 'sandbox'
  | 'expired_but_still_flagged'
  | 'unexplained'
  | 'none';

export type EvidenceLevel = 'revenuecat' | 'webhook' | 'store' | 'db_markers';

/** One row of scripts/ops/sql/payer-signals.sql (or the data pack's profiles-pro-signals.tsv). */
export interface SignalRow {
  uid: string;
  anon?: boolean;
  internal?: boolean;
  platform?: string | null;
  profile_currency?: string | null;
  is_pro?: boolean;
  sub_status?: string | null;
  tier?: string | null;
  pro_plan?: string | null;
  sub_expires?: string | null;
  creator_from?: string | null;
  creator_until?: string | null;
  referral_until?: string | null;
  points_until?: string | null;
  retention_until?: string | null;
  family_until?: string | null;
  /** store_subscription_evidence, flattened. */
  ev_store?: string | null;
  ev_period_type?: string | null;
  ev_paid?: boolean | null;
  ev_active_until?: string | null;
  /** The 'Stash AI Pro' recurring_payments mirror row (source = 'stash_pro'). */
  mirror_amount?: number | null;
  mirror_currency?: string | null;
  mirror_frequency?: string | null;
  mirror_next_due?: string | null;
  mirror_created?: string | null;
  /** Free-text forms from the data pack, parsed by normaliseRow. */
  store_evidence?: string | null;
  stash_pro_mirror_rows?: string | null;
}

/** Per-account facts from the revenuecat_webhook_events ledger (scripts/ops/sql/payer-events.sql). */
export interface WebhookFacts {
  uid: string;
  production_events: number;
  sandbox_events: number;
  last_event_type?: string | null;
  last_environment?: string | null;
  last_period_type?: string | null;
  last_event_at?: string | null;
  last_expiry_event_at?: string | null;
  last_start_or_renewal_at?: string | null;
}

/** One account from a RevenueCat export, reduced to what classification needs. */
export interface RevenueCatFacts {
  uid: string;
  store?: string | null;
  product_id?: string | null;
  sandbox?: boolean;
  /** active | trial | expired | refunded | billing_issue | unknown */
  status: 'active' | 'trial' | 'expired' | 'refunded' | 'billing_issue' | 'unknown';
  expires?: string | null;
  price?: number | null;
  currency?: string | null;
  /** Billing period of the product: monthly | yearly | lifetime. */
  frequency?: 'monthly' | 'yearly' | 'lifetime' | null;
}

export interface Classified {
  uid: string;
  internal: boolean;
  class: PayerClass;
  evidence: EvidenceLevel;
  /** Evidence is strong enough to call this verified (revenuecat / webhook / store), not just markers. */
  verified: boolean;
  reasons: string[];
  /** Normalised monthly value in GBP, or 0 when the account is not a paying one. */
  mrr_gbp: number;
  mrr_basis: string | null;
  flags: string[];
}

export interface ClassifyContext {
  now: number;
  webhook?: WebhookFacts | null;
  revenuecat?: RevenueCatFacts | null;
  fx: Record<string, number>;
}

// ─── FX: stated assumptions, overridable ─────────────────────────────────────
// Rough GBP per 1 unit. NGN is calibrated on the RevenueCat renewals the pack
// shows (N9,900 -> GBP 5.34 / 5.39 / 5.55, i.e. ~0.00054-0.00056). The others are
// round placeholders: override with --fx USD=0.74 when the exact figure matters.
export const DEFAULT_FX_TO_GBP: Record<string, number> = {
  GBP: 1,
  USD: 0.75,
  EUR: 0.86,
  NGN: 0.00055,
  TRY: 0.018,
};

// ─── Parsing helpers ─────────────────────────────────────────────────────────
/** Postgres text timestamps ('2026-10-15 00:00:00+00') and plain dates to epoch ms; null when absent/invalid. */
export function parseWhen(value: string | null | undefined): number | null {
  if (!value) return null;
  let s = String(value).trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) s = `${s}T00:00:00Z`;
  s = s.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00');
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : null;
}

const truthy = (v: unknown): boolean => v === true || v === 'true' || v === 't' || v === 'TRUE' || v === '1' || v === 1;

/** "6.99 GBP monthly next=2026-10-18 created=2026-09-09" (the data pack's free-text form). */
export function parseMirrorText(text: string | null | undefined): Partial<SignalRow> {
  if (!text) return {};
  const first = text.split('|')[0].trim();
  const m = first.match(/^([\d.]+)\s+([A-Z]{3})\s+(monthly|yearly)(?:\s+next=(\S+))?(?:\s+created=(\S+))?/i);
  if (!m) return {};
  return {
    mirror_amount: Number(m[1]),
    mirror_currency: m[2].toUpperCase(),
    mirror_frequency: m[3].toLowerCase(),
    mirror_next_due: m[4] ?? null,
    mirror_created: m[5] ?? null,
  };
}

/** Accept the SQL's JSON rows or the pack's TSV (string booleans, free-text mirror column). */
export function normaliseRow(raw: Record<string, unknown>): SignalRow {
  const text = (k: string): string | null => {
    const v = raw[k];
    return v === undefined || v === null || v === '' ? null : String(v);
  };
  const row: SignalRow = {
    uid: String(raw.uid ?? ''),
    anon: truthy(raw.anon),
    internal: truthy(raw.internal),
    platform: text('platform'),
    profile_currency: text('profile_currency'),
    is_pro: truthy(raw.is_pro),
    sub_status: text('sub_status'),
    tier: text('tier'),
    pro_plan: text('pro_plan'),
    sub_expires: text('sub_expires'),
    creator_from: text('creator_from'),
    creator_until: text('creator_until'),
    referral_until: text('referral_until'),
    points_until: text('points_until'),
    retention_until: text('retention_until'),
    family_until: text('family_until'),
    ev_store: text('ev_store'),
    ev_period_type: text('ev_period_type'),
    ev_paid: raw.ev_paid === undefined || raw.ev_paid === null || raw.ev_paid === '' ? null : truthy(raw.ev_paid),
    ev_active_until: text('ev_active_until'),
    mirror_amount: raw.mirror_amount === undefined || raw.mirror_amount === null || raw.mirror_amount === ''
      ? null : Number(raw.mirror_amount),
    mirror_currency: text('mirror_currency'),
    mirror_frequency: text('mirror_frequency'),
    mirror_next_due: text('mirror_next_due'),
    mirror_created: text('mirror_created'),
    store_evidence: text('store_evidence'),
    stash_pro_mirror_rows: text('stash_pro_mirror_rows'),
  };
  if (row.mirror_amount === null && row.stash_pro_mirror_rows) Object.assign(row, parseMirrorText(row.stash_pro_mirror_rows));
  return row;
}

// ─── Classification ──────────────────────────────────────────────────────────
const WINDOWS: [keyof SignalRow, string][] = [
  ['creator_until', 'creator gift'],
  ['referral_until', 'referral reward'],
  ['points_until', 'points reward'],
  ['retention_until', 'retention offer'],
  ['family_until', 'family'],
];

function activeWindows(row: SignalRow, now: number): string[] {
  const out: string[] = [];
  for (const [key, label] of WINDOWS) {
    const until = parseWhen(row[key] as string | null | undefined);
    if (until !== null && until > now) out.push(label);
  }
  return out;
}

export function monthlyGbp(
  amount: number | null | undefined,
  currency: string | null | undefined,
  frequency: string | null | undefined,
  fx: Record<string, number>,
): { value: number; basis: string } | null {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) return null;
  const ccy = (currency ?? 'GBP').toUpperCase();
  const rate = fx[ccy];
  if (rate === undefined) return null;
  const divisor = frequency === 'yearly' ? 12 : 1;
  const value = (amount * rate) / divisor;
  const basis = `${amount} ${ccy} ${frequency === 'yearly' ? 'yearly / 12' : 'monthly'}${ccy === 'GBP' ? '' : ` x ${rate}`}`;
  return { value: Math.round(value * 100) / 100, basis };
}

export function classifyAccount(row: SignalRow, ctx: ClassifyContext): Classified {
  const { now, fx } = ctx;
  const reasons: string[] = [];
  const flags: string[] = [];
  const base = { uid: row.uid, internal: !!row.internal };
  const result = (
    klass: PayerClass, evidence: EvidenceLevel, verified: boolean,
    mrr?: { value: number; basis: string } | null,
  ): Classified => ({
    ...base, class: klass, evidence, verified, reasons, flags,
    mrr_gbp: klass === 'paid' && mrr ? mrr.value : 0,
    mrr_basis: klass === 'paid' && mrr ? mrr.basis : null,
  });

  const periodEnd = parseWhen(row.sub_expires);
  const periodActive = periodEnd === null || periodEnd > now;
  const windows = activeWindows(row, now);
  const mirrorDue = parseWhen(row.mirror_next_due);
  const mirrorLive = mirrorDue !== null && mirrorDue >= now - 86_400_000;
  const hasMirror = row.mirror_amount != null || !!row.mirror_next_due;
  const mirrorMrr = monthlyGbp(row.mirror_amount, row.mirror_currency, row.mirror_frequency, fx);
  if (hasMirror && !mirrorMrr) flags.push('mirror row has no usable price/currency (add an FX rate with --fx)');
  const planIsNull = !row.pro_plan;
  if (row.is_pro && row.tier === 'free') flags.push("tier='free' on a Pro account (tier is not maintained; ignore it)");
  if (row.is_pro && planIsNull && (hasMirror || row.ev_store)) flags.push('pro_plan is null on an account with a store subscription');

  // 1. RevenueCat export: the strongest evidence.
  const rcf = ctx.revenuecat;
  if (rcf) {
    const rcMrr = monthlyGbp(rcf.price, rcf.currency, rcf.frequency === 'yearly' ? 'yearly' : 'monthly', fx) ?? mirrorMrr;
    if (rcf.sandbox) {
      reasons.push('RevenueCat export: sandbox purchase');
      return result('sandbox', 'revenuecat', true);
    }
    if ((rcf.store ?? '').toLowerCase() === 'promotional') {
      reasons.push('RevenueCat export: promotional entitlement (granted, GBP 0)');
      return result('promotional_or_gifted', 'revenuecat', true);
    }
    if (rcf.status === 'trial') {
      reasons.push('RevenueCat export: active free trial');
      return result('trial', 'revenuecat', true);
    }
    if (rcf.status === 'active' || rcf.status === 'billing_issue') {
      reasons.push(`RevenueCat export: ${rcf.status === 'billing_issue' ? 'in billing retry / grace' : 'active'} ${rcf.store ?? 'store'} subscription`);
      if (rcf.status === 'billing_issue') flags.push('billing issue: revenue at risk');
      if (!row.is_pro) flags.push('RevenueCat says active but profiles.is_pro is false (webhook/sync gap)');
      return result('paid', 'revenuecat', true, rcMrr);
    }
    if (rcf.status === 'expired' || rcf.status === 'refunded') {
      reasons.push(`RevenueCat export: ${rcf.status}`);
      if (row.is_pro && periodActive && !windows.length) {
        flags.push('profiles.is_pro still true although RevenueCat says ' + rcf.status);
        return result('expired_but_still_flagged', 'revenuecat', true);
      }
      if (hasMirror) {
        flags.push('stale mirror row: the Stash AI Pro bill row outlived the subscription');
        return result('expired_but_still_flagged', 'revenuecat', true);
      }
      return result('none', 'revenuecat', true);
    }
  }

  // 2. Webhook ledger: environment is known per event.
  const wh = ctx.webhook;
  if (wh) {
    if (wh.sandbox_events > 0 && wh.production_events === 0) {
      reasons.push('webhook ledger: only sandbox events');
      return result('sandbox', 'webhook', true);
    }
    const last = (wh.last_event_type ?? '').toUpperCase();
    if (wh.production_events > 0 && ['EXPIRATION', 'CANCELLATION'].includes(last) && row.is_pro && periodActive && !windows.length) {
      const expiredAt = parseWhen(wh.last_expiry_event_at ?? wh.last_event_at);
      if (expiredAt !== null && (periodEnd === null || periodEnd > expiredAt)) {
        reasons.push(`webhook ledger: last event ${last}, but profiles.is_pro is still true`);
        return result('expired_but_still_flagged', 'webhook', true);
      }
    }
  }

  // 3. Server-written store evidence (production only by construction).
  if (row.ev_store) {
    const until = parseWhen(row.ev_active_until);
    const live = until === null || until > now;
    if (live) {
      if (row.ev_period_type === 'trial') {
        reasons.push(`store evidence: free trial on ${row.ev_store}`);
        return result('trial', 'store', true);
      }
      reasons.push(`store evidence: ${row.ev_period_type ?? 'unknown'} period on ${row.ev_store}, ${row.ev_paid ? 'paid' : 'not paid'}`);
      return result(row.ev_paid ? 'paid' : 'trial', 'store', true, mirrorMrr);
    }
    reasons.push('store evidence has ended');
  }

  // 4. Database markers only. Never proof of payment, so never "verified".
  if (!row.is_pro) {
    if (hasMirror) {
      reasons.push('not Pro, but a Stash AI Pro bill row is still there');
      flags.push(mirrorLive ? 'live-looking mirror row on a non-Pro account' : 'stale mirror row (due date has passed)');
      return result('expired_but_still_flagged', 'db_markers', false);
    }
    return result('none', 'db_markers', false);
  }

  if (!periodActive) {
    reasons.push('is_pro is true but the period end has passed');
    return result('expired_but_still_flagged', 'db_markers', false);
  }

  if (hasMirror && mirrorLive && row.sub_status === 'active') {
    if (windows.length) {
      reasons.push(`mirror row present, but a free window is also running (${windows.join(', ')}), so payment is not proven`);
      flags.push('payment unproven: free window + mirror row');
      return result('promotional_or_gifted', 'db_markers', false);
    }
    reasons.push('live mirror row + active status + future period end (DB markers only; confirm in RevenueCat)');
    return result('paid', 'db_markers', false, mirrorMrr);
  }

  if (windows.length) {
    reasons.push(`running free window: ${windows.join(', ')}`);
    return result('promotional_or_gifted', 'db_markers', false);
  }

  if (hasMirror) {
    reasons.push('mirror row is past due but the account still reads Pro');
    return result('expired_but_still_flagged', 'db_markers', false);
  }

  reasons.push(
    `is_pro with no running window, no mirror row, no store evidence (status=${row.sub_status ?? 'null'}, period end ${row.sub_expires ?? 'null'})`,
  );
  if (periodEnd === null) flags.push('no period end: the nightly stale-Pro job never expires this flag');
  if (row.sub_status === 'inactive') flags.push("status 'inactive' makes the server gate refuse Pro while SQL gates and the client profile fallback may still allow it");
  return result('unexplained', 'db_markers', false);
}

// ─── Report ──────────────────────────────────────────────────────────────────
export interface ReportOptions {
  now?: number;
  fx?: Record<string, number>;
  webhook?: WebhookFacts[];
  revenuecat?: RevenueCatFacts[];
  /** MRR RevenueCat itself shows, for the comparison line. */
  rcMrrGbp?: number | null;
  rcActiveSubscriptions?: number | null;
}

export interface Report {
  generated_at: string;
  accounts_considered: number;
  excluded_anonymous: number;
  classes: Record<PayerClass, { all: number; real: number; internal: number }>;
  paid: { verified: number; db_markers_only: number; real_verified: number; real_unverified: number };
  mrr_gbp: { verified: number; unverified: number; total_real: number; internal_excluded: number };
  fx_assumptions: Record<string, number>;
  comparison: { revenuecat_mrr_gbp: number | null; revenuecat_active_subscriptions: number | null; delta_gbp: number | null } | null;
  accounts: Classified[];
  flags: { uid: string; flag: string }[];
  notes: string[];
}

const ZERO_CLASSES = (): Report['classes'] => ({
  paid: { all: 0, real: 0, internal: 0 },
  trial: { all: 0, real: 0, internal: 0 },
  promotional_or_gifted: { all: 0, real: 0, internal: 0 },
  sandbox: { all: 0, real: 0, internal: 0 },
  expired_but_still_flagged: { all: 0, real: 0, internal: 0 },
  unexplained: { all: 0, real: 0, internal: 0 },
  none: { all: 0, real: 0, internal: 0 },
});

const round2 = (n: number) => Math.round(n * 100) / 100;

export function buildReport(rows: SignalRow[], options: ReportOptions = {}): Report {
  const now = options.now ?? Date.now();
  const fx = { ...DEFAULT_FX_TO_GBP, ...(options.fx ?? {}) };
  const webhook = new Map((options.webhook ?? []).map((w) => [w.uid, w]));
  const revenuecat = new Map((options.revenuecat ?? []).map((r) => [r.uid, r]));
  const classes = ZERO_CLASSES();
  const accounts: Classified[] = [];
  let excludedAnonymous = 0;
  const mrr = { verified: 0, unverified: 0, internal: 0 };
  const paid = { verified: 0, db_markers_only: 0, real_verified: 0, real_unverified: 0 };
  const flags: Report['flags'] = [];

  for (const row of rows) {
    if (row.anon) { excludedAnonymous += 1; continue; }
    const c = classifyAccount(row, {
      now, fx, webhook: webhook.get(row.uid) ?? null, revenuecat: revenuecat.get(row.uid) ?? null,
    });
    accounts.push(c);
    classes[c.class].all += 1;
    classes[c.class][c.internal ? 'internal' : 'real'] += 1;
    for (const flag of c.flags) flags.push({ uid: c.uid, flag });
    if (c.class === 'paid') {
      if (c.verified) paid.verified += 1; else paid.db_markers_only += 1;
      if (!c.internal) { if (c.verified) paid.real_verified += 1; else paid.real_unverified += 1; }
      if (c.internal) mrr.internal += c.mrr_gbp;
      else if (c.verified) mrr.verified += c.mrr_gbp;
      else mrr.unverified += c.mrr_gbp;
    }
  }

  const totalReal = mrr.verified + mrr.unverified;
  const realPaid = paid.real_verified + paid.real_unverified;
  const notes = [
    'MRR = monthly price in GBP; yearly plans are divided by 12; trials, promotional, sandbox and gifted access count as 0.',
    'Internal/test accounts are listed but excluded from MRR.',
    'Only revenuecat / webhook / store evidence is called "verified". Mirror rows and profile columns alone are never proof of payment.',
    `FX to GBP (assumptions, override with --fx): ${Object.entries(fx).map(([k, v]) => `${k}=${v}`).join(', ')}.`,
  ];
  if (!options.revenuecat?.length) notes.push('No RevenueCat export supplied: every "paid" without store/webhook evidence is DB-markers-only. Reconcile it against the RevenueCat dashboard before quoting it.');
  if (!options.webhook?.length) notes.push('No webhook ledger supplied (apply migration 20261010152555 and run scripts/ops/sql/payer-events.sql) so sandbox cannot be told apart from production by events.');

  return {
    generated_at: new Date(now).toISOString(),
    accounts_considered: accounts.length,
    excluded_anonymous: excludedAnonymous,
    classes,
    paid,
    mrr_gbp: {
      verified: round2(mrr.verified), unverified: round2(mrr.unverified),
      total_real: round2(totalReal), internal_excluded: round2(mrr.internal),
    },
    fx_assumptions: fx,
    comparison: options.rcMrrGbp != null || options.rcActiveSubscriptions != null
      ? {
        revenuecat_mrr_gbp: options.rcMrrGbp ?? null,
        revenuecat_active_subscriptions: options.rcActiveSubscriptions ?? null,
        delta_gbp: options.rcMrrGbp != null ? round2(totalReal - options.rcMrrGbp) : null,
      }
      : null,
    accounts,
    flags,
    notes: realPaid === 0 ? [...notes, 'No real paid accounts found.'] : notes,
  };
}

// ─── RevenueCat export (owner-supplied CSV) ──────────────────────────────────
// Header names are matched loosely because RevenueCat's export columns have
// changed over time. Recognised (case-insensitive, spaces/underscores ignored):
//   app_user_id | customer_id        our user id (hashed here; never printed)
//   store                            app_store | play_store | promotional ...
//   product_id | product | product_identifier
//   status | subscription_status     active | trial | in_trial | expired | refunded | billing_issue | grace ...
//   is_sandbox | sandbox | environment
//   expires | expires_date | expiration_date | expiry
//   price | revenue | amount         price in `currency`
//   currency
// A row with no recognisable status is `unknown` and is ignored by classification.
export function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') quoted = false; else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur);
  return out;
}

const norm = (h: string) => h.toLowerCase().replace(/[\s_\-]/g, '');

export function parseRevenueCatCsv(
  csv: string,
  hashId: (id: string) => string,
): RevenueCatFacts[] {
  const lines = csv.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]).map(norm);
  const col = (...names: string[]) => headers.findIndex((h) => names.map(norm).includes(h));
  const idCol = col('app_user_id', 'customer_id', 'appuserid');
  if (idCol < 0) throw new Error('RevenueCat CSV needs an app_user_id (or customer_id) column');
  const storeCol = col('store');
  const productCol = col('product_id', 'product', 'product_identifier');
  const statusCol = col('status', 'subscription_status');
  const sandboxCol = col('is_sandbox', 'sandbox');
  const envCol = col('environment');
  const expCol = col('expires', 'expires_date', 'expiration_date', 'expiry');
  const priceCol = col('price', 'revenue', 'amount');
  const ccyCol = col('currency');

  const out: RevenueCatFacts[] = [];
  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line);
    const get = (i: number) => (i >= 0 ? (cells[i] ?? '').trim() : '');
    const id = get(idCol);
    if (!id) continue;
    const rawStatus = get(statusCol).toLowerCase();
    const status: RevenueCatFacts['status'] =
      /trial/.test(rawStatus) ? 'trial'
      : /refund/.test(rawStatus) ? 'refunded'
      : /billing|grace|retry/.test(rawStatus) ? 'billing_issue'
      : /expire|cancel(l)?ed_and|lapsed|inactive/.test(rawStatus) ? 'expired'
      : /active|subscribed|renew/.test(rawStatus) ? 'active'
      : 'unknown';
    const product = get(productCol) || null;
    const price = Number(get(priceCol));
    out.push({
      uid: hashId(id),
      store: get(storeCol).toLowerCase() || null,
      product_id: product,
      sandbox: truthy(get(sandboxCol)) || get(envCol).toLowerCase() === 'sandbox',
      status,
      expires: get(expCol) || null,
      price: Number.isFinite(price) && get(priceCol) !== '' ? price : null,
      currency: get(ccyCol).toUpperCase() || null,
      frequency: product ? (/lifetime/i.test(product) ? 'lifetime' : /year|annual|12m/i.test(product) ? 'yearly' : 'monthly') : null,
    });
  }
  return out;
}

/**
 * What a production-aware RevenueCat resolution (supabase/functions/_shared/revenueCatState.ts)
 * says about one account, reduced to the same facts a CSV export gives. Used by
 * scripts/ops/rc-reconcile.ts so the owner does not need a CSV to get "verified".
 * The v1 subscriber API carries no price, so price stays null and MRR falls back to
 * the account's bill row.
 */
export interface ResolvedStateLike {
  isPro: boolean;
  expiresAt: string | null;
  productId: string | null;
  environment: 'production' | 'sandbox' | 'promotional' | null;
  sandboxIgnored: boolean;
  evidence: { store: string; product_id: string; period_type: string; paid: boolean; active_until: string | null } | null;
}

export function revenueCatFactsFromState(uid: string, state: ResolvedStateLike, now = Date.now()): RevenueCatFacts {
  const productId = state.productId ?? state.evidence?.product_id ?? null;
  const frequency: RevenueCatFacts['frequency'] = productId
    ? (/lifetime/i.test(productId) ? 'lifetime' : /year|annual|12m/i.test(productId) ? 'yearly' : 'monthly')
    : null;
  const base = { uid, product_id: productId, frequency, price: null, currency: null, expires: state.expiresAt };
  if (state.isPro) {
    if (state.environment === 'sandbox') return { ...base, status: 'active', sandbox: true, store: state.evidence?.store ?? null };
    if (state.environment === 'promotional') return { ...base, status: 'active', store: 'promotional' };
    const trial = state.evidence?.period_type === 'trial';
    return { ...base, status: trial ? 'trial' : 'active', store: state.evidence?.store ?? null };
  }
  if (state.sandboxIgnored) return { ...base, status: 'expired', sandbox: true, store: null };
  const ended = state.expiresAt !== null && Date.parse(state.expiresAt) <= now;
  return { ...base, status: ended ? 'expired' : 'unknown', store: null };
}

export function renderReport(report: Report): string {
  const lines: string[] = [];
  lines.push(`Payer report ${report.generated_at}`);
  lines.push(`Accounts with a Pro signal: ${report.accounts_considered} (anonymous sessions excluded: ${report.excluded_anonymous})`);
  lines.push('');
  lines.push('class                         real  internal');
  for (const [name, n] of Object.entries(report.classes)) {
    if (name === 'none' && n.all === 0) continue;
    lines.push(`${name.padEnd(29)} ${String(n.real).padStart(4)}  ${String(n.internal).padStart(8)}`);
  }
  lines.push('');
  lines.push(`Paying (real): ${report.paid.real_verified} verified, ${report.paid.real_unverified} on DB markers only`);
  lines.push(`MRR (GBP, normalised): verified ${report.mrr_gbp.verified.toFixed(2)} + unverified ${report.mrr_gbp.unverified.toFixed(2)} = ${report.mrr_gbp.total_real.toFixed(2)}  (internal excluded: ${report.mrr_gbp.internal_excluded.toFixed(2)})`);
  if (report.comparison) {
    const c = report.comparison;
    lines.push(`RevenueCat shows: ${c.revenuecat_active_subscriptions ?? '?'} active subscriptions, GBP ${c.revenuecat_mrr_gbp ?? '?'} MRR; difference ${c.delta_gbp ?? '?'}`);
  }
  lines.push('');
  lines.push('uid         class                      evidence    ver  mrr    why');
  for (const a of report.accounts) {
    lines.push(`${a.uid.padEnd(11)} ${a.class.padEnd(26)} ${a.evidence.padEnd(11)} ${a.verified ? 'yes' : 'no '}  ${a.mrr_gbp.toFixed(2).padStart(5)}  ${a.internal ? '[internal] ' : ''}${a.reasons.join('; ')}`);
  }
  if (report.flags.length) {
    lines.push('');
    lines.push('Flags:');
    for (const f of report.flags) lines.push(`  ${f.uid}  ${f.flag}`);
  }
  lines.push('');
  for (const n of report.notes) lines.push(`* ${n}`);
  return lines.join('\n');
}
