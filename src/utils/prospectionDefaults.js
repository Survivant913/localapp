export const PROSPECTION_STATUSES = [
    'À appeler',
    'À voir (Piste ouverte)',
    'Mail envoyé',
    'À rappeler',
    'Offre reçue',
    'Appelé — Rien trouvé',
    'Clôturé',
];

export const DEFAULT_DEPARTMENTS = [
    { code: '66', name: 'Pyrénées-Orientales' },
    { code: '34', name: 'Hérault' },
    { code: '11', name: 'Aude' },
    { code: '30', name: 'Gard' },
    { code: '31', name: 'Haute-Garonne' },
    { code: '81', name: 'Tarn' },
    { code: '09', name: 'Ariège' },
    { code: '12', name: 'Aveyron' },
    { code: '84', name: 'Vaucluse' },
    { code: '13', name: 'Bouches-du-Rhône' },
];

export const DEFAULT_MATERIALS = [];

export const DEFAULT_SCRIPT = [];

export function createDefaultBoardData() {
    return {
        companies: [],
        lots: [],
        departments: [...DEFAULT_DEPARTMENTS],
        materials: [],
        script: [],
    };
}

export function normalizeBoardData(raw = {}) {
    return {
        companies: Array.isArray(raw.companies) ? raw.companies : [],
        lots: Array.isArray(raw.lots) ? raw.lots : [],
        departments: Array.isArray(raw.departments) ? raw.departments : [...DEFAULT_DEPARTMENTS],
        materials: Array.isArray(raw.materials) ? raw.materials : [],
        script: Array.isArray(raw.script) ? raw.script : [],
    };
}

export function getStatusBadgeClass(status) {
    switch (status) {
        case 'À voir (Piste ouverte)':
            return 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white font-bold';
        case 'Offre reçue':
            return 'bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border-emerald-500/40 font-bold';
        case 'À rappeler':
            return 'bg-amber-500/15 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 border-amber-500/40 font-semibold';
        case 'Mail envoyé':
            return 'bg-sky-500/15 dark:bg-sky-500/20 text-sky-700 dark:text-sky-400 border-sky-500/40';
        case 'Appelé — Rien trouvé':
        case 'Clôturé':
            return 'bg-zinc-100 dark:bg-zinc-900 text-zinc-500 border-zinc-200 dark:border-zinc-800';
        default:
            return 'bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border-zinc-300 dark:border-zinc-700';
    }
}
