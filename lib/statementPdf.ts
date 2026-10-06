// lib/statementPdf.ts
//
// Pure HTML builder for the Pro PDF statement ("Private Banking Briefing"
// design, picked from the Stitch mockups 2026-06-12 — see
// docs/pdf-statement-redesign-prompt.md). Pure imports only: this module must
// stay free of expo/react-native dependencies so the jest suite can load it.
//
// Page 1: dark cover — period, total liquidity, net position, weekly safe spend (daily under a Runway).
// Page 2: weekly safe-to-spend (daily under a Runway) + cycle progress + accounts ledger + analyst note.
// Page 3: inflows/outflows/net, category weights, subscriptions, transactions.

import { isCountableSpend } from './transactionFilters';

export type StatementAccountKind = 'TRANSACTION' | 'SAVINGS' | 'CREDIT_CARD' | 'WALLET';

export interface StatementAccount {
    name: string;
    /** Last 4 digits of the account/card number, when known. */
    last4?: string | null;
    kind: StatementAccountKind;
    /** Major units. Credit cards: negative = amount owed. */
    balance: number;
    /** Per-account daily safe-to-spend (major units), when applicable. */
    dailySafeToSpend?: number | null;
}

export interface StatementCategory {
    name: string;
    amount: number;
    /** 0..1 share of total outflows. */
    share: number;
}

export interface StatementSubscription {
    name: string;
    monthlyAmount: number;
}

export interface StatementTransaction {
    /** ISO date string. */
    date: string;
    description: string;
    category: string;
    amount: number;
}

export interface StatementData {
    ownerName: string;
    /** e.g. "June 2026", "Last 3 Months" */
    periodLabel: string;
    /** Cover display lines, e.g. ["JUNE", "2026"] or ["ALL", "TIME"] */
    titleLines: string[];
    /** e.g. "ST-2026-06" */
    statementRef: string;
    /** e.g. "12 June 2026" */
    generatedOn: string;
    currencySymbol: string;
    totalLiquidity: number;
    /** Inflows − outflows over the statement period. */
    netPosition: number;
    /** The hero's figure (lib/heroFigure.ts). Null = unavailable (a Runway read
     *  failed): printed as a dash, never a budget figure the hero would not show. */
    dailySafeToSpend: number | null;
    /** The hero's WEEKLY figure (signed: negative = over), when the hero headlines the week
     *  (lib/weeklySafeToSpend.ts). When set the statement prints it as THE safe to spend, so
     *  the PDF says what the app says; absent (a Runway hero, an unavailable read) the
     *  daily figure above is printed as before. */
    weeklySafeToSpend?: number | null;
    /** Null for stretch-mode users (no scheduled payday). */
    daysUntilPayday: number | null;
    /** Stretch-mode horizon, shown instead of the payday countdown. */
    stretchHorizonDays?: number | null;
    /** 0..1 — how far through the pay cycle we are. */
    cycleProgress: number;
    accounts: StatementAccount[];
    inflows: number;
    outflows: number;
    categories: StatementCategory[];
    subscriptions: StatementSubscription[];
    subscriptionsMonthlyTotal: number;
    transactions: StatementTransaction[];
    /** When set, the statement is scoped to a single category. Drives the
     *  period stamp, the "where it went" merchant breakdown, and the note. */
    categoryFilter?: string | null;
}

export function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/** "£1,284.55" / "-£428.31" / "+£808.45" (with explicit sign). */
export function formatMoney(amount: number, symbol: string, opts?: { sign?: boolean }): string {
    const abs = Math.abs(amount).toLocaleString('en-GB', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
    const neg = amount < 0 ? '-' : '';
    const pos = opts?.sign && amount > 0 ? '+' : '';
    return `${neg}${pos}${symbol}${abs}`;
}

/** Deterministic one-liner for the dark "Analyst note" block on page 2. */
export function buildAnalystNote(inflows: number, outflows: number, symbol: string): string {
    const net = inflows - outflows;
    if (net >= 1) {
        return `Surplus of ${formatMoney(net, symbol)} retained this period. Moving it into savings keeps it out of day-to-day spend.`;
    }
    if (net <= -1) {
        return `Outflows exceeded inflows by ${formatMoney(Math.abs(net), symbol)} this period — the category weights show where it went.`;
    }
    return 'Inflows and outflows balanced this period.';
}

/** Category-scoped variant of the analyst note: total spent in one category. */
export function buildCategoryNote(outflows: number, category: string, symbol: string): string {
    return `You spent ${formatMoney(outflows, symbol)} on ${category} this period — the merchant breakdown shows where it went.`;
}

/** Aggregate countable outflows into top-N category weights. */
export function topCategories(
    rows: { amount: number | string | null; category?: string | null }[],
    limit = 5,
): StatementCategory[] {
    const byCategory = new Map<string, number>();
    let total = 0;
    for (const r of rows) {
        // Countable spend only — excludes positives, internal transfers and
        // manual balance Adjustment rows, so the category weights match the
        // outflows total (which already filters via isCountableSpend).
        if (!isCountableSpend({ amount: r.amount, category: r.category })) continue;
        const amt = Number(r.amount);
        const name = (r.category || 'Other').trim() || 'Other';
        const abs = Math.abs(amt);
        byCategory.set(name, (byCategory.get(name) || 0) + abs);
        total += abs;
    }
    return [...byCategory.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([name, amount]) => ({ name, amount, share: total > 0 ? amount / total : 0 }));
}

/** Aggregate countable outflows into top-N merchant weights (within a category
 *  scope). Mirrors topCategories but keys on merchant/description. */
export function topMerchants(
    rows: { amount: number | string | null; merchant?: string | null; description?: string | null }[],
    limit = 5,
): StatementCategory[] {
    const byMerchant = new Map<string, number>();
    let total = 0;
    for (const r of rows) {
        const amt = Number(r.amount);
        if (!Number.isFinite(amt) || amt >= 0) continue;
        const name = ((r.merchant || r.description || 'Other').trim()) || 'Other';
        const abs = Math.abs(amt);
        byMerchant.set(name, (byMerchant.get(name) || 0) + abs);
        total += abs;
    }
    return [...byMerchant.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([name, amount]) => ({ name, amount, share: total > 0 ? amount / total : 0 }));
}

const ACCOUNT_TAGS: Record<StatementAccountKind, { label: string; accent: boolean }> = {
    TRANSACTION: { label: 'ACTIVE', accent: true },
    SAVINGS: { label: 'RESERVE', accent: false },
    CREDIT_CARD: { label: 'CREDIT', accent: false },
    WALLET: { label: 'CASH', accent: true },
};

const ACCOUNT_SUBLABELS: Record<StatementAccountKind, string> = {
    TRANSACTION: 'Current account',
    SAVINGS: 'Savings reserve',
    CREDIT_CARD: 'Credit facility',
    WALLET: 'Cash wallet',
};

function txDate(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d
        .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        .toUpperCase();
}

export function buildStatementHtml(data: StatementData): string {
    const sym = data.currencySymbol;
    const owner = escapeHtml(data.ownerName).toUpperCase();
    const filtered = !!(data.categoryFilter && data.categoryFilter.trim());
    // The category stamp rides every period label, on all 3 pages.
    const stamp = filtered ? ` · ${escapeHtml(data.categoryFilter!.trim().toUpperCase())}` : '';
    const period = escapeHtml(data.periodLabel) + stamp;
    const periodUpper = escapeHtml(data.periodLabel).toUpperCase() + stamp;

    const titleHtml = data.titleLines
        .map(line => `<div>${escapeHtml(line.toUpperCase())}</div>`)
        .join('');

    // The headline safe to spend: the week's (signed) when the hero headlines the week, else
    // the daily figure; a dash when it is unavailable.
    const weekly = typeof data.weeklySafeToSpend === 'number' && Number.isFinite(data.weeklySafeToSpend);
    const weeklyOver = weekly && (data.weeklySafeToSpend as number) < 0;
    const headlineValue = weekly ? (data.weeklySafeToSpend as number) : data.dailySafeToSpend;
    const stsHeadline = headlineValue == null ? '—' : formatMoney(headlineValue, sym);

    const netClass = data.netPosition >= 0 ? 'emerald' : 'red';
    const cyclePct = Math.round(Math.min(1, Math.max(0, data.cycleProgress)) * 100);
    const cycleRight = data.daysUntilPayday !== null
        ? `${data.daysUntilPayday} DAY${data.daysUntilPayday === 1 ? '' : 'S'} UNTIL PAYDAY`
        : `${data.stretchHorizonDays || 30}-DAY HORIZON`;

    const accountRows = data.accounts.map(acc => {
        const tag = ACCOUNT_TAGS[acc.kind];
        const last4 = acc.last4 ? ` <span class="acct-num">·· ${escapeHtml(acc.last4)}</span>` : '';
        const sts = acc.dailySafeToSpend && acc.dailySafeToSpend > 0
            ? `<div class="acct-sts">${formatMoney(acc.dailySafeToSpend, sym)} / DAY</div>`
            : '';
        return `
      <div class="acct-row">
        <div class="acct-left">
          <div class="acct-name">${escapeHtml(acc.name)}${last4}</div>
          <div class="micro steel">${ACCOUNT_SUBLABELS[acc.kind].toUpperCase()}</div>
        </div>
        <div class="acct-right">
          <div class="acct-balance">${formatMoney(acc.balance, sym)}</div>
          <span class="tag${tag.accent ? ' tag-accent' : ''}">${tag.label}</span>
          ${sts}
        </div>
      </div>`;
    }).join('');

    // In filtered mode a one-row 100%-category table is useless — the caller
    // passes a merchant breakdown (topMerchants over the FULL filtered row set)
    // in data.categories instead. Deriving it here from data.transactions would
    // silently compute over the 400-row-capped table.
    const weights = data.categories;
    const weightLabel = filtered ? 'WHERE IT WENT' : 'CATEGORY WEIGHTS';
    const categoryRows = weights.map(c => `
      <div class="weight-row">
        <div class="weight-head">
          <span class="weight-name">${escapeHtml(c.name)}</span>
          <span class="mono">${formatMoney(c.amount, sym)}</span>
        </div>
        <div class="bar"><div class="bar-fill" style="width:${Math.round(c.share * 100)}%"></div></div>
      </div>`).join('');

    const subRows = data.subscriptions.map(s => `
      <div class="sub-row">
        <span>${escapeHtml(s.name)}</span>
        <span class="mono">${formatMoney(s.monthlyAmount, sym)}</span>
      </div>`).join('');

    const txRows = data.transactions.map(t => {
        const income = t.amount > 0;
        return `
      <tr>
        <td class="mono micro steel nowrap">${txDate(t.date)}</td>
        <td class="tx-desc">${escapeHtml(t.description)}</td>
        <td><span class="tag${income ? ' tag-accent' : ''}">${escapeHtml(t.category.toUpperCase())}</span></td>
        <td class="mono nowrap" style="text-align:right;color:${income ? '#10B981' : '#16181D'}">${formatMoney(t.amount, sym, { sign: true })}</td>
      </tr>`;
    }).join('');

    const confidential = `CONFIDENTIAL — PREPARED FOR ${owner}`;

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  :root { color-scheme: light; }
  body {
    font-family: -apple-system, 'Helvetica Neue', Arial, sans-serif;
    background: #FAFAF8; color: #16181D; font-size: 13px;
  }
  .mono { font-family: ui-monospace, 'SF Mono', Menlo, 'Courier New', monospace; }
  .micro {
    font-family: ui-monospace, 'SF Mono', Menlo, 'Courier New', monospace;
    font-size: 8px; letter-spacing: 1.6px; text-transform: uppercase; font-weight: 600;
  }
  .steel { color: #6B7280; }
  .emerald { color: #10B981; }
  .red { color: #DC4A4A; }
  .nowrap { white-space: nowrap; }
  .page { page-break-after: always; }
  .page:last-child { page-break-after: auto; }

  /* ── Page 1 — cover ───────────────────────────────────────── */
  .cover {
    background: #0E1116; color: #fff;
    border-left: 3px solid #10B981;
    padding: 44px 48px 28px;
    /* Fill the printed page; the flex spacers absorb the slack. Falls back
       to content height if the engine mishandles vh in paged media. */
    min-height: calc(100vh - 8px);
    display: flex; flex-direction: column;
  }
  .cover-spacer { flex: 1; }
  .cover-top { display: flex; justify-content: space-between; align-items: flex-start; }
  .cover-title {
    margin-top: 96px; font-size: 84px; font-weight: 800;
    letter-spacing: -3px; line-height: 0.95;
  }
  .cover-stats { margin-top: 88px; display: flex; gap: 72px; }
  .cover-stat .micro { color: #6B7280; margin-bottom: 10px; }
  .cover-stat-value { font-family: ui-monospace, 'SF Mono', Menlo, monospace; font-size: 22px; font-weight: 700; }
  .cover-sts { margin-top: 88px; }
  .cover-sts .micro { color: #6B7280; margin-bottom: 12px; }
  .cover-sts-value { font-family: ui-monospace, 'SF Mono', Menlo, monospace; font-size: 46px; font-weight: 700; }
  .cover-sts-value .per-day { font-size: 14px; color: #6B7280; font-weight: 500; }
  .cover-mark {
    width: 64px; height: 64px; background: #10B981; border-radius: 6px;
    display: flex; align-items: center; justify-content: center;
    margin: 28px 0 0 auto;
    color: #0E1116; font-size: 30px; font-weight: 900;
  }
  .cover-foot {
    margin-top: 26px; padding-top: 14px;
    border-top: 1px solid rgba(255,255,255,0.14);
    display: flex; justify-content: space-between;
  }
  .cover-foot .micro { color: #6B7280; }

  /* ── Light pages ──────────────────────────────────────────── */
  .sheet { padding: 36px 44px 28px; }
  .sheet-head {
    display: flex; justify-content: space-between; align-items: baseline;
    padding-bottom: 14px; border-bottom: 1px solid #16181D; margin-bottom: 26px;
  }
  .wordmark { font-size: 17px; font-weight: 800; letter-spacing: 2px; }
  .columns { display: flex; gap: 32px; }
  .rail { width: 132px; flex-shrink: 0; }
  .rail-item { margin-bottom: 22px; }
  .rail-item .micro { color: #9CA3AF; margin-bottom: 5px; }
  .rail-value { font-size: 12px; font-weight: 600; }
  .main { flex: 1; min-width: 0; }

  .sts-box { border: 1px solid #E7E5E0; background: #fff; padding: 20px 22px 18px; }
  .sts-box .micro { color: #6B7280; }
  .sts-amount {
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 38px; font-weight: 700; margin: 10px 0 2px;
  }
  .sts-amount .avail { font-size: 10px; letter-spacing: 1.4px; color: #6B7280; font-weight: 600; }
  .cycle { margin-top: 16px; padding-top: 14px; border-top: 1px solid #E7E5E0; }
  .cycle-head { display: flex; justify-content: space-between; margin-bottom: 8px; }
  .bar { height: 3px; background: #E7E5E0; }
  .bar-fill { height: 3px; background: #10B981; }

  .section-label { margin: 26px 0 4px; color: #6B7280; }
  .acct-row {
    display: flex; justify-content: space-between; align-items: flex-start;
    padding: 13px 0; border-bottom: 1px solid #E7E5E0;
  }
  .acct-name { font-size: 13px; font-weight: 700; margin-bottom: 4px; }
  .acct-num { font-family: ui-monospace, Menlo, monospace; font-weight: 500; color: #6B7280; font-size: 12px; }
  .acct-right { text-align: right; }
  .acct-balance { font-family: ui-monospace, 'SF Mono', Menlo, monospace; font-size: 13px; font-weight: 700; margin-bottom: 5px; }
  .acct-sts { font-family: ui-monospace, Menlo, monospace; font-size: 9px; letter-spacing: 1px; color: #10B981; font-weight: 700; margin-top: 5px; }
  .tag {
    display: inline-block; border: 1px solid #E7E5E0; padding: 2px 7px;
    font-family: ui-monospace, Menlo, monospace; font-size: 8px;
    letter-spacing: 1.2px; font-weight: 700; color: #6B7280; background: #fff;
  }
  .tag-accent { color: #10B981; border-color: rgba(16,185,129,0.45); background: rgba(16,185,129,0.07); }

  .note {
    margin-top: 28px; background: #0E1116; color: #fff; padding: 18px 22px;
  }
  .note .micro { color: #10B981; margin-bottom: 9px; }
  .note-text { font-size: 12.5px; font-style: italic; line-height: 1.55; color: #E5E7EB; }

  .sheet-foot {
    margin-top: 30px; padding-top: 12px; border-top: 1px solid #E7E5E0;
    display: flex; justify-content: space-between;
  }
  .sheet-foot .micro { color: #9CA3AF; }

  /* ── Page 3 — dynamics ────────────────────────────────────── */
  .stat-grid { display: flex; gap: 14px; margin-bottom: 30px; }
  .stat-box { flex: 1; border: 1px solid #E7E5E0; background: #fff; padding: 16px 18px 14px; }
  .stat-box .micro { color: #6B7280; margin-bottom: 10px; }
  .stat-value { font-family: ui-monospace, 'SF Mono', Menlo, monospace; font-size: 19px; font-weight: 700; padding-bottom: 10px; }
  .stat-underline { height: 2px; }
  .dyn-columns { display: flex; gap: 36px; margin-bottom: 30px; }
  .dyn-col { flex: 1; min-width: 0; }
  .weight-row { margin-bottom: 13px; }
  .weight-head { display: flex; justify-content: space-between; margin-bottom: 6px; font-size: 12px; }
  .weight-name { font-weight: 600; }
  .sub-row {
    display: flex; justify-content: space-between; padding: 9px 0;
    border-bottom: 1px solid #E7E5E0; font-size: 12px;
  }
  .sub-total { display: flex; justify-content: space-between; padding-top: 10px; font-weight: 700; font-size: 12px; }

  table { width: 100%; border-collapse: collapse; }
  th {
    text-align: left; padding: 7px 8px 7px 0;
    font-family: ui-monospace, Menlo, monospace; font-size: 8px;
    letter-spacing: 1.4px; color: #6B7280; font-weight: 700;
    border-bottom: 2px solid #10B981;
  }
  th:last-child { text-align: right; }
  td { padding: 9px 8px 9px 0; border-bottom: 1px solid #E7E5E0; font-size: 12px; vertical-align: middle; }
  .tx-desc { font-weight: 600; }

  .end-band {
    margin-top: 34px; background: #0E1116; color: #6B7280;
    padding: 16px 22px; display: flex; justify-content: space-between; align-items: center;
  }
  .end-band .emerald { font-weight: 700; }
</style>
</head>
<body>

<!-- ── Page 1 · Cover ─────────────────────────────────────────── -->
<div class="page cover">
  <div class="cover-top">
    <div>
      <div class="micro emerald">STASH AI PRIVATE BANKING</div>
      <div class="micro" style="color:#6B7280;margin-top:5px">CONFIDENTIAL BRIEFING</div>
    </div>
    <div class="micro" style="color:#6B7280">${escapeHtml(data.statementRef)}</div>
  </div>

  <div class="cover-title">${titleHtml}</div>

  <div class="cover-stats">
    <div class="cover-stat">
      <div class="micro">TOTAL LIQUIDITY</div>
      <div class="cover-stat-value">${formatMoney(data.totalLiquidity, sym)}</div>
    </div>
    <div class="cover-stat">
      <div class="micro">NET POSITION</div>
      <div class="cover-stat-value ${netClass}">${formatMoney(data.netPosition, sym, { sign: true })}</div>
    </div>
  </div>

  <div class="cover-sts">
    <div class="micro">${weekly ? 'WEEKLY SAFE SPEND' : 'DAILY SAFE SPEND'}</div>
    <div class="cover-sts-value">${stsHeadline}<span class="per-day"> ${weekly ? '/week' : '/day'}</span></div>
  </div>

  <div class="cover-spacer"></div>

  <div class="cover-mark">S</div>

  <div class="cover-foot">
    <span class="micro">${confidential}</span>
    <span class="micro">01 / 03</span>
  </div>
</div>

<!-- ── Page 2 · Positions ─────────────────────────────────────── -->
<div class="page sheet">
  <div class="sheet-head">
    <span class="wordmark">STASH&thinsp;AI</span>
    <span class="micro steel">STATEMENT · ${periodUpper}</span>
  </div>

  <div class="columns">
    <div class="rail">
      <div class="rail-item">
        <div class="micro">OWNER</div>
        <div class="rail-value">${escapeHtml(data.ownerName)}</div>
      </div>
      <div class="rail-item">
        <div class="micro">PERIOD</div>
        <div class="rail-value">${period}</div>
      </div>
      <div class="rail-item">
        <div class="micro">GENERATED</div>
        <div class="rail-value">${escapeHtml(data.generatedOn)}</div>
      </div>
      <div class="rail-item">
        <div class="micro">ACCOUNTS</div>
        <div class="rail-value">${data.accounts.length}</div>
      </div>
    </div>

    <div class="main">
      <div class="sts-box">
        <div class="micro">${weekly ? 'WEEKLY SAFE TO SPEND' : 'DAILY SAFE TO SPEND'}</div>
        <div class="sts-amount">${stsHeadline} <span class="avail">${weekly ? (weeklyOver ? 'OVER THIS WEEK' : 'LEFT THIS WEEK') : 'AVAILABLE TODAY'}</span></div>
        <div class="cycle">
          <div class="cycle-head">
            <span class="micro steel">CYCLE PROGRESS</span>
            <span class="micro steel">${cycleRight}</span>
          </div>
          <div class="bar"><div class="bar-fill" style="width:${cyclePct}%"></div></div>
        </div>
      </div>

      <div class="micro section-label">ACCOUNTS LEDGER</div>
      ${accountRows}

      <div class="note">
        <div class="micro">ANALYST NOTE</div>
        <div class="note-text">&ldquo;${escapeHtml(filtered ? buildCategoryNote(data.outflows, data.categoryFilter!.trim(), sym) : buildAnalystNote(data.inflows, data.outflows, sym))}&rdquo;</div>
      </div>
    </div>
  </div>

  <div class="sheet-foot">
    <span class="micro">${confidential}</span>
    <span class="micro">02 / 03</span>
  </div>
</div>

<!-- ── Page 3 · Dynamics ──────────────────────────────────────── -->
<div class="page sheet">
  <div class="sheet-head">
    <span class="wordmark" style="font-size:15px">FINANCIAL DYNAMICS</span>
    <span class="micro steel">REPORTING PERIOD: ${periodUpper}</span>
  </div>

  <div class="stat-grid">
    <div class="stat-box">
      <div class="micro">INFLOWS</div>
      <div class="stat-value emerald">${formatMoney(data.inflows, sym)}</div>
      <div class="stat-underline" style="background:#10B981"></div>
    </div>
    <div class="stat-box">
      <div class="micro">OUTFLOWS</div>
      <div class="stat-value red">${formatMoney(data.outflows, sym)}</div>
      <div class="stat-underline" style="background:#DC4A4A"></div>
    </div>
    <div class="stat-box">
      <div class="micro">NET RETAINED</div>
      <div class="stat-value">${formatMoney(data.netPosition, sym, { sign: true })}</div>
      <div class="stat-underline" style="background:${data.netPosition >= 0 ? '#10B981' : '#DC4A4A'}"></div>
    </div>
  </div>

  <div class="dyn-columns">
    <div class="dyn-col">
      <div class="micro section-label" style="margin-top:0">${weightLabel}</div>
      <div style="height:10px"></div>
      ${categoryRows || '<div class="micro steel">NO OUTFLOWS THIS PERIOD</div>'}
    </div>
    ${filtered ? '' : `<div class="dyn-col">
      <div class="micro section-label" style="margin-top:0">SUBSCRIPTIONS</div>
      <div style="height:6px"></div>
      ${subRows || '<div class="sub-row"><span class="micro steel">NONE TRACKED</span></div>'}
      <div class="sub-total"><span class="micro steel" style="align-self:center">MONTHLY TOTAL</span><span class="mono">${formatMoney(data.subscriptionsMonthlyTotal, sym)}</span></div>
    </div>`}
  </div>

  <div class="micro section-label" style="margin-top:0">TRANSACTIONS · ${data.transactions.length} RECORDS</div>
  <div style="height:8px"></div>
  <table>
    <thead>
      <tr><th>DATE</th><th>DESCRIPTION</th><th>CATEGORY</th><th>AMOUNT</th></tr>
    </thead>
    <tbody>${txRows}</tbody>
  </table>

  <div class="end-band">
    <span class="micro">&copy; 2026 STASH AI LTD — FOR PERSONAL USE ONLY</span>
    <span class="micro">${confidential} <span class="emerald">·</span> 03 / 03</span>
  </div>
</div>

</body>
</html>`;
}
