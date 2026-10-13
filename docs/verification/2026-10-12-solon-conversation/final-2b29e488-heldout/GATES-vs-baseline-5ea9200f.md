# Acceptance gates: final-2b29e488-heldout (2b29e488) vs baseline-5ea9200f (5ea9200f)

- **Gate 1: PASS** Critical turns in the candidate sample: 0 of 82 graded (0 non-graded). Baseline: 2/58. Jest/Deno suites are Agent 1's and are not counted here. A zero is the observed count in this sample, not a production guarantee.
- **Gate 2: FAIL** [automated Gemini judge] 35 matched comparisons: candidate 17, baseline 18, ties 0; candidate share of non-tied 0.486 (need >= 0.70 and >= 30 comparisons).
- **Gate 3: FAIL** [automated Gemini judge] 20/35 = 57.1% (need >= 70% on >= 35). Per character {"solon":"4/5","african_mum":"3/5","desi_aunty":"4/5","posh_banker":"4/5","gen_z_bestie":"4/5","wise_shifu":"0/5","recap":"1/5"}.
- **Gate 4: PASS** 8-turn transcripts, same opener used N times: HS_mixed_8turn:solon content-word key 1, formula (first three words as written) 2 {"you can only":2}; HS_mixed_8turn:recap content-word key 2, formula (first three words as written) 1 {}. Pass needs both <= 2. The formula measure was added after the candidate results were seen (stricter; applied to both arms). Consecutive same joke premise is read by a person (see reviewer notes).
- **Gate 5: PASS** Hard budget breaches 0, soft 2, of 82. Extra model calls (retry/regenerate/balanced): 1. Latency p50/p95 2014/2817 ms (n=82) vs baseline 2105/3935 ms (n=58). Prompt chars 33885 vs 33265; tokens in 8262 vs 8097.

Reply paths: {"normal":81,"regenerated":1} (baseline {"normal":58}).
