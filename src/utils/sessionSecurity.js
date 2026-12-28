export const EXPIRE_ON_CLOSE_STORAGE_KEY = 'alife_session_expire_on_close';
export const LAST_ACTIVITY_STORAGE_KEY = 'alife_last_activity_at';
export const THEME_STORAGE_KEY = 'freelanceCockpitTheme';
export const IDLE_WARNING_WINDOW_MS = 30000;

export const SESSION_IDLE_OPTIONS = [
    { value: 0, label: 'Désactivée' },
    { value: 5, label: '5 min' },
    { value: 15, label: '15 min' },
    { value: 30, label: '30 min' },
    { value: 60, label: '1 heure' },
    { value: 120, label: '2 heures' },
];

const VALID_IDLE_SET = new Set(SESSION_IDLE_OPTIONS.map((o) => o.value));

export function normalizeSessionSecuritySettings(rawSettings = {}) {
    const src = rawSettings && typeof rawSettings === 'object' ? rawSettings : {};
    const expireOnClose = src.session_expire_on_close === true;
    const parsedIdle = Number(src.session_idle_minutes);
    let idleMinutes = 0;
    if (Number.isFinite(parsedIdle) && parsedIdle > 0) {
        if (VALID_IDLE_SET.has(Math.round(parsedIdle))) {
            idleMinutes = Math.round(parsedIdle);
        } else {
            idleMinutes = Math.max(1, Math.min(480, Math.round(parsedIdle)));
        }
    }
    return { expireOnClose, idleMinutes };
}

export function evaluateIdleState({
    nowMs = Date.now(),
    lastActivityMs = Date.now(),
    idleMinutes = 0,
    warningWindowMs = IDLE_WARNING_WINDOW_MS,
} = {}) {
    const mins = Number(idleMinutes) || 0;
    if (mins <= 0) {
        return { expired: false, warningActive: false, remainingSeconds: 0, elapsedMs: 0 };
    }
    const timeoutMs = mins * 60 * 1000;
    const elapsedMs = Math.max(0, (Number(nowMs) || 0) - (Number(lastActivityMs) || 0));
    const remainingMs = timeoutMs - elapsedMs;
    if (remainingMs <= 0) {
        return { expired: true, warningActive: false, remainingSeconds: 0, elapsedMs };
    }
    const effectiveWarnMs = Math.min(warningWindowMs, Math.max(5000, Math.floor(timeoutMs * 0.4)));
    const warningActive = remainingMs <= effectiveWarnMs;
    return {
        expired: false,
        warningActive,
        remainingSeconds: Math.max(1, Math.ceil(remainingMs / 1000)),
        elapsedMs,
    };
}

export function isSupabaseAuthStorageKey(key) {
    return typeof key === 'string' && key.startsWith('sb-') && key.includes('auth-token');
}

function safeStorageGet(storage, key) {
    try {
        return storage?.getItem(key) ?? null;
    } catch {
        return null;
    }
}

function safeStorageSet(storage, key, val) {
    try {
        storage?.setItem(key, val);
    } catch {}
}

function safeStorageRemove(storage, key) {
    try {
        storage?.removeItem(key);
    } catch {}
}

export function readExpireOnCloseFlag(localSt = typeof window !== 'undefined' ? window.localStorage : null) {
    return safeStorageGet(localSt, EXPIRE_ON_CLOSE_STORAGE_KEY) === '1';
}

/**
 * Synchronise le flag localStorage et migre à chaud les clés d'authentification Supabase
 * entre localStorage et sessionStorage sans déconnecter la session courante.
 */
export function syncSessionStoragePreference(
    expireOnClose,
    localSt = typeof window !== 'undefined' ? window.localStorage : null,
    sessionSt = typeof window !== 'undefined' ? window.sessionStorage : null
) {
    if (!localSt || !sessionSt) return;
    const flag = expireOnClose ? '1' : '0';
    safeStorageSet(localSt, EXPIRE_ON_CLOSE_STORAGE_KEY, flag);

    const src = expireOnClose ? localSt : sessionSt;
    const dst = expireOnClose ? sessionSt : localSt;
    try {
        const keys = [];
        for (let i = 0; i < src.length; i++) {
            const k = src.key(i);
            if (isSupabaseAuthStorageKey(k)) keys.push(k);
        }
        keys.forEach((k) => {
            const val = safeStorageGet(src, k);
            if (val !== null) {
                safeStorageSet(dst, k, val);
            }
            safeStorageRemove(src, k);
        });
    } catch {}
}

export function createAdaptiveAuthStorage(
    localSt = typeof window !== 'undefined' ? window.localStorage : null,
    sessionSt = typeof window !== 'undefined' ? window.sessionStorage : null
) {
    const isSessionMode = () => readExpireOnCloseFlag(localSt);

    return {
        getItem(key) {
            if (!localSt || !sessionSt) return null;
            if (isSessionMode()) {
                return safeStorageGet(sessionSt, key);
            }
            const persisted = safeStorageGet(localSt, key);
            if (persisted !== null) return persisted;
            return safeStorageGet(sessionSt, key);
        },
        setItem(key, value) {
            if (!localSt || !sessionSt) return;
            if (isSessionMode()) {
                safeStorageSet(sessionSt, key, value);
                safeStorageRemove(localSt, key);
            } else {
                safeStorageSet(localSt, key, value);
                safeStorageRemove(sessionSt, key);
            }
        },
        removeItem(key) {
            safeStorageRemove(localSt, key);
            safeStorageRemove(sessionSt, key);
        },
    };
}

export async function performSafeLogout(supabaseClient, onBeforeRedirect = null) {
    try {
        const currentTheme = typeof window !== 'undefined'
            ? safeStorageGet(window.localStorage, THEME_STORAGE_KEY)
            : null;
        const expireOnClose = typeof window !== 'undefined'
            ? readExpireOnCloseFlag(window.localStorage)
            : false;

        await supabaseClient?.auth?.signOut?.().catch(() => {});

        if (typeof window !== 'undefined') {
            try { window.localStorage.clear(); } catch {}
            try { window.sessionStorage.clear(); } catch {}
            if (currentTheme) safeStorageSet(window.localStorage, THEME_STORAGE_KEY, currentTheme);
            if (expireOnClose) safeStorageSet(window.localStorage, EXPIRE_ON_CLOSE_STORAGE_KEY, '1');
            onBeforeRedirect?.();
            window.location.replace(window.location.origin);
        }
    } catch (error) {
        console.error('Erreur déconnexion:', error);
        if (typeof window !== 'undefined') {
            window.location.href = '/';
        }
    }
}
