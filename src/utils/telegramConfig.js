// Helpers partagés de configuration et de validation des notifications Telegram.
// Le Bot Token reste strictement côté serveur (Secrets Supabase Edge Functions) ;
// seuls chatId, préférences et fuseau horaire sont stockés dans profiles.settings.telegram.

export const TELEGRAM_LEAD_OPTIONS = [
    { value: 0, label: 'À l’heure exacte', shortLabel: 'À l’heure' },
    { value: 5, label: '5 minutes avant', shortLabel: '5 min' },
    { value: 10, label: '10 minutes avant', shortLabel: '10 min' },
    { value: 15, label: '15 minutes avant', shortLabel: '15 min' },
    { value: 30, label: '30 minutes avant', shortLabel: '30 min' },
    { value: 60, label: '1 heure avant', shortLabel: '1 h' },
    { value: 120, label: '2 heures avant', shortLabel: '2 h' },
    { value: 1440, label: '24 heures avant', shortLabel: '24 h' },
];

export const TELEGRAM_DEADLINE_OPTIONS = [
    { id: 'day_before', label: 'La veille (18:00)' },
    { id: 'same_morning', label: 'Le matin du jour J' },
];

export const TELEGRAM_BRIEFING_SECTIONS = [
    { id: 'events', label: 'Événements du jour' },
    { id: 'budget', label: 'Solde actuel de tous les comptes' },
    { id: 'todos', label: 'Total tâches du jour & retards' },
    { id: 'projects', label: 'Échéances Projets & étapes' },
    { id: 'yesterdayRecap', label: 'Bilan veille (retards, habitudes ratées/reportées)' },
];

export const TELEGRAM_BRIEFING_DAYS_OPTIONS = [
    { id: 'all', label: 'Tous les jours' },
    { id: 'weekdays', label: 'Lun – Ven' },
];

const VALID_DEADLINE_IDS = new Set(TELEGRAM_DEADLINE_OPTIONS.map((o) => o.id));

export const TELEGRAM_COMMON_TIMEZONES = [
    'Europe/Paris',
    'Europe/Brussels',
    'Europe/Zurich',
    'Europe/London',
    'America/Montreal',
    'America/New_York',
    'Africa/Casablanca',
    'Africa/Algiers',
    'Africa/Tunis',
    'Indian/Reunion',
    'UTC',
];

export function detectBrowserTimezone() {
    try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (tz && typeof tz === 'string') return tz;
    } catch {
        // Environnement sans Intl complet
    }
    return 'Europe/Paris';
}

export const DEFAULT_MORNING_BRIEFING = {
    enabled: false,
    time: '08:00',
    days: 'all',
    sections: {
        events: true,
        budget: true,
        todos: true,
        projects: true,
        yesterdayRecap: true,
    },
};

export const DEFAULT_HABIT_EVENING_REMINDER = {
    enabled: false,
    time: '20:30',
    onlyIfPending: true,
    includeCatchup: true,
    includeStreakRisk: true,
};

export const TELEGRAM_WEEKLY_DAY_OPTIONS = [
    { value: 0, label: 'Dimanche soir' },
    { value: 6, label: 'Samedi soir' },
    { value: 5, label: 'Vendredi soir' },
    { value: 1, label: 'Lundi matin' },
];

export const TELEGRAM_WEEKLY_SECTIONS = [
    { id: 'budget', label: 'Budget 7 jours & plafonds catégories' },
    { id: 'habits', label: 'Taux habitudes & séries de la semaine' },
    { id: 'todos', label: 'Tâches prioritaires & retards' },
    { id: 'projects', label: 'Avancement projets & échéances' },
    { id: 'nextWeek', label: 'Aperçu agenda des 7 prochains jours' },
];

export const DEFAULT_WEEKLY_REVIEW = {
    enabled: false,
    dayOfWeek: 0,
    time: '19:30',
    sections: {
        budget: true,
        habits: true,
        todos: true,
        projects: true,
        nextWeek: true,
    },
};

export const DEFAULT_BUDGET_ALERT_OPTIONS = {
    safetyThreshold: true,
    dueOperations: true,
    categoryCeilings: true,
};

export const DEFAULT_TELEGRAM_SETTINGS = {
    enabled: false,
    chatId: '',
    leadMinutes: 15,
    leadOffsets: [15, 0],
    deadlineReminders: ['same_morning'],
    deadlineMorningTime: '08:30',
    notifyEvents: true,
    notifyTodos: true,
    notifyInvites: true,
    notifyMessages: true,
    notifyBudget: true,
    notifyProjects: true,
    budgetAlertOptions: { ...DEFAULT_BUDGET_ALERT_OPTIONS },
    morningBriefing: { ...DEFAULT_MORNING_BRIEFING, sections: { ...DEFAULT_MORNING_BRIEFING.sections } },
    habitEveningReminder: { ...DEFAULT_HABIT_EVENING_REMINDER },
    weeklyReview: { ...DEFAULT_WEEKLY_REVIEW, sections: { ...DEFAULT_WEEKLY_REVIEW.sections } },
    timezone: 'Europe/Paris',
};

export function sanitizeTelegramChatId(raw) {
    return String(raw ?? '').trim().replace(/\s+/g, '');
}

export function isValidTelegramChatId(raw) {
    const clean = sanitizeTelegramChatId(raw);
    if (!clean) return false;
    return /^-?\d{5,20}$/.test(clean);
}

export function clampLeadMinutes(raw) {
    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) return DEFAULT_TELEGRAM_SETTINGS.leadMinutes;
    return Math.min(1440, Math.max(1, Math.round(n)));
}

export function normalizeLeadOffsets(rawOffsets, fallbackLeadMinutes = null) {
    if (Array.isArray(rawOffsets)) {
        const set = new Set();
        for (const item of rawOffsets) {
            if (item === null || item === undefined || item === '') continue;
            const n = Number(item);
            if (!Number.isFinite(n) || n < 0) continue;
            set.add(Math.min(1440, Math.round(n)));
        }
        return Array.from(set).sort((a, b) => b - a);
    }

    if (fallbackLeadMinutes !== null && fallbackLeadMinutes !== undefined && fallbackLeadMinutes !== '') {
        const n = Number(fallbackLeadMinutes);
        if (Number.isFinite(n) && n >= 0) {
            return [Math.min(1440, Math.round(n))];
        }
    }

    return [...DEFAULT_TELEGRAM_SETTINGS.leadOffsets];
}

export function normalizeDeadlineReminders(rawList) {
    if (Array.isArray(rawList)) {
        const seen = new Set();
        const out = [];
        for (const id of rawList) {
            const clean = String(id ?? '').trim();
            if (VALID_DEADLINE_IDS.has(clean) && !seen.has(clean)) {
                seen.add(clean);
                out.push(clean);
            }
        }
        return out;
    }
    return [...DEFAULT_TELEGRAM_SETTINGS.deadlineReminders];
}

export function normalizeTimeHHMM(rawTime, fallback = '08:30') {
    const str = String(rawTime || '').trim();
    if (/^([01]\d|2[0-3]):[0-5]\d$/.test(str)) return str;
    return fallback;
}

export function normalizeMorningTime(rawTime) {
    return normalizeTimeHHMM(rawTime, DEFAULT_TELEGRAM_SETTINGS.deadlineMorningTime);
}

export function normalizeMorningBriefing(raw) {
    const obj = raw && typeof raw === 'object' ? raw : {};
    const sec = obj.sections && typeof obj.sections === 'object' ? obj.sections : {};
    return {
        enabled: Boolean(obj.enabled),
        time: normalizeTimeHHMM(obj.time, DEFAULT_MORNING_BRIEFING.time),
        days: obj.days === 'weekdays' ? 'weekdays' : 'all',
        sections: {
            events: sec.events !== undefined ? Boolean(sec.events) : true,
            budget: sec.budget !== undefined ? Boolean(sec.budget) : true,
            todos: sec.todos !== undefined ? Boolean(sec.todos) : true,
            projects: sec.projects !== undefined ? Boolean(sec.projects) : true,
            yesterdayRecap: sec.yesterdayRecap !== undefined ? Boolean(sec.yesterdayRecap) : true,
        },
    };
}

export function normalizeHabitEveningReminder(raw) {
    const obj = raw && typeof raw === 'object' ? raw : {};
    return {
        enabled: Boolean(obj.enabled),
        time: normalizeTimeHHMM(obj.time, DEFAULT_HABIT_EVENING_REMINDER.time),
        onlyIfPending: obj.onlyIfPending !== undefined ? Boolean(obj.onlyIfPending) : DEFAULT_HABIT_EVENING_REMINDER.onlyIfPending,
        includeCatchup: obj.includeCatchup !== undefined ? Boolean(obj.includeCatchup) : DEFAULT_HABIT_EVENING_REMINDER.includeCatchup,
        includeStreakRisk: obj.includeStreakRisk !== undefined ? Boolean(obj.includeStreakRisk) : DEFAULT_HABIT_EVENING_REMINDER.includeStreakRisk,
    };
}

export function normalizeWeeklyReview(raw) {
    const obj = raw && typeof raw === 'object' ? raw : {};
    const sec = obj.sections && typeof obj.sections === 'object' ? obj.sections : {};
    const rawDow = Number(obj.dayOfWeek);
    const validDow = [0, 1, 5, 6].includes(rawDow) ? rawDow : DEFAULT_WEEKLY_REVIEW.dayOfWeek;
    return {
        enabled: Boolean(obj.enabled),
        dayOfWeek: validDow,
        time: normalizeTimeHHMM(obj.time, DEFAULT_WEEKLY_REVIEW.time),
        sections: {
            budget: sec.budget !== undefined ? Boolean(sec.budget) : true,
            habits: sec.habits !== undefined ? Boolean(sec.habits) : true,
            todos: sec.todos !== undefined ? Boolean(sec.todos) : true,
            projects: sec.projects !== undefined ? Boolean(sec.projects) : true,
            nextWeek: sec.nextWeek !== undefined ? Boolean(sec.nextWeek) : true,
        },
    };
}

export function normalizeBudgetAlertOptions(raw) {
    const obj = raw && typeof raw === 'object' ? raw : {};
    return {
        safetyThreshold: obj.safetyThreshold !== undefined ? Boolean(obj.safetyThreshold) : DEFAULT_BUDGET_ALERT_OPTIONS.safetyThreshold,
        dueOperations: obj.dueOperations !== undefined ? Boolean(obj.dueOperations) : DEFAULT_BUDGET_ALERT_OPTIONS.dueOperations,
        categoryCeilings: obj.categoryCeilings !== undefined ? Boolean(obj.categoryCeilings) : DEFAULT_BUDGET_ALERT_OPTIONS.categoryCeilings,
    };
}

export function formatLeadOffsetLabel(offsetMin) {
    const match = TELEGRAM_LEAD_OPTIONS.find((o) => o.value === offsetMin);
    if (match) return match.shortLabel;
    if (offsetMin === 0) return 'À l’heure';
    if (offsetMin % 60 === 0) return `${offsetMin / 60} h`;
    return `${offsetMin} min`;
}

export function isValidTimezone(tz) {
    const str = String(tz || '').trim();
    if (!str) return false;
    try {
        new Intl.DateTimeFormat('fr-FR', { timeZone: str }).format(new Date());
        return true;
    } catch {
        return false;
    }
}

export function normalizeTelegramSettings(settings = {}, fallbackTimezone = null) {
    const raw = (settings && typeof settings === 'object' && settings.telegram && typeof settings.telegram === 'object')
        ? settings.telegram
        : (settings && typeof settings === 'object' && (
            'chatId' in settings ||
            'leadMinutes' in settings ||
            'leadOffsets' in settings ||
            'deadlineReminders' in settings ||
            'morningBriefing' in settings ||
            'habitEveningReminder' in settings ||
            'weeklyReview' in settings ||
            'budgetAlertOptions' in settings ||
            'notifyBudget' in settings ||
            'notifyProjects' in settings ||
            'notifyEvents' in settings
        )
            ? settings
            : {});

    const fallbackTz = isValidTimezone(fallbackTimezone) ? fallbackTimezone : detectBrowserTimezone();
    const timezone = isValidTimezone(raw.timezone) ? String(raw.timezone).trim() : fallbackTz;
    const leadOffsets = normalizeLeadOffsets(raw.leadOffsets, raw.leadMinutes);
    const primaryLead = leadOffsets.find((v) => v > 0) ?? (leadOffsets.includes(0) ? 0 : DEFAULT_TELEGRAM_SETTINGS.leadMinutes);

    return {
        enabled: Boolean(raw.enabled),
        chatId: sanitizeTelegramChatId(raw.chatId),
        leadMinutes: primaryLead === 0 ? 0 : clampLeadMinutes(primaryLead),
        leadOffsets,
        deadlineReminders: normalizeDeadlineReminders(raw.deadlineReminders),
        deadlineMorningTime: normalizeMorningTime(raw.deadlineMorningTime),
        notifyEvents: raw.notifyEvents !== undefined ? Boolean(raw.notifyEvents) : DEFAULT_TELEGRAM_SETTINGS.notifyEvents,
        notifyTodos: raw.notifyTodos !== undefined ? Boolean(raw.notifyTodos) : DEFAULT_TELEGRAM_SETTINGS.notifyTodos,
        notifyInvites: raw.notifyInvites !== undefined ? Boolean(raw.notifyInvites) : DEFAULT_TELEGRAM_SETTINGS.notifyInvites,
        notifyMessages: raw.notifyMessages !== undefined ? Boolean(raw.notifyMessages) : DEFAULT_TELEGRAM_SETTINGS.notifyMessages,
        notifyBudget: raw.notifyBudget !== undefined ? Boolean(raw.notifyBudget) : DEFAULT_TELEGRAM_SETTINGS.notifyBudget,
        notifyProjects: raw.notifyProjects !== undefined ? Boolean(raw.notifyProjects) : DEFAULT_TELEGRAM_SETTINGS.notifyProjects,
        budgetAlertOptions: normalizeBudgetAlertOptions(raw.budgetAlertOptions),
        morningBriefing: normalizeMorningBriefing(raw.morningBriefing),
        habitEveningReminder: normalizeHabitEveningReminder(raw.habitEveningReminder),
        weeklyReview: normalizeWeeklyReview(raw.weeklyReview),
        timezone,
    };
}

export function mergeTelegramIntoSettings(baseSettings = {}, telegramPatch = {}) {
    const current = normalizeTelegramSettings(baseSettings);
    const mergedRaw = {
        ...current,
        ...telegramPatch,
        ...(telegramPatch.budgetAlertOptions ? { budgetAlertOptions: normalizeBudgetAlertOptions(telegramPatch.budgetAlertOptions) } : {}),
        ...(telegramPatch.morningBriefing ? { morningBriefing: normalizeMorningBriefing(telegramPatch.morningBriefing) } : {}),
        ...(telegramPatch.habitEveningReminder ? { habitEveningReminder: normalizeHabitEveningReminder(telegramPatch.habitEveningReminder) } : {}),
        ...(telegramPatch.weeklyReview ? { weeklyReview: normalizeWeeklyReview(telegramPatch.weeklyReview) } : {}),
    };
    const nextTelegram = normalizeTelegramSettings(mergedRaw, current.timezone);
    return {
        ...(baseSettings && typeof baseSettings === 'object' ? baseSettings : {}),
        telegram: nextTelegram,
    };
}
