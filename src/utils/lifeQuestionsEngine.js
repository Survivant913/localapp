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
    formatMinutesHHMM,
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
    return dt.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' });
};

const formatTimeHM = (isoOrDate) => {
    const dt = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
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

const describeHorizon = (estBase) => {
    if (!estBase) return '';
    if (estBase.reached && estBase.date) {
        return `atteignable vers le ${formatFrDay(estBase.date)}`;
    }
    if (Number.isFinite(estBase.days) && estBase.days > 0) {
        const months = Math.max(1, Math.round(estBase.days / 30.4375));
        return `estimé dans environ ${months} mois`;
    }
    if (estBase.text && estBase.text.includes('IMPOSSIBLE')) {
        return 'revenus futurs actuels insuffisants';
    }
    return '';
};

export const QUESTION_CATEGORIES = [
    { id: 'favorites', label: 'Favoris' },
    { id: 'all', label: 'Toutes' },
    { id: 'agenda', label: 'Agenda & Dispos' },
    { id: 'finance', label: 'Finances & Planificateur' },
    { id: 'tasks', label: 'Tâches & Projets' },
    { id: 'habits', label: 'Habitudes' },
];

/**
 * Catalogue de questions pratiques avec réponse rédigée polie (`summaryText`),
 * chiffre/phrase forte (`headline`) et bloc visuel dédié (`visual`).
 */
export function generateLifeQuestionsCatalog({
    now = new Date(),
    data = {},
    user = null,
    isPrivacyMode = false,
} = {}) {
    const settings = data?.settings || {};
    const myId = data?.profile?.id || user?.id || null;
    const myEmail = normalizeEmail(data?.profile?.email || user?.email);

    const todayISO = toLocalISO(now);
    const tomorrowISO = addDaysISO(todayISO, 1);
    const [tY, tM, tD] = tomorrowISO.split('-').map(Number);
    const tomorrowDate = new Date(tY, tM - 1, tD, 12, 0, 0);
    const next7EndISO = addDaysISO(todayISO, 7);
    const next15EndISO = addDaysISO(todayISO, 15);
    const next30EndISO = addDaysISO(todayISO, 30);
    const last30StartISO = addDaysISO(todayISO, -29);

    const [yNow, mNow, dNow] = todayISO.split('-').map(Number);
    const daysInMonth = yNow && mNow ? new Date(yNow, mNow, 0).getDate() : 30;
    const daysLeftInMonth = Math.max(1, daysInMonth - (dNow || 1) + 1);
    const monthPrefix = todayISO.slice(0, 7);
    const monthEndISO = toISODate(new Date(yNow, mNow || 1, 0));

    const dayIdxMon0 = (now.getDay() + 6) % 7;
    const weekStartISO = addDaysISO(todayISO, -dayIdxMon0);
    const weekEndISO = addDaysISO(weekStartISO, 6);
    const prevWeekStartISO = addDaysISO(weekStartISO, -7);
    const prevWeekEndISO = addDaysISO(weekStartISO, -1);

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
    const safetyBases = budgetConfig.safetyBases || settings?.safetyBases || budget.planner?.safetyBases || {};

    // --- 1. FINANCES, COMPTES & PLANIFICATEUR ---
    const currentBalance = calculateTotalBalance(accessibleAccounts, transactions, budgetConfig.hiddenAccounts, 'ALL', todayISO);
    const globalSafety = calculateSafetyBase(safetyBases, accessibleAccounts, budgetConfig.hiddenAccounts, 'ALL');

    const accountStats = visibleAccounts.map((acc) => {
        const bal = calculateAccountBalance(transactions, acc.id, todayISO);
        const secu = Number(safetyBases?.[String(acc.id)] ?? acc.safetyBase ?? 0);
        const margin = bal - secu;
        return {
            id: acc.id,
            name: acc.name || 'Compte',
            bal,
            secu,
            margin,
            pctAboveSecu: bal > 0 && secu > 0 ? Math.min(100, Math.round((bal / secu) * 100)) : 100,
        };
    }).sort((a, b) => b.margin - a.margin);

    let todaySpent = 0;
    let monthSpent = 0;
    let monthIncome = 0;
    let last30Spent = 0;
    const activeSpendDays30 = new Set();
    let weekSpent = 0;
    let prevWeekSpent = 0;
    const weekByCat = new Map();

    transactions.forEach((tx) => {
        if (!tx || tx.archived || isTransferTx(tx)) return;
        const acc = String(tx.accountId || tx.account_id || '');
        if (visibleAccSet.size > 0 && !visibleAccSet.has(acc)) return;
        const d = toISODate(tx.date);
        if (!d || d > todayISO) return;
        const amt = Math.abs(parseFloat(String(tx.amount || 0).replace(',', '.')) || 0);
        if (amt <= 0) return;
        const isExp = tx.type === 'expense';
        const isInc = tx.type === 'income';

        if (d === todayISO && isExp) todaySpent += amt;
        if (d.startsWith(monthPrefix)) {
            if (isExp) monthSpent += amt;
            else if (isInc) monthIncome += amt;
        }
        if (isExp && d >= last30StartISO && d < todayISO) {
            last30Spent += amt;
            activeSpendDays30.add(d);
        }
        if (isExp && d >= weekStartISO && d <= weekEndISO) {
            weekSpent += amt;
            const cat = resolveCategoryLabel(tx.category, 'expense');
            weekByCat.set(cat, (weekByCat.get(cat) || 0) + amt);
        } else if (isExp && d >= prevWeekStartISO && d <= prevWeekEndISO) {
            prevWeekSpent += amt;
        }
    });
    const avgDaily30d = last30Spent / Math.max(1, Math.min(29, activeSpendDays30.size || 29));
    const topWeekCats = [...weekByCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);

    const simulateWindow = (endISO) => {
        if (endISO <= todayISO) return { income: 0, expense: 0, items: [] };
        const startISO = addDaysISO(todayISO, 1);
        const flows = getSimulatedFutureFlows(
            budget.scheduled || [],
            budget.recurring || [],
            budgetConfig.recurringMeta,
            accessibleAccounts,
            budgetConfig.hiddenAccounts,
            startISO,
            endISO,
            'ALL'
        );
        let income = 0;
        let expense = 0;
        const items = flows.map((f) => ({
            date: f.date,
            label: f.description || f.label || (f.impact > 0 ? 'Entrée prévue' : 'Sortie prévue'),
            impact: f.impact,
        }));
        flows.forEach((f) => {
            if (f.impact > 0) income += f.impact;
            else if (f.impact < 0) expense += Math.abs(f.impact);
        });
        transactions.forEach((tx) => {
            if (!tx || tx.archived || isTransferTx(tx)) return;
            const acc = String(tx.accountId || tx.account_id || '');
            if (visibleAccSet.size > 0 && !visibleAccSet.has(acc)) return;
            const d = toISODate(tx.date);
            if (!d || d < startISO || d > endISO) return;
            const amt = Math.abs(parseFloat(String(tx.amount || 0).replace(',', '.')) || 0);
            if (amt <= 0) return;
            const impact = tx.type === 'income' ? amt : -amt;
            items.push({ date: d, label: tx.description || 'Opération planifiée', impact });
            if (tx.type === 'income') income += amt;
            else if (tx.type === 'expense') expense += amt;
        });
        items.sort((a, b) => a.date.localeCompare(b.date));
        return { income, expense, items };
    };

    const sim15 = simulateWindow(next15EndISO);
    const sim30 = simulateWindow(next30EndISO);
    const balance30d = currentBalance + sim30.income - sim30.expense;
    const simEom = simulateWindow(monthEndISO);
    const balanceEom = currentBalance + simEom.income - simEom.expense;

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
    const plannerCards = plannerState.cards || [];
    const readyPlanner = plannerCards.filter((c) => c.isComplete && c.item);
    const pendingPlanner = plannerCards.filter((c) => !c.isComplete && c.item);
    const nextGoal = pendingPlanner[0] || null;

    const openInvoices = (Array.isArray(data?.invoices) ? data.invoices : []).filter(
        (inv) => inv && (!inv.user_id || !myId || String(inv.user_id) === String(myId)) && inv.status !== 'Paid' && inv.status !== 'Draft'
    );
    const overdueInvoices = openInvoices.filter((inv) => {
        const due = parseStrictISODate(inv.dueDate) || parseStrictISODate(inv.due_date);
        return Boolean(due && due < todayISO);
    });

    // --- 2. AGENDA ---
    const availabilityConfig = normalizeAvailabilitySettings({ ...(data?.profile?.settings || {}), ...settings });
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
    const next7Events = [];
    validEvents.forEach((ev) => {
        const dt = new Date(ev.start_time);
        if (Number.isNaN(dt.getTime())) return;
        const iso = toLocalISO(dt);
        if (iso > todayISO && iso <= next7EndISO) next7Events.push({ ...ev, dateISO: iso });
    });
    next7Events.sort((a, b) => new Date(a.start_time) - new Date(b.start_time));

    const todayAllDayEvents = todayAvail.allDayEventsOnDay;
    const tomorrowAllDayEvents = tomorrowAvail.allDayEventsOnDay;
    const todayFreeSlots = todayAvail.freeSlots;
    const tomorrowFreeSlots = tomorrowAvail.freeSlots;
    const todayFreeMinutes = todayAvail.totalFreeMinutes;
    const tomorrowFreeMinutes = tomorrowAvail.totalFreeMinutes;

    // --- 3. TÂCHES & PROJETS ---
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
    const next7Todos = [];
    const highBacklog = [];
    openTodos.forEach((t) => {
        const dl = parseStrictISODate(t.deadline) || parseStrictISODate(t.scheduled_date);
        if (dl) {
            if (dl < todayISO) overdueTodos.push(t);
            else if (dl === todayISO) todayTodos.push(t);
            else if (dl === tomorrowISO) tomorrowTodos.push(t);
            if (dl > todayISO && dl <= next7EndISO) next7Todos.push({ ...t, dl });
        } else if (t.priority === 'high') {
            highBacklog.push(t);
        }
    });
    const urgentWorkMinutes = [...overdueTodos, ...todayTodos]
        .reduce((s, t) => s + (Number(t.duration_minutes) > 0 ? Number(t.duration_minutes) : 30), 0);

    const projectShares = data?.project_shares || [];
    const activeProjects = [];
    const urgentStepsList = [];
    (Array.isArray(data?.projects) ? data.projects : [])
        .filter((p) => p && !isProjectFinished(p) && hasProjectAccess({ project: p, currentUserId: myId, currentEmail: myEmail, projectShares }))
        .forEach((pr) => {
            const dl = parseStrictISODate(pr.deadline);
            const prog = Number.isFinite(Number(pr.progress)) && (pr.objectives || []).length === 0
                ? Math.round(Number(pr.progress))
                : calculateProjectProgress(pr.objectives || []);
            const nextStep = getNextProjectStep(pr);
            flattenProjectSteps(pr.objectives || []).forEach((st) => {
                if (!st || st.completed || !st.dueDate) return;
                const d = parseStrictISODate(st.dueDate);
                if (d && d <= next7EndISO) {
                    urgentStepsList.push({
                        projectTitle: pr.title || 'Projet',
                        stepTitle: st.displayText || st.title || 'Étape',
                        dueISO: d,
                        isLate: d < todayISO,
                    });
                }
            });
            activeProjects.push({
                id: pr.id,
                title: pr.title || 'Sans titre',
                dl,
                prog,
                nextStepTitle: nextStep?.displayText || nextStep?.title || null,
            });
        });
    urgentStepsList.sort((a, b) => a.dueISO.localeCompare(b.dueISO));

    // --- 4. HABITUDES ---
    const habits = (Array.isArray(data?.habits) ? data.habits : []).filter((h) => h && !h.is_archived);
    const tomorrowHabitsSum = computeWeeklySummary(habits, null, tomorrowDate, now, {
        globalStartDate: settings?.habit_global_start_date || '',
    });
    const dueTomorrowHabits = tomorrowHabitsSum.evaluations.filter((ev) => ev.isDueOnTarget);

    let weekDue = 0;
    let weekDone = 0;
    const habitWeekStats = new Map();
    for (let dOff = 0; dOff <= dayIdxMon0; dOff++) {
        const dIso = addDaysISO(weekStartISO, dOff);
        const [yy, mm, dd] = dIso.split('-').map(Number);
        const daySum = computeWeeklySummary(habits, null, new Date(yy, mm - 1, dd, 12, 0, 0), now, {
            globalStartDate: settings?.habit_global_start_date || '',
        });
        const dueD = daySum.evaluations.filter((ev) => ev.isDueOnTarget);
        weekDue += dueD.length;
        dueD.forEach((ev) => {
            const name = ev.habit?.name || 'Habitude';
            const rec = habitWeekStats.get(name) || { due: 0, done: 0 };
            rec.due += 1;
            if (ev.habit?.history?.some((h) => toLocalISO(h) === dIso)) {
                weekDone += 1;
                rec.done += 1;
            }
            habitWeekStats.set(name, rec);
        });
    }
    const weekHabitRate = weekDue > 0 ? Math.round((weekDone / weekDue) * 100) : null;
    const bestHabitStreak = habits
        .map((h) => ({ name: h.name, streak: calculateHabitStreak(h, null, now, { globalStartDate: settings?.habit_global_start_date || '' }) }))
        .sort((a, b) => b.streak - a.streak)[0] || null;
    const habitWeekList = [...habitWeekStats.entries()]
        .map(([name, s]) => ({
            name,
            due: s.due,
            done: s.done,
            pct: s.due > 0 ? Math.round((s.done / s.due) * 100) : 100,
        }))
        .sort((a, b) => a.pct - b.pct);

    // --- CATALOGUE VISUEL (21 QUESTIONS) ---
    return [
        // AGENDA
        {
            id: 'tomorrow_planning',
            category: 'agenda',
            categoryLabel: 'Agenda & Dispos',
            question: 'Quel est mon planning de demain ?',
            summaryText: tomorrowEvents.length > 0
                ? `Demain ${formatFrDay(tomorrowISO)}, vous avez ${tomorrowEvents.length} rendez-vous prévu${tomorrowEvents.length > 1 ? 's' : ''}, à commencer par « ${tomorrowEvents[0].title || 'Sans titre'} »${tomorrowEvents[0].is_all_day ? ' sur la journée' : (eventSpansNextDay(tomorrowEvents[0]) ? ` de ${formatTimeHM(tomorrowEvents[0].start_time)} à ${formatTimeHM(tomorrowEvents[0].end_time)}` : ` à ${formatTimeHM(tomorrowEvents[0].start_time)}`)}${tomorrowTodos.length > 0 ? `, ainsi que ${tomorrowTodos.length} tâche${tomorrowTodos.length > 1 ? 's' : ''} à échéance` : ''}.`
                : `Demain ${formatFrDay(tomorrowISO)}, votre agenda est entièrement dégagé${tomorrowTodos.length > 0 ? ` avec seulement ${tomorrowTodos.length} tâche${tomorrowTodos.length > 1 ? 's' : ''} à traiter` : ''}.`,
            headline: tomorrowEvents.length > 0
                ? `${tomorrowEvents.length} rendez-vous prévu${tomorrowEvents.length > 1 ? 's' : ''} demain.`
                : 'Agenda de demain libre.',
            visual: {
                type: 'timeline',
                items: [
                    ...tomorrowEvents.map((ev) => ({
                        time: ev.is_all_day ? 'Journée' : `${formatTimeHM(ev.start_time)}${ev.end_time ? ` → ${formatTimeHM(ev.end_time)}` : ''}`,
                        title: ev.title || 'Sans titre',
                        tag: 'Agenda',
                        tone: 'blue',
                    })),
                    ...tomorrowTodos.map((t) => {
                        const rawSched = t.scheduled_date ? String(t.scheduled_date) : '';
                        let timeLbl = 'Échéance';
                        if (rawSched.includes('T')) {
                            const st = new Date(rawSched);
                            if (!Number.isNaN(st.getTime())) {
                                const dur = Math.max(15, Number(t.duration_minutes) || 60);
                                timeLbl = `${formatTimeHM(st)} → ${formatTimeHM(new Date(st.getTime() + dur * 60000))}`;
                            }
                        }
                        return {
                            time: timeLbl,
                            title: t.text || 'Tâche',
                            tag: 'Tâche',
                            tone: 'amber',
                        };
                    }),
                ],
            },
            details: tomorrowEvents.length === 0 && tomorrowTodos.length === 0
                ? ['Aucun rendez-vous ni tâche programmés pour demain.']
                : [],
            view: 'planning',
            actionLabel: 'Ouvrir l’Agenda',
        },
        {
            id: 'tomorrow_availability',
            category: 'agenda',
            categoryLabel: 'Agenda & Dispos',
            question: 'Quelles sont mes disponibilités demain ?',
            summaryText: tomorrowFreeSlots.length > 0
                ? `Demain, vous disposez de ${formatDurationMin(tomorrowFreeMinutes)} libres (${tomorrowAvail.bounds.label}) réparties sur ${tomorrowFreeSlots.length} créneau${tomorrowFreeSlots.length > 1 ? 'x' : ''} : ${formatFreeSlotsSummary(tomorrowFreeSlots, { maxSlots: 6, dayEndMs: tomorrowAvail.dayEndMs })}${tomorrowAllDayEvents.length > 0 ? ` (note : événement journée « ${tomorrowAllDayEvents[0].title || 'Sans titre'} »)` : ''}.`
                : `Demain, tous vos créneaux horaires ${tomorrowAvail.bounds.label} sont déjà pris par votre planning.`,
            headline: tomorrowFreeSlots.length > 0
                ? `${formatDurationMin(tomorrowFreeMinutes)} libres demain (${tomorrowAvail.bounds.shortLabel}).`
                : `Aucun créneau libre demain (${tomorrowAvail.bounds.shortLabel}).`,
            visual: {
                type: 'timeline',
                items: tomorrowFreeSlots.map((sl, i) => ({
                    time: `${formatTimeHM(sl.start)} → ${formatSlotEndHM(sl.end, tomorrowAvail.dayEndMs)}`,
                    title: `Créneau disponible n°${i + 1}`,
                    tag: formatDurationMin(sl.minutes),
                    tone: 'emerald',
                })),
            },
            details: [
                ...(tomorrowAllDayEvents.length > 0
                    ? [`Événement journée entière demain : ${tomorrowAllDayEvents.map((e) => `« ${e.title || 'Sans titre'} »`).join(', ')}.`]
                    : []),
                ...(tomorrowAvail.carryOverEventsOnDay?.length > 0
                    ? [`Suite d’événement commencé la veille : ${tomorrowAvail.carryOverEventsOnDay.map((e) => `« ${e.title || 'Sans titre'} » (jusqu’à ${formatTimeHM(e.end_time)})`).join(', ')}.`]
                    : []),
                ...(tomorrowAvail.timedTodosOnDay.length > 0
                    ? [`Tâches bloquées à heure fixe demain : ${tomorrowAvail.timedTodosOnDay.map((t) => `« ${t.text || 'Tâche'} » (${formatTimeHM(t.startDate)}→${formatTimeHM(t.endDate)})`).join(', ')}.`]
                    : []),
                ...(tomorrowFreeSlots.length === 0 ? [`Aucun intervalle libre d’au moins ${tomorrowAvail.bounds.minSlotMinutes} minutes trouvé ${tomorrowAvail.bounds.label}.`] : []),
            ],
            highlights: tomorrowFreeSlots.map((sl) => ({
                label: `${formatTimeHM(sl.start)} → ${formatSlotEndHM(sl.end, tomorrowAvail.dayEndMs)}`,
                badge: formatDurationMin(sl.minutes),
                tone: 'emerald',
            })),
            view: 'planning',
            actionLabel: 'Planifier demain',
        },
        {
            id: 'today_availability',
            category: 'agenda',
            categoryLabel: 'Agenda & Dispos',
            question: 'Quand suis-je libre aujourd’hui ?',
            summaryText: todayFreeSlots.length > 0
                ? `${todayAvail.bounds.mode === 'all_day' ? 'Jusqu’à 24h00' : `D’ici ${formatMinutesHHMM(todayAvail.bounds.endMin, 'h', true)}`} (${todayAvail.bounds.shortLabel}), vous avez encore ${formatDurationMin(todayFreeMinutes)} libres sur ${todayFreeSlots.length} créneau${todayFreeSlots.length > 1 ? 'x' : ''} : ${formatFreeSlotsSummary(todayFreeSlots, { maxSlots: 6, dayEndMs: todayAvail.dayEndMs })}.`
                : todayAvail.windowExpired
                    ? `Votre plage de disponibilité du jour (${todayAvail.bounds.shortLabel}) est terminée.`
                    : `Vous n’avez plus de créneau libre d’au moins ${todayAvail.bounds.minSlotMinutes} minutes ${todayAvail.bounds.label} aujourd’hui.`,
            headline: todayFreeSlots.length > 0
                ? `${formatDurationMin(todayFreeMinutes)} encore disponibles aujourd’hui (${todayAvail.bounds.shortLabel}).`
                : 'Plage du jour complète ou terminée.',
            visual: {
                type: 'timeline',
                items: todayFreeSlots.map((sl, i) => ({
                    time: formatAvailabilitySlotRange(sl, todayAvail.dayEndMs).replace('–', ' → '),
                    title: `Plage libre n°${i + 1}`,
                    tag: formatDurationMin(sl.minutes),
                    tone: 'blue',
                })),
            },
            details: [
                ...(todayAllDayEvents.length > 0
                    ? [`Événement journée entière aujourd’hui : ${todayAllDayEvents.map((e) => `« ${e.title || 'Sans titre'} »`).join(', ')}.`]
                    : []),
                ...(todayAvail.carryOverEventsOnDay?.length > 0
                    ? [`Suite d’événement commencé la veille : ${todayAvail.carryOverEventsOnDay.map((e) => `« ${e.title || 'Sans titre'} » (jusqu’à ${formatTimeHM(e.end_time)})`).join(', ')}.`]
                    : []),
                ...(todayAvail.timedTodosOnDay.length > 0
                    ? [`Tâches bloquées à heure fixe aujourd’hui : ${todayAvail.timedTodosOnDay.map((t) => `« ${t.text || 'Tâche'} » (${formatTimeHM(t.startDate)}→${formatTimeHM(t.endDate)})`).join(', ')}.`]
                    : []),
            ],
            view: 'planning',
            actionLabel: 'Ouvrir la journée',
        },
        {
            id: 'next_7_days',
            category: 'agenda',
            categoryLabel: 'Agenda & Dispos',
            question: 'À quoi ressemblent mes 7 prochains jours ?',
            summaryText: `Sur les 7 prochains jours, vous avez ${next7Events.length} rendez-vous agendé${next7Events.length > 1 ? 's' : ''} et ${next7Todos.length} échéance${next7Todos.length > 1 ? 's' : ''} de tâches${urgentStepsList.length > 0 ? `, plus ${urgentStepsList.length} étape${urgentStepsList.length > 1 ? 's' : ''} projet à boucler` : ''}.`,
            headline: `${next7Events.length} RDV · ${next7Todos.length} tâches sur 7 jours.`,
            visual: {
                type: 'timeline',
                items: [
                    ...next7Events.slice(0, 5).map((e) => ({
                        time: `${formatFrDay(e.dateISO)} · ${e.is_all_day ? 'Journée' : formatTimeHM(e.start_time)}`,
                        title: e.title || 'Sans titre',
                        tag: 'RDV',
                        tone: 'blue',
                    })),
                    ...next7Todos.slice(0, 4).map((t) => ({
                        time: formatFrDay(t.dl),
                        title: t.text || 'Tâche',
                        tag: 'Tâche',
                        tone: 'amber',
                    })),
                ],
            },
            details: next7Events.length === 0 && next7Todos.length === 0
                ? ['Semaine à venir particulièrement calme dans votre planning et vos tâches.']
                : [],
            view: 'planning',
            actionLabel: 'Voir la semaine',
        },

        // PLANIFICATEUR & FINANCES
        {
            id: 'planner_ready_now',
            category: 'finance',
            categoryLabel: 'Finances & Planificateur',
            question: 'Quelles envies d’achat puis-je m’offrir dès maintenant ?',
            summaryText: readyPlanner.length > 0
                ? `Bonne nouvelle : ${readyPlanner.length} envie${readyPlanner.length > 1 ? 's' : ''} du Planificateur ${readyPlanner.length > 1 ? 'sont dès maintenant finançables' : 'est dès maintenant finançable'} sans toucher à votre base de sécurité (${readyPlanner.slice(0, 2).map((c) => `« ${c.item.name} » à ${formatEuroTxt(c.targetCost, isPrivacyMode)}`).join(', ')}).`
                : nextGoal
                    ? `Aucune envie n’est encore intégralement finançable aujourd’hui : la plus proche est « ${nextGoal.item.name} », pour laquelle il manque ${formatEuroTxt(nextGoal.missing, isPrivacyMode)}.`
                    : 'Vous n’avez encore ajouté aucune envie d’achat dans votre Planificateur.',
            headline: readyPlanner.length > 0
                ? `${readyPlanner.length} envie${readyPlanner.length > 1 ? 's' : ''} achetable${readyPlanner.length > 1 ? 's' : ''} immédiatement.`
                : 'Aucune envie encore prête à 100%.',
            visual: {
                type: 'bars',
                items: (readyPlanner.length > 0 ? readyPlanner : pendingPlanner.slice(0, 4)).slice(0, 5).map((c) => ({
                    label: c.item?.name || 'Envie',
                    pct: Math.round(c.pct),
                    valueText: `${formatEuroTxt(c.allocated, isPrivacyMode)} / ${formatEuroTxt(c.targetCost, isPrivacyMode)}`,
                    badge: c.isComplete ? 'Finançable' : `Reste ${formatEuroTxt(c.missing, isPrivacyMode)}`,
                    tone: c.isComplete ? 'emerald' : 'amber',
                    sub: c.accName ? `Compte : ${c.accName}` : '',
                })),
            },
            details: readyPlanner.length > 0 && pendingPlanner.length > 0
                ? [`Prochaine envie en attente ensuite : « ${pendingPlanner[0].item.name} » (${formatEuroTxt(pendingPlanner[0].missing, isPrivacyMode)} manquants).`]
                : [],
            view: 'budget',
            actionLabel: 'Ouvrir le Planificateur',
        },
        {
            id: 'planner_next_eta',
            category: 'finance',
            categoryLabel: 'Finances & Planificateur',
            question: 'Quand pourrai-je acheter ma prochaine envie du Planificateur ?',
            summaryText: nextGoal
                ? `Pour votre prochaine envie « ${nextGoal.item.name} » (${formatEuroTxt(nextGoal.targetCost, isPrivacyMode)}), vous avez réuni ${formatEuroTxt(nextGoal.allocated, isPrivacyMode)} (${Math.round(nextGoal.pct)}%) et il reste ${formatEuroTxt(nextGoal.missing, isPrivacyMode)} à économiser${describeHorizon(nextGoal.estBase) ? ` (${describeHorizon(nextGoal.estBase)})` : ''}.`
                : readyPlanner.length > 0
                    ? `Toutes vos envies enregistrées (${readyPlanner.length}) sont déjà prêtes à être financées sans attendre.`
                    : 'Ajoutez une envie d’achat dans votre Planificateur pour obtenir son estimation de date.',
            headline: nextGoal
                ? `Reste ${formatEuroTxt(nextGoal.missing, isPrivacyMode)} pour « ${nextGoal.item.name} ».`
                : readyPlanner.length > 0
                    ? 'Toutes vos envies sont déjà atteintes.'
                    : 'Aucune envie en cours.',
            visual: nextGoal
                ? {
                    type: 'metrics',
                    items: [
                        { label: 'Réuni', value: formatEuroTxt(nextGoal.allocated, isPrivacyMode), sub: `${Math.round(nextGoal.pct)}% de l’objectif`, tone: 'blue' },
                        { label: 'Reste à économiser', value: formatEuroTxt(nextGoal.missing, isPrivacyMode), sub: `Objectif : ${formatEuroTxt(nextGoal.targetCost, isPrivacyMode)}`, tone: 'amber' },
                        { label: 'Horizon', value: nextGoal.estBase?.date ? formatFrDay(nextGoal.estBase.date) : (nextGoal.estBase?.days && Number.isFinite(nextGoal.estBase.days) ? `~${Math.max(1, Math.round(nextGoal.estBase.days / 30.4))} mois` : 'À ajuster'), sub: nextGoal.estBase?.reached ? 'Sur vos flux actuels' : 'Selon prévisions', tone: nextGoal.estBase?.reached ? 'emerald' : 'rose' },
                    ],
                }
                : undefined,
            details: nextGoal?.estBase?.text ? [nextGoal.estBase.text] : [],
            view: 'budget',
            actionLabel: 'Simuler dans Planificateur',
        },
        {
            id: 'planner_progress',
            category: 'finance',
            categoryLabel: 'Finances & Planificateur',
            question: 'Combien reste-t-il au total pour mes envies du Planificateur ?',
            summaryText: plannerCards.length > 0
                ? `Sur vos ${plannerCards.length} envie${plannerCards.length > 1 ? 's' : ''} suivies, ${readyPlanner.length} ${readyPlanner.length > 1 ? 'sont prêtes' : 'est prête'} et il reste ${formatEuroTxt(pendingPlanner.reduce((s, c) => s + c.missing, 0), isPrivacyMode)} cumulés à réunir pour financer les ${pendingPlanner.length} suivante${pendingPlanner.length > 1 ? 's' : ''}.`
                : 'Aucune envie configurée dans le Planificateur pour le moment.',
            headline: plannerCards.length > 0
                ? `${readyPlanner.length}/${plannerCards.length} prête(s) · ${formatEuroTxt(pendingPlanner.reduce((s, c) => s + c.missing, 0), isPrivacyMode)} restants.`
                : 'Planificateur vide.',
            visual: {
                type: 'bars',
                items: plannerCards.slice(0, 6).map((c) => ({
                    label: c.item?.name || 'Envie',
                    pct: Math.round(c.pct),
                    valueText: `${formatEuroTxt(c.allocated, isPrivacyMode)} / ${formatEuroTxt(c.targetCost, isPrivacyMode)}`,
                    badge: c.isComplete ? 'Prêt' : `-${formatEuroTxt(c.missing, isPrivacyMode)}`,
                    tone: c.isComplete ? 'emerald' : 'indigo',
                    sub: !c.isComplete ? describeHorizon(c.estBase) : '',
                })),
            },
            details: plannerCards.length > 0
                ? plannerCards.map((c) => (
                    c.isComplete
                        ? `« ${c.item?.name} » (${formatEuroTxt(c.targetCost, isPrivacyMode)}) : finançable dès maintenant.`
                        : `« ${c.item?.name} » : reste ${formatEuroTxt(c.missing, isPrivacyMode)} (${Math.round(c.pct)}% réunis).`
                ))
                : [],
            view: 'budget',
            actionLabel: 'Ouvrir le Planificateur',
        },
        {
            id: 'balance_30d',
            category: 'finance',
            categoryLabel: 'Finances & Planificateur',
            question: 'Quel sera mon solde dans 30 jours ?',
            summaryText: `D’ici 30 jours (le ${formatFrDay(next30EndISO)}), votre trésorerie globale devrait s’établir autour de ${formatEuroTxt(balance30d, isPrivacyMode)}, compte tenu de ${formatEuroTxt(sim30.income, isPrivacyMode)} d’entrées et ${formatEuroTxt(sim30.expense, isPrivacyMode)} de sorties déjà prévues.`,
            headline: `Projection dans 30 jours (${formatFrDay(next30EndISO)}) : ${formatEuroTxt(balance30d, isPrivacyMode)}.`,
            visual: {
                type: 'metrics',
                items: [
                    { label: 'Solde actuel', value: formatEuroTxt(currentBalance, isPrivacyMode), sub: `${visibleAccounts.length} compte(s) actif(s)`, tone: 'blue' },
                    { label: 'Flux prévus (30j)', value: formatEuroTxt(sim30.income - sim30.expense, isPrivacyMode, true), sub: `+${formatEuroTxt(sim30.income, isPrivacyMode)} / -${formatEuroTxt(sim30.expense, isPrivacyMode)}`, tone: sim30.income - sim30.expense >= 0 ? 'emerald' : 'amber' },
                    { label: 'Dans 30 jours', value: formatEuroTxt(balance30d, isPrivacyMode), sub: `Base sécu : ${formatEuroTxt(globalSafety, isPrivacyMode)}`, tone: balance30d >= globalSafety ? 'emerald' : 'rose' },
                ],
            },
            details: [
                `${sim30.items.length} opération${sim30.items.length > 1 ? 's' : ''} planifiée${sim30.items.length > 1 ? 's' : ''} ou récurrente${sim30.items.length > 1 ? 's' : ''} intégrée${sim30.items.length > 1 ? 's' : ''} au calcul sur les 30 prochains jours.`,
            ],
            view: 'budget',
            actionLabel: 'Ouvrir Budget & Finance',
        },
        {
            id: 'balance_eom',
            category: 'finance',
            categoryLabel: 'Finances & Planificateur',
            question: 'Quel sera mon solde en fin de mois ?',
            summaryText: `Sur vos opérations récurrentes et planifiées jusqu’au ${formatFrDay(monthEndISO)}, votre solde estimé en fin de mois ressort à ${formatEuroTxt(balanceEom, isPrivacyMode)}.`,
            headline: `Fin de mois estimée : ${formatEuroTxt(balanceEom, isPrivacyMode)}.`,
            visual: {
                type: 'metrics',
                items: [
                    { label: 'Actuel', value: formatEuroTxt(currentBalance, isPrivacyMode), sub: 'Aujourd’hui', tone: 'blue' },
                    { label: 'Impact restant', value: formatEuroTxt(simEom.income - simEom.expense, isPrivacyMode, true), sub: `${simEom.items.length} flux à venir`, tone: simEom.income - simEom.expense >= 0 ? 'emerald' : 'amber' },
                    { label: 'Fin de mois', value: formatEuroTxt(balanceEom, isPrivacyMode), sub: formatFrDay(monthEndISO), tone: balanceEom >= 0 ? 'emerald' : 'rose' },
                ],
            },
            details: [],
            view: 'budget',
            actionLabel: 'Voir la trésorerie',
        },
        {
            id: 'upcoming_flows_15d',
            category: 'finance',
            categoryLabel: 'Finances & Planificateur',
            question: 'Quels prélèvements et revenus arrivent sous 15 jours ?',
            summaryText: sim15.items.length > 0
                ? `Sur les 15 prochains jours, ${sim15.items.length} mouvement${sim15.items.length > 1 ? 's sont attendus' : ' est attendu'} (${formatEuroTxt(sim15.income, isPrivacyMode)} d’entrées et ${formatEuroTxt(sim15.expense, isPrivacyMode)} de sorties, soit un net de ${formatEuroTxt(sim15.income - sim15.expense, isPrivacyMode, true)}).`
                : 'Aucune opération récurrente ou échéance prévue dans les 15 prochains jours.',
            headline: `${sim15.items.length} opération(s) prévue(s) · Net ${formatEuroTxt(sim15.income - sim15.expense, isPrivacyMode, true)}.`,
            visual: {
                type: 'timeline',
                items: sim15.items.slice(0, 7).map((it) => ({
                    time: formatFrDay(it.date),
                    title: it.label,
                    tag: formatEuroTxt(it.impact, isPrivacyMode, true),
                    tone: it.impact >= 0 ? 'emerald' : 'rose',
                })),
            },
            details: sim15.items.length === 0 ? ['Aucun prélèvement ou revenu programmé d’ici 15 jours.'] : [],
            view: 'budget',
            actionLabel: 'Voir les récurrences',
        },
        {
            id: 'accounts_overview',
            category: 'finance',
            categoryLabel: 'Finances & Planificateur',
            question: 'Quel compte a le plus ou le moins de marge disponible ?',
            summaryText: accountStats.length > 0
                ? `Votre compte avec le plus de marge libre est « ${accountStats[0].name} » (${formatEuroTxt(accountStats[0].bal, isPrivacyMode)}${accountStats[0].secu > 0 ? `, soit ${formatEuroTxt(accountStats[0].margin, isPrivacyMode, true)} par rapport à sa base de sécurité` : ''}).`
                : 'Aucun compte visible n’est configuré.',
            headline: accountStats.length > 0
                ? `Marge max sur « ${accountStats[0].name} » (${formatEuroTxt(accountStats[0].bal, isPrivacyMode)}).`
                : 'Aucun compte.',
            visual: {
                type: 'bars',
                items: accountStats.slice(0, 6).map((a) => ({
                    label: a.name,
                    pct: a.pctAboveSecu,
                    valueText: formatEuroTxt(a.bal, isPrivacyMode),
                    badge: a.secu > 0 ? (a.margin < 0 ? `Sous seuil (${formatEuroTxt(a.margin, isPrivacyMode)})` : `+${formatEuroTxt(a.margin, isPrivacyMode)} marge`) : 'Libre',
                    tone: a.margin < 0 ? 'rose' : 'emerald',
                    sub: a.secu > 0 ? `Base sécurité : ${formatEuroTxt(a.secu, isPrivacyMode)}` : '',
                })),
            },
            details: [],
            view: 'budget',
            actionLabel: 'Voir mes comptes',
        },
        {
            id: 'daily_spend_rhythm',
            category: 'finance',
            categoryLabel: 'Finances & Planificateur',
            question: 'Quel est mon rythme de dépenses par jour ce mois ?',
            summaryText: `Sur les 30 derniers jours, vous dépensez en moyenne ${formatEuroTxt(avgDaily30d, isPrivacyMode)} par jour${todaySpent > 0 ? ` (aujourd’hui : ${formatEuroTxt(todaySpent, isPrivacyMode)})` : ''}. Ce mois-ci, ${formatEuroTxt(monthSpent, isPrivacyMode)} sont déjà sortis pour ${formatEuroTxt(monthIncome, isPrivacyMode)} encaissés.`,
            headline: `Moyenne 30j : ${formatEuroTxt(avgDaily30d, isPrivacyMode)}/j · Mois : ${formatEuroTxt(monthSpent, isPrivacyMode)}.`,
            visual: {
                type: 'metrics',
                items: [
                    { label: 'Aujourd’hui', value: formatEuroTxt(todaySpent, isPrivacyMode), sub: todaySpent > avgDaily30d * 1.4 && avgDaily30d >= 5 ? 'Au-dessus moyenne' : 'Dans le rythme', tone: todaySpent > avgDaily30d * 1.4 && avgDaily30d >= 5 ? 'amber' : 'blue' },
                    { label: 'Moyenne 30 jours', value: `${formatEuroTxt(avgDaily30d, isPrivacyMode)}/j`, sub: `${activeSpendDays30.size || 0} jours actifs`, tone: 'blue' },
                    { label: 'Solde du mois', value: formatEuroTxt(monthIncome - monthSpent, isPrivacyMode, true), sub: `Il reste ${daysLeftInMonth}j ce mois`, tone: monthIncome >= monthSpent ? 'emerald' : 'rose' },
                ],
            },
            details: [],
            view: 'budget',
            actionLabel: 'Analyser le budget',
        },
        {
            id: 'week_spend_compare',
            category: 'finance',
            categoryLabel: 'Finances & Planificateur',
            question: 'Combien ai-je dépensé cette semaine vs la semaine dernière ?',
            summaryText: `Depuis lundi, vos dépenses s’élèvent à ${formatEuroTxt(weekSpent, isPrivacyMode)}${prevWeekSpent > 0 ? `, contre ${formatEuroTxt(prevWeekSpent, isPrivacyMode)} la semaine précédente` : ''}${topWeekCats[0] ? `, avec « ${topWeekCats[0][0]} » comme premier poste` : ''}.`,
            headline: `Cette semaine : ${formatEuroTxt(weekSpent, isPrivacyMode)} · S-1 : ${formatEuroTxt(prevWeekSpent, isPrivacyMode)}.`,
            visual: {
                type: 'metrics',
                items: [
                    { label: 'Cette semaine', value: formatEuroTxt(weekSpent, isPrivacyMode), sub: 'Depuis lundi', tone: 'blue' },
                    { label: 'Semaine dernière', value: formatEuroTxt(prevWeekSpent, isPrivacyMode), sub: '7 jours précédents', tone: 'blue' },
                    { label: 'Variation', value: prevWeekSpent > 0 ? `${Math.round(((weekSpent - prevWeekSpent) / prevWeekSpent) * 100) > 0 ? '+' : ''}${Math.round(((weekSpent - prevWeekSpent) / prevWeekSpent) * 100)}%` : '—', sub: topWeekCats[0] ? `Top : ${topWeekCats[0][0]}` : 'Comparatif', tone: prevWeekSpent > 0 && weekSpent <= prevWeekSpent ? 'emerald' : 'amber' },
                ],
            },
            details: topWeekCats.map(([c, v]) => `${c} : ${formatEuroTxt(v, isPrivacyMode)} dépensés cette semaine.`),
            view: 'budget',
            actionLabel: 'Ouvrir les graphiques',
        },
        {
            id: 'budget_ceilings',
            category: 'finance',
            categoryLabel: 'Finances & Planificateur',
            question: 'Où en sont mes plafonds de dépenses ce mois ?',
            summaryText: ceilingEval.items.length > 0
                ? `${ceilingEval.exceeded.length > 0 ? `${ceilingEval.exceeded.length} plafond${ceilingEval.exceeded.length > 1 ? 's sont dépassés' : ' est dépassé'}` : 'Aucun plafond n’est dépassé ce mois'}${ceilingEval.warnings.length + ceilingEval.fastPace.length > 0 ? `, et ${ceilingEval.warnings.length + ceilingEval.fastPace.length} catégorie${ceilingEval.warnings.length + ceilingEval.fastPace.length > 1 ? 's méritent' : ' mérite'} attention` : ''}.`
                : 'Vous n’avez pas encore défini de plafond mensuel par catégorie.',
            headline: ceilingEval.items.length > 0
                ? `${ceilingEval.exceeded.length} dépassé(s) · ${ceilingEval.warnings.length + ceilingEval.fastPace.length} à surveiller.`
                : 'Aucun plafond configuré.',
            visual: {
                type: 'bars',
                items: ceilingEval.items.slice(0, 6).map((c) => ({
                    label: c.category,
                    pct: Math.round(c.pct),
                    valueText: `${formatEuroTxt(c.spent, isPrivacyMode)} / ${formatEuroTxt(c.ceiling, isPrivacyMode)}`,
                    badge: `${Math.round(c.pct)}%`,
                    tone: c.status === 'exceeded' ? 'rose' : c.status === 'ok' ? 'emerald' : 'amber',
                    sub: c.remaining < 0
                        ? `Dépassé de ${formatEuroTxt(Math.abs(c.remaining), isPrivacyMode)}`
                        : `Reste ${formatEuroTxt(c.remaining / daysLeftInMonth, isPrivacyMode)}/j jusqu’à fin de mois`,
                })),
            },
            details: [],
            view: 'budget',
            actionLabel: 'Gérer les plafonds',
        },
        {
            id: 'pending_invoices',
            category: 'finance',
            categoryLabel: 'Finances & Planificateur',
            question: 'Ai-je des factures clients en attente ou en retard ?',
            summaryText: openInvoices.length > 0
                ? `Vous avez ${openInvoices.length} facture${openInvoices.length > 1 ? 's' : ''} client en attente pour un total de ${formatEuroTxt(openInvoices.reduce((s, i) => s + (Number(i.total) || 0), 0), isPrivacyMode)}${overdueInvoices.length > 0 ? `, dont ${overdueInvoices.length} échue${overdueInvoices.length > 1 ? 's' : ''} à relancer` : ''}.`
                : 'Toutes vos factures émises sont payées ou encore au stade de brouillon.',
            headline: openInvoices.length > 0
                ? `${formatEuroTxt(openInvoices.reduce((s, i) => s + (Number(i.total) || 0), 0), isPrivacyMode)} à encaisser (${overdueInvoices.length} échue(s)).`
                : 'Aucune facture en attente.',
            visual: {
                type: 'timeline',
                items: openInvoices.slice(0, 6).map((inv) => {
                    const due = parseStrictISODate(inv.dueDate) || parseStrictISODate(inv.due_date);
                    const isLate = Boolean(due && due < todayISO);
                    return {
                        time: due ? formatFrDay(due) : 'Sans échéance',
                        title: `${inv.number || 'Facture'}${inv.client_name ? ` · ${inv.client_name}` : ''}`,
                        tag: formatEuroTxt(inv.total, isPrivacyMode),
                        tone: isLate ? 'rose' : 'amber',
                    };
                }),
            },
            details: [],
            view: 'clients',
            actionLabel: 'Ouvrir Gestion Client',
        },

        // TÂCHES & PROJETS
        {
            id: 'priority_tasks',
            category: 'tasks',
            categoryLabel: 'Tâches & Projets',
            question: 'Quelles tâches dois-je traiter en priorité ?',
            summaryText: overdueTodos.length > 0 || todayTodos.length > 0
                ? `Vous avez ${overdueTodos.length > 0 ? `${overdueTodos.length} tâche${overdueTodos.length > 1 ? 's' : ''} en retard` : ''}${overdueTodos.length > 0 && todayTodos.length > 0 ? ' et ' : ''}${todayTodos.length > 0 ? `${todayTodos.length} tâche${todayTodos.length > 1 ? 's' : ''} prévue${todayTodos.length > 1 ? 's' : ''} aujourd’hui` : ''} à traiter en priorité.`
                : 'Aucune tâche en retard ou prévue aujourd’hui : vos priorités sont à jour.',
            headline: `${overdueTodos.length} en retard · ${todayTodos.length} aujourd’hui · ${highBacklog.length} haute priorité.`,
            visual: {
                type: 'metrics',
                items: [
                    { label: 'En retard', value: `${overdueTodos.length}`, sub: 'À solder vite', tone: overdueTodos.length > 0 ? 'rose' : 'emerald' },
                    { label: 'Aujourd’hui', value: `${todayTodos.length}`, sub: 'Échéance ce jour', tone: todayTodos.length > 0 ? 'amber' : 'emerald' },
                    { label: 'Demain', value: `${tomorrowTodos.length}`, sub: 'À anticiper', tone: 'blue' },
                    { label: 'Haute priorité', value: `${highBacklog.length}`, sub: 'Sans date fixe', tone: 'blue' },
                ],
            },
            details: [
                ...(overdueTodos.length > 0 ? [`Retards : ${overdueTodos.slice(0, 4).map((t) => `« ${t.text} »`).join(', ')}.`] : []),
                ...(todayTodos.length > 0 ? [`Aujourd’hui : ${todayTodos.slice(0, 4).map((t) => `« ${t.text} »`).join(', ')}.`] : []),
                ...(highBacklog.length > 0 ? [`Backlog prioritaire : ${highBacklog.slice(0, 3).map((t) => `« ${t.text} »`).join(', ')}.`] : []),
            ],
            view: 'todo',
            actionLabel: 'Ouvrir les Tâches',
        },
        {
            id: 'tasks_workload',
            category: 'tasks',
            categoryLabel: 'Tâches & Projets',
            question: 'Mes tâches urgentes rentrent-elles dans mon temps libre ?',
            summaryText: overdueTodos.length + todayTodos.length > 0
                ? `Vos ${overdueTodos.length + todayTodos.length} tâches urgentes représentent environ ${formatDurationMin(urgentWorkMinutes)} de travail pour ${formatDurationMin(todayFreeMinutes)} libres restantes dans votre agenda aujourd’hui (${urgentWorkMinutes <= todayFreeMinutes ? 'tout est absorbable aujourd’hui' : 'il faudra en reporter une partie'}).`
                : 'Aucune charge urgente à caser aujourd’hui : votre temps libre reste entièrement disponible.',
            headline: `Charge : ~${formatDurationMin(urgentWorkMinutes)} vs ${formatDurationMin(todayFreeMinutes)} libres.`,
            visual: {
                type: 'metrics',
                items: [
                    { label: 'Charge estimée', value: formatDurationMin(urgentWorkMinutes), sub: `${overdueTodos.length + todayTodos.length} tâche(s)`, tone: 'amber' },
                    { label: 'Temps libre', value: formatDurationMin(todayFreeMinutes), sub: `Aujourd’hui (${todayAvail.bounds.shortLabel})`, tone: 'emerald' },
                    { label: 'Verdict', value: urgentWorkMinutes <= todayFreeMinutes ? 'Absorbable' : 'Surchargé', sub: urgentWorkMinutes <= todayFreeMinutes ? `Reste ${formatDurationMin(todayFreeMinutes - urgentWorkMinutes)}` : `+${formatDurationMin(urgentWorkMinutes - todayFreeMinutes)} en trop`, tone: urgentWorkMinutes <= todayFreeMinutes ? 'emerald' : 'rose' },
                ],
            },
            details: [],
            view: 'todo',
            actionLabel: 'Organiser les tâches',
        },
        {
            id: 'projects_status',
            category: 'tasks',
            categoryLabel: 'Tâches & Projets',
            question: 'Où en sont mes projets actifs et leur avancement ?',
            summaryText: activeProjects.length > 0
                ? `Vous menez ${activeProjects.length} projet${activeProjects.length > 1 ? 's' : ''} actif${activeProjects.length > 1 ? 's' : ''}, avec un avancement moyen de ${Math.round(activeProjects.reduce((s, p) => s + p.prog, 0) / activeProjects.length)}%.`
                : 'Vous n’avez aucun projet actif en cours.',
            headline: `${activeProjects.length} projet(s) actif(s) suivi(s).`,
            visual: {
                type: 'bars',
                items: activeProjects.slice(0, 6).map((p) => ({
                    label: p.title,
                    pct: p.prog,
                    valueText: `${p.prog}%`,
                    badge: p.dl ? formatFrDay(p.dl) : 'En cours',
                    tone: p.dl && p.dl <= next7EndISO ? 'amber' : 'blue',
                    sub: p.nextStepTitle ? `Prochaine étape : ${p.nextStepTitle}` : '',
                })),
            },
            details: [],
            view: 'projects',
            actionLabel: 'Ouvrir Mes Projets',
        },
        {
            id: 'projects_urgent_steps',
            category: 'tasks',
            categoryLabel: 'Tâches & Projets',
            question: 'Quelles étapes de projets arrivent à échéance sous 7 jours ?',
            summaryText: urgentStepsList.length > 0
                ? `${urgentStepsList.length} étape${urgentStepsList.length > 1 ? 's' : ''} de projet ${urgentStepsList.length > 1 ? 'arrivent' : 'arrive'} à échéance sous 7 jours, à commencer par « ${urgentStepsList[0].stepTitle} » sur ${urgentStepsList[0].projectTitle} (${formatFrDay(urgentStepsList[0].dueISO)}).`
                : 'Aucune étape datée de projet n’arrive à échéance dans les 7 prochains jours.',
            headline: urgentStepsList.length > 0
                ? `${urgentStepsList.length} étape(s) projet sous 7 jours.`
                : 'Aucune étape urgente sous 7 jours.',
            visual: {
                type: 'timeline',
                items: urgentStepsList.slice(0, 6).map((st) => ({
                    time: formatFrDay(st.dueISO),
                    title: `${st.projectTitle} — ${st.stepTitle}`,
                    tag: st.isLate ? 'Retard' : 'Sous 7j',
                    tone: st.isLate ? 'rose' : 'amber',
                })),
            },
            details: [],
            view: 'projects',
            actionLabel: 'Voir les étapes',
        },

        // HABITUDES
        {
            id: 'tomorrow_habits',
            category: 'habits',
            categoryLabel: 'Habitudes',
            question: 'Quelles habitudes sont prévues demain ?',
            summaryText: dueTomorrowHabits.length > 0
                ? `Demain ${formatFrDay(tomorrowISO)}, ${dueTomorrowHabits.length} habitude${dueTomorrowHabits.length > 1 ? 's sont attendues' : ' est attendue'} selon vos jours et cycles (${dueTomorrowHabits.slice(0, 4).map((e) => e.habit?.name).join(', ')}).`
                : `Demain ${formatFrDay(tomorrowISO)}, aucune habitude obligatoire n’est programmée.`,
            headline: `${dueTomorrowHabits.length} habitude(s) prévue(s) demain.`,
            visual: {
                type: 'chips',
                items: dueTomorrowHabits.map((ev) => ({
                    label: ev.habit?.name || 'Habitude',
                    badge: ev.isCatchupOnTarget ? 'Rattrapage possible' : 'Prévue demain',
                    tone: ev.isCatchupOnTarget ? 'amber' : 'emerald',
                })),
            },
            details: dueTomorrowHabits.length === 0 ? ['Journée de pause ou hors cycle demain sur vos habitudes.'] : [],
            view: 'habits',
            actionLabel: 'Ouvrir les Habitudes',
        },
        {
            id: 'week_habits',
            category: 'habits',
            categoryLabel: 'Habitudes',
            question: 'Comment se passe ma semaine côté habitudes ?',
            summaryText: weekHabitRate !== null
                ? `Depuis lundi, vous avez validé ${weekDone} habitude${weekDone > 1 ? 's' : ''} sur ${weekDue} (${weekHabitRate}% de régularité)${bestHabitStreak && bestHabitStreak.streak >= 2 ? `, avec une série record de ${bestHabitStreak.streak} jours sur « ${bestHabitStreak.name} »` : ''}.`
                : 'Aucune habitude due depuis lundi pour mesurer votre régularité cette semaine.',
            headline: weekHabitRate !== null
                ? `Régularité semaine : ${weekHabitRate}% (${weekDone}/${weekDue}).`
                : 'Aucune donnée cette semaine.',
            visual: {
                type: 'bars',
                items: habitWeekList.slice(0, 6).map((h) => ({
                    label: h.name,
                    pct: h.pct,
                    valueText: `${h.done}/${h.due}`,
                    badge: `${h.pct}%`,
                    tone: h.pct >= 80 ? 'emerald' : h.pct >= 50 ? 'amber' : 'rose',
                    sub: '',
                })),
            },
            details: bestHabitStreak && bestHabitStreak.streak >= 2
                ? [`Meilleure série en cours : « ${bestHabitStreak.name} » (${bestHabitStreak.streak} jours d’affilée).`]
                : [],
            view: 'habits',
            actionLabel: 'Voir la progression',
        },
    ];
}
