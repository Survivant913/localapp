import { useState, useEffect, useRef, useMemo } from 'react';
import { supabase } from '../supabaseClient';
import TiptapEditor from '../TiptapEditor';
import {
    Plus, Trash2, FileText, Menu, ChevronUp, ChevronDown,
    Search, Copy, Sparkles, Clock
} from 'lucide-react';

const PAGE_TEMPLATES = [
    {
        id: 'blank',
        label: 'Page vierge',
        title: 'Nouvelle Page',
        content: '',
    },
    {
        id: 'meeting',
        label: 'Compte-rendu réunion',
        title: 'Réunion — ' + new Date().toLocaleDateString('fr-FR'),
        content: '<h2>Ordre du jour</h2><ul><li><p>Point 1</p></li><li><p>Point 2</p></li></ul><h2>Décisions prises</h2><ul><li><p>...</p></li></ul><h2>Actions à suivre</h2><ul><li><p><strong>Responsable :</strong> Action — Échéance</p></li></ul>',
    },
    {
        id: 'spec',
        label: 'Spécification / Brief',
        title: 'Spec Produit',
        content: '<h2>Objectif & Problème</h2><p>Quel besoin adresse cette fonctionnalité ?</p><h2>Périmètre</h2><ul><li><p>Inclus :</p></li><li><p>Hors périmètre :</p></li></ul><h2>Critères de validation</h2><ul><li><p>Critère 1</p></li></ul>',
    },
    {
        id: 'launch',
        label: 'Checklist lancement',
        title: 'Plan de Lancement',
        content: '<h2>Préparation</h2><ul><li><p>Offre & pricing validés</p></li><li><p>Page de vente prête</p></li></ul><h2>Acquisition & Communication</h2><ul><li><p>Messages clés & cibles</p></li><li><p>Canaux prioritaires</p></li></ul><h2>Suivi post-lancement</h2><ul><li><p>Premiers retours utilisateurs</p></li></ul>',
    },
];

const stripHtml = (html) => {
    if (!html || typeof html !== 'string') return '';
    return html
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
};

export default function WorkspaceEditor({ venture, currentUserEmail }) {
    const [pages, setPages] = useState([]);
    const [activePageId, setActivePageId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saveState, setSaveState] = useState('idle'); // 'idle' | 'saving' | 'saved' | 'error'
    const [isZenMode, setIsZenMode] = useState(false);
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [showTemplates, setShowTemplates] = useState(false);

    const savePageTimeoutRef = useRef(null);
    const dirtyPageRef = useRef(null); // { ventureId, id, title, content }

    const flushPendingSave = async (expectedVentureId = null) => {
        if (savePageTimeoutRef.current) {
            clearTimeout(savePageTimeoutRef.current);
            savePageTimeoutRef.current = null;
        }
        const pending = dirtyPageRef.current;
        if (!pending) return;
        if (expectedVentureId && pending.ventureId !== expectedVentureId) return;
        dirtyPageRef.current = null;

        const { error } = await supabase
            .from('venture_pages')
            .update({ title: pending.title, content: pending.content })
            .eq('id', pending.id);

        if (error) {
            console.error('Erreur sauvegarde venture_pages:', error);
            setSaveState('error');
        } else {
            setSaveState('saved');
        }
    };

    useEffect(() => {
        if (!venture?.id) return;
        const currentVentureId = venture.id;
        let isMounted = true;
        setLoading(true);
        setSaveState('idle');
        setActivePageId(null);

        const fetchPages = async () => {
            const { data, error } = await supabase
                .from('venture_pages')
                .select('*')
                .eq('venture_id', currentVentureId)
                .order('created_at', { ascending: true });

            if (!isMounted) return;
            if (error) console.error('Erreur chargement venture_pages:', error);
            const list = data || [];
            setPages(list);
            setActivePageId(list[0]?.id || null);
            setLoading(false);
        };
        fetchPages();

        const channel = supabase
            .channel(`venture_pages_${currentVentureId}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'venture_pages', filter: `venture_id=eq.${currentVentureId}` },
                (payload) => {
                    if (payload.eventType === 'INSERT') {
                        setPages(prev => (prev.some(p => p.id === payload.new.id) ? prev : [...prev, payload.new]));
                    } else if (payload.eventType === 'UPDATE') {
                        if (dirtyPageRef.current?.id === payload.new.id) return;
                        setPages(prev => prev.map(p => (p.id === payload.new.id ? payload.new : p)));
                    } else if (payload.eventType === 'DELETE') {
                        setPages(prev => prev.filter(p => p.id !== payload.old.id));
                        setActivePageId(current => (current === payload.old.id ? null : current));
                    }
                }
            )
            .subscribe();

        return () => {
            isMounted = false;
            flushPendingSave(currentVentureId);
            supabase.removeChannel(channel);
        };
    }, [venture?.id]);

    const createPage = async (tpl = PAGE_TEMPLATES[0]) => {
        await flushPendingSave(venture.id);
        setShowTemplates(false);
        const { data, error } = await supabase
            .from('venture_pages')
            .insert([{ venture_id: venture.id, title: tpl.title, content: tpl.content }])
            .select();
        if (error) {
            console.error('Erreur création page:', error);
            return;
        }
        if (data && data.length > 0) {
            setPages(prev => (prev.some(p => p.id === data[0].id) ? prev : [...prev, data[0]]));
            setActivePageId(data[0].id);
        }
    };

    const duplicatePage = async (page, e) => {
        e.stopPropagation();
        await flushPendingSave(venture.id);
        const { data, error } = await supabase
            .from('venture_pages')
            .insert([{
                venture_id: venture.id,
                title: `${page.title || 'Sans titre'} (copie)`,
                content: page.content || '',
            }])
            .select();
        if (error) {
            console.error('Erreur duplication page:', error);
            return;
        }
        if (data && data.length > 0) {
            setPages(prev => (prev.some(p => p.id === data[0].id) ? prev : [...prev, data[0]]));
            setActivePageId(data[0].id);
        }
    };

    const selectPage = async (pageId) => {
        if (pageId === activePageId) return;
        await flushPendingSave(venture.id);
        setActivePageId(pageId);
    };

    const movePage = async (index, direction, e) => {
        e.stopPropagation();
        const newPages = [...pages];
        let current, swap;
        if (direction === 'up' && index > 0) {
            current = { ...newPages[index] };
            swap = { ...newPages[index - 1] };
        } else if (direction === 'down' && index < newPages.length - 1) {
            current = { ...newPages[index] };
            swap = { ...newPages[index + 1] };
        } else return;

        const temp = current.created_at;
        current.created_at = swap.created_at;
        swap.created_at = temp;

        newPages[index] = current;
        if (direction === 'up') newPages[index - 1] = swap;
        else newPages[index + 1] = swap;
        newPages.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
        setPages(newPages);

        await Promise.all([
            supabase.from('venture_pages').update({ created_at: current.created_at }).eq('id', current.id),
            supabase.from('venture_pages').update({ created_at: swap.created_at }).eq('id', swap.id),
        ]);
    };

    const deletePage = async (id, e) => {
        e.stopPropagation();
        if (!window.confirm('Supprimer cette page définitivement ?')) return;
        if (dirtyPageRef.current?.id === id) {
            if (savePageTimeoutRef.current) clearTimeout(savePageTimeoutRef.current);
            dirtyPageRef.current = null;
        }
        await supabase.from('venture_pages').delete().eq('id', id);
        const newPages = pages.filter(p => p.id !== id);
        setPages(newPages);
        if (activePageId === id) setActivePageId(newPages[0]?.id || null);
    };

    const handleEditorUpdate = (title, content) => {
        const id = activePageId;
        if (!id) return;
        setPages(prev => prev.map(p => (p.id === id ? { ...p, title, content } : p)));
        dirtyPageRef.current = { ventureId: venture.id, id, title, content };
        setSaveState('saving');

        if (savePageTimeoutRef.current) clearTimeout(savePageTimeoutRef.current);
        savePageTimeoutRef.current = setTimeout(() => {
            flushPendingSave(venture.id);
        }, 900);
    };

    const filteredPages = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return pages;
        return pages.filter(p => {
            const hay = `${p.title || ''} ${stripHtml(p.content)}`.toLowerCase();
            return hay.includes(q);
        });
    }, [pages, searchQuery]);

    const activePage = pages.find(p => p.id === activePageId);

    const activeMetrics = useMemo(() => {
        if (!activePage) return { words: 0, readMin: 0 };
        const text = stripHtml(activePage.content);
        const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
        const readMin = words > 0 ? Math.max(1, Math.ceil(words / 200)) : 0;
        return { words, readMin };
    }, [activePage]);

    if (loading) {
        return <div className="h-full flex items-center justify-center text-zinc-500 font-mono text-xs uppercase tracking-widest">Chargement du carnet...</div>;
    }

    return (
        <div className={`flex h-full w-full bg-white dark:bg-[#111113] ${isZenMode ? 'fixed inset-0 z-[100]' : ''}`}>
            {!isZenMode && !isSidebarCollapsed && (
                <div className="w-72 bg-zinc-50 dark:bg-[#09090b] border-r border-zinc-200 dark:border-zinc-800 flex flex-col shrink-0">
                    <div className="p-3.5 border-b border-zinc-200 dark:border-zinc-800 space-y-2.5">
                        <div className="flex justify-between items-center">
                            <span className="text-[11px] font-mono font-bold text-zinc-500 uppercase tracking-wider">
                                Pages ({pages.length})
                            </span>
                            <div className="flex items-center gap-1">
                                <button
                                    onClick={() => setShowTemplates(v => !v)}
                                    className={`p-1.5 rounded-lg transition-colors ${showTemplates ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'hover:bg-white dark:hover:bg-zinc-900 text-zinc-600 dark:text-zinc-400'}`}
                                    title="Modèles de page"
                                >
                                    <Sparkles size={15} />
                                </button>
                                <button
                                    onClick={() => createPage(PAGE_TEMPLATES[0])}
                                    className="p-1.5 hover:bg-white dark:hover:bg-zinc-900 rounded-lg text-zinc-600 dark:text-zinc-400 transition-colors"
                                    title="Nouvelle page"
                                >
                                    <Plus size={16} />
                                </button>
                                <button
                                    onClick={() => setIsSidebarCollapsed(true)}
                                    className="p-1.5 hover:bg-white dark:hover:bg-zinc-900 rounded-lg text-zinc-600 dark:text-zinc-400 transition-colors"
                                    title="Masquer le panneau"
                                >
                                    <Menu size={16} />
                                </button>
                            </div>
                        </div>

                        {showTemplates && (
                            <div className="p-2 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 space-y-1">
                                <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 px-1.5 pb-1">Créer depuis un modèle</p>
                                {PAGE_TEMPLATES.map(tpl => (
                                    <button
                                        key={tpl.id}
                                        onClick={() => createPage(tpl)}
                                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors flex items-center gap-2"
                                    >
                                        <FileText size={12} className="text-zinc-400 shrink-0" />
                                        <span className="truncate">{tpl.label}</span>
                                    </button>
                                ))}
                            </div>
                        )}

                        <div className="relative">
                            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                                placeholder="Rechercher une page..."
                                className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                            />
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
                        {filteredPages.length === 0 ? (
                            <div className="py-10 text-center text-[11px] font-mono text-zinc-400">
                                {pages.length === 0 ? 'Aucune page. Créez-en une !' : 'Aucun résultat'}
                            </div>
                        ) : (
                            filteredPages.map((page, index) => {
                                const isSelected = activePageId === page.id;
                                return (
                                    <div
                                        key={page.id}
                                        onClick={() => selectPage(page.id)}
                                        className={`group flex items-center justify-between px-2.5 py-2.5 rounded-xl cursor-pointer text-sm transition-all border ${
                                            isSelected
                                                ? 'bg-white dark:bg-[#141416] border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white font-semibold shadow-sm'
                                                : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-900/70'
                                        }`}
                                    >
                                        {!searchQuery.trim() && (
                                            <div className="flex flex-col gap-0.5 opacity-30 group-hover:opacity-100 mr-1.5">
                                                <button
                                                    onClick={(e) => movePage(index, 'up', e)}
                                                    disabled={index === 0}
                                                    className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-20 p-0.5"
                                                >
                                                    <ChevronUp size={11} />
                                                </button>
                                                <button
                                                    onClick={(e) => movePage(index, 'down', e)}
                                                    disabled={index === filteredPages.length - 1}
                                                    className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-20 p-0.5"
                                                >
                                                    <ChevronDown size={11} />
                                                </button>
                                            </div>
                                        )}
                                        <span className="truncate flex-1 text-xs">{page.title || 'Sans titre'}</span>
                                        <div className="flex items-center gap-0.5 opacity-60 sm:opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                            <button onClick={(e) => duplicatePage(page, e)} className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white" title="Dupliquer">
                                                <Copy size={12} />
                                            </button>
                                            <button onClick={(e) => deletePage(page.id, e)} className="p-1 text-zinc-400 hover:text-rose-500" title="Supprimer">
                                                <Trash2 size={12} />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            )}

            <div className="flex-1 flex flex-col relative min-w-0 bg-white dark:bg-[#09090b] transition-all duration-300">
                {!isZenMode && isSidebarCollapsed && (
                    <button
                        onClick={() => setIsSidebarCollapsed(false)}
                        className="absolute top-16 left-4 z-50 p-2 bg-white dark:bg-[#141416] border border-zinc-200 dark:border-zinc-800 shadow-sm rounded-lg text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white transition-colors"
                        title="Afficher les pages"
                    >
                        <Menu size={18} />
                    </button>
                )}

                {activePage ? (
                    <>
                        <div className="flex-1 min-h-0 flex flex-col">
                            <TiptapEditor
                                key={activePage.id}
                                pageId={activePage.id}
                                initialTitle={activePage.title}
                                initialContent={activePage.content}
                                onUpdate={handleEditorUpdate}
                                currentUserEmail={currentUserEmail}
                                isZenMode={isZenMode}
                                onToggleZenMode={() => setIsZenMode(!isZenMode)}
                                onPrint={() => window.print()}
                            />
                        </div>
                        <div className="px-5 py-2 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#111113] flex items-center justify-between text-[10px] font-mono text-zinc-500 shrink-0">
                            <div className="flex items-center gap-4">
                                <span>{activeMetrics.words} mot{activeMetrics.words > 1 ? 's' : ''}</span>
                                {activeMetrics.readMin > 0 && (
                                    <span className="flex items-center gap-1"><Clock size={11} /> ~{activeMetrics.readMin} min de lecture</span>
                                )}
                            </div>
                            <span className={saveState === 'error' ? 'text-rose-500' : saveState === 'saving' ? 'text-zinc-400' : 'text-emerald-500'}>
                                {saveState === 'saving' ? 'Enregistrement...' : saveState === 'error' ? 'Erreur sauvegarde' : saveState === 'saved' ? 'Enregistré' : 'Prêt'}
                            </span>
                        </div>
                    </>
                ) : (
                    <div className="flex-1 flex flex-col items-center justify-center text-zinc-400 p-6 text-center">
                        <FileText size={48} className="mb-4 opacity-40" />
                        <p className="text-sm font-medium mb-4">Sélectionnez ou créez une page pour commencer</p>
                        <div className="flex flex-wrap justify-center gap-2">
                            {PAGE_TEMPLATES.map(tpl => (
                                <button
                                    key={tpl.id}
                                    onClick={() => createPage(tpl)}
                                    className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors"
                                >
                                    + {tpl.label}
                                </button>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
