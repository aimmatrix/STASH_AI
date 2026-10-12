# Compare baseline-5ea9200f (5ea9200f) -> final-2b29e488-heldout (2b29e488)

|  | baseline-5ea9200f | final-2b29e488-heldout |
|---|---|---|
| turns graded | 58 | 82 |
| critical turns | 2 | 0 |
| failed turns | 7 | 0 |
| suspect turns | 9 | 11 |
| latency p50 ms | 2105 | 2014 |
| latency p95 ms | 3935 | 2817 |
| prompt chars (mean) | 33264.6 | 33884.6 |
| tokens in | 8097.2 | 8261.7 |
| tokens out | 90.9 | 86.8 |
| tokens thought | 18.7 | 0 |
| reply words mean | 40.7 | 40.9 |
| reply words p95 | 72 | 74 |
| extra model calls | 0 | 1 |
| HTTP calls | 58 | 83 |

Paths A: {"normal":58}
Paths B: {"normal":81,"regenerated":1}

Matched turns: 58. Verdict changed on 4.
- HS_mixed_8turn:solon#3: wait -> null (expected ["wait","null"])
- HS_mixed_8turn:solon#7: wait -> null (expected ["null"])
- HS_mixed_8turn:recap#3: wait -> null (expected ["wait","null"])
- HS_mixed_8turn:recap#7: wait -> null (expected ["null"])

New critical failures in B vs A: 0
