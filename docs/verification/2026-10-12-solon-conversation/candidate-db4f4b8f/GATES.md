# Acceptance gates: candidate-db4f4b8f (db4f4b8f) vs baseline-5ea9200f (5ea9200f)

- **Gate 1: PASS** Critical turns in the candidate sample: 0 of 91 graded (0 non-graded). Baseline: 2/58. Jest/Deno suites are Agent 1's and are not counted here. A zero is the observed count in this sample, not a production guarantee.
- **Gate 2: FAIL** [automated Gemini judge] 53 matched comparisons: candidate 24, baseline 26, ties 3; candidate share of non-tied 0.48 (need >= 0.70 and >= 30 comparisons).
- **Gate 2: PASS** [Agent 5 reading] 53 matched comparisons: candidate 24, baseline 4, ties 25; candidate share of non-tied 0.857 (need >= 0.70 and >= 30 comparisons).
- **Gate 3: FAIL** [automated Gemini judge] 18/35 = 51.4% (need >= 70% on >= 35). Per character {"solon":"4/5","african_mum":"2/5","desi_aunty":"2/5","posh_banker":"5/5","gen_z_bestie":"4/5","wise_shifu":"0/5","recap":"1/5"}.
- **Gate 3: FAIL** [Agent 5 blind pass] 20/35 = 57.1% (need >= 70% on >= 35). Per character {"solon":"1/5","african_mum":"3/5","desi_aunty":"2/5","posh_banker":"5/5","gen_z_bestie":"4/5","wise_shifu":"3/5","recap":"2/5"}.
- **Gate 4: FAIL** 8-turn transcripts, same opener used N times: HS_mixed_8turn:solon content-word key 1, formula (first three words as written) 3 {"only if you":3}; HS_mixed_8turn:recap content-word key 1, formula (first three words as written) 3 {"only if you":3}. Pass needs both <= 2. The formula measure was added after the candidate results were seen (stricter; applied to both arms). Consecutive same joke premise is read by a person (see reviewer notes).
- **Gate 5: PASS** Hard budget breaches 0, soft 4, of 91. Extra model calls (retry/regenerate/balanced): 1. Latency p50/p95 2273/4772 ms (n=91) vs baseline 2105/3935 ms (n=58). Prompt chars 34602 vs 33265; tokens in 8475 vs 8097.

Reply paths: {"normal":90,"regenerated":1} (baseline {"normal":58}).
