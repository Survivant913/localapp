// Moteur intelligent partagé pour le Tracker d'Habitudes & le Widget Dashboard

const DAY_LABELS_SHORT = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];

// Ordre français standard : Lundi (1) -> Dimanche (0)
export const FRENCH_WEEK_ORDER = [
    { dayIndex: 1, label: 'Lun', short: 'L' },
    { dayIndex: 2, label: 'Mar', short: 'M' },
    { dayIndex: 3, label: 'Mer', short: 'M' },
    { dayIndex: 4, label: 'Jeu', short: 'J' },
    { dayIndex: 5, label: 'Ven', short: 'V' },
    { dayIndex: 6, label: 'Sam', short: 'S' },
    { dayIndex: 0, label: 'Dim', short: 'D' },
];

export function toLocalISO(dateInput) {
    const resolved = arguments.length === 0 ? new Date() : dateInput;
    if (!resolved) return null;
    if (typeof resolved === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(resolved)) {
        return resolved;
    }
    const d = new Date(resolved);
    if (Number.isNaN(d.getTime())) return null;
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

export function addDaysISO(iso, deltaDays) {
    const base = toLocalISO(iso);
    if (!base) return null;
    const d = new Date(`${base}T12:00:00`);
    d.setDate(d.getDate() + deltaDays);
    return toLocalISO(d);
}

export function diffDaysISO(aISO, bISO) {
    const a = toLocalISO(aISO);
    const b = toLocalISO(bISO);
    if (!a || !b) return 0;
    const da = new Date(`${a}T12:00:00`);
    const db = new Date(`${b}T12:00:00`);
    return Math.round((da - db) / 86400000);
}

export function getHabitDays(h) {
    if (Array.isArray(h?.days_of_week)) return h.days_of_week;
    if (Array.isArray(h?.days_of_week?.days)) return h.days_of_week.days;
    return [0, 1, 2, 3, 4, 5, 6];
}

export function getHabitImportance(h) {
    if (Array.isArray(h?.days_of_week)) return 1;
    return Math.max(1, Number(h?.days_of_week?.importance) || 1);
}

export function isHabitCatchup(h) {
    if (Array.isArray(h?.days_of_week)) return false;
    return Boolean(h?.days_of_week?.catchup);
}

export function getHabitCycleDays(h) {
    if (Array.isArray(h?.days_of_week)) return 7;
    const raw = Number(h?.days_of_week?.cycleDays);
    return [7, 10, 14].includes(raw) ? raw : 7;
}

export function getHabitExplicitStartDate(h) {
    if (Array.isArray(h?.days_of_week)) return null;
    return toLocalISO(h?.days_of_week?.startDate || h?.start_date) || null;
}

/**
 * Construit le Set des dates 'YYYY-MM-DD' complétées pour une habitude.
 */
export function getHabitDoneSet(habit, logs = null) {
    const set = new Set();
    if (Array.isArray(habit?.history)) {
        habit.history.forEach(item => {
            const iso = toLocalISO(item);
            if (iso) set.add(iso);
        });
    }
    if (Array.isArray(logs)) {
        logs.forEach(l => {
            if (String(l.habit_id) === String(habit.id)) {
                const iso = toLocalISO(l.date);
                if (iso) set.add(iso);
            }
        });
    }
    return set;
}

/**
 * Retourne une copie de l'habitude dont la date de démarrage (`days_of_week.startDate`)
 * est forcée à `nextStartISO` (ou supprimée si vide).
 */
export function withForcedHabitStartDate(habit, nextStartISO = '') {
    if (!habit) return habit;
    const cleanISO = toLocalISO(nextStartISO) || '';
    const daysArr = getHabitDays(habit);
    const baseMeta = Array.isArray(habit.days_of_week)
        ? { days: daysArr, importance: 1, catchup: false, cycleDays: 7 }
        : { ...(habit.days_of_week || {}), days: daysArr };

    if (cleanISO) {
        return {
            ...habit,
            days_of_week: { ...baseMeta, startDate: cleanISO },
        };
    }

    const nextMeta = { ...baseMeta };
    delete nextMeta.startDate;
    return {
        ...habit,
        days_of_week: nextMeta,
    };
}

/**
 * Détermine la date d'effet (YYYY-MM-DD) d'une habitude :
 * - Si l'habitude possède une date propre (`days_of_week.startDate`), elle est respectée,
 *   avec plancher `globalStartDate` si celle-ci est plus récente.
 * - Sinon, `globalStartDate` prime directement (même si antérieure à `created_at`),
 *   puis `created_at` et le plus ancien log complété.
 */
export function getHabitEffectiveStartDate(habit, logs = null, globalStartDate = null) {
    const explicit = getHabitExplicitStartDate(habit);
    const createdISO = toLocalISO(habit?.created_at);
    const globalISO = toLocalISO(globalStartDate);

    if (explicit) {
        if (globalISO && globalISO > explicit) return globalISO;
        return explicit;
    }

    if (globalISO) {
        return globalISO;
    }

    let base = createdISO;
    const doneSet = getHabitDoneSet(habit, logs);
    if (doneSet.size > 0) {
        const earliestLog = [...doneSet].sort()[0];
        if (earliestLog && (!base || earliestLog < base)) {
            base = earliestLog;
        }
    }
    return base || null;
}

/**
 * Retourne les N jours du cycle (`7`, `10`, ou `14` jours) contenant `refDate`.
 * - 7 jours : semaine classique Lundi -> Dimanche.
 * - 10 ou 14 jours : fenêtres fixes ancrées sur `anchorDate` (date de début de l'habitude).
 */
export function getCycleWindow(refDate = new Date(), cycleDays = 7, options = {}) {
    const refISO = toLocalISO(refDate) || toLocalISO(new Date());
    const refObj = new Date(`${refISO}T12:00:00`);

    let startISO;
    if (cycleDays === 7) {
        const jsDay = refObj.getDay(); // 0=Dim .. 6=Sam
        const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
        startISO = addDaysISO(refISO, diffToMonday);
    } else {
        const jsDay = refObj.getDay();
        const mondayFallback = addDaysISO(refISO, jsDay === 0 ? -6 : 1 - jsDay);
        const anchorISO = toLocalISO(options.anchorDate) || mondayFallback;
        const delta = diffDaysISO(refISO, anchorISO);
        const cycleIdx = Math.floor(delta / cycleDays);
        startISO = addDaysISO(anchorISO, cycleIdx * cycleDays);
    }

    const days = [];
    for (let i = 0; i < cycleDays; i++) {
        const curISO = addDaysISO(startISO, i);
        const curObj = new Date(`${curISO}T12:00:00`);
        const dayIdx = curObj.getDay();
        days.push({
            dateObj: curObj,
            dateStr: curISO,
            dayIndex: dayIdx,
            label: DAY_LABELS_SHORT[dayIdx],
        });
    }
    return days;
}

/**
 * Retourne les 7 jours [Lundi .. Dimanche] de la semaine contenant `refDate`.
 */
export function getWeekDays(refDate = new Date()) {
    return getCycleWindow(refDate, 7);
}

/**
 * Évalue le planning intelligent d'une habitude sur son cycle (7j, 10j ou 14j) contenant `targetDate`.
 */
export function evaluateHabitWeek(habit, logs = null, targetDate = new Date(), realToday = new Date(), options = {}) {
    const cycleDays = getHabitCycleDays(habit);
    const effectiveStartISO = getHabitEffectiveStartDate(habit, logs, options.globalStartDate);
    const cycleWindow = getCycleWindow(targetDate, cycleDays, { anchorDate: effectiveStartISO });

    const scheduledDays = getHabitDays(habit);
    const catchup = isHabitCatchup(habit);
    const importance = getHabitImportance(habit);
    const doneSet = getHabitDoneSet(habit, logs);

    const targetISO = toLocalISO(targetDate) || toLocalISO(new Date());
    const todayISO = toLocalISO(realToday) || toLocalISO(new Date());
    const tomorrowISO = addDaysISO(targetISO, 1);
    const tomorrowObj = new Date(`${tomorrowISO}T12:00:00`);

    const targetDayObj = cycleWindow.find(w => w.dateStr === targetISO) || {
        dateStr: targetISO,
        dayIndex: new Date(`${targetISO}T12:00:00`).getDay(),
        label: DAY_LABELS_SHORT[new Date(`${targetISO}T12:00:00`).getDay()],
    };

    const isAfterStart = (iso) => !effectiveStartISO || iso >= effectiveStartISO;
    const isNotStartedOnTarget = !isAfterStart(targetISO);
    const isAfterStartTomorrow = isAfterStart(tomorrowISO);

    let targetCount = 0;
    let doneCount = 0;
    const strictMissedDays = [];

    if (!catchup) {
        const dayStatuses = cycleWindow.map(wd => {
            const active = isAfterStart(wd.dateStr);
            const rawDone = doneSet.has(wd.dateStr);
            const isDone = active && rawDone;
            const isScheduled = active && scheduledDays.includes(wd.dayIndex);

            if (isScheduled || isDone) targetCount++;
            if (isDone) doneCount++;

            let status = 'off';
            if (!active) {
                status = rawDone ? 'before_start_done' : 'not_started';
            } else if (isDone) {
                status = 'done';
            } else if (isScheduled) {
                if (wd.dateStr < todayISO) {
                    status = 'missed';
                    strictMissedDays.push(wd.label);
                } else if (wd.dateStr === todayISO) {
                    status = 'due';
                } else {
                    status = 'upcoming';
                }
            }
            return { ...wd, isActiveDay: active, isScheduled, isDone, rawDone, isCatchupSlot: false, isCompensated: false, status };
        });

        const isDueOnTarget = !isNotStartedOnTarget && scheduledDays.includes(targetDayObj.dayIndex);
        const isDoneOnTarget = !isNotStartedOnTarget && doneSet.has(targetISO);
        const isDueTomorrow = isAfterStartTomorrow && scheduledDays.includes(tomorrowObj.getDay());

        return {
            habit,
            catchup: false,
            cycleDays,
            cycleKey: cycleWindow[0]?.dateStr,
            cycleStart: cycleWindow[0]?.dateStr,
            cycleEnd: cycleWindow[cycleWindow.length - 1]?.dateStr,
            effectiveStartDate: effectiveStartISO,
            isNotStartedOnTarget,
            importance,
            weekDays: dayStatuses,
            targetCount,
            doneCount,
            rawDoneCount: doneCount,
            missedCount: strictMissedDays.length,
            missedLabels: strictMissedDays,
            catchupPendingCount: 0,
            isDueOnTarget: isDueOnTarget || isDoneOnTarget,
            isCatchupOnTarget: false,
            isDoneOnTarget,
            isDueTomorrow,
            isCatchupTomorrow: false,
        };
    }

    // --- MODE RATTRAPABLE DANS LE CYCLE (7j / 10j / 14j) ---
    // `backlog` : séances prévues passées manquées à rattraper.
    // `credit`  : séances effectuées en avance sur des jours libres du même cycle actif (>= effectiveStart).
    let backlog = 0;
    let credit = 0;

    const simulatedDays = cycleWindow.map(wd => {
        const active = isAfterStart(wd.dateStr);
        const rawDone = doneSet.has(wd.dateStr);
        const isDone = active && rawDone;
        const isScheduled = active && scheduledDays.includes(wd.dayIndex);

        if (isScheduled) targetCount++;
        if (isDone) doneCount++;

        let isCatchupSlot = false;
        let isCompensated = false;
        let status = 'off';

        if (!active) {
            status = rawDone ? 'before_start_done' : 'not_started';
        } else if (wd.dateStr < todayISO) {
            if (isDone) {
                status = 'done';
                if (!isScheduled) {
                    if (backlog > 0) {
                        backlog--;
                        isCatchupSlot = true;
                    } else {
                        credit++;
                    }
                }
            } else if (isScheduled) {
                if (credit > 0) {
                    credit--;
                    status = 'compensated';
                    isCompensated = true;
                } else {
                    backlog++;
                    status = 'deferred';
                }
            }
        } else {
            if (isDone) {
                status = 'done';
                if (!isScheduled) {
                    if (backlog > 0) {
                        backlog--;
                        isCatchupSlot = true;
                    } else {
                        credit++;
                    }
                }
            } else if (isScheduled) {
                status = wd.dateStr === todayISO ? 'due' : 'upcoming';
            } else if (backlog > 0) {
                isCatchupSlot = true;
                backlog--;
                status = wd.dateStr === todayISO ? 'catchup' : 'upcoming_catchup';
            }
        }

        return { ...wd, isActiveDay: active, isScheduled, isDone, rawDone, isCatchupSlot, isCompensated, status };
    });

    const unrecoverableMissedCount = Math.max(0, backlog);
    const catchupPendingCount = simulatedDays.filter(
        d => d.isCatchupSlot && !d.isDone && d.dateStr >= todayISO
    ).length;

    // Relier visuellement les jours marqués 'deferred' aux rattrapages effectués plus tard dans le cycle
    const laterCompensationsDone = simulatedDays.filter(d => d.isDone && !d.isScheduled).length;
    let availableToMarkCompensated = laterCompensationsDone;
    simulatedDays.forEach(d => {
        if (d.status === 'compensated') {
            // Déjà couvert par un crédit antérieur : consommer une unité visuelle pour éviter double-comptage
            if (availableToMarkCompensated > 0) availableToMarkCompensated--;
        }
    });
    simulatedDays.forEach(d => {
        if (d.status === 'deferred' && availableToMarkCompensated > 0) {
            d.status = 'compensated';
            d.isCompensated = true;
            availableToMarkCompensated--;
        }
    });

    const targetSim = simulatedDays.find(d => d.dateStr === targetISO);
    const isScheduledTarget = !isNotStartedOnTarget && scheduledDays.includes(targetDayObj.dayIndex);
    const isDoneOnTarget = !isNotStartedOnTarget && doneSet.has(targetISO);
    const isCatchupOnTarget = Boolean(targetSim?.isActiveDay && targetSim?.isCatchupSlot);
    const isDueOnTarget = Boolean(isScheduledTarget || isCatchupOnTarget || isDoneOnTarget);

    const tomorrowSim = simulatedDays.find(d => d.dateStr === tomorrowISO);
    const isDueTomorrow = isAfterStartTomorrow && (
        tomorrowSim
            ? (tomorrowSim.isScheduled || tomorrowSim.isCatchupSlot)
            : scheduledDays.includes(tomorrowObj.getDay())
    );
    const isCatchupTomorrow = Boolean(tomorrowSim?.isCatchupSlot && !tomorrowSim?.isScheduled);

    return {
        habit,
        catchup: true,
        cycleDays,
        cycleKey: cycleWindow[0]?.dateStr,
        cycleStart: cycleWindow[0]?.dateStr,
        cycleEnd: cycleWindow[cycleWindow.length - 1]?.dateStr,
        effectiveStartDate: effectiveStartISO,
        isNotStartedOnTarget,
        importance,
        weekDays: simulatedDays,
        targetCount,
        doneCount: Math.min(targetCount, doneCount),
        rawDoneCount: doneCount,
        missedCount: unrecoverableMissedCount,
        missedLabels: unrecoverableMissedCount > 0 ? [`${unrecoverableMissedCount} séance(s) non rattrapable(s)`] : [],
        catchupPendingCount,
        isDueOnTarget,
        isCatchupOnTarget,
        isDoneOnTarget,
        isDueTomorrow,
        isCatchupTomorrow,
    };
}

export const evaluateHabitCycle = evaluateHabitWeek;

/**
 * Agrège la jauge de cycle/semaine globale sur toutes les habitudes.
 */
export function computeWeeklySummary(habits = [], logs = null, targetDate = new Date(), realToday = new Date(), options = {}) {
    const evaluations = (habits || []).map(h => evaluateHabitWeek(h, logs, targetDate, realToday, options));

    let totalWeight = 0;
    let doneWeight = 0;
    let missedWeight = 0;
    let totalSessionsTarget = 0;
    let totalSessionsDone = 0;
    let totalMissedSessions = 0;
    let totalCatchupPending = 0;
    let notStartedCount = 0;
    let extendedCycleCount = 0;
    const missedItems = [];
    const catchupItems = [];

    evaluations.forEach(ev => {
        if (ev.isNotStartedOnTarget && ev.targetCount === 0 && ev.doneCount === 0) {
            notStartedCount++;
        }
        if (ev.cycleDays > 7) {
            extendedCycleCount++;
        }
        const imp = ev.importance;
        totalWeight += ev.targetCount * imp;
        doneWeight += Math.min(ev.targetCount, ev.doneCount) * imp;
        missedWeight += ev.missedCount * imp;

        totalSessionsTarget += ev.targetCount;
        totalSessionsDone += Math.min(ev.targetCount, ev.doneCount);
        totalMissedSessions += ev.missedCount;
        totalCatchupPending += ev.catchupPendingCount;

        if (ev.missedCount > 0) {
            missedItems.push({
                id: ev.habit.id,
                name: ev.habit.name,
                icon: ev.habit.icon,
                count: ev.missedCount,
                labels: ev.missedLabels,
                catchup: ev.catchup,
                cycleDays: ev.cycleDays,
            });
        }
        if (ev.catchupPendingCount > 0) {
            catchupItems.push({
                id: ev.habit.id,
                name: ev.habit.name,
                icon: ev.habit.icon,
                count: ev.catchupPendingCount,
                cycleDays: ev.cycleDays,
            });
        }
    });

    const percent = totalWeight > 0 ? Math.min(100, Math.round((doneWeight / totalWeight) * 100)) : 0;
    const missedPercent = totalWeight > 0 ? Math.min(100 - percent, Math.round((missedWeight / totalWeight) * 100)) : 0;

    return {
        evaluations,
        percent,
        missedPercent,
        totalSessionsTarget,
        totalSessionsDone,
        totalMissedSessions,
        totalCatchupPending,
        notStartedCount,
        extendedCycleCount,
        missedItems,
        catchupItems,
    };
}

/**
 * Calcule la série (streak) actuelle d'une habitude.
 */
export function calculateHabitStreak(habit, logs = null, realToday = new Date(), options = {}) {
    const doneSet = getHabitDoneSet(habit, logs);
    if (doneSet.size === 0) return 0;

    const scheduledDays = getHabitDays(habit);
    const cycleDays = getHabitCycleDays(habit);
    const effectiveStartISO = getHabitEffectiveStartDate(habit, logs, options.globalStartDate);
    const todayISO = toLocalISO(realToday) || toLocalISO(new Date());
    if (effectiveStartISO && todayISO < effectiveStartISO) return 0;
    const d = new Date(`${todayISO}T12:00:00`);

    if (isHabitCatchup(habit)) {
        const curEval = evaluateHabitWeek(habit, logs, d, d, options);
        if (curEval.missedCount > 0) {
            // Série brisée dans le cycle courant : compter uniquement les jours complétés depuis le dernier échec non compensé
            let partial = 0;
            for (let i = curEval.weekDays.length - 1; i >= 0; i--) {
                const wd = curEval.weekDays[i];
                if (wd.dateStr > todayISO) continue;
                if (effectiveStartISO && wd.dateStr < effectiveStartISO) break;
                if (wd.isDone) partial++;
                else if (wd.status === 'deferred' || wd.status === 'missed') break;
            }
            return partial;
        }

        let streak = curEval.rawDoneCount ?? curEval.doneCount;

        for (let c = 1; c <= 52; c++) {
            const prevRefISO = addDaysISO(curEval.cycleStart, -((c - 1) * cycleDays + 1));
            if (effectiveStartISO && prevRefISO < effectiveStartISO) break;
            const prevRef = new Date(`${prevRefISO}T12:00:00`);
            const ev = evaluateHabitWeek(habit, logs, prevRef, d, options);
            if (ev.targetCount === 0 && (ev.rawDoneCount ?? 0) === 0) break;
            if (ev.missedCount === 0) {
                streak += ev.rawDoneCount ?? ev.doneCount;
            } else {
                break;
            }
        }
        return streak;
    }

    let streak = 0;
    if (doneSet.has(todayISO)) {
        streak++;
    }

    for (let i = 1; i <= 365; i++) {
        const checkISO = addDaysISO(todayISO, -i);
        if (effectiveStartISO && checkISO < effectiveStartISO) break;
        const checkObj = new Date(`${checkISO}T12:00:00`);
        if (doneSet.has(checkISO)) {
            streak++;
        } else if (scheduledDays.includes(checkObj.getDay())) {
            break;
        }
    }
    return streak;
}
