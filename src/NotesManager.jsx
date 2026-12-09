import { useState, useEffect, useRef, useMemo } from 'react';
import {
    Plus, X, Trash2, Pin, Link as LinkIcon, StickyNote,
    Edit2, Check, Search, Copy, Download, CheckSquare,
    Square, LayoutGrid, List, Maximize2, Clock, ChevronDown,
    Hash, ListTodo, CopyPlus, AlertCircle, Eye, EyeOff
} from 'lucide-react';
import { supabase } from './supabaseClient';

const NOTE_COLORS = [
    {
        id: 'bg-gray-100',
        label: 'Neutre',
        dot: 'bg-zinc-400',
        leftBorder: 'border-l-zinc-400 dark:border-l-zinc-500',
        badge: 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
    },
    {
        id: 'bg-yellow-100',
        label: 'Ambre',
        dot: 'bg-amber-500',
        leftBorder: 'border-l-amber-500',
        badge: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30',
    },
    {
        id: 'bg-blue-100',
        label: 'Bleu',
        dot: 'bg-sky-500',
        leftBorder: 'border-l-sky-500',
        badge: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30',
    },
    {
        id: 'bg-green-100',
        label: 'Émeraude',
        dot: 'bg-emerald-500',
        leftBorder: 'border-l-emerald-500',
        badge: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
    },
    {
        id: 'bg-red-100',
        label: 'Rubis',
        dot: 'bg-rose-500',
        leftBorder: 'border-l-rose-500',
        badge: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30',
    },
    {
        id: 'bg-purple-100',
        label: 'Violet',
        dot: 'bg-violet-500',
        leftBorder: 'border-l-violet-500',
        badge: 'bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/30',
    },
];

const COLOR_MAP = Object.fromEntries(NOTE_COLORS.map(c => [c.id, c]));

const getColorMeta = (colorId) => COLOR_MAP[colorId] || NOTE_COLORS[0];

const CHECKLIST_REGEX = /^(\s*(?:[-*]\s+)?)\[( |x|X)\]\s+(.*)$/;

const extractTags = (text) => {
    if (!text) return [];
    const matches = text.match(/#[a-zA-ZÀ-ÿ0-9_-]{2,28}/g) || [];
    const seen = new Set();
    const out = [];
    matches.forEach(tag => {
        const lower = tag.toLowerCase();
        if (!seen.has(lower)) {
            seen.add(lower);
            out.push(lower);
        }
    });
    return out;
};

const getChecklistStats = (content) => {
    if (!content) return { total: 0, done: 0 };
    const lines = content.split('\n');
    let total = 0;
    let done = 0;
    lines.forEach(line => {
        const m = line.match(CHECKLIST_REGEX);
        if (m) {
            total += 1;
            if (m[2].toLowerCase() === 'x') done += 1;
        }
    });
    return { total, done };
};

const toggleChecklistLine = (content, lineIndex) => {
    const lines = (content || '').split('\n');
    if (lineIndex < 0 || lineIndex >= lines.length) return content;
    const match = lines[lineIndex].match(CHECKLIST_REGEX);
    if (!match) return content;
    const prefix = match[1] || '- ';
    const nextMark = match[2].toLowerCase() === 'x' ? ' ' : 'x';
    lines[lineIndex] = `${prefix}[${nextMark}] ${match[3]}`;
    return lines.join('\n');
};

const countWords = (text) => {
    if (!text || !text.trim()) return 0;
    return text.trim().split(/\s+/).length;
};

const formatDateShort = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
};

const formatNowStamp = () => {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    return `[${dd}/${mm} ${hh}:${min}]`;
};

const mapNoteForDB = (note, userId) => ({
    id: note.id,
    user_id: note.user_id || userId,
    title: note.title,
    content: note.content,
    color: note.color,
    is_pinned: Boolean(note.isPinned),
    linked_project_id: note.linkedProjectId || null,
    created_at: note.created_at || new Date().toISOString(),
});

const downloadTextFile = (filename, content) => {
    const blob = new Blob([content || ''], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
};

export default function NotesManager({ data, updateData }) {
    const currentUserId = data?.profile?.id;
    const currentEmail = (data?.profile?.email || '').trim().toLowerCase();

    // --- BROUILLON RAPIDE (SCRATCHPAD) ---
    const [mainNote, setMainNote] = useState(data?.mainNote || '');
    const [mainSyncState, setMainSyncState] = useState('idle'); // 'idle' | 'saving' | 'saved'
    const [copiedMain, setCopiedMain] = useState(false);
    const [confirmClearMain, setConfirmClearMain] = useState(false);

    const dirtyMainRef = useRef(false);
    const mainTextRef = useRef(data?.mainNote || '');
    const mainTimerRef = useRef(null);
    const mainTextareaRef = useRef(null);
    const latestDataRef = useRef(data);
    latestDataRef.current = data;

    // --- COMPOSITEUR / EDITION ---
    const [isComposerOpen, setIsComposerOpen] = useState(false);
    const [editingNoteId, setEditingNoteId] = useState(null);
    const [draftTitle, setDraftTitle] = useState('');
    const [draftContent, setDraftContent] = useState('');
    const [draftColor, setDraftColor] = useState('bg-gray-100');
    const [draftProjectId, setDraftProjectId] = useState('');
    const [draftPinned, setDraftPinned] = useState(false);
    const [showPreview, setShowPreview] = useState(false);
    const [projectDropdownOpen, setProjectDropdownOpen] = useState(false);

    const contentTextareaRef = useRef(null);
    const titleInputRef = useRef(null);
    const projectDropdownRef = useRef(null);

    // --- FILTRES, TRI, RECHERCHE & MODALE ---
    const [searchQuery, setSearchQuery] = useState('');
    const [scopeFilter, setScopeFilter] = useState('all'); // 'all' | 'pinned' | 'linked' | 'unlinked' | 'checklist'
    const [colorFilter, setColorFilter] = useState('all');
    const [projectFilter, setProjectFilter] = useState('all');
    const [filterProjectMenuOpen, setFilterProjectMenuOpen] = useState(false);
    const [selectedTag, setSelectedTag] = useState('');
    const [sortBy, setSortBy] = useState('recent'); // 'recent' | 'oldest' | 'alpha' | 'project'
    const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
    const [readingNoteId, setReadingNoteId] = useState(null);
    const [deletingNoteId, setDeletingNoteId] = useState(null);
    const [copiedNoteId, setCopiedNoteId] = useState(null);
    const [statusNotice, setStatusNotice] = useState(null);

    const filterProjectDropdownRef = useRef(null);
    const composerRef = useRef(null);

    // Sync externe non-dirty du brouillon principal
    useEffect(() => {
        if (!dirtyMainRef.current && (data?.mainNote || '') !== mainTextRef.current) {
            const incoming = data?.mainNote || '';
            mainTextRef.current = incoming;
            setMainNote(incoming);
        }
    }, [data?.mainNote]);

    // DeepLink depuis GlobalSearch, Dashboard ou NotificationCenter
    useEffect(() => {
        const applyDeepLink = (raw = null) => {
            try {
                const parsed = raw || JSON.parse(localStorage.getItem('pendingDeepLink') || 'null');
                if (!parsed || parsed.type !== 'note') return;
                if (parsed.timestamp && Date.now() - parsed.timestamp > 15000) {
                    localStorage.removeItem('pendingDeepLink');
                    return;
                }
                if (parsed.itemId) {
                    setReadingNoteId(parsed.itemId);
                }
                localStorage.removeItem('pendingDeepLink');
            } catch {
                // ignore malformed pendingDeepLink
            }
        };

        applyDeepLink();
        const onDeepLinkEvt = (e) => applyDeepLink(e?.detail || null);
        window.addEventListener('alife:deeplink', onDeepLinkEvt);
        return () => window.removeEventListener('alife:deeplink', onDeepLinkEvt);
    }, []);

    // Fermeture dropdowns au clic extérieur & Escape
    useEffect(() => {
        const onDocClick = (e) => {
            if (projectDropdownRef.current && !projectDropdownRef.current.contains(e.target)) {
                setProjectDropdownOpen(false);
            }
            if (filterProjectDropdownRef.current && !filterProjectDropdownRef.current.contains(e.target)) {
                setFilterProjectMenuOpen(false);
            }
        };
        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                if (readingNoteId) setReadingNoteId(null);
                else if (projectDropdownOpen) setProjectDropdownOpen(false);
                else if (filterProjectMenuOpen) setFilterProjectMenuOpen(false);
                else if (editingNoteId || isComposerOpen) cancelComposer();
            }
        };
        document.addEventListener('mousedown', onDocClick);
        window.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('mousedown', onDocClick);
            window.removeEventListener('keydown', onKeyDown);
        };
    }, [readingNoteId, projectDropdownOpen, filterProjectMenuOpen, editingNoteId, isComposerOpen]);

    const commitData = (nextData, dbReq = null) => {
        latestDataRef.current = nextData;
        updateData(nextData, dbReq);
    };

    // Flush brouillon au démontage (naviguer hors Bloc-notes ne perd rien et n'écrase pas data.notes)
    const flushMainNote = (isUnmount = false) => {
        if (mainTimerRef.current) {
            clearTimeout(mainTimerRef.current);
            mainTimerRef.current = null;
        }
        if (!dirtyMainRef.current) return;
        dirtyMainRef.current = false;
        const text = mainTextRef.current;
        const latest = latestDataRef.current;
        const nextSettings = { ...(latest?.settings || {}), mainNote: text };
        const nextData = { ...latest, mainNote: text, settings: nextSettings };

        commitData(nextData);

        if (isUnmount) {
            if (latest?.profile?.id) {
                supabase.from('profiles').update({ settings: nextSettings }).eq('id', latest.profile.id).then(({ error }) => {
                    if (error) console.error('Erreur flush brouillon:', error);
                });
            }
            return;
        }

        setMainSyncState('saved');
        setTimeout(() => setMainSyncState(prev => (prev === 'saved' ? 'idle' : prev)), 1500);
    };

    useEffect(() => {
        return () => {
            flushMainNote(true);
        };
    }, []);

    // Données accessibles filtrées strictement
    const ownNotes = useMemo(() => {
        const raw = Array.isArray(data?.notes) ? data.notes : [];
        return raw.filter(n => n && (!n.user_id || !currentUserId || n.user_id === currentUserId));
    }, [data?.notes, currentUserId]);

    const accessibleProjects = useMemo(() => {
        const shares = new Set(
            (data?.project_shares || [])
                .filter(s => s.user_email?.trim().toLowerCase() === currentEmail)
                .map(s => String(s.project_id))
        );
        const raw = Array.isArray(data?.projects) ? data.projects : [];
        return raw
            .filter(p => p && (!p.user_id || !currentUserId || p.user_id === currentUserId || shares.has(String(p.id))))
            .sort((a, b) => (a.title || '').localeCompare(b.title || '', 'fr'));
    }, [data?.projects, data?.project_shares, currentUserId, currentEmail]);

    const projectById = useMemo(() => {
        return Object.fromEntries(accessibleProjects.map(p => [String(p.id), p]));
    }, [accessibleProjects]);

    const allTags = useMemo(() => {
        const counts = new Map();
        ownNotes.forEach(n => {
            extractTags(`${n.title || ''}\n${n.content || ''}`).forEach(tag => {
                counts.set(tag, (counts.get(tag) || 0) + 1);
            });
        });
        return [...counts.entries()]
            .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
            .slice(0, 12);
    }, [ownNotes]);

    const stats = useMemo(() => {
        const total = ownNotes.length;
        const pinned = ownNotes.filter(n => n.isPinned).length;
        const linked = ownNotes.filter(n => n.linkedProjectId && projectById[String(n.linkedProjectId)]).length;
        return { total, pinned, linked, draftWords: countWords(mainNote) };
    }, [ownNotes, projectById, mainNote]);

    const filteredSortedNotes = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const next = ownNotes.filter(n => {
            const hasValidProj = Boolean(n.linkedProjectId && projectById[String(n.linkedProjectId)]);
            if (scopeFilter === 'pinned' && !n.isPinned) return false;
            if (scopeFilter === 'linked' && !hasValidProj) return false;
            if (scopeFilter === 'unlinked' && hasValidProj) return false;
            if (scopeFilter === 'checklist' && getChecklistStats(n.content).total === 0) return false;

            if (colorFilter !== 'all' && (n.color || 'bg-gray-100') !== colorFilter) return false;
            if (projectFilter !== 'all' && String(n.linkedProjectId || '') !== String(projectFilter)) return false;

            if (selectedTag) {
                const tags = extractTags(`${n.title || ''}\n${n.content || ''}`);
                if (!tags.includes(selectedTag)) return false;
            }

            if (q) {
                const projTitle = projectById[String(n.linkedProjectId)]?.title || '';
                const haystack = `${n.title || ''} ${n.content || ''} ${projTitle}`.toLowerCase();
                if (!haystack.includes(q)) return false;
            }
            return true;
        });

        next.sort((a, b) => {
            if (Boolean(b.isPinned) !== Boolean(a.isPinned)) return b.isPinned ? 1 : -1;
            if (sortBy === 'alpha') {
                return (a.title || '').localeCompare(b.title || '', 'fr');
            }
            if (sortBy === 'project') {
                const pa = projectById[String(a.linkedProjectId)]?.title || 'zzz';
                const pb = projectById[String(b.linkedProjectId)]?.title || 'zzz';
                const cmp = pa.localeCompare(pb, 'fr');
                if (cmp !== 0) return cmp;
            }
            const da = new Date(a.created_at || a.id || 0).getTime();
            const db = new Date(b.created_at || b.id || 0).getTime();
            return sortBy === 'oldest' ? da - db : db - da;
        });
        return next;
    }, [ownNotes, scopeFilter, colorFilter, projectFilter, selectedTag, searchQuery, sortBy, projectById]);

    const readingNote = ownNotes.find(n => String(n.id) === String(readingNoteId)) || null;

    // --- HELPERS ACTION ---
    const notify = (msg) => {
        setStatusNotice(msg);
        setTimeout(() => setStatusNotice(prev => (prev === msg ? null : prev)), 2500);
    };

    const handleMainNoteChange = (val) => {
        setMainNote(val);
        mainTextRef.current = val;
        dirtyMainRef.current = true;
        setMainSyncState('saving');
        setConfirmClearMain(false);
        if (mainTimerRef.current) clearTimeout(mainTimerRef.current);
        mainTimerRef.current = setTimeout(() => {
            flushMainNote(false);
        }, 700);
    };

    const insertIntoTextarea = (ref, value, setter, snippet) => {
        const el = ref.current;
        if (!el) {
            setter((value ? `${value}\n` : '') + snippet);
            return;
        }
        const start = el.selectionStart ?? value.length;
        const end = el.selectionEnd ?? value.length;
        const prefix = value.slice(0, start);
        const suffix = value.slice(end);
        const needsNewline = prefix.length > 0 && !prefix.endsWith('\n') && snippet.startsWith('- ');
        const textToInsert = `${needsNewline ? '\n' : ''}${snippet}`;
        const next = `${prefix}${textToInsert}${suffix}`;
        setter(next);
        requestAnimationFrame(() => {
            el.focus();
            const pos = prefix.length + textToInsert.length;
            el.setSelectionRange(pos, pos);
        });
    };

    const convertMainToNote = () => {
        const raw = mainNote.trim();
        if (!raw) return;
        const lines = raw.split('\n');
        const firstNonEmptyIdx = lines.findIndex(l => l.trim().length > 0);
        const firstLine = firstNonEmptyIdx >= 0 ? lines[firstNonEmptyIdx].trim() : '';
        const remainingLines = firstNonEmptyIdx >= 0 ? lines.slice(firstNonEmptyIdx + 1).join('\n').trim() : '';

        const title = firstLine.length <= 70 ? firstLine : `Brouillon · ${formatDateShort(new Date().toISOString())}`;
        const content = remainingLines || (firstLine.length > 70 ? raw : '');

        const newNote = {
            id: Date.now(),
            user_id: currentUserId,
            title: title || 'Note rapide',
            content,
            color: 'bg-gray-100',
            isPinned: false,
            linkedProjectId: null,
            created_at: new Date().toISOString(),
        };

        const latest = latestDataRef.current;
        commitData(
            { ...latest, notes: [newNote, ...(latest?.notes || [])] },
            { table: 'notes', action: 'insert', data: mapNoteForDB(newNote, currentUserId) }
        );
        notify('Brouillon converti en note structurée.');
    };

    const openNewComposer = (presetContent = '') => {
        setEditingNoteId(null);
        setDraftTitle('');
        setDraftContent(presetContent);
        setDraftColor('bg-gray-100');
        setDraftProjectId(projectFilter !== 'all' ? projectFilter : '');
        setDraftPinned(false);
        setShowPreview(false);
        setProjectDropdownOpen(false);
        setIsComposerOpen(true);
        requestAnimationFrame(() => titleInputRef.current?.focus());
    };

    const startEditing = (note) => {
        setReadingNoteId(null);
        setEditingNoteId(note.id);
        setDraftTitle(note.title || '');
        setDraftContent(note.content || '');
        setDraftColor(note.color || 'bg-gray-100');
        setDraftProjectId(note.linkedProjectId ? String(note.linkedProjectId) : '');
        setDraftPinned(Boolean(note.isPinned));
        setShowPreview(false);
        setProjectDropdownOpen(false);
        setIsComposerOpen(true);
        requestAnimationFrame(() => {
            composerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            titleInputRef.current?.focus();
        });
    };

    const cancelComposer = () => {
        setEditingNoteId(null);
        setIsComposerOpen(false);
        setDraftTitle('');
        setDraftContent('');
        setDraftColor('bg-gray-100');
        setDraftProjectId('');
        setDraftPinned(false);
        setShowPreview(false);
        setProjectDropdownOpen(false);
    };

    const handleSaveNote = () => {
        if (!draftTitle.trim() && !draftContent.trim()) return;
        const latest = latestDataRef.current;
        const currentNotes = Array.isArray(latest?.notes) ? latest.notes : [];

        if (editingNoteId) {
            const target = currentNotes.find(n => String(n.id) === String(editingNoteId));
            if (!target) {
                cancelComposer();
                return;
            }
            const updatedNote = {
                ...target,
                title: draftTitle.trim() || 'Note sans titre',
                content: draftContent,
                color: draftColor,
                isPinned: draftPinned,
                linkedProjectId: draftProjectId || null,
            };
            const nextNotes = currentNotes.map(n => (String(n.id) === String(editingNoteId) ? updatedNote : n));
            commitData(
                { ...latest, notes: nextNotes },
                {
                    table: 'notes',
                    id: updatedNote.id,
                    action: 'update',
                    data: {
                        title: updatedNote.title,
                        content: updatedNote.content,
                        color: updatedNote.color,
                        is_pinned: updatedNote.isPinned,
                        linked_project_id: updatedNote.linkedProjectId,
                    },
                }
            );
            notify('Note mise à jour.');
        } else {
            const newNote = {
                id: Date.now(),
                user_id: currentUserId,
                title: draftTitle.trim() || 'Note sans titre',
                content: draftContent,
                color: draftColor,
                isPinned: draftPinned,
                linkedProjectId: draftProjectId || null,
                created_at: new Date().toISOString(),
            };
            commitData(
                { ...latest, notes: [newNote, ...currentNotes] },
                { table: 'notes', action: 'insert', data: mapNoteForDB(newNote, currentUserId) }
            );
            notify('Note créée.');
        }

        cancelComposer();
    };

    const togglePin = (note) => {
        const latest = latestDataRef.current;
        const nextPinned = !note.isPinned;
        const nextNotes = (latest?.notes || []).map(n => (n.id === note.id ? { ...n, isPinned: nextPinned } : n));
        commitData(
            { ...latest, notes: nextNotes },
            { table: 'notes', id: note.id, action: 'update', data: { is_pinned: nextPinned } }
        );
    };

    const duplicateNote = (note) => {
        const latest = latestDataRef.current;
        const copy = {
            id: Date.now(),
            user_id: currentUserId,
            title: `${note.title || 'Note'} (copie)`,
            content: note.content || '',
            color: note.color || 'bg-gray-100',
            isPinned: false,
            linkedProjectId: note.linkedProjectId || null,
            created_at: new Date().toISOString(),
        };
        commitData(
            { ...latest, notes: [copy, ...(latest?.notes || [])] },
            { table: 'notes', action: 'insert', data: mapNoteForDB(copy, currentUserId) }
        );
        notify('Note dupliquée.');
    };

    const sendNoteToTodo = (note) => {
        const latest = latestDataRef.current;
        const taskText = note.title && note.title !== 'Note sans titre'
            ? note.title
            : (note.content || '').split('\n')[0].slice(0, 120) || 'Tâche depuis Bloc-notes';

        const newTodo = {
            id: Date.now(),
            user_id: currentUserId,
            text: taskText,
            completed: false,
            status: 'todo',
            priority: 'medium',
            deadline: null,
            scheduled_date: null,
            list_id: 'default',
            listId: 'default',
        };
        commitData(
            { ...latest, todos: [newTodo, ...(latest?.todos || [])] },
            { table: 'todos', action: 'insert', data: newTodo }
        );
        notify(`Ajouté à To-Do : "${taskText}"`);
    };

    const handleChecklistToggle = (note, lineIdx) => {
        const nextContent = toggleChecklistLine(note.content, lineIdx);
        if (nextContent === note.content) return;
        const latest = latestDataRef.current;
        const nextNotes = (latest?.notes || []).map(n => (n.id === note.id ? { ...n, content: nextContent } : n));
        commitData(
            { ...latest, notes: nextNotes },
            { table: 'notes', id: note.id, action: 'update', data: { content: nextContent } }
        );
    };

    const confirmDeleteNote = (id) => {
        const latest = latestDataRef.current;
        const nextNotes = (latest?.notes || []).filter(n => n.id !== id);
        if (String(editingNoteId) === String(id)) cancelComposer();
        if (String(readingNoteId) === String(id)) setReadingNoteId(null);
        setDeletingNoteId(null);
        commitData(
            { ...latest, notes: nextNotes },
            { table: 'notes', id, action: 'delete' }
        );
        notify('Note supprimée.');
    };

    const copyText = (text, targetId = null) => {
        if (!navigator.clipboard) return;
        navigator.clipboard.writeText(text || '').then(() => {
            if (targetId === 'main') {
                setCopiedMain(true);
                setTimeout(() => setCopiedMain(false), 1500);
            } else if (targetId) {
                setCopiedNoteId(targetId);
                setTimeout(() => setCopiedNoteId(prev => (prev === targetId ? null : prev)), 1500);
            }
        });
    };

    // Rendu contenu structuré (checklists interactives + séparateurs + tags)
    const renderStructuredContent = (note, { maxLines = 10, interactive = true } = {}) => {
        const lines = (note.content || '').split('\n');
        const visibleLines = maxLines ? lines.slice(0, maxLines) : lines;
        const truncated = maxLines && lines.length > maxLines;

        return (
            <div className="space-y-1.5 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300 break-words">
                {visibleLines.map((line, idx) => {
                    const checkMatch = line.match(CHECKLIST_REGEX);
                    if (checkMatch) {
                        const checked = checkMatch[2].toLowerCase() === 'x';
                        return (
                            <div
                                key={idx}
                                onClick={(e) => {
                                    if (!interactive) return;
                                    e.stopPropagation();
                                    handleChecklistToggle(note, idx);
                                }}
                                className={`flex items-start gap-2 rounded py-0.5 ${interactive ? 'cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-900 px-1 -mx-1' : ''}`}
                            >
                                {checked ? (
                                    <CheckSquare size={14} className="text-emerald-500 shrink-0 mt-0.5" />
                                ) : (
                                    <Square size={14} className="text-zinc-400 shrink-0 mt-0.5" />
                                )}
                                <span className={checked ? 'line-through text-zinc-400 dark:text-zinc-500' : 'text-zinc-800 dark:text-zinc-200'}>
                                    {checkMatch[3]}
                                </span>
                            </div>
                        );
                    }
                    if (line.trim() === '---') {
                        return <hr key={idx} className="border-zinc-200 dark:border-zinc-800 my-1.5" />;
                    }
                    if (!line.trim()) {
                        return <div key={idx} className="h-1.5" />;
                    }
                    return (
                        <p key={idx} className="whitespace-pre-wrap">
                            {line}
                        </p>
                    );
                })}
                {truncated && (
                    <p className="text-[10px] font-mono text-zinc-400 pt-1">
                        + {lines.length - maxLines} ligne{lines.length - maxLines > 1 ? 's' : ''} (cliquer pour lire)
                    </p>
                )}
            </div>
        );
    };

    const inputClass = 'w-full px-3.5 py-2.5 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg outline-none focus:border-zinc-500 text-zinc-900 dark:text-white placeholder:text-zinc-400 text-sm transition-colors';

    return (
        <div className="fade-in pb-24 md:pb-20 p-6 md:p-8 w-full max-w-[1920px] mx-auto space-y-6">
            {/* MODALE LECTURE / FOCUS NOTE */}
            {readingNote && (() => {
                const colorMeta = getColorMeta(readingNote.color);
                const linkedProj = projectById[String(readingNote.linkedProjectId)];
                const tags = extractTags(`${readingNote.title || ''}\n${readingNote.content || ''}`);
                const checkStats = getChecklistStats(readingNote.content);

                return (
                    <div
                        className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
                        onClick={() => setReadingNoteId(null)}
                    >
                        <div
                            onClick={(e) => e.stopPropagation()}
                            className={`bg-white dark:bg-[#111113] w-full max-w-3xl max-h-[88vh] rounded-xl border border-zinc-200 dark:border-zinc-800 border-l-4 ${colorMeta.leftBorder} shadow-2xl flex flex-col overflow-hidden`}
                        >
                            <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-4">
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2 mb-1.5 font-mono text-[10px]">
                                        <span className={`px-2 py-0.5 rounded border uppercase font-bold ${colorMeta.badge}`}>
                                            {colorMeta.label}
                                        </span>
                                        {readingNote.isPinned && (
                                            <span className="px-2 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 font-bold uppercase flex items-center gap-1">
                                                <Pin size={10} className="fill-current" /> Épinglée
                                            </span>
                                        )}
                                        <span className="text-zinc-400">{formatDateShort(readingNote.created_at)}</span>
                                        {linkedProj && (
                                            <span className="px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-zinc-600 dark:text-zinc-300 flex items-center gap-1">
                                                <LinkIcon size={10} /> {linkedProj.title}
                                            </span>
                                        )}
                                    </div>
                                    <h3 className="text-xl font-black text-zinc-900 dark:text-white leading-tight break-words">
                                        {readingNote.title || 'Note sans titre'}
                                    </h3>
                                </div>
                                <button
                                    onClick={() => setReadingNoteId(null)}
                                    className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-zinc-500 hover:text-zinc-900 dark:hover:text-white shrink-0"
                                >
                                    <X size={16} />
                                </button>
                            </div>

                            <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-4">
                                {checkStats.total > 0 && (
                                    <div className="p-3 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4">
                                        <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                                            Checklist · {checkStats.done}/{checkStats.total}
                                        </span>
                                        <div className="flex-1 h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                                            <div
                                                className="h-full bg-emerald-500 transition-all duration-300"
                                                style={{ width: `${Math.round((checkStats.done / checkStats.total) * 100)}%` }}
                                            />
                                        </div>
                                    </div>
                                )}

                                {readingNote.content?.trim() ? (
                                    renderStructuredContent(readingNote, { maxLines: null, interactive: true })
                                ) : (
                                    <p className="text-xs font-mono text-zinc-400 italic">Contenu vide.</p>
                                )}

                                {tags.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                                        {tags.map(t => (
                                            <button
                                                key={t}
                                                onClick={() => { setSelectedTag(t); setReadingNoteId(null); }}
                                                className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono text-zinc-600 dark:text-zinc-300 hover:border-zinc-400"
                                            >
                                                {t}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="px-6 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[10px] font-mono text-zinc-500">
                                    {countWords(readingNote.content)} mots · {(readingNote.content || '').length} car.
                                </span>
                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        onClick={() => togglePin(readingNote)}
                                        className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-mono text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 flex items-center gap-1.5"
                                    >
                                        <Pin size={13} className={readingNote.isPinned ? 'fill-current text-zinc-900 dark:text-white' : ''} />
                                        {readingNote.isPinned ? 'Détacher' : 'Épingler'}
                                    </button>
                                    <button
                                        onClick={() => copyText(`${readingNote.title}\n\n${readingNote.content || ''}`, readingNote.id)}
                                        className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-mono text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 flex items-center gap-1.5"
                                    >
                                        {copiedNoteId === readingNote.id ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                                        {copiedNoteId === readingNote.id ? 'Copié' : 'Copier'}
                                    </button>
                                    <button
                                        onClick={() => downloadTextFile(`${(readingNote.title || 'note').toLowerCase().replace(/[^a-z0-9]+/gi, '-')}.md`, `# ${readingNote.title}\n\n${readingNote.content || ''}`)}
                                        className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-mono text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 flex items-center gap-1.5"
                                    >
                                        <Download size={13} /> .md
                                    </button>
                                    <button
                                        onClick={() => sendNoteToTodo(readingNote)}
                                        className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-mono text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 flex items-center gap-1.5"
                                    >
                                        <ListTodo size={13} /> Vers To-Do
                                    </button>
                                    <button
                                        onClick={() => startEditing(readingNote)}
                                        className="px-3.5 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold hover:opacity-90 flex items-center gap-1.5"
                                    >
                                        <Edit2 size={13} /> Modifier
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* EN-TÊTE + KPIs */}
            <div className="flex flex-wrap justify-between items-center gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
                <div>
                    <h2 className="text-2xl font-black tracking-tight text-zinc-900 dark:text-white flex items-center gap-2.5">
                        <StickyNote size={22} /> Bloc-notes
                    </h2>
                    <p className="text-xs font-mono text-zinc-500 mt-1">
                        Brouillon instantané, notes structurées, checklists interactives et liaison projets
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    <div className="flex items-center bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg p-0.5">
                        <button
                            onClick={() => setViewMode('grid')}
                            className={`p-1.5 rounded ${viewMode === 'grid' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-400 hover:text-zinc-900 dark:hover:text-white'}`}
                            title="Vue grille"
                        >
                            <LayoutGrid size={15} />
                        </button>
                        <button
                            onClick={() => setViewMode('list')}
                            className={`p-1.5 rounded ${viewMode === 'list' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-400 hover:text-zinc-900 dark:hover:text-white'}`}
                            title="Vue liste compacte"
                        >
                            <List size={15} />
                        </button>
                    </div>

                    <button
                        onClick={() => openNewComposer('')}
                        className="px-4 py-2.5 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-lg text-xs font-mono font-bold flex items-center gap-2 hover:opacity-90"
                    >
                        <Plus size={15} /> Nouvelle note
                    </button>
                </div>
            </div>

            {statusNotice && (
                <div className="flex items-center justify-between gap-3 px-4 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#111113] text-xs font-mono text-zinc-700 dark:text-zinc-200">
                    <span className="flex items-center gap-2"><AlertCircle size={14} className="text-emerald-500" /> {statusNotice}</span>
                    <button onClick={() => setStatusNotice(null)} className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white"><X size={14} /></button>
                </div>
            )}

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white dark:bg-[#111113] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Total Notes</span>
                    <p className="text-2xl font-black font-mono text-zinc-900 dark:text-white mt-1">{stats.total}</p>
                </div>
                <div className="bg-white dark:bg-[#111113] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Épinglées Dashboard</span>
                    <p className="text-2xl font-black font-mono text-zinc-900 dark:text-white mt-1">{stats.pinned}</p>
                </div>
                <div className="bg-white dark:bg-[#111113] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Liées à un Projet</span>
                    <p className="text-2xl font-black font-mono text-zinc-900 dark:text-white mt-1">{stats.linked}</p>
                </div>
                <div className="bg-white dark:bg-[#111113] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Brouillon Rapide</span>
                    <p className="text-2xl font-black font-mono text-zinc-900 dark:text-white mt-1">
                        {stats.draftWords} <span className="text-xs font-normal text-zinc-400">mots</span>
                    </p>
                </div>
            </div>

            {/* CORPS PRINCIPAL : BROUILLON + NOTES */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                {/* COLONNE GAUCHE : BROUILLON RAPIDE */}
                <div className="xl:col-span-4 xl:sticky xl:top-6 bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden flex flex-col">
                    <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <StickyNote size={15} className="text-zinc-500" />
                            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
                                Brouillon Rapide
                            </h3>
                        </div>
                        <span className={`text-[10px] font-mono uppercase ${mainSyncState === 'saving' ? 'text-amber-500' : mainSyncState === 'saved' ? 'text-emerald-500' : 'text-zinc-400'}`}>
                            {mainSyncState === 'saving' ? 'Sync...' : mainSyncState === 'saved' ? 'Sync OK' : 'Auto-save'}
                        </span>
                    </div>

                    {/* Barre outils rapide brouillon */}
                    <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex flex-wrap items-center gap-1 text-[10px] font-mono">
                        <button
                            type="button"
                            onClick={() => insertIntoTextarea(mainTextareaRef, mainNote, handleMainNoteChange, '- [ ] ')}
                            className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-zinc-600 dark:text-zinc-300 hover:border-zinc-400 flex items-center gap-1"
                            title="Insérer une case à cocher"
                        >
                            <CheckSquare size={11} /> Tâche
                        </button>
                        <button
                            type="button"
                            onClick={() => insertIntoTextarea(mainTextareaRef, mainNote, handleMainNoteChange, `${formatNowStamp()} `)}
                            className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-zinc-600 dark:text-zinc-300 hover:border-zinc-400 flex items-center gap-1"
                            title="Insérer date et heure"
                        >
                            <Clock size={11} /> Heure
                        </button>
                        <button
                            type="button"
                            onClick={() => copyText(mainNote, 'main')}
                            disabled={!mainNote.trim()}
                            className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-zinc-600 dark:text-zinc-300 hover:border-zinc-400 disabled:opacity-40 flex items-center gap-1"
                        >
                            {copiedMain ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                            {copiedMain ? 'Copié' : 'Copier'}
                        </button>
                        <button
                            type="button"
                            onClick={convertMainToNote}
                            disabled={!mainNote.trim()}
                            className="px-2 py-1 rounded bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-bold hover:opacity-90 disabled:opacity-40 flex items-center gap-1 ml-auto"
                            title="Créer une note depuis ce brouillon"
                        >
                            <Plus size={11} /> En note
                        </button>
                    </div>

                    <textarea
                        ref={mainTextareaRef}
                        value={mainNote}
                        onChange={(e) => handleMainNoteChange(e.target.value)}
                        onBlur={() => flushMainNote(false)}
                        className="w-full h-[280px] xl:h-[calc(100vh-370px)] min-h-[260px] p-4 bg-white dark:bg-[#111113] text-zinc-900 dark:text-zinc-100 outline-none resize-y text-sm leading-relaxed font-sans placeholder:text-zinc-400 custom-scrollbar"
                        placeholder="Zone de capture brute... Idées, comptes-rendus, pense-bêtes ou checklists (- [ ])."
                    />

                    <div className="px-4 py-2.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-between gap-2 text-[10px] font-mono text-zinc-500">
                        <span>
                            {countWords(mainNote)} mots · {(mainNote || '').split('\n').length} lignes
                        </span>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => downloadTextFile(`brouillon-${new Date().toISOString().slice(0, 10)}.md`, mainNote)}
                                disabled={!mainNote.trim()}
                                className="hover:text-zinc-900 dark:hover:text-white disabled:opacity-40 flex items-center gap-1"
                                title="Exporter en Markdown"
                            >
                                <Download size={11} /> .md
                            </button>
                            {mainNote.trim() && (
                                confirmClearMain ? (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            handleMainNoteChange('');
                                            setConfirmClearMain(false);
                                        }}
                                        className="px-2 py-0.5 rounded bg-rose-600 text-white font-bold"
                                    >
                                        Vider ?
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => setConfirmClearMain(true)}
                                        className="hover:text-rose-500 flex items-center gap-1"
                                    >
                                        <Trash2 size={11} /> Vider
                                    </button>
                                )
                            )}
                        </div>
                    </div>
                </div>

                {/* COLONNE DROITE : COMPOSITEUR + FILTRES + GRILLE */}
                <div className="xl:col-span-8 space-y-5">
                    {/* BARRE CAPTURE RAPIDE / FORMULAIRE COMPLET */}
                    <div ref={composerRef} className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800">
                        {!isComposerOpen && !editingNoteId ? (
                            <div className="p-3.5 flex flex-wrap items-center justify-between gap-2">
                                <button
                                    type="button"
                                    onClick={() => openNewComposer('')}
                                    className="flex-1 text-left px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-400 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors"
                                >
                                    Créer une nouvelle note structurée...
                                </button>
                                <button
                                    type="button"
                                    onClick={() => openNewComposer('- [ ] ')}
                                    className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs font-mono text-zinc-600 dark:text-zinc-300 hover:border-zinc-400 flex items-center gap-1.5"
                                >
                                    <CheckSquare size={14} /> Checklist
                                </button>
                            </div>
                        ) : (
                            <div className="p-5 space-y-4">
                                <div className="flex items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                                    <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white flex items-center gap-2">
                                        {editingNoteId ? <Edit2 size={14} /> : <Plus size={14} />}
                                        {editingNoteId ? 'Modifier la note' : 'Nouvelle note'}
                                    </h3>
                                    <button
                                        type="button"
                                        onClick={cancelComposer}
                                        className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-500 hover:text-rose-500 flex items-center gap-1"
                                    >
                                        <X size={13} /> Annuler
                                    </button>
                                </div>

                                <div className="flex flex-col md:flex-row gap-3">
                                    <input
                                        ref={titleInputRef}
                                        type="text"
                                        placeholder="Titre de la note..."
                                        value={draftTitle}
                                        onChange={(e) => setDraftTitle(e.target.value)}
                                        className={`${inputClass} font-bold text-base md:flex-1`}
                                    />
                                    <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800">
                                        {NOTE_COLORS.map(c => (
                                            <button
                                                key={c.id}
                                                type="button"
                                                onClick={() => setDraftColor(c.id)}
                                                className={`w-5 h-5 rounded-full ${c.dot} transition-transform ${draftColor === c.id ? 'ring-2 ring-offset-2 ring-zinc-900 dark:ring-white dark:ring-offset-[#09090b] scale-110' : 'opacity-70 hover:opacity-100'}`}
                                                title={c.label}
                                            />
                                        ))}
                                    </div>
                                </div>

                                {/* Barre d'insertion rapide */}
                                <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono">
                                    <div className="flex flex-wrap items-center gap-1">
                                        <button
                                            type="button"
                                            onClick={() => insertIntoTextarea(contentTextareaRef, draftContent, setDraftContent, '- [ ] ')}
                                            className="px-2 py-1 rounded bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400 flex items-center gap-1"
                                        >
                                            <CheckSquare size={11} /> Checklist
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => insertIntoTextarea(contentTextareaRef, draftContent, setDraftContent, '- ')}
                                            className="px-2 py-1 rounded bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400"
                                        >
                                            • Puce
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => insertIntoTextarea(contentTextareaRef, draftContent, setDraftContent, '\n---\n')}
                                            className="px-2 py-1 rounded bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400"
                                        >
                                            Séparateur
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => insertIntoTextarea(contentTextareaRef, draftContent, setDraftContent, `${formatNowStamp()} `)}
                                            className="px-2 py-1 rounded bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400 flex items-center gap-1"
                                        >
                                            <Clock size={11} /> Horodatage
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => insertIntoTextarea(contentTextareaRef, draftContent, setDraftContent, '#')}
                                            className="px-2 py-1 rounded bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400 flex items-center gap-1"
                                        >
                                            <Hash size={11} /> Tag
                                        </button>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setShowPreview(prev => !prev)}
                                        className={`px-2 py-1 rounded border flex items-center gap-1 ${showPreview ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white' : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                                    >
                                        {showPreview ? <EyeOff size={11} /> : <Eye size={11} />} Aperçu
                                    </button>
                                </div>

                                {showPreview ? (
                                    <div className="min-h-[140px] p-4 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800">
                                        {draftContent.trim()
                                            ? renderStructuredContent({ content: draftContent }, { maxLines: null, interactive: false })
                                            : <p className="text-xs font-mono text-zinc-400">Aucun contenu à prévisualiser.</p>}
                                    </div>
                                ) : (
                                    <textarea
                                        ref={contentTextareaRef}
                                        placeholder="Contenu de la note... Astuce : utilisez '- [ ] tâche' pour une checklist ou '#tag' pour classer."
                                        value={draftContent}
                                        onChange={(e) => setDraftContent(e.target.value)}
                                        onKeyDown={(e) => {
                                            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                                                e.preventDefault();
                                                handleSaveNote();
                                            }
                                        }}
                                        rows={6}
                                        className={`${inputClass} resize-y leading-relaxed`}
                                    />
                                )}

                                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        {/* Sélecteur Projet custom sans <select> natif */}
                                        <div ref={projectDropdownRef} className="relative">
                                            <button
                                                type="button"
                                                onClick={() => setProjectDropdownOpen(prev => !prev)}
                                                className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs font-mono text-zinc-700 dark:text-zinc-200 hover:border-zinc-400 flex items-center gap-2 min-w-[190px] justify-between"
                                            >
                                                <span className="flex items-center gap-1.5 truncate max-w-[180px]">
                                                    <LinkIcon size={12} className="text-zinc-400 shrink-0" />
                                                    {draftProjectId && projectById[draftProjectId]
                                                        ? projectById[draftProjectId].title
                                                        : 'Lier à un projet'}
                                                </span>
                                                <ChevronDown size={13} className="text-zinc-400 shrink-0" />
                                            </button>

                                            {projectDropdownOpen && (
                                                <div className="absolute left-0 mt-1.5 w-64 max-h-56 overflow-y-auto custom-scrollbar z-30 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg shadow-xl p-1 text-xs">
                                                    <button
                                                        type="button"
                                                        onClick={() => { setDraftProjectId(''); setProjectDropdownOpen(false); }}
                                                        className={`w-full text-left px-2.5 py-1.5 rounded font-mono ${!draftProjectId ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-bold' : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900'}`}
                                                    >
                                                        Aucun projet lié
                                                    </button>
                                                    {accessibleProjects.map(p => (
                                                        <button
                                                            key={p.id}
                                                            type="button"
                                                            onClick={() => { setDraftProjectId(String(p.id)); setProjectDropdownOpen(false); }}
                                                            className={`w-full text-left px-2.5 py-1.5 rounded truncate ${String(draftProjectId) === String(p.id) ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-bold' : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900'}`}
                                                        >
                                                            {p.title}
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => setDraftPinned(prev => !prev)}
                                            className={`px-3 py-2 rounded-lg border text-xs font-mono flex items-center gap-1.5 transition-colors ${draftPinned ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white font-bold' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                        >
                                            <Pin size={12} className={draftPinned ? 'fill-current' : ''} />
                                            Épingler
                                        </button>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={handleSaveNote}
                                        disabled={!draftTitle.trim() && !draftContent.trim()}
                                        className="px-5 py-2 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold uppercase rounded-lg hover:opacity-90 disabled:opacity-40 flex items-center gap-2"
                                    >
                                        {editingNoteId ? <><Check size={14} /> Mettre à jour</> : <><Plus size={14} /> Enregistrer</>}
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* BARRE FILTRES, TAGS, TRI & RECHERCHE */}
                    <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2.5">
                            <div className="flex flex-wrap items-center gap-1 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-1 rounded-lg text-[11px] font-mono">
                                {[
                                    { id: 'all', label: 'Toutes' },
                                    { id: 'pinned', label: 'Épinglées' },
                                    { id: 'linked', label: 'Projets' },
                                    { id: 'unlinked', label: 'Libres' },
                                    { id: 'checklist', label: 'Checklists' },
                                ].map(f => (
                                    <button
                                        key={f.id}
                                        type="button"
                                        onClick={() => setScopeFilter(f.id)}
                                        className={`px-2.5 py-1 rounded-md font-bold transition-colors ${scopeFilter === f.id ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                    >
                                        {f.label}
                                    </button>
                                ))}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                {/* Tri segmenté */}
                                <div className="flex items-center gap-0.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-1 rounded-lg text-[10px] font-mono">
                                    {[
                                        { id: 'recent', label: 'Récentes' },
                                        { id: 'oldest', label: 'Anciennes' },
                                        { id: 'alpha', label: 'A–Z' },
                                        { id: 'project', label: 'Projet' },
                                    ].map(s => (
                                        <button
                                            key={s.id}
                                            type="button"
                                            onClick={() => setSortBy(s.id)}
                                            className={`px-2 py-1 rounded font-bold transition-colors ${sortBy === s.id ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                        >
                                            {s.label}
                                        </button>
                                    ))}
                                </div>

                                {/* Recherche */}
                                <div className="relative">
                                    <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                                    <input
                                        type="text"
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        placeholder="Rechercher..."
                                        className="w-44 pl-8 pr-7 py-1.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                                    />
                                    {searchQuery && (
                                        <button type="button" onClick={() => setSearchQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-900 dark:hover:text-white">
                                            <X size={12} />
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Ligne secondaire : filtre couleurs, projet et #tags détectés */}
                        <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono">
                            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800">
                                <button
                                    type="button"
                                    onClick={() => setColorFilter('all')}
                                    className={`px-1.5 py-0.5 rounded ${colorFilter === 'all' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-bold' : 'text-zinc-500'}`}
                                >
                                    Toutes
                                </button>
                                {NOTE_COLORS.map(c => (
                                    <button
                                        key={c.id}
                                        type="button"
                                        onClick={() => setColorFilter(prev => (prev === c.id ? 'all' : c.id))}
                                        className={`w-3.5 h-3.5 rounded-full ${c.dot} ${colorFilter === c.id ? 'ring-2 ring-offset-1 ring-zinc-900 dark:ring-white dark:ring-offset-[#111113]' : 'opacity-65 hover:opacity-100'}`}
                                        title={`Filtrer : ${c.label}`}
                                    />
                                ))}
                            </div>

                            {accessibleProjects.length > 0 && (
                                <div ref={filterProjectDropdownRef} className="relative">
                                    <button
                                        type="button"
                                        onClick={() => setFilterProjectMenuOpen(prev => !prev)}
                                        className={`px-2.5 py-1 rounded-lg border flex items-center gap-1.5 ${projectFilter !== 'all' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white font-bold' : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'}`}
                                    >
                                        <LinkIcon size={11} />
                                        <span className="truncate max-w-[140px]">
                                            {projectFilter !== 'all' && projectById[projectFilter] ? projectById[projectFilter].title : 'Projet : Tous'}
                                        </span>
                                        <ChevronDown size={11} />
                                    </button>
                                    {filterProjectMenuOpen && (
                                        <div className="absolute left-0 mt-1 w-60 max-h-52 overflow-y-auto custom-scrollbar z-30 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg shadow-xl p-1">
                                            <button
                                                type="button"
                                                onClick={() => { setProjectFilter('all'); setFilterProjectMenuOpen(false); }}
                                                className={`w-full text-left px-2.5 py-1.5 rounded ${projectFilter === 'all' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-bold' : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900'}`}
                                            >
                                                Tous les projets
                                            </button>
                                            {accessibleProjects.map(p => (
                                                <button
                                                    key={p.id}
                                                    type="button"
                                                    onClick={() => { setProjectFilter(String(p.id)); setFilterProjectMenuOpen(false); }}
                                                    className={`w-full text-left px-2.5 py-1.5 rounded truncate ${String(projectFilter) === String(p.id) ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-bold' : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900'}`}
                                                >
                                                    {p.title}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

                            {allTags.map(([tag, count]) => (
                                <button
                                    key={tag}
                                    type="button"
                                    onClick={() => setSelectedTag(prev => (prev === tag ? '' : tag))}
                                    className={`px-2 py-1 rounded-lg border transition-colors ${selectedTag === tag ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white font-bold' : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                >
                                    {tag} <span className="opacity-60">({count})</span>
                                </button>
                            ))}

                            {(scopeFilter !== 'all' || colorFilter !== 'all' || projectFilter !== 'all' || selectedTag || searchQuery) && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setScopeFilter('all');
                                        setColorFilter('all');
                                        setProjectFilter('all');
                                        setSelectedTag('');
                                        setSearchQuery('');
                                    }}
                                    className="px-2 py-1 rounded-lg text-rose-500 hover:bg-rose-500/10"
                                >
                                    Réinitialiser
                                </button>
                            )}
                        </div>
                    </div>

                    {/* GRILLE / LISTE DES NOTES */}
                    {filteredSortedNotes.length === 0 ? (
                        <div className="text-center py-20 bg-white dark:bg-[#111113] rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800">
                            <StickyNote size={36} className="mx-auto text-zinc-300 dark:text-zinc-700 mb-3" />
                            <p className="text-xs font-mono uppercase tracking-wider text-zinc-400">
                                {ownNotes.length === 0 ? 'Aucune note enregistrée' : 'Aucune note correspondante'}
                            </p>
                        </div>
                    ) : (
                        <div className={viewMode === 'grid' ? 'grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4 auto-rows-min' : 'space-y-3'}>
                            {filteredSortedNotes.map(note => {
                                const colorMeta = getColorMeta(note.color);
                                const linkedProject = projectById[String(note.linkedProjectId)];
                                const checkStats = getChecklistStats(note.content);
                                const tags = extractTags(`${note.title || ''}\n${note.content || ''}`);

                                return (
                                    <div
                                        key={note.id}
                                        onClick={() => setReadingNoteId(note.id)}
                                        className={`bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 border-l-4 ${colorMeta.leftBorder} hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors cursor-pointer group flex flex-col justify-between ${viewMode === 'list' ? 'p-4' : 'p-5'}`}
                                    >
                                        <div>
                                            {/* Header carte */}
                                            <div className="flex items-start justify-between gap-2 mb-2.5">
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center gap-1.5 mb-1 font-mono text-[9px]">
                                                        <span className={`w-2 h-2 rounded-full ${colorMeta.dot} shrink-0`} />
                                                        <span className="text-zinc-400 uppercase">{formatDateShort(note.created_at)}</span>
                                                        {note.isPinned && (
                                                            <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 font-bold uppercase flex items-center gap-0.5">
                                                                <Pin size={8} className="fill-current" /> Épinglée
                                                            </span>
                                                        )}
                                                        {checkStats.total > 0 && (
                                                            <span className={`px-1.5 py-0.5 rounded border font-bold ${checkStats.done === checkStats.total ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}>
                                                                {checkStats.done}/{checkStats.total}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <h4 className="font-bold text-zinc-900 dark:text-white text-sm leading-snug line-clamp-1">
                                                        {note.title || 'Note sans titre'}
                                                    </h4>
                                                </div>

                                                {/* Actions rapides */}
                                                <div className="flex items-center gap-0.5 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg p-0.5 shrink-0 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                                                    <button
                                                        type="button"
                                                        onClick={(e) => { e.stopPropagation(); togglePin(note); }}
                                                        className={`p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 ${note.isPinned ? 'text-zinc-900 dark:text-white' : 'text-zinc-400'}`}
                                                        title={note.isPinned ? 'Détacher du Dashboard' : 'Épingler au Dashboard'}
                                                    >
                                                        <Pin size={13} className={note.isPinned ? 'fill-current' : ''} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => { e.stopPropagation(); copyText(`${note.title}\n\n${note.content || ''}`, note.id); }}
                                                        className="p-1 rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200 dark:hover:bg-zinc-800"
                                                        title="Copier"
                                                    >
                                                        {copiedNoteId === note.id ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => { e.stopPropagation(); duplicateNote(note); }}
                                                        className="p-1 rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200 dark:hover:bg-zinc-800"
                                                        title="Dupliquer"
                                                    >
                                                        <CopyPlus size={13} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => { e.stopPropagation(); startEditing(note); }}
                                                        className="p-1 rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200 dark:hover:bg-zinc-800"
                                                        title="Modifier"
                                                    >
                                                        <Edit2 size={13} />
                                                    </button>
                                                    {deletingNoteId === note.id ? (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => { e.stopPropagation(); confirmDeleteNote(note.id); }}
                                                            className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-mono font-bold"
                                                        >
                                                            OK
                                                        </button>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => { e.stopPropagation(); setDeletingNoteId(note.id); }}
                                                            className="p-1 rounded text-zinc-400 hover:text-rose-500 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                                                            title="Supprimer"
                                                        >
                                                            <Trash2 size={13} />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Aperçu contenu */}
                                            <div className={viewMode === 'list' ? 'line-clamp-2' : 'min-h-[3.5rem]'}>
                                                {note.content?.trim() ? (
                                                    renderStructuredContent(note, { maxLines: viewMode === 'list' ? 3 : 8, interactive: true })
                                                ) : (
                                                    <p className="text-xs font-mono text-zinc-400 italic">Note sans texte.</p>
                                                )}
                                            </div>
                                        </div>

                                        {/* Pied de carte : tags + projet + ouvrir */}
                                        {(linkedProject || tags.length > 0) && (
                                            <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                                    {linkedProject && (
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono text-zinc-600 dark:text-zinc-300 truncate max-w-[180px]">
                                                            <LinkIcon size={10} className="shrink-0" /> {linkedProject.title}
                                                        </span>
                                                    )}
                                                    {tags.slice(0, 3).map(t => (
                                                        <button
                                                            key={t}
                                                            type="button"
                                                            onClick={(e) => { e.stopPropagation(); setSelectedTag(prev => (prev === t ? '' : t)); }}
                                                            className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 text-[9px] font-mono text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                                                        >
                                                            {t}
                                                        </button>
                                                    ))}
                                                </div>
                                                <Maximize2 size={12} className="text-zinc-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
