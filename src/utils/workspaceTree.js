// Helpers purs pour la hiérarchie Dossiers / Sous-dossiers / Documents dans WorkspaceEditor.
// Stocke les métadonnées dans un commentaire HTML invisible en tête de `venture_pages.content`
// afin de préserver 100 % la compatibilité avec Supabase, le temps réel et l'export PDF sans migration SQL.

const FOLDER_PREFIX_RE = /^\s*<!--ALIFE_FOLDER:(\{[\s\S]*?\})-->/;
const PAGE_PREFIX_RE = /^\s*<!--ALIFE_PAGE:(\{[\s\S]*?\})-->/;

export function normalizeParentRef(val) {
    if (val === null || val === undefined || val === '') return null;
    return String(val);
}

export function stripHtmlText(html) {
    if (!html || typeof html !== 'string') return '';
    return html
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function serializeWorkspaceFolderContent(parentId = null) {
    const cleanParent = normalizeParentRef(parentId);
    return `<!--ALIFE_FOLDER:${JSON.stringify({ v: 1, parentId: cleanParent })}-->`;
}

export function serializeWorkspacePageContent(cleanHtml = '', folderId = null) {
    const stripped = String(cleanHtml || '')
        .replace(PAGE_PREFIX_RE, '')
        .replace(FOLDER_PREFIX_RE, '')
        .replace(/^\n+/, '');
    const cleanFolder = normalizeParentRef(folderId);
    if (!cleanFolder) return stripped;
    return `<!--ALIFE_PAGE:${JSON.stringify({ v: 1, folderId: cleanFolder })}-->\n${stripped}`;
}

export function parseWorkspaceRecord(row) {
    if (!row) {
        return {
            id: null,
            title: 'Sans titre',
            isFolder: false,
            parentId: null,
            folderId: null,
            cleanHtml: '',
            raw: row,
        };
    }

    const rawContent = typeof row.content === 'string' ? row.content : '';
    const folderMatch = rawContent.match(FOLDER_PREFIX_RE);
    if (folderMatch) {
        let parentId = null;
        try {
            const parsed = JSON.parse(folderMatch[1]);
            parentId = normalizeParentRef(parsed?.parentId);
        } catch {
            parentId = null;
        }
        return {
            id: row.id,
            title: row.title || 'Nouveau dossier',
            isFolder: true,
            parentId,
            folderId: null,
            cleanHtml: '',
            raw: row,
        };
    }

    const pageMatch = rawContent.match(PAGE_PREFIX_RE);
    let folderId = null;
    let cleanHtml = rawContent;
    if (pageMatch) {
        try {
            const parsed = JSON.parse(pageMatch[1]);
            folderId = normalizeParentRef(parsed?.folderId);
        } catch {
            folderId = null;
        }
        cleanHtml = rawContent.slice(pageMatch[0].length).replace(/^\n+/, '');
    }

    return {
        id: row.id,
        title: row.title || 'Sans titre',
        isFolder: false,
        parentId: null,
        folderId,
        cleanHtml,
        raw: row,
    };
}

export function isWorkspaceFolderRecord(row) {
    return parseWorkspaceRecord(row).isFolder;
}

/**
 * Construit le fil d'Ariane depuis la racine jusqu'à `currentFolderId`.
 */
export function getWorkspaceFolderBreadcrumbs(currentFolderId, folders = []) {
    const cleanId = normalizeParentRef(currentFolderId);
    if (!cleanId) return [];

    const byId = new Map((folders || []).map((f) => [String(f.id), f]));
    const path = [];
    const visited = new Set();
    let curr = byId.get(cleanId) || null;

    while (curr && !visited.has(String(curr.id)) && path.length < 30) {
        visited.add(String(curr.id));
        path.unshift(curr);
        const pid = normalizeParentRef(curr.parentId);
        curr = pid ? byId.get(pid) || null : null;
    }

    return path;
}

/**
 * Retourne la liste des IDs (dossier cible + tous ses sous-dossiers descendants).
 */
export function getWorkspaceDescendantFolderIds(rootFolderId, folders = []) {
    const rootKey = normalizeParentRef(rootFolderId);
    if (!rootKey) return [];

    const byId = new Map((folders || []).map((f) => [String(f.id), f]));
    if (!byId.has(rootKey)) return [];

    const result = [byId.get(rootKey).id];
    const queue = [rootKey];
    const visited = new Set([rootKey]);

    while (queue.length > 0) {
        const currKey = queue.shift();
        (folders || []).forEach((f) => {
            if (!f) return;
            const fidKey = String(f.id);
            if (normalizeParentRef(f.parentId) === currKey && !visited.has(fidKey)) {
                visited.add(fidKey);
                result.push(f.id);
                queue.push(fidKey);
            }
        });
    }

    return result;
}

/**
 * Empêche de déplacer un dossier dans lui-même ou dans l'un de ses descendants.
 */
export function canMoveWorkspaceFolder(folderId, targetParentId, folders = []) {
    const fKey = normalizeParentRef(folderId);
    if (!fKey) return false;
    const tKey = normalizeParentRef(targetParentId);
    if (!tKey) return true; // Déplacement vers la racine toujours valide
    if (fKey === tKey) return false;

    const descendants = new Set(getWorkspaceDescendantFolderIds(fKey, folders).map(String));
    return !descendants.has(tKey);
}

/**
 * Trie et sépare les dossiers et documents du dossier actif (`currentFolderId` ou `null` pour racine).
 * Les éléments rattachés à un dossier supprimé / inexistant sont rattachés de manière sûre à la racine (`null`).
 */
export function splitWorkspaceRecords(rawRows = []) {
    const parsed = (rawRows || []).filter(Boolean).map(parseWorkspaceRecord);
    const folders = parsed.filter((r) => r.isFolder);
    const validFolderKeys = new Set(folders.map((f) => String(f.id)));

    const normalizedFolders = folders.map((f) => ({
        ...f,
        parentId: f.parentId && validFolderKeys.has(f.parentId) && f.parentId !== String(f.id) ? f.parentId : null,
    }));

    const pages = parsed
        .filter((r) => !r.isFolder)
        .map((p) => ({
            ...p,
            folderId: p.folderId && validFolderKeys.has(p.folderId) ? p.folderId : null,
        }));

    return { folders: normalizedFolders, pages };
}

export function getWorkspaceFolderContents(rawRows = [], currentFolderId = null, searchQuery = '') {
    const { folders, pages } = splitWorkspaceRecords(rawRows);
    const q = String(searchQuery || '').trim().toLowerCase();

    if (q) {
        const matchedFolders = folders
            .filter((f) => String(f.title || '').toLowerCase().includes(q))
            .sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'fr'));
        const matchedPages = pages.filter((p) => {
            const hay = `${p.title || ''} ${stripHtmlText(p.cleanHtml)}`.toLowerCase();
            return hay.includes(q);
        });
        return {
            allFolders: folders,
            allPages: pages,
            folders: matchedFolders,
            pages: matchedPages,
            isSearching: true,
        };
    }

    const activeKey = normalizeParentRef(currentFolderId);
    const childFolders = folders
        .filter((f) => f.parentId === activeKey)
        .sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'fr'));
    const childPages = pages.filter((p) => p.folderId === activeKey);

    return {
        allFolders: folders,
        allPages: pages,
        folders: childFolders,
        pages: childPages,
        isSearching: false,
    };
}

/**
 * Construit une liste aplatie et indentée des dossiers pour les sélecteurs de déplacement.
 */
export function buildFlattenedFolderOptions(folders = [], excludeFolderId = null) {
    const excluded = excludeFolderId
        ? new Set(getWorkspaceDescendantFolderIds(excludeFolderId, folders).map(String))
        : new Set();

    const byParent = new Map();
    (folders || []).forEach((f) => {
        if (excluded.has(String(f.id))) return;
        const pKey = normalizeParentRef(f.parentId) || '__root__';
        if (!byParent.has(pKey)) byParent.set(pKey, []);
        byParent.get(pKey).push(f);
    });

    for (const arr of byParent.values()) {
        arr.sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'fr'));
    }

    const out = [];
    const visited = new Set();

    const walk = (parentKey, depth) => {
        const children = byParent.get(parentKey) || [];
        for (const item of children) {
            const idKey = String(item.id);
            if (visited.has(idKey) || depth > 12) continue;
            visited.add(idKey);
            out.push({ id: item.id, title: item.title, depth });
            walk(idKey, depth + 1);
        }
    };

    walk('__root__', 0);
    return out;
}
