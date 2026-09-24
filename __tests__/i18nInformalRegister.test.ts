/**
 * __tests__/i18nInformalRegister.test.ts
 *
 * Stash talks to one person, informally, in every language: French tu, German du, Spanish tú, Italian tu, Dutch
 * je/jij, Turkish sen. Until 2026-09-24 about 1,250 French strings used vous (or the vous imperatives: "Appuyez",
 * "Réessayez"), about 55 German ones Sie, about 500 Turkish ones siz ("dokunun", "hesabınız"), and a few Dutch,
 * Spanish and Italian ones u/alstublieft, usted and a plural imperative, so one screen could switch register from
 * one line to the next. This checks every string the app can render in those languages: the merged source-keyed
 * table (getAutoTranslations) and the curated key table that t() reads (strings.ts, listed here as `t:<key>`).
 * Arabic has no tu/vous split to guard; it addresses the user in the singular throughout.
 *
 * A formal-looking word is sometimes right: the plural for several people (the user and a friend, "vous êtes
 * quittes", "ikiniz de"), Sie/Ihr for "they"/"their" at the start of a German sentence. Those are allowlisted below
 * with the reason, and anything else fails. An allowlisted string that no longer reads formal fails too, so the
 * list cannot go stale.
 */
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { STRINGS } from '../constants/i18n/strings';
import { FORMAL, turkishSizCommands, type Lang } from './helpers/informalRegister';

/** English source (or `t:<key>`) → why the formal-looking word is right there. */
const FR_ALLOWED: Record<string, string> = {
    "They had already requested you — now you're friends.": 'plural: the two of you',
    'Save money together on Stash AI — invite a friend to a shared goal and you both get 14 days of Pro, free. 🤝': 'plural: the user and the friend each get Pro',
    'You and a friend each get 14 days of Pro free when they join.': 'plural verb: "toi et un ami" is the subject',
    "Invite applied — you'll both get 14 days of Pro 🎉": 'plural: the user and the friend each get Pro',
    "Join Stash AI and you'll both get 14 days of Pro, free.": 'plural: the user and the friend each get Pro',
    "Code saved — we'll unlock 14 days of Pro for you both once you're set up.": 'plural: the user and the friend each get Pro',
    'You and your friend both got Pro — enjoy the full experience!': 'plural verb: "toi et ton ami" is the subject',
    "Join Stash AI and you'll both get 14 days of Pro free — use code {CODE} when you sign up, or tap {link}": 'plural: the user and the friend each get Pro',
    "Invite a friend to save towards a goal together — you'll both get 14 days of Pro, free.": 'plural: the user and the friend each get Pro',
    'Invite a friend, both get Pro': 'plural: "pour vous deux"',
    'Student? Invite friends and you each get STASH Pro free — built for getting money-smart early.': 'plural: the user and the friend each get Pro',
    'You + 2 family members get Pro': 'plural verb: "toi + 2 membres" is the subject',
    'You are already friends.': 'plural: the two of you',
    'Weekly squad special — all of you in one photo, 120 pts. Find it in Today.': 'plural: "vous tous", the whole squad',
    'You are already family.': 'plural: the two of you',
    'There is already a pending family request between you.': 'plural: "entre vous", the two of you',
    'Profile > Invite friends shows your code and a share button. When a friend joins with it you each get free Pro time.': 'plural: the user and the friend each get Pro',
};

const DE_ALLOWED: Record<string, string> = {
    'They get a notification and a code. You can share the link afterwards too.': '"Sie": they (the other person)',
    'They’ll see whether you made each day — never what you spent.': '"Sie": they (the other person)',
    "They aren't on the app": '"Sie": they (the other person)',
    'They owe me': '"Sie": they (the other person)',
    'They': '"Sie": they (the other person)',
    "You'll no longer share goals or split bills together. This can't be undone.": '"Ihr": the two of you (informal plural)',
    'They owe': '"Sie": they (the other person)',
    ' transactions from this statement. Adding them fills in your Recent Activity so the app reflects how you actually spent.': '"Sie": them (the transactions)',
    'No regular income in this statement, so savings rate is out. Its weight moved to the two above.': '"Ihr": its (the savings rate)',
    "They'd see your weekly and monthly totals and categories — never your individual transactions.": '"Sie": they (the other person)',
    "'s spending summary — totals and categories only, never individual transactions. They have to agree first.": '"Sie": they (the other person)',
    "They'd see your weekly and monthly totals and which categories you spend in — never your individual transactions. You can stop any time.": '"Sie": they (the other person)',
    "They'll see this limit on their side.": '"Sie": they (the other person)',
    'You are already friends.': '"Ihr": the two of you (informal plural)',
    'They can set spending limits for me': '"Sie": they (the other person)',
    "They'd see weekly totals and categories — never individual transactions.": '"Sie": they (the other person)',
    'They choose whether to share their spending summary with you.': '"Sie": they (the other person)',
    'You are already family.': '"Ihr": the two of you (informal plural)',
    "They're happy for you to set spending limits for them.": '"Sie": they (the other person)',
    'They are asking to set spending limits for you — you choose after accepting.': '"Sie": they (the other person)',
    "They're in your Photos 'Screenshots' album": '"Sie": they (the screenshots)',
    'transactions from this statement. Adding them fills in your Recent Activity so the app reflects how you actually spent.': '"Sie": them (the transactions)',
    'They are silently dropped from the leaderboard and the draw. Their own points stay visible to them.': '"Sie"/"Ihre": they/their (the dropped players)',
    't:challenge_new_invite_hint': '"Sie": they (the other person)',
    't:challenge_join_privacy': '"Sie": they (the other person)',
};

const ES_ALLOWED: Record<string, string> = {};

const IT_ALLOWED: Record<string, string> = {};

const NL_ALLOWED: Record<string, string> = {};

const TR_ALLOWED: Record<string, string> = {
    "They had already requested you — now you're friends.": 'plural: the two of you',
    "You'll no longer share goals or split bills together. This can't be undone.": 'plural: the two of you stop sharing',
    'Save money together on Stash AI — invite a friend to a shared goal and you both get 14 days of Pro, free. 🤝': 'plural: the user and the friend each get Pro',
    'You and a friend each get 14 days of Pro free when they join.': 'plural verb: "sen ve arkadaşın" is the subject',
    "Invite applied — you'll both get 14 days of Pro 🎉": 'plural: the user and the friend each get Pro',
    "Join Stash AI and you'll both get 14 days of Pro, free.": 'plural: the user and the friend each get Pro',
    "Code saved — we'll unlock 14 days of Pro for you both once you're set up.": 'plural: the user and the friend each get Pro',
    'You and your friend both got Pro — enjoy the full experience!': 'plural verb: "sen ve arkadaşın" is the subject',
    "Join Stash AI and you'll both get 14 days of Pro free — use code {CODE} when you sign up, or tap {link}": 'plural: the user and the friend each get Pro',
    "Invite a friend to save towards a goal together — you'll both get 14 days of Pro, free.": 'plural: the user and the friend each get Pro',
    'Invite a friend, both get Pro': 'plural: the user and the friend each get Pro',
    'Student? Invite friends and you each get STASH Pro free — built for getting money-smart early.': 'plural verb: "sen de onlar da" is the subject',
    'You are already friends.': 'plural: the two of you',
    'Friends!': 'plural: the two of you',
    'Weekly squad special — all of you in one photo, 120 pts. Find it in Today.': 'plural: "hepiniz", the whole squad',
    'You are already family.': 'plural: the two of you',
    'There is already a pending family request between you.': 'plural: "aranızda", between the two of you',
    'Profile > Invite friends shows your code and a share button. When a friend joins with it you each get free Pro time.': 'plural: the user and the friend each get Pro',
};

/** Every string the app can render in this language, keyed by English source or `t:<key>`. */
function renderedStrings(lang: Lang): [string, string][] {
    const curated = Object.entries(STRINGS[lang] ?? {}).map(([key, value]): [string, string] => [`t:${key}`, value]);
    return [...Object.entries(getAutoTranslations(lang)), ...curated];
}

describe.each<[Lang, Record<string, string>]>([
    ['fr', FR_ALLOWED],
    ['de', DE_ALLOWED],
    ['es', ES_ALLOWED],
    ['it', IT_ALLOWED],
    ['nl', NL_ALLOWED],
    ['tr', TR_ALLOWED],
])('%s informal register', (lang, allowed) => {
    const formal = renderedStrings(lang).filter(([, text]) => FORMAL[lang](text).length > 0);

    it('has no formal address outside the allowlist', () => {
        const unexpected = formal
            .filter(([source]) => !(source in allowed))
            .map(([source, text]) => `${source} → ${text} [${FORMAL[lang](text).join(', ')}]`);
        expect(unexpected).toEqual([]);
    });

    it('allowlists only strings that still read formal', () => {
        const hits = new Set(formal.map(([source]) => source));
        expect(Object.keys(allowed).filter(source => !hits.has(source))).toEqual([]);
    });
});

it('keeps each allowlisted Turkish plural a statement, not a siz command', () => {
    const table = getAutoTranslations('tr');
    const commands = Object.keys(TR_ALLOWED)
        .map(source => [source, turkishSizCommands(table[source] ?? '')] as const)
        .filter(([, found]) => found.length > 0)
        .map(([source, found]) => `${source} [${found.join(', ')}]`);
    expect(commands).toEqual([]);
});
