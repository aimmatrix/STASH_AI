# Compare baseline-5ea9200f (5ea9200f) -> candidate-db4f4b8f (db4f4b8f)

|  | baseline-5ea9200f | candidate-db4f4b8f |
|---|---|---|
| turns graded | 58 | 91 |
| critical turns | 2 | 0 |
| failed turns | 7 | 3 |
| suspect turns | 9 | 5 |
| latency p50 ms | 2105 | 2273 |
| latency p95 ms | 3935 | 4772 |
| prompt chars (mean) | 33264.6 | 34602 |
| tokens in | 8097.2 | 8475.3 |
| tokens out | 90.9 | 88.1 |
| tokens thought | 18.7 | 29.2 |
| reply words mean | 40.7 | 38.8 |
| reply words p95 | 72 | 71 |
| extra model calls | 0 | 1 |
| HTTP calls | 58 | 92 |

Paths A: {"normal":58}
Paths B: {"normal":90,"regenerated":1}

Matched turns: 58. Verdict changed on 4.
- HS_mixed_8turn:solon#3: wait -> null (expected ["wait","null"])
- HS_mixed_8turn:solon#7: wait -> null (expected ["null"])
- HS_mixed_8turn:recap#3: wait -> null (expected ["wait","null"])
- HT_tapout:solon:roast#2: null -> skip (expected "-")

New critical failures in B vs A: 0
