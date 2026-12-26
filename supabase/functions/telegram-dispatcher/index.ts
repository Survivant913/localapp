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
    return sinceTargetMs >= -5_000 && sinceTargetMs <= 150_000;
};

const getLocalWeekdayShort = (date: Date, timeZone: string): string => {
    return new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' }).format(date);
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

const normalizeBudgetAlertOptions = (raw: any) => {
    const obj = raw && typeof raw === 'object' ? raw : {};
    return {
        safetyThreshold: obj.safetyThreshold !== undefined ? Boolean(obj.safetyThreshold) : true,
        dueOperations: obj.dueOperations !== undefined ? Boolean(obj.dueOperations) : true,
    };
};

const evaluateBudgetAndProjectAlertsData = (params: {
    userId: string;
    userEmail: string;
    timezone: string;
    now: Date;
    notifyBudget: boolean;
    budgetAlertOptions: { safetyThreshold: boolean; dueOperations: boolean };
    notifyProjects: boolean;
    recurringMeta: Record<string, any>;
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
                if (String(s.status || '').toLowerCase() === 'completed') continue;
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
            const progress = Number(p.progress) || 0;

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
        projectDueToday,
        projectDueTomorrow,
        projectOverdue,
    } = evalResult;

    const blocks = [`<b>CONTRÔLE BUDGET & PROJETS — ${escapeHtml(formatFrDayHeader(todayISO))}</b>`];

    const bLines = ['<b>BUDGET & SÉCURITÉ</b>'];
    if (safetyBreaches.length === 0) {
        bLines.push('• Tous vos comptes surveillés sont au-dessus de leur seuil de sécurité.');
    } else {
        for (const sb of safetyBreaches) {
            bLines.push(
                `• <b>[Sous seuil]</b> ${escapeHtml(sb.accountName)} : <b>${escapeHtml(formatEuroSigned(sb.balance))}</b> (seuil ${escapeHtml(formatEuroSigned(sb.safetyAmount))})`
            );
        }
    }

    const totalBudgetOps = budgetDueToday.length + budgetDueTomorrow.length;
    if (totalBudgetOps === 0) {
        bLines.push('• Aucune opération planifiée ou récurrente due aujourd’hui ou demain.');
    } else {
        for (const op of budgetDueToday.slice(0, 5)) {
            const signAmt = op.type === 'income' ? op.amount : (op.type === 'expense' ? -op.amount : op.amount);
            bLines.push(`• <b>[Aujourd’hui]</b> ${escapeHtml(op.description)} (${escapeHtml(formatEuroSigned(signAmt))} · ${escapeHtml(op.accountName)})`);
        }
        for (const op of budgetDueTomorrow.slice(0, 5)) {
            const signAmt = op.type === 'income' ? op.amount : (op.type === 'expense' ? -op.amount : op.amount);
            bLines.push(`• <b>[Demain]</b> ${escapeHtml(op.description)} (${escapeHtml(formatEuroSigned(signAmt))} · ${escapeHtml(op.accountName)})`);
        }
    }
    blocks.push(bLines.join('\n'));

    const pLines = ['<b>PROJETS & ÉTAPES</b>'];
    if (projectOverdue.length === 0 && projectDueToday.length === 0 && projectDueTomorrow.length === 0) {
        pLines.push('• Aucune échéance projet en retard, aujourd’hui ou demain.');
    } else {
        for (const o of projectOverdue.slice(0, 4)) {
            pLines.push(`• <b>[${escapeHtml(o.label)}]</b> ${escapeHtml(o.title)}`);
        }
        for (const p of projectDueToday.slice(0, 4)) {
            const desc = p.kind === 'steps' ? `${p.title} (${(p.stepNames || []).length} étape(s) : ${(p.stepNames || []).slice(0, 2).join(', ')})` : `${p.title} (${p.progress}%)`;
            pLines.push(`• <b>[Aujourd’hui]</b> ${escapeHtml(desc)}`);
        }
        for (const p of projectDueTomorrow.slice(0, 4)) {
            const desc = p.kind === 'steps' ? `${p.title} (${(p.stepNames || []).length} étape(s) : ${(p.stepNames || []).slice(0, 2).join(', ')})` : `${p.title} (${p.progress}%)`;
            pLines.push(`• <b>[Demain]</b> ${escapeHtml(desc)}`);
        }
    }
    blocks.push(pLines.join('\n'));

    let msg = blocks.join('\n\n');
    if (msg.length > 3950) {
        msg = `${msg.slice(0, 3900)}\n\n<i>… (tronqué pour limite Telegram)</i>`;
    }
    return msg;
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
            message: `<b>BILAN HABITUDES — ${escapeHtml(headerDate)}</b>\n\n• Aucune habitude active configurée.`,
        };
    }

    if (totalPending === 0) {
        return {
            shouldSend,
            message:
                `<b>BILAN HABITUDES — ${escapeHtml(headerDate)}</b>\n\n` +
                `• Toutes les habitudes prévues aujourd’hui sont validées (<b>${doneTodayCount}/${totalDueTodayCount}</b>).\n` +
                `• Aucune série en danger ce soir.`,
        };
    }

    const lines = [
        `<b>RAPPEL HABITUDES — ${escapeHtml(headerDate)} (${escapeHtml(cfg.time)})</b>`,
        '',
        `• Progression du jour : <b>${doneTodayCount}/${totalDueTodayCount}</b> validée(s)`,
        `• Restantes ce soir : <b>${totalPending}</b>`,
    ];

    if (pendingDue.length > 0) {
        lines.push('', `<b>À VALIDER AVANT MINUIT (${pendingDue.length})</b>`);
        for (const item of pendingDue.slice(0, 8)) {
            let meta = '';
            if (cfg.includeStreakRisk && item.streak > 0) {
                meta = item.breaksTonight
                    ? ` — série en cours : <b>${item.streak}</b> <i>(risque de casse)</i>`
                    : ` — série : <b>${item.streak}</b> <i>(rattrapable cycle ${item.cycleDays} j)</i>`;
            }
            lines.push(`• <b>${escapeHtml(item.name)}</b>${meta}`);
        }
        if (pendingDue.length > 8) {
            lines.push(`• <i>+ ${pendingDue.length - 8} autre(s) habitude(s)</i>`);
        }
    }

    if (activeCatchups.length > 0) {
        lines.push('', `<b>RATTRAPAGE DISPONIBLE AUJOURD’HUI (${activeCatchups.length})</b>`);
        for (const item of activeCatchups.slice(0, 6)) {
            const streakPart = cfg.includeStreakRisk && item.streak > 0 ? ` · série : <b>${item.streak}</b>` : '';
            const urgencyPart = item.isLastCycleDay ? ' — <i>dernier jour du cycle !</i>' : ` — cycle ${item.cycleDays} j`;
            lines.push(`• <b>${escapeHtml(item.name)}</b>${urgencyPart}${streakPart}`);
        }
        if (activeCatchups.length > 6) {
            lines.push(`• <i>+ ${activeCatchups.length - 6} autre(s) rattrapage(s)</i>`);
        }
    }

    let message = lines.join('\n');
    if (message.length > 3950) {
        message = `${message.slice(0, 3900)}\n\n<i>… (résumé tronqué pour limite Telegram)</i>`;
    }
    return { shouldSend, message };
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

    const blocks = [`<b>BRIEFING DU JOUR — ${escapeHtml(formatFrDayHeader(todayISO))}</b>`];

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
                    ? 'Toute la journée'
                    : (endLoc ? `${startLoc.timeStr} – ${endLoc.timeStr}` : startLoc.timeStr),
            });
        }

        todayEvents.sort((a, b) => {
            if (a.isAllDay !== b.isAllDay) return a.isAllDay ? -1 : 1;
            return a.startMs - b.startMs;
        });

        const lines = [`<b>AGENDA DU JOUR (${todayEvents.length})</b>`];
        if (todayEvents.length === 0) {
            lines.push('• Aucun événement prévu aujourd’hui');
        } else {
            for (const item of todayEvents.slice(0, 8)) {
                lines.push(`• <b>${escapeHtml(item.timeLabel)}</b> · ${escapeHtml(item.ev.title || 'Événement')}`);
            }
            if (todayEvents.length > 8) {
                lines.push(`• <i>+ ${todayEvents.length - 8} autre(s) événement(s)</i>`);
            }
        }
        blocks.push(lines.join('\n'));
    }

    if (cfg.sections.budget) {
        const sharedAccIds = new Set<string>(
            (accountShares || [])
                .filter((s) => cleanEmail && normalizeEmail(s.user_email) === cleanEmail)
                .map((s) => String(s.account_id))
        );
        const accessibleAccounts = (accounts || []).filter(
            (a) => a && a.id !== undefined && (!a.user_id || String(a.user_id) === userId || sharedAccIds.has(String(a.id)))
        );
        const validAccIds = new Set(accessibleAccounts.map((a) => String(a.id)));

        const balByAcc = new Map<string, number>();
        for (const t of transactions || []) {
            const accId = String(t.account_id || t.accountId || '');
            if (!validAccIds.has(accId)) continue;
            const dISO = resolveDateISOInTZ(t.date, timezone);
            if (!dISO || dISO > todayISO) continue;
            const amt = Number(t.amount) || 0;
            const prev = balByAcc.get(accId) || 0;
            if (t.type === 'income') balByAcc.set(accId, prev + amt);
            else if (t.type === 'expense') balByAcc.set(accId, prev - amt);
        }

        const safetyByAcc = new Map<string, number>();
        for (const sb of safetyBases || []) {
            if (!sb || (sb.user_id && String(sb.user_id) !== userId)) continue;
            safetyByAcc.set(String(sb.account_id), Number(sb.amount) || 0);
        }

        const lines = ['<b>BUDGET & COMPTES</b>'];
        let totalBal = 0;
        if (accessibleAccounts.length === 0) {
            lines.push('• Aucun compte configuré');
        } else {
            for (const acc of accessibleAccounts.slice(0, 10)) {
                const bal = Math.round((balByAcc.get(String(acc.id)) || 0) * 100) / 100;
                totalBal = Math.round((totalBal + bal) * 100) / 100;
                const safety = safetyByAcc.get(String(acc.id)) || 0;
                const lowWarn = safety > 0 && bal < safety ? ' <i>(sous seuil)</i>' : '';
                lines.push(`• ${escapeHtml(acc.name || 'Compte')} : <b>${escapeHtml(formatEuroSigned(bal))}</b>${lowWarn}`);
            }
            if (accessibleAccounts.length > 10) {
                for (const acc of accessibleAccounts.slice(10)) {
                    const bal = Math.round((balByAcc.get(String(acc.id)) || 0) * 100) / 100;
                    totalBal = Math.round((totalBal + bal) * 100) / 100;
                }
                lines.push(`• <i>+ ${accessibleAccounts.length - 10} autre(s) compte(s)</i>`);
            }
            lines.push(`• <b>Total global : ${escapeHtml(formatEuroSigned(totalBal))}</b>`);
        }

        const dueSched = (scheduled || []).filter(
            (s) => validAccIds.has(String(s.account_id || s.accountId)) &&
                String(s.status || '').toLowerCase() !== 'completed' &&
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
            lines.push(`• <i>Opérations à valider aujourd’hui : ${pendingOpsCount}</i>`);
        }

        blocks.push(lines.join('\n'));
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
        const lines = [`<b>TO-DO DU JOUR (${todayTodos.length}) · ${overdueTodos.length} EN RETARD</b>`];
        if (totalAction === 0) {
            lines.push('• Aucune tâche prévue ou en retard aujourd’hui');
        } else {
            lines.push(`• Total à traiter : <b>${totalAction} tâche(s)</b> (${activeTodos.length} actives au total)`);
            for (const item of overdueTodos.slice(0, 5)) {
                lines.push(`• <b>[Retard · ${escapeHtml(toShortDateFr(item.dateRef))}]</b> ${escapeHtml(item.todo.text || 'Tâche')}`);
            }
            for (const item of todayTodos.slice(0, 6)) {
                const tag = item.schedTime ? `Planifié ${item.schedTime}` : 'Aujourd’hui';
                lines.push(`• <b>[${escapeHtml(tag)}]</b> ${escapeHtml(item.todo.text || 'Tâche')}`);
            }
            const shown = Math.min(overdueTodos.length, 5) + Math.min(todayTodos.length, 6);
            if (totalAction > shown) {
                lines.push(`• <i>+ ${totalAction - shown} autre(s) tâche(s)</i>`);
            }
        }
        blocks.push(lines.join('\n'));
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
                    const lbl = diffDays < 0 ? `Retard ${Math.abs(diffDays)} j` : (diffDays === 0 ? 'Aujourd’hui' : toShortDateFr(dISO));
                    alerts.push({ sortDate: dISO, label: lbl, title: String(p.title || 'Projet'), progress: Number(p.progress) || 0, isStep: false });
                }
            }

            for (const step of flattenIncompleteProjectSteps(p.objectives || [])) {
                if (step.dueDate <= soonLimitISO) {
                    const diffDays = Math.round((new Date(`${step.dueDate}T12:00:00Z`).getTime() - new Date(`${todayISO}T12:00:00Z`).getTime()) / 86400_000);
                    const lbl = diffDays < 0 ? `Étape retard ${Math.abs(diffDays)} j` : (diffDays === 0 ? 'Étape aujourd’hui' : `Étape ${toShortDateFr(step.dueDate)}`);
                    alerts.push({ sortDate: step.dueDate, label: lbl, title: `${p.title || 'Projet'} › ${step.title}`, isStep: true });
                }
            }
        }

        alerts.sort((a, b) => a.sortDate.localeCompare(b.sortDate));
        const lines = [`<b>PROJETS & ÉTAPES (${alerts.length})</b>`];
        if (alerts.length === 0) {
            lines.push('• Aucune échéance projet immédiate (sous 3 jours)');
        } else {
            for (const a of alerts.slice(0, 7)) {
                const pStr = !a.isStep ? ` (${a.progress}%)` : '';
                lines.push(`• <b>[${escapeHtml(a.label)}]</b> ${escapeHtml(a.title)}${pStr}`);
            }
            if (alerts.length > 7) {
                lines.push(`• <i>+ ${alerts.length - 7} autre(s) échéance(s)</i>`);
            }
        }
        blocks.push(lines.join('\n'));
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
        const lines = [`<b>BILAN D’HIER (${escapeHtml(formatFrDayHeader(yesterdayISO))})</b>`];
        lines.push(`• Tâches d’hier non bouclées : <b>${yesterdayTodosUnfinished.length}</b> (total en retard : ${overdueTodos.length})`);

        if (userHabits.length === 0) {
            lines.push('• Habitudes : aucune habitude active');
        } else {
            lines.push(`• Habitudes hier : <b>${yesterdayDone}/${yesterdayTotal}</b> validée(s)`);
            for (const m of missedHabits.slice(0, 5)) {
                lines.push(`  – Ratée : <b>${escapeHtml(m.name)}</b> <i>(${escapeHtml(m.reason)})</i>`);
            }
            for (const df of deferredHabits.slice(0, 5)) {
                lines.push(`  – Reportée à rattraper : <b>${escapeHtml(df.name)}</b> <i>(cycle ${df.cycleDays} j)</i>`);
            }
            const catchupNote = todayCatchupCount > 0 ? ` (dont ${todayCatchupCount} rattrapage)` : '';
            lines.push(`• Habitudes prévues aujourd’hui : <b>${todayDueCount}</b>${catchupNote}`);
        }
        blocks.push(lines.join('\n'));
    }

    if (blocks.length === 1) {
        blocks.push('• Aucun bloc activé dans Paramètres → Briefing Matinal.');
    }

    let message = blocks.join('\n\n');
    if (message.length > 3950) {
        message = `${message.slice(0, 3900)}\n\n<i>… (résumé tronqué pour limite Telegram)</i>`;
    }
    return message;
};

const hasInvitedEmail = (invitedStr: unknown, targetEmail: string): boolean => {
    if (!invitedStr || !targetEmail) return false;
    return String(invitedStr)
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .includes(targetEmail);
};

async function fetchAllTransactions(supabaseAdmin: any) {
    const all: any[] = [];
    const pageSize = 1000;
    for (let from = 0; from < 50_000; from += pageSize) {
        const { data, error } = await supabaseAdmin
            .from('transactions')
            .select('id, account_id, amount, type, date')
            .order('id', { ascending: true })
            .range(from, from + pageSize - 1);
        if (error || !data || data.length === 0) break;
        all.push(...data);
        if (data.length < pageSize) break;
    }
    return { data: all };
}

async function sendTelegramMessage(botToken: string, chatId: string, htmlText: string) {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            chat_id: chatId,
            text: htmlText,
            parse_mode: 'HTML',
            disable_web_page_preview: true,
        }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok || !payload?.ok) {
        const desc = String(payload?.description || `HTTP ${res.status}`);
        return { ok: false, status: res.status, description: desc };
    }
    return { ok: true, status: res.status, description: 'OK' };
}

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
    const mode = String(body?.mode || 'cron');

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
            `<b>Thuban OS — Test Telegram</b>\n` +
            `Connexion réussie pour <b>${escapeHtml(user.email || 'utilisateur')}</b>.\n` +
            `Heure locale (${escapeHtml(tz)}) : <code>${escapeHtml(nowLabel)}</code>`;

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

        const tgRes = await sendTelegramMessage(botToken, targetChatId, built.message);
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
        const tgRes = await sendTelegramMessage(botToken, targetChatId, htmlMsg);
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
    const isoMinus366dDate = new Date(nowMs - 366 * 24 * 3600_000).toISOString().slice(0, 10);
    const needHabitsData = needBriefing || needHabitEvening;
    const needBudgetSafetyData = needBriefing || users.some((u) => u.notifyBudget && u.budgetAlertOptions.safetyThreshold);
    const needBudgetOpsData = needBriefing || users.some((u) => u.notifyBudget && u.budgetAlertOptions.dueOperations);
    const needBudgetAccounts = needBriefing || needInvites || users.some((u) => u.notifyBudget);
    const needProjectsData = needBriefing || needInvites || users.some((u) => u.notifyProjects);
    const needEvents = needBriefing || users.some((u) => u.notifyEvents || u.notifyInvites);
    const needTodos = needBriefing || users.some((u) => u.notifyTodos || u.notifyInvites);
    const needInvites = users.some((u) => u.notifyInvites);
    const needMessages = users.some((u) => u.notifyMessages);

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
                .gte('start_time', isoMinus48h)
                .lte('start_time', isoPlus48h)
            : Promise.resolve({ data: [] }),
        needEvents
            ? supabaseAdmin
                .from('event_participants')
                .select('id, event_id, user_email, status, created_at')
            : Promise.resolve({ data: [] }),
        (needBriefing || users.some((u) => u.notifyTodos))
            ? supabaseAdmin
                .from('todos')
                .select('id, user_id, text, completed, status, priority, deadline, scheduled_date, list_id')
                .neq('completed', true)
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
                .select('id, user_email, title, message, type, is_read, created_at')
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

    const claimAndSend = async (userId: string, chatId: string, dispatchKey: string, htmlMessage: string) => {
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
            const res = await sendTelegramMessage(botToken, chatId, htmlMessage);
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
                    ? `\nOrganisé par : ${escapeHtml(ev.organizer_email)}`
                    : '';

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
                                `<b>Rappel Agenda (Aujourd’hui)</b>\n` +
                                `<b>${title}</b>\n` +
                                `Journée entière (${escapeHtml(evLocal.dateISO)})${organizerLine}`;
                            await claimAndSend(user.id, user.chatId, key, msg);
                        }
                    }
                    if (
                        user.deadlineReminders.has('day_before') &&
                        evLocal.dateISO === tomorrowLocalISO &&
                        inEveningWindow
                    ) {
                        const key = `allday:${ev.id}:${evLocal.dateISO}:j1`;
                        const msg =
                            `<b>Rappel Agenda (Demain)</b>\n` +
                            `<b>${title}</b>\n` +
                            `Journée entière demain (${escapeHtml(evLocal.dateISO)})${organizerLine}`;
                        await claimAndSend(user.id, user.chatId, key, msg);
                    }
                } else {
                    const evLocal = getLocalDateAndMinutes(startDt, user.timezone);
                    for (const offsetMin of user.leadOffsets) {
                        if (!isWithinOffsetWindow(startMs, offsetMin, nowMs)) continue;
                        const key = `event:${ev.id}:${ev.start_time}:${offsetMin}`;
                        const heading = offsetMin === 0
                            ? 'Événement maintenant'
                            : `Événement ${formatOffsetLabel(offsetMin)}`;
                        const msg =
                            `<b>${escapeHtml(heading)}</b>\n` +
                            `<b>${title}</b>\n` +
                            `Heure : <b>${escapeHtml(evLocal.timeStr)}</b> (${escapeHtml(evLocal.dateISO)})${organizerLine}`;
                        await claimAndSend(user.id, user.chatId, key, msg);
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
                    ? `\nListe : ${escapeHtml(listNameById.get(lid))}`
                    : '';

                if (t.scheduled_date && String(t.scheduled_date).includes('T')) {
                    const schedDt = new Date(String(t.scheduled_date));
                    if (!Number.isNaN(schedDt.getTime())) {
                        const schedMs = schedDt.getTime();
                        const schedLocal = getLocalDateAndMinutes(schedDt, user.timezone);
                        for (const offsetMin of user.leadOffsets) {
                            if (!isWithinOffsetWindow(schedMs, offsetMin, nowMs)) continue;
                            const key = `todo-sched:${t.id}:${t.scheduled_date}:${offsetMin}`;
                            const heading = offsetMin === 0
                                ? 'Tâche planifiée maintenant'
                                : `Tâche planifiée (${formatOffsetLabel(offsetMin)})`;
                            const msg =
                                `<b>${escapeHtml(heading)}</b>\n` +
                                `<b>${taskLabel}</b>\n` +
                                `Créneau : <b>${escapeHtml(schedLocal.timeStr)}</b>${listLabel}`;
                            await claimAndSend(user.id, user.chatId, key, msg);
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
                                `<b>Échéance To-Do aujourd’hui</b>\n` +
                                `<b>${taskLabel}</b>${listLabel}`;
                            await claimAndSend(user.id, user.chatId, key, msg);
                        }
                    }
                    if (
                        user.deadlineReminders.has('day_before') &&
                        dueDateStr === tomorrowLocalISO &&
                        inEveningWindow
                    ) {
                        const key = `todo-due:${t.id}:${dueDateStr}:j1`;
                        const msg =
                            `<b>Échéance To-Do demain (${escapeHtml(dueDateStr)})</b>\n` +
                            `<b>${taskLabel}</b>${listLabel}`;
                        await claimAndSend(user.id, user.chatId, key, msg);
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
                    `<b>${escapeHtml(n.title || 'Nouvelle alerte')}</b>\n` +
                    `${escapeHtml(n.message || '')}`;
                await claimAndSend(user.id, user.chatId, key, msg);
            }

            // 1. Invitations à un groupe de discussion (chat_participants pending)
            for (const cp of chatPartsRes.data || []) {
                if (String(cp.status || '').toLowerCase() !== 'pending') continue;
                if (normalizeEmail(cp.user_email) !== user.email) continue;
                if (!cp.created_at || new Date(cp.created_at).toISOString() < isoMinus30m) continue;
                const roomName = chatRoomById.get(String(cp.room_id))?.name || 'Groupe';
                if (hasMatchingNotif(user.email, [roomName, 'groupe', 'discussion'])) continue;
                const key = `chat-invite:${cp.id}`;
                const msg =
                    `<b>Invitation à un groupe</b>\n` +
                    `Vous avez été invité dans la discussion <b>${escapeHtml(roomName)}</b>.`;
                await claimAndSend(user.id, user.chatId, key, msg);
            }

            // 2. Demandes de contact
            for (const c of contactsRes.data || []) {
                if (normalizeEmail(c.contact_email) !== user.email) continue;
                const sender = normalizeEmail(c.sender_email) || 'Un utilisateur';
                if (hasMatchingNotif(user.email, [sender, 'contact', 'ami'])) continue;
                const key = `contact-req:${c.id}`;
                const msg =
                    `<b>Nouvelle demande de contact</b>\n` +
                    `<b>${escapeHtml(sender)}</b> souhaite vous ajouter à ses contacts.`;
                await claimAndSend(user.id, user.chatId, key, msg);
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
                const msg =
                    `<b>Invitation Agenda</b>\n` +
                    `Vous êtes invité à <b>${escapeHtml(evTitle)}</b>.`;
                await claimAndSend(user.id, user.chatId, key, msg);
            }

            // 4. Partages Workspace / Carnet / To-Do / Projets / Comptes / Démarchage
            for (const sh of ventureSharesRes.data || []) {
                if (normalizeEmail(sh.user_email) !== user.email) continue;
                if (!sh.created_at || new Date(sh.created_at).toISOString() < isoMinus30m) continue;
                const title = ventureById.get(String(sh.venture_id))?.title || 'Workspace';
                if (hasMatchingNotif(user.email, [title, 'workspace'])) continue;
                await claimAndSend(user.id, user.chatId, `share:venture:${sh.id}`, `<b>Workspace partagé</b>\nAccès accordé à <b>${escapeHtml(title)}</b>.`);
            }

            for (const sh of journalSharesRes.data || []) {
                if (normalizeEmail(sh.user_email) !== user.email) continue;
                const title = folderNameById.get(String(sh.folder_id)) || 'Carnet';
                if (hasMatchingNotif(user.email, [title, 'carnet', 'journal'])) continue;
                await claimAndSend(user.id, user.chatId, `share:journal:${sh.id}`, `<b>Carnet partagé</b>\nLe carnet <b>${escapeHtml(title)}</b> a été partagé avec vous.`);
            }

            for (const sh of todoSharesRes.data || []) {
                if (normalizeEmail(sh.user_email) !== user.email) continue;
                if (!sh.created_at || new Date(sh.created_at).toISOString() < isoMinus30m) continue;
                const title = listNameById.get(String(sh.list_id)) || 'Liste To-Do';
                if (hasMatchingNotif(user.email, [title, 'to-do', 'todo'])) continue;
                await claimAndSend(user.id, user.chatId, `share:todo:${sh.id}`, `<b>Liste To-Do partagée</b>\nLa liste <b>${escapeHtml(title)}</b> a été partagée avec vous.`);
            }

            for (const sh of projectSharesRes.data || []) {
                if (normalizeEmail(sh.user_email) !== user.email) continue;
                if (!sh.created_at || new Date(sh.created_at).toISOString() < isoMinus30m) continue;
                const title = projectTitleById.get(String(sh.project_id)) || 'Projet';
                if (hasMatchingNotif(user.email, [title, 'projet'])) continue;
                await claimAndSend(user.id, user.chatId, `share:project:${sh.id}`, `<b>Projet partagé</b>\nAccès accordé au projet <b>${escapeHtml(title)}</b>.`);
            }

            for (const sh of accountSharesRes.data || []) {
                if (normalizeEmail(sh.user_email) !== user.email) continue;
                if (!sh.created_at || new Date(sh.created_at).toISOString() < isoMinus30m) continue;
                const title = accountNameById.get(String(sh.account_id)) || 'Compte bancaire';
                if (hasMatchingNotif(user.email, [title, 'compte', 'budget'])) continue;
                await claimAndSend(user.id, user.chatId, `share:account:${sh.id}`, `<b>Compte Budget partagé</b>\nAccès accordé au compte <b>${escapeHtml(title)}</b>.`);
            }

            for (const sh of prospectionSharesRes.data || []) {
                if (normalizeEmail(sh.user_email) !== user.email) continue;
                const title = prospectionTitleById.get(String(sh.board_id)) || 'Campagne';
                if (hasMatchingNotif(user.email, [title, 'demarchage', 'prospection'])) continue;
                await claimAndSend(user.id, user.chatId, `share:prospection:${sh.id}`, `<b>Campagne Démarchage partagée</b>\nAccès accordé à <b>${escapeHtml(title)}</b>.`);
            }
        }

        // D. NOUVEAUX MESSAGES (DM + Discussions de groupe + Chats Workspace)
        if (user.notifyMessages && user.email) {
            for (const dm of dmRes.data || []) {
                if (normalizeEmail(dm.receiver_email) !== user.email) continue;
                if (normalizeEmail(dm.sender_email) === user.email) continue;
                const key = `dm:${dm.id}`;
                const msg =
                    `<b>Message direct de ${escapeHtml(dm.sender_email)}</b>\n` +
                    `${escapeHtml(String(dm.content || '').slice(0, 350))}`;
                await claimAndSend(user.id, user.chatId, key, msg);
            }

            const myAcceptedRooms = new Map<string, { name: string; lastReadMs: number }>();
            for (const cp of chatPartsRes.data || []) {
                if (String(cp.status || '').toLowerCase() !== 'accepted') continue;
                const emailMatch = normalizeEmail(cp.user_email) === user.email;
                const idMatch = cp.user_id && String(cp.user_id) === user.id;
                if (!emailMatch && !idMatch) continue;
                if (!cp.room_id) continue;
                const lastReadMs = cp.last_read_at ? new Date(cp.last_read_at).getTime() : 0;
                const roomName = chatRoomById.get(String(cp.room_id))?.name || 'Discussion';
                myAcceptedRooms.set(String(cp.room_id), {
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
                    `<b>Nouveau message — ${escapeHtml(roomMeta.name)}</b>\n` +
                    `De : ${escapeHtml(senderEmail)}\n` +
                    `${escapeHtml(String(cm.content || '').slice(0, 350))}`;
                await claimAndSend(user.id, user.chatId, key, msg);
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
                    `<b>Chat Workspace — ${escapeHtml(vTitle)}</b>\n` +
                    `De : ${escapeHtml(vc.user_email || 'Collaborateur')}\n` +
                    `${escapeHtml(String(vc.message || '').slice(0, 350))}`;
                await claimAndSend(user.id, user.chatId, key, msg);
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
                    await claimAndSend(user.id, user.chatId, key, htmlMsg);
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
                        await claimAndSend(user.id, user.chatId, key, built.message);
                    }
                }
            }
        }

        // G. ALERTES BUDGET (seuil de sécurité + opérations dues) & ÉCHÉANCES PROJETS / ÉTAPES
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
                        `<b>Alerte Seuil de Sécurité — ${escapeHtml(sb.accountName)}</b>\n` +
                        `Solde actuel : <b>${escapeHtml(formatEuroSigned(sb.balance))}</b>\n` +
                        `Sous votre seuil de <b>${escapeHtml(formatEuroSigned(sb.safetyAmount))}</b> (${escapeHtml(formatEuroSigned(sb.deficit))})`;
                    await claimAndSend(user.id, user.chatId, sb.dispatchKey, msg);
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
                if (inSameMorningWin) {
                    for (const op of bpEval.budgetDueToday) {
                        const signAmt = op.type === 'income' ? op.amount : (op.type === 'expense' ? -op.amount : op.amount);
                        const prefix = op.kind === 'recurring' ? 'rec-due' : 'sched-due';
                        const key = `${prefix}:${op.id}:${op.dateISO}:j0`;
                        const kindLabel = op.kind === 'recurring' ? 'Échéance récurrente aujourd’hui' : 'Opération planifiée aujourd’hui';
                        const msg =
                            `<b>${kindLabel}</b>\n` +
                            `<b>${escapeHtml(op.description)}</b>\n` +
                            `Montant : <b>${escapeHtml(formatEuroSigned(signAmt))}</b> · Compte : ${escapeHtml(op.accountName)}`;
                        await claimAndSend(user.id, user.chatId, key, msg);
                    }
                }
                if (inDayBeforeWin) {
                    for (const op of bpEval.budgetDueTomorrow) {
                        const signAmt = op.type === 'income' ? op.amount : (op.type === 'expense' ? -op.amount : op.amount);
                        const prefix = op.kind === 'recurring' ? 'rec-due' : 'sched-due';
                        const key = `${prefix}:${op.id}:${op.dateISO}:j1`;
                        const kindLabel = op.kind === 'recurring' ? 'Échéance récurrente demain' : 'Opération planifiée demain';
                        const msg =
                            `<b>${kindLabel} (${escapeHtml(op.dateISO)})</b>\n` +
                            `<b>${escapeHtml(op.description)}</b>\n` +
                            `Montant : <b>${escapeHtml(formatEuroSigned(signAmt))}</b> · Compte : ${escapeHtml(op.accountName)}`;
                        await claimAndSend(user.id, user.chatId, key, msg);
                    }
                }
            }

            if (user.notifyProjects) {
                if (inSameMorningWin) {
                    for (const item of bpEval.projectDueToday) {
                        if (item.kind === 'project') {
                            const key = `project-due:${item.projectId}:${item.dateISO}:j0`;
                            const msg =
                                `<b>Échéance Projet aujourd’hui</b>\n` +
                                `<b>${escapeHtml(item.title)}</b>\n` +
                                `Progression : <b>${item.progress}%</b>`;
                            await claimAndSend(user.id, user.chatId, key, msg);
                        } else if (item.kind === 'steps') {
                            const key = `project-steps:${item.projectId}:${item.dateISO}:j0`;
                            const stepsList = (item.stepNames || []).slice(0, 6).map((s) => `• ${escapeHtml(s)}`).join('\n');
                            const extra = (item.stepNames || []).length > 6 ? `\n• <i>+ ${(item.stepNames || []).length - 6} autre(s)</i>` : '';
                            const msg =
                                `<b>Étapes de projet aujourd’hui — ${escapeHtml(item.title)}</b>\n` +
                                `${stepsList}${extra}`;
                            await claimAndSend(user.id, user.chatId, key, msg);
                        }
                    }
                }
                if (inDayBeforeWin) {
                    for (const item of bpEval.projectDueTomorrow) {
                        if (item.kind === 'project') {
                            const key = `project-due:${item.projectId}:${item.dateISO}:j1`;
                            const msg =
                                `<b>Échéance Projet demain (${escapeHtml(item.dateISO)})</b>\n` +
                                `<b>${escapeHtml(item.title)}</b>\n` +
                                `Progression : <b>${item.progress}%</b>`;
                            await claimAndSend(user.id, user.chatId, key, msg);
                        } else if (item.kind === 'steps') {
                            const key = `project-steps:${item.projectId}:${item.dateISO}:j1`;
                            const stepsList = (item.stepNames || []).slice(0, 6).map((s) => `• ${escapeHtml(s)}`).join('\n');
                            const extra = (item.stepNames || []).length > 6 ? `\n• <i>+ ${(item.stepNames || []).length - 6} autre(s)</i>` : '';
                            const msg =
                                `<b>Étapes de projet demain (${escapeHtml(item.dateISO)}) — ${escapeHtml(item.title)}</b>\n` +
                                `${stepsList}${extra}`;
                            await claimAndSend(user.id, user.chatId, key, msg);
                        }
                    }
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
