const FR_MONTHS_SHORT = [
    'janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin',
    'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.',
];

const FR_DAYS_SHORT = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];

export function toLocalDateISO(dateInput) {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (Number.isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

export function isSameLocalDay(aInput, bInput) {
    const a = aInput instanceof Date ? aInput : new Date(aInput);
    const b = bInput instanceof Date ? bInput : new Date(bInput);
    if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return false;
    return (
        a.getFullYear() === b.getFullYear()
        && a.getMonth() === b.getMonth()
        && a.getDate() === b.getDate()
    );
}

export function formatTimeHM(dateInput) {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (Number.isNaN(d.getTime())) return '';
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatShortFrDay(dateInput) {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (Number.isNaN(d.getTime())) return '';
    return `${FR_DAYS_SHORT[d.getDay()]} ${d.getDate()} ${FR_MONTHS_SHORT[d.getMonth()]}`;
}

export function formatDurationLabelFr(totalMinutes) {
    const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
    const h = Math.floor(mins / 60);
    const rem = mins % 60;
    if (h > 0 && rem > 0) return `${h}h${String(rem).padStart(2, '0')}`;
    if (h > 0) return `${h}h`;
    return `${mins} min`;
}

export function addMinutesToTimeHM(startTimeStr = '09:00', deltaMinutes = 60) {
    const match = /^(\d{1,2}):(\d{2})$/.exec(String(startTimeStr || '').trim());
    if (!match) return '10:00';
    const sh = Math.min(23, Math.max(0, parseInt(match[1], 10)));
    const sm = Math.min(59, Math.max(0, parseInt(match[2], 10)));
    const total = ((sh * 60 + sm + Math.round(Number(deltaMinutes) || 0)) % 1440 + 1440) % 1440;
    const eh = Math.floor(total / 60);
    const em = total % 60;
    return `${String(eh).padStart(2, '0')}:${String(em).padStart(2, '0')}`;
}

/**
 * Résout une plage début/fin à partir d'une date locale (YYYY-MM-DD) et d'heures HH:mm.
 * Si l'heure de fin précède l'heure de début (ex: 23:00 -> 02:00), la fin bascule automatiquement au lendemain.
 */
export function resolveOvernightEventRange(dateStr, startTimeStr = '09:00', endTimeStr = '10:00', isAllDay = false) {
    const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim());
    if (!dateMatch) {
        return { error: 'Date invalide.' };
    }
    const y = parseInt(dateMatch[1], 10);
    const m = parseInt(dateMatch[2], 10);
    const d = parseInt(dateMatch[3], 10);

    if (isAllDay) {
        const startDt = new Date(y, m - 1, d, 0, 0, 0, 0);
        const endDt = new Date(y, m - 1, d, 23, 59, 59, 0);
        if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime())) {
            return { error: 'Date invalide.' };
        }
        return {
            startDt,
            endDt,
            durationMinutes: 1439,
            crossesMidnight: false,
            endsAtMidnight: false,
            continuesPastMidnight: false,
            endDateISO: toLocalDateISO(endDt),
            error: null,
        };
    }

    const startMatch = /^(\d{1,2}):(\d{2})$/.exec(String(startTimeStr || '').trim());
    const endMatch = /^(\d{1,2}):(\d{2})$/.exec(String(endTimeStr || '').trim());
    if (!startMatch || !endMatch) {
        return { error: 'Horaire invalide.' };
    }

    const sh = parseInt(startMatch[1], 10);
    const sm = parseInt(startMatch[2], 10);
    const eh = parseInt(endMatch[1], 10);
    const em = parseInt(endMatch[2], 10);

    if (sh < 0 || sh > 23 || sm < 0 || sm > 59 || eh < 0 || eh > 23 || em < 0 || em > 59) {
        return { error: 'Horaire invalide.' };
    }

    if (sh === eh && sm === em) {
        return { error: "L'heure de fin doit être différente de l'heure de début." };
    }

    const startDt = new Date(y, m - 1, d, sh, sm, 0, 0);
    const endDt = new Date(y, m - 1, d, eh, em, 0, 0);
    if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime())) {
        return { error: 'Date ou horaire invalide.' };
    }

    if (endDt < startDt) {
        endDt.setDate(endDt.getDate() + 1);
    }

    const durationMinutes = Math.round((endDt.getTime() - startDt.getTime()) / 60000);
    const crossesMidnight = !isSameLocalDay(startDt, endDt);
    const endsAtMidnight = crossesMidnight && endDt.getHours() === 0 && endDt.getMinutes() === 0;
    const continuesPastMidnight = crossesMidnight && !endsAtMidnight;

    return {
        startDt,
        endDt,
        durationMinutes,
        crossesMidnight,
        endsAtMidnight,
        continuesPastMidnight,
        endDateISO: toLocalDateISO(endDt),
        error: null,
    };
}

/**
 * Découpe un événement [startInput, endInput] sur la journée locale dayInput (00:00 -> 24:00).
 * Retourne null si l'événement n'occupe aucun créneau sur ce jour.
 */
export function getEventDaySegment(startInput, endInput, dayInput, isAllDay = false, overrideDurationMinutes = null) {
    const startDt = startInput instanceof Date ? new Date(startInput.getTime()) : new Date(startInput);
    const dayDate = dayInput instanceof Date ? dayInput : new Date(dayInput);
    if (Number.isNaN(startDt.getTime()) || Number.isNaN(dayDate.getTime())) return null;

    const dayStart = new Date(dayDate.getFullYear(), dayDate.getMonth(), dayDate.getDate(), 0, 0, 0, 0);
    const dayEnd = new Date(dayDate.getFullYear(), dayDate.getMonth(), dayDate.getDate() + 1, 0, 0, 0, 0);

    const parsedEnd = endInput ? (endInput instanceof Date ? new Date(endInput.getTime()) : new Date(endInput)) : null;
    const hasValidParsedEnd = parsedEnd && !Number.isNaN(parsedEnd.getTime()) && parsedEnd > startDt;

    if (isAllDay) {
        const effectiveAllDayEnd = hasValidParsedEnd
            ? parsedEnd
            : new Date(startDt.getFullYear(), startDt.getMonth(), startDt.getDate(), 23, 59, 59, 0);
        const matches = isSameLocalDay(startDt, effectiveAllDayEnd)
            ? isSameLocalDay(startDt, dayStart)
            : (startDt < dayEnd && effectiveAllDayEnd > dayStart);
        if (!matches) return null;

        const startDayOnly = new Date(startDt.getFullYear(), startDt.getMonth(), startDt.getDate(), 0, 0, 0, 0);
        const endDayOnly = new Date(effectiveAllDayEnd.getFullYear(), effectiveAllDayEnd.getMonth(), effectiveAllDayEnd.getDate(), 0, 0, 0, 0);
        return {
            isAllDay: true,
            startDt,
            endDt: effectiveAllDayEnd,
            segStart: dayStart,
            segEnd: dayEnd,
            startMin: 0,
            endMin: 1440,
            segDuration: 1440,
            totalDuration: 1440,
            continuesFromPrevDay: startDayOnly < dayStart,
            continuesToNextDay: endDayOnly > dayStart,
        };
    }

    const effectiveEnd = (overrideDurationMinutes != null && Number.isFinite(Number(overrideDurationMinutes)))
        ? new Date(startDt.getTime() + Math.max(15, Number(overrideDurationMinutes)) * 60000)
        : (hasValidParsedEnd ? parsedEnd : new Date(startDt.getTime() + 60 * 60000));

    if (!(startDt < dayEnd && effectiveEnd > dayStart)) {
        return null;
    }

    const continuesFromPrevDay = startDt < dayStart;
    const continuesToNextDay = effectiveEnd > dayEnd;
    const segStart = continuesFromPrevDay ? dayStart : startDt;
    const segEnd = continuesToNextDay ? dayEnd : effectiveEnd;
    const startMin = continuesFromPrevDay ? 0 : (segStart.getHours() * 60 + segStart.getMinutes());
    const endMin = segEnd.getTime() >= dayEnd.getTime() ? 1440 : (segEnd.getHours() * 60 + segEnd.getMinutes());
    const rawSegDuration = Math.round((segEnd.getTime() - segStart.getTime()) / 60000);
    const totalDuration = Math.max(15, Math.round((effectiveEnd.getTime() - startDt.getTime()) / 60000));

    return {
        isAllDay: false,
        startDt,
        endDt: effectiveEnd,
        segStart,
        segEnd,
        startMin,
        endMin,
        segDuration: Math.max(15, rawSegDuration),
        totalDuration,
        continuesFromPrevDay,
        continuesToNextDay,
    };
}

/**
 * Formate l'horaire d'un événement pour affichage clair (gère les passages après minuit).
 */
export function formatEventTimeSummary(startInput, endInput, isAllDay = false) {
    const startDt = startInput instanceof Date ? startInput : new Date(startInput);
    if (Number.isNaN(startDt.getTime())) return '';
    if (isAllDay) return 'Toute la journée';

    const endDt = endInput ? (endInput instanceof Date ? endInput : new Date(endInput)) : null;
    const hasValidEnd = endDt && !Number.isNaN(endDt.getTime()) && endDt > startDt;
    if (!hasValidEnd) return formatTimeHM(startDt);

    const startDayMidnight = new Date(startDt.getFullYear(), startDt.getMonth(), startDt.getDate());
    const endDayMidnight = new Date(endDt.getFullYear(), endDt.getMonth(), endDt.getDate());
    const dayDiff = Math.round((endDayMidnight.getTime() - startDayMidnight.getTime()) / 86400000);
    const isMidnightNextDay = dayDiff === 1 && endDt.getHours() === 0 && endDt.getMinutes() === 0;
    if (dayDiff === 0 || isMidnightNextDay) {
        return `${formatTimeHM(startDt)} - ${formatTimeHM(endDt)}`;
    }
    return `${formatTimeHM(startDt)} → ${formatShortFrDay(endDt)} ${formatTimeHM(endDt)}`;
}
