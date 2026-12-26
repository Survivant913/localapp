// Helpers partagés de configuration et de validation des notifications Telegram.
// Le Bot Token reste strictement côté serveur (Secrets Supabase Edge Functions) ;
// seuls chatId, préférences et fuseau horaire sont stockés dans profiles.settings.telegram.

export const TELEGRAM_LEAD_OPTIONS = [
    { value: 5, label: '5 minutes avant' },
    { value: 10, label: '10 minutes avant' },
    { value: 15, label: '15 minutes avant' },
    { value: 30, label: '30 minutes avant' },
    { value: 60, label: '1 heure avant' },
    { value: 120, label: '2 heures avant' },
    { value: 1440, label: '24 heures avant' },
];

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

export const DEFAULT_TELEGRAM_SETTINGS = {
    enabled: false,
    chatId: '',
    leadMinutes: 15,
    notifyEvents: true,
    notifyTodos: true,
    notifyInvites: true,
    notifyMessages: false,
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
        : (settings && typeof settings === 'object' && ('chatId' in settings || 'leadMinutes' in settings || 'notifyEvents' in settings)
            ? settings
            : {});

    const fallbackTz = isValidTimezone(fallbackTimezone) ? fallbackTimezone : detectBrowserTimezone();
    const timezone = isValidTimezone(raw.timezone) ? String(raw.timezone).trim() : fallbackTz;

    return {
        enabled: Boolean(raw.enabled),
        chatId: sanitizeTelegramChatId(raw.chatId),
        leadMinutes: clampLeadMinutes(raw.leadMinutes),
        notifyEvents: raw.notifyEvents !== undefined ? Boolean(raw.notifyEvents) : DEFAULT_TELEGRAM_SETTINGS.notifyEvents,
        notifyTodos: raw.notifyTodos !== undefined ? Boolean(raw.notifyTodos) : DEFAULT_TELEGRAM_SETTINGS.notifyTodos,
        notifyInvites: raw.notifyInvites !== undefined ? Boolean(raw.notifyInvites) : DEFAULT_TELEGRAM_SETTINGS.notifyInvites,
        notifyMessages: raw.notifyMessages !== undefined ? Boolean(raw.notifyMessages) : DEFAULT_TELEGRAM_SETTINGS.notifyMessages,
        timezone,
    };
}

export function mergeTelegramIntoSettings(baseSettings = {}, telegramPatch = {}) {
    const current = normalizeTelegramSettings(baseSettings);
    const nextTelegram = normalizeTelegramSettings({ ...current, ...telegramPatch }, current.timezone);
    return {
        ...(baseSettings && typeof baseSettings === 'object' ? baseSettings : {}),
        telegram: nextTelegram,
    };
}
