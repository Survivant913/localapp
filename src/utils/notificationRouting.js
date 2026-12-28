// Utilitaire centralisé de routage, classification et émission des notifications.
// Garantit qu'aucune notification ne se trompe de module entre Agenda, Budget,
// Workspace, Mes Projets, To-Do, Carnet, Bloc-notes, Démarchage, Clients, Messages et Contacts.

export const NOTIFICATION_MODULES = {
    planning: {
        id: 'planning',
        label: 'Agenda',
        view: 'planning',
        deepLinkType: 'planning',
        badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
    },
    workspace: {
        id: 'workspace',
        label: 'Workspace',
        view: 'workspace',
        deepLinkType: 'venture',
        badgeClass: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-400 border-indigo-500/30',
    },
    whiteboard: {
        id: 'whiteboard',
        label: 'Atelier',
        view: 'whiteboard',
        deepLinkType: 'whiteboard',
        badgeClass: 'bg-zinc-500/15 text-zinc-800 dark:text-zinc-300 border-zinc-400/40',
    },
    projects: {
        id: 'projects',
        label: 'Mes Projets',
        view: 'projects',
        deepLinkType: 'project',
        badgeClass: 'bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-500/30',
    },
    todo: {
        id: 'todo',
        label: 'To-Do',
        view: 'todo',
        deepLinkType: 'todo_list',
        badgeClass: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-400 border-cyan-500/30',
    },
    journal: {
        id: 'journal',
        label: 'Carnet',
        view: 'journal',
        deepLinkType: 'journal_folder',
        badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30',
    },
    notes: {
        id: 'notes',
        label: 'Bloc-notes',
        view: 'notes',
        deepLinkType: 'note',
        badgeClass: 'bg-yellow-500/15 text-yellow-700 dark:text-yellow-400 border-yellow-500/30',
    },
    budget: {
        id: 'budget',
        label: 'Finance',
        view: 'budget',
        deepLinkType: 'budget',
        badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30',
    },
    prospection: {
        id: 'prospection',
        label: 'Démarchage',
        view: 'prospection',
        deepLinkType: 'prospection_board',
        badgeClass: 'bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-500/30',
    },
    clients: {
        id: 'clients',
        label: 'Clients',
        view: 'clients',
        deepLinkType: 'client',
        badgeClass: 'bg-teal-500/15 text-teal-700 dark:text-teal-400 border-teal-500/30',
    },
    chat: {
        id: 'chat',
        label: 'Messages',
        view: 'chat',
        deepLinkType: 'chat',
        badgeClass: 'bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30',
    },
    contacts: {
        id: 'contacts',
        label: 'Contacts',
        view: '__contacts__',
        deepLinkType: 'contacts',
        badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-400 border-sky-500/30',
    },
    habits: {
        id: 'habits',
        label: 'Habitudes',
        view: 'habits',
        deepLinkType: 'habit',
        badgeClass: 'bg-lime-500/15 text-lime-700 dark:text-lime-400 border-lime-500/30',
    },
    goals: {
        id: 'goals',
        label: 'Objectifs',
        view: 'goals',
        deepLinkType: 'goal',
        badgeClass: 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-400 border-fuchsia-500/30',
    },
    system: {
        id: 'system',
        label: 'Système',
        view: null,
        deepLinkType: null,
        badgeClass: 'bg-zinc-500/15 text-zinc-700 dark:text-zinc-400 border-zinc-500/30',
    },
};

const VALID_WORKSPACE_TABS = new Set([
    'editor', 'business', 'mindmap', 'finance', 'competitors', 'kanban', 'analytics', 'chat',
]);

const normalizeToken = (str) =>
    String(str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();

const hasFinanceCue = (text) =>
    /(budget|finance|compte|account|transaction|virement|echeance|depense|revenu)/.test(text);

const inferModuleFromText = (rawType, rawTitle = '', rawMessage = '') => {
    const t = normalizeToken(rawType);
    const fullText = normalizeToken(`${rawTitle} ${rawMessage}`);

    // 1. Toujours traiter Workspace/Venture AVANT chat/projet/todo/carnet/finance
    // pour éviter que "workspace_chat" ou "Discussion projet" ne bascule dans un autre module.
    if (t.includes('workspace') || t.includes('venture')) {
        let subTab = null;
        if (t.includes('chat') || t.includes('message')) subTab = 'chat';
        else if (t.includes('kanban') || t.includes('task') || t.includes('tache')) subTab = 'kanban';
        else if (t.includes('mindmap')) subTab = 'mindmap';
        else if (t.includes('finance')) subTab = 'finance';
        else if (t.includes('strategy') || t.includes('strategie') || t.includes('business')) subTab = 'business';
        else if (t.includes('competitor') || t.includes('concurrence')) subTab = 'competitors';
        else if (t.includes('analytic') || t.includes('analyse')) subTab = 'analytics';
        else if (t.includes('editor') || t.includes('carnet')) subTab = 'editor';
        return { module: 'workspace', subTab };
    }

    // 1B. Atelier (toile collaborative)
    if (
        t.includes('whiteboard') ||
        t.includes('tableau_blanc') ||
        fullText.includes('tableau blanc') ||
        fullText.includes('invitation atelier')
    ) {
        return { module: 'whiteboard', subTab: null };
    }

    // 2. Contacts / Demandes d'amis
    if (
        t.includes('contact') ||
        t.includes('friend') ||
        t.includes('ami') ||
        (/(system|info|^$)/.test(t) && /(demande d'ami|ses contacts|demande de contact)/.test(fullText))
    ) {
        return { module: 'contacts', subTab: null };
    }

    // 3. Démarchage / Prospection
    if (t.includes('prospection') || t.includes('demarchage') || t.includes('prospect')) {
        return { module: 'prospection', subTab: null };
    }

    // 4. Finance & Comptes partagés (avant Agenda si "calendar" mentionne budget/finance)
    if (
        t.includes('budget') ||
        t.includes('finance') ||
        t.includes('account_share') ||
        t.includes('transaction') ||
        t.includes('recurring') ||
        t.includes('scheduled') ||
        (t.includes('calendar') && hasFinanceCue(fullText))
    ) {
        return {
            module: 'budget',
            subTab: t.includes('calendar') ? 'calendar' : null,
        };
    }

    // 5. Agenda / Planning
    if (
        t.includes('calendar_invite') ||
        t.includes('planning') ||
        t.includes('agenda') ||
        t.includes('event') ||
        t.includes('evenement') ||
        t.includes('calendar')
    ) {
        return { module: 'planning', subTab: null };
    }

    // 6. To-Do List
    if (t.includes('todo') || t.includes('tache') || t.includes('task')) {
        return { module: 'todo', subTab: null };
    }

    // 7. Carnet (Journal)
    if (t.includes('journal') || t.includes('carnet') || t.includes('dossier')) {
        return {
            module: 'journal',
            subTab: t.includes('page') ? 'page' : null,
        };
    }

    // 8. Mes Projets (après Workspace)
    if (t.includes('project') || t.includes('projet')) {
        return { module: 'projects', subTab: null };
    }

    // 9. Gestion Client
    if (t.includes('client') || t.includes('invoice') || t.includes('quote') || t.includes('facture') || t.includes('devis')) {
        const subTab = t.includes('invoice') || t.includes('facture')
            ? 'invoice'
            : (t.includes('quote') || t.includes('devis') ? 'quote' : null);
        return { module: 'clients', subTab };
    }

    // 10. Bloc-notes
    if (t.includes('note') || t.includes('brouillon')) {
        return { module: 'notes', subTab: null };
    }

    // 11. Messages / Chat global
    if (t.includes('chat') || t.includes('message') || t.includes('direct_message') || t.includes('room')) {
        return { module: 'chat', subTab: null };
    }

    // 12. Habitudes & Objectifs
    if (t.includes('habit') || t.includes('habitude')) {
        return { module: 'habits', subTab: null };
    }
    if (t.includes('goal') || t.includes('objectif')) {
        return { module: 'goals', subTab: null };
    }

    // 13. Dernier recours : mots-clés explicites dans le titre / message pour anciennes notifs type='system'/null
    if (/(invitation agenda|vous a invite a "|evenement)/.test(fullText) && !/(demarchage|discussion|workspace|projet)/.test(fullText)) {
        return { module: 'planning', subTab: null };
    }
    if (/(demarchage|carte\s+")/.test(fullText) || fullText.includes('demarchage')) {
        return { module: 'prospection', subTab: null };
    }
    if (fullText.includes('workspace') || fullText.includes('venture')) {
        return { module: 'workspace', subTab: null };
    }
    if (fullText.includes('carnet')) {
        return { module: 'journal', subTab: null };
    }
    if (fullText.includes('liste de taches') || fullText.includes('to-do')) {
        return { module: 'todo', subTab: null };
    }
    if (hasFinanceCue(fullText)) {
        return { module: 'budget', subTab: null };
    }
    if (fullText.includes('projet')) {
        return { module: 'projects', subTab: null };
    }

    return { module: 'system', subTab: null };
};

const normalizeRawModuleParam = (rawParam, { rawType = '', title = '', message = '', explicitTab = null } = {}) => {
    const m = normalizeToken(rawParam);
    if (!m) return null;

    if (m === 'workspace' || m === 'workspaces' || m === 'venture' || m === 'ventures') {
        return 'workspace';
    }
    if (m === 'whiteboard' || m === 'whiteboards' || m === 'atelier' || m === 'tableau-blanc' || m === 'tableaublanc') {
        return 'whiteboard';
    }
    if (m === 'planning' || m === 'agenda' || m === 'event' || m === 'events') {
        return 'planning';
    }
    if (m === 'calendar' || m === 'calendrier') {
        const ctx = normalizeToken(`${rawType} ${title} ${message} ${explicitTab || ''}`);
        if (hasFinanceCue(ctx) && !ctx.includes('calendar_invite') && !ctx.includes('agenda')) {
            return 'budget';
        }
        return 'planning';
    }
    if (m === 'projects' || m === 'project' || m === 'projet' || m === 'projets') {
        return 'projects';
    }
    if (m === 'todo' || m === 'todos' || m === 'tache' || m === 'taches' || m === 'todo_list' || m === 'todo_lists') {
        return 'todo';
    }
    if (m === 'journal' || m === 'carnet' || m === 'notebook') {
        return 'journal';
    }
    if (m === 'notes' || m === 'note' || m === 'bloc-notes' || m === 'blocnote') {
        return 'notes';
    }
    if (m === 'budget' || m === 'budgets' || m === 'finance' || m === 'finances' || m === 'account' || m === 'accounts') {
        return 'budget';
    }
    if (m === 'prospection' || m === 'demarchage') {
        return 'prospection';
    }
    if (m === 'clients' || m === 'client' || m === 'crm' || m === 'factures' || m === 'devis') {
        return 'clients';
    }
    if (m === 'chat' || m === 'messages' || m === 'message' || m === 'discussions') {
        return 'chat';
    }
    if (m === 'contacts' || m === 'contact' || m === 'amis') {
        return 'contacts';
    }
    if (m === 'habits' || m === 'habit' || m === 'habitudes') {
        return 'habits';
    }
    if (m === 'goals' || m === 'goal' || m === 'objectifs') {
        return 'goals';
    }
    if (m === 'dashboard' || m === 'accueil') {
        return 'dashboard';
    }
    if (m === 'settings' || m === 'parametres') {
        return 'settings';
    }
    return null;
};

const parseLink = (rawLink) => {
    const str = String(rawLink || '').trim();
    if (!str) return { moduleParam: null, itemId: null, subTab: null, companyId: null };

    let queryPart = '';
    let pathPart = str;

    if (str.includes('?')) {
        const idx = str.indexOf('?');
        pathPart = str.slice(0, idx);
        queryPart = str.slice(idx + 1);
    } else if (str.includes('=') && (str.includes('module=') || str.includes('view=') || str.includes('id='))) {
        pathPart = '';
        queryPart = str;
    }

    const params = new URLSearchParams(queryPart);
    let moduleParam = params.get('module') || params.get('view') || params.get('section') || null;
    let itemId =
        params.get('id') ||
        params.get('itemId') ||
        params.get('ventureId') ||
        params.get('venture_id') ||
        params.get('projectId') ||
        params.get('project_id') ||
        params.get('boardId') ||
        params.get('board_id') ||
        params.get('folderId') ||
        params.get('folder_id') ||
        params.get('listId') ||
        params.get('list_id') ||
        params.get('eventId') ||
        params.get('event_id') ||
        params.get('roomId') ||
        params.get('room_id') ||
        null;

    const subTab = params.get('tab') || params.get('subTab') || params.get('sub') || params.get('subModule') || null;
    const companyId = params.get('companyId') || params.get('company_id') || null;

    if (!moduleParam && pathPart) {
        const cleanPath = pathPart.replace(/^https?:\/\/[^/]+/i, '').replace(/^\/+|\/+$/g, '');
        const segments = cleanPath.split('/').filter(Boolean);
        if (segments.length > 0 && segments[0] !== 'app') {
            moduleParam = segments[0];
            if (!itemId && segments.length > 1) {
                itemId = segments[1];
            }
        }
    }

    return { moduleParam, itemId, subTab, companyId };
};

/**
 * Résout de manière déterministe la destination, l'icône et le badge d'une notification
 * à partir de `link`, `type`, `title` et `message`, sans jamais confondre deux modules.
 */
export function resolveNotificationTarget(notifOrUrl) {
    const notif = typeof notifOrUrl === 'string' ? { link: notifOrUrl } : (notifOrUrl || {});
    const { moduleParam, itemId, subTab: linkSubTab, companyId } = parseLink(notif.link);
    const typeGuess = inferModuleFromText(notif.type, notif.title, notif.message);

    const parsedModule = normalizeRawModuleParam(moduleParam, {
        rawType: notif.type,
        title: notif.title,
        message: notif.message,
        explicitTab: linkSubTab,
    });

    // Garde anti-confusion : si `type` désigne explicitement workspace/venture ou agenda/calendar_invite
    // et que l'ancien lien stocké en base pointait vers un mauvais alias historique (ex: projects/calendar/chat),
    // le type explicite fait foi sur l'ancien alias.
    const tNorm = normalizeToken(notif.type);
    let finalModule = parsedModule || typeGuess.module;
    let finalSubTab = linkSubTab || typeGuess.subTab;

    if ((tNorm.includes('workspace') || tNorm.includes('venture')) && finalModule !== 'workspace') {
        finalModule = 'workspace';
        finalSubTab = VALID_WORKSPACE_TABS.has(finalSubTab) ? finalSubTab : typeGuess.subTab;
    } else if (tNorm.includes('calendar_invite') && finalModule !== 'planning') {
        finalModule = 'planning';
    } else if (tNorm.includes('prospection') && finalModule !== 'prospection') {
        finalModule = 'prospection';
    }

    const meta = NOTIFICATION_MODULES[finalModule] || NOTIFICATION_MODULES.system;
    let deepLinkType = meta.deepLinkType;
    if (finalModule === 'journal' && (tNorm.includes('page') || linkSubTab === 'page')) {
        deepLinkType = 'journal_page';
    } else if (finalModule === 'clients' && (tNorm.includes('invoice') || tNorm.includes('facture') || linkSubTab === 'invoice')) {
        deepLinkType = 'invoice';
    } else if (finalModule === 'clients' && (tNorm.includes('quote') || tNorm.includes('devis') || linkSubTab === 'quote')) {
        deepLinkType = 'quote';
    } else if (finalModule === 'prospection' && companyId) {
        deepLinkType = 'prospection_company';
    }

    return {
        module: meta.id,
        label: meta.label,
        view: meta.view,
        badgeClass: meta.badgeClass,
        itemId: itemId ? String(itemId) : null,
        companyId: companyId ? String(companyId) : null,
        subTab: finalSubTab || null,
        deepLinkType,
        canNavigate: Boolean(meta.view),
    };
}

/**
 * Émet un deep-link typé vers les modules (montage initial + écouteur live).
 */
export function emitDeepLink(target) {
    if (!target || !target.deepLinkType) return;
    if (!target.itemId && !target.subTab && !target.companyId) return;

    const payload = {
        type: target.deepLinkType,
        module: target.module,
        itemId: target.itemId || null,
        companyId: target.companyId || null,
        subTab: target.subTab || null,
        timestamp: Date.now(),
    };
    try {
        localStorage.setItem('pendingDeepLink', JSON.stringify(payload));
    } catch {
        // Ignorer si quota localStorage indisponible
    }
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('alife:deeplink', { detail: payload }));
    }
}

/**
 * Insère une ou plusieurs notifications en normalisant l'email, l'état non lu
 * et le lien de routage (avec repli automatique si une table distante ne dispose pas encore de `link`).
 */
export async function insertNotifications(supabaseClient, rows) {
    if (!supabaseClient || !Array.isArray(rows) || rows.length === 0) return { data: null, error: null };

    const normalizedRows = rows
        .map(r => {
            const email = String(r?.user_email || '').trim().toLowerCase();
            if (!email) return null;
            return {
                user_email: email,
                title: String(r.title || 'Notification'),
                message: String(r.message || ''),
                type: String(r.type || 'system'),
                is_read: Boolean(r.is_read ?? false),
                ...(r.link ? { link: String(r.link) } : {}),
            };
        })
        .filter(Boolean);

    if (normalizedRows.length === 0) return { data: null, error: null };

    // Ne pas chaîner .select() ici : avec RLS strict sur `notifications`,
    // l'expéditeur a le droit d'INSERT pour un destinataire mais pas forcément
    // de SELECT sur la ligne d'un autre utilisateur.
    const { error } = await supabaseClient.from('notifications').insert(normalizedRows);
    if (!error) return { data: normalizedRows, error: null };

    // Compatibilité si une instance Supabase n'a pas encore la colonne `link` ou `is_read`
    const errMsg = String(error.message || '').toLowerCase();
    if (error.code === '42703' || error.code === 'PGRST204' || errMsg.includes('column') || errMsg.includes('link')) {
        const fallbackRows = normalizedRows.map(({ link: _omit, ...rest }) => rest);
        const retry = await supabaseClient.from('notifications').insert(fallbackRows);
        if (retry.error) console.error('Erreur insertion notification (fallback):', retry.error);
        return { data: retry.error ? null : fallbackRows, error: retry.error || null };
    }

    console.error('Erreur insertion notification:', error);
    return { data: null, error };
}
