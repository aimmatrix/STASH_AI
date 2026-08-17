// constants/i18n/familyStrings.ts
//
// Copy for the merged Family dashboard card (components/FamilyHubCard.tsx) and
// the pinned-widget group in the Customize dashboard screen. English-source-keyed
// like checkinStrings/summerStrings; merged last in autoStrings.ts.
//
// Only strings that did NOT already exist in the catalog live here — "Family",
// "Family chores", "Family monitoring", "Monitoring", "1 family member linked",
// "This week: ", "Summary unavailable", "Family — get paid for chores" and
// "Invite a parent or a kid to get started" are already translated in
// supplementalStrings/bulkStrings and are deliberately not repeated.
//
// The "{count}" entries are templated keys, filled with .replace() at the call
// site — a `${n} family members linked` literal can never match a catalog key,
// and translating "family members linked" as a bare fragment breaks word order.

import type { LanguageCode } from './languages';

export const FAMILY_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  ar: {
    "Chores & money": "المهام والمال",
    "{count} family members linked": "{count} من أفراد العائلة مرتبطون",
    "{count} waiting": "{count} في الانتظار",
    "See spending summaries and set limits": "اطّلع على ملخصات الإنفاق وحدّد الحدود",
    "Hide Family?": "إخفاء العائلة؟",
    "You can bring it back anytime from Customize dashboard.": "يمكنك إعادته في أي وقت من تخصيص لوحة المعلومات.",
    "Hide Family section": "إخفاء قسم العائلة",
    "Fixed on the dashboard": "ثابت في لوحة المعلومات",
    "These sit in their own spot and never move. Hide what you don’t use.": "هذه العناصر لها مكان ثابت ولا تتحرك. أخفِ ما لا تستخدمه.",
    "Chores, money requests, and spending monitoring for linked family members.": "المهام وطلبات المال ومتابعة الإنفاق لأفراد العائلة المرتبطين.",
  },
  de: {
    "Chores & money": "Aufgaben & Geld",
    "{count} family members linked": "{count} Familienmitglieder verknüpft",
    "{count} waiting": "{count} offen",
    "See spending summaries and set limits": "Ausgabenübersichten sehen und Limits setzen",
    "Hide Family?": "Familie ausblenden?",
    "You can bring it back anytime from Customize dashboard.": "Du kannst sie jederzeit über „Dashboard anpassen“ zurückholen.",
    "Hide Family section": "Familienbereich ausblenden",
    "Fixed on the dashboard": "Fest im Dashboard",
    "These sit in their own spot and never move. Hide what you don’t use.": "Diese haben einen festen Platz und wandern nie. Blende aus, was du nicht nutzt.",
    "Chores, money requests, and spending monitoring for linked family members.": "Aufgaben, Geldanfragen und Ausgaben-Monitoring für verknüpfte Familienmitglieder.",
  },
  fr: {
    "Chores & money": "Tâches et argent",
    "{count} family members linked": "{count} membres de la famille liés",
    "{count} waiting": "{count} en attente",
    "See spending summaries and set limits": "Voir les résumés de dépenses et définir des limites",
    "Hide Family?": "Masquer Famille ?",
    "You can bring it back anytime from Customize dashboard.": "Vous pouvez la réafficher à tout moment depuis Personnaliser le tableau de bord.",
    "Hide Family section": "Masquer la section Famille",
    "Fixed on the dashboard": "Fixe sur le tableau de bord",
    "These sit in their own spot and never move. Hide what you don’t use.": "Ces éléments ont une place fixe et ne bougent jamais. Masquez ce que vous n'utilisez pas.",
    "Chores, money requests, and spending monitoring for linked family members.": "Tâches, demandes d'argent et suivi des dépenses des membres de la famille liés.",
  },
  es: {
    "Chores & money": "Tareas y dinero",
    "{count} family members linked": "{count} familiares vinculados",
    "{count} waiting": "{count} pendientes",
    "See spending summaries and set limits": "Ver resúmenes de gastos y fijar límites",
    "Hide Family?": "¿Ocultar Familia?",
    "You can bring it back anytime from Customize dashboard.": "Puedes volver a mostrarla cuando quieras desde Personalizar panel.",
    "Hide Family section": "Ocultar la sección Familia",
    "Fixed on the dashboard": "Fijo en el panel",
    "These sit in their own spot and never move. Hide what you don’t use.": "Estos tienen un sitio fijo y nunca se mueven. Oculta lo que no uses.",
    "Chores, money requests, and spending monitoring for linked family members.": "Tareas, solicitudes de dinero y seguimiento de gastos de los familiares vinculados.",
  },
  it: {
    "Chores & money": "Faccende e soldi",
    "{count} family members linked": "{count} familiari collegati",
    "{count} waiting": "{count} in attesa",
    "See spending summaries and set limits": "Vedi i riepiloghi di spesa e imposta limiti",
    "Hide Family?": "Nascondere Famiglia?",
    "You can bring it back anytime from Customize dashboard.": "Puoi riportarla quando vuoi da Personalizza dashboard.",
    "Hide Family section": "Nascondi la sezione Famiglia",
    "Fixed on the dashboard": "Fisso nella dashboard",
    "These sit in their own spot and never move. Hide what you don’t use.": "Questi hanno un posto fisso e non si spostano mai. Nascondi ciò che non usi.",
    "Chores, money requests, and spending monitoring for linked family members.": "Faccende, richieste di denaro e monitoraggio delle spese dei familiari collegati.",
  },
  nl: {
    "Chores & money": "Klusjes & geld",
    "{count} family members linked": "{count} gezinsleden gekoppeld",
    "{count} waiting": "{count} wachtend",
    "See spending summaries and set limits": "Bekijk uitgavenoverzichten en stel limieten in",
    "Hide Family?": "Gezin verbergen?",
    "You can bring it back anytime from Customize dashboard.": "Je kunt het altijd terugzetten via Dashboard aanpassen.",
    "Hide Family section": "Gezinssectie verbergen",
    "Fixed on the dashboard": "Vast op het dashboard",
    "These sit in their own spot and never move. Hide what you don’t use.": "Deze hebben een vaste plek en verschuiven nooit. Verberg wat je niet gebruikt.",
    "Chores, money requests, and spending monitoring for linked family members.": "Klusjes, geldverzoeken en uitgavenmonitoring voor gekoppelde gezinsleden.",
  },
  tr: {
    "Chores & money": "Görevler ve para",
    "{count} family members linked": "{count} aile üyesi bağlı",
    "{count} waiting": "{count} bekliyor",
    "See spending summaries and set limits": "Harcama özetlerini gör ve limit belirle",
    "Hide Family?": "Aile gizlensin mi?",
    "You can bring it back anytime from Customize dashboard.": "İstediğin zaman Panoyu özelleştir bölümünden geri getirebilirsin.",
    "Hide Family section": "Aile bölümünü gizle",
    "Fixed on the dashboard": "Panoda sabit",
    "These sit in their own spot and never move. Hide what you don’t use.": "Bunlar sabit bir yerde durur, asla taşınmaz. Kullanmadıklarını gizle.",
    "Chores, money requests, and spending monitoring for linked family members.": "Bağlı aile üyeleri için görevler, para istekleri ve harcama takibi.",
  },
};
