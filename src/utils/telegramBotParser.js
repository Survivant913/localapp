// Parseur conversationnel avancé & moteur d'intentions pour l'Assistant Telegram.
// Comprend les commandes `/`, le langage naturel familier, les questions directes,
// la validation d'habitudes/tâches et la capture pré-remplie avec clarification.

import { DEFAULT_BUDGET_CATEGORIES } from './budgetEngine.js';

export const normalizeTextToken = (str) =>
    String(str ?? '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[’']/g, "'")
        .replace(/\s+/g, ' ')
        .trim();

const addDaysISO = (isoDate, deltaDays) => {
    const [y, m, d] = String(isoDate || '').split('-').map(Number);
    if (!y || !m || !d) return isoDate;
    const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
    return dt.toISOString().slice(0, 10);
};

export function parseAmountInput(rawText) {
    const str = String(rawText ?? '').trim();
    if (!str) return null;
    const match = str.match(/(-?\d{1,3}(?:[\s\u00A0]\d{3})*(?:[.,]\d{1,2})?|-?\d+(?:[.,]\d{1,2})?)\s*(?:€|eur|euros?|balles?)?/i);
    if (!match) return null;
    const numeric = Number(match[1].replace(/[\s\u00A0]/g, '').replace(',', '.'));
    if (!Number.isFinite(numeric) || numeric <= 0) return null;
    return Math.round(numeric * 100) / 100;
}

export function extractAmountAndLabel(rawText) {
    const str = String(rawText ?? '').trim();
    if (!str) return { amount: null, description: '' };

    // Protège les horaires ("14h30", "14 h") et dates ("28/12") contre la capture en montant
    const masked = str
        .replace(/\b(?:[01]?\d|2[0-3])\s*(?:h|:)\s*(?:[0-5]\d|\d)?\b/gi, (m) => ' '.repeat(m.length))
        .replace(/\b\d{1,2}[/-]\d{1,2}(?:[/-]20\d{2})?\b/g, (m) => ' '.repeat(m.length))
        .replace(/\b20\d{2}-\d{2}-\d{2}\b/g, (m) => ' '.repeat(m.length));

    const match = masked.match(
        /(?:^|\s)(-?\d{1,3}(?:[\s\u00A0]\d{3})*(?:[.,]\d{1,2})?|-?\d+(?:[.,]\d{1,2})?)\s*(?:€|eur|euros?|balles?)?(?=\s|$|[.,!?])/i
    );
    if (!match) {
        return { amount: null, description: str };
    }

    const numeric = Number(match[1].replace(/[\s\u00A0]/g, '').replace(',', '.'));
    if (!Number.isFinite(numeric) || numeric <= 0) {
        return { amount: null, description: str };
    }

    const before = str.slice(0, match.index).trim();
    const after = str.slice((match.index || 0) + match[0].length).trim();
    let combined = `${before} ${after}`.trim();
    combined = combined
        .replace(/^(?:pour|de|du|des|d['’]|chez|au|aux|a|à|en|dans|sur)\s+/i, '')
        .replace(/^(?:un|une|des|le|la|l['’])\s+/i, '')
        .replace(/\s+(?:pour|de|du|d['’]|chez|au|aux|a|à|en)$/i, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
    if (combined) {
        combined = combined.charAt(0).toUpperCase() + combined.slice(1);
    }

    return {
        amount: Math.round(numeric * 100) / 100,
        description: combined,
    };
}

export function parseTimeInput(rawText) {
    const str = String(rawText ?? '').trim().toLowerCase();
    if (!str) return null;
    const m = str.match(/\b([01]?\d|2[0-3])\s*(?:h|:)\s*([0-5]\d|\d)?\b/);
    if (!m) return null;
    const hh = String(Number(m[1])).padStart(2, '0');
    const mm = String(m[2] !== undefined ? Number(m[2]) : 0).padStart(2, '0');
    return `${hh}:${mm}`;
}

const FR_WEEKDAY_MAP = {
    dimanche: 0,
    lundi: 1,
    mardi: 2,
    mercredi: 3,
    jeudi: 4,
    vendredi: 5,
    samedi: 6,
};

export function parseDateInput(rawText, todayISO, tomorrowISO) {
    const raw = String(rawText ?? '').trim();
    const norm = normalizeTextToken(raw);
    if (!norm) return null;

    if (/\b(?:apres[- ]demain)\b/.test(norm)) return addDaysISO(todayISO, 2);
    if (/\b(?:aujourd'hui|aujourdhui|auj|ce soir)\b/.test(norm)) return todayISO;
    if (/\b(?:demain)\b/.test(norm)) return tomorrowISO || addDaysISO(todayISO, 1);

    const isoMatch = raw.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
    if (isoMatch) {
        const y = Number(isoMatch[1]);
        const mo = Number(isoMatch[2]);
        const d = Number(isoMatch[3]);
        const dt = new Date(Date.UTC(y, mo - 1, d));
        if (!Number.isNaN(dt.getTime()) && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d) {
            return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
        }
    }

    const frMatch = raw.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](20\d{2}))?\b/);
    if (frMatch) {
        const d = Number(frMatch[1]);
        const mo = Number(frMatch[2]);
        const baseYear = Number(todayISO.slice(0, 4));
        const y = frMatch[3] ? Number(frMatch[3]) : baseYear;
        const dt = new Date(Date.UTC(y, mo - 1, d));
        if (!Number.isNaN(dt.getTime()) && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d) {
            let candidate = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            if (!frMatch[3] && candidate < todayISO) {
                candidate = `${y + 1}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            }
            return candidate;
        }
    }

    // Jours de semaine en français ("vendredi", "lundi prochain")
    const wdMatch = norm.match(/\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)(?:\s+prochain)?\b/);
    if (wdMatch && /^\d{4}-\d{2}-\d{2}$/.test(String(todayISO || ''))) {
        const targetDow = FR_WEEKDAY_MAP[wdMatch[1]];
        const [ty, tm, td] = todayISO.split('-').map(Number);
        const baseDt = new Date(Date.UTC(ty, tm - 1, td));
        const todayDow = baseDt.getUTCDay();
        let delta = (targetDow - todayDow + 7) % 7;
        if (delta === 0) delta = 7;
        return addDaysISO(todayISO, delta);
    }

    return null;
}

const stripDetectedDateAndTime = (rawText) =>
    String(rawText ?? '')
        .replace(/\b(?:aujourd['’]?hui|auj|demain|apr[eè]s[- ]demain|ce soir)\b/gi, '')
        .replace(/\b(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)(?:\s+prochain)?\b/gi, '')
        .replace(/\b20\d{2}-\d{2}-\d{2}\b/g, '')
        .replace(/\b\d{1,2}[/-]\d{1,2}(?:[/-]20\d{2})?\b/g, '')
        .replace(/\b(?:[01]?\d|2[0-3])\s*(?:h|:)\s*(?:[0-5]\d|\d)?\b/gi, '')
        .replace(/\b(?:a|à|pour|le)\s*$/i, '')
        .replace(/\s{2,}/g, ' ')
        .trim();

const EXPENSE_KEYWORD_MAP = [
    { keys: ['carrefour', 'leclerc', 'auchan', 'lidl', 'intermarche', 'monoprix', 'franprix', 'picard', 'course', 'courses', 'supermarche'], match: 'courses' },
    { keys: ['boulangerie', 'pain', 'croissant', 'patisserie'], match: 'boulangerie' },
    { keys: ['mcdo', 'kfc', 'burger', 'pizza', 'kebab', 'tacos', 'uber eats', 'ubereats', 'deliveroo', 'fast food', 'snack', 'sandwich'], match: 'fast-food' },
    { keys: ['resto', 'restaurant', 'brasserie', 'sushi', 'bistro', 'diner', 'dejeuner'], match: 'restaurants' },
    { keys: ['cafe', 'starbucks', 'bar', 'verre', 'biere', 'soiree'], match: 'cafes' },
    { keys: ['essence', 'gazole', 'diesel', 'total', 'shell', 'carburant', 'plein', 'electrique', 'recharge'], match: 'carburant' },
    { keys: ['uber', 'bolt', 'taxi', 'vtc', 'heetch'], match: 'vtc' },
    { keys: ['sncf', 'tgv', 'train', 'metro', 'ratp', 'navigo', 'bus', 'tram', 'billet'], match: 'transports' },
    { keys: ['peage', 'vinci', 'parking', 'stationnement'], match: 'peages' },
    { keys: ['loyer', 'bail', 'charges'], match: 'loyer' },
    { keys: ['edf', 'engie', 'electricite', 'gaz'], match: 'electricite' },
    { keys: ['fibre', 'box', 'internet', 'freebox', 'livebox', 'bbox'], match: 'internet' },
    { keys: ['forfait', 'mobile', 'sfr', 'orange', 'bouygues', 'sosh', 'red'], match: 'mobile' },
    { keys: ['netflix', 'disney', 'prime video', 'canal', 'youtube'], match: 'streaming video' },
    { keys: ['spotify', 'deezer', 'apple music'], match: 'streaming musique' },
    { keys: ['chatgpt', 'openai', 'claude', 'adobe', 'figma', 'notion', 'supabase', 'vercel', 'cloud', 'logiciel', 'saas', 'hebergement', 'domaine'], match: 'logiciels' },
    { keys: ['pharmacie', 'doliprane', 'medicament'], match: 'pharmacie' },
    { keys: ['medecin', 'docteur', 'generaliste', 'specialiste', 'consultation'], match: 'medecin' },
    { keys: ['dentiste', 'orthodontie'], match: 'soins dentaires' },
    { keys: ['coiffeur', 'barbier', 'coupe'], match: 'coiffeur' },
    { keys: ['zara', 'nike', 'adidas', 'vetement', 'chaussure', 'pull', 'pantalon'], match: 'vetements' },
    { keys: ['apple', 'amazon', 'fnac', 'darty', 'pc', 'telephone', 'cable', 'clavier'], match: 'high-tech' },
    { keys: ['cadeau', 'anniversaire', 'fleur'], match: 'cadeaux' },
    { keys: ['sport', 'salle', 'basic fit', 'fitness', 'muscu'], match: 'salle de sport' },
    { keys: ['hotel', 'airbnb', 'avion', 'vol', 'vacances', 'voyage'], match: 'vacances' },
    { keys: ['impot', 'urssaf', 'fisc', 'taxe', 'amende'], match: 'impot' },
    { keys: ['banque', 'frais bancaire', 'cotisation', 'carte'], match: 'frais bancaires' },
];

const INCOME_KEYWORD_MAP = [
    { keys: ['freelance', 'client', 'facture', 'mission', 'prestation', 'devis', 'virement client', 'ca'], match: 'freelance' },
    { keys: ['salaire', 'paie', 'fiche de paie'], match: 'salaire principal' },
    { keys: ['prime', 'bonus', '13eme'], match: 'primes' },
    { keys: ['caf', 'allocation'], match: 'caf' },
    { keys: ['apl'], match: 'apl' },
    { keys: ['vinted', 'leboncoin', 'ebay', 'vente'], match: 'occasion' },
    { keys: ['remboursement', 'ami', 'cpam', 'mutuelle'], match: 'remboursements' },
    { keys: ['loyer recu', 'airbnb', 'locatif'], match: 'locatifs' },
    { keys: ['dividende', 'interet', 'livret'], match: 'dividendes' },
];

export function suggestCategoriesForText(description, userCategories, type = 'expense') {
    const fallback = type === 'income'
        ? DEFAULT_BUDGET_CATEGORIES.income
        : DEFAULT_BUDGET_CATEGORIES.expense;
    const pool = Array.isArray(userCategories) && userCategories.length > 0 ? [...userCategories] : [...fallback];
    const normDesc = normalizeTextToken(description);
    if (!normDesc) return pool;

    const rules = type === 'income' ? INCOME_KEYWORD_MAP : EXPENSE_KEYWORD_MAP;
    const matchedHints = [];
    for (const rule of rules) {
        if (rule.keys.some((k) => normDesc.includes(normalizeTextToken(k)))) {
            matchedHints.push(normalizeTextToken(rule.match));
        }
    }

    const descWords = normDesc.split(' ').filter((w) => w.length >= 3);

    const scored = pool.map((cat, idx) => {
        const normCat = normalizeTextToken(cat);
        let score = 0;
        for (const hint of matchedHints) {
            if (normCat.includes(hint)) score += 100;
        }
        for (const w of descWords) {
            if (normCat.includes(w)) score += 40;
        }
        return { cat, idx, score };
    });

    scored.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.idx - b.idx;
    });

    return scored.map((s) => s.cat);
}

const isNearEditDistanceOne = (a, b) => {
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 4) return false;
    let i = 0;
    let j = 0;
    let diffs = 0;
    while (i < a.length && j < b.length) {
        if (a[i] === b[j]) {
            i++;
            j++;
        } else {
            diffs++;
            if (diffs > 1) return false;
            if (a.length > b.length) i++;
            else if (b.length > a.length) j++;
            else {
                i++;
                j++;
            }
        }
    }
    if (i < a.length || j < b.length) diffs++;
    return diffs <= 1;
};

/**
 * Classe une liste d'éléments (habitudes, tâches...) selon leur proximité avec la requête.
 */
export function matchItemsByQuery(queryText, items, getLabel = (x) => x?.name || x?.text || '') {
    const qNorm = normalizeTextToken(queryText)
        .replace(/^(?:l['’]|la |le |les |mon |ma |mes |un |une |de |du |des |d['’])+/, '')
        .trim();
    if (!qNorm || !Array.isArray(items) || items.length === 0) return [];
    const qWords = qNorm.split(' ').filter((w) => w.length >= 2);

    const scored = [];
    for (const item of items) {
        const label = String(getLabel(item) || '').trim();
        const lNorm = normalizeTextToken(label);
        if (!lNorm) continue;
        const lWords = lNorm.split(' ').filter(Boolean);

        let score = 0;
        if (lNorm === qNorm) score = 1000;
        else if (lNorm.startsWith(qNorm)) score = 700;
        else if (lWords.includes(qNorm)) score = 550;
        else if (lNorm.includes(qNorm) && qNorm.length >= 3) score = 400;
        else if (qNorm.includes(lNorm) && lNorm.length >= 3) score = 350;

        for (const qw of qWords) {
            if (lWords.includes(qw)) score += 160;
            else if (lWords.some((lw) => lw.startsWith(qw) || (qw.length >= 4 && isNearEditDistanceOne(qw, lw)))) {
                score += 110;
            }
        }

        if (score > 0) scored.push({ item, score, label });
    }

    scored.sort((a, b) => b.score - a.score);
    return scored;
}

const LEADING_GREETING_RE = /^(?:bonjour|salut|hello|coucou|bonsoir|hey|yo|slt|bjr|bsr|cc|re)(?:(?:\s+(?:ça\s+va|ca\s+va|cv|frero|bro|chef|l['’]ami|mon\s+gars|à\s+toi|a\s+toi|comment\s+(?:tu\s+vas|allez[- ]vous|va)))*(?:\s*[,!?.:;-]+\s*|\s+))/i;
const LEADING_POLITE_RE = /^(?:(?:est[- ]ce\s+que\s+)?tu\s+peux|peux[- ]tu|pourrais[- ]tu|stp|s['’]il\s+te\s+pla[iî]t|s['’]il\s+vous\s+pla[iî]t|dis[- ]moi|dis|j['’]aimerais|je\s+voudrais|je\s+veux|va\s+y|vas[- ]y)\s+/i;

const stripConversationalWrapper = (rawText) => {
    let s = String(rawText ?? '').trim();
    let hadGreeting = false;
    for (let i = 0; i < 3; i++) {
        const before = s;
        if (LEADING_GREETING_RE.test(s)) {
            const candidate = s.replace(LEADING_GREETING_RE, '').trim();
            if (candidate) {
                s = candidate;
                hadGreeting = true;
            }
        }
        s = s.replace(LEADING_POLITE_RE, '').trim();
        s = s.replace(/^(?:me|m['’])\s+(?=(?:noter|ajouter|rajouter|rappeler|faire|valider|cocher|enregistrer|donner|montrer)\b)/i, '').trim();
        s = s.replace(/^(?:noter|ajouter|rajouter|mettre|enregistrer|sauvegarder)\s+(?=\d|(?:une?\s+|la\s+|le\s+|mon\s+|ma\s+)?(?:d[eé]pense|revenu|t[aâ]che|todo|to-do|note|id[eé]e|rdv|rendez[- ]vous|[eé]v[eéè]nement))/i, '').trim();
        s = s.replace(/\s+(?:stp|s['’]il\s+te\s+pla[iî]t|merci)\s*[!?.]*$/i, '').trim();
        if (s === before) break;
    }
    return { cleaned: s, hadGreeting };
};

/**
 * Analyse une commande `/...` ou une phrase naturelle envoyée par l'utilisateur.
 */
export function parseNaturalTelegramInput(rawText, todayISO, tomorrowISO) {
    const raw = String(rawText ?? '').trim();
    const rawNorm = normalizeTextToken(raw);

    if (!raw) return { intent: 'menu', isGreeting: false };

    // 1. Commandes slash explicites
    if (/^\/(start|menu)(?:@\w+)?$/i.test(raw)) {
        return { intent: 'menu', isGreeting: false };
    }
    if (/^\/(aide|help)(?:@\w+)?$/i.test(raw)) {
        return { intent: 'help' };
    }
    if (/^\/(annuler|cancel|stop)(?:@\w+)?$/i.test(raw)) {
        return { intent: 'cancel' };
    }
    if (/^\/briefing(?:@\w+)?$/i.test(raw)) {
        return { intent: 'briefing' };
    }
    if (/^\/hebdo(?:@\w+)?$/i.test(raw)) {
        return { intent: 'weekly_review' };
    }
    if (/^\/plafonds?(?:@\w+)?$/i.test(raw)) {
        return { intent: 'query_category_budgets' };
    }
    if (/^\/habitudes?(?:@\w+)?$/i.test(raw)) {
        return { intent: 'habits_status' };
    }
    if (/^\/(?:dispos?|disponibilites?)(?:@\w+)?$/i.test(raw)) {
        return { intent: 'query_availability', targetDate: todayISO, showTomorrow: true };
    }

    // 2. Salutations pures / small talk / remerciements / aide générale
    if (
        /^(?:bonjour|salut|hello|coucou|hey|yo|slt|bjr|bsr|bonsoir|cc|re|hi)(?:\s+(?:ça va|ca va|cv|comment tu vas|comment ca va|t es la|tes la|tu es la|mon gars|bro|frero|l'ami|toi))?[\s!?.,:;]*$/i.test(rawNorm) ||
        /^(?:ca va|ça va|comment tu vas|comment ca va|t'es la|tu es la|menu|start)[\s!?.,:;]*$/i.test(rawNorm)
    ) {
        return { intent: 'menu', isGreeting: true, userText: raw };
    }

    if (/^(?:merci(?:\s+beaucoup|\s+frero|\s+bien)?|cimer|top|nickel|parfait|super|genial|bien vu|cool|impec|c'est top|c'est parfait)[\s!?.,:;]*$/i.test(rawNorm)) {
        return { intent: 'thanks' };
    }

    if (/^(?:aide|help|\?|tu sais faire quoi|tu peux faire quoi|tu fais quoi|c'est quoi les commandes|comment ca marche|commandes|exemples)[\s!?.,:;]*$/i.test(rawNorm)) {
        return { intent: 'help' };
    }

    if (/^(?:annuler|stop|abandonner|quitter|laisse tomber|laisser tomber|tant pis)[\s!?.,:;]*$/i.test(rawNorm)) {
        return { intent: 'cancel' };
    }

    // Nettoie les salutations/formules de politesse en tête ("salut tu peux me rajouter 15€ mcdo stp")
    const { cleaned } = stripConversationalWrapper(raw);
    const text = cleaned || raw;
    const norm = normalizeTextToken(text);

    // 3. Questions directes de consultation
    if (
        /\b(?:bilan hebdo|bilan de la semaine|recap de la semaine|recap semaine|resume semaine|resume de la semaine|rapport hebdo|ma semaine)\b/i.test(norm)
    ) {
        return { intent: 'weekly_review' };
    }

    if (
        /\b(?:plafonds?|limites? budget|rapport categories?|budget par categorie|depenses? par categorie|etat.*plafonds?)\b/i.test(norm) ||
        /\b(?:ou en sont mes plafonds|suivi.*plafonds|categories? budget)\b/i.test(norm)
    ) {
        return { intent: 'query_category_budgets' };
    }

    if (
        /\b(?:briefing|resume du jour|recap du jour|mon recap|bilan du jour|fais moi le point)\b/i.test(norm)
    ) {
        return { intent: 'briefing' };
    }

    if (
        /\b(?:mon solde|mes comptes|j'ai combien|jai combien|combien j'ai|combien il me reste|il me reste combien|etat.*compte|niveau.*budget|mes finances|mon budget|combien sur)\b/i.test(norm)
    ) {
        return { intent: 'query_balance' };
    }

    if (
        /\b(?:mes dispos?|mes disponibilites?|quand suis[- ]je libre|suis[- ]je libre|mes creneaux(?: libres)?|creneaux? libres?|plages? libres?|quand je suis dispo|dispo aujourd'?hui|dispo demain|disponible demain|disponible aujourd'?hui)\b/i.test(norm) ||
        /^(?:dispos?|disponibilites?|libres?)[\s!?.,]*$/i.test(norm)
    ) {
        const hasDemain = /\bdemain\b/i.test(norm);
        const explicitParsed = hasDemain ? (tomorrowISO || addDaysISO(todayISO, 1)) : parseDateInput(text, todayISO, tomorrowISO);
        return {
            intent: 'query_availability',
            targetDate: explicitParsed || todayISO,
            showTomorrow: !explicitParsed && !/\baujourd'?hui\b/i.test(norm),
        };
    }

    if (
        /\b(?:j'ai quoi|jai quoi|quoi de prevu|mon planning|mon agenda|mes rdv|mes rendez[- ]vous|mes evenements|programme du jour|programme de demain|qu'est[- ]ce que j'ai|quest[- ]ce que j'ai)\b/i.test(norm)
    ) {
        const targetDate = /\bdemain\b/i.test(norm)
            ? (tomorrowISO || addDaysISO(todayISO, 1))
            : (parseDateInput(text, todayISO, tomorrowISO) || todayISO);
        return { intent: 'query_planning', targetDate };
    }

    if (
        /^(?:mes taches|ma todo|ma to[- ]do|taches du jour|mes retards|taches en retard|il me reste quoi a faire|quoi faire|qu'est ce que je dois faire)[\s!?.,]*$/i.test(norm) ||
        /\b(?:liste de mes taches|voir mes taches|mes taches en cours|quoi a faire)\b/i.test(norm)
    ) {
        return { intent: 'query_todos' };
    }

    if (
        /\b(?:mes projets|avancement.*projets?|ou en sont mes projets|echeances projets?)\b/i.test(norm)
    ) {
        return { intent: 'query_projects' };
    }

    if (
        /^(?:habitudes|mes habitudes|rappel habitudes|series|mes series|habitudes du jour|quoi valider|suivi habitudes)[\s!?.,]*$/i.test(norm) ||
        /\b(?:quelles habitudes|voir mes habitudes|etat.*habitudes)\b/i.test(norm)
    ) {
        return { intent: 'habits_status' };
    }

    // 4. Validation / Décochage d'habitudes ou Tâches en langage naturel
    if (/^(?:tout valide|valide tout|valider tout|j'ai tout fait|jai tout fait|tout est fait|valide toutes les habitudes|toutes les habitudes faites)[\s!?.,]*$/i.test(norm)) {
        return { intent: 'habit_validate_all' };
    }

    const uncheckMatch = text.match(/^(?:d[eé]coche[rz]?|annule[rz]?|retire[rz]?|enl[eè]ve[rz]?)\s+(?:l['’]habitude\s+|mon\s+habitude\s+)?(.+)$/is);
    if (uncheckMatch) {
        const q = String(uncheckMatch[1] || '').replace(/^(?:l['’]|la |le |mon |ma )/, '').trim();
        if (q) return { intent: 'habit_toggle', action: 'uncheck', query: q };
    }

    const explicitHabitToggle = text.match(/^(?:valide[rz]?|coche[rz]?|j['’]ai\s+(?:fait|valid[eé]|boucl[eé]|termin[eé]|fini)|jai\s+(?:fait|valid[eé]|fini))\s+(?:l['’]?habitude|mon\s+habitude|l['’]?activit[eé])(?:\s+(.*))?$/is);
    if (explicitHabitToggle) {
        return { intent: 'habit_toggle', action: 'check', query: String(explicitHabitToggle[1] || '').trim() };
    }

    const explicitTodoComplete = text.match(/^(?:valide[rz]?|coche[rz]?|termine[rz]?|fini[rs]?|j['’]ai\s+(?:fait|termin[eé]|fini))\s+(?:la\s+t[aâ]che|ma\s+t[aâ]che|t[aâ]che)\s+(.+)$/is);
    if (explicitTodoComplete) {
        return { intent: 'todo_complete', query: String(explicitTodoComplete[1] || '').trim() };
    }

    const doneActionMatch = text.match(/^(?:valide[rz]?|coche[rz]?|j['’]ai\s+(?:fait|valid[eé]|boucl[eé]|termin[eé]|fini)|jai\s+(?:fait|valid[eé]|fini)|termine[rz]?|fini)\s+(.+)$/is);
    if (doneActionMatch) {
        const q = String(doneActionMatch[1] || '').trim();
        // Si c'est un montant ou verbe de budget, ne pas confondre avec une habitude
        if (q && !/\d+(?:[.,]\d+)?\s*(?:€|eur|euros?|balles?)\b/i.test(q)) {
            return { intent: 'complete_action', query: q };
        }
    }

    const suffixDoneMatch = text.match(/^(.{2,45}?)\s+(?:valid[eé]e?s?|fait|faite|faits|coch[eé]e?|termin[eé]e?|ok)[\s!.]*$/is);
    if (suffixDoneMatch) {
        const q = String(suffixDoneMatch[1] || '').trim();
        if (q && !/^(?:\/|d[eé]pense|revenu|todo|to-do|t[aâ]che|note|id[eé]e|rdv|rendez[- ]vous|[eé]v[eéè]nement|tout|c'est|ce|ca|ça|oui|non)\b/i.test(normalizeTextToken(q))) {
            return { intent: 'complete_action', query: q };
        }
    }

    // 5. Dépense explicite
    const expMatch = text.match(/^(?:\/d[eé]penses?(?:@\w+)?|(?:ajoute[rz]?\s+|rajoute[rz]?\s+|mets?\s+|enregistre[rz]?\s+)?(?:une\s+|ma\s+)?(?:d[eé]penses?|frais)|(?:j['’]ai\s+)?(?:d[eé]pens[eé]r?|pay[eé]|achet[eé]|claqu[eé]|mis)|achat|facture)(?:\s+(.*))?$/is);
    if (expMatch) {
        const rest = String(expMatch[1] || '').trim();
        const { amount, description } = extractAmountAndLabel(rest);
        return { intent: 'flow', flow: 'expense', prefill: { amount, description } };
    }

    // 6. Revenu explicite
    const incMatch = text.match(/^(?:\/revenus?(?:@\w+)?|(?:ajoute[rz]?\s+|rajoute[rz]?\s+|enregistre[rz]?\s+)?(?:un\s+)?(?:revenu|recette|gain|salaire|remboursement)|(?:j['’]ai\s+)?(?:encaiss[eé]r?|gagn[eé]|re[cç]u|touch[eé]|vendu|rembours[eé]))(?:\s+(.*))?$/is);
    if (incMatch) {
        const rest = String(incMatch[1] || '').trim();
        const { amount, description } = extractAmountAndLabel(rest);
        return { intent: 'flow', flow: 'income', prefill: { amount, description } };
    }

    // 7. Tâche To-Do explicite
    const todoMatch = text.match(/^(?:\/(?:todo|t[aâ]che)s?(?:@\w+)?|(?:ajoute[rz]?\s+|rajoute[rz]?\s+|cr[eé]e[rz]?\s+)?(?:une\s+)?(?:nouvelle\s+)?(?:todo|to-do|t[aâ]che)|(?:rappelle[- ]moi(?:\s+d['’]|\s+de)?|pense\s+[aà]|penser\s+[aà]|n['’]oublie\s+pas\s+(?:d['’]|de)?|oublie\s+pas\s+(?:d['’]|de)?|faut\s+que\s+je|il\s+faut\s+(?:que\s+je)?|je\s+dois|[aà]\s+faire))(?:\s+(.*))?$/is);
    if (todoMatch) {
        let rest = String(todoMatch[1] || '').replace(/^[:\-\s]+/, '').trim();
        const detectedDate = parseDateInput(rest, todayISO, tomorrowISO);
        let priority = null;
        if (/\b(urgent|urgente|haute|prioritaire)\b/i.test(normalizeTextToken(rest))) priority = 'high';
        else if (/\b(basse|faible)\b/i.test(normalizeTextToken(rest))) priority = 'low';

        if (detectedDate) {
            rest = stripDetectedDateAndTime(rest);
        }
        rest = rest
            .replace(/\b(?:urgent|urgente|haute|prioritaire|basse|faible)\b/gi, '')
            .replace(/\s{2,}/g, ' ')
            .trim();
        if (rest) rest = rest.charAt(0).toUpperCase() + rest.slice(1);

        return {
            intent: 'flow',
            flow: 'todo',
            prefill: {
                text: rest,
                deadline: detectedDate,
                priority,
            },
        };
    }

    // 8. Note Bloc-notes explicite
    const noteMatch = text.match(/^(?:\/notes?(?:@\w+)?|(?:ajoute[rz]?\s+|prends?\s+|note[rz]\s+)?(?:une\s+)?(?:nouvelle\s+)?(?:note|id[eé]e|bloc[- ]?notes?))(?:\s+(.*))?$/is);
    if (noteMatch) {
        const rest = String(noteMatch[1] || '').replace(/^[:\-\s]+/, '').trim();
        let title = '';
        let content = '';
        if (rest) {
            if (rest.includes('\n')) {
                const lines = rest.split('\n');
                title = lines[0].trim();
                content = lines.slice(1).join('\n').trim();
            } else if (rest.includes(':')) {
                const idx = rest.indexOf(':');
                title = rest.slice(0, idx).trim();
                content = rest.slice(idx + 1).trim();
            } else {
                title = rest;
            }
        }
        if (title) title = title.charAt(0).toUpperCase() + title.slice(1);
        return {
            intent: 'flow',
            flow: 'note',
            prefill: { title, content },
        };
    }

    // 9. Événement Agenda explicite
    const evMatch = text.match(/^(?:\/(?:rdv|events?|[eé]v[eéè]nements?)(?:@\w+)?|(?:ajoute[rz]?\s+|planifie[rz]?\s+)?(?:un\s+|une\s+)?(?:nouvel(?:le)?\s+|nouveau\s+)?(?:rdv|rendez[- ]vous|[eé]v[eéè]nements?|r[eé]union|call|visio))(?:\s+(.*))?$/is);
    if (evMatch) {
        let rest = String(evMatch[1] || '').replace(/^[:\-\s]+/, '').trim();
        const detectedDate = parseDateInput(rest, todayISO, tomorrowISO);
        const detectedTime = parseTimeInput(rest);
        if (detectedDate || detectedTime) {
            rest = stripDetectedDateAndTime(rest);
        }
        if (rest) rest = rest.charAt(0).toUpperCase() + rest.slice(1);

        return {
            intent: 'flow',
            flow: 'event',
            prefill: {
                title: rest,
                dateISO: detectedDate,
                timeHHMM: detectedTime,
            },
        };
    }

    // 10. Détection intelligente implicite (sans mot-clé de module)
    const hasCurrencyCue = /(?:\d+(?:[.,]\d+)?\s*(?:€|(?:eur|euros?|balles?)(?=\s|$|[.,!?]))|^\s*\d+(?:[.,]\d{1,2})?\s+[a-zA-ZÀ-ÿ]|^[a-zA-ZÀ-ÿ].+\s+\d+(?:[.,]\d{1,2})?\s*(?:€|eur|euros?|balles?)\s*$)/i.test(text);
    if (hasCurrencyCue) {
        const { amount, description } = extractAmountAndLabel(text);
        if (amount) {
            const isLikelyIncome = /\b(?:salaire|prime|remboursement|rembourse|client|facture payee|virement recu|vente|vendu|caf|apl|dividende)\b/i.test(norm);
            if (!description) {
                return { intent: 'ambiguous_amount', amount };
            }
            return {
                intent: 'flow',
                flow: isLikelyIncome ? 'income' : 'expense',
                prefill: { amount, description },
            };
        }
    }

    // Phrase avec une heure explicite ("Dentiste vendredi 14h30", "Coiffeur 16h")
    const impliedTime = parseTimeInput(text);
    if (impliedTime) {
        const impliedDate = parseDateInput(text, todayISO, tomorrowISO);
        const title = stripDetectedDateAndTime(text);
        const capTitle = title ? title.charAt(0).toUpperCase() + title.slice(1) : '';
        if (capTitle) {
            return {
                intent: 'flow',
                flow: 'event',
                prefill: {
                    title: capTitle,
                    dateISO: impliedDate,
                    timeHHMM: impliedTime,
                },
            };
        }
    }

    return { intent: 'unknown', rawText: text };
}
