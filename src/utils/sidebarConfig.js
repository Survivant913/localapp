export const SIDEBAR_MODES = [
    {
        id: 'compact',
        label: 'Barre d’icônes',
        desc: 'Colonne compacte visible quand repliée',
    },
    {
        id: 'floating',
        label: 'Bouton seul',
        desc: 'Barre masquée, seul le bouton dérouler reste',
    },
    {
        id: 'edge',
        label: 'Languette auto',
        desc: 'Plein écran, s’ouvre au clic ou au survol du bord',
    },
];

const VALID_MODES = new Set(SIDEBAR_MODES.map((m) => m.id));

export function normalizeSidebarMode(rawSettings = {}) {
    const mode = String(rawSettings?.sidebar_mode || '').trim().toLowerCase();
    return VALID_MODES.has(mode) ? mode : 'compact';
}
