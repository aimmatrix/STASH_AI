// constants/i18n/statementScanStrings.ts
//
// Copy for the Money Scan result that survives leaving the screen, and its
// honesty lines (2026-10-05), all in components/BankImportScreen.tsx:
//   - the one quiet line on a scan brought back from the device, and the link
//     that starts over ("{date}" is a short date, filled in at runtime);
//   - the line under the Spending Score saying what it was read from
//     ("{n}" transactions, "{from}"/"{to}" short dates);
//   - the line shown when no rows were read and the figures are an estimate;
//   - the "Analysis Failed" advice when the server gave up reading the statement.
//
// English-source-keyed like every other module here (see autoStrings.ts for the
// merge order). Every {placeholder} must survive in every language. Informal
// register throughout (tu, du, tú, je, sen), machine-translated: flag for human
// review.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const STATEMENT_SCAN_UI_STRINGS = [
  'Your last scan, {date}',
  'Scan a new statement',
  'From {n} transactions, {from} – {to}',
  'From {n} transactions',
  'These figures are estimated. A CSV export gives exact numbers.',
  'That statement took too long to read. Try fewer pages or a CSV export.',
] as const;

export const STATEMENT_SCAN_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  ar: {
    'Your last scan, {date}': 'آخر مسح لك، {date}',
    'Scan a new statement': 'امسح كشف حساب جديد',
    'From {n} transactions, {from} – {to}': 'من {n} معاملة، {from} – {to}',
    'From {n} transactions': 'من {n} معاملة',
    'These figures are estimated. A CSV export gives exact numbers.':
      'هذه الأرقام تقديرية. تصدير CSV يعطي أرقامًا دقيقة.',
    'That statement took too long to read. Try fewer pages or a CSV export.':
      'استغرقت قراءة هذا الكشف وقتًا طويلًا. جرّب عددًا أقل من الصفحات أو تصدير CSV.',
  },
  de: {
    'Your last scan, {date}': 'Dein letzter Scan, {date}',
    'Scan a new statement': 'Neuen Kontoauszug scannen',
    'From {n} transactions, {from} – {to}': 'Aus {n} Transaktionen, {from} – {to}',
    'From {n} transactions': 'Aus {n} Transaktionen',
    'These figures are estimated. A CSV export gives exact numbers.':
      'Diese Zahlen sind geschätzt. Ein CSV-Export liefert genaue Zahlen.',
    'That statement took too long to read. Try fewer pages or a CSV export.':
      'Das Lesen dieses Auszugs hat zu lange gedauert. Versuch es mit weniger Seiten oder einem CSV-Export.',
  },
  fr: {
    'Your last scan, {date}': 'Ton dernier scan, {date}',
    'Scan a new statement': 'Scanner un nouveau relevé',
    'From {n} transactions, {from} – {to}': 'À partir de {n} transactions, {from} – {to}',
    'From {n} transactions': 'À partir de {n} transactions',
    'These figures are estimated. A CSV export gives exact numbers.':
      'Ces chiffres sont estimés. Un export CSV donne des chiffres exacts.',
    'That statement took too long to read. Try fewer pages or a CSV export.':
      'Ce relevé a mis trop de temps à être lu. Essaie avec moins de pages ou un export CSV.',
  },
  es: {
    'Your last scan, {date}': 'Tu último escaneo, {date}',
    'Scan a new statement': 'Escanear un extracto nuevo',
    'From {n} transactions, {from} – {to}': 'De {n} movimientos, {from} – {to}',
    'From {n} transactions': 'De {n} movimientos',
    'These figures are estimated. A CSV export gives exact numbers.':
      'Estas cifras son estimadas. Una exportación CSV da cifras exactas.',
    'That statement took too long to read. Try fewer pages or a CSV export.':
      'Ese extracto tardó demasiado en leerse. Prueba con menos páginas o una exportación CSV.',
  },
  it: {
    'Your last scan, {date}': 'La tua ultima scansione, {date}',
    'Scan a new statement': 'Scansiona un nuovo estratto conto',
    'From {n} transactions, {from} – {to}': 'Da {n} movimenti, {from} – {to}',
    'From {n} transactions': 'Da {n} movimenti',
    'These figures are estimated. A CSV export gives exact numbers.':
      'Queste cifre sono stimate. Un export CSV dà cifre esatte.',
    'That statement took too long to read. Try fewer pages or a CSV export.':
      'Questo estratto conto ha richiesto troppo tempo per essere letto. Prova con meno pagine o un export CSV.',
  },
  nl: {
    'Your last scan, {date}': 'Je laatste scan, {date}',
    'Scan a new statement': 'Scan een nieuw afschrift',
    'From {n} transactions, {from} – {to}': 'Uit {n} transacties, {from} – {to}',
    'From {n} transactions': 'Uit {n} transacties',
    'These figures are estimated. A CSV export gives exact numbers.':
      'Deze cijfers zijn geschat. Een CSV-export geeft exacte cijfers.',
    'That statement took too long to read. Try fewer pages or a CSV export.':
      "Dit afschrift lezen duurde te lang. Probeer minder pagina's of een CSV-export.",
  },
  tr: {
    'Your last scan, {date}': 'Son taraman, {date}',
    'Scan a new statement': 'Yeni bir ekstre tara',
    'From {n} transactions, {from} – {to}': '{n} işlemden, {from} – {to}',
    'From {n} transactions': '{n} işlemden',
    'These figures are estimated. A CSV export gives exact numbers.':
      'Bu rakamlar tahminidir. CSV dışa aktarımı kesin rakamlar verir.',
    'That statement took too long to read. Try fewer pages or a CSV export.':
      'Bu ekstrenin okunması çok uzun sürdü. Daha az sayfa veya CSV dışa aktarımı dene.',
  },
};
