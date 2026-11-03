// supabase/functions/_shared/stashBotCare.ts
//
// Which Stash Bot care push (if any) one bot is due right now, and its words. Pure: no Deno, no
// network, so jest tests it directly (__tests__/stashBotCarePush.test.ts). The edge function
// supabase/functions/stash-bot-care-push reads public.stash_bot_care_cohort() and sends.
//
// Owner rules 3 Nov 2026 (docs/design/stash-bot-experience-plan-2026-11-03.md §10, §11, §18):
//   - battery low on idle days 3, 5 and 6 → opens logging (logging is what charges it);
//   - day 7 with a spare waiting: "ran out of battery" when the 48 hours open, and a last call on
//     the final evening → opens the bot, where "Use spare battery" is;
//   - switched off after Pro ends: day 1 (with the shut-down date) and 2 days before it → opens Today.
// One evening slot (18:00 local), at most one bot push a day, each push once (lifecycle_messages
// key), never a money amount on the lock screen. Plain deadlines, no guilt.

export const CARE_SEND_HOUR = 18;

export type CareState = 'alive' | 'dying' | 'off';
export type CareKind = 'low3' | 'low5' | 'low6' | 'low6_final' | 'dying' | 'dying_last' | 'off_start' | 'off_ending';
export type CareTarget = 'log' | 'stash' | 'dashboard';

/** One row of public.stash_bot_care_cohort(). Dates are 'YYYY-MM-DD', times ISO strings. */
export interface CareRow {
    user_id: string;
    bot_name: string | null;
    language: string | null;
    tz: string | null;
    local_hour: number;
    local_today: string;
    state: CareState;
    days_idle: number | null;
    ref_date: string | null;
    rescue_until: string | null;
    off_dies_at: string | null;
    spare_waiting: boolean;
    pushed_today: boolean;
}

export interface CareTouch {
    kind: CareKind;
    /** lifecycle_messages.touch_key: one send per kind per episode (the episode's day). */
    key: string;
    target: CareTarget;
}

const OFF_ENDING_DAY = 12; // 14 days off: the reminder goes out with 2 days left

export function dueCareTouch(row: CareRow, now: Date = new Date()): CareTouch | null {
    if (row.local_hour !== CARE_SEND_HOUR || row.pushed_today || !row.ref_date) return null;
    const touch = (kind: CareKind, target: CareTarget): CareTouch => ({ kind, key: `stash_bot:${kind}:${row.ref_date}`, target });
    if (row.state === 'alive') {
        if (row.days_idle === 3) return touch('low3', 'log');
        if (row.days_idle === 5) return touch('low5', 'log');
        if (row.days_idle === 6) return touch(row.spare_waiting ? 'low6' : 'low6_final', 'log');
        return null;
    }
    if (row.state === 'dying') {
        if (!row.rescue_until) return null;
        const hoursLeft = (Date.parse(row.rescue_until) - now.getTime()) / 3600000;
        if (!(hoursLeft > 0)) return null;
        return touch(hoursLeft > 24 ? 'dying' : 'dying_last', 'stash');
    }
    if (row.state === 'off') {
        if (!row.off_dies_at || Date.parse(row.off_dies_at) <= now.getTime()) return null;
        if (row.days_idle === 1) return touch('off_start', 'dashboard');
        if (row.days_idle === OFF_ENDING_DAY) return touch('off_ending', 'dashboard');
    }
    return null;
}

type Copy = { title: string; body: string };
type Catalog = Record<CareKind, Copy>;

// {name} = the bot's name; {date} = the shut-down day ("17 Nov"); {time} = when the 48 hours end.
// "Stash Bot" is a name and never translated. Informal register everywhere; Arabic singular.
export const CARE_COPY: Record<string, Catalog> = {
    en: {
        low3: { title: '{name} is getting low', body: '3 days without a log. Log today’s spending to charge it.' },
        low5: { title: '{name} is glitching', body: '5 days without a log. Log today to charge it up.' },
        low6: { title: 'Last day for {name}', body: 'Log today, or {name} runs out of battery tomorrow.' },
        low6_final: { title: 'Last day for {name}', body: 'Log today, or {name} shuts down for good tomorrow.' },
        dying: { title: '{name} ran out of battery', body: 'Use a spare by {time}, or it shuts down for good.' },
        dying_last: { title: 'Last chance for {name}', body: 'Your spare battery is waiting. Use it by {time}.' },
        off_start: { title: '{name} is switched off', body: 'Your Pro ended. {name} shuts down for good on {date} unless Pro switches it back on.' },
        off_ending: { title: '2 days left for {name}', body: '{name} shuts down for good on {date}. Pro switches it back on.' },
    },
    ar: {
        low3: { title: 'بطارية {name} تنخفض', body: '3 أيام بلا تسجيل. سجّل مصاريف اليوم لتشحنه.' },
        low5: { title: '{name} يتعطّل', body: '5 أيام بلا تسجيل. سجّل اليوم لتشحنه.' },
        low6: { title: 'آخر يوم لـ{name}', body: 'سجّل اليوم، وإلا ستنفد بطارية {name} غدًا.' },
        low6_final: { title: 'آخر يوم لـ{name}', body: 'سجّل اليوم، وإلا سيتوقف {name} نهائيًا غدًا.' },
        dying: { title: 'نفدت بطارية {name}', body: 'استخدم بطارية احتياطية قبل {time}، وإلا سيتوقف نهائيًا.' },
        dying_last: { title: 'الفرصة الأخيرة لـ{name}', body: 'بطاريتك الاحتياطية بانتظارك. استخدمها قبل {time}.' },
        off_start: { title: '{name} مُطفأ', body: 'انتهى Pro. سيتوقف {name} نهائيًا في {date} ما لم يُعِد Pro تشغيله.' },
        off_ending: { title: 'بقي يومان لـ{name}', body: 'سيتوقف {name} نهائيًا في {date}. Pro يعيد تشغيله.' },
    },
    de: {
        low3: { title: 'Der Akku von {name} wird schwach', body: '3 Tage ohne Eintrag. Trag deine heutigen Ausgaben ein, um ihn aufzuladen.' },
        low5: { title: '{name} spielt verrückt', body: '5 Tage ohne Eintrag. Trag heute etwas ein, um ihn aufzuladen.' },
        low6: { title: 'Letzter Tag für {name}', body: 'Trag heute etwas ein, sonst ist der Akku von {name} morgen leer.' },
        low6_final: { title: 'Letzter Tag für {name}', body: 'Trag heute etwas ein, sonst schaltet sich {name} morgen für immer ab.' },
        dying: { title: 'Der Akku von {name} ist leer', body: 'Setz bis {time} einen Ersatzakku ein, sonst schaltet es sich für immer ab.' },
        dying_last: { title: 'Letzte Chance für {name}', body: 'Dein Ersatzakku wartet. Setz ihn bis {time} ein.' },
        off_start: { title: '{name} ist ausgeschaltet', body: 'Dein Pro ist abgelaufen. {name} schaltet sich am {date} für immer ab, außer Pro schaltet es wieder an.' },
        off_ending: { title: 'Noch 2 Tage für {name}', body: '{name} schaltet sich am {date} für immer ab. Mit Pro geht es wieder an.' },
    },
    fr: {
        low3: { title: '{name} faiblit', body: '3 jours sans rien noter. Note tes dépenses du jour pour le recharger.' },
        low5: { title: '{name} bugue', body: '5 jours sans rien noter. Note quelque chose aujourd’hui pour le recharger.' },
        low6: { title: 'Dernier jour pour {name}', body: 'Note tes dépenses aujourd’hui, sinon la batterie de {name} sera à plat demain.' },
        low6_final: { title: 'Dernier jour pour {name}', body: 'Note tes dépenses aujourd’hui, sinon {name} s’éteint pour de bon demain.' },
        dying: { title: 'La batterie de {name} est à plat', body: 'Utilise une batterie de secours avant {time}, sinon il s’éteint pour de bon.' },
        dying_last: { title: 'Dernière chance pour {name}', body: 'Ta batterie de secours t’attend. Utilise-la avant {time}.' },
        off_start: { title: '{name} est éteint', body: 'Ton Pro est terminé. {name} s’éteint pour de bon le {date}, sauf si Pro le rallume.' },
        off_ending: { title: 'Plus que 2 jours pour {name}', body: '{name} s’éteint pour de bon le {date}. Pro le rallume.' },
    },
    es: {
        low3: { title: '{name} se está quedando sin batería', body: '3 días sin registrar. Registra los gastos de hoy para cargarlo.' },
        low5: { title: '{name} está fallando', body: '5 días sin registrar. Registra hoy para cargarlo.' },
        low6: { title: 'Último día para {name}', body: 'Registra hoy o {name} se quedará sin batería mañana.' },
        low6_final: { title: 'Último día para {name}', body: 'Registra hoy o {name} se apagará para siempre mañana.' },
        dying: { title: '{name} se quedó sin batería', body: 'Usa una batería de repuesto antes de {time} o se apagará para siempre.' },
        dying_last: { title: 'Última oportunidad para {name}', body: 'Tu batería de repuesto te espera. Úsala antes de {time}.' },
        off_start: { title: '{name} está apagado', body: 'Tu Pro terminó. {name} se apaga para siempre el {date}, a menos que Pro lo vuelva a encender.' },
        off_ending: { title: 'Quedan 2 días para {name}', body: '{name} se apaga para siempre el {date}. Pro lo vuelve a encender.' },
    },
    it: {
        low3: { title: '{name} si sta scaricando', body: '3 giorni senza registrare. Registra le spese di oggi per ricaricarlo.' },
        low5: { title: '{name} va in tilt', body: '5 giorni senza registrare. Registra oggi per ricaricarlo.' },
        low6: { title: 'Ultimo giorno per {name}', body: 'Registra oggi, o domani {name} resta senza batteria.' },
        low6_final: { title: 'Ultimo giorno per {name}', body: 'Registra oggi, o domani {name} si spegne per sempre.' },
        dying: { title: '{name} ha la batteria scarica', body: 'Usa una batteria di scorta entro {time}, o si spegne per sempre.' },
        dying_last: { title: 'Ultima occasione per {name}', body: 'La tua batteria di scorta ti aspetta. Usala entro {time}.' },
        off_start: { title: '{name} è spento', body: 'Il tuo Pro è finito. {name} si spegne per sempre il {date}, a meno che Pro non lo riaccenda.' },
        off_ending: { title: 'Restano 2 giorni per {name}', body: '{name} si spegne per sempre il {date}. Pro lo riaccende.' },
    },
    nl: {
        low3: { title: 'De batterij van {name} raakt leeg', body: '3 dagen niets bijgehouden. Houd je uitgaven van vandaag bij om hem op te laden.' },
        low5: { title: '{name} hapert', body: '5 dagen niets bijgehouden. Houd vandaag iets bij om hem op te laden.' },
        low6: { title: 'Laatste dag voor {name}', body: 'Houd vandaag iets bij, anders is de batterij van {name} morgen leeg.' },
        low6_final: { title: 'Laatste dag voor {name}', body: 'Houd vandaag iets bij, anders valt {name} morgen voorgoed uit.' },
        dying: { title: 'De batterij van {name} is leeg', body: 'Gebruik vóór {time} een reservebatterij, anders gaat het voorgoed uit.' },
        dying_last: { title: 'Laatste kans voor {name}', body: 'Je reservebatterij ligt klaar. Gebruik hem vóór {time}.' },
        off_start: { title: '{name} staat uit', body: 'Je Pro is afgelopen. {name} valt voorgoed uit op {date}, tenzij Pro het weer aanzet.' },
        off_ending: { title: 'Nog 2 dagen voor {name}', body: '{name} valt voorgoed uit op {date}. Met Pro gaat het weer aan.' },
    },
    tr: {
        low3: { title: '{name} adlı botun pili azalıyor', body: '3 gündür kayıt yok. Şarj etmek için bugünkü harcamalarını kaydet.' },
        low5: { title: '{name} arıza veriyor', body: '5 gündür kayıt yok. Şarj etmek için bugün kayıt gir.' },
        low6: { title: '{name} için son gün', body: 'Bugün kayıt gir, yoksa {name} yarın pilsiz kalır.' },
        low6_final: { title: '{name} için son gün', body: 'Bugün kayıt gir, yoksa {name} yarın sonsuza dek kapanır.' },
        dying: { title: '{name} adlı botun pili bitti', body: '{time} saatine kadar yedek pil kullan, yoksa sonsuza dek kapanır.' },
        dying_last: { title: '{name} için son şans', body: 'Yedek pilin seni bekliyor. {time} saatine kadar kullan.' },
        off_start: { title: '{name} kapalı', body: 'Pro’n bitti. Pro yeniden açmazsa {name} {date} tarihinde sonsuza dek kapanır.' },
        off_ending: { title: '{name} için 2 gün kaldı', body: '{name} {date} tarihinde sonsuza dek kapanır. Pro onu yeniden açar.' },
    },
};

/** The push's words in the person's language (English per key if missing), with the tokens filled. */
export function careCopy(kind: CareKind, row: Pick<CareRow, 'bot_name' | 'language' | 'tz' | 'rescue_until' | 'off_dies_at'>): Copy {
    const lang = (row.language ?? 'en').toLowerCase().split(/[-_]/)[0];
    const copy = CARE_COPY[lang]?.[kind] ?? CARE_COPY.en[kind];
    const locale = CARE_COPY[lang] ? lang : 'en';
    const timeZone = row.tz ?? 'Europe/London';
    const fmt = (iso: string | null, o: Intl.DateTimeFormatOptions) => {
        if (!iso) return '';
        try { return new Date(iso).toLocaleString(locale === 'en' ? 'en-GB' : locale, { ...o, timeZone }); } catch { return new Date(iso).toISOString().slice(0, 10); }
    };
    const vars: Record<string, string> = {
        '{name}': row.bot_name?.trim() || 'Stash Bot',
        '{date}': fmt(row.off_dies_at, { day: 'numeric', month: 'short' }),
        '{time}': fmt(row.rescue_until, { weekday: 'short', hour: '2-digit', minute: '2-digit' }),
    };
    const fill = (s: string) => Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), s);
    return { title: fill(copy.title), body: fill(copy.body) };
}
