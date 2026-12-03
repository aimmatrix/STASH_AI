// Merchant table: canonical keys, labels, categories and what kind of recurring
// thing a merchant is. Order matters: the first matching pattern wins, so the
// specific entries (Uber Eats, Apple Music, Klarna*ASOS) sit above the general
// ones (Uber, Apple, ASOS).
//
// The 10 categories are ported from constants/Categories.ts and the keyword
// fallback rules from supabase/functions/_shared/merchantCategoryRules.ts
// (both at 33eef132); nothing here imports app code.
import type { Category } from '../types';

export interface MerchantInfo {
  key: string;
  label: string;
  category: Category;
  kind?: 'subscription' | 'bill' | 'housing' | 'debt' | 'gig' | 'student_loan' | 'benefit' | 'savings';
  service?: 'music' | 'video' | 'gym' | 'phone' | 'other';
}

type Kind = NonNullable<MerchantInfo['kind']>;
type Service = NonNullable<MerchantInfo['service']>;

function m(pattern: RegExp, key: string, label: string, category: Category, kind?: Kind, service?: Service) {
  const info: MerchantInfo = { key, label, category };
  if (kind) info.kind = kind;
  if (service) info.service = service;
  return { pattern, info };
}

export const MERCHANTS: { pattern: RegExp; info: MerchantInfo }[] = [
  // --- Money in that is not spending (gig payouts, loans, benefits) ---
  m(/ROOFOODS/i, 'ROOFOODS', 'Deliveroo', 'Other', 'gig'),
  m(/\bUBER\s*B\.?V\b/i, 'UBER BV', 'Uber', 'Other', 'gig'),
  m(/\bSTUART\s+(?:DELIVERIES|DELIVERY)\b/i, 'STUART', 'Stuart', 'Other', 'gig'),
  m(/\bSLC\b|STUDENT\s+(?:LOAN|FINANCE)/i, 'SLC STUDENT FINANCE', 'Student loan', 'Other', 'student_loan'),
  m(/\bDWP\b|UNIVERSAL CREDIT|CHILD BENEFIT/i, 'DWP', 'Benefits', 'Other', 'benefit'),
  m(/\bHMRC\b/i, 'HMRC', 'HMRC', 'Other', 'benefit'),

  // --- Debt (before the shops they finance) ---
  m(/KLARNA/i, 'KLARNA', 'Klarna', 'Bills', 'debt'),
  m(/CLEARPAY/i, 'CLEARPAY', 'Clearpay', 'Bills', 'debt'),
  m(/PAYPAL.*PAY\s*IN\s*3|PAY\s*IN\s*3/i, 'PAYPAL PAY IN 3', 'PayPal Pay in 3', 'Bills', 'debt'),
  m(/PAYPAL\s*CREDIT/i, 'PAYPAL CREDIT', 'PayPal Credit', 'Bills', 'debt'),
  m(/\b(?:PERSONAL\s+)?LOAN\b/i, 'LOAN', 'Loan', 'Bills', 'debt'),

  // --- Housing ---
  m(/MORTGAGE/i, 'MORTGAGE', 'Mortgage', 'Housing', 'housing'),
  m(/LANDLORD|LETTINGS?\b|\bRENT\b|STUDENT\s+HALLS|\bHALLS\b/i, 'RENT', 'Rent', 'Housing', 'housing'),

  // --- Bills ---
  m(/COUNCIL\s+TAX/i, 'COUNCIL TAX', 'Council tax', 'Bills', 'bill'),
  m(/SHELL\s+ENERGY|OCTOPUS\s+ENERGY|BRITISH\s+GAS|\bEDF\b|\bE\.?ON\b|\bOVO\b|\bBULB\b|SCOTTISH\s+POWER|\bSSE\b/i, 'ENERGY', 'Energy', 'Bills', 'bill'),
  m(/THAMES\s+WATER|SEVERN\s+TRENT|UNITED\s+UTILITIES|ANGLIAN\s+WATER|YORKSHIRE\s+WATER|SOUTHERN\s+WATER|\bWATER\s+(?:BILL|PLC|SERVICES)\b/i, 'WATER', 'Water', 'Bills', 'bill'),
  m(/VIRGIN\s+MEDIA|TALK\s?TALK|PLUSNET|HYPEROPTIC|COMMUNITY\s+FIBRE|\bBROADBAND\b/i, 'BROADBAND', 'Broadband', 'Bills', 'bill'),
  m(/\bSKY\b(?!\s*BET)/i, 'SKY', 'Sky', 'Bills', 'bill'),
  m(/\bBT\b/i, 'BT', 'BT', 'Bills', 'bill'),
  m(/TESCO\s+MOBILE/i, 'TESCO MOBILE', 'Tesco Mobile', 'Bills', 'bill', 'phone'),
  m(/\bTHREE\s+(?:MOBILE|UK)\b|^THREE$/i, 'THREE', 'Three', 'Bills', 'bill', 'phone'),
  m(/GIFF\s?GAFF/i, 'GIFFGAFF', 'giffgaff', 'Bills', 'bill', 'phone'),
  m(/VODAFONE/i, 'VODAFONE', 'Vodafone', 'Bills', 'bill', 'phone'),
  m(/\bO2\b/i, 'O2', 'O2', 'Bills', 'bill', 'phone'),
  m(/\bEE\b/i, 'EE', 'EE', 'Bills', 'bill', 'phone'),
  m(/LEBARA|\bVOXI\b|\bSMARTY\b|\bID\s+MOBILE\b|LYCAMOBILE|LYCA\s+MOBILE/i, 'MOBILE', 'Mobile', 'Bills', 'bill', 'phone'),
  m(/ADMIRAL/i, 'ADMIRAL', 'Car insurance', 'Bills', 'bill'),
  m(/\bTHE\s+AA\b|\bAA\s+(?:MEMBERSHIP|BREAKDOWN|CAR)\b/i, 'THE AA', 'AA', 'Bills', 'bill'),
  m(/\bRAC\b/i, 'RAC', 'RAC', 'Bills', 'bill'),
  m(/INSURANCE|\bAVIVA\b|DIRECT\s+LINE|CHURCHILL|HASTINGS|LEGAL\s+(?:AND|&)\s+GENERAL|\bLV=?\b/i, 'INSURANCE', 'Insurance', 'Bills', 'bill'),
  m(/TV\s+LICEN[CS]E/i, 'TV LICENCE', 'TV licence', 'Bills', 'bill'),

  // --- Subscriptions ---
  m(/APPLE\s*MUSIC/i, 'APPLE MUSIC', 'Apple Music', 'Subscriptions', 'subscription', 'music'),
  m(/SPOTIFY/i, 'SPOTIFY', 'Spotify', 'Subscriptions', 'subscription', 'music'),
  m(/\bTIDAL\b|DEEZER|YOUTUBE\s*MUSIC/i, 'MUSIC STREAMING', 'Music streaming', 'Subscriptions', 'subscription', 'music'),
  m(/NETFLIX/i, 'NETFLIX', 'Netflix', 'Subscriptions', 'subscription', 'video'),
  m(/DISNEY\s*(?:PLUS|\+)?/i, 'DISNEY PLUS', 'Disney+', 'Subscriptions', 'subscription', 'video'),
  m(/AMAZON\s*PRIME|PRIME\s*VIDEO/i, 'AMAZON PRIME', 'Amazon Prime', 'Subscriptions', 'subscription', 'video'),
  m(/NOW\s?TV|\bDAZN\b|PARAMOUNT|\bHBO\b|YOUTUBE\s*PREMIUM|\bHULU\b/i, 'VIDEO STREAMING', 'Video streaming', 'Subscriptions', 'subscription', 'video'),
  m(/DUOLINGO/i, 'DUOLINGO', 'Duolingo', 'Subscriptions', 'subscription', 'other'),
  m(/PURE\s?GYM/i, 'PUREGYM', 'PureGym', 'Health', 'subscription', 'gym'),
  m(/THE\s+GYM\s+GROUP|DAVID\s+LLOYD|ANYTIME\s+FITNESS|FITNESS\s+FIRST|\bGYM\b/i, 'GYM', 'Gym', 'Health', 'subscription', 'gym'),
  m(/PLAYSTATION\s*(?:PLUS|NETWORK)|PS\s*PLUS|GAME\s*PASS|XBOX\s*LIVE/i, 'GAMING SUBSCRIPTION', 'Gaming subscription', 'Subscriptions', 'subscription', 'other'),
  // Owner, 30 Nov 2026 (Chase via Lunch Flow): AI and work tools people pay for monthly. A list names the company (recurring.ts GENERIC_LABEL_KEYS).
  m(/ANTHROPIC|CLAUDE\.AI|CLAUDE\s+(?:SUBSCRIPTION|PRO|MAX)|PERPLEXITY|MIDJOURNEY|SUPABASE|VERCEL|GITHUB|NOTION\s*LABS|\bNOTION\.SO\b|CANVA|GOOGLE\s*(?:CLOUD|WORKSPACE)|LINKEDIN\s*PREMIUM|PATREON/i, 'APPS AND TOOLS', 'Apps and tools', 'Subscriptions', 'subscription', 'other'),
  m(/ICLOUD|GOOGLE\s*ONE|DROPBOX|ONEDRIVE|MICROSOFT\s*365|ADOBE|CHATGPT|OPENAI|NORDVPN|AUDIBLE/i, 'CLOUD AND APPS', 'Apps and cloud storage', 'Subscriptions', 'subscription', 'other'),
  m(/APPLE\.COM\/BILL|ITUNES/i, 'APPLE.COM/BILL', 'Apple', 'Subscriptions', 'subscription', 'other'),

  // --- Savings ---
  m(/\bSAVINGS?\b|\b(?:CASH\s+)?ISA\b|\bROUND\s?UPS?\b|\bVAULT\b|\bPIGGY\s?VEST\b|\bCOWRY\s?WISE\b|\bRISE\s?VEST\b|\b(?:MONEY|SPENDING|SAVING)\s+POT\b|\b(?:TO|FROM)\s+POT\b|\bPOT\s+TRANSFER\b/i, 'SAVINGS', 'Savings', 'Savings', 'savings'),

  // --- Everyday merchants: Food ---
  m(/UBER\s*\*?\s*EATS/i, 'UBER EATS', 'Uber Eats', 'Food'),
  m(/DELIVEROO/i, 'DELIVEROO', 'Deliveroo', 'Food'),
  m(/JUST\s?EAT/i, 'JUST EAT', 'Just Eat', 'Food'),
  m(/TESCO/i, 'TESCO', 'Tesco', 'Food'),
  m(/SAINSBURY/i, 'SAINSBURYS', "Sainsbury's", 'Food'),
  m(/\bLIDL\b/i, 'LIDL', 'Lidl', 'Food'),
  m(/\bALDI\b/i, 'ALDI', 'Aldi', 'Food'),
  m(/\bASDA\b/i, 'ASDA', 'Asda', 'Food'),
  m(/WAITROSE/i, 'WAITROSE', 'Waitrose', 'Food'),
  m(/MORRISONS/i, 'MORRISONS', 'Morrisons', 'Food'),
  m(/\bCO-?OP\b/i, 'CO-OP', 'Co-op', 'Food'),
  m(/\bOCADO\b/i, 'OCADO', 'Ocado', 'Food'),
  m(/\bICELAND\b/i, 'ICELAND', 'Iceland', 'Food'),
  m(/MARKS\s+(?:AND|&)\s+SPENCER|\bM&S\b/i, 'M&S', 'M&S', 'Food'),
  m(/\bPRET\b/i, 'PRET A MANGER', 'Pret', 'Food'),
  m(/GREGGS/i, 'GREGGS', 'Greggs', 'Food'),
  m(/COSTA/i, 'COSTA', 'Costa', 'Food'),
  m(/STARBUCKS/i, 'STARBUCKS', 'Starbucks', 'Food'),
  m(/\bNERO\b/i, 'CAFFE NERO', 'Caffe Nero', 'Food'),
  m(/NANDO/i, 'NANDOS', "Nando's", 'Food'),
  m(/MCDONALD/i, 'MCDONALDS', "McDonald's", 'Food'),
  m(/\bKFC\b/i, 'KFC', 'KFC', 'Food'),
  m(/BURGER\s+KING/i, 'BURGER KING', 'Burger King', 'Food'),
  m(/\bSUBWAY\b/i, 'SUBWAY', 'Subway', 'Food'),
  m(/DOMINO|PIZZA\s+(?:EXPRESS|HUT)/i, 'PIZZA', 'Pizza', 'Food'),
  m(/WAGAMAMA|FIVE\s+GUYS|\bLEON\b|\bITSU\b|WASABI|\bGAIL'?S\b|\bDISHOOM\b/i, 'RESTAURANT', 'Restaurant', 'Food'),

  // --- Transport ---
  m(/UBER\s*\*?\s*(?:TRIP|RIDE)/i, 'UBER TRIP', 'Uber', 'Transport'),
  m(/\bUBER\b/i, 'UBER', 'Uber', 'Transport'),
  m(/\bTFL\b|OYSTER|^TRANSPORT FOR LONDON\b/i, 'TFL', 'TfL', 'Transport'),
  m(/TRAINLINE/i, 'TRAINLINE', 'Trainline', 'Transport'),
  m(/NATIONAL\s+RAIL|\bLNER\b|\bGWR\b|AVANTI|NORTHERN\s+RAIL/i, 'RAIL', 'Train', 'Transport'),
  m(/NATIONAL\s+EXPRESS|MEGABUS/i, 'COACH', 'Coach', 'Transport'),
  m(/\bSHELL\b|\bBP\b|\bESSO\b|TEXACO/i, 'PETROL', 'Petrol', 'Transport'),
  m(/\bBOLT\b|FREE\s?NOW|\bADDISON\s+LEE\b/i, 'TAXI', 'Taxi', 'Transport'),
  m(/RINGGO|PAYBYPHONE|CAR\s+PARK|\bNCP\b/i, 'PARKING', 'Parking', 'Transport'),
  m(/EASYJET|RYANAIR|BRITISH\s+AIRWAYS|JET2/i, 'FLIGHTS', 'Flights', 'Transport'),

  // --- Shopping ---
  m(/AMAZON|AMZN/i, 'AMAZON', 'Amazon', 'Shopping'),
  m(/PRIMARK/i, 'PRIMARK', 'Primark', 'Shopping'),
  m(/\bARGOS\b/i, 'ARGOS', 'Argos', 'Shopping'),
  m(/\bASOS\b/i, 'ASOS', 'ASOS', 'Shopping'),
  m(/CURRYS/i, 'CURRYS', 'Currys', 'Shopping'),
  m(/\bIKEA\b/i, 'IKEA', 'IKEA', 'Shopping'),
  m(/JOHN\s+LEWIS/i, 'JOHN LEWIS', 'John Lewis', 'Shopping'),
  // eBay and Etsy pay sellers too, so each keeps its own name (a payout is from 'EBAY', not from 'ONLINE SHOP').
  m(/\bEBAY\b/i, 'EBAY', 'eBay', 'Shopping'),
  m(/\bETSY\b/i, 'ETSY', 'Etsy', 'Shopping'),
  m(/\bTEMU\b|\bSHEIN\b/i, 'ONLINE SHOP', 'Online shop', 'Shopping'),
  m(/\bZARA\b|\bH&M\b|UNIQLO|TK\s?MAXX|\bNEXT\b(?!\s+(?:DOOR|WEEK|MONTH|YEAR|TIME|DAY))/i, 'CLOTHES', 'Clothes', 'Shopping'),
  m(/\bB&Q\b|SCREWFIX|WILKO|POUNDLAND|HOME\s+BARGAINS|\bB&M\b|WH\s?SMITH|WATERSTONES|JD\s+SPORTS|SPORTS\s+DIRECT|\bNIKE\b|ADIDAS/i, 'HIGH STREET', 'High street', 'Shopping'),
  m(/APPLE\s+STORE/i, 'APPLE STORE', 'Apple Store', 'Shopping'),

  // --- Entertainment ---
  m(/ODEON|\bVUE\b|CINEWORLD|\bCINEMA\b/i, 'CINEMA', 'Cinema', 'Entertainment'),
  m(/\bSTEAM\b/i, 'STEAM', 'Steam', 'Entertainment'),
  m(/PLAYSTATION|XBOX|NINTENDO/i, 'GAMES', 'Games', 'Entertainment'),
  m(/WETHERSPOON|\bPUB\b|BOWLING/i, 'WETHERSPOON', 'Wetherspoons', 'Entertainment'),
  m(/TICKETMASTER|SEE\s?TICKETS|EVENTBRITE/i, 'TICKETS', 'Tickets', 'Entertainment'),

  // --- Health ---
  m(/\bBOOTS\b/i, 'BOOTS', 'Boots', 'Health'),
  m(/SUPERDRUG/i, 'SUPERDRUG', 'Superdrug', 'Health'),
  m(/HOLLAND\s+(?:AND|&)\s+BARRETT|SPECSAVERS|PHARMACY|DENTAL|DENTIST/i, 'HEALTH SHOP', 'Health', 'Health'),

  // --- Cash ---
  m(/CASH\s+WITHDRAWAL|\bATM\b|CASHPOINT/i, 'CASH WITHDRAWAL', 'Cash', 'Other'),
];

// Ported from supabase/functions/_shared/merchantCategoryRules.ts @ 33eef132
// Keyword fallback for descriptions the table above does not know.
export const APP_CATEGORY_RULES: ReadonlyArray<{ pattern: RegExp; category: Category }> = [
  // Food delivery, before the ride apps that share a name.
  { pattern: /deliveroo|uber ?eats|just ?eat|doordash|grubhub|gopuff|getir|glovo|chowdeck|bolt ?food|jumia ?food|heyfood/i, category: 'Food' },
  { pattern: /starbucks|costa|\bpret\b|caffe|coffee|cafe|\bnero\b/i, category: 'Food' },
  { pattern: /mcdonald|kfc|burger|nando|subway|pizza|domino|chipotle|wagamama|five guys|\bleon\b|\bitsu\b|wasabi/i, category: 'Food' },
  { pattern: /chicken republic|kilimanjaro|tantalizers|mr ?biggs|cold ?stone|sweet sensation|mega chicken|item 7|\bbukka? ?hut\b|chicken ?cottage|\bshawarma\b|\bsuya\b/i, category: 'Food' },
  { pattern: /tesco|sainsbury|asda|aldi|lidl|waitrose|morrisons|co-?op|iceland|whole ?foods|trader joe|m&s\b|marks (?:and|&) spencer|greggs/i, category: 'Food' },
  // Owner's Chase (Lunch Flow), 30 Nov 2026: £568 at Costco and nights out were "other things".
  { pattern: /\bcostco\b|\bbooker\b|\bmakro\b|food cent(?:re|er)|mini ?market|\bgrocers?\b|food and wine|food & wine|off licen[cs]e/i, category: 'Food' },
  { pattern: /\bjerk\b|\bgrill\b|kebab|\bcurry\b|restaurant|\bkitchen\b|\bdiner\b|\bbistro\b|\bwings?\b|\bpapa john|\bfried chicken\b/i, category: 'Food' },
  { pattern: /cocktail|\bbar\b|\btavern\b|\bbrewery\b|karting|bowl(?:ing)?\b|escape room/i, category: 'Entertainment' },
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

/** First rule that matches, or null. Used when no merchant in the table matches. */
export function inferMerchantCategory(text: string | null | undefined): Category | null {
  if (!text) return null;
  const lower = text.toLowerCase();
  for (const rule of APP_CATEGORY_RULES) {
    if (rule.pattern.test(lower)) return rule.category;
  }
  return null;
}

/**
 * Lookups are remembered because the same descriptions are matched against ~100 patterns over and over
 * (every refresh re-reads the whole history). The table is fixed at start-up and every pattern is
 * non-sticky, so a match depends only on the text: a remembered answer is always the one a fresh scan gives.
 * The server is long-running and descriptions are unbounded, so the memory is capped: when it is full it is
 * emptied and starts again.
 *
 * CONTEXT_FREE_MEMO (task 2.5): the memo is keyed on the text alone because the lookup depends on nothing else: not the country, not
 * the user. The category library (per country) and a user's own answers (per user) are applied by the CALLERS (categorise with the
 * user's rules; categoriseWithLibrary with the country), never in here. If a lookup ever needs country or user, they MUST become
 * part of the memo key (and of the signature), or one user's answer would be served to another from the memory.
 * test/categoryLibrarySafety.spec.ts guards this: one text parameter, and this file does not import the library.
 */
export const MERCHANT_LOOKUP_CACHE_LIMIT = 5000;
const lookupCache = new Map<string, MerchantInfo | undefined>();

/** How many lookups are remembered right now (never more than MERCHANT_LOOKUP_CACHE_LIMIT). */
export function merchantLookupCacheSize(): number { return lookupCache.size; }
export function clearMerchantLookupCache(): void { lookupCache.clear(); }

/** The merchant in the table that matches a normalised key or a raw bank description. */
export function lookupMerchant(keyOrDescription: string): MerchantInfo | undefined {
  if (!keyOrDescription) return undefined;
  if (lookupCache.has(keyOrDescription)) return lookupCache.get(keyOrDescription);
  let found: MerchantInfo | undefined;
  for (const entry of MERCHANTS) {
    if (entry.pattern.test(keyOrDescription)) { found = entry.info; break; }
  }
  if (lookupCache.size >= MERCHANT_LOOKUP_CACHE_LIMIT) lookupCache.clear();
  lookupCache.set(keyOrDescription, found);
  return found;
}
