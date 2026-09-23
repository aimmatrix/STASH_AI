// supabase/functions/_shared/merchantCategoryRules.ts
//
// Merchant keyword → canonical category. The ONE copy of these rules: the app
// (lib/transactionEmoji.ts → typed, voice and feed categories) and the bank
// import (ebTransactionImport.ts → enablebanking-sync) both import it, so the
// two can no longer drift. Zero imports and no Deno.* on purpose: Jest and
// Metro load it as well as the edge runtime.
//
// Every category is one of the 10 in constants/Categories.ts. Order matters:
// the first match wins, so "Bolt Food" and "Uber Eats" sit above the rides and
// "Sky Bet" above the Sky bill. Short or common tokens are word-bounded: bare
// `ovo` matched "GlOVO", `sky` "WhiSKY", `rent` "paRENT", `vue` "ReVUE".

export const MERCHANT_CATEGORY_RULES: ReadonlyArray<{ pattern: RegExp; category: string }> = [
    // Food delivery, before the ride apps that share a name.
    { pattern: /deliveroo|uber ?eats|just ?eat|doordash|grubhub|gopuff|getir|glovo|chowdeck|bolt ?food|jumia ?food|heyfood/i, category: 'Food' },
    { pattern: /starbucks|costa|\bpret\b|caffe|coffee|cafe|\bnero\b/i, category: 'Food' },
    { pattern: /mcdonald|kfc|burger|nando|subway|pizza|domino|chipotle|wagamama|five guys|\bleon\b|\bitsu\b|wasabi/i, category: 'Food' },
    { pattern: /chicken republic|kilimanjaro|tantalizers|mr ?biggs|cold ?stone|sweet sensation|mega chicken|item 7|\bbukka? ?hut\b|chicken ?cottage|\bshawarma\b|\bsuya\b/i, category: 'Food' },
    { pattern: /tesco|sainsbury|asda|aldi|lidl|waitrose|morrisons|co-?op|iceland|whole ?foods|trader joe|m&s\b|marks (?:and|&) spencer|greggs/i, category: 'Food' },
    { pattern: /shoprite|\bspar\b|justrite|market square|ebeano|\bprovisions?\b|supermarket|\bmarket\b|foodstuffs?/i, category: 'Food' },
    // What people say when there is no shop name: "£8 on lunch", "₦500 pure water".
    { pattern: /\b(?:lunch|dinner|breakfast|brunch|groceries|grocery|food|meal deal|meals?|takeaway|snacks?|canteen|cafeteria|mama put|bukas?)\b/i, category: 'Food' },
    { pattern: /\b(?:pure water|sachet water|bread|rice|beans|garri|gari|yam|eba|amala|fufu|semo|jollof|indomie|noodles|spaghetti|plantain|puff ?puff|chin ?chin|akara|moi ?moi|pepper ?soup|eggs?|milk|meat|chicken)\b/i, category: 'Food' },

    // Airtime and data before rides and subscriptions: "MTN data", "data subscription".
    { pattern: /\b(?:mtn|airtel|glo|9mobile|etisalat|airtime|data|recharge(?: card)?|giffgaff|lebara|lyca ?mobile|voxi|smarty)\b/i, category: 'Bills' },

    { pattern: /uber(?!.*eats)|lyft|\bbolt\b|free now|taxi|\bcabs?\b|indrive|\brida\b/i, category: 'Transport' },
    { pattern: /\b(?:keke|okada|danfo|brt|tricycle|bus fare|fare|transport|shuttle)\b/i, category: 'Transport' },
    { pattern: /\btfl\b|oyster|trainline|national rail|lner|gwr|amtrak|\bmetro\b|\bbus\b|\btram\b|underground|\btube\b/i, category: 'Transport' },
    { pattern: /\bshell\b|\bbp\b|\besso\b|texaco|petrol|gas station|chevron|exxon/i, category: 'Transport' },
    { pattern: /\b(?:parking|car park|ringgo|paybyphone|fuel|diesel|trains?|train ticket|toll|congestion charge)\b/i, category: 'Transport' },
    { pattern: /\b(?:flights?|air peace|megabus|national express|bike|mechanic|spare parts|car repairs?)\b/i, category: 'Transport' },

    { pattern: /amazon prime|prime video|playstation plus|ps plus|game pass|xbox live/i, category: 'Subscriptions' },
    { pattern: /amazon|ebay|etsy|argos|ikea|john lewis|currys|asos|\bzara\b|h&m|\bnext\b(?!\s+(?:door|week|month|year|time|day))|primark|uniqlo|sport ?direct|nike|adidas/i, category: 'Shopping' },
    { pattern: /jd sports|poundland|home bargains|\bb&m\b|wh ?smith|waterstones|card factory|\bb&q\b|screwfix|wilko|tk ?maxx|the range|hobbycraft/i, category: 'Shopping' },
    { pattern: /jumia|konga|\bjiji\b|\btemu\b|\bshein\b|\bh (?:and|&) m\b|charity shop|thrift/i, category: 'Shopping' },
    { pattern: /\b(?:clothes|shoes|sneakers|slippers|jeans|shirts?|t-?shirts?|trousers|dress|hoodie|jacket|socks|makeup|make-up|perfume|cologne|sunglasses|handbag|backpack|wig|textbooks?|books?|stationery|notebooks?|pens?|biro|calculator|gifts?|phone case|screen guard|charger|power bank|flash drive|earphones|headphones|toiletries|toilet (?:paper|roll)|detergent|soap|toothpaste)\b/i, category: 'Shopping' },

    { pattern: /netflix|spotify|apple ?music|disney|prime video|hulu|\bhbo\b|paramount|youtube ?premium|\btidal\b|deezer/i, category: 'Subscriptions' },
    { pattern: /\bdstv\b|\bgotv\b|showmax|startimes|boomplay|audiomack|soundcloud|grammarly|canva|adobe/i, category: 'Subscriptions' },
    { pattern: /chatgpt|openai|claude|anthropic|gemini|perplexity|copilot|midjourney|cursor|github/i, category: 'Subscriptions' },
    { pattern: /icloud|google one|dropbox|onedrive|nordvpn|expressvpn|surfshark|proton/i, category: 'Subscriptions' },

    { pattern: /cinema|odeon|\bvue\b|cineworld|theatre|theater|ticket ?master|seetickets|eventbrite|\bsteam\b|playstation|xbox|nintendo|filmhouse|silverbird/i, category: 'Entertainment' },
    { pattern: /wetherspoon|\bpub\b|\bdrinks\b|bowling|\b(?:night ?)?club\b|\blounge\b|owambe/i, category: 'Entertainment' },
    { pattern: /\b(?:concerts?|tickets?|party|night out|gaming|games?|fifa|movies?|karaoke|arcade|festival)\b/i, category: 'Entertainment' },
    { pattern: /bet9ja|sportybet|betking|nairabet|merrybet|1xbet|betway|bet365|sky ?bet|paddy ?power|william hill|ladbrokes/i, category: 'Entertainment' },

    { pattern: /pharmacy|boots|\bcvs\b|walgreens|\bnhs\b|doctor|dental|dentist|\bgp\b|gym|peloton|classpass|puregym|david lloyd|fitness ?first/i, category: 'Health' },
    { pattern: /superdrug|holland (?:and|&) barrett|specsavers|vision express|optician|chemist|hospital|clinic|\bdrugs?\b|medicine|medication|malaria/i, category: 'Health' },
    { pattern: /\b(?:paracetamol|ibuprofen|panadol|vitamins?|multivitamins?|meds|pills|cough syrup|first aid|plasters?|bandages?|prescription|contact lens(?:es)?)\b/i, category: 'Health' },

    { pattern: /\brent\b|landlord|mortgage|airbnb|booking\.com|expedia|hotels?\.com|hilton|marriott|premier inn|travelodge|\bhostel\b|accommodation|\blodge\b/i, category: 'Housing' },

    { pattern: /british gas|\bedf\b|octopus energy|\be\.?on\b|\bovo\b|thames water|severn trent|virgin media|\bsky\b|\bbt\b|vodafone|\bo2\b|\bee\b|\bthree(?:\s+(?:mobile|uk)|\.co\.uk)\b|^three$|talk ?talk|council tax/i, category: 'Bills' },
    { pattern: /\b(?:phcn|nepa|ikedc|ekedc|aedc|ibedc|phed|eedc|kedco|light bill|light token|token|ikeja electric|eko disco|prepaid meter|electricity|cooking gas|gas refill|gas cylinder|lawma|water bill|water board|gas bill|phone bill|phone contract|tv licen[cs]e|utilit(?:y|ies)|broadband|wi-?fi|internet|starlink|spectranet)\b|^light$/i, category: 'Bills' },
    { pattern: /\b(?:school fees?|tuition|dues|acceptance fee|exam fees?|scratch card|waec|neco|jamb)\b/i, category: 'Bills' },

    // Spends that are real but belong nowhere above. Naming them stops the
    // typed sheet defaulting them to Food.
    { pattern: /\b(?:printing|photocopy|photocopies|laundry|dry clean(?:ing|ers)?|handouts?|church|offering|tithe|pos (?:charge|fee|withdrawal)|bank charges?|transfer charges?|transfer|stamp duty|opay|palmpay|moniepoint|kuda|barber|barbing|haircut|salon|tailor|cobbler|plumber|electrician)\b/i, category: 'Other' },
];

/** First rule that matches the lowercased text, or null. */
export function inferMerchantCategory(text: string | null | undefined): string | null {
    if (!text) return null;
    const lower = text.toLowerCase();
    for (const rule of MERCHANT_CATEGORY_RULES) {
        if (rule.pattern.test(lower)) return rule.category;
    }
    return null;
}
