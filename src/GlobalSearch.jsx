import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
    Search, FolderKanban, StickyNote, CheckSquare, Settings, LayoutDashboard, Box,
    Wallet, Calendar as CalendarIcon, X, ChevronRight, Activity, CalendarRange,
    Target, Users, Book, MessageSquare, PhoneCall, PenTool
} from 'lucide-react';
import { supabase } from './supabaseClient';
import { buildGlobalSearchResults, dispatchSearchItemNavigation } from './utils/globalSearchEngine';

const ICON_COMPONENTS = {
    dashboard: LayoutDashboard,
    workspace: Box,
    whiteboard: PenTool,
    chat: MessageSquare,
    planning: CalendarRange,
    calendar: CalendarIcon,
    projects: FolderKanban,
    goals: Target,
    habits: Activity,
    budget: Wallet,
    prospection: PhoneCall,
    clients: Users,
    notes: StickyNote,
    journal: Book,
    todo: CheckSquare,
    settings: Settings,
};

export function renderSearchIcon(iconKey, size = 16) {
    const Comp = ICON_COMPONENTS[iconKey] || Search;
    return <Comp size={size} />;
}

export default function GlobalSearch({ data, setView, isOpen, onClose, onToggle, initialQuery = '' }) {
    const [query, setQuery] = useState('');
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [prospectionBoards, setProspectionBoards] = useState([]);
    const [prospectionShares, setProspectionShares] = useState([]);
    const [whiteboards, setWhiteboards] = useState([]);
    const [whiteboardShares, setWhiteboardShares] = useState([]);
    const [liveCollab, setLiveCollab] = useState(null);
    const inputRef = useRef(null);
    const itemRefs = useRef([]);

    const myId = data?.profile?.id;
    const myEmail = (data?.profile?.email || '').trim().toLowerCase();

    useEffect(() => {
        if (isOpen && inputRef.current) {
            setTimeout(() => {
                inputRef.current?.focus();
                if (initialQuery && inputRef.current) {
                    const len = inputRef.current.value.length;
                    inputRef.current.setSelectionRange(len, len);
                }
            }, 60);
            setQuery(initialQuery || '');
            setSelectedIndex(0);
        }
    }, [isOpen, initialQuery]);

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
        liveTables.forEach((tbl) => {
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

    const results = useMemo(
        () => buildGlobalSearchResults({
            query,
            data,
            prospectionBoards,
            prospectionShares,
            whiteboards,
            whiteboardShares,
            liveCollab,
            myId,
            myEmail,
            limit: 12,
        }),
        [query, data, prospectionBoards, prospectionShares, whiteboards, whiteboardShares, liveCollab, myId, myEmail]
    );

    const safeSelectedIndex = results.length === 0
        ? -1
        : Math.min(Math.max(0, selectedIndex), results.length - 1);

    const handleSelect = useCallback((item) => {
        if (!item) return;
        dispatchSearchItemNavigation(item, setView);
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
                setSelectedIndex((prev) => {
                    const base = prev < 0 || prev >= results.length ? -1 : prev;
                    return (base + 1) % results.length;
                });
                return;
            }
            if (e.key === 'ArrowUp') {
                if (results.length === 0) return;
                e.preventDefault();
                setSelectedIndex((prev) => {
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
                                                {renderSearchIcon(item.iconKey, 16)}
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
