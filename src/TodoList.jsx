import { useState, useMemo, useEffect } from 'react';
import {
    Plus, Trash2, Clock, Hash, GripVertical, Edit2, Users,
    Search, X, List, LayoutDashboard, PanelLeftClose, PanelLeftOpen,
    FolderInput, Copy, ChevronLeft, ChevronRight, Layers, Check, AlertCircle
} from 'lucide-react';
import { supabase } from './supabaseClient';
import { insertNotifications } from './utils/notificationRouting';
import {
    buildCleanTodoState,
    filterAccessibleTodoLists,
    filterAccessibleTodos,
    normalizeTodoEmail,
} from './utils/todoAccess';

const PRIORITIES = {
    high: {
        id: 'high',
        label: 'Haute',
        badge: 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/30',
        rank: 3,
    },
    medium: {
        id: 'medium',
        label: 'Moyenne',
        badge: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/30',
        rank: 2,
    },
    low: {
        id: 'low',
        label: 'Basse',
        badge: 'text-sky-600 dark:text-sky-400 bg-sky-500/10 border-sky-500/30',
        rank: 1,
    },
};

const COLUMNS = [
    { id: 'todo', label: 'À faire', dot: 'bg-zinc-400' },
    { id: 'doing', label: 'En cours', dot: 'bg-amber-500' },
    { id: 'done', label: 'Terminé', dot: 'bg-emerald-500' },
];

const generateUUID = () => {
    try {
        if (typeof crypto !== 'undefined' && crypto.randomUUID) {
            return crypto.randomUUID();
        }
    } catch {
        // Fallback below
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
};

const getDeadlineMeta = (deadline, isCompleted) => {
    if (!deadline) return null;
    const d = new Date(`${deadline}T00:00:00`);
    if (Number.isNaN(d.getTime())) return null;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.round((d - today) / (1000 * 60 * 60 * 24));
    const formatted = d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });

    if (!isCompleted && diffDays < 0) {
        return { label: `RETARD (${formatted})`, cls: 'text-rose-500 border-rose-500/30 bg-rose-500/10', isOverdue: true, isToday: false };
    }
    if (!isCompleted && diffDays === 0) {
        return { label: "AUJOURD'HUI", cls: 'text-amber-500 border-amber-500/30 bg-amber-500/10', isOverdue: false, isToday: true };
    }
    return { label: formatted, cls: 'text-zinc-500 border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b]', isOverdue: false, isToday: false };
};

export default function TodoList({ data, updateData }) {
    const currentEmail = (data?.profile?.email || '').trim().toLowerCase();
    const currentUserId = data?.profile?.id;
    const isDark = data?.settings?.theme === 'dark';

    // Saisie tâche
    const [newTaskText, setNewTaskText] = useState('');
    const [newTaskPriority, setNewTaskPriority] = useState('medium');
    const [newTaskDeadline, setNewTaskDeadline] = useState('');
    const [newTaskStatus, setNewTaskStatus] = useState('todo');
    const [editingTaskId, setEditingTaskId] = useState(null);

    // Filtres, tri & recherche
    const [filter, setFilter] = useState('all'); // 'all' | 'todo' | 'doing' | 'urgent' | 'overdue' | 'completed'
    const [sortBy, setSortBy] = useState('priority'); // 'priority' | 'deadline' | 'recent' | 'alpha'
    const [searchQuery, setSearchQuery] = useState('');

    // Navigation & Vue (menu latéral plié par défaut)
    const [viewMode, setViewMode] = useState('list'); // 'list' | 'kanban'
    const [activeListId, setActiveListId] = useState('default');
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(true);
    const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

    // Listes (Ajout / Renommage)
    const [isAddingList, setIsAddingList] = useState(false);
    const [newListTitle, setNewListTitle] = useState('');
    const [renamingListId, setRenamingListId] = useState(null);
    const [renamingListValue, setRenamingListValue] = useState('');

    // Drag & drop + modales + alerte synchro
    const [draggingTaskId, setDraggingTaskId] = useState(null);
    const [dragOverCol, setDragOverCol] = useState(null);
    const [movingTask, setMovingTask] = useState(null);
    const [showShareModal, setShowShareModal] = useState(false);
    const [shareEmail, setShareEmail] = useState('');
    const [syncNotice, setSyncNotice] = useState(null);

    const todos = data?.todos || [];
    const todoListsFromData = data?.todoLists || [];
    const todoListShares = data?.todo_list_shares || [];

    const allLists = useMemo(() => [
        { id: 'default', name: 'To-Do', color: 'zinc', user_id: currentUserId },
        ...filterAccessibleTodoLists({
            todoLists: todoListsFromData,
            todoListShares,
            currentUserId,
            currentEmail,
        }).filter(l => String(l.id) !== 'default'),
    ], [todoListsFromData, todoListShares, currentUserId, currentEmail]);

    const accessibleListIdsSet = useMemo(() => new Set(allLists.map(l => String(l.id))), [allLists]);

    const accessibleTodos = useMemo(() => (
        filterAccessibleTodos({
            todos,
            todoLists: allLists,
            todoListShares,
            currentUserId,
            currentEmail,
        })
    ), [todos, allLists, todoListShares, currentUserId, currentEmail]);

    const isSharedWithMe = (listId) => {
        if (listId === 'default' || listId === '__all__') return false;
        const list = todoListsFromData.find(l => String(l.id) === String(listId));
        return Boolean(list && list.user_id && currentUserId && list.user_id !== currentUserId);
    };

    const getShareCount = (listId) => {
        if (listId === 'default' || listId === '__all__') return 0;
        return todoListShares.filter(s => String(s.list_id) === String(listId) && s.user_email?.trim().toLowerCase() !== currentEmail).length;
    };

    const canMoveTask = (todo) => {
        if (!todo) return false;
        const lid = String(todo.listId || todo.list_id || 'default');
        if (lid === 'default') return !todo.user_id || !currentUserId || todo.user_id === currentUserId;
        const list = allLists.find(l => String(l.id) === lid);
        return Boolean(list && (!list.user_id || !currentUserId || list.user_id === currentUserId));
    };

    const cancelEditing = () => {
        setEditingTaskId(null);
        setNewTaskText('');
        setNewTaskPriority('medium');
        setNewTaskDeadline('');
        setNewTaskStatus('todo');
    };

    // Sécurité temps réel : éjection si liste active ou tâche en cours d'édition déplacée / retirée du partage
    useEffect(() => {
        if (activeListId !== '__all__' && !allLists.some(l => String(l.id) === String(activeListId))) {
            setActiveListId('default');
            setShowShareModal(false);
            setSyncNotice("Vous n'avez plus accès à cette liste.");
        }
    }, [allLists, activeListId]);

    useEffect(() => {
        if (editingTaskId && !accessibleTodos.some(t => String(t.id) === String(editingTaskId))) {
            cancelEditing();
            setSyncNotice('La tâche en cours de modification a été déplacée vers une liste privée ou supprimée.');
        }
        if (movingTask && !accessibleTodos.some(t => String(t.id) === String(movingTask.id))) {
            setMovingTask(null);
        }
    }, [accessibleTodos, editingTaskId, movingTask]);

    // DeepLink depuis NotificationCenter (liste partagée ou tâche ciblée)
    useEffect(() => {
        const applyDeepLink = (raw = null) => {
            try {
                const dl = raw || JSON.parse(localStorage.getItem('pendingDeepLink') || 'null');
                if (!dl || dl.type !== 'todo_list') return;
                if (dl.timestamp && Date.now() - dl.timestamp > 15000) {
                    localStorage.removeItem('pendingDeepLink');
                    return;
                }
                if (dl.itemId) {
                    const matchedList = allLists.find(l => String(l.id) === String(dl.itemId));
                    if (matchedList) {
                        setActiveListId(matchedList.id);
                        localStorage.removeItem('pendingDeepLink');
                        return;
                    }
                    const matchedTask = accessibleTodos.find(t => String(t.id) === String(dl.itemId));
                    if (matchedTask) {
                        const lid = String(matchedTask.listId || matchedTask.list_id || 'default');
                        if (allLists.some(l => String(l.id) === lid)) {
                            setActiveListId(lid);
                        }
                        localStorage.removeItem('pendingDeepLink');
                    }
                } else {
                    localStorage.removeItem('pendingDeepLink');
                }
            } catch {
                // ignore malformed deep link
            }
        };

        applyDeepLink();
        const onDeepLinkEvt = (e) => applyDeepLink(e?.detail || null);
        window.addEventListener('alife:deeplink', onDeepLinkEvt);
        return () => window.removeEventListener('alife:deeplink', onDeepLinkEvt);
    }, [allLists, accessibleTodos]);

    useEffect(() => {
        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                setShowShareModal(false);
                setMovingTask(null);
                setIsAddingList(false);
                setRenamingListId(null);
                if (editingTaskId) cancelEditing();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [editingTaskId]);

    const currentListTodos = useMemo(() => {
        if (activeListId === '__all__') return accessibleTodos;
        return accessibleTodos.filter(t => String(t.listId || t.list_id || 'default') === String(activeListId));
    }, [accessibleTodos, activeListId]);

    const stats = useMemo(() => {
        const total = currentListTodos.length;
        const completed = currentListTodos.filter(t => t.completed).length;
        const doing = currentListTodos.filter(t => !t.completed && t.status === 'doing').length;
        const urgent = currentListTodos.filter(t => !t.completed && t.priority === 'high').length;
        const overdue = currentListTodos.filter(t => getDeadlineMeta(t.deadline, t.completed)?.isOverdue).length;
        const percentage = total === 0 ? 0 : Math.round((completed / total) * 100);
        return { total, completed, doing, urgent, overdue, percentage };
    }, [currentListTodos]);

    const filteredTodos = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return currentListTodos
            .filter(t => {
                if (filter === 'todo' && (t.completed || t.status === 'doing')) return false;
                if (filter === 'doing' && (t.completed || t.status !== 'doing')) return false;
                if (filter === 'completed' && !t.completed) return false;
                if (filter === 'urgent' && (t.completed || t.priority !== 'high')) return false;
                if (filter === 'overdue' && !getDeadlineMeta(t.deadline, t.completed)?.isOverdue) return false;
                if (q && !(t.text || '').toLowerCase().includes(q)) return false;
                return true;
            })
            .sort((a, b) => {
                if (a.completed !== b.completed) return a.completed ? 1 : -1;
                if (sortBy === 'alpha') return (a.text || '').localeCompare(b.text || '', 'fr');
                if (sortBy === 'recent') return Number(b.id) - Number(a.id);
                if (sortBy === 'deadline') {
                    if (a.deadline && b.deadline) return a.deadline.localeCompare(b.deadline);
                    if (a.deadline) return -1;
                    if (b.deadline) return 1;
                }
                const rA = (PRIORITIES[a.priority] || PRIORITIES.medium).rank;
                const rB = (PRIORITIES[b.priority] || PRIORITIES.medium).rank;
                if (rB !== rA) return rB - rA;
                return Number(b.id) - Number(a.id);
            });
    }, [currentListTodos, filter, sortBy, searchQuery]);

    // Jauge
    const radius = 36;
    const circumference = 2 * Math.PI * radius;
    const strokeDashoffset = circumference - (stats.percentage / 100) * circumference;

    // Actions tâches (avec garde expected_list_id pour éviter toute écriture après déplacement vers privé)
    const handleSaveTask = (e) => {
        if (e) e.preventDefault();
        if (!newTaskText.trim()) return;
        setSyncNotice(null);

        if (editingTaskId) {
            const target = accessibleTodos.find(t => String(t.id) === String(editingTaskId));
            if (!target) {
                cancelEditing();
                return;
            }
            const nextStatus = newTaskStatus || target.status || 'todo';
            const nextCompleted = nextStatus === 'done';
            const patch = {
                text: newTaskText.trim(),
                priority: newTaskPriority,
                deadline: newTaskDeadline || null,
                status: nextStatus,
                completed: nextCompleted,
            };
            const nextTodos = todos.map(t => (String(t.id) === String(editingTaskId) ? { ...t, ...patch } : t));
            updateData(
                { ...data, todos: nextTodos },
                { table: 'todos', id: editingTaskId, data: patch, action: 'update', expected_list_id: target.listId || target.list_id || 'default' }
            );
            cancelEditing();
            return;
        }

        const targetListId = activeListId === '__all__' ? 'default' : activeListId;
        const newTodo = {
            id: Date.now(),
            text: newTaskText.trim(),
            completed: newTaskStatus === 'done',
            priority: newTaskPriority,
            deadline: newTaskDeadline || null,
            list_id: targetListId,
            status: newTaskStatus || 'todo',
            user_id: currentUserId,
        };

        updateData(
            { ...data, todos: [...todos, newTodo] },
            { table: 'todos', data: newTodo, action: 'insert' }
        );

        setNewTaskText('');
        setNewTaskDeadline('');
        setNewTaskPriority('medium');
        setNewTaskStatus('todo');
    };

    const startEditing = (todo) => {
        setEditingTaskId(todo.id);
        setNewTaskText(todo.text || '');
        setNewTaskPriority(todo.priority || 'medium');
        setNewTaskDeadline(todo.deadline || '');
        setNewTaskStatus(todo.completed ? 'done' : (todo.status || 'todo'));
    };

    const toggleTodo = (id) => {
        const target = accessibleTodos.find(t => String(t.id) === String(id));
        if (!target) return;
        const nextCompleted = !target.completed;
        const nextStatus = nextCompleted ? 'done' : 'todo';
        const nextTodos = todos.map(t => (String(t.id) === String(id) ? { ...t, completed: nextCompleted, status: nextStatus } : t));
        updateData(
            { ...data, todos: nextTodos },
            { table: 'todos', id: target.id, data: { completed: nextCompleted, status: nextStatus }, action: 'update', expected_list_id: target.listId || target.list_id || 'default' }
        );
    };

    const updateStatus = (id, newStatus) => {
        const target = accessibleTodos.find(t => String(t.id) === String(id));
        if (!target) return;
        const nextCompleted = newStatus === 'done';
        const nextTodos = todos.map(t => (String(t.id) === String(id) ? { ...t, status: newStatus, completed: nextCompleted } : t));
        updateData(
            { ...data, todos: nextTodos },
            { table: 'todos', id: target.id, data: { status: newStatus, completed: nextCompleted }, action: 'update', expected_list_id: target.listId || target.list_id || 'default' }
        );
    };

    const cyclePriority = (todo) => {
        const order = ['low', 'medium', 'high'];
        const cur = order.indexOf(todo.priority || 'medium');
        const next = order[(cur + 1) % order.length];
        const nextTodos = todos.map(t => (String(t.id) === String(todo.id) ? { ...t, priority: next } : t));
        updateData(
            { ...data, todos: nextTodos },
            { table: 'todos', id: todo.id, data: { priority: next }, action: 'update', expected_list_id: todo.listId || todo.list_id || 'default' }
        );
    };

    const duplicateTodo = (todo) => {
        const targetList = todo.listId || todo.list_id || 'default';
        const copy = {
            id: Date.now(),
            text: `${todo.text} (copie)`,
            completed: false,
            priority: todo.priority || 'medium',
            deadline: todo.deadline || null,
            list_id: targetList,
            status: 'todo',
            user_id: currentUserId,
        };
        updateData(
            { ...data, todos: [...todos, copy] },
            { table: 'todos', data: copy, action: 'insert' }
        );
    };

    const moveTodoToList = (todo, targetListId) => {
        if (!todo || !targetListId) {
            setMovingTask(null);
            return;
        }
        if (!canMoveTask(todo)) {
            alert("Vous ne pouvez pas déplacer une tâche hors d'une liste qui ne vous appartient pas.");
            setMovingTask(null);
            return;
        }
        const targetListObj = allLists.find(l => String(l.id) === String(targetListId));
        if (!targetListObj || (targetListObj.user_id && currentUserId && targetListObj.user_id !== currentUserId)) {
            alert("Vous ne pouvez déplacer une tâche que vers l'une de vos listes.");
            setMovingTask(null);
            return;
        }

        const curList = String(todo.listId || todo.list_id || 'default');
        if (curList === String(targetListId)) {
            setMovingTask(null);
            return;
        }
        const nextOwnerId = currentUserId || todo.user_id;
        const patch = nextOwnerId && todo.user_id !== nextOwnerId
            ? { list_id: targetListId, user_id: nextOwnerId }
            : { list_id: targetListId };

        const nextTodos = todos.map(t => (
            String(t.id) === String(todo.id)
                ? { ...t, list_id: targetListId, listId: targetListId, ...(patch.user_id ? { user_id: patch.user_id } : {}) }
                : t
        ));
        updateData(
            { ...data, todos: nextTodos },
            { table: 'todos', id: todo.id, data: patch, action: 'update', expected_list_id: curList }
        );
        if (String(editingTaskId) === String(todo.id)) cancelEditing();
        setMovingTask(null);
    };

    const deleteTodo = (id) => {
        if (!window.confirm('Supprimer cette tâche ?')) return;
        const target = accessibleTodos.find(t => String(t.id) === String(id));
        if (String(editingTaskId) === String(id)) cancelEditing();
        updateData(
            { ...data, todos: todos.filter(t => String(t.id) !== String(id)) },
            { table: 'todos', id, action: 'delete', expected_list_id: target?.listId || target?.list_id || 'default' }
        );
    };

    const clearCompleted = () => {
        const todosToDelete = currentListTodos.filter(t => t.completed);
        if (todosToDelete.length === 0) return;
        if (!window.confirm(`Supprimer ${todosToDelete.length} tâche(s) terminée(s) ?`)) return;

        const deleteIds = new Set(todosToDelete.map(t => String(t.id)));
        const remainingTodos = todos.filter(t => !deleteIds.has(String(t.id)));
        const dbActions = todosToDelete.map(t => ({
            table: 'todos',
            id: t.id,
            action: 'delete',
            expected_list_id: t.listId || t.list_id || 'default',
        }));
        updateData({ ...data, todos: remainingTodos }, dbActions);
    };

    // Drag & drop
    const handleDragStart = (e, taskId) => {
        setDraggingTaskId(taskId);
        e.dataTransfer.setData('taskId', String(taskId));
        e.dataTransfer.effectAllowed = 'move';
    };

    const handleDragOver = (e, colId) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (dragOverCol !== colId) setDragOverCol(colId);
    };

    const handleDrop = (e, newStatus) => {
        e.preventDefault();
        const taskId = e.dataTransfer.getData('taskId');
        if (taskId) updateStatus(taskId, newStatus);
        setDraggingTaskId(null);
        setDragOverCol(null);
    };

    // Listes
    const addList = () => {
        if (!newListTitle.trim()) return;
        const listId = Date.now().toString();
        const newList = { id: listId, name: newListTitle.trim(), color: 'zinc', user_id: currentUserId };
        updateData(
            { ...data, todoLists: [...todoListsFromData, newList] },
            { table: 'todo_lists', data: newList, action: 'insert' }
        );
        setNewListTitle('');
        setIsAddingList(false);
        setActiveListId(newList.id);
    };

    const commitRenameList = () => {
        if (!renamingListId) return;
        const clean = renamingListValue.trim();
        if (clean && renamingListId !== 'default') {
            const nextLists = todoListsFromData.map(l => (String(l.id) === String(renamingListId) ? { ...l, name: clean } : l));
            updateData(
                { ...data, todoLists: nextLists },
                { table: 'todo_lists', id: renamingListId, data: { name: clean }, action: 'update' }
            );
        }
        setRenamingListId(null);
        setRenamingListValue('');
    };

    const deleteList = (id) => {
        if (id === 'default' || id === '__all__') return;
        if (!window.confirm('Supprimer cette liste et toutes ses tâches ?')) return;
        const idStr = String(id);
        const newLists = todoListsFromData.filter(l => String(l.id) !== idStr);
        const newTodos = todos.filter(t => String(t.listId || t.list_id || 'default') !== idStr);
        const newShares = todoListShares.filter(s => String(s.list_id) !== idStr);
        if (editingTaskId) {
            const editingTask = todos.find(t => String(t.id) === String(editingTaskId));
            if (editingTask && String(editingTask.listId || editingTask.list_id || 'default') === idStr) {
                cancelEditing();
            }
        }
        if (movingTask && String(movingTask.listId || movingTask.list_id || 'default') === idStr) {
            setMovingTask(null);
        }
        updateData(
            { ...data, todoLists: newLists, todos: newTodos, todo_list_shares: newShares },
            [
                { table: 'todos', filter: { column: 'list_id', value: id }, action: 'delete' },
                { table: 'todo_list_shares', filter: { column: 'list_id', value: id }, action: 'delete' },
                { table: 'todo_lists', id, action: 'delete' },
            ]
        );
        if (String(activeListId) === idStr) setActiveListId('default');
    };

    // Partage
    const addShare = () => {
        const clean = shareEmail.trim().toLowerCase();
        if (!clean || clean === currentEmail) return;
        if (todoListShares.some(s => String(s.list_id) === String(activeListId) && s.user_email?.trim().toLowerCase() === clean)) {
            return;
        }
        const newShare = { id: generateUUID(), list_id: activeListId, user_email: clean, owner_id: currentUserId };
        const targetList = allLists.find(l => String(l.id) === String(activeListId));
        updateData(
            { ...data, todo_list_shares: [...todoListShares, newShare] },
            { table: 'todo_list_shares', data: newShare, action: 'insert' }
        );
        insertNotifications(supabase, [{
            user_email: clean,
            title: 'Liste To-Do partagée',
            message: `${currentEmail || 'Un collaborateur'} a partagé la liste « ${targetList?.name || 'To-Do'} » avec vous`,
            type: 'todo',
            link: `?module=todo&id=${activeListId}`,
        }]);
        setShareEmail('');
    };

    const removeShare = async (shareOrId) => {
        const shareObj = typeof shareOrId === 'object' && shareOrId !== null
            ? shareOrId
            : todoListShares.find(s => String(s.id) === String(shareOrId));
        const shareId = shareObj?.id || shareOrId;
        const targetEmail = normalizeTodoEmail(shareObj?.user_email);
        const listId = shareObj?.list_id ?? activeListId;

        if (shareId) {
            try {
                await supabase.from('todo_list_shares').delete().eq('id', shareId);
                if (targetEmail && listId) {
                    await supabase.from('todo_list_shares').delete().eq('list_id', listId).ilike('user_email', targetEmail);
                }
            } catch (err) {
                console.error('Erreur retrait collaborateur To-Do:', err);
            }
        }

        const nextShares = todoListShares.filter(s =>
            String(s.id) !== String(shareId) &&
            !(targetEmail && listId && String(s.list_id) === String(listId) && normalizeTodoEmail(s.user_email) === targetEmail)
        );
        updateData(
            { ...data, todo_list_shares: nextShares },
            { table: 'todo_list_shares', action: 'broadcast' }
        );
    };

    const activeListObj = activeListId === '__all__'
        ? { id: '__all__', name: 'Toutes les tâches' }
        : allLists.find(l => String(l.id) === String(activeListId)) || allLists[0];

    const getPriorityObj = (prioKey) => PRIORITIES[prioKey] || PRIORITIES.medium;

    const ownedMoveDestinations = useMemo(() => {
        return allLists.filter(l => !l.user_id || !currentUserId || l.user_id === currentUserId);
    }, [allLists, currentUserId]);

    const renderSidebarContent = (collapsed = false) => (
        <div className={`${collapsed ? 'p-2.5' : 'p-4'} flex flex-col h-full`}>
            <div className={`flex items-center gap-3 mb-5 ${collapsed ? 'justify-center' : 'justify-between'}`}>
                {!collapsed && (
                    <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                        Espaces To-Do
                    </span>
                )}
                <button
                    onClick={() => {
                        if (isMobileSidebarOpen) setIsMobileSidebarOpen(false);
                        else setIsSidebarCollapsed(!isSidebarCollapsed);
                    }}
                    className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-500"
                    title={collapsed ? 'Déplier le menu' : 'Replier le menu'}
                >
                    {isMobileSidebarOpen ? <X size={16} /> : (collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />)}
                </button>
            </div>

            <nav className="space-y-1 flex-1 overflow-y-auto custom-scrollbar">
                {/* Vue globale Toutes les tâches */}
                <button
                    onClick={() => { setActiveListId('__all__'); setIsMobileSidebarOpen(false); }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs transition-colors ${activeListId === '__all__' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-bold' : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'} ${collapsed ? 'justify-center px-0' : ''}`}
                    title="Toutes les tâches"
                >
                    <span className="flex items-center gap-2.5 truncate">
                        <Layers size={15} className="shrink-0" />
                        {!collapsed && <span className="truncate">Toutes les tâches</span>}
                    </span>
                    {!collapsed && (
                        <span className="text-[10px] font-mono opacity-75">
                            {accessibleTodos.filter(t => !t.completed).length}
                        </span>
                    )}
                </button>

                <div className="h-px bg-zinc-200 dark:bg-zinc-800 my-2" />

                {allLists.map(list => {
                    const isActive = String(activeListId) === String(list.id);
                    const openCount = accessibleTodos.filter(t => !t.completed && String(t.listId || t.list_id || 'default') === String(list.id)).length;
                    const shared = isSharedWithMe(list.id);
                    const isRenaming = String(renamingListId) === String(list.id);

                    return (
                        <div key={list.id} className="group relative">
                            {isRenaming && !collapsed ? (
                                <div className="flex items-center gap-1 px-2 py-1 bg-zinc-100 dark:bg-[#111113] rounded-lg border border-zinc-400 dark:border-zinc-600">
                                    <input
                                        autoFocus
                                        value={renamingListValue}
                                        onChange={e => setRenamingListValue(e.target.value)}
                                        onKeyDown={e => {
                                            if (e.key === 'Enter') commitRenameList();
                                            if (e.key === 'Escape') setRenamingListId(null);
                                        }}
                                        onBlur={commitRenameList}
                                        className="flex-1 min-w-0 bg-transparent text-xs font-semibold outline-none text-zinc-900 dark:text-white"
                                    />
                                    <button onClick={commitRenameList} className="text-emerald-500 p-0.5"><Check size={12} /></button>
                                </div>
                            ) : (
                                <button
                                    onClick={() => { setActiveListId(list.id); setIsMobileSidebarOpen(false); }}
                                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs transition-colors ${isActive ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-bold' : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'} ${collapsed ? 'justify-center px-0' : ''}`}
                                    title={`${list.name} (${openCount})`}
                                >
                                    <span className="flex items-center gap-2.5 min-w-0">
                                        <Hash size={14} className="shrink-0" />
                                        {!collapsed && <span className="truncate">{list.name}</span>}
                                        {!collapsed && shared && (
                                            <span className="text-[8px] font-mono uppercase px-1 py-0.5 rounded border border-current opacity-70">Part.</span>
                                        )}
                                    </span>

                                    {!collapsed && (
                                        <span className="text-[10px] font-mono opacity-75 shrink-0 group-hover:hidden">
                                            {openCount}
                                        </span>
                                    )}
                                </button>
                            )}

                            {!collapsed && !isRenaming && list.id !== 'default' && !shared && (
                                <div className="hidden group-hover:flex items-center gap-0.5 absolute right-1.5 top-1/2 -translate-y-1/2 bg-inherit">
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setRenamingListId(list.id);
                                            setRenamingListValue(list.name);
                                        }}
                                        className={`p-1 rounded ${isActive ? 'text-zinc-400 hover:text-white dark:hover:text-black' : 'text-zinc-400 hover:text-zinc-900 dark:hover:text-white'}`}
                                        title="Renommer"
                                    >
                                        <Edit2 size={11} />
                                    </button>
                                    <button
                                        onClick={(e) => { e.stopPropagation(); deleteList(list.id); }}
                                        className="p-1 text-zinc-400 hover:text-rose-500 rounded"
                                        title="Supprimer"
                                    >
                                        <Trash2 size={11} />
                                    </button>
                                </div>
                            )}
                        </div>
                    );
                })}
            </nav>

            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800">
                <button
                    onClick={() => {
                        if (collapsed) setIsSidebarCollapsed(false);
                        setIsAddingList(v => !v);
                    }}
                    className={`w-full flex items-center gap-2 py-2 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 hover:border-zinc-400 ${collapsed ? 'justify-center px-0' : ''}`}
                    title="Nouvelle liste"
                >
                    <Plus size={13} /> {!collapsed && 'Nouvelle liste'}
                </button>
                {isAddingList && !collapsed && (
                    <div className="flex gap-1 mt-2">
                        <input
                            autoFocus
                            className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#111113] text-zinc-900 dark:text-white outline-none"
                            placeholder="Nom de liste..."
                            value={newListTitle}
                            onChange={e => setNewListTitle(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && addList()}
                        />
                        <button onClick={addList} className="px-2.5 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold">OK</button>
                    </div>
                )}
            </div>
        </div>
    );

    const colOrder = ['todo', 'doing', 'done'];

    return (
        <div className={`flex h-screen transition-colors duration-200 ${isDark ? 'bg-[#09090b] text-zinc-100' : 'bg-zinc-50 text-zinc-900'}`}>
            {/* SIDEBAR DESKTOP (Repliée par défaut) */}
            <aside className={`border-r hidden md:flex flex-col shrink-0 transition-all duration-200 ${isSidebarCollapsed ? 'w-14' : 'w-64'} bg-white dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800`}>
                {renderSidebarContent(isSidebarCollapsed)}
            </aside>

            {/* SIDEBAR MOBILE DRAWER */}
            {isMobileSidebarOpen && (
                <div className="fixed inset-0 z-50 md:hidden bg-black/60 backdrop-blur-sm flex" onClick={() => setIsMobileSidebarOpen(false)}>
                    <aside className="w-72 h-full bg-white dark:bg-[#09090b] border-r border-zinc-200 dark:border-zinc-800" onClick={e => e.stopPropagation()}>
                        {renderSidebarContent(false)}
                    </aside>
                </div>
            )}

            {/* MAIN */}
            <main className="flex-1 flex flex-col overflow-hidden w-full min-w-0">
                {/* HEADER BRUT + STATS */}
                <header className="px-6 py-5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] flex flex-wrap justify-between items-center gap-4 shrink-0">
                    <div className="flex items-center gap-4">
                        <button
                            onClick={() => setIsMobileSidebarOpen(true)}
                            className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 md:hidden text-zinc-500"
                            title="Listes"
                        >
                            <PanelLeftOpen size={18} />
                        </button>

                        <div className="relative w-16 h-16 flex items-center justify-center shrink-0">
                            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                                <circle cx="50" cy="50" r={radius} stroke={isDark ? 'rgba(255,255,255,0.08)' : '#e4e4e7'} strokeWidth="8" fill="none" />
                                <circle
                                    cx="50"
                                    cy="50"
                                    r={radius}
                                    stroke="currentColor"
                                    strokeWidth="8"
                                    fill="none"
                                    strokeDasharray={circumference}
                                    strokeDashoffset={strokeDashoffset}
                                    className="text-zinc-900 dark:text-white transition-all duration-700"
                                    strokeLinecap="round"
                                />
                            </svg>
                            <span className="absolute text-xs font-mono font-bold">{stats.percentage}%</span>
                        </div>

                        <div>
                            <div className="flex items-center gap-2">
                                <h2 className="text-xl md:text-2xl font-black tracking-tight">{activeListObj?.name}</h2>
                                {isSharedWithMe(activeListId) && (
                                    <span className="px-2 py-0.5 rounded border border-amber-500/30 bg-amber-500/10 text-[9px] font-mono font-bold uppercase text-amber-500">
                                        Partagée
                                    </span>
                                )}
                                {getShareCount(activeListId) > 0 && (
                                    <span className="px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-[9px] font-mono font-bold uppercase text-zinc-500">
                                        {getShareCount(activeListId)} invité{getShareCount(activeListId) > 1 ? 's' : ''}
                                    </span>
                                )}
                            </div>
                            <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-zinc-500 mt-1">
                                <span>{stats.completed}/{stats.total} terminées</span>
                                {stats.doing > 0 && <span className="text-amber-500">· {stats.doing} en cours</span>}
                                {stats.urgent > 0 && <span className="text-rose-500">· {stats.urgent} urgente{stats.urgent > 1 ? 's' : ''}</span>}
                                {stats.overdue > 0 && <span className="text-rose-500 font-bold">· {stats.overdue} en retard</span>}
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {activeListId !== 'default' && activeListId !== '__all__' && (
                            <button
                                onClick={() => setShowShareModal(true)}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-bold border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-zinc-700 dark:text-zinc-300 hover:border-zinc-400"
                            >
                                <Users size={14} /> Partage
                            </button>
                        )}
                        <div className="flex p-0.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] font-mono text-[11px]">
                            <button
                                onClick={() => setViewMode('list')}
                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-bold transition-colors ${viewMode === 'list' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                            >
                                <List size={13} /> Liste
                            </button>
                            <button
                                onClick={() => setViewMode('kanban')}
                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-bold transition-colors ${viewMode === 'kanban' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                            >
                                <LayoutDashboard size={13} /> Kanban
                            </button>
                        </div>
                    </div>
                </header>

                <div className="flex-1 overflow-y-auto px-6 py-5 pb-20 custom-scrollbar space-y-5">
                    {syncNotice && (
                        <div className="flex items-center justify-between gap-3 px-4 py-2 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-mono">
                            <span className="flex items-center gap-2"><AlertCircle size={14} /> {syncNotice}</span>
                            <button onClick={() => setSyncNotice(null)} className="hover:opacity-70"><X size={14} /></button>
                        </div>
                    )}

                    {/* FORMULAIRE AJOUT / ÉDITION RAPIDE */}
                    <form
                        onSubmit={handleSaveTask}
                        className={`rounded-xl border p-3 transition-colors bg-white dark:bg-[#111113] ${editingTaskId ? 'border-zinc-900 dark:border-white' : 'border-zinc-200 dark:border-zinc-800 focus-within:border-zinc-400 dark:focus-within:border-zinc-600'}`}
                    >
                        <div className="flex items-center gap-2">
                            <input
                                type="text"
                                placeholder={editingTaskId ? 'Modifier la tâche...' : 'Nouvelle tâche...'}
                                value={newTaskText}
                                onChange={e => setNewTaskText(e.target.value)}
                                className="flex-1 bg-transparent border-none outline-none text-sm md:text-base font-medium px-2 py-1 text-zinc-900 dark:text-white placeholder:text-zinc-400"
                            />
                            {editingTaskId && (
                                <button
                                    type="button"
                                    onClick={cancelEditing}
                                    className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-500 hover:text-rose-500"
                                >
                                    Annuler
                                </button>
                            )}
                            <button
                                type="submit"
                                className="px-4 py-2 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-lg text-xs font-mono font-bold hover:opacity-90 flex items-center gap-1.5"
                            >
                                {editingTaskId ? <><Check size={14} /> Enregistrer</> : <><Plus size={14} /> Ajouter</>}
                            </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 mt-2.5 pt-2.5 border-t border-zinc-100 dark:border-zinc-800/80 text-[10px] font-mono">
                            {/* Priorité segmentée */}
                            <div className="flex items-center gap-1">
                                <span className="text-zinc-400 uppercase mr-1">Priorité:</span>
                                {['low', 'medium', 'high'].map(key => (
                                    <button
                                        key={key}
                                        type="button"
                                        onClick={() => setNewTaskPriority(key)}
                                        className={`px-2 py-1 rounded border font-bold transition-colors ${newTaskPriority === key ? PRIORITIES[key].badge : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                    >
                                        {PRIORITIES[key].label}
                                    </button>
                                ))}
                            </div>

                            <div className="h-3.5 w-px bg-zinc-200 dark:bg-zinc-800 hidden sm:block" />

                            {/* Échéance */}
                            <div className="flex items-center gap-1.5">
                                <span className="text-zinc-400 uppercase">Échéance:</span>
                                <input
                                    type="date"
                                    value={newTaskDeadline}
                                    onChange={e => setNewTaskDeadline(e.target.value)}
                                    className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded px-2 py-0.5 text-[10px] font-mono outline-none text-zinc-900 dark:text-white"
                                />
                                {newTaskDeadline && (
                                    <button type="button" onClick={() => setNewTaskDeadline('')} className="text-zinc-400 hover:text-rose-500"><X size={12} /></button>
                                )}
                            </div>

                            {editingTaskId && (
                                <>
                                    <div className="h-3.5 w-px bg-zinc-200 dark:bg-zinc-800 hidden sm:block" />
                                    <div className="flex items-center gap-1">
                                        <span className="text-zinc-400 uppercase mr-1">Statut:</span>
                                        {COLUMNS.map(col => (
                                            <button
                                                key={col.id}
                                                type="button"
                                                onClick={() => setNewTaskStatus(col.id)}
                                                className={`px-2 py-1 rounded font-bold ${newTaskStatus === col.id ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500'}`}
                                            >
                                                {col.label}
                                            </button>
                                        ))}
                                    </div>
                                </>
                            )}
                        </div>
                    </form>

                    {/* BARRE FILTRES / RECHERCHE / TRI */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-1 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-1 rounded-lg text-[11px] font-mono">
                            {[
                                { id: 'all', label: 'Toutes' },
                                { id: 'todo', label: 'À faire' },
                                { id: 'doing', label: 'En cours' },
                                { id: 'urgent', label: 'Urgentes' },
                                { id: 'overdue', label: 'En retard' },
                                { id: 'completed', label: 'Terminées' },
                            ].map(f => (
                                <button
                                    key={f.id}
                                    onClick={() => setFilter(f.id)}
                                    className={`px-2.5 py-1 rounded-md font-bold transition-colors ${filter === f.id ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                >
                                    {f.label}
                                </button>
                            ))}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <div className="flex items-center gap-0.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-1 rounded-lg text-[10px] font-mono">
                                {[
                                    { id: 'priority', label: 'Priorité' },
                                    { id: 'deadline', label: 'Échéance' },
                                    { id: 'recent', label: 'Récentes' },
                                    { id: 'alpha', label: 'A–Z' },
                                ].map(s => (
                                    <button
                                        key={s.id}
                                        onClick={() => setSortBy(s.id)}
                                        className={`px-2 py-1 rounded font-bold transition-colors ${sortBy === s.id ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                    >
                                        {s.label}
                                    </button>
                                ))}
                            </div>

                            <div className="relative">
                                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={e => setSearchQuery(e.target.value)}
                                    placeholder="Filtrer..."
                                    className="w-40 pl-8 pr-7 py-1.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                                />
                                {searchQuery && (
                                    <button onClick={() => setSearchQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400"><X size={12} /></button>
                                )}
                            </div>

                            {stats.completed > 0 && (
                                <button
                                    onClick={clearCompleted}
                                    className="px-2.5 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-[10px] font-mono font-bold uppercase text-rose-500 hover:bg-rose-500/20"
                                >
                                    Vider terminées ({stats.completed})
                                </button>
                            )}
                        </div>
                    </div>

                    {/* VUE LISTE */}
                    {viewMode === 'list' && (
                        <div className="space-y-2">
                            {filteredTodos.length === 0 ? (
                                <div className="p-10 text-center bg-white dark:bg-[#111113] border border-dashed border-zinc-300 dark:border-zinc-800 rounded-xl text-xs font-mono text-zinc-400 uppercase">
                                    Aucune tâche dans cette vue.
                                </div>
                            ) : (
                                filteredTodos.map(todo => {
                                    const pConf = getPriorityObj(todo.priority);
                                    const dMeta = getDeadlineMeta(todo.deadline, todo.completed);
                                    const todoListObj = activeListId === '__all__'
                                        ? allLists.find(l => String(l.id) === String(todo.listId || todo.list_id || 'default'))
                                        : null;
                                    const movable = canMoveTask(todo) && ownedMoveDestinations.length > 1;

                                    return (
                                        <div
                                            key={todo.id}
                                            className={`group flex items-center gap-3.5 px-4 py-3 rounded-xl border transition-colors bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 ${todo.completed ? 'opacity-50' : ''}`}
                                        >
                                            <button
                                                onClick={() => toggleTodo(todo.id)}
                                                className={`shrink-0 w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${todo.completed ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-zinc-300 dark:border-zinc-700 hover:border-zinc-900 dark:hover:border-white'}`}
                                            >
                                                {todo.completed && <Check size={12} strokeWidth={3} />}
                                            </button>

                                            <div className="flex-1 min-w-0">
                                                <p
                                                    onDoubleClick={() => startEditing(todo)}
                                                    className={`text-sm font-semibold break-words ${todo.completed ? 'line-through text-zinc-500' : 'text-zinc-900 dark:text-white'}`}
                                                >
                                                    {todo.text}
                                                </p>
                                                <div className="flex flex-wrap items-center gap-2 mt-1.5 font-mono text-[9px]">
                                                    <button
                                                        type="button"
                                                        onClick={() => cyclePriority(todo)}
                                                        title="Cliquer pour changer la priorité"
                                                        className={`font-bold uppercase px-1.5 py-0.5 rounded border ${pConf.badge}`}
                                                    >
                                                        {pConf.label}
                                                    </button>

                                                    {!todo.completed && (
                                                        <button
                                                            type="button"
                                                            onClick={() => updateStatus(todo.id, todo.status === 'doing' ? 'todo' : 'doing')}
                                                            className={`font-bold uppercase px-1.5 py-0.5 rounded border ${todo.status === 'doing' ? 'border-amber-500/40 bg-amber-500/10 text-amber-500' : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:border-zinc-400'}`}
                                                        >
                                                            {todo.status === 'doing' ? 'En cours' : 'À faire'}
                                                        </button>
                                                    )}

                                                    {dMeta && (
                                                        <span className={`font-bold px-1.5 py-0.5 rounded border flex items-center gap-1 ${dMeta.cls}`}>
                                                            <Clock size={9} /> {dMeta.label}
                                                        </span>
                                                    )}

                                                    {todoListObj && (
                                                        <span className="px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-800 text-zinc-400">
                                                            #{todoListObj.name}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-0.5 opacity-60 sm:opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                                {movable && (
                                                    <button onClick={() => setMovingTask(todo)} className="p-1.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-white" title="Déplacer vers une autre liste">
                                                        <FolderInput size={14} />
                                                    </button>
                                                )}
                                                <button onClick={() => duplicateTodo(todo)} className="p-1.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-white" title="Dupliquer">
                                                    <Copy size={14} />
                                                </button>
                                                <button onClick={() => startEditing(todo)} className="p-1.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-white" title="Modifier">
                                                    <Edit2 size={14} />
                                                </button>
                                                <button onClick={() => deleteTodo(todo.id)} className="p-1.5 text-zinc-400 hover:text-rose-500" title="Supprimer">
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    )}

                    {/* VUE KANBAN */}
                    {viewMode === 'kanban' && (
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 min-h-[500px]">
                            {COLUMNS.map(column => {
                                const colTodos = filteredTodos.filter(t =>
                                    column.id === 'done'
                                        ? t.completed
                                        : !t.completed && ((t.status || 'todo') === column.id)
                                );
                                const colIdx = colOrder.indexOf(column.id);
                                const isDragTarget = dragOverCol === column.id;

                                return (
                                    <div
                                        key={column.id}
                                        onDragOver={(e) => handleDragOver(e, column.id)}
                                        onDragLeave={() => { if (dragOverCol === column.id) setDragOverCol(null); }}
                                        onDrop={(e) => handleDrop(e, column.id)}
                                        className={`flex flex-col rounded-xl border p-3.5 transition-colors ${isDragTarget ? 'border-zinc-900 dark:border-white bg-zinc-100/80 dark:bg-zinc-900/70' : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113]'}`}
                                    >
                                        <div className="flex items-center justify-between mb-3 pb-2 border-b border-zinc-100 dark:border-zinc-800">
                                            <div className="flex items-center gap-2">
                                                <span className={`w-2 h-2 rounded-full ${column.dot}`} />
                                                <span className="text-xs font-mono font-bold uppercase tracking-wider">{column.label}</span>
                                                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-[#09090b] text-zinc-500">{colTodos.length}</span>
                                            </div>
                                        </div>

                                        <div className="flex-1 space-y-2.5">
                                            {colTodos.map(todo => {
                                                const pConf = getPriorityObj(todo.priority);
                                                const dMeta = getDeadlineMeta(todo.deadline, todo.completed);
                                                const isDragged = String(draggingTaskId) === String(todo.id);

                                                return (
                                                    <div
                                                        key={todo.id}
                                                        draggable
                                                        onDragStart={(e) => handleDragStart(e, todo.id)}
                                                        onDragEnd={() => { setDraggingTaskId(null); setDragOverCol(null); }}
                                                        className={`p-3 rounded-lg border group bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 transition-all ${isDragged ? 'opacity-40' : ''}`}
                                                    >
                                                        <div className="flex items-start justify-between gap-2">
                                                            <div className="flex items-start gap-1.5 min-w-0">
                                                                <GripVertical size={13} className="text-zinc-400 mt-0.5 shrink-0 cursor-grab" />
                                                                <p className={`text-xs font-semibold leading-snug break-words ${todo.completed ? 'line-through text-zinc-500' : ''}`}>
                                                                    {todo.text}
                                                                </p>
                                                            </div>
                                                            <div className="flex items-center gap-0.5 opacity-60 sm:opacity-0 group-hover:opacity-100 shrink-0">
                                                                <button onClick={() => startEditing(todo)} className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"><Edit2 size={11} /></button>
                                                                <button onClick={() => deleteTodo(todo.id)} className="p-1 text-zinc-400 hover:text-rose-500"><Trash2 size={11} /></button>
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center justify-between gap-2 mt-2.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800/80">
                                                            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[9px]">
                                                                <span className={`font-bold uppercase px-1.5 py-0.5 rounded border ${pConf.badge}`}>{pConf.label}</span>
                                                                {dMeta && <span className={`font-bold px-1.5 py-0.5 rounded border ${dMeta.cls}`}>{dMeta.label}</span>}
                                                            </div>
                                                            <div className="flex items-center gap-1 shrink-0">
                                                                {colIdx > 0 && (
                                                                    <button
                                                                        onClick={() => updateStatus(todo.id, colOrder[colIdx - 1])}
                                                                        className="p-1 rounded border border-zinc-200 dark:border-zinc-800 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                                                        title={`Déplacer vers ${COLUMNS[colIdx - 1].label}`}
                                                                    >
                                                                        <ChevronLeft size={11} />
                                                                    </button>
                                                                )}
                                                                {colIdx < colOrder.length - 1 && (
                                                                    <button
                                                                        onClick={() => updateStatus(todo.id, colOrder[colIdx + 1])}
                                                                        className="p-1 rounded border border-zinc-200 dark:border-zinc-800 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                                                        title={`Déplacer vers ${COLUMNS[colIdx + 1].label}`}
                                                                    >
                                                                        <ChevronRight size={11} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </main>

            {/* MODALE DÉPLACER VERS UNE AUTRE LISTE */}
            {movingTask && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setMovingTask(null)}>
                    <div
                        onClick={e => e.stopPropagation()}
                        className="w-full max-w-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 shadow-2xl space-y-4"
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="text-xs font-mono font-bold uppercase tracking-wider flex items-center gap-2">
                                <FolderInput size={14} /> Déplacer la tâche
                            </h3>
                            <button onClick={() => setMovingTask(null)} className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white"><X size={16} /></button>
                        </div>
                        <p className="text-xs font-medium text-zinc-500 truncate">{movingTask.text}</p>
                        <div className="px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono text-zinc-500">
                            {getShareCount(movingTask.listId || movingTask.list_id || 'default') > 0
                                ? "Déplacer hors de cette liste partagée retirera immédiatement la tâche aux invités."
                                : "Déplacer vers une liste partagée la rendra immédiatement visible à ses collaborateurs."}
                        </div>
                        <div className="space-y-1 max-h-60 overflow-y-auto custom-scrollbar">
                            {ownedMoveDestinations.map(l => {
                                const isCur = String(l.id) === String(movingTask.listId || movingTask.list_id || 'default');
                                const isShared = getShareCount(l.id) > 0;
                                return (
                                    <button
                                        key={l.id}
                                        disabled={isCur}
                                        onClick={() => moveTodoToList(movingTask, l.id)}
                                        className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-mono border ${isCur ? 'bg-zinc-100 dark:bg-zinc-900 border-zinc-300 dark:border-zinc-700 text-zinc-400' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 text-zinc-800 dark:text-zinc-200'}`}
                                    >
                                        <span className="flex items-center gap-2 truncate"><Hash size={12} /> {l.name}</span>
                                        <span className="flex items-center gap-1.5 shrink-0">
                                            <span className={`text-[9px] uppercase px-1.5 py-0.5 rounded border ${isShared ? 'border-amber-500/30 text-amber-500' : 'border-zinc-300 dark:border-zinc-700 text-zinc-400'}`}>
                                                {isShared ? 'Partagée' : 'Privée'}
                                            </span>
                                            {isCur && <span className="text-[9px]">ACTUEL</span>}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL DE PARTAGE */}
            {showShareModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShowShareModal(false)}>
                    <div
                        className="w-full max-w-md rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] shadow-2xl overflow-hidden"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="px-5 py-4 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800">
                            <h3 className="text-xs font-mono font-bold uppercase tracking-wider flex items-center gap-2">
                                <Users size={15} /> Partager &quot;{activeListObj?.name}&quot;
                            </h3>
                            <button onClick={() => setShowShareModal(false)} className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white"><X size={18} /></button>
                        </div>
                        <div className="p-5">
                            {!isSharedWithMe(activeListId) ? (
                                <>
                                    <div className="flex gap-2 mb-5">
                                        <input
                                            type="email"
                                            placeholder="Email du collaborateur..."
                                            value={shareEmail}
                                            onChange={e => setShareEmail(e.target.value)}
                                            onKeyDown={e => e.key === 'Enter' && addShare()}
                                            className="flex-1 px-3.5 py-2 rounded-lg outline-none border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-sm text-zinc-900 dark:text-white"
                                        />
                                        <button
                                            onClick={addShare}
                                            disabled={!shareEmail.trim()}
                                            className="px-4 py-2 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-lg text-xs font-mono font-bold disabled:opacity-40"
                                        >
                                            Inviter
                                        </button>
                                    </div>
                                    <div className="space-y-2">
                                        <h4 className="text-[10px] font-mono font-bold text-zinc-500 uppercase tracking-wider">Membres invités</h4>
                                            {todoListShares
                                            .filter(s => String(s.list_id) === String(activeListId) && s.user_email?.trim().toLowerCase() !== currentEmail)
                                            .map(share => (
                                                <div key={share.id} className="flex items-center justify-between px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b]">
                                                    <span className="text-xs font-mono">{share.user_email}</span>
                                                    <button onClick={() => removeShare(share)} className="p-1 text-zinc-400 hover:text-rose-500" title="Retirer"><Trash2 size={13} /></button>
                                                </div>
                                            ))}
                                        {getShareCount(activeListId) === 0 && (
                                            <p className="text-xs font-mono text-zinc-500">Aucun collaborateur sur cette liste.</p>
                                        )}
                                    </div>
                                </>
                            ) : (
                                <div className="text-center space-y-4">
                                    <p className="text-xs font-mono text-zinc-500">
                                        Vous êtes invité sur cette liste. Vous pouvez la quitter à tout moment.
                                    </p>
                                    <button
                                        onClick={async () => {
                                            const leftListStr = String(activeListId);
                                            const myShare = todoListShares.find(
                                                s => String(s.list_id) === leftListStr && normalizeTodoEmail(s.user_email) === currentEmail
                                            );
                                            if (window.confirm('Voulez-vous vraiment quitter cette liste ?')) {
                                                try {
                                                    if (myShare?.id) {
                                                        await supabase.from('todo_list_shares').delete().eq('id', myShare.id);
                                                    }
                                                    if (currentEmail) {
                                                        await supabase.from('todo_list_shares').delete().eq('list_id', activeListId).ilike('user_email', currentEmail);
                                                    }
                                                } catch (err) {
                                                    console.error('Erreur quitter liste To-Do:', err);
                                                }
                                                const newShares = todoListShares.filter(
                                                    s => !(String(s.list_id) === leftListStr && normalizeTodoEmail(s.user_email) === currentEmail)
                                                );
                                                const newLists = todoListsFromData.filter(
                                                    l => !(String(l.id) === leftListStr && l.user_id && currentUserId && String(l.user_id) !== String(currentUserId))
                                                );
                                                const cleaned = buildCleanTodoState({
                                                    todos,
                                                    todoLists: newLists,
                                                    todoListShares: newShares,
                                                    currentUserId,
                                                    currentEmail,
                                                });
                                                updateData(
                                                    { ...data, ...cleaned },
                                                    { table: 'todo_list_shares', action: 'broadcast' }
                                                );
                                                setShowShareModal(false);
                                                setActiveListId('default');
                                            }
                                        }}
                                        className="w-full px-4 py-2.5 bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-mono font-bold rounded-lg hover:bg-rose-500/20"
                                    >
                                        Quitter la liste
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
