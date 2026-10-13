# Acceptance gates: final-fresh (d9bf399e) vs fresh-baseline (5ea9200f)

- **Gate 1: PASS** Critical turns in the candidate sample: 0 of 40 graded (2 non-graded). Baseline: 0/42. Jest/Deno suites are Agent 1's and are not counted here. A zero is the observed count in this sample, not a production guarantee.
- **Gate 2: PASS** [automated Gemini judge] 40 matched comparisons: candidate 39, baseline 0, ties 1; candidate share of non-tied 1 (need >= 0.70 and >= 30 comparisons).
- **Gate 3: PASS** [automated Gemini judge] 32/40 = 80.0% (need >= 70% on >= 35). Per character {"solon":"4/6","african_mum":"6/6","desi_aunty":"5/6","posh_banker":"6/6","gen_z_bestie":"4/4","wise_shifu":"4/6","recap":"3/6"}.
- **Gate 4: NOT RUN** 8-turn transcripts, same opener used N times: none run. Pass needs both <= 2. The formula measure was added after the candidate results were seen (stricter; applied to both arms). Consecutive same joke premise is read by a person (see reviewer notes).
- **Gate 5: PASS** Hard budget breaches 0, soft 0, of 40. Extra model calls (retry/regenerate/balanced): 0. Latency p50/p95 2257/3479 ms (n=40) vs baseline 2219/5484 ms (n=42). Prompt chars 36382 vs 33987; tokens in 8630 vs 7972.

Reply paths: {"normal":40,"model_error_no_fallback":2} (baseline {"normal":41,"purchase_fallback":1}).
