// Générateur de Briefing Matinal Telegram (agrégation stricte par accès utilisateur).
// Réutilise exactement la logique Finance, Agenda, To-Do, Projets et Habitudes.

import { calculateAccountBalance, isTransferTx, resolveCategoryLabel, toISODate } from './budgetEngine.js';
import { addDaysISO, calculateHabitStreak, evaluateHabitWeek } from './habitEngine.js';
import {
    extractObjectiveItems,
    flattenProjectSteps,
    getDeadlineMeta,
    hasProjectAccess,
    isProjectFinished,
    normalizeEmail,
} from './projectHelpers.js';
import { filterAccessibleTodos, isTodoCompleted } from './todoAccess.js';
import {
    normalizeBudgetAlertOptions,
    normalizeHabitEveningReminder,
    normalizeMorningBriefing,
    normalizeWeeklyReview,
} from './telegramConfig.js';

const escapeHtml = (value) =>
    String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

const formatEuroSigned = (amount) => {
    const n = Math.round((Number(amount) || 0) * 100) / 100;
    const sign = n > 0 ? '+' : n < 0 ? '-' : '';
    const formatted = Math.abs(n).toLocaleString('fr-FR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
    return `${sign}${formatted} €`;
};

const getLocalParts = (dateInput, timeZone = 'Europe/Paris') => {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(d);
    const map = {};
    for (const p of parts) {
        if (p.type !== 'literal') map[p.type] = p.value;
    }
    return {
        dateISO: `${map.year}-${map.month}-${map.day}`,
        timeStr: `${String(Number(map.hour ?? 0)).padStart(2, '0')}:${String(Number(map.minute ?? 0)).padStart(2, '0')}`,
    };
};

const formatFrDayHeader = (dateISO) => {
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

const toShortDateFr = (dateISO) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateISO || ''));
    if (!match) return String(dateISO || '');
    return `${match[3]}/${match[2]}`;
};

const hasInvitedEmail = (invitedStr, targetEmail) => {
    if (!invitedStr || !targetEmail) return false;
    return String(invitedStr)
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .includes(targetEmail);
};

const tgCard = (title, lines, expandable = false) => {
    const body = (lines || []).filter(Boolean).join('\n');
    const inner = title ? `<b>${escapeHtml(title)}</b>${body ? `\n${body}` : ''}` : body;
    return expandable ? `<blockquote expandable>${inner}</blockquote>` : `<blockquote>${inner}</blockquote>`;
};

const joinTelegramBlocks = (blocks, maxLen = 3950, truncationNote = '<i>… (tronqué pour limite Telegram)</i>') => {
    let out = '';
    for (let i = 0; i < blocks.length; i++) {
        const block = blocks[i];
        if (!block) continue;
        const sep = out ? '\n' : '';
        const cand = `${out}${sep}${block}`;
        if (cand.length > maxLen) {
            if (!out) return `${block.slice(0, Math.max(0, maxLen - 60))}\n${truncationNote}`;
            return `${out}\n${truncationNote}`;
        }
        out = cand;
    }
    return out;
};

const resolveTxDateISO = (rawDate, timeZone) => {
    if (!rawDate) return '';
    const str = String(rawDate).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    if (str.includes('T') && (str.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(str))) {
        const dt = new Date(str);
        if (!Number.isNaN(dt.getTime())) return getLocalParts(dt, timeZone).dateISO;
    }
    return toISODate(str);
};

/**
 * Construit le récapitulatif HTML complet du Briefing Matinal Telegram pour un utilisateur.
 */
export function buildMorningBriefingMessage({
    userId,
    userEmail,
    timezone = 'Europe/Paris',
    now = new Date(),
    briefingConfig,
    globalHabitStartDate = '',
    categoryBudgets = {},
    hiddenAccounts = [],
    calendarEvents = [],
    eventParticipants = [],
    accounts = [],
    accountShares = [],
    transactions = [],
    safetyBases = [],
    scheduled = [],
    recurring = [],
    todos = [],
    todoLists = [],
    todoListShares = [],
    projects = [],
    projectShares = [],
    habits = [],
    habitLogs = [],
}) {
    const cfg = normalizeMorningBriefing(briefingConfig);
    const cleanEmail = normalizeEmail(userEmail);
    const todayISO = getLocalParts(now, timezone).dateISO;
    const yesterdayISO = addDaysISO(todayISO, -1);

    const blocks = [`<b>BRIEFING · ${escapeHtml(formatFrDayHeader(todayISO))}</b>`];
    const stats = {
        eventsCount: 0,
        accountsCount: 0,
        totalBalance: 0,
        todosTodayCount: 0,
        todosOverdueCount: 0,
        projectAlertsCount: 0,
        habitsYesterdayDone: 0,
        habitsYesterdayTotal: 0,
        habitsMissed: 0,
        habitsDeferred: 0,
        habitsTodayDue: 0,
    };

    // 1. AGENDA DU JOUR
    if (cfg.sections.events) {
        const partsByEv = new Map();
        for (const ep of eventParticipants || []) {
            const k = String(ep.event_id);
            const arr = partsByEv.get(k) || [];
            arr.push({ email: normalizeEmail(ep.user_email), status: String(ep.status || 'pending').toLowerCase() });
            partsByEv.set(k, arr);
        }

        const todayEvents = [];
        for (const ev of calendarEvents || []) {
            const isOwner = String(ev.user_id) === String(userId);
            const parts = partsByEv.get(String(ev.id)) || [];
            const myPart = cleanEmail ? parts.find((p) => p.email === cleanEmail) : undefined;
            const legacyInvited = Boolean(cleanEmail && hasInvitedEmail(ev.invited_email, cleanEmail));
            if (!isOwner && !myPart && !legacyInvited) continue;
            if (isOwner && String(ev.status || '').toLowerCase() === 'declined') continue;
            if (!isOwner && myPart?.status === 'declined') continue;

            const startDt = ev.start_time ? new Date(String(ev.start_time)) : null;
            if (!startDt || Number.isNaN(startDt.getTime())) continue;
            const startLoc = getLocalParts(startDt, timezone);
            const endDt = ev.end_time ? new Date(String(ev.end_time)) : null;
            const endLoc = endDt && !Number.isNaN(endDt.getTime()) ? getLocalParts(endDt, timezone) : null;

            const coversToday = startLoc.dateISO === todayISO || (
                ev.is_all_day && endLoc && startLoc.dateISO <= todayISO && endLoc.dateISO >= todayISO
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

        stats.eventsCount = todayEvents.length;
        const eLines = [];
        if (todayEvents.length === 0) {
            eLines.push('— Libre aujourd’hui');
        } else {
            for (const item of todayEvents.slice(0, 8)) {
                eLines.push(`▸ <b>${escapeHtml(item.isAllDay ? 'Journée' : item.timeLabel.replace(' – ', '–'))}</b> · ${escapeHtml(item.ev.title || 'Événement')}`);
            }
            if (todayEvents.length > 8) eLines.push(`<i>+ ${todayEvents.length - 8} autre(s)</i>`);
        }
        blocks.push(tgCard(`AGENDA DU JOUR (${todayEvents.length})`, eLines));
    }

    // 2. BUDGET ACTUEL DE TOUS LES COMPTES
    if (cfg.sections.budget) {
        const sharedAccIds = new Set(
            (accountShares || [])
                .filter((s) => cleanEmail && normalizeEmail(s.user_email) === cleanEmail)
                .map((s) => String(s.account_id))
        );
        const accessibleAccounts = (accounts || []).filter(
            (a) => a && a.id !== undefined && (!a.user_id || String(a.user_id) === String(userId) || sharedAccIds.has(String(a.id)))
        );
        const validAccIds = new Set(accessibleAccounts.map((a) => String(a.id)));

        const normalizedTx = (transactions || [])
            .filter((t) => validAccIds.has(String(t.accountId || t.account_id)))
            .map((t) => ({
                ...t,
                accountId: t.accountId || t.account_id,
                date: resolveTxDateISO(t.date, timezone),
            }));

        const safetyByAcc = new Map();
        for (const sb of safetyBases || []) {
            if (!sb || (sb.user_id && String(sb.user_id) !== String(userId))) continue;
            safetyByAcc.set(String(sb.account_id), Number(sb.amount) || 0);
        }

        const bLines = [];
        let totalBal = 0;
        stats.accountsCount = accessibleAccounts.length;

        if (accessibleAccounts.length === 0) {
            bLines.push('— Aucun compte configuré');
        } else {
            const accRows = [];
            for (const acc of accessibleAccounts.slice(0, 10)) {
                const bal = calculateAccountBalance(normalizedTx, acc.id, todayISO);
                totalBal = Math.round((totalBal + bal) * 100) / 100;
                const safety = safetyByAcc.get(String(acc.id)) || 0;
                const lowWarn = safety > 0 && bal < safety ? ' <i>(sous seuil)</i>' : '';
                accRows.push(`▪ ${escapeHtml(acc.name || 'Compte')} · <b>${escapeHtml(formatEuroSigned(bal))}</b>${lowWarn}`);
            }
            if (accessibleAccounts.length > 10) {
                for (const acc of accessibleAccounts.slice(10)) {
                    totalBal = Math.round((totalBal + calculateAccountBalance(normalizedTx, acc.id, todayISO)) * 100) / 100;
                }
                accRows.push(`<i>+ ${accessibleAccounts.length - 10} autre(s) compte(s)</i>`);
            }
            bLines.push(`Total · <b>${escapeHtml(formatEuroSigned(totalBal))}</b>`, ...accRows);
        }
        stats.totalBalance = totalBal;

        const dueSched = (scheduled || []).filter(
            (s) => validAccIds.has(String(s.accountId || s.account_id)) &&
                String(s.status || '').toLowerCase() !== 'completed' &&
                resolveTxDateISO(s.date, timezone) <= todayISO
        );
        const dueRec = (recurring || []).filter(
            (r) => validAccIds.has(String(r.accountId || r.account_id)) &&
                r.next_due_date &&
                resolveTxDateISO(r.next_due_date, timezone) <= todayISO &&
                (!r.end_date || resolveTxDateISO(r.end_date, timezone) >= todayISO)
        );
        const pendingOpsCount = dueSched.length + dueRec.length;
        if (pendingOpsCount > 0) {
            bLines.push(`▸ <i>${pendingOpsCount} opération(s) à valider aujourd’hui</i>`);
        }

        const catEval = evaluateCategoryBudgetCeilings({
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

    // 3. TOTAL TÂCHES À FAIRE AUJOURD'HUI & RETARDS
    const accessibleTodos = filterAccessibleTodos({
        todos,
        todoLists,
        todoListShares,
        currentUserId: userId,
        currentEmail: cleanEmail,
    }).filter((t) => !isTodoCompleted(t));

    const overdueTodos = [];
    const todayTodos = [];

    for (const t of accessibleTodos) {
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
                    const loc = getLocalParts(dt, timezone);
                    schedStr = loc.dateISO;
                    schedTime = loc.timeStr;
                }
            } else if (/^\d{4}-\d{2}-\d{2}/.test(rawS)) {
                schedStr = rawS.slice(0, 10);
            }
        }

        const effectiveDates = [dueStr, schedStr].filter(Boolean);
        if (effectiveDates.length === 0) continue;

        const isDueToday = dueStr === todayISO || schedStr === todayISO;
        const overdueDates = effectiveDates.filter((d) => d < todayISO).sort();
        const isOverdue = !isDueToday && overdueDates.length > 0;

        if (isDueToday) {
            todayTodos.push({ todo: t, schedTime, isScheduled: schedStr === todayISO });
        } else if (isOverdue) {
            overdueTodos.push({ todo: t, dateRef: overdueDates[0] });
        }
    }

    stats.todosTodayCount = todayTodos.length;
    stats.todosOverdueCount = overdueTodos.length;

    if (cfg.sections.todos) {
        const totalAction = todayTodos.length + overdueTodos.length;
        const tLines = [];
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
            if (totalAction > shown) {
                tLines.push(`<i>+ ${totalAction - shown} autre(s) (${accessibleTodos.length} actives)</i>`);
            }
        }
        blocks.push(tgCard(`TO-DO DU JOUR (${todayTodos.length} · ${overdueTodos.length} retard)`, tLines, totalAction > 5));
    }

    // 4. ÉCHÉANCES PROJETS & ÉTAPES
    if (cfg.sections.projects) {
        const soonLimitISO = addDaysISO(todayISO, 3);
        const projectAlerts = [];

        for (const p of projects || []) {
            if (!hasProjectAccess({ project: p, currentUserId: userId, currentEmail: cleanEmail, projectShares })) continue;
            if (isProjectFinished(p)) continue;

            if (p.deadline && /^\d{4}-\d{2}-\d{2}/.test(String(p.deadline).trim())) {
                const dISO = String(p.deadline).trim().slice(0, 10);
                if (dISO <= soonLimitISO) {
                    const meta = getDeadlineMeta(dISO, p.status, todayISO);
                    projectAlerts.push({
                        sortDate: dISO,
                        label: dISO < todayISO ? meta.label : (dISO === todayISO ? 'Auj.' : toShortDateFr(dISO)),
                        title: p.title || 'Projet',
                        progress: Number(p.progress) || 0,
                        isStep: false,
                    });
                }
            }

            const steps = flattenProjectSteps(extractObjectiveItems(p.objectives || []));
            for (const s of steps) {
                if (s.completed || !s.dueDate || !/^\d{4}-\d{2}-\d{2}/.test(String(s.dueDate).trim())) continue;
                const dISO = String(s.dueDate).trim().slice(0, 10);
                if (dISO <= soonLimitISO) {
                    const meta = getDeadlineMeta(dISO, '', todayISO);
                    projectAlerts.push({
                        sortDate: dISO,
                        label: dISO < todayISO ? meta.label : (dISO === todayISO ? 'Étape auj.' : `Étape ${toShortDateFr(dISO)}`),
                        title: `${p.title || 'Projet'} › ${s.displayText}`,
                        isStep: true,
                    });
                }
            }
        }

        projectAlerts.sort((a, b) => a.sortDate.localeCompare(b.sortDate));
        stats.projectAlertsCount = projectAlerts.length;

        const pLines = [];
        if (projectAlerts.length === 0) {
            pLines.push('— Aucune échéance sous 3 jours');
        } else {
            for (const pa of projectAlerts.slice(0, 7)) {
                const progStr = !pa.isStep ? ` · <b>${pa.progress}%</b>` : '';
                pLines.push(`▸ <b>${escapeHtml(pa.label)}</b> · ${escapeHtml(pa.title)}${progStr}`);
            }
            if (projectAlerts.length > 7) {
                pLines.push(`<i>+ ${projectAlerts.length - 7} autre(s)</i>`);
            }
        }
        blocks.push(tgCard(`PROJETS & ÉTAPES (${projectAlerts.length})`, pLines, projectAlerts.length > 5));
    }

    // 5. BILAN D'HIER (RETARDS, HABITUDES RATÉES & REPORTÉES)
    if (cfg.sections.yesterdayRecap) {
        const userHabits = (habits || []).filter(
            (h) => h && !h.is_archived && (!h.user_id || String(h.user_id) === String(userId))
        );
        const userLogs = (habitLogs || []).filter(
            (l) => l && l.completed !== false && (!l.user_id || String(l.user_id) === String(userId))
        );

        const missedHabits = [];
        const deferredHabits = [];
        let yesterdayDone = 0;
        let yesterdayTotal = 0;
        let todayDueCount = 0;
        let todayCatchupCount = 0;

        for (const h of userHabits) {
            const evalToday = evaluateHabitWeek(h, userLogs, todayISO, todayISO, { globalStartDate: globalHabitStartDate });
            const wdToday = evalToday.weekDays.find((d) => d.dateStr === todayISO);
            if (wdToday && wdToday.isActiveDay && (wdToday.isScheduled || wdToday.isCatchupSlot || wdToday.isDone)) {
                todayDueCount += 1;
                if (wdToday.isCatchupSlot && !wdToday.isScheduled) {
                    todayCatchupCount += 1;
                }
            }

            const sameCycle = yesterdayISO >= (evalToday.cycleStart || '') && yesterdayISO <= (evalToday.cycleEnd || '');
            const evalYest = sameCycle
                ? evalToday
                : evaluateHabitWeek(h, userLogs, yesterdayISO, todayISO, { globalStartDate: globalHabitStartDate });
            const wdYest = evalYest.weekDays.find((d) => d.dateStr === yesterdayISO);

            if (!wdYest || !wdYest.isActiveDay) continue;
            const wasDueYesterday = wdYest.isScheduled || wdYest.isCatchupSlot || wdYest.isDone;
            if (!wasDueYesterday) continue;

            yesterdayTotal += 1;
            if (wdYest.isDone || wdYest.status === 'compensated') {
                yesterdayDone += 1;
            } else if (wdYest.status === 'deferred') {
                const pendingSlots = sameCycle ? evalToday.catchupPendingCount : evalYest.catchupPendingCount;
                if (pendingSlots > 0) {
                    deferredHabits.push({ name: h.name || 'Habitude', cycleDays: evalToday.cycleDays });
                } else {
                    missedHabits.push({ name: h.name || 'Habitude', reason: 'fin de cycle' });
                }
            } else {
                missedHabits.push({ name: h.name || 'Habitude', reason: evalYest.catchup ? 'non rattrapable' : 'fixe' });
            }
        }

        const yesterdayTodosUnfinished = overdueTodos.filter((o) => o.dateRef === yesterdayISO);
        stats.habitsYesterdayDone = yesterdayDone;
        stats.habitsYesterdayTotal = yesterdayTotal;
        stats.habitsMissed = missedHabits.length;
        stats.habitsDeferred = deferredHabits.length;
        stats.habitsTodayDue = todayDueCount;

        const yLines = [`▪ Tâches non bouclées : <b>${yesterdayTodosUnfinished.length}</b> <i>(${overdueTodos.length} en retard)</i>`];

        if (userHabits.length === 0) {
            yLines.push('▪ Habitudes : aucune active');
        } else {
            const yRate = yesterdayTotal > 0 ? Math.round((yesterdayDone / yesterdayTotal) * 100) : 100;
            yLines.push(`▪ Habitudes : <code>${renderGaugeBar(yRate, 6)}</code> <b>${yesterdayDone}/${yesterdayTotal}</b>`);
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

    return { message: joinTelegramBlocks(blocks), stats, todayISO, yesterdayISO };
}

/**
 * Construit le rappel Habitudes de fin de journée avec séries en cours,
 * risque de casse et créneaux de rattrapage actifs.
 */
export function buildHabitEveningReminderMessage({
    userId,
    timezone = 'Europe/Paris',
    now = new Date(),
    eveningConfig,
    globalHabitStartDate = '',
    habits = [],
    habitLogs = [],
}) {
    const cfg = normalizeHabitEveningReminder(eveningConfig);
    const todayISO = getLocalParts(now, timezone).dateISO;
    const todayRef = new Date(`${todayISO}T12:00:00`);

    const userHabits = (habits || []).filter(
        (h) => h && !h.is_archived && (!h.user_id || String(h.user_id) === String(userId))
    );
    const userLogs = (habitLogs || []).filter(
        (l) => l && l.completed !== false && (!l.user_id || String(l.user_id) === String(userId))
    );

    const pendingDue = [];
    const pendingCatchup = [];
    let doneTodayCount = 0;
    let totalDueTodayCount = 0;

    for (const h of userHabits) {
        const ev = evaluateHabitWeek(h, userLogs, todayRef, todayRef, { globalStartDate: globalHabitStartDate });
        const wdToday = ev.weekDays.find((d) => d.dateStr === todayISO);
        if (!wdToday || !wdToday.isActiveDay) continue;

        const isDue = wdToday.status === 'due';
        const isCatchup = wdToday.status === 'catchup';
        const isDone = Boolean(wdToday.isDone);

        if (isDone) {
            doneTodayCount += 1;
            if (wdToday.isScheduled || wdToday.isCatchupSlot) totalDueTodayCount += 1;
            continue;
        }

        if (!isDue && !isCatchup) continue;
        totalDueTodayCount += 1;

        const streak = calculateHabitStreak(h, userLogs, todayRef, { globalStartDate: globalHabitStartDate });
        const isLastCycleDay = todayISO === ev.cycleEnd;
        const hasRemainingCatchupSlotsLater = ev.catchup && ev.weekDays.some(
            (d) => d.dateStr > todayISO && !d.isScheduled && !d.isDone
        );
        const breaksTonight = streak > 0 && (!ev.catchup || isLastCycleDay || !hasRemainingCatchupSlotsLater);

        if (isDue) {
            pendingDue.push({
                name: String(h.name || 'Habitude'),
                streak,
                catchup: ev.catchup,
                cycleDays: ev.cycleDays,
                breaksTonight,
            });
        } else if (isCatchup) {
            pendingCatchup.push({
                name: String(h.name || 'Habitude'),
                streak,
                cycleDays: ev.cycleDays,
                isLastCycleDay,
            });
        }
    }

    const activeCatchups = cfg.includeCatchup ? pendingCatchup : [];
    const totalPending = pendingDue.length + activeCatchups.length;
    const shouldSend = totalPending > 0 || !cfg.onlyIfPending;

    const headerDate = formatFrDayHeader(todayISO);
    const stats = {
        totalActiveHabits: userHabits.length,
        doneTodayCount,
        totalDueTodayCount,
        pendingDueCount: pendingDue.length,
        pendingCatchupCount: activeCatchups.length,
        totalPending,
    };

    if (userHabits.length === 0) {
        return {
            shouldSend: !cfg.onlyIfPending,
            message: joinTelegramBlocks([`<b>HABITUDES · ${escapeHtml(headerDate)}</b>`, tgCard('', ['Aucune habitude active configurée.'])]),
            stats,
            todayISO,
        };
    }

    const donePct = totalDueTodayCount > 0 ? Math.round((doneTodayCount / totalDueTodayCount) * 100) : 100;
    const progressLine = `<code>${renderGaugeBar(donePct)}</code> <b>${doneTodayCount}/${totalDueTodayCount}</b> · <i>${totalPending > 0 ? `Reste ${totalPending}` : 'Tout validé'}</i>`;

    if (totalPending === 0) {
        return {
            shouldSend,
            message: joinTelegramBlocks([
                `<b>BILAN HABITUDES · ${escapeHtml(headerDate)}</b>\n${progressLine}`,
                tgCard('', ['✓ Toutes tes habitudes du jour sont validées. Aucune série en danger ce soir.']),
            ]),
            stats,
            todayISO,
        };
    }

    const blocks = [
        `<b>RAPPEL HABITUDES · ${escapeHtml(headerDate)}</b> · <i>${escapeHtml(cfg.time)}</i>\n${progressLine}`,
    ];

    if (pendingDue.length > 0) {
        const dLines = [];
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
        const cLines = [];
        for (const item of activeCatchups.slice(0, 6)) {
            const streakPart = cfg.includeStreakRisk && item.streak > 0 ? ` · série <b>${item.streak}</b>` : '';
            const urgencyPart = item.isLastCycleDay ? ' · <b>dernier jour</b>' : ` · cycle ${item.cycleDays} j`;
            cLines.push(`▸ <b>${escapeHtml(item.name)}</b><i>${urgencyPart}</i>${streakPart}`);
        }
        if (activeCatchups.length > 6) cLines.push(`<i>+ ${activeCatchups.length - 6} autre(s)</i>`);
        blocks.push(tgCard(`RATTRAPAGE DISPONIBLE (${activeCatchups.length})`, cLines));
    }

    return { shouldSend, message: joinTelegramBlocks(blocks), stats, todayISO };
}

export function evaluateCategoryBudgetCeilings({
    userId,
    userEmail = '',
    timezone = 'Europe/Paris',
    now = new Date(),
    categoryBudgets = {},
    hiddenAccounts = [],
    accounts = [],
    accountShares = [],
    transactions = [],
}) {
    const todayISO = getLocalParts(now, timezone).dateISO;
    const monthPrefix = todayISO.slice(0, 7);
    const [yNum, mNum, dNum] = todayISO.split('-').map(Number);
    const daysInMonth = yNum && mNum ? new Date(Date.UTC(yNum, mNum, 0)).getUTCDate() : 30;
    const monthElapsedPct = Math.round((Math.max(1, dNum || 1) / Math.max(1, daysInMonth)) * 100);

    const budgetsObj = categoryBudgets && typeof categoryBudgets === 'object' ? categoryBudgets : {};
    const entries = Object.entries(budgetsObj).filter(([, v]) => Number(v) > 0);
    if (entries.length === 0) {
        return { monthPrefix, monthElapsedPct, items: [], warnings: [], exceeded: [], fastPace: [] };
    }

    const cleanEmail = normalizeEmail(userEmail);
    const sharedAccIds = new Set(
        (accountShares || [])
            .filter((s) => cleanEmail && normalizeEmail(s.user_email) === cleanEmail)
            .map((s) => String(s.account_id))
    );
    const hiddenSet = new Set((hiddenAccounts || []).map(String));
    const accessibleAccounts = (accounts || []).filter(
        (a) => a && a.id !== undefined && (!a.user_id || String(a.user_id) === String(userId) || sharedAccIds.has(String(a.id)))
    );
    const visibleAccounts = accessibleAccounts.filter((a) => !hiddenSet.has(String(a.id)));
    const validIds = new Set((visibleAccounts.length > 0 ? visibleAccounts : accessibleAccounts).map((a) => String(a.id)));

    const spentByCat = new Map();
    const normStr = (v) => String(v || '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[’']/g, "'")
        .replace(/\s+/g, ' ');

    const EXTRA_ALIASES = {
        alimentation: 'Courses & Supermarché',
        'alimentation & courses': 'Courses & Supermarché',
        courses: 'Courses & Supermarché',
        'logement & charges': 'Loyer & Charges',
        abonnements: 'Logiciels, Cloud & Outils pro',
        'abonnements & logiciels': 'Logiciels, Cloud & Outils pro',
        transport: 'Carburant & Énergie',
        'transports & essence': 'Carburant & Énergie',
        'sante & mutuelle': 'Médecin généraliste & Spécialiste',
        'loisirs & restaurants': 'Restaurants & Gastronomie',
        'materiel pro': 'High-Tech, Informatique & Téléphonie',
        'urssaf & impots': 'Impôt sur le revenu',
        'urssaf / impots': 'Impôt sur le revenu',
        'frais bancaires': 'Frais bancaires, Cartes & Cotisations',
        'autre depense': 'Autre dépense',
        'non categorise': 'Autre dépense',
    };
    const rawBudgetKeys = new Set(entries.map(([rawCat]) => normStr(rawCat)));
    const resolveCat = (raw) => {
        const direct = resolveCategoryLabel(raw, 'expense');
        const n = normStr(direct);
        if (rawBudgetKeys.has(n)) return direct;
        return EXTRA_ALIASES[n] || direct;
    };

    for (const t of transactions || []) {
        if (!t || String(t.type || '').trim().toLowerCase() !== 'expense') continue;
        const aid = String(t.accountId ?? t.account_id ?? '').trim();
        if (validIds.size > 0 && !validIds.has(aid)) continue;
        const txDate = resolveTxDateISO(t.date, timezone);
        if (!txDate || !txDate.startsWith(monthPrefix)) continue;
        const cat = resolveCat(t.category);
        const amt = parseFloat(String(t.amount ?? 0).replace(',', '.')) || 0;
        if (amt <= 0) continue;
        spentByCat.set(normStr(cat), (spentByCat.get(normStr(cat)) || 0) + amt);
    }

    const items = entries.map(([rawCat, rawCeiling]) => {
        const category = resolveCat(rawCat);
        const ceiling = Math.round((Number(rawCeiling) || 0) * 100) / 100;
        const spent = Math.round((spentByCat.get(normStr(category)) || 0) * 100) / 100;
        const remaining = Math.round((ceiling - spent) * 100) / 100;
        const pct = ceiling > 0 ? Math.round(((spent / ceiling) * 100) * 10) / 10 : 0;

        let status = 'ok';
        if (pct >= 100 || remaining < 0) status = 'exceeded';
        else if (pct >= 80) status = 'warning';
        else if (pct >= 55 && pct >= monthElapsedPct + 25) status = 'fast_pace';

        return {
            category,
            normCategory: normStr(category),
            ceiling,
            spent,
            remaining,
            pct,
            status,
            monthPrefix,
            monthElapsedPct,
        };
    });

    const rankMap = { exceeded: 0, warning: 1, fast_pace: 2, ok: 3 };
    items.sort((a, b) => {
        const rDiff = rankMap[a.status] - rankMap[b.status];
        if (rDiff !== 0) return rDiff;
        return b.pct - a.pct;
    });

    return {
        monthPrefix,
        monthElapsedPct,
        items,
        exceeded: items.filter((i) => i.status === 'exceeded'),
        warnings: items.filter((i) => i.status === 'warning'),
        fastPace: items.filter((i) => i.status === 'fast_pace'),
    };
}

const renderGaugeBar = (pct, width = 10) => {
    const filled = Math.min(width, Math.max(0, Math.round(((Number(pct) || 0) / 100) * width)));
    return `${'▰'.repeat(filled)}${'▱'.repeat(width - filled)}`;
};

export function buildCategoryCeilingsReportHtml(evalResult, todayISO = '') {
    const { monthPrefix, monthElapsedPct, items } = evalResult;
    const dateTag = todayISO ? ` · ${escapeHtml(toShortDateFr(todayISO))}` : '';
    const header = `<b>PLAFONDS · ${escapeHtml(monthPrefix)}</b> · <i>Mois à ${monthElapsedPct}%${dateTag}</i>`;

    if (!items || items.length === 0) {
        return joinTelegramBlocks([
            header,
            tgCard('AUCUN PLAFOND CONFIGURÉ', ['Fixe tes limites mensuelles dans <i>Budget &amp; Finance → Paramètres</i>.']),
        ]);
    }

    const formatCeilingEntry = (c) => {
        const statusTag = c.status === 'exceeded'
            ? ' · <b>DÉPASSÉ</b>'
            : (c.status === 'warning'
                ? ' · <b>BIENTÔT ATTEINT</b>'
                : (c.status === 'fast_pace' ? ' · <i>rythme élevé</i>' : ''));
        const remText = c.remaining >= 0
            ? `reste <b>${escapeHtml(formatEuroSigned(c.remaining).replace(/^\+/, ''))}</b>`
            : `<b>+${escapeHtml(formatEuroSigned(Math.abs(c.remaining)).replace(/^\+/, ''))}</b>`;
        return (
            `▸ <b>${escapeHtml(c.category)}</b>${statusTag}\n` +
            `<code>${renderGaugeBar(c.pct)}</code> <b>${Math.round(c.pct)}%</b> · ` +
            `${escapeHtml(formatEuroSigned(c.spent).replace(/^\+/, ''))} / ${escapeHtml(formatEuroSigned(c.ceiling).replace(/^\+/, ''))} (${remText})`
        );
    };

    const sliced = items.slice(0, 12);
    const alertItems = sliced.filter((c) => c.status !== 'ok');
    const okItems = sliced.filter((c) => c.status === 'ok');

    const blocks = [header];
    if (alertItems.length > 0) blocks.push(tgCard(`À SURVEILLER (${alertItems.length})`, alertItems.map(formatCeilingEntry)));
    if (okItems.length > 0) {
        const cardTitle = alertItems.length > 0 ? `SOUS CONTRÔLE (${okItems.length})` : `CATÉGORIES (${okItems.length})`;
        blocks.push(tgCard(cardTitle, okItems.map(formatCeilingEntry), okItems.length > 5 && alertItems.length > 0));
    }
    if (items.length > 12) blocks.push(`<i>+ ${items.length - 12} autre(s) catégorie(s)</i>`);
    return joinTelegramBlocks(blocks);
}

export function buildWeeklyReviewHtml({
    userId,
    userEmail = '',
    timezone = 'Europe/Paris',
    now = new Date(),
    weeklyConfig,
    globalHabitStartDate = '',
    categoryBudgets = {},
    hiddenAccounts = [],
    accounts = [],
    accountShares = [],
    transactions = [],
    habits = [],
    habitLogs = [],
    todos = [],
    todoLists = [],
    todoListShares = [],
    projects = [],
    projectShares = [],
    calendarEvents = [],
    eventParticipants = [],
}) {
    const cfg = {
        ...normalizeWeeklyReview(weeklyConfig),
    };
    const cleanEmail = normalizeEmail(userEmail);
    const todayISO = getLocalParts(now, timezone).dateISO;
    const weekStartISO = addDaysISO(todayISO, -6);
    const nextWeekEndISO = addDaysISO(todayISO, 7);

    const blocks = [
        `<b>BILAN DE LA SEMAINE · ${escapeHtml(toShortDateFr(weekStartISO))} – ${escapeHtml(toShortDateFr(todayISO))}</b>`,
    ];

    if (cfg.sections.budget) {
        const sharedAccIds = new Set(
            (accountShares || [])
                .filter((s) => cleanEmail && normalizeEmail(s.user_email) === cleanEmail)
                .map((s) => String(s.account_id))
        );
        const hiddenSet = new Set((hiddenAccounts || []).map(String));
        const accessibleAccs = (accounts || []).filter(
            (a) => a && a.id !== undefined && (!a.user_id || String(a.user_id) === String(userId) || sharedAccIds.has(String(a.id)))
        );
        const visibleAccs = accessibleAccs.filter((a) => !hiddenSet.has(String(a.id)));
        const validIds = new Set((visibleAccs.length > 0 ? visibleAccs : accessibleAccs).map((a) => String(a.id)));

        let weekIncome = 0;
        let weekExpense = 0;
        const catSpentMap = new Map();
        for (const t of transactions || []) {
            if (!t) continue;
            const aid = String(t.accountId || t.account_id || '');
            if (validIds.size > 0 && !validIds.has(aid)) continue;
            if (isTransferTx(t)) continue;
            const dISO = resolveTxDateISO(t.date, timezone);
            if (!dISO || dISO < weekStartISO || dISO > todayISO) continue;
            const amt = Number(t.amount) || 0;
            if (amt <= 0) continue;
            if (t.type === 'income') weekIncome += amt;
            else if (t.type === 'expense') {
                weekExpense += amt;
                const cat = resolveCategoryLabel(t.category, 'expense');
                catSpentMap.set(cat, (catSpentMap.get(cat) || 0) + amt);
            }
        }
        const net = Math.round((weekIncome - weekExpense) * 100) / 100;
        const topCats = Array.from(catSpentMap.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3);

        const bLines = [];
        bLines.push(`▪ Net 7 j : <b>${escapeHtml(formatEuroSigned(net))}</b>`);
        bLines.push(
            `▪ Entrées <b>${escapeHtml(formatEuroSigned(weekIncome))}</b> · Sorties <b>${escapeHtml(formatEuroSigned(-weekExpense))}</b>`
        );
        if (topCats.length > 0) {
            bLines.push(
                `▪ Top : ${topCats.map(([c, a]) => `${escapeHtml(c)} (<b>${escapeHtml(formatEuroSigned(a).replace(/^\+/, ''))}</b>)`).join(' · ')}`
            );
        }

        const catEval = evaluateCategoryBudgetCeilings({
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
            bLines.push(
                `! Plafonds : ${alertCats.slice(0, 3).map((c) => `<b>${escapeHtml(c.category)}</b> (${Math.round(c.pct)}%)`).join(' · ')}`
            );
        } else if (catEval.items.length > 0) {
            bLines.push(`✓ Plafonds : tous sous contrôle (${catEval.items.length})`);
        }
        blocks.push(tgCard('BUDGET 7 JOURS', bLines));
    }

    if (cfg.sections.habits) {
        const userHabits = (habits || []).filter(
            (h) => h && !h.is_archived && (!h.user_id || String(h.user_id) === String(userId))
        );
        const userLogs = (habitLogs || []).filter((l) => !l.user_id || String(l.user_id) === String(userId));
        let doneSlots = 0;
        let scheduledSlots = 0;
        const streakRanking = [];

        for (const h of userHabits) {
            const ev = evaluateHabitWeek(h, userLogs, now, now, { globalStartDate: globalHabitStartDate });
            for (const wd of ev.weekDays || []) {
                if (!wd.isActiveDay || wd.dateStr < weekStartISO || wd.dateStr > todayISO) continue;
                if (wd.isScheduled || wd.isDone) {
                    if (wd.isDone || wd.status === 'compensated') doneSlots += 1;
                    scheduledSlots += 1;
                }
            }
            const streak = calculateHabitStreak(h, userLogs, now, { globalStartDate: globalHabitStartDate });
            streakRanking.push({ name: String(h.name || 'Habitude'), streak });
        }
        streakRanking.sort((a, b) => b.streak - a.streak);
        const rate = scheduledSlots > 0 ? Math.round((doneSlots / scheduledSlots) * 100) : 0;

        const hLines = [];
        if (userHabits.length === 0) {
            hLines.push('— Aucune habitude active suivie');
        } else {
            hLines.push(`<code>${renderGaugeBar(rate)}</code> <b>${rate}%</b> <i>(${doneSlots}/${scheduledSlots})</i>`);
            const best = streakRanking.filter((s) => s.streak > 0).slice(0, 3);
            if (best.length > 0) {
                hLines.push(`▪ Séries : ${best.map((b) => `<b>${escapeHtml(b.name)}</b> (${b.streak} j)`).join(' · ')}`);
            }
        }
        blocks.push(tgCard('HABITUDES', hLines));
    }

    if (cfg.sections.todos) {
        const accessibleTodos = filterAccessibleTodos({
            todos,
            todoLists,
            todoListShares,
            currentUserId: userId,
            currentEmail: cleanEmail,
        }).filter((t) => !isTodoCompleted(t));

        const overdue = accessibleTodos.filter((t) => t.deadline && /^\d{4}-\d{2}-\d{2}/.test(String(t.deadline)) && String(t.deadline).slice(0, 10) < todayISO);
        const nextWeek = accessibleTodos.filter((t) => t.deadline && /^\d{4}-\d{2}-\d{2}/.test(String(t.deadline)) && String(t.deadline).slice(0, 10) >= todayISO && String(t.deadline).slice(0, 10) <= nextWeekEndISO);
        const highPri = accessibleTodos.filter((t) => t.priority === 'high');

        const tLines = [];
        tLines.push(`▪ Retards : <b>${overdue.length}</b> · À boucler (7 j) : <b>${nextWeek.length}</b>`);
        const topFocus = [...overdue, ...highPri.filter((h) => !overdue.includes(h)), ...nextWeek.filter((n) => !overdue.includes(n) && !highPri.includes(n))].slice(0, 4);
        for (const t of topFocus) {
            const dl = t.deadline ? ` <i>(${toShortDateFr(String(t.deadline).slice(0, 10))})</i>` : '';
            tLines.push(`▸ ${escapeHtml(t.text || 'Tâche')}${dl}`);
        }
        blocks.push(tgCard(`TO-DO (${accessibleTodos.length} actives)`, tLines));
    }

    if (cfg.sections.projects) {
        const activeProjects = (projects || []).filter(
            (p) => hasProjectAccess({ project: p, currentUserId: userId, currentEmail: cleanEmail, projectShares }) && !isProjectFinished(p)
        );
        const upcomingDeadlines = [];
        for (const p of activeProjects) {
            if (p.deadline && /^\d{4}-\d{2}-\d{2}/.test(String(p.deadline)) && String(p.deadline).slice(0, 10) <= nextWeekEndISO) {
                upcomingDeadlines.push(`${p.title || 'Projet'} (${toShortDateFr(String(p.deadline).slice(0, 10))})`);
            }
            for (const s of flattenProjectSteps(extractObjectiveItems(p.objectives || []))) {
                if (!s.completed && s.dueDate && /^\d{4}-\d{2}-\d{2}/.test(String(s.dueDate)) && String(s.dueDate).slice(0, 10) <= nextWeekEndISO) {
                    upcomingDeadlines.push(`${p.title || 'Projet'} › ${s.displayText} (${toShortDateFr(String(s.dueDate).slice(0, 10))})`);
                }
            }
        }
        const pLines = [];
        if (activeProjects.length === 0) {
            pLines.push('— Aucun projet actif');
        } else {
            for (const p of activeProjects.slice(0, 4)) {
                const prog = Number(p.progress) || 0;
                pLines.push(`▸ <b>${escapeHtml(p.title || 'Projet')}</b>\n  <code>${renderGaugeBar(prog, 8)}</code> <b>${prog}%</b>`);
            }
            if (upcomingDeadlines.length > 0) {
                pLines.push(`▪ Échéances 7 j : ${upcomingDeadlines.slice(0, 3).map(escapeHtml).join(' · ')}`);
            }
        }
        blocks.push(tgCard(`PROJETS ACTIFS (${activeProjects.length})`, pLines));
    }

    if (cfg.sections.nextWeek) {
        const partsByEv = new Map();
        for (const ep of eventParticipants || []) {
            const k = String(ep.event_id);
            const arr = partsByEv.get(k) || [];
            arr.push({ email: normalizeEmail(ep.user_email), status: String(ep.status || 'pending').toLowerCase() });
            partsByEv.set(k, arr);
        }
        const nextEvs = [];
        for (const ev of calendarEvents || []) {
            const isOwner = String(ev.user_id) === String(userId);
            const parts = partsByEv.get(String(ev.id)) || [];
            const myPart = cleanEmail ? parts.find((p) => p.email === cleanEmail) : undefined;
            const legacyInv = Boolean(cleanEmail && hasInvitedEmail(ev.invited_email, cleanEmail));
            if (!isOwner && !myPart && !legacyInv) continue;
            if (isOwner && String(ev.status || '').toLowerCase() === 'declined') continue;
            if (!isOwner && myPart?.status === 'declined') continue;
            const sDt = ev.start_time ? new Date(String(ev.start_time)) : null;
            if (!sDt || Number.isNaN(sDt.getTime())) continue;
            const sLoc = getLocalParts(sDt, timezone);
            if (sLoc.dateISO <= todayISO || sLoc.dateISO > nextWeekEndISO) continue;
            nextEvs.push({
                ms: sDt.getTime(),
                dateLabel: toShortDateFr(sLoc.dateISO),
                timeLabel: ev.is_all_day ? 'Journée' : sLoc.timeStr,
                title: String(ev.title || 'Événement'),
            });
        }
        nextEvs.sort((a, b) => a.ms - b.ms);
        const eLines = [];
        if (nextEvs.length === 0) {
            eLines.push('— Aucun événement sur les 7 prochains jours');
        } else {
            for (const ev of nextEvs.slice(0, 6)) {
                eLines.push(`▸ <b>${escapeHtml(ev.dateLabel)} ${escapeHtml(ev.timeLabel)}</b> · ${escapeHtml(ev.title)}`);
            }
        }
        blocks.push(tgCard(`SEMAINE À VENIR (${nextEvs.length} RDV)`, eLines));
    }

    if (blocks.length === 1) {
        blocks.push(tgCard('', ['Aucune section activée dans Paramètres → Bilan Hebdomadaire.']));
    }

    return joinTelegramBlocks(blocks);
}

/**
 * Évalue les alertes Budget (passage sous seuil de sécurité, échéances planifiées/récurrentes, plafonds)
 * et les échéances Projets / Étapes avec isolation stricte des accès collaboratifs.
 */
export function evaluateBudgetAndProjectAlerts({
    userId,
    userEmail,
    timezone = 'Europe/Paris',
    now = new Date(),
    notifyBudget = true,
    budgetAlertOptions,
    notifyProjects = true,
    recurringMeta = {},
    categoryBudgets = {},
    hiddenAccounts = [],
    accounts = [],
    accountShares = [],
    transactions = [],
    safetyBases = [],
    scheduled = [],
    recurring = [],
    projects = [],
    projectShares = [],
}) {
    const cleanEmail = normalizeEmail(userEmail);
    const todayISO = getLocalParts(now, timezone).dateISO;
    const tomorrowISO = addDaysISO(todayISO, 1);
    const bOpts = normalizeBudgetAlertOptions(budgetAlertOptions);

    const safetyBreaches = [];
    const budgetDueToday = [];
    const budgetDueTomorrow = [];
    const projectDueToday = [];
    const projectDueTomorrow = [];
    const projectOverdue = [];
    let categoryCeilings = [];

    // 1. BUDGET
    if (notifyBudget) {
        const sharedAccIds = new Set(
            (accountShares || [])
                .filter((s) => cleanEmail && normalizeEmail(s.user_email) === cleanEmail)
                .map((s) => String(s.account_id))
        );
        const accessibleAccounts = (accounts || []).filter(
            (a) => a && a.id !== undefined && (!a.user_id || String(a.user_id) === String(userId) || sharedAccIds.has(String(a.id)))
        );
        const accById = new Map(accessibleAccounts.map((a) => [String(a.id), a]));

        if (bOpts.safetyThreshold) {
            const safetyByAcc = new Map();
            for (const sb of safetyBases || []) {
                if (!sb || (sb.user_id && String(sb.user_id) !== String(userId))) continue;
                const val = Number(sb.amount) || 0;
                if (val > 0) safetyByAcc.set(String(sb.account_id), val);
            }

            const normalizedTx = (transactions || [])
                .filter((t) => accById.has(String(t.accountId || t.account_id)))
                .map((t) => ({
                    ...t,
                    accountId: t.accountId || t.account_id,
                    dateISO: resolveTxDateISO(t.date, timezone),
                }))
                .filter((t) => t.dateISO && t.dateISO <= todayISO);

            for (const [accId, safetyAmount] of safetyByAcc.entries()) {
                const acc = accById.get(accId);
                if (!acc) continue;

                const accTx = normalizedTx.filter((t) => String(t.accountId) === accId);
                const balance = calculateAccountBalance(
                    accTx.map((t) => ({ ...t, date: t.dateISO })),
                    acc.id,
                    todayISO
                );
                if (balance >= safetyAmount) continue;

                let latestTx = null;
                for (const t of accTx) {
                    if (!latestTx) {
                        latestTx = t;
                    } else if (t.dateISO > latestTx.dateISO || (t.dateISO === latestTx.dateISO && Number(t.id || 0) > Number(latestTx.id || 0))) {
                        latestTx = t;
                    }
                }
                if (latestTx && latestTx.type === 'income') continue;

                const deficit = Math.round((balance - safetyAmount) * 100) / 100;
                safetyBreaches.push({
                    accountId: accId,
                    accountName: String(acc.name || 'Compte'),
                    balance,
                    safetyAmount,
                    deficit,
                    dispatchKey: `budget-safety:${accId}:${safetyAmount}:${latestTx?.id || '0'}`,
                });
            }
        }

        if (bOpts.dueOperations) {
            for (const s of scheduled || []) {
                const accId = String(s.accountId || s.account_id || '');
                if (!accById.has(accId)) continue;
                if (String(s.status || '').toLowerCase() === 'completed') continue;
                const dISO = resolveTxDateISO(s.date, timezone);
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
                const accId = String(r.accountId || r.account_id || '');
                if (!accById.has(accId)) continue;
                if (recurringMeta?.[r.id]?.paused) continue;
                const dISO = resolveTxDateISO(r.next_due_date || r.nextDueDate, timezone);
                if (!dISO) continue;
                const endISO = r.end_date || r.endDate ? resolveTxDateISO(r.end_date || r.endDate, timezone) : '';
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

        if (bOpts.categoryCeilings) {
            const catEval = evaluateCategoryBudgetCeilings({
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

    // 2. PROJETS & ÉTAPES
    if (notifyProjects) {
        for (const p of projects || []) {
            if (!hasProjectAccess({ project: p, currentUserId: userId, currentEmail: cleanEmail, projectShares })) continue;
            if (isProjectFinished(p)) continue;

            const pTitle = String(p.title || 'Projet');
            const progress = Number(p.progress) || 0;

            if (p.deadline && /^\d{4}-\d{2}-\d{2}/.test(String(p.deadline).trim())) {
                const dISO = String(p.deadline).trim().slice(0, 10);
                if (dISO < todayISO) {
                    const meta = getDeadlineMeta(dISO, p.status, todayISO);
                    projectOverdue.push({ kind: 'project', projectId: p.id, title: pTitle, progress, dateISO: dISO, label: meta.label });
                } else if (dISO === todayISO) {
                    projectDueToday.push({ kind: 'project', projectId: p.id, title: pTitle, progress, dateISO: dISO });
                } else if (dISO === tomorrowISO) {
                    projectDueTomorrow.push({ kind: 'project', projectId: p.id, title: pTitle, progress, dateISO: dISO });
                }
            }

            const steps = flattenProjectSteps(extractObjectiveItems(p.objectives || []));
            const stepsToday = [];
            const stepsTomorrow = [];
            for (const s of steps) {
                if (s.completed || !s.dueDate || !/^\d{4}-\d{2}-\d{2}/.test(String(s.dueDate).trim())) continue;
                const dISO = String(s.dueDate).trim().slice(0, 10);
                if (dISO === todayISO) stepsToday.push(s.displayText);
                else if (dISO === tomorrowISO) stepsTomorrow.push(s.displayText);
                else if (dISO < todayISO) {
                    const meta = getDeadlineMeta(dISO, '', todayISO);
                    projectOverdue.push({ kind: 'step', projectId: p.id, title: `${pTitle} › ${s.displayText}`, dateISO: dISO, label: meta.label });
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
}

/**
 * Formate un aperçu en direct des alertes Budget & Projets pour le bouton Test Paramètres.
 */
export function buildBudgetAndProjectsSummaryHtml(evalResult) {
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

    const bLines = [];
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
                `! <b>${badge}</b> · ${escapeHtml(c.category)} : <code>${renderGaugeBar(c.pct, 6)}</code> <b>${Math.round(c.pct)}%</b> (${escapeHtml(formatEuroSigned(c.spent).replace(/^\+/, ''))} / ${escapeHtml(formatEuroSigned(c.ceiling).replace(/^\+/, ''))})`
            );
        }
    } else if (categoryCeilings.length > 0) {
        bLines.push(`✓ Plafonds : ${categoryCeilings.length} suivi(s) sous contrôle`);
    }
    blocks.push(tgCard('BUDGET & SÉCURITÉ', bLines));

    const pLines = [];
    if (projectOverdue.length === 0 && projectDueToday.length === 0 && projectDueTomorrow.length === 0) {
        pLines.push('— Aucune échéance immédiate');
    } else {
        for (const o of projectOverdue.slice(0, 4)) {
            pLines.push(`! <b>${escapeHtml(o.label)}</b> · ${escapeHtml(o.title)}`);
        }
        for (const p of projectDueToday.slice(0, 4)) {
            const desc = p.kind === 'steps' ? `${p.title} (${p.stepNames.length} étape(s) : ${p.stepNames.slice(0, 2).join(', ')})` : `${p.title} (${p.progress}%)`;
            pLines.push(`▸ <b>Auj.</b> · ${escapeHtml(desc)}`);
        }
        for (const p of projectDueTomorrow.slice(0, 4)) {
            const desc = p.kind === 'steps' ? `${p.title} (${p.stepNames.length} étape(s) : ${p.stepNames.slice(0, 2).join(', ')})` : `${p.title} (${p.progress}%)`;
            pLines.push(`▸ <b>Demain</b> · ${escapeHtml(desc)}`);
        }
    }
    blocks.push(tgCard('PROJETS & ÉTAPES', pLines));

    return joinTelegramBlocks(blocks);
}
