// Moteur financier partagé pour Budget & Finance (compatible Supabase + partage de comptes)

export const LEGACY_CATEGORY_LABELS = {
    alim: 'Courses & Supermarché',
    logement: 'Loyer & Charges',
    abos: 'Logiciels, Cloud & Outils pro',
    transports: 'Carburant & Énergie',
    sante: 'Médecin généraliste & Spécialiste',
    loisirs: 'Restaurants & Gastronomie',
    matos: 'High-Tech, Informatique & Téléphonie',
    urssaf: 'Impôt sur le revenu',
    frais_bancaires: 'Frais bancaires, Cartes & Cotisations',
    autre: 'Autre dépense',
    salaire: 'Salaire principal',
    'Non catégorisé': 'Autre dépense',
};

export const DEFAULT_BUDGET_CATEGORIES = {
    expense: [
        // Logement & Charges
        'Loyer & Charges',
        'Crédit immobilier',
        'Électricité & Gaz',
        'Eau',
        'Assurance habitation',
        'Taxe foncière & Habitation',
        'Copropriété & Syndic',
        'Travaux, Bricolage & Déco',
        'Électroménager & Meubles',
        // Alimentation & Quotidien
        'Courses & Supermarché',
        'Boulangerie & Commerces de bouche',
        'Marché, Primeur & Boucherie',
        'Cantine & Repas travail',
        // Sorties & Restauration
        'Restaurants & Gastronomie',
        'Fast-food & Livraison (UberEats, Deliveroo)',
        'Cafés, Bars & Soirées',
        'Tabac & Presse',
        // Transports & Véhicules
        'Carburant & Énergie',
        'Assurance véhicule',
        'Entretien, Réparation & Garage',
        'Contrôle technique & Pièces auto',
        'Transports en commun (Métro, Bus, Train)',
        'Péages & Parking',
        'VTC & Taxi',
        'Achat / Crédit / Leasing auto-moto',
        'Vélo & Mobilité douce',
        // Télécoms & Numérique
        'Internet, Fibre & Box',
        'Forfait mobile',
        'Streaming vidéo (Netflix, Disney+, Prime)',
        'Streaming musique (Spotify, Deezer, Apple)',
        'Jeux vidéo & Abonnements gaming',
        'Logiciels, Cloud & Outils pro',
        'Journaux & Presse numérique',
        // Santé & Soins
        'Médecin généraliste & Spécialiste',
        'Pharmacie & Médicaments',
        'Mutuelle santé',
        'Soins dentaires & Orthodontie',
        'Optique & Lunettes',
        'Soins & Rééducation (Kiné, Ostéo)',
        'Coiffeur, Barbier & Esthétique',
        // Famille, Enfants & Animaux
        'Enfants, Garde & Scolarité',
        'Activités enfants & Loisirs',
        'Animaux, Croquettes & Vétérinaire',
        // Shopping & Loisirs
        'Vêtements, Mode & Chaussures',
        'High-Tech, Informatique & Téléphonie',
        'Cadeaux, Anniversaires & Fêtes',
        'Livres, Culture & Loisirs créatifs',
        'Salle de sport & Fitness',
        'Loisirs & Sorties culturelles (Ciné, Spectacles)',
        'Vacances, Hôtels & Billets de voyage',
        // Finances, Impôts & Juridique
        'Frais bancaires, Cartes & Cotisations',
        'Impôt sur le revenu',
        'Taxes diverses',
        'Remboursement dette / prêt personnel',
        'Dons & Œuvres caritatives',
        // Épargne, Investissements & Virements internes
        'Épargne de précaution / Sécurité',
        'Virement vers Livret A / LDDS / LEP',
        'Virement vers Assurance-Vie',
        'Virement vers Plan Épargne Actions (PEA)',
        'Virement vers Compte Titres / Bourse',
        'Investissement Crypto / Métaux précieux',
        'Épargne Projet / Vacances / Achat',
        'Virement compte à compte interne',
        'Virement vers Coffre-fort / Réserve',
        'Formation & Apprentissage',
        'Autre dépense',
    ],
    income: [
        'Salaire principal',
        "Salaire secondaire / Job d'appoint",
        'Revenus Freelance / Micro-entreprise',
        'Primes, Bonus & 13ème mois',
        'Heures supplémentaires & Astreintes',
        'Pourboires & Commissions',
        'Indemnités kilométriques & Frais remboursés',
        'CAF & Allocations familiales',
        'APL & Aides au logement',
        'Allocations chômage (France Travail)',
        'Indemnités Sécurité Sociale (Maladie, Maternité)',
        "Bourses d'études",
        'Pension alimentaire reçue',
        'Revenus locatifs & Airbnb',
        "Dividendes d'actions & Intérêts livrets",
        'Plus-values Bourse & Cryptos',
        "Ventes d'occasion (Vinted, Leboncoin, eBay)",
        'Remboursements de santé (Sécu & Mutuelle)',
        'Remboursements divers (Amis, Achats annulés)',
        'Remboursement de prêt / dette reçue',
        "Cadeaux d'argent, Noël & Anniversaires",
        'Héritage & Donations familiales',
        'Gains aux jeux de hasard & Loterie',
        'Virement compte à compte interne',
        'Virement vers Coffre-fort / Réserve',
        'Épargne Projet / Vacances / Achat',
        'Épargne de précaution / Sécurité',
        'Autre revenu',
    ],
};

export const DEFAULT_DIAGNOSTIC_POLES = {
    expense: [
        {
            id: 'grp_dep_1',
            nom: 'Besoins vitaux',
            couleur: '#ef4444',
            categories: [
                'Loyer & Charges', 'Crédit immobilier', 'Électricité & Gaz', 'Eau', 'Assurance habitation',
                'Taxe foncière & Habitation', 'Copropriété & Syndic', 'Courses & Supermarché',
                'Boulangerie & Commerces de bouche', 'Marché, Primeur & Boucherie', 'Cantine & Repas travail',
                'Carburant & Énergie', 'Assurance véhicule', 'Entretien, Réparation & Garage',
                'Contrôle technique & Pièces auto', 'Transports en commun (Métro, Bus, Train)',
                'Péages & Parking', 'Internet, Fibre & Box', 'Forfait mobile',
                'Médecin généraliste & Spécialiste', 'Pharmacie & Médicaments', 'Mutuelle santé',
                'Soins dentaires & Orthodontie', 'Optique & Lunettes', 'Enfants, Garde & Scolarité',
                'Frais bancaires, Cartes & Cotisations', 'Impôt sur le revenu', 'Taxes diverses',
            ],
        },
        {
            id: 'grp_dep_2',
            nom: 'Envies & Loisirs',
            couleur: '#f59e0b',
            categories: [
                'Travaux, Bricolage & Déco', 'Électroménager & Meubles', 'Restaurants & Gastronomie',
                'Fast-food & Livraison (UberEats, Deliveroo)', 'Cafés, Bars & Soirées', 'Tabac & Presse',
                'VTC & Taxi', 'Vélo & Mobilité douce', 'Streaming vidéo (Netflix, Disney+, Prime)',
                'Streaming musique (Spotify, Deezer, Apple)', 'Jeux vidéo & Abonnements gaming',
                'Logiciels, Cloud & Outils pro', 'Journaux & Presse numérique', 'Soins & Rééducation (Kiné, Ostéo)',
                'Coiffeur, Barbier & Esthétique', 'Activités enfants & Loisirs', 'Animaux, Croquettes & Vétérinaire',
                'Vêtements, Mode & Chaussures', 'High-Tech, Informatique & Téléphonie',
                'Cadeaux, Anniversaires & Fêtes', 'Livres, Culture & Loisirs créatifs', 'Salle de sport & Fitness',
                'Loisirs & Sorties culturelles (Ciné, Spectacles)', 'Vacances, Hôtels & Billets de voyage',
                'Formation & Apprentissage',
            ],
        },
        {
            id: 'grp_dep_3',
            nom: 'Épargne & Dettes',
            couleur: '#10b981',
            categories: [
                'Achat / Crédit / Leasing auto-moto', 'Remboursement dette / prêt personnel',
                'Dons & Œuvres caritatives', 'Épargne de précaution / Sécurité',
                'Virement vers Livret A / LDDS / LEP', 'Virement vers Assurance-Vie',
                'Virement vers Plan Épargne Actions (PEA)', 'Virement vers Compte Titres / Bourse',
                'Investissement Crypto / Métaux précieux', 'Épargne Projet / Vacances / Achat',
                'Virement compte à compte interne', 'Virement vers Coffre-fort / Réserve',
            ],
        },
    ],
    income: [
        {
            id: 'grp_rev_1',
            nom: 'Activité principale',
            couleur: '#10b981',
            categories: [
                'Salaire principal', "Salaire secondaire / Job d'appoint",
                'Revenus Freelance / Micro-entreprise', 'Primes, Bonus & 13ème mois',
                'Heures supplémentaires & Astreintes', 'Pourboires & Commissions',
                'Indemnités kilométriques & Frais remboursés',
            ],
        },
        {
            id: 'grp_rev_2',
            nom: "Revenus d'appoint & Aides",
            couleur: '#38bdf8',
            categories: [
                'CAF & Allocations familiales', 'APL & Aides au logement',
                'Allocations chômage (France Travail)', 'Indemnités Sécurité Sociale (Maladie, Maternité)',
                "Bourses d'études", 'Pension alimentaire reçue',
                "Ventes d'occasion (Vinted, Leboncoin, eBay)", "Cadeaux d'argent, Noël & Anniversaires",
                'Héritage & Donations familiales', 'Gains aux jeux de hasard & Loterie',
                'Épargne de précaution / Sécurité', 'Épargne Projet / Vacances / Achat',
                'Virement vers Coffre-fort / Réserve', 'Virement compte à compte interne',
            ],
        },
        {
            id: 'grp_rev_3',
            nom: 'Remboursements & Placements',
            couleur: '#f59e0b',
            categories: [
                'Revenus locatifs & Airbnb', "Dividendes d'actions & Intérêts livrets",
                'Plus-values Bourse & Cryptos', 'Remboursements de santé (Sécu & Mutuelle)',
                'Remboursements divers (Amis, Achats annulés)', 'Remboursement de prêt / dette reçue',
            ],
        },
    ],
};

export const DEFAULT_CATEGORY_PALETTE = [
    '#ef4444', '#10b981', '#3b82f6', '#f59e0b', '#a855f7',
    '#06b6d4', '#f97316', '#ec4899', '#84cc16', '#6366f1',
    '#14b8a6', '#eab308', '#f43f5e', '#0ea5e9', '#8b5cf6',
    '#22c55e', '#fb923c', '#d946ef', '#2dd4bf', '#facc15',
];

const isValidHexColor = (val) => {
    const s = String(val || '').trim().toLowerCase();
    return /^#[0-9a-f]{6}$/.test(s) ? s : null;
};

const hslToHex = (h, s, l) => {
    const hue = ((Number(h) % 360) + 360) % 360;
    const sat = Math.max(0, Math.min(100, Number(s))) / 100;
    const lit = Math.max(0, Math.min(100, Number(l))) / 100;
    const a = sat * Math.min(lit, 1 - lit);
    const f = (n) => {
        const k = (n + hue / 30) % 12;
        const color = lit - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
        return Math.round(255 * color).toString(16).padStart(2, '0');
    };
    return `#${f(0)}${f(8)}${f(4)}`;
};

/**
 * Associe à chaque catégorie sa couleur personnalisée ou une couleur auto garantie
 * distincte de toutes les autres catégories du graphique (même au-delà de 20+ catégories).
 */
export function resolveCategoryChartColors(categoryNames = [], customColors = {}) {
    const names = Array.isArray(categoryNames) ? categoryNames : [];
    const custom = (customColors && typeof customColors === 'object') ? customColors : {};
    const result = {};
    const used = new Set();

    // 1. Respecter d'abord toutes les couleurs personnalisées valides
    names.forEach((name) => {
        const hex = isValidHexColor(custom[name]);
        if (hex) {
            result[name] = hex;
            used.add(hex);
        }
    });

    // 2. Attribuer aux autres catégories une couleur non utilisée de la palette,
    // puis générer via l'angle d'or HSL -> HEX sans jamais réutiliser une couleur existante.
    let paletteIdx = 0;
    let goldenStep = 0;
    names.forEach((name) => {
        if (result[name]) return;

        let chosen = null;
        while (paletteIdx < DEFAULT_CATEGORY_PALETTE.length) {
            const candidate = DEFAULT_CATEGORY_PALETTE[paletteIdx].toLowerCase();
            paletteIdx += 1;
            if (!used.has(candidate)) {
                chosen = candidate;
                break;
            }
        }

        while (!chosen) {
            const hue = (goldenStep * 137.508) % 360;
            const sat = [78, 66, 86][goldenStep % 3];
            const lit = [54, 44, 62][Math.floor(goldenStep / 3) % 3];
            const candidate = hslToHex(hue, sat, lit);
            goldenStep += 1;
            if (!used.has(candidate) || goldenStep > 500) {
                chosen = candidate;
            }
        }

        result[name] = chosen;
        used.add(chosen);
    });

    return result;
}

export function resolveCategoryLabel(cat, type = 'expense') {
    if (!cat) return type === 'income' ? 'Autre revenu' : 'Autre dépense';
    if (LEGACY_CATEGORY_LABELS[cat]) {
        if (cat === 'autre' && type === 'income') return 'Autre revenu';
        return LEGACY_CATEGORY_LABELS[cat];
    }
    return cat;
}

export function normalizeBudgetConfig(settings = {}) {
    const s = settings || {};
    const expenseCats = Array.isArray(s.budgetCategories?.expense) && s.budgetCategories.expense.length > 0
        ? s.budgetCategories.expense
        : [...DEFAULT_BUDGET_CATEGORIES.expense];
    const incomeCats = Array.isArray(s.budgetCategories?.income) && s.budgetCategories.income.length > 0
        ? s.budgetCategories.income
        : [...DEFAULT_BUDGET_CATEGORIES.income];

    const categoryBudgets = (s.categoryBudgets && typeof s.categoryBudgets === 'object') ? s.categoryBudgets : {};
    const pinnedBudgets = Array.isArray(s.pinnedBudgets)
        ? s.pinnedBudgets
        : Object.keys(categoryBudgets).filter(k => Number(categoryBudgets[k]) > 0);

    const diagnosticPoles = {
        expense: Array.isArray(s.diagnosticPoles?.expense) && s.diagnosticPoles.expense.length > 0
            ? s.diagnosticPoles.expense
            : JSON.parse(JSON.stringify(DEFAULT_DIAGNOSTIC_POLES.expense)),
        income: Array.isArray(s.diagnosticPoles?.income) && s.diagnosticPoles.income.length > 0
            ? s.diagnosticPoles.income
            : JSON.parse(JSON.stringify(DEFAULT_DIAGNOSTIC_POLES.income)),
    };

    const rawColors = (s.categoryColors && typeof s.categoryColors === 'object' && !Array.isArray(s.categoryColors))
        ? s.categoryColors
        : {};
    const categoryColors = {};
    Object.keys(rawColors).forEach((k) => {
        const hex = isValidHexColor(rawColors[k]);
        if (k && hex) categoryColors[k] = hex;
    });

    return {
        budgetCategories: { expense: expenseCats, income: incomeCats },
        categoryBudgets,
        categoryColors,
        pinnedBudgets,
        diagnosticPoles,
        budgetDebts: Array.isArray(s.budgetDebts) ? s.budgetDebts : [],
        plannerMode: s.plannerMode === 'cascade' ? 'cascade' : 'cas_par_cas',
        plannerOrder: Array.isArray(s.plannerOrder) ? s.plannerOrder : [],
        recurringMeta: (s.recurringMeta && typeof s.recurringMeta === 'object') ? s.recurringMeta : {},
        budgetSnapshots: Array.isArray(s.budgetSnapshots) ? s.budgetSnapshots : [],
        hiddenAccounts: Array.isArray(s.hidden_accounts) ? s.hidden_accounts.map(String) : [],
        pinnedPlannerIds: Array.isArray(s.pinnedPlannerIds) ? [...new Set(s.pinnedPlannerIds.map(String))] : [],
    };
}

// --- DATE HELPERS (LOCAL YYYY-MM-DD) ---

export function toISODate(d) {
    if (!d) return getTodayISO();
    if (typeof d === 'string') {
        const clean = d.split('T')[0];
        if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
        const parsed = new Date(d);
        if (!isNaN(parsed.getTime())) return toISODate(parsed);
        return getTodayISO();
    }
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

export function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

export function addDaysISO(dateStr, days) {
    const [y, m, d] = toISODate(dateStr).split('-').map(Number);
    const dt = new Date(y, m - 1, d + days);
    return toISODate(dt);
}

export function getValidDateForMonth(year, monthIndex0to11, targetDay) {
    const lastDayOfMonth = new Date(year, monthIndex0to11 + 1, 0).getDate();
    const day = Math.min(Math.max(1, Number(targetDay) || 1), lastDayOfMonth);
    return toISODate(new Date(year, monthIndex0to11, day));
}

export function calculateNextOccurrence(currentDateISO, periodicity) {
    const iso = toISODate(currentDateISO);
    if (!periodicity) {
        const [y, m, d] = iso.split('-').map(Number);
        let nextYear = y;
        let nextMonthIndex = m;
        if (nextMonthIndex > 11) {
            nextMonthIndex = 0;
            nextYear++;
        }
        return getValidDateForMonth(nextYear, nextMonthIndex, d);
    }

    const type = periodicity.type || 'months';
    const interval = Math.max(1, parseInt(periodicity.interval, 10) || 1);

    if (type === 'days') return addDaysISO(iso, interval);
    if (type === 'weeks') return addDaysISO(iso, interval * 7);
    if (type === 'months') {
        const [y, m, d] = iso.split('-').map(Number);
        const targetDay = periodicity.dayOfMonth || d;
        const totalMonths = y * 12 + (m - 1) + interval;
        const nextYear = Math.floor(totalMonths / 12);
        const nextMonthIndex = totalMonths % 12;
        return getValidDateForMonth(nextYear, nextMonthIndex, targetDay);
    }
    if (type === 'years') {
        const [y, m, d] = iso.split('-').map(Number);
        return getValidDateForMonth(y + interval, m - 1, d);
    }
    return addDaysISO(iso, 30);
}

export function formatEuro(amount) {
    const num = Number(amount) || 0;
    return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(num);
}

// --- TAGS ---

export function extractTags(str) {
    if (!str) return [];
    const matches = String(str).match(/#([a-zA-Z0-9_\u00C0-\u017F-]+)/g);
    return matches ? matches.map(t => t.trim()) : [];
}

export function stripTags(str) {
    if (!str) return '';
    return String(str).replace(/#([a-zA-Z0-9_\u00C0-\u017F-]+)/g, '').replace(/\s{2,}/g, ' ').trim();
}

// --- BALANCES & PROJECTIONS (RESPECTS SHARED & HIDDEN ACCOUNTS) ---

export function getVisibleAccounts(accounts = [], hiddenAccounts = []) {
    const hiddenSet = new Set((hiddenAccounts || []).map(String));
    return (accounts || []).filter(a => a && a.id && !hiddenSet.has(String(a.id)));
}

export function isTransferTx(t) {
    const desc = String(t?.description || '');
    return t?.isTransfer === true || desc.startsWith('Virement vers ') || desc.startsWith('Virement reçu de ') || desc.startsWith('Virement (Rec.)') || desc.startsWith('Virement reçu (Rec.)');
}

export function calculateAccountBalance(transactions = [], accountId, maxDateISO = null) {
    const limit = maxDateISO || getTodayISO();
    let total = 0;
    (transactions || []).forEach(t => {
        const accId = String(t.accountId || t.account_id || '');
        if (accId !== String(accountId)) return;
        const txDate = toISODate(t.date);
        if (txDate <= limit) {
            const amt = Number(t.amount) || 0;
            if (t.type === 'income') total += amt;
            else if (t.type === 'expense') total -= amt;
        }
    });
    return Math.round(total * 100) / 100;
}

export function calculateTotalBalance(accounts = [], transactions = [], hiddenAccounts = [], accountFilter = 'ALL', maxDateISO = null) {
    const limit = maxDateISO || getTodayISO();
    if (accountFilter !== 'ALL') {
        return calculateAccountBalance(transactions, accountFilter, limit);
    }
    const visibleIds = new Set(getVisibleAccounts(accounts, hiddenAccounts).map(a => String(a.id)));
    let total = 0;
    (transactions || []).forEach(t => {
        const accId = String(t.accountId || t.account_id || '');
        if (!visibleIds.has(accId)) return;
        const txDate = toISODate(t.date);
        if (txDate <= limit) {
            const amt = Number(t.amount) || 0;
            if (t.type === 'income') total += amt;
            else if (t.type === 'expense') total -= amt;
        }
    });
    return Math.round(total * 100) / 100;
}

export function calculateSafetyBase(safetyBases = {}, accounts = [], hiddenAccounts = [], accountFilter = 'ALL') {
    if (accountFilter !== 'ALL') {
        return Number(safetyBases?.[accountFilter]) || 0;
    }
    return getVisibleAccounts(accounts, hiddenAccounts).reduce((sum, acc) => {
        return sum + (Number(safetyBases?.[acc.id]) || 0);
    }, 0);
}

export function getSimulatedFutureFlows(scheduled = [], recurring = [], recurringMeta = {}, accounts = [], hiddenAccounts = [], startISO, endISO, accountFilter = 'ALL') {
    const events = [];
    const visibleIds = new Set(getVisibleAccounts(accounts, hiddenAccounts).map(a => String(a.id)));
    const getAccName = (id) => accounts.find(a => String(a.id) === String(id))?.name || 'Compte';

    const pushItem = (item, dateStr, source) => {
        const amt = Number(item.amount) || 0;
        const srcId = String(item.accountId || item.account_id || '');
        const dstId = String(item.targetAccountId || item.target_account_id || '');

        if (item.type === 'transfer') {
            if (accountFilter === 'ALL') {
                if (!visibleIds.has(srcId) && !visibleIds.has(dstId)) return;
                events.push({
                    id: item.id,
                    date: dateStr,
                    impact: 0,
                    amount: amt,
                    isTransfer: true,
                    type: 'transfer',
                    accountId: srcId,
                    targetAccountId: dstId,
                    description: item.description || `Virement vers ${getAccName(dstId)}`,
                    category: resolveCategoryLabel(item.category, 'expense'),
                    source,
                });
            } else if (srcId === String(accountFilter)) {
                events.push({
                    id: item.id,
                    date: dateStr,
                    impact: -amt,
                    amount: amt,
                    isTransfer: true,
                    type: 'expense',
                    accountId: srcId,
                    targetAccountId: dstId,
                    description: `Virement vers ${getAccName(dstId)} : ${item.description || ''}`,
                    category: resolveCategoryLabel(item.category, 'expense'),
                    source,
                });
            } else if (dstId === String(accountFilter)) {
                events.push({
                    id: item.id,
                    date: dateStr,
                    impact: amt,
                    amount: amt,
                    isTransfer: true,
                    type: 'income',
                    accountId: dstId,
                    targetAccountId: srcId,
                    description: `Virement de ${getAccName(srcId)} : ${item.description || ''}`,
                    category: resolveCategoryLabel(item.category, 'income'),
                    source,
                });
            }
        } else {
            if (accountFilter !== 'ALL' && srcId !== String(accountFilter)) return;
            if (accountFilter === 'ALL' && !visibleIds.has(srcId)) return;
            events.push({
                id: item.id,
                date: dateStr,
                impact: item.type === 'income' ? amt : -amt,
                amount: amt,
                isTransfer: false,
                type: item.type,
                accountId: srcId,
                description: item.description,
                category: resolveCategoryLabel(item.category, item.type),
                source,
            });
        }
    };

    (scheduled || []).forEach(s => {
        if (s.status !== 'pending') return;
        const d = toISODate(s.date);
        if (d >= startISO && d <= endISO) {
            pushItem(s, d, 'PLANIFIÉ');
        }
    });

    (recurring || []).forEach(r => {
        const meta = recurringMeta?.[r.id] || {};
        if (meta.paused) return;
        const periodicity = meta.periodicity || {
            type: 'months',
            interval: 1,
            dayOfMonth: r.dayOfMonth || r.day_of_month || 1,
        };
        const endDate = (r.endDate || r.end_date) ? toISODate(r.endDate || r.end_date) : null;
        let d = toISODate(r.nextDueDate || r.next_due_date || getTodayISO());
        let guard = 0;
        while (d <= endISO && guard < 5000) {
            if (endDate && d > endDate) break;
            if (d >= startISO) {
                pushItem(r, d, 'RÉCURRENT');
            }
            const next = calculateNextOccurrence(d, periodicity);
            if (!next || next <= d) break;
            d = next;
            guard++;
        }
    });

    return events.sort((a, b) => a.date.localeCompare(b.date));
}

export function buildDashboardSeries(accounts, transactions, scheduled, recurring, recurringMeta, hiddenAccounts, days = 15, accountFilter = 'ALL') {
    const today = getTodayISO();
    const endISO = addDaysISO(today, days);
    const futureFlows = getSimulatedFutureFlows(scheduled, recurring, recurringMeta, accounts, hiddenAccounts, addDaysISO(today, 1), endISO, accountFilter);

    const futureMap = {};
    futureFlows.forEach(f => {
        futureMap[f.date] = (futureMap[f.date] || 0) + f.impact;
    });

    const points = [];
    let currentBalance = 0;
    for (let i = -days; i <= days; i++) {
        const dISO = addDaysISO(today, i);
        if (i <= 0) {
            currentBalance = calculateTotalBalance(accounts, transactions, hiddenAccounts, accountFilter, dISO);
            points.push({ date: dISO, value: currentBalance, future: false });
        } else {
            currentBalance = Math.round((currentBalance + (futureMap[dISO] || 0)) * 100) / 100;
            points.push({ date: dISO, value: currentBalance, future: true });
        }
    }
    return points;
}

// --- WHAT-IF SIMULATION STORAGE ---

export function loadWhatIfSimulation() {
    try {
        const rawC = localStorage.getItem('alife_whatif_chocs');
        const rawV = localStorage.getItem('alife_whatif_vars');
        return {
            chocs: rawC ? JSON.parse(rawC) : [],
            vars: rawV ? JSON.parse(rawV) : [],
        };
    } catch {
        return { chocs: [], vars: [] };
    }
}

export function saveWhatIfSimulation(chocs, vars) {
    try {
        localStorage.setItem('alife_whatif_chocs', JSON.stringify(chocs || []));
        localStorage.setItem('alife_whatif_vars', JSON.stringify(vars || []));
    } catch {}
}

export function getAllWhatIfFlows(chocs = [], vars = [], startISO, endISO, accountFilter = 'ALL') {
    const flows = [];
    (chocs || []).forEach(c => {
        if (c.date >= startISO && c.date <= endISO) {
            if (accountFilter === 'ALL' || !c.accountId || c.accountId === 'ALL' || String(c.accountId) === String(accountFilter)) {
                flows.push({
                    id: c.id,
                    description: c.description,
                    amount: Number(c.amount) || 0,
                    type: c.type || (Number(c.amount) >= 0 ? 'income' : 'expense'),
                    category: c.category || 'Simulation',
                    date: c.date,
                    accountId: c.accountId || 'ALL',
                    isSimulation: true,
                    isVariation: false,
                });
            }
        }
    });

    (vars || []).forEach(v => {
        if (accountFilter !== 'ALL' && v.accountId && v.accountId !== 'ALL' && String(v.accountId) !== String(accountFilter)) return;
        if (!v.debut || !v.cadence) return;
        let cur = toISODate(v.debut);
        const periodicity = { type: v.cadence.unite || 'months', interval: Number(v.cadence.intervalle) || 1 };
        let iter = 0;
        while (cur <= endISO && iter < 5000) {
            iter++;
            if (cur >= startISO) {
                flows.push({
                    id: `${v.id}_${cur}`,
                    description: v.description,
                    amount: Number(v.amount) || 0,
                    type: v.type || (Number(v.amount) >= 0 ? 'income' : 'expense'),
                    category: v.category || 'Simulation',
                    date: cur,
                    accountId: v.accountId || 'ALL',
                    isSimulation: true,
                    isVariation: true,
                    cadenceText: `Tous les ${periodicity.interval} ${periodicity.type}`,
                });
            }
            const next = calculateNextOccurrence(cur, periodicity);
            if (!next || next <= cur) break;
            cur = next;
        }
    });

    return flows;
}

// --- EXÉCUTION & REPORT D'OPÉRATIONS À VENIR (PARTAGÉ BUDGET & DASHBOARD) ---

export function executeFutureBudgetOperation({ item, data, targetDateISO = null }) {
    if (!item || !data) return null;
    const budgetData = data.budget || {};
    const accounts = Array.isArray(budgetData.accounts) ? budgetData.accounts : [];
    const transactionsList = Array.isArray(budgetData.transactions) ? budgetData.transactions : [];
    const scheduledList = Array.isArray(budgetData.scheduled) ? budgetData.scheduled : [];
    const recurringList = Array.isArray(budgetData.recurring) ? budgetData.recurring : [];
    const validAccIds = new Set(accounts.filter(a => a && a.id).map(a => String(a.id)));

    const execISO = targetDateISO && /^\d{4}-\d{2}-\d{2}$/.test(targetDateISO) ? targetDateISO : getTodayISO();
    const execFullISO = `${execISO}T12:00:00.000Z`;
    const baseId = Date.now();
    const budgetConfig = normalizeBudgetConfig({ ...(data?.profile?.settings || {}), ...(data?.settings || {}) });
    const createdTx = [];

    if (item.source === 'PLANIFIÉ') {
        const sched = scheduledList.find(s => String(s.id) === String(item.id));
        if (!sched || sched.status !== 'pending') return null;

        const srcId = sched.accountId || sched.account_id;
        const dstId = sched.targetAccountId || sched.target_account_id;
        if (!validAccIds.has(String(srcId))) return null;

        const amt = Number(sched.amount ?? item.amount) || 0;
        const dbReqs = [];
        if (sched.type === 'transfer' && dstId) {
            if (!validAccIds.has(String(dstId))) return null;
            const srcName = accounts.find(a => String(a.id) === String(srcId))?.name || 'Source';
            const dstName = accounts.find(a => String(a.id) === String(dstId))?.name || 'Cible';
            const t1 = { id: baseId, amount: amt, date: execFullISO, archived: false, type: 'expense', description: `Virement vers ${dstName} : ${sched.description}`, accountId: srcId, category: sched.category || 'autre' };
            const t2 = { id: baseId + 1, amount: amt, date: execFullISO, archived: false, type: 'income', description: `Virement reçu de ${srcName} : ${sched.description}`, accountId: dstId, category: sched.category || 'autre' };
            createdTx.push(t1, t2);
            dbReqs.push({ table: 'transactions', data: [{ ...t1, account_id: t1.accountId }, { ...t2, account_id: t2.accountId }], action: 'insert' });
        } else {
            const t = { id: baseId, amount: amt, date: execFullISO, archived: false, type: sched.type, description: sched.description, accountId: srcId, category: sched.category || 'autre' };
            createdTx.push(t);
            dbReqs.push({ table: 'transactions', data: { ...t, account_id: t.accountId }, action: 'insert' });
        }

        dbReqs.push({ table: 'scheduled', id: sched.id, data: { status: 'executed', account_id: srcId }, action: 'update' });
        const nextScheduled = scheduledList.map(s => String(s.id) === String(sched.id) ? { ...s, status: 'executed' } : s);
        const nextTransactions = [...createdTx, ...transactionsList].sort((a, b) => new Date(b.date) - new Date(a.date));
        return {
            nextData: { ...data, budget: { ...budgetData, transactions: nextTransactions, scheduled: nextScheduled } },
            dbReqs,
            createdTx,
        };
    }

    const rec = recurringList.find(r => String(r.id) === String(item.id));
    if (!rec) return null;
    const srcId = rec.accountId || rec.account_id;
    const dstId = rec.targetAccountId || rec.target_account_id;
    if (!validAccIds.has(String(srcId))) return null;

    const amt = Number(rec.amount ?? item.amount) || 0;
    const dbReqs = [];
    if (rec.type === 'transfer' && dstId) {
        if (!validAccIds.has(String(dstId))) return null;
        const t1 = { id: baseId, amount: amt, date: execFullISO, archived: false, type: 'expense', description: `Virement (Rec.) : ${rec.description}`, accountId: srcId, category: rec.category || 'autre' };
        const t2 = { id: baseId + 1, amount: amt, date: execFullISO, archived: false, type: 'income', description: `Virement reçu (Rec.) : ${rec.description}`, accountId: dstId, category: rec.category || 'autre' };
        createdTx.push(t1, t2);
        dbReqs.push({ table: 'transactions', data: [{ ...t1, account_id: t1.accountId }, { ...t2, account_id: t2.accountId }], action: 'insert' });
    } else {
        const t = { id: baseId, amount: amt, date: execFullISO, archived: false, type: rec.type, description: rec.description, accountId: srcId, category: rec.category || 'autre' };
        createdTx.push(t);
        dbReqs.push({ table: 'transactions', data: { ...t, account_id: t.accountId }, action: 'insert' });
    }

    const meta = budgetConfig.recurringMeta?.[rec.id] || {};
    const periodicity = meta.periodicity || { type: 'months', interval: 1, dayOfMonth: rec.dayOfMonth || rec.day_of_month || 1 };
    const curNext = toISODate(rec.nextDueDate || rec.next_due_date || getTodayISO());
    const baseDate = item.date && item.date > curNext ? item.date : curNext;
    const nextDateISO = calculateNextOccurrence(baseDate, periodicity);
    const nextDueFull = `${nextDateISO}T12:00:00.000Z`;
    dbReqs.push({ table: 'recurring', id: rec.id, data: { next_due_date: nextDueFull, account_id: srcId }, action: 'update' });
    const nextRecurring = recurringList.map(r => String(r.id) === String(rec.id) ? { ...r, nextDueDate: nextDueFull, next_due_date: nextDueFull } : r);
    const nextTransactions = [...createdTx, ...transactionsList].sort((a, b) => new Date(b.date) - new Date(a.date));

    return {
        nextData: { ...data, budget: { ...budgetData, transactions: nextTransactions, recurring: nextRecurring } },
        dbReqs,
        createdTx,
    };
}

export function rescheduleFutureBudgetOperation({ item, data, newDateISO }) {
    if (!item || !data || !newDateISO || !/^\d{4}-\d{2}-\d{2}$/.test(newDateISO)) return null;
    const budgetData = data.budget || {};
    const accounts = Array.isArray(budgetData.accounts) ? budgetData.accounts : [];
    const scheduledList = Array.isArray(budgetData.scheduled) ? budgetData.scheduled : [];
    const recurringList = Array.isArray(budgetData.recurring) ? budgetData.recurring : [];
    const validAccIds = new Set(accounts.filter(a => a && a.id).map(a => String(a.id)));

    if (item.source === 'PLANIFIÉ') {
        const sched = scheduledList.find(s => String(s.id) === String(item.id));
        if (!sched || sched.status !== 'pending') return null;
        const srcId = sched.accountId || sched.account_id;
        if (!validAccIds.has(String(srcId))) return null;

        const nextScheduled = scheduledList
            .map(s => String(s.id) === String(sched.id) ? { ...s, date: newDateISO } : s)
            .sort((a, b) => toISODate(a.date).localeCompare(toISODate(b.date)));

        return {
            nextData: { ...data, budget: { ...budgetData, scheduled: nextScheduled } },
            dbReqs: [{ table: 'scheduled', id: sched.id, data: { date: newDateISO, account_id: srcId }, action: 'update' }],
        };
    }

    const rec = recurringList.find(r => String(r.id) === String(item.id));
    if (!rec) return null;
    const srcId = rec.accountId || rec.account_id;
    if (!validAccIds.has(String(srcId))) return null;

    const nextDueFull = `${newDateISO}T12:00:00.000Z`;
    const nextRecurring = recurringList.map(r => String(r.id) === String(rec.id)
        ? { ...r, nextDueDate: nextDueFull, next_due_date: nextDueFull }
        : r
    );

    return {
        nextData: { ...data, budget: { ...budgetData, recurring: nextRecurring } },
        dbReqs: [{ table: 'recurring', id: rec.id, data: { next_due_date: nextDueFull, account_id: srcId }, action: 'update' }],
    };
}

// --- PLANIFICATEUR D'ENVIES & OBJECTIFS D'ACHAT (PARTAGÉ BUDGET & DASHBOARD) ---

export function sortPlannerItems(plannerItems = [], plannerOrder = []) {
    const order = Array.isArray(plannerOrder) ? plannerOrder.map(String) : [];
    const items = [...(plannerItems || [])];
    items.sort((a, b) => {
        const ia = order.indexOf(String(a?.id));
        const ib = order.indexOf(String(b?.id));
        if (ia === -1 && ib === -1) return 0;
        if (ia === -1) return 1;
        if (ib === -1) return -1;
        return ia - ib;
    });
    return items;
}

const diffDaysISO = (fromISO, toISO) => {
    const [y1, m1, d1] = toISODate(fromISO).split('-').map(Number);
    const [y2, m2, d2] = toISODate(toISO).split('-').map(Number);
    const utc1 = Date.UTC(y1, (m1 || 1) - 1, d1 || 1);
    const utc2 = Date.UTC(y2, (m2 || 1) - 1, d2 || 1);
    return Math.round((utc2 - utc1) / 86400000);
};

const getCycleAverageDays = (periodicity = {}) => {
    const unit = String(periodicity?.type || periodicity?.unite || 'months').toLowerCase();
    const interval = Math.max(1, parseInt(periodicity?.interval ?? periodicity?.intervalle, 10) || 1);
    if (unit === 'days' || unit === 'day' || unit === 'jours' || unit === 'jour') return interval;
    if (unit === 'weeks' || unit === 'week' || unit === 'semaines' || unit === 'semaine') return interval * 7;
    if (unit === 'years' || unit === 'year' || unit === 'ans' || unit === 'an') return interval * 365.25;
    return interval * 30.4375;
};

const computePerpetualDailyNetRate = ({ accId, recurring = [], recurringMeta = {}, simVars = [], withSim = false }) => {
    const accStr = String(accId);
    let dailyRate = 0;

    (recurring || []).forEach(r => {
        if (!r) return;
        const meta = recurringMeta?.[r.id] || {};
        if (meta.paused) return;
        // Seuls les flux récurrents SANS date de fin continuent à l'infini
        if (r.endDate || r.end_date) return;

        const srcId = String(r.accountId || r.account_id || '');
        const dstId = String(r.targetAccountId || r.target_account_id || '');
        const amt = Number(r.amount) || 0;
        if (amt <= 0) return;

        let signedImpact = 0;
        if (r.type === 'transfer') {
            if (srcId === accStr) signedImpact -= amt;
            if (dstId === accStr) signedImpact += amt;
        } else if (srcId === accStr) {
            signedImpact = r.type === 'income' ? amt : -amt;
        }
        if (signedImpact === 0) return;

        const periodicity = meta.periodicity || {
            type: 'months',
            interval: 1,
            dayOfMonth: r.dayOfMonth || r.day_of_month || 1,
        };
        dailyRate += signedImpact / getCycleAverageDays(periodicity);
    });

    if (withSim) {
        (simVars || []).forEach(v => {
            if (!v || v.fin || v.endDate) return;
            if (v.accountId && v.accountId !== 'ALL' && String(v.accountId) !== accStr) return;
            const signedImpact = Number(v.amount) || 0;
            if (signedImpact === 0) return;
            dailyRate += signedImpact / getCycleAverageDays(v.cadence || {});
        });
    }

    return dailyRate;
};

export function estimatePlannerPurchaseDate({
    accId,
    targetCost,
    cumulatedBefore = 0,
    safetyBases = {},
    transactions = [],
    scheduled = [],
    recurring = [],
    accounts = [],
    budgetConfig = {},
    whatIfSim = null,
    withSim = false,
    todayISO = null,
}) {
    const today = todayISO || getTodayISO();
    const baseSecu = Number(safetyBases?.[accId]) || 0;
    const realBal = calculateAccountBalance(transactions, accId, today);
    let initBal = realBal;

    const sim = whatIfSim || { chocs: [], vars: [] };
    if (withSim) {
        (sim.chocs || []).forEach(c => {
            if (c.date <= today && (!c.accountId || c.accountId === 'ALL' || String(c.accountId) === String(accId))) {
                initBal += Number(c.amount) || 0;
            }
        });
        (sim.vars || []).forEach(v => {
            if (v.debut <= today && (!v.accountId || v.accountId === 'ALL' || String(v.accountId) === String(accId))) {
                initBal += Number(v.amount) || 0;
            }
        });
    }

    const required = baseSecu + cumulatedBefore + targetCost;
    if (initBal >= required) {
        return { reached: true, immediate: true, date: null, days: 0, text: '[FINANCEMENT DISPONIBLE MAINTENANT]' };
    }

    const hiddenAccounts = budgetConfig?.hiddenAccounts || [];
    const recurringMeta = budgetConfig?.recurringMeta || {};
    const accStr = String(accId);

    // Simuler exactement jusqu'à la fin de tous les flux bornés (max 10 ans, min 5 ans)
    let latestBoundedDays = 0;
    const considerBoundedDate = (rawDate) => {
        if (!rawDate) return;
        const d = toISODate(rawDate);
        if (d > today) {
            const diff = diffDaysISO(today, d);
            if (diff > latestBoundedDays) latestBoundedDays = diff;
        }
    };
    (scheduled || []).forEach(s => {
        if (s?.status !== 'pending') return;
        if (String(s.accountId || s.account_id || '') === accStr || String(s.targetAccountId || s.target_account_id || '') === accStr) {
            considerBoundedDate(s.date);
        }
    });
    (recurring || []).forEach(r => {
        if (!r || recurringMeta?.[r.id]?.paused) return;
        if ((r.endDate || r.end_date) && (String(r.accountId || r.account_id || '') === accStr || String(r.targetAccountId || r.target_account_id || '') === accStr)) {
            considerBoundedDate(r.endDate || r.end_date);
        }
    });
    if (withSim) {
        (sim.chocs || []).forEach(c => {
            if (!c.accountId || c.accountId === 'ALL' || String(c.accountId) === accStr) {
                considerBoundedDate(c.date);
            }
        });
    }

    const horizon = Math.min(3650, Math.max(1825, latestBoundedDays + 1));
    const endISO = addDaysISO(today, horizon);
    const future = getSimulatedFutureFlows(scheduled, recurring, recurringMeta, accounts, hiddenAccounts, addDaysISO(today, 1), endISO, accId);
    const fluxMap = {};
    future.forEach(f => { fluxMap[f.date] = (fluxMap[f.date] || 0) + f.impact; });

    // Inclure d'éventuelles transactions datées dans le futur sur ce compte (flux ponctuels)
    (transactions || []).forEach(t => {
        if (!t || String(t.accountId || t.account_id || '') !== accStr) return;
        const txDate = toISODate(t.date);
        if (txDate > today && txDate <= endISO) {
            const amt = Number(t.amount) || 0;
            if (amt !== 0) {
                fluxMap[txDate] = (fluxMap[txDate] || 0) + (t.type === 'income' ? amt : -amt);
            }
        }
    });

    if (withSim) {
        getAllWhatIfFlows(sim.chocs, sim.vars, addDaysISO(today, 1), endISO, accId).forEach(fs => {
            fluxMap[fs.date] = (fluxMap[fs.date] || 0) + (Number(fs.amount) || 0);
        });
    }

    let cur = initBal;
    for (let i = 1; i <= horizon; i++) {
        const dISO = addDaysISO(today, i);
        const delta = fluxMap[dISO] || 0;
        cur += delta;
        if (cur >= required) {
            return { reached: true, immediate: false, date: dISO, days: i, text: `DATE ESTIMÉE : ${dISO} (DANS ${i} JOURS)` };
        }
    }

    // Après la fin de tous les flux bornés, seul un excédent récurrent perpétuel (sans date de fin) peut encore financer l'objectif
    const ongoingDailyRate = computePerpetualDailyNetRate({
        accId,
        recurring,
        recurringMeta,
        simVars: sim.vars,
        withSim,
    });

    if (ongoingDailyRate > 1e-6) {
        const missing = required - cur;
        const extraDays = Math.ceil(missing / ongoingDailyRate);
        const totalDays = horizon + extraDays;
        const months = Math.ceil(totalDays / 30.4375);
        if (months <= 240) {
            return { reached: false, immediate: false, date: null, days: totalDays, text: `ESTIMATION : ENVIRON ${months} MOIS` };
        }
        return { reached: false, immediate: false, date: null, days: Infinity, text: 'IMPOSSIBLE À HORIZON RÉALISTE (> 20 ANS · AUGMENTER ENTRÉES)' };
    }

    return { reached: false, immediate: false, date: null, days: Infinity, text: 'IMPOSSIBLE : REVENUS FUTURS INSUFFISANTS' };
}

export function computePlannerItemsState({
    accounts = [],
    transactions = [],
    scheduled = [],
    recurring = [],
    plannerItems = [],
    safetyBases = {},
    budgetConfig = {},
    plannerCategories = {},
    accountFilter = 'ALL',
    includeSim = false,
    whatIfSim = null,
    todayISO = null,
} = {}) {
    const today = todayISO || getTodayISO();
    const visibleAccounts = getVisibleAccounts(accounts, budgetConfig?.hiddenAccounts || []);
    const orderedAll = sortPlannerItems(plannerItems, budgetConfig?.plannerOrder || []);
    const orderedItems = accountFilter === 'ALL'
        ? orderedAll
        : orderedAll.filter(i => String(i.targetAccountId || i.target_account_id) === String(accountFilter));

    const availableByAccount = {};
    visibleAccounts.forEach(acc => {
        const bal = calculateAccountBalance(transactions, acc.id, today);
        const secu = Number(safetyBases?.[acc.id]) || 0;
        availableByAccount[acc.id] = Math.max(0, Math.round((bal - secu) * 100) / 100);
    });

    const sim = whatIfSim || loadWhatIfSimulation();
    const hasSimulation = (sim.chocs?.length || 0) > 0 || (sim.vars?.length || 0) > 0;
    const activeSim = Boolean(hasSimulation && includeSim);
    const mode = budgetConfig?.plannerMode === 'cascade' ? 'cascade' : 'cas_par_cas';

    const remainingCascade = { ...availableByAccount };
    const cumBase = {};
    const cumSim = {};
    visibleAccounts.forEach(a => { cumBase[a.id] = 0; cumSim[a.id] = 0; });

    let totalBudget = 0;
    let readyCount = 0;
    let inProgressCount = 0;
    let readySimCount = 0;

    const cards = orderedItems.map((item, index) => {
        const accId = String(item.targetAccountId || item.target_account_id || visibleAccounts[0]?.id || '');
        const targetCost = Number(item.cost) || 0;
        totalBudget += targetCost;

        let allocated = 0;
        if (mode === 'cas_par_cas') {
            allocated = Math.min(targetCost, availableByAccount[accId] || 0);
        } else {
            const rem = remainingCascade[accId] || 0;
            allocated = Math.min(targetCost, rem);
            remainingCascade[accId] = Math.max(0, Math.round((rem - allocated) * 100) / 100);
        }

        const pct = targetCost > 0 ? Math.min(100, (allocated / targetCost) * 100) : 0;
        const missing = Math.max(0, Math.round((targetCost - allocated) * 100) / 100);
        const isComplete = pct >= 100;
        if (isComplete) readyCount++;
        else inProgressCount++;

        const estBase = estimatePlannerPurchaseDate({
            accId,
            targetCost,
            cumulatedBefore: cumBase[accId] || 0,
            safetyBases,
            transactions,
            scheduled,
            recurring,
            accounts,
            budgetConfig,
            whatIfSim: sim,
            withSim: false,
            todayISO: today,
        });
        const estSim = activeSim ? estimatePlannerPurchaseDate({
            accId,
            targetCost,
            cumulatedBefore: cumSim[accId] || 0,
            safetyBases,
            transactions,
            scheduled,
            recurring,
            accounts,
            budgetConfig,
            whatIfSim: sim,
            withSim: true,
            todayISO: today,
        }) : null;
        if (estSim?.immediate) readySimCount++;

        if (mode === 'cascade') {
            cumBase[accId] = (cumBase[accId] || 0) + targetCost;
            if (activeSim) cumSim[accId] = (cumSim[accId] || 0) + targetCost;
        }

        const itemCat = plannerCategories?.[item.id] || 'Autre dépense';
        return {
            item,
            index,
            accId,
            accName: accounts.find(a => String(a.id) === accId)?.name || 'Compte',
            secuBase: Number(safetyBases?.[accId]) || 0,
            category: itemCat,
            targetCost,
            allocated,
            pct,
            missing,
            isComplete,
            estBase,
            estSim,
        };
    });

    const totalCapacity = accountFilter === 'ALL'
        ? visibleAccounts.reduce((s, a) => s + (availableByAccount[a.id] || 0), 0)
        : (availableByAccount[accountFilter] || 0);

    return {
        visibleAccounts,
        availableByAccount,
        cards,
        totalCapacity,
        totalBudget,
        readyCount,
        inProgressCount,
        readySimCount,
        activeSim,
        hasSimulation,
    };
}
