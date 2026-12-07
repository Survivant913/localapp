// Moteur intelligent partagé pour le Tracker d'Habitudes & le Widget Dashboard

export function toLocalISO(dateInput = new Date()) {
    if (!dateInput) return null;
    if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
        return dateInput;
    }
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return null;
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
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

/**
 * Retourne les 7 jours [Lundi .. Dimanche] de la semaine contenant `refDate`.
 */
export function getWeekDays(refDate = new Date()) {
    const d = new Date(refDate);
    d.setHours(12, 0, 0, 0);
    const jsDay = d.getDay(); // 0 = Dim, 1 = Lun ... 6 = Sam
    const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
    const monday = new Date(d);
    monday.setDate(d.getDate() + diffToMonday);

    const LABELS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
    const days = [];
    for (let i = 0; i < 7; i++) {
        const cur = new Date(monday);
        cur.setDate(monday.getDate() + i);
        days.push({
            dateObj: cur,
            dateStr: toLocalISO(cur),
            dayIndex: cur.getDay(), // 0..6
            label: LABELS[i],
        });
    }
    return days;
}

/**
 * Construit le Set des dates 'YYYY-MM-DD' complétées pour une habitude.
 * Accepte optionnellement un tableau `logs` ({ habit_id, date }).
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
 * Évalue le planning intelligent d'une habitude sur la semaine contenant `targetDate`.
 *
 * Règles :
 * - Si `catchup === false` :
 *   Les jours manqués (< today) sont directement `missed`.
 *   Pas de report sur les autres jours.
 * - Si `catchup === true` :
 *   Chaque séance prévue manquée crée un besoin de rattrapage (`backlog`),
 *   placé sur les prochains jours libres de la semaine (sans jamais créer de doublon
 *   ni de triplet sur un même jour).
 *   S'il reste plus de séances à rattraper que de jours libres/restants dans la semaine,
 *   l'excédent est marqué `unrecoverableMissed` (raté).
 */
export function evaluateHabitWeek(habit, logs = null, targetDate = new Date(), realToday = new Date()) {
    const weekDays = getWeekDays(targetDate);
    const scheduledDays = getHabitDays(habit);
    const catchup = isHabitCatchup(habit);
    const importance = getHabitImportance(habit);
    const doneSet = getHabitDoneSet(habit, logs);

    const targetISO = toLocalISO(targetDate);
    const todayISO = toLocalISO(realToday);

    const tomorrowObj = new Date(targetDate);
    tomorrowObj.setDate(tomorrowObj.getDate() + 1);
    const tomorrowISO = toLocalISO(tomorrowObj);

    const targetIdx = weekDays.findIndex(w => w.dateStr === targetISO);
    const targetDayObj = targetIdx >= 0 ? weekDays[targetIdx] : {
        dateStr: targetISO,
        dayIndex: new Date(targetDate).getDay(),
        label: '',
    };

    // Compteurs semaine
    let targetCount = 0;
    let doneCount = 0;
    let strictMissedDays = []; // jours précis ratés (non rattrapables)

    if (!catchup) {
        const dayStatuses = weekDays.map(wd => {
            const isScheduled = scheduledDays.includes(wd.dayIndex);
            const isDone = doneSet.has(wd.dateStr);
            if (isScheduled) targetCount++;
            if (isDone) doneCount++;

            let status = 'off';
            if (isDone) status = 'done';
            else if (isScheduled) {
                if (wd.dateStr < todayISO) {
                    status = 'missed';
                    strictMissedDays.push(wd.label);
                } else if (wd.dateStr === todayISO) {
                    status = 'due';
                } else {
                    status = 'upcoming';
                }
            }
            return { ...wd, isScheduled, isDone, isCatchupSlot: false, status };
        });

        const isDueOnTarget = scheduledDays.includes(targetDayObj.dayIndex);
        const isDoneOnTarget = doneSet.has(targetISO);
        const isDueTomorrow = scheduledDays.includes(tomorrowObj.getDay());

        return {
            habit,
            catchup: false,
            importance,
            weekDays: dayStatuses,
            targetCount,
            doneCount,
            missedCount: strictMissedDays.length,
            missedLabels: strictMissedDays,
            catchupPendingCount: 0,
            isDueOnTarget,
            isCatchupOnTarget: false,
            isDoneOnTarget,
            isDueTomorrow,
            isCatchupTomorrow: false,
        };
    }

    // --- MODE RATTRAPABLE DANS LA SEMAINE ---
    // 1) Compter les séances prévues dans la semaine et celles déjà accomplies
    let backlog = 0;
    const simulatedDays = weekDays.map((wd) => {
        const isScheduled = scheduledDays.includes(wd.dayIndex);
        const isDone = doneSet.has(wd.dateStr);
        if (isScheduled) targetCount++;
        if (isDone) doneCount++;

        let isCatchupSlot = false;
        let status = 'off';

        if (wd.dateStr < todayISO) {
            if (isDone) {
                status = 'done';
                if (!isScheduled && backlog > 0) {
                    backlog--;
                    isCatchupSlot = true;
                }
            } else if (isScheduled) {
                backlog++;
                status = 'deferred';
            }
        } else {
            // Jour >= todayISO :
            // Une seule occurrence max par jour (jamais de doublon/triplet)
            if (isDone) {
                status = 'done';
                if (!isScheduled && backlog > 0) {
                    backlog--;
                    isCatchupSlot = true;
                }
            } else if (isScheduled) {
                status = wd.dateStr === todayISO ? 'due' : 'upcoming';
            } else if (backlog > 0) {
                // Jour libre utilisé pour rattraper 1 séance manquée
                isCatchupSlot = true;
                backlog--;
                status = wd.dateStr === todayISO ? 'catchup' : 'upcoming_catchup';
            }
        }

        return { ...wd, isScheduled, isDone, isCatchupSlot, status };
    });

    // Ce qui reste dans `backlog` après Dimanche n'a plus assez de jours libres pour être rattrapé cette semaine !
    const unrecoverableMissedCount = Math.max(0, backlog);
    // Combien de créneaux de rattrapage sont encore ouverts aujourd'hui ou plus tard dans la semaine
    const catchupPendingCount = simulatedDays.filter(
        d => d.isCatchupSlot && !d.isDone && d.dateStr >= todayISO
    ).length;

    // Marquer les jours manqués ('deferred') qui ont effectivement été rattrapés ailleurs dans la semaine
    const extraDoneCount = simulatedDays.filter(d => d.isDone && !d.isScheduled).length;
    let remainingToCompensate = extraDoneCount;
    simulatedDays.forEach(d => {
        if (d.status === 'deferred') {
            if (remainingToCompensate > 0) {
                d.status = 'compensated';
                d.isCompensated = true;
                remainingToCompensate--;
            } else {
                d.isCompensated = false;
            }
        } else {
            d.isCompensated = false;
        }
    });

    const targetSim = simulatedDays.find(d => d.dateStr === targetISO);
    const isScheduledTarget = scheduledDays.includes(targetDayObj.dayIndex);
    const isDoneOnTarget = doneSet.has(targetISO);
    const isCatchupOnTarget = Boolean(targetSim?.isCatchupSlot);
    const isDueOnTarget = Boolean(isScheduledTarget || isCatchupOnTarget || isDoneOnTarget);

    // Projection demain (si demain est dans la même semaine, on lit simulatedDays; sinon simple jour prévu)
    const tomorrowSim = simulatedDays.find(d => d.dateStr === tomorrowISO);
    const isDueTomorrow = tomorrowSim
        ? (tomorrowSim.isScheduled || tomorrowSim.isCatchupSlot)
        : scheduledDays.includes(tomorrowObj.getDay());
    const isCatchupTomorrow = Boolean(tomorrowSim?.isCatchupSlot && !tomorrowSim?.isScheduled);

    return {
        habit,
        catchup: true,
        importance,
        weekDays: simulatedDays,
        targetCount,
        doneCount: Math.min(targetCount, doneCount), // plafonné à l'objectif hebdo pour la jauge (ou réel si >)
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

/**
 * Agrège la jauge hebdomadaire globale sur toutes les habitudes.
 */
export function computeWeeklySummary(habits = [], logs = null, targetDate = new Date(), realToday = new Date()) {
    const evaluations = (habits || []).map(h => evaluateHabitWeek(h, logs, targetDate, realToday));

    let totalWeight = 0;
    let doneWeight = 0;
    let missedWeight = 0;
    let totalSessionsTarget = 0;
    let totalSessionsDone = 0;
    let totalMissedSessions = 0;
    let totalCatchupPending = 0;
    const missedItems = [];
    const catchupItems = [];

    evaluations.forEach(ev => {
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
            });
        }
        if (ev.catchupPendingCount > 0) {
            catchupItems.push({
                id: ev.habit.id,
                name: ev.habit.name,
                icon: ev.habit.icon,
                count: ev.catchupPendingCount,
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
        missedItems,
        catchupItems,
    };
}

/**
 * Calcule la série (streak) actuelle d'une habitude :
 * - Mode strict : s'arrête au premier jour prévu manqué.
 * - Mode rattrapable : compte les séances accomplies tant que chaque semaine passée a été validée (0 raté).
 */
export function calculateHabitStreak(habit, logs = null, realToday = new Date()) {
    const doneSet = getHabitDoneSet(habit, logs);
    if (doneSet.size === 0) return 0;

    const scheduledDays = getHabitDays(habit);
    const d = new Date(realToday);
    d.setHours(12, 0, 0, 0);

    if (isHabitCatchup(habit)) {
        let streak = 0;
        const curWeekEval = evaluateHabitWeek(habit, logs, d, d);
        streak += curWeekEval.rawDoneCount ?? curWeekEval.doneCount;

        // Parcourir les semaines précédentes (jusqu'à 52 semaines)
        for (let w = 1; w <= 52; w++) {
            const prevWeekRef = new Date(d);
            prevWeekRef.setDate(d.getDate() - w * 7);
            const ev = evaluateHabitWeek(habit, logs, prevWeekRef, d);
            if (ev.targetCount === 0) continue;
            if (ev.doneCount >= ev.targetCount || ev.missedCount === 0) {
                streak += ev.rawDoneCount ?? ev.doneCount;
            } else {
                break;
            }
        }
        return streak;
    }

    let streak = 0;
    const todayStr = toLocalISO(d);
    if (doneSet.has(todayStr)) {
        streak++;
    }

    for (let i = 1; i <= 365; i++) {
        const check = new Date(d);
        check.setDate(d.getDate() - i);
        const iso = toLocalISO(check);
        if (doneSet.has(iso)) {
            streak++;
        } else if (scheduledDays.includes(check.getDay())) {
            break;
        }
    }
    return streak;
}
