// Utilitaires purs (zéro dépendance DOM/TipTap) pour valider et afficher des liens externes sûrs.

export const sanitizeExternalHref = (raw) => {
    const str = String(raw || '').trim();
    if (!str) return null;
    if (/^(?:mailto:|tel:)/i.test(str)) {
        return /^(?:mailto:[^\s@]+@[^\s@]+\.[^\s@]+|tel:[+\d().\-\s]{3,})$/i.test(str) ? str : null;
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(str) && !/^https?:/i.test(str)) {
        return null;
    }
    try {
        const candidate = /^https?:\/\//i.test(str) ? str : `https://${str}`;
        const parsed = new URL(candidate);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
        if (!parsed.hostname || (!parsed.hostname.includes('.') && parsed.hostname !== 'localhost')) return null;
        return parsed.toString();
    } catch {
        return null;
    }
};

export const extractHrefDomain = (raw) => {
    const safe = sanitizeExternalHref(raw);
    if (!safe) return 'Lien web';
    try {
        if (safe.startsWith('mailto:')) return safe.slice(7);
        if (safe.startsWith('tel:')) return safe.slice(4);
        return new URL(safe).hostname.replace(/^www\./, '') || 'Lien web';
    } catch {
        return 'Lien web';
    }
};
