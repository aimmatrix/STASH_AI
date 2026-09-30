// Guards the static invite landing pages in marketing-site/. They used to emit
// stashai://join/<CODE> with no kind, which the shipped app routed to the split
// screen for every invite. The pages must emit the kind-specific scheme paths.
import * as fs from 'fs';
import * as path from 'path';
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
    expect(map![1]).toMatch(/challenge:\s*'join-challenge'/);
    expect(joinPage).not.toContain("'stashai://join/'");

    for (const kind of ['split', 'goal', 'challenge'] as const) {
      expect(parseInviteUrl(`stashai://join-${kind}/AB12CD`)).toEqual({ kind, code: 'AB12CD' });
    }
  });

  it('join only asks for the split preview on split invites', () => {
    expect(joinPage).toMatch(/if \(code && kind === 'split'\)/);
  });

  it('invite-friend promises the free week, not the old 14-day / both-get reward', () => {
    expect(friendPage).not.toContain('14 days');
    expect(friendPage).not.toContain('both get');
    expect(friendPage).toContain('free week of Pro');
  });

  it('no page bounces to the App Store without checking document.hidden', () => {
    for (const page of [goalPage, joinPage, friendPage]) {
      expect(page).toContain('document.hidden');
    }
  });
});
