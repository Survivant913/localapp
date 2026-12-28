import { useState, useEffect, useRef, useMemo } from 'react';
import {
    Book, Folder, FileText, ChevronRight, ChevronUp, ChevronDown, Plus,
    Search, Trash2, Edit2, ArrowLeft, Star, Loader2,
    Calendar, PanelLeft, X, Home, Users, Copy, Download,
    FolderPlus, FolderInput, Clock, Check, AlertCircle, Save, Printer
} from 'lucide-react';
import { supabase } from './supabaseClient';
import { insertNotifications } from './utils/notificationRouting';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import TiptapEditor from './TiptapEditor';
import { ErrorBoundary } from './ErrorBoundary';
import {
    getDescendantFolderIds,
    getDescendantFolderLevelsBottomUp,
    getRootFolder,
    hasJournalAccess,
    reorderPagesByDirection,
    sortJournalPages,
} from './utils/journalAccess';

const stripHtml = (html) => {
    if (!html || typeof html !== 'string') return '';
    return html
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/\s+/g, ' ')
        .trim();
};

const escapeHtml = (str) => {
    if (!str || typeof str !== 'string') return '';
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
};

const htmlToMarkdown = (html, title) => {
    const cleanTitle = (title || 'Sans titre').trim();
    if (!html || typeof html !== 'string') return `# ${cleanTitle}\n`;

    let md = html
        .replace(/<pre[^>]*><code[^>]*>([\s\S]*?)<\/code><\/pre>/gi, '\n```\n$1\n```\n')
        .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '\n# $1\n')
        .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '\n## $1\n')
        .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '\n### $1\n')
        .replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, '\n> $1\n')
        .replace(/<hr\s*\/?>/gi, '\n---\n')
        .replace(/<li[^>]*data-type="taskItem"[^>]*data-checked="true"[^>]*>([\s\S]*?)<\/li>/gi, '- [x] $1\n')
        .replace(/<li[^>]*data-type="taskItem"[^>]*>([\s\S]*?)<\/li>/gi, '- [ ] $1\n')
        .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n')
        .replace(/<div[^>]*data-callout[^>]*>([\s\S]*?)<\/div>/gi, '\n> $1\n')
        .replace(/<\/?(ul|ol)[^>]*>/gi, '\n')
        .replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, '**$1**')
        .replace(/<b[^>]*>([\s\S]*?)<\/b>/gi, '**$1**')
        .replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, '*$1*')
        .replace(/<i[^>]*>([\s\S]*?)<\/i>/gi, '*$1*')
        .replace(/<s[^>]*>([\s\S]*?)<\/s>/gi, '~~$1~~')
        .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')
        .replace(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
        .replace(/<img\b[^>]*>/gi, (tag) => {
            const srcM = tag.match(/\bsrc=["']([^"']*)["']/i);
            const altM = tag.match(/\balt=["']([^"']*)["']/i);
            const src = srcM ? srcM[1] : '';
            const alt = altM ? altM[1] : '';
            return src ? `\n![${alt}](${src})\n` : '';
        })
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/p>/gi, '\n\n')
        .replace(/<p[^>]*>/gi, '')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

    return `# ${cleanTitle}\n\n${md}\n`;
};

const formatDateShort = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

const formatDateTime = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export default function JournalManager({ data, updateData, currentUserEmail, resyncJournal, onJournalSync, onJournalPatch }) {
    const ownerId = data?.profile?.id;
    const cleanEmail = (currentUserEmail || '').trim().toLowerCase();

    // Données
    const [allFolders, setAllFolders] = useState(() => data?.journal_folders || []);
    const [allPages, setAllPages] = useState(() => data?.journal_pages || []);

    // Navigation
    const [activeNotebookId, setActiveNotebookId] = useState(null);
    const [currentFolderId, setCurrentFolderId] = useState(null);
    const [activePageId, setActivePageId] = useState(null);

    // Filtres & UI Hub
    const [hubFilter, setHubFilter] = useState('all'); // 'all' | 'mine' | 'shared' | 'favorites' | 'recent'
    const [hubSearch, setHubSearch] = useState('');
    const [sidebarSearch, setSidebarSearch] = useState('');
    const [pageSort, setPageSort] = useState('custom'); // 'custom' | 'updated' | 'alpha'
    const [isSidebarOpen, setIsSidebarOpen] = useState(true);
    const [isZenMode, setIsZenMode] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [saveState, setSaveState] = useState('idle'); // 'idle' | 'saving' | 'saved' | 'error'
    const [copiedPageId, setCopiedPageId] = useState(null);
    const [accessNotice, setAccessNotice] = useState(null);

    // Modales propres (remplace prompt())
    const [folderModal, setFolderModal] = useState(null); // { mode: 'create-root' | 'create-sub' | 'rename', folder?: obj, initialName: string }
    const [folderModalName, setFolderModalName] = useState('');
    const [submittingFolder, setSubmittingFolder] = useState(false);

    const [moveModalPage, setMoveModalPage] = useState(null);

    // Partage
    const [shareModalFolder, setShareModalFolder] = useState(null);
    const [folderShares, setFolderShares] = useState([]);
    const [shareEmailInput, setShareEmailInput] = useState('');
    const [isSharing, setIsSharing] = useState(false);

    // Refs synchro & flush sauvegarde
    const saveTimeoutRef = useRef(null);
    const dirtyPageRef = useRef(null); // { id, folderId, title, content }
    const recentLocalIdsRef = useRef(new Map()); // string(id) -> timestamp
    const recentDeletedFolderIdsRef = useRef(new Map()); // string(id) -> timestamp
    const recentDeletedPageIdsRef = useRef(new Map()); // string(id) -> timestamp
    const copyTimerRef = useRef(null);
    const suppressNoticeRef = useRef(false);
    const lastVisibilitySyncRef = useRef(0);

    const markRecentLocalId = (id) => {
        recentLocalIdsRef.current.set(String(id), Date.now());
    };

    const markRecentDeleted = (folderIds = [], pageIds = []) => {
        const now = Date.now();
        folderIds.forEach(fid => {
            recentDeletedFolderIdsRef.current.set(String(fid), now);
            recentLocalIdsRef.current.delete(String(fid));
        });
        pageIds.forEach(pid => {
            recentDeletedPageIdsRef.current.set(String(pid), now);
            recentLocalIdsRef.current.delete(String(pid));
        });
    };

    const patchGlobalJournal = (updater) => {
        if (onJournalPatch) {
            onJournalPatch(updater);
        } else if (updateData) {
            updateData(prev => updater(prev));
        }
    };

    const isPageFavorite = (pageId) => {
        return (data?.journal_favorites || []).some(f => String(f.page_id) === String(pageId));
    };

    const hasAccessToItem = (item, foldersList = allFolders) => {
        return hasJournalAccess(item, foldersList, data?.journal_shares || [], ownerId, cleanEmail);
    };

    const flushPendingSave = async () => {
        if (saveTimeoutRef.current) {
            clearTimeout(saveTimeoutRef.current);
            saveTimeoutRef.current = null;
        }
        const pending = dirtyPageRef.current;
        if (!pending) return;
        dirtyPageRef.current = null;

        setSaveState('saving');
        const now = new Date().toISOString();
        let query = supabase
            .from('journal_pages')
            .update({ title: pending.title, content: pending.content, updated_at: now })
            .eq('id', pending.id);

        if (pending.folderId !== null && pending.folderId !== undefined) {
            query = query.eq('folder_id', pending.folderId);
        } else {
            query = query.is('folder_id', null);
        }

        const { data: updatedRows, error } = await query.select('id, folder_id');

        if (error) {
            console.error('Erreur sauvegarde page Carnet:', error);
            setSaveState('error');
            return;
        }

        if (!updatedRows || updatedRows.length === 0) {
            // La page a été déplacée dans un autre dossier ou supprimée pendant la saisie
            setSaveState('idle');
            await resyncJournal?.();
            return;
        }

        setAllPages(prev => prev.map(p => (p.id === pending.id ? { ...p, updated_at: now } : p)));
        setSaveState('saved');
    };

    // Chargement initial + resync au retour focus/onglet + cleanup
    useEffect(() => {
        let isMounted = true;
        const fetchData = async () => {
            setIsLoading(true);
            try {
                const [foldersRes, pagesRes] = await Promise.all([
                    supabase.from('journal_folders').select('*').order('created_at'),
                    supabase.from('journal_pages').select('*').order('updated_at', { ascending: false }),
                ]);
                if (!isMounted) return;
                if (foldersRes.data) setAllFolders(foldersRes.data);
                if (pagesRes.data) setAllPages(pagesRes.data);
            } catch (error) {
                console.error('Erreur chargement Carnet:', error);
            } finally {
                if (isMounted) setIsLoading(false);
            }
        };
        fetchData();

        const handleVisibility = () => {
            if (document.visibilityState === 'visible' && Date.now() - lastVisibilitySyncRef.current > 2000) {
                lastVisibilitySyncRef.current = Date.now();
                resyncJournal?.();
            }
        };
        document.addEventListener('visibilitychange', handleVisibility);
        window.addEventListener('focus', handleVisibility);

        return () => {
            isMounted = false;
            document.removeEventListener('visibilitychange', handleVisibility);
            window.removeEventListener('focus', handleVisibility);
            flushPendingSave();
            if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        };
    }, []);

    // Raccourci clavier Ctrl+S et Échap
    useEffect(() => {
        const onKeyDown = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                if (activePageId) {
                    e.preventDefault();
                    flushPendingSave();
                }
            } else if (e.key === 'Escape') {
                setFolderModal(null);
                setMoveModalPage(null);
                setShareModalFolder(null);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [activePageId]);

    // DeepLink depuis GlobalSearch ou NotificationCenter
    useEffect(() => {
        if (allFolders.length === 0) return;

        const applyDeepLink = (raw = null) => {
            try {
                const dl = raw || JSON.parse(localStorage.getItem('pendingDeepLink') || 'null');
                if (!dl || (dl.type !== 'journal_folder' && dl.type !== 'journal_page')) return;
                if (dl.timestamp && Date.now() - dl.timestamp >= 15000) {
                    localStorage.removeItem('pendingDeepLink');
                    return;
                }
                let targetFolderId = null;
                let targetPageId = null;

                if (dl.type === 'journal_folder') {
                    targetFolderId = dl.itemId;
                } else if (dl.type === 'journal_page' && allPages.length > 0) {
                    const page = allPages.find(p => String(p.id) === String(dl.itemId));
                    if (page) {
                        targetFolderId = page.folder_id;
                        targetPageId = page.id;
                    }
                }

                if (targetFolderId) {
                    let currFolder = allFolders.find(f => String(f.id) === String(targetFolderId));
                    let safety = 0;
                    while (currFolder && currFolder.parent_id && safety < 20) {
                        currFolder = allFolders.find(f => String(f.id) === String(currFolder.parent_id));
                        safety++;
                    }
                    if (currFolder && hasAccessToItem(currFolder)) {
                        setActiveNotebookId(currFolder.id);
                        setCurrentFolderId(currFolder.id === targetFolderId ? currFolder.id : targetFolderId);
                        setActivePageId(targetPageId);
                        localStorage.removeItem('pendingDeepLink');
                    }
                }
            } catch (e) {
                console.error('Erreur lecture deep link:', e);
            }
        };

        applyDeepLink();
        const onDeepLinkEvt = (e) => applyDeepLink(e?.detail || null);
        window.addEventListener('alife:deeplink', onDeepLinkEvt);
        return () => window.removeEventListener('alife:deeplink', onDeepLinkEvt);
    }, [allFolders, allPages]);

    // BroadcastChannel sync
    useEffect(() => {
        const channel = new BroadcastChannel('app-sync');
        channel.onmessage = (e) => {
            if (e.data.type === 'journal_page_deleted') {
                const delPageStr = String(e.data.id);
                setAllPages(prev => prev.filter(p => String(p.id) !== delPageStr));
                setActivePageId(prev => (String(prev) === delPageStr ? null : prev));
            } else if (e.data.type === 'journal_folder_deleted') {
                setAllFolders(prev => {
                    const delIds = e.data.descendantIds && e.data.descendantIds.length > 0
                        ? e.data.descendantIds
                        : getDescendantFolderIds(e.data.id, prev);
                    const delSet = new Set(delIds.map(String));
                    setAllPages(currPages => currPages.filter(p => !delSet.has(String(p.folder_id))));
                    setCurrentFolderId(curr => (curr && delSet.has(String(curr)) ? null : curr));
                    setActiveNotebookId(curr => (curr && delSet.has(String(curr)) ? null : curr));
                    return prev.filter(f => !delSet.has(String(f.id)));
                });
            }
        };
        return () => channel.close();
    }, []);

    // Réconciliation temps réel atomique (dossiers + pages) avec App.jsx sans écraser les frappes en cours
    // ni réintroduire un dossier/document venant juste d'être supprimé
    useEffect(() => {
        if (!data?.journal_folders && !data?.journal_pages) return;
        const now = Date.now();
        for (const [k, ts] of recentDeletedFolderIdsRef.current.entries()) {
            if (now - ts >= 8000) recentDeletedFolderIdsRef.current.delete(k);
        }
        for (const [k, ts] of recentDeletedPageIdsRef.current.entries()) {
            if (now - ts >= 8000) recentDeletedPageIdsRef.current.delete(k);
        }

        if (data?.journal_folders) {
            const safeFolders = data.journal_folders.filter(
                f => !recentDeletedFolderIdsRef.current.has(String(f.id))
            );
            setAllFolders(prev => {
                const incomingMap = new Map(safeFolders.map(f => [String(f.id), f]));
                incomingMap.forEach((_, k) => recentLocalIdsRef.current.delete(k));
                const keptLocal = prev.filter(f => {
                    if (recentDeletedFolderIdsRef.current.has(String(f.id))) return false;
                    if (incomingMap.has(String(f.id))) return false;
                    const ts = recentLocalIdsRef.current.get(String(f.id));
                    return ts && now - ts < 5000;
                });
                return [...safeFolders, ...keptLocal];
            });
        }

        if (data?.journal_pages) {
            const safePages = data.journal_pages.filter(
                p =>
                    !recentDeletedPageIdsRef.current.has(String(p.id)) &&
                    !recentDeletedFolderIdsRef.current.has(String(p.folder_id))
            );
            setAllPages(prev => {
                const incomingMap = new Map(safePages.map(p => [String(p.id), p]));
                incomingMap.forEach((_, k) => recentLocalIdsRef.current.delete(k));
                const mergedIncoming = safePages.map(dp => {
                    if (dirtyPageRef.current && String(dirtyPageRef.current.id) === String(dp.id)) {
                        // On garde le folder_id du serveur (pour détecter un déplacement), tout en préservant titre/contenu tapés
                        return { ...dp, title: dirtyPageRef.current.title, content: dirtyPageRef.current.content };
                    }
                    return dp;
                });
                const keptLocal = prev.filter(p => {
                    if (recentDeletedPageIdsRef.current.has(String(p.id))) return false;
                    if (recentDeletedFolderIdsRef.current.has(String(p.folder_id))) return false;
                    if (incomingMap.has(String(p.id))) return false;
                    const ts = recentLocalIdsRef.current.get(String(p.id));
                    return ts && now - ts < 5000;
                });
                return [...mergedIncoming, ...keptLocal];
            });
        }
    }, [data?.journal_folders, data?.journal_pages]);

    // Breadcrumbs calculés proprement
    const breadcrumbs = useMemo(() => {
        if (!currentFolderId) return [];
        const path = [];
        let curr = allFolders.find(f => f.id === currentFolderId);
        let safety = 0;
        while (curr && safety < 20) {
            path.unshift(curr);
            if (!curr.parent_id) break;
            curr = allFolders.find(f => f.id === curr.parent_id);
            safety++;
        }
        return path;
    }, [currentFolderId, allFolders]);

    const openPageDirectly = async (page) => {
        if (!page) return;
        await flushPendingSave();
        const root = getRootFolder(page.folder_id, allFolders);
        if (root) setActiveNotebookId(root.id);
        setCurrentFolderId(page.folder_id);
        setActivePageId(page.id);
        setSidebarSearch('');
        setAccessNotice(null);
    };

    const navigateToFolder = async (folderId) => {
        await flushPendingSave();
        const root = getRootFolder(folderId, allFolders);
        if (root) setActiveNotebookId(root.id);
        setCurrentFolderId(folderId);
        setActivePageId(null);
        setSidebarSearch('');
        setAccessNotice(null);
    };

    const selectPage = async (pageId) => {
        if (pageId === activePageId) return;
        await flushPendingSave();
        setActivePageId(pageId);
        setAccessNotice(null);
    };

    const navigateUp = async () => {
        await flushPendingSave();
        setSidebarSearch('');
        if (!currentFolderId) return;
        const current = allFolders.find(f => f.id === currentFolderId);
        if (current && current.parent_id) {
            setCurrentFolderId(current.parent_id);
            setActivePageId(null);
        } else {
            setActiveNotebookId(null);
            setCurrentFolderId(null);
            setActivePageId(null);
        }
    };

    const handleEditorUpdate = (title, content) => {
        if (!activePageId) return;
        const now = new Date().toISOString();
        const currentPageObj = allPages.find(p => p.id === activePageId);
        const expectedFolderId = currentPageObj?.folder_id ?? currentFolderId;
        setAllPages(prev => prev.map(p => (p.id === activePageId ? { ...p, title, content, updated_at: now } : p)));
        dirtyPageRef.current = { id: activePageId, folderId: expectedFolderId, title, content };
        setSaveState('saving');

        if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = setTimeout(() => {
            flushPendingSave();
        }, 900);
    };

    // Création / Renommage Dossier ou Carnet via modale
    const openCreateFolderModal = (mode) => {
        setFolderModal({ mode });
        setFolderModalName('');
    };

    const openRenameFolderModal = (folder, e) => {
        if (e) e.stopPropagation();
        setFolderModal({ mode: 'rename', folder });
        setFolderModalName(folder.name || '');
    };

    const handleFolderModalSubmit = async (e) => {
        e.preventDefault();
        const cleanName = folderModalName.trim();
        if (!cleanName || !folderModal || submittingFolder) return;

        setSubmittingFolder(true);
        try {
            if (folderModal.mode === 'rename' && folderModal.folder) {
                const targetId = folderModal.folder.id;
                const { error } = await supabase
                    .from('journal_folders')
                    .update({ name: cleanName })
                    .eq('id', targetId);
                if (error) throw error;
                setAllFolders(prev => prev.map(f => (String(f.id) === String(targetId) ? { ...f, name: cleanName } : f)));
                patchGlobalJournal(prev => ({
                    ...prev,
                    journal_folders: (prev.journal_folders || []).map(f =>
                        String(f.id) === String(targetId) ? { ...f, name: cleanName } : f
                    ),
                }));
                onJournalSync?.({ kind: 'folder_renamed', folderId: targetId });
                resyncJournal?.();
            } else {
                const { data: authData, error: authErr } = await supabase.auth.getUser();
                if (authErr || !authData?.user) throw new Error('Session expirée');
                const parentId = folderModal.mode === 'create-root' ? null : currentFolderId;
                if (folderModal.mode === 'create-sub' && !parentId) return;

                const NEW_ID = Date.now();
                markRecentLocalId(NEW_ID);
                const { data: created, error } = await supabase
                    .from('journal_folders')
                    .insert([{ id: NEW_ID, name: cleanName, parent_id: parentId, user_id: authData.user.id }])
                    .select();
                if (error) throw error;
                if (created && created.length > 0) {
                    setAllFolders(prev => (prev.some(f => String(f.id) === String(created[0].id)) ? prev : [...prev, created[0]]));
                    patchGlobalJournal(prev => ({
                        ...prev,
                        journal_folders: (prev.journal_folders || []).some(f => String(f.id) === String(created[0].id))
                            ? prev.journal_folders
                            : [...(prev.journal_folders || []), created[0]],
                    }));
                    if (folderModal.mode === 'create-root') {
                        setActiveNotebookId(created[0].id);
                        setCurrentFolderId(created[0].id);
                    }
                    onJournalSync?.({ kind: 'folder_created', folderId: created[0].id });
                    resyncJournal?.();
                }
            }
            setFolderModal(null);
            setFolderModalName('');
        } catch (err) {
            console.error('Erreur dossier Carnet:', err);
            alert('Erreur : ' + (err.message || 'Opération impossible'));
        } finally {
            setSubmittingFolder(false);
        }
    };

    const createPage = async (targetFolder = currentFolderId) => {
        if (!targetFolder) return;
        await flushPendingSave();
        try {
            const { data: authData, error: authErr } = await supabase.auth.getUser();
            if (authErr || !authData?.user) throw new Error('Session expirée');

            const NEW_ID = Date.now();
            markRecentLocalId(NEW_ID);
            const { data: created, error } = await supabase
                .from('journal_pages')
                .insert([{
                    id: NEW_ID,
                    folder_id: targetFolder,
                    title: 'Nouvelle Page',
                    content: '',
                    user_id: authData.user.id,
                }])
                .select();

            if (error) throw error;
            if (created && created.length > 0) {
                setAllPages(prev => (prev.some(p => String(p.id) === String(created[0].id)) ? prev : [created[0], ...prev]));
                patchGlobalJournal(prev => ({
                    ...prev,
                    journal_pages: (prev.journal_pages || []).some(p => String(p.id) === String(created[0].id))
                        ? prev.journal_pages
                        : [created[0], ...(prev.journal_pages || [])],
                }));
                setActivePageId(created[0].id);
                onJournalSync?.({ kind: 'page_created', pageId: created[0].id, folderId: targetFolder });
                resyncJournal?.();
            }
        } catch (err) {
            console.error('Erreur création page:', err);
            alert('Erreur création : ' + (err.message || err.details));
        }
    };

    const duplicatePage = async (page, e) => {
        if (e) e.stopPropagation();
        if (!page) return;
        await flushPendingSave();
        try {
            const { data: authData, error: authErr } = await supabase.auth.getUser();
            if (authErr || !authData?.user) throw new Error('Session expirée');

            const NEW_ID = Date.now();
            markRecentLocalId(NEW_ID);
            const { data: created, error } = await supabase
                .from('journal_pages')
                .insert([{
                    id: NEW_ID,
                    folder_id: page.folder_id,
                    title: `${page.title || 'Sans titre'} (copie)`,
                    content: page.content || '',
                    user_id: authData.user.id,
                }])
                .select();

            if (error) throw error;
            if (created && created.length > 0) {
                setAllPages(prev => [created[0], ...prev]);
                patchGlobalJournal(prev => ({
                    ...prev,
                    journal_pages: [created[0], ...(prev.journal_pages || [])],
                }));
                setActivePageId(created[0].id);
                onJournalSync?.({ kind: 'page_created', pageId: created[0].id, folderId: page.folder_id });
                resyncJournal?.();
            }
        } catch (err) {
            console.error('Erreur duplication page:', err);
            alert('Duplication impossible : ' + (err.message || 'Erreur base de données'));
        }
    };

    const canMovePageToFolder = (page, destinationFolderId) => {
        if (!page || !destinationFolderId) return false;
        const sourceRoot = getRootFolder(page.folder_id, allFolders);
        const destRoot = getRootFolder(destinationFolderId, allFolders);
        if (!sourceRoot || !destRoot) return false;

        const isSourceOwner = Boolean(ownerId && sourceRoot.user_id === ownerId);
        if (isSourceOwner) {
            return Boolean(ownerId && destRoot.user_id === ownerId);
        }
        // Un invité ne peut déplacer que dans les dossiers du même carnet partagé
        return String(sourceRoot.id) === String(destRoot.id);
    };

    const movePageToFolder = async (page, destinationFolderId) => {
        if (!page || !destinationFolderId || String(page.folder_id) === String(destinationFolderId)) {
            setMoveModalPage(null);
            return;
        }
        if (!canMovePageToFolder(page, destinationFolderId)) {
            alert("Action non autorisée : vous ne pouvez pas déplacer ce document en dehors de son carnet d'origine.");
            return;
        }
        await flushPendingSave();
        const now = new Date().toISOString();
        const { data: updatedRows, error } = await supabase
            .from('journal_pages')
            .update({ folder_id: destinationFolderId, updated_at: now })
            .eq('id', page.id)
            .select('id, folder_id');
        if (error) {
            alert('Déplacement impossible : ' + error.message);
            return;
        }
        if (!updatedRows || updatedRows.length === 0) {
            alert('Ce document ne peut plus être déplacé (permissions ou suppression récente).');
            await resyncJournal?.();
            setMoveModalPage(null);
            return;
        }
        const fromFolderId = page.folder_id;
        setAllPages(prev => prev.map(p => (String(p.id) === String(page.id) ? { ...p, folder_id: destinationFolderId, updated_at: now } : p)));
        patchGlobalJournal(prev => ({
            ...prev,
            journal_pages: (prev.journal_pages || []).map(p =>
                String(p.id) === String(page.id) ? { ...p, folder_id: destinationFolderId, updated_at: now } : p
            ),
        }));
        setMoveModalPage(null);
        await openPageDirectly({ ...page, folder_id: destinationFolderId });
        await onJournalSync?.({ kind: 'page_moved', pageId: page.id, fromFolderId, toFolderId: destinationFolderId });
        await resyncJournal?.();
    };

    const deleteItem = async (id, type) => {
        const itemToDelete = type === 'page'
            ? allPages.find(p => String(p.id) === String(id))
            : allFolders.find(f => String(f.id) === String(id));
        if (!itemToDelete) return;

        const shareToRemove = type === 'folder'
            ? (data?.journal_shares || []).find(
                s => String(s.folder_id) === String(id) && s.user_email?.trim().toLowerCase() === cleanEmail
            )
            : null;
        const isLeavingShare = Boolean(shareToRemove);

        const confirmMsg = type === 'page'
            ? 'Supprimer ce document définitivement ?'
            : isLeavingShare
                ? 'Quitter ce carnet partagé ?'
                : 'Supprimer définitivement ce dossier et tout son contenu ?';

        if (!window.confirm(confirmMsg)) return;
        suppressNoticeRef.current = true;

        try {
            if (type === 'page') {
                if (dirtyPageRef.current && String(dirtyPageRef.current.id) === String(id)) {
                    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
                    dirtyPageRef.current = null;
                }
                await supabase.from('journal_favorites').delete().eq('page_id', id);
                let delQuery = supabase.from('journal_pages').delete().eq('id', id);
                if (itemToDelete.folder_id !== null && itemToDelete.folder_id !== undefined) {
                    delQuery = delQuery.eq('folder_id', itemToDelete.folder_id);
                } else {
                    delQuery = delQuery.is('folder_id', null);
                }
                const { data: deletedRows, error } = await delQuery.select('id');
                if (error) throw error;
                if (!deletedRows || deletedRows.length === 0) {
                    await resyncJournal?.();
                    setAccessNotice("Ce document a été déplacé ou supprimé avant votre action.");
                    return;
                }
                markRecentDeleted([], [id]);
                setAllPages(prev => prev.filter(p => String(p.id) !== String(id)));
                patchGlobalJournal(prev => ({
                    ...prev,
                    journal_pages: (prev.journal_pages || []).filter(p => String(p.id) !== String(id)),
                    journal_favorites: (prev.journal_favorites || []).filter(f => String(f.page_id) !== String(id)),
                }));
                if (String(activePageId) === String(id)) setActivePageId(null);
                await onJournalSync?.({ kind: 'page_deleted', pageId: id, deletedPageIds: [id] });
                await resyncJournal?.();
            } else if (isLeavingShare) {
                const { data: deletedShares, error } = await supabase
                    .from('journal_shares')
                    .delete()
                    .eq('folder_id', id)
                    .ilike('user_email', cleanEmail)
                    .select('id');
                if (error) throw error;
                if (!deletedShares || deletedShares.length === 0) {
                    const { error: fallbackErr } = await supabase
                        .from('journal_shares')
                        .delete()
                        .eq('id', shareToRemove.id);
                    if (fallbackErr) throw fallbackErr;
                }
                const ids = getDescendantFolderIds(id, allFolders);
                const idSet = new Set(ids.map(String));
                if (dirtyPageRef.current && idSet.has(String(dirtyPageRef.current.folderId))) {
                    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
                    dirtyPageRef.current = null;
                }
                setAllFolders(prev => prev.filter(f => !idSet.has(String(f.id))));
                setAllPages(prev => prev.filter(p => !idSet.has(String(p.folder_id))));
                patchGlobalJournal(prev => ({
                    ...prev,
                    journal_shares: (prev.journal_shares || []).filter(
                        s =>
                            String(s.id) !== String(shareToRemove.id) &&
                            !(String(s.folder_id) === String(id) && s.user_email?.trim().toLowerCase() === cleanEmail)
                    ),
                }));
                if (String(activeNotebookId) === String(id) || (currentFolderId && idSet.has(String(currentFolderId)))) {
                    setActiveNotebookId(null);
                    setCurrentFolderId(null);
                    setActivePageId(null);
                }
                await onJournalSync?.({ kind: 'share_left', folderId: id, removedShareId: shareToRemove.id, removedEmail: cleanEmail });
                await resyncJournal?.();
            } else {
                // Annuler immédiatement toute sauvegarde différée en cours dans ce dossier ou ses sous-dossiers
                if (saveTimeoutRef.current) {
                    clearTimeout(saveTimeoutRef.current);
                    saveTimeoutRef.current = null;
                }

                // Recharger les dossiers et documents depuis Supabase pour capturer aussi les sous-dossiers/docs récents (ex: collaborateur)
                const { data: dbFolders } = await supabase.from('journal_folders').select('id, parent_id');
                const folderPool = Array.isArray(dbFolders) && dbFolders.length > 0 ? dbFolders : allFolders;
                const idsToDelete = getDescendantFolderIds(id, folderPool);
                const levelsBottomUp = getDescendantFolderLevelsBottomUp(id, folderPool);
                const idSet = new Set(idsToDelete.map(String));

                const { data: dbPages } = await supabase
                    .from('journal_pages')
                    .select('id, folder_id')
                    .in('folder_id', idsToDelete);
                const pageIdMap = new Map();
                allPages.forEach(p => {
                    if (idSet.has(String(p.folder_id))) pageIdMap.set(String(p.id), p.id);
                });
                (dbPages || []).forEach(p => {
                    if (p?.id !== undefined) pageIdMap.set(String(p.id), p.id);
                });
                const pageIds = Array.from(pageIdMap.values());
                const pageIdSet = new Set(pageIds.map(String));

                if (
                    dirtyPageRef.current &&
                    (pageIdSet.has(String(dirtyPageRef.current.id)) || idSet.has(String(dirtyPageRef.current.folderId)))
                ) {
                    dirtyPageRef.current = null;
                }

                if (pageIds.length > 0) {
                    await supabase.from('journal_favorites').delete().in('page_id', pageIds);
                }
                const { error: pagesErr } = await supabase
                    .from('journal_pages')
                    .delete()
                    .in('folder_id', idsToDelete);
                if (pagesErr) throw pagesErr;

                if (pageIds.length > 0) {
                    await supabase.from('journal_pages').delete().in('id', pageIds);
                }

                await supabase.from('journal_shares').delete().in('folder_id', idsToDelete);

                // Supprimer les dossiers feuille -> racine pour respecter toute contrainte parent_id
                for (const levelIds of levelsBottomUp) {
                    if (levelIds.length === 0) continue;
                    const { error: foldersErr } = await supabase
                        .from('journal_folders')
                        .delete()
                        .in('id', levelIds);
                    if (foldersErr) throw foldersErr;
                }

                markRecentDeleted(idsToDelete, pageIds);
                setAllFolders(prev => prev.filter(f => !idSet.has(String(f.id))));
                setAllPages(prev => prev.filter(p => !idSet.has(String(p.folder_id)) && !pageIdSet.has(String(p.id))));

                patchGlobalJournal(prev => ({
                    ...prev,
                    journal_folders: (prev.journal_folders || []).filter(f => !idSet.has(String(f.id))),
                    journal_pages: (prev.journal_pages || []).filter(
                        p => !idSet.has(String(p.folder_id)) && !pageIdSet.has(String(p.id))
                    ),
                    journal_shares: (prev.journal_shares || []).filter(s => !idSet.has(String(s.folder_id))),
                    journal_favorites: (prev.journal_favorites || []).filter(fav => !pageIdSet.has(String(fav.page_id))),
                }));

                if ((currentFolderId && idSet.has(String(currentFolderId))) || String(activeNotebookId) === String(id)) {
                    if (String(activeNotebookId) === String(id)) {
                        setActiveNotebookId(null);
                        setCurrentFolderId(null);
                    } else {
                        setCurrentFolderId(itemToDelete.parent_id || activeNotebookId);
                    }
                    setActivePageId(null);
                } else if (activePageId && pageIdSet.has(String(activePageId))) {
                    setActivePageId(null);
                }
                setMoveModalPage(curr => (curr && (pageIdSet.has(String(curr.id)) || idSet.has(String(curr.folder_id))) ? null : curr));
                setShareModalFolder(curr => (curr && idSet.has(String(curr.id)) ? null : curr));

                await onJournalSync?.({
                    kind: 'folder_deleted',
                    folderId: id,
                    deletedFolderIds: idsToDelete,
                    deletedPageIds: pageIds,
                });
                await resyncJournal?.();
            }
        } catch (err) {
            suppressNoticeRef.current = false;
            console.error('Erreur suppression Carnet:', err);
            alert('Suppression impossible : ' + (err.message || 'Permission refusée'));
        }
    };

    // Partage
    const openShareModal = async (folder, e) => {
        if (e) e.stopPropagation();
        setShareModalFolder(folder);
        setIsSharing(true);
        try {
            const { data: shareRows, error } = await supabase
                .from('journal_shares')
                .select('*')
                .eq('folder_id', folder.id);
            if (error) throw error;
            setFolderShares(shareRows || []);
        } catch (err) {
            console.error('Erreur chargement partages:', err);
        } finally {
            setIsSharing(false);
        }
    };

    const addShare = async (e) => {
        if (e) e.preventDefault();
        const email = shareEmailInput.trim().toLowerCase();
        if (!email || !shareModalFolder) return;
        if (email === cleanEmail) return alert('Vous êtes déjà propriétaire de ce carnet.');
        if (folderShares.some(s => s.user_email?.trim().toLowerCase() === email)) {
            return alert('Cet utilisateur a déjà accès.');
        }

        setIsSharing(true);
        try {
            const { data: created, error } = await supabase
                .from('journal_shares')
                .insert([{ folder_id: shareModalFolder.id, user_email: email }])
                .select();
            if (error) throw error;
            if (created && created.length > 0) {
                setFolderShares(prev => [...prev, created[0]]);
                patchGlobalJournal(prev => ({
                    ...prev,
                    journal_shares: (prev.journal_shares || []).some(s => String(s.id) === String(created[0].id))
                        ? prev.journal_shares
                        : [...(prev.journal_shares || []), created[0]],
                }));
            }
            setShareEmailInput('');
            await insertNotifications(supabase, [{
                user_email: email,
                title: 'Carnet partagé',
                message: `${cleanEmail || 'Un collaborateur'} a partagé le carnet « ${shareModalFolder.name || 'Carnet'} » avec vous`,
                type: 'journal',
                link: `?module=journal&id=${shareModalFolder.id}`,
            }]);
            await onJournalSync?.({ kind: 'share_added', folderId: shareModalFolder.id });
            await resyncJournal?.();
        } catch (err) {
            console.error('Erreur partage:', err);
            alert('Erreur lors du partage : ' + (err.message || 'Vérifiez vos permissions.'));
        } finally {
            setIsSharing(false);
        }
    };

    const removeShare = async (shareId) => {
        setIsSharing(true);
        const removedShareObj = folderShares.find(s => String(s.id) === String(shareId));
        try {
            const { error } = await supabase.from('journal_shares').delete().eq('id', shareId);
            if (error) throw error;
            setFolderShares(prev => prev.filter(s => String(s.id) !== String(shareId)));
            patchGlobalJournal(prev => ({
                ...prev,
                journal_shares: (prev.journal_shares || []).filter(s => String(s.id) !== String(shareId)),
            }));
            await onJournalSync?.({
                kind: 'share_removed',
                folderId: shareModalFolder?.id,
                removedShareId: shareId,
                removedEmail: removedShareObj?.user_email,
            });
            await resyncJournal?.();
        } catch (err) {
            console.error('Erreur suppression partage:', err);
            alert('Retrait impossible.');
        } finally {
            setIsSharing(false);
        }
    };

    // Favoris
    const toggleFavorite = async (page) => {
        if (!page) return;
        const isFav = isPageFavorite(page.id);
        if (isFav) {
            const fav = (data?.journal_favorites || []).find(f => String(f.page_id) === String(page.id));
            if (fav) {
                const { error } = await supabase.from('journal_favorites').delete().eq('id', fav.id);
                if (!error) {
                    patchGlobalJournal(prev => ({
                        ...prev,
                        journal_favorites: (prev?.journal_favorites || []).filter(f => String(f.id) !== String(fav.id)),
                    }));
                }
            }
        } else {
            const { data: inserted, error } = await supabase
                .from('journal_favorites')
                .insert([{ page_id: page.id, user_id: ownerId }])
                .select();
            if (!error && inserted && inserted.length > 0) {
                patchGlobalJournal(prev => ({
                    ...prev,
                    journal_favorites: [...(prev?.journal_favorites || []), inserted[0]],
                }));
            }
        }
    };

    // Exports & copie
    const handleExportMarkdown = (page) => {
        if (!page) return;
        const md = htmlToMarkdown(page.content, page.title);
        const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(page.title || 'document').replace(/[^a-z0-9-_]/gi, '_')}.md`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const handleCopyText = (page) => {
        if (!page) return;
        const md = htmlToMarkdown(page.content, page.title);
        navigator.clipboard?.writeText(md);
        setCopiedPageId(page.id);
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => setCopiedPageId(null), 1500);
    };

    const handlePrint = (liveContent, liveTitle) => {
        if (!activePageId) return;
        const page = allPages.find(p => p.id === activePageId);
        if (!page) return;

        const printWindow = window.open('', '_blank');
        if (!printWindow) return alert("Veuillez autoriser l'ouverture des fenêtres pop-up pour imprimer.");

        const content = (typeof liveContent === 'string' ? liveContent : page.content) || '';
        const rawTitle = (typeof liveTitle === 'string' && liveTitle.trim() ? liveTitle : page.title) || 'Sans titre';
        const safeTitle = escapeHtml(rawTitle);
        const dateStr = format(new Date(), 'd MMMM yyyy', { locale: fr });

        printWindow.document.write(`
            <html>
            <head>
                <title>${safeTitle}</title>
                <style>
                    * { color: #09090b; box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
                    @page { size: A4 portrait; margin: 20mm 16mm; }
                    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; line-height: 1.65; background: #fff; margin: 0; font-size: 11pt; }
                    .meta { color: #71717a; font-family: ui-monospace, monospace; font-size: 9pt; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 10px; }
                    h1.doc-title { font-size: 22pt; font-weight: 800; margin: 0 0 24px 0; padding-bottom: 12px; border-bottom: 2px solid #18181b; }
                    .content h1 { font-size: 18pt; margin-top: 20px; }
                    .content h2 { font-size: 14pt; margin-top: 16px; }
                    .content h3 { font-size: 12pt; margin-top: 14px; }
                    .content mark { background-color: #fef08a; padding: 0 2px; border-radius: 2px; }
                    .content u { text-decoration: underline; }
                    .content code { font-family: ui-monospace, monospace; background: #f4f4f5; padding: 1px 4px; border-radius: 3px; font-size: 9.5pt; }
                    .content pre { background: #18181b; color: #f4f4f5; padding: 12px 14px; border-radius: 6px; overflow-x: auto; }
                    .content pre code { background: transparent; color: #f4f4f5; }
                    .content blockquote { border-left: 3px solid #18181b; padding: 6px 14px; margin: 14px 0; background: #fafafa; color: #3f3f46; }
                    .content ul { list-style-type: disc; padding-left: 22px; }
                    .content ul[data-type="taskList"] { list-style: none; padding-left: 0; }
                    .content li[data-type="taskItem"] { list-style: none; position: relative; padding-left: 20px; }
                    .content li[data-type="taskItem"]::before { content: '☐'; position: absolute; left: 0; font-size: 11pt; }
                    .content li[data-type="taskItem"][data-checked="true"]::before { content: '☑'; color: #10b981; }
                    .content li[data-type="taskItem"][data-checked="true"] { text-decoration: line-through; color: #71717a; }
                    .content div[data-callout] { border-left: 4px solid #3b82f6; background: #f8fafc; padding: 10px 14px; border-radius: 6px; margin: 12px 0; }
                    .content::after { content: ''; display: table; clear: both; }
                    .content ol { list-style-type: decimal; padding-left: 22px; }
                    .content hr { border: none; border-top: 1px solid #d4d4d8; margin: 18px 0; clear: both; }
                    .content a { color: #2563eb; text-decoration: underline; }
                    .content img { max-width: 100%; height: auto; border-radius: 8px; }
                    p, li, blockquote, pre { page-break-inside: avoid; }
                    h1, h2, h3 { page-break-after: avoid; }
                </style>
            </head>
            <body>
                <div class="meta">${dateStr}</div>
                <h1 class="doc-title">${safeTitle}</h1>
                <div class="content">${content}</div>
                <script>
                    setTimeout(() => { window.print(); window.close(); }, 350);
                </script>
            </body>
            </html>
        `);
        printWindow.document.close();
    };

    // Sélections sécurisées mémoïsées
    const accessibleFolders = useMemo(() => allFolders.filter(f => hasAccessToItem(f)), [allFolders, data?.journal_shares, ownerId, cleanEmail]);
    const accessiblePages = useMemo(() => allPages.filter(p => hasAccessToItem(p)), [allPages, allFolders, data?.journal_shares, ownerId, cleanEmail]);
    const rootFolders = useMemo(() => accessibleFolders.filter(f => !f.parent_id), [accessibleFolders]);
    const favoritePages = useMemo(() => accessiblePages.filter(p => isPageFavorite(p.id)), [accessiblePages, data?.journal_favorites]);

    const activePage = accessiblePages.find(p => p.id === activePageId) || null;

    useEffect(() => {
        if (!activePage && isZenMode) setIsZenMode(false);
    }, [activePage, isZenMode]);

    // Éjection immédiate si perte d'accès / déplacement vers un dossier privé, et suivi de déplacement interne
    useEffect(() => {
        if (isLoading) return;

        if (activeNotebookId && !accessibleFolders.some(f => String(f.id) === String(activeNotebookId))) {
            if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
            dirtyPageRef.current = null;
            setActiveNotebookId(null);
            setCurrentFolderId(null);
            setActivePageId(null);
            setMoveModalPage(null);
            if (!suppressNoticeRef.current) {
                setAccessNotice("Vous n'avez plus accès à ce carnet partagé.");
            }
            suppressNoticeRef.current = false;
            return;
        }

        if (activePageId) {
            const liveActivePage = accessiblePages.find(p => String(p.id) === String(activePageId));
            if (!liveActivePage) {
                if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
                dirtyPageRef.current = null;
                setActivePageId(null);
                setMoveModalPage(curr => (curr && String(curr.id) === String(activePageId) ? null : curr));
                if (!suppressNoticeRef.current) {
                    setAccessNotice("Ce document a été déplacé vers un dossier privé ou supprimé.");
                }
                suppressNoticeRef.current = false;
            } else if (String(liveActivePage.folder_id) !== String(currentFolderId)) {
                const nextRoot = getRootFolder(liveActivePage.folder_id, accessibleFolders);
                if (nextRoot) setActiveNotebookId(nextRoot.id);
                setCurrentFolderId(liveActivePage.folder_id);
            }
        } else if (currentFolderId && !accessibleFolders.some(f => String(f.id) === String(currentFolderId))) {
            setCurrentFolderId(activeNotebookId || null);
        }

        if (moveModalPage && !accessiblePages.some(p => String(p.id) === String(moveModalPage.id))) {
            setMoveModalPage(null);
        }
        suppressNoticeRef.current = false;
    }, [isLoading, accessibleFolders, accessiblePages, activeNotebookId, currentFolderId, activePageId, moveModalPage]);
    const activeMetrics = useMemo(() => {
        if (!activePage) return { words: 0, chars: 0, readMin: 0 };
        const txt = stripHtml(activePage.content);
        const words = txt ? txt.split(/\s+/).filter(Boolean).length : 0;
        return {
            words,
            chars: txt.length,
            readMin: words > 0 ? Math.max(1, Math.ceil(words / 200)) : 0,
        };
    }, [activePage]);

    // Arbre ordonné des dossiers du carnet actif (ou tous pour "Déplacer")
    const moveDestinations = useMemo(() => {
        const result = [];
        const walk = (parentId, depth) => {
            accessibleFolders
                .filter(f => (parentId === null ? !f.parent_id : String(f.parent_id) === String(parentId)))
                .forEach(f => {
                    result.push({ ...f, depth });
                    walk(f.id, depth + 1);
                });
        };
        walk(null, 0);
        return result;
    }, [accessibleFolders]);

    if (isLoading) {
        return (
            <div className="h-full w-full flex items-center justify-center bg-zinc-50 dark:bg-[#09090b] text-zinc-500 font-mono text-xs uppercase tracking-widest gap-2">
                <Loader2 size={14} className="animate-spin" /> Chargement des carnets...
            </div>
        );
    }

    // ====================================================
    // MODALES COMMUNES
    // ====================================================
    const renderFolderModal = () => {
        if (!folderModal) return null;
        const title =
            folderModal.mode === 'create-root'
                ? 'Nouveau Carnet'
                : folderModal.mode === 'create-sub'
                    ? 'Nouveau Dossier'
                    : 'Renommer';

        return (
            <div className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setFolderModal(null)}>
                <form
                    onSubmit={handleFolderModalSubmit}
                    onClick={e => e.stopPropagation()}
                    className="bg-white dark:bg-[#111113] rounded-xl p-5 w-full max-w-sm border border-zinc-200 dark:border-zinc-800 shadow-2xl space-y-4"
                >
                    <div className="flex items-center justify-between">
                        <h3 className="text-sm font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white">{title}</h3>
                        <button type="button" onClick={() => setFolderModal(null)} className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white"><X size={16} /></button>
                    </div>
                    <input
                        autoFocus
                        type="text"
                        value={folderModalName}
                        onChange={e => setFolderModalName(e.target.value)}
                        placeholder={folderModal.mode === 'create-root' ? 'Ex : Documentation Produit' : 'Nom du dossier...'}
                        className="w-full px-3.5 py-2.5 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                    />
                    <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setFolderModal(null)} className="px-3 py-1.5 text-xs font-mono text-zinc-500 hover:text-zinc-900 dark:hover:text-white">Annuler</button>
                        <button
                            type="submit"
                            disabled={!folderModalName.trim() || submittingFolder}
                            className="px-4 py-1.5 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-lg text-xs font-mono font-bold disabled:opacity-40"
                        >
                            {submittingFolder ? '...' : 'Valider'}
                        </button>
                    </div>
                </form>
            </div>
        );
    };

    const renderShareModal = () => {
        if (!shareModalFolder) return null;
        return (
            <div className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShareModalFolder(null)}>
                <div
                    onClick={e => e.stopPropagation()}
                    className="bg-white dark:bg-[#111113] rounded-xl p-5 w-full max-w-md border border-zinc-200 dark:border-zinc-800 shadow-2xl space-y-5"
                >
                    <div className="flex justify-between items-center">
                        <h3 className="text-sm font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white flex items-center gap-2">
                            <Users size={15} /> Partager &quot;{shareModalFolder.name}&quot;
                        </h3>
                        <button onClick={() => setShareModalFolder(null)} className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white"><X size={18} /></button>
                    </div>

                    <form onSubmit={addShare} className="flex gap-2">
                        <input
                            type="email"
                            placeholder="Email du collaborateur..."
                            value={shareEmailInput}
                            onChange={e => setShareEmailInput(e.target.value)}
                            className="flex-1 px-3.5 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg outline-none focus:border-zinc-500 bg-zinc-50 dark:bg-[#09090b] text-zinc-900 dark:text-white text-sm"
                        />
                        <button
                            type="submit"
                            disabled={isSharing || !shareEmailInput.trim()}
                            className="px-4 py-2 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-lg text-xs font-mono font-bold disabled:opacity-40 flex items-center gap-1.5"
                        >
                            {isSharing ? <Loader2 size={14} className="animate-spin" /> : 'Ajouter'}
                        </button>
                    </form>

                    <div className="space-y-2">
                        <h4 className="text-[10px] font-mono font-bold text-zinc-500 uppercase tracking-wider">Accès actifs ({folderShares.length})</h4>
                        {folderShares.length === 0 ? (
                            <p className="text-xs font-mono text-zinc-500 py-2">Carnet privé (aucun accès partagé).</p>
                        ) : (
                            <div className="max-h-56 overflow-y-auto space-y-1.5 custom-scrollbar">
                                {folderShares.map(share => (
                                    <div key={share.id} className="flex justify-between items-center px-3 py-2 bg-zinc-50 dark:bg-[#09090b] rounded-lg border border-zinc-200 dark:border-zinc-800">
                                        <span className="text-xs font-mono text-zinc-800 dark:text-zinc-200 truncate">{share.user_email}</span>
                                        <button onClick={() => removeShare(share.id)} disabled={isSharing} className="text-zinc-400 hover:text-rose-500 p-1" title="Retirer l'accès">
                                            <Trash2 size={13} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        );
    };

    const renderMoveModal = () => {
        if (!moveModalPage) return null;
        const sourceRoot = getRootFolder(moveModalPage.folder_id, accessibleFolders);
        const isSourceOwner = Boolean(sourceRoot && ownerId && sourceRoot.user_id === ownerId);
        const sourceIsShared = Boolean(
            sourceRoot && (data?.journal_shares || []).some(s => String(s.folder_id) === String(sourceRoot.id))
        );
        const allowedDestinations = moveDestinations.filter(dest => canMovePageToFolder(moveModalPage, dest.id));

        return (
            <div className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setMoveModalPage(null)}>
                <div
                    onClick={e => e.stopPropagation()}
                    className="bg-white dark:bg-[#111113] rounded-xl p-5 w-full max-w-md border border-zinc-200 dark:border-zinc-800 shadow-2xl space-y-4"
                >
                    <div className="flex justify-between items-center">
                        <h3 className="text-sm font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white flex items-center gap-2">
                            <FolderInput size={15} /> Déplacer &quot;{moveModalPage.title || 'Sans titre'}&quot;
                        </h3>
                        <button onClick={() => setMoveModalPage(null)} className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white"><X size={16} /></button>
                    </div>

                    <div className="px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-500">
                        {!isSourceOwner
                            ? "Carnet partagé : réorganisation limitée aux dossiers de ce carnet."
                            : sourceIsShared
                                ? "Déplacer ce document hors de ce carnet partagé retirera immédiatement l'accès aux invités."
                                : "Déplacer vers un carnet partagé rendra ce document accessible à ses collaborateurs."}
                    </div>

                    <div className="max-h-72 overflow-y-auto space-y-1 custom-scrollbar">
                        {allowedDestinations.length === 0 ? (
                            <p className="text-xs font-mono text-zinc-400 py-4 text-center">Aucun autre dossier disponible dans ce périmètre.</p>
                        ) : (
                            allowedDestinations.map(dest => {
                                const isCurrent = String(dest.id) === String(moveModalPage.folder_id);
                                const destRoot = getRootFolder(dest.id, accessibleFolders);
                                const destIsShared = Boolean(
                                    destRoot && (data?.journal_shares || []).some(s => String(s.folder_id) === String(destRoot.id))
                                );
                                return (
                                    <button
                                        key={dest.id}
                                        disabled={isCurrent}
                                        onClick={() => movePageToFolder(moveModalPage, dest.id)}
                                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left text-xs border transition-colors ${isCurrent ? 'bg-zinc-100 dark:bg-zinc-900 border-zinc-300 dark:border-zinc-700 text-zinc-400 cursor-default' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 text-zinc-800 dark:text-zinc-200'}`}
                                        style={{ paddingLeft: `${12 + dest.depth * 18}px` }}
                                    >
                                        <span className="flex items-center gap-2 truncate min-w-0">
                                            {dest.depth === 0 ? <Book size={13} /> : <Folder size={13} />}
                                            <span className="truncate font-medium">{dest.name}</span>
                                        </span>
                                        <span className="flex items-center gap-1.5 shrink-0">
                                            {dest.depth === 0 && (
                                                <span className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded border ${destIsShared ? 'border-amber-500/30 text-amber-500' : 'border-zinc-300 dark:border-zinc-700 text-zinc-400'}`}>
                                                    {destIsShared ? 'Partagé' : 'Privé'}
                                                </span>
                                            )}
                                            {isCurrent && <span className="text-[10px] font-mono text-zinc-400">ACTUEL</span>}
                                        </span>
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>
            </div>
        );
    };

    // ====================================================
    // 1. VUE HUB D'ACCUEIL DES CARNETS
    // ====================================================
    if (!activeNotebookId) {
        const myRoots = rootFolders.filter(f => ownerId && f.user_id === ownerId);
        const sharedRoots = rootFolders.filter(f => !ownerId || f.user_id !== ownerId);

        const q = hubSearch.trim().toLowerCase();
        const filteredNotebooks = rootFolders.filter(nb => {
            const isOwner = ownerId && nb.user_id === ownerId;
            if (hubFilter === 'mine' && !isOwner) return false;
            if (hubFilter === 'shared' && isOwner) return false;
            if (q && !(nb.name || '').toLowerCase().includes(q)) return false;
            return true;
        });

        const recentPages = [...accessiblePages]
            .sort((a, b) => new Date(b.updated_at || b.created_at) - new Date(a.updated_at || a.created_at))
            .slice(0, 8);

        const hubMatchingPages = q
            ? accessiblePages.filter(p => `${p.title || ''} ${stripHtml(p.content)}`.toLowerCase().includes(q)).slice(0, 12)
            : hubFilter === 'favorites'
                ? favoritePages
                : hubFilter === 'recent'
                    ? recentPages
                    : [];

        return (
            <div className="h-full w-full bg-zinc-50 dark:bg-[#09090b] p-6 md:p-8 overflow-y-auto custom-scrollbar">
                <div className="max-w-6xl mx-auto space-y-6">
                    {accessNotice && (
                        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-mono">
                            <span className="flex items-center gap-2"><AlertCircle size={14} /> {accessNotice}</span>
                            <button onClick={() => setAccessNotice(null)} className="hover:opacity-70"><X size={14} /></button>
                        </div>
                    )}
                    {/* HEADER BRUT */}
                    <div className="flex flex-wrap justify-between items-center gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
                        <div>
                            <h2 className="text-2xl font-black tracking-tight text-zinc-900 dark:text-white flex items-center gap-2.5">
                                <Book size={22} /> Carnets
                            </h2>
                            <p className="text-xs font-mono text-zinc-500 mt-1">
                                Documentation structurée, notes collaboratives et archives
                            </p>
                        </div>
                        <button
                            onClick={() => openCreateFolderModal('create-root')}
                            className="flex items-center gap-2 px-4 py-2.5 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-lg text-xs font-mono font-bold hover:opacity-90 transition-opacity"
                        >
                            <FolderPlus size={15} /> Nouveau Carnet
                        </button>
                    </div>

                    {/* COMPTEURS BRUTS */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="bg-white dark:bg-[#111113] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                            <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Carnets</span>
                            <p className="text-2xl font-black font-mono text-zinc-900 dark:text-white mt-1">{rootFolders.length}</p>
                        </div>
                        <div className="bg-white dark:bg-[#111113] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                            <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Documents</span>
                            <p className="text-2xl font-black font-mono text-zinc-900 dark:text-white mt-1">{accessiblePages.length}</p>
                        </div>
                        <div className="bg-white dark:bg-[#111113] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                            <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Favoris</span>
                            <p className="text-2xl font-black font-mono text-zinc-900 dark:text-white mt-1">{favoritePages.length}</p>
                        </div>
                        <div className="bg-white dark:bg-[#111113] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                            <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Partagés</span>
                            <p className="text-2xl font-black font-mono text-zinc-900 dark:text-white mt-1">{sharedRoots.length}</p>
                        </div>
                    </div>

                    {/* RECHERCHE GLOBALE & FILTRES */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-1 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg p-1 font-mono text-[11px]">
                            {[
                                { id: 'all', label: `Tous (${rootFolders.length})` },
                                { id: 'mine', label: `Personnels (${myRoots.length})` },
                                { id: 'shared', label: `Partagés (${sharedRoots.length})` },
                                { id: 'favorites', label: `Favoris (${favoritePages.length})` },
                                { id: 'recent', label: 'Récents' },
                            ].map(tab => (
                                <button
                                    key={tab.id}
                                    onClick={() => setHubFilter(tab.id)}
                                    className={`px-3 py-1.5 rounded-md font-bold transition-colors ${hubFilter === tab.id ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>

                        <div className="relative w-full sm:w-72">
                            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                            <input
                                type="text"
                                value={hubSearch}
                                onChange={e => setHubSearch(e.target.value)}
                                placeholder="Rechercher un carnet ou document..."
                                className="w-full pl-9 pr-8 py-2 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                            />
                            {hubSearch && (
                                <button onClick={() => setHubSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-900 dark:hover:text-white">
                                    <X size={13} />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* VUE DOCUMENTS DIRECTS (Récents / Favoris / Recherche) */}
                    {(q || hubFilter === 'favorites' || hubFilter === 'recent') && (
                        <div className="space-y-2.5">
                            <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                                {q ? `Documents correspondants (${hubMatchingPages.length})` : hubFilter === 'favorites' ? 'Documents favoris' : 'Modifiés récemment'}
                            </div>
                            {hubMatchingPages.length === 0 ? (
                                <div className="p-8 text-center bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-mono text-zinc-400">
                                    Aucun document trouvé.
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                    {hubMatchingPages.map(page => {
                                        const folderName = accessibleFolders.find(f => String(f.id) === String(page.folder_id))?.name || 'Carnet';
                                        const excerpt = stripHtml(page.content).slice(0, 110);
                                        return (
                                            <div
                                                key={page.id}
                                                onClick={() => openPageDirectly(page)}
                                                className="p-4 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 rounded-xl cursor-pointer transition-colors flex flex-col gap-1.5"
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        <FileText size={14} className="text-zinc-400 shrink-0" />
                                                        <span className="font-bold text-sm text-zinc-900 dark:text-white truncate">{page.title || 'Sans titre'}</span>
                                                    </div>
                                                    <span className="text-[10px] font-mono text-zinc-400 shrink-0">{formatDateShort(page.updated_at || page.created_at)}</span>
                                                </div>
                                                {excerpt && <p className="text-xs text-zinc-500 line-clamp-1">{excerpt}</p>}
                                                <div className="text-[10px] font-mono text-zinc-400 flex items-center gap-2">
                                                    <Folder size={10} /> {folderName}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    {/* GRILLE CARNETS */}
                    {hubFilter !== 'favorites' && hubFilter !== 'recent' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                            <button
                                onClick={() => openCreateFolderModal('create-root')}
                                className="flex flex-col items-center justify-center p-6 border border-dashed border-zinc-300 dark:border-zinc-700 rounded-xl cursor-pointer hover:border-zinc-500 hover:bg-zinc-100/60 dark:hover:bg-zinc-900/50 min-h-[168px] group transition-colors"
                            >
                                <Plus size={22} className="text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-white mb-2" />
                                <span className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">Nouveau Carnet</span>
                            </button>

                            {filteredNotebooks.map(nb => {
                                const isOwner = ownerId && nb.user_id === ownerId;
                                const subIds = getDescendantFolderIds(nb.id, accessibleFolders);
                                const subIdSet = new Set(subIds.map(String));
                                const nbPages = accessiblePages.filter(p => subIdSet.has(String(p.folder_id)));
                                const subCount = Math.max(0, subIds.length - 1);
                                const shareCount = (data?.journal_shares || []).filter(s => String(s.folder_id) === String(nb.id)).length;
                                const latestMs = Math.max(
                                    new Date(nb.created_at || 0).getTime(),
                                    ...nbPages.map(p => new Date(p.updated_at || p.created_at || 0).getTime())
                                );

                                return (
                                    <div
                                        key={nb.id}
                                        onClick={() => { setActiveNotebookId(nb.id); setCurrentFolderId(nb.id); }}
                                        className="group bg-white dark:bg-[#111113] p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 cursor-pointer transition-colors min-h-[168px] flex flex-col justify-between"
                                    >
                                        <div>
                                            <div className="flex justify-between items-start gap-2 mb-3">
                                                <div className="flex items-center gap-2">
                                                    <Book size={17} className="text-zinc-700 dark:text-zinc-300 shrink-0" />
                                                    <span className={`text-[9px] font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border ${isOwner ? 'border-zinc-200 dark:border-zinc-800 text-zinc-500' : 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400'}`}>
                                                        {isOwner ? (shareCount > 0 ? `Partagé (${shareCount})` : 'Privé') : 'Partagé'}
                                                    </span>
                                                </div>

                                                <div className="flex items-center gap-0.5 opacity-70 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                                                    {isOwner && (
                                                        <button
                                                            onClick={(e) => openRenameFolderModal(nb, e)}
                                                            className="p-1.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-white rounded"
                                                            title="Renommer"
                                                        >
                                                            <Edit2 size={13} />
                                                        </button>
                                                    )}
                                                    {isOwner && (
                                                        <button
                                                            onClick={(e) => openShareModal(nb, e)}
                                                            className="p-1.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-white rounded"
                                                            title="Partager"
                                                        >
                                                            <Users size={13} />
                                                        </button>
                                                    )}
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); deleteItem(nb.id, 'folder'); }}
                                                        className="p-1.5 text-zinc-400 hover:text-rose-500 rounded"
                                                        title={isOwner ? 'Supprimer définitivement' : 'Quitter ce carnet'}
                                                    >
                                                        <Trash2 size={13} />
                                                    </button>
                                                </div>
                                            </div>
                                            <h3 className="font-bold text-base text-zinc-900 dark:text-white line-clamp-2">{nb.name}</h3>
                                        </div>

                                        <div className="pt-3 mt-4 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between text-[10px] font-mono text-zinc-500">
                                            <span>{subCount} dossier{subCount > 1 ? 's' : ''} · {nbPages.length} doc{nbPages.length > 1 ? 's' : ''}</span>
                                            <span>{formatDateShort(latestMs)}</span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {renderFolderModal()}
                {renderShareModal()}
            </div>
        );
    }

    // ====================================================
    // 2. VUE EXPLORATEUR + ÉDITEUR DE CARNET
    // ====================================================
    const subFoldersInCurrent = accessibleFolders.filter(f => String(f.parent_id) === String(currentFolderId));
    const pagesInCurrent = accessiblePages.filter(p => String(p.folder_id) === String(currentFolderId));

    const sq = sidebarSearch.trim().toLowerCase();
    const displayedFolders = sq
        ? accessibleFolders.filter(f => (f.name || '').toLowerCase().includes(sq))
        : subFoldersInCurrent;

    const rawDisplayedPages = sq
        ? accessiblePages.filter(p => `${p.title || ''} ${stripHtml(p.content)}`.toLowerCase().includes(sq))
        : pagesInCurrent;

    const displayedPages = sortJournalPages(rawDisplayedPages, pageSort);

    const movePage = async (index, direction, e) => {
        if (e) e.stopPropagation();
        if (pageSort !== 'custom' || sq) return;
        const { changedPages, reordered } = reorderPagesByDirection(displayedPages, index, direction);
        if (changedPages.length === 0) return;

        const createdById = new Map(reordered.map(p => [String(p.id), p.created_at]));
        setAllPages(prev => prev.map(p => (createdById.has(String(p.id)) ? { ...p, created_at: createdById.get(String(p.id)) } : p)));
        patchGlobalJournal(prev => ({
            ...prev,
            journal_pages: (prev.journal_pages || []).map(p =>
                createdById.has(String(p.id)) ? { ...p, created_at: createdById.get(String(p.id)) } : p
            ),
        }));

        try {
            const results = await Promise.all(
                changedPages.map(p =>
                    supabase.from('journal_pages').update({ created_at: p.created_at }).eq('id', p.id)
                )
            );
            if (results.some(r => r.error)) {
                console.error('Erreur réorganisation pages Carnet:', results.find(r => r.error)?.error);
                resyncJournal?.();
            }
        } catch (err) {
            console.error('Erreur réorganisation pages Carnet:', err);
            resyncJournal?.();
        }
    };

    const currentFolder = accessibleFolders.find(f => f.id === currentFolderId);
    const activeNotebook = accessibleFolders.find(f => f.id === activeNotebookId);
    const isNotebookOwner = activeNotebook && ownerId && activeNotebook.user_id === ownerId;

    return (
        <div className={`flex h-full w-full bg-zinc-50 dark:bg-[#09090b] overflow-hidden ${isZenMode ? 'fixed inset-0 z-[100]' : ''}`}>
            {/* SIDEBAR EXPLORATEUR */}
            <div className={`${isSidebarOpen && !isZenMode ? 'w-80' : 'w-0'} bg-white dark:bg-[#09090b] border-r border-zinc-200 dark:border-zinc-800 transition-all duration-200 flex flex-col shrink-0 overflow-hidden`}>
                <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 shrink-0 bg-zinc-50 dark:bg-[#09090b] space-y-3">
                    {/* Recherche */}
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={14} />
                        <input
                            type="text"
                            placeholder="Rechercher partout..."
                            value={sidebarSearch}
                            onChange={e => setSidebarSearch(e.target.value)}
                            className="w-full pl-9 pr-8 py-1.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 focus:border-zinc-500 rounded-lg text-xs outline-none text-zinc-900 dark:text-white"
                        />
                        {sidebarSearch && (
                            <button onClick={() => setSidebarSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-900 dark:hover:text-white">
                                <X size={13} />
                            </button>
                        )}
                    </div>

                    {/* Retour / Dossier actuel */}
                    <div className="flex items-center gap-2">
                        <button
                            onClick={navigateUp}
                            className="p-1.5 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300"
                            title={currentFolderId === activeNotebookId ? 'Retour aux carnets' : 'Dossier parent'}
                        >
                            {currentFolderId === activeNotebookId ? <Home size={14} /> : <ArrowLeft size={14} />}
                        </button>
                        <div className="font-bold text-sm text-zinc-900 dark:text-white truncate flex-1">
                            {sq ? `Résultats (${displayedPages.length + displayedFolders.length})` : (currentFolder?.name || 'Dossier')}
                        </div>
                        {currentFolder && !sq && ((ownerId && currentFolder.user_id === ownerId) || isNotebookOwner) && (
                            <button
                                onClick={(e) => openRenameFolderModal(currentFolder, e)}
                                className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                title="Renommer ce dossier"
                            >
                                <Edit2 size={12} />
                            </button>
                        )}
                        {isNotebookOwner && activeNotebookId === currentFolderId && !sq && (
                            <button
                                onClick={(e) => openShareModal(activeNotebook, e)}
                                className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                title="Partager ce carnet"
                            >
                                <Users size={13} />
                            </button>
                        )}
                    </div>

                    {/* Fil d'Ariane */}
                    {!sq && (
                        <div className="flex items-center gap-1 text-[10px] font-mono text-zinc-500 overflow-x-auto whitespace-nowrap scrollbar-none">
                            {breadcrumbs.map((f, i) => (
                                <span key={f.id} className="flex items-center shrink-0">
                                    <button onClick={() => navigateToFolder(f.id)} className="hover:text-zinc-900 dark:hover:text-white">
                                        {f.name}
                                    </button>
                                    {i < breadcrumbs.length - 1 && <ChevronRight size={10} className="mx-1 opacity-50" />}
                                </span>
                            ))}
                        </div>
                    )}

                    {/* Actions création + tri */}
                    {!sq && (
                        <div className="flex gap-2">
                            <button
                                onClick={() => openCreateFolderModal('create-sub')}
                                className="flex-1 py-1.5 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-lg text-[11px] font-mono font-bold text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 flex items-center justify-center gap-1"
                            >
                                <FolderPlus size={13} /> Dossier
                            </button>
                            <button
                                onClick={() => createPage()}
                                className="flex-1 py-1.5 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-lg text-[11px] font-mono font-bold hover:opacity-90 flex items-center justify-center gap-1"
                            >
                                <Plus size={13} /> Document
                            </button>
                        </div>
                    )}
                </div>

                {/* Liste arborescence */}
                <div className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
                    {favoritePages.length > 0 && !sq && (
                        <div className="mb-3 pb-2 border-b border-zinc-100 dark:border-zinc-800/80">
                            <div className="px-2.5 py-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-amber-500 flex items-center gap-1.5">
                                <Star size={10} className="fill-amber-500" /> Favoris ({favoritePages.length})
                            </div>
                            {favoritePages.map(page => (
                                <div
                                    key={`fav-${page.id}`}
                                    onClick={() => openPageDirectly(page)}
                                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg cursor-pointer text-xs transition-colors ${activePageId === page.id ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-bold' : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'}`}
                                >
                                    <FileText size={12} className="shrink-0 opacity-75" />
                                    <span className="truncate flex-1">{page.title || 'Sans titre'}</span>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Dossiers */}
                    {displayedFolders.map(folder => {
                        const canManageFolder = (ownerId && folder.user_id === ownerId) || isNotebookOwner;
                        return (
                            <div
                                key={folder.id}
                                onClick={() => navigateToFolder(folder.id)}
                                className="group flex items-center justify-between px-2.5 py-2 rounded-lg cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-700 dark:text-zinc-200 transition-colors"
                            >
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <Folder size={15} className="text-zinc-500 shrink-0" />
                                    <span className="truncate text-xs font-semibold">{folder.name}</span>
                                </div>
                                <div className="flex items-center gap-0.5 opacity-60 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                                    {canManageFolder && (
                                        <button onClick={(e) => openRenameFolderModal(folder, e)} className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white" title="Renommer">
                                            <Edit2 size={11} />
                                        </button>
                                    )}
                                    {canManageFolder && (
                                        <button onClick={(e) => { e.stopPropagation(); deleteItem(folder.id, 'folder'); }} className="p-1 text-zinc-400 hover:text-rose-500" title="Supprimer">
                                            <Trash2 size={11} />
                                        </button>
                                    )}
                                    <ChevronRight size={13} className="text-zinc-400" />
                                </div>
                            </div>
                        );
                    })}

                    {/* En-tête tri documents */}
                    {displayedPages.length > 0 && (
                        <div className="flex items-center justify-between gap-2 px-2 pt-2 pb-1 text-[10px] font-mono text-zinc-400 uppercase tracking-wider">
                            <span className="shrink-0">Docs ({displayedPages.length})</span>
                            <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded p-0.5">
                                {[
                                    { id: 'custom', label: 'Ordre' },
                                    { id: 'updated', label: 'Récents' },
                                    { id: 'alpha', label: 'A–Z' },
                                ].map(opt => (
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

                    {/* Documents */}
                    {displayedPages.map((page, index) => {
                        const isSelected = activePageId === page.id;
                        return (
                            <div
                                key={page.id}
                                onClick={() => (sq ? openPageDirectly(page) : selectPage(page.id))}
                                className={`group flex items-center justify-between px-2.5 py-2 rounded-lg cursor-pointer transition-colors border ${isSelected ? 'bg-zinc-100 dark:bg-[#141416] border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-white' : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100/70 dark:hover:bg-zinc-900'}`}
                            >
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                    {pageSort === 'custom' && !sq && displayedPages.length > 1 && (
                                        <div className="flex flex-col gap-0.5 opacity-30 group-hover:opacity-100 shrink-0">
                                            <button
                                                type="button"
                                                onClick={(e) => movePage(index, 'up', e)}
                                                disabled={index === 0}
                                                className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-20 p-0.5 leading-none"
                                                title="Monter"
                                            >
                                                <ChevronUp size={11} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={(e) => movePage(index, 'down', e)}
                                                disabled={index === displayedPages.length - 1}
                                                className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-20 p-0.5 leading-none"
                                                title="Descendre"
                                            >
                                                <ChevronDown size={11} />
                                            </button>
                                        </div>
                                    )}
                                    <FileText size={14} className={`shrink-0 ${isSelected ? 'text-zinc-900 dark:text-white' : 'text-zinc-400'}`} />
                                    <div className="min-w-0 flex-1">
                                        <div className={`truncate text-xs ${isSelected ? 'font-bold' : 'font-medium'}`}>
                                            {page.title || 'Sans titre'}
                                        </div>
                                        <div className="text-[9px] font-mono text-zinc-400">
                                            {formatDateShort(page.updated_at || page.created_at)}
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center gap-0.5 shrink-0">
                                    {isPageFavorite(page.id) && <Star size={11} className="text-amber-500 fill-amber-500 mr-0.5" />}
                                    <div className="flex items-center gap-0.5 opacity-60 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                                        <button onClick={(e) => duplicatePage(page, e)} className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white" title="Dupliquer">
                                            <Copy size={11} />
                                        </button>
                                        <button onClick={(e) => { e.stopPropagation(); setMoveModalPage(page); }} className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white" title="Déplacer">
                                            <FolderInput size={11} />
                                        </button>
                                        <button onClick={(e) => { e.stopPropagation(); deleteItem(page.id, 'page'); }} className="p-1 text-zinc-400 hover:text-rose-500" title="Supprimer">
                                            <Trash2 size={11} />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}

                    {displayedFolders.length === 0 && displayedPages.length === 0 && (
                        <div className="py-8 text-center text-[11px] font-mono text-zinc-400">
                            Dossier vide.
                        </div>
                    )}
                </div>
            </div>

            {/* POIGNÉE SIDEBAR */}
            {!isZenMode && (
                <div
                    className="flex flex-col items-center py-4 bg-zinc-100 dark:bg-[#09090b] border-r border-zinc-200 dark:border-zinc-800 w-3 shrink-0 hover:bg-zinc-200 dark:hover:bg-zinc-900 cursor-pointer transition-colors"
                    onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                    title={isSidebarOpen ? 'Replier le panneau' : 'Afficher le panneau'}
                >
                    <div className="w-1 h-8 bg-zinc-300 dark:bg-zinc-700 rounded-full my-auto" />
                </div>
            )}

            {/* ZONE CONTENU PRINCIPAL */}
            <div className="flex-1 flex flex-col bg-zinc-50 dark:bg-[#09090b] relative min-w-0">
                {accessNotice && !isZenMode && (
                    <div className="mx-6 mt-4 flex items-center justify-between gap-3 px-4 py-2 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-mono shrink-0">
                        <span className="flex items-center gap-2"><AlertCircle size={14} /> {accessNotice}</span>
                        <button onClick={() => setAccessNotice(null)} className="hover:opacity-70"><X size={14} /></button>
                    </div>
                )}
                {activePage ? (
                    <ErrorBoundary>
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
                                onPrint={handlePrint}
                                header={
                                    <div className="text-[11px] font-mono text-zinc-400 mb-6 pb-4 border-b border-zinc-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-3">
                                            <button
                                                onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                                                className="p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded md:hidden"
                                                title="Navigation"
                                            >
                                                <PanelLeft size={15} />
                                            </button>
                                            <span className="flex items-center gap-1.5 uppercase tracking-wider">
                                                <Calendar size={12} /> Modifié : {formatDateTime(activePage.updated_at || activePage.created_at)}
                                            </span>
                                        </div>

                                        <div className="flex items-center gap-1.5">
                                            <button
                                                onClick={() => toggleFavorite(activePage)}
                                                className={`flex items-center gap-1 px-2 py-1 rounded border text-[10px] font-bold uppercase transition-colors ${isPageFavorite(activePage.id) ? 'bg-amber-500/10 border-amber-500/30 text-amber-500' : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                                title="Ajouter / Retirer des favoris"
                                            >
                                                <Star size={12} className={isPageFavorite(activePage.id) ? 'fill-amber-500' : ''} />
                                                {isPageFavorite(activePage.id) ? 'Favori' : 'Favoris'}
                                            </button>

                                            <button
                                                onClick={() => handleCopyText(activePage)}
                                                className="flex items-center gap-1 px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 text-[10px] font-bold uppercase text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                                                title="Copier le contenu en Markdown"
                                            >
                                                {copiedPageId === activePage.id ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                                                {copiedPageId === activePage.id ? 'Copié' : 'Copier'}
                                            </button>

                                            <button
                                                onClick={() => handleExportMarkdown(activePage)}
                                                className="flex items-center gap-1 px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 text-[10px] font-bold uppercase text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                                                title="Exporter en fichier Markdown (.md)"
                                            >
                                                <Download size={12} /> .MD
                                            </button>

                                            <button
                                                onClick={() => setMoveModalPage(activePage)}
                                                className="flex items-center gap-1 px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 text-[10px] font-bold uppercase text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                                                title="Déplacer vers un autre dossier"
                                            >
                                                <FolderInput size={12} />
                                            </button>
                                        </div>
                                    </div>
                                }
                            />
                        </div>

                        {/* BARRE D'ÉTAT BASSE BRUTE */}
                        {!isZenMode && (
                            <div className="px-5 py-2 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-zinc-500 shrink-0">
                                <div className="flex items-center gap-4">
                                    <span>{activeMetrics.words} mot{activeMetrics.words > 1 ? 's' : ''}</span>
                                    <span>{activeMetrics.chars} car.</span>
                                    {activeMetrics.readMin > 0 && (
                                        <span className="flex items-center gap-1"><Clock size={11} /> ~{activeMetrics.readMin} min de lecture</span>
                                    )}
                                </div>
                                <div className="flex items-center gap-3">
                                    <button
                                        onClick={() => handlePrint(activePage.content, activePage.title)}
                                        className="flex items-center gap-1 hover:text-zinc-900 dark:hover:text-white"
                                    >
                                        <Printer size={11} /> PDF / Imprimer
                                    </button>
                                    <button
                                        onClick={flushPendingSave}
                                        className="flex items-center gap-1 hover:text-zinc-900 dark:hover:text-white"
                                        title="Sauvegarder maintenant (Ctrl+S)"
                                    >
                                        <Save size={11} />
                                        <span className={saveState === 'error' ? 'text-rose-500 font-bold' : saveState === 'saving' ? 'text-zinc-400' : 'text-emerald-500 font-bold'}>
                                            {saveState === 'saving' ? 'ENREGISTREMENT...' : saveState === 'error' ? 'ERREUR SYNC' : saveState === 'saved' ? 'SYNC OK' : 'PRÊT'}
                                        </span>
                                    </button>
                                    {saveState === 'error' && <AlertCircle size={12} className="text-rose-500" />}
                                </div>
                            </div>
                        )}
                    </ErrorBoundary>
                ) : (
                    /* VUE DOSSIER QUAND AUCUN DOCUMENT N'EST OUVERT */
                    <div className="flex-1 overflow-y-auto p-6 md:p-8 custom-scrollbar">
                        <div className="max-w-4xl mx-auto space-y-6">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-4">
                                <div>
                                    <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                                        {breadcrumbs.map(b => b.name).join(' / ')}
                                    </div>
                                    <h2 className="text-xl font-black text-zinc-900 dark:text-white mt-0.5">
                                        {currentFolder?.name || 'Dossier'}
                                    </h2>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={() => openCreateFolderModal('create-sub')}
                                        className="px-3 py-2 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-lg text-xs font-mono font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5"
                                    >
                                        <FolderPlus size={14} /> Nouveau dossier
                                    </button>
                                    <button
                                        onClick={() => createPage()}
                                        className="px-4 py-2 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-lg text-xs font-mono font-bold flex items-center gap-1.5"
                                    >
                                        <Plus size={14} /> Nouveau document
                                    </button>
                                </div>
                            </div>

                            {subFoldersInCurrent.length > 0 && (
                                <div className="space-y-2">
                                    <h3 className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                                        Sous-dossiers ({subFoldersInCurrent.length})
                                    </h3>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                                        {subFoldersInCurrent.map(sf => (
                                            <div
                                                key={sf.id}
                                                onClick={() => navigateToFolder(sf.id)}
                                                className="flex items-center justify-between px-3.5 py-2.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 rounded-xl cursor-pointer transition-colors"
                                            >
                                                <div className="flex items-center gap-2.5 truncate">
                                                    <Folder size={15} className="text-zinc-500 shrink-0" />
                                                    <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200 truncate">{sf.name}</span>
                                                </div>
                                                <ChevronRight size={14} className="text-zinc-400 shrink-0" />
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="space-y-2">
                                <h3 className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                                    Documents ({pagesInCurrent.length})
                                </h3>
                                {pagesInCurrent.length === 0 ? (
                                    <div className="p-10 text-center bg-white dark:bg-[#111113] border border-dashed border-zinc-300 dark:border-zinc-800 rounded-xl space-y-3">
                                        <FileText size={32} className="mx-auto text-zinc-300 dark:text-zinc-700" />
                                        <p className="text-xs font-mono text-zinc-500">Aucun document dans ce dossier.</p>
                                        <button
                                            onClick={() => createPage()}
                                            className="px-4 py-2 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-lg text-xs font-mono font-bold inline-flex items-center gap-1.5"
                                        >
                                            <Plus size={14} /> Créer le premier document
                                        </button>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        {pagesInCurrent.map(page => {
                                            const plain = stripHtml(page.content);
                                            const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
                                            return (
                                                <div
                                                    key={page.id}
                                                    onClick={() => selectPage(page.id)}
                                                    className="p-4 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 rounded-xl cursor-pointer transition-colors flex flex-col justify-between gap-3"
                                                >
                                                    <div>
                                                        <div className="flex items-center justify-between gap-2">
                                                            <span className="font-bold text-sm text-zinc-900 dark:text-white truncate">{page.title || 'Sans titre'}</span>
                                                            {isPageFavorite(page.id) && <Star size={12} className="text-amber-500 fill-amber-500 shrink-0" />}
                                                        </div>
                                                        <p className="text-xs text-zinc-500 mt-1 line-clamp-2">
                                                            {plain || 'Document vierge'}
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
                                                        <span>{words} mot{words > 1 ? 's' : ''}</span>
                                                        <span>{formatDateShort(page.updated_at || page.created_at)}</span>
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

            {renderFolderModal()}
            {renderShareModal()}
            {renderMoveModal()}
        </div>
    );
}
