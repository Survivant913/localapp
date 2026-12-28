// Helpers partagés de traversée et de contrôle d'accès de l'arborescence Carnet.
// Empêche tout document ou sous-dossier orphelin (dont le carnet racine a été supprimé)
// d'apparaître dans les compteurs, listes ou Recherche Globale.

export function getDescendantFolderIds(rootId, folders = []) {
    if (rootId === null || rootId === undefined) return [];
    const ids = [rootId];
    const queue = [String(rootId)];
    const visited = new Set([String(rootId)]);

    while (queue.length > 0) {
        const curr = queue.shift();
        (folders || []).forEach(f => {
            if (!f || f.id === null || f.id === undefined) return;
            const fidStr = String(f.id);
            if (f.parent_id !== null && f.parent_id !== undefined && String(f.parent_id) === curr && !visited.has(fidStr)) {
                visited.add(fidStr);
                ids.push(f.id);
                queue.push(fidStr);
            }
        });
    }
    return ids;
}

/**
 * Regroupe un sous-arbre de dossiers par niveaux hiérarchiques, des feuilles les plus profondes
 * jusqu'au dossier racine cible (ordre sûr pour suppression en base sans violer les FK parent_id).
 */
export function getDescendantFolderLevelsBottomUp(rootId, folders = []) {
    if (rootId === null || rootId === undefined) return [];
    const levels = [[rootId]];
    let frontier = [String(rootId)];
    const visited = new Set([String(rootId)]);

    while (frontier.length > 0) {
        const frontierSet = new Set(frontier);
        const nextLevelIds = [];
        const nextFrontier = [];

        (folders || []).forEach(f => {
            if (!f || f.id === null || f.id === undefined) return;
            const fidStr = String(f.id);
            if (
                f.parent_id !== null &&
                f.parent_id !== undefined &&
                frontierSet.has(String(f.parent_id)) &&
                !visited.has(fidStr)
            ) {
                visited.add(fidStr);
                nextLevelIds.push(f.id);
                nextFrontier.push(fidStr);
            }
        });

        if (nextLevelIds.length > 0) {
            levels.push(nextLevelIds);
        }
        frontier = nextFrontier;
    }

    return levels.reverse();
}

export function getRootFolder(folderId, folders = []) {
    if (folderId === null || folderId === undefined) return null;
    const folderMap = new Map((folders || []).filter(f => f && f.id !== undefined).map(f => [String(f.id), f]));
    let curr = folderMap.get(String(folderId));
    const visited = new Set();

    while (curr) {
        const idStr = String(curr.id);
        if (visited.has(idStr)) return null;
        visited.add(idStr);
        if (curr.parent_id === null || curr.parent_id === undefined || curr.parent_id === '') {
            return curr;
        }
        curr = folderMap.get(String(curr.parent_id));
        if (!curr) return null;
    }
    return null;
}

/**
 * Vérifie qu'un dossier ou document appartient à une arborescence complète jusqu'à un Carnet racine
 * existant (`!parent_id`) ET que ce Carnet racine accorde l'accès (propriétaire ou partage `journal_shares`).
 * Empêche un invité retiré (ou ayant quitté) de conserver l'accès via un sous-dossier qu'il aurait créé.
 */
export function hasJournalAccess(item, foldersList = [], sharesList = [], ownerId = null, cleanEmail = '') {
    if (!item || !Array.isArray(foldersList) || foldersList.length === 0) return false;

    const isPage = item.folder_id !== undefined;
    const startFolderId = isPage ? item.folder_id : item.id;
    if (startFolderId === null || startFolderId === undefined || startFolderId === '') return false;

    const folderMap = new Map(foldersList.filter(f => f && f.id !== undefined).map(f => [String(f.id), f]));
    let curr = folderMap.get(String(startFolderId));
    if (!curr) return false;

    const normalizedEmail = String(cleanEmail || '').trim().toLowerCase();
    const sharedFolderIds = new Set(
        (sharesList || [])
            .filter(s => s?.user_email && s.user_email.trim().toLowerCase() === normalizedEmail)
            .map(s => String(s.folder_id))
    );

    const visited = new Set();

    while (curr) {
        const currIdStr = String(curr.id);
        if (visited.has(currIdStr)) return false;
        visited.add(currIdStr);

        if (curr.parent_id === null || curr.parent_id === undefined || curr.parent_id === '') {
            return Boolean((ownerId && curr.user_id === ownerId) || sharedFolderIds.has(currIdStr));
        }

        curr = folderMap.get(String(curr.parent_id));
        if (!curr) return false;
    }

    return false;
}

/**
 * Trie les pages d'un dossier Carnet selon le mode choisi :
 * - 'custom' : ordre manuel croissant (created_at, puis id)
 * - 'updated' : dernières modifiées d'abord
 * - 'alpha' : alphabétique A–Z
 */
export function sortJournalPages(pages = [], mode = 'custom') {
    const list = Array.isArray(pages) ? [...pages] : [];
    return list.sort((a, b) => {
        if (mode === 'alpha') {
            return String(a?.title || '').localeCompare(String(b?.title || ''), 'fr');
        }
        if (mode === 'updated') {
            return new Date(b?.updated_at || b?.created_at || 0) - new Date(a?.updated_at || a?.created_at || 0);
        }
        const diff = new Date(a?.created_at || 0) - new Date(b?.created_at || 0);
        if (diff !== 0) return diff;
        return Number(a?.id || 0) - Number(b?.id || 0);
    });
}

/**
 * Réordonne une page vers le haut ou le bas via des horodatages created_at strictement croissants
 * et toujours antérieurs à nowMs pour que toute future page créée apparaisse en fin de liste.
 */
export function reorderPagesByDirection(orderedPages = [], index = 0, direction = 'up', nowMs = Date.now()) {
    const list = Array.isArray(orderedPages) ? orderedPages : [];
    const swapIdx = direction === 'up' ? index - 1 : direction === 'down' ? index + 1 : -1;
    if (index < 0 || index >= list.length || swapIdx < 0 || swapIdx >= list.length) {
        return { reordered: list, changedPages: [] };
    }

    const swapped = [...list];
    const [moved] = swapped.splice(index, 1);
    swapped.splice(swapIdx, 0, moved);

    const timestamps = swapped
        .map((p) => new Date(p?.created_at || nowMs).getTime())
        .filter((ts) => Number.isFinite(ts));
    const minTs = timestamps.length > 0 ? Math.min(...timestamps) : nowMs - (swapped.length + 1) * 1000;
    const safeBaseMs = Math.min(minTs, nowMs - (swapped.length + 1) * 1000);

    const reordered = swapped.map((p, idx) => ({
        ...p,
        created_at: new Date(safeBaseMs + idx * 1000).toISOString(),
    }));

    const origCreatedById = new Map(list.map((p) => [String(p?.id), p?.created_at]));
    const changedPages = reordered.filter((p) => origCreatedById.get(String(p?.id)) !== p.created_at);

    return { reordered, changedPages };
}
