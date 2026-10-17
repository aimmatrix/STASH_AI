# Stash workout animation verification

Source: `stash-pet/scene.js`, in the `feat/stash-pet-app` checkout.

## Changes

- Bench press fits the bar once to Stash's grip width. Two-link arm IK follows fixed grips without scaling the bones, shaft, or plates during a repetition.
- Bench shoulders move around the sides of the chest; the press path clears the shirt and head. Arms blend into and out of the lift, and the bar appears only once the grip is established.
- Shoulder clearance accounts for the actual shirt width and sleeve thickness.
- The shirt hem clipping plane updates after this frame's final body transforms. Floor clearance includes the shirt.
- Workout poses disable the root's bounce squash so equipment retains its proportions.

## Verified

- Inspected the original weights and bench animations in the iPhone 17 Pro simulator, then visually checked the updated bench press and Pilates there after Fast Refresh.
- Ran the offline scene in a browser against 300 combinations: five workouts, three non-baby stages, five clothing configurations (bare, tee, hoodie, puffer, founder jacket), and independent round/buff extremes (0/0, 0/1, 1/0, 1/1).
- Simulated complete action cycles at 60 Hz and checked geometry at 0.24-second intervals: **11,760 samples, zero failures**. Checks cover bar dimensions, grip contact, prop/forearm/hand penetration into the body/head/shirt, and the shirt hem plane's current-frame alignment. Maximum sampled grip error was approximately 7e-16 scene units.
- `stashPetScene`, `stashPetHabits`, and `stashPetCatalog`: **25 tests passed**. Generated app and playground bundles match the source hash and remain offline.
- `git diff --check` passed.

The collision checks sample mesh vertices against the scene's rounded collision surfaces; they are not a continuous collision proof. No screen hierarchy, account data, or production release was changed.

## Repeat

From this checkout:

```sh
node scripts/build-stash-pet-scene.mjs
node scripts/audit/check-stash-workouts.mjs
```

Open the printed localhost URL and select **Run geometry checks**. The viewer also supports playing, pausing, and stepping individual workouts. It serves only the viewer and bundled scene and makes no account writes. Set `STASH_WORKOUT_CHECK_PORT` if port 8766 is occupied.

## Follow-up: treadmill contact and star-jump airtime

The earlier collision sweep did not test feet against the belt or require visible
jump height. Those are now checked explicitly.

- The treadmill stays at stage height while Stash moves independently. Each shoe's
  lowest mesh vertex is solved against the belt after the final pose, with an
  alternating planted stride and raised forward swing. Contact includes both the
  shoe and sole, not just the leg origin.
- Star jumps use ten timed flight arcs (five open/close pairs), each 0.44 seconds
  long with a brief planted beat and a 0.24-unit apex. Arms, leg spread and vertical
  position share the same phase. Footstep audio plays on landing.
- **8,094 active frames passed** at 30 and 60 Hz across kid/teen/grown stages and
  round/buff extremes, including direct transitions out of a reclined bench press.
  Minimum belt clearance: 0.004 scene units. Smallest sampled jump apex: 0.242
  scene units including sole clearance. Zero contact, landing, or height failures.
- Visually checked both updated exercises in the iPhone 17 Pro simulator.
- The three existing pet suites still pass (25 tests).

Use **Check foot contact and jumps** in the local viewer to repeat the new checks.
