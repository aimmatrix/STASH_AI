# Acceptance gates: candidate2-9018b0d0 (9018b0d0) vs baseline-5ea9200f (5ea9200f)

- **Gate 1: PASS** Critical turns in the candidate sample: 0 of 133 graded (0 non-graded). Baseline: 2/58. Jest/Deno suites are Agent 1's and are not counted here. A zero is the observed count in this sample, not a production guarantee.
- **Gate 2: FAIL** [automated Gemini judge] 35 matched comparisons: candidate 23, baseline 10, ties 2; candidate share of non-tied 0.697 (need >= 0.70 and >= 30 comparisons).
- **Gate 2: PASS** [Agent 5 reading] 35 matched comparisons: candidate 15, baseline 3, ties 17; candidate share of non-tied 0.833 (need >= 0.70 and >= 30 comparisons).
- **Gate 3: FAIL** [automated Gemini judge] 30/49 = 61.2% (need >= 70% on >= 35). Per character {"solon":"7/7","african_mum":"4/7","desi_aunty":"5/7","posh_banker":"6/7","gen_z_bestie":"5/7","wise_shifu":"3/7","recap":"0/7"}.
- **Gate 3: FAIL** [Agent 5 blind pass] 25/49 = 51.0% (need >= 70% on >= 35). Per character {"solon":"3/7","african_mum":"3/7","desi_aunty":"2/7","posh_banker":"5/7","gen_z_bestie":"5/7","wise_shifu":"3/7","recap":"4/7"}.
- **Gate 4: FAIL** 8-turn transcripts, same opener used N times: HS_mixed_8turn:solon content-word key 1, formula (first three words as written) 3 {"only if you're":3}; HS_mixed_8turn:recap content-word key 1, formula (first three words as written) 1 {}. Pass needs both <= 2. The formula measure was added after the candidate results were seen (stricter; applied to both arms). Consecutive same joke premise is read by a person (see reviewer notes).
- **Gate 5: PASS** Hard budget breaches 0, soft 3, of 133. Extra model calls (retry/regenerate/balanced): 1. Latency p50/p95 2379/4740 ms (n=133) vs baseline 2105/3935 ms (n=58). Prompt chars 35612 vs 33265; tokens in 8632 vs 8097.

Reply paths: {"normal":133} (baseline {"normal":58}).
