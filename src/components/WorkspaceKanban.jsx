import { useState, useEffect, useRef, useMemo } from 'react';
import { supabase } from '../supabaseClient';
import {
    Plus, Trash2, Check, X, AlertCircle, Flag, Calendar, Tag,
    CheckSquare, Square, MessageSquare, Search, LayoutGrid, LayoutList,
    ChevronRight, ChevronLeft, Edit2, Copy, FileText, RotateCcw, Columns
} from 'lucide-react';

const DEFAULT_COLUMNS = [
    { id: 'todo', label: 'À faire', accent: 'zinc' },
    { id: 'in_progress', label: 'En cours', accent: 'blue' },
    { id: 'review', label: 'En revue', accent: 'amber' },
    { id: 'done', label: 'Terminé', accent: 'emerald', isDone: true },
];

const COLUMN_ACCENTS = {
    zinc: {
        dot: 'bg-zinc-500',
        border: 'border-zinc-200 dark:border-zinc-800',
        headerBg: 'bg-zinc-50/80 dark:bg-[#111113]',
        colBg: 'bg-zinc-100/70 dark:bg-[#0d0d0f]',
        badge: 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300',
    },
    blue: {
        dot: 'bg-blue-500',
        border: 'border-zinc-200 dark:border-zinc-800',
        headerBg: 'bg-blue-50/40 dark:bg-blue-950/20',
        colBg: 'bg-zinc-100/70 dark:bg-[#0d0d0f]',
        badge: 'bg-blue-500/15 text-blue-600 dark:text-blue-400',
    },
    amber: {
        dot: 'bg-amber-500',
        border: 'border-zinc-200 dark:border-zinc-800',
        headerBg: 'bg-amber-50/40 dark:bg-amber-950/20',
        colBg: 'bg-zinc-100/70 dark:bg-[#0d0d0f]',
        badge: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
    },
    emerald: {
        dot: 'bg-emerald-500',
        border: 'border-zinc-200 dark:border-zinc-800',
        headerBg: 'bg-emerald-50/40 dark:bg-emerald-950/20',
        colBg: 'bg-zinc-100/70 dark:bg-[#0d0d0f]',
        badge: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
    },
    rose: {
        dot: 'bg-rose-500',
        border: 'border-zinc-200 dark:border-zinc-800',
        headerBg: 'bg-rose-50/40 dark:bg-rose-950/20',
        colBg: 'bg-zinc-100/70 dark:bg-[#0d0d0f]',
        badge: 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
    },
    violet: {
        dot: 'bg-violet-500',
        border: 'border-zinc-200 dark:border-zinc-800',
        headerBg: 'bg-violet-50/40 dark:bg-violet-950/20',
        colBg: 'bg-zinc-100/70 dark:bg-[#0d0d0f]',
        badge: 'bg-violet-500/15 text-violet-600 dark:text-violet-400',
    },
};

const PRIORITIES = {
    urgent: {
        id: 'urgent',
        label: 'Urgente',
        rank: 4,
        pill: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30',
        dot: 'bg-rose-500',
    },
    high: {
        id: 'high',
        label: 'Haute',
        rank: 3,
        pill: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
        dot: 'bg-amber-500',
    },
    medium: {
        id: 'medium',
        label: 'Normale',
        rank: 2,
        pill: 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700',
        dot: 'bg-zinc-400',
    },
    low: {
        id: 'low',
        label: 'Basse',
        rank: 1,
        pill: 'bg-zinc-100 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-500 border-zinc-200 dark:border-zinc-800',
        dot: 'bg-zinc-600',
    },
};

const SUGGESTED_TAGS = ['Dev', 'Design', 'Produit', 'Marketing', 'Bug', 'Client', 'Admin', 'Stratégie'];

const makeId = (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

const getLocalTodayISO = () => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
};

const formatDisplayDate = (dateStr) => {
    if (!dateStr || typeof dateStr !== 'string') return '';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
};

const normalizeTask = (raw, fallbackStatus = 'todo') => ({
    id: String(raw?.id || makeId('task')),
    title: String(raw?.title || 'Tâche sans titre'),
    description: typeof raw?.description === 'string' ? raw.description : '',
    status: String(raw?.status || fallbackStatus),
    priority: PRIORITIES[raw?.priority] ? raw.priority : 'medium',
    due_date: typeof raw?.due_date === 'string' ? raw.due_date : '',
    assignee: typeof raw?.assignee === 'string' ? raw.assignee.toLowerCase() : '',
    tags: Array.isArray(raw?.tags) ? raw.tags.map(String).filter(Boolean) : [],
    checklist: Array.isArray(raw?.checklist)
        ? raw.checklist.map((item, idx) => ({
            id: String(item?.id || `chk_${idx}_${raw?.id || 't'}`),
            text: String(item?.text || ''),
            done: Boolean(item?.done),
        })).filter(i => i.text.trim())
        : [],
    comments: Array.isArray(raw?.comments)
        ? raw.comments.map((c, idx) => ({
            id: String(c?.id || `cmt_${idx}_${raw?.id || 't'}`),
            author: String(c?.author || ''),
            text: String(c?.text || ''),
            created_at: c?.created_at || new Date().toISOString(),
        })).filter(c => c.text.trim())
        : [],
    created_by: typeof raw?.created_by === 'string' ? raw.created_by.toLowerCase() : '',
    created_at: raw?.created_at || new Date().toISOString(),
    updated_at: raw?.updated_at || raw?.created_at || new Date().toISOString(),
});

const normalizeBoardContent = (content) => {
    let rawCols = DEFAULT_COLUMNS.map(c => ({ ...c }));
    let rawTasks = [];

    if (Array.isArray(content)) {
        rawTasks = content;
    } else if (content && typeof content === 'object') {
        if (Array.isArray(content.columns) && content.columns.length > 0) {
            rawCols = content.columns.map(c => ({
                id: String(c.id),
                label: String(c.label || 'Colonne'),
                accent: COLUMN_ACCENTS[c.accent] ? c.accent : 'zinc',
                isDone: Boolean(c.isDone || c.id === 'done'),
            }));
        }
        if (Array.isArray(content.tasks)) {
            rawTasks = content.tasks;
        }
    }

    const colIds = new Set(rawCols.map(c => c.id));
    const fallbackId = rawCols[0]?.id || 'todo';
    const tasks = rawTasks.map(t => {
        const norm = normalizeTask(t, fallbackId);
        if (!colIds.has(norm.status)) {
            norm.status = fallbackId;
        }
        return norm;
    });

    return { columns: rawCols, tasks };
};

export default function WorkspaceKanban({ venture, currentUserEmail, ventureShares = [] }) {
    const cleanCurrentEmail = (currentUserEmail || '').trim().toLowerCase();

    const [board, setBoard] = useState({ columns: DEFAULT_COLUMNS, tasks: [] });
    const [loading, setLoading] = useState(true);
    const [saveState, setSaveState] = useState('idle'); // 'idle' | 'saving' | 'saved' | 'error'

    // Navigation & Vue
    const [viewMode, setViewMode] = useState('kanban'); // 'kanban' | 'list'
    const [searchQuery, setSearchQuery] = useState('');
    const [quickFilter, setQuickFilter] = useState('all'); // 'all' | 'mine' | 'urgent' | 'overdue'
    const [priorityFilter, setPriorityFilter] = useState('all');
    const [tagFilter, setTagFilter] = useState('all');
    const [hideDone, setHideDone] = useState(false);
    const [sortBy, setSortBy] = useState('manual'); // 'manual' | 'priority' | 'due_date'

    // Création rapide
    const [newTaskTitle, setNewTaskTitle] = useState('');
    const [newTaskColumn, setNewTaskColumn] = useState('todo');
    const [newTaskPriority, setNewTaskPriority] = useState('medium');
    const [columnQuickAdds, setColumnQuickAdds] = useState({});

    // Gestion colonnes
    const [isAddingCol, setIsAddingCol] = useState(false);
    const [newColLabel, setNewColLabel] = useState('');
    const [editingColId, setEditingColId] = useState(null);
    const [editingColLabel, setEditingColLabel] = useState('');

    // Drag & Drop
    const [draggingTaskId, setDraggingTaskId] = useState(null);
    const [dragOverColId, setDragOverColId] = useState(null);

    // Modal détail / création avancée
    const [activeTaskId, setActiveTaskId] = useState(null);
    const [newChecklistText, setNewChecklistText] = useState('');
    const [newTagText, setNewTagText] = useState('');
    const [newCommentText, setNewCommentText] = useState('');

    // Refs synchro & sauvegarde fiable
    const channelRef = useRef(null);
    const saveTimeoutRef = useRef(null);
    const latestBoardRef = useRef({ columns: DEFAULT_COLUMNS, tasks: [] });
    const dirtyVentureIdRef = useRef(null);
    const lastLocalMutationRef = useRef(0);

    const todayISO = getLocalTodayISO();

    const persistBoardToSupabase = async (ventureId, contentToSave) => {
        const { error } = await supabase
            .from('venture_kanban')
            .upsert(
                {
                    venture_id: ventureId,
                    content: contentToSave,
                    updated_at: new Date().toISOString(),
                },
                { onConflict: 'venture_id' }
            );
        if (error) {
            console.error('Erreur sauvegarde venture_kanban:', error);
            setSaveState('error');
        } else {
            dirtyVentureIdRef.current = null;
            setSaveState('saved');
        }
    };

    useEffect(() => {
        if (!venture?.id) return;
        const currentVentureId = venture.id;
        let isMounted = true;
        setLoading(true);
        setActiveTaskId(null);
        setSaveState('idle');

        const load = async () => {
            const { data, error } = await supabase
                .from('venture_kanban')
                .select('content')
                .eq('venture_id', currentVentureId)
                .maybeSingle();

            if (!isMounted) return;
            if (error) {
                console.error('Erreur chargement venture_kanban:', error);
            }
            const normalized = normalizeBoardContent(data?.content);
            latestBoardRef.current = normalized;
            setBoard(normalized);
            setNewTaskColumn(normalized.columns[0]?.id || 'todo');
            setLoading(false);
        };

        load();

        const channel = supabase
            .channel(`venture_kanban_${currentVentureId}`, { config: { broadcast: { self: false } } })
            .on('broadcast', { event: 'update' }, ({ payload }) => {
                if (!payload) return;
                const incoming = payload.board
                    ? normalizeBoardContent(payload.board)
                    : normalizeBoardContent(payload.tasks);
                latestBoardRef.current = incoming;
                setBoard(incoming);
            })
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'venture_kanban', filter: `venture_id=eq.${currentVentureId}` },
                (payload) => {
                    if (Date.now() - lastLocalMutationRef.current < 2500) return;
                    if (payload.new?.content) {
                        const incoming = normalizeBoardContent(payload.new.content);
                        latestBoardRef.current = incoming;
                        setBoard(incoming);
                    }
                }
            )
            .subscribe();

        channelRef.current = channel;

        const handleEsc = (e) => {
            if (e.key === 'Escape') {
                setActiveTaskId(null);
                setEditingColId(null);
                setIsAddingCol(false);
            }
        };
        window.addEventListener('keydown', handleEsc);

        return () => {
            isMounted = false;
            window.removeEventListener('keydown', handleEsc);
            if (saveTimeoutRef.current) {
                clearTimeout(saveTimeoutRef.current);
                saveTimeoutRef.current = null;
            }
            if (dirtyVentureIdRef.current === currentVentureId) {
                const snapshot = latestBoardRef.current;
                supabase
                    .from('venture_kanban')
                    .upsert(
                        {
                            venture_id: currentVentureId,
                            content: snapshot,
                            updated_at: new Date().toISOString(),
                        },
                        { onConflict: 'venture_id' }
                    )
                    .then(({ error }) => {
                        if (error) console.error('Erreur flush sortie venture_kanban:', error);
                    });
                dirtyVentureIdRef.current = null;
            }
            supabase.removeChannel(channel);
        };
    }, [venture?.id]);

    const commitBoard = (updaterOrNextBoard) => {
        const prev = latestBoardRef.current;
        const rawNext = typeof updaterOrNextBoard === 'function' ? updaterOrNextBoard(prev) : updaterOrNextBoard;
        const nextBoard = normalizeBoardContent(rawNext);
        latestBoardRef.current = nextBoard;
        dirtyVentureIdRef.current = venture.id;
        lastLocalMutationRef.current = Date.now();
        setBoard(nextBoard);
        setSaveState('saving');

        channelRef.current?.send({
            type: 'broadcast',
            event: 'update',
            payload: { board: nextBoard, tasks: nextBoard.tasks },
        });

        if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
        const targetVentureId = venture.id;
        saveTimeoutRef.current = setTimeout(() => {
            saveTimeoutRef.current = null;
            persistBoardToSupabase(targetVentureId, latestBoardRef.current);
        }, 600);
    };

    const doneColIds = useMemo(() => {
        return new Set(board.columns.filter(c => c.isDone || c.id === 'done').map(c => c.id));
    }, [board.columns]);

    const firstNonDoneColId = useMemo(() => {
        return board.columns.find(c => !doneColIds.has(c.id))?.id || board.columns[0]?.id || 'todo';
    }, [board.columns, doneColIds]);

    const defaultDoneColId = useMemo(() => {
        return board.columns.find(c => doneColIds.has(c.id))?.id || board.columns[board.columns.length - 1]?.id || 'done';
    }, [board.columns, doneColIds]);

    const collaborators = useMemo(() => {
        const emailSet = new Set();
        if (cleanCurrentEmail) emailSet.add(cleanCurrentEmail);
        (ventureShares || [])
            .filter(s => String(s.venture_id) === String(venture?.id))
            .forEach(s => {
                if (s.user_email) emailSet.add(s.user_email.trim().toLowerCase());
            });
        board.tasks.forEach(t => {
            if (t.created_by) emailSet.add(t.created_by.toLowerCase());
            if (t.assignee) emailSet.add(t.assignee.toLowerCase());
        });
        return [...emailSet];
    }, [cleanCurrentEmail, ventureShares, venture?.id, board.tasks]);

    const allUsedTags = useMemo(() => {
        const s = new Set();
        board.tasks.forEach(t => (t.tags || []).forEach(tag => s.add(tag)));
        return [...s].sort((a, b) => a.localeCompare(b));
    }, [board.tasks]);

    const stats = useMemo(() => {
        const total = board.tasks.length;
        const done = board.tasks.filter(t => doneColIds.has(t.status)).length;
        const overdue = board.tasks.filter(t => t.due_date && t.due_date < todayISO && !doneColIds.has(t.status)).length;
        const urgent = board.tasks.filter(t => (t.priority === 'urgent' || t.priority === 'high') && !doneColIds.has(t.status)).length;
        const pct = total > 0 ? Math.round((done / total) * 100) : 0;
        return { total, done, overdue, urgent, pct };
    }, [board.tasks, doneColIds, todayISO]);

    const filteredTasks = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        let list = board.tasks.filter(t => {
            if (hideDone && doneColIds.has(t.status)) return false;
            if (quickFilter === 'mine' && t.assignee !== cleanCurrentEmail) return false;
            if (quickFilter === 'urgent' && ((t.priority !== 'urgent' && t.priority !== 'high') || doneColIds.has(t.status))) return false;
            if (quickFilter === 'overdue' && !(t.due_date && t.due_date < todayISO && !doneColIds.has(t.status))) return false;
            if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
            if (tagFilter !== 'all' && !(t.tags || []).includes(tagFilter)) return false;
            if (q) {
                const hay = `${t.title} ${t.description} ${(t.tags || []).join(' ')} ${t.assignee}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        if (sortBy === 'priority') {
            list = [...list].sort((a, b) => (PRIORITIES[b.priority]?.rank || 0) - (PRIORITIES[a.priority]?.rank || 0));
        } else if (sortBy === 'due_date') {
            list = [...list].sort((a, b) => (a.due_date || '9999-12-31').localeCompare(b.due_date || '9999-12-31'));
        }
        return list;
    }, [board.tasks, searchQuery, hideDone, doneColIds, quickFilter, cleanCurrentEmail, todayISO, priorityFilter, tagFilter, sortBy]);

    // Actions Tâches
    const createTask = (title, status = 'todo', extra = {}) => {
        const cleanTitle = (title || '').trim();
        if (!cleanTitle) return null;
        const now = new Date().toISOString();
        const task = normalizeTask({
            id: makeId('task'),
            title: cleanTitle,
            status,
            priority: extra.priority || 'medium',
            due_date: extra.due_date || '',
            assignee: extra.assignee || '',
            tags: extra.tags || [],
            description: extra.description || '',
            checklist: [],
            comments: [],
            created_by: cleanCurrentEmail,
            created_at: now,
            updated_at: now,
        }, firstNonDoneColId);
        commitBoard(prev => ({ ...prev, tasks: [...prev.tasks, task] }));
        return task;
    };

    const handleTopAddTask = () => {
        const created = createTask(newTaskTitle, newTaskColumn, { priority: newTaskPriority });
        if (created) setNewTaskTitle('');
    };

    const handleColQuickAdd = (colId) => {
        const val = columnQuickAdds[colId] || '';
        const created = createTask(val, colId);
        if (created) {
            setColumnQuickAdds(prev => ({ ...prev, [colId]: '' }));
        }
    };

    const updateTask = (taskId, patch) => {
        const now = new Date().toISOString();
        commitBoard(prev => ({
            ...prev,
            tasks: prev.tasks.map(t => (t.id === taskId ? { ...t, ...patch, updated_at: now } : t)),
        }));
    };

    const toggleTaskDone = (task, e) => {
        if (e) e.stopPropagation();
        const isCurrentlyDone = doneColIds.has(task.status);
        updateTask(task.id, { status: isCurrentlyDone ? firstNonDoneColId : defaultDoneColId });
    };

    const duplicateTask = (task) => {
        const now = new Date().toISOString();
        const clone = {
            ...task,
            id: makeId('task'),
            title: `${task.title} (copie)`,
            checklist: (task.checklist || []).map(item => ({ ...item, id: makeId('chk') })),
            comments: [],
            created_by: cleanCurrentEmail,
            created_at: now,
            updated_at: now,
        };
        commitBoard(prev => ({ ...prev, tasks: [...prev.tasks, clone] }));
        setActiveTaskId(clone.id);
    };

    const deleteTask = (taskId, e) => {
        if (e) e.stopPropagation();
        commitBoard(prev => ({
            ...prev,
            tasks: prev.tasks.filter(t => t.id !== taskId),
        }));
        if (activeTaskId === taskId) setActiveTaskId(null);
    };

    // Actions Checklist, Tags, Commentaires dans le modal
    const activeTask = useMemo(() => {
        if (!activeTaskId) return null;
        return board.tasks.find(t => t.id === activeTaskId) || null;
    }, [activeTaskId, board.tasks]);

    const addChecklistItem = () => {
        if (!activeTask || !newChecklistText.trim()) return;
        const nextList = [
            ...(activeTask.checklist || []),
            { id: makeId('chk'), text: newChecklistText.trim(), done: false },
        ];
        updateTask(activeTask.id, { checklist: nextList });
        setNewChecklistText('');
    };

    const toggleChecklistItem = (itemId) => {
        if (!activeTask) return;
        const nextList = (activeTask.checklist || []).map(item =>
            item.id === itemId ? { ...item, done: !item.done } : item
        );
        updateTask(activeTask.id, { checklist: nextList });
    };

    const removeChecklistItem = (itemId) => {
        if (!activeTask) return;
        const nextList = (activeTask.checklist || []).filter(item => item.id !== itemId);
        updateTask(activeTask.id, { checklist: nextList });
    };

    const toggleTagOnTask = (tag) => {
        if (!activeTask) return;
        const cleanTag = tag.trim();
        if (!cleanTag) return;
        const current = activeTask.tags || [];
        const exists = current.includes(cleanTag);
        updateTask(activeTask.id, {
            tags: exists ? current.filter(t => t !== cleanTag) : [...current, cleanTag],
        });
    };

    const addCustomTag = () => {
        if (!activeTask || !newTagText.trim()) return;
        const cleanTag = newTagText.trim();
        const current = activeTask.tags || [];
        if (!current.includes(cleanTag)) {
            updateTask(activeTask.id, { tags: [...current, cleanTag] });
        }
        setNewTagText('');
    };

    const addComment = (e) => {
        e.preventDefault();
        if (!activeTask || !newCommentText.trim()) return;
        const nextComments = [
            ...(activeTask.comments || []),
            {
                id: makeId('cmt'),
                author: cleanCurrentEmail || 'collaborateur',
                text: newCommentText.trim(),
                created_at: new Date().toISOString(),
            },
        ];
        updateTask(activeTask.id, { comments: nextComments });
        setNewCommentText('');
    };

    // Actions Colonnes
    const addColumn = () => {
        if (!newColLabel.trim()) return;
        const newCol = {
            id: makeId('col'),
            label: newColLabel.trim(),
            accent: 'violet',
            isDone: false,
        };
        commitBoard(prev => ({ ...prev, columns: [...prev.columns, newCol] }));
        setNewColLabel('');
        setIsAddingCol(false);
    };

    const saveColumnRename = (colId) => {
        if (editingColLabel.trim()) {
            commitBoard(prev => ({
                ...prev,
                columns: prev.columns.map(c => (c.id === colId ? { ...c, label: editingColLabel.trim() } : c)),
            }));
        }
        setEditingColId(null);
        setEditingColLabel('');
    };

    const cycleColumnAccent = (colId) => {
        const keys = Object.keys(COLUMN_ACCENTS);
        commitBoard(prev => ({
            ...prev,
            columns: prev.columns.map(c => {
                if (c.id !== colId) return c;
                const nextIdx = (keys.indexOf(c.accent) + 1) % keys.length;
                return { ...c, accent: keys[nextIdx] };
            }),
        }));
    };

    const moveColumn = (index, dir) => {
        const nextIdx = index + dir;
        if (nextIdx < 0 || nextIdx >= board.columns.length) return;
        commitBoard(prev => {
            const cols = [...prev.columns];
            const [item] = cols.splice(index, 1);
            cols.splice(nextIdx, 0, item);
            return { ...prev, columns: cols };
        });
    };

    const deleteColumn = (colId) => {
        if (board.columns.length <= 1) {
            return alert('Vous devez conserver au moins une colonne.');
        }
        const tasksInCol = board.tasks.filter(t => t.status === colId);
        const fallback = board.columns.find(c => c.id !== colId)?.id;
        if (tasksInCol.length > 0 && !window.confirm(`Supprimer cette colonne ? Ses ${tasksInCol.length} tâche(s) seront déplacées vers la première colonne disponible.`)) {
            return;
        }
        commitBoard(prev => ({
            ...prev,
            columns: prev.columns.filter(c => c.id !== colId),
            tasks: prev.tasks.map(t => (t.status === colId ? { ...t, status: fallback } : t)),
        }));
    };

    // Drag & Drop (colonne + réorganisation sur carte)
    const handleDragStart = (e, taskId) => {
        setDraggingTaskId(taskId);
        e.dataTransfer.setData('text/plain', taskId);
        e.dataTransfer.effectAllowed = 'move';
    };

    const handleDropOnColumn = (e, targetColId) => {
        e.preventDefault();
        const droppedId = draggingTaskId || e.dataTransfer.getData('text/plain');
        setDraggingTaskId(null);
        setDragOverColId(null);
        if (!droppedId) return;
        updateTask(droppedId, { status: targetColId });
    };

    const handleDropOnTask = (e, targetTask) => {
        e.preventDefault();
        e.stopPropagation();
        const droppedId = draggingTaskId || e.dataTransfer.getData('text/plain');
        setDraggingTaskId(null);
        setDragOverColId(null);
        if (!droppedId || droppedId === targetTask.id) return;

        const now = new Date().toISOString();
        commitBoard(prev => {
            const dragged = prev.tasks.find(t => t.id === droppedId);
            if (!dragged) return prev;
            const remaining = prev.tasks.filter(t => t.id !== droppedId);
            const targetIdx = remaining.findIndex(t => t.id === targetTask.id);
            const updatedDragged = { ...dragged, status: targetTask.status, updated_at: now };
            if (targetIdx === -1) return { ...prev, tasks: [...remaining, updatedDragged] };
            const nextTasks = [...remaining];
            nextTasks.splice(targetIdx, 0, updatedDragged);
            return { ...prev, tasks: nextTasks };
        });
    };

    const resetFilters = () => {
        setSearchQuery('');
        setQuickFilter('all');
        setPriorityFilter('all');
        setTagFilter('all');
        setHideDone(false);
        setSortBy('manual');
    };

    const hasActiveFilters = searchQuery.trim() !== '' || quickFilter !== 'all' || priorityFilter !== 'all' || tagFilter !== 'all' || hideDone || sortBy !== 'manual';

    if (loading) {
        return <div className="h-full flex items-center justify-center text-zinc-500 font-mono text-xs uppercase tracking-widest">Chargement des tâches...</div>;
    }

    return (
        <div className="h-full flex flex-col bg-zinc-50 dark:bg-[#09090b] overflow-hidden">
            {/* BARRE SUPÉRIEURE : STATS + CRÉATION + CONTRÔLES */}
            <div className="px-5 py-4 bg-white dark:bg-[#111113] border-b border-zinc-200 dark:border-zinc-800 space-y-3.5 shrink-0">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    {/* KPIs & Progression */}
                    <div className="flex flex-wrap items-center gap-4">
                        <div className="flex items-center gap-3">
                            <span className="text-sm font-bold text-zinc-900 dark:text-white tracking-tight">Tâches du projet</span>
                            <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300">
                                {stats.done}/{stats.total} ({stats.pct}%)
                            </span>
                            <div className="hidden sm:block w-28 h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                                <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${stats.pct}%` }} />
                            </div>
                        </div>

                        {stats.overdue > 0 && (
                            <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-rose-500/15 text-rose-500 border border-rose-500/30 flex items-center gap-1">
                                <AlertCircle size={11} /> {stats.overdue} en retard
                            </span>
                        )}
                        {stats.urgent > 0 && (
                            <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-amber-500/15 text-amber-500 border border-amber-500/30 flex items-center gap-1">
                                <Flag size={11} /> {stats.urgent} prioritaire{stats.urgent > 1 ? 's' : ''}
                            </span>
                        )}
                    </div>

                    {/* Statut sauvegarde + Switch Vue + Ajouter colonne */}
                    <div className="flex items-center gap-2">
                        {saveState !== 'idle' && (
                            <span className={`text-[10px] font-mono uppercase tracking-wider px-2 py-1 rounded ${
                                saveState === 'error'
                                    ? 'text-rose-500 bg-rose-500/10'
                                    : saveState === 'saving'
                                        ? 'text-zinc-400'
                                        : 'text-emerald-500'
                            }`}>
                                {saveState === 'saving' ? 'Sync...' : saveState === 'error' ? 'Erreur sync' : 'Synchro OK'}
                            </span>
                        )}

                        <div className="flex bg-zinc-100 dark:bg-[#09090b] p-0.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono font-bold">
                            <button
                                onClick={() => setViewMode('kanban')}
                                className={`px-2.5 py-1 rounded-md flex items-center gap-1.5 transition-all ${viewMode === 'kanban' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                            >
                                <LayoutGrid size={13} /> Kanban
                            </button>
                            <button
                                onClick={() => setViewMode('list')}
                                className={`px-2.5 py-1 rounded-md flex items-center gap-1.5 transition-all ${viewMode === 'list' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                            >
                                <LayoutList size={13} /> Liste
                            </button>
                        </div>

                        {viewMode === 'kanban' && (
                            <button
                                onClick={() => setIsAddingCol(v => !v)}
                                className="px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600 flex items-center gap-1.5 transition-colors"
                            >
                                <Columns size={13} /> + Colonne
                            </button>
                        )}
                    </div>
                </div>

                {/* Ajout de colonne */}
                {isAddingCol && (
                    <div className="flex items-center gap-2 p-2.5 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 max-w-md">
                        <input
                            autoFocus
                            type="text"
                            value={newColLabel}
                            onChange={e => setNewColLabel(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && addColumn()}
                            placeholder="Nom de la nouvelle colonne (ex: QA, Bloqué)..."
                            className="flex-1 bg-transparent text-xs outline-none text-zinc-900 dark:text-white px-2"
                        />
                        <button onClick={addColumn} className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-bold">Ajouter</button>
                        <button onClick={() => setIsAddingCol(false)} className="p-1 text-zinc-400 hover:text-zinc-600"><X size={14} /></button>
                    </div>
                )}

                {/* Création rapide + Recherche & Filtres */}
                <div className="flex flex-wrap items-center gap-2.5">
                    {/* Ajout tâche */}
                    <div className="flex items-center gap-1.5 flex-1 min-w-[260px] max-w-xl">
                        <input
                            type="text"
                            value={newTaskTitle}
                            onChange={e => setNewTaskTitle(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && handleTopAddTask()}
                            placeholder="Ajouter une tâche au projet..."
                            className="flex-1 px-3.5 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-sm outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                        />
                        <select
                            value={newTaskColumn}
                            onChange={e => setNewTaskColumn(e.target.value)}
                            className="px-2.5 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-medium text-zinc-700 dark:text-zinc-300 outline-none hidden sm:block"
                        >
                            {board.columns.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                        </select>
                        <select
                            value={newTaskPriority}
                            onChange={e => setNewTaskPriority(e.target.value)}
                            className="px-2.5 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-medium text-zinc-700 dark:text-zinc-300 outline-none hidden md:block"
                        >
                            {Object.values(PRIORITIES).map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                        </select>
                        <button
                            onClick={handleTopAddTask}
                            disabled={!newTaskTitle.trim()}
                            className="bg-zinc-900 dark:bg-white hover:opacity-90 disabled:opacity-40 text-white dark:text-[#09090b] px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0"
                        >
                            <Plus size={15} /> Ajouter
                        </button>
                    </div>

                    {/* Recherche & Filtres */}
                    <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                        <div className="relative">
                            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                                placeholder="Filtrer..."
                                className="w-36 focus:w-48 transition-all pl-8 pr-2.5 py-1.5 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                            />
                        </div>

                        <div className="flex bg-zinc-100 dark:bg-[#09090b] p-0.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono font-bold">
                            {[
                                { id: 'all', label: 'Tout' },
                                { id: 'mine', label: 'Moi' },
                                { id: 'urgent', label: 'Prio+' },
                                { id: 'overdue', label: 'Retard' },
                            ].map(f => (
                                <button
                                    key={f.id}
                                    onClick={() => setQuickFilter(f.id)}
                                    className={`px-2 py-1 rounded transition-all ${quickFilter === f.id ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                >
                                    {f.label}
                                </button>
                            ))}
                        </div>

                        <select
                            value={priorityFilter}
                            onChange={e => setPriorityFilter(e.target.value)}
                            className="px-2 py-1.5 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-[11px] font-medium text-zinc-700 dark:text-zinc-300 outline-none"
                            title="Filtrer par priorité"
                        >
                            <option value="all">Priorité : Toutes</option>
                            {Object.values(PRIORITIES).map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                        </select>

                        {allUsedTags.length > 0 && (
                            <select
                                value={tagFilter}
                                onChange={e => setTagFilter(e.target.value)}
                                className="px-2 py-1.5 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-[11px] font-medium text-zinc-700 dark:text-zinc-300 outline-none"
                                title="Filtrer par tag"
                            >
                                <option value="all">Tag : Tous</option>
                                {allUsedTags.map(t => <option key={t} value={t}>#{t}</option>)}
                            </select>
                        )}

                        <select
                            value={sortBy}
                            onChange={e => setSortBy(e.target.value)}
                            className="px-2 py-1.5 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-[11px] font-medium text-zinc-700 dark:text-zinc-300 outline-none"
                            title="Trier les tâches"
                        >
                            <option value="manual">Tri : Manuel</option>
                            <option value="priority">Tri : Priorité</option>
                            <option value="due_date">Tri : Échéance</option>
                        </select>

                        <button
                            onClick={() => setHideDone(v => !v)}
                            className={`px-2 py-1.5 rounded-lg border text-[10px] font-mono font-bold transition-colors ${hideDone ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                            title="Masquer les tâches terminées"
                        >
                            {hideDone ? 'Terminées masquées' : 'Masquer terminées'}
                        </button>

                        {hasActiveFilters && (
                            <button
                                onClick={resetFilters}
                                className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-rose-500 transition-colors"
                                title="Réinitialiser les filtres"
                            >
                                <RotateCcw size={13} />
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* VUE KANBAN */}
            {viewMode === 'kanban' && (
                <div className="flex-1 flex gap-4 overflow-x-auto overflow-y-hidden p-5 custom-scrollbar">
                    {board.columns.map((col, colIndex) => {
                        const colTasks = filteredTasks.filter(t => t.status === col.id);
                        const accent = COLUMN_ACCENTS[col.accent] || COLUMN_ACCENTS.zinc;
                        const isOver = dragOverColId === col.id;
                        const isDoneCol = doneColIds.has(col.id);

                        return (
                            <div
                                key={col.id}
                                className={`w-[310px] shrink-0 rounded-2xl flex flex-col overflow-hidden border transition-colors ${accent.colBg} ${isOver ? 'border-zinc-900 dark:border-white ring-1 ring-zinc-900/20 dark:ring-white/20' : accent.border}`}
                                onDragOver={(e) => { e.preventDefault(); if (dragOverColId !== col.id) setDragOverColId(col.id); }}
                                onDragLeave={() => { if (dragOverColId === col.id) setDragOverColId(null); }}
                                onDrop={(e) => handleDropOnColumn(e, col.id)}
                            >
                                {/* Header Colonne */}
                                <div className={`px-3.5 py-3 border-b ${accent.border} ${accent.headerBg} flex items-center justify-between gap-2 shrink-0 group/col`}>
                                    <div className="flex items-center gap-2 min-w-0 flex-1">
                                        <button
                                            onClick={() => cycleColumnAccent(col.id)}
                                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${accent.dot} hover:scale-125 transition-transform`}
                                            title="Changer la couleur de colonne"
                                        />
                                        {editingColId === col.id ? (
                                            <input
                                                autoFocus
                                                type="text"
                                                value={editingColLabel}
                                                onChange={e => setEditingColLabel(e.target.value)}
                                                onBlur={() => saveColumnRename(col.id)}
                                                onKeyDown={e => {
                                                    if (e.key === 'Enter') saveColumnRename(col.id);
                                                    if (e.key === 'Escape') setEditingColId(null);
                                                }}
                                                className="flex-1 min-w-0 bg-white dark:bg-[#09090b] border border-zinc-300 dark:border-zinc-700 rounded px-1.5 py-0.5 text-xs font-bold text-zinc-900 dark:text-white outline-none"
                                            />
                                        ) : (
                                            <h3
                                                onDoubleClick={() => { setEditingColId(col.id); setEditingColLabel(col.label); }}
                                                className="font-bold text-xs uppercase tracking-wider text-zinc-800 dark:text-zinc-200 truncate cursor-pointer"
                                                title="Double-cliquer pour renommer"
                                            >
                                                {col.label}
                                            </h3>
                                        )}
                                        <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md ${accent.badge}`}>
                                            {colTasks.length}
                                        </span>
                                    </div>

                                    <div className="flex items-center gap-0.5 opacity-0 group-hover/col:opacity-100 transition-opacity shrink-0">
                                        {colIndex > 0 && (
                                            <button onClick={() => moveColumn(colIndex, -1)} className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white" title="Déplacer à gauche">
                                                <ChevronLeft size={12} />
                                            </button>
                                        )}
                                        {colIndex < board.columns.length - 1 && (
                                            <button onClick={() => moveColumn(colIndex, 1)} className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white" title="Déplacer à droite">
                                                <ChevronRight size={12} />
                                            </button>
                                        )}
                                        <button onClick={() => { setEditingColId(col.id); setEditingColLabel(col.label); }} className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white" title="Renommer">
                                            <Edit2 size={11} />
                                        </button>
                                        {board.columns.length > 1 && (
                                            <button onClick={() => deleteColumn(col.id)} className="p-1 text-zinc-400 hover:text-rose-500" title="Supprimer la colonne">
                                                <Trash2 size={11} />
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* Liste des cartes */}
                                <div className="flex-1 overflow-y-auto p-3 space-y-2.5 custom-scrollbar">
                                    {colTasks.map(task => {
                                        const prio = PRIORITIES[task.priority] || PRIORITIES.medium;
                                        const checkTotal = (task.checklist || []).length;
                                        const checkDone = (task.checklist || []).filter(i => i.done).length;
                                        const commentCount = (task.comments || []).length;
                                        const isOverdue = Boolean(task.due_date && task.due_date < todayISO && !isDoneCol);
                                        const isDueToday = Boolean(task.due_date && task.due_date === todayISO && !isDoneCol);

                                        return (
                                            <div
                                                key={task.id}
                                                draggable
                                                onDragStart={(e) => handleDragStart(e, task.id)}
                                                onDragEnd={() => { setDraggingTaskId(null); setDragOverColId(null); }}
                                                onDragOver={(e) => e.preventDefault()}
                                                onDrop={(e) => handleDropOnTask(e, task)}
                                                onClick={() => setActiveTaskId(task.id)}
                                                className={`bg-white dark:bg-[#111113] p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 cursor-pointer transition-all group/card space-y-2.5 ${draggingTaskId === task.id ? 'opacity-40 scale-95' : ''} ${isDoneCol ? 'opacity-75' : ''}`}
                                            >
                                                {/* Ligne haut : priorité + quick done + delete */}
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-1.5 min-w-0">
                                                        <button
                                                            onClick={(e) => toggleTaskDone(task, e)}
                                                            className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${isDoneCol ? 'bg-emerald-500 border-emerald-500 text-black' : 'border-zinc-300 dark:border-zinc-700 hover:border-zinc-500 text-transparent'}`}
                                                            title={isDoneCol ? 'Rouvrir la tâche' : 'Marquer terminée'}
                                                        >
                                                            <Check size={11} strokeWidth={3} />
                                                        </button>
                                                        <span className={`text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border ${prio.pill}`}>
                                                            {prio.label}
                                                        </span>
                                                    </div>
                                                    <button
                                                        onClick={(e) => deleteTask(task.id, e)}
                                                        className="text-zinc-400 hover:text-rose-500 opacity-60 sm:opacity-0 group-hover/card:opacity-100 transition-opacity p-0.5 shrink-0"
                                                        title="Supprimer"
                                                    >
                                                        <Trash2 size={13} />
                                                    </button>
                                                </div>

                                                {/* Titre */}
                                                <p className={`text-sm font-semibold leading-snug break-words ${isDoneCol ? 'line-through text-zinc-500' : 'text-zinc-900 dark:text-zinc-100'}`}>
                                                    {task.title}
                                                </p>

                                                {/* Tags */}
                                                {task.tags?.length > 0 && (
                                                    <div className="flex flex-wrap gap-1">
                                                        {task.tags.slice(0, 3).map(tag => (
                                                            <span key={tag} className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400">
                                                                #{tag}
                                                            </span>
                                                        ))}
                                                        {task.tags.length > 3 && (
                                                            <span className="text-[10px] font-mono text-zinc-500">+{task.tags.length - 3}</span>
                                                        )}
                                                    </div>
                                                )}

                                                {/* Barre checklist */}
                                                {checkTotal > 0 && (
                                                    <div className="space-y-1">
                                                        <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
                                                            <span className="flex items-center gap-1"><CheckSquare size={11} /> Sous-tâches</span>
                                                            <span className={checkDone === checkTotal ? 'text-emerald-500 font-bold' : ''}>{checkDone}/{checkTotal}</span>
                                                        </div>
                                                        <div className="w-full h-1 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                                                            <div
                                                                className={`h-full transition-all ${checkDone === checkTotal ? 'bg-emerald-500' : 'bg-zinc-500 dark:bg-zinc-300'}`}
                                                                style={{ width: `${Math.round((checkDone / checkTotal) * 100)}%` }}
                                                            />
                                                        </div>
                                                    </div>
                                                )}

                                                {/* Footer : échéance, description icon, commentaires, assigné */}
                                                {(task.due_date || task.description || commentCount > 0 || task.assignee) && (
                                                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/80 text-[10px] font-mono text-zinc-500">
                                                        <div className="flex items-center gap-2 min-w-0">
                                                            {task.due_date && (
                                                                <span className={`flex items-center gap-1 px-1.5 py-0.5 rounded ${isOverdue ? 'bg-rose-500/15 text-rose-500 font-bold' : isDueToday ? 'bg-amber-500/15 text-amber-500 font-bold' : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-500'}`}>
                                                                    <Calendar size={10} />
                                                                    {isOverdue ? `${formatDisplayDate(task.due_date)} !` : isDueToday ? "Auj." : formatDisplayDate(task.due_date)}
                                                                </span>
                                                            )}
                                                            {task.description && <FileText size={11} className="shrink-0" title="Contient une description" />}
                                                            {commentCount > 0 && (
                                                                <span className="flex items-center gap-0.5 shrink-0">
                                                                    <MessageSquare size={10} /> {commentCount}
                                                                </span>
                                                            )}
                                                        </div>

                                                        {task.assignee && (
                                                            <span
                                                                className="px-1.5 py-0.5 rounded bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-bold truncate max-w-[110px]"
                                                                title={`Assigné à ${task.assignee}`}
                                                            >
                                                                {task.assignee.split('@')[0]}
                                                            </span>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}

                                    {colTasks.length === 0 && (
                                        <div className="py-8 text-center border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl text-[10px] font-mono uppercase text-zinc-400">
                                            Aucune tâche
                                        </div>
                                    )}
                                </div>

                                {/* Ajout rapide dans colonne */}
                                <div className="p-2.5 border-t border-zinc-200 dark:border-zinc-800/80 bg-white/60 dark:bg-[#111113]/60 shrink-0">
                                    <div className="flex items-center gap-1.5">
                                        <input
                                            type="text"
                                            value={columnQuickAdds[col.id] || ''}
                                            onChange={e => setColumnQuickAdds(prev => ({ ...prev, [col.id]: e.target.value }))}
                                            onKeyDown={e => e.key === 'Enter' && handleColQuickAdd(col.id)}
                                            placeholder={`+ Ajouter dans ${col.label}...`}
                                            className="flex-1 bg-transparent px-2 py-1 text-xs outline-none text-zinc-800 dark:text-zinc-200 placeholder-zinc-400"
                                        />
                                        {(columnQuickAdds[col.id] || '').trim() && (
                                            <button
                                                onClick={() => handleColQuickAdd(col.id)}
                                                className="p-1 rounded bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]"
                                            >
                                                <Plus size={12} />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* VUE LISTE / TABLEAU */}
            {viewMode === 'list' && (
                <div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
                    <div className="bg-white dark:bg-[#111113] rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                        {filteredTasks.length === 0 ? (
                            <div className="py-16 text-center text-xs font-mono uppercase text-zinc-500">
                                Aucune tâche correspondante
                            </div>
                        ) : (
                            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                                <div className="hidden md:grid grid-cols-12 gap-3 px-4 py-2.5 bg-zinc-50 dark:bg-[#09090b] text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                                    <div className="col-span-5">Tâche</div>
                                    <div className="col-span-2">Colonne</div>
                                    <div className="col-span-2">Priorité</div>
                                    <div className="col-span-1">Échéance</div>
                                    <div className="col-span-2 text-right">Assigné / Actions</div>
                                </div>
                                {filteredTasks.map(task => {
                                    const prio = PRIORITIES[task.priority] || PRIORITIES.medium;
                                    const isDone = doneColIds.has(task.status);
                                    const isOverdue = Boolean(task.due_date && task.due_date < todayISO && !isDone);
                                    const checkTotal = (task.checklist || []).length;
                                    const checkDone = (task.checklist || []).filter(i => i.done).length;

                                    return (
                                        <div
                                            key={task.id}
                                            onClick={() => setActiveTaskId(task.id)}
                                            className="grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-3 px-4 py-3 items-center hover:bg-zinc-50 dark:hover:bg-[#141416] cursor-pointer transition-colors group"
                                        >
                                            <div className="md:col-span-5 flex items-center gap-3 min-w-0">
                                                <button
                                                    onClick={(e) => toggleTaskDone(task, e)}
                                                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${isDone ? 'bg-emerald-500 border-emerald-500 text-black' : 'border-zinc-300 dark:border-zinc-700 text-transparent hover:border-zinc-500'}`}
                                                >
                                                    <Check size={11} strokeWidth={3} />
                                                </button>
                                                <div className="min-w-0 flex-1">
                                                    <p className={`text-sm font-medium truncate ${isDone ? 'line-through text-zinc-500' : 'text-zinc-900 dark:text-zinc-100'}`}>
                                                        {task.title}
                                                    </p>
                                                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                                        {checkTotal > 0 && (
                                                            <span className="text-[10px] font-mono text-zinc-500 flex items-center gap-1">
                                                                <CheckSquare size={10} /> {checkDone}/{checkTotal}
                                                            </span>
                                                        )}
                                                        {(task.tags || []).slice(0, 2).map(tag => (
                                                            <span key={tag} className="text-[10px] font-mono text-zinc-500">#{tag}</span>
                                                        ))}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="md:col-span-2" onClick={e => e.stopPropagation()}>
                                                <select
                                                    value={task.status}
                                                    onChange={e => updateTask(task.id, { status: e.target.value })}
                                                    className="w-full px-2 py-1 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-800 dark:text-zinc-200 outline-none"
                                                >
                                                    {board.columns.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                                                </select>
                                            </div>

                                            <div className="md:col-span-2" onClick={e => e.stopPropagation()}>
                                                <select
                                                    value={task.priority}
                                                    onChange={e => updateTask(task.id, { priority: e.target.value })}
                                                    className={`px-2 py-1 rounded-lg border text-[11px] font-mono font-bold outline-none ${prio.pill}`}
                                                >
                                                    {Object.values(PRIORITIES).map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                                                </select>
                                            </div>

                                            <div className="md:col-span-1 text-[11px] font-mono">
                                                {task.due_date ? (
                                                    <span className={isOverdue ? 'text-rose-500 font-bold' : 'text-zinc-500'}>
                                                        {formatDisplayDate(task.due_date)}
                                                    </span>
                                                ) : (
                                                    <span className="text-zinc-400">—</span>
                                                )}
                                            </div>

                                            <div className="md:col-span-2 flex items-center justify-end gap-2">
                                                {task.assignee && (
                                                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 truncate max-w-[110px]">
                                                        {task.assignee.split('@')[0]}
                                                    </span>
                                                )}
                                                <button
                                                    onClick={(e) => deleteTask(task.id, e)}
                                                    className="p-1.5 text-zinc-400 hover:text-rose-500 opacity-70 sm:opacity-0 group-hover:opacity-100 transition-opacity"
                                                    title="Supprimer"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* MODAL DÉTAIL COMPLET DE LA TÂCHE */}
            {activeTask && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={() => setActiveTaskId(null)}>
                    <div
                        className="bg-white dark:bg-[#111113] rounded-2xl w-full max-w-2xl max-h-[90vh] border border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden"
                        onClick={e => e.stopPropagation()}
                    >
                        {/* Header Modal */}
                        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-4 bg-zinc-50/70 dark:bg-[#09090b] shrink-0">
                            <div className="flex items-start gap-3 flex-1 min-w-0">
                                <button
                                    onClick={() => toggleTaskDone(activeTask)}
                                    className={`mt-1 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${doneColIds.has(activeTask.status) ? 'bg-emerald-500 border-emerald-500 text-black' : 'border-zinc-300 dark:border-zinc-700 text-transparent hover:border-zinc-500'}`}
                                    title="Basculer terminé"
                                >
                                    <Check size={13} strokeWidth={3} />
                                </button>
                                <input
                                    type="text"
                                    value={activeTask.title}
                                    onChange={e => updateTask(activeTask.id, { title: e.target.value })}
                                    className="flex-1 bg-transparent text-lg font-bold text-zinc-900 dark:text-white outline-none min-w-0"
                                    placeholder="Titre de la tâche..."
                                />
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                                <button
                                    onClick={() => duplicateTask(activeTask)}
                                    className="p-2 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/60 dark:hover:bg-zinc-900 transition-colors"
                                    title="Dupliquer la tâche"
                                >
                                    <Copy size={16} />
                                </button>
                                <button
                                    onClick={() => deleteTask(activeTask.id)}
                                    className="p-2 rounded-lg text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                                    title="Supprimer la tâche"
                                >
                                    <Trash2 size={16} />
                                </button>
                                <button
                                    onClick={() => setActiveTaskId(null)}
                                    className="p-2 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/60 dark:hover:bg-zinc-900 transition-colors"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                        </div>

                        {/* Corps Modal */}
                        <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
                            {/* Grille Propriétés */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                                <div>
                                    <label className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block mb-1">Statut</label>
                                    <select
                                        value={activeTask.status}
                                        onChange={e => updateTask(activeTask.id, { status: e.target.value })}
                                        className="w-full px-2.5 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-medium text-zinc-900 dark:text-white outline-none"
                                    >
                                        {board.columns.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                                    </select>
                                </div>

                                <div>
                                    <label className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block mb-1">Priorité</label>
                                    <select
                                        value={activeTask.priority}
                                        onChange={e => updateTask(activeTask.id, { priority: e.target.value })}
                                        className="w-full px-2.5 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-medium text-zinc-900 dark:text-white outline-none"
                                    >
                                        {Object.values(PRIORITIES).map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                                    </select>
                                </div>

                                <div>
                                    <label className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block mb-1">Échéance</label>
                                    <input
                                        type="date"
                                        value={activeTask.due_date || ''}
                                        onChange={e => updateTask(activeTask.id, { due_date: e.target.value })}
                                        className="w-full px-2.5 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-medium text-zinc-900 dark:text-white outline-none"
                                    />
                                </div>

                                <div>
                                    <label className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block mb-1">Assigné à</label>
                                    <select
                                        value={activeTask.assignee || ''}
                                        onChange={e => updateTask(activeTask.id, { assignee: e.target.value })}
                                        className="w-full px-2.5 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-medium text-zinc-900 dark:text-white outline-none"
                                    >
                                        <option value="">Non assigné</option>
                                        {collaborators.map(email => (
                                            <option key={email} value={email}>
                                                {email === cleanCurrentEmail ? `${email} (Moi)` : email}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Description */}
                            <div>
                                <label className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 flex items-center gap-1.5 mb-2">
                                    <FileText size={12} /> Description / Notes
                                </label>
                                <textarea
                                    rows={4}
                                    value={activeTask.description || ''}
                                    onChange={e => updateTask(activeTask.id, { description: e.target.value })}
                                    placeholder="Ajouter du contexte, des liens, critères de validation..."
                                    className="w-full p-3 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-sm text-zinc-900 dark:text-zinc-100 outline-none focus:border-zinc-500 resize-y"
                                />
                            </div>

                            {/* Étiquettes */}
                            <div>
                                <label className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 flex items-center gap-1.5 mb-2">
                                    <Tag size={12} /> Étiquettes
                                </label>
                                <div className="flex flex-wrap items-center gap-1.5 mb-2.5">
                                    {(activeTask.tags || []).map(tag => (
                                        <span key={tag} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold">
                                            #{tag}
                                            <button onClick={() => toggleTagOnTask(tag)} className="hover:opacity-70"><X size={11} /></button>
                                        </span>
                                    ))}
                                    <div className="flex items-center gap-1">
                                        <input
                                            type="text"
                                            value={newTagText}
                                            onChange={e => setNewTagText(e.target.value)}
                                            onKeyDown={e => e.key === 'Enter' && addCustomTag()}
                                            placeholder="Nouveau tag..."
                                            className="px-2.5 py-1 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs outline-none text-zinc-900 dark:text-white w-28"
                                        />
                                        <button onClick={addCustomTag} className="px-2 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-bold text-zinc-700 dark:text-zinc-300">+</button>
                                    </div>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {SUGGESTED_TAGS.filter(t => !(activeTask.tags || []).includes(t)).map(tag => (
                                        <button
                                            key={tag}
                                            onClick={() => toggleTagOnTask(tag)}
                                            className="text-[10px] font-mono px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors"
                                        >
                                            + {tag}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Checklist / Sous-tâches */}
                            <div>
                                <div className="flex items-center justify-between mb-2">
                                    <label className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                                        <CheckSquare size={12} /> Sous-tâches ({(activeTask.checklist || []).filter(i => i.done).length}/{(activeTask.checklist || []).length})
                                    </label>
                                </div>
                                <div className="space-y-1.5 mb-2.5">
                                    {(activeTask.checklist || []).map(item => (
                                        <div key={item.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 group/chk">
                                            <button
                                                onClick={() => toggleChecklistItem(item.id)}
                                                className="flex items-center gap-2.5 flex-1 text-left min-w-0"
                                            >
                                                {item.done
                                                    ? <CheckSquare size={15} className="text-emerald-500 shrink-0" />
                                                    : <Square size={15} className="text-zinc-400 shrink-0" />}
                                                <span className={`text-sm break-words ${item.done ? 'line-through text-zinc-500' : 'text-zinc-800 dark:text-zinc-200'}`}>
                                                    {item.text}
                                                </span>
                                            </button>
                                            <button
                                                onClick={() => removeChecklistItem(item.id)}
                                                className="text-zinc-400 hover:text-rose-500 opacity-60 sm:opacity-0 group-hover/chk:opacity-100 transition-opacity p-1"
                                            >
                                                <X size={13} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                                <div className="flex gap-2">
                                    <input
                                        type="text"
                                        value={newChecklistText}
                                        onChange={e => setNewChecklistText(e.target.value)}
                                        onKeyDown={e => e.key === 'Enter' && addChecklistItem()}
                                        placeholder="Ajouter une étape / sous-tâche..."
                                        className="flex-1 px-3 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                                    />
                                    <button onClick={addChecklistItem} className="px-3 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-bold">Ajouter</button>
                                </div>
                            </div>

                            {/* Commentaires d'équipe */}
                            <div>
                                <label className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 flex items-center gap-1.5 mb-2">
                                    <MessageSquare size={12} /> Commentaires ({(activeTask.comments || []).length})
                                </label>
                                <div className="space-y-2 mb-3">
                                    {(activeTask.comments || []).length === 0 ? (
                                        <p className="text-xs text-zinc-500 italic">Aucun commentaire pour le moment.</p>
                                    ) : (
                                        (activeTask.comments || []).map(c => (
                                            <div key={c.id} className="p-3 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800">
                                                <div className="flex items-center justify-between gap-2 mb-1">
                                                    <span className="text-[10px] font-mono font-bold text-zinc-700 dark:text-zinc-300">
                                                        {c.author === cleanCurrentEmail ? 'Vous' : (c.author || 'Collaborateur')}
                                                    </span>
                                                    <span className="text-[10px] font-mono text-zinc-500">
                                                        {new Date(c.created_at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                                                    </span>
                                                </div>
                                                <p className="text-sm text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap break-words">{c.text}</p>
                                            </div>
                                        ))
                                    )}
                                </div>
                                <form onSubmit={addComment} className="flex gap-2">
                                    <input
                                        type="text"
                                        value={newCommentText}
                                        onChange={e => setNewCommentText(e.target.value)}
                                        placeholder="Écrire un commentaire ou une mise à jour..."
                                        className="flex-1 px-3 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                                    />
                                    <button type="submit" disabled={!newCommentText.trim()} className="px-3 py-2 rounded-xl bg-zinc-900 dark:bg-white disabled:opacity-40 text-white dark:text-[#09090b] text-xs font-bold">Envoyer</button>
                                </form>
                            </div>
                        </div>

                        {/* Footer Meta */}
                        <div className="px-6 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-zinc-500 shrink-0">
                            <span>Créée par {activeTask.created_by || 'moi'}</span>
                            <span>
                                Modifiée le {new Date(activeTask.updated_at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                            </span>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
