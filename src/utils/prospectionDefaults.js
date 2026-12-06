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

export const DEFAULT_MATERIALS = [
    'Étais',
    'Échafaudage',
    'Grue',
    'Poids lourd',
    'Banches',
];

export const DEFAULT_SCRIPT = [
    {
        title: '1. Passer le standard (30 sec)',
        body: '« Bonjour, je cherche à joindre le responsable de parc ou le chef de dépôt concernant le rachat en lot de matériel de chantier réformé ou dormant (étais, échafaudages, coffrage). Qui gère le parc chez vous ? »',
    },
    {
        title: '2. Accroche Chef de Dépôt',
        body: '« Bonjour, je rachète en grosse quantité directement aux entreprises de gros œuvre pour débarrasser vos dépôts : lots d\'étais, échafaudages, banches, grues ou poids lourds en fin d\'amortissement. On paie comptant avant enlèvement et je viens charger avec mes propres camions. Est-ce que vous avez du matériel qui dort au fond du dépôt ou prévu à la réforme ? »',
    },
    {
        title: '3. Réponses aux objections',
        body: '« On n\'a rien à vendre » :\n« Pas de souci. À quelle période vous faites l\'inventaire ou le tri de fin de gros chantier ? Et si je vous laisse un mail pour le dépôt, vous le gardez sous le coude ? »\n\n« On vend au fur et à mesure » :\n« Justement, je prends le lot complet d\'un coup, même s\'il y a du tri à faire ou des pièces abîmées mélangées, ça vous évite de gérer 15 petits acheteurs. »',
    },
];

export function createDefaultBoardData() {
    return {
        companies: [],
        lots: [],
        departments: [...DEFAULT_DEPARTMENTS],
        materials: [...DEFAULT_MATERIALS],
        script: DEFAULT_SCRIPT.map(s => ({ ...s })),
    };
}

export function normalizeBoardData(raw = {}) {
    return {
        companies: Array.isArray(raw.companies) ? raw.companies : [],
        lots: Array.isArray(raw.lots) ? raw.lots : [],
        departments: Array.isArray(raw.departments) ? raw.departments : [...DEFAULT_DEPARTMENTS],
        materials: Array.isArray(raw.materials) ? raw.materials : [...DEFAULT_MATERIALS],
        script: Array.isArray(raw.script) && raw.script.length > 0 ? raw.script : DEFAULT_SCRIPT.map(s => ({ ...s })),
    };
}

export function getStatusBadgeClass(status) {
    switch (status) {
        case 'À voir (Piste ouverte)':
            return 'bg-white text-black border-white font-bold';
        case 'Offre reçue':
            return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50 font-bold';
        case 'À rappeler':
            return 'bg-amber-500/20 text-amber-400 border-amber-500/40 font-semibold';
        case 'Mail envoyé':
            return 'bg-sky-500/20 text-sky-400 border-sky-500/40';
        case 'Appelé — Rien trouvé':
        case 'Clôturé':
            return 'bg-zinc-900 text-zinc-500 border-zinc-800';
        default:
            return 'bg-zinc-800 text-zinc-200 border-zinc-700';
    }
}
