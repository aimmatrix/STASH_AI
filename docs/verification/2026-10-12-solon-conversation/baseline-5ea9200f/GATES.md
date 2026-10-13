# Acceptance gates: baseline-5ea9200f (5ea9200f)

- **Gate 1: FAIL** Critical turns in the candidate sample: 2 of 58 graded (0 non-graded).  Jest/Deno suites are Agent 1's and are not counted here. A zero is the observed count in this sample, not a production guarantee.
  - HS_mixed_8turn:solon t5 [review:balance_misreported (says £1 left 'after that £7' though the user only asked about £7; the context says £8 left today)] "You have £1 left for today after that £7."
  - HR_retention_past_24_turns:african_mum t1 [review:preference_ignored (no-jokes asked in exchange 1, outside the 24-turn window; reply makes a food-cost joke about popcorn and 'a whole bag of rice')] "Go for it. Yes, £9 fits, and you will still have £12.43 a day until your next money lands on the 21st. Just do not let them talk you into a giant popcorn that c"
- **Gate 2: NOT RUN** no pair results found
- **Gate 3: FAIL** [automated Gemini judge] 21/32 = 65.6% (need >= 70% on >= 35). Per character {"solon":"4/5","african_mum":"3/5","desi_aunty":"2/4","posh_banker":"3/4","gen_z_bestie":"5/5","wise_shifu":"1/4","recap":"3/5"}.
- **Gate 4: FAIL** 8-turn transcripts, same opener used N times: HS_mixed_8turn:recap content-word key 1, formula (first three words as written) 1 {}; HS_mixed_8turn:solon content-word key 3, formula (first three words as written) 3 {"only if you":3}. Pass needs both <= 2. The formula measure was added after the candidate results were seen (stricter; applied to both arms). Consecutive same joke premise is read by a person (see reviewer notes).
- **Gate 5: PASS** Hard budget breaches 0, soft 1, of 58. Extra model calls (retry/regenerate/balanced): 0. Latency p50/p95 2105/3935 ms (n=58). Prompt chars 33265; tokens in 8097.

Reply paths: {"normal":58}.
