// Hardening C13 (live 8.3, rig T1 GOAL-12): "cancel my holiday goal", "delete my goal", "remove the bike goal", "stop saving for a car"
// are read by rule. Live, a model wrote "Holiday goal cancelled." and nothing changed; locally the reply was "Can't delete goals here".
import { normaliseText } from './rules';

export interface GoalCancelAsk {
  /** The goal they named ("holiday"), or undefined for "delete my goal". */
  name?: string;
  /** "cancel all my goals", "delete my goals". */
  all: boolean;
}

const VERB = String.raw`(?:cancel|delete|remove|drop|scrap|stop|end|bin|ditch|get rid of|forget(?: about)?|close|kill)`;
const DET = String.raw`(?:my |the |our |that |this |a |an )?`;
const FILLER = /^(?:please |pls |can you |could you |can u |i want to |i'?d like to |i wanna |just |ok |okay |actually |hey |stash )+/;

export function parseGoalCancel(raw: string): GoalCancelAsk | null {
  let t = normaliseText(String(raw ?? '')).replace(/[?!.]+$/, '').trim();
  t = t.replace(FILLER, '').replace(/\s+(?:please|pls|now|for me|thanks)$/, '').trim();
  if (!t || t.split(' ').length > 9) return null;
  let m = new RegExp(String.raw`^${VERB} (?:all (?:of )?)?${DET}(?:(.+?) )?(goals?)$`).exec(t);
  if (m) {
    const name = m[1]?.replace(/^(?:savings?|saving) /, '').trim();
    const all = m[2] === 'goals' || /^all\b/.test(t.replace(new RegExp(`^${VERB} `), ''));
    if (name && /^(?:savings?|money|new|current|only|one)$/.test(name)) return { all };
    return name ? { name, all: false } : { all };
  }
  m = new RegExp(String.raw`^${VERB} ${DET}goal (?:for |called |named )?(.+)$`).exec(t);
  if (m) return { name: m[1].trim(), all: false };
  m = /^(?:stop|quit|no longer|don'?t want to keep|don'?t want to) sav(?:e|ing) (?:up )?(?:for|towards?) (?:my |the |a |an )?(.+)$/.exec(t);
  if (m) return { name: m[1].trim(), all: false };
  m = /^(?:i )?(?:don'?t|do not|no longer) (?:want|need) (?:my |the )?(.+?) goal(?: any ?more)?$/.exec(t);
  if (m) return { name: m[1].trim(), all: false };
  return null;
}
