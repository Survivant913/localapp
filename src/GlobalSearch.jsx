import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
    Search, FolderKanban, StickyNote, CheckSquare, Settings, LayoutDashboard, Box,
    Wallet, Calendar as CalendarIcon, X, ChevronRight, Activity, CalendarRange,
    Target, Users, Book, MessageSquare, PhoneCall, PenTool
} from 'lucide-react';
import { supabase } from './supabaseClient';
import { normalizeBoardData } from './utils/prospectionDefaults';
import { hasJournalAccess as checkJournalItemAccess } from './utils/journalAccess';
import { extractSearchableWhiteboardText, filterAccessibleWhiteboards } from './utils/whiteboardEngine';

export default function GlobalSearch({ data, setView, isOpen, onClose, onToggle }) {
    const [query, setQuery] = useState('');
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [prospectionBoards, setProspectionBoards] = useState([]);
    const [prospectionShares, setProspectionShares] = useState([]);
    const [whiteboards, setWhiteboards] = useState([]);
    const [whiteboardShares, setWhiteboardShares] = useState([]);
    const [liveCollab, setLiveCollab] = useState(null); // État collaboratif rafraîchi à l'ouverture
    const inputRef = useRef(null);
    const itemRefs = useRef([]);

    const myId = data?.profile?.id;
    const myEmail = (data?.profile?.email || '').trim().toLowerCase();

    useEffect(() => {
        if (isOpen && inputRef.current) {
            setTimeout(() => inputRef.current?.focus(), 100);
            setQuery('');
            setSelectedIndex(0);
        }
    }, [isOpen]);

    // Chargement frais + synchro temps réel de tous les modules collaboratifs tant que Ctrl+K est ouvert
    useEffect(() => {
        if (!isOpen || !myId) {
            setLiveCollab(null);
            setProspectionBoards([]);
            setProspectionShares([]);
            setWhiteboards([]);
            setWhiteboardShares([]);
            return;
        }
        let cancelled = false;

        const fetchLiveModules = async () => {
            try {
                const [
                    boardsRes,
                    sharesRes,
                    wbRes,
                    wbSharesRes,
                    jFoldersRes,
                    jPagesRes,
                    jSharesRes,
                    venturesRes,
                    ventureSharesRes,
                    projectsRes,
                    projectSharesRes,
                    todoListsRes,
                    todoSharesRes,
                    todosRes,
                ] = await Promise.all([
                    supabase.from('prospection_boards').select('*').order('updated_at', { ascending: false }),
                    supabase.from('prospection_shares').select('*'),
                    supabase.from('whiteboards').select('*').order('updated_at', { ascending: false }),
                    supabase.from('whiteboard_shares').select('*'),
                    supabase.from('journal_folders').select('*'),
                    supabase.from('journal_pages').select('*'),
                    supabase.from('journal_shares').select('*'),
                    supabase.from('ventures').select('*'),
                    supabase.from('venture_shares').select('*'),
                    supabase.from('projects').select('*'),
                    supabase.from('project_shares').select('*'),
                    supabase.from('todo_lists').select('*'),
                    supabase.from('todo_list_shares').select('*'),
                    supabase.from('todos').select('*'),
                ]);
                if (cancelled) return;
                if (boardsRes.data) setProspectionBoards(boardsRes.data);
                if (sharesRes.data) setProspectionShares(sharesRes.data);
                if (wbRes.data) setWhiteboards(wbRes.data);
                if (wbSharesRes.data) setWhiteboardShares(wbSharesRes.data);
                setLiveCollab({
                    journal_folders: jFoldersRes.data || null,
                    journal_pages: jPagesRes.data || null,
                    journal_shares: jSharesRes.data || null,
                    ventures: venturesRes.data || null,
                    venture_shares: ventureSharesRes.data || null,
                    projects: projectsRes.data || null,
                    project_shares: projectSharesRes.data || null,
                    todoLists: todoListsRes.data || null,
                    todo_list_shares: todoSharesRes.data || null,
                    todos: todosRes.data || null,
                });
            } catch (err) {
                console.error('Erreur chargement live GlobalSearch:', err);
            }
        };

        fetchLiveModules();

        const liveTables = [
            'prospection_boards', 'prospection_shares',
            'whiteboards', 'whiteboard_shares',
            'journal_shares', 'journal_folders', 'journal_pages',
            'venture_shares', 'ventures',
            'project_shares', 'projects',
            'todo_list_shares', 'todo_lists', 'todos',
        ];
        let ch = supabase.channel(`global-search-live-${myId}`);
        liveTables.forEach(tbl => {
            ch = ch.on('postgres_changes', { event: '*', schema: 'public', table: tbl }, () => {
                fetchLiveModules();
            });
        });
        ch.subscribe();

        return () => {
            cancelled = true;
            supabase.removeChannel(ch);
        };
    }, [isOpen, myId]);

    const results = useMemo(() => {
        if (!query.trim()) return [];

        const q = query.toLowerCase();
        let res = [];

        // 1. Modules de navigation
        const modules = [
            { id: 'dashboard', title: 'Tableau de bord', type: 'module', icon: <LayoutDashboard size={16}/> },
            { id: 'workspace', title: 'Workspace', type: 'module', icon: <Box size={16}/> },
            { id: 'whiteboard', title: 'Tableau Blanc (BETA)', type: 'module', icon: <PenTool size={16}/> },
            { id: 'chat', title: 'Messages', type: 'module', icon: <MessageSquare size={16}/> },
            { id: 'planning', title: 'Agenda', type: 'module', icon: <CalendarRange size={16}/> },
            { id: 'calendar', title: 'Calendrier Financier', type: 'module', icon: <CalendarIcon size={16}/> },
            { id: 'projects', title: 'Mes Projets', type: 'module', icon: <FolderKanban size={16}/> },
            { id: 'goals', title: 'Objectifs', type: 'module', icon: <Target size={16}/> },
            { id: 'habits', title: 'Suivi Habitudes', type: 'module', icon: <Activity size={16}/> },
            { id: 'budget', title: 'Budget & Finance', type: 'module', icon: <Wallet size={16}/> },
            { id: 'prospection', title: 'Démarchage', type: 'module', icon: <PhoneCall size={16}/> },
            { id: 'clients', title: 'Gestion Client', type: 'module', icon: <Users size={16}/> },
            { id: 'notes', title: 'Bloc-notes', type: 'module', icon: <StickyNote size={16}/> },
            { id: 'journal', title: 'Carnet', type: 'module', icon: <Book size={16}/> },
            { id: 'todo', title: 'Tâches Rapides', type: 'module', icon: <CheckSquare size={16}/> },
            { id: 'settings', title: 'Paramètres', type: 'module', icon: <Settings size={16}/> },
        ];
        
        modules.forEach(m => {
            if (m.title.toLowerCase().includes(q) || m.id.toLowerCase().includes(q)) {
                res.push({ ...m, score: 100 }); // High priority for modules
            }
        });

        // 2. Projets (avec vérification stricte propriétaire ou partagé)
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

        const myProjectShares = new Set(projectSharesList
            .filter(s => s.user_email?.trim().toLowerCase() === myEmail)
            .map(s => String(s.project_id)));

        projectsList.forEach(p => {
            if (p.user_id && myId && p.user_id !== myId && !myProjectShares.has(String(p.id))) return;
            if (p.title?.toLowerCase().includes(q) || p.description?.toLowerCase().includes(q)) {
                res.push({
                    id: 'projects',
                    itemId: p.id,
                    title: p.title,
                    subtitle: p.user_id && myId && p.user_id !== myId ? 'Projet (Partagé)' : 'Projet',
                    type: 'project',
                    icon: <FolderKanban size={16}/>,
                    score: 80
                });
            }
        });

        // 2b. Workspace Projets (Ventures)
        const myShares = new Set(ventureSharesList
            .filter(s => s.user_email?.trim().toLowerCase() === myEmail)
            .map(s => String(s.venture_id)));

        venturesList.forEach(v => {
            if (!v) return;
            if (v.user_id && myId && v.user_id !== myId && !myShares.has(String(v.id))) return;
            if (v.title?.toLowerCase().includes(q) || v.description?.toLowerCase().includes(q)) {
                res.push({
                    id: 'workspace',
                    itemId: v.id,
                    title: v.title,
                    subtitle: v.user_id && myId && v.user_id !== myId ? 'Workspace (Partagé)' : 'Projet Workspace',
                    type: 'venture',
                    icon: <Box size={16}/>,
                    score: 85
                });
            }
        });

        // 3. Notes (Bloc-notes)
        (data.notes || []).forEach(n => {
            if (n.user_id && myId && n.user_id !== myId) return;
            if (n.title?.toLowerCase().includes(q) || n.content?.toLowerCase().includes(q)) {
                res.push({
                    id: 'notes',
                    itemId: n.id,
                    title: n.title || 'Note sans titre',
                    subtitle: n.isPinned ? 'Bloc-notes (Épinglée)' : 'Bloc-notes',
                    type: 'note',
                    icon: <StickyNote size={16}/>,
                    score: 60
                });
            }
        });

        // 3b. Carnet (Dossiers)
        journalFolders.forEach(f => {
            if (!checkJournalItemAccess(f, journalFolders, journalShares, myId, myEmail)) return;
            if (f.name?.toLowerCase().includes(q)) {
                res.push({
                    id: 'journal',
                    itemId: f.id,
                    title: f.name,
                    subtitle: 'Dossier (Carnet)',
                    type: 'journal_folder',
                    icon: <Book size={16}/>,
                    score: 75
                });
            }
        });

        // 3c. Carnet (Pages - exclut les documents dont le carnet parent est supprimé ou orphelin)
        journalPages.forEach(p => {
            if (!checkJournalItemAccess(p, journalFolders, journalShares, myId, myEmail)) return;
            if (p.title?.toLowerCase().includes(q) || p.content?.toLowerCase().includes(q)) {
                res.push({
                    id: 'journal',
                    itemId: p.id,
                    title: p.title || 'Page sans titre',
                    subtitle: 'Page (Carnet)',
                    type: 'journal_page',
                    icon: <StickyNote size={16}/>,
                    score: 70
                });
            }
        });

        // 4. Tâches (avec cloisonnement strict privé/partagé)
        const todoShares = new Set(
            todoSharesSource
                .filter(s => s.user_email?.trim().toLowerCase() === myEmail)
                .map(s => String(s.list_id))
        );
        const accessibleListNames = new Map([['default', 'To-Do']]);
        todoListsSource.forEach(l => {
            if (!l || l.id === 'default') return;
            if (!l.user_id || !myId || l.user_id === myId || todoShares.has(String(l.id))) {
                accessibleListNames.set(String(l.id), l.name || 'Liste');
            }
        });

        todosSource.forEach(t => {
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
                    icon: <CheckSquare size={16}/>,
                    score: 50
                });
            }
        });

        // 5. Objectifs (Goals)
        (data.goals || []).forEach(g => {
            if (g.user_id && myId && g.user_id !== myId) return;
            if (g.title?.toLowerCase().includes(q) || g.description?.toLowerCase().includes(q)) {
                res.push({
                    id: 'goals',
                    title: g.title,
                    subtitle: 'Objectif',
                    type: 'goal',
                    icon: <Target size={16}/>,
                    score: 75
                });
            }
        });

        // 6. Habitudes (Habits)
        (data.habits || []).forEach(h => {
            if (h.user_id && myId && h.user_id !== myId) return;
            if (h.name?.toLowerCase().includes(q)) {
                res.push({
                    id: 'habits',
                    title: h.name,
                    subtitle: 'Habitude',
                    type: 'habit',
                    icon: <Activity size={16}/>,
                    score: 75
                });
            }
        });

        // 7. Clients
        (data.clients || []).forEach(c => {
            if (c.user_id && myId && c.user_id !== myId) return;
            if (c.name?.toLowerCase().includes(q) || c.email?.toLowerCase().includes(q) || c.company?.toLowerCase().includes(q)) {
                res.push({
                    id: 'clients',
                    title: c.name || c.company,
                    subtitle: 'Client',
                    type: 'client',
                    icon: <Users size={16}/>,
                    score: 75
                });
            }
        });

        // 8. Factures & Devis
        (data.invoices || []).forEach(i => {
            if (i.user_id && myId && i.user_id !== myId) return;
            const num = i.number || i.invoice_number || '';
            if (i.client_name?.toLowerCase().includes(q) || num.toLowerCase().includes(q)) {
                res.push({
                    id: 'clients',
                    itemId: i.id,
                    title: `Facture ${num || '—'}`,
                    subtitle: i.client_name || 'Facture',
                    type: 'invoice',
                    icon: <Wallet size={16}/>,
                    score: 65
                });
            }
        });
        
        (data.quotes || []).forEach(quote => {
            if (quote.user_id && myId && quote.user_id !== myId) return;
            const num = quote.number || quote.quote_number || '';
            if (quote.client_name?.toLowerCase().includes(q) || num.toLowerCase().includes(q)) {
                res.push({
                    id: 'clients',
                    itemId: quote.id,
                    title: `Devis ${num || '—'}`,
                    subtitle: quote.client_name || 'Devis',
                    type: 'quote',
                    icon: <StickyNote size={16}/>,
                    score: 65
                });
            }
        });

        // 9. Démarchage (Campagnes & Prospects avec vérification stricte propriétaire/partagé)
        const myProspectionBoardIds = new Set(
            (prospectionShares || [])
                .filter(s => s.user_email?.trim().toLowerCase() === myEmail)
                .map(s => String(s.board_id))
        );

        (prospectionBoards || []).forEach(board => {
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
                    icon: <PhoneCall size={16}/>,
                    score: board.title.toLowerCase().startsWith(q) ? 88 : 82
                });
            }

            norm.companies.forEach(c => {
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
                        icon: <PhoneCall size={16}/>,
                        score: c.name.toLowerCase().includes(q) ? 78 : 68
                    });
                }
            });
        });

        // 10. Tableaux Blancs (isolation stricte propriétaire/invité)
        const accessibleWhiteboards = filterAccessibleWhiteboards({
            boards: whiteboards,
            shares: whiteboardShares,
            currentUserId: myId,
            currentEmail: myEmail,
        });

        accessibleWhiteboards.forEach(wb => {
            const title = String(wb.title || 'Tableau Blanc');
            const bodyText = extractSearchableWhiteboardText(wb);
            const hay = `${title} ${bodyText}`.toLowerCase();
            if (hay.includes(q)) {
                const isOwner = !wb.user_id || (myId && String(wb.user_id) === String(myId));
                res.push({
                    id: 'whiteboard',
                    itemId: wb.id,
                    title,
                    subtitle: isOwner ? 'Tableau Blanc (BETA)' : 'Tableau Blanc (Partagé)',
                    type: 'whiteboard',
                    icon: <PenTool size={16}/>,
                    score: title.toLowerCase().startsWith(q) ? 89 : (title.toLowerCase().includes(q) ? 83 : 72),
                });
            }
        });

        // Tri par pertinence (score)
        return res.sort((a, b) => b.score - a.score).slice(0, 12);
    }, [query, data, prospectionBoards, prospectionShares, whiteboards, whiteboardShares, liveCollab, myId, myEmail]);

    const safeSelectedIndex = results.length === 0
        ? -1
        : Math.min(Math.max(0, selectedIndex), results.length - 1);

    const handleSelect = useCallback((item) => {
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
            window.dispatchEvent(new CustomEvent('alife:deeplink', { detail: payload }));
        }

        setView(item.id);
        onClose();
    }, [setView, onClose]);

    // Navigation clavier complète (Ctrl+K, Esc, Flèches Haut/Bas, Entrée)
    useEffect(() => {
        const handleKeyDown = (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                onToggle();
                return;
            }
            if (!isOpen) return;

            if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
                return;
            }
            if (e.key === 'ArrowDown') {
                if (results.length === 0) return;
                e.preventDefault();
                setSelectedIndex(prev => {
                    const base = prev < 0 || prev >= results.length ? -1 : prev;
                    return (base + 1) % results.length;
                });
                return;
            }
            if (e.key === 'ArrowUp') {
                if (results.length === 0) return;
                e.preventDefault();
                setSelectedIndex(prev => {
                    const base = prev < 0 || prev >= results.length ? 0 : prev;
                    return (base - 1 + results.length) % results.length;
                });
                return;
            }
            if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
                if (results.length === 0 || safeSelectedIndex < 0) return;
                const chosen = results[safeSelectedIndex];
                if (chosen) {
                    e.preventDefault();
                    handleSelect(chosen);
                }
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onToggle, onClose, results, safeSelectedIndex, handleSelect]);

    useEffect(() => {
        if (!isOpen || safeSelectedIndex < 0) return;
        itemRefs.current[safeSelectedIndex]?.scrollIntoView({ block: 'nearest' });
    }, [isOpen, safeSelectedIndex]);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[200] flex items-start justify-center pt-[15vh] px-4">
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose}></div>
            <div className="bg-white dark:bg-[#111113] rounded-2xl w-full max-w-2xl shadow-2xl relative z-10 border border-zinc-200 dark:border-zinc-800 overflow-hidden animate-in fade-in zoom-in-95 duration-150 flex flex-col">
                
                {/* Search Header */}
                <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-4 bg-zinc-50 dark:bg-[#09090b]">
                    <Search className="text-zinc-500 shrink-0 ml-2" size={20} />
                    <input
                        ref={inputRef}
                        type="text"
                        value={query}
                        onChange={(e) => {
                            setQuery(e.target.value);
                            setSelectedIndex(0);
                        }}
                        placeholder="Rechercher projets, notes, tâches, prospects ou modules..."
                        className="flex-1 bg-transparent border-none focus:ring-0 text-lg text-zinc-900 dark:text-white placeholder-zinc-500 font-medium h-10 outline-none"
                    />
                    <button onClick={onClose} className="p-2 text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded-lg transition-all mr-1">
                        <X size={18} />
                    </button>
                </div>

                {/* Results Area */}
                <div className="max-h-[60vh] overflow-y-auto custom-scrollbar bg-white dark:bg-[#111113] relative">
                    {query.trim() === '' ? (
                        <div className="p-12 text-center text-zinc-500 flex flex-col items-center">
                            <Search size={40} className="opacity-20 mb-4" />
                            <p className="font-medium text-zinc-700 dark:text-zinc-300">Que cherchez-vous aujourd&apos;hui ?</p>
                            <p className="text-xs opacity-60 mt-1">Tapez un mot-clé pour rechercher dans tout l&apos;espace.</p>
                        </div>
                    ) : results.length === 0 ? (
                        <div className="p-12 text-center text-zinc-500">
                            <p className="font-medium">Aucun résultat trouvé pour &quot;{query}&quot;</p>
                        </div>
                    ) : (
                        <div className="p-2.5 space-y-1">
                            {results.map((item, idx) => {
                                const isActive = idx === safeSelectedIndex;
                                return (
                                    <button
                                        key={`${item.type}-${item.id}-${item.itemId || ''}-${item.companyId || ''}-${idx}`}
                                        ref={(el) => { itemRefs.current[idx] = el; }}
                                        onMouseEnter={() => setSelectedIndex(idx)}
                                        onClick={() => handleSelect(item)}
                                        aria-selected={isActive}
                                        className={`w-full flex items-center justify-between p-3.5 rounded-xl group transition-all text-left border ${
                                            isActive
                                                ? 'bg-zinc-100 dark:bg-zinc-900 border-zinc-300 dark:border-zinc-700'
                                                : 'border-transparent hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:border-zinc-200 dark:hover:border-zinc-800'
                                        }`}
                                    >
                                        <div className="flex items-center gap-3.5 min-w-0">
                                            <div className={`p-2.5 rounded-lg transition-colors shrink-0 border ${
                                                isActive
                                                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                                    : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800'
                                            }`}>
                                                {item.icon}
                                            </div>
                                            <div className="min-w-0">
                                                <p className="font-semibold text-zinc-900 dark:text-white text-sm transition-colors truncate">{item.title}</p>
                                                {item.subtitle && <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 mt-0.5 truncate">{item.subtitle}</p>}
                                            </div>
                                        </div>
                                        <ChevronRight size={16} className={`shrink-0 transition-all ${
                                            isActive
                                                ? 'text-zinc-900 dark:text-white opacity-100 translate-x-0'
                                                : 'text-zinc-400 dark:text-zinc-600 opacity-0 -translate-x-2'
                                        }`} />
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
                
                {/* Footer Shortcuts hint */}
                <div className="p-3 bg-zinc-50 dark:bg-[#09090b] border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap justify-center items-center gap-4 sm:gap-6 text-[10px] font-mono text-zinc-500 uppercase tracking-widest shrink-0">
                    <span className="flex items-center gap-1.5"><kbd className="px-2 py-0.5 bg-zinc-200 dark:bg-zinc-900 rounded text-zinc-700 dark:text-zinc-300 border border-zinc-300 dark:border-zinc-800">↑↓</kbd> naviguer</span>
                    <span className="flex items-center gap-1.5"><kbd className="px-2 py-0.5 bg-zinc-200 dark:bg-zinc-900 rounded text-zinc-700 dark:text-zinc-300 border border-zinc-300 dark:border-zinc-800">ENTRÉE</kbd> ouvrir</span>
                    <span className="flex items-center gap-1.5"><kbd className="px-2 py-0.5 bg-zinc-200 dark:bg-zinc-900 rounded text-zinc-700 dark:text-zinc-300 border border-zinc-300 dark:border-zinc-800">ESC</kbd> fermer</span>
                    <span className="hidden sm:flex items-center gap-1.5"><kbd className="px-2 py-0.5 bg-zinc-200 dark:bg-zinc-900 rounded text-zinc-700 dark:text-zinc-300 border border-zinc-300 dark:border-zinc-800">CTRL+K</kbd> rechercher</span>
                </div>
            </div>

            <style jsx>{`
                .custom-scrollbar::-webkit-scrollbar {
                    width: 6px;
                }
                .custom-scrollbar::-webkit-scrollbar-track {
                    background: transparent;
                }
                .custom-scrollbar::-webkit-scrollbar-thumb {
                    background-color: #d4d4d8;
                    border-radius: 9999px;
                }
                :global(.dark) .custom-scrollbar::-webkit-scrollbar-thumb {
                    background-color: #27272a;
                }
            `}</style>
        </div>
    );
}
