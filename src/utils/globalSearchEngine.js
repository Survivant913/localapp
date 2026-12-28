import { normalizeBoardData } from './prospectionDefaults.js';
import { hasJournalAccess as checkJournalItemAccess } from './journalAccess.js';
import { extractSearchableWhiteboardText, filterAccessibleWhiteboards } from './whiteboardEngine.js';

export const SEARCHABLE_MODULES = [
    { id: 'dashboard', title: 'Tableau de bord', type: 'module', iconKey: 'dashboard' },
    { id: 'workspace', title: 'Workspace', type: 'module', iconKey: 'workspace' },
    { id: 'whiteboard', title: 'Atelier', type: 'module', iconKey: 'whiteboard' },
    { id: 'chat', title: 'Messages', type: 'module', iconKey: 'chat' },
    { id: 'planning', title: 'Agenda', type: 'module', iconKey: 'planning' },
    { id: 'calendar', title: 'Calendrier Financier', type: 'module', iconKey: 'calendar' },
    { id: 'projects', title: 'Mes Projets', type: 'module', iconKey: 'projects' },
    { id: 'goals', title: 'Objectifs', type: 'module', iconKey: 'goals' },
    { id: 'habits', title: 'Suivi Habitudes', type: 'module', iconKey: 'habits' },
    { id: 'budget', title: 'Budget & Finance', type: 'module', iconKey: 'budget' },
    { id: 'prospection', title: 'Démarchage', type: 'module', iconKey: 'prospection' },
    { id: 'clients', title: 'Gestion Client', type: 'module', iconKey: 'clients' },
    { id: 'notes', title: 'Bloc-notes', type: 'module', iconKey: 'notes' },
    { id: 'journal', title: 'Carnet', type: 'module', iconKey: 'journal' },
    { id: 'todo', title: 'Tâches Rapides', type: 'module', iconKey: 'todo' },
    { id: 'settings', title: 'Paramètres', type: 'module', iconKey: 'settings' },
];

export function buildGlobalSearchResults({
    query = '',
    data = {},
    prospectionBoards = [],
    prospectionShares = [],
    whiteboards = [],
    whiteboardShares = [],
    liveCollab = null,
    myId = null,
    myEmail = '',
    limit = 12,
}) {
    const cleanQ = String(query || '').trim().toLowerCase();
    if (!cleanQ) return [];

    const q = cleanQ;
    const cleanEmail = String(myEmail || '').trim().toLowerCase();
    const res = [];

    // 1. Modules
    SEARCHABLE_MODULES.forEach((m) => {
        if (m.title.toLowerCase().includes(q) || m.id.toLowerCase().includes(q)) {
            res.push({ ...m, score: 100 });
        }
    });

    const journalFolders = liveCollab?.journal_folders || data?.journal_folders || [];
    const journalPages = liveCollab?.journal_pages || data?.journal_pages || [];
    const journalShares = liveCollab?.journal_shares || data?.journal_shares || [];
    const venturesList = liveCollab?.ventures || data?.ventures || [];
    const ventureSharesList = liveCollab?.venture_shares || data?.venture_shares || [];
    const projectsList = liveCollab?.projects || data?.projects || [];
    const projectSharesList = liveCollab?.project_shares || data?.project_shares || [];
    const todoListsSource = liveCollab?.todoLists || data?.todoLists || [];
    const todoSharesSource = liveCollab?.todo_list_shares || data?.todo_list_shares || [];
    const todosSource = liveCollab?.todos || data?.todos || [];

    // 2. Projets
    const myProjectShares = new Set(
        projectSharesList
            .filter((s) => s.user_email?.trim().toLowerCase() === cleanEmail)
            .map((s) => String(s.project_id))
    );
    projectsList.forEach((p) => {
        if (p.user_id && myId && p.user_id !== myId && !myProjectShares.has(String(p.id))) return;
        if (p.title?.toLowerCase().includes(q) || p.description?.toLowerCase().includes(q)) {
            res.push({
                id: 'projects',
                itemId: p.id,
                title: p.title,
                subtitle: p.user_id && myId && p.user_id !== myId ? 'Projet (Partagé)' : 'Projet',
                type: 'project',
                iconKey: 'projects',
                score: 80,
            });
        }
    });

    // 2b. Workspace (Ventures)
    const myShares = new Set(
        ventureSharesList
            .filter((s) => s.user_email?.trim().toLowerCase() === cleanEmail)
            .map((s) => String(s.venture_id))
    );
    venturesList.forEach((v) => {
        if (!v) return;
        if (v.user_id && myId && v.user_id !== myId && !myShares.has(String(v.id))) return;
        if (v.title?.toLowerCase().includes(q) || v.description?.toLowerCase().includes(q)) {
            res.push({
                id: 'workspace',
                itemId: v.id,
                title: v.title,
                subtitle: v.user_id && myId && v.user_id !== myId ? 'Workspace (Partagé)' : 'Projet Workspace',
                type: 'venture',
                iconKey: 'workspace',
                score: 85,
            });
        }
    });

    // 3. Notes
    (data?.notes || []).forEach((n) => {
        if (n.user_id && myId && n.user_id !== myId) return;
        if (n.title?.toLowerCase().includes(q) || n.content?.toLowerCase().includes(q)) {
            res.push({
                id: 'notes',
                itemId: n.id,
                title: n.title || 'Note sans titre',
                subtitle: n.isPinned ? 'Bloc-notes (Épinglée)' : 'Bloc-notes',
                type: 'note',
                iconKey: 'notes',
                score: 60,
            });
        }
    });

    // 3b. Carnet Dossiers
    journalFolders.forEach((f) => {
        if (!checkJournalItemAccess(f, journalFolders, journalShares, myId, cleanEmail)) return;
        if (f.name?.toLowerCase().includes(q)) {
            res.push({
                id: 'journal',
                itemId: f.id,
                title: f.name,
                subtitle: 'Dossier (Carnet)',
                type: 'journal_folder',
                iconKey: 'journal',
                score: 75,
            });
        }
    });

    // 3c. Carnet Pages
    journalPages.forEach((p) => {
        if (!checkJournalItemAccess(p, journalFolders, journalShares, myId, cleanEmail)) return;
        if (p.title?.toLowerCase().includes(q) || p.content?.toLowerCase().includes(q)) {
            res.push({
                id: 'journal',
                itemId: p.id,
                title: p.title || 'Page sans titre',
                subtitle: 'Page (Carnet)',
                type: 'journal_page',
                iconKey: 'notes',
                score: 70,
            });
        }
    });

    // 4. Tâches
    const todoShares = new Set(
        todoSharesSource
            .filter((s) => s.user_email?.trim().toLowerCase() === cleanEmail)
            .map((s) => String(s.list_id))
    );
    const accessibleListNames = new Map([['default', 'To-Do']]);
    todoListsSource.forEach((l) => {
        if (!l || l.id === 'default') return;
        if (!l.user_id || !myId || l.user_id === myId || todoShares.has(String(l.id))) {
            accessibleListNames.set(String(l.id), l.name || 'Liste');
        }
    });

    todosSource.forEach((t) => {
        if (!t) return;
        const lid = String(t.listId || t.list_id || 'default');
        if (lid === 'default' && t.user_id && myId && t.user_id !== myId) return;
        if (!accessibleListNames.has(lid)) return;
        if (t.text?.toLowerCase().includes(q)) {
            const listLabel = accessibleListNames.get(lid);
            res.push({
                id: 'todo',
                title: t.text,
                subtitle: `${listLabel}${t.completed ? ' · Terminée' : ''}`,
                type: 'task',
                iconKey: 'todo',
                score: 50,
            });
        }
    });

    // 5. Objectifs
    (data?.goals || []).forEach((g) => {
        if (g.user_id && myId && g.user_id !== myId) return;
        if (g.title?.toLowerCase().includes(q) || g.description?.toLowerCase().includes(q)) {
            res.push({
                id: 'goals',
                title: g.title,
                subtitle: 'Objectif',
                type: 'goal',
                iconKey: 'goals',
                score: 75,
            });
        }
    });

    // 6. Habitudes
    (data?.habits || []).forEach((h) => {
        if (h.user_id && myId && h.user_id !== myId) return;
        if (h.name?.toLowerCase().includes(q)) {
            res.push({
                id: 'habits',
                title: h.name,
                subtitle: 'Habitude',
                type: 'habit',
                iconKey: 'habits',
                score: 75,
            });
        }
    });

    // 7. Clients
    (data?.clients || []).forEach((c) => {
        if (c.user_id && myId && c.user_id !== myId) return;
        if (c.name?.toLowerCase().includes(q) || c.email?.toLowerCase().includes(q) || c.company?.toLowerCase().includes(q)) {
            res.push({
                id: 'clients',
                title: c.name || c.company,
                subtitle: 'Client',
                type: 'client',
                iconKey: 'clients',
                score: 75,
            });
        }
    });

    // 8. Factures & Devis
    (data?.invoices || []).forEach((i) => {
        if (i.user_id && myId && i.user_id !== myId) return;
        const num = i.number || i.invoice_number || '';
        if (i.client_name?.toLowerCase().includes(q) || num.toLowerCase().includes(q)) {
            res.push({
                id: 'clients',
                itemId: i.id,
                title: `Facture ${num || '—'}`,
                subtitle: i.client_name || 'Facture',
                type: 'invoice',
                iconKey: 'budget',
                score: 65,
            });
        }
    });

    (data?.quotes || []).forEach((quote) => {
        if (quote.user_id && myId && quote.user_id !== myId) return;
        const num = quote.number || quote.quote_number || '';
        if (quote.client_name?.toLowerCase().includes(q) || num.toLowerCase().includes(q)) {
            res.push({
                id: 'clients',
                itemId: quote.id,
                title: `Devis ${num || '—'}`,
                subtitle: quote.client_name || 'Devis',
                type: 'quote',
                iconKey: 'notes',
                score: 65,
            });
        }
    });

    // 9. Démarchage
    const myProspectionBoardIds = new Set(
        (prospectionShares || [])
            .filter((s) => s.user_email?.trim().toLowerCase() === cleanEmail)
            .map((s) => String(s.board_id))
    );

    (prospectionBoards || []).forEach((board) => {
        if (!board) return;
        const isOwner = !board.user_id || (myId && board.user_id === myId);
        const isInvited = myProspectionBoardIds.has(String(board.id));
        if (!isOwner && !isInvited) return;

        const norm = normalizeBoardData(board.data || {});
        if (board.title?.toLowerCase().includes(q)) {
            res.push({
                id: 'prospection',
                itemId: board.id,
                title: board.title,
                subtitle: isOwner
                    ? `Campagne Démarchage · ${norm.companies.length} prospect(s)`
                    : `Campagne Démarchage (Partagée) · ${norm.companies.length} prospect(s)`,
                type: 'prospection_board',
                iconKey: 'prospection',
                score: board.title.toLowerCase().startsWith(q) ? 88 : 82,
            });
        }

        norm.companies.forEach((c) => {
            if (!c || !c.name) return;
            const hay = `${c.name || ''} ${c.phone || ''} ${c.email || ''} ${c.dept || ''} ${c.address || ''} ${c.status || ''} ${c.notes || ''} ${c.action || ''}`.toLowerCase();
            if (hay.includes(q)) {
                res.push({
                    id: 'prospection',
                    itemId: board.id,
                    companyId: c.id,
                    title: c.name,
                    subtitle: `Prospect (${c.status || 'À appeler'}) · ${board.title}${c.dept ? ` · Dept ${c.dept}` : ''}`,
                    type: 'prospection_company',
                    iconKey: 'prospection',
                    score: c.name.toLowerCase().includes(q) ? 78 : 68,
                });
            }
        });
    });

    // 10. Atelier
    const accessibleWhiteboards = filterAccessibleWhiteboards({
        boards: whiteboards,
        shares: whiteboardShares,
        currentUserId: myId,
        currentEmail: cleanEmail,
    });

    accessibleWhiteboards.forEach((wb) => {
        const title = String(wb.title || 'Atelier');
        const bodyText = extractSearchableWhiteboardText(wb);
        const hay = `${title} ${bodyText}`.toLowerCase();
        if (hay.includes(q)) {
            const isOwner = !wb.user_id || (myId && String(wb.user_id) === String(myId));
            res.push({
                id: 'whiteboard',
                itemId: wb.id,
                title,
                subtitle: isOwner ? 'Atelier' : 'Atelier (Partagé)',
                type: 'whiteboard',
                iconKey: 'whiteboard',
                score: title.toLowerCase().startsWith(q) ? 89 : (title.toLowerCase().includes(q) ? 83 : 72),
            });
        }
    });

    return res.sort((a, b) => b.score - a.score).slice(0, limit);
}

export function dispatchSearchItemNavigation(item, setView) {
    if (!item) return;
    const deepLinkTypes = new Set([
        'venture', 'project', 'journal_folder', 'journal_page', 'note',
        'invoice', 'quote', 'prospection_board', 'prospection_company', 'whiteboard',
    ]);
    if (deepLinkTypes.has(item.type)) {
        const payload = {
            type: item.type,
            itemId: item.itemId,
            companyId: item.companyId || null,
            timestamp: Date.now(),
        };
        try {
            localStorage.setItem('pendingDeepLink', JSON.stringify(payload));
        } catch (_) {}
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('alife:deeplink', { detail: payload }));
        }
    }
    setView?.(item.id);
}
