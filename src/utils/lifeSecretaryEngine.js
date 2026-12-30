import {
    addDaysISO,
    calculateAccountBalance,
    calculateSafetyBase,
    calculateTotalBalance,
    computePlannerItemsState,
    getSimulatedFutureFlows,
    isTransferTx,
    normalizeBudgetConfig,
    resolveCategoryLabel,
    toISODate,
} from './budgetEngine.js';
import { calculateHabitStreak, computeWeeklySummary, toLocalISO } from './habitEngine.js';
import {
    calculateProjectProgress,
    flattenProjectSteps,
    getNextProjectStep,
    hasProjectAccess,
    isProjectFinished,
    normalizeEmail,
} from './projectHelpers.js';
import { evaluateCategoryBudgetCeilings } from './telegramBriefing.js';
import { isTodoCompleted, parseStrictISODate } from './todoAccess.js';
import {
    computeDayAvailability,
    eventSpansNextDay,
    formatAvailabilitySlotRange,
    formatFreeSlotsSummary,
    normalizeAvailabilitySettings,
} from './availabilityEngine.js';

const formatEuroTxt = (val, isPrivacyMode = false, signed = false) => {
    if (isPrivacyMode) return '•••• €';
    const num = Math.round((Number(val) || 0) * 100) / 100;
    const fmt = new Intl.NumberFormat('fr-FR', {
        style: 'currency',
        currency: 'EUR',
        maximumFractionDigits: Math.abs(num) >= 100 ? 0 : 2,
    }).format(Math.abs(num));
    if (signed) {
        if (num > 0) return `+${fmt}`;
        if (num < 0) return `-${fmt}`;
    }
    return (num < 0 ? '-' : '') + fmt;
};

const formatFrDay = (isoDate) => {
    if (!isoDate) return '';
    const [y, m, d] = isoDate.split('-').map(Number);
    if (!y || !m || !d) return isoDate;
    const dt = new Date(y, m - 1, d);
    return dt
        .toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
        .replace(/\.+$/, '')
        .trim();
};

const diffISODays = (targetISO, baseISO) => {
    if (!targetISO || !baseISO) return null;
    const [ty, tm, td] = targetISO.split('-').map(Number);
    const [by, bm, bd] = baseISO.split('-').map(Number);
    if (!ty || !tm || !td || !by || !bm || !bd) return null;
    const tMs = Date.UTC(ty, tm - 1, td);
    const bMs = Date.UTC(by, bm - 1, bd);
    return Math.round((tMs - bMs) / 86400000);
};

const formatRelativeWhen = (targetISO, todayISO, mode = 'echeance') => {
    const diff = diffISODays(targetISO, todayISO);
    const dayStr = formatFrDay(targetISO);
    if (diff === 0) {
        if (mode === 'echeance') return 'arrive à échéance aujourd’hui';
        if (mode === 'prevu_f') return 'prévue aujourd’hui';
        if (mode === 'prevu_m') return 'prévu aujourd’hui';
        return 'aujourd’hui';
    }
    if (diff === 1) {
        if (mode === 'echeance') return 'arrive à échéance demain';
        if (mode === 'prevu_f') return 'prévue demain';
        if (mode === 'prevu_m') return 'prévu demain';
        return 'demain';
    }
    if (diff === 2) {
        if (mode === 'echeance') return `arrive à échéance après-demain (${dayStr})`;
        if (mode === 'prevu_f') return `prévue après-demain (${dayStr})`;
        if (mode === 'prevu_m') return `prévu après-demain (${dayStr})`;
        return `après-demain (${dayStr})`;
    }
    if (diff !== null && diff > 2 && diff <= 6) {
        if (mode === 'echeance') return `arrive à échéance ${dayStr} (dans ${diff} jours)`;
        if (mode === 'prevu_f') return `prévue ${dayStr} (dans ${diff} jours)`;
        if (mode === 'prevu_m') return `prévu ${dayStr} (dans ${diff} jours)`;
        return `${dayStr} (dans ${diff} jours)`;
    }
    if (diff !== null && diff > 6) {
        if (mode === 'echeance') return `arrive à échéance le ${dayStr}`;
        if (mode === 'prevu_f') return `prévue le ${dayStr}`;
        if (mode === 'prevu_m') return `prévu le ${dayStr}`;
        return `le ${dayStr}`;
    }
    if (diff === -1) {
        if (mode === 'echeance') return 'était attendu hier (1 jour de retard)';
        if (mode === 'prevu_f') return 'prévue hier (1 jour de retard)';
        if (mode === 'prevu_m') return 'prévu hier (1 jour de retard)';
        return 'hier (1 jour de retard)';
    }
    if (diff !== null && diff < -1) {
        const late = Math.abs(diff);
        if (mode === 'echeance') return `a dépassé son échéance de ${late} jours (${dayStr})`;
        if (mode === 'prevu_f') return `en retard de ${late} jours (prévue le ${dayStr})`;
        if (mode === 'prevu_m') return `en retard de ${late} jours (prévu le ${dayStr})`;
        return `en retard de ${late} jours (${dayStr})`;
    }
    return dayStr;
};

const formatNamedList = (items = [], getLabel, maxShow = 4) => {
    const clean = (items || []).map(getLabel).map((s) => String(s || '').trim()).filter(Boolean);
    if (clean.length === 0) return '';
    if (clean.length === 1) return clean[0];
    if (clean.length <= maxShow) {
        return `${clean.slice(0, -1).join(', ')} et ${clean[clean.length - 1]}`;
    }
    const shown = clean.slice(0, maxShow - 1);
    const rest = clean.length - shown.length;
    return `${shown.join(', ')} et ${rest} autre${rest > 1 ? 's' : ''}`;
};

const cleanSentence = (str = '') =>
    String(str || '')
        .replace(/\s+\./g, '.')
        .replace(/\.{2,}$/g, '.')
        .trim();

const formatTimeHM = (isoStr) => {
    const dt = new Date(isoStr);
    if (Number.isNaN(dt.getTime())) return '';
    return dt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h');
};

const formatDurationMin = (mins) => {
    const m = Math.max(0, Math.round(Number(mins) || 0));
    const h = Math.floor(m / 60);
    const rem = m % 60;
    if (h > 0 && rem > 0) return `${h}h${String(rem).padStart(2, '0')}`;
    if (h > 0) return `${h}h`;
    return `${m} min`;
};

const formatSlotEndHM = (dt, dayEndMs = null) =>
    dayEndMs !== null && dt instanceof Date && dt.getTime() === dayEndMs
        ? '24h00'
        : formatTimeHM(dt);

const formatEventWhenProse = (ev) => {
    if (!ev) return '';
    if (ev.is_all_day) return 'journée';
    if (eventSpansNextDay(ev)) return `de ${formatTimeHM(ev.start_time)} à ${formatTimeHM(ev.end_time)}`;
    return `à ${formatTimeHM(ev.start_time)}`;
};

const formatEventWhenShort = (ev, capitalizeAllDay = false) => {
    if (!ev) return '';
    if (ev.is_all_day) return capitalizeAllDay ? 'Journée' : 'journée';
    if (eventSpansNextDay(ev)) return `${formatTimeHM(ev.start_time)} → ${formatTimeHM(ev.end_time)}`;
    return formatTimeHM(ev.start_time);
};

export function getSecretaryPeriodMeta(now = new Date()) {
    const hour = now.getHours();
    const isSunday = now.getDay() === 0;
    const period = hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 18 ? 'afternoon' : 'evening';

    const buttonLabel = 'Bilan';
    let modalTitle = 'Bilan';
    if (isSunday) {
        modalTitle = 'Bilan & semaine';
    } else if (period === 'morning') {
        modalTitle = 'Bilan du matin';
    } else if (period === 'afternoon') {
        modalTitle = 'Bilan de la journée';
    } else {
        modalTitle = 'Bilan du soir';
    }

    return { hour, period, isSunday, buttonLabel, modalTitle };
}

/**
 * Moteur d'analyse avancée du Bilan journalier :
 * croise trésorerie, rythme de dépenses sur 30j, plafonds mensuels, projection fin de mois,
 * planificateur d'envies, factures en retard, tâches + durées, étapes individuelles de projets,
 * créneaux libres d'agenda, habitudes + rattrapages, et comparatif semaine précédente / suivante.
 */
export function generateLifeSecretaryReport({
    now = new Date(),
    data = {},
    user = null,
    isPrivacyMode = false,
}) {
    const settings = data?.settings || {};
    const myId = data?.profile?.id || user?.id || null;
    const myEmail = normalizeEmail(data?.profile?.email || user?.email);
    const rawName = data?.profile?.full_name || data?.profile?.name || data?.customLabels?.userName || (myEmail ? myEmail.split('@')[0] : '');
    const firstName = rawName ? rawName.trim().split(/\s+/)[0] : '';
    const displayFirst = firstName ? firstName.charAt(0).toUpperCase() + firstName.slice(1) : '';

    const meta = getSecretaryPeriodMeta(now);
    const todayISO = toLocalISO(now);
    const tomorrowISO = addDaysISO(todayISO, 1);
    const soonLimitISO = addDaysISO(todayISO, 3);
    const last30StartISO = addDaysISO(todayISO, -29);

    const [yNow, mNow, dNow] = todayISO.split('-').map(Number);
    const daysInMonth = yNow && mNow ? new Date(yNow, mNow, 0).getDate() : 30;
    const daysLeftInMonth = Math.max(1, daysInMonth - (dNow || 1) + 1);
    const monthPrefix = todayISO.slice(0, 7);
    const monthEndISO = toISODate(new Date(yNow, (mNow || 1), 0));

    // Semaines ISO (précédente, actuelle, suivante)
    const dayIdxMon0 = (now.getDay() + 6) % 7;
    const weekStartISO = addDaysISO(todayISO, -dayIdxMon0);
    const weekEndISO = addDaysISO(weekStartISO, 6);
    const prevWeekStartISO = addDaysISO(weekStartISO, -7);
    const prevWeekEndISO = addDaysISO(weekStartISO, -1);
    const nextWeekStartISO = addDaysISO(weekStartISO, 7);
    const nextWeekEndISO = addDaysISO(nextWeekStartISO, 6);

    const budgetConfig = normalizeBudgetConfig({ ...(data?.profile?.settings || {}), ...settings });
    const budget = data?.budget || {};
    const myAccountShares = new Set(
        (data?.account_shares || [])
            .filter((s) => myEmail && normalizeEmail(s?.user_email) === myEmail)
            .map((s) => String(s.account_id))
    );
    const accessibleAccounts = (Array.isArray(budget.accounts) ? budget.accounts : []).filter(
        (a) => a && a.id !== undefined && (!a.user_id || !myId || String(a.user_id) === String(myId) || myAccountShares.has(String(a.id)))
    );
    const hiddenSet = new Set((budgetConfig.hiddenAccounts || []).map(String));
    const visibleAccounts = accessibleAccounts.filter((a) => !hiddenSet.has(String(a.id)));
    const visibleAccSet = new Set(visibleAccounts.map((a) => String(a.id)));
    const transactions = Array.isArray(budget.transactions) ? budget.transactions : [];

    // --- 1. ANALYSE FINANCIÈRE AVANCÉE ---
    const totalBalance = calculateTotalBalance(
        accessibleAccounts,
        transactions,
        budgetConfig.hiddenAccounts,
        'ALL',
        todayISO
    );

    let todaySpent = 0;
    let todayIncome = 0;
    const todaySpentByCat = new Map();
    let monthSpent = 0;
    let monthIncome = 0;
    let last30Spent = 0;
    const activeSpendDays30 = new Set();

    let weekSpent = 0;
    let weekIncome = 0;
    const weekSpentByCat = new Map();
    let prevWeekSpent = 0;
    const prevWeekSpentByCat = new Map();

    transactions.forEach((tx) => {
        if (!tx || tx.archived || isTransferTx(tx)) return;
        const acc = String(tx.accountId || tx.account_id || '');
        if (visibleAccSet.size > 0 && !visibleAccSet.has(acc)) return;
        const txISO = toISODate(tx.date);
        if (!txISO || txISO > todayISO) return;

        const amt = Math.abs(parseFloat(String(tx.amount || 0).replace(',', '.')) || 0);
        if (amt <= 0) return;
        const isExp = tx.type === 'expense';
        const isInc = tx.type === 'income';
        const catLabel = resolveCategoryLabel(tx.category, isInc ? 'income' : 'expense');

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
            prevWeekSpentByCat.set(catLabel, (prevWeekSpentByCat.get(catLabel) || 0) + amt);
        }
    });

    const avgDailyExpense30d = last30Spent / Math.max(1, Math.min(29, activeSpendDays30.size || 29));
    const topTodayCat = [...todaySpentByCat.entries()].sort((a, b) => b[1] - a[1])[0] || null;
    const topWeekCat = [...weekSpentByCat.entries()].sort((a, b) => b[1] - a[1])[0] || null;

    const ceilingEval = evaluateCategoryBudgetCeilings({
        userId: myId,
        userEmail: myEmail,
        now,
        categoryBudgets: budgetConfig.categoryBudgets,
        hiddenAccounts: budgetConfig.hiddenAccounts,
        accounts: accessibleAccounts,
        accountShares: data?.account_shares || [],
        transactions,
    });

    const safetyBases = budgetConfig.safetyBases || settings?.safetyBases || budget.planner?.safetyBases || {};
    const safetyAlerts = [];
    visibleAccounts.forEach((acc) => {
        const minBase = Number(safetyBases[String(acc.id)] ?? acc.safetyBase ?? 0);
        if (minBase > 0) {
            const bal = calculateAccountBalance(transactions, acc.id, todayISO);
            if (bal < minBase) safetyAlerts.push({ name: acc.name, balance: bal, minBase });
        }
    });
    const globalSafety = calculateSafetyBase(safetyBases, accessibleAccounts, budgetConfig.hiddenAccounts, 'ALL');

    const dueTodayFlows = getSimulatedFutureFlows(
        budget.scheduled || [],
        budget.recurring || [],
        budgetConfig.recurringMeta,
        accessibleAccounts,
        budgetConfig.hiddenAccounts,
        todayISO,
        tomorrowISO,
        'ALL'
    );

    const restOfMonthFlows = tomorrowISO <= monthEndISO
        ? getSimulatedFutureFlows(
            budget.scheduled || [],
            budget.recurring || [],
            budgetConfig.recurringMeta,
            accessibleAccounts,
            budgetConfig.hiddenAccounts,
            tomorrowISO,
            monthEndISO,
            'ALL'
        )
        : [];
    const projectedEndOfMonth = totalBalance + restOfMonthFlows.reduce((s, f) => s + f.impact, 0);

    const nextWeekFlows = getSimulatedFutureFlows(
        budget.scheduled || [],
        budget.recurring || [],
        budgetConfig.recurringMeta,
        accessibleAccounts,
        budgetConfig.hiddenAccounts,
        nextWeekStartISO,
        nextWeekEndISO,
        'ALL'
    );
    const nextWeekScheduledExpenses = nextWeekFlows.filter((f) => f.impact < 0).reduce((s, f) => s + Math.abs(f.impact), 0);
    const nextWeekScheduledIncome = nextWeekFlows.filter((f) => f.impact > 0).reduce((s, f) => s + f.impact, 0);

    // Planificateur d'envies (envies finançables dès maintenant)
    const plannerState = computePlannerItemsState({
        accounts: accessibleAccounts,
        transactions,
        scheduled: budget.scheduled || [],
        recurring: budget.recurring || [],
        plannerItems: budget.planner?.items || budget.plannerItems || [],
        safetyBases: budget.planner?.safetyBases || budget.safetyBases || {},
        budgetConfig,
        todayISO,
    });
    const readyPlannerItems = (plannerState.cards || []).filter((c) => c.isComplete && c.item);

    // Factures en attente / en retard (module Clients)
    const openInvoices = (Array.isArray(data?.invoices) ? data.invoices : []).filter(
        (inv) => inv && (!inv.user_id || !myId || String(inv.user_id) === String(myId)) && inv.status !== 'Paid' && inv.status !== 'Draft'
    );
    const overdueInvoices = openInvoices.filter((inv) => {
        const due = parseStrictISODate(inv.dueDate) || parseStrictISODate(inv.due_date);
        return Boolean(due && due < todayISO);
    });
    const pendingInvoicesTotal = openInvoices.reduce((s, inv) => s + (Number(inv.total) || 0), 0);

    // --- 2. TÂCHES, CHARGE TEMPS & ÉTAPES DE PROJETS ---
    const todoShares = new Set(
        (data?.todo_list_shares || [])
            .filter((s) => myEmail && normalizeEmail(s?.user_email) === myEmail)
            .map((s) => String(s.list_id))
    );
    const allowedLists = new Set(['default']);
    (data?.todoLists || []).forEach((l) => {
        if (!l || l.id === 'default') return;
        if (!l.user_id || !myId || String(l.user_id) === String(myId) || todoShares.has(String(l.id))) {
            allowedLists.add(String(l.id));
        }
    });

    const openTodos = (Array.isArray(data?.todos) ? data.todos : []).filter((t) => {
        if (!t || isTodoCompleted(t)) return false;
        const lid = String(t.listId || t.list_id || 'default');
        if (lid === 'default' && t.user_id && myId && String(t.user_id) !== String(myId)) return false;
        return allowedLists.has(lid);
    });

    const overdueTodos = [];
    const todayTodos = [];
    const tomorrowTodos = [];
    const upcomingSoonTodos = [];
    const nextWeekTodos = [];
    const highPriorityBacklog = [];

    openTodos.forEach((t) => {
        const dl = parseStrictISODate(t.deadline) || parseStrictISODate(t.scheduled_date);
        if (dl) {
            if (dl < todayISO) overdueTodos.push(t);
            else if (dl === todayISO) todayTodos.push(t);
            else if (dl === tomorrowISO) tomorrowTodos.push(t);
            else if (dl <= soonLimitISO) upcomingSoonTodos.push({ ...t, deadlineISO: dl });

            if (dl >= nextWeekStartISO && dl <= nextWeekEndISO) {
                nextWeekTodos.push({ ...t, deadlineISO: dl });
            }
        } else if (t.priority === 'high') {
            highPriorityBacklog.push(t);
        }
    });

    const todayEstimatedMins = [...overdueTodos, ...todayTodos]
        .reduce((sum, t) => sum + (Number(t.duration_minutes) > 0 ? Number(t.duration_minutes) : 0), 0);

    // Projets & étapes individuelles (objectives/subObjectives)
    const projectShares = data?.project_shares || [];
    const accessibleProjects = (Array.isArray(data?.projects) ? data.projects : []).filter(
        (p) => p && !isProjectFinished(p) && hasProjectAccess({ project: p, currentUserId: myId, currentEmail: myEmail, projectShares })
    );
    const urgentProjects = [];
    const nextWeekProjects = [];
    const urgentProjectSteps = [];
    const nextWeekProjectSteps = [];

    accessibleProjects.forEach((pr) => {
        const dl = parseStrictISODate(pr.deadline);
        const nextStep = getNextProjectStep(pr);
        const nextStepLabel = nextStep?.displayText || nextStep?.title || nextStep?.text || null;

        if (dl && dl <= soonLimitISO) {
            urgentProjects.push({ id: pr.id, title: pr.title, deadlineISO: dl, stepTitle: nextStepLabel });
        }
        if (dl && dl >= nextWeekStartISO && dl <= nextWeekEndISO) {
            nextWeekProjects.push({ id: pr.id, title: pr.title, deadlineISO: dl, stepTitle: nextStepLabel });
        }

        const steps = flattenProjectSteps(pr.objectives || []);
        steps.forEach((st) => {
            if (!st || st.completed || !st.dueDate) return;
            const sDl = parseStrictISODate(st.dueDate);
            if (!sDl) return;
            if (sDl <= soonLimitISO) {
                urgentProjectSteps.push({ projectId: pr.id, projectTitle: pr.title, stepTitle: st.displayText || st.title, dueISO: sDl });
            }
            if (sDl >= nextWeekStartISO && sDl <= nextWeekEndISO) {
                nextWeekProjectSteps.push({ projectId: pr.id, projectTitle: pr.title, stepTitle: st.displayText || st.title, dueISO: sDl });
            }
        });
    });

    // --- 3. HABITUDES, SÉRIES EN JEU & RÉGULARITÉ HEBDO ---
    const habitGlobalStart = settings?.habitTrackerStartDate || settings?.habit_global_start_date || '';
    const habits = (Array.isArray(data?.habits) ? data.habits : []).filter((h) => h && !h.is_archived);
    const weeklyHabits = computeWeeklySummary(habits, null, now, now, {
        globalStartDate: habitGlobalStart,
    });
    const dueTodayHabits = weeklyHabits.evaluations.filter((ev) => ev.isDueOnTarget);
    const doneTodayHabits = dueTodayHabits.filter((ev) =>
        ev.habit?.history?.some((d) => toLocalISO(d) === todayISO)
    );
    const pendingTodayHabits = dueTodayHabits.filter(
        (ev) => !ev.habit?.history?.some((d) => toLocalISO(d) === todayISO)
    );
    const catchupHabits = pendingTodayHabits.filter((ev) => ev.isCatchupOnTarget);
    const bestStreakHabit = pendingTodayHabits
        .map((ev) => ({
            name: ev.habit.name,
            streak: calculateHabitStreak(ev.habit, null, now, { globalStartDate: habitGlobalStart }),
        }))
        .sort((a, b) => b.streak - a.streak)[0] || null;

    let weekDueSlots = 0;
    let weekDoneSlots = 0;
    const habitWeekStats = new Map();
    for (let dOffset = 0; dOffset <= dayIdxMon0; dOffset++) {
        const dIso = addDaysISO(weekStartISO, dOffset);
        const [yy, mm, dd] = dIso.split('-').map(Number);
        const dayDate = new Date(yy, mm - 1, dd, 12, 0, 0);
        const daySum = computeWeeklySummary(habits, null, dayDate, now, {
            globalStartDate: habitGlobalStart,
        });
        const dueOnD = daySum.evaluations.filter((ev) => ev.isDueOnTarget);
        weekDueSlots += dueOnD.length;
        dueOnD.forEach((ev) => {
            const hName = ev.habit?.name || 'Habitude';
            const rec = habitWeekStats.get(hName) || { due: 0, done: 0 };
            rec.due += 1;
            const completed = Boolean(ev.habit?.history?.some((h) => toLocalISO(h) === dIso));
            if (completed) {
                weekDoneSlots += 1;
                rec.done += 1;
            }
            habitWeekStats.set(hName, rec);
        });
    }
    const weekHabitRate = weekDueSlots > 0 ? Math.round((weekDoneSlots / weekDueSlots) * 100) : null;
    const weakestWeekHabit = [...habitWeekStats.entries()]
        .filter(([, s]) => s.due >= 2 && s.done < s.due)
        .map(([name, s]) => ({ name, pct: Math.round((s.done / s.due) * 100), missed: s.due - s.done }))
        .sort((a, b) => a.pct - b.pct)[0] || null;

    // --- 4. AGENDA & CRÉNEAUX LIBRES ---
    const availabilityConfig = normalizeAvailabilitySettings({ ...(data?.profile?.settings || {}), ...settings });
    const tomorrowDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12, 0, 0);
    const todayAvail = computeDayAvailability({
        dayDate: now,
        minStartDate: now,
        calendarEvents: data?.calendar_events,
        todos: data?.todos,
        todoLists: data?.todoLists,
        todoListShares: data?.todo_list_shares,
        myId,
        myEmail,
        availabilityConfig,
    });
    const tomorrowAvail = computeDayAvailability({
        dayDate: tomorrowDate,
        minStartDate: null,
        calendarEvents: data?.calendar_events,
        todos: data?.todos,
        todoLists: data?.todoLists,
        todoListShares: data?.todo_list_shares,
        myId,
        myEmail,
        availabilityConfig,
    });

    const validEvents = (Array.isArray(data?.calendar_events) ? data.calendar_events : []).filter((ev) => {
        if (!ev?.start_time) return false;
        const isOwner = !myId || !ev.user_id || String(ev.user_id) === String(myId);
        const declined = (ev.my_status || ev.status) === 'declined';
        return isOwner || !declined;
    });

    const todayEvents = todayAvail.allEventsOnDay;
    const tomorrowEvents = tomorrowAvail.allEventsOnDay;
    const remainingTodayEvents = todayEvents.filter((ev) => {
        if (ev.is_all_day) return true;
        const dt = new Date(ev.start_time);
        const en = ev.end_time ? new Date(ev.end_time) : dt;
        return dt > now || en > now;
    });
    const nextWeekEvents = [];

    validEvents.forEach((ev) => {
        const dt = new Date(ev.start_time);
        if (Number.isNaN(dt.getTime())) return;
        const iso = toLocalISO(dt);
        if (iso >= nextWeekStartISO && iso <= nextWeekEndISO) {
            nextWeekEvents.push({ ...ev, dateISO: iso });
        }
    });

    nextWeekEvents.sort((a, b) => new Date(a.start_time) - new Date(b.start_time));

    const todayFreeSlots = todayAvail.freeSlots;
    const todayFreeMinutes = todayAvail.totalFreeMinutes;
    const focusWindow = todayAvail.bestSlot;
    const tomorrowFreeSlots = tomorrowAvail.freeSlots;
    const tomorrowFreeMinutes = tomorrowAvail.totalFreeMinutes;
    const todaySlotsSummary = formatFreeSlotsSummary(todayFreeSlots, { maxSlots: 6, dayEndMs: todayAvail.dayEndMs });
    const tomorrowSlotsSummary = formatFreeSlotsSummary(tomorrowFreeSlots, { maxSlots: 4, dayEndMs: tomorrowAvail.dayEndMs });

    // --- 5. SYNTHÈSE & RECOMMANDATIONS INTELLIGENTES ---
    const salutation = meta.isSunday
        ? `Bon dimanche${displayFirst ? ` ${displayFirst}` : ''}`
        : meta.period === 'morning'
            ? `Bonjour${displayFirst ? ` ${displayFirst}` : ''}`
            : meta.period === 'afternoon'
                ? `Bon après-midi${displayFirst ? ` ${displayFirst}` : ''}`
                : `Bonsoir${displayFirst ? ` ${displayFirst}` : ''}`;

    const introParts = [];
    if (meta.period === 'morning') {
        introParts.push(
            `${salutation}. Vous démarrez ce ${formatFrDay(todayISO)} avec ${formatEuroTxt(totalBalance, isPrivacyMode)} disponibles (fin de mois estimée à ${formatEuroTxt(projectedEndOfMonth, isPrivacyMode)}).`
        );
        if (todayEvents.length > 0) {
            const firstEv = todayEvents[0];
            introParts.push(
                `${todayEvents.length} rendez-vous prévu${todayEvents.length > 1 ? 's' : ''} aujourd’hui, à commencer par « ${firstEv.title} » (${formatEventWhenProse(firstEv)}).`
            );
        } else {
            introParts.push('Journée sans rendez-vous dans votre agenda.');
        }
    } else if (meta.period === 'afternoon') {
        introParts.push(
            `${salutation}. Il reste ${remainingTodayEvents.length > 0 ? `${remainingTodayEvents.length} créneau${remainingTodayEvents.length > 1 ? 'x' : ''} d’ici ce soir` : 'la fin de journée libre côté agenda'} et ${formatEuroTxt(totalBalance, isPrivacyMode)} de trésorerie disponible.`
        );
    } else {
        if (todaySpent > 0 || todayIncome > 0) {
            const spendFrag = todaySpent > 0
                ? `vous avez dépensé ${formatEuroTxt(todaySpent, isPrivacyMode)}${topTodayCat ? ` (surtout en ${topTodayCat[0]} : ${formatEuroTxt(topTodayCat[1], isPrivacyMode)})` : ''}`
                : 'aucune dépense enregistrée';
            const incFrag = todayIncome > 0 ? ` et encaissé ${formatEuroTxt(todayIncome, isPrivacyMode)}` : '';
            introParts.push(
                `${salutation}. Aujourd’hui, ${spendFrag}${incFrag}. Votre trésorerie disponible s’établit à ${formatEuroTxt(totalBalance, isPrivacyMode)}.`
            );
        } else {
            introParts.push(`${salutation}. Aucune sortie d’argent aujourd’hui : votre solde reste à ${formatEuroTxt(totalBalance, isPrivacyMode)}.`);
        }
    }

    // Recommandations dynamiques priorisées et précises
    const recommendedActions = [];
    if (overdueTodos.length > 0) {
        const dl0 = parseStrictISODate(overdueTodos[0].deadline) || parseStrictISODate(overdueTodos[0].scheduled_date);
        recommendedActions.push({
            label: cleanSentence(`Rattraper « ${overdueTodos[0].text} »${dl0 ? ` (${formatRelativeWhen(dl0, todayISO, 'prevu_f')})` : ''}${overdueTodos.length > 1 ? ` · +${overdueTodos.length - 1} autre${overdueTodos.length > 2 ? 's' : ''}` : ''}`),
            view: 'todo',
            tone: 'rose',
        });
    }
    if (urgentProjectSteps.length > 0) {
        const s0 = urgentProjectSteps[0];
        recommendedActions.push({
            label: `Étape « ${s0.stepTitle} » (${s0.projectTitle}) ${formatRelativeWhen(s0.dueISO, todayISO, 'echeance')}`,
            view: 'projects',
            tone: s0.dueISO <= todayISO ? 'rose' : 'amber',
        });
    } else if (urgentProjects.length > 0) {
        const p0 = urgentProjects[0];
        recommendedActions.push({
            label: `Projet « ${p0.title} » ${formatRelativeWhen(p0.deadlineISO, todayISO, 'echeance')}`,
            view: 'projects',
            tone: p0.deadlineISO <= todayISO ? 'rose' : 'amber',
        });
    }
    if (ceilingEval.exceeded.length > 0) {
        const c0 = ceilingEval.exceeded[0];
        recommendedActions.push({
            label: `Plafond ${c0.category} dépassé de ${formatEuroTxt(Math.abs(c0.remaining), isPrivacyMode)}`,
            view: 'budget',
            tone: 'rose',
        });
    } else if (ceilingEval.fastPace.length > 0) {
        const fp = ceilingEval.fastPace[0];
        recommendedActions.push({
            label: `Rythme élevé sur ${fp.category} (${Math.round(fp.pct)}% consommés pour ${fp.monthElapsedPct}% du mois)`,
            view: 'budget',
            tone: 'amber',
        });
    }
    if (pendingTodayHabits.length > 0 && meta.period === 'evening') {
        if (bestStreakHabit && bestStreakHabit.streak >= 2) {
            recommendedActions.push({
                label: `Protéger votre série de ${bestStreakHabit.streak} j sur « ${bestStreakHabit.name} »`,
                view: 'habits',
                tone: 'emerald',
            });
        } else {
            recommendedActions.push({
                label: `Valider ${formatNamedList(pendingTodayHabits, (ev) => `« ${ev.habit.name} »`, 3)} avant ce soir`,
                view: 'habits',
                tone: 'emerald',
            });
        }
    } else if (focusWindow && (overdueTodos.length > 0 || todayTodos.length > 0)) {
        recommendedActions.push({
            label: `Créneau libre de ${formatDurationMin(focusWindow.minutes)} (${formatTimeHM(focusWindow.start)} → ${formatSlotEndHM(focusWindow.end, todayAvail.dayEndMs)}) pour avancer`,
            view: 'planning',
            tone: 'blue',
        });
    }
    if (overdueInvoices.length > 0) {
        const f0 = overdueInvoices[0];
        recommendedActions.push({
            label: `Relancer ${f0.number || 'la facture'}${f0.client_name ? ` (${f0.client_name})` : ''}${overdueInvoices.length > 1 ? ` · +${overdueInvoices.length - 1}` : ''}`,
            view: 'clients',
            tone: 'amber',
        });
    }

    // Paragraphes Finances, Plafonds & Projection
    const financeParagraphs = [];
    if (meta.period === 'evening') {
        if (todaySpent > 0 && avgDailyExpense30d >= 5 && todaySpent > avgDailyExpense30d * 1.6) {
            financeParagraphs.push(
                `Rythme du jour supérieur à votre moyenne habituelle (${formatEuroTxt(todaySpent, isPrivacyMode)} aujourd’hui contre ${formatEuroTxt(avgDailyExpense30d, isPrivacyMode)}/j sur les 30 derniers jours).`
            );
        }
        financeParagraphs.push(
            `Sur le mois en cours : ${formatEuroTxt(monthSpent, isPrivacyMode)} dépensés pour ${formatEuroTxt(monthIncome, isPrivacyMode)} encaissés ; projection fin de mois à ${formatEuroTxt(projectedEndOfMonth, isPrivacyMode)}.`
        );
    } else {
        financeParagraphs.push(
            `Trésorerie : ${formatEuroTxt(totalBalance, isPrivacyMode)}${globalSafety > 0 ? ` (réserve de sécurité : ${formatEuroTxt(globalSafety, isPrivacyMode)})` : ''} · fin de mois projetée à ${formatEuroTxt(projectedEndOfMonth, isPrivacyMode)}.`
        );
    }

    if (ceilingEval.exceeded.length > 0) {
        financeParagraphs.push(
            `Plafonds dépassés : ${ceilingEval.exceeded.slice(0, 4).map((c) => `${c.category} (-${formatEuroTxt(Math.abs(c.remaining), isPrivacyMode)})`).join(', ')}.`
        );
    }
    if (ceilingEval.warnings.length > 0) {
        financeParagraphs.push(
            `Plafonds proches de la limite : ${ceilingEval.warnings.slice(0, 4).map((c) => `${c.category} (${Math.round(c.pct)}%, reste ${formatEuroTxt(Math.max(0, c.remaining / daysLeftInMonth), isPrivacyMode)}/j)`).join(', ')}.`
        );
    } else if (ceilingEval.fastPace.length > 0) {
        const fp = ceilingEval.fastPace[0];
        financeParagraphs.push(
            `Rythme rapide sur ${fp.category} : déjà ${Math.round(fp.pct)}% du plafond consommés, il reste ${formatEuroTxt(Math.max(0, fp.remaining / daysLeftInMonth), isPrivacyMode)}/j jusqu’à la fin du mois.`
        );
    } else if (ceilingEval.exceeded.length === 0 && ceilingEval.items.length > 0) {
        financeParagraphs.push('Tous vos plafonds mensuels sont sous contrôle.');
    }

    if (safetyAlerts.length > 0) {
        financeParagraphs.push(
            `Alerte sécurité : ${safetyAlerts.map((a) => `${a.name} (${formatEuroTxt(a.balance, isPrivacyMode)} < ${formatEuroTxt(a.minBase, isPrivacyMode)})`).join(', ')}.`
        );
    }
    if (dueTodayFlows.length > 0) {
        const netDue = dueTodayFlows.reduce((s, f) => s + f.impact, 0);
        const flowsList = formatNamedList(
            dueTodayFlows,
            (f) => `« ${f.description || f.category || 'Opération'} » (${formatEuroTxt(f.impact, isPrivacyMode, true)}, ${f.date === todayISO ? 'aujourd’hui' : 'demain'})`,
            3
        );
        financeParagraphs.push(
            `Opérations prévues (${formatEuroTxt(netDue, isPrivacyMode, true)} net) : ${flowsList}.`
        );
    }
    if (readyPlannerItems.length > 0) {
        const firstReady = readyPlannerItems[0];
        financeParagraphs.push(
            `Planificateur : votre envie « ${firstReady.item?.name || 'Objectif'} » (${formatEuroTxt(firstReady.targetCost, isPrivacyMode)}) peut être financée sans toucher à votre base de sécurité.`
        );
    }
    if (openInvoices.length > 0) {
        const overdueDesc = overdueInvoices.length > 0
            ? ` (dont en retard : ${formatNamedList(overdueInvoices, (inv) => `${inv.number || 'Facture'}${inv.client_name ? ` — ${inv.client_name}` : ''}`, 2)})`
            : '';
        financeParagraphs.push(
            `Facturation : ${formatEuroTxt(pendingInvoicesTotal, isPrivacyMode)} en attente sur ${openInvoices.length} facture${openInvoices.length > 1 ? 's' : ''}${overdueDesc}.`
        );
    }

    // Paragraphes Tâches & Étapes Projets (chaque catégorie clairement nommée sur sa ligne)
    const taskParagraphs = [];
    const taskActionHighlights = [];
    if (overdueTodos.length > 0) {
        const overdueNamed = formatNamedList(
            overdueTodos,
            (t) => {
                const dl = parseStrictISODate(t.deadline) || parseStrictISODate(t.scheduled_date);
                return dl ? `« ${t.text} » (${formatRelativeWhen(dl, todayISO, 'prevu_f')})` : `« ${t.text} »`;
            },
            4
        );
        taskParagraphs.push(
            cleanSentence(`Attention, ${overdueTodos.length} tâche${overdueTodos.length > 1 ? 's sont' : ' est'} en retard : ${overdueNamed}.`)
        );
        taskActionHighlights.push(...overdueTodos.slice(0, 4).map((t) => ({ label: t.text, badge: 'Retard', tone: 'rose', view: 'todo' })));
    }
    if (todayTodos.length > 0) {
        const todayNamed = formatNamedList(todayTodos, (t) => `« ${t.text} »`, 4);
        taskParagraphs.push(
            cleanSentence(`À faire aujourd’hui (${todayTodos.length}) : ${todayNamed}${todayEstimatedMins > 0 ? ` (~${formatDurationMin(todayEstimatedMins)} estimées)` : ''}.`)
        );
        taskActionHighlights.push(...todayTodos.slice(0, 4).map((t) => ({ label: t.text, badge: 'Auj.', tone: 'amber', view: 'todo' })));
    } else if (highPriorityBacklog.length > 0 && overdueTodos.length === 0) {
        taskParagraphs.push(
            `Tâches prioritaires sans date fixe (${highPriorityBacklog.length}) : ${formatNamedList(highPriorityBacklog, (t) => `« ${t.text} »`, 4)}.`
        );
    } else if (overdueTodos.length === 0 && todayTodos.length === 0 && urgentProjectSteps.length === 0 && urgentProjects.length === 0) {
        taskParagraphs.push('Aucune tâche ni échéance urgente en attente.');
    }

    if (tomorrowTodos.length > 0) {
        taskParagraphs.push(
            `Pour demain : ${formatNamedList(tomorrowTodos, (t) => `« ${t.text} »`, 4)}.`
        );
    }
    if (upcomingSoonTodos.length > 0) {
        taskParagraphs.push(
            `À venir sous 3 jours : ${formatNamedList(upcomingSoonTodos, (t) => `« ${t.text} » (${formatRelativeWhen(t.deadlineISO, todayISO, 'plain')})`, 4)}.`
        );
    }
    if (urgentProjectSteps.length > 0) {
        const stepLines = urgentProjectSteps.slice(0, 3).map(
            (s) => `l’étape « ${s.stepTitle} » sur « ${s.projectTitle} » ${formatRelativeWhen(s.dueISO, todayISO, 'echeance')}`
        );
        taskParagraphs.push(cleanSentence(`Étapes de projet imminentes : ${stepLines.join(' ; ')}.`));
    }
    if (urgentProjects.length > 0) {
        const projLines = urgentProjects.slice(0, 3).map((pr) => {
            const whenTxt = formatRelativeWhen(pr.deadlineISO, todayISO, 'echeance');
            return `votre projet « ${pr.title} » ${whenTxt}${pr.stepTitle ? ` (prochaine étape : « ${pr.stepTitle} »)` : ''}`;
        });
        taskParagraphs.push(cleanSentence(`Attention côté projets : ${projLines.join(' ; ')}.`));
        taskActionHighlights.push(...urgentProjects.slice(0, 3).map((pr) => ({
            label: pr.title,
            badge: pr.deadlineISO < todayISO ? 'Retard' : pr.deadlineISO === todayISO ? 'Aujourd’hui' : pr.deadlineISO === tomorrowISO ? 'Demain' : formatFrDay(pr.deadlineISO),
            tone: pr.deadlineISO <= todayISO ? 'rose' : 'amber',
            view: 'projects',
        })));
    }

    // Paragraphes Habitudes
    const habitParagraphs = [];
    if (habits.length === 0) {
        habitParagraphs.push('Aucune habitude active configurée.');
    } else if (dueTodayHabits.length === 0) {
        habitParagraphs.push('Aucune habitude programmée aujourd’hui.');
    } else if (pendingTodayHabits.length === 0) {
        habitParagraphs.push(`Toutes vos habitudes du jour (${doneTodayHabits.length}/${dueTodayHabits.length}) sont validées (${formatNamedList(doneTodayHabits, (ev) => `« ${ev.habit.name} »`, 5)}).`);
    } else {
        const actionWord = meta.period === 'evening' ? 'à valider avant ce soir' : 'à valider aujourd’hui';
        habitParagraphs.push(
            `Habitudes ${actionWord} (${doneTodayHabits.length}/${dueTodayHabits.length}) : il reste ${formatNamedList(pendingTodayHabits, (ev) => `« ${ev.habit.name} »`, 5)}.`
        );
        if (catchupHabits.length > 0) {
            habitParagraphs.push(`Rattrapages possibles aujourd’hui : ${formatNamedList(catchupHabits, (ev) => `« ${ev.habit.name} »`, 4)}.`);
        }
        if (bestStreakHabit && bestStreakHabit.streak >= 2) {
            habitParagraphs.push(`Série de ${bestStreakHabit.streak} jours en cours sur « ${bestStreakHabit.name} ».`);
        }
    }
    if (weakestWeekHabit && !meta.isSunday) {
        habitParagraphs.push(`Point d’attention de la semaine : « ${weakestWeekHabit.name} » (${weakestWeekHabit.pct}% de réussite cette semaine).`);
    }

    // Paragraphes Agenda
    const agendaParagraphs = [];
    if (meta.period === 'evening') {
        if (remainingTodayEvents.length > 0) {
            agendaParagraphs.push(`Encore ce soir : ${formatNamedList(remainingTodayEvents, (ev) => `« ${ev.title} » (${formatEventWhenProse(ev)})`, 4)}.`);
        } else {
            agendaParagraphs.push('Plus aucun rendez-vous prévu d’ici ce soir.');
        }
        if (todayFreeSlots.length > 0 && focusWindow) {
            agendaParagraphs.push(
                todayFreeSlots.length > 1
                    ? `Créneaux libres restants (${todayAvail.bounds.shortLabel}, ${formatDurationMin(todayFreeMinutes)} au total) : ${todaySlotsSummary} — Meilleur bloc libre : ${formatDurationMin(focusWindow.minutes)} entre ${formatTimeHM(focusWindow.start)} et ${formatSlotEndHM(focusWindow.end, todayAvail.dayEndMs)}.`
                    : `Créneau libre restant (${todayAvail.bounds.shortLabel}) : ${todaySlotsSummary} — Meilleur bloc libre : ${formatDurationMin(focusWindow.minutes)} entre ${formatTimeHM(focusWindow.start)} et ${formatSlotEndHM(focusWindow.end, todayAvail.dayEndMs)}.`
            );
        }
        if (tomorrowEvents.length > 0) {
            agendaParagraphs.push(
                `Demain dans votre agenda : ${formatNamedList(tomorrowEvents, (ev) => `« ${ev.title} » (${formatEventWhenProse(ev)})`, 4)}${tomorrowFreeSlots.length > 0 ? ` · Dispos (${tomorrowAvail.bounds.shortLabel}) : ${tomorrowSlotsSummary}` : ''}.`
            );
        } else {
            agendaParagraphs.push(
                `Demain reste libre côté rendez-vous${tomorrowFreeSlots.length > 0 ? ` (${tomorrowAvail.bounds.shortLabel} · ${tomorrowSlotsSummary})` : ''}.`
            );
        }
    } else {
        if (remainingTodayEvents.length > 0) {
            agendaParagraphs.push(
                `À venir aujourd’hui : ${formatNamedList(remainingTodayEvents, (ev) => `« ${ev.title} » (${formatEventWhenProse(ev)})`, 4)}.`
            );
            if (todayFreeSlots.length > 0 && focusWindow) {
                agendaParagraphs.push(
                    todayFreeSlots.length > 1
                        ? `Créneaux libres (${todayAvail.bounds.shortLabel}, ${formatDurationMin(todayFreeMinutes)} au total) : ${todaySlotsSummary} — Meilleur bloc libre détecté : ${formatDurationMin(focusWindow.minutes)} entre ${formatTimeHM(focusWindow.start)} et ${formatSlotEndHM(focusWindow.end, todayAvail.dayEndMs)}.`
                        : `Meilleur bloc libre détecté (${todayAvail.bounds.shortLabel}) : ${formatDurationMin(focusWindow.minutes)} entre ${formatTimeHM(focusWindow.start)} et ${formatSlotEndHM(focusWindow.end, todayAvail.dayEndMs)}.`
                );
            }
        } else {
            agendaParagraphs.push(
                todayFreeSlots.length > 0 && focusWindow
                    ? (todayFreeSlots.length > 1
                        ? `Aucun rendez-vous aujourd’hui · Créneaux libres (${todayAvail.bounds.shortLabel}) : ${todaySlotsSummary} — Meilleur bloc libre : ${formatDurationMin(focusWindow.minutes)} entre ${formatTimeHM(focusWindow.start)} et ${formatSlotEndHM(focusWindow.end, todayAvail.dayEndMs)}.`
                        : `Aucun rendez-vous aujourd’hui (${todayAvail.bounds.shortLabel} — Meilleur bloc libre continu de ${formatDurationMin(focusWindow.minutes)} entre ${formatTimeHM(focusWindow.start)} et ${formatSlotEndHM(focusWindow.end, todayAvail.dayEndMs)}).`)
                    : `Aucun rendez-vous aujourd’hui${todayAvail.windowExpired ? ` (plage ${todayAvail.bounds.shortLabel} terminée)` : ''}.`
            );
        }
        if (tomorrowEvents.length > 0) {
            agendaParagraphs.push(
                `Demain dans votre agenda : ${formatNamedList(tomorrowEvents, (ev) => `« ${ev.title} » (${formatEventWhenProse(ev)})`, 4)}${tomorrowFreeSlots.length > 0 ? ` · Dispos (${tomorrowAvail.bounds.shortLabel}) : ${tomorrowSlotsSummary}` : ''}.`
            );
        } else {
            agendaParagraphs.push(
                `Demain est libre côté rendez-vous${tomorrowFreeSlots.length > 0 ? ` (${tomorrowAvail.bounds.shortLabel} · ${tomorrowSlotsSummary})` : ''}.`
            );
        }
    }

    // --- 6. SEMAINE ÉCOULÉE & SEMAINE PROCHAINE (COMPARATIF + PROJECTION) ---
    const weekPastParagraphs = [];
    const weekNet = weekIncome - weekSpent;
    let deltaText = '';
    if (prevWeekSpent > 0) {
        const diff = weekSpent - prevWeekSpent;
        const pct = Math.round((diff / prevWeekSpent) * 100);
        deltaText = diff === 0
            ? ' (identique à la semaine dernière)'
            : ` (${pct > 0 ? `+${pct}%` : `${pct}%`} vs semaine dernière : ${formatEuroTxt(prevWeekSpent, isPrivacyMode)})`;
    }
    weekPastParagraphs.push(
        `Semaine (${formatFrDay(weekStartISO)} → ${formatFrDay(weekEndISO)}) : ${formatEuroTxt(weekSpent, isPrivacyMode)} dépensés${deltaText}${topWeekCat ? ` · poste n°1 : ${topWeekCat[0]} (${formatEuroTxt(topWeekCat[1], isPrivacyMode)})` : ''} · ${formatEuroTxt(weekIncome, isPrivacyMode)} encaissés (net : ${formatEuroTxt(weekNet, isPrivacyMode, true)}).`
    );
    if (weekHabitRate !== null) {
        weekPastParagraphs.push(
            `Régularité habitudes : ${weekHabitRate}% (${weekDoneSlots}/${weekDueSlots})${weakestWeekHabit ? ` · point à renforcer : « ${weakestWeekHabit.name} » (${weakestWeekHabit.pct}%)` : ''}.`
        );
    }
    if (overdueTodos.length > 0) {
        weekPastParagraphs.push(`${overdueTodos.length} tâche${overdueTodos.length > 1 ? 's' : ''} en retard à solder : ${formatNamedList(overdueTodos, (t) => `« ${t.text} »`, 4)}.`);
    }

    const nextWeekParagraphs = [];
    if (nextWeekEvents.length > 0) {
        nextWeekParagraphs.push(
            `Rendez-vous semaine prochaine (${nextWeekEvents.length}) : ${formatNamedList(nextWeekEvents, (ev) => `${formatFrDay(ev.dateISO)} (${ev.is_all_day ? 'journée' : formatTimeHM(ev.start_time)}) « ${ev.title} »`, 5)}.`
        );
    } else {
        nextWeekParagraphs.push('Aucun rendez-vous encore programmé la semaine prochaine.');
    }

    if (nextWeekTodos.length > 0 || nextWeekProjects.length > 0 || nextWeekProjectSteps.length > 0) {
        const parts = [];
        if (nextWeekTodos.length > 0) parts.push(`tâches : ${formatNamedList(nextWeekTodos, (t) => `« ${t.text} » (${formatFrDay(t.deadlineISO)})`, 3)}`);
        if (nextWeekProjectSteps.length > 0) parts.push(`étapes projet : ${formatNamedList(nextWeekProjectSteps, (s) => `« ${s.stepTitle} » sur « ${s.projectTitle} » (${formatFrDay(s.dueISO)})`, 3)}`);
        if (nextWeekProjects.length > 0) parts.push(`projets : ${formatNamedList(nextWeekProjects, (p) => `« ${p.title} » (${formatFrDay(p.deadlineISO)})`, 3)}`);
        nextWeekParagraphs.push(`Échéances semaine prochaine — ${parts.join(' · ')}.`);
    } else {
        nextWeekParagraphs.push('Aucune échéance de tâche ou projet prévue la semaine prochaine.');
    }

    if (nextWeekScheduledExpenses > 0 || nextWeekScheduledIncome > 0) {
        const pieces = [];
        if (nextWeekScheduledExpenses > 0) pieces.push(`${formatEuroTxt(nextWeekScheduledExpenses, isPrivacyMode)} de sorties prévues`);
        if (nextWeekScheduledIncome > 0) pieces.push(`${formatEuroTxt(nextWeekScheduledIncome, isPrivacyMode)} d’entrées attendues`);
        nextWeekParagraphs.push(
            `Opérations prévues la semaine prochaine : ${pieces.join(' et ')} (impact net : ${formatEuroTxt(nextWeekScheduledIncome - nextWeekScheduledExpenses, isPrivacyMode, true)}).`
        );
    } else {
        nextWeekParagraphs.push('Aucun mouvement récurrent ou planifié prévu la semaine prochaine.');
    }

    const habitCompletionPct = dueTodayHabits.length > 0
        ? Math.round((doneTodayHabits.length / dueTodayHabits.length) * 100)
        : null;
    const openActionCount = overdueTodos.length + todayTodos.length;
    const weekDeltaPct = prevWeekSpent > 0
        ? Math.round(((weekSpent - prevWeekSpent) / prevWeekSpent) * 100)
        : null;

    // --- 7. SECTION 1 : SYNTHÈSE RÉDIGÉE (ESSENTIEL + APPROFONDI) ---
    const plannerCards = plannerState.cards || [];
    const pendingPlannerCards = plannerCards.filter((c) => !c.isComplete && c.item);
    const nextPlannerCard = pendingPlannerCards[0] || null;

    const describePlannerHorizon = (card) => {
        if (!card?.estBase) return '';
        if (card.estBase.reached && card.estBase.date) {
            return `estimé vers le ${formatFrDay(card.estBase.date)}`;
        }
        if (Number.isFinite(card.estBase.days) && card.estBase.days > 0) {
            const months = Math.max(1, Math.round(card.estBase.days / 30.4375));
            return `d’ici environ ${months} mois`;
        }
        if (card.estBase.text && card.estBase.text.includes('IMPOSSIBLE')) {
            return 'revenus futurs actuels insuffisants';
        }
        return '';
    };

    const accountSummaries = visibleAccounts.map((acc) => {
        const bal = calculateAccountBalance(transactions, acc.id, todayISO);
        const minBase = Number(safetyBases[String(acc.id)] ?? acc.safetyBase ?? 0);
        return {
            id: acc.id,
            name: acc.name || 'Compte',
            balance: bal,
            balanceLabel: formatEuroTxt(bal, isPrivacyMode),
            safetyLabel: minBase > 0 ? formatEuroTxt(minBase, isPrivacyMode) : null,
            belowSafety: minBase > 0 && bal < minBase,
        };
    }).sort((a, b) => b.balance - a.balance);

    // Résumé Essentiel structuré par domaine (1 sujet clair par ligne, jamais mélangé, noms exacts)
    const simpleItems = [];
    if (meta.period === 'evening') {
        simpleItems.push({
            id: 'finances',
            label: 'Finances',
            tone: safetyAlerts.length > 0 ? 'rose' : 'default',
            text: cleanSentence(`${salutation}, vous disposez de ${formatEuroTxt(totalBalance, isPrivacyMode)} ce soir${todaySpent > 0 ? ` après ${formatEuroTxt(todaySpent, isPrivacyMode)} dépensés aujourd’hui${topTodayCat ? ` (surtout en ${topTodayCat[0]})` : ''}` : ' (aucune dépense aujourd’hui)'}${todayIncome > 0 ? ` et ${formatEuroTxt(todayIncome, isPrivacyMode)} d’encaissements` : ''}.`),
        });
    } else {
        simpleItems.push({
            id: 'finances',
            label: 'Finances',
            tone: safetyAlerts.length > 0 ? 'rose' : 'default',
            text: cleanSentence(`${salutation}, votre trésorerie s’élève à ${formatEuroTxt(totalBalance, isPrivacyMode)}${projectedEndOfMonth !== totalBalance ? ` (projection fin de mois à ${formatEuroTxt(projectedEndOfMonth, isPrivacyMode)})` : ''}.`),
        });
    }

    // Vigilances financières précises (uniquement si concerné)
    const budgetAlerts = [];
    if (safetyAlerts.length > 0) {
        budgetAlerts.push(`${formatNamedList(safetyAlerts, (a) => `${a.name} (${formatEuroTxt(a.balance, isPrivacyMode)} / seuil ${formatEuroTxt(a.minBase, isPrivacyMode)})`, 2)}`);
    }
    if (ceilingEval.exceeded.length > 0) {
        budgetAlerts.push(`plafond ${ceilingEval.exceeded.slice(0, 2).map((c) => `${c.category} (-${formatEuroTxt(Math.abs(c.remaining), isPrivacyMode)})`).join(' et ')} dépassé`);
    } else if (ceilingEval.warnings.length > 0) {
        const w0 = ceilingEval.warnings[0];
        budgetAlerts.push(`plafond ${w0.category} à ${Math.round(w0.pct)}%`);
    }
    if (overdueInvoices.length > 0) {
        const f0 = overdueInvoices[0];
        budgetAlerts.push(`facture ${f0.number || 'en attente'}${f0.client_name ? ` (${f0.client_name})` : ''} en retard`);
    }
    if (budgetAlerts.length > 0) {
        simpleItems.push({
            id: 'budget',
            label: 'Vigilance budget',
            tone: ceilingEval.exceeded.length > 0 || safetyAlerts.length > 0 ? 'rose' : 'amber',
            text: cleanSentence(`Attention côté finances : ${budgetAlerts.join(', et ')}.`),
        });
    }

    if (nextPlannerCard) {
        const hTxt = describePlannerHorizon(nextPlannerCard);
        simpleItems.push({
            id: 'planner',
            label: 'Planificateur',
            tone: 'blue',
            text: cleanSentence(`Planificateur : il vous reste ${formatEuroTxt(nextPlannerCard.missing, isPrivacyMode)} à économiser pour « ${nextPlannerCard.item.name} » (${Math.round(nextPlannerCard.pct)}% réunis${hTxt ? `, ${hTxt}` : ''}).`),
        });
    } else if (readyPlannerItems.length > 0) {
        const r0 = readyPlannerItems[0];
        simpleItems.push({
            id: 'planner',
            label: 'Planificateur',
            tone: 'emerald',
            text: cleanSentence(`Bonne nouvelle : votre envie « ${r0.item.name} » (${formatEuroTxt(r0.targetCost, isPrivacyMode)}) est finançable sans toucher à votre sécurité.`),
        });
    }

    // Agenda aujourd'hui (sur sa ligne dédiée)
    if (remainingTodayEvents.length > 0) {
        simpleItems.push({
            id: 'agenda',
            label: 'Agenda',
            tone: 'blue',
            text: cleanSentence(`Agenda du jour : ${formatNamedList(remainingTodayEvents, (ev) => `« ${ev.title} » (${formatEventWhenProse(ev)})`, 4)}${todayFreeSlots.length > 0 ? ` · ${formatDurationMin(todayFreeMinutes)} libres (${formatFreeSlotsSummary(todayFreeSlots, { maxSlots: 3, dayEndMs: todayAvail.dayEndMs })})` : ''}.`),
        });
    } else {
        simpleItems.push({
            id: 'agenda',
            label: 'Agenda',
            tone: 'default',
            text: todayFreeSlots.length > 0
                ? `${meta.period === 'evening' ? 'Plus aucun rendez-vous prévu d’ici ce soir' : 'Votre agenda est libre aujourd’hui'} (${todayAvail.bounds.shortLabel} : ${todaySlotsSummary}).`
                : (meta.period === 'evening' ? 'Plus aucun rendez-vous prévu d’ici ce soir.' : 'Votre agenda est libre aujourd’hui.'),
        });
    }

    // Tâches aujourd'hui & retard (sur sa ligne dédiée, nommées explicitement)
    if (overdueTodos.length > 0 && todayTodos.length > 0) {
        simpleItems.push({
            id: 'tasks',
            label: 'Tâches',
            tone: 'rose',
            text: cleanSentence(`Attention, ${overdueTodos.length} tâche${overdueTodos.length > 1 ? 's sont' : ' est'} en retard (${formatNamedList(overdueTodos, (t) => `« ${t.text} »`, 3)}), et ${todayTodos.length} prévue${todayTodos.length > 1 ? 's' : ''} aujourd’hui (${formatNamedList(todayTodos, (t) => `« ${t.text} »`, 3)}).`),
        });
    } else if (overdueTodos.length > 0) {
        simpleItems.push({
            id: 'tasks',
            label: 'Tâches',
            tone: 'rose',
            text: cleanSentence(`Attention, ${overdueTodos.length} tâche${overdueTodos.length > 1 ? 's sont' : ' est'} en retard : ${formatNamedList(overdueTodos, (t) => {
                const dl = parseStrictISODate(t.deadline) || parseStrictISODate(t.scheduled_date);
                return dl ? `« ${t.text} » (${formatRelativeWhen(dl, todayISO, 'prevu_f')})` : `« ${t.text} »`;
            }, 3)}.`),
        });
    } else if (todayTodos.length > 0) {
        simpleItems.push({
            id: 'tasks',
            label: 'Tâches',
            tone: 'amber',
            text: cleanSentence(`Tâches à faire aujourd’hui : ${formatNamedList(todayTodos, (t) => `« ${t.text} »`, 4)}${todayEstimatedMins > 0 ? ` (~${formatDurationMin(todayEstimatedMins)} estimées)` : ''}.`),
        });
    } else if (highPriorityBacklog.length > 0) {
        simpleItems.push({
            id: 'tasks',
            label: 'Tâches',
            tone: 'amber',
            text: cleanSentence(`Aucune tâche datée aujourd’hui, mais à traiter en priorité : ${formatNamedList(highPriorityBacklog, (t) => `« ${t.text} »`, 3)}.`),
        });
    } else {
        simpleItems.push({
            id: 'tasks',
            label: 'Tâches',
            tone: 'default',
            text: 'Aucune tâche urgente en retard ni prévue aujourd’hui.',
        });
    }

    // Projets & étapes (sur sa ligne dédiée avec tournure naturelle et date relative exacte)
    if (urgentProjectSteps.length > 0 || urgentProjects.length > 0) {
        const projParts = [];
        urgentProjects.slice(0, 2).forEach((pr) => {
            projParts.push(`votre projet « ${pr.title} » ${formatRelativeWhen(pr.deadlineISO, todayISO, 'echeance')}${pr.stepTitle ? ` (prochaine étape : « ${pr.stepTitle} »)` : ''}`);
        });
        urgentProjectSteps.slice(0, 2).forEach((st) => {
            projParts.push(`l’étape « ${st.stepTitle} » sur « ${st.projectTitle} » ${formatRelativeWhen(st.dueISO, todayISO, 'echeance')}`);
        });
        const isUrgentNow = urgentProjects.some((p) => p.deadlineISO <= tomorrowISO) || urgentProjectSteps.some((s) => s.dueISO <= tomorrowISO);
        const formattedLead = `${isUrgentNow ? 'Attention : ' : 'À suivre côté projets : '}${projParts[0]}`;
        const tailParts = projParts.slice(1).join(' ; ');
        simpleItems.push({
            id: 'projects',
            label: 'Projets',
            tone: urgentProjects.some((p) => p.deadlineISO <= todayISO) || urgentProjectSteps.some((s) => s.dueISO <= todayISO) ? 'rose' : 'amber',
            text: cleanSentence(`${formattedLead}${tailParts ? ` · ${tailParts}` : ''}.`),
        });
    }

    // Habitudes du jour (nommées explicitement)
    if (dueTodayHabits.length > 0) {
        if (pendingTodayHabits.length > 0) {
            simpleItems.push({
                id: 'habits',
                label: 'Habitudes',
                tone: meta.period === 'evening' ? 'emerald' : 'default',
                text: cleanSentence(`Habitudes du jour (${doneTodayHabits.length}/${dueTodayHabits.length}) : il reste ${formatNamedList(pendingTodayHabits, (ev) => `« ${ev.habit.name} »`, 4)} à valider${bestStreakHabit && bestStreakHabit.streak >= 2 ? ` (série de ${bestStreakHabit.streak} j sur « ${bestStreakHabit.name} »)` : ''}.`),
            });
        } else {
            simpleItems.push({
                id: 'habits',
                label: 'Habitudes',
                tone: 'emerald',
                text: cleanSentence(`Toutes vos habitudes du jour sont validées (${formatNamedList(doneTodayHabits, (ev) => `« ${ev.habit.name} »`, 4)}).`),
            });
        }
    }

    // Demain (agenda + tâches + échéances projets de demain, sur sa ligne dédiée)
    const tomorrowProjects = urgentProjects.filter((p) => p.deadlineISO === tomorrowISO);
    const tomorrowSteps = urgentProjectSteps.filter((s) => s.dueISO === tomorrowISO);
    if (tomorrowEvents.length > 0 || tomorrowTodos.length > 0 || tomorrowProjects.length > 0 || tomorrowSteps.length > 0) {
        const partsTomorrow = [];
        if (tomorrowEvents.length === 1) {
            const ev0 = tomorrowEvents[0];
            partsTomorrow.push(`rendez-vous « ${ev0.title} » ${ev0.is_all_day ? '(journée)' : formatEventWhenProse(ev0)}`);
        } else if (tomorrowEvents.length > 1) {
            partsTomorrow.push(
                `${tomorrowEvents.length} rendez-vous (${formatNamedList(tomorrowEvents, (ev) => `« ${ev.title} » ${ev.is_all_day ? '(journée)' : formatEventWhenProse(ev)}`, 3)})`
            );
        }
        if (tomorrowTodos.length === 1) {
            partsTomorrow.push(`la tâche « ${tomorrowTodos[0].text} »`);
        } else if (tomorrowTodos.length > 1) {
            partsTomorrow.push(
                `${tomorrowTodos.length} tâches (${formatNamedList(tomorrowTodos, (t) => `« ${t.text} »`, 3)})`
            );
        }
        if (tomorrowSteps.length > 0) {
            partsTomorrow.push(
                `l’étape « ${tomorrowSteps[0].stepTitle} » (« ${tomorrowSteps[0].projectTitle} »)`
            );
        }
        if (tomorrowProjects.length > 0) {
            partsTomorrow.push(
                `l’échéance du projet « ${tomorrowProjects[0].title} »`
            );
        }
        simpleItems.push({
            id: 'tomorrow',
            label: 'Demain',
            tone: 'indigo',
            text: cleanSentence(`Demain : ${formatNamedList(partsTomorrow, (x) => x, 5)}.`),
        });
    } else {
        simpleItems.push({
            id: 'tomorrow',
            label: 'Demain',
            tone: 'default',
            text: 'Demain s’annonce libre dans votre agenda.',
        });
    }

    // Résumé Approfondi (complet, chaque sujet séparé et précis)
    const accDetailFrag = accountSummaries.length > 0
        ? ` (${accountSummaries.slice(0, 5).map((a) => `${a.name} : ${a.balanceLabel}`).join(' ; ')}${accountSummaries.length > 5 ? '…' : ''})`
        : '';
    const paceDetail = avgDailyExpense30d >= 5 && todaySpent > avgDailyExpense30d * 1.4
        ? `Vos dépenses du jour (${formatEuroTxt(todaySpent, isPrivacyMode)}) dépassent votre moyenne des 30 derniers jours (${formatEuroTxt(avgDailyExpense30d, isPrivacyMode)}/j). `
        : todaySpent > 0
            ? `Vous avez dépensé ${formatEuroTxt(todaySpent, isPrivacyMode)} aujourd’hui (moyenne sur 30 jours : ${formatEuroTxt(avgDailyExpense30d, isPrivacyMode)}/j). `
            : '';
    const ceilingDetail = ceilingEval.exceeded.length > 0
        ? `Côté plafonds mensuels, ${ceilingEval.exceeded.map((c) => `${c.category} dépasse de ${formatEuroTxt(Math.abs(c.remaining), isPrivacyMode)}`).join(', ')}.`
        : ceilingEval.warnings.length > 0
            ? `Côté plafonds, ${ceilingEval.warnings.map((c) => `${c.category} atteint ${Math.round(c.pct)}% (reste ${formatEuroTxt(Math.max(0, c.remaining / daysLeftInMonth), isPrivacyMode)}/j)`).join(', ')}.`
            : ceilingEval.fastPace.length > 0
                ? `Rythme soutenu sur ${ceilingEval.fastPace[0].category} (${Math.round(ceilingEval.fastPace[0].pct)}% consommés pour ${ceilingEval.fastPace[0].monthElapsedPct}% du mois écoulé, soit ${formatEuroTxt(Math.max(0, ceilingEval.fastPace[0].remaining / daysLeftInMonth), isPrivacyMode)}/j restants).`
                : ceilingEval.items.length > 0
                    ? 'Vos plafonds budgétaires restent maîtrisés sur l’ensemble du mois.'
                    : '';
    const plannerDetailedParts = [];
    if (readyPlannerItems.length > 0) {
        plannerDetailedParts.push(
            `${readyPlannerItems.length} envie${readyPlannerItems.length > 1 ? 's' : ''} prête${readyPlannerItems.length > 1 ? 's' : ''} à être financée${readyPlannerItems.length > 1 ? 's' : ''} (${readyPlannerItems.slice(0, 3).map((c) => `« ${c.item.name} » à ${formatEuroTxt(c.targetCost, isPrivacyMode)}`).join(', ')})`
        );
    }
    if (pendingPlannerCards.length > 0) {
        plannerDetailedParts.push(
            pendingPlannerCards.slice(0, 3).map((c) => {
                const h = describePlannerHorizon(c);
                return `« ${c.item.name} » : ${formatEuroTxt(c.allocated, isPrivacyMode)} réunis sur ${formatEuroTxt(c.targetCost, isPrivacyMode)}, reste ${formatEuroTxt(c.missing, isPrivacyMode)}${h ? ` (${h})` : ''}`;
            }).join(' ; ')
        );
    }
    const invoiceDetail = openInvoices.length > 0
        ? `En facturation client, ${formatEuroTxt(pendingInvoicesTotal, isPrivacyMode)} restent en attente sur ${openInvoices.length} facture${openInvoices.length > 1 ? 's' : ''}${overdueInvoices.length > 0 ? ` (en retard : ${formatNamedList(overdueInvoices, (inv) => `${inv.number || 'Facture'}${inv.client_name ? ` pour ${inv.client_name}` : ''}`, 3)})` : ''}.`
        : '';

    const financeAccountLine = cleanSentence(`${salutation}, votre trésorerie globale s’établit à ${formatEuroTxt(totalBalance, isPrivacyMode)}${accDetailFrag}${globalSafety > 0 ? `, pour une base de sécurité cumulée de ${formatEuroTxt(globalSafety, isPrivacyMode)}` : ''}.${safetyAlerts.length > 0 ? ` Attention : ${safetyAlerts.map((a) => `${a.name} passe sous son seuil (${formatEuroTxt(a.balance, isPrivacyMode)} / ${formatEuroTxt(a.minBase, isPrivacyMode)})`).join(', ')}.` : ''}`);
    const financeMonthLine = cleanSentence(`${paceDetail}Sur le mois en cours, vous cumulez ${formatEuroTxt(monthSpent, isPrivacyMode)} de dépenses pour ${formatEuroTxt(monthIncome, isPrivacyMode)} d’entrées, avec une projection de fin de mois estimée à ${formatEuroTxt(projectedEndOfMonth, isPrivacyMode)}.`);
    const plannerDetailedLine = plannerDetailedParts.length > 0
        ? cleanSentence(`Dans votre Planificateur : ${plannerDetailedParts.join(' · ')}.`)
        : '';

    const financeParagraphList = [
        financeAccountLine,
        financeMonthLine,
        ceilingDetail.trim(),
        plannerDetailedLine,
        invoiceDetail.trim(),
    ].filter(Boolean);
    const financeDetailedText = financeParagraphList.join(' ');

    const projectCardsList = accessibleProjects
        .map((pr) => {
            const dl = parseStrictISODate(pr.deadline);
            const nextSt = getNextProjectStep(pr);
            const prog = calculateProjectProgress(pr.objectives || []);
            return {
                id: pr.id,
                title: pr.title || 'Projet sans titre',
                progressPct: Number.isFinite(Number(pr.progress)) && (pr.objectives || []).length === 0 ? Math.round(Number(pr.progress)) : prog,
                deadlineISO: dl,
                deadlineLabel: dl ? (dl === todayISO ? 'Aujourd’hui' : dl === tomorrowISO ? 'Demain' : formatFrDay(dl)) : null,
                nextStepTitle: nextSt?.displayText || nextSt?.title || null,
                isUrgent: Boolean(dl && dl <= soonLimitISO),
            };
        })
        .sort((a, b) => {
            if (a.isUrgent !== b.isUrgent) return a.isUrgent ? -1 : 1;
            if (a.deadlineISO && b.deadlineISO) return a.deadlineISO.localeCompare(b.deadlineISO);
            if (a.deadlineISO) return -1;
            if (b.deadlineISO) return 1;
            return b.progressPct - a.progressPct;
        });

    const todayFreeSummaryFrag = todayFreeSlots.length > 0 && focusWindow
        ? ` — créneaux libres (${todayAvail.bounds.shortLabel}) : ${todaySlotsSummary}`
        : '';
    const agendaDetailedFrag = todayEvents.length > 0
        ? cleanSentence(`Agenda du jour (${todayEvents.length}) : ${formatNamedList(todayEvents, (ev) => `${formatEventWhenShort(ev, true)} « ${ev.title} »`, 5)}${todayFreeSummaryFrag}.`)
        : `Agenda du jour : aucun rendez-vous prévu${todayFreeSlots.length > 0 ? ` — créneaux libres (${todayAvail.bounds.shortLabel}) : ${todaySlotsSummary}` : ''}.`;
    const tomorrowDetailedFrag = tomorrowEvents.length > 0
        ? cleanSentence(`Agenda de demain (${tomorrowEvents.length}) : ${formatNamedList(tomorrowEvents, (ev) => `${formatEventWhenShort(ev, true)} « ${ev.title} »`, 4)}${tomorrowFreeSlots.length > 0 ? ` · Dispos (${tomorrowAvail.bounds.shortLabel}) : ${tomorrowSlotsSummary}` : ''}.`)
        : `Agenda de demain : entièrement libre côté rendez-vous${tomorrowFreeSlots.length > 0 ? ` (${tomorrowAvail.bounds.shortLabel} · ${tomorrowSlotsSummary})` : ''}.`;
    const tasksOverdueDetailed = overdueTodos.length > 0
        ? cleanSentence(`Tâches en retard (${overdueTodos.length}) : ${formatNamedList(overdueTodos, (t) => {
            const dl = parseStrictISODate(t.deadline) || parseStrictISODate(t.scheduled_date);
            return dl ? `« ${t.text} » (${formatRelativeWhen(dl, todayISO, 'prevu_f')})` : `« ${t.text} »`;
        }, 4)}.`)
        : '';
    const tasksTodayDetailed = todayTodos.length > 0
        ? cleanSentence(`Tâches d’aujourd’hui (${todayTodos.length}) : ${formatNamedList(todayTodos, (t) => `« ${t.text} »`, 4)}${todayEstimatedMins > 0 ? ` (~${formatDurationMin(todayEstimatedMins)} estimées)` : ''}.`)
        : 'Tâches d’aujourd’hui : aucune échéance fixée spécifiquement pour aujourd’hui.';
    const tasksSoonParts = [];
    if (tomorrowTodos.length > 0) tasksSoonParts.push(`demain : ${formatNamedList(tomorrowTodos, (t) => `« ${t.text} »`, 3)}`);
    if (upcomingSoonTodos.length > 0) tasksSoonParts.push(`sous 3 jours : ${formatNamedList(upcomingSoonTodos, (t) => `« ${t.text} » (${formatRelativeWhen(t.deadlineISO, todayISO, 'plain')})`, 3)}`);
    const tasksSoonFrag = tasksSoonParts.length > 0
        ? cleanSentence(`Tâches à venir — ${tasksSoonParts.join(' ; ')}.`)
        : '';
    const projectsDetailedFrag = projectCardsList.length > 0
        ? cleanSentence(`Projets actifs (${projectCardsList.length}) : ${projectCardsList.slice(0, 3).map((p) => {
            const dlPart = p.deadlineISO ? `, ${formatRelativeWhen(p.deadlineISO, todayISO, 'echeance')}` : '';
            const stepPart = p.nextStepTitle ? `, prochaine étape : « ${p.nextStepTitle} »` : '';
            return `« ${p.title} » (${p.progressPct}%${dlPart}${stepPart})`;
        }).join(' ; ')}.${urgentProjectSteps.length > 0 ? ` Étape datée imminente : « ${urgentProjectSteps[0].stepTitle} » sur « ${urgentProjectSteps[0].projectTitle} » (${formatRelativeWhen(urgentProjectSteps[0].dueISO, todayISO, 'echeance')}).` : ''}`)
        : '';

    const orgParagraphList = [
        agendaDetailedFrag,
        tomorrowDetailedFrag,
        tasksOverdueDetailed,
        tasksTodayDetailed,
        tasksSoonFrag,
        projectsDetailedFrag,
    ].filter(Boolean);
    const orgDetailedText = orgParagraphList.join(' ');

    const habitDetailedFrag = dueTodayHabits.length > 0
        ? cleanSentence(`Habitudes du jour : ${doneTodayHabits.length} sur ${dueTodayHabits.length} validées${pendingTodayHabits.length > 0 ? ` — il reste ${formatNamedList(pendingTodayHabits, (ev) => `« ${ev.habit.name} »`, 5)}` : ''}${catchupHabits.length > 0 ? ` ; rattrapages possibles : ${formatNamedList(catchupHabits, (ev) => `« ${ev.habit.name} »`, 3)}` : ''}${bestStreakHabit && bestStreakHabit.streak >= 2 ? ` ; série de ${bestStreakHabit.streak} j sur « ${bestStreakHabit.name} »` : ''}.`)
        : 'Aucune habitude n’est planifiée aujourd’hui.';
    const weekMoneyFrag = `Sur la semaine en cours, vos dépenses totalisent ${formatEuroTxt(weekSpent, isPrivacyMode)}${prevWeekSpent > 0 ? ` (${weekDeltaPct > 0 ? `+${weekDeltaPct}%` : `${weekDeltaPct}%`} par rapport aux ${formatEuroTxt(prevWeekSpent, isPrivacyMode)} de la semaine précédente)` : ''}${topWeekCat ? `, dominées par le poste ${topWeekCat[0]} (${formatEuroTxt(topWeekCat[1], isPrivacyMode)})` : ''}, pour ${formatEuroTxt(weekIncome, isPrivacyMode)} encaissés.`;
    const weekHabitFrag = weekHabitRate !== null
        ? `Votre régularité hebdomadaire sur les habitudes atteint ${weekHabitRate}%${weakestWeekHabit ? `, avec un point à consolider sur « ${weakestWeekHabit.name} » (${weakestWeekHabit.pct}%)` : ''}.`
        : '';
    const nextWeekFrag = `Pour la semaine prochaine, vous avez déjà ${nextWeekEvents.length} rendez-vous prévu${nextWeekEvents.length > 1 ? 's' : ''}${nextWeekEvents.length > 0 ? ` (${formatNamedList(nextWeekEvents, (ev) => `« ${ev.title} »`, 3)})` : ''}, ${nextWeekTodos.length + nextWeekProjectSteps.length + nextWeekProjects.length} échéance${nextWeekTodos.length + nextWeekProjectSteps.length + nextWeekProjects.length > 1 ? 's' : ''} (tâches/projets)${nextWeekScheduledExpenses > 0 || nextWeekScheduledIncome > 0 ? ` et un solde d’opérations planifiées de ${formatEuroTxt(nextWeekScheduledIncome - nextWeekScheduledExpenses, isPrivacyMode, true)}` : ''}.`;

    const disciplineParagraphList = [
        habitDetailedFrag,
        weekMoneyFrag,
        weekHabitFrag,
        nextWeekFrag,
    ].filter(Boolean);
    const disciplineDetailedText = disciplineParagraphList.join(' ');

    const summarySimpleParagraphs = simpleItems.map((it) => it.text).filter(Boolean);
    const summarySimple = summarySimpleParagraphs.join('\n\n');
    const summaryDetailed = [
        { id: 'finances', title: 'Trésorerie, plafonds & Planificateur', text: financeDetailedText, paragraphs: financeParagraphList },
        { id: 'organisation', title: 'Agenda, tâches & avancement des projets', text: orgDetailedText, paragraphs: orgParagraphList },
        { id: 'discipline', title: 'Habitudes & trajectoire hebdomadaire', text: disciplineDetailedText, paragraphs: disciplineParagraphList },
    ];

    const visuals = {
        kpis: [
            {
                id: 'balance',
                label: 'Trésorerie',
                value: formatEuroTxt(totalBalance, isPrivacyMode),
                sub: `Fin mois est. ${formatEuroTxt(projectedEndOfMonth, isPrivacyMode)}`,
                tone: safetyAlerts.length > 0 || projectedEndOfMonth < 0 ? 'rose' : 'default',
                view: 'budget',
            },
            {
                id: 'todaySpend',
                label: 'Dépenses du jour',
                value: formatEuroTxt(todaySpent, isPrivacyMode),
                sub: avgDailyExpense30d >= 1
                    ? `Moy. 30j : ${formatEuroTxt(avgDailyExpense30d, isPrivacyMode)}/j`
                    : `${formatEuroTxt(monthSpent, isPrivacyMode)} ce mois`,
                tone: todaySpent > 0 && avgDailyExpense30d >= 5 && todaySpent > avgDailyExpense30d * 1.6 ? 'amber' : 'default',
                view: 'budget',
            },
            {
                id: 'tasks',
                label: 'Priorités tâches',
                value: `${openActionCount}`,
                sub: overdueTodos.length > 0
                    ? `dont ${overdueTodos.length} en retard`
                    : todayEstimatedMins > 0
                        ? `~${formatDurationMin(todayEstimatedMins)} estimées`
                        : `${urgentProjects.length + urgentProjectSteps.length} jalon${urgentProjects.length + urgentProjectSteps.length > 1 ? 's' : ''} proche${urgentProjects.length + urgentProjectSteps.length > 1 ? 's' : ''}`,
                tone: overdueTodos.length > 0 ? 'rose' : todayTodos.length > 0 ? 'amber' : 'emerald',
                view: 'todo',
            },
            {
                id: 'habits',
                label: 'Habitudes du jour',
                value: dueTodayHabits.length > 0 ? `${doneTodayHabits.length}/${dueTodayHabits.length}` : '—',
                progressPct: habitCompletionPct,
                sub: weekHabitRate !== null ? `Semaine : ${weekHabitRate}%` : 'Aucune prévue',
                tone: habitCompletionPct === 100 ? 'emerald' : 'default',
                view: 'habits',
            },
        ],
        accounts: accountSummaries.slice(0, 5),
        plannerCards: plannerCards.slice(0, 4).map((c) => ({
            id: c.item?.id || c.index,
            name: c.item?.name || 'Envie',
            pct: Math.round(c.pct),
            allocatedLabel: formatEuroTxt(c.allocated, isPrivacyMode),
            targetLabel: formatEuroTxt(c.targetCost, isPrivacyMode),
            missingLabel: formatEuroTxt(c.missing, isPrivacyMode),
            isComplete: Boolean(c.isComplete),
            horizonLabel: describePlannerHorizon(c),
        })),
        ceilings: ceilingEval.items.slice(0, 6).map((c) => ({
            category: c.category,
            pct: Math.round(c.pct),
            spentLabel: formatEuroTxt(c.spent, isPrivacyMode),
            ceilingLabel: formatEuroTxt(c.ceiling, isPrivacyMode),
            remainingLabel: c.remaining < 0
                ? `-${formatEuroTxt(Math.abs(c.remaining), isPrivacyMode)}`
                : formatEuroTxt(c.remaining, isPrivacyMode),
            status: c.status,
        })),
        todayAgenda: todayEvents.slice(0, 6).map((ev) => {
            const dt = new Date(ev.start_time);
            const endDt = ev.end_time ? new Date(ev.end_time) : null;
            const isPast = !ev.is_all_day && dt <= now && (!endDt || endDt <= now);
            return {
                id: ev.id,
                title: ev.title || 'Sans titre',
                timeLabel: formatEventWhenShort(ev, true),
                isAllDay: Boolean(ev.is_all_day),
                isPast,
            };
        }),
        tomorrowAgenda: tomorrowEvents.slice(0, 5).map((ev) => ({
            id: ev.id,
            title: ev.title || 'Sans titre',
            timeLabel: formatEventWhenShort(ev, true),
            isAllDay: Boolean(ev.is_all_day),
        })),
        projectCards: projectCardsList.slice(0, 4),
        taskBuckets: {
            overdue: overdueTodos.length,
            today: todayTodos.length,
            tomorrow: tomorrowTodos.length,
            soon: upcomingSoonTodos.length,
            estLabel: todayEstimatedMins > 0 ? formatDurationMin(todayEstimatedMins) : null,
        },
        focusWindow: focusWindow
            ? {
                timeRange: `${formatTimeHM(focusWindow.start)} → ${formatSlotEndHM(focusWindow.end, todayAvail.dayEndMs)}`,
                durationLabel: formatDurationMin(focusWindow.minutes),
            }
            : null,
        availabilityLabel: todayAvail.bounds.shortLabel,
        totalFreeLabel: todayFreeMinutes > 0 ? formatDurationMin(todayFreeMinutes) : null,
        freeSlots: todayFreeSlots.map((sl) => ({
            timeRange: formatAvailabilitySlotRange(sl, todayAvail.dayEndMs).replace('–', ' → '),
            durationLabel: formatDurationMin(sl.minutes),
        })),
        habitStatus: dueTodayHabits.slice(0, 8).map((ev) => ({
            id: ev.habit?.id || ev.habit?.name,
            name: ev.habit?.name || 'Habitude',
            done: Boolean(ev.habit?.history?.some((d) => toLocalISO(d) === todayISO)),
            isCatchup: Boolean(ev.isCatchupOnTarget),
        })),
        weekCompare: {
            weekSpentLabel: formatEuroTxt(weekSpent, isPrivacyMode),
            prevWeekSpentLabel: prevWeekSpent > 0 ? formatEuroTxt(prevWeekSpent, isPrivacyMode) : null,
            weekIncomeLabel: formatEuroTxt(weekIncome, isPrivacyMode),
            weekNetLabel: formatEuroTxt(weekIncome - weekSpent, isPrivacyMode, true),
            weekNetPositive: weekIncome - weekSpent >= 0,
            deltaPct: weekDeltaPct,
            weekHabitRate,
            topCategoryLabel: topWeekCat ? `${topWeekCat[0]} (${formatEuroTxt(topWeekCat[1], isPrivacyMode)})` : null,
        },
    };

    return {
        meta,
        todayISO,
        dateTimeLabel: `${formatFrDay(todayISO)} · ${String(now.getHours()).padStart(2, '0')}h${String(now.getMinutes()).padStart(2, '0')}`,
        intro: introParts.join(' '),
        summarySimple,
        summarySimpleItems: simpleItems,
        summarySimpleParagraphs,
        summaryDetailed,
        recommendedActions: recommendedActions.slice(0, 4),
        visuals,
        sections: {
            finance: { title: meta.period === 'evening' ? 'Budget ce soir & projection' : 'Trésorerie & projection', paragraphs: financeParagraphs, view: 'budget' },
            tasks: { title: 'Tâches & étapes projets', paragraphs: taskParagraphs, highlights: taskActionHighlights.slice(0, 5), view: 'todo' },
            habits: { title: 'Habitudes & rattrapages', paragraphs: habitParagraphs, view: 'habits' },
            agenda: { title: meta.period === 'evening' ? 'Fin de journée & demain' : 'Agenda & créneaux', paragraphs: agendaParagraphs, view: 'planning' },
            weekPast: { title: 'Semaine écoulée', paragraphs: weekPastParagraphs },
            weekNext: { title: 'Semaine prochaine', paragraphs: nextWeekParagraphs },
        },
        metrics: {
            totalBalance,
            projectedEndOfMonth,
            todaySpent,
            todayIncome,
            avgDailyExpense30d,
            weekSpent,
            prevWeekSpent,
            weekIncome,
            weekHabitRate,
            overdueCount: overdueTodos.length,
            todayTodoCount: todayTodos.length,
            pendingHabitsCount: pendingTodayHabits.length,
            catchupCount: catchupHabits.length,
            nextWeekEventsCount: nextWeekEvents.length,
            overdueInvoicesCount: overdueInvoices.length,
        },
    };
}

export function formatLifeSecretaryPlainText(report, mode = 'detailed') {
    if (!report) return '';
    const summaryLines = mode === 'simple'
        ? [report.summarySimple || report.intro]
        : (report.summaryDetailed || []).flatMap((blk) => [`${blk.title} :`, blk.text, '']);

    const lines = [
        `${report.meta.modalTitle.toUpperCase()} — ${report.dateTimeLabel}`,
        '',
        ...summaryLines,
    ];
    if (report.recommendedActions?.length > 0) {
        lines.push('', '• Priorités recommandées');
        report.recommendedActions.forEach((a) => lines.push(`- ${a.label}`));
    }
    lines.push(
        '',
        `• ${report.sections.agenda.title}`,
        ...report.sections.agenda.paragraphs,
        '',
        `• ${report.sections.tasks.title}`,
        ...report.sections.tasks.paragraphs,
        '',
        `• ${report.sections.habits.title}`,
        ...report.sections.habits.paragraphs,
        '',
        `• ${report.sections.finance.title}`,
        ...report.sections.finance.paragraphs
    );
    if (report.meta.isSunday) {
        lines.push(
            '',
            `• ${report.sections.weekPast.title}`,
            ...report.sections.weekPast.paragraphs,
            '',
            `• ${report.sections.weekNext.title}`,
            ...report.sections.weekNext.paragraphs
        );
    }
    return lines.join('\n');
}
