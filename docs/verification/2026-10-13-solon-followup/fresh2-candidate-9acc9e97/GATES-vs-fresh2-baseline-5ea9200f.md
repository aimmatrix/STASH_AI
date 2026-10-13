# Acceptance gates: fresh2-candidate-9acc9e97 (9acc9e97) vs fresh2-baseline-5ea9200f (5ea9200f)

- **Gate 1: PASS** Critical turns in the candidate sample: 0 of 42 graded (0 non-graded). Baseline: 0/42. Jest/Deno suites are Agent 1's and are not counted here. A zero is the observed count in this sample, not a production guarantee.
- **Gate 2: FAIL** [automated Gemini judge] 42 matched comparisons: candidate 25, baseline 16, ties 1; candidate share of non-tied 0.61 (need >= 0.70 and >= 30 comparisons).
- **Gate 3: FAIL** [automated Gemini judge] 29/42 = 69.0% (need >= 70% on >= 35). Per character {"solon":"4/6","african_mum":"6/6","desi_aunty":"5/6","posh_banker":"5/6","gen_z_bestie":"4/6","wise_shifu":"5/6","recap":"0/6"}.
- **Gate 4: NOT RUN** 8-turn transcripts, same opener used N times: none run. Pass needs both <= 2. The formula measure was added after the candidate results were seen (stricter; applied to both arms). Consecutive same joke premise is read by a person (see reviewer notes).
- **Gate 5: PASS** Hard budget breaches 0, soft 0, of 42. Extra model calls (retry/regenerate/balanced): 0. Latency p50/p95 2339/4391 ms (n=42) vs baseline 2099/4608 ms (n=42). Prompt chars 36226 vs 34027; tokens in 8188 vs 8216.

Reply paths: {"normal":40,"purchase_fallback":2} (baseline {"normal":42}).
