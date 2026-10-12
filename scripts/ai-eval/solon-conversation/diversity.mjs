// Diversity analysis for the FRESH set (2 scenarios x 3 independent fresh-session samples x 7 voices = 42 single-turn replies).
//
//   node scripts/bench/solon-conv-eval.mjs diversity --in <dir>/results.jsonl
//
// Three things are kept apart on purpose:
//   1. WITHIN one reply: length, how many distinct money figures it recites (necessary facts).
//   2. ACROSS independent conversations, same voice, same question (the three samples): do the three fresh sessions open the
//      same way, share long phrases, or read as near-copies of each other? This is the "always the same script" complaint
//      measured where it cannot be explained by conversation history.
//   3. ACROSS voices, same question and same sample index: do different characters open and phrase it alike?
// Necessary facts (the decision, the figures, the dates, the item) may repeat and are removed before every similarity
// measure: money amounts, digits, ordinals and the item/decision words below are ignored. A lexical score cannot say whether a joke
// is fresh or a voice is distinct: those need a reader (blind ID and the manual notes in the report).

import fs from 'node:fs';
import path from 'node:path';
import { CHARACTERS } from './case-kit.mjs';

const STOP = new Set(('and the for that this with you your are but not have has had its it\'s will can just only out all any one get got from they them their was were been what when which who how why into than then too very more some such now still even also '
    + 'would could should about after before over under there here where while because so if is be to of in on at as or an a i me my we us do does did').split(/\s+/));
// Words that belong to the question and the decision itself, not to a voice.
const FACT = new Set(['board', 'game', 'games', 'night', 'tomorrow', 'walking', 'boots', 'pair', 'payday', 'allowance', 'safe', 'spend', 'spending', 'today', 'week', 'day', 'days',
    'money', 'pounds', 'pound', 'quid', 'left', 'until', 'next', 'afford', 'buy', 'cost', 'costs', 'price', 'budget', 'room', 'fits', 'fit', 'leaves', 'leave', 'gym', 'bill', 'weekend', 'cycle']);

function tokens(S, text) {
    return new Set(S.maskReply(text).toLowerCase()
        .replace(/[£$€]\s?\d[\d,.]*/g, ' ').replace(/\d+(?:st|nd|rd|th)?/g, ' ').replace(/[^a-z' ]+/g, ' ')
        .split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w) && !FACT.has(w)));
}

function jac(a, b) {
    if (!a.size || !b.size) return 0;
    let inter = 0;
    for (const x of a) if (b.has(x)) inter++;
    return inter / (a.size + b.size - inter);
}

const meanOf = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const r3 = (x) => (x == null ? null : Number(x.toFixed(3)));

function pairwiseMean(sets) {
    const v = [];
    for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) v.push(jac(sets[i], sets[j]));
    return meanOf(v);
}

export function runDiversity({ args, readJsonl, S }) {
    const file = path.resolve(args.in);
    const dir = path.dirname(file);
    const rows = readJsonl(file).filter((x) => x.outcome === 'ok' && x.final_reply && x.group === 'fresh');
    const skipped = readJsonl(file).filter((x) => x.group === 'fresh' && x.outcome !== 'ok').length;
    const scenarioOf = (x) => x.case_id.split('_s')[0];
    const sampleOf = (x) => Number(x.case_id.split('_s')[1]);
    const scenarios = [...new Set(rows.map(scenarioOf))].sort();

    const out = { source: args.in, replies: rows.length, non_ok_excluded: skipped, scenarios: {}, pooled: {} };

    const withinAll = []; const betweenAll = []; const distinctOpenerShare = [];
    for (const sc of scenarios) {
        const scRows = rows.filter((x) => scenarioOf(x) === sc);
        const perVoice = {};
        for (const c of CHARACTERS) {
            const mine = scRows.filter((x) => x.character === c).sort((a, b) => sampleOf(a) - sampleOf(b));
            if (mine.length < 2) continue;
            const sets = mine.map((x) => tokens(S, x.final_reply));
            const openers = mine.map((x) => (S.wordCount(S.firstSentence(S.maskReply(x.final_reply))) <= 3 ? '' : S.formulaOpener(x.final_reply)));
            const nonEmpty = openers.filter(Boolean);
            const distinct = new Set(openers).size;
            const phrases = S.repeatedPhrases(mine.map((x) => x.final_reply), { n: 4, ignore: [...FACT] }).filter((p) => p.turns.length >= 2).slice(0, 5);
            const w = pairwiseMean(sets);
            withinAll.push(w);
            distinctOpenerShare.push(distinct / mine.length);
            perVoice[c] = {
                samples: mine.length,
                distinct_openers_of_samples: distinct,
                formula_openers: openers,
                same_opener_in_all_samples: nonEmpty.length === mine.length && new Set(nonEmpty).size === 1,
                mean_pairwise_similarity_across_samples: r3(w),
                shared_4grams_across_samples: phrases.map((p) => ({ phrase: p.gram, samples: p.turns.length })),
                words: mine.map((x) => S.wordCount(x.final_reply)),
            };
        }
        // Same question, same sample index, seven voices.
        const bySample = {};
        for (const n of [...new Set(scRows.map(sampleOf))].sort()) {
            const grp = scRows.filter((x) => sampleOf(x) === n);
            const sets = grp.map((x) => tokens(S, x.final_reply));
            const b = pairwiseMean(sets);
            betweenAll.push(b);
            const op = {};
            for (const x of grp) { const k = S.wordCount(S.firstSentence(S.maskReply(x.final_reply))) <= 3 ? '' : S.formulaOpener(x.final_reply); if (k) op[k] = (op[k] ?? 0) + 1; }
            const top = Object.entries(op).sort((a, b2) => b2[1] - a[1])[0] ?? ['', 0];
            bySample[n] = { voices: grp.length, mean_pairwise_similarity_between_voices: r3(b), most_common_formula_opener: top[0], voices_sharing_it: top[1] };
        }
        // Across all 21 replies for the scenario.
        const opAll = {};
        for (const x of scRows) { const k = S.wordCount(S.firstSentence(S.maskReply(x.final_reply))) <= 3 ? '' : S.formulaOpener(x.final_reply); if (k) opAll[k] = (opAll[k] ?? 0) + 1; }
        const topAll = Object.entries(opAll).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => ({ opener: k, replies: v, share: r3(v / scRows.length) }));
        const stock = S.repeatedPhrases(scRows.map((x) => x.final_reply), { n: 5, ignore: [...FACT] }).filter((p) => p.turns.length >= 4).slice(0, 8).map((p) => ({ phrase: p.gram, replies: p.turns.length }));
        // Necessary facts: how many distinct money figures each reply recites.
        const figs = scRows.map((x) => new Set(S.moneyAmounts(x.final_reply, 'GBP').map((m) => m.value)).size);
        out.scenarios[sc] = {
            kind: scRows[0].kind, replies: scRows.length, per_voice: perVoice, by_sample_index: bySample,
            top_formula_openers_all_voices_and_samples: topAll, stock_5grams_in_4plus_replies: stock,
            distinct_money_figures_per_reply: { mean: r3(meanOf(figs)), max: Math.max(0, ...figs), replies_with_3_or_more: figs.filter((n) => n >= 3).length },
            words: { mean: r3(meanOf(scRows.map((x) => S.wordCount(x.final_reply)))), max: Math.max(0, ...scRows.map((x) => S.wordCount(x.final_reply))) },
        };
    }
    const within = meanOf(withinAll.filter((v) => v != null));
    const between = meanOf(betweenAll.filter((v) => v != null));
    out.pooled = {
        mean_similarity_same_voice_across_fresh_sessions: r3(within),
        mean_similarity_between_voices_same_question: r3(between),
        voice_signal_within_minus_between: r3(within != null && between != null ? within - between : null),
        mean_share_of_distinct_openers_across_3_samples: r3(meanOf(distinctOpenerShare)),
        voices_whose_three_samples_all_open_the_same_way: Object.values(out.scenarios).reduce((n, s) => n + Object.values(s.per_voice).filter((v) => v.same_opener_in_all_samples).length, 0),
        voice_scenario_cells: Object.values(out.scenarios).reduce((n, s) => n + Object.keys(s.per_voice).length, 0),
    };
    fs.writeFileSync(path.join(dir, 'diversity.json'), JSON.stringify(out, null, 1));

    const L = [`# Fresh-set diversity (${out.replies} replies; ${skipped} non-ok excluded)`, '',
        'Within = three independent fresh sessions of the SAME voice and question. Between = seven voices, same question and sample index. Similarity = Jaccard of content words after removing money, digits, ordinals, names/catchphrases and decision/item words (necessary facts may repeat). Lower = more varied.', '',
        `- Same voice across fresh sessions: mean similarity ${out.pooled.mean_similarity_same_voice_across_fresh_sessions}.`,
        `- Different voices, same question: mean similarity ${out.pooled.mean_similarity_between_voices_same_question}.`,
        `- Voice signal (within minus between): ${out.pooled.voice_signal_within_minus_between}. Near zero means a voice reads no more like itself than like another voice.`,
        `- Voice x scenario cells whose three samples all open the same way: ${out.pooled.voices_whose_three_samples_all_open_the_same_way} of ${out.pooled.voice_scenario_cells}. Mean share of distinct openers among the three samples: ${out.pooled.mean_share_of_distinct_openers_across_3_samples}.`, ''];
    for (const [sc, v] of Object.entries(out.scenarios)) {
        L.push(`## ${sc} (${v.kind}, ${v.replies} replies)`, '');
        L.push(`Most common openers (first three words as written) across all voices and samples: ${v.top_formula_openers_all_voices_and_samples.map((o) => `"${o.opener}" ${o.replies} (${Math.round(o.share * 100)}%)`).join('; ') || 'none'}.`);
        L.push(`Stock 5-word phrases in 4+ replies (facts removed): ${v.stock_5grams_in_4plus_replies.map((p) => `"${p.phrase}" in ${p.replies}`).join('; ') || 'none'}.`);
        L.push(`Necessary facts recited per reply: mean ${v.distinct_money_figures_per_reply.mean} distinct money figures (max ${v.distinct_money_figures_per_reply.max}); ${v.distinct_money_figures_per_reply.replies_with_3_or_more} replies recite 3 or more. Words mean ${v.words.mean}, max ${v.words.max}.`, '');
        L.push('| voice | openers (3 sessions) | distinct | similarity across sessions | shared 4-grams across sessions |', '|---|---|---|---|---|');
        for (const [c, p] of Object.entries(v.per_voice)) L.push(`| ${c} | ${p.formula_openers.map((o) => o || '(bare decision)').join(' / ')} | ${p.distinct_openers_of_samples}/${p.samples} | ${p.mean_pairwise_similarity_across_samples} | ${p.shared_4grams_across_samples.map((g) => g.phrase).join('; ') || '-'} |`);
        L.push('', 'Between voices by sample index: ' + Object.entries(v.by_sample_index).map(([n, b]) => `#${n}: similarity ${b.mean_pairwise_similarity_between_voices}, "${b.most_common_formula_opener}" shared by ${b.voices_sharing_it}/${b.voices}`).join('; ') + '.', '');
    }
    fs.writeFileSync(path.join(dir, 'diversity.md'), `${L.join('\n')}\n`);
    console.log(L.join('\n'));
}
