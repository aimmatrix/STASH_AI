# Deployed gemini-proxy v197 versus the repository (read-only, 28 Oct 2026 late)

Source: `supabase functions list` (gemini-proxy ACTIVE, version 197, updated
2026-10-26 19:52:03 UTC) and `supabase functions download gemini-proxy
--project-ref inilmwnucqhxdnznlidt --use-api` into a scratch folder. Nothing
was deployed or changed.

No commit in any ref holds the deployed `_shared/atlasResponse.ts` or
`gemini-proxy/index.ts` blob: v197 was built from an uncommitted tree.

| Tree | Files identical (of 62) | Differing lines |
|---|---|---|
| ad044b6e (pre-registered baseline) | 52 | 1,656 |
| origin/main at the time (eb2859ea has no Solon changes since ad044b6e) | 52 | 1,656 |
| bc987cb3 (integration branch) | 42 | 3,763 |
| this branch at 66a3ebbd | 48 | 779 |

Per file (lines differing from the deployed copy):

| File | vs ad044b6e | vs 66a3ebbd |
|---|---|---|
| `constants/i18n/languageRepairStrings.ts` | 0 | 32 |
| `supabase/functions/_shared/atlasIntent.ts` | 0 | 3 |
| `supabase/functions/_shared/atlasMemory.ts` | 0 | 25 |
| `supabase/functions/_shared/atlasPrompt.ts` | 86 | 234 |
| `supabase/functions/_shared/atlasRequest.ts` | 2 | 2 |
| `supabase/functions/_shared/atlasResponse.ts` | 229 | 176 |
| `supabase/functions/_shared/clientCaps.ts` | 0 | 7 |
| `supabase/functions/_shared/conversationStyle.ts` | 95 | 2 |
| `supabase/functions/_shared/personaCore.ts` | 2 | 0 |
| `supabase/functions/_shared/purchaseCheck.ts` | 547 | 77 |
| `supabase/functions/_shared/replyAddressStrip.ts` | 0 | 11 |
| `supabase/functions/_shared/solonCharacters.ts` | 296 | 93 |
| `supabase/functions/_shared/solonTurnKind.ts` | 50 | 2 |
| `supabase/functions/_shared/standingRequests.ts` | 324 | 56 |
| `supabase/functions/gemini-proxy/index.ts` | 25 | 59 |

`solonTurnKind.ts` does not exist at ad044b6e (its whole file counts as
differing). The proxy lines present only in v197 are mostly the call plan that
this branch moved into `_shared/atlasCallPlan.ts`; the rest must be reconciled
file by file before any deploy (see memory: a proxy deploy folder goes stale).

SHA-256 of the deployed files (to re-check later that v197 is still live):

```
24cf2c51e8bd345f911408fbe8f31ea432ec172ed3e134dab56b40a29525bd1e  ./constants/i18n/atlasActionStrings.ts
79abec0777ac536889f5c862d1b33f4ebefdda114ea8abb8036b03a49870340c  ./constants/i18n/languageRepairStrings.ts
04499407bc66c6d0dd2d246676a47629b0f812196aba7c4bd3ed1f838a09dddb  ./constants/i18n/strings.ts
73f51f95c0f2a2dfeb18186a44f1de49b5566caf674f617e1928b432cdb63c54  ./supabase/functions/_shared/accessGate.ts
d1c0741ff483fae8b9237ea7328a2f46f2886737231b5e964b10f2ae0fffd9c2  ./supabase/functions/_shared/affordabilityProse.ts
46afbecc61870a572934e86b4fa12de5e296d344d9dfc53ea1cb05bd30db55b2  ./supabase/functions/_shared/aiTelemetry.ts
c471e6cc1f95680cf39e35257d01e230856033af36725aa564debf71ba791c2a  ./supabase/functions/_shared/atlasIntent.ts
c2fcca9cdc8de299fa88d68daf70162d34b82f7cb6137100430a2f6385b584ad  ./supabase/functions/_shared/atlasMemory.ts
fcbc46595c63e0dfec1e37ea192eaaee6f19a0c3346723b5f29eddbe98500bcf  ./supabase/functions/_shared/atlasMemoryExtract.ts
cb1bd97b519da291e23475ec1a7c9faed66172541cf65c990c88da1b745d950f  ./supabase/functions/_shared/atlasMemoryRecall.ts
95f9579b7961252b57422a327a6170de635e26b85c5c30f85588b20d5bfc2283  ./supabase/functions/_shared/atlasMemoryV2.ts
8cad4727639bb9c8155d300d4f4eded8f905b5baf56b835dd0b31c0b31e39995  ./supabase/functions/_shared/atlasMemoryV2Types.ts
b47bab7850efc1cbd78168f7ce370068d527e2accd4100e28e71903da8aa125e  ./supabase/functions/_shared/atlasPrompt.ts
17a8dffa26706f6b20f281658b02f35620046539b397a7efbdcc5fa14b04c3c9  ./supabase/functions/_shared/atlasReplyRetry.ts
5ecf5a9feeb7c53477ff0e65b0a9f7adfb3a57e5aa7d7800fc348a983dbaba7c  ./supabase/functions/_shared/atlasRequest.ts
4eba809f6b2c5c303748d65b052bdace53155f20813c737a61174dace66e0966  ./supabase/functions/_shared/atlasResponse.ts
9174996d657aeed9a0065dbdc6f79f61f3ec0c213b5686c5522fe92ef1b96251  ./supabase/functions/_shared/auditFacts.ts
9c3b254c2e1fe6a6a4dc2a90d58d8aa80e52619cf18d796edeba3ad1ba646f59  ./supabase/functions/_shared/auth.ts
1c3cd10d5cd22b5c575b508e69804e47767a444ad4b130273af3a503211be66d  ./supabase/functions/_shared/clientCaps.ts
0ec08d1e0725c222b0437faa97b82901c2c7ad92d5fc44f837806fd91c00a505  ./supabase/functions/_shared/clientIp.ts
3625a40772e7a326ce50605c46f5ebc59255469677514d0b72b301d56d36ee0d  ./supabase/functions/_shared/conversationStyle.ts
dc0749bc6aa6c226626ea9cafcbc63e19dc091834ed94a48f3ad45584fccb036  ./supabase/functions/_shared/familyLimits.ts
066c68851e8ac8e571a0c922bee46330bebdab18073a411b691051f6954c0400  ./supabase/functions/_shared/freeScanRequest.ts
c5d031526d167a98bf17e91ce8cc09e1c6919dfd51fafab3fe37ba7e4f394548  ./supabase/functions/_shared/geminiCall.ts
2606d1a90bc8be46dc22dd3f8711104da80c3101331645ccde708b1ec0d66f8d  ./supabase/functions/_shared/geminiModel.ts
bcea6248375fad95d5fcaa3e3cd5c14aec4c11b4b93bef1593d31a5773259a2a  ./supabase/functions/_shared/geminiRest.ts
9512a0c56459e2fbc74813ef3a4cb25552b881bdf19bd026ff642f6e5b3db34a  ./supabase/functions/_shared/goalCoachNote.ts
e9e39225328eb972bc3fc132f10d2e9d62987da73993f16e60ea04bb9a9874bf  ./supabase/functions/_shared/grounding.ts
71cc85a7f8fb2966f8e953f9116dd59a135fd29f2cf2c4193321da36dde83214  ./supabase/functions/_shared/groupPlanReply.ts
33d92a442f43f42d98eb13f1d240732c29b7fcfc893d3daf288e727403e1af56  ./supabase/functions/_shared/hmrcKnowledge.ts
73c947955a28b84efd1cf94b7259de10c6cab02bbbaa0a67a9ca2748e1c04b6b  ./supabase/functions/_shared/language.ts
73a292afb81f0404c46612d8f9115aa047fd47d7f22e315d906ee35ad34b0e57  ./supabase/functions/_shared/localizedCopy.ts
77d6e1f4985e50699f6b9705ed5ef784ca27ddde170aeb68c2dadf6325927da7  ./supabase/functions/_shared/minorUnits.ts
dba7c5a15e39dc110304c5c74488c6f4d1cf380c98416d303c760ed48bc9b113  ./supabase/functions/_shared/moneyFormat.ts
43b6e2ae14f72829007a55d01f88ed29f63cd10d0fcfae5e54500f1f3ddcc8c2  ./supabase/functions/_shared/nearbyFreeTry.ts
e3bf51df0dd5702e2c7877b84ccee03c83ff75a3ed7356f2aca4ff793e9dae89  ./supabase/functions/_shared/nearbyHalal.ts
3acc9bb67c3b1f706cc2add5c139d2732ce30dd075cf47fcc50abd5785f8f8e6  ./supabase/functions/_shared/nearbyIntent.ts
7de8fc4532e19f8f5f85ef64ccb5ee03f58b31083f591d70731d3c3008beead7  ./supabase/functions/_shared/nearbyReplyGuard.ts
de5b8261b9a995fbf2acb40d12a1f671a6fb522a88e08a45eceb328481618ed0  ./supabase/functions/_shared/nearbyToolTurn.ts
7a43dcf4fdaf6b57c57a32339ce834b94948510b71d9a50957a45f6606bcc9fe  ./supabase/functions/_shared/personaCore.ts
6b55c3afc68a456e8c70e99e40fd7ca884e447e46b4319e96885e2cba768f231  ./supabase/functions/_shared/promptName.ts
f4c791612eec28b4932853226d039f9091f4f032c35f035e030dc73825ae69ab  ./supabase/functions/_shared/purchaseCheck.ts
09da97dfe7e03408688f6377c8902aaa8941718334a208d3cba698f18cf2422b  ./supabase/functions/_shared/regionAdvice.ts
443364516d11c1076855d319dde858c4ba65b0ba62bab8ed19b6ff0a68fd2feb  ./supabase/functions/_shared/regionTaxKnowledge.ts
3a3cf002a4f9acf8b359b53c33c4b1f5eb750ca52e68ab44cac115ddeef090a7  ./supabase/functions/_shared/replyAddressStrip.ts
0e01318057583f638becf7cd8e9e52d30654b0dd3312b06cd0c0fd6ff76e762f  ./supabase/functions/_shared/revenueCatState.ts
946bbd86d0ccd70c87502f5aa584a42793f566c7694f6ad388edc8d1d286585d  ./supabase/functions/_shared/roastFloorGuard.ts
3eade3c0277dab905aac06735376558013368b3768d51e42497adec3a60f4467  ./supabase/functions/_shared/shoppingPlan.ts
811e5732ee76d643070f3855015a248982676988385441116be4971d4138eb7c  ./supabase/functions/_shared/simulatePrompt.ts
7341e96e3973ead68c728b54da5fdc3c8c07ad3774de9aea40617e535ade80c3  ./supabase/functions/_shared/solonCharacters.ts
04caed2a9b39493f7bfc23c51db18bc9d32f2efdeb1e36811b25f0f868e30113  ./supabase/functions/_shared/solonTurnKind.ts
0e7ca2b8a778a992eb22797b593bbe5c269f0dbcd9cf975accd09e0c96799ab0  ./supabase/functions/_shared/spokenMoney.ts
3f02d6d575fb4d6279e533159f927d8118365b710d9b2e7c061ef0cf63381574  ./supabase/functions/_shared/standingRequests.ts
eda397d9c918c86ba8c8869f282ccf1138972fce476a2b2ca0bb4bb0390be8dc  ./supabase/functions/_shared/userRateLimit.ts
292f7be31125349806d0030cf7ff24e48010cbedd57a5bba8b3926bb84d2fccc  ./supabase/functions/_shared/userSignals.ts
040332fd59f8f05060320735fe7c248abb09b9595d6f1d871bf2490a0ca82d64  ./supabase/functions/_shared/whisperPrompt.ts
a41ffd13c32d66b2b54d1064ef164e21f28fab55c03e4e4e0397bdd7e8cf8170  ./supabase/functions/_shared/withTimeout.ts
01bdbe614902acb9ec1c4c5b61dd5ddb2199d059b003c7fc44549a580c9f1670  ./supabase/functions/gemini-proxy/budgetMeals.ts
26046cadb8506bae350fb44e504bc03232a9d16dcd055a31ae200879c8cf31b9  ./supabase/functions/gemini-proxy/budgetMealsData.ts
918768bcfc431a1308bf624e323ca9cc04df346401480b32c61d8f5685f349dc  ./supabase/functions/gemini-proxy/index.ts
2641dc94ac32e20b36082374ee70e6ce5138f042ddc4db219eb498cc22992fdf  ./supabase/functions/gemini-proxy/nearby.ts
58c57de0f3de60e254ead06f4d95f7441a308a66ca72bb1b2f2dadeb128a6ea4  ./supabase/functions/gemini-proxy/nearbyFx.ts
```

## Building the live baseline tree for the evaluation

```
git archive ad044b6e | tar -x -C <tree>
(cd <download> && find . -name '*.ts' | cpio -pdm <tree>)   # overlays the deployed source
ln -s <main checkout>/node_modules <tree>/node_modules
node scripts/bench/solon-final-eval.cjs parity --base <tree> --cand <snapshot of the head>
```

Parity on 28 Oct: both sides 90 requests, `{"responseMimeType":"application/json","maxOutputTokens":12288,"thinkingConfig":{"thinkingLevel":"low"}}`; the live tree's inline plan is verified identical to the shared plan.
