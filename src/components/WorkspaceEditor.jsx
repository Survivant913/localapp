import { useState, useEffect, useRef, useMemo } from 'react';
import { supabase } from '../supabaseClient';
import TiptapEditor from '../TiptapEditor';
import { reorderPagesByDirection, sortJournalPages } from '../utils/journalAccess';
import {
    buildFlattenedFolderOptions,
    canMoveWorkspaceFolder,
    getWorkspaceDescendantFolderIds,
    getWorkspaceFolderBreadcrumbs,
    getWorkspaceFolderContents,
    normalizeParentRef,
    parseWorkspaceRecord,
    serializeWorkspaceFolderContent,
    serializeWorkspacePageContent,
    stripHtmlText,
} from '../utils/workspaceTree';
import {
    Plus, Trash2, FileText, Menu, ChevronUp, ChevronDown,
    Search, Copy, Clock, Folder, FolderPlus, FolderInput,
    Edit2, Home, ArrowLeft, ChevronRight, X
} from 'lucide-react';

export default function WorkspaceEditor({ venture, currentUserEmail }) {
    const [records, setRecords] = useState([]);
    const [currentFolderId, setCurrentFolderId] = useState(null);
    const [activePageId, setActivePageId] = useState(null);
    const [pageSort, setPageSort] = useState('custom');
    const [loading, setLoading] = useState(true);
    const [saveState, setSaveState] = useState('idle'); // 'idle' | 'saving' | 'saved' | 'error'
    const [isZenMode, setIsZenMode] = useState(false);
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');

    // Modales dossiers / déplacement / suppression
    const [folderModal, setFolderModal] = useState(null); // { mode: 'create' | 'rename', targetFolder?: object, name: string }
    const [moveTarget, setMoveTarget] = useState(null); // { kind: 'page' | 'folder', item: object }
    const [deleteModal, setDeleteModal] = useState(null); // { kind: 'page' | 'folder', item: object, descFolderCount?: number, descPageCount?: number }

    const savePageTimeoutRef = useRef(null);
    const dirtyPageRef = useRef(null); // { ventureId, id, title, content }

    const flushPendingSave = async (expectedVentureId = null) => {
        if (savePageTimeoutRef.current) {
            clearTimeout(savePageTimeoutRef.current);
            savePageTimeoutRef.current = null;
        }
        const pending = dirtyPageRef.current;
        if (!pending) return;
        if (expectedVentureId && String(pending.ventureId) !== String(expectedVentureId)) return;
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
        setCurrentFolderId(null);
        setActivePageId(null);
        setSearchQuery('');
        setFolderModal(null);
        setMoveTarget(null);
        setDeleteModal(null);
        dirtyPageRef.current = null;

        const fetchPages = async () => {
            const { data, error } = await supabase
                .from('venture_pages')
                .select('*')
                .eq('venture_id', currentVentureId)
                .order('created_at', { ascending: true });

            if (!isMounted) return;
            if (error) console.error('Erreur chargement venture_pages:', error);
            setRecords(data || []);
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
                        setRecords((prev) =>
                            prev.some((p) => String(p.id) === String(payload.new.id)) ? prev : [...prev, payload.new]
                        );
                    } else if (payload.eventType === 'UPDATE') {
                        if (dirtyPageRef.current && String(dirtyPageRef.current.id) === String(payload.new.id)) return;
                        setRecords((prev) =>
                            prev.map((p) => (String(p.id) === String(payload.new.id) ? payload.new : p))
                        );
                    } else if (payload.eventType === 'DELETE') {
                        const oldId = payload.old?.id;
                        setRecords((prev) => prev.filter((p) => String(p.id) !== String(oldId)));
                        setActivePageId((curr) => (String(curr) === String(oldId) ? null : curr));
                        setCurrentFolderId((curr) => (String(curr) === String(oldId) ? null : curr));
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

    const {
        allFolders,
        allPages,
        folders: displayedFolders,
        pages: rawDisplayedPages,
        isSearching,
    } = useMemo(
        () => getWorkspaceFolderContents(records, currentFolderId, searchQuery),
        [records, currentFolderId, searchQuery]
    );

    const displayedPages = useMemo(() => {
        const rawList = rawDisplayedPages.map((p) => ({ ...p.raw, _parsed: p }));
        const sorted = sortJournalPages(rawList, pageSort);
        return sorted.map((r) => r._parsed);
    }, [rawDisplayedPages, pageSort]);

    const breadcrumbs = useMemo(
        () => getWorkspaceFolderBreadcrumbs(currentFolderId, allFolders),
        [currentFolderId, allFolders]
    );

    const currentFolder = useMemo(
        () => (currentFolderId ? allFolders.find((f) => String(f.id) === String(currentFolderId)) || null : null),
        [currentFolderId, allFolders]
    );

    const activePage = useMemo(
        () => (activePageId ? allPages.find((p) => String(p.id) === String(activePageId)) || null : null),
        [activePageId, allPages]
    );

    const activeMetrics = useMemo(() => {
        if (!activePage) return { words: 0, readMin: 0 };
        const text = stripHtmlText(activePage.cleanHtml);
        const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
        const readMin = words > 0 ? Math.max(1, Math.ceil(words / 200)) : 0;
        return { words, readMin };
    }, [activePage]);

    // Garde-fous : si le dossier ou la page active disparaît (synchro / suppression)
    useEffect(() => {
        if (currentFolderId && !allFolders.some((f) => String(f.id) === String(currentFolderId))) {
            setCurrentFolderId(null);
            setActivePageId(null);
        }
    }, [currentFolderId, allFolders]);

    useEffect(() => {
        if (!activePage && isZenMode) {
            setIsZenMode(false);
        }
    }, [activePage, isZenMode]);

    // Raccourcis clavier (Ctrl+S sauvegarde, Échap ferme modales)
    useEffect(() => {
        const onKeyDown = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && activePageId) {
                e.preventDefault();
                flushPendingSave(venture?.id);
            } else if (e.key === 'Escape') {
                setFolderModal(null);
                setMoveTarget(null);
                setDeleteModal(null);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [activePageId, venture?.id]);

    const navigateToFolder = async (folderId) => {
        await flushPendingSave(venture.id);
        setCurrentFolderId(folderId ? normalizeParentRef(folderId) : null);
        setActivePageId(null);
        setSearchQuery('');
    };

    const navigateUp = async () => {
        await flushPendingSave(venture.id);
        setSearchQuery('');
        if (!currentFolder) {
            setCurrentFolderId(null);
            setActivePageId(null);
            return;
        }
        setCurrentFolderId(currentFolder.parentId || null);
        setActivePageId(null);
    };

    const openPageDirectly = async (page) => {
        if (!page) return;
        await flushPendingSave(venture.id);
        setCurrentFolderId(page.folderId || null);
        setActivePageId(page.id);
        setSearchQuery('');
    };

    const selectPage = async (pageId) => {
        if (String(pageId) === String(activePageId)) return;
        await flushPendingSave(venture.id);
        setActivePageId(pageId);
    };

    const createPage = async (targetFolderId = currentFolderId) => {
        await flushPendingSave(venture.id);
        const content = serializeWorkspacePageContent('', targetFolderId);
        const { data, error } = await supabase
            .from('venture_pages')
            .insert([{ venture_id: venture.id, title: 'Nouvelle Page', content }])
            .select();
        if (error) {
            console.error('Erreur création page:', error);
            return;
        }
        if (data && data.length > 0) {
            setRecords((prev) => (prev.some((p) => String(p.id) === String(data[0].id)) ? prev : [...prev, data[0]]));
            setCurrentFolderId(targetFolderId ? normalizeParentRef(targetFolderId) : null);
            setActivePageId(data[0].id);
        }
    };

    const handleSubmitFolderModal = async (e) => {
        e.preventDefault();
        if (!folderModal) return;
        const trimmed = folderModal.name.trim();
        if (!trimmed) return;

        if (folderModal.mode === 'create') {
            await flushPendingSave(venture.id);
            const content = serializeWorkspaceFolderContent(currentFolderId);
            const { data, error } = await supabase
                .from('venture_pages')
                .insert([{ venture_id: venture.id, title: trimmed, content }])
                .select();
            if (error) {
                console.error('Erreur création dossier:', error);
                return;
            }
            if (data && data.length > 0) {
                setRecords((prev) => (prev.some((p) => String(p.id) === String(data[0].id)) ? prev : [...prev, data[0]]));
            }
            setFolderModal(null);
            return;
        }

        if (folderModal.mode === 'rename' && folderModal.targetFolder) {
            const targetId = folderModal.targetFolder.id;
            const { error } = await supabase
                .from('venture_pages')
                .update({ title: trimmed })
                .eq('id', targetId);
            if (error) {
                console.error('Erreur renommage dossier:', error);
                return;
            }
            setRecords((prev) => prev.map((r) => (String(r.id) === String(targetId) ? { ...r, title: trimmed } : r)));
            setFolderModal(null);
        }
    };

    const duplicatePage = async (page, e) => {
        e.stopPropagation();
        await flushPendingSave(venture.id);
        const content = serializeWorkspacePageContent(page.cleanHtml || '', page.folderId ?? null);
        const { data, error } = await supabase
            .from('venture_pages')
            .insert([{
                venture_id: venture.id,
                title: `${page.title || 'Sans titre'} (copie)`,
                content,
            }])
            .select();
        if (error) {
            console.error('Erreur duplication page:', error);
            return;
        }
        if (data && data.length > 0) {
            setRecords((prev) => (prev.some((p) => String(p.id) === String(data[0].id)) ? prev : [...prev, data[0]]));
            setActivePageId(data[0].id);
        }
    };

    const movePage = async (index, direction, e) => {
        e.stopPropagation();
        if (pageSort !== 'custom' || searchQuery.trim()) return;
        const rawList = displayedPages.map((p) => p.raw);
        const { reordered, changedPages } = reorderPagesByDirection(rawList, index, direction);
        if (changedPages.length === 0) return;

        const updatedById = new Map(reordered.map((r) => [String(r.id), r]));
        setRecords((prev) => prev.map((r) => updatedById.get(String(r.id)) || r));

        await Promise.all(
            changedPages.map((p) =>
                supabase.from('venture_pages').update({ created_at: p.created_at }).eq('id', p.id)
            )
        );
    };

    const requestDeletePage = (page, e) => {
        e?.stopPropagation();
        setDeleteModal({ kind: 'page', item: page });
    };

    const requestDeleteFolder = (folder, e) => {
        e?.stopPropagation();
        const descIds = getWorkspaceDescendantFolderIds(folder.id, allFolders);
        const descSet = new Set(descIds.map(String));
        const descPageCount = allPages.filter((p) => p.folderId && descSet.has(String(p.folderId))).length;
        setDeleteModal({
            kind: 'folder',
            item: folder,
            descFolderCount: Math.max(0, descIds.length - 1),
            descPageCount,
        });
    };

    const confirmDelete = async () => {
        if (!deleteModal) return;
        const { kind, item } = deleteModal;

        if (kind === 'page') {
            if (dirtyPageRef.current && String(dirtyPageRef.current.id) === String(item.id)) {
                if (savePageTimeoutRef.current) clearTimeout(savePageTimeoutRef.current);
                dirtyPageRef.current = null;
            }
            const { error } = await supabase.from('venture_pages').delete().eq('id', item.id);
            if (error) {
                alert(`Erreur suppression : ${error.message}`);
                return;
            }
            setRecords((prev) => prev.filter((p) => String(p.id) !== String(item.id)));
            if (String(activePageId) === String(item.id)) setActivePageId(null);
            setDeleteModal(null);
            return;
        }

        if (kind === 'folder') {
            const descFolderIds = getWorkspaceDescendantFolderIds(item.id, allFolders);
            const descSet = new Set(descFolderIds.map(String));
            const childPageIds = allPages
                .filter((p) => p.folderId && descSet.has(String(p.folderId)))
                .map((p) => p.id);

            if (dirtyPageRef.current && childPageIds.some((pid) => String(pid) === String(dirtyPageRef.current.id))) {
                if (savePageTimeoutRef.current) clearTimeout(savePageTimeoutRef.current);
                dirtyPageRef.current = null;
            }

            const allIdsToDelete = [...descFolderIds, ...childPageIds];
            const idDeleteSet = new Set(allIdsToDelete.map(String));
            const { error } = await supabase.from('venture_pages').delete().in('id', allIdsToDelete);
            if (error) {
                alert(`Erreur suppression dossier : ${error.message}`);
                return;
            }

            setRecords((prev) => prev.filter((r) => !idDeleteSet.has(String(r.id))));
            if (currentFolderId && descSet.has(String(currentFolderId))) {
                setCurrentFolderId(item.parentId || null);
            }
            if (activePageId && idDeleteSet.has(String(activePageId))) {
                setActivePageId(null);
            }
            setDeleteModal(null);
        }
    };

    const handleMoveDestination = async (destFolderId) => {
        if (!moveTarget) return;
        const { kind, item } = moveTarget;
        const normalizedDest = destFolderId ? normalizeParentRef(destFolderId) : null;

        await flushPendingSave(venture.id);

        if (kind === 'folder') {
            if (!canMoveWorkspaceFolder(item.id, normalizedDest, allFolders)) return;
            const nextContent = serializeWorkspaceFolderContent(normalizedDest);
            const { error } = await supabase
                .from('venture_pages')
                .update({ content: nextContent })
                .eq('id', item.id);
            if (error) {
                alert(`Erreur déplacement : ${error.message}`);
                return;
            }
            setRecords((prev) => prev.map((r) => (String(r.id) === String(item.id) ? { ...r, content: nextContent } : r)));
            setMoveTarget(null);
            return;
        }

        if (kind === 'page') {
            const latestRow = records.find((r) => String(r.id) === String(item.id));
            const cleanHtml = latestRow ? parseWorkspaceRecord(latestRow).cleanHtml : item.cleanHtml;
            const nextContent = serializeWorkspacePageContent(cleanHtml, normalizedDest);
            const { error } = await supabase
                .from('venture_pages')
                .update({ content: nextContent })
                .eq('id', item.id);
            if (error) {
                alert(`Erreur déplacement : ${error.message}`);
                return;
            }
            setRecords((prev) => prev.map((r) => (String(r.id) === String(item.id) ? { ...r, content: nextContent } : r)));
            if (String(activePageId) === String(item.id)) {
                setCurrentFolderId(normalizedDest);
            }
            setMoveTarget(null);
        }
    };

    const handleEditorUpdate = (title, cleanHtml) => {
        const id = activePage?.id;
        if (!id) return;
        const fullContent = serializeWorkspacePageContent(cleanHtml, activePage.folderId);
        setRecords((prev) => prev.map((p) => (String(p.id) === String(id) ? { ...p, title, content: fullContent } : p)));
        dirtyPageRef.current = { ventureId: venture.id, id, title, content: fullContent };
        setSaveState('saving');

        if (savePageTimeoutRef.current) clearTimeout(savePageTimeoutRef.current);
        savePageTimeoutRef.current = setTimeout(() => {
            flushPendingSave(venture.id);
        }, 900);
    };

    const moveOptions = useMemo(() => {
        if (!moveTarget) return [];
        return buildFlattenedFolderOptions(
            allFolders,
            moveTarget.kind === 'folder' ? moveTarget.item.id : null
        );
    }, [moveTarget, allFolders]);

    if (loading) {
        return <div className="h-full flex items-center justify-center text-zinc-500 font-mono text-xs uppercase tracking-widest">Chargement du carnet...</div>;
    }

    return (
        <div className={`flex h-full w-full bg-white dark:bg-[#111113] ${isZenMode ? 'fixed inset-0 z-[100]' : ''}`}>
            {!isZenMode && !isSidebarCollapsed && (
                <div className="w-72 bg-zinc-50 dark:bg-[#09090b] border-r border-zinc-200 dark:border-zinc-800 flex flex-col shrink-0">
                    <div className="p-3.5 border-b border-zinc-200 dark:border-zinc-800 space-y-2.5">
                        <div className="relative">
                            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Rechercher dossiers et pages..."
                                className="w-full pl-8 pr-7 py-1.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => setSearchQuery('')}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                >
                                    <X size={12} />
                                </button>
                            )}
                        </div>

                        <div className="flex items-center gap-2">
                            {currentFolder && !isSearching ? (
                                <button
                                    type="button"
                                    onClick={navigateUp}
                                    className="p-1.5 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 shrink-0"
                                    title="Dossier parent"
                                >
                                    <ArrowLeft size={13} />
                                </button>
                            ) : (
                                <span className="p-1.5 rounded-lg bg-zinc-200/60 dark:bg-zinc-800/80 text-zinc-600 dark:text-zinc-300 shrink-0">
                                    <Home size={13} />
                                </span>
                            )}
                            <span className="font-bold text-xs text-zinc-900 dark:text-white truncate flex-1">
                                {isSearching
                                    ? `Résultats (${displayedFolders.length + displayedPages.length})`
                                    : (currentFolder?.title || 'Racine')}
                            </span>
                            {currentFolder && !isSearching && (
                                <button
                                    type="button"
                                    onClick={() => setFolderModal({ mode: 'rename', targetFolder: currentFolder, name: currentFolder.title })}
                                    className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                    title="Renommer ce dossier"
                                >
                                    <Edit2 size={12} />
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setIsSidebarCollapsed(true)}
                                className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                title="Masquer le panneau"
                            >
                                <Menu size={15} />
                            </button>
                        </div>

                        {!isSearching && (
                            <div className="flex items-center gap-1 text-[10px] font-mono text-zinc-500 overflow-x-auto whitespace-nowrap scrollbar-none">
                                <button
                                    type="button"
                                    onClick={() => navigateToFolder(null)}
                                    className={`hover:text-zinc-900 dark:hover:text-white ${!currentFolderId ? 'font-bold text-zinc-900 dark:text-white' : ''}`}
                                >
                                    Racine
                                </button>
                                {breadcrumbs.map((f, i) => (
                                    <span key={f.id} className="flex items-center shrink-0">
                                        <ChevronRight size={10} className="mx-1 opacity-50" />
                                        <button
                                            type="button"
                                            onClick={() => navigateToFolder(f.id)}
                                            className={`hover:text-zinc-900 dark:hover:text-white truncate max-w-[110px] ${i === breadcrumbs.length - 1 ? 'font-bold text-zinc-900 dark:text-white' : ''}`}
                                        >
                                            {f.title}
                                        </button>
                                    </span>
                                ))}
                            </div>
                        )}

                        {!isSearching && (
                            <div className="flex gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setFolderModal({ mode: 'create', name: '' })}
                                    className="flex-1 py-1.5 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-lg text-[11px] font-mono font-bold text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 flex items-center justify-center gap-1"
                                >
                                    <FolderPlus size={13} /> {currentFolder ? 'Sous-dossier' : 'Dossier'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => createPage(currentFolderId)}
                                    className="flex-1 py-1.5 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-lg text-[11px] font-mono font-bold hover:opacity-90 flex items-center justify-center gap-1"
                                >
                                    <Plus size={13} /> Document
                                </button>
                            </div>
                        )}
                    </div>

                    <div className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
                        {displayedFolders.map((folder) => (
                            <div
                                key={folder.id}
                                onClick={() => navigateToFolder(folder.id)}
                                className="group flex items-center justify-between px-2.5 py-2 rounded-lg cursor-pointer hover:bg-zinc-200/70 dark:hover:bg-zinc-900 text-zinc-700 dark:text-zinc-200 transition-colors"
                            >
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <Folder size={15} className="text-zinc-500 shrink-0" />
                                    <span className="truncate text-xs font-semibold">{folder.title}</span>
                                </div>
                                <div className="flex items-center gap-0.5 opacity-60 sm:opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setFolderModal({ mode: 'rename', targetFolder: folder, name: folder.title });
                                        }}
                                        className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                        title="Renommer"
                                    >
                                        <Edit2 size={11} />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setMoveTarget({ kind: 'folder', item: folder });
                                        }}
                                        className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                        title="Déplacer ce dossier"
                                    >
                                        <FolderInput size={11} />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={(e) => requestDeleteFolder(folder, e)}
                                        className="p-1 text-zinc-400 hover:text-rose-500"
                                        title="Supprimer"
                                    >
                                        <Trash2 size={11} />
                                    </button>
                                    <ChevronRight size={13} className="text-zinc-400" />
                                </div>
                            </div>
                        ))}

                        {displayedPages.length > 0 && (
                            <div className="flex items-center justify-between gap-2 px-2 pt-2 pb-1 text-[10px] font-mono text-zinc-400 uppercase tracking-wider">
                                <span className="shrink-0">Docs ({displayedPages.length})</span>
                                <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded p-0.5">
                                    {[
                                        { id: 'custom', label: 'Ordre' },
                                        { id: 'updated', label: 'Récents' },
                                        { id: 'alpha', label: 'A–Z' },
                                    ].map((opt) => (
                                        <button
                                            key={opt.id}
                                            type="button"
                                            onClick={() => setPageSort(opt.id)}
                                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold transition-colors ${pageSort === opt.id ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'}`}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {displayedPages.map((page, index) => {
                            const isSelected = activePage && String(activePage.id) === String(page.id);
                            return (
                                <div
                                    key={page.id}
                                    onClick={() => (isSearching ? openPageDirectly(page) : selectPage(page.id))}
                                    className={`group flex items-center justify-between px-2.5 py-2 rounded-xl cursor-pointer text-sm transition-all border ${
                                        isSelected
                                            ? 'bg-white dark:bg-[#141416] border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white font-semibold shadow-sm'
                                            : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-900/70'
                                    }`}
                                >
                                    {pageSort === 'custom' && !isSearching && displayedPages.length > 1 && (
                                        <div className="flex flex-col gap-0.5 opacity-30 group-hover:opacity-100 mr-1.5 shrink-0">
                                            <button
                                                type="button"
                                                onClick={(e) => movePage(index, 'up', e)}
                                                disabled={index === 0}
                                                className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-20 p-0.5 leading-none"
                                            >
                                                <ChevronUp size={11} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={(e) => movePage(index, 'down', e)}
                                                disabled={index === displayedPages.length - 1}
                                                className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-20 p-0.5 leading-none"
                                            >
                                                <ChevronDown size={11} />
                                            </button>
                                        </div>
                                    )}
                                    <FileText size={13} className="shrink-0 mr-2 opacity-60" />
                                    <span className="truncate flex-1 text-xs">{page.title || 'Sans titre'}</span>
                                    <div className="flex items-center gap-0.5 opacity-60 sm:opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                        <button
                                            type="button"
                                            onClick={(e) => duplicatePage(page, e)}
                                            className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                            title="Dupliquer"
                                        >
                                            <Copy size={11} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setMoveTarget({ kind: 'page', item: page });
                                            }}
                                            className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                            title="Déplacer vers un dossier"
                                        >
                                            <FolderInput size={11} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={(e) => requestDeletePage(page, e)}
                                            className="p-1 text-zinc-400 hover:text-rose-500"
                                            title="Supprimer"
                                        >
                                            <Trash2 size={11} />
                                        </button>
                                    </div>
                                </div>
                            );
                        })}

                        {displayedFolders.length === 0 && displayedPages.length === 0 && (
                            <div className="py-10 text-center text-[11px] font-mono text-zinc-400">
                                {isSearching ? 'Aucun résultat' : 'Dossier vide.'}
                            </div>
                        )}
                    </div>
                </div>
            )}

            <div className="flex-1 flex flex-col relative min-w-0 bg-white dark:bg-[#09090b] transition-all duration-300">
                {!isZenMode && isSidebarCollapsed && (
                    <button
                        type="button"
                        onClick={() => setIsSidebarCollapsed(false)}
                        className="absolute top-16 left-4 z-50 p-2 bg-white dark:bg-[#141416] border border-zinc-200 dark:border-zinc-800 shadow-sm rounded-lg text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white transition-colors"
                        title="Afficher l'arborescence"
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
                                initialContent={activePage.cleanHtml}
                                onUpdate={handleEditorUpdate}
                                currentUserEmail={currentUserEmail}
                                isZenMode={isZenMode}
                                onToggleZenMode={() => setIsZenMode(!isZenMode)}
                                onPrint={() => window.print()}
                                header={
                                    <div className="text-[11px] font-mono text-zinc-400 mb-6 pb-3.5 border-b border-zinc-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                                            <button
                                                type="button"
                                                onClick={() => navigateToFolder(null)}
                                                className="hover:text-zinc-900 dark:hover:text-white"
                                            >
                                                Racine
                                            </button>
                                            {breadcrumbs.map((f) => (
                                                <span key={f.id} className="flex items-center gap-1">
                                                    <ChevronRight size={11} className="opacity-50" />
                                                    <button
                                                        type="button"
                                                        onClick={() => navigateToFolder(f.id)}
                                                        className="hover:text-zinc-900 dark:hover:text-white truncate max-w-[140px]"
                                                    >
                                                        {f.title}
                                                    </button>
                                                </span>
                                            ))}
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setMoveTarget({ kind: 'page', item: activePage })}
                                            className="flex items-center gap-1 px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 text-[10px] font-bold uppercase text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                                            title="Déplacer vers un dossier"
                                        >
                                            <FolderInput size={12} /> Déplacer
                                        </button>
                                    </div>
                                }
                            />
                        </div>
                        {!isZenMode && (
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
                        )}
                    </>
                ) : (
                    <div className="flex-1 overflow-y-auto p-6 md:p-8 custom-scrollbar">
                        <div className="max-w-4xl mx-auto space-y-6">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-4">
                                <div>
                                    <div className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                                        <button type="button" onClick={() => navigateToFolder(null)} className="hover:text-zinc-900 dark:hover:text-white">
                                            Carnet
                                        </button>
                                        {breadcrumbs.map((b) => (
                                            <span key={b.id} className="flex items-center gap-1">
                                                <ChevronRight size={10} />
                                                <button type="button" onClick={() => navigateToFolder(b.id)} className="hover:text-zinc-900 dark:hover:text-white">
                                                    {b.title}
                                                </button>
                                            </span>
                                        ))}
                                    </div>
                                    <h2 className="text-xl font-black text-zinc-900 dark:text-white mt-0.5">
                                        {currentFolder?.title || 'Dossiers & Documents'}
                                    </h2>
                                </div>

                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setFolderModal({ mode: 'create', name: '' })}
                                        className="px-3 py-2 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-lg text-xs font-mono font-bold text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 flex items-center gap-1.5"
                                    >
                                        <FolderPlus size={14} /> {currentFolder ? 'Nouveau sous-dossier' : 'Nouveau dossier'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => createPage(currentFolderId)}
                                        className="px-4 py-2 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-lg text-xs font-mono font-bold hover:opacity-90 flex items-center gap-1.5"
                                    >
                                        <Plus size={14} /> Nouveau document
                                    </button>
                                </div>
                            </div>

                            {displayedFolders.length > 0 && (
                                <div className="space-y-2">
                                    <h3 className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                                        {currentFolder ? 'Sous-dossiers' : 'Dossiers'} ({displayedFolders.length})
                                    </h3>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                                        {displayedFolders.map((sf) => (
                                            <div
                                                key={sf.id}
                                                onClick={() => navigateToFolder(sf.id)}
                                                className="flex items-center justify-between px-3.5 py-3 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 rounded-xl cursor-pointer transition-colors"
                                            >
                                                <div className="flex items-center gap-2.5 truncate">
                                                    <Folder size={16} className="text-zinc-500 shrink-0" />
                                                    <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200 truncate">{sf.title}</span>
                                                </div>
                                                <ChevronRight size={14} className="text-zinc-400 shrink-0" />
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="space-y-2">
                                <h3 className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                                    Documents ({displayedPages.length})
                                </h3>
                                {displayedPages.length === 0 ? (
                                    <div className="p-10 text-center bg-white dark:bg-[#111113] border border-dashed border-zinc-300 dark:border-zinc-800 rounded-xl space-y-3">
                                        <FileText size={32} className="mx-auto text-zinc-300 dark:text-zinc-700" />
                                        <p className="text-xs font-mono text-zinc-500">
                                            {currentFolder ? 'Aucun document dans ce dossier.' : 'Aucun document à la racine.'}
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() => createPage(currentFolderId)}
                                            className="px-4 py-2 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-lg text-xs font-mono font-bold inline-flex items-center gap-1.5"
                                        >
                                            <Plus size={14} /> Créer un document
                                        </button>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        {displayedPages.map((page) => {
                                            const plain = stripHtmlText(page.cleanHtml);
                                            const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
                                            return (
                                                <div
                                                    key={page.id}
                                                    onClick={() => selectPage(page.id)}
                                                    className="p-4 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 rounded-xl cursor-pointer transition-colors flex flex-col justify-between gap-3"
                                                >
                                                    <div>
                                                        <div className="font-bold text-sm text-zinc-900 dark:text-white truncate">{page.title || 'Sans titre'}</div>
                                                        <p className="text-xs text-zinc-500 mt-1 line-clamp-2">
                                                            {plain || 'Document vierge'}
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
                                                        <span>{words} mot{words > 1 ? 's' : ''}</span>
                                                        <span>{page.raw?.created_at ? new Date(page.raw.created_at).toLocaleDateString('fr-FR') : ''}</span>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* MODALE CRÉATION / RENOMMAGE DOSSIER */}
            {folderModal && (
                <div
                    className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
                    onClick={() => setFolderModal(null)}
                >
                    <form
                        onSubmit={handleSubmitFolderModal}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 shadow-2xl p-5 space-y-4"
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                                {folderModal.mode === 'create'
                                    ? (currentFolder ? `Nouveau sous-dossier dans « ${currentFolder.title} »` : 'Nouveau dossier')
                                    : 'Renommer le dossier'}
                            </h3>
                            <button type="button" onClick={() => setFolderModal(null)} className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white">
                                <X size={16} />
                            </button>
                        </div>
                        <input
                            autoFocus
                            type="text"
                            value={folderModal.name}
                            onChange={(e) => setFolderModal((prev) => ({ ...prev, name: e.target.value }))}
                            placeholder="Nom du dossier..."
                            className="w-full px-3.5 py-2.5 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-sm text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                        />
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setFolderModal(null)}
                                className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold text-zinc-600 dark:text-zinc-300"
                            >
                                Annuler
                            </button>
                            <button
                                type="submit"
                                className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold"
                            >
                                {folderModal.mode === 'create' ? 'Créer' : 'Enregistrer'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* MODALE DÉPLACEMENT DOCUMENT OU DOSSIER */}
            {moveTarget && (
                <div
                    className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
                    onClick={() => setMoveTarget(null)}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 shadow-2xl p-5 space-y-3"
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-zinc-900 dark:text-white truncate pr-3">
                                Déplacer « {moveTarget.item.title} »
                            </h3>
                            <button type="button" onClick={() => setMoveTarget(null)} className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white">
                                <X size={16} />
                            </button>
                        </div>
                        <div className="max-h-72 overflow-y-auto custom-scrollbar space-y-1">
                            <button
                                type="button"
                                onClick={() => handleMoveDestination(null)}
                                className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
                            >
                                <Home size={14} className="text-zinc-400" /> Racine du Carnet
                            </button>
                            {moveOptions.map((opt) => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => handleMoveDestination(opt.id)}
                                    style={{ paddingLeft: `${12 + opt.depth * 16}px` }}
                                    className="w-full text-left pr-3 py-2 rounded-xl text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
                                >
                                    <Folder size={13} className="text-zinc-400 shrink-0" />
                                    <span className="truncate">{opt.title}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* MODALE CONFIRMATION SUPPRESSION */}
            {deleteModal && (
                <div
                    className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
                    onClick={() => setDeleteModal(null)}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 shadow-2xl p-5 space-y-4"
                    >
                        <div className="space-y-1.5">
                            <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                                {deleteModal.kind === 'folder' ? 'Supprimer ce dossier ?' : 'Supprimer ce document ?'}
                            </h3>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                                {deleteModal.kind === 'folder'
                                    ? `Le dossier « ${deleteModal.item.title} »${deleteModal.descFolderCount || deleteModal.descPageCount ? ` ainsi que ${deleteModal.descFolderCount || 0} sous-dossier(s) et ${deleteModal.descPageCount || 0} document(s)` : ''} seront supprimés définitivement.`
                                    : `Le document « ${deleteModal.item.title} » sera supprimé définitivement.`}
                            </p>
                        </div>
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setDeleteModal(null)}
                                className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold text-zinc-600 dark:text-zinc-300"
                            >
                                Annuler
                            </button>
                            <button
                                type="button"
                                onClick={confirmDelete}
                                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-mono font-bold"
                            >
                                Supprimer
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
