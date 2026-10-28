// Guards the static invite landing pages in marketing-site/. They used to emit
// stashai://join/<CODE> with no kind, which the shipped app routed to the split
// screen for every invite. The pages must emit the kind-specific scheme paths.
//
// It also guards the store handoff on those pages and on the money check
// (audit.html): once the Google Play listing is public, an Android visitor who
// doesn't have the app is sent to Play (an iPhone to the App Store), a desktop
// visitor is never bounced, and no page still says Play is "coming soon".
import * as fs from 'fs';
import * as path from 'path';
import * as vm from 'vm';
import { parseInviteUrl } from '../lib/inviteLinks';

const read = (name: string) =>
  fs.readFileSync(path.join(__dirname, '..', 'marketing-site', name), 'utf8');

const goalPage = read('invite-goal.html');
const joinPage = read('join.html');
const friendPage = read('invite-friend.html');

describe('invite landing pages', () => {
  it('invite-goal emits the goal scheme path, which the app parses as a goal', () => {
    expect(goalPage).toContain("'stashai://join-goal/'");
    expect(goalPage).not.toContain("'stashai://join/'");
    expect(parseInviteUrl('stashai://join-goal/AB12CD')).toEqual({ kind: 'goal', code: 'AB12CD' });
  });

  it('join emits one scheme path per kind, each parsed as the matching kind', () => {
    const map = joinPage.match(/var SCHEME_PATH = \{([^}]*)\}/);
    expect(map).not.toBeNull();
    expect(map![1]).toMatch(/split:\s*'join-split'/);
    expect(map![1]).toMatch(/goal:\s*'join-goal'/);
    expect(joinPage).not.toContain("'stashai://join/'");

    for (const kind of ['split', 'goal'] as const) {
      expect(parseInviteUrl(`stashai://join-${kind}/AB12CD`)).toEqual({ kind, code: 'AB12CD' });
    }
    // Group challenges were removed from the app: the challenge scheme path the
    // page may still emit for an old link is no longer parsed as an invite.
    expect(parseInviteUrl('stashai://join-challenge/AB12CD')).toBeNull();
  });

  it('join only asks for the split preview on split invites', () => {
    expect(joinPage).toMatch(/if \(code && kind === 'split'\)/);
  });

  // The free week is an iOS App Store offer code for new subscribers only (capped
  // redemptions) and Android has none, so no invite page may promise free Pro to
  // everyone. The copy stays eligibility-neutral: one clear action, no reward claim.
  it.each([
    ['invite-friend.html', friendPage],
    ['invite-goal.html', goalPage],
    ['join.html', joinPage],
  ])('%s makes no unconditional free-Pro promise', (_name, html) => {
    expect(html).not.toMatch(/free week/i);
    expect(html).not.toMatch(/week of pro/i);
    expect(html).not.toMatch(/free (month|trial)/i);
    expect(html).not.toMatch(/\d+[- ]days? (free|of pro)/i);
    expect(html).not.toContain('14 days');
    expect(html).not.toContain('both get');
  });

  it('invite-friend still tells a new install to enter the code at sign-up', () => {
    expect(friendPage).toContain('Enter this code when you sign up.');
    expect(friendPage).toContain("enter your friend's invite code when you sign up.");
    expect(friendPage).toContain('Join with their code.');
    expect(friendPage).not.toMatch(/<strong>\s*<\/strong>/);
  });

  it('no page bounces to the App Store without checking document.hidden', () => {
    for (const page of [goalPage, joinPage, friendPage]) {
      expect(page).toContain('document.hidden');
    }
  });
});

const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.ammadd04.stashai';
const APP_STORE_URL = 'https://apps.apple.com/app/id6760971684';
const auditPage = read('audit.html');

const UA_ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';
const UA_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const UA_DESKTOP =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';

type Stub = Record<string, any>;

// Runs a page's inline <script> blocks (the ones with no src/type) against a tiny
// stub DOM, so the store handoff can be exercised without a browser.
function runPage(html: string, o: { ua: string; pathname: string; search?: string; touch?: number }) {
  const navigations: string[] = [];
  const timers: { fn: () => void; ms: number; cleared: boolean }[] = [];
  const windowListeners: Record<string, (() => void)[]> = {};
  const elements: Record<string, Stub> = {};
  const makeEl = (): Stub => {
    const handlers: Record<string, ((e: Stub) => void)[]> = {};
    const el: Stub = {
      textContent: '',
      innerHTML: '',
      style: { setProperty() {} },
      hidden: false,
      disabled: false,
      value: '',
      files: [],
      nextElementSibling: null,
      classList: { add() {}, remove() {}, contains: () => false, toggle() {} },
      setAttribute() {},
      appendChild() {},
      focus() {},
      querySelector: () => makeEl(),
      addEventListener(type: string, fn: (e: Stub) => void) {
        (handlers[type] = handlers[type] || []).push(fn);
      },
      click() {
        (handlers.click || []).forEach((fn) => fn({ preventDefault() {} }));
      },
    };
    el.nextElementSibling = { textContent: '' };
    return el;
  };
  const location: Stub = {
    pathname: o.pathname,
    search: o.search || '',
    hash: '',
    set href(v: string) {
      navigations.push(v);
    },
    get href() {
      return navigations[navigations.length - 1] || '';
    },
  };
  const documentStub: Stub = {
    hidden: false,
    readyState: 'complete',
    getElementById: (id: string) => (elements[id] = elements[id] || makeEl()),
    querySelector: () => makeEl(),
    querySelectorAll: () => [],
    createElement: () => makeEl(),
    addEventListener() {},
    removeEventListener() {},
    queryCommandSupported: () => false,
    body: makeEl(),
  };
  const sandbox: Stub = {
    document: documentStub,
    location,
    navigator: { userAgent: o.ua, platform: 'iPhone', maxTouchPoints: o.touch || 0 },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    fetch: () => new Promise(() => {}),
    URLSearchParams,
    console,
    Date,
    setTimeout: (fn: () => void, ms: number) => {
      timers.push({ fn, ms, cleared: false });
      return timers.length;
    },
    clearTimeout: (id: number) => {
      if (timers[id - 1]) timers[id - 1].cleared = true;
    },
    scrollTo() {},
    matchMedia: () => ({ matches: false }),
  };
  sandbox.window = sandbox;
  sandbox.addEventListener = (type: string, fn: () => void) => {
    (windowListeners[type] = windowListeners[type] || []).push(fn);
  };
  sandbox.removeEventListener = () => {};
  vm.createContext(sandbox);
  const scripts = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g)).map((m) => m[1]);
  expect(scripts.length).toBeGreaterThan(0);
  for (const code of scripts) new vm.Script(code).runInContext(sandbox);
  return {
    navigations,
    documentStub,
    windowListeners,
    click: (id: string) => elements[id].click(),
    // What the page does once its 1.5s "is the app installed?" check elapses.
    fireStoreTimers: () =>
      timers.filter((t) => !t.cleared && t.ms === 1500).forEach((t) => t.fn()),
    storeTimerCount: () => timers.filter((t) => !t.cleared && t.ms === 1500).length,
  };
}

const INVITE_PAGES: { name: string; html: string; pathname: string; search?: string; deepLink: string }[] = [
  { name: 'join.html', html: joinPage, pathname: '/join/AB12CD', deepLink: 'stashai://join-split/AB12CD' },
  { name: 'invite-goal.html', html: goalPage, pathname: '/join/AB12CD', deepLink: 'stashai://join-goal/AB12CD' },
  {
    name: 'invite-friend.html',
    html: friendPage,
    pathname: '/add-friend/sam',
    search: '?ref=AB12CD',
    deepLink: 'stashai://add-friend/sam?ref=AB12CD',
  },
];

describe('invite pages: store handoff with the Google Play listing live', () => {
  it.each(INVITE_PAGES)('$name offers a Google Play badge instead of "coming soon"', ({ html }) => {
    expect(html).toContain(`href="${PLAY_URL}"`);
    expect(html).not.toMatch(/coming soon/i);
    expect(html).not.toContain('aria-disabled="true">Google Play');
  });

  it.each(INVITE_PAGES)('$name: an Android visitor without the app lands on Google Play', (p) => {
    const page = runPage(p.html, { ua: UA_ANDROID, pathname: p.pathname, search: p.search });
    page.click('open-app-btn');
    expect(page.navigations).toEqual([p.deepLink]);
    expect(page.storeTimerCount()).toBe(1);
    page.fireStoreTimers();
    expect(page.navigations).toEqual([p.deepLink, PLAY_URL]);
  });

  it.each(INVITE_PAGES)('$name: an iPhone visitor without the app still lands on the App Store', (p) => {
    const page = runPage(p.html, { ua: UA_IPHONE, pathname: p.pathname, search: p.search });
    page.click('open-app-btn');
    page.fireStoreTimers();
    expect(page.navigations).toEqual([p.deepLink, APP_STORE_URL]);
  });

  it.each(INVITE_PAGES)('$name: a desktop visitor is never bounced to a store', (p) => {
    const page = runPage(p.html, { ua: UA_DESKTOP, pathname: p.pathname, search: p.search });
    page.click('open-app-btn');
    expect(page.storeTimerCount()).toBe(0);
    page.fireStoreTimers();
    expect(page.navigations).toEqual([p.deepLink]);
  });

  it.each(INVITE_PAGES)('$name: once the app has opened (page hidden) Android is not sent to Play', (p) => {
    const page = runPage(p.html, { ua: UA_ANDROID, pathname: p.pathname, search: p.search });
    page.click('open-app-btn');
    page.documentStub.hidden = true;
    page.fireStoreTimers();
    expect(page.navigations).toEqual([p.deepLink]);
  });

  it.each(INVITE_PAGES)('$name: pagehide cancels the store bounce on Android', (p) => {
    const page = runPage(p.html, { ua: UA_ANDROID, pathname: p.pathname, search: p.search });
    page.click('open-app-btn');
    (page.windowListeners.pagehide || []).forEach((fn) => fn());
    expect(page.storeTimerCount()).toBe(0);
  });
});

describe('money check (audit.html): Google Play replaces "coming soon"', () => {
  it('links the Play listing and no longer says Play is coming soon', () => {
    expect(auditPage).toContain(PLAY_URL);
    expect(auditPage).not.toContain('Google Play is coming soon');
    expect(auditPage).not.toMatch(/coming soon/i);
    expect(auditPage).not.toContain('play-soon');
  });

  it('has a Play button styled like the App Store ones, in the error state and the handoff card', () => {
    expect(auditPage).toMatch(
      /<a class="btn-block" id="err-play" href="https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.ammadd04\.stashai" rel="noopener" hidden>/,
    );
    expect(auditPage).toMatch(
      /<a class="btn-block" id="play-primary" href="https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.ammadd04\.stashai" rel="noopener" hidden>/,
    );
    expect(auditPage).toContain('Get Stash on Google Play');
    // The App Store buttons are untouched.
    expect(auditPage).toMatch(/id="err-store" href="https:\/\/apps\.apple\.com\/app\/id6760971684"/);
    expect(auditPage).toMatch(/id="store-primary" href="https:\/\/apps\.apple\.com\/app\/id6760971684"/);
  });

  it('sends an Android visitor without the app to Play, and everyone else to the App Store', () => {
    expect(auditPage).toContain(`var PLAY_URL = '${PLAY_URL}';`);
    expect(auditPage).toContain(`var STORE_URL = '${APP_STORE_URL}';`);
    expect(auditPage).toContain("window.location.href = platform() === 'android' ? PLAY_URL : STORE_URL;");
    // The 1.5s check still bails out when the page was backgrounded (the app opened).
    expect(auditPage).toMatch(/document\.hidden === true\) return;\s*\n\s*if \(Date\.now\(\) - clickedAt >= 2000\) return;/);
  });

  // Behavioural: boot the real page script on /audit/<CODE> and tap "Open in Stash".
  const CODE = 'ABCDE23456';
  it.each([
    ['an Android visitor', UA_ANDROID, PLAY_URL],
    ['an iPhone visitor', UA_IPHONE, APP_STORE_URL],
  ])('%s who taps "Open in Stash" without the app ends on the right store', (_label, ua, store) => {
    const page = runPage(auditPage, { ua, pathname: `/audit/${CODE}` });
    page.click('continue-btn');
    expect(page.navigations).toEqual([`stashai://web-audit/${CODE}`]);
    page.fireStoreTimers();
    expect(page.navigations).toEqual([`stashai://web-audit/${CODE}`, store]);
  });

  it('never bounces a visitor whose page was backgrounded by the app opening', () => {
    const page = runPage(auditPage, { ua: UA_ANDROID, pathname: `/audit/${CODE}` });
    page.click('continue-btn');
    page.documentStub.hidden = true;
    page.fireStoreTimers();
    expect(page.navigations).toEqual([`stashai://web-audit/${CODE}`]);
  });
});

describe('every site page: no stale Google Play "coming soon"', () => {
  const siteDir = path.join(__dirname, '..', 'marketing-site');
  const pages = fs
    .readdirSync(siteDir)
    .filter((f) => f.endsWith('.html'))
    .map((f) => [f, read(f)] as const);

  it.each(pages)('%s', (_name, html) => {
    expect(html).not.toMatch(/google play[^.<"]{0,24}coming soon/i);
    expect(html).not.toMatch(/coming soon[^.<"]{0,24}google play/i);
    expect(html).not.toContain('id="play-soon"');
  });
});
