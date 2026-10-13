# Diagnostic of corrected source 00d26a49 (recorded before any call). NOT an acceptance run.

Source `00d26a49` changes three things after the failed seventh run of 9acc9e97 (see its commit). A valid gate
re-measurement needs about 170 calls; 29 remain of this follow-up's 200, so **no gate can be re-measured** and none
will be claimed. This diagnostic only asks whether the two specific failures move, on inputs identical to recorded
9acc9e97 replies:

| Cases (`--cases`) | Set | Turns | Compared with (same input, same config) |
|---|---|---:|---|
| `^F2[CS]_s1:` | fresh2 | 14 | `fresh2-candidate-9acc9e97` sample 1 |
| `^H3_conditional:` | heldout | 7 | `seventh-9acc9e97-heldout` H3 |

Ceiling: `--prior-calls 853 --max-calls 877` for both invocations together (21 turns + 3 retry headroom); 5 calls of
the allocation stay unused. No judge. Measures (lexical, automated): only-if leads, ready/prepared/happy/fine-to
condition openers, distinct first-three-word openers across the seven voices, assumed-purchase wording on F2S,
deprivation and shared-money flags, frozen-scorer critical flags, attribution v2.1.

Caveats recorded in advance: one sample per voice per scenario is noise-level; fresh2 is no longer unseen (its F2S
result informed the thank-you fix), so this is development evidence, not held-out evidence. The result can support or
undercut the hypotheses; it cannot pass a gate.
