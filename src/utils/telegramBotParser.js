// Parseur conversationnel & moteur de suggestion de catégories pour l'Assistant Telegram.
// Permet à n'importe quel utilisateur (même sans connaître les commandes `/`)
// d'enregistrer Dépenses, Revenus, Tâches To-Do, Notes et Événements par étapes.

import { DEFAULT_BUDGET_CATEGORIES } from './budgetEngine.js';

export const normalizeTextToken = (str) =>
    String(str ?? '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();

export function parseAmountInput(rawText) {
    const str = String(rawText ?? '').trim();
    if (!str) return null;
    const match = str.match(/(-?\d{1,3}(?:[\s\u00A0]\d{3})*(?:[.,]\d{1,2})?|-?\d+(?:[.,]\d{1,2})?)\s*(?:€|eur|euros?)?/i);
    if (!match) return null;
    const numeric = Number(match[1].replace(/[\s\u00A0]/g, '').replace(',', '.'));
    if (!Number.isFinite(numeric) || numeric <= 0) return null;
    return Math.round(numeric * 100) / 100;
}

export function extractAmountAndLabel(rawText) {
    const str = String(rawText ?? '').trim();
    if (!str) return { amount: null, description: '' };

    const match = str.match(/(?:^|\s)(-?\d{1,3}(?:[\s\u00A0]\d{3})*(?:[.,]\d{1,2})?|-?\d+(?:[.,]\d{1,2})?)\s*(?:€|eur|euros?)?(?=\s|$)/i);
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
        .replace(/^(?:pour|de|du|des|d'|chez|au|aux|a|à)\s+/i, '')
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

export function parseDateInput(rawText, todayISO, tomorrowISO) {
    const raw = String(rawText ?? '').trim();
    const norm = normalizeTextToken(raw);
    if (!norm) return null;

    if (/\b(aujourd'hui|aujourdhui|auj)\b/.test(norm)) return todayISO;
    if (/\b(demain)\b/.test(norm)) return tomorrowISO;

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

    return null;
}

const EXPENSE_KEYWORD_MAP = [
    { keys: ['carrefour', 'leclerc', 'auchan', 'lidl', 'intermarche', 'monoprix', 'franprix', 'picard', 'course', 'courses', 'supermarche'], match: 'courses' },
    { keys: ['boulangerie', 'pain', 'croissant', 'patisserie'], match: 'boulangerie' },
    { keys: ['mcdo', 'kfc', 'burger', 'pizza', 'kebab', 'uber eats', 'ubereats', 'deliveroo', 'fast food', 'snack'], match: 'fast-food' },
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

/**
 * Analyse une commande `/...` ou une phrase naturelle envoyée par l'utilisateur.
 */
export function parseNaturalTelegramInput(rawText, todayISO, tomorrowISO) {
    const text = String(rawText ?? '').trim();
    const norm = normalizeTextToken(text);

    if (!text) return { intent: 'menu' };

    if (/^\/(start|menu|aide|help)(?:@\w+)?$/i.test(text) || /^(?:bonjour|salut|hello|coucou|hey|aide|menu|help|\?)[\s!?.,:;]*$/i.test(norm)) {
        return { intent: 'menu' };
    }

    if (/^\/(annuler|cancel|stop)(?:@\w+)?$/i.test(text) || /^(?:annuler|stop|abandonner|quitter)[\s!?.,:;]*$/i.test(norm)) {
        return { intent: 'cancel' };
    }

    if (/^\/briefing(?:@\w+)?$/i.test(text) || /^(?:briefing|resume|recap|bonjour briefing)[\s!?.,:;]*$/i.test(norm)) {
        return { intent: 'briefing' };
    }

    if (/^\/habitudes?(?:@\w+)?$/i.test(text) || /^(?:habitudes|rappel habitudes|series)[\s!?.,:;]*$/i.test(norm)) {
        return { intent: 'habits' };
    }

    // Dépense
    const expMatch = text.match(/^(?:\/d[eé]penses?(?:@\w+)?|(?:j['’]ai\s+)?(?:d[eé]pens[eé]r?|pay[eé]|achet[eé]|achat|frais))(?:\s+(.*))?$/is);
    if (expMatch) {
        const rest = String(expMatch[1] || '').trim();
        const { amount, description } = extractAmountAndLabel(rest);
        return { intent: 'flow', flow: 'expense', prefill: { amount, description } };
    }

    // Revenu
    const incMatch = text.match(/^(?:\/revenus?(?:@\w+)?|(?:j['’]ai\s+)?(?:revenu|recette|encaiss[eé]|gagn[eé]|gain|salaire))(?:\s+(.*))?$/is);
    if (incMatch) {
        const rest = String(incMatch[1] || '').trim();
        const { amount, description } = extractAmountAndLabel(rest);
        return { intent: 'flow', flow: 'income', prefill: { amount, description } };
    }

    // Tâche To-Do
    const todoMatch = text.match(/^(?:\/(?:todo|t[aâ]che)s?(?:@\w+)?|(?:nouvelle\s+)?(?:todo|to-do|t[aâ]che|rappelle[- ]moi(?:\s+d['’]|\s+de)?|[aà]\s+faire))(?:\s+(.*))?$/is);
    if (todoMatch) {
        let rest = String(todoMatch[1] || '').replace(/^[:\-\s]+/, '').trim();
        const detectedDate = parseDateInput(rest, todayISO, tomorrowISO);
        let priority = null;
        if (/\b(urgent|urgente|haute|prioritaire)\b/i.test(normalizeTextToken(rest))) priority = 'high';
        else if (/\b(basse|faible)\b/i.test(normalizeTextToken(rest))) priority = 'low';

        if (detectedDate) {
            rest = rest
                .replace(/\b(?:aujourd['’]?hui|auj|demain)\b/gi, '')
                .replace(/\b20\d{2}-\d{2}-\d{2}\b/g, '')
                .replace(/\b\d{1,2}[/-]\d{1,2}(?:[/-]20\d{2})?\b/g, '');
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

    // Note Bloc-notes
    const noteMatch = text.match(/^(?:\/notes?(?:@\w+)?|(?:nouvelle\s+)?(?:note|id[eé]e|bloc[- ]?notes?))(?:\s+(.*))?$/is);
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

    // Événement Agenda
    const evMatch = text.match(/^(?:\/(?:rdv|events?|[eé]v[eéè]nements?)(?:@\w+)?|(?:nouvel(?:le)?\s+|nouveau\s+)?(?:rdv|rendez[- ]vous|[eé]v[eéè]nements?|r[eé]union))(?:\s+(.*))?$/is);
    if (evMatch) {
        let rest = String(evMatch[1] || '').replace(/^[:\-\s]+/, '').trim();
        const detectedDate = parseDateInput(rest, todayISO, tomorrowISO);
        const detectedTime = parseTimeInput(rest);
        if (detectedDate) {
            rest = rest
                .replace(/\b(?:aujourd['’]?hui|auj|demain)\b/gi, '')
                .replace(/\b20\d{2}-\d{2}-\d{2}\b/g, '')
                .replace(/\b\d{1,2}[/-]\d{1,2}(?:[/-]20\d{2})?\b/g, '');
        }
        if (detectedTime) {
            rest = rest.replace(/\b(?:[01]?\d|2[0-3])\s*(?:h|:)\s*(?:[0-5]\d|\d)?\b/gi, '');
        }
        rest = rest.replace(/\b(?:a|à)\s*$/i, '').replace(/\s{2,}/g, ' ').trim();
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

    return { intent: 'unknown' };
}
