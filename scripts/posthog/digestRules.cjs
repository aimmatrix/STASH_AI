/**
 * Pure rules + formatting for scripts/posthog/digest.mjs.
 *
 * Everything here takes plain numbers / row objects and returns plain values or
 * strings, so __tests__/posthogDigest.test.ts needs no network. The digest is
 * written for a founder, not an analyst: short lines, plain English, one number
 * and one suggestion per finding, and never a user id or email (the queries
 * only ever return counts).
 */

'use strict';

const { normalizeScreen } = require('./launchQueries.cjs');

// ─── Thresholds (one place, so a tweak is one line) ──────────────────────────

const RULES = Object.freeze({
  /** Findings about fewer people than this are marked "small sample". */
  SMALL_SAMPLE_N: 10,
  /** A feature under this share of active people is flagged low reach (never a removal verdict)... */
  LOW_REACH_PCT: 5,
  /** ...unless it was first seen more recently than this (too new to judge). */
  NEW_FEATURE_DAYS: 30,
  /** "High reach" for the one-and-done rule. */
  HIGH_REACH_PCT: 20,
  /** Share of users who used it on exactly one day. */
  ONE_AND_DONE_PCT: 70,
  /** Rapid-tap bursts by this many different people = something is broken. */
  RAGE_PEOPLE: 3,
  /** Sessions end here this many times more often than its traffic predicts. */
  EXIT_RATIO: 2,
  /** Came-back rate this many times the baseline. */
  DOUBLE_DOWN_LIFT: 2,
  /** Lift worth a mention even if not yet worth doubling down on. */
  NOTABLE_LIFT: 1.5,
});

/** Used once on purpose: sign-in, the setup flow, the paywall itself. */
const ONE_AND_DONE_BY_DESIGN = Object.freeze(['onboarding', 'auth', 'platform', 'other', 'pro_paywall']);

// ─── Formatting ──────────────────────────────────────────────────────────────

const num = (x) => (x === null || x === undefined || x === '' || Number.isNaN(Number(x)) ? 0 : Number(x));

/** `1 person` / `3 people`. */
function people(n) {
  const v = num(n);
  return `${v} ${v === 1 ? 'person' : 'people'}`;
}

/** Fewer than 10 people behind a finding = treat it as a hint, not a fact. */
function smallSample(n) {
  return num(n) < RULES.SMALL_SAMPLE_N;
}

function sampleTag(n) {
  return smallSample(n) ? ' (small sample)' : '';
}

/** 12.345 -> "12.3", 12 -> "12", drops a pointless ".0". */
function fmt(x, digits = 1) {
  const v = Number(x);
  if (!Number.isFinite(v)) return '0';
  return String(Number(v.toFixed(digits)));
}

/** "up 12% (30 vs 27)" / "down 60% (30 vs 75)" / "flat (30 vs 30)" / "no earlier data". */
function weekOverWeek(current, previous, unit = '') {
  const cur = num(current);
  const prev = num(previous);
  const both = `${fmt(cur, 2)}${unit} vs ${fmt(prev, 2)}${unit}`;
  if (prev === 0) return cur === 0 ? 'no activity in either week' : `new this week (${both})`;
  const change = Math.round(((cur - prev) / prev) * 100);
  if (change === 0) return `flat (${both})`;
  return `${change > 0 ? 'up' : 'down'} ${Math.abs(change)}% (${both})`;
}

/** Row arrays + column names -> array of objects. */
function toObjects(columns, results) {
  return (results || []).map((row) => {
    const o = {};
    (columns || []).forEach((c, i) => {
      o[c] = Array.isArray(row) ? row[i] : row;
    });
    return o;
  });
}

// ─── Rules: plain numbers in, verdict out ────────────────────────────────────

/**
 * Feature reach. `daysSinceFirstSeen` null = never seen in a year of data.
 * `availability` comes from scripts/posthog/featureAvailability.json: a feature
 * that is not 'live' (switched off, or not offered to users) is never judged
 * on reach. Low reach is a prompt to check reachability, never a removal
 * verdict (retiring a feature is a decision, not a threshold).
 * -> 'unavailable' | 'low_reach' | 'too_new' | 'never_seen' | null
 */
function classifyUnused({ reachPct, daysSinceFirstSeen, availability }) {
  if (availability && availability !== 'live') return 'unavailable';
  if (num(reachPct) >= RULES.LOW_REACH_PCT) return null;
  if (daysSinceFirstSeen === null || daysSinceFirstSeen === undefined) return 'never_seen';
  if (num(daysSinceFirstSeen) < RULES.NEW_FEATURE_DAYS) return 'too_new';
  return 'low_reach';
}

/** Rapid-tap bursts. -> 'fix' | null */
function classifyRage({ people: p }) {
  return num(p) >= RULES.RAGE_PEOPLE ? 'fix' : null;
}

/** Exit ratio. -> 'fix' | null */
function classifyExit({ exitRatio, sessionsEnded }) {
  return num(exitRatio) >= RULES.EXIT_RATIO && num(sessionsEnded) > 0 ? 'fix' : null;
}

/** High reach but people do not come back to it. -> 'improve' | null */
function classifyOneAndDone({ feature, reachPct, pctOneAndDone }) {
  if (ONE_AND_DONE_BY_DESIGN.includes(feature)) return null;
  return num(reachPct) >= RULES.HIGH_REACH_PCT && num(pctOneAndDone) >= RULES.ONE_AND_DONE_PCT
    ? 'improve'
    : null;
}

/** Week-1 use vs baseline return rate. -> 'double_down' | 'notable' | null */
function classifyLift({ feature, vsBaseline }) {
  if (feature === 'ALL' || feature === 'platform' || feature === 'other') return null;
  const v = num(vsBaseline);
  if (v >= RULES.DOUBLE_DOWN_LIFT) return 'double_down';
  if (v >= RULES.NOTABLE_LIFT) return 'notable';
  return null;
}

/**
 * The largest step-to-step loss inside one onboarding flow. `rows` are the
 * onboarding table rows for a single flow (step, users) in the order people
 * meet them. Returns null when no step loses anyone.
 */
function biggestOnboardingDrop(rows) {
  let best = null;
  for (let i = 1; i < rows.length; i += 1) {
    const from = num(rows[i - 1].users);
    const to = num(rows[i].users);
    const lost = from - to;
    if (lost > 0 && (!best || lost > best.lost)) {
      best = { from: rows[i - 1].step, to: rows[i].step, fromUsers: from, toUsers: to, lost };
    }
  }
  return best;
}

// ─── Findings: one line, number + suggestion ─────────────────────────────────

const pctOf = (x) => `${fmt(x, 0)}%`;
const label = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/**
 * "/" is the Home tab; say so instead of printing a bare slash. Every screen is
 * normalised again here (same rule as the SQL) so a raw path such as
 * `/add-friend/alice.smith` can never reach the Markdown even if a query
 * forgets to normalise it.
 */
const screenLabel = (s) => {
  const text = label(s);
  const safe = text.startsWith('/') ? normalizeScreen(text) : text;
  return safe === '/' ? 'Home (/)' : safe;
};

/** `(unlabelled)` means only layout components were in the tap's chain. */
const UNLABELLED = '(unlabelled)';
const elementPhrase = (el) => (label(el) === UNLABELLED ? 'an unlabelled control' : `"${label(el)}"`);

/** `1 open` / `3 opens`. */
const opens = (n) => `${num(n)} ${num(n) === 1 ? 'open' : 'opens'}`;

/**
 * One finding for a low-reach feature. `n` is the feature's OWN people (the
 * sample behind the claim), not every active person, so a feature two people
 * used is tagged "small sample" however busy the app is. `activeUsers` is kept
 * in the signature for callers; it no longer sizes the finding.
 */
function unusedFinding(row, daysSinceFirstSeen, activeUsers, availability) {
  const verdict = classifyUnused({ reachPct: row.pct_of_active_users, daysSinceFirstSeen, availability });
  if (!verdict) return null;
  const used = num(row.unique_users);
  const reach = `${people(used)} (${fmt(row.pct_of_active_users, 1)}% of active people) in 30 days`;
  if (verdict === 'unavailable') {
    return {
      verdict,
      n: used,
      text: `"${label(row.feature)}" is not live for users (${label(availability)}), so its reach is not judged.`,
    };
  }
  if (verdict === 'low_reach') {
    return {
      verdict,
      n: used,
      text: `"${label(row.feature)}" reached ${reach} and was first seen ${daysSinceFirstSeen} days ago: low reach in 30 days. Suggestion: check it is reachable and visible before any decision.`,
    };
  }
  if (verdict === 'too_new') {
    return {
      verdict,
      n: used,
      text: `"${label(row.feature)}" reached ${reach}, but it was first seen ${daysSinceFirstSeen} days ago. Suggestion: too new to judge, look again in a fortnight.`,
    };
  }
  return {
    verdict,
    n: used,
    text: `"${label(row.feature)}" has never been used by a real person. Suggestion: check it is actually live and reachable before any decision.`,
  };
}

function rageFinding(row) {
  if (!classifyRage({ people: row.people })) return null;
  const unlabelled = label(row.element) === UNLABELLED;
  const advice = unlabelled
    ? 'the app cannot yet say which control it is (tap labels ship in the next release), so open that screen and look for something that seems tappable but does nothing or is slow.'
    : 'it probably looks tappable and does nothing, or is too slow. Check the tap responds and gives feedback.';
  return {
    verdict: 'fix',
    n: num(row.people),
    text: `${elementPhrase(row.element)} on ${screenLabel(row.screen)} got rapid repeat taps from ${people(row.people)} (${num(row.bursts)} times). Suggestion: ${advice}`,
  };
}

function exitFinding(row) {
  if (!classifyExit({ exitRatio: row.exit_ratio, sessionsEnded: row.sessions_ended_here })) return null;
  return {
    verdict: 'fix',
    n: num(row.users),
    text: `${screenLabel(row.screen)} is where ${num(row.sessions_ended_here)} sessions ended, ${fmt(row.exit_ratio, 1)}x what its traffic predicts (${people(row.users)} saw it). Suggestion: find out whether people are finished or stuck, and add a clear next step if stuck.`,
  };
}

function oneAndDoneFinding(row) {
  const verdict = classifyOneAndDone({
    feature: row.feature,
    reachPct: row.pct_of_active_users,
    pctOneAndDone: row.pct_one_and_done,
  });
  if (!verdict) return null;
  return {
    verdict,
    n: num(row.users),
    text: `"${label(row.feature)}" is used by ${fmt(row.pct_of_active_users, 0)}% of active people, but ${pctOf(row.pct_one_and_done)} of them only used it on one day. Suggestion: people find it and do not come back, so look at what happens after the first use.`,
  };
}

function liftFinding(row) {
  const verdict = classifyLift({ feature: row.feature, vsBaseline: row.vs_baseline });
  if (verdict !== 'double_down') return null;
  return {
    verdict,
    n: num(row.users),
    text: `People who used "${label(row.feature)}" in their first week came back ${fmt(row.vs_baseline, 1)}x as often as everyone (${fmt(row.returned_pct, 0)}% vs baseline). Suggestion: get more new people to it in week one. This is a pattern, not proof it causes the return.`,
  };
}

/** A feature's availability from `data.availability` ({ featureId: 'live' | 'off' | 'unavailable' }). */
function availabilityOf(data, feature) {
  const map = data.availability || {};
  return Object.prototype.hasOwnProperty.call(map, feature) ? map[feature] : undefined;
}

/** Sort by group, then by the size of the sample behind the finding. */
function collectFindings(data) {
  const activeUsers = num(data.headline?.active_users_30d);
  const firstSeen = data.firstSeenDays || {};
  const out = [];
  for (const r of data.rage || []) out.push(rageFinding(r));
  for (const r of data.exits || []) out.push(exitFinding(r));
  for (const r of data.unusedFeatures || []) {
    const days = Object.prototype.hasOwnProperty.call(firstSeen, r.feature) ? firstSeen[r.feature] : null;
    out.push(unusedFinding(r, days, activeUsers, availabilityOf(data, r.feature)));
  }
  for (const r of data.oneAndDone || []) out.push(oneAndDoneFinding(r));
  for (const r of data.lift || []) out.push(liftFinding(r));
  return out.filter(Boolean);
}

const GROUPS = [
  ['fix', 'Fix'],
  ['low_reach', 'Low reach (not a removal signal)'],
  ['improve', 'Improve'],
  ['double_down', 'Double down'],
];

/** `- Fix: text (small sample)` lines, biggest samples first, max `limit` per group. */
function findingLines(findings, limit = 4) {
  const lines = [];
  for (const [key, title] of GROUPS) {
    const group = findings.filter((f) => f.verdict === key).sort((a, b) => b.n - a.n).slice(0, limit);
    for (const f of group) lines.push(`- **${title}:** ${f.text}${sampleTag(f.n)}`);
  }
  // Never-seen / too-new are notes, not actions; features that are not live are never judged.
  for (const f of findings.filter((x) => x.verdict === 'never_seen' || x.verdict === 'too_new').slice(0, limit)) {
    lines.push(`- **Check:** ${f.text}`);
  }
  for (const f of findings.filter((x) => x.verdict === 'unavailable').slice(0, limit)) {
    lines.push(`- **Not live:** ${f.text}`);
  }
  return lines;
}

// ─── The digest ──────────────────────────────────────────────────────────────

const section = (title, lines, empty) => [
  `## ${title}`,
  ...(lines.length ? lines : [`- ${empty}`]),
  '',
];

function headlineLines(data) {
  const h = data.headline || {};
  const s = data.sessions || [];
  const cur = s.find((r) => num(r.weeks_ago) === 0) || {};
  const prev = s.find((r) => num(r.weeks_ago) === 1) || {};
  const lines = [
    `- Active people, last 7 days: **${num(h.active_users_7d)}**, ${weekOverWeek(h.active_users_7d, h.active_users_prev_7d)}.${sampleTag(h.active_users_7d)}`,
    `- Sessions per person: **${fmt(cur.sessions_per_user, 2)}**, ${weekOverWeek(cur.sessions_per_user, prev.sessions_per_user)}.`,
    `- Median session: **${fmt(cur.median_session_minutes, 2)} min**, ${weekOverWeek(cur.median_session_minutes, prev.median_session_minutes, ' min')}.`,
    `- Sessions this week: **${num(cur.sessions)}**, ${weekOverWeek(cur.sessions, prev.sessions)}.`,
  ];
  const region = regionLine(data.regions);
  if (region) lines.push(region);
  const t = data.testDevices;
  if (t) {
    lines.push(
      `- Store test devices left out: ${num(t.test_devices_7d)} this week, ${num(t.test_devices_prev_7d)} the week before (App Review / Play pre-launch: never signed in, US only, active one day).`,
    );
  }
  return lines;
}

const REGIONS = Object.freeze([['GB', 'UK'], ['NG', 'Nigeria'], ['US', 'US'], ['other', 'other']]);

/** "- By region, ...: UK down 37% (22 vs 35); Nigeria flat (19 vs 19); ..." or null with no rows. */
function regionLine(rows) {
  if (!rows || !rows.length) return null;
  const count = (code, week) => num((rows.find((r) => r.region === code && num(r.weeks_ago) === week) || {}).people);
  const parts = REGIONS.map(([code, name]) => `${name} ${weekOverWeek(count(code, 0), count(code, 1))}`);
  return `- By region, last 7 days vs the 7 before: ${parts.join('; ')}.`;
}

function doingLines(data) {
  const lines = [];
  const screens = (data.topScreens || []).filter((r) => r.screen !== '(none)').slice(0, 3);
  if (screens.length) {
    lines.push(
      `- Most visited screens: ${screens
        .map((r) => `${screenLabel(r.screen)} (${people(r.users)}, ${num(r.delta) >= 0 ? '+' : ''}${num(r.delta)} vs the fortnight before)`)
        .join('; ')}.`,
    );
  }
  const time = (data.timeOnScreen || []).slice(0, 3);
  if (time.length) {
    lines.push(
      `- Where the time goes: ${time
        .map((r) => `${screenLabel(r.screen)} (${fmt(r.pct_of_total_time, 0)}% of all time, ${fmt(r.total_minutes, 0)} min)`)
        .join('; ')}.`,
    );
  }
  const features = (data.oneAndDone || [])
    .filter((r) => !ONE_AND_DONE_BY_DESIGN.includes(r.feature))
    .slice(0, 3);
  if (features.length) {
    lines.push(
      `- Most used features: ${features.map((r) => `${label(r.feature)} (${fmt(r.pct_of_active_users, 0)}% of active people)`).join('; ')}.`,
    );
  }
  const events = (data.topEvents || []).slice(0, 3);
  if (events.length) {
    lines.push(`- Most common actions: ${events.map((r) => `${label(r.event)} (${people(r.users)})`).join('; ')}.`);
  }
  return lines;
}

function notDoingLines(data) {
  const lines = [];
  const firstSeen = data.firstSeenDays || {};
  const activeUsers = num(data.headline?.active_users_30d);
  const unused = data.unusedFeatures || [];
  if (unused.length) {
    const tagged = unused.map((r) => {
      const days = Object.prototype.hasOwnProperty.call(firstSeen, r.feature) ? firstSeen[r.feature] : null;
      return {
        r,
        verdict: classifyUnused({
          reachPct: r.pct_of_active_users,
          daysSinceFirstSeen: days,
          availability: availabilityOf(data, r.feature),
        }),
      };
    });
    const zero = unused.filter((r) => num(r.unique_users) === 0).length;
    const off = tagged.filter((t) => t.verdict === 'unavailable').length;
    lines.push(
      `- ${unused.length} features reached under 5% of active people in 30 days (${zero} nobody at all${off ? `; ${off} not live for users, so not judged` : ''}).${sampleTag(activeUsers)}`,
    );
    const names = tagged
      .filter((t) => t.verdict === 'low_reach')
      .slice(0, 5)
      .map((t) => label(t.r.feature));
    if (names.length) lines.push(`- Low reach, not new (check they are reachable and visible; not a removal signal): ${names.join(', ')}.`);
  }
  const routes = data.unusedRoutes || [];
  if (routes.length) {
    lines.push(
      `- ${routes.length} registered screens had no real visit in 30 days, e.g. ${routes.slice(0, 5).map((r) => label(r.route)).join(', ')}.`,
    );
  }
  const onboarding = data.onboarding || [];
  const flows = [...new Set(onboarding.filter((r) => r.flow_version !== '(all flows)').map((r) => r.flow_version))];
  const biggest = flows
    .map((f) => ({ flow: f, drop: biggestOnboardingDrop(onboarding.filter((r) => r.flow_version === f)) }))
    .filter((x) => x.drop)
    .sort((a, b) => b.drop.fromUsers - a.drop.fromUsers)[0];
  if (biggest) {
    const d = biggest.drop;
    lines.push(
      `- Onboarding (${label(biggest.flow)}): the biggest step-to-step loss is "${label(d.from)}" (${people(d.fromUsers)}) to "${label(d.to)}" (${people(d.toUsers)}).${sampleTag(d.fromUsers)}`,
    );
  }
  const completed = onboarding.find((r) => r.step === 'onboarding_completed');
  if (completed) {
    lines.push(`- ${people(completed.users)} finished onboarding in 30 days (${fmt(completed.pct_of_flow_entrants, 0)}% of people who started it).`);
  }
  return lines;
}

function clickingLines(data) {
  const lines = [];
  const hot = (data.hotspots || []).slice(0, 3);
  if (hot.length) {
    lines.push(
      `- Most tapped: ${hot.map((r) => `${elementPhrase(r.element)} on ${screenLabel(r.screen)} (${num(r.taps)} taps, ${people(r.users)})`).join('; ')}.`,
    );
  }
  const rage = (data.rage || []).filter((r) => classifyRage({ people: r.people })).slice(0, 3);
  if (rage.length) {
    lines.push(
      `- Rapid repeat taps (3+ within 2 seconds): ${rage
        .map((r) => `${elementPhrase(r.element)} on ${screenLabel(r.screen)} (${people(r.people)}, ${num(r.bursts)} times)`)
        .join('; ')}.`,
    );
  } else {
    lines.push('- No element got rapid repeat taps from 3 or more different people.');
  }
  const busy = (data.tapsPerView || []).filter((r) => num(r.views) >= RULES.SMALL_SAMPLE_N);
  if (busy.length) {
    const most = busy[0];
    const least = busy[busy.length - 1];
    lines.push(
      `- Busiest screen per visit: ${screenLabel(most.screen)} (${fmt(most.taps_per_view, 1)} taps a visit); quietest: ${screenLabel(least.screen)} (${fmt(least.taps_per_view, 1)}).`,
    );
  }
  return lines;
}

function helpingLines(data) {
  const lines = [];
  const lift = (data.lift || [])
    .filter((r) => classifyLift({ feature: r.feature, vsBaseline: r.vs_baseline }))
    .sort((a, b) => num(b.users) - num(a.users))
    .slice(0, 3);
  const all = (data.lift || []).find((r) => r.feature === 'ALL');
  if (all) {
    lines.push(`- Baseline: ${fmt(all.returned_pct, 0)}% of new people came back after their first week (${people(all.users)} measured).${sampleTag(all.users)}`);
  }
  for (const r of lift) {
    lines.push(
      `- People who used "${label(r.feature)}" in week one came back ${fmt(r.vs_baseline, 1)}x as often (${people(r.users)}).${sampleTag(r.users)}`,
    );
  }
  const touch = data.touchpoints || [];
  const attributed = touch.filter((r) => r.touch !== '(no key)');
  if (!attributed.length) {
    lines.push('- Notification and link attribution has no data yet: it arrives with the next release. Until then we cannot say which messages bring people back.');
  } else {
    const top = attributed.slice().sort((a, b) => num(b.opens) - num(a.opens))[0];
    lines.push(
      `- Most opened message: ${label(top.touch)} via ${label(top.channel)} (${opens(top.opens)}, ${fmt(top.pct_followed, 0)}% did something within 30 minutes).${sampleTag(top.people)}`,
    );
  }
  return lines;
}

/**
 * The whole digest as markdown. `data` holds row objects per query (see
 * digest.mjs); a missing query is `undefined` and its lines simply drop out.
 */
function buildDigest(data, { date, failures = [] } = {}) {
  const findings = collectFindings(data);
  const out = [
    `# Launch digest, ${date}`,
    '',
    '_Real people in the app only (internal accounts, store test devices, development builds and the web Lab excluded). "Small sample" means fewer than 10 people are behind a number: treat it as a hint._',
    '',
    '## Headlines',
    ...headlineLines(data),
    '',
    ...section('Doing', doingLines(data), 'No usage data yet.'),
    ...section('Not doing', notDoingLines(data), 'Nothing is being skipped.'),
    ...section('Clicking / rage taps', clickingLines(data), 'No tap data yet.'),
    ...section('Helping', helpingLines(data), 'Nothing stands out yet.'),
    ...section('Fix / Improve / Low reach', findingLines(findings), 'Nothing meets a rule this week.'),
  ];
  if (failures.length) {
    out.push('## Could not load', ...failures.map((f) => `- ${f}`), '');
  }
  return `${out.join('\n').trimEnd()}\n`;
}

module.exports = {
  RULES,
  ONE_AND_DONE_BY_DESIGN,
  people,
  screenLabel,
  elementPhrase,
  smallSample,
  sampleTag,
  fmt,
  weekOverWeek,
  toObjects,
  classifyUnused,
  classifyRage,
  classifyExit,
  classifyOneAndDone,
  classifyLift,
  biggestOnboardingDrop,
  regionLine,
  unusedFinding,
  rageFinding,
  exitFinding,
  oneAndDoneFinding,
  liftFinding,
  collectFindings,
  findingLines,
  availabilityOf,
  buildDigest,
};
