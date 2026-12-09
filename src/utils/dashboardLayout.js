// Registre central, normalisation et préréglages de la grille du Dashboard

export const DASHBOARD_WIDGET_DEFS = [
    {
        id: 'solde',
        flag: 'dcSolde',
        label: 'Trésorerie Globale',
        desc: "Solde actuel, fin de mois et courbe d'évolution 30J",
        defaultSpan: 4,
        allowedSpans: [4, 6, 8, 12],
    },
    {
        id: 'operations',
        flag: 'dcOperations',
        label: 'Opérations à venir',
        desc: 'Échéances planifiées/récurrentes avec validation & report',
        defaultSpan: 8,
        allowedSpans: [4, 6, 8, 12],
    },
    {
        id: 'timeline',
        flag: 'dcTimeline',
        label: 'Timeline (Calendrier)',
        desc: 'Frise chronologique événements, tâches et flux',
        defaultSpan: 12,
        allowedSpans: [6, 8, 12],
    },
    {
        id: 'routines',
        flag: 'dcRoutines',
        label: 'Routines du jour',
        desc: 'Habitudes quotidiennes et rattrapages',
        defaultSpan: 8,
        allowedSpans: [4, 6, 8, 12],
    },
    {
        id: 'agenda',
        flag: 'dcAgenda',
        label: 'Agenda',
        desc: 'Prochains rendez-vous et événements',
        defaultSpan: 4,
        allowedSpans: [4, 6, 8, 12],
    },
    {
        id: 'projets',
        flag: 'dcProjets',
        label: 'Projets Actifs',
        desc: 'Avancement, prochaines étapes et financement',
        defaultSpan: 8,
        allowedSpans: [4, 6, 8, 12],
    },
    {
        id: 'priorites',
        flag: 'dcPriorites',
        label: 'Action Requise',
        desc: 'Tâches prioritaires, du jour et en retard',
        defaultSpan: 4,
        allowedSpans: [4, 6, 8, 12],
    },
    {
        id: 'notes',
        flag: 'dcNotes',
        label: 'Notes Épinglées',
        desc: 'Mémos importants, checklists et brouillon rapide',
        defaultSpan: 12,
        allowedSpans: [4, 6, 8, 12],
    },
];

export const WIDGET_DEF_MAP = Object.fromEntries(DASHBOARD_WIDGET_DEFS.map(d => [d.id, d]));

export const COL_SPAN_CLASSES = {
    4: 'lg:col-span-4',
    6: 'lg:col-span-6',
    8: 'lg:col-span-8',
    12: 'md:col-span-2 lg:col-span-12',
};

export const SPAN_LABELS = {
    4: '1/3',
    6: '1/2',
    8: '2/3',
    12: '100%',
};

export const DEFAULT_DASHBOARD_LAYOUT = DASHBOARD_WIDGET_DEFS.map(d => ({
    id: d.id,
    visible: true,
    span: d.defaultSpan,
    density: 'standard',
}));

export const DASHBOARD_PRESETS = [
    {
        id: 'classic',
        label: 'Classique',
        desc: 'Équilibre finance, routines, projets & agenda',
        layout: DEFAULT_DASHBOARD_LAYOUT,
    },
    {
        id: 'productivity',
        label: 'Exécution',
        desc: 'Timeline, Action Requise, Agenda & Routines en priorité',
        layout: [
            { id: 'timeline', visible: true, span: 12, density: 'standard' },
            { id: 'priorites', visible: true, span: 6, density: 'expanded' },
            { id: 'agenda', visible: true, span: 6, density: 'expanded' },
            { id: 'routines', visible: true, span: 8, density: 'standard' },
            { id: 'operations', visible: true, span: 4, density: 'compact' },
            { id: 'projets', visible: true, span: 6, density: 'standard' },
            { id: 'notes', visible: true, span: 6, density: 'standard' },
            { id: 'solde', visible: true, span: 12, density: 'compact' },
        ],
    },
    {
        id: 'finance',
        label: 'Finance Focus',
        desc: 'Trésorerie & Opérations à venir élargies en haut',
        layout: [
            { id: 'solde', visible: true, span: 6, density: 'expanded' },
            { id: 'operations', visible: true, span: 6, density: 'expanded' },
            { id: 'timeline', visible: true, span: 12, density: 'standard' },
            { id: 'projets', visible: true, span: 8, density: 'standard' },
            { id: 'priorites', visible: true, span: 4, density: 'standard' },
            { id: 'routines', visible: true, span: 6, density: 'compact' },
            { id: 'agenda', visible: true, span: 6, density: 'compact' },
            { id: 'notes', visible: false, span: 12, density: 'compact' },
        ],
    },
    {
        id: 'minimal',
        label: 'Essentiel',
        desc: 'Trésorerie, Opérations, Timeline, Priorités & Agenda',
        layout: [
            { id: 'solde', visible: true, span: 4, density: 'standard' },
            { id: 'operations', visible: true, span: 8, density: 'standard' },
            { id: 'timeline', visible: true, span: 12, density: 'standard' },
            { id: 'priorites', visible: true, span: 6, density: 'standard' },
            { id: 'agenda', visible: true, span: 6, density: 'standard' },
            { id: 'routines', visible: false, span: 8, density: 'standard' },
            { id: 'projets', visible: false, span: 8, density: 'standard' },
            { id: 'notes', visible: false, span: 12, density: 'standard' },
        ],
    },
];

export function normalizeDashboardLayout(settings = {}) {
    const s = settings || {};
    const rawLayout = Array.isArray(s.dashboardLayout) ? s.dashboardLayout : null;
    const seen = new Set();
    const out = [];

    if (rawLayout) {
        rawLayout.forEach(item => {
            if (!item || !item.id || seen.has(item.id)) return;
            const def = WIDGET_DEF_MAP[item.id];
            if (!def) return;
            seen.add(item.id);
            const rawSpan = Number(item.span);
            const span = def.allowedSpans.includes(rawSpan) ? rawSpan : def.defaultSpan;
            const density = ['compact', 'standard', 'expanded'].includes(item.density) ? item.density : 'standard';
            const legacyVal = s[def.flag];
            const visible = typeof item.visible === 'boolean' ? item.visible : (legacyVal ?? true);
            out.push({ id: item.id, visible, span, density });
        });
    }

    DASHBOARD_WIDGET_DEFS.forEach(def => {
        if (seen.has(def.id)) return;
        const legacyVal = s[def.flag];
        out.push({
            id: def.id,
            visible: typeof legacyVal === 'boolean' ? legacyVal : true,
            span: def.defaultSpan,
            density: 'standard',
        });
    });

    return out;
}

export function deriveLegacyDcFlags(layout = []) {
    const flags = {};
    DASHBOARD_WIDGET_DEFS.forEach(def => {
        const found = (layout || []).find(w => w.id === def.id);
        flags[def.flag] = found ? Boolean(found.visible) : true;
    });
    return flags;
}

export function applyDashboardLayoutToSettings(currentSettings = {}, nextLayout = []) {
    const base = { ...(currentSettings || {}) };
    const clean = normalizeDashboardLayout({ ...base, dashboardLayout: nextLayout });
    const legacyFlags = deriveLegacyDcFlags(clean);
    return {
        ...base,
        ...legacyFlags,
        dashboardLayout: clean,
    };
}
