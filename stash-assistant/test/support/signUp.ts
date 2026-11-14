// Test helper: sign a demo persona up without repeating the same work in every test.
// Most test files build a fresh world per test, and each one signs the same demo person up at the same
// instant: same history, same welcome, same first question. This signs them up for real the first time
// (through onboardUser, on the caller's own deps) and keeps a deep copy of the resulting user; every later
// call with the same input and the same clock time puts a fresh deep copy into the caller's store instead.
// Nothing is shared between worlds (each gets its own copy), and the result is what onboardUser produced.
// Do NOT use it in a test that is about signing up (onboard.spec.ts) or that counts what `deps.send` is called with.
import { onboardUser } from '../../src/brain/onboard';
import type { Deps, UserState } from '../../src/types';

type SignUpInput = Parameters<typeof onboardUser>[1];

const signedUp = new Map<string, UserState>();

export async function signUp(deps: Deps, input: SignUpInput): Promise<{ userId: string }> {
  const key = JSON.stringify([input, deps.clock.now().toISOString()]);
  const kept = signedUp.get(key);
  if (kept) {
    deps.store.put(structuredClone(kept));
    return { userId: kept.profile.userId };
  }
  const out = await onboardUser(deps, input);
  signedUp.set(key, structuredClone(deps.store.require(out.userId)));
  return out;
}
