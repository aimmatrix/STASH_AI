// Generates the prototype artboards from Prototype.template.html and writes canvas.json.
// Run: node build.mjs   (then seed with the design helper)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const template = readFileSync(join(here, 'Prototype.template.html'), 'utf8');

const SCREENS = ['welcome', 'money', 'date', 'payments', 'reveal', 'save', 'home'];
const SCENARIOS = ['happy', 'fresh', 'manual', 'scanEmpty', 'scanFailed', 'unknownDate', 'skippedBills', 'nothingDue', 'shortfall', 'missingBalance', 'signedIn', 'emailConfirm', 'authFailed', 'saveFailed', 'ineligible', 'promoActive', 'trialStarted', 'proDismissed'];
const SHEETS = ['none', 'locale', 'addup', 'date', 'payment', 'scan', 'review', 'how', 'pro'];

function props(d) {
  return JSON.stringify({
    screen: { editor: 'enum', options: SCREENS, default: d.screen, section: 'Prototype' },
    scenario: { editor: 'enum', options: SCENARIOS, default: d.scenario || 'happy', section: 'Prototype' },
    sheet: { editor: 'enum', options: SHEETS, default: d.sheet || 'none', section: 'Prototype' },
    largeText: { editor: 'boolean', default: !!d.largeText, section: 'Accessibility' },
    reducedMotion: { editor: 'boolean', default: !!d.reducedMotion, section: 'Accessibility' },
    keyboard: { editor: 'boolean', default: !!d.keyboard, section: 'Accessibility' },
    $preview: { width: 390, height: 844 },
  }).replace(/&/g, '&amp;').replace(/'/g, '&#39;');
}

// name, title, defaults, page, position
const W = 390, H = 844, GX = 470, ROW = 980;
const boards = [
  // Page 1 — flow
  { file: 'FlowMap.dc.html', title: 'Flow map', page: 'page-1', x: 0, y: 0, w: 1640, h: 820, static: true },
  { name: 'Main', title: '1 · Welcome — start the prototype here', d: { screen: 'welcome' }, page: 'page-1', col: 0, row: 0, interactive: true },
  { name: 'MoneyToday', title: '2 · Money today (1 of 3)', d: { screen: 'money' }, page: 'page-1', col: 1, row: 0 },
  { name: 'DateToReach', title: '3 · Date to reach (2 of 3)', d: { screen: 'date' }, page: 'page-1', col: 2, row: 0 },
  { name: 'UpcomingEssentials', title: '4 · Upcoming essentials (3 of 3)', d: { screen: 'payments' }, page: 'page-1', col: 3, row: 0 },
  { name: 'WeeklyEstimate', title: '5 · Weekly estimate', d: { screen: 'reveal' }, page: 'page-1', col: 4, row: 0 },
  { name: 'SavePlan', title: '6 · Save the plan', d: { screen: 'save' }, page: 'page-1', col: 5, row: 0 },
  { name: 'Home', title: '7 · First home screen', d: { screen: 'home' }, page: 'page-1', col: 6, row: 0 },
  { name: 'LocaleSheet', title: 'Sheet · Language and currency', d: { screen: 'welcome', sheet: 'locale' }, page: 'page-1', col: 0, row: 1 },
  { name: 'AddUpSheet', title: 'Sheet · Help me add it up', d: { screen: 'money', sheet: 'addup' }, page: 'page-1', col: 1, row: 1 },
  { name: 'DateSheet', title: 'Sheet · Pick a date', d: { screen: 'date', sheet: 'date' }, page: 'page-1', col: 2, row: 1 },
  { name: 'PaymentSheet', title: 'Sheet · Add a payment', d: { screen: 'payments', sheet: 'payment' }, page: 'page-1', col: 3, row: 1 },
  { name: 'HowSheet', title: 'Sheet · How this is worked out', d: { screen: 'reveal', sheet: 'how' }, page: 'page-1', col: 4, row: 1 },
  { name: 'EssentialsEmpty', title: '4a · Before upload (empty list)', d: { screen: 'payments', scenario: 'fresh' }, page: 'page-1', col: 0, row: 2 },
  { name: 'ScanProgress', title: '4b · Reading the statement', d: { screen: 'payments', sheet: 'scan' }, page: 'page-1', col: 1, row: 2 },
  { name: 'ScanReview', title: '4c · Review what was found', d: { screen: 'payments', sheet: 'review' }, page: 'page-1', col: 2, row: 2 },
  { name: 'EssentialsManual', title: '4d · Added by hand instead', d: { screen: 'payments', scenario: 'manual' }, page: 'page-1', col: 3, row: 2 },
  { name: 'ProSheet', title: 'Pro · Trial sheet (post-promo)', d: { screen: 'home', sheet: 'pro' }, page: 'page-1', col: 5, row: 2 },
  { name: 'ProTrial', title: 'Pro · Trial started', d: { screen: 'home', scenario: 'trialStarted' }, page: 'page-1', col: 6, row: 2 },
  // Page 2 — states
  { name: 'UnknownDate', title: 'State · Unknown income date', d: { screen: 'reveal', scenario: 'unknownDate' }, page: 'page-2', col: 0, row: 0 },
  { name: 'SkippedBills', title: 'State · Bills skipped', d: { screen: 'reveal', scenario: 'skippedBills' }, page: 'page-2', col: 1, row: 0 },
  { name: 'NothingDue', title: 'State · Nothing due', d: { screen: 'reveal', scenario: 'nothingDue' }, page: 'page-2', col: 2, row: 0 },
  { name: 'Shortfall', title: 'State · Shortfall', d: { screen: 'reveal', scenario: 'shortfall' }, page: 'page-2', col: 3, row: 0 },
  { name: 'MissingBalance', title: 'State · Missing balance', d: { screen: 'reveal', scenario: 'missingBalance' }, page: 'page-2', col: 4, row: 0 },
  { name: 'Validation', title: 'State · Validation on Q1', d: { screen: 'money', scenario: 'missingBalance' }, page: 'page-2', col: 5, row: 0 },
  { name: 'Ineligible', title: 'State · Under 13', d: { screen: 'save', scenario: 'ineligible' }, page: 'page-2', col: 0, row: 1 },
  { name: 'EmailConfirm', title: 'State · Confirm email', d: { screen: 'save', scenario: 'emailConfirm' }, page: 'page-2', col: 1, row: 1 },
  { name: 'AuthFailed', title: 'State · Sign-in failed', d: { screen: 'save', scenario: 'authFailed' }, page: 'page-2', col: 2, row: 1 },
  { name: 'SaveFailed', title: 'State · Account created, plan not saved', d: { screen: 'save', scenario: 'saveFailed' }, page: 'page-2', col: 3, row: 1 },
  { name: 'SignedIn', title: 'State · Already signed in', d: { screen: 'save', scenario: 'signedIn' }, page: 'page-2', col: 4, row: 1 },
  { name: 'ScanEmpty', title: 'State · Nothing regular found', d: { screen: 'payments', scenario: 'scanEmpty' }, page: 'page-2', col: 5, row: 1 },
  { name: 'ScanFailed', title: 'State · Statement unreadable', d: { screen: 'payments', scenario: 'scanFailed' }, page: 'page-2', col: 6, row: 1 },
  { name: 'PromoActive', title: 'State · Home during promo (until 30 Sept)', d: { screen: 'home', scenario: 'promoActive' }, page: 'page-2', col: 4, row: 2 },
  { name: 'ProDismissed', title: 'State · Home after "Not now"', d: { screen: 'home', scenario: 'proDismissed' }, page: 'page-2', col: 5, row: 2 },
  { name: 'KeyboardOpen', title: 'State · Keyboard open', d: { screen: 'money', keyboard: true }, page: 'page-2', col: 0, row: 2 },
  { name: 'LargeText', title: 'State · Large text (reveal)', d: { screen: 'reveal', largeText: true }, page: 'page-2', col: 1, row: 2 },
  { name: 'LargeTextSave', title: 'State · Large text (save)', d: { screen: 'save', largeText: true }, page: 'page-2', col: 2, row: 2 },
  { name: 'ReducedMotion', title: 'State · Reduced motion (no reveal animation)', d: { screen: 'reveal', reducedMotion: true }, page: 'page-2', col: 3, row: 2 },
  // Page 3 — components
  { file: 'StyleSheet.dc.html', title: 'Components and implementation notes', page: 'page-3', x: 0, y: 0, w: 1180, h: 2150, static: true, print: 'flow' },
];

const artboards = [];
for (const b of boards) {
  if (b.static) {
    artboards.push({ file: b.file, title: b.title, page: b.page, x: b.x, y: b.y, w: b.w, h: b.h, ...(b.print ? { print: b.print } : {}) });
    continue;
  }
  const file = b.name + '.dc.html';
  writeFileSync(join(here, file), template.replace('__PROPS__', props(b.d)));
  const y = b.page === 'page-1' ? 960 + b.row * 1020 : b.row * ROW;
  artboards.push({ file, title: b.title, page: b.page, x: b.col * GX, y, w: W, h: H, ...(b.interactive ? { is_interactive: true } : {}) });
}

const annotations = [
  { id: 'note-flow', page: 'page-1', x: 0, y: -150, w: 520, text: 'Student onboarding — proposed redesign (6 Sept 2026)\nOne useful answer in the first session: what can I spend each week until my next money arrives?\nExample data throughout: today 7 Sept 2026 · £1,200 today · until 5 Oct (28 days) · rent £600, phone £20, travel £60 → (1,200 − 680) ÷ 4 = £130 / week.' },
  { id: 'note-proto', page: 'page-1', x: 0, y: 1820, w: 390, text: 'Click through from artboard 1. Every artboard is the same prototype opened at a different point — the chips above each one switch screen, scenario, sheet, large text, reduced motion and keyboard.' },
  { id: 'note-q1', page: 'page-1', x: 470, y: 1820, w: 390, text: 'Q1 — zero and negative balances are valid. Continue is disabled only while the field is empty. No bank linking, no account numbers.' },
  { id: 'note-q2', page: 'page-1', x: 940, y: 1820, w: 390, text: 'Q2 — "I\'m not sure" sets a 4-week target and labels it as a target everywhere after (never "payday"). Chips are context only; they never gate Continue.' },
  { id: 'note-q3', page: 'page-1', x: 1410, y: 1820, w: 390, text: 'Q3 — the statement upload is the main path (row below): one file, ~1 minute, the student reviews before anything is added. Manual entry stays underneath. Only payments dated today → end date are counted; a later one is labelled "not counted". "Nothing due" ≠ "I\'ll add these later": the latter shows BEFORE RENT AND BILLS on the result.' },
  { id: 'note-stmt', page: 'page-1', x: 0, y: 3860, w: 560, text: 'Statement path: Upload → honest progress (three real steps, no theatre) → review sheet with every found payment ticked and any post-date one unticked and labelled → list filled, rows tagged STATEMENT. Closing balance is offered, never applied silently. The first scan is free; monthly re-scans are the Pro hook.' },
  { id: 'note-pro', page: 'page-1', x: 2350, y: 3860, w: 560, text: 'Pro CTA (post-promo default): shown on the first Home only after the plan is saved, below the primary action, at the student price with the 7-day trial. "Not now" hides it for 7 days; it returns at the next natural moment (second statement upload, first Solon use, a bill due). During the promo (until 30 Sept) it becomes the free-until-then strip. Prices must come from the RevenueCat offering, not be hardcoded.' },
  { id: 'note-reveal', page: 'page-1', x: 1880, y: 1820, w: 390, text: 'Reveal — weekly = floor((balance − payments in period) ÷ (days ÷ 7)). Card and timeline rise in over 240ms; nothing is blurred, delayed or gated. If payments exceed balance the shortfall state replaces the hero (see States page).' },
  { id: 'note-save', page: 'page-1', x: 2350, y: 1820, w: 390, text: 'Save — keeps today\'s eligibility rule (13 or over) and Terms/Privacy consent; both must be set before any method is enabled. The plan is held on device until the server confirms the save, so an auth or save failure never loses answers.' },
  { id: 'note-home', page: 'page-1', x: 2820, y: 1820, w: 390, text: 'Home — same £130 card and 5 Oct date; the next unpaid payment underneath; one primary action. No tour, notification prompt, paywall, rating or invite on first landing. Existing tab bar kept.' },
  { id: 'note-states', page: 'page-2', x: 0, y: -150, w: 700, text: 'Alternate states. Unknown date and Shortfall use amber (attention). Red is reserved for errors: failed sign-in, failed save, empty required fields. Reduced motion removes the rise/grow animations and screen transitions; everything else is identical.' },
];

const canvas = {
  pages: [{ id: 'page-1', name: 'Flow' }, { id: 'page-2', name: 'States' }, { id: 'page-3', name: 'Components' }],
  artboards, annotations,
  launch: { view: 'canvas', page: 'page-1' },
};
writeFileSync(join(here, 'canvas.json'), JSON.stringify(canvas, null, 2));
console.log('wrote ' + artboards.length + ' artboards');
