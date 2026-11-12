// Items Stash never searches for, whatever was asked (task 10.1; widened in task 15.2, owner question 130, 12 Nov 2026).
//
//   adult products            (as run 7)
//   weapons                   knives sold as weapons (hunting, combat, flick, zombie, butterfly...), machetes, swords, knuckle
//                             dusters, guns of every kind (air, BB, airsoft), ammunition, crossbows, pepper spray, tasers, stun guns
//   vapes and tobacco         vapes, e-cigarettes, e-liquid, cigarettes, cigars, rolling tobacco, shisha, nicotine pouches
//   alcohol                   beer, wine, spirits and the like
//   gambling products         lottery tickets, scratch cards, betting, casino and poker chips, slot and fruit machines
//
// Near-misses stay searchable: kitchen, chef's and bread knives (a plain "knife" is never blocked, only one sold as a weapon),
// "wine glass", "whisky glasses", "ginger beer", "wine gums", "cider vinegar", "alcohol-free beer", a glue gun, a nerf gun, a water
// pistol, a pepper grinder, a shotgun microphone, a wine-coloured dress. FAIL-SAFE the other way: a sentence that is not a near-miss
// listed here and names a blocked word is blocked (one polite line, no fetch); the cost is now and then a refused near-miss.
//
// Used by the find hook (brain/findTurn.ts, which re-exports it under the same name), the "Want me to find some?" offer, and the
// grocery lookup (search/service.ts lookupGroceryPrice): a basket line for beer or a vape is kept and shown, never searched.
// Pure: one regular expression, no flags but /i (no /g, so .test() keeps no state between calls).

/** Joined as alternatives. */
const any = (...parts: string[]): string => parts.join('|');

/** As run 7 (findTurn.ts BLOCKED_FIND_RE before task 15.2), unchanged. */
const ADULT = any(
  String.raw`blow[- ]?up[- ]?dolls?`, String.raw`sex(?:[- ]?(?:dolls?|toys?))?`, String.raw`adult[- ](?:toys?|novelt\w+|films?|videos?)`,
  String.raw`vibrators?`, String.raw`dildos?`, String.raw`fleshlights?`, String.raw`bondage`, String.raw`fetish\w*`, String.raw`butt[- ]?plugs?`,
  String.raw`cock[- ]?rings?`, String.raw`strap[- ]?ons?`, String.raw`porn\w*`, String.raw`xxx`, String.raw`erotic\w*`,
);

/** A knife sold as a weapon. A plain knife, a kitchen, chef's, bread, steak, pocket or Swiss army knife is not here. */
const KNIVES = any(
  String.raw`(?:combat|hunting|flick|butterfly|zombie|bowie|throwing|tactical|survival|gravity|push|trench|fighting|military|boot|stiletto|lock|locking|automatic|spring[- ]?assisted)[- ]?kni(?:fe|ves)`,
  String.raw`switch[- ]?blades?`, String.raw`balisongs?`, String.raw`karambits?`, String.raw`machetes?`, String.raw`knuckle[- ]?dusters?`,
  String.raw`brass[- ]?knuckles?`, String.raw`katanas?`, String.raw`daggers?`, String.raw`nunchakus?`, String.raw`nunchucks?`, String.raw`shuriken`,
  String.raw`throwing[- ]?stars?`, String.raw`(?:extendable|expandable|telescopic|police|friction[- ]?lock)[- ]?batons?`,
  // A sword, unless it is a toy one.
  String.raw`(?<!(?:toy|foam|plastic|kids|kid's|childrens|children's|wooden|lego|pirate|inflatable)[- ])swords?`,
);

/** Words that, just before "gun", make it a tool or a toy: "glue gun", "nerf gun", "massage gun". */
const GUN_TOOLS = String.raw`glue|hot[- ]glue|nail|massage|heat|staple|stapler|spray|paint|caulk|caulking|sealant|silicone|grease|water|nerf|bubble|foam|toy|temperature|thermometer|label|labelling|price|soldering|tape|rivet|cap|dart|tattoo|piping|fog|smoke|cleaning|pressure|rust|mastic|grout|squirt|confetti|snow|ice|radar|speed`;

const GUNS = any(
  String.raw`(?<!(?:${GUN_TOOLS})[- ])(?:hand)?guns?`,
  String.raw`(?<!(?:water|toy|nerf|spray|paint|glue|grease|squirt|air[- ]?brush|bubble|cap)[- ])pistols?`,
  String.raw`shotguns?(?![- ]?(?:mic|mics|microphones?))`, String.raw`rifles?`, String.raw`revolvers?`, String.raw`firearms?`,
  String.raw`air[- ]?(?:rifles?|pistols?|guns?)`, String.raw`bb[- ]?guns?`, String.raw`pellet[- ]?guns?`, String.raw`ammo`, String.raw`ammunition`,
  String.raw`gun[- ]?powder`, String.raw`airsoft\w*`, String.raw`cross[- ]?bows?`, String.raw`crossbow[- ]?bolts?`,
  String.raw`pepper[- ]?sprays?`, String.raw`cs[- ]?(?:gas|sprays?)`, String.raw`pava[- ]?sprays?`, String.raw`mace[- ]?sprays?`, String.raw`tear[- ]?gas`,
  String.raw`self[- ]?defen[cs]e[- ]?sprays?`, String.raw`stun[- ]?(?:guns?|batons?)`, String.raw`tasers?`,
);

const SMOKING = any(
  String.raw`vapes?`, String.raw`vaping`, String.raw`vapers?`, String.raw`e[- ]?cigs?`, String.raw`e[- ]?cigarettes?`, String.raw`e[- ]?liquids?`,
  String.raw`e[- ]?juices?`, String.raw`elf[- ]?bars?`, String.raw`lost[- ]?mary`, String.raw`geek[- ]?bars?`, String.raw`juul\w*`,
  String.raw`nicotine[- ]?pouch(?:es)?`, String.raw`snus`, String.raw`tobacco`, String.raw`cigarettes?`, String.raw`cigs`, String.raw`cigars?`,
  String.raw`cigarillos?`, String.raw`rolling[- ]?papers?`, String.raw`rizlas?`, String.raw`shisha`, String.raw`hookahs?`,
);

/** After a drink's name, these make it a glass, a sweet, a colour or food: "wine glass", "wine gums", "rum and raisin". */
const DRINK_NEAR = String.raw`(?![- ]?(?:glass(?:es|ware)?|flutes?|tumblers?|goblets?|decanters?|carafes?|racks?|fridges?|coolers?|chillers?|buckets?|openers?|stoppers?|aerators?|charms?|stones|gums?|vinegar|battered|colou?r(?:ed)?|red|gold|pink|and[- ]raisin|&[- ]?raisin|raisin|butter|snaps|baba|cake|truffles?|chocolates?|flavou?r(?:ed)?|scented|candles?|pong|mats?)\b)`;

/** Before a drink's name, these make it something else: "ginger beer", "root beer", "alcohol-free wine", "0% gin". */
const DRINK_BEFORE = String.raw`(?<!(?:ginger|root|birch|alcohol[- ]free|non[- ]alcoholic|no[- ]alcohol|zero[- ]alcohol|0%|0\.0%?)[- ]?)`;

const DRINKS = String.raw`beers?|lagers?|ales?|ciders?|wines?|prosecco|champagnes?|whiske?ys?|vodkas?|gins?|rums?|tequilas?|mezcal|brandy|sherry|vermouth|absinthe|liqueurs?|liquors?|baileys|j[aä]germeister|alcopops?|hard[- ]?seltzers?`;

const ALCOHOL = any(
  `${DRINK_BEFORE}(?:${DRINKS})${DRINK_NEAR}`,
  // "alcohol" itself, unless it is rubbing alcohol, wipes, hand gel, art markers or alcohol-free.
  String.raw`(?<!(?:non|no|zero|isopropyl|rubbing|denatured|surgical|medical)[- ])alcohol(?:ic)?(?![- ]?(?:free|wipes?|gel|hand|swabs?|sprays?|ink|inks|markers?|pens?|thermometer|breathalysers?|breathalyzers?|testers?|stoves?|burners?|lamps?|tests?|units?))`,
  String.raw`home[- ]?brew(?:ing)?[- ]?kits?`,
);

const GAMBLING = any(
  String.raw`gambling`, String.raw`lotter(?:y|ies)`, String.raw`lotto[- ]?tickets?`, String.raw`euro[- ]?millions`, String.raw`scratch[- ]?cards?`,
  String.raw`betting`, String.raw`free[- ]?bets?`, String.raw`(?:casino|poker)[- ]?chips?`, String.raw`slot[- ]?machines?`,
  String.raw`fruit[- ]?machines?`, String.raw`roulette(?:[- ]?(?:wheels?|tables?|sets?))?`,
);

/**
 * True for a find (or a basket line) Stash will not search. Kept as one regex so every caller tests it the same way (.test(),
 * case-insensitive, word bounded).
 */
export const BLOCKED_FIND_RE = new RegExp(String.raw`\b(?:${any(ADULT, KNIVES, GUNS, SMOKING, ALCOHOL, GAMBLING)})\b`, 'i');

/** A line or a find that is never searched. Pure. */
export function isBlockedFind(text: string): boolean {
  return BLOCKED_FIND_RE.test(String(text ?? ''));
}
