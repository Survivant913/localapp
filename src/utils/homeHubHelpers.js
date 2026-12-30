import { isTodoCompleted, parseStrictISODate } from './todoAccess.js';
import { computeWeeklySummary, toLocalISO } from './habitEngine.js';
import { normalizeEmail } from './projectHelpers.js';
import { normalizeAvailabilitySettings } from './availabilityEngine.js';

export const HOME_THEME_PRESETS = [
    { id: 'architectural', label: 'Architectural' },
    { id: 'aurora', label: 'Aurore' },
    { id: 'midnight', label: 'Minuit' },
    { id: 'wallpaper', label: 'Image floutée' },
];

export const HOME_WALLPAPER_PRESETS = [
    {
        id: 'obsidian_silk',
        label: 'Soie Nocturne',
        css: 'radial-gradient(circle at 20% 25%, rgba(99,102,241,0.34), transparent 52%), radial-gradient(circle at 80% 75%, rgba(16,185,129,0.26), transparent 55%), linear-gradient(135deg, #0f172a 0%, #18181b 50%, #09090b 100%)',
    },
    {
        id: 'nordic_mist',
        label: 'Brume Nordique',
        css: 'radial-gradient(circle at 75% 20%, rgba(56,189,248,0.28), transparent 50%), radial-gradient(circle at 25% 80%, rgba(168,85,247,0.24), transparent 55%), linear-gradient(160deg, #1e293b 0%, #111827 55%, #09090b 100%)',
    },
    {
        id: 'warm_sand',
        label: 'Sable & Ambre',
        css: 'radial-gradient(circle at 30% 20%, rgba(245,158,11,0.26), transparent 52%), radial-gradient(circle at 75% 80%, rgba(244,63,94,0.2), transparent 55%), linear-gradient(135deg, #27272a 0%, #18181b 60%, #09090b 100%)',
    },
];

export function isValidWallpaperUrl(url) {
    const raw = String(url || '').trim();
    if (!raw) return false;
    return /^https?:\/\/\S+$/i.test(raw) || /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(raw);
}

export function normalizeHomeSettings(rawSettings = {}) {
    const src = rawSettings && typeof rawSettings === 'object' ? rawSettings : {};
    const rawTheme = src.home_theme && typeof src.home_theme === 'object' ? src.home_theme : {};
    const validPreset = HOME_THEME_PRESETS.some((p) => p.id === rawTheme.preset)
        ? rawTheme.preset
        : 'architectural';

    const blurPx = Number.isFinite(Number(rawTheme.blurPx))
        ? Math.max(0, Math.min(36, Math.round(Number(rawTheme.blurPx))))
        : 16;

    const rawPins = Array.isArray(src.home_pins) ? src.home_pins : [];
    const seenPins = new Set();
    const homePins = rawPins
        .filter((p) => p && p.id && p.view && p.title)
        .filter((p) => {
            const key = `${p.type}:${p.itemId}`;
            if (seenPins.has(key)) return false;
            seenPins.add(key);
            return true;
        })
        .slice(0, 8);

    const pinnedModuleIds = Array.isArray(src.home_pinned_modules)
        ? [...new Set(src.home_pinned_modules.map(String))].slice(0, 6)
        : [];

    const moduleOrder = Array.isArray(src.home_module_order)
        ? [...new Set(src.home_module_order.map(String))]
        : [];

    const startupView = src.startup_view === 'dashboard' ? 'dashboard' : 'home';
    const secretaryEnabled = src.home_secretary_enabled !== false;
    const autoSummaryEnabled = src.home_auto_summary_enabled !== false;
    const questionsEnabled = src.home_questions_enabled !== false;
    const favoriteQuestionIds = Array.isArray(src.home_question_favorites)
        ? [...new Set(src.home_question_favorites.map(String).filter(Boolean))]
        : [];
    const availability = normalizeAvailabilitySettings(src);

    return {
        homeTheme: {
            preset: validPreset,
            wallpaperPresetId: HOME_WALLPAPER_PRESETS.some((w) => w.id === rawTheme.wallpaperPresetId)
                ? rawTheme.wallpaperPresetId
                : HOME_WALLPAPER_PRESETS[0].id,
            customImageUrl: isValidWallpaperUrl(rawTheme.customImageUrl) ? String(rawTheme.customImageUrl).trim() : '',
            blurPx,
        },
        homePins,
        pinnedModuleIds,
        moduleOrder,
        startupView,
        secretaryEnabled,
        autoSummaryEnabled,
        questionsEnabled,
        favoriteQuestionIds,
        availability,
    };
}

export function mergeHomeSettings(baseSettings = {}, patch = {}) {
    const cleanBase = baseSettings && typeof baseSettings === 'object' ? baseSettings : {};
    const nextRaw = {
        ...cleanBase,
        ...(patch.homeTheme !== undefined ? { home_theme: patch.homeTheme } : {}),
        ...(patch.homePins !== undefined ? { home_pins: patch.homePins } : {}),
        ...(patch.pinnedModuleIds !== undefined ? { home_pinned_modules: patch.pinnedModuleIds } : {}),
        ...(patch.moduleOrder !== undefined ? { home_module_order: patch.moduleOrder } : {}),
        ...(patch.startupView !== undefined ? { startup_view: patch.startupView } : {}),
        ...(patch.secretaryEnabled !== undefined ? { home_secretary_enabled: Boolean(patch.secretaryEnabled) } : {}),
        ...(patch.autoSummaryEnabled !== undefined ? { home_auto_summary_enabled: Boolean(patch.autoSummaryEnabled) } : {}),
        ...(patch.questionsEnabled !== undefined ? { home_questions_enabled: Boolean(patch.questionsEnabled) } : {}),
        ...(patch.favoriteQuestionIds !== undefined ? { home_question_favorites: patch.favoriteQuestionIds } : {}),
        ...(patch.availability !== undefined ? { availability: normalizeAvailabilitySettings({ availability: patch.availability }) } : {}),
    };
    const norm = normalizeHomeSettings(nextRaw);
    return {
        ...cleanBase,
        home_theme: norm.homeTheme,
        home_pins: norm.homePins,
        home_pinned_modules: norm.pinnedModuleIds,
        home_module_order: norm.moduleOrder,
        startup_view: norm.startupView,
        home_secretary_enabled: norm.secretaryEnabled,
        home_auto_summary_enabled: norm.autoSummaryEnabled,
        home_questions_enabled: norm.questionsEnabled,
        home_question_favorites: norm.favoriteQuestionIds,
        availability: norm.availability,
    };
}

export function orderAndSplitHomeModules(visibleModules = [], pinnedModuleIds = [], moduleOrder = []) {
    const modules = Array.isArray(visibleModules) ? visibleModules : [];
    const orderIdx = new Map((moduleOrder || []).map((id, i) => [String(id), i]));

    const ordered = [...modules].sort((a, b) => {
        const ia = orderIdx.has(String(a.id)) ? orderIdx.get(String(a.id)) : 10000;
        const ib = orderIdx.has(String(b.id)) ? orderIdx.get(String(b.id)) : 10000;
        if (ia !== ib) return ia - ib;
        return 0;
    });

    const pinnedSet = new Set((pinnedModuleIds || []).map(String));
    const featuredModules = ordered.filter((m) => pinnedSet.has(String(m.id)));
    const secondaryModules = ordered.filter((m) => !pinnedSet.has(String(m.id)));

    return {
        orderedModules: ordered,
        featuredModules,
        secondaryModules,
    };
}

export function reorderHomeModuleList(orderedIds = [], targetId, direction) {
    const list = (orderedIds || []).map(String);
    const idx = list.indexOf(String(targetId));
    const swapIdx = direction === 'up' ? idx - 1 : direction === 'down' ? idx + 1 : -1;
    if (idx < 0 || swapIdx < 0 || swapIdx >= list.length) return list;
    const next = [...list];
    const [moved] = next.splice(idx, 1);
    next.splice(swapIdx, 0, moved);
    return next;
}

export function buildHomeDeepLinkPayload(pin) {
    if (!pin || !pin.itemId || !pin.deepLinkType) return null;
    return {
        deepLinkType: pin.deepLinkType,
        module: pin.view,
        itemId: pin.itemId,
    };
}

/**
 * Détecte les urgences / actions immédiates pour le bandeau conditionnel « À traiter maintenant ».
 * Ne renvoie rien si aucune échéance imminente ou action en attente n'existe.
 */
export function computeHomeAttentionItems({
    now = new Date(),
    todayISO = '',
    myId = null,
    myEmail = '',
    settings = {},
    accounts = [],
    hiddenAccounts = [],
    calendarEvents = [],
    todos = [],
    todoLists = [],
    todoShares = [],
    habits = [],
    scheduled = [],
}) {
    const items = [];
    const curTodayISO = todayISO || toLocalISO(now);
    const cleanEmail = normalizeEmail(myEmail);

    // 1. Événement imminent (dans les 2 heures ou en cours)
    if (settings?.showPlanning !== false && Array.isArray(calendarEvents)) {
        const nowMs = now.getTime();
        const horizonMs = nowMs + 2 * 60 * 60 * 1000;
        const imminent = calendarEvents
            .filter((ev) => {
                if (!ev?.start_time) return false;
                const isOwner = !myId || !ev.user_id || String(ev.user_id) === String(myId);
                const declined = (ev.my_status || ev.status) === 'declined';
                if (!isOwner && declined) return false;
                if (ev.is_all_day) {
                    return toLocalISO(new Date(ev.start_time)) === curTodayISO;
                }
                const startMs = new Date(ev.start_time).getTime();
                const endMs = ev.end_time ? new Date(ev.end_time).getTime() : startMs + 30 * 60 * 1000;
                return (startMs <= horizonMs && endMs >= nowMs);
            })
            .sort((a, b) => new Date(a.start_time) - new Date(b.start_time))[0];

        if (imminent) {
            const startDate = new Date(imminent.start_time);
            const minsLeft = Math.round((startDate.getTime() - nowMs) / 60000);
            const timing = imminent.is_all_day
                ? 'Aujourd’hui'
                : minsLeft <= 0
                    ? 'En cours'
                    : `Dans ${minsLeft} min`;
            items.push({
                id: `att_ev_${imminent.id}`,
                view: 'planning',
                kind: 'event',
                tone: minsLeft <= 30 ? 'amber' : 'blue',
                label: `${timing} · ${imminent.title}`,
            });
        }
    }

    // 2. Tâches en retard ou dues aujourd'hui
    if (settings?.showTodo !== false && Array.isArray(todos)) {
        const myTodoShares = new Set(
            (todoShares || [])
                .filter((s) => cleanEmail && normalizeEmail(s?.user_email) === cleanEmail)
                .map((s) => String(s.list_id))
        );
        const allowedListIds = new Set(['default']);
        (todoLists || []).forEach((l) => {
            if (!l || l.id === 'default') return;
            if (!l.user_id || !myId || String(l.user_id) === String(myId) || myTodoShares.has(String(l.id))) {
                allowedListIds.add(String(l.id));
            }
        });

        let overdue = 0;
        let dueToday = 0;
        todos.forEach((t) => {
            if (!t || isTodoCompleted(t)) return;
            const lid = String(t.listId || t.list_id || 'default');
            if (lid === 'default' && t.user_id && myId && String(t.user_id) !== String(myId)) return;
            if (!allowedListIds.has(lid)) return;
            const dl = parseStrictISODate(t.deadline) || parseStrictISODate(t.scheduled_date);
            if (!dl) return;
            if (dl < curTodayISO) overdue += 1;
            else if (dl === curTodayISO) dueToday += 1;
        });

        if (overdue > 0 || dueToday > 0) {
            const parts = [];
            if (overdue > 0) parts.push(`${overdue} en retard`);
            if (dueToday > 0) parts.push(`${dueToday} pour auj.`);
            items.push({
                id: 'att_todos',
                view: 'todo',
                kind: 'todo',
                tone: overdue > 0 ? 'rose' : 'amber',
                label: `Tâches : ${parts.join(' · ')}`,
            });
        }
    }

    // 3. Opérations planifiées dues aujourd'hui ou échues
    if (settings?.showBudget !== false && Array.isArray(scheduled)) {
        const hiddenSet = new Set((hiddenAccounts || []).map(String));
        const visibleAccSet = new Set(
            (accounts || []).filter((a) => !hiddenSet.has(String(a.id))).map((a) => String(a.id))
        );
        const dueScheduled = scheduled.filter((op) => {
            if (!op || op.status === 'executed' || op.status === 'cancelled') return false;
            const acc = String(op.accountId || op.account_id || '');
            if (visibleAccSet.size > 0 && !visibleAccSet.has(acc)) return false;
            const d = parseStrictISODate(op.date);
            return Boolean(d && d <= curTodayISO);
        });
        if (dueScheduled.length > 0) {
            items.push({
                id: 'att_budget',
                view: 'budget',
                kind: 'budget',
                tone: 'amber',
                label: `${dueScheduled.length} échéance${dueScheduled.length > 1 ? 's' : ''} budget à valider`,
            });
        }
    }

    // 4. Habitudes en attente (le soir >= 17h ou rattrapage actif)
    if (settings?.showHabits === true && Array.isArray(habits) && habits.length > 0) {
        const summary = computeWeeklySummary(habits, null, now, now, {
            globalStartDate: settings?.habit_global_start_date || '',
        });
        const pendingHabits = summary.evaluations.filter((ev) => {
            if (!ev.isDueOnTarget) return false;
            return !ev.habit?.history?.some((d) => toLocalISO(d) === curTodayISO);
        });
        const hasCatchup = pendingHabits.some((ev) => ev.isCatchupOnTarget);
        if (pendingHabits.length > 0 && (now.getHours() >= 17 || hasCatchup)) {
            items.push({
                id: 'att_habits',
                view: 'habits',
                kind: 'habit',
                tone: 'emerald',
                label: `${pendingHabits.length} habitude${pendingHabits.length > 1 ? 's' : ''} à valider aujourd’hui`,
            });
        }
    }

    return items.slice(0, 4);
}
