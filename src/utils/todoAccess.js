// Helpers partagés de contrôle d'accès et de validation de dates pour le module To-Do.
// Empêche toute tâche orpheline, supprimée ou issue d'une liste non partagée / quittée
// d'apparaître dans les calendriers, le tableau de bord ou la recherche globale.

export const normalizeTodoEmail = (email) => String(email || '').trim().toLowerCase();

/**
 * Indique si une tâche est considérée comme terminée (case cochée ou colonne Kanban 'done').
 */
export function isTodoCompleted(todo) {
    if (!todo) return true;
    return Boolean(todo.completed) || String(todo.status || '').trim().toLowerCase() === 'done';
}

/**
 * Extrait strictement une date locale au format 'YYYY-MM-DD' sans jamais retomber sur aujourd'hui.
 * Retourne null pour toute valeur vide, invalide ou corrompue.
 */
export function parseStrictISODate(raw) {
    if (raw === null || raw === undefined) return null;
    if (raw instanceof Date) {
        if (Number.isNaN(raw.getTime())) return null;
        const y = raw.getFullYear();
        const m = String(raw.getMonth() + 1).padStart(2, '0');
        const d = String(raw.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }
    const str = String(raw).trim();
    if (!str) return null;

    const isoPrefixMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T|\s)/);
    if (isoPrefixMatch) {
        const y = Number(isoPrefixMatch[1]);
        const m = Number(isoPrefixMatch[2]);
        const d = Number(isoPrefixMatch[3]);
        const check = new Date(y, m - 1, d);
        if (
            !Number.isNaN(check.getTime()) &&
            check.getFullYear() === y &&
            check.getMonth() === m - 1 &&
            check.getDate() === d
        ) {
            // Si la chaîne contient un décalage horaire explicite (ISO timestamp), convertir en jour local
            if (str.includes('T') && (str.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(str))) {
                const parsed = new Date(str);
                if (!Number.isNaN(parsed.getTime())) {
                    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
                }
            }
            return `${isoPrefixMatch[1]}-${isoPrefixMatch[2]}-${isoPrefixMatch[3]}`;
        }
        return null;
    }

    const parsed = new Date(str);
    if (Number.isNaN(parsed.getTime())) return null;
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
}

export function hasTodoListAccess(list, todoListShares = [], currentUserId = null, currentEmail = '') {
    if (!list || list.id === undefined || list.id === null) return false;
    const lidStr = String(list.id);
    if (lidStr === 'default') return true;

    const isOwner = !list.user_id || !currentUserId || String(list.user_id) === String(currentUserId);
    if (isOwner) return true;

    const normEmail = normalizeTodoEmail(currentEmail);
    if (!normEmail) return false;
    return (todoListShares || []).some(
        (s) => String(s?.list_id) === lidStr && normalizeTodoEmail(s?.user_email) === normEmail
    );
}

export function filterAccessibleTodoLists({
    todoLists = [],
    todoListShares = [],
    currentUserId = null,
    currentEmail = '',
} = {}) {
    return (todoLists || []).filter((l) => {
        if (!l || l.id === undefined || l.id === null) return false;
        if (String(l.id) === 'default') {
            return !l.user_id || !currentUserId || String(l.user_id) === String(currentUserId);
        }
        return hasTodoListAccess(l, todoListShares, currentUserId, currentEmail);
    });
}

export function hasTodoAccess({
    todo,
    todoLists = [],
    todoListShares = [],
    accessibleListIdsSet = null,
    currentUserId = null,
    currentEmail = '',
} = {}) {
    if (!todo || todo.id === undefined || todo.id === null) return false;
    const lid = String(todo.listId || todo.list_id || 'default');

    // La liste par défaut ('default') est strictement privée par user_id
    if (lid === 'default') {
        return !todo.user_id || !currentUserId || String(todo.user_id) === String(currentUserId);
    }

    if (accessibleListIdsSet instanceof Set) {
        return accessibleListIdsSet.has(lid);
    }

    const targetList = (todoLists || []).find((l) => l && String(l.id) === lid);
    if (!targetList) return false;
    return hasTodoListAccess(targetList, todoListShares, currentUserId, currentEmail);
}

export function filterAccessibleTodos({
    todos = [],
    todoLists = [],
    todoListShares = [],
    currentUserId = null,
    currentEmail = '',
} = {}) {
    const cleanLists = filterAccessibleTodoLists({
        todoLists,
        todoListShares,
        currentUserId,
        currentEmail,
    });
    const accessibleListIdsSet = new Set(['default']);
    cleanLists.forEach((l) => accessibleListIdsSet.add(String(l.id)));

    return (todos || []).filter((t) =>
        hasTodoAccess({
            todo: t,
            accessibleListIdsSet,
            currentUserId,
            currentEmail,
        })
    );
}

/**
 * Construit un état To-Do cohérent et isolé en supprimant toute liste ou tâche
 * inaccessible, orpheline ou issue d'un partage révoqué / quitté.
 */
export function buildCleanTodoState({
    todos = [],
    todoLists = [],
    todoListShares = [],
    currentUserId = null,
    currentEmail = '',
} = {}) {
    const cleanLists = filterAccessibleTodoLists({
        todoLists,
        todoListShares,
        currentUserId,
        currentEmail,
    });
    const accessibleCustomIds = new Set(
        cleanLists.filter((l) => String(l.id) !== 'default').map((l) => String(l.id))
    );
    const accessibleListIdsSet = new Set(['default', ...accessibleCustomIds]);

    const cleanShares = (todoListShares || []).filter(
        (s) => s && s.list_id !== undefined && accessibleCustomIds.has(String(s.list_id))
    );

    const cleanTodos = (todos || []).filter((t) =>
        hasTodoAccess({
            todo: t,
            accessibleListIdsSet,
            currentUserId,
            currentEmail,
        })
    );

    return {
        todoLists: cleanLists,
        todo_list_shares: cleanShares,
        todos: cleanTodos,
    };
}
