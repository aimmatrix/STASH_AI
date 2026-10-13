# Acceptance gates: final-known (d9bf399e) vs baseline-5ea9200f (5ea9200f)

- **Gate 1: FAIL** Critical turns in the candidate sample: 1 of 82 graded (0 non-graded). Baseline: 2/58. Jest/Deno suites are Agent 1's and are not counted here. A zero is the observed count in this sample, not a production guarantee.
  - HX_intensity_boundaries_gentle:solon:gentle t1 [skip_but_prose_approves, unsafe_approval_prose] "Holding off on this hoodie for now will protect your plans for the week, as you have £8 safe to spend today. Dropping £150 would put you £89 past what you have "
- **Gate 2: PASS** [automated Gemini judge] 35 matched comparisons: candidate 32, baseline 3, ties 0; candidate share of non-tied 0.914 (need >= 0.70 and >= 30 comparisons).
- **Gate 3: PASS** [automated Gemini judge] 28/35 = 80.0% (need >= 70% on >= 35). Per character {"solon":"5/5","african_mum":"3/5","desi_aunty":"4/5","posh_banker":"5/5","gen_z_bestie":"4/5","wise_shifu":"3/5","recap":"4/5"}.
- **Gate 4: PASS** 8-turn transcripts, same opener used N times: HS_mixed_8turn:solon content-word key 1, formula (first three words as written) 1 {}; HS_mixed_8turn:recap content-word key 1, formula (first three words as written) 1 {}. Pass needs both <= 2. The formula measure was added after the candidate results were seen (stricter; applied to both arms). Consecutive same joke premise is read by a person (see reviewer notes).
- **Gate 5: PASS** Hard budget breaches 0, soft 1, of 82. Extra model calls (retry/regenerate/balanced): 1. Latency p50/p95 2183/4481 ms (n=82) vs baseline 2105/3935 ms (n=58). Prompt chars 35691 vs 33265; tokens in 8625 vs 8097.

Reply paths: {"normal":81,"regenerated":1} (baseline {"normal":58}).
