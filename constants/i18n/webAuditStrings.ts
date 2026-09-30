// constants/i18n/webAuditStrings.ts
//
// Copy for the website money check -> app handoff (2026-09-30):
//   - components/BankImportScreen.tsx: the quiet "where this came from" line on
//     the results and the row that reopens them.
//   - components/onboarding/plan/PlanOnboardingFlow.tsx: the same line on the
//     statement review the pre-fill opens.
//   - components/onboarding/plan/screens/SavePlanScreen.tsx: the "Have a code?"
//     helper line (replaces the creator-only wording, which lived in
//     creatorPromoStrings.ts and was removed there).
//   - app/web-audit/[code].tsx and the dashboard's not-found alert.
//   - components/BankImportScreen.tsx: the one line shown instead of a website
//     check that is in another currency than the account's. {0} is the check's
//     currency and {1} the account's (both like "£ (GBP)", filled by
//     lib/webAudit.fillWebAuditCurrencyLine); both placeholders must survive in
//     every language.
//
// English-source-keyed like every other module here (see autoStrings.ts for the
// merge order). "stashai.co.uk" is an address and must survive verbatim in every
// language. "Go back" is already a generic source, so it is not redeclared here
// (a feature module may only add its own sources,
// __tests__/i18nFeatureModuleGenericKeys.test.ts). Informal register throughout
// (tu, du, tú, je, sen), machine-translated: flag for human review.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const WEB_AUDIT_UI_STRINGS = [
  'From your money check on stashai.co.uk',
  'From a friend, a creator, or your stashai.co.uk money check.',
  'Opening your money check…',
  "We couldn't find that money check",
  'It may have expired (they last 7 days), or the link was cut short. Run it again at stashai.co.uk.',
  "We couldn't open it just now",
  'Check your connection, then tap the link again.',
  'This money check was in {0}, but your Stash uses {1}. Scan your statement here instead.',
] as const;

export const WEB_AUDIT_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  ar: {
    'From your money check on stashai.co.uk':
      'من فحص أموالك على stashai.co.uk',
    'From a friend, a creator, or your stashai.co.uk money check.':
      'من صديق أو منشئ محتوى أو من فحص أموالك على stashai.co.uk.',
    'Opening your money check…':
      'جارٍ فتح فحص أموالك…',
    "We couldn't find that money check":
      'لم نعثر على فحص الأموال هذا',
    'It may have expired (they last 7 days), or the link was cut short. Run it again at stashai.co.uk.':
      'ربما انتهت صلاحيته (مدته 7 أيام) أو قُطع الرابط. أعد إجراءه على stashai.co.uk.',
    "We couldn't open it just now":
      'تعذّر علينا فتحه الآن',
    'Check your connection, then tap the link again.':
      'تحقق من اتصالك، ثم اضغط على الرابط مرة أخرى.',
    'This money check was in {0}, but your Stash uses {1}. Scan your statement here instead.':
      'كان فحص الأموال هذا بعملة {0}، لكن Stash لديك يستخدم {1}. امسح كشف حسابك هنا بدلًا من ذلك.',
  },
  de: {
    'From your money check on stashai.co.uk':
      'Aus deinem Geld-Check auf stashai.co.uk',
    'From a friend, a creator, or your stashai.co.uk money check.':
      'Von einer Freundin oder einem Freund, einem Creator oder aus deinem Geld-Check auf stashai.co.uk.',
    'Opening your money check…':
      'Dein Geld-Check wird geöffnet…',
    "We couldn't find that money check":
      'Wir haben diesen Geld-Check nicht gefunden',
    'It may have expired (they last 7 days), or the link was cut short. Run it again at stashai.co.uk.':
      'Er ist vielleicht abgelaufen (ein Geld-Check gilt 7 Tage) oder der Link wurde abgeschnitten. Mach ihn auf stashai.co.uk noch einmal.',
    "We couldn't open it just now":
      'Wir konnten ihn gerade nicht öffnen',
    'Check your connection, then tap the link again.':
      'Prüfe deine Verbindung und tippe den Link dann noch einmal an.',
    'This money check was in {0}, but your Stash uses {1}. Scan your statement here instead.':
      'Dieser Geld-Check war in {0}, dein Stash nutzt aber {1}. Scanne stattdessen hier deinen Kontoauszug.',
  },
  fr: {
    'From your money check on stashai.co.uk':
      'Depuis ton bilan financier sur stashai.co.uk',
    'From a friend, a creator, or your stashai.co.uk money check.':
      'D’un ami, d’un créateur, ou de ton bilan financier sur stashai.co.uk.',
    'Opening your money check…':
      'Ouverture de ton bilan financier…',
    "We couldn't find that money check":
      'On n’a pas trouvé ce bilan financier',
    'It may have expired (they last 7 days), or the link was cut short. Run it again at stashai.co.uk.':
      'Il a peut-être expiré (il dure 7 jours), ou le lien a été coupé. Refais-le sur stashai.co.uk.',
    "We couldn't open it just now":
      'On n’a pas pu l’ouvrir à l’instant',
    'Check your connection, then tap the link again.':
      'Vérifie ta connexion, puis touche à nouveau le lien.',
    'This money check was in {0}, but your Stash uses {1}. Scan your statement here instead.':
      'Ce bilan financier était en {0}, mais ton Stash utilise {1}. Scanne plutôt ton relevé ici.',
  },
  es: {
    'From your money check on stashai.co.uk':
      'De tu chequeo de dinero en stashai.co.uk',
    'From a friend, a creator, or your stashai.co.uk money check.':
      'De una amistad, de un creador o de tu chequeo de dinero en stashai.co.uk.',
    'Opening your money check…':
      'Abriendo tu chequeo de dinero…',
    "We couldn't find that money check":
      'No encontramos ese chequeo de dinero',
    'It may have expired (they last 7 days), or the link was cut short. Run it again at stashai.co.uk.':
      'Puede que haya caducado (duran 7 días) o que el enlace esté cortado. Vuelve a hacerlo en stashai.co.uk.',
    "We couldn't open it just now":
      'No pudimos abrirlo ahora mismo',
    'Check your connection, then tap the link again.':
      'Comprueba tu conexión y toca el enlace otra vez.',
    'This money check was in {0}, but your Stash uses {1}. Scan your statement here instead.':
      'Este chequeo de dinero estaba en {0}, pero tu Stash usa {1}. Escanea tu extracto aquí en su lugar.',
  },
  it: {
    'From your money check on stashai.co.uk':
      'Dal tuo controllo dei soldi su stashai.co.uk',
    'From a friend, a creator, or your stashai.co.uk money check.':
      'Da un amico, da un creator o dal tuo controllo dei soldi su stashai.co.uk.',
    'Opening your money check…':
      'Apertura del tuo controllo dei soldi…',
    "We couldn't find that money check":
      'Non abbiamo trovato quel controllo dei soldi',
    'It may have expired (they last 7 days), or the link was cut short. Run it again at stashai.co.uk.':
      'Potrebbe essere scaduto (dura 7 giorni) o il link potrebbe essere stato tagliato. Rifallo su stashai.co.uk.',
    "We couldn't open it just now":
      'Non siamo riusciti ad aprirlo ora',
    'Check your connection, then tap the link again.':
      'Controlla la connessione, poi tocca di nuovo il link.',
    'This money check was in {0}, but your Stash uses {1}. Scan your statement here instead.':
      'Questo controllo dei soldi era in {0}, ma il tuo Stash usa {1}. Scansiona qui il tuo estratto conto.',
  },
  nl: {
    'From your money check on stashai.co.uk':
      'Uit je geldcheck op stashai.co.uk',
    'From a friend, a creator, or your stashai.co.uk money check.':
      'Van een vriend, een creator of je geldcheck op stashai.co.uk.',
    'Opening your money check…':
      'Je geldcheck wordt geopend…',
    "We couldn't find that money check":
      'We konden die geldcheck niet vinden',
    'It may have expired (they last 7 days), or the link was cut short. Run it again at stashai.co.uk.':
      'Hij is misschien verlopen (een geldcheck geldt 7 dagen) of de link is afgekapt. Doe hem opnieuw op stashai.co.uk.',
    "We couldn't open it just now":
      'We konden hem nu niet openen',
    'Check your connection, then tap the link again.':
      'Controleer je verbinding en tik de link daarna opnieuw aan.',
    'This money check was in {0}, but your Stash uses {1}. Scan your statement here instead.':
      'Deze geldcheck was in {0}, maar je Stash gebruikt {1}. Scan hier in plaats daarvan je afschrift.',
  },
  tr: {
    'From your money check on stashai.co.uk':
      'stashai.co.uk üzerindeki para kontrolünden',
    'From a friend, a creator, or your stashai.co.uk money check.':
      'Bir arkadaştan, bir içerik üreticisinden ya da stashai.co.uk üzerindeki para kontrolünden.',
    'Opening your money check…':
      'Para kontrolün açılıyor…',
    "We couldn't find that money check":
      'Bu para kontrolünü bulamadık',
    'It may have expired (they last 7 days), or the link was cut short. Run it again at stashai.co.uk.':
      'Süresi dolmuş olabilir (7 gün geçerli) ya da bağlantı yarım kalmış olabilir. stashai.co.uk üzerinden yeniden yap.',
    "We couldn't open it just now":
      'Şu an açamadık',
    'Check your connection, then tap the link again.':
      'Bağlantını kontrol et, sonra bağlantıya yeniden dokun.',
    'This money check was in {0}, but your Stash uses {1}. Scan your statement here instead.':
      "Bu para kontrolü {0} cinsindendi ama Stash'in {1} kullanıyor. Bunun yerine ekstreni buradan tara.",
  },
};
