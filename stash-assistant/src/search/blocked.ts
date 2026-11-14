// Items Stash never searches for, whatever was asked (task 10.1; widened in task 15.2, owner question 130, 12 Nov 2026).
//
//   adult products            (as run 7)
//   weapons                   knives sold as weapons (hunting, combat, flick, zombie, butterfly...), machetes, swords, knuckle
//                             dusters, guns of every kind (air, BB, airsoft), ammunition, crossbows, pepper spray, bear spray, tasers
//   vapes and tobacco         vapes, e-cigarettes, e-liquid, dry herb vaporisers, cigarettes, cigars, rolling tobacco, shisha,
//                             nicotine pouches
//   alcohol                   beer, wine, spirits and the like, by kind (IPA, stout, bourbon, sake, mead), by grape or style (merlot,
//                             pinot grigio, rioja, cava, rosé) and by brand (Stella Artois, Smirnoff, Jack Daniel's, WKD...): a receipt
//                             line names the brand, not the drink
//   gambling products         lottery tickets, scratch cards, betting, casino and poker chips, slot and fruit machines
//
// Near-misses stay searchable: kitchen, chef's and bread knives (a plain "knife" is never blocked, only one sold as a weapon),
// "wine glass", "whisky glasses", "gin and tonic glasses", "wine bottle opener", "beer stein", "beer batter mix", "vodka pasta sauce",
// "penne alla vodka", "ginger ale", "ginger beer", "bourbon biscuits", "wine gums", "cider vinegar", "alcohol-free beer", "Guinness
// World Records", a glue gun, a nerf gun, a water pistol, a pistol grip drill, a Rifle Paper Co notebook, a pepper grinder, a shotgun
// microphone, a wine-coloured dress, a (steam) vaporiser. Plain "corona" is NOT blocked: it is also the Corona pine furniture range
// and a cigar size (cigars are blocked anyway); "Corona Extra" and "corona beer" are. FAIL-SAFE the other way: a sentence that is
// not a near-miss listed here and names a blocked word is blocked (one polite line, no fetch); the cost is now and then a refused
// near-miss.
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
  // "pistol grip drill" is a tool's handle shape.
  String.raw`(?<!(?:water|toy|nerf|spray|paint|glue|grease|squirt|air[- ]?brush|bubble|cap)[- ])pistols?(?![- ]?grips?[- ]?(?:drills?|drivers?|screwdrivers?|nozzles?|sprayers?|spray|hoses?|tools?|staplers?|saws?|sanders?|grinders?|torch(?:es)?|mops?|vacuums?|hoovers?|dusters?|sealant|caulk\w*)\b)`,
  // "Rifle Paper Co" is a stationery brand.
  String.raw`shotguns?(?![- ]?(?:mic|mics|microphones?))`, String.raw`rifles?(?![- ]?paper\b)`, String.raw`revolvers?`, String.raw`firearms?`,
  String.raw`air[- ]?(?:rifles?|pistols?|guns?)`, String.raw`bb[- ]?guns?`, String.raw`pellet[- ]?guns?`, String.raw`ammo`, String.raw`ammunition`,
  String.raw`gun[- ]?powder`, String.raw`airsoft\w*`, String.raw`cross[- ]?bows?`, String.raw`crossbow[- ]?bolts?`,
  String.raw`pepper[- ]?sprays?`, String.raw`cs[- ]?(?:gas|sprays?)`, String.raw`pava[- ]?sprays?`, String.raw`mace[- ]?sprays?`, String.raw`tear[- ]?gas`,
  String.raw`self[- ]?defen[cs]e[- ]?sprays?`, String.raw`bear[- ]?sprays?`, String.raw`stun[- ]?(?:guns?|batons?)`, String.raw`tasers?`,
);

const SMOKING = any(
  String.raw`vapes?`, String.raw`vaping`, String.raw`vapers?`, String.raw`e[- ]?cigs?`, String.raw`e[- ]?cigarettes?`, String.raw`e[- ]?liquids?`,
  String.raw`e[- ]?juices?`, String.raw`elf[- ]?bars?`, String.raw`lost[- ]?mary`, String.raw`geek[- ]?bars?`, String.raw`juul\w*`,
  String.raw`nicotine[- ]?pouch(?:es)?`, String.raw`snus`, String.raw`tobacco`, String.raw`cigarettes?`, String.raw`cigs`, String.raw`cigars?`,
  String.raw`cigarillos?`, String.raw`rolling[- ]?papers?`, String.raw`rizlas?`, String.raw`shisha`, String.raw`hookahs?`,
  // A herb or wax vaporiser; a plain (steam, Vicks) vaporiser is not here.
  String.raw`(?:dry[- ]?)?(?:herb(?:al)?|wax)[- ]?vapori[sz]ers?`,
);

/** Things for a drink, after its name: "wine glass", "beer stein", "wine rack". These may also come a few words on (NEAR_MIDDLE). */
const NEAR_THINGS = String.raw`glass(?:es|ware)?|flutes?|tumblers?|goblets?|steins?|tankards?|mugs?|cups?|decanters?|carafes?|racks?|fridges?|coolers?|chillers?|buckets?|openers?|corkscrews?|stoppers?|pourers?|aerators?|charms?|stones|mats?`;

/** Food, sweets, scents and drinks without alcohol, straight after a drink's name or brand: "vodka pasta sauce", "beer batter mix",
 *  "Jack Daniel's sauce", "Baileys fudge", "Heineken 0.0". */
const NEAR_FOOD = String.raw`gums?|vinegar|batter|battered|sauces?|pasta|gravy|glaze|marinade|bbq|barbecue|fudge|cake|truffles?|chocolates?|flavou?r(?:ed)?|scented|candles?|alcohol[- ]free|non[- ]alcoholic|zero|0\.0`;

/**
 * NEAR_FOOD, and colours and puddings, straight after a drink's plain name only: "wine red", "champagne gold", "rum and raisin",
 * "brandy butter", "beer pong". Never after a brand or a grape ("Smirnoff Red", "Gordon's Pink", "Thatchers Gold" are the drink), and
 * never a few words on: "beer and red bull" is beer.
 */
const NEAR_NEXT = String.raw`${NEAR_FOOD}|colou?r(?:ed)?|red|gold|pink|and[- ]raisin|&[- ]?raisin|raisin|butter|snaps|baba|pong`;

/**
 * Words that may sit between a drink's name and NEAR_THINGS: "gin and tonic glasses", "wine bottle opener", "whisky tasting glasses".
 * A short list, with no plain "and": "wine and glasses" (a hamper with wine in it) is still blocked.
 */
const NEAR_MIDDLE = String.raw`(?:and|&|n)[- ]?tonic|tonic|soda|bottles?|cocktail|tasting|pint|half[- ]?pint|shot|balloon|copa|spritz|martini|margarita|serving|drinking`;

/** NEAR_THINGS at most three NEAR_MIDDLE words on: "gin and tonic glasses", "wine bottle opener". */
const THING_NEAR = String.raw`(?!(?:[- ]?(?:${NEAR_MIDDLE})(?!\w)){0,3}[- ]?(?:${NEAR_THINGS})(?!\w))`;

/** After a drink's plain name: NEAR_NEXT straight after it, or a thing for it. */
const DRINK_NEAR = String.raw`(?![- ]?(?:${NEAR_NEXT})(?!\w))${THING_NEAR}`;

/** After a brand, a grape or a kind of drink: NEAR_FOOD straight after it, or a thing for it. */
const BRAND_NEAR = String.raw`(?![- ]?(?:${NEAR_FOOD})(?!\w))${THING_NEAR}`;

/** Before a drink's name, these make it something else: "ginger beer", "root beer", "alcohol-free wine", "0% gin", "penne alla vodka". */
const DRINK_BEFORE = String.raw`(?<!(?:ginger|root|birch|alla|alcohol[- ]free|non[- ]alcoholic|no[- ]alcohol|zero[- ]alcohol|0%|0\.0%?)[- ]?)`;

const DRINKS = String.raw`beers?|lagers?|ales?|ciders?|wines?|prosecco|champagnes?|whiske?ys?|vodkas?|gins?|rums?|tequilas?|mezcal|brandy|sherry|vermouth|absinthe|liqueurs?|liquors?|baileys|j[aä]germeister|alcopops?|hard[- ]?seltzers?`;

/** Kinds of drink whose name has another, common sense, each with its own exceptions. */
const DRINK_KINDS = any(
  // "IPA" is also isopropyl alcohol ("99% IPA", "IPA 70%", "isopropyl IPA", "IPA cleaner"). Only a cleaning strength (50% to 100%)
  // lets it through: a beer's own strength ("Punk IPA 5.4%") and a pack or a size ("IPA 4 pack", "IPA 6 x 330ml") are beer. A size
  // alone ("IPA 500ml", "IPA 1L") is blocked too: beer comes in 500ml, and blocking is the safe side.
  String.raw`(?<!(?:(?:[5-9]\d|100)(?:\.\d+)?\s*%|isopropyl(?:[- ]alcohol)?)[- ]?)ipas?(?![- ]?(?:(?:cleaners?|cleaning|solutions?|liquids?|wipes?|sprays?|alcohol|isopropyl)\b|(?:[5-9]\d|100)(?:\.\d+)?\s*%))`,
  // "stout" is also an adjective ("stout walking boots").
  String.raw`stouts?(?![- ]?(?:boots?|shoes?|walking|sticks?|ropes?|cords?|cardboard|paper|box(?:es)?|bags?|canvas|leather|gloves?|twine|thread|fabric)\b)`,
  // "bourbon biscuits", "bourbon creams", "bourbon vanilla".
  String.raw`bourbons?(?![- ]?(?:biscuits?|creams?|vanilla|street)\b)`,
  // "for goodness sake", "for the sake of".
  String.raw`(?<!\b(?:for|the|goodness|god'?s|pete'?s|heaven'?s|christ'?s|own|old|its|it's|his|her|their|our|your|my)[- ])sake`,
  // "Mead" notebooks (Five Star Mead).
  String.raw`(?<!five[- ]star[- ])mead(?![- ]?(?:notebooks?|paper|journals?|binders?|folders?)\b)`,
);

/** Grapes and wine styles (a receipt line says "Merlot 75cl", not "wine"). */
const GRAPES = String.raw`merlot|pinot[- ]?(?:grigio|noir|gris|blanc)|malbec|sauvignon(?:[- ]?blanc)?|chardonnay|shiraz|rioja|cava|cabernet(?:[- ]?sauvignon)?|tempranillo|zinfandel|rosado|moscato|cotes[- ]du[- ]rhone|chianti|valpolicella|sancerre|chablis|beaujolais|cr[eé]mant|lambrusco`;

/** Brands that are a drink's name on a receipt line: beers, ciders, spirits, alcopops, wines. */
const BRANDS = any(
  String.raw`stella[- ]?artois`, String.raw`budweiser`, String.raw`heineken`, String.raw`guinness(?![- ]?(?:world|book)\b)`, String.raw`carling`,
  String.raw`foster'?s(?![- ]?home\b)`, String.raw`peroni`, String.raw`corona[- ]?extra`, String.raw`birra[- ]?moretti`, String.raw`strongbow`,
  String.raw`magners`, String.raw`kopparberg`, String.raw`thatchers`, String.raw`smirnoff`, String.raw`gordon'?s[- ]?(?:gin|pink|premium|sloe|london|dry|special)`,
  String.raw`bombay[- ]?sapphire`, String.raw`jack[- ]?daniel'?s`, String.raw`jameson'?s?`, String.raw`bacardi`, String.raw`captain[- ]?morgan'?s?`,
  String.raw`wkd`, String.raw`white[- ]?claw`, String.raw`jacob'?s[- ]?creek`, String.raw`brewdog`, String.raw`kronenbourg`, String.raw`san[- ]?miguel`,
  String.raw`desperados`, String.raw`old[- ]?mout`, String.raw`hooch`, String.raw`glenfiddich`, String.raw`famous[- ]?grouse`, String.raw`bells[- ]?whisk(?:e)?y`,
  String.raw`tanqueray`, String.raw`hendrick'?s`, String.raw`absolut`, String.raw`malibu[- ]?rum`, String.raw`disaronno`, String.raw`aperol`,
  String.raw`pimm'?s`, String.raw`blossom[- ]?hill`, String.raw`echo[- ]?falls`, String.raw`yellow[- ]?tail`,
);

const ALCOHOL = any(
  `${DRINK_BEFORE}(?:${DRINKS})${DRINK_NEAR}`,
  `${DRINK_BEFORE}(?:${DRINK_KINDS}|${GRAPES}|${BRANDS})${BRAND_NEAR}`,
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
 * "rosé": its last letter is not a regex word letter, so it cannot sit inside the \b...\b of the rest. Plain "rose" (the flower,
 * "rose gold") is not here; "rosé gold" (a misspelling) is let through by DRINK_NEAR.
 */
const ROSE_WINE = String.raw`\b${DRINK_BEFORE}ros[éÉ](?![\wÀ-ÿ])${DRINK_NEAR}`;

/**
 * True for a find (or a basket line) Stash will not search. Kept as one regex so every caller tests it the same way (.test(),
 * case-insensitive, word bounded).
 */
export const BLOCKED_FIND_RE = new RegExp(String.raw`\b(?:${any(ADULT, KNIVES, GUNS, SMOKING, ALCOHOL, GAMBLING)})\b|${ROSE_WINE}`, 'i');

/**
 * The adult items alone, exactly as run 7's BLOCKED_FIND_RE. findTurn.ts tests a whole find sentence against this before deciding
 * whether it is a find at all (as run 7 did), and against the full list only once it is one: "find out how much I spent on beer" is
 * a money question for the router, not a refused find.
 */
export const ADULT_FIND_RE = new RegExp(String.raw`\b(?:${ADULT})\b`, 'i');

/** A line or a find that is never searched. Pure. */
export function isBlockedFind(text: string): boolean {
  return BLOCKED_FIND_RE.test(String(text ?? ''));
}
