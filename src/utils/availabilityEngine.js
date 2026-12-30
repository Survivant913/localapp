// Moteur unifié de calcul des créneaux libres et préférences de disponibilité
// Partagé entre le Menu principal (Bilan, Résumé, Questions rapides) et les paramètres.

import { toLocalISO } from './habitEngine.js';
import { filterAccessibleTodoLists, hasTodoAccess, isTodoCompleted, parseStrictISODate } from './todoAccess.js';

export const DEFAULT_AVAILABILITY_SETTINGS = {
    mode: 'range', // 'range' | 'all_day'
    start: '08:00',
    end: '23:00',
    minSlotMinutes: 30,
};

/**
 * Parse une heure au format "HH:MM" ou "HHhMM" en minutes depuis minuit [0..1440].
 */
export function parseTimeHHMM(raw, fallbackMinutes = null) {
    if (typeof raw !== 'string') return fallbackMinutes;
    const m = raw.trim().match(/^(\d{1,2})[:h](\d{2})$/i);
    if (!m) return fallbackMinutes;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (!Number.isInteger(h) || !Number.isInteger(min) || min < 0 || min > 59) return fallbackMinutes;
    if (h === 24 && min === 0) return 1440;
    if (h < 0 || h > 23) return fallbackMinutes;
    return h * 60 + min;
}

/**
 * Formate un nombre de minutes depuis minuit [0..1440] en "08:00" ou "08h00".
 */
export function formatMinutesHHMM(totalMin, separator = 'h', allow24 = true) {
    const safe = Math.max(0, Math.min(1440, Math.round(Number(totalMin) || 0)));
    if (safe === 1440) {
        return allow24 ? `24${separator}00` : `00${separator}00`;
    }
    const h = String(Math.floor(safe / 60)).padStart(2, '0');
    const m = String(safe % 60).padStart(2, '0');
    return `${h}${separator}${m}`;
}

export function formatSlotTimeHM(dateObj) {
    if (!(dateObj instanceof Date) || Number.isNaN(dateObj.getTime())) return '';
    return `${String(dateObj.getHours()).padStart(2, '0')}h${String(dateObj.getMinutes()).padStart(2, '0')}`;
}

export function formatSlotDuration(minutes) {
    const m = Math.max(0, Math.round(Number(minutes) || 0));
    if (m >= 60) {
        const h = Math.floor(m / 60);
        const rem = m % 60;
        return rem > 0 ? `${h}h${String(rem).padStart(2, '0')}` : `${h}h`;
    }
    return `${m} min`;
}

export function eventSpansNextDay(ev) {
    if (!ev || ev.is_all_day || !ev.start_time || !ev.end_time) return false;
    const sDt = new Date(ev.start_time);
    const eDt = new Date(ev.end_time);
    if (Number.isNaN(sDt.getTime()) || Number.isNaN(eDt.getTime()) || eDt <= sDt) return false;
    const sISO = toLocalISO(sDt);
    const eISO = toLocalISO(eDt);
    if (eISO <= sISO) return false;
    // Fin pile à 00:00 le lendemain = 24h00 le jour même, sans débordement dans le matin suivant
    if (eDt.getHours() === 0 && eDt.getMinutes() === 0 && eDt.getSeconds() === 0) {
        const nextDay = new Date(sDt.getFullYear(), sDt.getMonth(), sDt.getDate() + 1, 0, 0, 0, 0);
        if (eDt.getTime() === nextDay.getTime()) return false;
    }
    return true;
}

/**
 * Normalise la configuration de disponibilité stockée dans `profiles.settings.availability`.
 */
export function normalizeAvailabilitySettings(rawSettings = {}) {
    const src = rawSettings && typeof rawSettings === 'object' ? rawSettings : {};
    const raw =
        src.availability && typeof src.availability === 'object'
            ? src.availability
            : (src.mode !== undefined || src.start !== undefined || src.end !== undefined ? src : {});

    const mode = raw.mode === 'all_day' ? 'all_day' : 'range';

    const parsedStart = parseTimeHHMM(raw.start, 8 * 60);
    const startMin = Math.max(0, Math.min(23 * 60 + 45, parsedStart >= 1440 ? 0 : parsedStart));

    let parsedEnd = parseTimeHHMM(raw.end, 23 * 60);
    if (parsedEnd === 0 && raw.end && (raw.end.trim() === '00:00' || raw.end.trim() === '00h00' || raw.end.trim() === '24:00')) {
        parsedEnd = 1440;
    }
    let endMin = Math.max(0, Math.min(1440, parsedEnd));
    if (endMin <= startMin) {
        endMin = Math.min(1440, Math.max(startMin + 60, 23 * 60));
    }

    const rawMinSlot = Number(raw.minSlotMinutes ?? raw.min_slot_minutes);
    const minSlotMinutes = Number.isFinite(rawMinSlot)
        ? Math.max(15, Math.min(180, Math.round(rawMinSlot)))
        : 30;

    return {
        mode,
        start: formatMinutesHHMM(startMin, ':', false),
        end: endMin === 1440 ? '24:00' : formatMinutesHHMM(endMin, ':', false),
        minSlotMinutes,
    };
}

/**
 * Résout la fenêtre [startMin, endMin] en minutes sur une journée et son libellé humain.
 */
export function resolveDayAvailabilityBounds(availabilityConfig = {}) {
    const cfg = normalizeAvailabilitySettings(availabilityConfig);
    if (cfg.mode === 'all_day') {
        return {
            mode: 'all_day',
            startMin: 0,
            endMin: 1440,
            minSlotMinutes: cfg.minSlotMinutes,
            label: 'toute la journée',
            shortLabel: 'Toute la journée',
        };
    }
    const startMin = parseTimeHHMM(cfg.start, 8 * 60);
    let endMin = parseTimeHHMM(cfg.end, 23 * 60);
    if (endMin === 0) endMin = 1440;
    if (endMin <= startMin) endMin = Math.min(1440, startMin + 60);
    const startFmt = formatMinutesHHMM(startMin, 'h', false);
    const endFmt = formatMinutesHHMM(endMin, 'h', true);
    return {
        mode: 'range',
        startMin,
        endMin,
        minSlotMinutes: cfg.minSlotMinutes,
        label: `entre ${startFmt} et ${endFmt}`,
        shortLabel: `${startFmt}–${endFmt}`,
    };
}

export function formatAvailabilitySlotRange(slot, dayEndMs = null) {
    if (!slot?.start || !slot?.end) return '';
    const startStr = formatSlotTimeHM(slot.start);
    const endStr =
        dayEndMs !== null && slot.end.getTime() === dayEndMs
            ? '24h00'
            : formatSlotTimeHM(slot.end);
    return `${startStr}–${endStr}`;
}

export function formatFreeSlotsSummary(freeSlots = [], { maxSlots = 6, withDurations = true, dayEndMs = null } = {}) {
    if (!Array.isArray(freeSlots) || freeSlots.length === 0) return '';
    const visible = freeSlots.slice(0, maxSlots).map((sl) => {
        const range = formatAvailabilitySlotRange(sl, dayEndMs);
        return withDurations ? `${range} (${formatSlotDuration(sl.minutes)})` : range;
    });
    const extra = freeSlots.length - visible.length;
    return `${visible.join(', ')}${extra > 0 ? ` (+${extra} autre${extra > 1 ? 's' : ''})` : ''}`;
}

/**
 * Calcule tous les créneaux libres et les éléments agenda d'une journée donnée,
 * en tenant compte :
 *  - des préférences de disponibilité (`all_day` ou plage `[start, end]`)
 *  - des événements à cheval sur minuit (ex: 23:00 -> 02:00 la veille)
 *  - des événements multi-jours et des invitations non déclinées
 *  - des tâches To-Do planifiées avec heure (`scheduled_date` contenant 'T' + `duration_minutes`)
 */
export function computeDayAvailability({
    dayDate,
    minStartDate = null,
    calendarEvents = [],
    todos = [],
    todoLists = [],
    todoListShares = [],
    myId = null,
    myEmail = '',
    availabilityConfig = {},
} = {}) {
    const baseDay = dayDate instanceof Date && !Number.isNaN(dayDate.getTime()) ? dayDate : new Date();
    const dayStart = new Date(baseDay.getFullYear(), baseDay.getMonth(), baseDay.getDate(), 0, 0, 0, 0);
    const dayEnd = new Date(baseDay.getFullYear(), baseDay.getMonth(), baseDay.getDate() + 1, 0, 0, 0, 0);
    const dayStartMs = dayStart.getTime();
    const dayEndMs = dayEnd.getTime();
    const dayISO = toLocalISO(dayStart);

    const bounds = resolveDayAvailabilityBounds(availabilityConfig);

    // 1. Événements du calendrier :
    // - L'appartenance au jour affiché suit le jour de début (et la plage pour les événements "journée")
    // - Les événements à cheval sur minuit (ex. 23h30 -> 01h00) bloquent les dispos du lendemain via busyIntervals,
    //   sans être comptés en double dans l'agenda du lendemain.
    const allEventsOnDay = [];
    const allDayEventsOnDay = [];
    const timedEventsOnDay = [];
    const carryOverEventsOnDay = [];
    const busyIntervals = [];

    for (const ev of Array.isArray(calendarEvents) ? calendarEvents : []) {
        if (!ev || !ev.start_time) continue;
        const isOwner = !myId || !ev.user_id || String(ev.user_id) === String(myId);
        const status = String(isOwner ? ev.status || '' : ev.my_status || ev.status || '').trim().toLowerCase();
        if (status === 'declined') continue;

        const startDt = new Date(ev.start_time);
        if (Number.isNaN(startDt.getTime())) continue;

        if (ev.is_all_day) {
            const startISO = parseStrictISODate(ev.start_time) || toLocalISO(startDt);
            const endISO = ev.end_time
                ? (parseStrictISODate(ev.end_time) || toLocalISO(new Date(ev.end_time)))
                : startISO;
            if (startISO && startISO <= dayISO && (!endISO || endISO >= dayISO)) {
                allEventsOnDay.push(ev);
                allDayEventsOnDay.push(ev);
            }
            continue;
        }

        const rawEnd = ev.end_time ? new Date(ev.end_time) : new Date(startDt.getTime() + 60 * 60000);
        const endDt = !Number.isNaN(rawEnd.getTime()) && rawEnd > startDt
            ? rawEnd
            : new Date(startDt.getTime() + 60 * 60000);

        const sMs = startDt.getTime();
        const eMs = endDt.getTime();
        if (sMs < dayEndMs && eMs > dayStartMs) {
            busyIntervals.push({
                s: Math.max(dayStartMs, sMs),
                e: Math.min(dayEndMs, eMs),
            });
            if (sMs >= dayStartMs && sMs < dayEndMs) {
                allEventsOnDay.push(ev);
                timedEventsOnDay.push(ev);
            } else if (sMs < dayStartMs) {
                carryOverEventsOnDay.push(ev);
            }
        }
    }

    allEventsOnDay.sort((a, b) => new Date(a.start_time) - new Date(b.start_time));
    timedEventsOnDay.sort((a, b) => new Date(a.start_time) - new Date(b.start_time));
    carryOverEventsOnDay.sort((a, b) => new Date(a.start_time) - new Date(b.start_time));

    // 2. Tâches To-Do planifiées sur un créneau horaire (scheduled_date avec 'T' + duration_minutes)
    const hasListMetadata = Array.isArray(todoLists) && todoLists.length > 0;
    const accessibleLists = hasListMetadata
        ? filterAccessibleTodoLists({ todoLists, todoListShares, currentUserId: myId, currentEmail: myEmail })
        : [];
    const accessibleListIdsSet = new Set(['default', ...accessibleLists.map((l) => String(l.id))]);

    const timedTodosOnDay = [];
    for (const t of Array.isArray(todos) ? todos : []) {
        if (!t || isTodoCompleted(t)) continue;
        if (hasListMetadata) {
            if (!hasTodoAccess({
                todo: t,
                todoLists,
                todoListShares,
                accessibleListIdsSet,
                currentUserId: myId,
                currentEmail: myEmail,
            })) continue;
        } else {
            const lid = String(t.listId || t.list_id || 'default');
            if (lid === 'default' && myId && t.user_id && String(t.user_id) !== String(myId)) continue;
        }

        const rawSched = t.scheduled_date ? String(t.scheduled_date) : '';
        if (!rawSched.includes('T')) continue;
        const st = new Date(rawSched);
        if (Number.isNaN(st.getTime())) continue;
        const durMin = Math.max(15, Number(t.duration_minutes) || 60);
        const en = new Date(st.getTime() + durMin * 60000);

        const sMs = st.getTime();
        const eMs = en.getTime();
        if (sMs < dayEndMs && eMs > dayStartMs) {
            timedTodosOnDay.push({ ...t, startDate: st, endDate: en, durationMinutes: durMin });
            busyIntervals.push({
                s: Math.max(dayStartMs, sMs),
                e: Math.min(dayEndMs, eMs),
            });
        }
    }
    timedTodosOnDay.sort((a, b) => a.startDate - b.startDate);

    // 3. Fenêtre utile & fusion des créneaux occupés
    const baseWinStartMs = dayStartMs + bounds.startMin * 60000;
    const winEndMs = dayStartMs + bounds.endMin * 60000;

    let effectiveStartMs = baseWinStartMs;
    if (minStartDate instanceof Date && !Number.isNaN(minStartDate.getTime())) {
        // Arrondit à la minute supérieure si des secondes sont déjà entamées
        const ceilNowMs = Math.ceil(minStartDate.getTime() / 60000) * 60000;
        if (ceilNowMs > effectiveStartMs) effectiveStartMs = ceilNowMs;
    }

    const freeSlots = [];
    if (effectiveStartMs < winEndMs) {
        const clippedBusy = busyIntervals
            .map((b) => ({ s: Math.max(effectiveStartMs, b.s), e: Math.min(winEndMs, b.e) }))
            .filter((b) => b.e > b.s)
            .sort((a, b) => (a.s - b.s) || (a.e - b.e));

        const mergedBusy = [];
        for (const blk of clippedBusy) {
            if (mergedBusy.length === 0 || blk.s > mergedBusy[mergedBusy.length - 1].e) {
                mergedBusy.push({ ...blk });
            } else if (blk.e > mergedBusy[mergedBusy.length - 1].e) {
                mergedBusy[mergedBusy.length - 1].e = blk.e;
            }
        }

        let cursorMs = effectiveStartMs;
        for (const blk of mergedBusy) {
            if (blk.s > cursorMs) {
                const mins = Math.round((blk.s - cursorMs) / 60000);
                if (mins >= bounds.minSlotMinutes) {
                    freeSlots.push({
                        start: new Date(cursorMs),
                        end: new Date(blk.s),
                        minutes: mins,
                    });
                }
            }
            if (blk.e > cursorMs) cursorMs = blk.e;
        }
        if (winEndMs > cursorMs) {
            const mins = Math.round((winEndMs - cursorMs) / 60000);
            if (mins >= bounds.minSlotMinutes) {
                freeSlots.push({
                    start: new Date(cursorMs),
                    end: new Date(winEndMs),
                    minutes: mins,
                });
            }
        }
    }

    const totalFreeMinutes = freeSlots.reduce((acc, s) => acc + s.minutes, 0);
    const bestSlot = freeSlots.reduce((best, s) => (!best || s.minutes > best.minutes ? s : best), null);

    return {
        dayISO,
        dayStartMs,
        dayEndMs,
        bounds,
        allEventsOnDay,
        allDayEventsOnDay,
        timedEventsOnDay,
        carryOverEventsOnDay,
        timedTodosOnDay,
        freeSlots,
        totalFreeMinutes,
        bestSlot,
        windowExpired: effectiveStartMs >= winEndMs,
    };
}
