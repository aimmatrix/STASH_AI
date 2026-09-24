// constants/i18n/splitBillStrings.ts
//
// Split Bills hub copy (app/split-bill/index.tsx + components/SplitBillCard.tsx),
// English-source-keyed like bulkStrings/supplementalStrings/summerStrings/
// checkinStrings/familyStrings/statementStrings. Merged last in autoStrings.ts.
// Added 2026-08-23 with the hub redesign.
//
// Also carries the three participant statuses the bills list renders inline
// ('pending' / 'accepted' / 'declined' — 'paid' was already covered). They are
// raw DB enum values, lower-cased on purpose: they appear mid-sentence, after
// a middot, in "You owe {amount} · {status}".
//
// Also the create screen's participants hint when you owe someone
// (app/split-bill/create.tsx), with and without the payee's name. The locked
// row renders translateUiString('You'), so each language quotes its own "You".
//
// 'PRO' is the Pro tier's name, not a word — it stays 'PRO' in every language.
// Listed explicitly so the auto-translator can never pick up a stray match.

import type { LanguageCode } from './languages';

export const SPLIT_BILL_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  ar: {
    "Who owes you": "من يدين لك",
    "Bills you're splitting": "الفواتير التي تقسّمها",
    "Nothing split yet": "لا توجد فواتير مقسّمة بعد",
    "Split a dinner, the rent, or a trip across friends. Everyone sees their share and marks it paid.":
      "قسّم عشاءً أو الإيجار أو رحلة بين أصدقائك. يرى كل شخص حصته ويحددها كمدفوعة.",
    "Split manually": "التقسيم يدويًا",
    "Type a total, pick who's in": "أدخل الإجمالي واختر المشاركين",
    "Snap it, we read the items": "التقط صورة وسنقرأ الأصناف",
    "One friend, one amount — no bill needed": "صديق واحد ومبلغ واحد — دون الحاجة إلى فاتورة",
    "{paid} of {total} paid": "{paid} من {total} مدفوع",
    "You owe {amount} · {status}": "أنت مدين بمبلغ {amount} · {status}",
    "pending": "قيد الانتظار",
    "accepted": "مقبول",
    "declined": "مرفوض",
    "PRO": "PRO",
    // Screen-reader labels.
    "Scan a receipt to split it": "امسح إيصالًا لتقسيمه",
    "Scan a receipt to split it (Stash Pro)": "امسح إيصالًا لتقسيمه (Stash Pro)",
    "Split a bill manually": "قسّم فاتورة يدويًا",
    "See every friend's balance": "عرض رصيد كل صديق",
    "Log an IOU — one friend, one amount": "سجّل دَينًا — صديق واحد ومبلغ واحد",
    // Dashboard card screen-reader labels.
    "Split bills: you owe {owe}, others owe you {owed}. Tap to open split bills":
      "تقسيم الفواتير: أنت مدين بمبلغ {owe}، والآخرون مدينون لك بمبلغ {owed}. اضغط لفتح تقسيم الفواتير",
    "Split bills loading exchange rates. Tap to view":
      "تقسيم الفواتير: جارٍ تحميل أسعار الصرف. اضغط للعرض",
    "Split bills: {n} active bills in mixed currencies — tap for details":
      "تقسيم الفواتير: {n} فاتورة نشطة بعملات مختلفة — اضغط للتفاصيل",
    "Split bills: nothing being split yet. Tap to start one":
      "تقسيم الفواتير: لا توجد فواتير مقسّمة بعد. اضغط لبدء واحدة",
    // Participants hint when you owe someone (app/split-bill/create.tsx).
    "Your row is locked as \"You\" — add other friends who also owe {name}.":
      "صفّك مثبَّت باسم \"أنت\" — أضف أصدقاء آخرين يدينون أيضًا لـ {name}.",
    "Your row is locked as \"You\" — add other friends who also owe this person.":
      "صفّك مثبَّت باسم \"أنت\" — أضف أصدقاء آخرين يدينون أيضًا لهذا الشخص.",
  },
  de: {
    "Who owes you": "Wer dir schuldet",
    "Bills you're splitting": "Rechnungen, die du teilst",
    "Nothing split yet": "Noch nichts geteilt",
    "Split a dinner, the rent, or a trip across friends. Everyone sees their share and marks it paid.":
      "Teile ein Abendessen, die Miete oder eine Reise unter Freunden. Jeder sieht seinen Anteil und hakt ihn als bezahlt ab.",
    "Split manually": "Manuell teilen",
    "Type a total, pick who's in": "Summe eingeben, Beteiligte auswählen",
    "Snap it, we read the items": "Abfotografieren – wir lesen die Posten",
    "One friend, one amount — no bill needed": "Ein Freund, ein Betrag – ohne Rechnung",
    "{paid} of {total} paid": "{paid} von {total} bezahlt",
    "You owe {amount} · {status}": "Du schuldest {amount} · {status}",
    "pending": "ausstehend",
    "accepted": "angenommen",
    "declined": "abgelehnt",
    "PRO": "PRO",
    "Scan a receipt to split it": "Beleg scannen und teilen",
    "Scan a receipt to split it (Stash Pro)": "Beleg scannen und teilen (Stash Pro)",
    "Split a bill manually": "Rechnung manuell teilen",
    "See every friend's balance": "Saldo aller Freunde ansehen",
    "Log an IOU — one friend, one amount": "Schuld erfassen – ein Freund, ein Betrag",
    // Dashboard card screen-reader labels.
    "Split bills: you owe {owe}, others owe you {owed}. Tap to open split bills":
      "Rechnungen teilen: Du schuldest {owe}, andere schulden dir {owed}. Tippen, um Rechnungen teilen zu öffnen",
    "Split bills loading exchange rates. Tap to view":
      "Rechnungen teilen: Wechselkurse werden geladen. Zum Ansehen tippen",
    "Split bills: {n} active bills in mixed currencies — tap for details":
      "Rechnungen teilen: {n} offene Rechnungen in verschiedenen Währungen – für Details tippen",
    "Split bills: nothing being split yet. Tap to start one":
      "Rechnungen teilen: Noch nichts geteilt. Tippen, um zu beginnen",
    // Participants hint when you owe someone (app/split-bill/create.tsx).
    "Your row is locked as \"You\" — add other friends who also owe {name}.":
      "Deine Zeile ist als „Du“ gesperrt — füge weitere Freunde hinzu, die {name} ebenfalls etwas schulden.",
    "Your row is locked as \"You\" — add other friends who also owe this person.":
      "Deine Zeile ist als „Du“ gesperrt — füge weitere Freunde hinzu, die dieser Person ebenfalls etwas schulden.",
  },
  fr: {
    "Who owes you": "Qui te doit",
    "Bills you're splitting": "Factures que tu partages",
    "Nothing split yet": "Rien de partagé pour l'instant",
    "Split a dinner, the rent, or a trip across friends. Everyone sees their share and marks it paid.":
      "Partage un dîner, le loyer ou un voyage entre amis. Chacun voit sa part et la marque comme payée.",
    "Split manually": "Partager manuellement",
    "Type a total, pick who's in": "Saisis un total, choisis les participants",
    "Snap it, we read the items": "Prends une photo, on lit les articles",
    "One friend, one amount — no bill needed": "Un ami, un montant — sans facture",
    "{paid} of {total} paid": "{paid} sur {total} payé",
    "You owe {amount} · {status}": "Tu dois {amount} · {status}",
    "pending": "en attente",
    "accepted": "accepté",
    "declined": "refusé",
    "Scan a receipt to split it": "Scanner un reçu pour le partager",
    "Scan a receipt to split it (Stash Pro)": "Scanner un reçu pour le partager (Stash Pro)",
    "Split a bill manually": "Partager une facture manuellement",
    "See every friend's balance": "Voir le solde de chaque ami",
    "Log an IOU — one friend, one amount": "Enregistrer une dette — un ami, un montant",
    // Dashboard card screen-reader labels.
    "Split bills: you owe {owe}, others owe you {owed}. Tap to open split bills":
      "Partage de factures : tu dois {owe}, on te doit {owed}. Touche pour ouvrir le partage de factures",
    "Split bills loading exchange rates. Tap to view":
      "Partage de factures : chargement des taux de change. Touche pour voir",
    "Split bills: {n} active bills in mixed currencies — tap for details":
      "Partage de factures : {n} factures en cours dans plusieurs devises — touche pour les détails",
    "Split bills: nothing being split yet. Tap to start one":
      "Partage de factures : rien de partagé pour l'instant. Touche pour commencer",
    // Participants hint when you owe someone (app/split-bill/create.tsx).
    "Your row is locked as \"You\" — add other friends who also owe {name}.":
      "Ta ligne est verrouillée sur « Toi » — ajoute les autres amis qui doivent aussi de l'argent à {name}.",
    "Your row is locked as \"You\" — add other friends who also owe this person.":
      "Ta ligne est verrouillée sur « Toi » — ajoute les autres amis qui doivent aussi de l'argent à cette personne.",
  },
  es: {
    "Who owes you": "Quién te debe",
    "Bills you're splitting": "Cuentas que estás dividiendo",
    "Nothing split yet": "Aún no has dividido nada",
    "Split a dinner, the rent, or a trip across friends. Everyone sees their share and marks it paid.":
      "Divide una cena, el alquiler o un viaje entre amigos. Cada uno ve su parte y la marca como pagada.",
    "Split manually": "Dividir manualmente",
    "Type a total, pick who's in": "Escribe un total y elige a los participantes",
    "Snap it, we read the items": "Haz una foto y leemos los artículos",
    "One friend, one amount — no bill needed": "Un amigo, un importe — sin cuenta",
    "{paid} of {total} paid": "{paid} de {total} pagado",
    "You owe {amount} · {status}": "Debes {amount} · {status}",
    "pending": "pendiente",
    "accepted": "aceptado",
    "declined": "rechazado",
    "Scan a receipt to split it": "Escanear un recibo para dividirlo",
    "Scan a receipt to split it (Stash Pro)": "Escanear un recibo para dividirlo (Stash Pro)",
    "Split a bill manually": "Dividir una cuenta manualmente",
    "See every friend's balance": "Ver el saldo de cada amigo",
    "Log an IOU — one friend, one amount": "Registrar una deuda — un amigo, un importe",
    // Dashboard card screen-reader labels.
    "Split bills: you owe {owe}, others owe you {owed}. Tap to open split bills":
      "Dividir facturas: debes {owe}, te deben {owed}. Toca para abrir dividir facturas",
    "Split bills loading exchange rates. Tap to view":
      "Dividir facturas: cargando tipos de cambio. Toca para ver",
    "Split bills: {n} active bills in mixed currencies — tap for details":
      "Dividir facturas: {n} cuentas activas en varias monedas — toca para ver los detalles",
    "Split bills: nothing being split yet. Tap to start one":
      "Dividir facturas: aún no has dividido nada. Toca para empezar",
    // Participants hint when you owe someone (app/split-bill/create.tsx).
    "Your row is locked as \"You\" — add other friends who also owe {name}.":
      "Tu fila está bloqueada como «Tú» — añade a otros amigos que también le deben a {name}.",
    "Your row is locked as \"You\" — add other friends who also owe this person.":
      "Tu fila está bloqueada como «Tú» — añade a otros amigos que también le deben a esta persona.",
  },
  it: {
    "Who owes you": "Chi ti deve",
    "Bills you're splitting": "Conti che stai dividendo",
    "Nothing split yet": "Non hai ancora diviso nulla",
    "Split a dinner, the rent, or a trip across friends. Everyone sees their share and marks it paid.":
      "Dividi una cena, l'affitto o un viaggio tra amici. Ognuno vede la propria quota e la segna come pagata.",
    "Split manually": "Dividi manualmente",
    "Type a total, pick who's in": "Inserisci un totale e scegli chi partecipa",
    "Snap it, we read the items": "Scatta una foto, leggiamo noi le voci",
    "One friend, one amount — no bill needed": "Un amico, un importo — senza conto",
    "{paid} of {total} paid": "{paid} su {total} pagato",
    "You owe {amount} · {status}": "Devi {amount} · {status}",
    "pending": "in attesa",
    "accepted": "accettato",
    "declined": "rifiutato",
    "PRO": "PRO",
    "Scan a receipt to split it": "Scansiona uno scontrino per dividerlo",
    "Scan a receipt to split it (Stash Pro)": "Scansiona uno scontrino per dividerlo (Stash Pro)",
    "Split a bill manually": "Dividi un conto manualmente",
    "See every friend's balance": "Vedi il saldo di ogni amico",
    "Log an IOU — one friend, one amount": "Registra un debito — un amico, un importo",
    // Dashboard card screen-reader labels.
    "Split bills: you owe {owe}, others owe you {owed}. Tap to open split bills":
      "Dividi conti: devi {owe}, ti devono {owed}. Tocca per aprire Dividi conti",
    "Split bills loading exchange rates. Tap to view":
      "Dividi conti: caricamento dei tassi di cambio. Tocca per vedere",
    "Split bills: {n} active bills in mixed currencies — tap for details":
      "Dividi conti: {n} conti attivi in valute diverse — tocca per i dettagli",
    "Split bills: nothing being split yet. Tap to start one":
      "Dividi conti: non hai ancora diviso nulla. Tocca per iniziare",
    // Participants hint when you owe someone (app/split-bill/create.tsx).
    "Your row is locked as \"You\" — add other friends who also owe {name}.":
      "La tua riga è bloccata come \"Tu\" — aggiungi gli altri amici che devono qualcosa anche a {name}.",
    "Your row is locked as \"You\" — add other friends who also owe this person.":
      "La tua riga è bloccata come \"Tu\" — aggiungi gli altri amici che devono qualcosa anche a questa persona.",
  },
  nl: {
    "Who owes you": "Wie jou nog moet betalen",
    "Bills you're splitting": "Rekeningen die je deelt",
    "Nothing split yet": "Nog niets gedeeld",
    "Split a dinner, the rent, or a trip across friends. Everyone sees their share and marks it paid.":
      "Deel een etentje, de huur of een reis met vrienden. Iedereen ziet zijn deel en vinkt het af als betaald.",
    "Split manually": "Handmatig delen",
    "Type a total, pick who's in": "Voer een totaal in en kies wie meedoet",
    "Snap it, we read the items": "Maak een foto, wij lezen de posten",
    "One friend, one amount — no bill needed": "Eén vriend, één bedrag — zonder rekening",
    "{paid} of {total} paid": "{paid} van {total} betaald",
    "You owe {amount} · {status}": "Je moet {amount} betalen · {status}",
    "pending": "in afwachting",
    "accepted": "geaccepteerd",
    "declined": "geweigerd",
    "Scan a receipt to split it": "Scan een bon om te delen",
    "Scan a receipt to split it (Stash Pro)": "Scan een bon om te delen (Stash Pro)",
    "Split a bill manually": "Een rekening handmatig delen",
    "See every friend's balance": "Het saldo van elke vriend bekijken",
    "Log an IOU — one friend, one amount": "Een schuld vastleggen — één vriend, één bedrag",
    // Dashboard card screen-reader labels.
    "Split bills: you owe {owe}, others owe you {owed}. Tap to open split bills":
      "Rekeningen delen: je moet {owe} betalen, anderen moeten jou {owed} betalen. Tik om Rekeningen delen te openen",
    "Split bills loading exchange rates. Tap to view":
      "Rekeningen delen: wisselkoersen worden geladen. Tik om te bekijken",
    "Split bills: {n} active bills in mixed currencies — tap for details":
      "Rekeningen delen: {n} lopende rekeningen in verschillende valuta's — tik voor details",
    "Split bills: nothing being split yet. Tap to start one":
      "Rekeningen delen: nog niets gedeeld. Tik om te beginnen",
    // Participants hint when you owe someone (app/split-bill/create.tsx).
    "Your row is locked as \"You\" — add other friends who also owe {name}.":
      "Je rij staat vast als \"Jij\" — voeg andere vrienden toe die {name} ook geld verschuldigd zijn.",
    "Your row is locked as \"You\" — add other friends who also owe this person.":
      "Je rij staat vast als \"Jij\" — voeg andere vrienden toe die deze persoon ook geld verschuldigd zijn.",
  },
  tr: {
    "Who owes you": "Sana borcu olanlar",
    "Bills you're splitting": "Paylaştığın hesaplar",
    "Nothing split yet": "Henüz paylaşılan bir şey yok",
    "Split a dinner, the rent, or a trip across friends. Everyone sees their share and marks it paid.":
      "Bir yemeği, kirayı ya da bir geziyi arkadaşlarınla paylaş. Herkes kendi payını görür ve ödendi olarak işaretler.",
    "Split manually": "Elle paylaştır",
    "Type a total, pick who's in": "Bir toplam gir, kimlerin katıldığını seç",
    "Snap it, we read the items": "Fotoğrafını çek, kalemleri biz okuyalım",
    "One friend, one amount — no bill needed": "Tek arkadaş, tek tutar — hesaba gerek yok",
    "{paid} of {total} paid": "{total} kişiden {paid} kişi ödedi",
    "You owe {amount} · {status}": "{amount} borcun var · {status}",
    "pending": "beklemede",
    "accepted": "kabul edildi",
    "declined": "reddedildi",
    "Scan a receipt to split it": "Paylaşmak için fiş tara",
    "Scan a receipt to split it (Stash Pro)": "Paylaşmak için fiş tara (Stash Pro)",
    "Split a bill manually": "Bir hesabı elle paylaştır",
    "See every friend's balance": "Her arkadaşın bakiyesini gör",
    "Log an IOU — one friend, one amount": "Borç kaydet — tek arkadaş, tek tutar",
    // Dashboard card screen-reader labels.
    "Split bills: you owe {owe}, others owe you {owed}. Tap to open split bills":
      "Hesap paylaşımı: {owe} borcun var, sana {owed} borçlular. Hesap paylaşımını açmak için dokun",
    "Split bills loading exchange rates. Tap to view":
      "Hesap paylaşımı: döviz kurları yükleniyor. Görmek için dokun",
    "Split bills: {n} active bills in mixed currencies — tap for details":
      "Hesap paylaşımı: farklı para birimlerinde {n} aktif hesap — ayrıntılar için dokun",
    "Split bills: nothing being split yet. Tap to start one":
      "Hesap paylaşımı: henüz paylaşılan bir şey yok. Başlamak için dokun",
    // Participants hint when you owe someone (app/split-bill/create.tsx).
    "Your row is locked as \"You\" — add other friends who also owe {name}.":
      "Satırın \"Sen\" olarak kilitli — {name} kişisine borcu olan diğer arkadaşları da ekle.",
    "Your row is locked as \"You\" — add other friends who also owe this person.":
      "Satırın \"Sen\" olarak kilitli — bu kişiye borcu olan diğer arkadaşları da ekle.",
  },
};
