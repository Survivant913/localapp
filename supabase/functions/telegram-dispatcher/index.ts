// @ts-nocheck
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const JSON_HEADERS = {
    ...corsHeaders,
    'Content-Type': 'application/json',
};

const normalizeEmail = (email: unknown): string =>
    String(email ?? '').trim().toLowerCase();

const normalizeSearch = (str: unknown): string =>
    String(str ?? '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[’']/g, "'")
        .replace(/\s+/g, ' ')
        .trim();

const isValidChatId = (raw: unknown): boolean =>
    /^-?\d{5,20}$/.test(String(raw ?? '').trim());

const escapeHtml = (value: unknown): string =>
    String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

const timingSafeEqual = (a: string, b: string): boolean => {
    if (!a || !b || a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) {
        diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return diff === 0;
};

const safeTimezone = (tz: unknown): string => {
    const candidate = String(tz ?? '').trim() || 'Europe/Paris';
    try {
        new Intl.DateTimeFormat('fr-FR', { timeZone: candidate }).format(new Date());
        return candidate;
    } catch {
        return 'Europe/Paris';
    }
};

const getLocalDateAndMinutes = (date: Date, timeZone: string): { dateISO: string; timeStr: string; minutesOfDay: number } => {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(date);

    const map: Record<string, string> = {};
    for (const p of parts) {
        if (p.type !== 'literal') map[p.type] = p.value;
    }
    const dateISO = `${map.year}-${map.month}-${map.day}`;
    const hour = Number(map.hour ?? 0);
    const minute = Number(map.minute ?? 0);
    return {
        dateISO,
        timeStr: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
        minutesOfDay: hour * 60 + minute,
    };
};

const formatDateTimeFr = (date: Date, timeZone: string): string => {
    return new Intl.DateTimeFormat('fr-FR', {
        timeZone,
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).format(date);
};

const addDaysISO = (dateISO: string, days: number): string => {
    const [y, m, d] = dateISO.split('-').map(Number);
    const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
    return dt.toISOString().slice(0, 10);
};

const parseMorningMinutes = (rawTime: unknown): number => {
    const str = String(rawTime ?? '').trim();
    const match = str.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
    if (!match) return 8 * 60 + 30;
    return Number(match[1]) * 60 + Number(match[2]);
};

const normalizeLeadOffsets = (rawOffsets: unknown, rawSingle: unknown): number[] => {
    if (Array.isArray(rawOffsets)) {
        const set = new Set<number>();
        for (const item of rawOffsets) {
            if (item === null || item === undefined || item === '') continue;
            const n = Number(item);
            if (!Number.isFinite(n) || n < 0) continue;
            set.add(Math.min(1440, Math.round(n)));
        }
        return Array.from(set).sort((a, b) => b - a);
    }
    if (rawSingle !== null && rawSingle !== undefined && rawSingle !== '') {
        const n = Number(rawSingle);
        if (Number.isFinite(n) && n >= 0) {
            return [Math.min(1440, Math.round(n))];
        }
    }
    return [15, 0];
};

const normalizeDeadlineReminders = (rawList: unknown): Set<string> => {
    if (Array.isArray(rawList)) {
        const set = new Set<string>();
        for (const id of rawList) {
            const clean = String(id ?? '').trim();
            if (clean === 'day_before' || clean === 'same_morning') {
                set.add(clean);
            }
        }
        return set;
    }
    return new Set(['same_morning']);
};

const formatOffsetLabel = (offsetMin: number): string => {
    if (offsetMin <= 0) return 'maintenant';
    if (offsetMin < 60) return `dans ${offsetMin} min`;
    const hours = Math.floor(offsetMin / 60);
    const rem = offsetMin % 60;
    return rem > 0 ? `dans ${hours} h ${String(rem).padStart(2, '0')}` : `dans ${hours} h`;
};

const isWithinOffsetWindow = (targetMs: number, offsetMin: number, nowMs: number): boolean => {
    const notifyAtMs = targetMs - offsetMin * 60_000;
    const sinceTargetMs = nowMs - notifyAtMs;
    if (sinceTargetMs < -15_000 || sinceTargetMs > 300_000) return false;
    if (offsetMin >= 2 && nowMs >= targetMs - 30_000) return false;
    if (offsetMin === 1 && nowMs >= targetMs) return false;
    return true;
};

const getLocalWeekdayShort = (date: Date, timeZone: string): string => {
    return new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' }).format(date);
};

const getLocalWeekdayNumber = (date: Date, timeZone: string): number => {
    const short = getLocalWeekdayShort(date, timeZone);
    const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    return map[short] ?? 0;
};

const formatFrDayHeader = (dateISO: string): string => {
    const dt = new Date(`${dateISO}T12:00:00Z`);
    if (Number.isNaN(dt.getTime())) return dateISO;
    const label = new Intl.DateTimeFormat('fr-FR', {
        timeZone: 'UTC',
        weekday: 'long',
        day: 'numeric',
        month: 'short',
    }).format(dt);
    return label.charAt(0).toUpperCase() + label.slice(1);
};

const toShortDateFr = (dateISO: string): string => {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateISO || ''));
    if (!match) return String(dateISO || '');
    return `${match[3]}/${match[2]}`;
};

const formatEuroSigned = (amount: number): string => {
    const n = Math.round((Number(amount) || 0) * 100) / 100;
    const sign = n > 0 ? '+' : n < 0 ? '-' : '';
    const formatted = Math.abs(n).toLocaleString('fr-FR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
    return `${sign}${formatted} €`;
};

const normalizeTimeHHMM = (raw: unknown, fallback: string): string => {
    const s = String(raw ?? '').trim();
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : fallback;
};

const normalizeMorningBriefing = (raw: any) => {
    const obj = raw && typeof raw === 'object' ? raw : {};
    const sec = obj.sections && typeof obj.sections === 'object' ? obj.sections : {};
    return {
        enabled: Boolean(obj.enabled),
        time: normalizeTimeHHMM(obj.time, '08:00'),
        days: obj.days === 'weekdays' ? 'weekdays' : 'all',
        sections: {
            events: sec.events !== undefined ? Boolean(sec.events) : true,
            budget: sec.budget !== undefined ? Boolean(sec.budget) : true,
            todos: sec.todos !== undefined ? Boolean(sec.todos) : true,
            projects: sec.projects !== undefined ? Boolean(sec.projects) : true,
            yesterdayRecap: sec.yesterdayRecap !== undefined ? Boolean(sec.yesterdayRecap) : true,
        },
    };
};

const resolveDateISOInTZ = (rawDate: unknown, timeZone: string): string => {
    if (!rawDate) return '';
    const str = String(rawDate).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
        if (str.includes('T') && (str.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(str))) {
            const dt = new Date(str);
            if (!Number.isNaN(dt.getTime())) return getLocalDateAndMinutes(dt, timeZone).dateISO;
        }
        return str.slice(0, 10);
    }
    const dt = new Date(str);
    return Number.isNaN(dt.getTime()) ? '' : getLocalDateAndMinutes(dt, timeZone).dateISO;
};

const evaluateHabitCycleBriefing = (habit: any, doneSet: Set<string>, targetISO: string, realTodayISO: string, globalStartDate: string) => {
    const dow = habit?.days_of_week;
    const scheduledDays: number[] = Array.isArray(dow)
        ? dow
        : (Array.isArray(dow?.days) ? dow.days : [0, 1, 2, 3, 4, 5, 6]);
    const catchup = !Array.isArray(dow) && Boolean(dow?.catchup);
    const rawCycle = !Array.isArray(dow) ? Number(dow?.cycleDays) : 7;
    const cycleDays = [7, 10, 14].includes(rawCycle) ? rawCycle : 7;

    const explicitStart = !Array.isArray(dow) ? resolveDateISOInTZ(dow?.startDate || habit?.start_date, 'UTC') : '';
    const createdISO = resolveDateISOInTZ(habit?.created_at, 'UTC');
    const globalISO = resolveDateISOInTZ(globalStartDate, 'UTC');
    let effectiveStart = '';
    if (explicitStart) {
        effectiveStart = globalISO && globalISO > explicitStart ? globalISO : explicitStart;
    } else if (globalISO) {
        effectiveStart = globalISO;
    } else {
        effectiveStart = createdISO;
        if (doneSet.size > 0) {
            const earliest = Array.from(doneSet).sort()[0];
            if (earliest && (!effectiveStart || earliest < effectiveStart)) effectiveStart = earliest;
        }
    }

    const diffDays = (aISO: string, bISO: string): number => {
        const a = new Date(`${aISO}T12:00:00Z`).getTime();
        const b = new Date(`${bISO}T12:00:00Z`).getTime();
        return Math.round((a - b) / 86400_000);
    };
    const getJsDay = (iso: string): number => new Date(`${iso}T12:00:00Z`).getUTCDay();

    let cycleStart = '';
    const jsDay = getJsDay(targetISO);
    const mondayFallback = addDaysISO(targetISO, jsDay === 0 ? -6 : 1 - jsDay);
    if (cycleDays === 7) {
        cycleStart = mondayFallback;
    } else {
        const anchor = effectiveStart || mondayFallback;
        const delta = diffDays(targetISO, anchor);
        const idx = Math.floor(delta / cycleDays);
        cycleStart = addDaysISO(anchor, idx * cycleDays);
    }

    const cycleEnd = addDaysISO(cycleStart, cycleDays - 1);
    const isActive = (iso: string) => !effectiveStart || iso >= effectiveStart;
    const days: Array<{
        dateStr: string;
        isActiveDay: boolean;
        isScheduled: boolean;
        isDone: boolean;
        isCatchupSlot: boolean;
        status: string;
    }> = [];

    if (!catchup) {
        for (let i = 0; i < cycleDays; i++) {
            const ds = addDaysISO(cycleStart, i);
            const active = isActive(ds);
            const rawDone = doneSet.has(ds);
            const isDone = active && rawDone;
            const isScheduled = active && scheduledDays.includes(getJsDay(ds));
            let status = 'off';
            if (!active) status = 'not_started';
            else if (isDone) status = 'done';
            else if (isScheduled) status = ds < realTodayISO ? 'missed' : (ds === realTodayISO ? 'due' : 'upcoming');
            days.push({ dateStr: ds, isActiveDay: active, isScheduled, isDone, isCatchupSlot: false, status });
        }
        const targetCount = days.filter((d) => d.isScheduled || d.isDone).length;
        const rawDoneCount = days.filter((d) => d.isDone).length;
        const missedCount = days.filter((d) => d.status === 'missed').length;
        return {
            cycleDays,
            cycleStart,
            cycleEnd,
            effectiveStart,
            scheduledDays,
            catchup: false,
            targetCount,
            rawDoneCount,
            missedCount,
            catchupPendingCount: 0,
            weekDays: days,
        };
    }

    let backlog = 0;
    let credit = 0;
    for (let i = 0; i < cycleDays; i++) {
        const ds = addDaysISO(cycleStart, i);
        const active = isActive(ds);
        const rawDone = doneSet.has(ds);
        const isDone = active && rawDone;
        const isScheduled = active && scheduledDays.includes(getJsDay(ds));
        let isCatchupSlot = false;
        let status = 'off';

        if (!active) {
            status = 'not_started';
        } else if (ds < realTodayISO) {
            if (isDone) {
                status = 'done';
                if (!isScheduled) {
                    if (backlog > 0) { backlog--; isCatchupSlot = true; }
                    else credit++;
                }
            } else if (isScheduled) {
                if (credit > 0) { credit--; status = 'compensated'; }
                else { backlog++; status = 'deferred'; }
            }
        } else {
            if (isDone) {
                status = 'done';
                if (!isScheduled) {
                    if (backlog > 0) { backlog--; isCatchupSlot = true; }
                    else credit++;
                }
            } else if (isScheduled) {
                status = ds === realTodayISO ? 'due' : 'upcoming';
            } else if (backlog > 0) {
                isCatchupSlot = true;
                backlog--;
                status = ds === realTodayISO ? 'catchup' : 'upcoming_catchup';
            }
        }
        days.push({ dateStr: ds, isActiveDay: active, isScheduled, isDone, isCatchupSlot, status });
    }

    const unrecoverableMissedCount = Math.max(0, backlog);
    const laterComp = days.filter((d) => d.isDone && !d.isScheduled).length;
    let avail = laterComp;
    for (const d of days) {
        if (d.status === 'compensated' && avail > 0) avail--;
    }
    for (const d of days) {
        if (d.status === 'deferred' && avail > 0) {
            d.status = 'compensated';
            avail--;
        }
    }
    const targetCount = days.filter((d) => d.isScheduled).length;
    const rawDoneCount = days.filter((d) => d.isDone).length;
    const catchupPendingCount = days.filter((d) => d.isCatchupSlot && !d.isDone && d.dateStr >= realTodayISO).length;
    return {
        cycleDays,
        cycleStart,
        cycleEnd,
        effectiveStart,
        scheduledDays,
        catchup: true,
        targetCount,
        rawDoneCount,
        missedCount: unrecoverableMissedCount,
        catchupPendingCount,
        weekDays: days,
    };
};

const normalizeHabitEveningReminder = (raw: any) => {
    const obj = raw && typeof raw === 'object' ? raw : {};
    return {
        enabled: Boolean(obj.enabled),
        time: normalizeTimeHHMM(obj.time, '20:30'),
        onlyIfPending: obj.onlyIfPending !== undefined ? Boolean(obj.onlyIfPending) : true,
        includeCatchup: obj.includeCatchup !== undefined ? Boolean(obj.includeCatchup) : true,
        includeStreakRisk: obj.includeStreakRisk !== undefined ? Boolean(obj.includeStreakRisk) : true,
    };
};

const normalizeWeeklyReview = (raw: any) => {
    const obj = raw && typeof raw === 'object' ? raw : {};
    const sec = obj.sections && typeof obj.sections === 'object' ? obj.sections : {};
    const rawDow = Number(obj.dayOfWeek);
    const dayOfWeek = [0, 1, 5, 6].includes(rawDow) ? rawDow : 0;
    return {
        enabled: Boolean(obj.enabled),
        dayOfWeek,
        time: normalizeTimeHHMM(obj.time, '19:30'),
        sections: {
            budget: sec.budget !== undefined ? Boolean(sec.budget) : true,
            habits: sec.habits !== undefined ? Boolean(sec.habits) : true,
            todos: sec.todos !== undefined ? Boolean(sec.todos) : true,
            projects: sec.projects !== undefined ? Boolean(sec.projects) : true,
            nextWeek: sec.nextWeek !== undefined ? Boolean(sec.nextWeek) : true,
        },
    };
};

const normalizeBudgetAlertOptions = (raw: any) => {
    const obj = raw && typeof raw === 'object' ? raw : {};
    return {
        safetyThreshold: obj.safetyThreshold !== undefined ? Boolean(obj.safetyThreshold) : true,
        dueOperations: obj.dueOperations !== undefined ? Boolean(obj.dueOperations) : true,
        categoryCeilings: obj.categoryCeilings !== undefined ? Boolean(obj.categoryCeilings) : true,
    };
};

const LEGACY_CAT_MAP: Record<string, string> = {
    alim: 'Courses & Supermarché',
    logement: 'Loyer & Charges',
    abos: 'Logiciels, Cloud & Outils pro',
    transports: 'Carburant & Énergie',
    sante: 'Médecin généraliste & Spécialiste',
    loisirs: 'Restaurants & Gastronomie',
    matos: 'High-Tech, Informatique & Téléphonie',
    urssaf: 'Impôt sur le revenu',
    frais_bancaires: 'Frais bancaires, Cartes & Cotisations',
    autre: 'Autre dépense',
    salaire: 'Salaire principal',
    'Non catégorisé': 'Autre dépense',
};

const LEGACY_CAT_NORMALIZED_MAP: Record<string, string> = {
    alim: 'Courses & Supermarché',
    alimentation: 'Courses & Supermarché',
    'alimentation & courses': 'Courses & Supermarché',
    courses: 'Courses & Supermarché',
    logement: 'Loyer & Charges',
    'logement & charges': 'Loyer & Charges',
    abos: 'Logiciels, Cloud & Outils pro',
    abonnements: 'Logiciels, Cloud & Outils pro',
    'abonnements & logiciels': 'Logiciels, Cloud & Outils pro',
    transports: 'Carburant & Énergie',
    transport: 'Carburant & Énergie',
    'transports & essence': 'Carburant & Énergie',
    sante: 'Médecin généraliste & Spécialiste',
    'sante & mutuelle': 'Médecin généraliste & Spécialiste',
    loisirs: 'Restaurants & Gastronomie',
    'loisirs & restaurants': 'Restaurants & Gastronomie',
    matos: 'High-Tech, Informatique & Téléphonie',
    'materiel pro': 'High-Tech, Informatique & Téléphonie',
    urssaf: 'Impôt sur le revenu',
    'urssaf & impots': 'Impôt sur le revenu',
    'urssaf / impots': 'Impôt sur le revenu',
    frais_bancaires: 'Frais bancaires, Cartes & Cotisations',
    'frais bancaires': 'Frais bancaires, Cartes & Cotisations',
    autre: 'Autre dépense',
    'autre depense': 'Autre dépense',
    'non categorise': 'Autre dépense',
    salaire: 'Salaire principal',
    'revenu / ca': 'Salaire principal',
    "revenu / chiffre d'affaires": 'Salaire principal',
    freelance: 'Revenus Freelance / Micro-entreprise',
};

const resolveBotCategoryLabel = (
    cat: unknown,
    type = 'expense',
    directBudgetKeys?: Set<string>
): string => {
    const c = String(cat ?? '').trim();
    if (!c) return type === 'income' ? 'Autre revenu' : 'Autre dépense';
    if (LEGACY_CAT_MAP[c]) {
        if (c === 'autre' && type === 'income') return 'Autre revenu';
        return LEGACY_CAT_MAP[c];
    }
    const norm = normalizeSearch(c);
    if (directBudgetKeys && directBudgetKeys.has(norm)) {
        return c;
    }
    const alias = LEGACY_CAT_NORMALIZED_MAP[norm];
    if (alias) {
        if ((norm === 'autre' || norm === 'autre depense' || norm === 'non categorise') && type === 'income') {
            return 'Autre revenu';
        }
        return alias;
    }
    return c;
};

const isInternalTransferTx = (t: any): boolean => {
    const desc = String(t?.description || '');
    return (
        t?.isTransfer === true ||
        desc.startsWith('Virement vers ') ||
        desc.startsWith('Virement reçu de ') ||
        desc.startsWith('Virement (Rec.)') ||
        desc.startsWith('Virement reçu (Rec.)')
    );
};

const evaluateCategoryBudgetCeilingsData = (params: {
    userId: string;
    userEmail: string;
    timezone: string;
    now: Date;
    categoryBudgets: Record<string, any>;
    hiddenAccounts?: any[];
    accounts: any[];
    accountShares: any[];
    transactions: any[];
}) => {
    const {
        userId,
        userEmail,
        timezone,
        now,
        categoryBudgets,
        hiddenAccounts = [],
        accounts = [],
        accountShares = [],
        transactions = [],
    } = params;

    const todayISO = getLocalDateAndMinutes(now, timezone).dateISO;
    const monthPrefix = todayISO.slice(0, 7);
    const [yNum, mNum, dNum] = todayISO.split('-').map(Number);
    const daysInMonth = yNum && mNum ? new Date(Date.UTC(yNum, mNum, 0)).getUTCDate() : 30;
    const monthElapsedPct = Math.round((Math.max(1, dNum || 1) / Math.max(1, daysInMonth)) * 100);

    const budgetsObj = categoryBudgets && typeof categoryBudgets === 'object' ? categoryBudgets : {};
    const entries = Object.entries(budgetsObj).filter(([, v]) => Number(v) > 0);
    if (entries.length === 0) {
        return { monthPrefix, monthElapsedPct, items: [] as any[], exceeded: [] as any[], warnings: [] as any[], fastPace: [] as any[] };
    }

    const cleanEmail = normalizeEmail(userEmail);
    const sharedAccIds = new Set<string>(
        (accountShares || [])
            .filter((s) => cleanEmail && normalizeEmail(s.user_email) === cleanEmail)
            .map((s) => String(s.account_id))
    );
    const hiddenSet = new Set((hiddenAccounts || []).map(String));
    const accessibleAccounts = (accounts || []).filter(
        (a) => a && a.id !== undefined && (!a.user_id || String(a.user_id) === userId || sharedAccIds.has(String(a.id)))
    );
    const visibleAccounts = accessibleAccounts.filter((a) => !hiddenSet.has(String(a.id)));
    const validIds = new Set((visibleAccounts.length > 0 ? visibleAccounts : accessibleAccounts).map((a) => String(a.id)));

    const rawBudgetKeys = new Set(entries.map(([rawCat]) => normalizeSearch(rawCat)));

    const spentByCat = new Map<string, number>();
    for (const t of transactions || []) {
        if (!t || String(t.type || '').trim().toLowerCase() !== 'expense') continue;
        const aid = String(t.account_id ?? t.accountId ?? '').trim();
        if (validIds.size > 0 && !validIds.has(aid)) continue;
        const txDate = resolveDateISOInTZ(t.date, timezone);
        if (!txDate || !txDate.startsWith(monthPrefix)) continue;
        const cat = resolveBotCategoryLabel(t.category, 'expense', rawBudgetKeys);
        const amt = parseFloat(String(t.amount ?? 0).replace(',', '.')) || 0;
        if (amt <= 0) continue;
        const key = normalizeSearch(cat);
        spentByCat.set(key, (spentByCat.get(key) || 0) + amt);
    }

    const items = entries.map(([rawCat, rawCeiling]) => {
        const category = resolveBotCategoryLabel(rawCat, 'expense', rawBudgetKeys);
        const normCategory = normalizeSearch(category);
        const ceiling = Math.round((Number(rawCeiling) || 0) * 100) / 100;
        const spent = Math.round((spentByCat.get(normCategory) || 0) * 100) / 100;
        const remaining = Math.round((ceiling - spent) * 100) / 100;
        const pct = ceiling > 0 ? Math.round(((spent / ceiling) * 100) * 10) / 10 : 0;

        let status: 'exceeded' | 'warning' | 'fast_pace' | 'ok' = 'ok';
        if (pct >= 100 || remaining < 0) status = 'exceeded';
        else if (pct >= 80) status = 'warning';
        else if (pct >= 55 && pct >= monthElapsedPct + 25) status = 'fast_pace';

        return { category, normCategory, ceiling, spent, remaining, pct, status, monthPrefix, monthElapsedPct };
    });

    const rankMap: Record<string, number> = { exceeded: 0, warning: 1, fast_pace: 2, ok: 3 };
    items.sort((a, b) => {
        const diff = rankMap[a.status] - rankMap[b.status];
        return diff !== 0 ? diff : b.pct - a.pct;
    });

    return {
        monthPrefix,
        monthElapsedPct,
        items,
        exceeded: items.filter((i) => i.status === 'exceeded'),
        warnings: items.filter((i) => i.status === 'warning'),
        fastPace: items.filter((i) => i.status === 'fast_pace'),
    };
};

const renderBotGaugeBar = (pct: number, width = 10): string => {
    const filled = Math.min(width, Math.max(0, Math.round(((Number(pct) || 0) / 100) * width)));
    return `${'▰'.repeat(filled)}${'▱'.repeat(width - filled)}`;
};

const tgCard = (title: string, lines: string[], expandable = false): string => {
    const body = (lines || []).filter(Boolean).join('\n');
    const inner = title ? `<b>${escapeHtml(title)}</b>${body ? `\n${body}` : ''}` : body;
    return expandable ? `<blockquote expandable>${inner}</blockquote>` : `<blockquote>${inner}</blockquote>`;
};

const joinTelegramBlocks = (
    blocks: string[],
    maxLen = 3950,
    truncationNote = '<i>… (tronqué pour limite Telegram)</i>'
): string => {
    let out = '';
    for (let i = 0; i < blocks.length; i++) {
        const block = blocks[i];
        if (!block) continue;
        const sep = out ? '\n' : '';
        const cand = `${out}${sep}${block}`;
        if (cand.length > maxLen) {
            if (!out) {
                return `${block.slice(0, Math.max(0, maxLen - 60))}\n${truncationNote}`;
            }
            return `${out}\n${truncationNote}`;
        }
        out = cand;
    }
    return out;
};

const buildCategoryCeilingsReportHtml = (
    evalRes: ReturnType<typeof evaluateCategoryBudgetCeilingsData>,
    todayISO = ''
): string => {
    const { monthPrefix, monthElapsedPct, items } = evalRes;
    const dateTag = todayISO ? ` · ${escapeHtml(toShortDateFr(todayISO))}` : '';
    const header = `<b>PLAFONDS · ${escapeHtml(monthPrefix)}</b> · <i>Mois à ${monthElapsedPct}%${dateTag}</i>`;

    if (!items || items.length === 0) {
        return joinTelegramBlocks([
            header,
            tgCard('AUCUN PLAFOND CONFIGURÉ', ['Fixe tes limites mensuelles dans <i>Budget &amp; Finance → Paramètres</i>.']),
        ]);
    }

    const formatCeilingEntry = (c: any) => {
        const badge = c.status === 'exceeded'
            ? ' · <b>DÉPASSÉ</b>'
            : (c.status === 'warning'
                ? ' · <b>BIENTÔT ATTEINT</b>'
                : (c.status === 'fast_pace' ? ' · <i>rythme élevé</i>' : ''));
        const remText = c.remaining >= 0
            ? `reste <b>${escapeHtml(formatEuroSigned(c.remaining).replace(/^\+/, ''))}</b>`
            : `<b>+${escapeHtml(formatEuroSigned(Math.abs(c.remaining)).replace(/^\+/, ''))}</b>`;
        return (
            `▸ <b>${escapeHtml(c.category)}</b>${badge}\n` +
            `<code>${renderBotGaugeBar(c.pct)}</code> <b>${Math.round(c.pct)}%</b> · ` +
            `${escapeHtml(formatEuroSigned(c.spent).replace(/^\+/, ''))} / ${escapeHtml(formatEuroSigned(c.ceiling).replace(/^\+/, ''))} (${remText})`
        );
    };

    const sliced = items.slice(0, 12);
    const alertItems = sliced.filter((c) => c.status !== 'ok');
    const okItems = sliced.filter((c) => c.status === 'ok');

    const blocks = [header];
    if (alertItems.length > 0) {
        blocks.push(tgCard(`À SURVEILLER (${alertItems.length})`, alertItems.map(formatCeilingEntry)));
    }
    if (okItems.length > 0) {
        const cardTitle = alertItems.length > 0 ? `SOUS CONTRÔLE (${okItems.length})` : `CATÉGORIES (${okItems.length})`;
        blocks.push(tgCard(cardTitle, okItems.map(formatCeilingEntry), okItems.length > 5 && alertItems.length > 0));
    }
    if (items.length > 12) {
        blocks.push(`<i>+ ${items.length - 12} autre(s) catégorie(s)</i>`);
    }
    return joinTelegramBlocks(blocks);
};

const evaluateBudgetAndProjectAlertsData = (params: {
    userId: string;
    userEmail: string;
    timezone: string;
    now: Date;
    notifyBudget: boolean;
    budgetAlertOptions: { safetyThreshold: boolean; dueOperations: boolean; categoryCeilings?: boolean };
    notifyProjects: boolean;
    recurringMeta: Record<string, any>;
    categoryBudgets?: Record<string, any>;
    hiddenAccounts?: any[];
    accounts: any[];
    accountShares: any[];
    transactions: any[];
    safetyBases: any[];
    scheduled: any[];
    recurring: any[];
    projects: any[];
    projectShares: any[];
}) => {
    const {
        userId,
        userEmail,
        timezone,
        now,
        notifyBudget,
        budgetAlertOptions,
        notifyProjects,
        recurringMeta,
        categoryBudgets = {},
        hiddenAccounts = [],
        accounts,
        accountShares,
        transactions,
        safetyBases,
        scheduled,
        recurring,
        projects,
        projectShares,
    } = params;

    const cleanEmail = normalizeEmail(userEmail);
    const todayISO = getLocalDateAndMinutes(now, timezone).dateISO;
    const tomorrowISO = addDaysISO(todayISO, 1);

    const safetyBreaches: Array<{ accountId: string; accountName: string; balance: number; safetyAmount: number; deficit: number; dispatchKey: string }> = [];
    const budgetDueToday: Array<{ kind: string; id: any; dateISO: string; amount: number; type: string; description: string; accountName: string }> = [];
    const budgetDueTomorrow: Array<{ kind: string; id: any; dateISO: string; amount: number; type: string; description: string; accountName: string }> = [];
    const projectDueToday: Array<{ kind: string; projectId: any; title: string; progress?: number; stepNames?: string[]; dateISO: string }> = [];
    const projectDueTomorrow: Array<{ kind: string; projectId: any; title: string; progress?: number; stepNames?: string[]; dateISO: string }> = [];
    const projectOverdue: Array<{ kind: string; projectId: any; title: string; dateISO: string; label: string }> = [];
    let categoryCeilings: any[] = [];

    if (notifyBudget) {
        const sharedAccIds = new Set<string>(
            (accountShares || [])
                .filter((s) => cleanEmail && normalizeEmail(s.user_email) === cleanEmail)
                .map((s) => String(s.account_id))
        );
        const accessibleAccounts = (accounts || []).filter(
            (a) => a && a.id !== undefined && (!a.user_id || String(a.user_id) === userId || sharedAccIds.has(String(a.id)))
        );
        const accById = new Map(accessibleAccounts.map((a) => [String(a.id), a]));

        if (budgetAlertOptions.safetyThreshold) {
            const safetyByAcc = new Map<string, number>();
            for (const sb of safetyBases || []) {
                if (!sb || (sb.user_id && String(sb.user_id) !== userId)) continue;
                const val = Number(sb.amount) || 0;
                if (val > 0) safetyByAcc.set(String(sb.account_id), val);
            }

            const normalizedTx = (transactions || [])
                .filter((t) => accById.has(String(t.account_id || t.accountId)))
                .map((t) => ({
                    ...t,
                    accountId: String(t.account_id || t.accountId),
                    dateISO: resolveDateISOInTZ(t.date, timezone),
                }))
                .filter((t) => t.dateISO && t.dateISO <= todayISO);

            for (const [accId, safetyAmount] of safetyByAcc.entries()) {
                const acc = accById.get(accId);
                if (!acc) continue;

                let balance = 0;
                let latestTx: any = null;
                for (const t of normalizedTx) {
                    if (t.accountId !== accId) continue;
                    const amt = Number(t.amount) || 0;
                    if (t.type === 'income') balance += amt;
                    else if (t.type === 'expense') balance -= amt;

                    if (!latestTx) latestTx = t;
                    else if (t.dateISO > latestTx.dateISO || (t.dateISO === latestTx.dateISO && Number(t.id || 0) > Number(latestTx.id || 0))) {
                        latestTx = t;
                    }
                }
                balance = Math.round(balance * 100) / 100;
                if (balance >= safetyAmount) continue;
                if (latestTx && latestTx.type === 'income') continue;

                safetyBreaches.push({
                    accountId: accId,
                    accountName: String(acc.name || 'Compte'),
                    balance,
                    safetyAmount,
                    deficit: Math.round((balance - safetyAmount) * 100) / 100,
                    dispatchKey: `budget-safety:${accId}:${safetyAmount}:${latestTx?.id || '0'}`,
                });
            }
        }

        if (budgetAlertOptions.dueOperations) {
            for (const s of scheduled || []) {
                const accId = String(s.account_id || s.accountId || '');
                if (!accById.has(accId)) continue;
                if (String(s.status || '').toLowerCase() !== 'pending') continue;
                const dISO = resolveDateISOInTZ(s.date, timezone);
                if (!dISO) continue;
                const item = {
                    kind: 'scheduled',
                    id: s.id,
                    dateISO: dISO,
                    amount: Number(s.amount) || 0,
                    type: String(s.type || 'expense'),
                    description: String(s.description || 'Opération planifiée'),
                    accountName: String(accById.get(accId)?.name || 'Compte'),
                };
                if (dISO === todayISO) budgetDueToday.push(item);
                else if (dISO === tomorrowISO) budgetDueTomorrow.push(item);
            }

            for (const r of recurring || []) {
                const accId = String(r.account_id || r.accountId || '');
                if (!accById.has(accId)) continue;
                if (recurringMeta?.[r.id]?.paused) continue;
                const dISO = resolveDateISOInTZ(r.next_due_date, timezone);
                if (!dISO) continue;
                const endISO = r.end_date ? resolveDateISOInTZ(r.end_date, timezone) : '';
                if (endISO && dISO > endISO) continue;
                const item = {
                    kind: 'recurring',
                    id: r.id,
                    dateISO: dISO,
                    amount: Number(r.amount) || 0,
                    type: String(r.type || 'expense'),
                    description: String(r.description || 'Échéance récurrente'),
                    accountName: String(accById.get(accId)?.name || 'Compte'),
                };
                if (dISO === todayISO) budgetDueToday.push(item);
                else if (dISO === tomorrowISO) budgetDueTomorrow.push(item);
            }
        }

        if (budgetAlertOptions.categoryCeilings !== false) {
            const catEval = evaluateCategoryBudgetCeilingsData({
                userId,
                userEmail: cleanEmail,
                timezone,
                now,
                categoryBudgets,
                hiddenAccounts,
                accounts,
                accountShares,
                transactions,
            });
            categoryCeilings = catEval.items;
        }
    }

    if (notifyProjects) {
        const finishedSet = new Set(['terminé', 'termine', 'done', 'completed', 'archived', 'archivé', 'archive', 'annulé', 'annule', 'cancelled', 'canceled']);
        const sharedProjIds = new Set<string>(
            (projectShares || [])
                .filter((s) => cleanEmail && normalizeEmail(s.user_email) === cleanEmail)
                .map((s) => String(s.project_id))
        );

        for (const p of projects || []) {
            const hasAccess = (!p.user_id || String(p.user_id) === userId || sharedProjIds.has(String(p.id)));
            if (!hasAccess) continue;
            if (finishedSet.has(String(p.status || '').trim().toLowerCase())) continue;

            const pTitle = String(p.title || 'Projet');
            const progress = calculateProjectProgressBot(p.objectives, p.progress);

            if (p.deadline && /^\d{4}-\d{2}-\d{2}/.test(String(p.deadline).trim())) {
                const dISO = String(p.deadline).trim().slice(0, 10);
                if (dISO < todayISO) {
                    const diffDays = Math.abs(Math.round((new Date(`${todayISO}T12:00:00Z`).getTime() - new Date(`${dISO}T12:00:00Z`).getTime()) / 86400_000));
                    projectOverdue.push({ kind: 'project', projectId: p.id, title: pTitle, dateISO: dISO, label: diffDays === 1 ? 'Retard 1 j' : `Retard ${diffDays} j` });
                } else if (dISO === todayISO) {
                    projectDueToday.push({ kind: 'project', projectId: p.id, title: pTitle, progress, dateISO: dISO });
                } else if (dISO === tomorrowISO) {
                    projectDueTomorrow.push({ kind: 'project', projectId: p.id, title: pTitle, progress, dateISO: dISO });
                }
            }

            const stepsToday: string[] = [];
            const stepsTomorrow: string[] = [];
            for (const step of flattenIncompleteProjectSteps(p.objectives || [])) {
                if (step.dueDate === todayISO) stepsToday.push(step.title);
                else if (step.dueDate === tomorrowISO) stepsTomorrow.push(step.title);
                else if (step.dueDate < todayISO) {
                    const diffDays = Math.abs(Math.round((new Date(`${todayISO}T12:00:00Z`).getTime() - new Date(`${step.dueDate}T12:00:00Z`).getTime()) / 86400_000));
                    projectOverdue.push({ kind: 'step', projectId: p.id, title: `${pTitle} › ${step.title}`, dateISO: step.dueDate, label: `Étape retard ${diffDays} j` });
                }
            }
            if (stepsToday.length > 0) {
                projectDueToday.push({ kind: 'steps', projectId: p.id, title: pTitle, stepNames: stepsToday, dateISO: todayISO });
            }
            if (stepsTomorrow.length > 0) {
                projectDueTomorrow.push({ kind: 'steps', projectId: p.id, title: pTitle, stepNames: stepsTomorrow, dateISO: tomorrowISO });
            }
        }
    }

    return {
        todayISO,
        tomorrowISO,
        safetyBreaches,
        budgetDueToday,
        budgetDueTomorrow,
        categoryCeilings,
        projectDueToday,
        projectDueTomorrow,
        projectOverdue,
    };
};

const buildBudgetAndProjectsSummaryHtml = (evalResult: ReturnType<typeof evaluateBudgetAndProjectAlertsData>) => {
    const {
        todayISO,
        safetyBreaches,
        budgetDueToday,
        budgetDueTomorrow,
        categoryCeilings = [],
        projectDueToday,
        projectDueTomorrow,
        projectOverdue,
    } = evalResult;

    const blocks = [`<b>CONTRÔLE BUDGET & PROJETS · ${escapeHtml(formatFrDayHeader(todayISO))}</b>`];

    const bLines: string[] = [];
    if (safetyBreaches.length === 0) {
        bLines.push('✓ Seuils de sécurité respectés');
    } else {
        for (const sb of safetyBreaches) {
            bLines.push(
                `! <b>Sous seuil</b> · ${escapeHtml(sb.accountName)} : <b>${escapeHtml(formatEuroSigned(sb.balance))}</b> <i>(seuil ${escapeHtml(formatEuroSigned(sb.safetyAmount))})</i>`
            );
        }
    }

    const totalBudgetOps = budgetDueToday.length + budgetDueTomorrow.length;
    if (totalBudgetOps === 0) {
        bLines.push('— Aucune échéance due (J0 / J+1)');
    } else {
        for (const op of budgetDueToday.slice(0, 5)) {
            const signAmt = op.type === 'income' ? op.amount : (op.type === 'expense' ? -op.amount : op.amount);
            bLines.push(`▸ <b>Auj.</b> · ${escapeHtml(op.description)} · <b>${escapeHtml(formatEuroSigned(signAmt))}</b> <i>(${escapeHtml(op.accountName)})</i>`);
        }
        for (const op of budgetDueTomorrow.slice(0, 5)) {
            const signAmt = op.type === 'income' ? op.amount : (op.type === 'expense' ? -op.amount : op.amount);
            bLines.push(`▸ <b>Demain</b> · ${escapeHtml(op.description)} · <b>${escapeHtml(formatEuroSigned(signAmt))}</b> <i>(${escapeHtml(op.accountName)})</i>`);
        }
    }
    const alertCeilings = (categoryCeilings || []).filter((c) => c.status === 'exceeded' || c.status === 'warning' || c.status === 'fast_pace');
    if (alertCeilings.length > 0) {
        for (const c of alertCeilings.slice(0, 5)) {
            const badge = c.status === 'exceeded' ? 'Dépassé' : (c.status === 'warning' ? 'Bientôt atteint' : 'Rythme élevé');
            bLines.push(
                `! <b>${badge}</b> · ${escapeHtml(c.category)} : <code>${renderBotGaugeBar(c.pct, 6)}</code> <b>${Math.round(c.pct)}%</b> (${escapeHtml(formatEuroSigned(c.spent).replace(/^\+/, ''))} / ${escapeHtml(formatEuroSigned(c.ceiling).replace(/^\+/, ''))})`
            );
        }
    } else if (categoryCeilings.length > 0) {
        bLines.push(`✓ Plafonds : ${categoryCeilings.length} suivi(s) sous contrôle`);
    }
    blocks.push(tgCard('BUDGET & SÉCURITÉ', bLines));

    const pLines: string[] = [];
    if (projectOverdue.length === 0 && projectDueToday.length === 0 && projectDueTomorrow.length === 0) {
        pLines.push('— Aucune échéance immédiate');
    } else {
        for (const o of projectOverdue.slice(0, 4)) {
            pLines.push(`! <b>${escapeHtml(o.label)}</b> · ${escapeHtml(o.title)}`);
        }
        for (const p of projectDueToday.slice(0, 4)) {
            const desc = p.kind === 'steps' ? `${p.title} (${(p.stepNames || []).length} étape(s) : ${(p.stepNames || []).slice(0, 2).join(', ')})` : `${p.title} (${p.progress}%)`;
            pLines.push(`▸ <b>Auj.</b> · ${escapeHtml(desc)}`);
        }
        for (const p of projectDueTomorrow.slice(0, 4)) {
            const desc = p.kind === 'steps' ? `${p.title} (${(p.stepNames || []).length} étape(s) : ${(p.stepNames || []).slice(0, 2).join(', ')})` : `${p.title} (${p.progress}%)`;
            pLines.push(`▸ <b>Demain</b> · ${escapeHtml(desc)}`);
        }
    }
    blocks.push(tgCard('PROJETS & ÉTAPES', pLines));

    return joinTelegramBlocks(blocks);
};

const countTrailingCompletedBeforeMissBriefing = (weekDays: any[], todayISO: string, effectiveStart: string): number => {
    let partial = 0;
    for (let i = weekDays.length - 1; i >= 0; i--) {
        const wd = weekDays[i];
        if (wd.dateStr > todayISO) continue;
        if (effectiveStart && wd.dateStr < effectiveStart) break;
        if (wd.isDone) partial++;
        else if (wd.status === 'deferred' || wd.status === 'missed') break;
    }
    return partial;
};

const calculateHabitStreakBriefing = (habit: any, doneSet: Set<string>, todayISO: string, globalStartDate: string): number => {
    if (doneSet.size === 0) return 0;
    const curEval = evaluateHabitCycleBriefing(habit, doneSet, todayISO, todayISO, globalStartDate);
    const effectiveStart = curEval.effectiveStart;
    if (effectiveStart && todayISO < effectiveStart) return 0;

    if (curEval.catchup) {
        if (curEval.missedCount > 0) {
            return countTrailingCompletedBeforeMissBriefing(curEval.weekDays, todayISO, effectiveStart);
        }
        let streak = curEval.rawDoneCount;
        for (let c = 1; c <= 52; c++) {
            const prevRefISO = addDaysISO(curEval.cycleStart, -((c - 1) * curEval.cycleDays + 1));
            if (effectiveStart && prevRefISO < effectiveStart) break;
            const ev = evaluateHabitCycleBriefing(habit, doneSet, prevRefISO, todayISO, globalStartDate);
            if (ev.targetCount === 0 && ev.rawDoneCount === 0) break;
            if (ev.missedCount === 0) {
                streak += ev.rawDoneCount;
            } else {
                streak += countTrailingCompletedBeforeMissBriefing(ev.weekDays, todayISO, effectiveStart);
                break;
            }
        }
        return streak;
    }

    let streak = doneSet.has(todayISO) ? 1 : 0;
    for (let i = 1; i <= 365; i++) {
        const checkISO = addDaysISO(todayISO, -i);
        if (effectiveStart && checkISO < effectiveStart) break;
        const dayIdx = new Date(`${checkISO}T12:00:00Z`).getUTCDay();
        if (doneSet.has(checkISO)) streak++;
        else if (curEval.scheduledDays.includes(dayIdx)) break;
    }
    return streak;
};

const buildHabitEveningReminderHtml = (params: {
    userId: string;
    timezone: string;
    now: Date;
    eveningConfig: any;
    globalHabitStartDate: string;
    habits: any[];
    habitLogs: any[];
}) => {
    const { userId, timezone, now, eveningConfig, globalHabitStartDate, habits, habitLogs } = params;
    const cfg = normalizeHabitEveningReminder(eveningConfig);
    const todayISO = getLocalDateAndMinutes(now, timezone).dateISO;

    const userHabits = (habits || []).filter(
        (h) => h && !h.is_archived && (!h.user_id || String(h.user_id) === userId)
    );
    const logsByHabit = new Map<string, Set<string>>();
    for (const l of habitLogs || []) {
        if (!l || l.completed === false) continue;
        if (l.user_id && String(l.user_id) !== userId) continue;
        const dISO = resolveDateISOInTZ(l.date, timezone);
        if (!dISO) continue;
        const hk = String(l.habit_id);
        if (!logsByHabit.has(hk)) logsByHabit.set(hk, new Set());
        logsByHabit.get(hk)!.add(dISO);
    }

    const pendingDue: Array<{ name: string; streak: number; cycleDays: number; breaksTonight: boolean }> = [];
    const pendingCatchup: Array<{ name: string; streak: number; cycleDays: number; isLastCycleDay: boolean }> = [];
    let doneTodayCount = 0;
    let totalDueTodayCount = 0;

    for (const h of userHabits) {
        const doneSet = logsByHabit.get(String(h.id)) || new Set<string>();
        if (Array.isArray(h.history)) {
            for (const item of h.history) {
                const ds = resolveDateISOInTZ(item, timezone);
                if (ds) doneSet.add(ds);
            }
        }

        const ev = evaluateHabitCycleBriefing(h, doneSet, todayISO, todayISO, globalHabitStartDate);
        const wdToday = ev.weekDays.find((d) => d.dateStr === todayISO);
        if (!wdToday || !wdToday.isActiveDay) continue;

        if (wdToday.isDone) {
            doneTodayCount += 1;
            if (wdToday.isScheduled || wdToday.isCatchupSlot) totalDueTodayCount += 1;
            continue;
        }

        const isDue = wdToday.status === 'due';
        const isCatchup = wdToday.status === 'catchup';
        if (!isDue && !isCatchup) continue;
        totalDueTodayCount += 1;

        const streak = calculateHabitStreakBriefing(h, doneSet, todayISO, globalHabitStartDate);
        const isLastCycleDay = todayISO === ev.cycleEnd;
        const hasLaterCatchup = ev.catchup && ev.weekDays.some((d) => d.dateStr > todayISO && !d.isScheduled && !d.isDone);
        const breaksTonight = streak > 0 && (!ev.catchup || isLastCycleDay || !hasLaterCatchup);

        if (isDue) {
            pendingDue.push({ name: String(h.name || 'Habitude'), streak, cycleDays: ev.cycleDays, breaksTonight });
        } else {
            pendingCatchup.push({ name: String(h.name || 'Habitude'), streak, cycleDays: ev.cycleDays, isLastCycleDay });
        }
    }

    const activeCatchups = cfg.includeCatchup ? pendingCatchup : [];
    const totalPending = pendingDue.length + activeCatchups.length;
    const shouldSend = totalPending > 0 || !cfg.onlyIfPending;
    const headerDate = formatFrDayHeader(todayISO);

    if (userHabits.length === 0) {
        return {
            shouldSend: !cfg.onlyIfPending,
            message: joinTelegramBlocks([
                `<b>HABITUDES · ${escapeHtml(headerDate)}</b>`,
                tgCard('', ['Aucune habitude active configurée.']),
            ]),
        };
    }

    const donePct = totalDueTodayCount > 0 ? Math.round((doneTodayCount / totalDueTodayCount) * 100) : 100;
    const progressLine = `<code>${renderBotGaugeBar(donePct)}</code> <b>${doneTodayCount}/${totalDueTodayCount}</b> · <i>${totalPending > 0 ? `Reste ${totalPending}` : 'Tout validé'}</i>`;

    if (totalPending === 0) {
        return {
            shouldSend,
            message: joinTelegramBlocks([
                `<b>BILAN HABITUDES · ${escapeHtml(headerDate)}</b>\n${progressLine}`,
                tgCard('', ['✓ Toutes tes habitudes du jour sont validées. Aucune série en danger ce soir.']),
            ]),
        };
    }

    const blocks = [
        `<b>RAPPEL HABITUDES · ${escapeHtml(headerDate)}</b> · <i>${escapeHtml(cfg.time)}</i>\n${progressLine}`,
    ];

    if (pendingDue.length > 0) {
        const dLines: string[] = [];
        for (const item of pendingDue.slice(0, 8)) {
            let meta = '';
            if (cfg.includeStreakRisk && item.streak > 0) {
                meta = item.breaksTonight
                    ? ` — série <b>${item.streak}</b> · <i>risque de casse</i>`
                    : ` — série <b>${item.streak}</b> · <i>cycle ${item.cycleDays} j</i>`;
            }
            dLines.push(`▸ <b>${escapeHtml(item.name)}</b>${meta}`);
        }
        if (pendingDue.length > 8) dLines.push(`<i>+ ${pendingDue.length - 8} autre(s)</i>`);
        blocks.push(tgCard(`À VALIDER AVANT MINUIT (${pendingDue.length})`, dLines));
    }

    if (activeCatchups.length > 0) {
        const cLines: string[] = [];
        for (const item of activeCatchups.slice(0, 6)) {
            const streakPart = cfg.includeStreakRisk && item.streak > 0 ? ` · série <b>${item.streak}</b>` : '';
            const urgencyPart = item.isLastCycleDay ? ' · <b>dernier jour</b>' : ` · cycle ${item.cycleDays} j`;
            cLines.push(`▸ <b>${escapeHtml(item.name)}</b><i>${urgencyPart}</i>${streakPart}`);
        }
        if (activeCatchups.length > 6) cLines.push(`<i>+ ${activeCatchups.length - 6} autre(s)</i>`);
        blocks.push(tgCard(`RATTRAPAGE DISPONIBLE (${activeCatchups.length})`, cLines));
    }

    return { shouldSend, message: joinTelegramBlocks(blocks) };
};

const calculateProjectProgressBot = (objectives: any, fallbackProgress: unknown = 0): number => {
    const items = (Array.isArray(objectives) ? objectives : []).filter(
        (obj) => obj && obj.isBudgetMeta !== true && obj.id !== '__budget_meta__'
    );
    if (items.length === 0) {
        const fb = Number(fallbackProgress);
        return Number.isFinite(fb) ? Math.min(100, Math.max(0, Math.round(fb))) : 0;
    }
    let total = 0;
    const weight = 100 / items.length;
    for (const obj of items) {
        const subs = Array.isArray(obj.subObjectives) ? obj.subObjectives : [];
        if (subs.length > 0) {
            const doneCount = subs.filter((s: any) => s?.completed).length;
            total += (doneCount / subs.length) * weight;
        } else if (obj.completed) {
            total += weight;
        }
    }
    return Math.min(100, Math.max(0, Math.round(total)));
};

const flattenIncompleteProjectSteps = (objectives: any[]) => {
    const out: Array<{ title: string; dueDate: string }> = [];
    for (const obj of Array.isArray(objectives) ? objectives : []) {
        if (!obj || obj.isBudgetMeta === true || obj.id === '__budget_meta__') continue;
        const subs = Array.isArray(obj.subObjectives) ? obj.subObjectives : [];
        if (subs.length > 0) {
            for (const sub of subs) {
                if (!sub || sub.completed) continue;
                const due = String(sub.dueDate || obj.dueDate || '').trim();
                if (/^\d{4}-\d{2}-\d{2}/.test(due)) {
                    out.push({ title: `${obj.title || ''} › ${sub.title || ''}`, dueDate: due.slice(0, 10) });
                }
            }
        } else if (!obj.completed) {
            const due = String(obj.dueDate || '').trim();
            if (/^\d{4}-\d{2}-\d{2}/.test(due)) {
                out.push({ title: String(obj.title || 'Étape'), dueDate: due.slice(0, 10) });
            }
        }
    }
    return out;
};

const buildMorningBriefingHtml = (params: {
    userId: string;
    userEmail: string;
    timezone: string;
    now: Date;
    briefingConfig: any;
    globalHabitStartDate: string;
    categoryBudgets?: Record<string, any>;
    hiddenAccounts?: any[];
    calendarEvents: any[];
    eventParticipants: any[];
    accounts: any[];
    accountShares: any[];
    transactions: any[];
    safetyBases: any[];
    scheduled: any[];
    recurring: any[];
    todos: any[];
    todoLists: any[];
    todoListShares: any[];
    projects: any[];
    projectShares: any[];
    habits: any[];
    habitLogs: any[];
}) => {
    const {
        userId,
        userEmail,
        timezone,
        now,
        briefingConfig,
        globalHabitStartDate,
        categoryBudgets = {},
        hiddenAccounts = [],
        calendarEvents,
        eventParticipants,
        accounts,
        accountShares,
        transactions,
        safetyBases,
        scheduled,
        recurring,
        todos,
        todoLists,
        todoListShares,
        projects,
        projectShares,
        habits,
        habitLogs,
    } = params;

    const cfg = normalizeMorningBriefing(briefingConfig);
    const cleanEmail = normalizeEmail(userEmail);
    const todayISO = getLocalDateAndMinutes(now, timezone).dateISO;
    const yesterdayISO = addDaysISO(todayISO, -1);

    const blocks = [`<b>BRIEFING · ${escapeHtml(formatFrDayHeader(todayISO))}</b>`];

    if (cfg.sections.events) {
        const partsByEv = new Map<string, Array<{ email: string; status: string }>>();
        for (const ep of eventParticipants || []) {
            const k = String(ep.event_id);
            const arr = partsByEv.get(k) || [];
            arr.push({ email: normalizeEmail(ep.user_email), status: String(ep.status || 'pending').toLowerCase() });
            partsByEv.set(k, arr);
        }

        const todayEvents: Array<{ ev: any; isAllDay: boolean; startMs: number; timeLabel: string }> = [];
        for (const ev of calendarEvents || []) {
            const isOwner = String(ev.user_id) === userId;
            const parts = partsByEv.get(String(ev.id)) || [];
            const myPart = cleanEmail ? parts.find((p) => p.email === cleanEmail) : undefined;
            const legacyInvited = Boolean(cleanEmail && hasInvitedEmail(ev.invited_email, cleanEmail));
            if (!isOwner && !myPart && !legacyInvited) continue;
            if (isOwner && String(ev.status || '').toLowerCase() === 'declined') continue;
            if (!isOwner && myPart?.status === 'declined') continue;

            const startDt = ev.start_time ? new Date(String(ev.start_time)) : null;
            if (!startDt || Number.isNaN(startDt.getTime())) continue;
            const startLoc = getLocalDateAndMinutes(startDt, timezone);
            const endDt = ev.end_time ? new Date(String(ev.end_time)) : null;
            const endLoc = endDt && !Number.isNaN(endDt.getTime()) ? getLocalDateAndMinutes(endDt, timezone) : null;

            const coversToday = startLoc.dateISO === todayISO || (
                Boolean(ev.is_all_day) && Boolean(endLoc) && startLoc.dateISO <= todayISO && endLoc!.dateISO >= todayISO
            );
            if (!coversToday) continue;

            todayEvents.push({
                ev,
                isAllDay: Boolean(ev.is_all_day),
                startMs: startDt.getTime(),
                timeLabel: ev.is_all_day
                    ? 'Journée'
                    : (endLoc ? `${startLoc.timeStr}–${endLoc.timeStr}` : startLoc.timeStr),
            });
        }

        todayEvents.sort((a, b) => {
            if (a.isAllDay !== b.isAllDay) return a.isAllDay ? -1 : 1;
            return a.startMs - b.startMs;
        });

        const eLines: string[] = [];
        if (todayEvents.length === 0) {
            eLines.push('— Libre aujourd’hui');
        } else {
            for (const item of todayEvents.slice(0, 8)) {
                eLines.push(`▸ <b>${escapeHtml(item.timeLabel)}</b> · ${escapeHtml(item.ev.title || 'Événement')}`);
            }
            if (todayEvents.length > 8) eLines.push(`<i>+ ${todayEvents.length - 8} autre(s)</i>`);
        }
        blocks.push(tgCard(`AGENDA DU JOUR (${todayEvents.length})`, eLines));
    }

    if (cfg.sections.budget) {
        const sharedAccIds = new Set<string>(
            (accountShares || [])
                .filter((s) => cleanEmail && normalizeEmail(s.user_email) === cleanEmail)
                .map((s) => String(s.account_id))
        );
        const hiddenSet = new Set((hiddenAccounts || []).map(String));
        const accessibleAccounts = (accounts || []).filter(
            (a) => a && a.id !== undefined && (!a.user_id || String(a.user_id) === userId || sharedAccIds.has(String(a.id)))
        ).filter((a) => !hiddenSet.has(String(a.id)));
        const validAccIds = new Set(accessibleAccounts.map((a) => String(a.id)));

        const balByAcc = new Map<string, number>();
        for (const t of transactions || []) {
            const accId = String(t.account_id || t.accountId || '');
            if (!validAccIds.has(accId)) continue;
            const dISO = t.date ? resolveDateISOInTZ(t.date, timezone) : todayISO;
            if (!dISO || dISO > todayISO) continue;
            const amt = parseFloat(String(t.amount ?? 0).replace(',', '.')) || 0;
            const prev = balByAcc.get(accId) || 0;
            if (t.type === 'income') balByAcc.set(accId, prev + amt);
            else if (t.type === 'expense') balByAcc.set(accId, prev - amt);
        }

        const safetyByAcc = new Map<string, number>();
        for (const sb of safetyBases || []) {
            if (!sb || (sb.user_id && String(sb.user_id) !== userId)) continue;
            safetyByAcc.set(String(sb.account_id), Number(sb.amount) || 0);
        }

        const bLines: string[] = [];
        let totalBal = 0;
        if (accessibleAccounts.length === 0) {
            bLines.push('— Aucun compte configuré');
        } else {
            const accRows: string[] = [];
            for (const acc of accessibleAccounts.slice(0, 10)) {
                const bal = Math.round((balByAcc.get(String(acc.id)) || 0) * 100) / 100;
                totalBal = Math.round((totalBal + bal) * 100) / 100;
                const safety = safetyByAcc.get(String(acc.id)) || 0;
                const lowWarn = safety > 0 && bal < safety ? ' <i>(sous seuil)</i>' : '';
                accRows.push(`▪ ${escapeHtml(acc.name || 'Compte')} · <b>${escapeHtml(formatEuroSigned(bal))}</b>${lowWarn}`);
            }
            if (accessibleAccounts.length > 10) {
                for (const acc of accessibleAccounts.slice(10)) {
                    const bal = Math.round((balByAcc.get(String(acc.id)) || 0) * 100) / 100;
                    totalBal = Math.round((totalBal + bal) * 100) / 100;
                }
                accRows.push(`<i>+ ${accessibleAccounts.length - 10} autre(s) compte(s)</i>`);
            }
            bLines.push(`Total · <b>${escapeHtml(formatEuroSigned(totalBal))}</b>`, ...accRows);
        }

        const dueSched = (scheduled || []).filter(
            (s) => validAccIds.has(String(s.account_id || s.accountId)) &&
                String(s.status || '').toLowerCase() === 'pending' &&
                resolveDateISOInTZ(s.date, timezone) <= todayISO
        );
        const dueRec = (recurring || []).filter(
            (r) => validAccIds.has(String(r.account_id || r.accountId)) &&
                r.next_due_date &&
                resolveDateISOInTZ(r.next_due_date, timezone) <= todayISO &&
                (!r.end_date || resolveDateISOInTZ(r.end_date, timezone) >= todayISO)
        );
        const pendingOpsCount = dueSched.length + dueRec.length;
        if (pendingOpsCount > 0) {
            bLines.push(`▸ <i>${pendingOpsCount} opération(s) à valider aujourd’hui</i>`);
        }

        const catEval = evaluateCategoryBudgetCeilingsData({
            userId,
            userEmail: cleanEmail,
            timezone,
            now,
            categoryBudgets,
            hiddenAccounts,
            accounts,
            accountShares,
            transactions,
        });
        const alertCats = catEval.items.filter((c) => c.status === 'exceeded' || c.status === 'warning');
        if (alertCats.length > 0) {
            const catSummary = alertCats
                .slice(0, 3)
                .map((c) => `${c.category} (${Math.round(c.pct)}%)`)
                .join(' · ');
            bLines.push(`! Plafonds : <b>${escapeHtml(catSummary)}</b>`);
        }

        blocks.push(tgCard('BUDGET & COMPTES', bLines));
    }

    const accessibleListIds = new Set<string>(['default']);
    for (const l of todoLists || []) {
        if (String(l.user_id) === userId) accessibleListIds.add(String(l.id));
    }
    if (cleanEmail) {
        for (const sh of todoListShares || []) {
            if (normalizeEmail(sh.user_email) === cleanEmail) accessibleListIds.add(String(sh.list_id));
        }
    }

    const activeTodos = (todos || []).filter((t) => {
        if (!t || t.completed || String(t.status || '').toLowerCase() === 'done') return false;
        const lid = String(t.list_id || t.listId || 'default');
        if (lid === 'default') return String(t.user_id) === userId;
        return accessibleListIds.has(lid);
    });

    const overdueTodos: Array<{ todo: any; dateRef: string }> = [];
    const todayTodos: Array<{ todo: any; schedTime: string }> = [];

    for (const t of activeTodos) {
        const dueStr = t.deadline && /^\d{4}-\d{2}-\d{2}/.test(String(t.deadline).trim())
            ? String(t.deadline).trim().slice(0, 10)
            : '';
        let schedStr = '';
        let schedTime = '';
        if (t.scheduled_date) {
            const rawS = String(t.scheduled_date).trim();
            if (rawS.includes('T') && (rawS.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(rawS))) {
                const dt = new Date(rawS);
                if (!Number.isNaN(dt.getTime())) {
                    const loc = getLocalDateAndMinutes(dt, timezone);
                    schedStr = loc.dateISO;
                    schedTime = loc.timeStr;
                }
            } else if (/^\d{4}-\d{2}-\d{2}/.test(rawS)) {
                schedStr = rawS.slice(0, 10);
            }
        }

        const dates = [dueStr, schedStr].filter(Boolean);
        if (dates.length === 0) continue;
        const isToday = dueStr === todayISO || schedStr === todayISO;
        const older = dates.filter((d) => d < todayISO).sort();
        if (isToday) {
            todayTodos.push({ todo: t, schedTime });
        } else if (older.length > 0) {
            overdueTodos.push({ todo: t, dateRef: older[0] });
        }
    }

    if (cfg.sections.todos) {
        const totalAction = todayTodos.length + overdueTodos.length;
        const tLines: string[] = [];
        if (totalAction === 0) {
            tLines.push('✓ Aucune tâche prévue ou en retard');
        } else {
            for (const item of overdueTodos.slice(0, 5)) {
                tLines.push(`! <b>Retard · ${escapeHtml(toShortDateFr(item.dateRef))}</b> · ${escapeHtml(item.todo.text || 'Tâche')}`);
            }
            for (const item of todayTodos.slice(0, 6)) {
                const tag = item.schedTime ? item.schedTime : 'Auj.';
                tLines.push(`▸ <b>${escapeHtml(tag)}</b> · ${escapeHtml(item.todo.text || 'Tâche')}`);
            }
            const shown = Math.min(overdueTodos.length, 5) + Math.min(todayTodos.length, 6);
            if (totalAction > shown) tLines.push(`<i>+ ${totalAction - shown} autre(s) (${activeTodos.length} actives)</i>`);
        }
        blocks.push(tgCard(`TO-DO DU JOUR (${todayTodos.length} · ${overdueTodos.length} retard)`, tLines, totalAction > 5));
    }

    if (cfg.sections.projects) {
        const finishedSet = new Set(['terminé', 'termine', 'done', 'completed', 'archived', 'archivé', 'archive', 'annulé', 'annule', 'cancelled', 'canceled']);
        const sharedProjIds = new Set<string>(
            (projectShares || [])
                .filter((s) => cleanEmail && normalizeEmail(s.user_email) === cleanEmail)
                .map((s) => String(s.project_id))
        );
        const soonLimitISO = addDaysISO(todayISO, 3);
        const alerts: Array<{ sortDate: string; label: string; title: string; progress?: number; isStep: boolean }> = [];

        for (const p of projects || []) {
            const hasAccess = (!p.user_id || String(p.user_id) === userId || sharedProjIds.has(String(p.id)));
            if (!hasAccess) continue;
            if (finishedSet.has(String(p.status || '').trim().toLowerCase())) continue;

            if (p.deadline && /^\d{4}-\d{2}-\d{2}/.test(String(p.deadline).trim())) {
                const dISO = String(p.deadline).trim().slice(0, 10);
                if (dISO <= soonLimitISO) {
                    const diffDays = Math.round((new Date(`${dISO}T12:00:00Z`).getTime() - new Date(`${todayISO}T12:00:00Z`).getTime()) / 86400_000);
                    const lbl = diffDays < 0 ? `Retard ${Math.abs(diffDays)} j` : (diffDays === 0 ? 'Auj.' : toShortDateFr(dISO));
                    alerts.push({ sortDate: dISO, label: lbl, title: String(p.title || 'Projet'), progress: calculateProjectProgressBot(p.objectives, p.progress), isStep: false });
                }
            }

            for (const step of flattenIncompleteProjectSteps(p.objectives || [])) {
                if (step.dueDate <= soonLimitISO) {
                    const diffDays = Math.round((new Date(`${step.dueDate}T12:00:00Z`).getTime() - new Date(`${todayISO}T12:00:00Z`).getTime()) / 86400_000);
                    const lbl = diffDays < 0 ? `Étape -${Math.abs(diffDays)} j` : (diffDays === 0 ? 'Étape auj.' : `Étape ${toShortDateFr(step.dueDate)}`);
                    alerts.push({ sortDate: step.dueDate, label: lbl, title: `${p.title || 'Projet'} › ${step.title}`, isStep: true });
                }
            }
        }

        alerts.sort((a, b) => a.sortDate.localeCompare(b.sortDate));
        const pLines: string[] = [];
        if (alerts.length === 0) {
            pLines.push('— Aucune échéance sous 3 jours');
        } else {
            for (const a of alerts.slice(0, 7)) {
                const pStr = !a.isStep ? ` · <b>${a.progress}%</b>` : '';
                pLines.push(`▸ <b>${escapeHtml(a.label)}</b> · ${escapeHtml(a.title)}${pStr}`);
            }
            if (alerts.length > 7) pLines.push(`<i>+ ${alerts.length - 7} autre(s)</i>`);
        }
        blocks.push(tgCard(`PROJETS & ÉTAPES (${alerts.length})`, pLines, alerts.length > 5));
    }

    if (cfg.sections.yesterdayRecap) {
        const userHabits = (habits || []).filter(
            (h) => h && !h.is_archived && (!h.user_id || String(h.user_id) === userId)
        );
        const logsByHabit = new Map<string, Set<string>>();
        for (const l of habitLogs || []) {
            if (!l || l.completed === false) continue;
            if (l.user_id && String(l.user_id) !== userId) continue;
            const dISO = resolveDateISOInTZ(l.date, timezone);
            if (!dISO) continue;
            const hk = String(l.habit_id);
            if (!logsByHabit.has(hk)) logsByHabit.set(hk, new Set());
            logsByHabit.get(hk)!.add(dISO);
        }

        const missedHabits: Array<{ name: string; reason: string }> = [];
        const deferredHabits: Array<{ name: string; cycleDays: number }> = [];
        let yesterdayDone = 0;
        let yesterdayTotal = 0;
        let todayDueCount = 0;
        let todayCatchupCount = 0;

        for (const h of userHabits) {
            const doneSet = logsByHabit.get(String(h.id)) || new Set<string>();
            if (Array.isArray(h.history)) {
                for (const item of h.history) {
                    const ds = resolveDateISOInTZ(item, timezone);
                    if (ds) doneSet.add(ds);
                }
            }

            const evalToday = evaluateHabitCycleBriefing(h, doneSet, todayISO, todayISO, globalHabitStartDate);
            const wdToday = evalToday.weekDays.find((d) => d.dateStr === todayISO);
            if (wdToday && wdToday.isActiveDay && (wdToday.isScheduled || wdToday.isCatchupSlot || wdToday.isDone)) {
                todayDueCount += 1;
                if (wdToday.isCatchupSlot && !wdToday.isScheduled) todayCatchupCount += 1;
            }

            const sameCycle = yesterdayISO >= evalToday.cycleStart && yesterdayISO <= evalToday.cycleEnd;
            const evalYest = sameCycle
                ? evalToday
                : evaluateHabitCycleBriefing(h, doneSet, yesterdayISO, todayISO, globalHabitStartDate);
            const wdYest = evalYest.weekDays.find((d) => d.dateStr === yesterdayISO);
            if (!wdYest || !wdYest.isActiveDay) continue;
            if (!(wdYest.isScheduled || wdYest.isCatchupSlot || wdYest.isDone)) continue;

            yesterdayTotal += 1;
            if (wdYest.isDone || wdYest.status === 'compensated') {
                yesterdayDone += 1;
            } else if (wdYest.status === 'deferred') {
                const pendingSlots = sameCycle ? evalToday.catchupPendingCount : evalYest.catchupPendingCount;
                if (pendingSlots > 0) {
                    deferredHabits.push({ name: String(h.name || 'Habitude'), cycleDays: evalToday.cycleDays });
                } else {
                    missedHabits.push({ name: String(h.name || 'Habitude'), reason: 'fin de cycle' });
                }
            } else {
                missedHabits.push({ name: String(h.name || 'Habitude'), reason: evalYest.catchup ? 'non rattrapable' : 'fixe' });
            }
        }

        const yesterdayTodosUnfinished = overdueTodos.filter((o) => o.dateRef === yesterdayISO);
        const yLines: string[] = [];
        yLines.push(`▪ Tâches non bouclées : <b>${yesterdayTodosUnfinished.length}</b> <i>(${overdueTodos.length} en retard)</i>`);

        if (userHabits.length === 0) {
            yLines.push('▪ Habitudes : aucune active');
        } else {
            const yRate = yesterdayTotal > 0 ? Math.round((yesterdayDone / yesterdayTotal) * 100) : 100;
            yLines.push(`▪ Habitudes : <code>${renderBotGaugeBar(yRate, 6)}</code> <b>${yesterdayDone}/${yesterdayTotal}</b>`);
            for (const m of missedHabits.slice(0, 5)) {
                yLines.push(`  ✕ Ratée : <b>${escapeHtml(m.name)}</b> <i>(${escapeHtml(m.reason)})</i>`);
            }
            for (const df of deferredHabits.slice(0, 5)) {
                yLines.push(`  → Reportée : <b>${escapeHtml(df.name)}</b> <i>(cycle ${df.cycleDays} j)</i>`);
            }
            const catchupNote = todayCatchupCount > 0 ? ` <i>(${todayCatchupCount} rattrapage)</i>` : '';
            yLines.push(`▪ Prévues aujourd’hui : <b>${todayDueCount}</b>${catchupNote}`);
        }
        blocks.push(tgCard(`BILAN D’HIER · ${toShortDateFr(yesterdayISO)}`, yLines, missedHabits.length + deferredHabits.length > 3));
    }

    if (blocks.length === 1) {
        blocks.push(tgCard('', ['Aucune section activée dans Paramètres → Briefing Matinal.']));
    }

    return joinTelegramBlocks(blocks);
};

const hasInvitedEmail = (invitedStr: unknown, targetEmail: string): boolean => {
    if (!invitedStr || !targetEmail) return false;
    return String(invitedStr)
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .includes(targetEmail);
};

async function fetchAllTransactions(supabaseAdmin: any, accountIds?: Array<string | number>) {
    const cleanIds = Array.isArray(accountIds) ? accountIds.map((x) => x).filter((x) => x !== null && x !== undefined && x !== '') : null;
    if (cleanIds && cleanIds.length === 0) return { data: [] };

    const all: any[] = [];
    const pageSize = 1000;
    let from = 0;
    while (all.length < 100_000) {
        let query = supabaseAdmin
            .from('transactions')
            .select('id, account_id, amount, type, date, category, description, archived')
            .order('id', { ascending: true })
            .range(from, from + pageSize - 1);
        if (cleanIds && cleanIds.length > 0) {
            query = query.in('account_id', cleanIds);
        }
        const { data, error } = await query;
        if (error) {
            console.error('fetchAllTransactions error:', error.message);
            break;
        }
        if (!data || data.length === 0) break;
        all.push(...data);
        from += data.length;
    }
    return { data: all };
}

const buildWeeklyReviewHtml = (params: {
    userId: string;
    userEmail: string;
    timezone: string;
    now: Date;
    weeklyConfig: any;
    globalHabitStartDate: string;
    categoryBudgets?: Record<string, any>;
    hiddenAccounts?: any[];
    accounts: any[];
    accountShares: any[];
    transactions: any[];
    habits: any[];
    habitLogs: any[];
    todos: any[];
    todoLists: any[];
    todoListShares: any[];
    projects: any[];
    projectShares: any[];
    calendarEvents: any[];
    eventParticipants: any[];
}) => {
    const {
        userId,
        userEmail,
        timezone,
        now,
        weeklyConfig,
        globalHabitStartDate,
        categoryBudgets = {},
        hiddenAccounts = [],
        accounts,
        accountShares,
        transactions,
        habits,
        habitLogs,
        todos,
        todoLists,
        todoListShares,
        projects,
        projectShares,
        calendarEvents,
        eventParticipants,
    } = params;

    const cfg = normalizeWeeklyReview(weeklyConfig);
    const cleanEmail = normalizeEmail(userEmail);
    const todayISO = getLocalDateAndMinutes(now, timezone).dateISO;
    const weekStartISO = addDaysISO(todayISO, -6);
    const nextWeekEndISO = addDaysISO(todayISO, 7);

    const blocks = [
        `<b>BILAN DE LA SEMAINE · ${escapeHtml(toShortDateFr(weekStartISO))} – ${escapeHtml(toShortDateFr(todayISO))}</b>`,
    ];

    if (cfg.sections.budget) {
        const sharedAccIds = new Set<string>(
            (accountShares || [])
                .filter((s) => cleanEmail && normalizeEmail(s.user_email) === cleanEmail)
                .map((s) => String(s.account_id))
        );
        const hiddenSet = new Set((hiddenAccounts || []).map(String));
        const accessibleAccs = (accounts || []).filter(
            (a) => a && a.id !== undefined && (!a.user_id || String(a.user_id) === userId || sharedAccIds.has(String(a.id)))
        );
        const visibleAccs = accessibleAccs.filter((a) => !hiddenSet.has(String(a.id)));
        const validIds = new Set((visibleAccs.length > 0 ? visibleAccs : accessibleAccs).map((a) => String(a.id)));

        let weekIncome = 0;
        let weekExpense = 0;
        const catSpentMap = new Map<string, number>();
        for (const t of transactions || []) {
            if (!t) continue;
            const aid = String(t.account_id || t.accountId || '');
            if (validIds.size > 0 && !validIds.has(aid)) continue;
            if (isInternalTransferTx(t)) continue;
            const dISO = resolveDateISOInTZ(t.date, timezone);
            if (!dISO || dISO < weekStartISO || dISO > todayISO) continue;
            const amt = Number(t.amount) || 0;
            if (amt <= 0) continue;
            if (t.type === 'income') weekIncome += amt;
            else if (t.type === 'expense') {
                weekExpense += amt;
                const cat = resolveBotCategoryLabel(t.category, 'expense');
                catSpentMap.set(cat, (catSpentMap.get(cat) || 0) + amt);
            }
        }
        const net = Math.round((weekIncome - weekExpense) * 100) / 100;
        const topCats = Array.from(catSpentMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3);

        const bLines: string[] = [];
        bLines.push(`▪ Net 7 j : <b>${escapeHtml(formatEuroSigned(net))}</b>`);
        bLines.push(`▪ Entrées <b>${escapeHtml(formatEuroSigned(weekIncome))}</b> · Sorties <b>${escapeHtml(formatEuroSigned(-weekExpense))}</b>`);
        if (topCats.length > 0) {
            bLines.push(`▪ Top : ${topCats.map(([c, a]) => `${escapeHtml(c)} (<b>${escapeHtml(formatEuroSigned(a).replace(/^\+/, ''))}</b>)`).join(' · ')}`);
        }

        const catEval = evaluateCategoryBudgetCeilingsData({
            userId,
            userEmail: cleanEmail,
            timezone,
            now,
            categoryBudgets,
            hiddenAccounts,
            accounts,
            accountShares,
            transactions,
        });
        const alertCats = catEval.items.filter((c) => c.status === 'exceeded' || c.status === 'warning' || c.status === 'fast_pace');
        if (alertCats.length > 0) {
            bLines.push(`! Plafonds : ${alertCats.slice(0, 3).map((c) => `<b>${escapeHtml(c.category)}</b> (${Math.round(c.pct)}%)`).join(' · ')}`);
        } else if (catEval.items.length > 0) {
            bLines.push(`✓ Plafonds : tous sous contrôle (${catEval.items.length})`);
        }
        blocks.push(tgCard('BUDGET 7 JOURS', bLines));
    }

    if (cfg.sections.habits) {
        const userHabits = (habits || []).filter((h) => h && !h.is_archived && (!h.user_id || String(h.user_id) === userId));
        const logsByHabit = new Map<string, Set<string>>();
        for (const l of habitLogs || []) {
            if (!l || l.completed === false) continue;
            if (l.user_id && String(l.user_id) !== userId) continue;
            const dISO = resolveDateISOInTZ(l.date, timezone);
            if (!dISO) continue;
            const hk = String(l.habit_id);
            if (!logsByHabit.has(hk)) logsByHabit.set(hk, new Set());
            logsByHabit.get(hk)!.add(dISO);
        }
        let doneSlots = 0;
        let scheduledSlots = 0;
        const streakRanking: Array<{ name: string; streak: number }> = [];
        for (const h of userHabits) {
            const doneSet = logsByHabit.get(String(h.id)) || new Set<string>();
            const ev = evaluateHabitCycleBriefing(h, doneSet, todayISO, todayISO, globalHabitStartDate);
            for (const wd of ev.weekDays || []) {
                if (!wd.isActiveDay || wd.dateStr < weekStartISO || wd.dateStr > todayISO) continue;
                if (wd.isScheduled || wd.isDone) {
                    if (wd.isDone || wd.status === 'compensated') doneSlots += 1;
                    scheduledSlots += 1;
                }
            }
            streakRanking.push({
                name: String(h.name || 'Habitude'),
                streak: calculateHabitStreakBriefing(h, doneSet, todayISO, globalHabitStartDate),
            });
        }
        streakRanking.sort((a, b) => b.streak - a.streak);
        const rate = scheduledSlots > 0 ? Math.round((doneSlots / scheduledSlots) * 100) : 0;

        const hLines: string[] = [];
        if (userHabits.length === 0) {
            hLines.push('— Aucune habitude active suivie');
        } else {
            hLines.push(`<code>${renderBotGaugeBar(rate)}</code> <b>${rate}%</b> <i>(${doneSlots}/${scheduledSlots})</i>`);
            const best = streakRanking.filter((s) => s.streak > 0).slice(0, 3);
            if (best.length > 0) {
                hLines.push(`▪ Séries : ${best.map((b) => `<b>${escapeHtml(b.name)}</b> (${b.streak} j)`).join(' · ')}`);
            }
        }
        blocks.push(tgCard('HABITUDES', hLines));
    }

    if (cfg.sections.todos) {
        const accessibleListIds = new Set<string>(['default']);
        for (const l of todoLists || []) if (String(l.user_id) === userId) accessibleListIds.add(String(l.id));
        if (cleanEmail) {
            for (const sh of todoListShares || []) if (normalizeEmail(sh.user_email) === cleanEmail) accessibleListIds.add(String(sh.list_id));
        }
        const activeTodos = (todos || []).filter((t) => {
            if (!t || t.completed || String(t.status || '').toLowerCase() === 'done') return false;
            const lid = String(t.list_id || t.listId || 'default');
            if (lid === 'default') return String(t.user_id) === userId;
            return accessibleListIds.has(lid);
        });
        const overdue = activeTodos.filter((t) => t.deadline && /^\d{4}-\d{2}-\d{2}/.test(String(t.deadline)) && String(t.deadline).slice(0, 10) < todayISO);
        const nextWeek = activeTodos.filter((t) => t.deadline && /^\d{4}-\d{2}-\d{2}/.test(String(t.deadline)) && String(t.deadline).slice(0, 10) >= todayISO && String(t.deadline).slice(0, 10) <= nextWeekEndISO);
        const highPri = activeTodos.filter((t) => t.priority === 'high');

        const tLines: string[] = [];
        tLines.push(`▪ Retards : <b>${overdue.length}</b> · À boucler (7 j) : <b>${nextWeek.length}</b>`);
        const focus = [...overdue, ...highPri.filter((h) => !overdue.includes(h)), ...nextWeek.filter((n) => !overdue.includes(n) && !highPri.includes(n))].slice(0, 4);
        for (const t of focus) {
            const dl = t.deadline ? ` <i>(${toShortDateFr(String(t.deadline).slice(0, 10))})</i>` : '';
            tLines.push(`▸ ${escapeHtml(t.text || 'Tâche')}${dl}`);
        }
        blocks.push(tgCard(`TO-DO (${activeTodos.length} actives)`, tLines));
    }

    if (cfg.sections.projects) {
        const finishedSet = new Set(['terminé', 'termine', 'done', 'completed', 'archived', 'archivé', 'archive', 'annulé', 'annule', 'cancelled', 'canceled']);
        const sharedProjIds = new Set<string>(
            (projectShares || []).filter((s) => cleanEmail && normalizeEmail(s.user_email) === cleanEmail).map((s) => String(s.project_id))
        );
        const activeProjects = (projects || []).filter((p) => (!p.user_id || String(p.user_id) === userId || sharedProjIds.has(String(p.id))) && !finishedSet.has(String(p.status || '').trim().toLowerCase()));
        const upcomingDeadlines: string[] = [];
        for (const p of activeProjects) {
            if (p.deadline && /^\d{4}-\d{2}-\d{2}/.test(String(p.deadline)) && String(p.deadline).slice(0, 10) <= nextWeekEndISO) {
                upcomingDeadlines.push(`${p.title || 'Projet'} (${toShortDateFr(String(p.deadline).slice(0, 10))})`);
            }
            for (const step of flattenIncompleteProjectSteps(p.objectives || [])) {
                if (step.dueDate <= nextWeekEndISO) upcomingDeadlines.push(`${p.title || 'Projet'} › ${step.title} (${toShortDateFr(step.dueDate)})`);
            }
        }
        const pLines: string[] = [];
        if (activeProjects.length === 0) {
            pLines.push('— Aucun projet actif');
        } else {
            for (const p of activeProjects.slice(0, 4)) {
                const prog = calculateProjectProgressBot(p.objectives, p.progress);
                pLines.push(`▸ <b>${escapeHtml(p.title || 'Projet')}</b>\n  <code>${renderBotGaugeBar(prog, 8)}</code> <b>${prog}%</b>`);
            }
            if (upcomingDeadlines.length > 0) pLines.push(`▪ Échéances 7 j : ${upcomingDeadlines.slice(0, 3).map(escapeHtml).join(' · ')}`);
        }
        blocks.push(tgCard(`PROJETS ACTIFS (${activeProjects.length})`, pLines));
    }

    if (cfg.sections.nextWeek) {
        const partsByEv = new Map<string, Array<{ email: string; status: string }>>();
        for (const ep of eventParticipants || []) {
            const k = String(ep.event_id);
            const arr = partsByEv.get(k) || [];
            arr.push({ email: normalizeEmail(ep.user_email), status: String(ep.status || 'pending').toLowerCase() });
            partsByEv.set(k, arr);
        }
        const nextEvs: Array<{ ms: number; dateLabel: string; timeLabel: string; title: string }> = [];
        for (const ev of calendarEvents || []) {
            const isOwner = String(ev.user_id) === userId;
            const parts = partsByEv.get(String(ev.id)) || [];
            const myPart = cleanEmail ? parts.find((p) => p.email === cleanEmail) : undefined;
            const legacyInv = Boolean(cleanEmail && hasInvitedEmail(ev.invited_email, cleanEmail));
            if (!isOwner && !myPart && !legacyInv) continue;
            if (isOwner && String(ev.status || '').toLowerCase() === 'declined') continue;
            if (!isOwner && myPart?.status === 'declined') continue;
            const sDt = ev.start_time ? new Date(String(ev.start_time)) : null;
            if (!sDt || Number.isNaN(sDt.getTime())) continue;
            const sLoc = getLocalDateAndMinutes(sDt, timezone);
            if (sLoc.dateISO <= todayISO || sLoc.dateISO > nextWeekEndISO) continue;
            nextEvs.push({ ms: sDt.getTime(), dateLabel: toShortDateFr(sLoc.dateISO), timeLabel: ev.is_all_day ? 'Journée' : sLoc.timeStr, title: String(ev.title || 'Événement') });
        }
        nextEvs.sort((a, b) => a.ms - b.ms);
        const eLines: string[] = [];
        if (nextEvs.length === 0) eLines.push('— Aucun événement sur les 7 prochains jours');
        else for (const ev of nextEvs.slice(0, 6)) eLines.push(`▸ <b>${escapeHtml(ev.dateLabel)} ${escapeHtml(ev.timeLabel)}</b> · ${escapeHtml(ev.title)}`);
        blocks.push(tgCard(`SEMAINE À VENIR (${nextEvs.length} RDV)`, eLines));
    }

    if (blocks.length === 1) blocks.push(tgCard('', ['Aucune section activée dans Paramètres → Bilan Hebdomadaire.']));
    return joinTelegramBlocks(blocks);
};

async function sendTelegramMessage(
    botToken: string,
    chatId: string,
    htmlText: string,
    extra: Record<string, unknown> = {}
) {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            chat_id: chatId,
            text: htmlText,
            parse_mode: 'HTML',
            disable_web_page_preview: true,
            ...extra,
        }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok || !payload?.ok) {
        const desc = String(payload?.description || `HTTP ${res.status}`);
        return { ok: false, status: res.status, description: desc };
    }
    return { ok: true, status: res.status, description: 'OK' };
}

async function editTelegramMessage(
    botToken: string,
    chatId: string,
    messageId: number,
    htmlText: string,
    replyMarkup: Record<string, unknown> | null = { inline_keyboard: [] }
) {
    const body: Record<string, unknown> = {
        chat_id: chatId,
        message_id: messageId,
        text: htmlText,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
    };
    if (replyMarkup !== undefined && replyMarkup !== null) {
        body.reply_markup = replyMarkup;
    }
    const res = await fetch(`https://api.telegram.org/bot${botToken}/editMessageText`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
    return res.ok;
}

async function answerCallbackQuery(botToken: string, callbackQueryId: string, text = '') {
    await fetch(`https://api.telegram.org/bot${botToken}/answerCallbackQuery`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            callback_query_id: callbackQueryId,
            ...(text ? { text: text.slice(0, 180) } : {}),
        }),
    }).catch(() => {});
}

async function deriveWebhookSecret(botToken: string, seed: string): Promise<string> {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
        'raw',
        enc.encode(botToken),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
    );
    const sig = await crypto.subtle.sign('HMAC', key, enc.encode(seed || 'thuban-webhook-v1'));
    return Array.from(new Uint8Array(sig))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 48);
}

const DEFAULT_BOT_EXPENSE_CATEGORIES = [
    'Courses & Supermarché', 'Restaurants & Gastronomie', 'Fast-food & Livraison (UberEats, Deliveroo)',
    'Cafés, Bars & Soirées', 'Boulangerie & Commerces de bouche', 'Carburant & Énergie', 'VTC & Taxi',
    'Transports en commun (Métro, Bus, Train)', 'Péages & Parking', 'Loyer & Charges', 'Électricité & Gaz',
    'Internet, Fibre & Box', 'Forfait mobile', 'Logiciels, Cloud & Outils pro', 'Streaming vidéo (Netflix, Disney+, Prime)',
    'Streaming musique (Spotify, Deezer, Apple)', 'Pharmacie & Médicaments', 'Médecin généraliste & Spécialiste',
    'Soins dentaires & Orthodontie', 'Coiffeur, Barbier & Esthétique', 'Vêtements, Mode & Chaussures',
    'High-Tech, Informatique & Téléphonie', 'Cadeaux, Anniversaires & Fêtes', 'Salle de sport & Fitness',
    'Vacances, Hôtels & Billets de voyage', 'Impôt sur le revenu', 'Taxes diverses',
    'Frais bancaires, Cartes & Cotisations', 'Autre dépense',
];

const DEFAULT_BOT_INCOME_CATEGORIES = [
    'Salaire principal', "Salaire secondaire / Job d'appoint", 'Revenus Freelance / Micro-entreprise',
    'Primes, Bonus & 13ème mois', 'Heures supplémentaires & Astreintes', 'CAF & Allocations familiales',
    'APL & Aides au logement', "Ventes d'occasion (Vinted, Leboncoin, eBay)",
    'Remboursements divers (Amis, Achats annulés)', 'Revenus locatifs & Airbnb',
    "Dividendes d'actions & Intérêts livrets", 'Autre revenu',
];

const BOT_EXPENSE_KEYWORDS = [
    { keys: ['carrefour', 'leclerc', 'auchan', 'lidl', 'intermarche', 'monoprix', 'franprix', 'picard', 'course', 'courses', 'supermarche'], match: 'courses' },
    { keys: ['boulangerie', 'pain', 'croissant', 'patisserie'], match: 'boulangerie' },
    { keys: ['mcdo', 'kfc', 'burger', 'pizza', 'kebab', 'tacos', 'uber eats', 'ubereats', 'deliveroo', 'fast food', 'snack', 'sandwich'], match: 'fast-food' },
    { keys: ['resto', 'restaurant', 'brasserie', 'sushi', 'bistro', 'diner', 'dejeuner'], match: 'restaurants' },
    { keys: ['cafe', 'starbucks', 'bar', 'verre', 'biere', 'soiree'], match: 'cafes' },
    { keys: ['essence', 'gazole', 'diesel', 'total', 'shell', 'carburant', 'plein', 'electrique', 'recharge'], match: 'carburant' },
    { keys: ['uber', 'bolt', 'taxi', 'vtc', 'heetch'], match: 'vtc' },
    { keys: ['sncf', 'tgv', 'train', 'metro', 'ratp', 'navigo', 'bus', 'tram', 'billet'], match: 'transports' },
    { keys: ['peage', 'vinci', 'parking', 'stationnement'], match: 'peages' },
    { keys: ['loyer', 'bail', 'charges'], match: 'loyer' },
    { keys: ['edf', 'engie', 'electricite', 'gaz'], match: 'electricite' },
    { keys: ['fibre', 'box', 'internet', 'freebox', 'livebox', 'bbox'], match: 'internet' },
    { keys: ['forfait', 'mobile', 'sfr', 'orange', 'bouygues', 'sosh', 'red'], match: 'mobile' },
    { keys: ['netflix', 'disney', 'prime video', 'canal', 'youtube'], match: 'streaming video' },
    { keys: ['spotify', 'deezer', 'apple music'], match: 'streaming musique' },
    { keys: ['chatgpt', 'openai', 'claude', 'adobe', 'figma', 'notion', 'supabase', 'vercel', 'cloud', 'logiciel', 'saas', 'hebergement', 'domaine'], match: 'logiciels' },
    { keys: ['pharmacie', 'doliprane', 'medicament'], match: 'pharmacie' },
    { keys: ['medecin', 'docteur', 'generaliste', 'specialiste', 'consultation'], match: 'medecin' },
    { keys: ['dentiste', 'orthodontie'], match: 'soins dentaires' },
    { keys: ['coiffeur', 'barbier', 'coupe'], match: 'coiffeur' },
    { keys: ['zara', 'nike', 'adidas', 'vetement', 'chaussure', 'pull', 'pantalon'], match: 'vetements' },
    { keys: ['apple', 'amazon', 'fnac', 'darty', 'pc', 'telephone', 'cable', 'clavier'], match: 'high-tech' },
    { keys: ['cadeau', 'anniversaire', 'fleur'], match: 'cadeaux' },
    { keys: ['sport', 'salle', 'basic fit', 'fitness', 'muscu'], match: 'salle de sport' },
    { keys: ['hotel', 'airbnb', 'avion', 'vol', 'vacances', 'voyage'], match: 'vacances' },
    { keys: ['impot', 'urssaf', 'fisc', 'taxe', 'amende'], match: 'impot' },
    { keys: ['banque', 'frais bancaire', 'cotisation', 'carte'], match: 'frais bancaires' },
];

const BOT_INCOME_KEYWORDS = [
    { keys: ['freelance', 'client', 'facture', 'mission', 'prestation', 'devis', 'virement client', 'ca'], match: 'freelance' },
    { keys: ['salaire', 'paie', 'fiche de paie'], match: 'salaire principal' },
    { keys: ['prime', 'bonus', '13eme'], match: 'primes' },
    { keys: ['caf', 'allocation'], match: 'caf' },
    { keys: ['apl'], match: 'apl' },
    { keys: ['vinted', 'leboncoin', 'ebay', 'vente'], match: 'occasion' },
    { keys: ['remboursement', 'ami', 'cpam', 'mutuelle'], match: 'remboursements' },
    { keys: ['loyer recu', 'airbnb', 'locatif'], match: 'locatifs' },
    { keys: ['dividende', 'interet', 'livret'], match: 'dividendes' },
];

const BOT_NOTE_COLORS = [
    { id: 'bg-gray-100', label: 'Neutre' },
    { id: 'bg-yellow-100', label: 'Ambre' },
    { id: 'bg-blue-100', label: 'Bleu' },
    { id: 'bg-green-100', label: 'Émeraude' },
    { id: 'bg-red-100', label: 'Rubis' },
    { id: 'bg-purple-100', label: 'Violet' },
];

const parseBotAmountInput = (rawText: string): number | null => {
    const str = String(rawText ?? '').trim();
    if (!str) return null;
    const match = str.match(/(-?\d{1,3}(?:[\s\u00A0]\d{3})*(?:[.,]\d{1,2})?|-?\d+(?:[.,]\d{1,2})?)\s*(?:€|eur|euros?|balles?)?/i);
    if (!match) return null;
    const numeric = Number(match[1].replace(/[\s\u00A0]/g, '').replace(',', '.'));
    if (!Number.isFinite(numeric) || numeric <= 0) return null;
    return Math.round(numeric * 100) / 100;
};

const extractBotAmountAndLabel = (rawText: string) => {
    const str = String(rawText ?? '').trim();
    if (!str) return { amount: null as number | null, description: '' };

    const masked = str
        .replace(/\b(?:[01]?\d|2[0-3])\s*(?:h|:)\s*(?:[0-5]\d|\d)?\b/gi, (m) => ' '.repeat(m.length))
        .replace(/\b\d{1,2}[/-]\d{1,2}(?:[/-]20\d{2})?\b/g, (m) => ' '.repeat(m.length))
        .replace(/\b20\d{2}-\d{2}-\d{2}\b/g, (m) => ' '.repeat(m.length));

    const match = masked.match(/(?:^|\s)(-?\d{1,3}(?:[\s\u00A0]\d{3})*(?:[.,]\d{1,2})?|-?\d+(?:[.,]\d{1,2})?)\s*(?:€|eur|euros?|balles?)?(?=\s|$|[.,!?])/i);
    if (!match) return { amount: null as number | null, description: str };
    const numeric = Number(match[1].replace(/[\s\u00A0]/g, '').replace(',', '.'));
    if (!Number.isFinite(numeric) || numeric <= 0) return { amount: null as number | null, description: str };

    const before = str.slice(0, match.index).trim();
    const after = str.slice((match.index || 0) + match[0].length).trim();
    let combined = `${before} ${after}`.trim()
        .replace(/^(?:pour|de|du|des|d['’]|chez|au|aux|a|à|en|dans|sur)\s+/i, '')
        .replace(/^(?:un|une|des|le|la|l['’])\s+/i, '')
        .replace(/\s+(?:pour|de|du|d['’]|chez|au|aux|a|à|en)$/i, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
    if (combined) combined = combined.charAt(0).toUpperCase() + combined.slice(1);
    return { amount: Math.round(numeric * 100) / 100, description: combined };
};

const parseBotTimeInput = (rawText: string): string | null => {
    const str = String(rawText ?? '').trim().toLowerCase();
    const m = str.match(/\b([01]?\d|2[0-3])\s*(?:h|:)\s*([0-5]\d|\d)?\b/);
    if (!m) return null;
    return `${String(Number(m[1])).padStart(2, '0')}:${String(m[2] !== undefined ? Number(m[2]) : 0).padStart(2, '0')}`;
};

const FR_BOT_WEEKDAY_MAP: Record<string, number> = {
    dimanche: 0,
    lundi: 1,
    mardi: 2,
    mercredi: 3,
    jeudi: 4,
    vendredi: 5,
    samedi: 6,
};

const parseBotDateInput = (rawText: string, todayISO: string, tomorrowISO: string): string | null => {
    const raw = String(rawText ?? '').trim();
    const norm = normalizeSearch(raw);
    if (!norm) return null;
    if (/\b(?:apres[- ]demain)\b/.test(norm)) return addDaysISO(todayISO, 2);
    if (/\b(?:aujourd'hui|aujourdhui|auj|ce soir)\b/.test(norm)) return todayISO;
    if (/\b(?:demain)\b/.test(norm)) return tomorrowISO || addDaysISO(todayISO, 1);

    const isoMatch = raw.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
    if (isoMatch) {
        const y = Number(isoMatch[1]);
        const mo = Number(isoMatch[2]);
        const d = Number(isoMatch[3]);
        const dt = new Date(Date.UTC(y, mo - 1, d));
        if (!Number.isNaN(dt.getTime()) && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d) {
            return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
        }
    }

    const frMatch = raw.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](20\d{2}))?\b/);
    if (frMatch) {
        const d = Number(frMatch[1]);
        const mo = Number(frMatch[2]);
        const baseYear = Number(todayISO.slice(0, 4));
        const y = frMatch[3] ? Number(frMatch[3]) : baseYear;
        const dt = new Date(Date.UTC(y, mo - 1, d));
        if (!Number.isNaN(dt.getTime()) && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d) {
            let cand = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            if (!frMatch[3] && cand < todayISO) {
                cand = `${y + 1}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            }
            return cand;
        }
    }

    const wdMatch = norm.match(/\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)(?:\s+prochain)?\b/);
    if (wdMatch && /^\d{4}-\d{2}-\d{2}$/.test(String(todayISO || ''))) {
        const targetDow = FR_BOT_WEEKDAY_MAP[wdMatch[1]];
        const [ty, tm, td] = todayISO.split('-').map(Number);
        const todayDow = new Date(Date.UTC(ty, tm - 1, td)).getUTCDay();
        let delta = (targetDow - todayDow + 7) % 7;
        if (delta === 0) delta = 7;
        return addDaysISO(todayISO, delta);
    }

    return null;
};

const stripBotDateAndTime = (rawText: string): string =>
    String(rawText ?? '')
        .replace(/\b(?:aujourd['’]?hui|auj|demain|apr[eè]s[- ]demain|ce soir)\b/gi, '')
        .replace(/\b(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)(?:\s+prochain)?\b/gi, '')
        .replace(/\b20\d{2}-\d{2}-\d{2}\b/g, '')
        .replace(/\b\d{1,2}[/-]\d{1,2}(?:[/-]20\d{2})?\b/g, '')
        .replace(/\b(?:[01]?\d|2[0-3])\s*(?:h|:)\s*(?:[0-5]\d|\d)?\b/gi, '')
        .replace(/\b(?:a|à|pour|le)\s*$/i, '')
        .replace(/\s{2,}/g, ' ')
        .trim();

const suggestBotCategories = (description: string, userCategories: string[] | undefined, txType: string): string[] => {
    const fallback = txType === 'income' ? DEFAULT_BOT_INCOME_CATEGORIES : DEFAULT_BOT_EXPENSE_CATEGORIES;
    const pool = Array.isArray(userCategories) && userCategories.length > 0 ? [...userCategories] : [...fallback];
    const normDesc = normalizeSearch(description);
    if (!normDesc) return pool;

    const rules = txType === 'income' ? BOT_INCOME_KEYWORDS : BOT_EXPENSE_KEYWORDS;
    const hints: string[] = [];
    for (const rule of rules) {
        if (rule.keys.some((k) => normDesc.includes(normalizeSearch(k)))) {
            hints.push(normalizeSearch(rule.match));
        }
    }
    const words = normDesc.split(/\s+/).filter((w) => w.length >= 3);

    const scored = pool.map((cat, idx) => {
        const normCat = normalizeSearch(cat);
        let score = 0;
        for (const h of hints) if (normCat.includes(h)) score += 100;
        for (const w of words) if (normCat.includes(w)) score += 40;
        return { cat, idx, score };
    });
    scored.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.idx - b.idx));
    return scored.map((s) => s.cat);
};

const isNearEditOne = (a: string, b: string): boolean => {
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 4) return false;
    let i = 0;
    let j = 0;
    let diffs = 0;
    while (i < a.length && j < b.length) {
        if (a[i] === b[j]) {
            i++;
            j++;
        } else {
            diffs++;
            if (diffs > 1) return false;
            if (a.length > b.length) i++;
            else if (b.length > a.length) j++;
            else {
                i++;
                j++;
            }
        }
    }
    if (i < a.length || j < b.length) diffs++;
    return diffs <= 1;
};

const matchBotItemsByQuery = <T,>(queryText: string, items: T[], getLabel: (x: T) => string) => {
    const qNorm = normalizeSearch(queryText)
        .replace(/^(?:l['’]|la |le |les |mon |ma |mes |un |une |de |du |des |d['’])+/, '')
        .trim();
    if (!qNorm || !Array.isArray(items) || items.length === 0) return [];
    const qWords = qNorm.split(' ').filter((w) => w.length >= 2);
    const scored: Array<{ item: T; score: number; label: string }> = [];

    for (const item of items) {
        const label = String(getLabel(item) || '').trim();
        const lNorm = normalizeSearch(label);
        if (!lNorm) continue;
        const lWords = lNorm.split(' ').filter(Boolean);
        let score = 0;
        if (lNorm === qNorm) score = 1000;
        else if (lNorm.startsWith(qNorm)) score = 700;
        else if (lWords.includes(qNorm)) score = 550;
        else if (lNorm.includes(qNorm) && qNorm.length >= 3) score = 400;
        else if (qNorm.includes(lNorm) && lNorm.length >= 3) score = 350;

        for (const qw of qWords) {
            if (lWords.includes(qw)) score += 160;
            else if (lWords.some((lw) => lw.startsWith(qw) || (qw.length >= 4 && isNearEditOne(qw, lw)))) {
                score += 110;
            }
        }
        if (score > 0) scored.push({ item, score, label });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored;
};

const BOT_LEAD_GREET_RE = /^(?:bonjour|salut|hello|coucou|bonsoir|hey|yo|slt|bjr|bsr|cc|re)(?:(?:\s+(?:ca\s+va|cv|frero|bro|chef|l['’]ami|mon\s+gars|a\s+toi|comment\s+(?:tu\s+vas|allez[- ]vous|va)))*(?:\s*[,!?.:;-]+\s*|\s+))/i;
const BOT_LEAD_POLITE_RE = /^(?:(?:est[- ]ce\s+que\s+)?tu\s+peux|peux[- ]tu|pourrais[- ]tu|stp|s['’]il\s+te\s+pla[iî]t|s['’]il\s+vous\s+pla[iî]t|dis[- ]moi|dis|j['’]aimerais|je\s+voudrais|je\s+veux|va\s+y|vas[- ]y)\s+/i;

const stripBotConversationalWrapper = (rawText: string) => {
    let s = String(rawText ?? '').trim();
    for (let i = 0; i < 3; i++) {
        const before = s;
        if (BOT_LEAD_GREET_RE.test(s)) {
            const cand = s.replace(BOT_LEAD_GREET_RE, '').trim();
            if (cand) s = cand;
        }
        s = s.replace(BOT_LEAD_POLITE_RE, '').trim();
        s = s.replace(/^(?:me|m['’])\s+(?=(?:noter|ajouter|rajouter|rappeler|faire|valider|cocher|enregistrer|donner|montrer)\b)/i, '').trim();
        s = s.replace(/^(?:noter|ajouter|rajouter|mettre|enregistrer|sauvegarder)\s+(?=\d|(?:une?\s+|la\s+|le\s+|mon\s+|ma\s+)?(?:d[eé]pense|revenu|t[aâ]che|todo|to-do|note|id[eé]e|rdv|rendez[- ]vous|[eé]v[eéè]nement))/i, '').trim();
        s = s.replace(/\s+(?:stp|s['’]il\s+te\s+pla[iî]t|merci)\s*[!?.]*$/i, '').trim();
        if (s === before) break;
    }
    return s;
};

const parseNaturalBotInput = (rawText: string, todayISO: string, tomorrowISO: string) => {
    const raw = String(rawText ?? '').trim();
    const rawNorm = normalizeSearch(raw);
    if (!raw) return { intent: 'menu' as const, isGreeting: false };

    if (/^\/(start|menu)(?:@\w+)?$/i.test(raw)) return { intent: 'menu' as const, isGreeting: false };
    if (/^\/(bilan|detail)(?:@\w+)?$/i.test(raw)) return { intent: 'detailed_bilan' as const };
    if (/^\/(?:dispos?|disponibilites?)(?:@\w+)?$/i.test(raw)) {
        return { intent: 'query_availability' as const, targetDate: todayISO, showTomorrow: true };
    }
    if (/^\/(aide|help)(?:@\w+)?$/i.test(raw)) return { intent: 'help' as const };
    if (/^\/(annuler|cancel|stop)(?:@\w+)?$/i.test(raw)) return { intent: 'cancel' as const };
    if (/^\/briefing(?:@\w+)?$/i.test(raw)) return { intent: 'briefing' as const };
    if (/^\/hebdo(?:@\w+)?$/i.test(raw)) return { intent: 'weekly_review' as const };
    if (/^\/plafonds?(?:@\w+)?$/i.test(raw)) return { intent: 'query_category_budgets' as const };
    if (/^\/habitudes?(?:@\w+)?$/i.test(raw)) return { intent: 'habits_status' as const };

    if (
        /^(?:bonjour|salut|hello|coucou|hey|yo|slt|bjr|bsr|bonsoir|cc|re|hi)(?:\s+(?:ca va|cv|comment tu vas|comment ca va|t es la|tes la|tu es la|mon gars|bro|frero|l'ami|toi))?[\s!?.,:;]*$/i.test(rawNorm) ||
        /^(?:ca va|comment tu vas|comment ca va|t'es la|tu es la|menu|start)[\s!?.,:;]*$/i.test(rawNorm)
    ) {
        return { intent: 'menu' as const, isGreeting: true, userText: raw };
    }

    if (/^(?:merci(?:\s+beaucoup|\s+frero|\s+bien)?|cimer|top|nickel|parfait|super|genial|bien vu|cool|impec|c'est top|c'est parfait)[\s!?.,:;]*$/i.test(rawNorm)) {
        return { intent: 'thanks' as const };
    }

    if (/^(?:aide|help|\?|tu sais faire quoi|tu peux faire quoi|tu fais quoi|c'est quoi les commandes|comment ca marche|commandes)[\s!?.,:;]*$/i.test(rawNorm)) {
        return { intent: 'help' as const };
    }

    if (/^(?:annuler|stop|abandonner|quitter|laisse tomber|laisser tomber|tant pis)[\s!?.,:;]*$/i.test(rawNorm)) {
        return { intent: 'cancel' as const };
    }

    const text = stripBotConversationalWrapper(raw) || raw;
    const norm = normalizeSearch(text);

    if (/\b(?:bilan hebdo|bilan de la semaine|recap de la semaine|recap semaine|resume semaine|resume de la semaine|rapport hebdo|ma semaine)\b/i.test(norm)) {
        return { intent: 'weekly_review' as const };
    }

    if (
        /\b(?:bilan detaille|bilan approfondi|voir plus|resume detaille|bilan complet)\b/i.test(norm) ||
        /^bilan[\s!?.,]*$/i.test(norm)
    ) {
        return { intent: 'detailed_bilan' as const };
    }

    if (
        /\b(?:plafonds?|limites? budget|rapport categories?|budget par categorie|depenses? par categorie|etat.*plafonds?)\b/i.test(norm) ||
        /\b(?:ou en sont mes plafonds|suivi.*plafonds|categories? budget)\b/i.test(norm)
    ) {
        return { intent: 'query_category_budgets' as const };
    }

    if (/\b(?:briefing|resume du jour|recap du jour|mon recap|bilan du jour|fais moi le point)\b/i.test(norm)) {
        return { intent: 'briefing' as const };
    }

    if (/\b(?:mon solde|mes comptes|j'ai combien|jai combien|combien j'ai|combien il me reste|il me reste combien|etat.*compte|niveau.*budget|mes finances|mon budget|combien sur)\b/i.test(norm)) {
        return { intent: 'query_balance' as const };
    }

    if (
        /\b(?:mes dispos?|mes disponibilites?|quand suis[- ]je libre|suis[- ]je libre|mes creneaux(?: libres)?|creneaux? libres?|plages? libres?|quand je suis dispo|dispo aujourd'?hui|dispo demain|disponible demain|disponible aujourd'?hui)\b/i.test(norm) ||
        /^(?:dispos?|disponibilites?|libres?)[\s!?.,]*$/i.test(norm)
    ) {
        const hasDemain = /\bdemain\b/i.test(norm);
        const explicitParsed = hasDemain ? (tomorrowISO || addDaysISO(todayISO, 1)) : parseBotDateInput(text, todayISO, tomorrowISO);
        return {
            intent: 'query_availability' as const,
            targetDate: explicitParsed || todayISO,
            showTomorrow: !explicitParsed && !/\baujourd'?hui\b/i.test(norm),
        };
    }

    if (/\b(?:j'ai quoi|jai quoi|quoi de prevu|mon planning|mon agenda|mes rdv|mes rendez[- ]vous|mes evenements|programme du jour|programme de demain|qu'est[- ]ce que j'ai|quest[- ]ce que j'ai)\b/i.test(norm)) {
        const targetDate = /\bdemain\b/i.test(norm)
            ? (tomorrowISO || addDaysISO(todayISO, 1))
            : (parseBotDateInput(text, todayISO, tomorrowISO) || todayISO);
        return { intent: 'query_planning' as const, targetDate };
    }

    if (
        /^(?:mes taches|ma todo|ma to[- ]do|taches du jour|mes retards|taches en retard|il me reste quoi a faire|quoi faire|qu'est ce que je dois faire)[\s!?.,]*$/i.test(norm) ||
        /\b(?:liste de mes taches|voir mes taches|mes taches en cours|quoi a faire)\b/i.test(norm)
    ) {
        return { intent: 'query_todos' as const };
    }

    if (/\b(?:mes projets|avancement.*projets?|ou en sont mes projets|echeances projets?)\b/i.test(norm)) {
        return { intent: 'query_projects' as const };
    }

    if (
        /^(?:habitudes|mes habitudes|rappel habitudes|series|mes series|habitudes du jour|quoi valider|suivi habitudes)[\s!?.,]*$/i.test(norm) ||
        /\b(?:quelles habitudes|voir mes habitudes|etat.*habitudes)\b/i.test(norm)
    ) {
        return { intent: 'habits_status' as const };
    }

    if (/^(?:tout valide|valide tout|valider tout|j'ai tout fait|jai tout fait|tout est fait|valide toutes les habitudes|toutes les habitudes faites)[\s!?.,]*$/i.test(norm)) {
        return { intent: 'habit_validate_all' as const };
    }

    const uncheckMatch = text.match(/^(?:d[eé]coche[rz]?|annule[rz]?|retire[rz]?|enl[eè]ve[rz]?)\s+(?:l['’]habitude\s+|mon\s+habitude\s+)?(.+)$/is);
    if (uncheckMatch) {
        const q = String(uncheckMatch[1] || '').replace(/^(?:l['’]|la |le |mon |ma )/, '').trim();
        if (q) return { intent: 'habit_toggle' as const, action: 'uncheck' as const, query: q };
    }

    const explicitHabitToggle = text.match(/^(?:valide[rz]?|coche[rz]?|j['’]ai\s+(?:fait|valid[eé]|boucl[eé]|termin[eé]|fini)|jai\s+(?:fait|valid[eé]|fini))\s+(?:l['’]?habitude|mon\s+habitude|l['’]?activit[eé])(?:\s+(.*))?$/is);
    if (explicitHabitToggle) {
        return { intent: 'habit_toggle' as const, action: 'check' as const, query: String(explicitHabitToggle[1] || '').trim() };
    }

    const explicitTodoComplete = text.match(/^(?:valide[rz]?|coche[rz]?|termine[rz]?|fini[rs]?|j['’]ai\s+(?:fait|termin[eé]|fini))\s+(?:la\s+t[aâ]che|ma\s+t[aâ]che|t[aâ]che)\s+(.+)$/is);
    if (explicitTodoComplete) {
        return { intent: 'todo_complete' as const, query: String(explicitTodoComplete[1] || '').trim() };
    }

    const doneActionMatch = text.match(/^(?:valide[rz]?|coche[rz]?|j['’]ai\s+(?:fait|valid[eé]|boucl[eé]|termin[eé]|fini)|jai\s+(?:fait|valid[eé]|fini)|termine[rz]?|fini)\s+(.+)$/is);
    if (doneActionMatch) {
        const q = String(doneActionMatch[1] || '').trim();
        if (q && !/\d+(?:[.,]\d+)?\s*(?:€|eur|euros?|balles?)\b/i.test(q)) {
            return { intent: 'complete_action' as const, query: q };
        }
    }

    const suffixDoneMatch = text.match(/^(.{2,45}?)\s+(?:valid[eé]e?s?|fait|faite|faits|coch[eé]e?|termin[eé]e?|ok)[\s!.]*$/is);
    if (suffixDoneMatch) {
        const q = String(suffixDoneMatch[1] || '').trim();
        if (q && !/^(?:\/|d[eé]pense|revenu|todo|to-do|t[aâ]che|note|id[eé]e|rdv|rendez[- ]vous|[eé]v[eéè]nement|tout|c'est|ce|ca|ça|oui|non)\b/i.test(normalizeSearch(q))) {
            return { intent: 'complete_action' as const, query: q };
        }
    }

    const expMatch = text.match(/^(?:\/d[eé]penses?(?:@\w+)?|(?:ajoute[rz]?\s+|rajoute[rz]?\s+|mets?\s+|enregistre[rz]?\s+)?(?:une\s+|ma\s+)?(?:d[eé]penses?|frais)|(?:j['’]ai\s+)?(?:d[eé]pens[eé]r?|pay[eé]|achet[eé]|claqu[eé]|mis)|achat|facture)(?:\s+(.*))?$/is);
    if (expMatch) {
        const { amount, description } = extractBotAmountAndLabel(String(expMatch[1] || '').trim());
        return { intent: 'flow' as const, flow: 'expense' as const, prefill: { amount, description } };
    }

    const incMatch = text.match(/^(?:\/revenus?(?:@\w+)?|(?:ajoute[rz]?\s+|rajoute[rz]?\s+|enregistre[rz]?\s+)?(?:un\s+)?(?:revenu|recette|gain|salaire|remboursement)|(?:j['’]ai\s+)?(?:encaiss[eé]r?|gagn[eé]|re[cç]u|touch[eé]|vendu|rembours[eé]))(?:\s+(.*))?$/is);
    if (incMatch) {
        const { amount, description } = extractBotAmountAndLabel(String(incMatch[1] || '').trim());
        return { intent: 'flow' as const, flow: 'income' as const, prefill: { amount, description } };
    }

    const todoMatch = text.match(/^(?:\/(?:todo|t[aâ]che)s?(?:@\w+)?|(?:ajoute[rz]?\s+|rajoute[rz]?\s+|cr[eé]e[rz]?\s+)?(?:une\s+)?(?:nouvelle\s+)?(?:todo|to-do|t[aâ]che)|(?:rappelle[- ]moi(?:\s+d['’]|\s+de)?|pense\s+[aà]|penser\s+[aà]|n['’]oublie\s+pas\s+(?:d['’]|de)?|oublie\s+pas\s+(?:d['’]|de)?|faut\s+que\s+je|il\s+faut\s+(?:que\s+je)?|je\s+dois|[aà]\s+faire))(?:\s+(.*))?$/is);
    if (todoMatch) {
        let rest = String(todoMatch[1] || '').replace(/^[:\-\s]+/, '').trim();
        const detectedDate = parseBotDateInput(rest, todayISO, tomorrowISO);
        let priority: 'high' | 'medium' | 'low' | null = null;
        if (/\b(urgent|urgente|haute|prioritaire)\b/i.test(normalizeSearch(rest))) priority = 'high';
        else if (/\b(basse|faible)\b/i.test(normalizeSearch(rest))) priority = 'low';

        if (detectedDate) {
            rest = stripBotDateAndTime(rest);
        }
        rest = rest.replace(/\b(?:urgent|urgente|haute|prioritaire|basse|faible)\b/gi, '').replace(/\s{2,}/g, ' ').trim();
        if (rest) rest = rest.charAt(0).toUpperCase() + rest.slice(1);
        return { intent: 'flow' as const, flow: 'todo' as const, prefill: { text: rest, deadline: detectedDate, priority } };
    }

    const noteMatch = text.match(/^(?:\/notes?(?:@\w+)?|(?:ajoute[rz]?\s+|prends?\s+|note[rz]\s+)?(?:une\s+)?(?:nouvelle\s+)?(?:note|id[eé]e|bloc[- ]?notes?))(?:\s+(.*))?$/is);
    if (noteMatch) {
        const rest = String(noteMatch[1] || '').replace(/^[:\-\s]+/, '').trim();
        let title = '';
        let content = '';
        if (rest) {
            if (rest.includes('\n')) {
                const lines = rest.split('\n');
                title = lines[0].trim();
                content = lines.slice(1).join('\n').trim();
            } else if (rest.includes(':')) {
                const idx = rest.indexOf(':');
                title = rest.slice(0, idx).trim();
                content = rest.slice(idx + 1).trim();
            } else {
                title = rest;
            }
        }
        if (title) title = title.charAt(0).toUpperCase() + title.slice(1);
        return { intent: 'flow' as const, flow: 'note' as const, prefill: { title, content } };
    }

    const evMatch = text.match(/^(?:\/(?:rdv|events?|[eé]v[eéè]nements?)(?:@\w+)?|(?:ajoute[rz]?\s+|planifie[rz]?\s+)?(?:un\s+|une\s+)?(?:nouvel(?:le)?\s+|nouveau\s+)?(?:rdv|rendez[- ]vous|[eé]v[eéè]nements?|r[eé]union|call|visio))(?:\s+(.*))?$/is);
    if (evMatch) {
        let rest = String(evMatch[1] || '').replace(/^[:\-\s]+/, '').trim();
        const detectedDate = parseBotDateInput(rest, todayISO, tomorrowISO);
        const detectedTime = parseBotTimeInput(rest);
        if (detectedDate || detectedTime) {
            rest = stripBotDateAndTime(rest);
        }
        if (rest) rest = rest.charAt(0).toUpperCase() + rest.slice(1);
        return { intent: 'flow' as const, flow: 'event' as const, prefill: { title: rest, dateISO: detectedDate, timeHHMM: detectedTime } };
    }

    const hasCurrencyCue = /(?:\d+(?:[.,]\d+)?\s*(?:€|(?:eur|euros?|balles?)(?=\s|$|[.,!?]))|^\s*\d+(?:[.,]\d{1,2})?\s+[a-zA-ZÀ-ÿ]|^[a-zA-ZÀ-ÿ].+\s+\d+(?:[.,]\d{1,2})?\s*(?:€|eur|euros?|balles?)\s*$)/i.test(text);
    if (hasCurrencyCue) {
        const { amount, description } = extractBotAmountAndLabel(text);
        if (amount) {
            const isIncome = /\b(?:salaire|prime|remboursement|rembourse|client|facture payee|virement recu|vente|vendu|caf|apl|dividende)\b/i.test(norm);
            if (!description) return { intent: 'ambiguous_amount' as const, amount };
            return { intent: 'flow' as const, flow: (isIncome ? 'income' : 'expense') as 'income' | 'expense', prefill: { amount, description } };
        }
    }

    const impliedTime = parseBotTimeInput(text);
    if (impliedTime) {
        const impliedDate = parseBotDateInput(text, todayISO, tomorrowISO);
        const title = stripBotDateAndTime(text);
        const capTitle = title ? title.charAt(0).toUpperCase() + title.slice(1) : '';
        if (capTitle) {
            return { intent: 'flow' as const, flow: 'event' as const, prefill: { title: capTitle, dateISO: impliedDate, timeHHMM: impliedTime } };
        }
    }

    return { intent: 'unknown' as const, rawText: text };
};

const localDateTimeToUTC = (dateISO: string, timeHHMM: string, timeZone: string): Date => {
    const [y, m, d] = dateISO.split('-').map(Number);
    const [hh, mm] = timeHHMM.split(':').map(Number);
    const naiveUtc = Date.UTC(y, m - 1, d, hh, mm, 0);
    const guess = new Date(naiveUtc);
    const loc = getLocalDateAndMinutes(guess, timeZone);
    const [ly, lm, ld] = loc.dateISO.split('-').map(Number);
    const locAsUtc = Date.UTC(ly, lm - 1, ld, Math.floor(loc.minutesOfDay / 60), loc.minutesOfDay % 60, 0);
    const offset1 = locAsUtc - naiveUtc;
    const pass1 = new Date(naiveUtc - offset1);
    const loc2 = getLocalDateAndMinutes(pass1, timeZone);
    const [l2y, l2m, l2d] = loc2.dateISO.split('-').map(Number);
    const loc2AsUtc = Date.UTC(l2y, l2m - 1, l2d, Math.floor(loc2.minutesOfDay / 60), loc2.minutesOfDay % 60, 0);
    const offset2 = loc2AsUtc - pass1.getTime();
    return new Date(naiveUtc - offset2);
};

const buildHabitPendingKeyboard = (params: {
    userId: string;
    timezone: string;
    todayISO: string;
    globalHabitStartDate: string;
    habits: any[];
    habitLogs: any[];
    includeCatchup: boolean;
}) => {
    const { userId, timezone, todayISO, globalHabitStartDate, habits, habitLogs, includeCatchup } = params;
    const logsByHabit = new Map<string, Set<string>>();
    for (const l of habitLogs || []) {
        if (!l || l.completed === false) continue;
        if (l.user_id && String(l.user_id) !== userId) continue;
        const dISO = resolveDateISOInTZ(l.date, timezone);
        if (!dISO) continue;
        const k = String(l.habit_id);
        if (!logsByHabit.has(k)) logsByHabit.set(k, new Set());
        logsByHabit.get(k)!.add(dISO);
    }

    const pending: Array<{ id: any; name: string }> = [];
    for (const h of habits || []) {
        if (!h || h.is_archived || (h.user_id && String(h.user_id) !== userId)) continue;
        const doneSet = logsByHabit.get(String(h.id)) || new Set<string>();
        const ev = evaluateHabitCycleBriefing(h, doneSet, todayISO, todayISO, globalHabitStartDate);
        const wd = ev.weekDays.find((d) => d.dateStr === todayISO);
        if (!wd || !wd.isActiveDay || wd.isDone || doneSet.has(todayISO)) continue;
        if (wd.status === 'due' || (includeCatchup && wd.status === 'catchup')) {
            pending.push({ id: h.id, name: String(h.name || 'Habitude') });
        }
    }

    if (pending.length === 0) return null;
    const rows: Array<Array<{ text: string; callback_data: string }>> = [];
    for (let i = 0; i < Math.min(pending.length, 8); i += 2) {
        rows.push(
            pending.slice(i, i + 2).map((p) => ({
                text: `✓ ${p.name.slice(0, 20)}`,
                callback_data: `hab:tog:${p.id}:${todayISO}`,
            }))
        );
    }
    if (pending.length >= 2) {
        rows.push([{ text: `✓ Tout valider (${pending.length})`, callback_data: `hab:all:${todayISO}` }]);
    }
    return { inline_keyboard: rows };
};

const formatEuroProseBot = (amount: number, showSign = false): string => {
    const n = Math.round((Number(amount) || 0) * 100) / 100;
    const sign = n < 0 ? '-' : (showSign && n > 0 ? '+' : '');
    const absVal = Math.abs(n);
    const hasDecimals = Math.round(absVal * 100) % 100 !== 0;
    const formatted = absVal.toLocaleString('fr-FR', {
        minimumFractionDigits: hasDecimals ? 2 : 0,
        maximumFractionDigits: hasDecimals ? 2 : 0,
    });
    return `${sign}${formatted} €`;
};

const formatNamedListBot = <T,>(items: T[], getLabel: (x: T) => string, maxItems = 4): string => {
    const labels = (items || []).map(getLabel).filter(Boolean);
    if (labels.length === 0) return '';
    if (labels.length === 1) return labels[0];
    if (labels.length <= maxItems) {
        return `${labels.slice(0, -1).join(', ')} et ${labels[labels.length - 1]}`;
    }
    const kept = labels.slice(0, maxItems);
    const remaining = labels.length - maxItems;
    return `${kept.join(', ')} et ${remaining} autre${remaining > 1 ? 's' : ''}`;
};

const formatRelativeWhenBot = (targetISO: string, todayISO: string, mode: 'echeance' | 'prevu_f' | 'plain' = 'echeance'): string => {
    const clean = String(targetISO || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return '';
    const diff = Math.round(
        (new Date(`${clean}T12:00:00Z`).getTime() - new Date(`${todayISO}T12:00:00Z`).getTime()) / 86400_000
    );
    if (mode === 'echeance') {
        if (diff === 0) return 'arrive à échéance aujourd’hui';
        if (diff === 1) return 'arrive à échéance demain';
        if (diff === 2) return 'arrive à échéance après-demain';
        if (diff > 2) return `arrive à échéance ${formatFrDayHeader(clean).toLowerCase()}`;
        if (diff === -1) return 'était prévu pour hier';
        return `a ${Math.abs(diff)} jours de retard`;
    }
    if (mode === 'prevu_f') {
        if (diff === 0) return 'aujourd’hui';
        if (diff === 1) return 'demain';
        if (diff === -1) return 'prévue hier';
        if (diff < -1) return `prévue le ${toShortDateFr(clean)}`;
        return `le ${toShortDateFr(clean)}`;
    }
    if (diff === 0) return 'aujourd’hui';
    if (diff === 1) return 'demain';
    if (diff === 2) return 'après-demain';
    return formatFrDayHeader(clean).toLowerCase();
};

const formatDurationShortBot = (mins: number): string => {
    const m = Math.max(0, Math.round(Number(mins) || 0));
    const h = Math.floor(m / 60);
    const rem = m % 60;
    if (h > 0 && rem > 0) return `${h}h${String(rem).padStart(2, '0')}`;
    if (h > 0) return `${h}h`;
    return `${m} min`;
};

const advancePeriodDateISO = (dateISO: string, periodicity: Record<string, any> = {}): string => {
    const [y, m, d] = dateISO.split('-').map(Number);
    const unit = String(periodicity?.type || periodicity?.unite || 'months').toLowerCase();
    const interval = Math.max(1, parseInt(String(periodicity?.interval ?? periodicity?.intervalle ?? 1), 10) || 1);
    if (unit === 'days' || unit === 'day' || unit === 'jours' || unit === 'jour') {
        return addDaysISO(dateISO, interval);
    }
    if (unit === 'weeks' || unit === 'week' || unit === 'semaines' || unit === 'semaine') {
        return addDaysISO(dateISO, interval * 7);
    }
    if (unit === 'years' || unit === 'year' || unit === 'ans' || unit === 'an') {
        const nextDt = new Date(Date.UTC(y + interval, (m || 1) - 1, d || 1));
        return nextDt.toISOString().slice(0, 10);
    }
    const targetMonth = (m || 1) - 1 + interval;
    const anchorDay = Number(periodicity?.dayOfMonth) || d || 1;
    const lastDayOfTarget = new Date(Date.UTC(y, targetMonth + 1, 0)).getUTCDate();
    const clampedDay = Math.min(anchorDay, lastDayOfTarget);
    return new Date(Date.UTC(y, targetMonth, clampedDay)).toISOString().slice(0, 10);
};

const getCycleDaysAvgBot = (periodicity: Record<string, any> = {}): number => {
    const unit = String(periodicity?.type || periodicity?.unite || 'months').toLowerCase();
    const interval = Math.max(1, parseInt(String(periodicity?.interval ?? periodicity?.intervalle ?? 1), 10) || 1);
    if (unit === 'days' || unit === 'day' || unit === 'jours' || unit === 'jour') return interval;
    if (unit === 'weeks' || unit === 'week' || unit === 'semaines' || unit === 'semaine') return interval * 7;
    if (unit === 'years' || unit === 'year' || unit === 'ans' || unit === 'an') return interval * 365.25;
    return interval * 30.4375;
};

const parseTimeHHMMBot = (raw: unknown, fallbackMin: number): number => {
    if (typeof raw !== 'string') return fallbackMin;
    const m = raw.trim().match(/^(\d{1,2})[:h](\d{2})$/i);
    if (!m) return fallbackMin;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (!Number.isInteger(h) || !Number.isInteger(min) || min < 0 || min > 59) return fallbackMin;
    if (h === 24 && min === 0) return 1440;
    if (h < 0 || h > 23) return fallbackMin;
    return h * 60 + min;
};

const formatMinutesHHMMBot = (totalMin: number, sep = 'h', allow24 = true): string => {
    const safe = Math.max(0, Math.min(1440, Math.round(Number(totalMin) || 0)));
    if (safe === 1440) return allow24 ? `24${sep}00` : `00${sep}00`;
    const h = String(Math.floor(safe / 60)).padStart(2, '0');
    const m = String(safe % 60).padStart(2, '0');
    return `${h}${sep}${m}`;
};

const normalizeAvailabilitySettingsBot = (rawSettings: Record<string, any> = {}) => {
    const raw = rawSettings?.availability && typeof rawSettings.availability === 'object' ? rawSettings.availability : {};
    const mode = raw.mode === 'all_day' ? 'all_day' : 'range';
    const parsedStart = parseTimeHHMMBot(raw.start, 8 * 60);
    const startMin = Math.max(0, Math.min(23 * 60 + 45, parsedStart >= 1440 ? 0 : parsedStart));
    let parsedEnd = parseTimeHHMMBot(raw.end, 23 * 60);
    if (parsedEnd === 0 && typeof raw.end === 'string' && /^(?:00[:h]00|24[:h]00)$/i.test(raw.end.trim())) {
        parsedEnd = 1440;
    }
    let endMin = Math.max(0, Math.min(1440, parsedEnd));
    if (endMin <= startMin) {
        endMin = Math.min(1440, Math.max(startMin + 60, 23 * 60));
    }
    const boundStartMin = mode === 'all_day' ? 0 : startMin;
    const boundEndMin = mode === 'all_day' ? 1440 : endMin;
    const rawMinSlot = Number(raw.minSlotMinutes ?? raw.min_slot_minutes);
    const minSlotMinutes = Number.isFinite(rawMinSlot) ? Math.max(15, Math.min(180, Math.round(rawMinSlot))) : 30;
    return {
        mode,
        startMin: boundStartMin,
        endMin: boundEndMin,
        minSlotMinutes,
        label: mode === 'all_day' ? 'toute la journée' : `entre ${formatMinutesHHMMBot(boundStartMin, 'h', false)} et ${formatMinutesHHMMBot(boundEndMin, 'h', true)}`,
        shortLabel: mode === 'all_day' ? 'Toute la journée' : `${formatMinutesHHMMBot(boundStartMin, 'h', false)}–${formatMinutesHHMMBot(boundEndMin, 'h', true)}`,
    };
};

const computeDayAvailabilityInTZ = (params: {
    targetDateISO: string;
    minStartMin: number | null;
    timezone: string;
    userId: string;
    userEmail: string;
    calendarEvents: any[];
    partsByEv: Map<string, Array<{ email: string; status: string }>>;
    todos: any[];
    todoLists?: any[];
    todoListShares?: any[];
    allowedTodoListIds?: Set<string>;
    profSettings?: Record<string, any>;
}) => {
    const {
        targetDateISO,
        minStartMin,
        timezone,
        userId,
        userEmail,
        calendarEvents,
        partsByEv,
        todos,
        todoLists = [],
        todoListShares = [],
        allowedTodoListIds,
        profSettings = {},
    } = params;
    const bounds = normalizeAvailabilitySettingsBot(profSettings);
    const cleanEmail = normalizeEmail(userEmail);

    const dayEvents: Array<{ title: string; isAllDay: boolean; startMs: number; endMs: number; timeStr: string; timeShort: string; timeProse: string; timeLabel: string }> = [];
    const carryOverEvents: Array<{ title: string; endStr: string }> = [];
    const allDayEvents: Array<{ title: string }> = [];
    const timedTodosOnDay: Array<{ text: string; startMin: number; endMin: number; timeLabel: string }> = [];
    const busyBlocks: Array<{ s: number; e: number }> = [];

    for (const ev of calendarEvents || []) {
        if (!ev?.start_time) continue;
        const isOwner = String(ev.user_id) === userId;
        const parts = partsByEv.get(String(ev.id)) || [];
        const myPart = cleanEmail ? parts.find((p) => p.email === cleanEmail) : undefined;
        const legacyInv = Boolean(cleanEmail && hasInvitedEmail(ev.invited_email, cleanEmail));
        if (!isOwner && !myPart && !legacyInv) continue;
        if (isOwner && String(ev.status || '').toLowerCase() === 'declined') continue;
        if (!isOwner && myPart?.status === 'declined') continue;

        const sDt = new Date(String(ev.start_time));
        if (Number.isNaN(sDt.getTime())) continue;
        const sLoc = getLocalDateAndMinutes(sDt, timezone);
        const eDt = ev.end_time ? new Date(String(ev.end_time)) : new Date(sDt.getTime() + 60 * 60000);
        const validEnd = !Number.isNaN(eDt.getTime()) && eDt > sDt ? eDt : new Date(sDt.getTime() + 60 * 60000);
        const eLoc = getLocalDateAndMinutes(validEnd, timezone);

        const title = String(ev.title || 'Sans titre');
        if (ev.is_all_day) {
            if (sLoc.dateISO <= targetDateISO && eLoc.dateISO >= targetDateISO) {
                dayEvents.push({
                    title,
                    isAllDay: true,
                    startMs: sDt.getTime(),
                    endMs: validEnd.getTime(),
                    timeStr: 'Journée',
                    timeShort: 'Journée',
                    timeProse: 'journée',
                    timeLabel: 'Journée',
                });
                allDayEvents.push({ title });
            }
            continue;
        }

        const startsOnOrBefore = sLoc.dateISO <= targetDateISO;
        const endsOnTarget = eLoc.dateISO > targetDateISO || (eLoc.dateISO === targetDateISO && eLoc.minutesOfDay > 0);
        if (!startsOnOrBefore || !endsOnTarget) continue;

        const sM = sLoc.dateISO < targetDateISO ? 0 : sLoc.minutesOfDay;
        const eM = eLoc.dateISO > targetDateISO ? 1440 : eLoc.minutesOfDay;
        if (eM <= sM) continue;

        // Bloque toujours les disponibilités sur le créneau qui déborde sur targetDateISO
        busyBlocks.push({ s: sM, e: eM });

        if (sLoc.dateISO < targetDateISO) {
            // Événement démarré un jour précédent (ex: 23h30 -> 01h00) : ne pas dupliquer dans l'agenda du lendemain
            carryOverEvents.push({
                title,
                endStr: eLoc.dateISO > targetDateISO ? '24:00' : eLoc.timeStr,
            });
            continue;
        }

        const nextDayISO = addDaysISO(sLoc.dateISO, 1);
        const spansPastMidnight = eLoc.dateISO > sLoc.dateISO && (eLoc.dateISO !== nextDayISO || eLoc.minutesOfDay > 0);
        const endDisplay = (eLoc.dateISO === nextDayISO && eLoc.minutesOfDay === 0) ? '24:00' : eLoc.timeStr;
        const timeShort = spansPastMidnight ? `${sLoc.timeStr}→${endDisplay}` : sLoc.timeStr;
        const timeProse = spansPastMidnight ? `de ${sLoc.timeStr} à ${endDisplay}` : `à ${sLoc.timeStr}`;
        const timeLabel = spansPastMidnight ? `${sLoc.timeStr}–${endDisplay} (+1j)` : `${sLoc.timeStr}–${endDisplay}`;

        dayEvents.push({
            title,
            isAllDay: false,
            startMs: sDt.getTime(),
            endMs: validEnd.getTime(),
            timeStr: sLoc.timeStr,
            timeShort,
            timeProse,
            timeLabel,
        });
    }

    dayEvents.sort((a, b) => (a.isAllDay !== b.isAllDay ? (a.isAllDay ? -1 : 1) : a.startMs - b.startMs));

    let listIdsSet = allowedTodoListIds;
    if (!listIdsSet) {
        listIdsSet = new Set<string>(['default']);
        for (const l of todoLists || []) if (String(l.user_id) === userId) listIdsSet.add(String(l.id));
        if (cleanEmail) {
            for (const sh of todoListShares || []) if (normalizeEmail(sh.user_email) === cleanEmail) listIdsSet.add(String(sh.list_id));
        }
    }

    for (const t of todos || []) {
        if (!t || t.completed || String(t.status || '').toLowerCase() === 'done') continue;
        const lid = String(t.list_id || 'default');
        if (lid === 'default') {
            if (t.user_id && String(t.user_id) !== userId) continue;
        } else if (!listIdsSet.has(lid)) {
            continue;
        }

        const rawSched = t.scheduled_date ? String(t.scheduled_date) : '';
        if (!rawSched.includes('T')) continue;
        const st = new Date(rawSched);
        if (Number.isNaN(st.getTime())) continue;
        const durMin = Math.max(15, Number(t.duration_minutes) || 60);
        const en = new Date(st.getTime() + durMin * 60000);
        const sLoc = getLocalDateAndMinutes(st, timezone);
        const eLoc = getLocalDateAndMinutes(en, timezone);

        const startsOnOrBefore = sLoc.dateISO <= targetDateISO;
        const endsOnTarget = eLoc.dateISO > targetDateISO || (eLoc.dateISO === targetDateISO && eLoc.minutesOfDay > 0);
        if (!startsOnOrBefore || !endsOnTarget) continue;

        const sM = sLoc.dateISO < targetDateISO ? 0 : sLoc.minutesOfDay;
        const eM = eLoc.dateISO > targetDateISO ? 1440 : eLoc.minutesOfDay;
        if (eM <= sM) continue;

        timedTodosOnDay.push({
            text: String(t.text || 'Tâche'),
            startMin: sM,
            endMin: eM,
            timeLabel: `${formatMinutesHHMMBot(sM, ':', false)}–${formatMinutesHHMMBot(eM, ':', true)}`,
        });
        busyBlocks.push({ s: sM, e: eM });
    }
    timedTodosOnDay.sort((a, b) => a.startMin - b.startMin);

    const effStartMin = minStartMin !== null ? Math.max(bounds.startMin, minStartMin) : bounds.startMin;
    const freeSlots: Array<{ s: number; e: number; m: number }> = [];
    if (effStartMin < bounds.endMin) {
        const clipped = busyBlocks
            .map((b) => ({ s: Math.max(effStartMin, b.s), e: Math.min(bounds.endMin, b.e) }))
            .filter((b) => b.e > b.s)
            .sort((a, b) => (a.s - b.s) || (a.e - b.e));
        const merged: Array<{ s: number; e: number }> = [];
        for (const blk of clipped) {
            if (merged.length === 0 || blk.s > merged[merged.length - 1].e) merged.push({ ...blk });
            else if (blk.e > merged[merged.length - 1].e) merged[merged.length - 1].e = blk.e;
        }
        let cursor = effStartMin;
        for (const blk of merged) {
            if (blk.s > cursor) {
                const m = blk.s - cursor;
                if (m >= bounds.minSlotMinutes) freeSlots.push({ s: cursor, e: blk.s, m });
            }
            if (blk.e > cursor) cursor = blk.e;
        }
        if (bounds.endMin > cursor) {
            const m = bounds.endMin - cursor;
            if (m >= bounds.minSlotMinutes) freeSlots.push({ s: cursor, e: bounds.endMin, m });
        }
    }

    const totalFreeMinutes = freeSlots.reduce((acc, x) => acc + x.m, 0);
    const bestSlot = freeSlots.reduce<{ s: number; e: number; m: number } | null>(
        (best, sl) => (!best || sl.m > best.m ? sl : best),
        null
    );

    return {
        bounds,
        dayEvents,
        carryOverEvents,
        allDayEvents,
        timedTodosOnDay,
        freeSlots,
        totalFreeMinutes,
        bestSlot,
        windowExpired: effStartMin >= bounds.endMin,
    };
};

const formatFreeSlotsSummaryBot = (slots: Array<{ s: number; e: number; m: number }>, maxSlots = 6): string => {
    if (!slots.length) return '';
    const visible = slots.slice(0, maxSlots).map((sl) => {
        const sStr = formatMinutesHHMMBot(sl.s, 'h', false);
        const eStr = formatMinutesHHMMBot(sl.e, 'h', true);
        return `${sStr}–${eStr} (${formatDurationShortBot(sl.m)})`;
    });
    const extra = slots.length - visible.length;
    return `${visible.join(', ')}${extra > 0 ? ` (+${extra})` : ''}`;
};

const buildTelegramSecretaryViews = (params: {
    userId: string;
    userEmail: string;
    firstName?: string;
    timezone: string;
    now: Date;
    profSettings: Record<string, any>;
    accounts: any[];
    accountShares: any[];
    transactions: any[];
    safetyBases: any[];
    scheduled: any[];
    recurring: any[];
    plannerItems: any[];
    invoices: any[];
    calendarEvents: any[];
    eventParticipants: any[];
    todos: any[];
    todoLists: any[];
    todoListShares: any[];
    projects: any[];
    projectShares: any[];
    habits: any[];
    habitLogs: any[];
}) => {
    const {
        userId,
        userEmail,
        firstName = '',
        timezone,
        now,
        profSettings = {},
        accounts = [],
        accountShares = [],
        transactions = [],
        safetyBases = [],
        scheduled = [],
        recurring = [],
        plannerItems = [],
        invoices = [],
        calendarEvents = [],
        eventParticipants = [],
        todos = [],
        todoLists = [],
        todoListShares = [],
        projects = [],
        projectShares = [],
        habits = [],
        habitLogs = [],
    } = params;

    const cleanEmail = normalizeEmail(userEmail);
    const locNow = getLocalDateAndMinutes(now, timezone);
    const todayISO = locNow.dateISO;
    const hourNow = Math.floor(locNow.minutesOfDay / 60);
    const weekdayNow = getLocalWeekdayNumber(now, timezone);
    const isSunday = weekdayNow === 0;
    const period = hourNow >= 5 && hourNow < 12 ? 'morning' : hourNow >= 12 && hourNow < 18 ? 'afternoon' : 'evening';

    const tomorrowISO = addDaysISO(todayISO, 1);
    const soonLimitISO = addDaysISO(todayISO, 3);
    const last30StartISO = addDaysISO(todayISO, -29);
    const [yNow, mNow, dNow] = todayISO.split('-').map(Number);
    const daysInMonth = yNow && mNow ? new Date(Date.UTC(yNow, mNow, 0)).getUTCDate() : 30;
    const daysLeftInMonth = Math.max(1, daysInMonth - (dNow || 1) + 1);
    const monthPrefix = todayISO.slice(0, 7);
    const monthEndISO = `${monthPrefix}-${String(daysInMonth).padStart(2, '0')}`;

    const dayIdxMon0 = (weekdayNow + 6) % 7;
    const weekStartISO = addDaysISO(todayISO, -dayIdxMon0);
    const weekEndISO = addDaysISO(weekStartISO, 6);
    const prevWeekStartISO = addDaysISO(weekStartISO, -7);
    const prevWeekEndISO = addDaysISO(weekStartISO, -1);
    const nextWeekStartISO = addDaysISO(weekStartISO, 7);
    const nextWeekEndISO = addDaysISO(nextWeekStartISO, 6);

    const displayFirst = firstName ? firstName.trim().split(/\s+/)[0] : '';
    const capFirst = displayFirst ? displayFirst.charAt(0).toUpperCase() + displayFirst.slice(1) : '';
    const salutation = isSunday
        ? `Bon dimanche${capFirst ? ` ${capFirst}` : ''}`
        : period === 'morning'
            ? `Bonjour${capFirst ? ` ${capFirst}` : ''}`
            : period === 'afternoon'
                ? `Bon après-midi${capFirst ? ` ${capFirst}` : ''}`
                : `Bonsoir${capFirst ? ` ${capFirst}` : ''}`;

    // --- 1. COMPTES, TRÉSORERIE & FLUX ---
    const sharedAccIds = new Set<string>(
        accountShares
            .filter((s) => cleanEmail && normalizeEmail(s?.user_email) === cleanEmail)
            .map((s) => String(s.account_id))
    );
    const accessibleAccounts = accounts.filter(
        (a) => a && a.id !== undefined && (!a.user_id || String(a.user_id) === userId || sharedAccIds.has(String(a.id)))
    );
    const hiddenSet = new Set((Array.isArray(profSettings.hidden_accounts) ? profSettings.hidden_accounts : []).map(String));
    const visibleAccounts = accessibleAccounts.filter((a) => !hiddenSet.has(String(a.id)));
    const activeAccounts = visibleAccounts;
    const activeAccIds = new Set(activeAccounts.map((a) => String(a.id)));

    const balByAcc = new Map<string, number>();
    let todaySpent = 0;
    let todayIncome = 0;
    const todaySpentByCat = new Map<string, number>();
    let monthSpent = 0;
    let monthIncome = 0;
    let last30Spent = 0;
    const activeSpendDays30 = new Set<string>();
    let weekSpent = 0;
    let weekIncome = 0;
    const weekSpentByCat = new Map<string, number>();
    let prevWeekSpent = 0;

    for (const tx of transactions) {
        if (!tx) continue;
        const aid = String(tx.account_id || tx.accountId || '');
        if (!activeAccIds.has(aid)) continue;
        const txISO = tx.date ? resolveDateISOInTZ(tx.date, timezone) : todayISO;
        if (!txISO || txISO > todayISO) continue;
        const signedAmt = parseFloat(String(tx.amount ?? 0).replace(',', '.')) || 0;
        const isInc = tx.type === 'income';
        const isExp = tx.type === 'expense';
        balByAcc.set(aid, (balByAcc.get(aid) || 0) + (isInc ? signedAmt : isExp ? -signedAmt : 0));

        // Les transactions archivées restent incluses dans les soldes (parité budgetEngine), mais exclues des stats de flux
        if (tx.archived || isInternalTransferTx(tx)) continue;
        const amt = Math.abs(signedAmt);
        if (amt <= 0) continue;
        const catLabel = resolveBotCategoryLabel(tx.category, isInc ? 'income' : 'expense');

        if (txISO === todayISO) {
            if (isExp) {
                todaySpent += amt;
                todaySpentByCat.set(catLabel, (todaySpentByCat.get(catLabel) || 0) + amt);
            } else if (isInc) {
                todayIncome += amt;
            }
        }
        if (txISO.startsWith(monthPrefix)) {
            if (isExp) monthSpent += amt;
            else if (isInc) monthIncome += amt;
        }
        if (isExp && txISO >= last30StartISO && txISO < todayISO) {
            last30Spent += amt;
            activeSpendDays30.add(txISO);
        }
        if (txISO >= weekStartISO && txISO <= weekEndISO) {
            if (isExp) {
                weekSpent += amt;
                weekSpentByCat.set(catLabel, (weekSpentByCat.get(catLabel) || 0) + amt);
            } else if (isInc) {
                weekIncome += amt;
            }
        } else if (isExp && txISO >= prevWeekStartISO && txISO <= prevWeekEndISO) {
            prevWeekSpent += amt;
        }
    }

    const totalBalance = Math.round(
        activeAccounts.reduce((s, a) => s + (balByAcc.get(String(a.id)) || 0), 0) * 100
    ) / 100;
    const avgDailyExpense30d = last30Spent / Math.max(1, Math.min(29, activeSpendDays30.size || 29));
    const topTodayCat = Array.from(todaySpentByCat.entries()).sort((a, b) => b[1] - a[1])[0] || null;
    const topWeekCat = Array.from(weekSpentByCat.entries()).sort((a, b) => b[1] - a[1])[0] || null;

    const safetyMap = new Map<string, number>();
    if (profSettings.safetyBases && typeof profSettings.safetyBases === 'object') {
        for (const [accK, amtV] of Object.entries(profSettings.safetyBases)) {
            const val = Number(amtV) || 0;
            if (val > 0) safetyMap.set(String(accK), val);
        }
    }
    for (const sb of safetyBases) {
        if (!sb || (sb.user_id && String(sb.user_id) !== userId)) continue;
        safetyMap.set(String(sb.account_id), Number(sb.amount) || 0);
    }
    const safetyAlerts: Array<{ name: string; balance: number; minBase: number }> = [];
    let globalSafety = 0;
    for (const acc of activeAccounts) {
        const minBase = safetyMap.get(String(acc.id)) || 0;
        globalSafety += minBase;
        if (minBase > 0) {
            const bal = Math.round((balByAcc.get(String(acc.id)) || 0) * 100) / 100;
            if (bal < minBase) safetyAlerts.push({ name: String(acc.name || 'Compte'), balance: bal, minBase });
        }
    }

    const ceilingEval = evaluateCategoryBudgetCeilingsData({
        userId,
        userEmail: cleanEmail,
        timezone,
        now,
        categoryBudgets: profSettings.categoryBudgets || {},
        hiddenAccounts: profSettings.hidden_accounts || [],
        accounts,
        accountShares,
        transactions,
    });

    const recurringMeta = (profSettings.recurringMeta && typeof profSettings.recurringMeta === 'object') ? profSettings.recurringMeta : {};
    const collectFutureFlows = (fromISO: string, toISO: string, scopeAccId = 'ALL') => {
        const flows: Array<{ date: string; impact: number; description: string }> = [];
        for (const s of scheduled) {
            if (!s || String(s.status || '').toLowerCase() !== 'pending') continue;
            const dISO = resolveDateISOInTZ(s.date, timezone);
            if (!dISO || dISO < fromISO || dISO > toISO) continue;
            const srcId = String(s.account_id || s.accountId || '');
            const dstId = String(s.target_account_id || s.targetAccountId || '');
            const amt = Number(s.amount) || 0;
            let impact = 0;
            if (s.type === 'transfer') {
                if (scopeAccId === 'ALL') {
                    if (activeAccIds.has(srcId) && !activeAccIds.has(dstId)) impact = -amt;
                    else if (!activeAccIds.has(srcId) && activeAccIds.has(dstId)) impact = amt;
                } else {
                    if (srcId === scopeAccId) impact -= amt;
                    if (dstId === scopeAccId) impact += amt;
                }
            } else if ((scopeAccId === 'ALL' ? activeAccIds.has(srcId) : srcId === scopeAccId)) {
                impact = s.type === 'income' ? amt : -amt;
            }
            if (impact !== 0) flows.push({ date: dISO, impact, description: String(s.description || 'Opération') });
        }

        for (const r of recurring) {
            if (!r || recurringMeta?.[r.id]?.paused) continue;
            const srcId = String(r.account_id || r.accountId || '');
            const dstId = String(r.target_account_id || r.targetAccountId || '');
            const amt = Number(r.amount) || 0;
            if (amt <= 0) continue;
            let impact = 0;
            if (r.type === 'transfer') {
                if (scopeAccId === 'ALL') {
                    if (activeAccIds.has(srcId) && !activeAccIds.has(dstId)) impact = -amt;
                    else if (!activeAccIds.has(srcId) && activeAccIds.has(dstId)) impact = amt;
                } else {
                    if (srcId === scopeAccId) impact -= amt;
                    if (dstId === scopeAccId) impact += amt;
                }
            } else if ((scopeAccId === 'ALL' ? activeAccIds.has(srcId) : srcId === scopeAccId)) {
                impact = r.type === 'income' ? amt : -amt;
            }
            if (impact === 0) continue;

            const endISO = r.end_date ? resolveDateISOInTZ(r.end_date, timezone) : '';
            const periodicity = recurringMeta?.[r.id]?.periodicity || { type: 'months', interval: 1, dayOfMonth: r.day_of_month || 1 };
            let curDue = r.next_due_date ? resolveDateISOInTZ(r.next_due_date, timezone) : '';
            if (!curDue) continue;
            let safetyIter = 0;
            while (curDue && curDue <= toISO && safetyIter < 400) {
                safetyIter++;
                if (endISO && curDue > endISO) break;
                if (curDue >= fromISO) flows.push({ date: curDue, impact, description: String(r.description || 'Récurrence') });
                const nextDue = advancePeriodDateISO(curDue, periodicity);
                if (!nextDue || nextDue <= curDue) break;
                curDue = nextDue;
            }
        }
        return flows;
    };

    const restOfMonthFlows = tomorrowISO <= monthEndISO ? collectFutureFlows(tomorrowISO, monthEndISO, 'ALL') : [];
    const projectedEndOfMonth = Math.round((totalBalance + restOfMonthFlows.reduce((s, f) => s + f.impact, 0)) * 100) / 100;
    const nextWeekFlows = collectFutureFlows(nextWeekStartISO, nextWeekEndISO, 'ALL');
    const nextWeekScheduledExpenses = nextWeekFlows.filter((f) => f.impact < 0).reduce((s, f) => s + Math.abs(f.impact), 0);
    const nextWeekScheduledIncome = nextWeekFlows.filter((f) => f.impact > 0).reduce((s, f) => s + f.impact, 0);

    // Planificateur d'envies (avec mode cas_par_cas vs cascade + estimation réaliste)
    const plannerMode = profSettings.plannerMode === 'cascade' ? 'cascade' : 'cas_par_cas';
    const plannerOrder = Array.isArray(profSettings.plannerOrder) ? profSettings.plannerOrder.map(String) : [];
    const sortedPlanner = [...plannerItems.filter((it) => it && (!it.user_id || String(it.user_id) === userId))].sort((a, b) => {
        const ia = plannerOrder.indexOf(String(a.id));
        const ib = plannerOrder.indexOf(String(b.id));
        if (ia === -1 && ib === -1) return 0;
        if (ia === -1) return 1;
        if (ib === -1) return -1;
        return ia - ib;
    });
    const plannerCards: Array<{ name: string; targetCost: number; allocated: number; missing: number; pct: number; isComplete: boolean; horizonText: string }> = [];
    const cascadeConsumedByAcc = new Map<string, number>();

    for (const item of sortedPlanner) {
        const targetCost = Math.max(0, Number(item.cost) || 0);
        const rawAcc = String(item.target_account_id || '');
        const accId = activeAccIds.has(rawAcc) ? rawAcc : (activeAccounts[0] ? String(activeAccounts[0].id) : '');
        if (!accId || targetCost <= 0) continue;

        const accBal = Math.round((balByAcc.get(accId) || 0) * 100) / 100;
        const accSafety = safetyMap.get(accId) || 0;
        const rawHeadroom = Math.max(0, accBal - accSafety);
        const alreadyTaken = plannerMode === 'cascade' ? (cascadeConsumedByAcc.get(accId) || 0) : 0;
        const availHeadroom = Math.max(0, rawHeadroom - alreadyTaken);
        const allocated = Math.min(targetCost, availHeadroom);
        if (plannerMode === 'cascade') cascadeConsumedByAcc.set(accId, alreadyTaken + allocated);

        const missing = Math.max(0, Math.round((targetCost - allocated) * 100) / 100);
        const pct = Math.min(100, Math.round((allocated / targetCost) * 100));
        const isComplete = missing <= 0;
        let horizonText = '';

        if (!isComplete) {
            const yearAheadISO = addDaysISO(todayISO, 365);
            const accFlows = collectFutureFlows(tomorrowISO, yearAheadISO, accId).sort((a, b) => a.date.localeCompare(b.date));
            const requiredTotal = accSafety + alreadyTaken + targetCost;
            let running = accBal;
            let reachedDate = '';
            const dayAgg = new Map<string, number>();
            for (const f of accFlows) dayAgg.set(f.date, (dayAgg.get(f.date) || 0) + f.impact);
            for (const [dISO, delta] of Array.from(dayAgg.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
                running += delta;
                if (running >= requiredTotal) {
                    reachedDate = dISO;
                    break;
                }
            }
            if (reachedDate) {
                horizonText = `estimé vers le ${formatFrDayHeader(reachedDate).toLowerCase()}`;
            } else {
                let perpDaily = 0;
                for (const r of recurring) {
                    if (!r || recurringMeta?.[r.id]?.paused || r.end_date) continue;
                    const srcId = String(r.account_id || r.accountId || '');
                    const dstId = String(r.target_account_id || r.targetAccountId || '');
                    const amt = Number(r.amount) || 0;
                    let impact = 0;
                    if (r.type === 'transfer') {
                        if (srcId === accId) impact -= amt;
                        if (dstId === accId) impact += amt;
                    } else if (srcId === accId) {
                        impact = r.type === 'income' ? amt : -amt;
                    }
                    if (impact !== 0) perpDaily += impact / getCycleDaysAvgBot(recurringMeta?.[r.id]?.periodicity);
                }
                if (perpDaily > 0.01) {
                    const remainingNeed = Math.max(missing, requiredTotal - running);
                    const estDays = Math.ceil(365 + remainingNeed / perpDaily);
                    const months = Math.max(1, Math.round(estDays / 30.4375));
                    horizonText = `d’ici environ ${months} mois`;
                } else {
                    horizonText = 'revenus futurs actuels insuffisants';
                }
            }
        }

        plannerCards.push({ name: String(item.name || 'Envie'), targetCost, allocated, missing, pct, isComplete, horizonText });
    }
    const readyPlannerCards = plannerCards.filter((c) => c.isComplete);
    const pendingPlannerCards = plannerCards.filter((c) => !c.isComplete);
    const nextPlannerCard = pendingPlannerCards[0] || null;

    // Factures client
    const openInvoices = invoices.filter(
        (inv) => inv && (!inv.user_id || String(inv.user_id) === userId) && inv.status !== 'Paid' && inv.status !== 'Draft'
    );
    const overdueInvoices = openInvoices.filter((inv) => {
        const due = inv.due_date && /^\d{4}-\d{2}-\d{2}/.test(String(inv.due_date)) ? String(inv.due_date).slice(0, 10) : '';
        return Boolean(due && due < todayISO);
    });
    const pendingInvoicesTotal = openInvoices.reduce((s, inv) => s + (Number(inv.total) || 0), 0);

    // --- 2. AGENDA & CRÉNEAUX LIBRES ---
    const partsByEv = new Map<string, Array<{ email: string; status: string }>>();
    for (const ep of eventParticipants) {
        const k = String(ep.event_id);
        const arr = partsByEv.get(k) || [];
        arr.push({ email: normalizeEmail(ep.user_email), status: String(ep.status || 'pending').toLowerCase() });
        partsByEv.set(k, arr);
    }

    const allowedTodoLists = new Set<string>(['default']);
    for (const l of todoLists) if (String(l.user_id) === userId) allowedTodoLists.add(String(l.id));
    if (cleanEmail) {
        for (const sh of todoListShares) if (normalizeEmail(sh.user_email) === cleanEmail) allowedTodoLists.add(String(sh.list_id));
    }

    const nowCeilMin = (now.getUTCSeconds() > 0 || now.getUTCMilliseconds() > 0)
        ? Math.min(1440, locNow.minutesOfDay + 1)
        : locNow.minutesOfDay;
    const todayAvail = computeDayAvailabilityInTZ({
        targetDateISO: todayISO,
        minStartMin: nowCeilMin,
        timezone,
        userId,
        userEmail: cleanEmail,
        calendarEvents,
        partsByEv,
        todos,
        allowedTodoListIds: allowedTodoLists,
        profSettings,
    });
    const tomorrowAvail = computeDayAvailabilityInTZ({
        targetDateISO: tomorrowISO,
        minStartMin: null,
        timezone,
        userId,
        userEmail: cleanEmail,
        calendarEvents,
        partsByEv,
        todos,
        allowedTodoListIds: allowedTodoLists,
        profSettings,
    });

    const nowMs = now.getTime();
    const todayEvents = todayAvail.dayEvents;
    const remainingTodayEvents = todayEvents.filter((item) => item.isAllDay || item.startMs > nowMs || item.endMs > nowMs);
    const tomorrowEvents = tomorrowAvail.dayEvents;
    const nextWeekEvents: Array<{ title: string; isAllDay: boolean; startMs: number; timeStr: string; dateISO: string }> = [];

    for (const ev of calendarEvents) {
        if (!ev?.start_time) continue;
        const isOwner = String(ev.user_id) === userId;
        const parts = partsByEv.get(String(ev.id)) || [];
        const myPart = cleanEmail ? parts.find((p) => p.email === cleanEmail) : undefined;
        const legacyInv = Boolean(cleanEmail && hasInvitedEmail(ev.invited_email, cleanEmail));
        if (!isOwner && !myPart && !legacyInv) continue;
        if (isOwner && String(ev.status || '').toLowerCase() === 'declined') continue;
        if (!isOwner && myPart?.status === 'declined') continue;

        const sDt = new Date(String(ev.start_time));
        if (Number.isNaN(sDt.getTime())) continue;
        const sLoc = getLocalDateAndMinutes(sDt, timezone);
        if (sLoc.dateISO >= nextWeekStartISO && sLoc.dateISO <= nextWeekEndISO) {
            nextWeekEvents.push({
                title: String(ev.title || 'Sans titre'),
                isAllDay: Boolean(ev.is_all_day),
                startMs: sDt.getTime(),
                timeStr: sLoc.timeStr,
                dateISO: sLoc.dateISO,
            });
        }
    }
    nextWeekEvents.sort((a, b) => a.startMs - b.startMs);

    const bestSlot = todayAvail.bestSlot;
    const focusWindowText = bestSlot
        ? `${formatDurationShortBot(bestSlot.m)} entre ${formatMinutesHHMMBot(bestSlot.s, 'h', false)} et ${formatMinutesHHMMBot(bestSlot.e, 'h', true)}`
        : '';
    const todaySlotsShortText = formatFreeSlotsSummaryBot(todayAvail.freeSlots, 3);
    const todaySlotsFullText = formatFreeSlotsSummaryBot(todayAvail.freeSlots, 6);
    const tomorrowSlotsShortText = formatFreeSlotsSummaryBot(tomorrowAvail.freeSlots, 4);

    // --- 3. TÂCHES & PROJETS ---
    const openTodos = todos.filter((t) => {
        if (!t || t.completed || String(t.status || '').toLowerCase() === 'done') return false;
        const lid = String(t.list_id || 'default');
        if (lid === 'default') return String(t.user_id) === userId;
        return allowedTodoLists.has(lid);
    });

    const overdueTodos: any[] = [];
    const todayTodos: any[] = [];
    const tomorrowTodos: any[] = [];
    const upcomingSoonTodos: Array<any> = [];
    const nextWeekTodos: Array<any> = [];
    const highPriorityBacklog: any[] = [];

    for (const t of openTodos) {
        const dlRaw = t.deadline && /^\d{4}-\d{2}-\d{2}/.test(String(t.deadline)) ? String(t.deadline).slice(0, 10) : '';
        const schedRaw = t.scheduled_date ? resolveDateISOInTZ(t.scheduled_date, timezone) : '';
        const dl = dlRaw || schedRaw;
        if (dl) {
            if (dl < todayISO) overdueTodos.push({ ...t, dueISO: dl });
            else if (dl === todayISO) todayTodos.push({ ...t, dueISO: dl });
            else if (dl === tomorrowISO) tomorrowTodos.push({ ...t, dueISO: dl });
            else if (dl <= soonLimitISO) upcomingSoonTodos.push({ ...t, dueISO: dl });
            if (dl >= nextWeekStartISO && dl <= nextWeekEndISO) nextWeekTodos.push({ ...t, dueISO: dl });
        } else if (t.priority === 'high') {
            highPriorityBacklog.push(t);
        }
    }
    const todayEstimatedMins = [...overdueTodos, ...todayTodos].reduce((s, t) => s + (Number(t.duration_minutes) > 0 ? Number(t.duration_minutes) : 0), 0);

    const finishedSet = new Set(['terminé', 'termine', 'done', 'completed', 'archived', 'archivé', 'archive', 'annulé', 'annule', 'cancelled', 'canceled']);
    const sharedProjIds = new Set<string>(
        projectShares.filter((s) => cleanEmail && normalizeEmail(s.user_email) === cleanEmail).map((s) => String(s.project_id))
    );
    const accessibleProjects = projects.filter(
        (p) => p && (!p.user_id || String(p.user_id) === userId || sharedProjIds.has(String(p.id))) && !finishedSet.has(String(p.status || '').trim().toLowerCase())
    );
    const urgentProjects: Array<{ title: string; deadlineISO: string; stepTitle: string | null }> = [];
    const nextWeekProjects: Array<{ title: string; deadlineISO: string }> = [];
    const urgentProjectSteps: Array<{ projectTitle: string; stepTitle: string; dueISO: string }> = [];
    const nextWeekProjectSteps: Array<{ projectTitle: string; stepTitle: string; dueISO: string }> = [];
    const projectSummaries: Array<{ title: string; progress: number; deadlineISO: string | null; stepTitle: string | null }> = [];

    for (const pr of accessibleProjects) {
        const dl = pr.deadline && /^\d{4}-\d{2}-\d{2}/.test(String(pr.deadline)) ? String(pr.deadline).slice(0, 10) : '';
        const steps = flattenIncompleteProjectSteps(pr.objectives || []);
        const nextStepTitle = steps[0]?.title || null;
        if (dl && dl <= soonLimitISO) urgentProjects.push({ title: String(pr.title || 'Projet'), deadlineISO: dl, stepTitle: nextStepTitle });
        if (dl && dl >= nextWeekStartISO && dl <= nextWeekEndISO) nextWeekProjects.push({ title: String(pr.title || 'Projet'), deadlineISO: dl });
        for (const st of steps) {
            if (st.dueDate <= soonLimitISO) urgentProjectSteps.push({ projectTitle: String(pr.title || 'Projet'), stepTitle: st.title, dueISO: st.dueDate });
            if (st.dueDate >= nextWeekStartISO && st.dueDate <= nextWeekEndISO) nextWeekProjectSteps.push({ projectTitle: String(pr.title || 'Projet'), stepTitle: st.title, dueISO: st.dueDate });
        }
        projectSummaries.push({ title: String(pr.title || 'Projet'), progress: calculateProjectProgressBot(pr.objectives, pr.progress), deadlineISO: dl || null, stepTitle: nextStepTitle });
    }

    // --- 4. HABITUDES ---
    const activeHabits = habits.filter((h) => h && !h.is_archived);
    const logsByHabit = new Map<string, Set<string>>();
    for (const l of habitLogs) {
        if (!l || l.completed === false) continue;
        const dISO = resolveDateISOInTZ(l.date, timezone);
        if (!dISO) continue;
        const hk = String(l.habit_id);
        if (!logsByHabit.has(hk)) logsByHabit.set(hk, new Set());
        logsByHabit.get(hk)!.add(dISO);
    }
    const globalHabitStart = String(profSettings.habitTrackerStartDate || profSettings.habit_global_start_date || '');
    const dueTodayHabits: any[] = [];
    const doneTodayHabits: any[] = [];
    const pendingTodayHabits: any[] = [];
    const catchupHabits: any[] = [];
    let bestStreakHabit: { name: string; streak: number } | null = null;
    let weekDoneSlots = 0;
    let weekDueSlots = 0;
    let weakestWeekHabit: { name: string; pct: number } | null = null;

    for (const h of activeHabits) {
        const doneSet = logsByHabit.get(String(h.id)) || new Set<string>();
        const ev = evaluateHabitCycleBriefing(h, doneSet, todayISO, todayISO, globalHabitStart);
        const wdToday = ev.weekDays.find((d) => d.dateStr === todayISO);
        const isDoneToday = doneSet.has(todayISO) || Boolean(wdToday?.isDone);
        const isDue = Boolean(wdToday && wdToday.isActiveDay && (wdToday.isScheduled || wdToday.isCatchupSlot || isDoneToday));
        const streak = calculateHabitStreakBriefing(h, doneSet, todayISO, globalHabitStart);
        const hName = String(h.name || 'Habitude');

        if (isDue) {
            dueTodayHabits.push(hName);
            if (isDoneToday) doneTodayHabits.push(hName);
            else {
                pendingTodayHabits.push(hName);
                if (wdToday?.status === 'catchup') catchupHabits.push(hName);
                if (!bestStreakHabit || streak > bestStreakHabit.streak) bestStreakHabit = { name: hName, streak };
            }
        }

        let hDue = 0;
        let hDone = 0;
        for (let dOff = 0; dOff <= dayIdxMon0; dOff++) {
            const dIso = addDaysISO(weekStartISO, dOff);
            const evD = (dIso >= ev.cycleStart && dIso <= ev.cycleEnd)
                ? ev
                : evaluateHabitCycleBriefing(h, doneSet, dIso, todayISO, globalHabitStart);
            const wd = evD.weekDays.find((x) => x.dateStr === dIso);
            if (!wd || !wd.isActiveDay) continue;
            if (wd.isScheduled || wd.isDone) {
                hDue++;
                weekDueSlots++;
                if (wd.isDone || wd.status === 'compensated') {
                    hDone++;
                    weekDoneSlots++;
                }
            }
        }
        if (hDue >= 2 && hDone < hDue) {
            const pctH = Math.round((hDone / hDue) * 100);
            if (!weakestWeekHabit || pctH < weakestWeekHabit.pct) weakestWeekHabit = { name: hName, pct: pctH };
        }
    }
    const weekHabitRate = weekDueSlots > 0 ? Math.round((weekDoneSlots / weekDueSlots) * 100) : null;

    // --- 5. RÉSUMÉ CONCIS DU MENU PRINCIPAL ---
    const homeLines: string[] = [];
    if (period === 'evening') {
        homeLines.push(
            escapeHtml(
                `${salutation}, vous disposez de ${formatEuroProseBot(totalBalance)} ce soir` +
                (todaySpent > 0 ? ` après ${formatEuroProseBot(todaySpent)} dépensés aujourd’hui${topTodayCat ? ` (surtout en ${topTodayCat[0]})` : ''}` : ' (aucune dépense aujourd’hui)') +
                (todayIncome > 0 ? ` et ${formatEuroProseBot(todayIncome)} d’encaissements.` : '.')
            )
        );
    } else {
        homeLines.push(
            escapeHtml(
                `${salutation}, votre trésorerie s’élève à ${formatEuroProseBot(totalBalance)}` +
                (projectedEndOfMonth !== totalBalance ? ` (projection fin de mois à ${formatEuroProseBot(projectedEndOfMonth)}).` : '.')
            )
        );
    }

    const budgetAlerts: string[] = [];
    if (safetyAlerts.length > 0) {
        budgetAlerts.push(formatNamedListBot(safetyAlerts, (a) => `${a.name} (${formatEuroProseBot(a.balance)} / seuil ${formatEuroProseBot(a.minBase)})`, 2));
    }
    if (ceilingEval.exceeded.length > 0) {
        budgetAlerts.push(`plafond ${ceilingEval.exceeded.slice(0, 2).map((c) => `${c.category} (-${formatEuroProseBot(Math.abs(c.remaining))})`).join(' et ')} dépassé`);
    } else if (ceilingEval.warnings.length > 0) {
        budgetAlerts.push(`plafond ${ceilingEval.warnings[0].category} à ${Math.round(ceilingEval.warnings[0].pct)}%`);
    }
    if (overdueInvoices.length > 0) {
        const f0 = overdueInvoices[0];
        budgetAlerts.push(`facture ${f0.number || 'en attente'}${f0.client_name ? ` (${f0.client_name})` : ''} en retard`);
    }
    if (budgetAlerts.length > 0) {
        homeLines.push(escapeHtml(`Attention côté finances : ${budgetAlerts.join(', et ')}.`));
    }

    if (nextPlannerCard) {
        homeLines.push(
            escapeHtml(`Planificateur : il vous reste ${formatEuroProseBot(nextPlannerCard.missing)} à économiser pour « ${nextPlannerCard.name} » (${nextPlannerCard.pct}% réunis${nextPlannerCard.horizonText ? `, ${nextPlannerCard.horizonText}` : ''}).`)
        );
    } else if (readyPlannerCards.length > 0) {
        const r0 = readyPlannerCards[0];
        homeLines.push(escapeHtml(`Bonne nouvelle : votre envie « ${r0.name} » (${formatEuroProseBot(r0.targetCost)}) est finançable sans toucher à votre sécurité.`));
    }

    if (remainingTodayEvents.length > 0) {
        homeLines.push(
            escapeHtml(`Agenda du jour : ${formatNamedListBot(remainingTodayEvents, (ev) => `« ${ev.title} » (${ev.isAllDay ? 'journée' : ev.timeProse})`, 4)}${todayAvail.freeSlots.length > 0 ? ` · Dispos (${todayAvail.bounds.shortLabel}) : ${todaySlotsShortText}` : ''}.`)
        );
    } else {
        homeLines.push(
            escapeHtml(
                todayAvail.freeSlots.length > 0
                    ? `${period === 'evening' ? 'Plus aucun rendez-vous prévu d’ici ce soir' : 'Votre agenda est libre aujourd’hui'} (${todayAvail.bounds.shortLabel} : ${todaySlotsShortText}).`
                    : (period === 'evening' ? 'Plus aucun rendez-vous prévu d’ici ce soir.' : 'Votre agenda est libre aujourd’hui.')
            )
        );
    }

    if (overdueTodos.length > 0 && todayTodos.length > 0) {
        homeLines.push(
            escapeHtml(`Attention, ${overdueTodos.length} tâche${overdueTodos.length > 1 ? 's sont' : ' est'} en retard (${formatNamedListBot(overdueTodos, (t) => `« ${t.text} »`, 3)}), et ${todayTodos.length} prévue${todayTodos.length > 1 ? 's' : ''} aujourd’hui (${formatNamedListBot(todayTodos, (t) => `« ${t.text} »`, 3)}).`)
        );
    } else if (overdueTodos.length > 0) {
        homeLines.push(
            escapeHtml(`Attention, ${overdueTodos.length} tâche${overdueTodos.length > 1 ? 's sont' : ' est'} en retard : ${formatNamedListBot(overdueTodos, (t) => `« ${t.text} » (${formatRelativeWhenBot(t.dueISO, todayISO, 'prevu_f')})`, 3)}.`)
        );
    } else if (todayTodos.length > 0) {
        homeLines.push(
            escapeHtml(`Tâches à faire aujourd’hui : ${formatNamedListBot(todayTodos, (t) => `« ${t.text} »`, 4)}${todayEstimatedMins > 0 ? ` (~${formatDurationShortBot(todayEstimatedMins)} estimées)` : ''}.`)
        );
    } else if (highPriorityBacklog.length > 0) {
        homeLines.push(escapeHtml(`À traiter en priorité : ${formatNamedListBot(highPriorityBacklog, (t) => `« ${t.text} »`, 3)}.`));
    } else {
        homeLines.push('Aucune tâche urgente en retard ni prévue aujourd’hui.');
    }

    if (urgentProjectSteps.length > 0 || urgentProjects.length > 0) {
        const projParts: string[] = [];
        for (const pr of urgentProjects.slice(0, 2)) {
            projParts.push(`votre projet « ${pr.title} » ${formatRelativeWhenBot(pr.deadlineISO, todayISO, 'echeance')}${pr.stepTitle ? ` (prochaine étape : « ${pr.stepTitle} »)` : ''}`);
        }
        for (const st of urgentProjectSteps.slice(0, 2)) {
            projParts.push(`l’étape « ${st.stepTitle} » sur « ${st.projectTitle} » ${formatRelativeWhenBot(st.dueISO, todayISO, 'echeance')}`);
        }
        const isUrgentNow = urgentProjects.some((p) => p.deadlineISO <= tomorrowISO) || urgentProjectSteps.some((s) => s.dueISO <= tomorrowISO);
        homeLines.push(escapeHtml(`${isUrgentNow ? 'Attention : ' : 'À suivre côté projets : '}${projParts.join(' · ')}.`));
    }

    if (dueTodayHabits.length > 0) {
        if (pendingTodayHabits.length > 0) {
            homeLines.push(
                escapeHtml(`Habitudes du jour (${doneTodayHabits.length}/${dueTodayHabits.length}) : il reste ${formatNamedListBot(pendingTodayHabits, (n) => `« ${n} »`, 4)} à valider${bestStreakHabit && bestStreakHabit.streak >= 2 ? ` (série de ${bestStreakHabit.streak} j sur « ${bestStreakHabit.name} »)` : ''}.`)
            );
        } else {
            homeLines.push(escapeHtml(`Toutes vos habitudes du jour sont validées (${formatNamedListBot(doneTodayHabits, (n) => `« ${n} »`, 4)}).`));
        }
    }

    const tomorrowProjects = urgentProjects.filter((p) => p.deadlineISO === tomorrowISO);
    const tomorrowSteps = urgentProjectSteps.filter((s) => s.dueISO === tomorrowISO);
    if (tomorrowEvents.length > 0 || tomorrowTodos.length > 0 || tomorrowProjects.length > 0 || tomorrowSteps.length > 0) {
        const partsTom: string[] = [];
        if (tomorrowEvents.length > 0) {
            partsTom.push(
                tomorrowEvents.length === 1
                    ? `rendez-vous « ${tomorrowEvents[0].title} » ${tomorrowEvents[0].isAllDay ? '(journée)' : tomorrowEvents[0].timeProse}`
                    : `${tomorrowEvents.length} rendez-vous (${formatNamedListBot(tomorrowEvents, (ev) => `« ${ev.title} » ${ev.isAllDay ? '(journée)' : ev.timeProse}`, 3)})`
            );
        }
        if (tomorrowTodos.length > 0) {
            partsTom.push(
                tomorrowTodos.length === 1
                    ? `la tâche « ${tomorrowTodos[0].text} »`
                    : `${tomorrowTodos.length} tâches (${formatNamedListBot(tomorrowTodos, (t) => `« ${t.text} »`, 3)})`
            );
        }
        if (tomorrowSteps.length > 0) partsTom.push(`l’étape « ${tomorrowSteps[0].stepTitle} » (« ${tomorrowSteps[0].projectTitle} »)`);
        if (tomorrowProjects.length > 0) partsTom.push(`l’échéance du projet « ${tomorrowProjects[0].title} »`);
        homeLines.push(escapeHtml(`Demain : ${formatNamedListBot(partsTom, (x) => x, 5)}.`));
    } else {
        homeLines.push('Demain s’annonce libre dans votre agenda.');
    }

    const homeMenuHtml = joinTelegramBlocks([
        `<b>RÉSUMÉ · ${escapeHtml(formatFrDayHeader(todayISO))}</b>`,
        `<blockquote>${homeLines.join('\n\n')}</blockquote>`,
    ]);

    // --- 6. BILAN DÉTAILLÉ ---
    const accDetailParts = activeAccounts.slice(0, 5).map((a) => `${a.name} : ${formatEuroProseBot(balByAcc.get(String(a.id)) || 0)}`);
    const accDetailFrag = accDetailParts.length > 0 ? ` (${accDetailParts.join(' ; ')}${activeAccounts.length > 5 ? '…' : ''})` : '';
    const finSectionLines: string[] = [
        escapeHtml(
            `${salutation}, votre trésorerie globale s’établit à ${formatEuroProseBot(totalBalance)}${accDetailFrag}` +
            (globalSafety > 0 ? `, pour une réserve de sécurité de ${formatEuroProseBot(globalSafety)}` : '') +
            '.' +
            (safetyAlerts.length > 0 ? ` Attention : ${safetyAlerts.map((a) => `${a.name} passe sous son seuil (${formatEuroProseBot(a.balance)} / ${formatEuroProseBot(a.minBase)})`).join(', ')}.` : '')
        ),
        escapeHtml(
            (todaySpent > 0
                ? (avgDailyExpense30d >= 5 && todaySpent > avgDailyExpense30d * 1.4
                    ? `Dépenses du jour (${formatEuroProseBot(todaySpent)}) supérieures à votre moyenne des 30 derniers jours (${formatEuroProseBot(avgDailyExpense30d)}/j). `
                    : `Vous avez dépensé ${formatEuroProseBot(todaySpent)} aujourd’hui (moyenne 30 j : ${formatEuroProseBot(avgDailyExpense30d)}/j). `)
                : '') +
            `Sur le mois en cours : ${formatEuroProseBot(monthSpent)} de dépenses pour ${formatEuroProseBot(monthIncome)} d’entrées, avec une projection fin de mois à ${formatEuroProseBot(projectedEndOfMonth)}.`
        ),
    ];
    if (ceilingEval.exceeded.length > 0) {
        finSectionLines.push(escapeHtml(`Plafonds dépassés : ${ceilingEval.exceeded.map((c) => `${c.category} (-${formatEuroProseBot(Math.abs(c.remaining))})`).join(', ')}.`));
    } else if (ceilingEval.warnings.length > 0) {
        finSectionLines.push(escapeHtml(`Plafonds proches de la limite : ${ceilingEval.warnings.map((c) => `${c.category} à ${Math.round(c.pct)}% (reste ${formatEuroProseBot(Math.max(0, c.remaining / daysLeftInMonth))}/j)`).join(', ')}.`));
    } else if (ceilingEval.fastPace.length > 0) {
        const fp = ceilingEval.fastPace[0];
        finSectionLines.push(escapeHtml(`Rythme soutenu sur ${fp.category} (${Math.round(fp.pct)}% consommés pour ${fp.monthElapsedPct}% du mois écoulé).`));
    } else if (ceilingEval.items.length > 0) {
        finSectionLines.push('Vos plafonds mensuels restent maîtrisés sur l’ensemble des catégories.');
    }

    const plannerDetailFrags: string[] = [];
    if (readyPlannerCards.length > 0) {
        plannerDetailFrags.push(`${readyPlannerCards.length} envie${readyPlannerCards.length > 1 ? 's' : ''} finançable${readyPlannerCards.length > 1 ? 's' : ''} (${readyPlannerCards.slice(0, 3).map((c) => `« ${c.name} » à ${formatEuroProseBot(c.targetCost)}`).join(', ')})`);
    }
    if (pendingPlannerCards.length > 0) {
        plannerDetailFrags.push(pendingPlannerCards.slice(0, 3).map((c) => `« ${c.name} » : ${formatEuroProseBot(c.allocated)} / ${formatEuroProseBot(c.targetCost)}, reste ${formatEuroProseBot(c.missing)}${c.horizonText ? ` (${c.horizonText})` : ''}`).join(' ; '));
    }
    if (plannerDetailFrags.length > 0) {
        finSectionLines.push(escapeHtml(`Planificateur : ${plannerDetailFrags.join(' · ')}.`));
    }
    if (openInvoices.length > 0) {
        finSectionLines.push(
            escapeHtml(`Facturation : ${formatEuroProseBot(pendingInvoicesTotal)} en attente sur ${openInvoices.length} facture${openInvoices.length > 1 ? 's' : ''}${overdueInvoices.length > 0 ? ` (en retard : ${formatNamedListBot(overdueInvoices, (inv) => `${inv.number || 'Facture'}${inv.client_name ? ` — ${inv.client_name}` : ''}`, 3)})` : ''}.`)
        );
    }

    const orgSectionLines: string[] = [
        escapeHtml(
            todayEvents.length > 0
                ? `Agenda du jour (${todayEvents.length}) : ${formatNamedListBot(todayEvents, (ev) => `${ev.isAllDay ? 'Journée' : ev.timeShort} « ${ev.title} »`, 5)}${todayAvail.freeSlots.length > 0 ? ` — créneaux libres (${todayAvail.bounds.shortLabel}) : ${todaySlotsFullText}${focusWindowText ? ` · meilleur bloc : ${focusWindowText}` : ''}` : ''}.`
                : `Agenda du jour : libre${todayAvail.freeSlots.length > 0 ? ` — créneaux libres (${todayAvail.bounds.shortLabel}) : ${todaySlotsFullText}` : ''}.`
        ),
        escapeHtml(
            tomorrowEvents.length > 0
                ? `Agenda de demain (${tomorrowEvents.length}) : ${formatNamedListBot(tomorrowEvents, (ev) => `${ev.isAllDay ? 'Journée' : ev.timeShort} « ${ev.title} »`, 4)}${tomorrowAvail.freeSlots.length > 0 ? ` — dispos (${tomorrowAvail.bounds.shortLabel}) : ${tomorrowSlotsShortText}` : ''}.`
                : `Agenda de demain : libre côté rendez-vous${tomorrowAvail.freeSlots.length > 0 ? ` (${tomorrowAvail.bounds.shortLabel} : ${tomorrowSlotsShortText})` : ''}.`
        ),
    ];
    if (overdueTodos.length > 0) {
        orgSectionLines.push(escapeHtml(`Tâches en retard (${overdueTodos.length}) : ${formatNamedListBot(overdueTodos, (t) => `« ${t.text} » (${formatRelativeWhenBot(t.dueISO, todayISO, 'prevu_f')})`, 4)}.`));
    }
    if (todayTodos.length > 0) {
        orgSectionLines.push(escapeHtml(`Tâches du jour (${todayTodos.length}) : ${formatNamedListBot(todayTodos, (t) => `« ${t.text} »`, 4)}${todayEstimatedMins > 0 ? ` (~${formatDurationShortBot(todayEstimatedMins)})` : ''}.`));
    } else if (overdueTodos.length === 0) {
        orgSectionLines.push('Tâches du jour : aucune échéance fixée pour aujourd’hui.');
    }
    if (tomorrowTodos.length > 0 || upcomingSoonTodos.length > 0) {
        const soonP: string[] = [];
        if (tomorrowTodos.length > 0) soonP.push(`demain : ${formatNamedListBot(tomorrowTodos, (t) => `« ${t.text} »`, 3)}`);
        if (upcomingSoonTodos.length > 0) soonP.push(`sous 3 j : ${formatNamedListBot(upcomingSoonTodos, (t) => `« ${t.text} »`, 3)}`);
        orgSectionLines.push(escapeHtml(`À venir — ${soonP.join(' ; ')}.`));
    }
    if (projectSummaries.length > 0) {
        const sortedProjs = [...projectSummaries].sort((a, b) => (a.deadlineISO && (!b.deadlineISO || a.deadlineISO < b.deadlineISO) ? -1 : 1));
        orgSectionLines.push(
            escapeHtml(`Projets actifs (${sortedProjs.length}) : ${sortedProjs.slice(0, 3).map((p) => {
                const dlP = p.deadlineISO ? `, ${formatRelativeWhenBot(p.deadlineISO, todayISO, 'echeance')}` : '';
                const stP = p.stepTitle ? `, prochaine étape : « ${p.stepTitle} »` : '';
                return `« ${p.title} » (${p.progress}%${dlP}${stP})`;
            }).join(' ; ')}.`)
        );
    }

    const weekDeltaPct = prevWeekSpent > 0 ? Math.round(((weekSpent - prevWeekSpent) / prevWeekSpent) * 100) : null;
    const discSectionLines: string[] = [
        escapeHtml(
            dueTodayHabits.length > 0
                ? `Habitudes du jour : ${doneTodayHabits.length}/${dueTodayHabits.length} validées${pendingTodayHabits.length > 0 ? ` — reste ${formatNamedListBot(pendingTodayHabits, (n) => `« ${n} »`, 4)}` : ''}${catchupHabits.length > 0 ? ` ; rattrapages : ${formatNamedListBot(catchupHabits, (n) => `« ${n} »`, 3)}` : ''}${bestStreakHabit && bestStreakHabit.streak >= 2 ? ` ; série de ${bestStreakHabit.streak} j sur « ${bestStreakHabit.name} »` : ''}.`
                : 'Aucune habitude programmée aujourd’hui.'
        ),
        escapeHtml(
            `Semaine en cours : ${formatEuroProseBot(weekSpent)} dépensés` +
            (weekDeltaPct !== null ? ` (${weekDeltaPct > 0 ? `+${weekDeltaPct}%` : `${weekDeltaPct}%`} vs semaine dernière : ${formatEuroProseBot(prevWeekSpent)})` : '') +
            (topWeekCat ? `, poste n°1 ${topWeekCat[0]} (${formatEuroProseBot(topWeekCat[1])})` : '') +
            `, pour ${formatEuroProseBot(weekIncome)} encaissés` +
            (weekHabitRate !== null ? ` · régularité habitudes : ${weekHabitRate}%${weakestWeekHabit ? ` (« ${weakestWeekHabit.name} » à ${weakestWeekHabit.pct}%)` : ''}.` : '.')
        ),
        escapeHtml(
            `Semaine prochaine : ${nextWeekEvents.length} rendez-vous${nextWeekEvents.length > 0 ? ` (${formatNamedListBot(nextWeekEvents, (ev) => `« ${ev.title} »`, 3)})` : ''}, ` +
            `${nextWeekTodos.length + nextWeekProjectSteps.length + nextWeekProjects.length} échéance${nextWeekTodos.length + nextWeekProjectSteps.length + nextWeekProjects.length > 1 ? 's' : ''}` +
            (nextWeekScheduledExpenses > 0 || nextWeekScheduledIncome > 0 ? ` et solde prévu de ${formatEuroProseBot(nextWeekScheduledIncome - nextWeekScheduledExpenses, true)}.` : '.')
        ),
    ];

    const detailedBilanHtml = joinTelegramBlocks([
        `<b>BILAN DÉTAILLÉ · ${escapeHtml(formatFrDayHeader(todayISO))}</b>`,
        `<blockquote><b>FINANCES &amp; PROJECTION</b>\n${finSectionLines.join('\n\n')}</blockquote>`,
        `<blockquote><b>ORGANISATION &amp; PRIORITÉS</b>\n${orgSectionLines.join('\n\n')}</blockquote>`,
        `<blockquote><b>DISCIPLINE &amp; SEMAINE</b>\n${discSectionLines.join('\n\n')}</blockquote>`,
    ], 3920);

    return { homeMenuHtml, detailedBilanHtml };
};

const BOT_MAIN_MENU_MARKUP = {
    inline_keyboard: [
        [{ text: 'Bilan détaillé', callback_data: 'm:bilan_detail' }],
        [
            { text: '+ Dépense', callback_data: 'm:exp' },
            { text: '+ Revenu', callback_data: 'm:inc' },
        ],
        [
            { text: '+ Tâche To-Do', callback_data: 'm:todo' },
            { text: '+ Événement', callback_data: 'm:ev' },
        ],
        [
            { text: '+ Note', callback_data: 'm:note' },
            { text: 'Habitudes du jour', callback_data: 'q:hab' },
        ],
        [
            { text: 'Comptes & Solde', callback_data: 'q:bal' },
            { text: 'Plafonds', callback_data: 'q:ceil' },
        ],
        [
            { text: 'Mes Tâches', callback_data: 'q:todo' },
            { text: 'Planning du jour', callback_data: 'q:plan' },
        ],
        [
            { text: 'Mes Dispos', callback_data: 'q:dispo' },
            { text: 'Briefing', callback_data: 'm:brief' },
        ],
        [
            { text: 'Bilan Hebdo', callback_data: 'q:week' },
        ],
    ],
};

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN') ?? '';
    const cronSecret = Deno.env.get('TELEGRAM_CRON_SECRET') ?? '';

    if (!supabaseUrl || !serviceRoleKey) {
        return new Response(
            JSON.stringify({ ok: false, error: 'Variables SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY manquantes.' }),
            { status: 500, headers: JSON_HEADERS }
        );
    }

    if (!botToken) {
        return new Response(
            JSON.stringify({ ok: false, error: 'Secret TELEGRAM_BOT_TOKEN non configuré dans Supabase Edge Functions.' }),
            { status: 500, headers: JSON_HEADERS }
        );
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
    });

    const body = await req.json().catch(() => ({} as Record<string, unknown>));

    // -------------------------------------------------------------------------
    // MODE WEBHOOK TELEGRAM (Messages & Boutons Interactifs entrants)
    // -------------------------------------------------------------------------
    if (typeof body?.update_id === 'number') {
        const webhookSecret = await deriveWebhookSecret(botToken, cronSecret || serviceRoleKey);
        const providedWebhookSecret = String(req.headers.get('x-telegram-bot-api-secret-token') || '').trim();
        if (!timingSafeEqual(providedWebhookSecret, webhookSecret)) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Secret webhook invalide.' }),
                { status: 401, headers: JSON_HEADERS }
            );
        }

        const cb = body.callback_query as Record<string, any> | undefined;
        const msgObj = (body.message || cb?.message) as Record<string, any> | undefined;
        const chatId = String(msgObj?.chat?.id ?? cb?.from?.id ?? '').trim();
        const messageId = Number(msgObj?.message_id || 0);
        const cbData = cb?.data ? String(cb.data) : null;
        const cbId = cb?.id ? String(cb.id) : null;
        const incomingText = !cb && typeof (body.message as any)?.text === 'string'
            ? String((body.message as any).text).trim()
            : '';

        if (cbId) {
            await answerCallbackQuery(botToken, cbId);
        }
        if (!isValidChatId(chatId)) {
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }

        // Identifier l'utilisateur propriétaire de ce Chat ID (sécurité stricte)
        const { data: allProfiles } = await supabaseAdmin.from('profiles').select('id, settings, custom_labels');
        const matchedProfile = (allProfiles || []).find((p: any) => {
            const tg = p?.settings?.telegram;
            return tg && tg.enabled === true && String(tg.chatId || '').trim() === chatId;
        });

        if (!matchedProfile) {
            await sendTelegramMessage(
                botToken,
                chatId,
                '<b>Accès non connecté</b>\nRenseignez votre Chat ID (<code>' + escapeHtml(chatId) + '</code>) et activez Telegram dans Paramètres sur votre site.'
            );
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }

        const userId = String(matchedProfile.id);
        const profSettings = (matchedProfile.settings as Record<string, any>) || {};
        const tgCfg = profSettings.telegram || {};
        const tz = safeTimezone(tgCfg.timezone);

        const { data: authUserRes } = await supabaseAdmin.auth.admin.getUserById(userId);
        const userEmail = normalizeEmail(authUserRes?.user?.email || '');

        const { data: existingSession } = await supabaseAdmin
            .from('telegram_bot_sessions')
            .select('chat_id, user_id, flow, step, draft, last_update_id')
            .eq('chat_id', chatId)
            .maybeSingle();

        if (existingSession && Number(existingSession.last_update_id || 0) >= Number(body.update_id)) {
            return new Response(JSON.stringify({ ok: true, duplicate: true }), { status: 200, headers: JSON_HEADERS });
        }

        const saveSession = async (flow: string | null, step: string | null, draft: Record<string, any> = {}) => {
            await supabaseAdmin.from('telegram_bot_sessions').upsert({
                chat_id: chatId,
                user_id: userId,
                flow,
                step,
                draft,
                last_update_id: Number(body.update_id),
                updated_at: new Date().toISOString(),
            });
        };

        const reply = async (html: string, markup: Record<string, unknown> | null = undefined, preferEdit = false) => {
            if (preferEdit && messageId > 0) {
                const okEdit = await editTelegramMessage(botToken, chatId, messageId, html, markup ?? { inline_keyboard: [] });
                if (okEdit) return;
            }
            await sendTelegramMessage(botToken, chatId, html, markup ? { reply_markup: markup } : {});
        };

        const nowHook = new Date();
        const todayISO = getLocalDateAndMinutes(nowHook, tz).dateISO;
        const tomorrowISO = addDaysISO(todayISO, 1);
        const profileCustomLabels = (matchedProfile?.custom_labels && typeof matchedProfile.custom_labels === 'object') ? matchedProfile.custom_labels : {};
        const userMeta = (authUserRes?.user?.user_metadata && typeof authUserRes.user.user_metadata === 'object') ? authUserRes.user.user_metadata : {};
        const userFirstName = String(profileCustomLabels.userName || profSettings.userName || userMeta.full_name || userMeta.name || '').trim();

        const loadAndBuildSecretaryViews = async () => {
            const hMinus48 = new Date(nowHook.getTime() - 48 * 3600_000).toISOString();
            const hPlus15d = new Date(nowHook.getTime() + 15 * 24 * 3600_000).toISOString();
            const min366 = new Date(nowHook.getTime() - 366 * 24 * 3600_000).toISOString().slice(0, 10);
            const [accRes, accShRes] = await Promise.all([
                supabaseAdmin.from('accounts').select('id, user_id, name'),
                supabaseAdmin.from('account_shares').select('account_id, user_email'),
            ]);
            const preShared = new Set(
                (accShRes.data || [])
                    .filter((s: any) => userEmail && normalizeEmail(s?.user_email) === userEmail)
                    .map((s: any) => String(s.account_id))
            );
            const preAccessibleIds = (accRes.data || [])
                .filter((a: any) => a && a.id !== undefined && (!a.user_id || String(a.user_id) === userId || preShared.has(String(a.id))))
                .map((a: any) => a.id);

            const [
                txRes, sbRes, schedRes, recRes, planRes, invRes,
                evRes, epRes, tdRes, tdListRes, tdShRes, projRes, projShRes, habRes, habLogRes,
            ] = await Promise.all([
                fetchAllTransactions(supabaseAdmin, preAccessibleIds),
                supabaseAdmin.from('safety_bases').select('user_id, account_id, amount').eq('user_id', userId),
                supabaseAdmin.from('scheduled').select('id, user_id, account_id, target_account_id, date, status, amount, type, description'),
                supabaseAdmin.from('recurring').select('id, user_id, account_id, target_account_id, next_due_date, end_date, amount, type, description, day_of_month'),
                supabaseAdmin.from('planner_items').select('id, user_id, name, cost, target_account_id').eq('user_id', userId),
                supabaseAdmin.from('invoices').select('id, user_id, number, client_name, due_date, total, status').eq('user_id', userId),
                supabaseAdmin.from('calendar_events').select('id, user_id, title, start_time, end_time, is_all_day, invited_email, status').gte('start_time', hMinus48).lte('start_time', hPlus15d),
                supabaseAdmin.from('event_participants').select('event_id, user_email, status'),
                supabaseAdmin.from('todos').select('id, user_id, text, completed, status, priority, deadline, scheduled_date, duration_minutes, list_id').neq('completed', true),
                supabaseAdmin.from('todo_lists').select('id, user_id, name'),
                supabaseAdmin.from('todo_list_shares').select('list_id, user_email'),
                supabaseAdmin.from('projects').select('id, user_id, title, status, deadline, progress, objectives'),
                supabaseAdmin.from('project_shares').select('project_id, user_email'),
                supabaseAdmin.from('habits').select('id, user_id, name, is_archived, created_at, days_of_week, icon').eq('user_id', userId),
                supabaseAdmin.from('habit_logs').select('id, user_id, habit_id, date, completed').eq('user_id', userId).gte('date', min366),
            ]);

            return buildTelegramSecretaryViews({
                userId,
                userEmail,
                firstName: userFirstName,
                timezone: tz,
                now: nowHook,
                profSettings,
                accounts: accRes.data || [],
                accountShares: accShRes.data || [],
                transactions: txRes.data || [],
                safetyBases: sbRes.data || [],
                scheduled: schedRes.data || [],
                recurring: recRes.data || [],
                plannerItems: planRes.data || [],
                invoices: invRes.data || [],
                calendarEvents: evRes.data || [],
                eventParticipants: epRes.data || [],
                todos: tdRes.data || [],
                todoLists: tdListRes.data || [],
                todoListShares: tdShRes.data || [],
                projects: projRes.data || [],
                projectShares: projShRes.data || [],
                habits: habRes.data || [],
                habitLogs: habLogRes.data || [],
            });
        };

        const sendMenu = async (prefixNote = '', editCurrent = false) => {
            await saveSession(null, null, {});
            const { homeMenuHtml } = await loadAndBuildSecretaryViews();
            const fullHtml = prefixNote ? `${prefixNote}\n\n${homeMenuHtml}` : homeMenuHtml;
            await reply(fullHtml, BOT_MAIN_MENU_MARKUP, editCurrent);
        };

        const sendDetailedBilan = async (editCurrent = false) => {
            await saveSession(null, null, {});
            const { detailedBilanHtml } = await loadAndBuildSecretaryViews();
            await reply(
                detailedBilanHtml,
                {
                    inline_keyboard: [
                        [
                            { text: 'Habitudes du jour', callback_data: 'q:hab' },
                            { text: 'Plafonds', callback_data: 'q:ceil' },
                        ],
                        [
                            { text: 'Mes Tâches', callback_data: 'q:todo' },
                            { text: 'Comptes & Solde', callback_data: 'q:bal' },
                        ],
                        [{ text: '← Retour au menu', callback_data: 'm:menu_back' }],
                    ],
                },
                editCurrent
            );
        };

        const sendHelp = async (editCurrent = false) => {
            await saveSession(null, null, {});
            await reply(
                joinTelegramBlocks([
                    '<b>THUBAN OS · CAPACITÉS</b>',
                    tgCard('AJOUT RAPIDE', [
                        '▸ Dépenses &amp; revenus (montant + libellé)',
                        '▸ Tâches To-Do (intitulé, priorité, échéance)',
                        '▸ Événements Agenda (intitulé, date, horaire)',
                        '▸ Notes rapides (titre + contenu)',
                    ]),
                    tgCard('SUIVI &amp; CONSULTATION', [
                        '▸ Résumé du moment &amp; Bilan détaillé',
                        '▸ Comptes, soldes &amp; plafonds mensuels',
                        '▸ Planning, tâches &amp; projets en cours',
                        '▸ Validation directe des habitudes du jour',
                    ]),
                ]),
                {
                    inline_keyboard: [
                        [
                            { text: 'Bilan détaillé', callback_data: 'm:bilan_detail' },
                            { text: 'Habitudes', callback_data: 'q:hab' },
                        ],
                        [
                            { text: 'Plafonds', callback_data: 'q:ceil' },
                            { text: 'Menu principal', callback_data: 'm:menu' },
                        ],
                    ],
                },
                editCurrent
            );
        };

        const getAccessibleAccountBalances = async () => {
            const [accRes, shRes, sbRes] = await Promise.all([
                supabaseAdmin.from('accounts').select('id, user_id, name'),
                supabaseAdmin.from('account_shares').select('account_id, user_email'),
                supabaseAdmin.from('safety_bases').select('user_id, account_id, amount').eq('user_id', userId),
            ]);
            const sharedIds = new Set(
                (shRes.data || [])
                    .filter((s: any) => userEmail && normalizeEmail(s.user_email) === userEmail)
                    .map((s: any) => String(s.account_id))
            );
            const accs = (accRes.data || []).filter((a: any) => a && (!a.user_id || String(a.user_id) === userId || sharedIds.has(String(a.id))));
            const txRes = await fetchAllTransactions(supabaseAdmin, accs.map((a: any) => a.id));
            const hiddenSet = new Set((Array.isArray(profSettings.hidden_accounts) ? profSettings.hidden_accounts : []).map(String));
            const validIds = new Set(accs.map((a: any) => String(a.id)));
            const balMap = new Map<string, number>();
            for (const t of txRes.data || []) {
                const aid = String(t.account_id || '');
                if (!validIds.has(aid)) continue;
                const dISO = t.date ? resolveDateISOInTZ(t.date, tz) : todayISO;
                if (!dISO || dISO > todayISO) continue;
                const amt = parseFloat(String(t.amount ?? 0).replace(',', '.')) || 0;
                const prev = balMap.get(aid) || 0;
                if (t.type === 'income') balMap.set(aid, prev + amt);
                else if (t.type === 'expense') balMap.set(aid, prev - amt);
            }
            const safetyMap = new Map<string, number>();
            for (const sb of sbRes.data || []) {
                safetyMap.set(String(sb.account_id), Number(sb.amount) || 0);
            }
            return accs.map((a: any) => {
                const balance = Math.round((balMap.get(String(a.id)) || 0) * 100) / 100;
                const safety = safetyMap.get(String(a.id)) || 0;
                return {
                    id: a.id,
                    name: String(a.name || 'Compte'),
                    balance,
                    safety,
                    isHidden: hiddenSet.has(String(a.id)),
                    headroom: Math.round((balance - safety) * 100) / 100,
                };
            });
        };

        const fetchAccessibleTodoItems = async () => {
            const [tdRes, listRes, shRes] = await Promise.all([
                supabaseAdmin.from('todos').select('id, user_id, text, completed, status, priority, deadline, scheduled_date, duration_minutes, list_id').neq('completed', true),
                supabaseAdmin.from('todo_lists').select('id, user_id, name'),
                supabaseAdmin.from('todo_list_shares').select('list_id, user_email'),
            ]);
            const sharedIds = new Set(
                (shRes.data || [])
                    .filter((s: any) => userEmail && normalizeEmail(s.user_email) === userEmail)
                    .map((s: any) => String(s.list_id))
            );
            const listNameMap = new Map<string, string>([['default', 'Perso']]);
            const accListIds = new Set<string>(['default']);
            for (const l of listRes.data || []) {
                const lid = String(l.id);
                if (lid === 'default') continue;
                if (String(l.user_id) === userId || sharedIds.has(lid)) {
                    accListIds.add(lid);
                    listNameMap.set(lid, String(l.name || 'Liste'));
                }
            }
            return (tdRes.data || [])
                .filter((t: any) => {
                    if (t.completed === true || String(t.status || '').toLowerCase() === 'done') return false;
                    const lid = String(t.list_id || 'default');
                    if (lid === 'default') return String(t.user_id) === userId;
                    return accListIds.has(lid);
                })
                .map((t: any) => {
                    const dl = t.deadline && /^\d{4}-\d{2}-\d{2}/.test(String(t.deadline)) ? String(t.deadline).slice(0, 10) : null;
                    const sched = t.scheduled_date ? resolveDateISOInTZ(t.scheduled_date, tz) : null;
                    return {
                        ...t,
                        listName: listNameMap.get(String(t.list_id || 'default')) || 'Perso',
                        dueISO: dl || sched,
                    };
                });
        };

        const fetchUserHabitsSnapshot = async (targetISO = todayISO) => {
            const min366 = new Date(nowHook.getTime() - 366 * 24 * 3600_000).toISOString().slice(0, 10);
            const [habRes, logRes] = await Promise.all([
                supabaseAdmin.from('habits').select('id, user_id, name, is_archived, created_at, days_of_week, icon').eq('user_id', userId),
                supabaseAdmin.from('habit_logs').select('id, user_id, habit_id, date, completed').eq('user_id', userId).gte('date', min366),
            ]);
            const logsByHabit = new Map<string, Set<string>>();
            for (const l of logRes.data || []) {
                if (l.completed === false) continue;
                const dISO = resolveDateISOInTZ(l.date, tz);
                if (!dISO) continue;
                const k = String(l.habit_id);
                if (!logsByHabit.has(k)) logsByHabit.set(k, new Set());
                logsByHabit.get(k)!.add(dISO);
            }
            const globalStart = String(profSettings.habitTrackerStartDate || '');
            const activeHabits = (habRes.data || []).filter((h: any) => !h.is_archived);
            return activeHabits.map((h: any) => {
                const doneSet = logsByHabit.get(String(h.id)) || new Set<string>();
                const ev = evaluateHabitCycleBriefing(h, doneSet, targetISO, targetISO, globalStart);
                const wd = ev.weekDays.find((d) => d.dateStr === targetISO);
                const streak = calculateHabitStreakBriefing(h, doneSet, targetISO, globalStart);
                return {
                    habit: h,
                    id: h.id,
                    name: String(h.name || 'Habitude'),
                    doneToday: doneSet.has(targetISO) || Boolean(wd?.isDone),
                    status: wd?.status || 'off',
                    isActiveDay: Boolean(wd?.isActiveDay),
                    isLastCycleDay: targetISO === ev.cycleEnd,
                    cycleDays: ev.cycleDays,
                    streak,
                };
            });
        };

        const buildAndSendInteractiveHabits = async (preferEdit = false, headerNote = '') => {
            await saveSession(null, null, {});
            const snaps = await fetchUserHabitsSnapshot(todayISO);
            const active = snaps.filter((s) => s.isActiveDay);

            const noteBlock = headerNote ? (headerNote.includes('<') ? headerNote : `<b>${headerNote}</b>`) : '';
            if (active.length === 0) {
                await reply(
                    joinTelegramBlocks([
                        noteBlock,
                        `<b>HABITUDES · ${escapeHtml(formatFrDayHeader(todayISO))}</b>`,
                        tgCard('', ['Aucune habitude active prévue aujourd’hui.']),
                    ]),
                    { inline_keyboard: [[{ text: 'Menu principal', callback_data: 'm:menu' }]] },
                    preferEdit
                );
                return;
            }

            const duePending = active.filter((s) => !s.doneToday && s.status === 'due');
            const catchups = active.filter((s) => !s.doneToday && s.status === 'catchup');
            const completed = active.filter((s) => s.doneToday);
            const totalPending = duePending.length + catchups.length;
            const totalTarget = totalPending + completed.length;
            const pct = totalTarget > 0 ? Math.round((completed.length / totalTarget) * 100) : 100;

            const parts: string[] = [];
            if (noteBlock) parts.push(noteBlock);
            parts.push(
                `<b>HABITUDES · ${escapeHtml(formatFrDayHeader(todayISO))}</b>\n` +
                `<code>${renderBotGaugeBar(pct)}</code> <b>${completed.length}/${totalTarget}</b> · <i>${pct}%</i>`
            );

            if (duePending.length > 0) {
                parts.push(tgCard(
                    `À FAIRE (${duePending.length})`,
                    duePending.slice(0, 8).map((s) => `▸ <b>${escapeHtml(s.name)}</b>${s.streak > 0 ? ` · série <b>${s.streak} j</b>` : ''}`)
                ));
            }

            if (catchups.length > 0) {
                parts.push(tgCard(
                    `RATTRAPAGE (${catchups.length})`,
                    catchups.slice(0, 6).map((s) => `▸ <b>${escapeHtml(s.name)}</b>${s.isLastCycleDay ? ' · <b>dernier jour</b>' : ` · cycle ${s.cycleDays} j`}`)
                ));
            }

            if (completed.length > 0) {
                parts.push(tgCard(
                    `VALIDÉES (${completed.length})`,
                    completed.slice(0, 8).map((s) => `✓ <b>${escapeHtml(s.name)}</b>${s.streak > 0 ? ` · série <b>${s.streak} j</b>` : ''}`),
                    completed.length > 4 && totalPending > 0
                ));
            }

            const rows: Array<Array<{ text: string; callback_data: string }>> = [];
            const pendingList = [...duePending, ...catchups].slice(0, 8);
            for (let i = 0; i < pendingList.length; i += 2) {
                const pair = pendingList.slice(i, i + 2).map((s) => ({
                    text: `✓ ${s.name.slice(0, 20)}`,
                    callback_data: `hab:tog:${s.id}:${todayISO}`,
                }));
                rows.push(pair);
            }
            if (pendingList.length >= 2) {
                rows.push([{ text: `✓ Tout valider (${pendingList.length})`, callback_data: `hab:all:${todayISO}` }]);
            }
            const doneButtons = completed.slice(0, 4);
            for (let i = 0; i < doneButtons.length; i += 2) {
                const pair = doneButtons.slice(i, i + 2).map((s) => ({
                    text: `↩ ${s.name.slice(0, 18)}`,
                    callback_data: `hab:tog:${s.id}:${todayISO}`,
                }));
                rows.push(pair);
            }
            rows.push([{ text: 'Menu principal', callback_data: 'm:menu' }]);

            await reply(joinTelegramBlocks(parts), { inline_keyboard: rows }, preferEdit);
        };

        const setHabitLoggedState = async (habitId: number | string, dateISO: string, shouldBeDone: boolean) => {
            if (shouldBeDone) {
                const { data: existingLog } = await supabaseAdmin
                    .from('habit_logs')
                    .select('id')
                    .eq('user_id', userId)
                    .eq('habit_id', habitId)
                    .eq('date', dateISO)
                    .limit(1);
                if (!existingLog || existingLog.length === 0) {
                    const { error } = await supabaseAdmin.from('habit_logs').insert({
                        user_id: userId,
                        habit_id: habitId,
                        date: dateISO,
                        completed: true,
                    });
                    if (error) return { ok: false, error: error.message };
                }
            } else {
                const { error } = await supabaseAdmin
                    .from('habit_logs')
                    .delete()
                    .eq('user_id', userId)
                    .eq('habit_id', habitId)
                    .eq('date', dateISO);
                if (error) return { ok: false, error: error.message };
            }
            return { ok: true };
        };

        const runBalanceQuery = async (preferEdit = false) => {
            await saveSession(null, null, {});
            const balances = await getAccessibleAccountBalances();
            if (balances.length === 0) {
                await reply(
                    joinTelegramBlocks([
                        `<b>COMPTES · ${escapeHtml(formatFrDayHeader(todayISO))}</b>`,
                        tgCard('', ['Aucun compte configuré dans Budget &amp; Finance.']),
                    ]),
                    { inline_keyboard: [[{ text: 'Menu principal', callback_data: 'm:menu' }]] },
                    preferEdit
                );
                return;
            }
            const visibleBals = balances.filter((b) => !b.isHidden);
            const total = Math.round(visibleBals.reduce((acc, b) => acc + b.balance, 0) * 100) / 100;
            const accLines: string[] = [];
            for (const b of balances) {
                let extra = b.isHidden ? ' · <i>masqué</i>' : '';
                if (b.safety > 0) {
                    extra += b.headroom >= 0
                        ? ` · <i>marge +${escapeHtml(formatEuroSigned(b.headroom)).replace(/^\+/, '')}</i>`
                        : ` · <b>sous seuil (${escapeHtml(formatEuroSigned(b.headroom))})</b>`;
                }
                accLines.push(`▸ <b>${escapeHtml(b.name)}</b> : <b>${escapeHtml(formatEuroSigned(b.balance))}</b>${extra}`);
            }

            await reply(
                joinTelegramBlocks([
                    `<b>COMPTES · ${escapeHtml(formatFrDayHeader(todayISO))}</b>\nTotal · <b>${escapeHtml(formatEuroSigned(total))}</b>`,
                    tgCard(`SOLDE PAR COMPTE (${balances.length})`, accLines),
                ]),
                {
                    inline_keyboard: [
                        [
                            { text: '+ Dépense', callback_data: 'm:exp' },
                            { text: '+ Revenu', callback_data: 'm:inc' },
                        ],
                        [
                            { text: 'Plafonds', callback_data: 'q:ceil' },
                            { text: 'Briefing', callback_data: 'm:brief' },
                            { text: 'Menu', callback_data: 'm:menu' },
                        ],
                    ],
                },
                preferEdit
            );
        };

        const runPlanningQuery = async (targetDateISO: string, preferEdit = false) => {
            await saveSession(null, null, {});
            const minIso = new Date(nowHook.getTime() - 48 * 3600_000).toISOString();
            const maxIso = new Date(nowHook.getTime() + 10 * 24 * 3600_000).toISOString();
            const [evRes, epRes, todos] = await Promise.all([
                supabaseAdmin.from('calendar_events').select('id, user_id, title, start_time, end_time, is_all_day, invited_email, status').gte('start_time', minIso).lte('start_time', maxIso),
                supabaseAdmin.from('event_participants').select('event_id, user_email, status'),
                fetchAccessibleTodoItems(),
            ]);

            const partsByEv = new Map<string, Array<{ email: string; status: string }>>();
            for (const ep of epRes.data || []) {
                const k = String(ep.event_id);
                const arr = partsByEv.get(k) || [];
                arr.push({ email: normalizeEmail(ep.user_email), status: String(ep.status || 'pending').toLowerCase() });
                partsByEv.set(k, arr);
            }

            const nowLocHook = getLocalDateAndMinutes(nowHook, tz);
            const nowCeilMin = targetDateISO === todayISO
                ? ((nowHook.getUTCSeconds() > 0 || nowHook.getUTCMilliseconds() > 0)
                    ? Math.min(1440, nowLocHook.minutesOfDay + 1)
                    : nowLocHook.minutesOfDay)
                : (targetDateISO < todayISO ? 1440 : null);

            const avail = computeDayAvailabilityInTZ({
                targetDateISO,
                minStartMin: nowCeilMin,
                timezone: tz,
                userId,
                userEmail,
                calendarEvents: evRes.data || [],
                partsByEv,
                todos,
                profSettings,
            });
            const dayEvents = avail.dayEvents;

            const dayTodos = todos.filter((t: any) => t.dueISO === targetDateISO);
            const dayTag = targetDateISO === todayISO ? 'Aujourd’hui' : (targetDateISO === tomorrowISO ? 'Demain' : formatFrDayHeader(targetDateISO));

            const blocks = [`<b>PLANNING · ${escapeHtml(dayTag)}</b> · <i>${escapeHtml(toShortDateFr(targetDateISO))}</i>`];
            if (dayEvents.length === 0) {
                blocks.push(tgCard('AGENDA (0)', ['— Libre']));
            } else {
                blocks.push(tgCard(
                    `AGENDA (${dayEvents.length})`,
                    dayEvents.slice(0, 10).map((ev) => `▸ <b>${escapeHtml(ev.timeLabel)}</b> · ${escapeHtml(ev.title)}`)
                ));
            }
            if (dayTodos.length > 0) {
                blocks.push(tgCard(
                    `TÂCHES (${dayTodos.length})`,
                    dayTodos.slice(0, 8).map((t: any) => `▪ ${escapeHtml(t.text)} <i>(${escapeHtml(t.listName)})</i>`)
                ));
            }
            const freeLines = avail.freeSlots.length > 0
                ? avail.freeSlots.slice(0, 8).map((sl) => `▸ <b>${escapeHtml(formatMinutesHHMMBot(sl.s, 'h', false))} → ${escapeHtml(formatMinutesHHMMBot(sl.e, 'h', true))}</b> · ${escapeHtml(formatDurationShortBot(sl.m))}`)
                : [avail.windowExpired ? '— Plage du jour terminée' : '— Aucun créneau libre'];
            blocks.push(tgCard(`CRÉNEAUX LIBRES · ${escapeHtml(avail.bounds.shortLabel)} (${escapeHtml(formatDurationShortBot(avail.totalFreeMinutes))})`, freeLines));

            await reply(
                joinTelegramBlocks(blocks),
                {
                    inline_keyboard: [
                        [
                            { text: targetDateISO === tomorrowISO ? 'Aujourd’hui' : 'Demain', callback_data: targetDateISO === tomorrowISO ? 'q:plan' : 'q:plan_tom' },
                            { text: 'Mes Dispos', callback_data: targetDateISO === tomorrowISO ? 'q:dispo_tom' : 'q:dispo' },
                        ],
                        [
                            { text: '+ Événement', callback_data: 'm:ev' },
                            { text: '+ Tâche', callback_data: 'm:todo' },
                        ],
                        [
                            { text: 'Menu', callback_data: 'm:menu' },
                        ],
                    ],
                },
                preferEdit
            );
        };

        const runAvailabilityQuery = async (targetDateISO: string, showTomorrowOverview = false, preferEdit = false) => {
            await saveSession(null, null, {});
            const minIso = new Date(nowHook.getTime() - 48 * 3600_000).toISOString();
            const maxIso = new Date(nowHook.getTime() + 15 * 24 * 3600_000).toISOString();
            const [evRes, epRes, todos] = await Promise.all([
                supabaseAdmin.from('calendar_events').select('id, user_id, title, start_time, end_time, is_all_day, invited_email, status').gte('start_time', minIso).lte('start_time', maxIso),
                supabaseAdmin.from('event_participants').select('event_id, user_email, status'),
                fetchAccessibleTodoItems(),
            ]);

            const partsByEv = new Map<string, Array<{ email: string; status: string }>>();
            for (const ep of epRes.data || []) {
                const k = String(ep.event_id);
                const arr = partsByEv.get(k) || [];
                arr.push({ email: normalizeEmail(ep.user_email), status: String(ep.status || 'pending').toLowerCase() });
                partsByEv.set(k, arr);
            }

            const nowLocHook = getLocalDateAndMinutes(nowHook, tz);
            const minStartForDay = targetDateISO === todayISO
                ? ((nowHook.getUTCSeconds() > 0 || nowHook.getUTCMilliseconds() > 0)
                    ? Math.min(1440, nowLocHook.minutesOfDay + 1)
                    : nowLocHook.minutesOfDay)
                : (targetDateISO < todayISO ? 1440 : null);

            const targetAvail = computeDayAvailabilityInTZ({
                targetDateISO,
                minStartMin: minStartForDay,
                timezone: tz,
                userId,
                userEmail,
                calendarEvents: evRes.data || [],
                partsByEv,
                todos,
                profSettings,
            });

            const dayTag = targetDateISO === todayISO ? 'Aujourd’hui' : (targetDateISO === tomorrowISO ? 'Demain' : formatFrDayHeader(targetDateISO));
            const blocks = [
                `<b>DISPONIBILITÉS · ${escapeHtml(dayTag)}</b> · <i>${escapeHtml(targetAvail.bounds.shortLabel)}</i>`,
            ];

            const slotLines = targetAvail.freeSlots.length > 0
                ? targetAvail.freeSlots.slice(0, 10).map((sl) => `▸ <b>${escapeHtml(formatMinutesHHMMBot(sl.s, 'h', false))} → ${escapeHtml(formatMinutesHHMMBot(sl.e, 'h', true))}</b> · ${escapeHtml(formatDurationShortBot(sl.m))}`)
                : [targetAvail.windowExpired ? '— Plage de disponibilité terminée pour aujourd’hui' : `— Aucun créneau libre d’au moins ${targetAvail.bounds.minSlotMinutes} min`];
            if (targetAvail.allDayEvents.length > 0) {
                slotLines.push(`<i>Note journée : ${escapeHtml(targetAvail.allDayEvents.map((e) => e.title).join(', '))}</i>`);
            }
            if (targetAvail.carryOverEvents.length > 0) {
                slotLines.push(`<i>Chevauchement veille déduit : ${escapeHtml(targetAvail.carryOverEvents.map((e) => `« ${e.title} » jusqu’à ${e.endStr}`).join(', '))}</i>`);
            }
            if (targetAvail.timedTodosOnDay.length > 0) {
                slotLines.push(`<i>Tâches planifiées déduites : ${targetAvail.timedTodosOnDay.length} (${escapeHtml(targetAvail.timedTodosOnDay.slice(0, 3).map((t) => `${t.timeLabel} ${t.text}`).join(' ; '))})</i>`);
            }
            blocks.push(tgCard(`CRÉNEAUX LIBRES (${escapeHtml(formatDurationShortBot(targetAvail.totalFreeMinutes))})`, slotLines));

            if (showTomorrowOverview && targetDateISO === todayISO) {
                const tomAvail = computeDayAvailabilityInTZ({
                    targetDateISO: tomorrowISO,
                    minStartMin: null,
                    timezone: tz,
                    userId,
                    userEmail,
                    calendarEvents: evRes.data || [],
                    partsByEv,
                    todos,
                    profSettings,
                });
                const tomLines = tomAvail.freeSlots.length > 0
                    ? tomAvail.freeSlots.slice(0, 8).map((sl) => `▸ <b>${escapeHtml(formatMinutesHHMMBot(sl.s, 'h', false))} → ${escapeHtml(formatMinutesHHMMBot(sl.e, 'h', true))}</b> · ${escapeHtml(formatDurationShortBot(sl.m))}`)
                    : [`— Aucun créneau libre (${escapeHtml(tomAvail.bounds.shortLabel)})`];
                blocks.push(tgCard(`DEMAIN (${escapeHtml(formatDurationShortBot(tomAvail.totalFreeMinutes))})`, tomLines));
            }

            await reply(
                joinTelegramBlocks(blocks),
                {
                    inline_keyboard: [
                        [
                            { text: targetDateISO === tomorrowISO ? 'Dispos Aujourd’hui' : 'Dispos Demain', callback_data: targetDateISO === tomorrowISO ? 'q:dispo' : 'q:dispo_tom' },
                            { text: 'Planning', callback_data: targetDateISO === tomorrowISO ? 'q:plan_tom' : 'q:plan' },
                        ],
                        [
                            { text: '+ Événement', callback_data: 'm:ev' },
                            { text: 'Menu', callback_data: 'm:menu' },
                        ],
                    ],
                },
                preferEdit
            );
        };

        const runTodosQuery = async (preferEdit = false, headerNote = '') => {
            await saveSession(null, null, {});
            const todos = await fetchAccessibleTodoItems();
            const noteBlock = headerNote ? (headerNote.includes('<') ? headerNote : `<b>${headerNote}</b>`) : '';
            if (todos.length === 0) {
                await reply(
                    joinTelegramBlocks([
                        noteBlock,
                        '<b>TÂCHES TO-DO</b>',
                        tgCard('', ['✓ Aucune tâche en attente.']),
                    ]),
                    {
                        inline_keyboard: [
                            [{ text: '+ Nouvelle tâche', callback_data: 'm:todo' }],
                            [{ text: 'Menu principal', callback_data: 'm:menu' }],
                        ],
                    },
                    preferEdit
                );
                return;
            }

            const priRank = (p: string) => (p === 'high' ? 0 : (p === 'medium' ? 1 : 2));
            todos.sort((a: any, b: any) => {
                const aOver = a.dueISO && a.dueISO < todayISO ? 0 : (a.dueISO === todayISO ? 1 : (a.dueISO ? 2 : 3));
                const bOver = b.dueISO && b.dueISO < todayISO ? 0 : (b.dueISO === todayISO ? 1 : (b.dueISO ? 2 : 3));
                if (aOver !== bOver) return aOver - bOver;
                if (a.dueISO && b.dueISO && a.dueISO !== b.dueISO) return a.dueISO.localeCompare(b.dueISO);
                return priRank(a.priority) - priRank(b.priority);
            });

            const blocks: string[] = [];
            if (noteBlock) blocks.push(noteBlock);

            const lines: string[] = [];
            for (const t of todos.slice(0, 10)) {
                const badges: string[] = [];
                if (t.dueISO && t.dueISO < todayISO) badges.push(`Retard ${toShortDateFr(t.dueISO)}`);
                else if (t.dueISO === todayISO) badges.push('Auj.');
                else if (t.dueISO) badges.push(toShortDateFr(t.dueISO));
                if (t.priority === 'high') badges.push('Urgent');
                const prefix = t.dueISO && t.dueISO < todayISO ? '!' : '▸';
                const meta = badges.length > 0 ? ` · <i>${escapeHtml(badges.join(' · '))}</i>` : '';
                lines.push(`${prefix} <b>${escapeHtml(t.text)}</b>${meta}`);
            }
            if (todos.length > 10) lines.push(`<i>+ ${todos.length - 10} autre(s)</i>`);
            blocks.push(tgCard(`TÂCHES EN COURS (${todos.length})`, lines));

            const rows: Array<Array<{ text: string; callback_data: string }>> = [];
            for (const t of todos.slice(0, 6)) {
                rows.push([{ text: `✓ ${String(t.text || 'Tâche').slice(0, 32)}`, callback_data: `td:done:${t.id}` }]);
            }
            rows.push([
                { text: '+ Tâche', callback_data: 'm:todo' },
                { text: 'Menu', callback_data: 'm:menu' },
            ]);

            await reply(joinTelegramBlocks(blocks), { inline_keyboard: rows }, preferEdit);
        };

        const runProjectsQuery = async (preferEdit = false) => {
            await saveSession(null, null, {});
            const [projRes, shRes] = await Promise.all([
                supabaseAdmin.from('projects').select('id, user_id, title, status, deadline, progress, objectives'),
                supabaseAdmin.from('project_shares').select('project_id, user_email'),
            ]);
            const sharedIds = new Set(
                (shRes.data || [])
                    .filter((s: any) => userEmail && normalizeEmail(s.user_email) === userEmail)
                    .map((s: any) => String(s.project_id))
            );
            const activeProjects = (projRes.data || []).filter((p: any) => {
                if (!p) return false;
                if (String(p.user_id) !== userId && !sharedIds.has(String(p.id))) return false;
                const st = String(p.status || '').toLowerCase();
                return st !== 'done' && st !== 'completed' && st !== 'terminé' && st !== 'termine';
            });

            if (activeProjects.length === 0) {
                await reply(
                    joinTelegramBlocks(['<b>PROJETS</b>', tgCard('', ['Aucun projet actif pour le moment.'])]),
                    { inline_keyboard: [[{ text: 'Menu principal', callback_data: 'm:menu' }]] },
                    preferEdit
                );
                return;
            }

            const itemLines: string[] = [];
            for (const p of activeProjects.slice(0, 8)) {
                const prog = calculateProjectProgressBot(p.objectives, p.progress);
                const dl = p.deadline && /^\d{4}-\d{2}-\d{2}/.test(String(p.deadline)) ? ` · <i>${toShortDateFr(String(p.deadline).slice(0, 10))}</i>` : '';
                itemLines.push(`▸ <b>${escapeHtml(p.title || 'Projet')}</b>${dl}\n  <code>${renderBotGaugeBar(prog, 8)}</code> <b>${prog}%</b>`);
            }
            if (activeProjects.length > 8) itemLines.push(`<i>+ ${activeProjects.length - 8} autre(s)</i>`);

            await reply(
                joinTelegramBlocks([tgCard(`PROJETS ACTIFS (${activeProjects.length})`, itemLines)]),
                {
                    inline_keyboard: [
                        [
                            { text: 'Briefing', callback_data: 'm:brief' },
                            { text: 'Menu principal', callback_data: 'm:menu' },
                        ],
                    ],
                },
                preferEdit
            );
        };

        const completeTodoById = async (todoId: number | string, completed: boolean) => {
            const { data: td } = await supabaseAdmin.from('todos').select('id, user_id, text, list_id').eq('id', todoId).maybeSingle();
            if (!td) return { ok: false, error: 'Tâche introuvable.' };
            const lid = String(td.list_id || 'default');
            if (lid === 'default' && String(td.user_id) !== userId) {
                return { ok: false, error: 'Accès non autorisé.' };
            }
            if (lid !== 'default') {
                const [lRes, sRes] = await Promise.all([
                    supabaseAdmin.from('todo_lists').select('id, user_id').eq('id', lid).maybeSingle(),
                    supabaseAdmin.from('todo_list_shares').select('list_id, user_email').eq('list_id', lid),
                ]);
                const isListOwner = lRes.data && String(lRes.data.user_id) === userId;
                const isGuest = (sRes.data || []).some((s: any) => userEmail && normalizeEmail(s.user_email) === userEmail);
                if (!isListOwner && !isGuest) return { ok: false, error: 'Accès non autorisé.' };
            }
            const { error } = await supabaseAdmin
                .from('todos')
                .update({ completed, status: completed ? 'done' : 'todo' })
                .eq('id', todoId);
            if (error) return { ok: false, error: error.message };
            return { ok: true, text: String(td.text || 'Tâche') };
        };

        const handleCompletionIntent = async (
            modeKind: 'habit_only' | 'todo_only' | 'auto',
            action: 'check' | 'uncheck',
            query: string
        ) => {
            await saveSession(null, null, {});
            if (modeKind === 'habit_only' && !query) {
                await buildAndSendInteractiveHabits(false, 'Laquelle tu viens de boucler ?');
                return;
            }

            const [snaps, todos] = await Promise.all([
                modeKind === 'todo_only' ? Promise.resolve([]) : fetchUserHabitsSnapshot(todayISO),
                modeKind === 'habit_only' || action === 'uncheck' ? Promise.resolve([]) : fetchAccessibleTodoItems(),
            ]);

            const habitHits = snaps.length > 0 ? matchBotItemsByQuery(query, snaps, (s) => s.name) : [];
            const todoHits = todos.length > 0 ? matchBotItemsByQuery(query, todos, (t) => String(t.text || '')) : [];

            const bestHab = habitHits[0] || null;
            const bestTodo = todoHits[0] || null;

            // Conflit serré entre une habitude et une tâche To-Do -> poser une question claire
            if (modeKind === 'auto' && bestHab && bestTodo && Math.abs(bestHab.score - bestTodo.score) < 200) {
                await reply(
                    `Tu parles de ton habitude ou de ta tâche To-Do pour « <b>${escapeHtml(query)}</b> » ?`,
                    {
                        inline_keyboard: [
                            [{ text: `✓ Habitude : ${bestHab.label.slice(0, 28)}`, callback_data: `hab:tog:${bestHab.item.id}:${todayISO}` }],
                            [{ text: `✓ Tâche : ${bestTodo.label.slice(0, 30)}`, callback_data: `td:done:${bestTodo.item.id}` }],
                            [{ text: 'Annuler', callback_data: 'm:menu' }],
                        ],
                    },
                    false
                );
                return;
            }

            const preferHabit = modeKind === 'habit_only' || (bestHab && (!bestTodo || bestHab.score >= bestTodo.score));

            if (preferHabit && bestHab) {
                const secondHab = habitHits[1] || null;
                if (secondHab && bestHab.score < 900 && bestHab.score - secondHab.score < 120) {
                    const topCands = habitHits.slice(0, 4);
                    await reply(
                        `J’ai trouvé plusieurs habitudes proches de « <b>${escapeHtml(query)}</b> » — c’est laquelle ?`,
                        {
                            inline_keyboard: [
                                ...topCands.map((c) => [{
                                    text: `${action === 'uncheck' ? '↩ ' : '✓ '}${c.label}`,
                                    callback_data: `hab:${action === 'uncheck' ? 'unc' : 'tog'}:${c.item.id}:${todayISO}`,
                                }]),
                                [{ text: 'Menu principal', callback_data: 'm:menu' }],
                            ],
                        },
                        false
                    );
                    return;
                }

                const hSnap = bestHab.item;
                if (action === 'uncheck') {
                    if (!hSnap.doneToday) {
                        await reply(
                            `<b>${escapeHtml(hSnap.name)}</b> n’était pas encore validé aujourd’hui.`,
                            { inline_keyboard: [[{ text: 'Voir mes habitudes', callback_data: 'q:hab' }], [{ text: 'Menu principal', callback_data: 'm:menu' }]] },
                            false
                        );
                        return;
                    }
                    const res = await setHabitLoggedState(hSnap.id, todayISO, false);
                    if (!res.ok) {
                        await reply(`Impossible de décocher pour le moment : ${escapeHtml(res.error)}`, null, false);
                        return;
                    }
                    await reply(
                        `↩ C’est retiré pour <b>${escapeHtml(hSnap.name)}</b> aujourd’hui.`,
                        {
                            inline_keyboard: [
                                [{ text: 'Revalider', callback_data: `hab:tog:${hSnap.id}:${todayISO}` }],
                                [{ text: 'Voir mes habitudes', callback_data: 'q:hab' }],
                            ],
                        },
                        false
                    );
                    return;
                }

                if (hSnap.doneToday) {
                    await reply(
                        `<b>${escapeHtml(hSnap.name)}</b> est déjà validé pour aujourd’hui !\n\n` +
                        (hSnap.streak > 0 ? `Série en cours : <b>${hSnap.streak} jour(s)</b>.` : 'Tu es à jour.'),
                        {
                            inline_keyboard: [
                                [{ text: `↩ Décocher ${hSnap.name.slice(0, 20)}`, callback_data: `hab:tog:${hSnap.id}:${todayISO}` }],
                                [{ text: 'Voir mes habitudes', callback_data: 'q:hab' }],
                            ],
                        },
                        false
                    );
                    return;
                }

                if (!hSnap.isActiveDay || (hSnap.status !== 'due' && hSnap.status !== 'catchup')) {
                    await reply(
                        `<b>${escapeHtml(hSnap.name)}</b> n’est pas prévu aujourd’hui dans ton rythme.\n\nTu veux quand même le valider en bonus pour aujourd’hui ?`,
                        {
                            inline_keyboard: [
                                [{ text: `✓ Oui, valider ${hSnap.name.slice(0, 20)}`, callback_data: `hab:tog:${hSnap.id}:${todayISO}` }],
                                [{ text: 'Voir mes habitudes', callback_data: 'q:hab' }],
                            ],
                        },
                        false
                    );
                    return;
                }

                const res = await setHabitLoggedState(hSnap.id, todayISO, true);
                if (!res.ok) {
                    await reply(`Erreur lors de la validation : ${escapeHtml(res.error)}`, null, false);
                    return;
                }
                const updatedSnaps = await fetchUserHabitsSnapshot(todayISO);
                const updatedOne = updatedSnaps.find((x) => String(x.id) === String(hSnap.id));
                const newStreak = updatedOne?.streak || (hSnap.streak + 1);
                const remainingCount = updatedSnaps.filter((x) => x.isActiveDay && !x.doneToday && (x.status === 'due' || x.status === 'catchup')).length;
                await reply(
                    `✓ <b>${escapeHtml(hSnap.name)}</b> validée\n` +
                    tgCard('', [
                        `Série · <b>${newStreak} j</b>`,
                        remainingCount > 0 ? `Reste <b>${remainingCount}</b> habitude(s) aujourd’hui` : '✓ Objectifs du jour complétés',
                    ]),
                    {
                        inline_keyboard: [
                            [
                                { text: '↩ Annuler', callback_data: `hab:tog:${hSnap.id}:${todayISO}` },
                                { text: 'Mes habitudes', callback_data: 'q:hab' },
                            ],
                            [{ text: 'Menu principal', callback_data: 'm:menu' }],
                        ],
                    },
                    false
                );
                return;
            }

            if (bestTodo) {
                const secondTodo = todoHits[1] || null;
                if (secondTodo && bestTodo.score < 900 && bestTodo.score - secondTodo.score < 120) {
                    const topCands = todoHits.slice(0, 4);
                    await reply(
                        `Plusieurs tâches correspondent à « <b>${escapeHtml(query)}</b> » — laquelle tu as terminée ?`,
                        {
                            inline_keyboard: [
                                ...topCands.map((c) => [{ text: `✓ ${c.label.slice(0, 32)}`, callback_data: `td:done:${c.item.id}` }]),
                                [{ text: 'Menu principal', callback_data: 'm:menu' }],
                            ],
                        },
                        false
                    );
                    return;
                }
                const res = await completeTodoById(bestTodo.item.id, true);
                if (!res.ok) {
                    await reply(`Impossible de terminer la tâche : ${escapeHtml(res.error)}`, null, false);
                    return;
                }
                await reply(
                    `✓ <b>Tâche terminée</b>\n${tgCard('', [`<b>${escapeHtml(res.text)}</b>`])}`,
                    {
                        inline_keyboard: [
                            [
                                { text: '↩ Rouvrir', callback_data: `td:reopen:${bestTodo.item.id}` },
                                { text: 'Mes tâches', callback_data: 'q:todo' },
                            ],
                            [{ text: 'Menu principal', callback_data: 'm:menu' }],
                        ],
                    },
                    false
                );
                return;
            }

            // Aucun élément trouvé -> proposer les habitudes et tâches disponibles
            await reply(
                `Je n’ai rien trouvé qui s’appelle « <b>${escapeHtml(query)}</b> ».\n\n` +
                'Tu veux regarder tes habitudes du jour ou tes tâches To-Do ?',
                {
                    inline_keyboard: [
                        [
                            { text: 'Voir mes habitudes', callback_data: 'q:hab' },
                            { text: 'Voir mes tâches', callback_data: 'q:todo' },
                        ],
                        [{ text: 'Menu principal', callback_data: 'm:menu' }],
                    ],
                },
                false
            );
        };

        const sendCategoryPrompt = async (flowType: 'expense' | 'income', draft: Record<string, any>, pageIdx = 0, preferEdit = false) => {
            const cats: string[] = Array.isArray(draft.categoryOptions) ? draft.categoryOptions : [];
            const perPage = 6;
            const totalPages = Math.max(1, Math.ceil(cats.length / perPage));
            const safePage = Math.min(Math.max(0, pageIdx), totalPages - 1);
            const slice = cats.slice(safePage * perPage, (safePage + 1) * perPage);

            const rows: Array<Array<{ text: string; callback_data: string }>> = [];
            for (let i = 0; i < slice.length; i++) {
                const absIdx = safePage * perPage + i;
                const prefix = safePage === 0 && i === 0 ? '★ ' : '';
                rows.push([{ text: `${prefix}${slice[i]}`, callback_data: `cat:${absIdx}` }]);
            }
            const navRow: Array<{ text: string; callback_data: string }> = [];
            if (safePage > 0) navRow.push({ text: '← Précédent', callback_data: `catp:${safePage - 1}` });
            if (safePage < totalPages - 1) navRow.push({ text: 'Suivant →', callback_data: `catp:${safePage + 1}` });
            if (navRow.length > 0) rows.push(navRow);
            rows.push([{ text: 'Annuler', callback_data: 'm:cancel' }]);

            const lbl = flowType === 'income' ? 'REVENU' : 'DÉPENSE';
            await saveSession(flowType, 'category', { ...draft, catPage: safePage });
            await reply(
                `<b>${lbl} · ${escapeHtml(formatEuroSigned(draft.amount))}</b>\n` +
                tgCard('', [
                    `Libellé · <b>${escapeHtml(draft.description)}</b>`,
                    `Compte · <b>${escapeHtml(draft.accountName)}</b>`,
                ]) +
                '\nChoisis une catégorie <i>(ou écris un mot-clé)</i> :',
                { inline_keyboard: rows },
                preferEdit
            );
        };

        const advanceTxFlow = async (flowType: 'expense' | 'income', draftInput: Record<string, any>, preferEdit = false) => {
            const d = { ...draftInput };
            if (!d.amount || Number(d.amount) <= 0) {
                await saveSession(flowType, 'amount', d);
                const lbl = flowType === 'income' ? 'NOUVEAU REVENU' : 'NOUVELLE DÉPENSE';
                await reply(
                    `<b>${lbl}</b>\n${tgCard('', ['Quel est le montant (€) ?'])}`,
                    { inline_keyboard: [[{ text: 'Annuler', callback_data: 'm:cancel' }]] },
                    preferEdit
                );
                return;
            }
            if (!d.description) {
                await saveSession(flowType, 'desc', d);
                await reply(
                    `<b>${escapeHtml(formatEuroSigned(d.amount))}</b>\n${tgCard('', ['Quel est le libellé ?'])}`,
                    { inline_keyboard: [[{ text: 'Annuler', callback_data: 'm:cancel' }]] },
                    preferEdit
                );
                return;
            }
            if (!d.accountId) {
                const [accRes, shRes] = await Promise.all([
                    supabaseAdmin.from('accounts').select('id, user_id, name'),
                    supabaseAdmin.from('account_shares').select('account_id, user_email'),
                ]);
                const sharedIds = new Set(
                    (shRes.data || []).filter((s: any) => userEmail && normalizeEmail(s.user_email) === userEmail).map((s: any) => String(s.account_id))
                );
                const accs = (accRes.data || []).filter((a: any) => a && (!a.user_id || String(a.user_id) === userId || sharedIds.has(String(a.id))));
                if (accs.length === 0) {
                    await saveSession(null, null, {});
                    await reply(
                        tgCard('AUCUN COMPTE', ['Crée un compte dans <b>Budget &amp; Finance</b> sur le site avant d’ajouter une opération.']),
                        BOT_MAIN_MENU_MARKUP,
                        preferEdit
                    );
                    return;
                }
                if (accs.length === 1) {
                    d.accountId = accs[0].id;
                    d.accountName = accs[0].name || 'Compte';
                } else {
                    const accOptions = accs.slice(0, 12).map((a: any) => ({ id: a.id, name: String(a.name || 'Compte') }));
                    d.accountOptions = accOptions;
                    await saveSession(flowType, 'account', d);
                    const rows = accOptions.map((a, idx) => [{ text: a.name, callback_data: `acc:${idx}` }]);
                    rows.push([{ text: 'Annuler', callback_data: 'm:cancel' }]);
                    await reply(
                        `<b>${escapeHtml(formatEuroSigned(d.amount))}</b> · ${escapeHtml(d.description)}\nSur quel compte ?`,
                        { inline_keyboard: rows },
                        preferEdit
                    );
                    return;
                }
            }
            if (!d.category) {
                const userCats = profSettings?.budgetCategories?.[flowType];
                const ranked = suggestBotCategories(d.description, userCats, flowType);
                d.categoryOptions = ranked;
                await sendCategoryPrompt(flowType, d, 0, preferEdit);
                return;
            }
            await saveSession(flowType, 'confirm', d);
            const lbl = flowType === 'income' ? 'REVENU' : 'DÉPENSE';
            await reply(
                `<b>CONFIRMER ${lbl}</b>\n` +
                tgCard('', [
                    `Montant · <b>${escapeHtml(formatEuroSigned(flowType === 'expense' ? -Math.abs(d.amount) : d.amount))}</b>`,
                    `Libellé · <b>${escapeHtml(d.description)}</b>`,
                    `Compte · <b>${escapeHtml(d.accountName)}</b>`,
                    `Catégorie · <b>${escapeHtml(d.category)}</b>`,
                ]),
                {
                    inline_keyboard: [
                        [{ text: '✓ Enregistrer', callback_data: 'ok:save' }],
                        [{ text: 'Annuler', callback_data: 'm:cancel' }],
                    ],
                },
                preferEdit
            );
        };

        const advanceTodoFlow = async (draftInput: Record<string, any>, preferEdit = false) => {
            const d = { ...draftInput };
            if (!d.text) {
                await saveSession('todo', 'text', d);
                await reply(
                    `<b>NOUVELLE TÂCHE</b>\n${tgCard('', ['Quel est l’intitulé de la tâche ?'])}`,
                    { inline_keyboard: [[{ text: 'Annuler', callback_data: 'm:cancel' }]] },
                    preferEdit
                );
                return;
            }
            if (!d.listId) {
                const [listsRes, shRes] = await Promise.all([
                    supabaseAdmin.from('todo_lists').select('id, user_id, name'),
                    supabaseAdmin.from('todo_list_shares').select('list_id, user_email'),
                ]);
                const sharedIds = new Set(
                    (shRes.data || []).filter((s: any) => userEmail && normalizeEmail(s.user_email) === userEmail).map((s: any) => String(s.list_id))
                );
                const listOpts: Array<{ id: string; name: string }> = [{ id: 'default', name: 'To-Do (Perso)' }];
                for (const l of listsRes.data || []) {
                    const lid = String(l.id);
                    if (lid === 'default') continue;
                    if (String(l.user_id) === userId || sharedIds.has(lid)) {
                        listOpts.push({ id: lid, name: String(l.name || 'Liste') });
                    }
                }
                if (listOpts.length === 1) {
                    d.listId = 'default';
                    d.listName = 'To-Do (Perso)';
                } else {
                    d.listOptions = listOpts.slice(0, 12);
                    await saveSession('todo', 'list', d);
                    const rows = d.listOptions.map((l: any, idx: number) => [{ text: l.name, callback_data: `lst:${idx}` }]);
                    rows.push([{ text: 'Annuler', callback_data: 'm:cancel' }]);
                    await reply(
                        `<b>${escapeHtml(d.text)}</b>\nDans quelle liste ?`,
                        { inline_keyboard: rows },
                        preferEdit
                    );
                    return;
                }
            }
            if (!d.priority) {
                await saveSession('todo', 'priority', d);
                await reply(
                    `<b>${escapeHtml(d.text)}</b> · <i>${escapeHtml(d.listName)}</i>\nPriorité ?`,
                    {
                        inline_keyboard: [
                            [
                                { text: 'Haute', callback_data: 'pri:high' },
                                { text: 'Moyenne', callback_data: 'pri:medium' },
                                { text: 'Basse', callback_data: 'pri:low' },
                            ],
                            [{ text: 'Annuler', callback_data: 'm:cancel' }],
                        ],
                    },
                    preferEdit
                );
                return;
            }
            if (d.deadline === undefined) {
                await saveSession('todo', 'deadline', d);
                await reply(
                    `<b>${escapeHtml(d.text)}</b>\nQuelle échéance ?`,
                    {
                        inline_keyboard: [
                            [
                                { text: 'Aujourd’hui', callback_data: 'due:today' },
                                { text: 'Demain', callback_data: 'due:tomorrow' },
                            ],
                            [{ text: 'Sans date limite', callback_data: 'due:none' }],
                            [{ text: 'Annuler', callback_data: 'm:cancel' }],
                        ],
                    },
                    preferEdit
                );
                return;
            }
            await saveSession('todo', 'confirm', d);
            const priLabel = d.priority === 'high' ? 'Haute' : (d.priority === 'low' ? 'Basse' : 'Moyenne');
            await reply(
                '<b>CONFIRMER TÂCHE</b>\n' +
                tgCard('', [
                    `Intitulé · <b>${escapeHtml(d.text)}</b>`,
                    `Liste · <b>${escapeHtml(d.listName)}</b>`,
                    `Priorité · <b>${priLabel}</b>`,
                    `Échéance · <b>${escapeHtml(d.deadline || 'Aucune')}</b>`,
                ]),
                {
                    inline_keyboard: [
                        [{ text: '✓ Ajouter la tâche', callback_data: 'ok:save' }],
                        [{ text: 'Annuler', callback_data: 'm:cancel' }],
                    ],
                },
                preferEdit
            );
        };

        const advanceNoteFlow = async (draftInput: Record<string, any>, preferEdit = false) => {
            const d = { ...draftInput };
            if (!d.title) {
                await saveSession('note', 'title', d);
                await reply(
                    `<b>NOUVELLE NOTE</b>\n${tgCard('', ['Quel titre ?'])}`,
                    { inline_keyboard: [[{ text: 'Annuler', callback_data: 'm:cancel' }]] },
                    preferEdit
                );
                return;
            }
            if (d.content === undefined || d.content === '') {
                if (d.allowEmptyContent !== true) {
                    await saveSession('note', 'content', d);
                    await reply(
                        `<b>NOTE · ${escapeHtml(d.title)}</b>\nÉcris le contenu :`,
                        {
                            inline_keyboard: [
                                [{ text: 'Laisser vide', callback_data: 'step:emptycontent' }],
                                [{ text: 'Annuler', callback_data: 'm:cancel' }],
                            ],
                        },
                        preferEdit
                    );
                    return;
                }
            }
            if (!d.color) {
                await saveSession('note', 'color', d);
                await reply(
                    `<b>NOTE · ${escapeHtml(d.title)}</b>\nCouleur de carte ?`,
                    {
                        inline_keyboard: [
                            [
                                { text: 'Neutre', callback_data: 'ncolor:0' },
                                { text: 'Ambre', callback_data: 'ncolor:1' },
                                { text: 'Bleu', callback_data: 'ncolor:2' },
                            ],
                            [
                                { text: 'Émeraude', callback_data: 'ncolor:3' },
                                { text: 'Rubis', callback_data: 'ncolor:4' },
                                { text: 'Violet', callback_data: 'ncolor:5' },
                            ],
                            [{ text: 'Annuler', callback_data: 'm:cancel' }],
                        ],
                    },
                    preferEdit
                );
                return;
            }
            await saveSession('note', 'confirm', d);
            const colorLbl = BOT_NOTE_COLORS.find((c) => c.id === d.color)?.label || 'Neutre';
            await reply(
                '<b>CONFIRMER NOTE</b>\n' +
                tgCard('', [
                    `Titre · <b>${escapeHtml(d.title)}</b>`,
                    `Couleur · <b>${colorLbl}</b>`,
                    d.content ? `Texte · ${escapeHtml(String(d.content).slice(0, 140))}` : '',
                ]),
                {
                    inline_keyboard: [
                        [{ text: '✓ Enregistrer', callback_data: 'ok:save' }],
                        [{ text: '✓ Épingler + Enregistrer', callback_data: 'ok:savepin' }],
                        [{ text: 'Annuler', callback_data: 'm:cancel' }],
                    ],
                },
                preferEdit
            );
        };

        const advanceEventFlow = async (draftInput: Record<string, any>, preferEdit = false) => {
            const d = { ...draftInput };
            if (!d.title) {
                await saveSession('event', 'title', d);
                await reply(
                    `<b>NOUVEL ÉVÉNEMENT</b>\n${tgCard('', ['Quel est l’intitulé ?'])}`,
                    { inline_keyboard: [[{ text: 'Annuler', callback_data: 'm:cancel' }]] },
                    preferEdit
                );
                return;
            }
            if (!d.dateISO) {
                await saveSession('event', 'date', d);
                await reply(
                    `<b>${escapeHtml(d.title)}</b>\nQuel jour ?`,
                    {
                        inline_keyboard: [
                            [
                                { text: 'Aujourd’hui', callback_data: 'evday:today' },
                                { text: 'Demain', callback_data: 'evday:tomorrow' },
                            ],
                            [{ text: 'Annuler', callback_data: 'm:cancel' }],
                        ],
                    },
                    preferEdit
                );
                return;
            }
            if (!d.timeHHMM && d.isAllDay !== true) {
                await saveSession('event', 'time', d);
                await reply(
                    `<b>${escapeHtml(d.title)}</b> · <i>${escapeHtml(d.dateISO)}</i>\nÀ quelle heure ?`,
                    {
                        inline_keyboard: [
                            [
                                { text: '09:00', callback_data: 'evtime:09:00' },
                                { text: '10:00', callback_data: 'evtime:10:00' },
                                { text: '14:00', callback_data: 'evtime:14:00' },
                            ],
                            [
                                { text: '16:00', callback_data: 'evtime:16:00' },
                                { text: '18:00', callback_data: 'evtime:18:00' },
                                { text: 'Journée entière', callback_data: 'evtime:allday' },
                            ],
                            [{ text: 'Annuler', callback_data: 'm:cancel' }],
                        ],
                    },
                    preferEdit
                );
                return;
            }
            if (d.isAllDay !== true && !d.durationMin) {
                await saveSession('event', 'duration', d);
                await reply(
                    `<b>${escapeHtml(d.title)}</b> · <i>${escapeHtml(d.dateISO)} ${escapeHtml(d.timeHHMM)}</i>\nDurée ?`,
                    {
                        inline_keyboard: [
                            [
                                { text: '30 min', callback_data: 'evdur:30' },
                                { text: '1 h', callback_data: 'evdur:60' },
                                { text: '2 h', callback_data: 'evdur:120' },
                            ],
                            [{ text: 'Annuler', callback_data: 'm:cancel' }],
                        ],
                    },
                    preferEdit
                );
                return;
            }
            await saveSession('event', 'confirm', d);
            await reply(
                '<b>CONFIRMER ÉVÉNEMENT</b>\n' +
                tgCard('', [
                    `Titre · <b>${escapeHtml(d.title)}</b>`,
                    `Date · <b>${escapeHtml(d.dateISO)}</b>`,
                    `Horaire · <b>${d.isAllDay ? 'Journée entière' : `${escapeHtml(d.timeHHMM)} (${d.durationMin} min)`}</b>`,
                ]),
                {
                    inline_keyboard: [
                        [{ text: '✓ Ajouter à l’Agenda', callback_data: 'ok:save' }],
                        [{ text: 'Annuler', callback_data: 'm:cancel' }],
                    ],
                },
                preferEdit
            );
        };

        const executeConfirmSave = async (
            curFlow: string,
            curDraft: Record<string, any>,
            isPinned = false,
            preferEdit = false
        ) => {
            await saveSession(null, null, {});

            if (curFlow === 'expense' || curFlow === 'income') {
                const row = {
                    id: Date.now(),
                    user_id: userId,
                    account_id: curDraft.accountId,
                    amount: Math.round(Number(curDraft.amount) * 100) / 100,
                    type: curFlow,
                    description: String(curDraft.description || 'Opération'),
                    date: `${todayISO}T12:00:00.000Z`,
                    archived: false,
                    category: String(curDraft.category || (curFlow === 'income' ? 'Autre revenu' : 'Autre dépense')),
                };
                const { error: insErr } = await supabaseAdmin.from('transactions').insert(row);
                if (insErr) {
                    await reply(`Oups, impossible d’enregistrer : ${escapeHtml(insErr.message)}`, BOT_MAIN_MENU_MARKUP, preferEdit);
                } else {
                    let ceilingNotice = '';
                    if (curFlow === 'expense' && profSettings?.categoryBudgets && typeof profSettings.categoryBudgets === 'object') {
                        const [accRes, shRes, txRes] = await Promise.all([
                            supabaseAdmin.from('accounts').select('id, user_id, name'),
                            supabaseAdmin.from('account_shares').select('account_id, user_email'),
                            fetchAllTransactions(supabaseAdmin),
                        ]);
                        const catEval = evaluateCategoryBudgetCeilingsData({
                            userId,
                            userEmail,
                            timezone: tz,
                            now: nowHook,
                            categoryBudgets: profSettings.categoryBudgets,
                            hiddenAccounts: profSettings.hidden_accounts || [],
                            accounts: accRes.data || [],
                            accountShares: shRes.data || [],
                            transactions: txRes.data || [],
                        });
                        const rawBudgetKeys = new Set(
                            Object.entries(profSettings.categoryBudgets)
                                .filter(([, v]) => Number(v) > 0)
                                .map(([k]) => normalizeSearch(k))
                        );
                        const normCat = normalizeSearch(resolveBotCategoryLabel(row.category, 'expense', rawBudgetKeys));
                        const matchCeil = catEval.items.find((c) => c.normCategory === normCat);
                        if (matchCeil) {
                            if (matchCeil.status === 'exceeded') {
                                ceilingNotice =
                                    `\n\n<b>Plafond dépassé (${escapeHtml(matchCeil.category)}) :</b> ` +
                                    `<b>${escapeHtml(formatEuroSigned(matchCeil.spent).replace(/^\+/, ''))}</b> / ${escapeHtml(formatEuroSigned(matchCeil.ceiling).replace(/^\+/, ''))} (<b>${Math.round(matchCeil.pct)}%</b>)`;
                            } else if (matchCeil.status === 'warning') {
                                ceilingNotice =
                                    `\n\n<b>Attention plafond (${escapeHtml(matchCeil.category)}) :</b> ` +
                                    `<b>${Math.round(matchCeil.pct)}%</b> atteint — reste <b>${escapeHtml(formatEuroSigned(matchCeil.remaining).replace(/^\+/, ''))}</b> ce mois-ci`;
                            } else if (matchCeil.status === 'fast_pace') {
                                ceilingNotice =
                                    `\n\n<i>Rythme rapide (${escapeHtml(matchCeil.category)}) : ${Math.round(matchCeil.pct)}% consommé pour ${matchCeil.monthElapsedPct}% du mois.</i>`;
                            }
                        }
                    }

                    const lbl = curFlow === 'income' ? 'REVENU ENREGISTRÉ' : 'DÉPENSE ENREGISTRÉE';
                    const cardLines = [
                        `<b>${escapeHtml(formatEuroSigned(curFlow === 'expense' ? -row.amount : row.amount))}</b> · ${escapeHtml(row.description)}`,
                        `Compte · <b>${escapeHtml(curDraft.accountName)}</b> · <i>${escapeHtml(row.category)}</i>`,
                    ];
                    if (ceilingNotice) cardLines.push(ceilingNotice.replace(/^\n+/, ''));
                    await reply(
                        `<b>✓ ${lbl}</b>\n${tgCard('', cardLines)}`,
                        {
                            inline_keyboard: [
                                [
                                    { text: 'Voir mes comptes', callback_data: 'q:bal' },
                                    { text: 'Mes plafonds', callback_data: 'q:ceil' },
                                ],
                                [{ text: 'Menu principal', callback_data: 'm:menu' }],
                            ],
                        },
                        preferEdit
                    );
                }
                return;
            }

            if (curFlow === 'todo') {
                const lid = String(curDraft.listId || 'default');
                if (lid === 'default') {
                    await supabaseAdmin
                        .from('todo_lists')
                        .upsert({ id: 'default', name: 'To-Do', color: 'zinc', user_id: userId }, { onConflict: 'id', ignoreDuplicates: true });
                }
                const row = {
                    id: Date.now(),
                    user_id: userId,
                    text: String(curDraft.text || 'Tâche'),
                    completed: false,
                    status: 'todo',
                    priority: curDraft.priority || 'medium',
                    deadline: curDraft.deadline || null,
                    list_id: lid,
                };
                const { error: insErr } = await supabaseAdmin.from('todos').insert(row);
                if (insErr) {
                    await reply(`Oups, impossible d’ajouter : ${escapeHtml(insErr.message)}`, BOT_MAIN_MENU_MARKUP, preferEdit);
                } else {
                    await reply(
                        `<b>✓ TÂCHE AJOUTÉE</b>\n` +
                        tgCard('', [
                            `<b>${escapeHtml(row.text)}</b>`,
                            `Liste · ${escapeHtml(curDraft.listName || 'Perso')}${row.deadline ? ` · Échéance ${escapeHtml(row.deadline)}` : ''}`,
                        ]),
                        {
                            inline_keyboard: [
                                [
                                    { text: 'Voir mes tâches', callback_data: 'q:todo' },
                                    { text: 'Menu principal', callback_data: 'm:menu' },
                                ],
                            ],
                        },
                        preferEdit
                    );
                }
                return;
            }

            if (curFlow === 'note') {
                const row = {
                    id: Date.now(),
                    user_id: userId,
                    title: String(curDraft.title || 'Sans titre'),
                    content: String(curDraft.content || ''),
                    color: String(curDraft.color || 'bg-gray-100'),
                    is_pinned: isPinned,
                    created_at: new Date().toISOString(),
                };
                const { error: insErr } = await supabaseAdmin.from('notes').insert(row);
                if (insErr) {
                    await reply(`Oups, impossible d’ajouter : ${escapeHtml(insErr.message)}`, BOT_MAIN_MENU_MARKUP, preferEdit);
                } else {
                    await reply(
                        `<b>✓ NOTE ENREGISTRÉE${isPinned ? ' · ÉPINGLÉE' : ''}</b>\n` +
                        tgCard('', [`<b>${escapeHtml(row.title)}</b>`, row.content ? escapeHtml(row.content.slice(0, 120)) : '']),
                        { inline_keyboard: [[{ text: 'Menu principal', callback_data: 'm:menu' }]] },
                        preferEdit
                    );
                }
                return;
            }

            if (curFlow === 'event') {
                const startDt = localDateTimeToUTC(curDraft.dateISO, curDraft.timeHHMM || '09:00', tz);
                const durMs = (Number(curDraft.durationMin) || 60) * 60_000;
                const endDt = new Date(startDt.getTime() + durMs);
                const row = {
                    id: Date.now(),
                    user_id: userId,
                    title: String(curDraft.title || 'Événement'),
                    start_time: startDt.toISOString(),
                    end_time: endDt.toISOString(),
                    color: 'blue',
                    is_all_day: Boolean(curDraft.isAllDay),
                    status: 'accepted',
                    organizer_email: userEmail || null,
                };
                const { error: insErr } = await supabaseAdmin.from('calendar_events').insert(row);
                if (insErr) {
                    await reply(`Oups, impossible d’ajouter : ${escapeHtml(insErr.message)}`, BOT_MAIN_MENU_MARKUP, preferEdit);
                } else {
                    await reply(
                        `<b>✓ AJOUTÉ À L’AGENDA</b>\n` +
                        tgCard('', [
                            `<b>${escapeHtml(row.title)}</b>`,
                            `${escapeHtml(curDraft.dateISO)} · ${curDraft.isAllDay ? 'Journée entière' : escapeHtml(curDraft.timeHHMM)}`,
                        ]),
                        {
                            inline_keyboard: [
                                [
                                    { text: 'Voir mon planning', callback_data: 'q:plan' },
                                    { text: 'Menu principal', callback_data: 'm:menu' },
                                ],
                            ],
                        },
                        preferEdit
                    );
                }
            }
        };

        const runImmediateBriefing = async () => {
            await saveSession(null, null, {});
            const hMinus48 = new Date(nowHook.getTime() - 48 * 3600_000).toISOString();
            const hPlus48 = new Date(nowHook.getTime() + 48 * 3600_000).toISOString();
            const dMinus30 = new Date(nowHook.getTime() - 30 * 24 * 3600_000).toISOString().slice(0, 10);
            const [
                evRes, epRes, accRes, accShRes, txRes, sbRes, schedRes, recRes,
                tdRes, tdListRes, tdShRes, projRes, projShRes, habRes, habLogRes,
            ] = await Promise.all([
                supabaseAdmin.from('calendar_events').select('id, user_id, title, start_time, end_time, is_all_day, invited_email, status').gte('start_time', hMinus48).lte('start_time', hPlus48),
                supabaseAdmin.from('event_participants').select('event_id, user_email, status'),
                supabaseAdmin.from('accounts').select('id, user_id, name'),
                supabaseAdmin.from('account_shares').select('account_id, user_email'),
                fetchAllTransactions(supabaseAdmin),
                supabaseAdmin.from('safety_bases').select('user_id, account_id, amount'),
                supabaseAdmin.from('scheduled').select('id, account_id, date, status'),
                supabaseAdmin.from('recurring').select('id, account_id, next_due_date, end_date'),
                supabaseAdmin.from('todos').select('id, user_id, text, completed, status, deadline, scheduled_date, list_id').neq('completed', true),
                supabaseAdmin.from('todo_lists').select('id, user_id, name'),
                supabaseAdmin.from('todo_list_shares').select('list_id, user_email'),
                supabaseAdmin.from('projects').select('id, user_id, title, status, deadline, progress, objectives'),
                supabaseAdmin.from('project_shares').select('project_id, user_email'),
                supabaseAdmin.from('habits').select('id, user_id, name, is_archived, created_at, days_of_week, icon'),
                supabaseAdmin.from('habit_logs').select('id, user_id, habit_id, date, completed').gte('date', dMinus30),
            ]);
            const msg = buildMorningBriefingHtml({
                userId,
                userEmail,
                timezone: tz,
                now: nowHook,
                briefingConfig: tgCfg.morningBriefing,
                globalHabitStartDate: String(profSettings.habitTrackerStartDate || ''),
                categoryBudgets: profSettings.categoryBudgets || {},
                hiddenAccounts: profSettings.hidden_accounts || [],
                calendarEvents: evRes.data || [],
                eventParticipants: epRes.data || [],
                accounts: accRes.data || [],
                accountShares: accShRes.data || [],
                transactions: txRes.data || [],
                safetyBases: sbRes.data || [],
                scheduled: schedRes.data || [],
                recurring: recRes.data || [],
                todos: tdRes.data || [],
                todoLists: tdListRes.data || [],
                todoListShares: tdShRes.data || [],
                projects: projRes.data || [],
                projectShares: projShRes.data || [],
                habits: habRes.data || [],
                habitLogs: habLogRes.data || [],
            });
            await reply(
                msg,
                {
                    inline_keyboard: [
                        [
                            { text: 'Valider mes habitudes', callback_data: 'q:hab' },
                            { text: 'Plafonds', callback_data: 'q:ceil' },
                        ],
                        [{ text: 'Menu principal', callback_data: 'm:menu' }],
                    ],
                },
                false
            );
        };

        const runCategoryCeilingsQuery = async (preferEdit = false) => {
            await saveSession(null, null, {});
            const [accRes, shRes, txRes] = await Promise.all([
                supabaseAdmin.from('accounts').select('id, user_id, name'),
                supabaseAdmin.from('account_shares').select('account_id, user_email'),
                fetchAllTransactions(supabaseAdmin),
            ]);
            const catEval = evaluateCategoryBudgetCeilingsData({
                userId,
                userEmail,
                timezone: tz,
                now: nowHook,
                categoryBudgets: profSettings.categoryBudgets || {},
                hiddenAccounts: profSettings.hidden_accounts || [],
                accounts: accRes.data || [],
                accountShares: shRes.data || [],
                transactions: txRes.data || [],
            });
            const msg = buildCategoryCeilingsReportHtml(catEval, todayISO);
            await reply(
                msg,
                {
                    inline_keyboard: [
                        [
                            { text: '+ Dépense', callback_data: 'm:exp' },
                            { text: 'Mes comptes', callback_data: 'q:bal' },
                        ],
                        [{ text: 'Menu principal', callback_data: 'm:menu' }],
                    ],
                },
                preferEdit
            );
        };

        const runWeeklyReviewSummary = async (preferEdit = false) => {
            await saveSession(null, null, {});
            const min8d = new Date(nowHook.getTime() - 8 * 24 * 3600_000).toISOString();
            const max8d = new Date(nowHook.getTime() + 8 * 24 * 3600_000).toISOString();
            const dMinus30 = new Date(nowHook.getTime() - 30 * 24 * 3600_000).toISOString().slice(0, 10);
            const [
                evRes, epRes, accRes, accShRes, txRes,
                tdRes, tdListRes, tdShRes, projRes, projShRes, habRes, habLogRes,
            ] = await Promise.all([
                supabaseAdmin.from('calendar_events').select('id, user_id, title, start_time, end_time, is_all_day, invited_email, status').gte('start_time', min8d).lte('start_time', max8d),
                supabaseAdmin.from('event_participants').select('event_id, user_email, status'),
                supabaseAdmin.from('accounts').select('id, user_id, name'),
                supabaseAdmin.from('account_shares').select('account_id, user_email'),
                fetchAllTransactions(supabaseAdmin),
                supabaseAdmin.from('todos').select('id, user_id, text, completed, status, priority, deadline, scheduled_date, list_id').neq('completed', true),
                supabaseAdmin.from('todo_lists').select('id, user_id, name'),
                supabaseAdmin.from('todo_list_shares').select('list_id, user_email'),
                supabaseAdmin.from('projects').select('id, user_id, title, status, deadline, progress, objectives'),
                supabaseAdmin.from('project_shares').select('project_id, user_email'),
                supabaseAdmin.from('habits').select('id, user_id, name, is_archived, created_at, days_of_week, icon').eq('user_id', userId),
                supabaseAdmin.from('habit_logs').select('id, user_id, habit_id, date, completed').eq('user_id', userId).gte('date', dMinus30),
            ]);
            const msg = buildWeeklyReviewHtml({
                userId,
                userEmail,
                timezone: tz,
                now: nowHook,
                weeklyConfig: { ...normalizeWeeklyReview(tgCfg.weeklyReview), enabled: true },
                globalHabitStartDate: String(profSettings.habitTrackerStartDate || ''),
                categoryBudgets: profSettings.categoryBudgets || {},
                hiddenAccounts: profSettings.hidden_accounts || [],
                accounts: accRes.data || [],
                accountShares: accShRes.data || [],
                transactions: txRes.data || [],
                habits: habRes.data || [],
                habitLogs: habLogRes.data || [],
                todos: tdRes.data || [],
                todoLists: tdListRes.data || [],
                todoListShares: tdShRes.data || [],
                projects: projRes.data || [],
                projectShares: projShRes.data || [],
                calendarEvents: evRes.data || [],
                eventParticipants: epRes.data || [],
            });
            await reply(
                msg,
                {
                    inline_keyboard: [
                        [
                            { text: 'Habitudes', callback_data: 'q:hab' },
                            { text: 'Mes Tâches', callback_data: 'q:todo' },
                            { text: 'Plafonds', callback_data: 'q:ceil' },
                        ],
                        [{ text: 'Menu principal', callback_data: 'm:menu' }],
                    ],
                },
                preferEdit
            );
        };

        // A. TRAITEMENT D'UN CLIC SUR BOUTON (callback_query)
        if (cbData) {
            if (cbData === 'm:menu') {
                await sendMenu();
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData === 'm:menu_back') {
                await sendMenu('', true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData === 'm:bilan_detail') {
                await sendDetailedBilan(true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData === 'm:help') {
                await sendHelp(false);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData === 'm:cancel') {
                await saveSession(null, null, {});
                await reply('C’est annulé.', null, true);
                await sendMenu('<i>Action annulée.</i>');
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData === 'm:exp') {
                await advanceTxFlow('expense', {}, true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData === 'm:inc') {
                await advanceTxFlow('income', {}, true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData === 'm:todo') {
                await advanceTodoFlow({}, true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData === 'm:note') {
                await advanceNoteFlow({}, true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData === 'm:ev') {
                await advanceEventFlow({}, true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData === 'm:brief') {
                await reply('Je prépare ton briefing...', null, true);
                await runImmediateBriefing();
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData === 'm:hab' || cbData === 'q:hab') {
                await buildAndSendInteractiveHabits(true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData === 'q:bal') {
                await runBalanceQuery(true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData === 'q:plan') {
                await runPlanningQuery(todayISO, true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData === 'q:plan_tom') {
                await runPlanningQuery(tomorrowISO, true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData === 'q:dispo') {
                await runAvailabilityQuery(todayISO, true, true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData === 'q:dispo_tom') {
                await runAvailabilityQuery(tomorrowISO, false, true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData === 'q:todo') {
                await runTodosQuery(true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData === 'q:proj') {
                await runProjectsQuery(true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData === 'q:ceil') {
                await runCategoryCeilingsQuery(true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData === 'q:week') {
                await reply('Je prépare le bilan de ta semaine...', null, true);
                await runWeeklyReviewSummary(false);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData === 'al:ack') {
                await saveSession(null, null, {});
                const oldText = String(msgObj?.text || 'Alerte consultée');
                await reply(`${escapeHtml(oldText)}\n\n<i>✓ Vu</i>`, { inline_keyboard: [] }, true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData.startsWith('td:postpone:')) {
                await saveSession(null, null, {});
                const parts = cbData.split(':');
                const tid = parts[2];
                const nextDateISO = /^\d{4}-\d{2}-\d{2}$/.test(parts[3] || '') ? parts[3] : tomorrowISO;
                const { data: td } = await supabaseAdmin.from('todos').select('id, user_id, text, list_id, scheduled_date').eq('id', tid).maybeSingle();
                if (!td) {
                    await reply('Tâche introuvable ou supprimée.', null, true);
                    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
                }
                const lid = String(td.list_id || 'default');
                let allowed = lid === 'default' ? String(td.user_id) === userId : false;
                if (lid !== 'default') {
                    const [lRes, sRes] = await Promise.all([
                        supabaseAdmin.from('todo_lists').select('id, user_id').eq('id', lid).maybeSingle(),
                        supabaseAdmin.from('todo_list_shares').select('list_id, user_email').eq('list_id', lid),
                    ]);
                    allowed = Boolean((lRes.data && String(lRes.data.user_id) === userId) || (sRes.data || []).some((s: any) => userEmail && normalizeEmail(s.user_email) === userEmail));
                }
                if (!allowed) {
                    await reply('Accès non autorisé sur cette tâche.', null, true);
                    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
                }
                const updatePayload: Record<string, any> = { deadline: nextDateISO };
                if (td.scheduled_date && String(td.scheduled_date).includes('T')) {
                    const oldSched = new Date(String(td.scheduled_date));
                    if (!Number.isNaN(oldSched.getTime())) {
                        updatePayload.scheduled_date = new Date(oldSched.getTime() + 24 * 3600_000).toISOString();
                    }
                }
                const { error: updErr } = await supabaseAdmin.from('todos').update(updatePayload).eq('id', tid);
                if (updErr) {
                    await reply(`Erreur lors du report : ${escapeHtml(updErr.message)}`, null, false);
                } else {
                    await reply(
                        `→ Tâche reportée au <b>${escapeHtml(formatFrDayHeader(nextDateISO))}</b>\n\n<b>${escapeHtml(td.text || 'Tâche')}</b>`,
                        { inline_keyboard: [[{ text: 'Mes Tâches', callback_data: 'q:todo' }, { text: 'Menu', callback_data: 'm:menu' }]] },
                        true
                    );
                }
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData.startsWith('ev:acc:') || cbData.startsWith('ev:dec:')) {
                await saveSession(null, null, {});
                const accept = cbData.startsWith('ev:acc:');
                const epId = cbData.slice(7);
                const { data: ep } = await supabaseAdmin.from('event_participants').select('id, event_id, user_email').eq('id', epId).maybeSingle();
                if (!ep || !userEmail || normalizeEmail(ep.user_email) !== userEmail) {
                    await reply('Invitation Agenda introuvable ou expirée.', null, true);
                    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
                }
                const newStatus = accept ? 'accepted' : 'declined';
                const { error: epErr } = await supabaseAdmin.from('event_participants').update({ status: newStatus }).eq('id', epId);
                if (epErr) {
                    await reply(`Impossible de répondre : ${escapeHtml(epErr.message)}`, null, false);
                } else {
                    const { data: ev } = await supabaseAdmin.from('calendar_events').select('title').eq('id', ep.event_id).maybeSingle();
                    await supabaseAdmin.from('notifications').update({ is_read: true }).eq('user_email', userEmail).eq('type', 'calendar_invite').eq('is_read', false);
                    await reply(
                        `${accept ? '✓ Invitation Agenda acceptée' : '✕ Invitation Agenda refusée'}\n\n<b>${escapeHtml(ev?.title || 'Événement')}</b>`,
                        { inline_keyboard: [[{ text: 'Mon planning', callback_data: 'q:plan' }, { text: 'Menu', callback_data: 'm:menu' }]] },
                        true
                    );
                }
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData.startsWith('chat:acc:') || cbData.startsWith('chat:dec:')) {
                await saveSession(null, null, {});
                const accept = cbData.startsWith('chat:acc:');
                const cpId = cbData.slice(9);
                const { data: cp } = await supabaseAdmin.from('chat_participants').select('id, room_id, user_email, user_id').eq('id', cpId).maybeSingle();
                if (!cp || (normalizeEmail(cp.user_email) !== userEmail && String(cp.user_id || '') !== userId)) {
                    await reply('Invitation de groupe introuvable ou expirée.', null, true);
                    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
                }
                const { data: room } = await supabaseAdmin.from('chat_rooms').select('name').eq('id', cp.room_id).maybeSingle();
                if (accept) {
                    const { error: uErr } = await supabaseAdmin.from('chat_participants').update({ status: 'accepted', user_id: userId, last_read_at: new Date().toISOString() }).eq('id', cpId);
                    if (uErr) {
                        await reply(`Erreur : ${escapeHtml(uErr.message)}`, null, false);
                        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
                    }
                } else {
                    await supabaseAdmin.from('chat_participants').delete().eq('id', cpId);
                }
                await reply(
                    `${accept ? '✓ Tu as rejoint le groupe' : '✕ Invitation de groupe refusée'}\n\n<b>${escapeHtml(room?.name || 'Discussion')}</b>`,
                    { inline_keyboard: [[{ text: 'Menu principal', callback_data: 'm:menu' }]] },
                    true
                );
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData.startsWith('chat:read:')) {
                await saveSession(null, null, {});
                const cpId = cbData.slice(10);
                const { data: cp } = await supabaseAdmin.from('chat_participants').select('id, user_email, user_id').eq('id', cpId).maybeSingle();
                if (cp && (normalizeEmail(cp.user_email) === userEmail || String(cp.user_id || '') === userId)) {
                    await supabaseAdmin.from('chat_participants').update({ last_read_at: new Date().toISOString() }).eq('id', cpId);
                }
                const oldText = String(msgObj?.text || 'Message');
                await reply(`${escapeHtml(oldText)}\n\n<i>✓ Marqué comme lu</i>`, { inline_keyboard: [] }, true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData.startsWith('ct:acc:') || cbData.startsWith('ct:dec:')) {
                await saveSession(null, null, {});
                const accept = cbData.startsWith('ct:acc:');
                const cid = cbData.slice(7);
                const { data: ct } = await supabaseAdmin.from('contacts').select('id, contact_email, sender_email').eq('id', cid).maybeSingle();
                if (!ct || !userEmail || normalizeEmail(ct.contact_email) !== userEmail) {
                    await reply('Demande de contact introuvable ou déjà traitée.', null, true);
                    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
                }
                const senderEmail = normalizeEmail(ct.sender_email);
                if (accept) {
                    const { error: uErr } = await supabaseAdmin.from('contacts').update({ status: 'accepted' }).eq('id', cid);
                    if (uErr) {
                        await reply(`Erreur : ${escapeHtml(uErr.message)}`, null, false);
                        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
                    }
                    if (senderEmail) {
                        await supabaseAdmin.from('notifications').insert({
                            user_email: senderEmail,
                            title: "Demande d'ami acceptée",
                            message: `${userEmail} a accepté votre demande de contact !`,
                            type: 'contact_accepted',
                            is_read: false,
                            link: '?module=contacts',
                        });
                    }
                } else {
                    await supabaseAdmin.from('contacts').delete().eq('id', cid);
                }
                await reply(
                    `${accept ? '✓ Contact accepté' : '✕ Demande refusée'}\n\n<b>${escapeHtml(senderEmail || 'Collaborateur')}</b>`,
                    { inline_keyboard: [[{ text: 'Menu principal', callback_data: 'm:menu' }]] },
                    true
                );
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData.startsWith('nt:read:')) {
                await saveSession(null, null, {});
                const nid = cbData.slice(8);
                if (userEmail) {
                    await supabaseAdmin.from('notifications').update({ is_read: true }).eq('id', nid).ilike('user_email', userEmail);
                }
                const oldText = String(msgObj?.text || 'Notification');
                await reply(`${escapeHtml(oldText)}\n\n<i>✓ Marqué comme lu</i>`, { inline_keyboard: [] }, true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (cbData.startsWith('reply:dm:') || cbData.startsWith('reply:chat:') || cbData.startsWith('reply:vchat:')) {
                if (cbData.startsWith('reply:dm:')) {
                    const dmId = cbData.slice(9);
                    const { data: dm } = await supabaseAdmin.from('direct_messages').select('id, sender_email, receiver_email').eq('id', dmId).maybeSingle();
                    if (!dm || normalizeEmail(dm.receiver_email) !== userEmail) {
                        await reply('Message direct introuvable.', null, false);
                        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
                    }
                    const targetEmail = String(dm.sender_email || '').trim();
                    await saveSession('reply', 'text', { kind: 'dm', targetEmail, label: targetEmail });
                    await reply(
                        `<b>Répondre à ${escapeHtml(targetEmail)}</b>\n\nÉcris ta réponse ci-dessous :`,
                        { inline_keyboard: [[{ text: 'Annuler', callback_data: 'm:cancel' }]] },
                        false
                    );
                    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
                }
                if (cbData.startsWith('reply:chat:')) {
                    const cmId = cbData.slice(11);
                    const { data: cm } = await supabaseAdmin.from('chat_messages').select('id, room_id').eq('id', cmId).maybeSingle();
                    if (!cm) {
                        await reply('Discussion introuvable.', null, false);
                        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
                    }
                    const { data: part } = await supabaseAdmin
                        .from('chat_participants')
                        .select('id, status, chat_rooms(name)')
                        .eq('room_id', cm.room_id)
                        .or(`user_id.eq.${userId}${userEmail ? `,user_email.ilike.${userEmail}` : ''}`)
                        .maybeSingle();
                    if (!part || String(part.status || '').toLowerCase() !== 'accepted') {
                        await reply('Accès non autorisé sur ce groupe.', null, false);
                        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
                    }
                    const rName = String((part as any)?.chat_rooms?.name || 'Discussion');
                    await saveSession('reply', 'text', { kind: 'chat', roomId: cm.room_id, partId: part.id, label: rName });
                    await reply(
                        `<b>Répondre dans « ${escapeHtml(rName)} »</b>\n\nÉcris ton message ci-dessous :`,
                        { inline_keyboard: [[{ text: 'Annuler', callback_data: 'm:cancel' }]] },
                        false
                    );
                    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
                }
                if (cbData.startsWith('reply:vchat:')) {
                    const vcId = cbData.slice(12);
                    const { data: vc } = await supabaseAdmin.from('venture_chats').select('id, venture_id').eq('id', vcId).maybeSingle();
                    if (!vc) {
                        await reply('Workspace introuvable.', null, false);
                        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
                    }
                    const [vRes, shRes] = await Promise.all([
                        supabaseAdmin.from('ventures').select('id, user_id, title').eq('id', vc.venture_id).maybeSingle(),
                        supabaseAdmin.from('venture_shares').select('venture_id, user_email').eq('venture_id', vc.venture_id),
                    ]);
                    const isOwner = vRes.data && String(vRes.data.user_id) === userId;
                    const isGuest = (shRes.data || []).some((s: any) => userEmail && normalizeEmail(s.user_email) === userEmail);
                    if (!isOwner && !isGuest) {
                        await reply('Accès non autorisé sur ce Workspace.', null, false);
                        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
                    }
                    const vTitle = String(vRes.data?.title || 'Workspace');
                    await saveSession('reply', 'text', { kind: 'vchat', ventureId: vc.venture_id, label: vTitle });
                    await reply(
                        `<b>Répondre dans Workspace « ${escapeHtml(vTitle)} »</b>\n\nÉcris ton message ci-dessous :`,
                        { inline_keyboard: [[{ text: 'Annuler', callback_data: 'm:cancel' }]] },
                        false
                    );
                    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
                }
            }

            if (cbData.startsWith('hab:tog:') || cbData.startsWith('hab:unc:')) {
                const isForceUncheck = cbData.startsWith('hab:unc:');
                const parts = cbData.split(':');
                const hid = parts[2];
                const dISO = /^\d{4}-\d{2}-\d{2}$/.test(parts[3] || '') ? parts[3] : todayISO;
                const snaps = await fetchUserHabitsSnapshot(dISO);
                const snap = snaps.find((s) => String(s.id) === String(hid));
                if (!snap) {
                    await buildAndSendInteractiveHabits(true, 'Habitude introuvable ou archivée.');
                    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
                }
                const targetState = isForceUncheck ? false : !snap.doneToday;
                const res = await setHabitLoggedState(snap.id, dISO, targetState);
                if (!res.ok) {
                    await reply(`Erreur mise à jour habitude : ${escapeHtml(res.error)}`, null, false);
                } else {
                    const noteMsg = targetState
                        ? `✓ <b>${escapeHtml(snap.name)}</b> validé !`
                        : `↩ <b>${escapeHtml(snap.name)}</b> décoché.`;
                    await buildAndSendInteractiveHabits(true, noteMsg);
                }
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }

            if (cbData.startsWith('hab:all:')) {
                const dISO = /^\d{4}-\d{2}-\d{2}$/.test(cbData.slice(8)) ? cbData.slice(8) : todayISO;
                const snaps = await fetchUserHabitsSnapshot(dISO);
                const targets = snaps.filter((s) => s.isActiveDay && !s.doneToday && (s.status === 'due' || s.status === 'catchup'));
                let okCount = 0;
                for (const s of targets) {
                    const r = await setHabitLoggedState(s.id, dISO, true);
                    if (r.ok) okCount += 1;
                }
                const noteMsg = okCount > 0
                    ? `✓ <b>${okCount}</b> habitude(s) validée(s) d’un coup !`
                    : 'Toutes tes habitudes prévues sont déjà validées.';
                await buildAndSendInteractiveHabits(true, noteMsg);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }

            if (cbData.startsWith('td:done:') || cbData.startsWith('td:reopen:')) {
                const markDone = cbData.startsWith('td:done:');
                const tid = cbData.split(':')[2];
                const res = await completeTodoById(tid, markDone);
                if (!res.ok) {
                    await runTodosQuery(true, `Impossible : ${escapeHtml(res.error)}`);
                } else {
                    const noteMsg = markDone
                        ? `✓ Tâche terminée : <b>${escapeHtml(res.text)}</b>`
                        : `↩ Tâche rouverte : <b>${escapeHtml(res.text)}</b>`;
                    await runTodosQuery(true, noteMsg);
                }
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }

            const curFlow = existingSession?.flow || null;
            const curStep = existingSession?.step || null;
            const curDraft = (existingSession?.draft && typeof existingSession.draft === 'object') ? { ...existingSession.draft } : {};

            if (cbData.startsWith('amb:') && curFlow === 'ambiguous') {
                const kind = cbData.slice(4);
                const rawTxt = String(curDraft.pendingText || '').trim();
                const detectedDate = curDraft.detectedDate || null;
                if (kind === 'exp' || kind === 'inc') {
                    await advanceTxFlow(kind === 'inc' ? 'income' : 'expense', {
                        amount: curDraft.amount || null,
                        description: rawTxt,
                    }, true);
                } else if (kind === 'todo') {
                    await advanceTodoFlow({
                        text: rawTxt ? rawTxt.charAt(0).toUpperCase() + rawTxt.slice(1) : '',
                        deadline: detectedDate || undefined,
                    }, true);
                } else if (kind === 'note') {
                    await advanceNoteFlow({
                        title: rawTxt ? rawTxt.charAt(0).toUpperCase() + rawTxt.slice(1) : '',
                    }, true);
                } else if (kind === 'ev') {
                    await advanceEventFlow({
                        title: rawTxt ? rawTxt.charAt(0).toUpperCase() + rawTxt.slice(1) : '',
                        dateISO: detectedDate || null,
                    }, true);
                }
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }

            if (!curFlow) {
                await sendMenu('Cette fenêtre a expiré.\n\nChoisis une nouvelle action ci-dessous :');
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }

            if ((curFlow === 'expense' || curFlow === 'income') && cbData.startsWith('acc:')) {
                const idx = Number(cbData.slice(4));
                const opt = Array.isArray(curDraft.accountOptions) ? curDraft.accountOptions[idx] : null;
                if (opt) {
                    curDraft.accountId = opt.id;
                    curDraft.accountName = opt.name;
                    await advanceTxFlow(curFlow, curDraft, true);
                }
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }

            if ((curFlow === 'expense' || curFlow === 'income') && cbData.startsWith('catp:')) {
                const nextPage = Number(cbData.slice(5)) || 0;
                await sendCategoryPrompt(curFlow, curDraft, nextPage, true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }

            if ((curFlow === 'expense' || curFlow === 'income') && cbData.startsWith('cat:')) {
                const idx = Number(cbData.slice(4));
                const chosen = Array.isArray(curDraft.categoryOptions) ? curDraft.categoryOptions[idx] : null;
                if (chosen) {
                    curDraft.category = chosen;
                    await advanceTxFlow(curFlow, curDraft, true);
                }
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }

            if (curFlow === 'todo' && cbData.startsWith('lst:')) {
                const idx = Number(cbData.slice(4));
                const opt = Array.isArray(curDraft.listOptions) ? curDraft.listOptions[idx] : null;
                if (opt) {
                    curDraft.listId = opt.id;
                    curDraft.listName = opt.name;
                    await advanceTodoFlow(curDraft, true);
                }
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }

            if (curFlow === 'todo' && cbData.startsWith('pri:')) {
                const p = cbData.slice(4);
                if (['high', 'medium', 'low'].includes(p)) {
                    curDraft.priority = p;
                    await advanceTodoFlow(curDraft, true);
                }
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }

            if (curFlow === 'todo' && cbData.startsWith('due:')) {
                const dKey = cbData.slice(4);
                curDraft.deadline = dKey === 'today' ? todayISO : (dKey === 'tomorrow' ? tomorrowISO : null);
                await advanceTodoFlow(curDraft, true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }

            if (curFlow === 'note' && cbData === 'step:emptycontent') {
                curDraft.content = '';
                curDraft.allowEmptyContent = true;
                await advanceNoteFlow(curDraft, true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }

            if (curFlow === 'note' && cbData.startsWith('ncolor:')) {
                const idx = Number(cbData.slice(7));
                const cMeta = BOT_NOTE_COLORS[idx] || BOT_NOTE_COLORS[0];
                curDraft.color = cMeta.id;
                await advanceNoteFlow(curDraft, true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }

            if (curFlow === 'event' && cbData.startsWith('evday:')) {
                curDraft.dateISO = cbData === 'evday:tomorrow' ? tomorrowISO : todayISO;
                await advanceEventFlow(curDraft, true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }

            if (curFlow === 'event' && cbData.startsWith('evtime:')) {
                const tVal = cbData.slice(7);
                if (tVal === 'allday') {
                    curDraft.isAllDay = true;
                    curDraft.timeHHMM = '09:00';
                    curDraft.durationMin = 60;
                } else {
                    curDraft.isAllDay = false;
                    curDraft.timeHHMM = tVal;
                }
                await advanceEventFlow(curDraft, true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }

            if (curFlow === 'event' && cbData.startsWith('evdur:')) {
                curDraft.durationMin = Math.max(15, Number(cbData.slice(6)) || 60);
                await advanceEventFlow(curDraft, true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }

            if ((cbData === 'ok:save' || cbData === 'ok:savepin') && curStep === 'confirm') {
                await executeConfirmSave(curFlow, curDraft, cbData === 'ok:savepin', true);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }

            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }

        // B. GESTION PRIORITAIRE D'UNE RÉPONSE À UNE QUESTION EN COURS
        const curFlow = existingSession?.flow || null;
        const curStep = existingSession?.step || null;
        const curDraft = (existingSession?.draft && typeof existingSession.draft === 'object') ? { ...existingSession.draft } : {};
        const isExplicitSlashCmd = incomingText.startsWith('/');
        const normMsg = normalizeSearch(incomingText);
        const isCancelPhrase = /^(?:annuler|stop|abandonner|quitter|laisse tomber|laisser tomber|tant pis)[\s!?.,]*$/i.test(normMsg);

        if (curFlow && curStep && incomingText && !isExplicitSlashCmd && !isCancelPhrase && curFlow !== 'ambiguous') {
            if (curFlow === 'reply' && curStep === 'text') {
                await saveSession(null, null, {});
                if (curDraft.kind === 'dm' && curDraft.targetEmail && userEmail) {
                    const { error: dmErr } = await supabaseAdmin.from('direct_messages').insert({
                        sender_email: userEmail,
                        receiver_email: normalizeEmail(curDraft.targetEmail),
                        content: incomingText,
                    });
                    if (dmErr) {
                        await reply(`Impossible d’envoyer le message : ${escapeHtml(dmErr.message)}`, null, false);
                    } else {
                        await reply(
                            `✓ Message envoyé à <b>${escapeHtml(curDraft.label)}</b> !`,
                            { inline_keyboard: [[{ text: 'Menu principal', callback_data: 'm:menu' }]] },
                            false
                        );
                    }
                    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
                }
                if (curDraft.kind === 'chat' && curDraft.roomId) {
                    const { error: cmErr } = await supabaseAdmin.from('chat_messages').insert({
                        room_id: curDraft.roomId,
                        sender_id: userId,
                        content: incomingText,
                    });
                    if (cmErr) {
                        await reply(`Impossible d’envoyer : ${escapeHtml(cmErr.message)}`, null, false);
                    } else {
                        if (curDraft.partId) {
                            await supabaseAdmin.from('chat_participants').update({ last_read_at: new Date().toISOString() }).eq('id', curDraft.partId);
                        }
                        await reply(
                            `✓ Message envoyé dans <b>${escapeHtml(curDraft.label)}</b> !`,
                            { inline_keyboard: [[{ text: 'Menu principal', callback_data: 'm:menu' }]] },
                            false
                        );
                    }
                    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
                }
                if (curDraft.kind === 'vchat' && curDraft.ventureId && userEmail) {
                    const { error: vcErr } = await supabaseAdmin.from('venture_chats').insert({
                        venture_id: curDraft.ventureId,
                        user_email: userEmail,
                        message: incomingText,
                    });
                    if (vcErr) {
                        await reply(`Impossible d’envoyer : ${escapeHtml(vcErr.message)}`, null, false);
                    } else {
                        await reply(
                            `✓ Message posté sur Workspace <b>${escapeHtml(curDraft.label)}</b> !`,
                            { inline_keyboard: [[{ text: 'Menu principal', callback_data: 'm:menu' }]] },
                            false
                        );
                    }
                    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
                }
            }
            if (curStep === 'confirm') {
                if (/^(?:oui|ok|vas[- ]?y|valide|confirme|go|c'est bon|parfait|enregistre|yep|yes|ouais)[\s!.]*$/i.test(normMsg)) {
                    await executeConfirmSave(curFlow, curDraft, false, false);
                    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
                }
                if (/^(?:non|non merci|pas bon|modifie|retour)[\s!.]*$/i.test(normMsg)) {
                    await sendMenu('<i>Action annulée.</i>');
                    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
                }
            }
            if ((curFlow === 'expense' || curFlow === 'income') && curStep === 'amount') {
                const amt = parseBotAmountInput(incomingText);
                if (!amt) {
                    await reply('Montant non reconnu. Envoie uniquement un nombre.');
                } else {
                    curDraft.amount = amt;
                    await advanceTxFlow(curFlow, curDraft, false);
                }
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if ((curFlow === 'expense' || curFlow === 'income') && curStep === 'desc') {
                curDraft.description = incomingText.charAt(0).toUpperCase() + incomingText.slice(1);
                await advanceTxFlow(curFlow, curDraft, false);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if ((curFlow === 'expense' || curFlow === 'income') && curStep === 'category') {
                const cats: string[] = Array.isArray(curDraft.categoryOptions) ? curDraft.categoryOptions : [];
                curDraft.categoryOptions = suggestBotCategories(incomingText, cats, curFlow);
                await sendCategoryPrompt(curFlow, curDraft, 0, false);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }

            if (curFlow === 'todo' && curStep === 'text') {
                curDraft.text = incomingText.charAt(0).toUpperCase() + incomingText.slice(1);
                await advanceTodoFlow(curDraft, false);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (curFlow === 'todo' && curStep === 'deadline') {
                const dt = parseBotDateInput(incomingText, todayISO, tomorrowISO);
                if (!dt) {
                    await reply('Date non reconnue. Appuie sur un bouton ou indique une date valide.');
                } else {
                    curDraft.deadline = dt;
                    await advanceTodoFlow(curDraft, false);
                }
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }

            if (curFlow === 'note' && curStep === 'title') {
                curDraft.title = incomingText.charAt(0).toUpperCase() + incomingText.slice(1);
                await advanceNoteFlow(curDraft, false);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (curFlow === 'note' && curStep === 'content') {
                curDraft.content = incomingText;
                await advanceNoteFlow(curDraft, false);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }

            if (curFlow === 'event' && curStep === 'title') {
                curDraft.title = incomingText.charAt(0).toUpperCase() + incomingText.slice(1);
                await advanceEventFlow(curDraft, false);
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (curFlow === 'event' && curStep === 'date') {
                const dt = parseBotDateInput(incomingText, todayISO, tomorrowISO);
                if (!dt) {
                    await reply('Date non reconnue. Appuie sur un bouton ou indique une date valide.');
                } else {
                    curDraft.dateISO = dt;
                    await advanceEventFlow(curDraft, false);
                }
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
            if (curFlow === 'event' && curStep === 'time') {
                const tm = parseBotTimeInput(incomingText);
                if (!tm) {
                    await reply('Heure non reconnue. Appuie sur un créneau ou indique une heure valide.');
                } else {
                    curDraft.isAllDay = false;
                    curDraft.timeHHMM = tm;
                    await advanceEventFlow(curDraft, false);
                }
                return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
            }
        }

        // C. TRAITEMENT D'UN MESSAGE TEXTE LIBRE / COMMANDE / QUESTION DIRECTE
        const parsedIntent = parseNaturalBotInput(incomingText, todayISO, tomorrowISO);
        if (parsedIntent.intent === 'cancel') {
            await sendMenu('<i>Action annulée.</i>');
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }
        if (parsedIntent.intent === 'menu') {
            await sendMenu();
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }
        if (parsedIntent.intent === 'detailed_bilan') {
            await sendDetailedBilan(false);
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }
        if (parsedIntent.intent === 'thanks') {
            await saveSession(null, null, {});
            await reply(
                `<b>AVEC PLAISIR</b>\n${tgCard('', ['Fais-moi signe quand tu veux ajouter ou consulter un module.'])}`,
                {
                    inline_keyboard: [
                        [
                            { text: 'Habitudes', callback_data: 'q:hab' },
                            { text: 'Menu principal', callback_data: 'm:menu' },
                        ],
                    ],
                },
                false
            );
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }
        if (parsedIntent.intent === 'help') {
            await sendHelp(false);
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }
        if (parsedIntent.intent === 'briefing') {
            await runImmediateBriefing();
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }
        if (parsedIntent.intent === 'weekly_review') {
            await runWeeklyReviewSummary(false);
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }
        if (parsedIntent.intent === 'query_category_budgets') {
            await runCategoryCeilingsQuery(false);
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }
        if (parsedIntent.intent === 'habits_status') {
            await buildAndSendInteractiveHabits(false);
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }
        if (parsedIntent.intent === 'query_balance') {
            await runBalanceQuery(false);
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }
        if (parsedIntent.intent === 'query_availability') {
            await runAvailabilityQuery(
                parsedIntent.targetDate || todayISO,
                Boolean(parsedIntent.showTomorrow),
                false
            );
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }
        if (parsedIntent.intent === 'query_planning') {
            await runPlanningQuery(parsedIntent.targetDate || todayISO, false);
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }
        if (parsedIntent.intent === 'query_todos') {
            await runTodosQuery(false);
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }
        if (parsedIntent.intent === 'query_projects') {
            await runProjectsQuery(false);
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }
        if (parsedIntent.intent === 'habit_validate_all') {
            await saveSession(null, null, {});
            const snaps = await fetchUserHabitsSnapshot(todayISO);
            const targets = snaps.filter((s) => s.isActiveDay && !s.doneToday && (s.status === 'due' || s.status === 'catchup'));
            if (targets.length === 0) {
                await buildAndSendInteractiveHabits(false, 'Toutes tes habitudes du jour sont déjà validées !');
            } else {
                await reply(
                    `Tu veux que je valide ces <b>${targets.length} habitude(s)</b> pour aujourd’hui ?\n\n` +
                    targets.slice(0, 8).map((s) => `• <b>${escapeHtml(s.name)}</b>`).join('\n'),
                    {
                        inline_keyboard: [
                            [{ text: `✓ Oui, tout valider (${targets.length})`, callback_data: `hab:all:${todayISO}` }],
                            [{ text: 'Choisir une par une', callback_data: 'q:hab' }],
                        ],
                    },
                    false
                );
            }
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }
        if (parsedIntent.intent === 'habit_toggle') {
            await handleCompletionIntent('habit_only', parsedIntent.action, parsedIntent.query);
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }
        if (parsedIntent.intent === 'todo_complete') {
            await handleCompletionIntent('todo_only', 'check', parsedIntent.query);
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }
        if (parsedIntent.intent === 'complete_action') {
            await handleCompletionIntent('auto', 'check', parsedIntent.query);
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }
        if (parsedIntent.intent === 'ambiguous_amount') {
            await saveSession('ambiguous', 'pick_kind', { amount: parsedIntent.amount, pendingText: '' });
            await reply(
                `Je note <b>${escapeHtml(formatEuroSigned(parsedIntent.amount))}</b> — c’est une dépense ou un revenu ?`,
                {
                    inline_keyboard: [
                        [
                            { text: '+ Dépense', callback_data: 'amb:exp' },
                            { text: '+ Revenu', callback_data: 'amb:inc' },
                        ],
                        [{ text: 'Annuler', callback_data: 'm:cancel' }],
                    ],
                },
                false
            );
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }
        if (parsedIntent.intent === 'flow') {
            if (parsedIntent.flow === 'expense' || parsedIntent.flow === 'income') {
                await advanceTxFlow(parsedIntent.flow, parsedIntent.prefill, false);
            } else if (parsedIntent.flow === 'todo') {
                await advanceTodoFlow(parsedIntent.prefill, false);
            } else if (parsedIntent.flow === 'note') {
                await advanceNoteFlow(parsedIntent.prefill, false);
            } else if (parsedIntent.flow === 'event') {
                await advanceEventFlow(parsedIntent.prefill, false);
            }
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }

        // D. PHRASE AMBIGUË OU NON RECONNUE -> PROPOSER DE CLASSER OU MONTRER L'AIDE
        const cleanRaw = String(parsedIntent.rawText || incomingText).trim();
        const detectedDateHint = parseBotDateInput(cleanRaw, todayISO, tomorrowISO);
        if (cleanRaw && cleanRaw.length >= 2 && cleanRaw.length <= 120 && !cleanRaw.endsWith('?')) {
            const stripped = detectedDateHint ? stripBotDateAndTime(cleanRaw) : cleanRaw;
            await saveSession('ambiguous', 'pick_kind', {
                pendingText: stripped || cleanRaw,
                detectedDate: detectedDateHint,
            });
            await reply(
                `<b>CLASSER CETTE SAISIE</b>\n` +
                tgCard('', [
                    `« <b>${escapeHtml(cleanRaw)}</b> »`,
                    detectedDateHint ? `Date repérée · <b>${escapeHtml(detectedDateHint)}</b>` : '',
                ]) +
                '\nOù est-ce que tu veux l’enregistrer ?',
                {
                    inline_keyboard: [
                        [
                            { text: '+ Tâche To-Do', callback_data: 'amb:todo' },
                            { text: '+ Événement', callback_data: 'amb:ev' },
                        ],
                        [
                            { text: '+ Note', callback_data: 'amb:note' },
                            { text: '+ Dépense', callback_data: 'amb:exp' },
                        ],
                        [
                            { text: 'Menu principal', callback_data: 'm:menu' },
                            { text: 'Annuler', callback_data: 'm:cancel' },
                        ],
                    ],
                },
                false
            );
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
        }

        await saveSession(null, null, {});
        await reply(
            '<b>DEMANDE NON RECONNUE</b>\n' +
            tgCard('', ['Je n’ai pas compris cette demande. Choisis une action ci-dessous :']),
            BOT_MAIN_MENU_MARKUP,
            false
        );
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS });
    }

    const mode = String(body?.mode || 'cron');

    // -------------------------------------------------------------------------
    // MODE 0B : CONFIGURATION DU WEBHOOK & MENU COMMANDES TELEGRAM (JWT requis)
    // -------------------------------------------------------------------------
    if (mode === 'setup_webhook') {
        const authHeader = req.headers.get('Authorization') || '';
        const token = authHeader.replace(/^Bearer\s+/i, '').trim();
        if (!token) {
            return new Response(JSON.stringify({ ok: false, error: 'Authentification requise.' }), { status: 401, headers: JSON_HEADERS });
        }
        const { data: authRes, error: authErr } = await supabaseAdmin.auth.getUser(token);
        if (authErr || !authRes?.user) {
            return new Response(JSON.stringify({ ok: false, error: 'Session invalide.' }), { status: 401, headers: JSON_HEADERS });
        }

        const { error: sessErr } = await supabaseAdmin.from('telegram_bot_sessions').select('chat_id').limit(1);
        if (sessErr) {
            return new Response(
                JSON.stringify({
                    ok: false,
                    error: 'Table `telegram_bot_sessions` manquante : exécutez d’abord le script SQL dans Supabase SQL Editor.',
                }),
                { status: 400, headers: JSON_HEADERS }
            );
        }

        const webhookSecret = await deriveWebhookSecret(botToken, cronSecret || serviceRoleKey);
        const webhookUrl = `${supabaseUrl.replace(/\/$/, '')}/functions/v1/telegram-dispatcher`;

        const [whRes, cmdRes, meRes] = await Promise.all([
            fetch(`https://api.telegram.org/bot${botToken}/setWebhook`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    url: webhookUrl,
                    secret_token: webhookSecret,
                    allowed_updates: ['message', 'callback_query'],
                }),
            }).then((r) => r.json()).catch(() => ({ ok: false, description: 'Erreur réseau setWebhook' })),
            fetch(`https://api.telegram.org/bot${botToken}/setMyCommands`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    commands: [
                        { command: 'menu', description: 'Afficher le résumé et les actions' },
                        { command: 'bilan', description: 'Afficher le bilan détaillé' },
                        { command: 'dispos', description: 'Voir mes créneaux libres' },
                        { command: 'depense', description: 'Ajouter une dépense' },
                        { command: 'revenu', description: 'Ajouter un revenu' },
                        { command: 'todo', description: 'Ajouter une tâche To-Do' },
                        { command: 'note', description: 'Ajouter une note' },
                        { command: 'rdv', description: 'Ajouter un événement Agenda' },
                        { command: 'briefing', description: 'Recevoir le briefing du jour' },
                        { command: 'hebdo', description: 'Recevoir le bilan de la semaine' },
                        { command: 'plafonds', description: 'Voir mes plafonds catégories' },
                        { command: 'habitudes', description: 'Valider ou voir mes habitudes' },
                        { command: 'aide', description: 'Capacités du bot' },
                        { command: 'annuler', description: 'Annuler l’action en cours' },
                    ],
                }),
            }).then((r) => r.json()).catch(() => ({ ok: false })),
            fetch(`https://api.telegram.org/bot${botToken}/getMe`).then((r) => r.json()).catch(() => ({ ok: false })),
        ]);

        if (!whRes?.ok) {
            return new Response(
                JSON.stringify({ ok: false, error: `Échec setWebhook Telegram : ${whRes?.description || 'Erreur inconnue'}` }),
                { status: 400, headers: JSON_HEADERS }
            );
        }

        const username = String(meRes?.result?.username || '').trim();
        return new Response(
            JSON.stringify({
                ok: true,
                username,
                commandsSynced: Boolean(cmdRes?.ok),
                message: 'Bot interactif connecté ! Envoyez /menu ou n’importe quel message sur Telegram.',
            }),
            { status: 200, headers: JSON_HEADERS }
        );
    }

    // -------------------------------------------------------------------------
    // MODE 0 : INFOS PUBLIQUES DU BOT (@username / lien t.me, JWT utilisateur requis)
    // -------------------------------------------------------------------------
    if (mode === 'bot_info') {
        const authHeader = req.headers.get('Authorization') || '';
        const token = authHeader.replace(/^Bearer\s+/i, '').trim();
        if (!token) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Authentification requise.' }),
                { status: 401, headers: JSON_HEADERS }
            );
        }

        const { data: authRes, error: authErr } = await supabaseAdmin.auth.getUser(token);
        if (authErr || !authRes?.user) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Session invalide.' }),
                { status: 401, headers: JSON_HEADERS }
            );
        }

        const meRes = await fetch(`https://api.telegram.org/bot${botToken}/getMe`);
        const mePayload = await meRes.json().catch(() => ({}));
        const username = String(mePayload?.result?.username || '').trim();
        if (!meRes.ok || !mePayload?.ok || !username) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Impossible de lire les informations publiques du bot.' }),
                { status: 400, headers: JSON_HEADERS }
            );
        }

        return new Response(
            JSON.stringify({
                ok: true,
                username,
                firstName: String(mePayload?.result?.first_name || username),
                link: `https://t.me/${username}`,
            }),
            { status: 200, headers: JSON_HEADERS }
        );
    }

    // -------------------------------------------------------------------------
    // MODE 1 : TEST MANUEL DEPUIS PARAMÈTRES (JWT utilisateur requis)
    // -------------------------------------------------------------------------
    if (mode === 'test') {
        const authHeader = req.headers.get('Authorization') || '';
        const token = authHeader.replace(/^Bearer\s+/i, '').trim();
        if (!token) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Authentification requise pour tester Telegram.' }),
                { status: 401, headers: JSON_HEADERS }
            );
        }

        const { data: authRes, error: authErr } = await supabaseAdmin.auth.getUser(token);
        if (authErr || !authRes?.user) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Session expirée ou invalide.' }),
                { status: 401, headers: JSON_HEADERS }
            );
        }

        const user = authRes.user;
        const { data: prof } = await supabaseAdmin
            .from('profiles')
            .select('settings')
            .eq('id', user.id)
            .maybeSingle();

        const tgCfg = (prof?.settings as Record<string, any> | null)?.telegram || {};
        const targetChatId = String(body?.chatId ?? tgCfg.chatId ?? '').trim();
        const tz = safeTimezone(body?.timezone ?? tgCfg.timezone);

        if (!isValidChatId(targetChatId)) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Chat ID Telegram invalide (format numérique attendu).' }),
                { status: 400, headers: JSON_HEADERS }
            );
        }

        const nowLabel = formatDateTimeFr(new Date(), tz);
        const testMsg =
            '<b>THUBAN OS · CONNEXION VALIDÉE</b>\n' +
            tgCard('', [
                `Compte · <b>${escapeHtml(user.email || 'utilisateur')}</b>`,
                `Fuseau · ${escapeHtml(tz)} (<code>${escapeHtml(nowLabel)}</code>)`,
            ]);

        const tgRes = await sendTelegramMessage(botToken, targetChatId, testMsg);
        if (!tgRes.ok) {
            let hint = tgRes.description;
            if (/chat not found|bot was blocked|user is deactivated/i.test(tgRes.description)) {
                hint = `${tgRes.description} — Vérifiez que vous avez bien envoyé /start à votre bot sur Telegram et vérifiez le Chat ID.`;
            }
            return new Response(
                JSON.stringify({ ok: false, error: hint }),
                { status: 400, headers: JSON_HEADERS }
            );
        }

        return new Response(
            JSON.stringify({ ok: true, message: 'Message test envoyé sur Telegram.' }),
            { status: 200, headers: JSON_HEADERS }
        );
    }

    // -------------------------------------------------------------------------
    // MODE 1B : TEST MANUEL DU BRIEFING MATINAL (JWT utilisateur requis)
    // -------------------------------------------------------------------------
    if (mode === 'briefing_test') {
        const authHeader = req.headers.get('Authorization') || '';
        const token = authHeader.replace(/^Bearer\s+/i, '').trim();
        if (!token) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Authentification requise pour tester le Briefing.' }),
                { status: 401, headers: JSON_HEADERS }
            );
        }

        const { data: authRes, error: authErr } = await supabaseAdmin.auth.getUser(token);
        if (authErr || !authRes?.user) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Session expirée ou invalide.' }),
                { status: 401, headers: JSON_HEADERS }
            );
        }

        const user = authRes.user;
        const { data: prof } = await supabaseAdmin
            .from('profiles')
            .select('settings')
            .eq('id', user.id)
            .maybeSingle();

        const profSettings = (prof?.settings as Record<string, any> | null) || {};
        const tgCfg = profSettings.telegram || {};
        const targetChatId = String(body?.chatId ?? tgCfg.chatId ?? '').trim();
        const tz = safeTimezone(body?.timezone ?? tgCfg.timezone);
        const briefingCfg = normalizeMorningBriefing(body?.briefingConfig ?? tgCfg.morningBriefing);

        if (!isValidChatId(targetChatId)) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Chat ID Telegram invalide (format numérique attendu).' }),
                { status: 400, headers: JSON_HEADERS }
            );
        }

        const nowTest = new Date();
        const nowTestMs = nowTest.getTime();
        const testIsoMinus48h = new Date(nowTestMs - 48 * 3600_000).toISOString();
        const testIsoPlus48h = new Date(nowTestMs + 48 * 3600_000).toISOString();
        const testIsoMinus30dDate = new Date(nowTestMs - 30 * 24 * 3600_000).toISOString().slice(0, 10);

        const [
            evRes, epRes, accRes, accShRes, txRes, sbRes, schedRes, recRes,
            tdRes, tdListRes, tdShRes, projRes, projShRes, habRes, habLogRes,
        ] = await Promise.all([
            supabaseAdmin.from('calendar_events').select('id, user_id, title, start_time, end_time, is_all_day, invited_email, status').gte('start_time', testIsoMinus48h).lte('start_time', testIsoPlus48h),
            supabaseAdmin.from('event_participants').select('event_id, user_email, status'),
            supabaseAdmin.from('accounts').select('id, user_id, name'),
            supabaseAdmin.from('account_shares').select('account_id, user_email'),
            fetchAllTransactions(supabaseAdmin),
            supabaseAdmin.from('safety_bases').select('user_id, account_id, amount'),
            supabaseAdmin.from('scheduled').select('id, account_id, date, status'),
            supabaseAdmin.from('recurring').select('id, account_id, next_due_date, end_date'),
            supabaseAdmin.from('todos').select('id, user_id, text, completed, status, deadline, scheduled_date, list_id').neq('completed', true),
            supabaseAdmin.from('todo_lists').select('id, user_id, name'),
            supabaseAdmin.from('todo_list_shares').select('list_id, user_email'),
            supabaseAdmin.from('projects').select('id, user_id, title, status, deadline, progress, objectives'),
            supabaseAdmin.from('project_shares').select('project_id, user_email'),
            supabaseAdmin.from('habits').select('id, user_id, name, is_archived, created_at, days_of_week'),
            supabaseAdmin.from('habit_logs').select('id, user_id, habit_id, date, completed').gte('date', testIsoMinus30dDate),
        ]);

        const htmlMsg = buildMorningBriefingHtml({
            userId: String(user.id),
            userEmail: normalizeEmail(user.email),
            timezone: tz,
            now: nowTest,
            briefingConfig: briefingCfg,
            globalHabitStartDate: String(profSettings.habitTrackerStartDate || ''),
            categoryBudgets: profSettings.categoryBudgets || {},
            hiddenAccounts: profSettings.hidden_accounts || [],
            calendarEvents: evRes.data || [],
            eventParticipants: epRes.data || [],
            accounts: accRes.data || [],
            accountShares: accShRes.data || [],
            transactions: txRes.data || [],
            safetyBases: sbRes.data || [],
            scheduled: schedRes.data || [],
            recurring: recRes.data || [],
            todos: tdRes.data || [],
            todoLists: tdListRes.data || [],
            todoListShares: tdShRes.data || [],
            projects: projRes.data || [],
            projectShares: projShRes.data || [],
            habits: habRes.data || [],
            habitLogs: habLogRes.data || [],
        });

        const tgRes = await sendTelegramMessage(botToken, targetChatId, htmlMsg);
        if (!tgRes.ok) {
            return new Response(
                JSON.stringify({ ok: false, error: tgRes.description }),
                { status: 400, headers: JSON_HEADERS }
            );
        }

        return new Response(
            JSON.stringify({ ok: true, message: 'Briefing Matinal envoyé sur Telegram.' }),
            { status: 200, headers: JSON_HEADERS }
        );
    }

    // -------------------------------------------------------------------------
    // MODE 1C : TEST RAPPEL HABITUDES FIN DE JOURNÉE (JWT utilisateur requis)
    // -------------------------------------------------------------------------
    if (mode === 'habit_evening_test') {
        const authHeader = req.headers.get('Authorization') || '';
        const token = authHeader.replace(/^Bearer\s+/i, '').trim();
        if (!token) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Authentification requise.' }),
                { status: 401, headers: JSON_HEADERS }
            );
        }

        const { data: authRes, error: authErr } = await supabaseAdmin.auth.getUser(token);
        if (authErr || !authRes?.user) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Session expirée ou invalide.' }),
                { status: 401, headers: JSON_HEADERS }
            );
        }

        const user = authRes.user;
        const { data: prof } = await supabaseAdmin
            .from('profiles')
            .select('settings')
            .eq('id', user.id)
            .maybeSingle();

        const profSettings = (prof?.settings as Record<string, any> | null) || {};
        const tgCfg = profSettings.telegram || {};
        const targetChatId = String(body?.chatId ?? tgCfg.chatId ?? '').trim();
        const tz = safeTimezone(body?.timezone ?? tgCfg.timezone);
        const eveningCfg = normalizeHabitEveningReminder(body?.habitEveningConfig ?? tgCfg.habitEveningReminder);

        if (!isValidChatId(targetChatId)) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Chat ID Telegram invalide (format numérique attendu).' }),
                { status: 400, headers: JSON_HEADERS }
            );
        }

        const nowTest = new Date();
        const min366dDate = new Date(nowTest.getTime() - 366 * 24 * 3600_000).toISOString().slice(0, 10);
        const [habRes, habLogRes] = await Promise.all([
            supabaseAdmin.from('habits').select('id, user_id, name, is_archived, created_at, days_of_week').eq('user_id', user.id),
            supabaseAdmin.from('habit_logs').select('id, user_id, habit_id, date, completed').eq('user_id', user.id).gte('date', min366dDate),
        ]);

        const built = buildHabitEveningReminderHtml({
            userId: String(user.id),
            timezone: tz,
            now: nowTest,
            eveningConfig: eveningCfg,
            globalHabitStartDate: String(profSettings.habitTrackerStartDate || ''),
            habits: habRes.data || [],
            habitLogs: habLogRes.data || [],
        });

        const todayTestISO = getLocalDateAndMinutes(nowTest, tz).dateISO;
        const habMarkup = buildHabitPendingKeyboard({
            userId: String(user.id),
            timezone: tz,
            todayISO: todayTestISO,
            globalHabitStartDate: String(profSettings.habitTrackerStartDate || ''),
            habits: habRes.data || [],
            habitLogs: habLogRes.data || [],
            includeCatchup: eveningCfg.includeCatchup,
        });

        const tgRes = await sendTelegramMessage(
            botToken,
            targetChatId,
            built.message,
            habMarkup ? { reply_markup: habMarkup } : {}
        );
        if (!tgRes.ok) {
            return new Response(
                JSON.stringify({ ok: false, error: tgRes.description }),
                { status: 400, headers: JSON_HEADERS }
            );
        }

        return new Response(
            JSON.stringify({ ok: true, message: 'Rappel Habitudes envoyé sur Telegram.' }),
            { status: 200, headers: JSON_HEADERS }
        );
    }

    // -------------------------------------------------------------------------
    // MODE 1D : TEST ALERTES BUDGET & PROJETS (JWT utilisateur requis)
    // -------------------------------------------------------------------------
    if (mode === 'budget_projects_test') {
        const authHeader = req.headers.get('Authorization') || '';
        const token = authHeader.replace(/^Bearer\s+/i, '').trim();
        if (!token) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Authentification requise.' }),
                { status: 401, headers: JSON_HEADERS }
            );
        }

        const { data: authRes, error: authErr } = await supabaseAdmin.auth.getUser(token);
        if (authErr || !authRes?.user) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Session expirée ou invalide.' }),
                { status: 401, headers: JSON_HEADERS }
            );
        }

        const user = authRes.user;
        const { data: prof } = await supabaseAdmin
            .from('profiles')
            .select('settings')
            .eq('id', user.id)
            .maybeSingle();

        const profSettings = (prof?.settings as Record<string, any> | null) || {};
        const tgCfg = profSettings.telegram || {};
        const targetChatId = String(body?.chatId ?? tgCfg.chatId ?? '').trim();
        const tz = safeTimezone(body?.timezone ?? tgCfg.timezone);

        if (!isValidChatId(targetChatId)) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Chat ID Telegram invalide (format numérique attendu).' }),
                { status: 400, headers: JSON_HEADERS }
            );
        }

        const notifyBudget = body?.notifyBudget !== undefined ? Boolean(body.notifyBudget) : tgCfg.notifyBudget !== false;
        const notifyProjects = body?.notifyProjects !== undefined ? Boolean(body.notifyProjects) : tgCfg.notifyProjects !== false;
        const budgetAlertOptions = normalizeBudgetAlertOptions(body?.budgetAlertOptions ?? tgCfg.budgetAlertOptions);

        const [accRes, accShRes, txRes, sbRes, schedRes, recRes, projRes, projShRes] = await Promise.all([
            supabaseAdmin.from('accounts').select('id, user_id, name'),
            supabaseAdmin.from('account_shares').select('account_id, user_email'),
            fetchAllTransactions(supabaseAdmin),
            supabaseAdmin.from('safety_bases').select('user_id, account_id, amount'),
            supabaseAdmin.from('scheduled').select('id, account_id, amount, type, description, date, status'),
            supabaseAdmin.from('recurring').select('id, account_id, amount, type, description, next_due_date, end_date'),
            supabaseAdmin.from('projects').select('id, user_id, title, status, deadline, progress, objectives'),
            supabaseAdmin.from('project_shares').select('project_id, user_email'),
        ]);

        const evalRes = evaluateBudgetAndProjectAlertsData({
            userId: String(user.id),
            userEmail: normalizeEmail(user.email),
            timezone: tz,
            now: new Date(),
            notifyBudget,
            budgetAlertOptions,
            notifyProjects,
            recurringMeta: profSettings.recurringMeta || {},
            categoryBudgets: profSettings.categoryBudgets || {},
            hiddenAccounts: profSettings.hidden_accounts || [],
            accounts: accRes.data || [],
            accountShares: accShRes.data || [],
            transactions: txRes.data || [],
            safetyBases: sbRes.data || [],
            scheduled: schedRes.data || [],
            recurring: recRes.data || [],
            projects: projRes.data || [],
            projectShares: projShRes.data || [],
        });

        const htmlMsg = buildBudgetAndProjectsSummaryHtml(evalRes);
        const tgRes = await sendTelegramMessage(
            botToken,
            targetChatId,
            htmlMsg,
            {
                reply_markup: {
                    inline_keyboard: [
                        [
                            { text: 'Mes plafonds', callback_data: 'q:ceil' },
                            { text: 'Mes comptes', callback_data: 'q:bal' },
                        ],
                    ],
                },
            }
        );
        if (!tgRes.ok) {
            return new Response(
                JSON.stringify({ ok: false, error: tgRes.description }),
                { status: 400, headers: JSON_HEADERS }
            );
        }

        return new Response(
            JSON.stringify({ ok: true, message: 'Contrôle Budget & Projets envoyé sur Telegram.' }),
            { status: 200, headers: JSON_HEADERS }
        );
    }

    // -------------------------------------------------------------------------
    // MODE 1E : TEST MANUEL BILAN HEBDOMADAIRE (JWT utilisateur requis)
    // -------------------------------------------------------------------------
    if (mode === 'weekly_review_test') {
        const authHeader = req.headers.get('Authorization') || '';
        const token = authHeader.replace(/^Bearer\s+/i, '').trim();
        if (!token) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Authentification requise.' }),
                { status: 401, headers: JSON_HEADERS }
            );
        }

        const { data: authRes, error: authErr } = await supabaseAdmin.auth.getUser(token);
        if (authErr || !authRes?.user) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Session expirée ou invalide.' }),
                { status: 401, headers: JSON_HEADERS }
            );
        }

        const user = authRes.user;
        const { data: prof } = await supabaseAdmin
            .from('profiles')
            .select('settings')
            .eq('id', user.id)
            .maybeSingle();

        const profSettings = (prof?.settings as Record<string, any> | null) || {};
        const tgCfg = profSettings.telegram || {};
        const targetChatId = String(body?.chatId ?? tgCfg.chatId ?? '').trim();
        const tz = safeTimezone(body?.timezone ?? tgCfg.timezone);
        const weeklyCfg = normalizeWeeklyReview(body?.weeklyReviewConfig ?? tgCfg.weeklyReview);

        if (!isValidChatId(targetChatId)) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Chat ID Telegram invalide (format numérique attendu).' }),
                { status: 400, headers: JSON_HEADERS }
            );
        }

        const nowTest = new Date();
        const min8d = new Date(nowTest.getTime() - 8 * 24 * 3600_000).toISOString();
        const max8d = new Date(nowTest.getTime() + 8 * 24 * 3600_000).toISOString();
        const min30d = new Date(nowTest.getTime() - 30 * 24 * 3600_000).toISOString().slice(0, 10);

        const [
            evRes, epRes, accRes, accShRes, txRes,
            tdRes, tdListRes, tdShRes, projRes, projShRes, habRes, habLogRes,
        ] = await Promise.all([
            supabaseAdmin.from('calendar_events').select('id, user_id, title, start_time, end_time, is_all_day, invited_email, status').gte('start_time', min8d).lte('start_time', max8d),
            supabaseAdmin.from('event_participants').select('event_id, user_email, status'),
            supabaseAdmin.from('accounts').select('id, user_id, name'),
            supabaseAdmin.from('account_shares').select('account_id, user_email'),
            fetchAllTransactions(supabaseAdmin),
            supabaseAdmin.from('todos').select('id, user_id, text, completed, status, priority, deadline, scheduled_date, list_id').neq('completed', true),
            supabaseAdmin.from('todo_lists').select('id, user_id, name'),
            supabaseAdmin.from('todo_list_shares').select('list_id, user_email'),
            supabaseAdmin.from('projects').select('id, user_id, title, status, deadline, progress, objectives'),
            supabaseAdmin.from('project_shares').select('project_id, user_email'),
            supabaseAdmin.from('habits').select('id, user_id, name, is_archived, created_at, days_of_week').eq('user_id', user.id),
            supabaseAdmin.from('habit_logs').select('id, user_id, habit_id, date, completed').eq('user_id', user.id).gte('date', min30d),
        ]);

        const htmlMsg = buildWeeklyReviewHtml({
            userId: String(user.id),
            userEmail: normalizeEmail(user.email),
            timezone: tz,
            now: nowTest,
            weeklyConfig: weeklyCfg,
            globalHabitStartDate: String(profSettings.habitTrackerStartDate || ''),
            categoryBudgets: profSettings.categoryBudgets || {},
            hiddenAccounts: profSettings.hidden_accounts || [],
            accounts: accRes.data || [],
            accountShares: accShRes.data || [],
            transactions: txRes.data || [],
            habits: habRes.data || [],
            habitLogs: habLogRes.data || [],
            todos: tdRes.data || [],
            todoLists: tdListRes.data || [],
            todoListShares: tdShRes.data || [],
            projects: projRes.data || [],
            projectShares: projShRes.data || [],
            calendarEvents: evRes.data || [],
            eventParticipants: epRes.data || [],
        });

        const tgRes = await sendTelegramMessage(
            botToken,
            targetChatId,
            htmlMsg,
            {
                reply_markup: {
                    inline_keyboard: [
                        [
                            { text: 'Habitudes', callback_data: 'q:hab' },
                            { text: 'Mes tâches', callback_data: 'q:todo' },
                            { text: 'Plafonds', callback_data: 'q:ceil' },
                        ],
                    ],
                },
            }
        );
        if (!tgRes.ok) {
            return new Response(
                JSON.stringify({ ok: false, error: tgRes.description }),
                { status: 400, headers: JSON_HEADERS }
            );
        }

        return new Response(
            JSON.stringify({ ok: true, message: 'Bilan Hebdomadaire envoyé sur Telegram.' }),
            { status: 200, headers: JSON_HEADERS }
        );
    }

    // -------------------------------------------------------------------------
    // MODE 2 : CRON AUTOMATIQUE (x-cron-secret requis)
    // -------------------------------------------------------------------------
    const providedCronSecret = String(req.headers.get('x-cron-secret') || '').trim();
    if (!cronSecret || !timingSafeEqual(providedCronSecret, cronSecret)) {
        return new Response(
            JSON.stringify({ ok: false, error: 'x-cron-secret invalide ou manquant.' }),
            { status: 401, headers: JSON_HEADERS }
        );
    }

    const now = new Date();
    const nowMs = now.getTime();
    const isoMinus48h = new Date(nowMs - 48 * 3600_000).toISOString();
    const isoPlus48h = new Date(nowMs + 48 * 3600_000).toISOString();
    const isoMinus8d = new Date(nowMs - 8 * 24 * 3600_000).toISOString();
    const isoPlus8d = new Date(nowMs + 8 * 24 * 3600_000).toISOString();
    const isoMinus30m = new Date(nowMs - 30 * 60_000).toISOString();
    const isoMinus15m = new Date(nowMs - 15 * 60_000).toISOString();
    const isoMinus30d = new Date(nowMs - 30 * 24 * 3600_000).toISOString();
    const isoMinus30dDate = isoMinus30d.slice(0, 10);

    // 1. Récupérer les utilisateurs ayant activé Telegram
    const { data: profiles, error: profErr } = await supabaseAdmin
        .from('profiles')
        .select('id, settings');

    if (profErr) {
        return new Response(
            JSON.stringify({ ok: false, error: `Lecture profiles échouée : ${profErr.message}` }),
            { status: 500, headers: JSON_HEADERS }
        );
    }

    const enabledProfiles = (profiles || []).filter((p: any) => {
        const tg = p?.settings?.telegram;
        return tg && tg.enabled === true && isValidChatId(tg.chatId);
    });

    if (enabledProfiles.length === 0) {
        return new Response(
            JSON.stringify({ ok: true, checkedUsers: 0, sent: 0 }),
            { status: 200, headers: JSON_HEADERS }
        );
    }

    // 2. Cartographier auth.users pour obtenir l'email exact de chaque compte
    const userEmailById = new Map<string, string>();
    let page = 1;
    while (true) {
        const { data: usersPage, error: usersErr } = await supabaseAdmin.auth.admin.listUsers({
            page,
            perPage: 1000,
        });
        if (usersErr || !usersPage?.users?.length) break;
        for (const u of usersPage.users) {
            if (u?.id && u?.email) {
                userEmailById.set(String(u.id), normalizeEmail(u.email));
            }
        }
        if (usersPage.users.length < 1000) break;
        page += 1;
    }

    const users = enabledProfiles.map((p: any) => {
        const tg = p.settings.telegram;
        const morningBriefing = normalizeMorningBriefing(tg.morningBriefing);
        const habitEveningReminder = normalizeHabitEveningReminder(tg.habitEveningReminder);
        const weeklyReview = normalizeWeeklyReview(tg.weeklyReview);
        return {
            id: String(p.id),
            email: userEmailById.get(String(p.id)) || '',
            chatId: String(tg.chatId).trim(),
            leadOffsets: normalizeLeadOffsets(tg.leadOffsets, tg.leadMinutes),
            deadlineReminders: normalizeDeadlineReminders(tg.deadlineReminders),
            deadlineMorningMinutes: parseMorningMinutes(tg.deadlineMorningTime),
            notifyEvents: tg.notifyEvents !== false,
            notifyTodos: tg.notifyTodos !== false,
            notifyInvites: tg.notifyInvites !== false,
            notifyMessages: tg.notifyMessages !== false,
            notifyBudget: tg.notifyBudget !== false,
            notifyProjects: tg.notifyProjects !== false,
            budgetAlertOptions: normalizeBudgetAlertOptions(tg.budgetAlertOptions),
            morningBriefing,
            habitEveningReminder,
            weeklyReview,
            categoryBudgets: (p.settings?.categoryBudgets && typeof p.settings.categoryBudgets === 'object') ? p.settings.categoryBudgets : {},
            hiddenAccounts: Array.isArray(p.settings?.hidden_accounts) ? p.settings.hidden_accounts : [],
            recurringMeta: p.settings?.recurringMeta || {},
            globalHabitStartDate: String(p.settings?.habitTrackerStartDate || ''),
            timezone: safeTimezone(tg.timezone),
        };
    });

    const userIds = users.map((u) => u.id);
    const needBriefing = users.some((u) => {
        if (!u.morningBriefing.enabled) return false;
        const tzLoc = getLocalDateAndMinutes(now, u.timezone);
        if (u.morningBriefing.days === 'weekdays') {
            const wd = getLocalWeekdayShort(now, u.timezone);
            if (wd === 'Sat' || wd === 'Sun') return false;
        }
        const targetMin = parseMorningMinutes(u.morningBriefing.time);
        const targetEnd = Math.min(1439, targetMin + 15);
        return tzLoc.minutesOfDay >= targetMin && tzLoc.minutesOfDay <= targetEnd;
    });
    const needHabitEvening = users.some((u) => {
        if (!u.habitEveningReminder.enabled) return false;
        const tzLoc = getLocalDateAndMinutes(now, u.timezone);
        const targetMin = parseMorningMinutes(u.habitEveningReminder.time);
        const targetEnd = Math.min(1439, targetMin + 15);
        return tzLoc.minutesOfDay >= targetMin && tzLoc.minutesOfDay <= targetEnd;
    });
    const needWeeklyReview = users.some((u) => {
        if (!u.weeklyReview.enabled) return false;
        if (getLocalWeekdayNumber(now, u.timezone) !== u.weeklyReview.dayOfWeek) return false;
        const tzLoc = getLocalDateAndMinutes(now, u.timezone);
        const targetMin = parseMorningMinutes(u.weeklyReview.time);
        const targetEnd = Math.min(1439, targetMin + 15);
        return tzLoc.minutesOfDay >= targetMin && tzLoc.minutesOfDay <= targetEnd;
    });
    const isoMinus366dDate = new Date(nowMs - 366 * 24 * 3600_000).toISOString().slice(0, 10);
    const needInvites = users.some((u) => u.notifyInvites);
    const needMessages = users.some((u) => u.notifyMessages);
    const needHabitsData = needBriefing || needHabitEvening || needWeeklyReview;
    const needBudgetSafetyData = needBriefing || needWeeklyReview || users.some((u) => u.notifyBudget && (u.budgetAlertOptions.safetyThreshold || u.budgetAlertOptions.categoryCeilings));
    const needBudgetOpsData = needBriefing || users.some((u) => u.notifyBudget && u.budgetAlertOptions.dueOperations);
    const needBudgetAccounts = needBriefing || needWeeklyReview || needInvites || users.some((u) => u.notifyBudget);
    const needProjectsData = needBriefing || needWeeklyReview || needInvites || users.some((u) => u.notifyProjects);
    const needEvents = needBriefing || needWeeklyReview || users.some((u) => u.notifyEvents || u.notifyInvites);
    const needTodos = needBriefing || needWeeklyReview || users.some((u) => u.notifyTodos || u.notifyInvites);

    // 3. Charger logs récents + toutes les tables nécessaires en parallèle
    const [
        logsRes,
        eventsRes,
        eventPartsRes,
        todosRes,
        todoListsRes,
        todoSharesRes,
        notifsRes,
        dmRes,
        chatRoomsRes,
        chatPartsRes,
        chatMsgsRes,
        contactsRes,
        venturesRes,
        ventureSharesRes,
        ventureChatsRes,
        journalFoldersRes,
        journalSharesRes,
        projectsRes,
        projectSharesRes,
        accountsRes,
        accountSharesRes,
        prospectionBoardsRes,
        prospectionSharesRes,
        transactionsRes,
        safetyBasesRes,
        scheduledRes,
        recurringRes,
        habitsRes,
        habitLogsRes,
    ] = await Promise.all([
        supabaseAdmin
            .from('telegram_dispatch_log')
            .select('user_id, dispatch_key')
            .in('user_id', userIds)
            .gte('sent_at', isoMinus30d),
        needEvents
            ? supabaseAdmin
                .from('calendar_events')
                .select('id, user_id, title, start_time, end_time, is_all_day, invited_email, status, organizer_email')
                .gte('start_time', needWeeklyReview ? isoMinus8d : isoMinus48h)
                .lte('start_time', needWeeklyReview ? isoPlus8d : isoPlus48h)
            : Promise.resolve({ data: [] }),
        needEvents
            ? supabaseAdmin
                .from('event_participants')
                .select('id, event_id, user_email, status, created_at')
            : Promise.resolve({ data: [] }),
        (needBriefing || needWeeklyReview || users.some((u) => u.notifyTodos))
            ? supabaseAdmin
                .from('todos')
                .select('id, user_id, text, completed, status, priority, deadline, scheduled_date, list_id')
                .not('completed', 'is', true)
            : Promise.resolve({ data: [] }),
        needTodos
            ? supabaseAdmin
                .from('todo_lists')
                .select('id, user_id, name')
            : Promise.resolve({ data: [] }),
        needTodos
            ? supabaseAdmin
                .from('todo_list_shares')
                .select('id, list_id, user_email, created_at')
            : Promise.resolve({ data: [] }),
        needInvites
            ? supabaseAdmin
                .from('notifications')
                .select('id, user_email, title, message, type, link, is_read, created_at')
                .gte('created_at', isoMinus30m)
            : Promise.resolve({ data: [] }),
        needMessages
            ? supabaseAdmin
                .from('direct_messages')
                .select('id, sender_email, receiver_email, content, created_at')
                .gte('created_at', isoMinus15m)
            : Promise.resolve({ data: [] }),
        (needMessages || needInvites)
            ? supabaseAdmin
                .from('chat_rooms')
                .select('id, name, created_by')
            : Promise.resolve({ data: [] }),
        (needMessages || needInvites)
            ? supabaseAdmin
                .from('chat_participants')
                .select('id, room_id, user_email, user_id, status, last_read_at, created_at')
            : Promise.resolve({ data: [] }),
        needMessages
            ? supabaseAdmin
                .from('chat_messages')
                .select('id, room_id, sender_id, content, created_at')
                .gte('created_at', isoMinus15m)
            : Promise.resolve({ data: [] }),
        needInvites
            ? supabaseAdmin
                .from('contacts')
                .select('id, user_id, contact_email, sender_email, status, created_at')
                .eq('status', 'pending')
                .gte('created_at', isoMinus30m)
            : Promise.resolve({ data: [] }),
        (needMessages || needInvites)
            ? supabaseAdmin
                .from('ventures')
                .select('id, user_id, title')
            : Promise.resolve({ data: [] }),
        (needMessages || needInvites)
            ? supabaseAdmin
                .from('venture_shares')
                .select('id, venture_id, user_email, created_at')
            : Promise.resolve({ data: [] }),
        needMessages
            ? supabaseAdmin
                .from('venture_chats')
                .select('id, venture_id, user_email, message, created_at')
                .gte('created_at', isoMinus15m)
            : Promise.resolve({ data: [] }),
        needInvites
            ? supabaseAdmin
                .from('journal_folders')
                .select('id, name')
            : Promise.resolve({ data: [] }),
        needInvites
            ? supabaseAdmin
                .from('journal_shares')
                .select('id, folder_id, user_email, created_at')
                .gte('created_at', isoMinus30m)
            : Promise.resolve({ data: [] }),
        needProjectsData
            ? supabaseAdmin
                .from('projects')
                .select('id, user_id, title, status, deadline, progress, objectives')
            : Promise.resolve({ data: [] }),
        needProjectsData
            ? supabaseAdmin
                .from('project_shares')
                .select('id, project_id, user_email, created_at')
            : Promise.resolve({ data: [] }),
        needBudgetAccounts
            ? supabaseAdmin
                .from('accounts')
                .select('id, user_id, name')
            : Promise.resolve({ data: [] }),
        needBudgetAccounts
            ? supabaseAdmin
                .from('account_shares')
                .select('id, account_id, user_email, created_at')
            : Promise.resolve({ data: [] }),
        needInvites
            ? supabaseAdmin
                .from('prospection_boards')
                .select('id, title')
            : Promise.resolve({ data: [] }),
        needInvites
            ? supabaseAdmin
                .from('prospection_shares')
                .select('id, board_id, user_email, created_at')
                .gte('created_at', isoMinus30m)
            : Promise.resolve({ data: [] }),
        needBudgetSafetyData
            ? fetchAllTransactions(supabaseAdmin)
            : Promise.resolve({ data: [] }),
        needBudgetSafetyData
            ? supabaseAdmin.from('safety_bases').select('user_id, account_id, amount')
            : Promise.resolve({ data: [] }),
        needBudgetOpsData
            ? supabaseAdmin.from('scheduled').select('id, account_id, amount, type, description, date, status')
            : Promise.resolve({ data: [] }),
        needBudgetOpsData
            ? supabaseAdmin.from('recurring').select('id, account_id, amount, type, description, next_due_date, end_date')
            : Promise.resolve({ data: [] }),
        needHabitsData
            ? supabaseAdmin.from('habits').select('id, user_id, name, is_archived, created_at, days_of_week')
            : Promise.resolve({ data: [] }),
        needHabitsData
            ? supabaseAdmin.from('habit_logs').select('id, user_id, habit_id, date, completed').gte('date', needHabitEvening ? isoMinus366dDate : isoMinus30dDate)
            : Promise.resolve({ data: [] }),
    ]);

    const cronQueryEntries: Array<[string, any]> = [
        ['telegram_dispatch_log', logsRes],
        ['calendar_events', eventsRes],
        ['event_participants', eventPartsRes],
        ['todos', todosRes],
        ['todo_lists', todoListsRes],
        ['todo_list_shares', todoSharesRes],
        ['notifications', notifsRes],
        ['direct_messages', dmRes],
        ['chat_rooms', chatRoomsRes],
        ['chat_participants', chatPartsRes],
        ['chat_messages', chatMsgsRes],
        ['contacts', contactsRes],
        ['ventures', venturesRes],
        ['venture_shares', ventureSharesRes],
        ['venture_chats', ventureChatsRes],
        ['journal_folders', journalFoldersRes],
        ['journal_shares', journalSharesRes],
        ['projects', projectsRes],
        ['project_shares', projectSharesRes],
        ['accounts', accountsRes],
        ['account_shares', accountSharesRes],
        ['prospection_boards', prospectionBoardsRes],
        ['prospection_shares', prospectionSharesRes],
        ['transactions', transactionsRes],
        ['safety_bases', safetyBasesRes],
        ['scheduled', scheduledRes],
        ['recurring', recurringRes],
        ['habits', habitsRes],
        ['habit_logs', habitLogsRes],
    ];
    for (const [label, qRes] of cronQueryEntries) {
        if (qRes?.error) {
            console.error(`Erreur requête cron (${label}):`, qRes.error.message || qRes.error);
        }
    }

    const sentKeysSet = new Set<string>();
    for (const row of logsRes.data || []) {
        sentKeysSet.add(`${row.user_id}::${row.dispatch_key}`);
    }

    const participantsByEvent = new Map<string, Array<{ id: string; user_email: string; status: string; created_at?: string }>>();
    for (const ep of eventPartsRes.data || []) {
        const key = String(ep.event_id);
        const list = participantsByEvent.get(key) || [];
        list.push({
            id: String(ep.id),
            user_email: normalizeEmail(ep.user_email),
            status: String(ep.status || 'pending').toLowerCase(),
            created_at: ep.created_at,
        });
        participantsByEvent.set(key, list);
    }

    const chatRoomById = new Map<string, { name: string; created_by?: string }>();
    for (const r of chatRoomsRes.data || []) {
        chatRoomById.set(String(r.id), { name: String(r.name || 'Groupe'), created_by: r.created_by });
    }

    const ventureById = new Map<string, { user_id?: string; title: string }>();
    for (const v of venturesRes.data || []) {
        ventureById.set(String(v.id), { user_id: v.user_id ? String(v.user_id) : undefined, title: String(v.title || 'Workspace') });
    }

    const folderNameById = new Map<string, string>();
    for (const f of journalFoldersRes.data || []) {
        folderNameById.set(String(f.id), String(f.name || 'Carnet'));
    }

    const projectTitleById = new Map<string, string>();
    for (const p of projectsRes.data || []) {
        projectTitleById.set(String(p.id), String(p.title || 'Projet'));
    }

    const accountNameById = new Map<string, string>();
    for (const a of accountsRes.data || []) {
        accountNameById.set(String(a.id), String(a.name || 'Compte'));
    }

    const prospectionTitleById = new Map<string, string>();
    for (const b of prospectionBoardsRes.data || []) {
        prospectionTitleById.set(String(b.id), String(b.title || 'Campagne'));
    }

    const listNameById = new Map<string, string>();
    for (const l of todoListsRes.data || []) {
        listNameById.set(String(l.id), String(l.name || 'Liste To-Do'));
    }

    const eventById = new Map<string, any>();
    for (const ev of eventsRes.data || []) {
        eventById.set(String(ev.id), ev);
    }

    const recentNotifTextsByEmail = new Map<string, string[]>();
    for (const n of notifsRes.data || []) {
        const em = normalizeEmail(n.user_email);
        if (!em) continue;
        const arr = recentNotifTextsByEmail.get(em) || [];
        arr.push(normalizeSearch(`${n.type || ''} ${n.title || ''} ${n.message || ''}`));
        recentNotifTextsByEmail.set(em, arr);
    }

    const hasMatchingNotif = (userEmail: string, tokens: string[]): boolean => {
        const list = recentNotifTextsByEmail.get(userEmail);
        if (!list || list.length === 0) return false;
        const cleanTokens = tokens.map(normalizeSearch).filter(Boolean);
        return list.some((text) => cleanTokens.some((tok) => text.includes(tok)));
    };

    let totalSent = 0;
    let totalErrors = 0;

    const claimAndSend = async (
        userId: string,
        chatId: string,
        dispatchKey: string,
        htmlMessage: string,
        replyMarkup: Record<string, unknown> | null = null
    ) => {
        const cacheKey = `${userId}::${dispatchKey}`;
        if (sentKeysSet.has(cacheKey)) return;

        const { error: claimErr } = await supabaseAdmin
            .from('telegram_dispatch_log')
            .insert({ user_id: userId, dispatch_key: dispatchKey, sent_at: now.toISOString() });

        if (claimErr) {
            if (claimErr.code === '23505') {
                sentKeysSet.add(cacheKey);
                return;
            }
            console.error('Erreur claim telegram_dispatch_log:', claimErr.message);
            return;
        }

        sentKeysSet.add(cacheKey);

        try {
            const res = await sendTelegramMessage(
                botToken,
                chatId,
                htmlMessage,
                replyMarkup ? { reply_markup: replyMarkup } : {}
            );
            if (res.ok) {
                totalSent += 1;
            } else {
                totalErrors += 1;
                console.warn(`Échec envoi Telegram (${userId}, ${dispatchKey}):`, res.description);
                if (res.status >= 500 || res.status === 429) {
                    await supabaseAdmin
                        .from('telegram_dispatch_log')
                        .delete()
                        .eq('user_id', userId)
                        .eq('dispatch_key', dispatchKey);
                    sentKeysSet.delete(cacheKey);
                }
            }
        } catch (netErr) {
            totalErrors += 1;
            console.error(`Erreur réseau Telegram (${userId}, ${dispatchKey}):`, netErr);
            await supabaseAdmin
                .from('telegram_dispatch_log')
                .delete()
                .eq('user_id', userId)
                .eq('dispatch_key', dispatchKey);
            sentKeysSet.delete(cacheKey);
        }
    };

    for (const user of users) {
        const localNow = getLocalDateAndMinutes(now, user.timezone);
        const tomorrowLocalISO = addDaysISO(localNow.dateISO, 1);
        const morningStart = user.deadlineMorningMinutes;
        const morningEnd = Math.min(1439, morningStart + 15);
        const eveningStart = 18 * 60;
        const eveningEnd = eveningStart + 15;
        const inMorningWindow = localNow.minutesOfDay >= morningStart && localNow.minutesOfDay <= morningEnd;
        const inEveningWindow = localNow.minutesOfDay >= eveningStart && localNow.minutesOfDay <= eveningEnd;

        // A. ÉVÉNEMENTS AGENDA À VENIR
        if (user.notifyEvents) {
            for (const ev of eventsRes.data || []) {
                const isOwner = String(ev.user_id) === user.id;
                const parts = participantsByEvent.get(String(ev.id)) || [];
                const myPart = user.email ? parts.find((p) => p.user_email === user.email) : undefined;
                const legacyInvited = Boolean(user.email && hasInvitedEmail(ev.invited_email, user.email));

                if (!isOwner && !myPart && !legacyInvited) continue;
                if (isOwner && String(ev.status || '').toLowerCase() === 'declined') continue;
                if (!isOwner && myPart?.status === 'declined') continue;

                const startDt = ev.start_time ? new Date(String(ev.start_time)) : null;
                if (!startDt || Number.isNaN(startDt.getTime())) continue;
                const startMs = startDt.getTime();
                const title = escapeHtml(ev.title || 'Événement');
                const organizerLine = !isOwner && ev.organizer_email
                    ? `\nOrganisateur · ${escapeHtml(ev.organizer_email)}`
                    : '';
                const evMarkup = !isOwner && myPart?.status === 'pending'
                    ? { inline_keyboard: [[{ text: '✓ Accepter', callback_data: `ev:acc:${myPart.id}` }, { text: '✕ Refuser', callback_data: `ev:dec:${myPart.id}` }]] }
                    : { inline_keyboard: [[{ text: '✓ Vu', callback_data: 'al:ack' }, { text: 'Planning', callback_data: 'q:plan' }]] };

                if (ev.is_all_day) {
                    const evLocal = getLocalDateAndMinutes(startDt, user.timezone);
                    if (
                        user.deadlineReminders.has('same_morning') &&
                        evLocal.dateISO === localNow.dateISO &&
                        inMorningWindow
                    ) {
                        const legacyKey = `${user.id}::allday:${ev.id}:${evLocal.dateISO}`;
                        if (!sentKeysSet.has(legacyKey)) {
                            const key = `allday:${ev.id}:${evLocal.dateISO}:j0`;
                            const msg =
                                '<b>AGENDA · AUJOURD’HUI</b>\n' +
                                tgCard('', [`<b>${title}</b>`, `Journée entière · ${escapeHtml(toShortDateFr(evLocal.dateISO))}${organizerLine}`]);
                            await claimAndSend(user.id, user.chatId, key, msg, evMarkup);
                        }
                    }
                    if (
                        user.deadlineReminders.has('day_before') &&
                        evLocal.dateISO === tomorrowLocalISO &&
                        inEveningWindow
                    ) {
                        const key = `allday:${ev.id}:${evLocal.dateISO}:j1`;
                        const msg =
                            '<b>AGENDA · DEMAIN</b>\n' +
                            tgCard('', [`<b>${title}</b>`, `Journée entière · ${escapeHtml(toShortDateFr(evLocal.dateISO))}${organizerLine}`]);
                        await claimAndSend(user.id, user.chatId, key, msg, evMarkup);
                    }
                } else {
                    const evLocal = getLocalDateAndMinutes(startDt, user.timezone);
                    for (const offsetMin of user.leadOffsets) {
                        if (!isWithinOffsetWindow(startMs, offsetMin, nowMs)) continue;
                        const key = `event:${ev.id}:${ev.start_time}:${offsetMin}`;
                        const heading = offsetMin === 0
                            ? 'AGENDA · MAINTENANT'
                            : `AGENDA · ${formatOffsetLabel(offsetMin).toUpperCase()}`;
                        const msg =
                            `<b>${escapeHtml(heading)}</b>\n` +
                            tgCard('', [`<b>${title}</b>`, `<b>${escapeHtml(evLocal.timeStr)}</b> · ${escapeHtml(toShortDateFr(evLocal.dateISO))}${organizerLine}`]);
                        await claimAndSend(user.id, user.chatId, key, msg, evMarkup);
                    }
                }
            }
        }

        // B. TÂCHES TO-DO (strictement isolées par accès liste)
        if (user.notifyTodos) {
            const accessibleListIds = new Set<string>(['default']);
            for (const list of todoListsRes.data || []) {
                if (String(list.user_id) === user.id) {
                    accessibleListIds.add(String(list.id));
                }
            }
            if (user.email) {
                for (const sh of todoSharesRes.data || []) {
                    if (normalizeEmail(sh.user_email) === user.email) {
                        accessibleListIds.add(String(sh.list_id));
                    }
                }
            }

            for (const t of todosRes.data || []) {
                if (t.completed || String(t.status || '').toLowerCase() === 'done') continue;
                const lid = String(t.list_id || 'default');
                if (lid === 'default') {
                    if (String(t.user_id) !== user.id) continue;
                } else if (!accessibleListIds.has(lid)) {
                    continue;
                }

                const taskLabel = escapeHtml(t.text || 'Tâche');
                const listLabel = lid !== 'default' && listNameById.get(lid)
                    ? `\nListe · ${escapeHtml(listNameById.get(lid))}`
                    : '';
                const tdMarkup = {
                    inline_keyboard: [
                        [
                            { text: '✓ Terminer', callback_data: `td:done:${t.id}` },
                            { text: 'Reporter demain', callback_data: `td:postpone:${t.id}:${tomorrowLocalISO}` },
                        ],
                    ],
                };

                if (t.scheduled_date && String(t.scheduled_date).includes('T')) {
                    const schedDt = new Date(String(t.scheduled_date));
                    if (!Number.isNaN(schedDt.getTime())) {
                        const schedMs = schedDt.getTime();
                        const schedLocal = getLocalDateAndMinutes(schedDt, user.timezone);
                        for (const offsetMin of user.leadOffsets) {
                            if (!isWithinOffsetWindow(schedMs, offsetMin, nowMs)) continue;
                            const key = `todo-sched:${t.id}:${t.scheduled_date}:${offsetMin}`;
                            const heading = offsetMin === 0
                                ? 'TO-DO PLANIFIÉE · MAINTENANT'
                                : `TO-DO · ${formatOffsetLabel(offsetMin).toUpperCase()}`;
                            const msg =
                                `<b>${escapeHtml(heading)}</b>\n` +
                                tgCard('', [`<b>${taskLabel}</b>`, `Créneau · <b>${escapeHtml(schedLocal.timeStr)}</b>${listLabel}`]);
                            await claimAndSend(user.id, user.chatId, key, msg, tdMarkup);
                        }
                    }
                }

                if (t.deadline && /^\d{4}-\d{2}-\d{2}/.test(String(t.deadline).trim())) {
                    const dueDateStr = String(t.deadline).trim().slice(0, 10);
                    if (
                        user.deadlineReminders.has('same_morning') &&
                        dueDateStr === localNow.dateISO &&
                        inMorningWindow
                    ) {
                        const legacyKey = `${user.id}::todo-due:${t.id}:${dueDateStr}`;
                        if (!sentKeysSet.has(legacyKey)) {
                            const key = `todo-due:${t.id}:${dueDateStr}:j0`;
                            const msg =
                                '<b>ÉCHÉANCE TO-DO · AUJOURD’HUI</b>\n' +
                                tgCard('', [`<b>${taskLabel}</b>${listLabel}`]);
                            await claimAndSend(user.id, user.chatId, key, msg, tdMarkup);
                        }
                    }
                    if (
                        user.deadlineReminders.has('day_before') &&
                        dueDateStr === tomorrowLocalISO &&
                        inEveningWindow
                    ) {
                        const key = `todo-due:${t.id}:${dueDateStr}:j1`;
                        const msg =
                            `<b>ÉCHÉANCE TO-DO · DEMAIN (${escapeHtml(toShortDateFr(dueDateStr))})</b>\n` +
                            tgCard('', [`<b>${taskLabel}</b>${listLabel}`]);
                        await claimAndSend(user.id, user.chatId, key, msg, tdMarkup);
                    }
                }
            }
        }

        // C. NOTIFICATIONS & INVITATIONS (table notifications + filets de sécurité natifs sans doublon)
        if (user.notifyInvites && user.email) {
            for (const n of notifsRes.data || []) {
                if (n.is_read === true) continue;
                if (normalizeEmail(n.user_email) !== user.email) continue;
                const key = `notif:${n.id}`;
                const msg =
                    `<b>${escapeHtml(n.title || 'NOUVELLE ALERTE')}</b>\n` +
                    tgCard('', [escapeHtml(n.message || '')]);

                const nRows: Array<Array<{ text: string; callback_data: string }>> = [];
                const nMsgNorm = normalizeSearch(n.message || '');
                const nType = String(n.type || '').toLowerCase();
                if (nType === 'calendar_invite') {
                    const matchedEp = (eventPartsRes.data || []).find((ep: any) => {
                        if (String(ep.status || '').toLowerCase() !== 'pending') return false;
                        if (normalizeEmail(ep.user_email) !== user.email) return false;
                        const evT = normalizeSearch(eventById.get(String(ep.event_id))?.title || '');
                        return !evT || nMsgNorm.includes(evT);
                    });
                    if (matchedEp) {
                        nRows.push([
                            { text: '✓ Accepter', callback_data: `ev:acc:${matchedEp.id}` },
                            { text: '✕ Refuser', callback_data: `ev:dec:${matchedEp.id}` },
                        ]);
                    }
                } else if (nType === 'chat_invite') {
                    const matchedCp = (chatPartsRes.data || []).find((cp: any) => {
                        if (String(cp.status || '').toLowerCase() !== 'pending') return false;
                        if (normalizeEmail(cp.user_email) !== user.email) return false;
                        const rN = normalizeSearch(chatRoomById.get(String(cp.room_id))?.name || '');
                        return !rN || nMsgNorm.includes(rN);
                    });
                    if (matchedCp) {
                        nRows.push([
                            { text: '✓ Rejoindre', callback_data: `chat:acc:${matchedCp.id}` },
                            { text: '✕ Refuser', callback_data: `chat:dec:${matchedCp.id}` },
                        ]);
                    }
                } else if (nType === 'contact_request') {
                    const matchedCt = (contactsRes.data || []).find((c: any) => {
                        if (normalizeEmail(c.contact_email) !== user.email) return false;
                        const sE = normalizeEmail(c.sender_email || '');
                        return !sE || nMsgNorm.includes(sE);
                    });
                    if (matchedCt) {
                        nRows.push([
                            { text: '✓ Accepter', callback_data: `ct:acc:${matchedCt.id}` },
                            { text: '✕ Refuser', callback_data: `ct:dec:${matchedCt.id}` },
                        ]);
                    }
                }
                nRows.push([{ text: '✓ Marquer lu', callback_data: `nt:read:${n.id}` }]);
                await claimAndSend(user.id, user.chatId, key, msg, { inline_keyboard: nRows });
            }

            // 1. Invitations à un groupe de discussion (chat_participants pending)
            for (const cp of chatPartsRes.data || []) {
                if (String(cp.status || '').toLowerCase() !== 'pending') continue;
                if (normalizeEmail(cp.user_email) !== user.email) continue;
                if (!cp.created_at || new Date(cp.created_at).toISOString() < isoMinus30m) continue;
                const roomName = chatRoomById.get(String(cp.room_id))?.name || 'Groupe';
                if (hasMatchingNotif(user.email, [roomName, 'groupe', 'discussion'])) continue;
                const key = `chat-invite:${cp.id}`;
                const msg = '<b>INVITATION GROUPE</b>\n' + tgCard('', [`Discussion · <b>${escapeHtml(roomName)}</b>`]);
                await claimAndSend(user.id, user.chatId, key, msg, {
                    inline_keyboard: [[
                        { text: '✓ Rejoindre', callback_data: `chat:acc:${cp.id}` },
                        { text: '✕ Refuser', callback_data: `chat:dec:${cp.id}` },
                    ]],
                });
            }

            // 2. Demandes de contact
            for (const c of contactsRes.data || []) {
                if (normalizeEmail(c.contact_email) !== user.email) continue;
                const sender = normalizeEmail(c.sender_email) || 'Un utilisateur';
                if (hasMatchingNotif(user.email, [sender, 'contact', 'ami'])) continue;
                const key = `contact-req:${c.id}`;
                const msg = '<b>DEMANDE DE CONTACT</b>\n' + tgCard('', [`De · <b>${escapeHtml(sender)}</b>`]);
                await claimAndSend(user.id, user.chatId, key, msg, {
                    inline_keyboard: [[
                        { text: '✓ Accepter', callback_data: `ct:acc:${c.id}` },
                        { text: '✕ Refuser', callback_data: `ct:dec:${c.id}` },
                    ]],
                });
            }

            // 3. Invitations Agenda (si événement créé récemment hors range start_time)
            for (const ep of eventPartsRes.data || []) {
                if (String(ep.status || '').toLowerCase() !== 'pending') continue;
                if (normalizeEmail(ep.user_email) !== user.email) continue;
                if (!ep.created_at || new Date(ep.created_at).toISOString() < isoMinus30m) continue;
                const ev = eventById.get(String(ep.event_id));
                const evTitle = ev?.title || 'Événement';
                if (hasMatchingNotif(user.email, [evTitle, 'agenda'])) continue;
                const key = `ev-invite:${ep.id}`;
                const msg = '<b>INVITATION AGENDA</b>\n' + tgCard('', [`<b>${escapeHtml(evTitle)}</b>`]);
                await claimAndSend(user.id, user.chatId, key, msg, {
                    inline_keyboard: [[
                        { text: '✓ Accepter', callback_data: `ev:acc:${ep.id}` },
                        { text: '✕ Refuser', callback_data: `ev:dec:${ep.id}` },
                    ]],
                });
            }

            // 4. Partages Workspace / Carnet / To-Do / Projets / Comptes / Démarchage
            for (const sh of ventureSharesRes.data || []) {
                if (normalizeEmail(sh.user_email) !== user.email) continue;
                if (!sh.created_at || new Date(sh.created_at).toISOString() < isoMinus30m) continue;
                const title = ventureById.get(String(sh.venture_id))?.title || 'Workspace';
                if (hasMatchingNotif(user.email, [title, 'workspace'])) continue;
                await claimAndSend(user.id, user.chatId, `share:venture:${sh.id}`, `<b>WORKSPACE PARTAGÉ</b>\n${tgCard('', [`Accès · <b>${escapeHtml(title)}</b>`])}`);
            }

            for (const sh of journalSharesRes.data || []) {
                if (normalizeEmail(sh.user_email) !== user.email) continue;
                const title = folderNameById.get(String(sh.folder_id)) || 'Carnet';
                if (hasMatchingNotif(user.email, [title, 'carnet', 'journal'])) continue;
                await claimAndSend(user.id, user.chatId, `share:journal:${sh.id}`, `<b>CARNET PARTAGÉ</b>\n${tgCard('', [`Carnet · <b>${escapeHtml(title)}</b>`])}`);
            }

            for (const sh of todoSharesRes.data || []) {
                if (normalizeEmail(sh.user_email) !== user.email) continue;
                if (!sh.created_at || new Date(sh.created_at).toISOString() < isoMinus30m) continue;
                const title = listNameById.get(String(sh.list_id)) || 'Liste To-Do';
                if (hasMatchingNotif(user.email, [title, 'to-do', 'todo'])) continue;
                await claimAndSend(user.id, user.chatId, `share:todo:${sh.id}`, `<b>LISTE TO-DO PARTAGÉE</b>\n${tgCard('', [`Liste · <b>${escapeHtml(title)}</b>`])}`);
            }

            for (const sh of projectSharesRes.data || []) {
                if (normalizeEmail(sh.user_email) !== user.email) continue;
                if (!sh.created_at || new Date(sh.created_at).toISOString() < isoMinus30m) continue;
                const title = projectTitleById.get(String(sh.project_id)) || 'Projet';
                if (hasMatchingNotif(user.email, [title, 'projet'])) continue;
                await claimAndSend(user.id, user.chatId, `share:project:${sh.id}`, `<b>PROJET PARTAGÉ</b>\n${tgCard('', [`Projet · <b>${escapeHtml(title)}</b>`])}`);
            }

            for (const sh of accountSharesRes.data || []) {
                if (normalizeEmail(sh.user_email) !== user.email) continue;
                if (!sh.created_at || new Date(sh.created_at).toISOString() < isoMinus30m) continue;
                const title = accountNameById.get(String(sh.account_id)) || 'Compte bancaire';
                if (hasMatchingNotif(user.email, [title, 'compte', 'budget'])) continue;
                await claimAndSend(user.id, user.chatId, `share:account:${sh.id}`, `<b>COMPTE BUDGET PARTAGÉ</b>\n${tgCard('', [`Compte · <b>${escapeHtml(title)}</b>`])}`);
            }

            for (const sh of prospectionSharesRes.data || []) {
                if (normalizeEmail(sh.user_email) !== user.email) continue;
                const title = prospectionTitleById.get(String(sh.board_id)) || 'Campagne';
                if (hasMatchingNotif(user.email, [title, 'demarchage', 'prospection'])) continue;
                await claimAndSend(user.id, user.chatId, `share:prospection:${sh.id}`, `<b>CAMPAGNE DÉMARCHAGE PARTAGÉE</b>\n${tgCard('', [`Campagne · <b>${escapeHtml(title)}</b>`])}`);
            }
        }

        // D. NOUVEAUX MESSAGES (DM + Discussions de groupe + Chats Workspace)
        if (user.notifyMessages && user.email) {
            for (const dm of dmRes.data || []) {
                if (normalizeEmail(dm.receiver_email) !== user.email) continue;
                if (normalizeEmail(dm.sender_email) === user.email) continue;
                const key = `dm:${dm.id}`;
                const msg =
                    `<b>MESSAGE DIRECT · ${escapeHtml(dm.sender_email)}</b>\n` +
                    tgCard('', [escapeHtml(String(dm.content || '').slice(0, 350))]);
                await claimAndSend(user.id, user.chatId, key, msg, {
                    inline_keyboard: [[{ text: '↩ Répondre', callback_data: `reply:dm:${dm.id}` }]],
                });
            }

            const myAcceptedRooms = new Map<string, { partId: string; name: string; lastReadMs: number }>();
            for (const cp of chatPartsRes.data || []) {
                if (String(cp.status || '').toLowerCase() !== 'accepted') continue;
                const emailMatch = normalizeEmail(cp.user_email) === user.email;
                const idMatch = cp.user_id && String(cp.user_id) === user.id;
                if (!emailMatch && !idMatch) continue;
                if (!cp.room_id) continue;
                const lastReadMs = cp.last_read_at ? new Date(cp.last_read_at).getTime() : 0;
                const roomName = chatRoomById.get(String(cp.room_id))?.name || 'Discussion';
                myAcceptedRooms.set(String(cp.room_id), {
                    partId: String(cp.id),
                    name: roomName,
                    lastReadMs: Number.isFinite(lastReadMs) ? lastReadMs : 0,
                });
            }

            for (const cm of chatMsgsRes.data || []) {
                if (String(cm.sender_id) === user.id) continue;
                const roomMeta = myAcceptedRooms.get(String(cm.room_id));
                if (!roomMeta) continue;
                const createdMs = cm.created_at ? new Date(cm.created_at).getTime() : 0;
                if (createdMs <= roomMeta.lastReadMs) continue;
                const key = `chat:${cm.id}`;
                const senderEmail = userEmailById.get(String(cm.sender_id)) || 'Collaborateur';
                const msg =
                    `<b>GROUPE · ${escapeHtml(roomMeta.name)}</b>\n` +
                    tgCard('', [`De · <b>${escapeHtml(senderEmail)}</b>`, escapeHtml(String(cm.content || '').slice(0, 350))]);
                await claimAndSend(user.id, user.chatId, key, msg, {
                    inline_keyboard: [[
                        { text: '↩ Répondre', callback_data: `reply:chat:${cm.id}` },
                        { text: '✓ Lu', callback_data: `chat:read:${roomMeta.partId}` },
                    ]],
                });
            }

            const myVentureIds = new Set<string>();
            for (const [vid, v] of ventureById.entries()) {
                if (v.user_id === user.id) myVentureIds.add(vid);
            }
            for (const sh of ventureSharesRes.data || []) {
                if (normalizeEmail(sh.user_email) === user.email) {
                    myVentureIds.add(String(sh.venture_id));
                }
            }

            for (const vc of ventureChatsRes.data || []) {
                const vid = String(vc.venture_id);
                if (!myVentureIds.has(vid)) continue;
                const senderEmail = normalizeEmail(vc.user_email);
                if (senderEmail && senderEmail === user.email) continue;
                const key = `vchat:${vc.id}`;
                const vTitle = ventureById.get(vid)?.title || 'Workspace';
                const msg =
                    `<b>WORKSPACE · ${escapeHtml(vTitle)}</b>\n` +
                    tgCard('', [`De · <b>${escapeHtml(vc.user_email || 'Collaborateur')}</b>`, escapeHtml(String(vc.message || '').slice(0, 350))]);
                await claimAndSend(user.id, user.chatId, key, msg, {
                    inline_keyboard: [[{ text: '↩ Répondre', callback_data: `reply:vchat:${vc.id}` }]],
                });
            }
        }

        // E. BRIEFING MATINAL PERSONNALISÉ (cron)
        if (user.morningBriefing.enabled) {
            let skipDay = false;
            if (user.morningBriefing.days === 'weekdays') {
                const wd = getLocalWeekdayShort(now, user.timezone);
                if (wd === 'Sat' || wd === 'Sun') skipDay = true;
            }
            const targetMin = parseMorningMinutes(user.morningBriefing.time);
            const targetEnd = Math.min(1439, targetMin + 15);
            if (!skipDay && localNow.minutesOfDay >= targetMin && localNow.minutesOfDay <= targetEnd) {
                const key = `briefing:${localNow.dateISO}:${user.morningBriefing.time}`;
                if (!sentKeysSet.has(`${user.id}::${key}`)) {
                    const htmlMsg = buildMorningBriefingHtml({
                        userId: user.id,
                        userEmail: user.email,
                        timezone: user.timezone,
                        now,
                        briefingConfig: user.morningBriefing,
                        globalHabitStartDate: user.globalHabitStartDate,
                        categoryBudgets: user.categoryBudgets,
                        hiddenAccounts: user.hiddenAccounts,
                        calendarEvents: eventsRes.data || [],
                        eventParticipants: eventPartsRes.data || [],
                        accounts: accountsRes.data || [],
                        accountShares: accountSharesRes.data || [],
                        transactions: transactionsRes.data || [],
                        safetyBases: safetyBasesRes.data || [],
                        scheduled: scheduledRes.data || [],
                        recurring: recurringRes.data || [],
                        todos: todosRes.data || [],
                        todoLists: todoListsRes.data || [],
                        todoListShares: todoSharesRes.data || [],
                        projects: projectsRes.data || [],
                        projectShares: projectSharesRes.data || [],
                        habits: habitsRes.data || [],
                        habitLogs: habitLogsRes.data || [],
                    });
                    await claimAndSend(user.id, user.chatId, key, htmlMsg, {
                        inline_keyboard: [[
                            { text: 'Habitudes', callback_data: 'q:hab' },
                            { text: 'Plafonds', callback_data: 'q:ceil' },
                        ]],
                    });
                }
            }
        }

        // F. RAPPEL HABITUDES FIN DE JOURNÉE (cron)
        if (user.habitEveningReminder.enabled) {
            const targetMin = parseMorningMinutes(user.habitEveningReminder.time);
            const targetEnd = Math.min(1439, targetMin + 15);
            if (localNow.minutesOfDay >= targetMin && localNow.minutesOfDay <= targetEnd) {
                const key = `habit-evening:${localNow.dateISO}:${user.habitEveningReminder.time}`;
                if (!sentKeysSet.has(`${user.id}::${key}`)) {
                    const built = buildHabitEveningReminderHtml({
                        userId: user.id,
                        timezone: user.timezone,
                        now,
                        eveningConfig: user.habitEveningReminder,
                        globalHabitStartDate: user.globalHabitStartDate,
                        habits: habitsRes.data || [],
                        habitLogs: habitLogsRes.data || [],
                    });
                    if (built.shouldSend) {
                        const habMarkup = buildHabitPendingKeyboard({
                            userId: user.id,
                            timezone: user.timezone,
                            todayISO: localNow.dateISO,
                            globalHabitStartDate: user.globalHabitStartDate,
                            habits: habitsRes.data || [],
                            habitLogs: habitLogsRes.data || [],
                            includeCatchup: user.habitEveningReminder.includeCatchup,
                        });
                        await claimAndSend(user.id, user.chatId, key, built.message, habMarkup);
                    }
                }
            }
        }

        // G. ALERTES BUDGET (seuil de sécurité, opérations dues, plafonds catégories) & PROJETS
        if (user.notifyBudget || user.notifyProjects) {
            const bpEval = evaluateBudgetAndProjectAlertsData({
                userId: user.id,
                userEmail: user.email,
                timezone: user.timezone,
                now,
                notifyBudget: user.notifyBudget,
                budgetAlertOptions: user.budgetAlertOptions,
                notifyProjects: user.notifyProjects,
                recurringMeta: user.recurringMeta,
                categoryBudgets: user.categoryBudgets,
                hiddenAccounts: user.hiddenAccounts,
                accounts: accountsRes.data || [],
                accountShares: accountSharesRes.data || [],
                transactions: transactionsRes.data || [],
                safetyBases: safetyBasesRes.data || [],
                scheduled: scheduledRes.data || [],
                recurring: recurringRes.data || [],
                projects: projectsRes.data || [],
                projectShares: projectSharesRes.data || [],
            });

            // 1. Alerte immédiate passage sous seuil de sécurité
            if (user.notifyBudget && user.budgetAlertOptions.safetyThreshold) {
                for (const sb of bpEval.safetyBreaches) {
                    const msg =
                        `<b>ALERTE SEUIL · ${escapeHtml(sb.accountName)}</b>\n` +
                        tgCard('', [
                            `Solde · <b>${escapeHtml(formatEuroSigned(sb.balance))}</b>`,
                            `Seuil · ${escapeHtml(formatEuroSigned(sb.safetyAmount))} <i>(${escapeHtml(formatEuroSigned(sb.deficit))})</i>`,
                        ]);
                    await claimAndSend(user.id, user.chatId, sb.dispatchKey, msg, {
                        inline_keyboard: [[{ text: 'Mes comptes', callback_data: 'q:bal' }, { text: 'Plafonds', callback_data: 'q:ceil' }]],
                    });
                }
            }

            // 1B. Alertes mensuelles Plafonds par Catégorie (80% & Dépassement)
            if (user.notifyBudget && user.budgetAlertOptions.categoryCeilings !== false) {
                for (const c of bpEval.categoryCeilings || []) {
                    if (c.status === 'exceeded') {
                        const key = `cat-budget-exceed:${c.monthPrefix}:${c.normCategory}:${c.ceiling}`;
                        const over = Math.abs(c.remaining);
                        const msg =
                            `<b>PLAFOND DÉPASSÉ · ${escapeHtml(c.category)}</b>\n` +
                            tgCard('', [
                                `<code>${renderBotGaugeBar(c.pct)}</code> <b>${Math.round(c.pct)}%</b>`,
                                `${escapeHtml(formatEuroSigned(c.spent).replace(/^\+/, ''))} / ${escapeHtml(formatEuroSigned(c.ceiling).replace(/^\+/, ''))} · <b>+${escapeHtml(formatEuroSigned(over).replace(/^\+/, ''))}</b>`,
                            ]);
                        await claimAndSend(user.id, user.chatId, key, msg, {
                            inline_keyboard: [[{ text: 'Mes plafonds', callback_data: 'q:ceil' }, { text: '+ Dépense', callback_data: 'm:exp' }]],
                        });
                    } else if (c.status === 'warning') {
                        const key = `cat-budget-warn:${c.monthPrefix}:${c.normCategory}:${c.ceiling}`;
                        const msg =
                            `<b>PLAFOND BIENTÔT ATTEINT · ${escapeHtml(c.category)}</b>\n` +
                            tgCard('', [
                                `<code>${renderBotGaugeBar(c.pct)}</code> <b>${Math.round(c.pct)}%</b>`,
                                `${escapeHtml(formatEuroSigned(c.spent).replace(/^\+/, ''))} / ${escapeHtml(formatEuroSigned(c.ceiling).replace(/^\+/, ''))} · reste <b>${escapeHtml(formatEuroSigned(c.remaining).replace(/^\+/, ''))}</b>`,
                            ]);
                        await claimAndSend(user.id, user.chatId, key, msg, {
                            inline_keyboard: [[{ text: 'Mes plafonds', callback_data: 'q:ceil' }]],
                        });
                    }
                }
            }

            // 2. Opérations planifiées / récurrentes & Projets / Étapes selon créneaux J-1 / jour J
            const inSameMorningWin =
                user.deadlineReminders.has('same_morning') &&
                localNow.minutesOfDay >= user.deadlineMorningMinutes &&
                localNow.minutesOfDay <= Math.min(1439, user.deadlineMorningMinutes + 15);
            const inDayBeforeWin =
                user.deadlineReminders.has('day_before') &&
                localNow.minutesOfDay >= 18 * 60 &&
                localNow.minutesOfDay <= 18 * 60 + 15;

            if (user.notifyBudget && user.budgetAlertOptions.dueOperations) {
                const dueMarkup = {
                    inline_keyboard: [[{ text: 'Mes comptes', callback_data: 'q:bal' }, { text: 'Plafonds', callback_data: 'q:ceil' }]],
                };
                if (inSameMorningWin) {
                    for (const op of bpEval.budgetDueToday) {
                        const signAmt = op.type === 'income' ? op.amount : (op.type === 'expense' ? -op.amount : op.amount);
                        const prefix = op.kind === 'recurring' ? 'rec-due' : 'sched-due';
                        const key = `${prefix}:${op.id}:${op.dateISO}:j0`;
                        const kindLabel = op.kind === 'recurring' ? 'ÉCHÉANCE RÉCURRENTE · AUJOURD’HUI' : 'OPÉRATION PLANIFIÉE · AUJOURD’HUI';
                        const msg =
                            `<b>${kindLabel}</b>\n` +
                            tgCard('', [`<b>${escapeHtml(op.description)}</b>`, `<b>${escapeHtml(formatEuroSigned(signAmt))}</b> · ${escapeHtml(op.accountName)}`]);
                        await claimAndSend(user.id, user.chatId, key, msg, dueMarkup);
                    }
                }
                if (inDayBeforeWin) {
                    for (const op of bpEval.budgetDueTomorrow) {
                        const signAmt = op.type === 'income' ? op.amount : (op.type === 'expense' ? -op.amount : op.amount);
                        const prefix = op.kind === 'recurring' ? 'rec-due' : 'sched-due';
                        const key = `${prefix}:${op.id}:${op.dateISO}:j1`;
                        const kindLabel = op.kind === 'recurring' ? 'ÉCHÉANCE RÉCURRENTE · DEMAIN' : 'OPÉRATION PLANIFIÉE · DEMAIN';
                        const msg =
                            `<b>${kindLabel} (${escapeHtml(toShortDateFr(op.dateISO))})</b>\n` +
                            tgCard('', [`<b>${escapeHtml(op.description)}</b>`, `<b>${escapeHtml(formatEuroSigned(signAmt))}</b> · ${escapeHtml(op.accountName)}`]);
                        await claimAndSend(user.id, user.chatId, key, msg, dueMarkup);
                    }
                }
            }

            if (user.notifyProjects) {
                const projMarkup = { inline_keyboard: [[{ text: 'Mes projets', callback_data: 'q:proj' }]] };
                if (inSameMorningWin) {
                    for (const item of bpEval.projectDueToday) {
                        if (item.kind === 'project') {
                            const key = `project-due:${item.projectId}:${item.dateISO}:j0`;
                            const prog = Number(item.progress) || 0;
                            const msg =
                                '<b>ÉCHÉANCE PROJET · AUJOURD’HUI</b>\n' +
                                tgCard('', [`<b>${escapeHtml(item.title)}</b>`, `<code>${renderBotGaugeBar(prog, 8)}</code> <b>${prog}%</b>`]);
                            await claimAndSend(user.id, user.chatId, key, msg, projMarkup);
                        } else if (item.kind === 'steps') {
                            const key = `project-steps:${item.projectId}:${item.dateISO}:j0`;
                            const stepsList = (item.stepNames || []).slice(0, 6).map((s) => `▸ ${escapeHtml(s)}`);
                            if ((item.stepNames || []).length > 6) stepsList.push(`<i>+ ${(item.stepNames || []).length - 6} autre(s)</i>`);
                            const msg =
                                `<b>ÉTAPES PROJET · AUJOURD’HUI</b>\n` +
                                tgCard(String(item.title || 'Projet'), stepsList);
                            await claimAndSend(user.id, user.chatId, key, msg, projMarkup);
                        }
                    }
                }
                if (inDayBeforeWin) {
                    for (const item of bpEval.projectDueTomorrow) {
                        if (item.kind === 'project') {
                            const key = `project-due:${item.projectId}:${item.dateISO}:j1`;
                            const prog = Number(item.progress) || 0;
                            const msg =
                                `<b>ÉCHÉANCE PROJET · DEMAIN (${escapeHtml(toShortDateFr(item.dateISO))})</b>\n` +
                                tgCard('', [`<b>${escapeHtml(item.title)}</b>`, `<code>${renderBotGaugeBar(prog, 8)}</code> <b>${prog}%</b>`]);
                            await claimAndSend(user.id, user.chatId, key, msg, projMarkup);
                        } else if (item.kind === 'steps') {
                            const key = `project-steps:${item.projectId}:${item.dateISO}:j1`;
                            const stepsList = (item.stepNames || []).slice(0, 6).map((s) => `▸ ${escapeHtml(s)}`);
                            if ((item.stepNames || []).length > 6) stepsList.push(`<i>+ ${(item.stepNames || []).length - 6} autre(s)</i>`);
                            const msg =
                                `<b>ÉTAPES PROJET · DEMAIN (${escapeHtml(toShortDateFr(item.dateISO))})</b>\n` +
                                tgCard(String(item.title || 'Projet'), stepsList);
                            await claimAndSend(user.id, user.chatId, key, msg, projMarkup);
                        }
                    }
                }
            }
        }

        // H. BILAN HEBDOMADAIRE AUTOMATIQUE (Dimanche soir / jour choisi)
        if (user.weeklyReview.enabled && getLocalWeekdayNumber(now, user.timezone) === user.weeklyReview.dayOfWeek) {
            const targetMin = parseMorningMinutes(user.weeklyReview.time);
            const targetEnd = Math.min(1439, targetMin + 15);
            if (localNow.minutesOfDay >= targetMin && localNow.minutesOfDay <= targetEnd) {
                const key = `weekly-review:${localNow.dateISO}:${user.weeklyReview.time}`;
                if (!sentKeysSet.has(`${user.id}::${key}`)) {
                    const weeklyMsg = buildWeeklyReviewHtml({
                        userId: user.id,
                        userEmail: user.email,
                        timezone: user.timezone,
                        now,
                        weeklyConfig: user.weeklyReview,
                        globalHabitStartDate: user.globalHabitStartDate,
                        categoryBudgets: user.categoryBudgets,
                        hiddenAccounts: user.hiddenAccounts,
                        accounts: accountsRes.data || [],
                        accountShares: accountSharesRes.data || [],
                        transactions: transactionsRes.data || [],
                        habits: habitsRes.data || [],
                        habitLogs: habitLogsRes.data || [],
                        todos: todosRes.data || [],
                        todoLists: todoListsRes.data || [],
                        todoListShares: todoSharesRes.data || [],
                        projects: projectsRes.data || [],
                        projectShares: projectSharesRes.data || [],
                        calendarEvents: eventsRes.data || [],
                        eventParticipants: eventPartsRes.data || [],
                    });
                    await claimAndSend(user.id, user.chatId, key, weeklyMsg, {
                        inline_keyboard: [[
                            { text: 'Habitudes', callback_data: 'q:hab' },
                            { text: 'Mes tâches', callback_data: 'q:todo' },
                            { text: 'Plafonds', callback_data: 'q:ceil' },
                        ]],
                    });
                }
            }
        }
    }

    // 4. Nettoyage léger des vieux logs (> 30 jours) pour garder la table minuscule
    await supabaseAdmin
        .from('telegram_dispatch_log')
        .delete()
        .lt('sent_at', isoMinus30d);

    return new Response(
        JSON.stringify({
            ok: true,
            checkedUsers: users.length,
            sent: totalSent,
            errors: totalErrors,
        }),
        { status: 200, headers: JSON_HEADERS }
    );
});
