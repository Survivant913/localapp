import { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
    Plus, Trash2, CheckCircle2, Circle, Layers, Clock, ArrowRight,
    FileText, Flag, X, Search, Users, Maximize2, Edit2, Wallet, Copy, LogOut,
    ChevronUp, ChevronDown, LayoutList, Columns3, CalendarRange, CheckSquare,
    AlertTriangle, Lock, UserCheck, StickyNote, SlidersHorizontal, ExternalLink, ShieldCheck
} from 'lucide-react';
import { supabase } from './supabaseClient';
import ShareProjectModal from './ShareProjectModal';
import FocusProjectModal from './FocusProjectModal';
import { emitDeepLink } from './utils/notificationRouting';
import {
    PROJECT_PRIORITIES,
    PROJECT_STATUSES,
    STEP_PRIORITIES,
    calculateProjectProgress,
    canAccessProjectLinkedAccount,
    computeProjectBudgetHeadroom,
    countProjectStepStats,
    extractObjectiveItems,
    formatAssigneeLabel,
    getDeadlineMeta,
    getProjectBudgetSnapshot,
    getProjectCollaborators,
    getProjectHealth,
    hasProjectAccess,
    isAssigneeCurrentUser,
    isProjectOwner,
    mapProjectForDB,
    mergeProjectBudgetSnapshot,
    normalizeEmail,
    resolveProjectFundingState,
    toLocalDateKey,
    toggleProjectStepInObjectives
} from './utils/projectHelpers';

export default function ProjectsManager({ data, updateData, setView }) {
    const projects = useMemo(() => data?.projects || [], [data?.projects]);
    const projectShares = useMemo(() => data?.project_shares || [], [data?.project_shares]);
    const accountShares = useMemo(() => data?.account_shares || [], [data?.account_shares]);
    const accounts = useMemo(() => data?.budget?.accounts || [], [data?.budget?.accounts]);
    const transactions = useMemo(() => data?.budget?.transactions || [], [data?.budget?.transactions]);
    const allNotes = useMemo(() => data?.notes || [], [data?.notes]);
    const currentUserId = data?.profile?.id || null;
    const currentEmail = normalizeEmail(data?.profile?.email);
    const isPrivacyMode = data?.settings?.isPrivacyMode || false;

    const todayKey = toLocalDateKey();

    // Navigation & Filtering State
    const [viewMode, setViewMode] = useState('list'); // 'list' | 'kanban' | 'timeline'
    const [searchQuery, setSearchQuery] = useState('');
    const [filterStatus, setFilterStatus] = useState('all'); // 'all' | PROJECT_STATUSES
    const [filterPriority, setFilterPriority] = useState('all'); // 'all' | 'Haute' | 'Moyenne' | 'Basse'
    const [filterScope, setFilterScope] = useState('all'); // 'all' | 'owned' | 'shared' | 'assigned'
    const [sortBy, setSortBy] = useState('priority'); // 'priority' | 'deadline' | 'progress' | 'title'
    const [expandedId, setExpandedId] = useState(null);
    const [stepViewFilter, setStepViewFilter] = useState('all'); // 'all' | 'pending' | 'mine' | 'overdue'

    // Active Modals (stored by ID, resolved against live visibleProjects)
    const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
    const [editingProjectId, setEditingProjectId] = useState(null);
    const [focusedProjectId, setFocusedProjectId] = useState(null);
    const [sharingProjectId, setSharingProjectId] = useState(null);
    const [deletingProjectId, setDeletingProjectId] = useState(null);
    const [isSafetyPanelOpen, setIsSafetyPanelOpen] = useState(false);
    const [safetyDrafts, setSafetyDrafts] = useState({});

    // Inline Quick Budget Operation State
    const [quickTxProjectId, setQuickTxProjectId] = useState(null);
    const [quickTxType, setQuickTxType] = useState('expense');
    const [quickTxAmount, setQuickTxAmount] = useState('');
    const [quickTxDesc, setQuickTxDesc] = useState('');

    // Form State
    const [formData, setFormData] = useState({
        title: '',
        description: '',
        status: 'À faire',
        priority: 'Moyenne',
        deadline: '',
        cost: '',
        linkedAccountId: ''
    });

    // Inline Editors State
    const [newObjInput, setNewObjInput] = useState('');
    const [newObjMeta, setNewObjMeta] = useState({ show: false, dueDate: '', priority: 'medium', assignee: '' });
    const [subInputs, setSubInputs] = useState({});
    const [subMetaInputs, setSubMetaInputs] = useState({}); // { [objId]: { show, dueDate, priority, assignee } }
    const [editingStepKey, setEditingStepKey] = useState(null); // `${objId}` or `${objId}:${subId}`
    const [editingStepDraft, setEditingStepDraft] = useState({ title: '', dueDate: '', priority: 'medium', assignee: '' });

    // Linked Quick Note State
    const [quickNoteProjectId, setQuickNoteProjectId] = useState(null);
    const [quickNoteTitle, setQuickNoteTitle] = useState('');
    const [quickNoteContent, setQuickNoteContent] = useState('');

    // Feedback / Drag State
    const [todoFlashKey, setTodoFlashKey] = useState(null);
    const [noteSaveState, setNoteSaveState] = useState({}); // { [pid]: 'saving' | 'saved' }
    const [draggedProjectId, setDraggedProjectId] = useState(null);
    const [dragOverColumn, setDragOverColumn] = useState(null);

    // Collaborative Live State & Debounced Notes
    const [noteDrafts, setNoteDrafts] = useState({});
    const noteTimersRef = useRef({});
    const dirtyNotesRef = useRef(new Map());
    const latestDataRef = useRef(data);

    useEffect(() => {
        latestDataRef.current = data;
    }, [data]);

    // Deep-link consumption (e.g. from Notifications / GlobalSearch)
    useEffect(() => {
        const applyDeepLink = (raw = null) => {
            try {
                const parsed = raw || JSON.parse(localStorage.getItem('pendingDeepLink') || 'null');
                if (!parsed || (parsed.type !== 'project' && parsed.module !== 'projects')) return;
                if (parsed.timestamp && Date.now() - parsed.timestamp > 15000) {
                    localStorage.removeItem('pendingDeepLink');
                    return;
                }
                if (parsed.itemId) {
                    setExpandedId(String(parsed.itemId));
                    setViewMode('list');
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

    const clearPendingProjectTimers = useCallback((pid) => {
        const key = String(pid);
        if (noteTimersRef.current[key]) {
            clearTimeout(noteTimersRef.current[key]);
            delete noteTimersRef.current[key];
        }
        dirtyNotesRef.current.delete(key);
        setNoteDrafts((prev) => {
            if (!(key in prev)) return prev;
            const copy = { ...prev };
            delete copy[key];
            return copy;
        });
    }, []);

    // Collaborator visibility list (strict single source of truth)
    const visibleProjects = useMemo(() => {
        return projects.filter((p) =>
            hasProjectAccess({ project: p, currentUserId, currentEmail, projectShares })
        );
    }, [projects, currentUserId, currentEmail, projectShares]);

    const visibleProjectIdSet = useMemo(
        () => new Set(visibleProjects.map((p) => String(p.id))),
        [visibleProjects]
    );

    const expandedIdStr = expandedId !== null && expandedId !== undefined ? String(expandedId) : null;
    const activeFocusedProject = useMemo(
        () => visibleProjects.find((p) => String(p.id) === String(focusedProjectId)) || null,
        [visibleProjects, focusedProjectId]
    );
    const activeSharingProject = useMemo(
        () => visibleProjects.find((p) => String(p.id) === String(sharingProjectId) && isProjectOwner(p, currentUserId)) || null,
        [visibleProjects, sharingProjectId, currentUserId]
    );
    const activeDeletingProject = useMemo(
        () => visibleProjects.find((p) => String(p.id) === String(deletingProjectId) && isProjectOwner(p, currentUserId)) || null,
        [visibleProjects, deletingProjectId, currentUserId]
    );
    const activeEditingProject = useMemo(
        () => visibleProjects.find((p) => String(p.id) === String(editingProjectId)) || null,
        [visibleProjects, editingProjectId]
    );

    // Clear pending debounced note timers if a project is evicted or revoked in Realtime
    useEffect(() => {
        for (const pid of Object.keys(noteTimersRef.current)) {
            if (!visibleProjectIdSet.has(String(pid))) {
                clearTimeout(noteTimersRef.current[pid]);
                delete noteTimersRef.current[pid];
            }
        }
        for (const pid of Array.from(dirtyNotesRef.current.keys())) {
            if (!visibleProjectIdSet.has(String(pid))) {
                dirtyNotesRef.current.delete(pid);
            }
        }
    }, [visibleProjectIdSet]);

    // Check live access using latestDataRef right before mutating or flushing
    const isProjectAccessibleLive = useCallback((projectId) => {
        const current = latestDataRef.current;
        if (!current) return false;
        const proj = (current.projects || []).find((p) => String(p.id) === String(projectId));
        if (!proj) return false;
        const uid = current.profile?.id || null;
        const email = normalizeEmail(current.profile?.email);
        const shares = current.project_shares || [];
        return hasProjectAccess({ project: proj, currentUserId: uid, currentEmail: email, projectShares: shares });
    }, []);

    const mergedSettings = useMemo(
        () => ({ ...(data?.profile?.settings || {}), ...(data?.settings || {}) }),
        [data?.profile?.settings, data?.settings]
    );

    const budgetHeadroom = useMemo(
        () =>
            computeProjectBudgetHeadroom({
                accounts,
                transactions,
                budgetPlanner: data?.budget?.planner,
                settings: mergedSettings
            }),
        [accounts, transactions, data?.budget?.planner, mergedSettings]
    );

    // Account balance after applying active Project Safety Base (Budget or Independent)
    const getAccountBalance = useCallback(
        (accountId) => budgetHeadroom.getProjectAccountBalance(accountId),
        [budgetHeadroom]
    );

    const availableForProjectsGlobal = budgetHeadroom.availableForProjectsGlobal;

    const updateProjectSafetySettings = (patch) => {
        const base = latestDataRef.current || data;
        const prevSettings = { ...(base?.profile?.settings || {}), ...(base?.settings || {}) };
        const nextSettings = { ...prevSettings, ...patch };
        updateData(
            (prev) => {
                const s = { ...(prev?.profile?.settings || {}), ...(prev?.settings || {}), ...patch };
                return {
                    ...prev,
                    settings: s,
                    profile: { ...(prev?.profile || {}), settings: s }
                };
            },
            currentUserId ? { table: 'profiles', id: currentUserId, data: { settings: nextSettings }, action: 'update' } : null
        );
    };

    const saveProjectSafetyAccount = (accId, rawVal) => {
        const parsed = parseFloat(String(rawVal ?? '').replace(',', '.'));
        const nextCustomBases = { ...budgetHeadroom.customSafetyBases };
        if (Number.isFinite(parsed) && parsed > 0) {
            nextCustomBases[String(accId)] = Math.round(parsed * 100) / 100;
        } else {
            delete nextCustomBases[String(accId)];
        }
        updateProjectSafetySettings({ projectSafetyMode: 'custom', projectSafetyBases: nextCustomBases });
        setSafetyDrafts((prev) => {
            if (!(String(accId) in prev)) return prev;
            const copy = { ...prev };
            delete copy[String(accId)];
            return copy;
        });
    };

    const copyBudgetSafetyToProjects = () => {
        updateProjectSafetySettings({
            projectSafetyMode: 'custom',
            projectSafetyBases: { ...budgetHeadroom.budgetSafetyBases }
        });
        setSafetyDrafts({});
    };

    // Flush dirty shared notes via partial PATCH (never overwrites objectives/status)
    const flushProjectNotes = useCallback((projectId, overrideText = null) => {
        const key = String(projectId);
        if (noteTimersRef.current[key]) {
            clearTimeout(noteTimersRef.current[key]);
            delete noteTimersRef.current[key];
        }
        const pendingText = overrideText !== null ? overrideText : dirtyNotesRef.current.get(key);
        if (pendingText === undefined) return;
        dirtyNotesRef.current.delete(key);

        if (!isProjectAccessibleLive(projectId)) {
            setNoteDrafts((prev) => {
                if (!(key in prev)) return prev;
                const copy = { ...prev };
                delete copy[key];
                return copy;
            });
            return;
        }

        setNoteSaveState((prev) => ({ ...prev, [key]: 'saving' }));
        updateData(
            (prev) => ({
                ...prev,
                projects: (prev?.projects || []).map((p) =>
                    String(p.id) === key ? { ...p, notes: pendingText } : p
                )
            }),
            { table: 'projects', id: projectId, action: 'update', data: { internal_notes: pendingText } }
        );
        setNoteDrafts((prev) => {
            if (!(key in prev)) return prev;
            const copy = { ...prev };
            delete copy[key];
            return copy;
        });
        setNoteSaveState((prev) => ({ ...prev, [key]: 'saved' }));
    }, [updateData, isProjectAccessibleLive]);

    // Unmount cleanup: ONLY flush projects to which user still holds live access
    useEffect(() => {
        const timers = noteTimersRef.current;
        const dirty = dirtyNotesRef.current;
        return () => {
            Object.values(timers).forEach(clearTimeout);
            dirty.forEach((text, pid) => {
                const current = latestDataRef.current;
                const proj = (current?.projects || []).find((p) => String(p.id) === String(pid));
                const stillAccessible = hasProjectAccess({
                    project: proj,
                    currentUserId: current?.profile?.id || null,
                    currentEmail: current?.profile?.email || '',
                    projectShares: current?.project_shares || []
                });
                if (!stillAccessible) return;
                supabase.from('projects').update({ internal_notes: text }).eq('id', proj.id).then(() => {});
            });
        };
    }, []);

    // Escape handler for modals
    useEffect(() => {
        const onKey = (e) => {
            if (e.key !== 'Escape') return;
            if (deletingProjectId) setDeletingProjectId(null);
            else if (isProjectModalOpen) {
                setIsProjectModalOpen(false);
                setEditingProjectId(null);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [deletingProjectId, isProjectModalOpen]);

    // Partial atomic project updater
    const patchProject = useCallback((projectId, computeNextFields, dbPatchBuilder) => {
        if (!isProjectAccessibleLive(projectId)) return false;

        let computedDbPatch = typeof dbPatchBuilder === 'function' ? null : dbPatchBuilder;
        if (typeof dbPatchBuilder === 'function') {
            const currentProj = (latestDataRef.current?.projects || []).find((p) => String(p.id) === String(projectId));
            if (!currentProj) return false;
            const nextFields = typeof computeNextFields === 'function' ? computeNextFields(currentProj) : computeNextFields;
            computedDbPatch = dbPatchBuilder({ ...currentProj, ...nextFields });
        }

        updateData(
            (prev) => ({
                ...prev,
                projects: (prev?.projects || []).map((p) => {
                    if (String(p.id) !== String(projectId)) return p;
                    const patch = typeof computeNextFields === 'function' ? computeNextFields(p) : computeNextFields;
                    return { ...p, ...patch };
                })
            }),
            { table: 'projects', id: projectId, action: 'update', data: computedDbPatch }
        );
        return true;
    }, [updateData, isProjectAccessibleLive]);

    // Handler for Focus Modal (supports partial dbPatch)
    const updateFromFocus = useCallback((updatedProject, partialDbPatch = null) => {
        if (!updatedProject?.id || !isProjectAccessibleLive(updatedProject.id)) return;
        const patch = partialDbPatch || mapProjectForDB(updatedProject);
        const nextFields = {};
        if ('objectives' in updatedProject) nextFields.objectives = updatedProject.objectives;
        if ('progress' in updatedProject) nextFields.progress = updatedProject.progress;
        if ('status' in updatedProject) nextFields.status = updatedProject.status;
        if ('notes' in updatedProject) nextFields.notes = updatedProject.notes;

        updateData(
            (prev) => ({
                ...prev,
                projects: (prev?.projects || []).map((p) =>
                    String(p.id) === String(updatedProject.id) ? { ...p, ...nextFields } : p
                )
            }),
            { table: 'projects', id: updatedProject.id, action: 'update', data: patch }
        );
    }, [updateData, isProjectAccessibleLive]);

    // Leave shared project (cleans pending timers, DB share row, and UI state)
    const handleLeaveProject = async (projectId) => {
        if (!window.confirm('Quitter ce projet partagé ? Il disparaîtra de votre espace.')) return;
        try {
            clearPendingProjectTimers(projectId);

            const myShare = projectShares.find(
                (s) => String(s.project_id) === String(projectId) && normalizeEmail(s.user_email) === currentEmail
            );
            if (myShare?.id) {
                const { error } = await supabase.from('project_shares').delete().eq('id', myShare.id);
                if (error) throw error;
            } else if (currentEmail) {
                const { error } = await supabase
                    .from('project_shares')
                    .delete()
                    .eq('project_id', projectId)
                    .ilike('user_email', currentEmail);
                if (error) throw error;
            }

            if (String(expandedId) === String(projectId)) setExpandedId(null);
            if (String(focusedProjectId) === String(projectId)) setFocusedProjectId(null);
            if (String(editingProjectId) === String(projectId)) {
                setEditingProjectId(null);
                setIsProjectModalOpen(false);
            }

            updateData(
                (prev) => {
                    const remainingShares = (prev?.project_shares || []).filter(
                        (s) => !(String(s.project_id) === String(projectId) && normalizeEmail(s.user_email) === currentEmail)
                    );
                    const remainingProjects = (prev?.projects || []).filter((p) => {
                        if (String(p.id) !== String(projectId)) return true;
                        return isProjectOwner(p, currentUserId);
                    });
                    return {
                        ...prev,
                        project_shares: remainingShares,
                        projects: remainingProjects
                    };
                },
                { table: 'project_shares', action: 'broadcast' }
            );
        } catch (err) {
            console.error('Erreur leave project:', err);
        }
    };

    // Delete own project
    const confirmDeleteProject = () => {
        const target = activeDeletingProject;
        if (!target || !isProjectOwner(target, currentUserId)) {
            setDeletingProjectId(null);
            return;
        }
        const idToDelete = target.id;
        clearPendingProjectTimers(idToDelete);
        setDeletingProjectId(null);
        if (String(expandedId) === String(idToDelete)) setExpandedId(null);
        if (String(focusedProjectId) === String(idToDelete)) setFocusedProjectId(null);
        if (String(sharingProjectId) === String(idToDelete)) setSharingProjectId(null);

        updateData(
            (prev) => ({
                ...prev,
                projects: (prev?.projects || []).filter((p) => String(p.id) !== String(idToDelete)),
                project_shares: (prev?.project_shares || []).filter((s) => String(s.project_id) !== String(idToDelete))
            }),
            [
                { table: 'project_shares', filter: { column: 'project_id', value: idToDelete } },
                { table: 'projects', id: idToDelete, action: 'delete' }
            ]
        );
    };

    // Open Create / Edit Modal
    const openCreateModal = () => {
        setEditingProjectId(null);
        setFormData({
            title: '',
            description: '',
            status: 'À faire',
            priority: 'Moyenne',
            deadline: '',
            cost: '',
            linkedAccountId: ''
        });
        setIsProjectModalOpen(true);
    };

    const openEditModal = (project) => {
        setEditingProjectId(project.id);
        setFormData({
            title: project.title || '',
            description: project.description || '',
            status: project.status || 'À faire',
            priority: project.priority || 'Moyenne',
            deadline: project.deadline || '',
            cost: project.cost ?? '',
            linkedAccountId: project.linkedAccountId || ''
        });
        setIsProjectModalOpen(true);
    };

    const handleProjectSubmit = (e) => {
        e.preventDefault();
        const trimmedTitle = formData.title.trim();
        if (!trimmedTitle) return;

        const parsedCost = parseFloat(formData.cost) || 0;

        if (activeEditingProject) {
            if (!isProjectAccessibleLive(activeEditingProject.id)) {
                setIsProjectModalOpen(false);
                setEditingProjectId(null);
                return;
            }
            const isOwner = isProjectOwner(activeEditingProject, currentUserId);
            const updatedFields = {
                title: trimmedTitle,
                description: formData.description.trim(),
                status: formData.status,
                priority: formData.priority,
                deadline: formData.deadline,
                ...(isOwner
                    ? {
                        cost: parsedCost,
                        linkedAccountId: formData.linkedAccountId || null
                    }
                    : {})
            };

            const dbPatch = {
                title: updatedFields.title,
                description: updatedFields.description,
                status: updatedFields.status,
                priority: updatedFields.priority,
                deadline: updatedFields.deadline,
                ...(isOwner
                    ? {
                        cost: parsedCost,
                        linked_account_id: formData.linkedAccountId || null
                    }
                    : {})
            };

            patchProject(activeEditingProject.id, updatedFields, dbPatch);
        } else {
            const newId = Date.now();
            const newProj = {
                id: newId,
                user_id: currentUserId || undefined,
                title: trimmedTitle,
                description: formData.description.trim(),
                status: formData.status,
                priority: formData.priority,
                deadline: formData.deadline,
                cost: parsedCost,
                linkedAccountId: formData.linkedAccountId || null,
                objectives: [],
                progress: 0,
                notes: ''
            };
            updateData(
                (prev) => ({ ...prev, projects: [newProj, ...(prev?.projects || [])] }),
                { table: 'projects', action: 'insert', data: mapProjectForDB(newProj) }
            );
            setExpandedId(newId);
        }

        setIsProjectModalOpen(false);
        setEditingProjectId(null);
    };

    // Duplicate project cleanly (strips host linkedAccountId if caller is guest)
    const handleDuplicateProject = (project) => {
        const seed = Date.now();
        const owner = isProjectOwner(project, currentUserId);
        let idx = 1;
        const clonedObjectives = extractObjectiveItems(project.objectives || []).map((obj) => ({
            ...obj,
            id: `${seed}-${idx++}`,
            completed: false,
            assignee: '',
            subObjectives: (obj.subObjectives || []).map((sub) => ({
                ...sub,
                id: `${seed}-${idx++}`,
                completed: false,
                assignee: ''
            }))
        }));

        const clone = {
            id: seed,
            user_id: currentUserId || undefined,
            title: `${project.title} (Copie)`,
            description: project.description || '',
            status: 'À faire',
            priority: project.priority || 'Moyenne',
            deadline: project.deadline || '',
            cost: parseFloat(project.cost) || 0,
            linkedAccountId: owner ? (project.linkedAccountId || null) : null,
            objectives: clonedObjectives,
            progress: 0,
            notes: project.notes || ''
        };

        updateData(
            (prev) => ({ ...prev, projects: [clone, ...(prev?.projects || [])] }),
            { table: 'projects', action: 'insert', data: mapProjectForDB(clone) }
        );
        setExpandedId(clone.id);
    };

    // Objective & Sub-objective handlers (all atomic partial patches, preserving budget snapshot meta)
    const updateObjectivesAtomic = (projectId, transformFn) => {
        patchProject(
            projectId,
            (proj) => {
                const rawObjectives = proj.objectives || [];
                const snapshot = getProjectBudgetSnapshot(rawObjectives);
                const nextItems = transformFn(extractObjectiveItems(rawObjectives));
                const nextObjectives = mergeProjectBudgetSnapshot(nextItems, snapshot);
                return {
                    objectives: nextObjectives,
                    progress: calculateProjectProgress(nextObjectives)
                };
            },
            (updatedProj) => ({
                objectives: updatedProj.objectives,
                progress: updatedProj.progress
            })
        );
    };

    const handleAddObjective = (projectId, e) => {
        e.preventDefault();
        const title = newObjInput.trim();
        if (!title) return;
        updateObjectivesAtomic(projectId, (prev) => [
            ...prev,
            {
                id: `${Date.now()}`,
                title,
                completed: false,
                dueDate: newObjMeta.dueDate || '',
                priority: newObjMeta.priority || 'medium',
                assignee: newObjMeta.assignee || '',
                subObjectives: []
            }
        ]);
        setNewObjInput('');
        setNewObjMeta({ show: false, dueDate: '', priority: 'medium', assignee: '' });
    };

    const handleToggleObjective = (projectId, objId) => {
        updateObjectivesAtomic(projectId, (prev) => toggleProjectStepInObjectives(prev, { objId }));
    };

    const handleDeleteObjective = (projectId, objId) => {
        updateObjectivesAtomic(projectId, (prev) => prev.filter((o) => String(o.id) !== String(objId)));
    };

    const handleMoveObjective = (projectId, objIndex, direction) => {
        const targetIndex = objIndex + direction;
        patchProject(
            projectId,
            (proj) => {
                const rawObjectives = proj.objectives || [];
                const snapshot = getProjectBudgetSnapshot(rawObjectives);
                const list = [...extractObjectiveItems(rawObjectives)];
                if (targetIndex < 0 || targetIndex >= list.length) return {};
                [list[objIndex], list[targetIndex]] = [list[targetIndex], list[objIndex]];
                return { objectives: mergeProjectBudgetSnapshot(list, snapshot) };
            },
            (updated) => ({ objectives: updated.objectives })
        );
    };

    const handleAddSubObjective = (projectId, objId, e) => {
        e.preventDefault();
        const title = (subInputs[objId] || '').trim();
        if (!title) return;
        const meta = subMetaInputs[objId] || {};
        updateObjectivesAtomic(projectId, (prev) =>
            prev.map((obj) => {
                if (String(obj.id) !== String(objId)) return obj;
                return {
                    ...obj,
                    completed: false,
                    subObjectives: [
                        ...(obj.subObjectives || []),
                        {
                            id: `${Date.now()}`,
                            title,
                            completed: false,
                            dueDate: meta.dueDate || '',
                            priority: meta.priority || 'medium',
                            assignee: meta.assignee || ''
                        }
                    ]
                };
            })
        );
        setSubInputs((prev) => ({ ...prev, [objId]: '' }));
        setSubMetaInputs((prev) => ({ ...prev, [objId]: { show: false, dueDate: '', priority: 'medium', assignee: '' } }));
    };

    const handleToggleSubObjective = (projectId, objId, subId) => {
        updateObjectivesAtomic(projectId, (prev) => toggleProjectStepInObjectives(prev, { objId, subId }));
    };

    const handleDeleteSubObjective = (projectId, objId, subId) => {
        updateObjectivesAtomic(projectId, (prev) =>
            prev.map((obj) => {
                if (String(obj.id) !== String(objId)) return obj;
                const nextSubs = (obj.subObjectives || []).filter((s) => String(s.id) !== String(subId));
                const allDone = nextSubs.length > 0 && nextSubs.every((s) => s.completed);
                return { ...obj, subObjectives: nextSubs, completed: nextSubs.length === 0 ? obj.completed : allDone };
            })
        );
    };

    const startEditingStep = (key, item) => {
        setEditingStepKey(key);
        setEditingStepDraft({
            title: item.title || '',
            dueDate: item.dueDate || '',
            priority: item.priority || 'medium',
            assignee: item.assignee || ''
        });
    };

    const saveEditingStep = (projectId, objId, subId = null) => {
        const cleanTitle = editingStepDraft.title.trim();
        if (!cleanTitle) {
            setEditingStepKey(null);
            return;
        }
        updateObjectivesAtomic(projectId, (prev) =>
            prev.map((obj) => {
                if (String(obj.id) !== String(objId)) return obj;
                if (subId === null) {
                    return {
                        ...obj,
                        title: cleanTitle,
                        dueDate: editingStepDraft.dueDate || '',
                        priority: editingStepDraft.priority || 'medium',
                        assignee: editingStepDraft.assignee || ''
                    };
                }
                return {
                    ...obj,
                    subObjectives: (obj.subObjectives || []).map((sub) =>
                        String(sub.id) === String(subId)
                            ? {
                                ...sub,
                                title: cleanTitle,
                                dueDate: editingStepDraft.dueDate || '',
                                priority: editingStepDraft.priority || 'medium',
                                assignee: editingStepDraft.assignee || ''
                            }
                            : sub
                    )
                };
            })
        );
        setEditingStepKey(null);
    };

    // Push any objective / step straight into To-Do
    const handleSendStepToTodo = (project, stepTitle, stepPriority = 'medium', stepDueDate = '', flashId = '') => {
        const validPriority = ['high', 'medium', 'low'].includes(stepPriority) ? stepPriority : 'medium';
        const todoId = Date.now();
        const dbTodo = {
            id: todoId,
            text: `[${project.title}] ${stepTitle}`,
            completed: false,
            status: 'todo',
            priority: validPriority,
            deadline: stepDueDate || null,
            scheduled_date: stepDueDate || null,
            duration_minutes: null,
            list_id: 'default'
        };

        updateData(
            (prev) => ({
                ...prev,
                todos: [
                    ...(prev?.todos || []),
                    { ...dbTodo, listId: 'default' }
                ]
            }),
            { table: 'todos', action: 'insert', data: dbTodo }
        );
        if (flashId) {
            setTodoFlashKey(flashId);
            setTimeout(() => setTodoFlashKey((prev) => (prev === flashId ? null : prev)), 2000);
        }
    };

    // Create a linked Bloc-notes note directly from a project
    const handleCreateLinkedNote = (project, e) => {
        e.preventDefault();
        const title = quickNoteTitle.trim();
        const content = quickNoteContent.trim();
        if (!title && !content) return;

        const nowIso = new Date().toISOString();
        const noteId = Date.now();
        const dbNote = {
            id: noteId,
            title: title || `Note — ${project.title}`,
            content,
            color: 'bg-gray-100',
            is_pinned: false,
            linked_project_id: project.id,
            created_at: nowIso
        };

        updateData(
            (prev) => ({
                ...prev,
                notes: [
                    { ...dbNote, isPinned: false, linkedProjectId: project.id },
                    ...(prev?.notes || [])
                ]
            }),
            { table: 'notes', action: 'insert', data: dbNote }
        );

        setQuickNoteTitle('');
        setQuickNoteContent('');
        setQuickNoteProjectId(null);
    };

    const handleOpenLinkedNote = (noteId) => {
        emitDeepLink({ deepLinkType: 'note', module: 'notes', itemId: String(noteId) });
        if (typeof setView === 'function') setView('notes');
    };

    // Debounced Note change handler
    const handleNoteChange = (projectId, newNotes) => {
        const key = String(projectId);
        if (!isProjectAccessibleLive(projectId)) return;
        setNoteDrafts((prev) => ({ ...prev, [key]: newNotes }));
        dirtyNotesRef.current.set(key, newNotes);
        setNoteSaveState((prev) => ({ ...prev, [key]: 'saving' }));

        if (noteTimersRef.current[key]) clearTimeout(noteTimersRef.current[key]);
        noteTimersRef.current[key] = setTimeout(() => {
            flushProjectNotes(projectId, newNotes);
        }, 600);
    };

    const handleUpdateStatus = (projectId, newStatus) => {
        patchProject(projectId, { status: newStatus }, { status: newStatus });
    };

    // Portfolio KPI Summary (scoped strictly to visibleProjects + owner-only financial totals)
    const portfolioStats = useMemo(() => {
        let activeCount = 0;
        let completedCount = 0;
        let totalProgress = 0;
        let totalCostOwner = 0;
        let myAssignedSteps = 0;
        let attentionCount = 0;

        for (const p of visibleProjects) {
            const owner = isProjectOwner(p, currentUserId);
            const prog = calculateProjectProgress(p.objectives || []);
            const stats = countProjectStepStats(p, { isOwner: owner, currentEmail, todayKey });
            const health = getProjectHealth(p, { todayKey, stepStats: stats });

            totalProgress += prog;
            myAssignedSteps += stats.mySteps;
            if (p.status === 'Terminé') completedCount += 1;
            else activeCount += 1;
            if (health.code === 'overdue' || health.code === 'at_risk') attentionCount += 1;
            if (owner && p.status !== 'Terminé') totalCostOwner += parseFloat(p.cost) || 0;
        }

        const avgProgress = visibleProjects.length > 0 ? Math.round(totalProgress / visibleProjects.length) : 0;
        return {
            activeCount,
            completedCount,
            avgProgress,
            totalCostOwner,
            myAssignedSteps,
            attentionCount,
            totalCount: visibleProjects.length
        };
    }, [visibleProjects, currentUserId, currentEmail, todayKey]);

    // Filter + Sort Visible Projects
    const filteredSortedProjects = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const prioWeight = { Haute: 3, Moyenne: 2, Basse: 1 };

        return visibleProjects
            .filter((p) => {
                const isOwner = isProjectOwner(p, currentUserId);
                if (filterStatus !== 'all' && p.status !== filterStatus) return false;
                if (filterPriority !== 'all' && p.priority !== filterPriority) return false;
                if (filterScope === 'owned' && !isOwner) return false;
                if (filterScope === 'shared') {
                    const hasGuestShares = projectShares.some((s) => String(s.project_id) === String(p.id));
                    if (isOwner && !hasGuestShares) return false;
                }
                if (filterScope === 'assigned') {
                    const stats = countProjectStepStats(p, { isOwner, currentEmail, todayKey });
                    if (stats.mySteps === 0) return false;
                }
                if (q) {
                    const hay = [
                        p.title,
                        p.description,
                        p.notes,
                        ...extractObjectiveItems(p.objectives || []).flatMap((o) => [o.title, ...(o.subObjectives || []).map((s) => s.title)])
                    ]
                        .filter(Boolean)
                        .join(' ')
                        .toLowerCase();
                    if (!hay.includes(q)) return false;
                }
                return true;
            })
            .sort((a, b) => {
                if (a.status === 'Terminé' && b.status !== 'Terminé') return 1;
                if (a.status !== 'Terminé' && b.status === 'Terminé') return -1;

                if (sortBy === 'priority') {
                    const diff = (prioWeight[b.priority] || 0) - (prioWeight[a.priority] || 0);
                    if (diff !== 0) return diff;
                    if (a.deadline && b.deadline) return a.deadline.localeCompare(b.deadline);
                    return a.deadline ? -1 : b.deadline ? 1 : 0;
                }
                if (sortBy === 'deadline') {
                    if (!a.deadline && !b.deadline) return 0;
                    if (!a.deadline) return 1;
                    if (!b.deadline) return -1;
                    return a.deadline.localeCompare(b.deadline);
                }
                if (sortBy === 'progress') {
                    return calculateProjectProgress(b.objectives || []) - calculateProjectProgress(a.objectives || []);
                }
                return (a.title || '').localeCompare(b.title || '');
            });
    }, [visibleProjects, filterStatus, filterPriority, filterScope, searchQuery, sortBy, currentUserId, currentEmail, todayKey, projectShares]);

    // Financial isolation & shared account permissions
    const getProjectFinancialStatus = (project) =>
        resolveProjectFundingState({
            project,
            accounts,
            accountShares,
            transactions,
            getAccountBalance,
            availableForProjectsGlobal,
            currentUserId,
            currentEmail
        });

    const handleProjectQuickTransaction = (project, { accountId, type, amount, description }) => {
        if (!project || !accountId) return;
        if (!isProjectAccessibleLive(project.id)) return;
        const current = latestDataRef.current;
        const accAccess = canAccessProjectLinkedAccount({
            project,
            accounts: current?.budget?.accounts || [],
            accountShares: current?.account_shares || [],
            currentUserId: current?.profile?.id || null,
            currentEmail: current?.profile?.email || ''
        });
        if (!accAccess.hasAccountAccess || !accAccess.linkedAccount) return;

        const parsedAmt = parseFloat(String(amount).replace(',', '.'));
        if (!parsedAmt || parsedAmt <= 0) return;

        const txId = Date.now();
        const newTx = {
            id: txId,
            amount: parsedAmt,
            type: type === 'income' ? 'income' : 'expense',
            description: String(description || `${type === 'income' ? 'Apport' : 'Dépense'} — ${project.title}`).trim(),
            date: new Date().toISOString(),
            accountId,
            archived: false,
            category: 'autre'
        };

        updateData(
            (prev) => ({
                ...prev,
                budget: {
                    ...(prev?.budget || {}),
                    transactions: [newTx, ...(prev?.budget?.transactions || [])]
                }
            }),
            {
                table: 'transactions',
                action: 'insert',
                data: { ...newTx, account_id: accountId }
            }
        );
    };

    const getPriorityBadgeStyle = (p) => {
        if (p === 'Haute' || p === 'high') return 'border-rose-500/40 text-rose-500 bg-rose-500/5';
        if (p === 'Basse' || p === 'low') return 'border-zinc-300 dark:border-zinc-700 text-zinc-400';
        return 'border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300';
    };

    const getHealthBadge = (health) => {
        if (health.code === 'done') return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500';
        if (health.code === 'overdue') return 'border-rose-500/30 bg-rose-500/10 text-rose-500';
        if (health.code === 'at_risk') return 'border-amber-500/30 bg-amber-500/10 text-amber-500';
        if (health.code === 'paused') return 'border-zinc-500/30 bg-zinc-500/10 text-zinc-400';
        return 'border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400';
    };

    // Timeline bucketing for Roadmap View
    const timelineGroups = useMemo(() => {
        const groups = {
            overdue: [],
            thisWeek: [],
            later: [],
            noDeadline: [],
            done: []
        };
        for (const p of filteredSortedProjects) {
            if (p.status === 'Terminé') {
                groups.done.push(p);
                continue;
            }
            const meta = getDeadlineMeta(p.deadline, p.status, todayKey);
            if (!p.deadline || meta.diffDays === null) groups.noDeadline.push(p);
            else if (meta.isOverdue) groups.overdue.push(p);
            else if (meta.diffDays <= 7) groups.thisWeek.push(p);
            else groups.later.push(p);
        }
        return [
            { id: 'overdue', title: 'En retard', items: groups.overdue, tone: 'text-rose-500 border-rose-500/30' },
            { id: 'thisWeek', title: '7 prochains jours', items: groups.thisWeek, tone: 'text-amber-500 border-amber-500/30' },
            { id: 'later', title: 'À venir (Au-delà de 7 j)', items: groups.later, tone: 'text-zinc-700 dark:text-zinc-200 border-zinc-200 dark:border-zinc-800' },
            { id: 'noDeadline', title: 'Sans échéance fixée', items: groups.noDeadline, tone: 'text-zinc-500 border-zinc-200 dark:border-zinc-800' },
            { id: 'done', title: 'Terminés', items: groups.done, tone: 'text-emerald-500 border-emerald-500/30' }
        ].filter((g) => g.items.length > 0);
    }, [filteredSortedProjects, todayKey]);

    return (
        <div className="space-y-6 pb-20 animate-fade-in">
            {/* Header & KPI Strip */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
                <div>
                    <div className="flex items-center gap-2.5">
                        <h2 className="text-2xl font-bold text-zinc-900 dark:text-white tracking-tight">Mes Projets</h2>
                        <span className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-500">
                            {portfolioStats.totalCount} total
                        </span>
                    </div>
                    <p className="text-xs font-mono text-zinc-500 mt-1">
                        Pilotez vos chantiers en Liste, Kanban ou Échéancier avec collaboration temps réel
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {/* View Switcher */}
                    <div className="inline-flex p-1 bg-zinc-100 dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg">
                        {[
                            { id: 'list', label: 'Liste', Icon: LayoutList },
                            { id: 'kanban', label: 'Kanban', Icon: Columns3 },
                            { id: 'timeline', label: 'Échéancier', Icon: CalendarRange }
                        ].map((mode) => (
                            <button
                                key={mode.id}
                                type="button"
                                onClick={() => setViewMode(mode.id)}
                                className={`px-2.5 py-1.5 rounded-md text-xs font-mono font-bold flex items-center gap-1.5 transition-colors ${
                                    viewMode === mode.id
                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]'
                                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                }`}
                            >
                                <mode.Icon size={13} />
                                {mode.label}
                            </button>
                        ))}
                    </div>

                    <button
                        type="button"
                        onClick={() => setIsSafetyPanelOpen((prev) => !prev)}
                        className={`px-3 py-2 rounded-lg text-xs font-mono font-bold flex items-center gap-1.5 border transition-colors ${
                            isSafetyPanelOpen
                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600'
                        }`}
                        title="Configurer la base de sécurité utilisée par le module Projets"
                    >
                        <ShieldCheck size={14} className={budgetHeadroom.mode === 'custom' ? 'text-emerald-500' : ''} />
                        <span>{budgetHeadroom.mode === 'custom' ? 'Sécu Projets' : 'Sécu Budget'}</span>
                        {!isPrivacyMode && (
                            <span className="opacity-75 tabular-nums">
                                ({budgetHeadroom.totalActiveSafety.toLocaleString('fr-FR')} €)
                            </span>
                        )}
                    </button>

                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="px-4 py-2 bg-zinc-900 dark:bg-white hover:opacity-90 text-white dark:text-[#09090b] font-mono text-xs font-bold rounded-lg flex items-center gap-2 transition-opacity"
                    >
                        <Plus size={15} /> Nouveau Projet
                    </button>
                </div>
            </div>

            {isSafetyPanelOpen && (
                <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 space-y-4 animate-in fade-in slide-in-from-top-2 duration-150">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                        <div className="flex items-center gap-2.5">
                            <div className="p-2 rounded-xl bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-emerald-500">
                                <ShieldCheck size={16} />
                            </div>
                            <div>
                                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
                                    Base de sécurité (Projets)
                                </h3>
                                <p className="text-[11px] font-mono text-zinc-500">
                                    Disponible global projets :{' '}
                                    <strong className="text-emerald-500 tabular-nums">
                                        {isPrivacyMode ? '•••• €' : `${availableForProjectsGlobal.toLocaleString('fr-FR')} €`}
                                    </strong>
                                    {' · '}Réserve active :{' '}
                                    <span className="text-zinc-900 dark:text-white font-bold tabular-nums">
                                        {isPrivacyMode ? '•••• €' : `${budgetHeadroom.totalActiveSafety.toLocaleString('fr-FR')} €`}
                                    </span>
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => setIsSafetyPanelOpen(false)}
                            className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                            aria-label="Fermer les réglages de sécurité Projets"
                        >
                            <X size={14} />
                        </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <button
                            type="button"
                            onClick={() => updateProjectSafetySettings({ projectSafetyMode: 'budget' })}
                            className={`text-left p-4 rounded-xl border transition-all ${
                                budgetHeadroom.mode === 'budget'
                                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                    : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                            }`}
                        >
                            <div className="flex items-center justify-between gap-2 mb-1">
                                <span className="text-xs font-mono font-bold uppercase tracking-wider">Base Budget &amp; Finance</span>
                                <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold ${
                                    budgetHeadroom.mode === 'budget'
                                        ? 'bg-white/15 text-white dark:bg-black/15 dark:text-[#09090b]'
                                        : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                                }`}>
                                    {isPrivacyMode ? '•••• €' : `${budgetHeadroom.totalBudgetSafety.toLocaleString('fr-FR')} €`}
                                </span>
                            </div>
                            <p className={`text-[11px] ${budgetHeadroom.mode === 'budget' ? 'opacity-80' : 'text-zinc-500'}`}>
                                Réutilise les seuils configurés dans le Planificateur Budget &amp; Finance et déduit les envies d&apos;achats prévues.
                            </p>
                        </button>

                        <button
                            type="button"
                            onClick={() => updateProjectSafetySettings({ projectSafetyMode: 'custom' })}
                            className={`text-left p-4 rounded-xl border transition-all ${
                                budgetHeadroom.mode === 'custom'
                                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                    : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                            }`}
                        >
                            <div className="flex items-center justify-between gap-2 mb-1">
                                <span className="text-xs font-mono font-bold uppercase tracking-wider">Base dédiée Projets</span>
                                <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold ${
                                    budgetHeadroom.mode === 'custom'
                                        ? 'bg-white/15 text-white dark:bg-black/15 dark:text-[#09090b]'
                                        : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                                }`}>
                                    {isPrivacyMode ? '•••• €' : `${budgetHeadroom.totalCustomSafety.toLocaleString('fr-FR')} €`}
                                </span>
                            </div>
                            <p className={`text-[11px] ${budgetHeadroom.mode === 'custom' ? 'opacity-80' : 'text-zinc-500'}`}>
                                Seuil de sécurité indépendant, valable uniquement pour les projets sans impacter Budget &amp; Finance.
                            </p>
                        </button>
                    </div>

                    {budgetHeadroom.mode === 'custom' && (
                        <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                                    Seuils par compte (Projets uniquement)
                                </span>
                                <div className="flex flex-wrap items-center gap-3">
                                    <label className="flex items-center gap-1.5 text-[11px] font-mono text-zinc-600 dark:text-zinc-300 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={budgetHeadroom.deductPlannerItems}
                                            onChange={(e) => updateProjectSafetySettings({ projectSafetyDeductPlanner: e.target.checked })}
                                            className="accent-emerald-500"
                                        />
                                        Déduire aussi les envies du Planificateur ({isPrivacyMode ? '••••' : `${budgetHeadroom.totalPlannerItemsCost.toLocaleString('fr-FR')} €`})
                                    </label>
                                    {budgetHeadroom.totalBudgetSafety > 0 && (
                                        <button
                                            type="button"
                                            onClick={copyBudgetSafetyToProjects}
                                            className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-[10px] font-mono font-bold text-zinc-700 dark:text-zinc-300 hover:border-zinc-400"
                                        >
                                            Importer seuils Budget
                                        </button>
                                    )}
                                </div>
                            </div>

                            {accounts.length === 0 ? (
                                <p className="text-xs font-mono text-zinc-500 py-2">
                                    Aucun compte bancaire configuré dans Budget &amp; Finance.
                                </p>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                    {accounts.map((acc) => {
                                        const accIdStr = String(acc.id);
                                        const storedVal = budgetHeadroom.customSafetyBases[accIdStr] || 0;
                                        const inputVal = accIdStr in safetyDrafts
                                            ? safetyDrafts[accIdStr]
                                            : (storedVal === 0 ? '' : String(storedVal));
                                        const rawBal = budgetHeadroom.getRawAccountBalance(acc.id);
                                        const netAvail = Math.max(0, budgetHeadroom.getProjectAccountBalance(acc.id));

                                        return (
                                            <div key={acc.id} className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 space-y-2">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-xs font-bold text-zinc-900 dark:text-white truncate">{acc.name}</span>
                                                    <span className="text-[10px] font-mono text-zinc-500 tabular-nums shrink-0">
                                                        Solde : {isPrivacyMode ? '••••' : `${rawBal.toLocaleString('fr-FR')} €`}
                                                    </span>
                                                </div>
                                                <div className="flex gap-1.5">
                                                    <input
                                                        type="number"
                                                        step="10"
                                                        min="0"
                                                        placeholder="0 €"
                                                        value={inputVal}
                                                        onChange={(e) => setSafetyDrafts((prev) => ({ ...prev, [accIdStr]: e.target.value }))}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter') {
                                                                e.preventDefault();
                                                                saveProjectSafetyAccount(acc.id, inputVal);
                                                            }
                                                        }}
                                                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => saveProjectSafetyAccount(acc.id, inputVal)}
                                                        className="px-2.5 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-[10px] font-mono font-bold uppercase hover:opacity-90 shrink-0"
                                                    >
                                                        OK
                                                    </button>
                                                </div>
                                                <p className="text-[10px] font-mono text-zinc-500">
                                                    Dispo projets : <span className="text-emerald-500 font-bold tabular-nums">{isPrivacyMode ? '••••' : `${netAvail.toLocaleString('fr-FR')} €`}</span>
                                                </p>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block mb-1">Projets Actifs</span>
                    <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-mono font-bold text-zinc-900 dark:text-white">{portfolioStats.activeCount}</span>
                        <span className="text-[11px] font-mono text-zinc-400">/ {portfolioStats.completedCount} clos</span>
                    </div>
                </div>

                <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block mb-1">Progression Moy.</span>
                    <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-mono font-bold text-zinc-900 dark:text-white">{portfolioStats.avgProgress}%</span>
                    </div>
                </div>

                <div
                    onClick={() => setFilterScope((prev) => (prev === 'assigned' ? 'all' : 'assigned'))}
                    className={`cursor-pointer border rounded-xl p-4 transition-colors ${
                        filterScope === 'assigned'
                            ? 'bg-zinc-900 dark:bg-white border-zinc-900 dark:border-white text-white dark:text-[#09090b]'
                            : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-700'
                    }`}
                    title="Filtrer les projets avec des étapes qui vous sont assignées"
                >
                    <span className={`text-[10px] font-mono uppercase tracking-wider block mb-1 ${filterScope === 'assigned' ? 'opacity-75' : 'text-zinc-500'}`}>
                        Mes Étapes Assignées
                    </span>
                    <div className="flex items-baseline justify-between">
                        <span className="text-2xl font-mono font-bold">{portfolioStats.myAssignedSteps}</span>
                        <UserCheck size={14} className="opacity-60" />
                    </div>
                </div>

                <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block mb-1">Alertes / Retard</span>
                    <div className="flex items-baseline justify-between">
                        <span className={`text-2xl font-mono font-bold ${portfolioStats.attentionCount > 0 ? 'text-rose-500' : 'text-zinc-900 dark:text-white'}`}>
                            {portfolioStats.attentionCount}
                        </span>
                        {portfolioStats.attentionCount > 0 && <AlertTriangle size={14} className="text-rose-500" />}
                    </div>
                </div>

                <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 col-span-2 lg:col-span-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block mb-1">Budget Engagé</span>
                    <span className="text-2xl font-mono font-bold text-zinc-900 dark:text-white">
                        {isPrivacyMode ? '•••• €' : `${portfolioStats.totalCostOwner.toLocaleString()} €`}
                    </span>
                </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-col xl:flex-row gap-3 justify-between items-stretch xl:items-center bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl p-3">
                <div className="relative flex-1">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                    <input
                        type="text"
                        placeholder="Rechercher projet, étape, note partagée..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-9 pr-8 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-mono text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                        >
                            <X size={13} />
                        </button>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <select
                        value={filterScope}
                        onChange={(e) => setFilterScope(e.target.value)}
                        className="px-2.5 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-mono text-zinc-700 dark:text-zinc-300 outline-none"
                    >
                        <option value="all">Périmètre : Tous</option>
                        <option value="owned">Mes projets (Hôte)</option>
                        <option value="shared">Collaborations partagées</option>
                        <option value="assigned">Avec mes tâches assignées</option>
                    </select>

                    <select
                        value={filterStatus}
                        onChange={(e) => setFilterStatus(e.target.value)}
                        className="px-2.5 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-mono text-zinc-700 dark:text-zinc-300 outline-none"
                    >
                        <option value="all">Statut : Tous</option>
                        {PROJECT_STATUSES.map((st) => (
                            <option key={st} value={st}>{st}</option>
                        ))}
                    </select>

                    <select
                        value={filterPriority}
                        onChange={(e) => setFilterPriority(e.target.value)}
                        className="px-2.5 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-mono text-zinc-700 dark:text-zinc-300 outline-none"
                    >
                        <option value="all">Priorité : Toutes</option>
                        {PROJECT_PRIORITIES.map((pr) => (
                            <option key={pr} value={pr}>{pr}</option>
                        ))}
                    </select>

                    <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value)}
                        className="px-2.5 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-mono text-zinc-700 dark:text-zinc-300 outline-none"
                    >
                        <option value="priority">Trier : Priorité</option>
                        <option value="deadline">Trier : Échéance</option>
                        <option value="progress">Trier : Avancement</option>
                        <option value="title">Trier : Nom A-Z</option>
                    </select>
                </div>
            </div>

            {/* Empty State */}
            {filteredSortedProjects.length === 0 ? (
                <div className="py-16 text-center bg-white dark:bg-[#111113] rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800">
                    <Layers className="w-10 h-10 text-zinc-400 mx-auto mb-3 opacity-60" />
                    <p className="text-zinc-700 dark:text-zinc-300 font-bold text-sm">Aucun projet trouvé</p>
                    <p className="text-zinc-500 text-xs font-mono mt-1">
                        Ajustez vos filtres ou créez un nouveau projet.
                    </p>
                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="mt-4 px-4 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold inline-flex items-center gap-1.5"
                    >
                        <Plus size={14} /> Nouveau Projet
                    </button>
                </div>
            ) : viewMode === 'kanban' ? (
                /* ================= KANBAN VIEW ================= */
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
                    {PROJECT_STATUSES.map((statusCol) => {
                        const colProjects = filteredSortedProjects.filter((p) => (p.status || 'À faire') === statusCol);
                        const isDropTarget = dragOverColumn === statusCol;
                        return (
                            <div
                                key={statusCol}
                                onDragOver={(e) => {
                                    e.preventDefault();
                                    if (dragOverColumn !== statusCol) setDragOverColumn(statusCol);
                                }}
                                onDragLeave={() => setDragOverColumn(null)}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    setDragOverColumn(null);
                                    const droppedId = e.dataTransfer.getData('text/plain') || draggedProjectId;
                                    if (droppedId) handleUpdateStatus(droppedId, statusCol);
                                    setDraggedProjectId(null);
                                }}
                                className={`rounded-xl border p-3 transition-colors min-h-[260px] ${
                                    isDropTarget
                                        ? 'border-zinc-900 dark:border-white bg-zinc-100/80 dark:bg-zinc-900/70'
                                        : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#09090b]'
                                }`}
                            >
                                <div className="flex items-center justify-between px-1 pb-3 mb-3 border-b border-zinc-200 dark:border-zinc-800">
                                    <span className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
                                        {statusCol}
                                    </span>
                                    <span className="px-2 py-0.5 rounded bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono text-zinc-500">
                                        {colProjects.length}
                                    </span>
                                </div>

                                <div className="space-y-3">
                                    {colProjects.map((project) => {
                                        const owner = isProjectOwner(project, currentUserId);
                                        const progress = calculateProjectProgress(project.objectives || []);
                                        const stats = countProjectStepStats(project, { isOwner: owner, currentEmail, todayKey });
                                        const deadlineMeta = getDeadlineMeta(project.deadline, project.status, todayKey);
                                        const health = getProjectHealth(project, { todayKey, stepStats: stats });

                                        return (
                                            <div
                                                key={project.id}
                                                draggable
                                                onDragStart={(e) => {
                                                    setDraggedProjectId(project.id);
                                                    e.dataTransfer.setData('text/plain', String(project.id));
                                                }}
                                                onDragEnd={() => {
                                                    setDraggedProjectId(null);
                                                    setDragOverColumn(null);
                                                }}
                                                className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-700 rounded-xl p-3.5 cursor-grab active:cursor-grabbing space-y-3"
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <h4
                                                            onClick={() => {
                                                                setExpandedId(project.id);
                                                                setViewMode('list');
                                                            }}
                                                            className="font-bold text-sm text-zinc-900 dark:text-white truncate cursor-pointer hover:underline"
                                                        >
                                                            {project.title}
                                                        </h4>
                                                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border ${getPriorityBadgeStyle(project.priority)}`}>
                                                                {project.priority}
                                                            </span>
                                                            {(health.code === 'overdue' || health.code === 'at_risk') && (
                                                                <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border ${getHealthBadge(health)}`}>
                                                                    {health.label}
                                                                </span>
                                                            )}
                                                            {!owner && (
                                                                <span className="px-1.5 py-0.5 rounded text-[9px] font-mono border border-zinc-200 dark:border-zinc-800 text-zinc-500">
                                                                    Partagé
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => setFocusedProjectId(project.id)}
                                                        className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white shrink-0"
                                                        title="Mode Focus"
                                                    >
                                                        <Maximize2 size={12} />
                                                    </button>
                                                </div>

                                                <div>
                                                    <div className="flex justify-between text-[10px] font-mono text-zinc-500 mb-1">
                                                        <span>{stats.completedSteps}/{stats.totalSteps} étapes</span>
                                                        <span className="font-bold text-zinc-900 dark:text-white">{progress}%</span>
                                                    </div>
                                                    <div className="w-full h-1 bg-zinc-100 dark:bg-zinc-900 rounded-full overflow-hidden">
                                                        <div
                                                            className={`h-full ${progress === 100 ? 'bg-emerald-500' : 'bg-zinc-900 dark:bg-white'}`}
                                                            style={{ width: `${progress}%` }}
                                                        />
                                                    </div>
                                                </div>

                                                {stats.nextStep && project.status !== 'Terminé' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            if (stats.nextStep.isSub) handleToggleSubObjective(project.id, stats.nextStep.objId, stats.nextStep.subId);
                                                            else handleToggleObjective(project.id, stats.nextStep.objId);
                                                        }}
                                                        className="w-full text-left px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 text-[11px] font-mono text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5 truncate"
                                                        title="Cliquer pour valider la prochaine étape"
                                                    >
                                                        <Circle size={11} className="text-zinc-400 shrink-0" />
                                                        <span className="truncate">{stats.nextStep.title}</span>
                                                    </button>
                                                )}

                                                <div className="flex items-center justify-between pt-2 border-t border-zinc-100 dark:border-zinc-800/80 text-[10px] font-mono text-zinc-400">
                                                    <span className={deadlineMeta.tone === 'overdue' ? 'text-rose-500 font-bold' : ''}>
                                                        {deadlineMeta.label}
                                                    </span>
                                                    <select
                                                        value={project.status || 'À faire'}
                                                        onChange={(e) => handleUpdateStatus(project.id, e.target.value)}
                                                        className="bg-transparent text-zinc-600 dark:text-zinc-300 font-bold outline-none cursor-pointer"
                                                    >
                                                        {PROJECT_STATUSES.map((st) => (
                                                            <option key={st} value={st} className="bg-white dark:bg-[#111113]">{st}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                            </div>
                                        );
                                    })}
                                    {colProjects.length === 0 && (
                                        <div className="py-8 text-center text-[11px] font-mono text-zinc-400 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-lg">
                                            Déposer un projet ici
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : viewMode === 'timeline' ? (
                /* ================= ROADMAP / TIMELINE VIEW ================= */
                <div className="space-y-6">
                    {timelineGroups.map((group) => (
                        <div key={group.id} className="space-y-2.5">
                            <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-lg border text-xs font-mono font-bold uppercase tracking-wider ${group.tone} bg-white dark:bg-[#111113]`}>
                                <CalendarRange size={13} />
                                {group.title} ({group.items.length})
                            </div>

                            <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
                                {group.items.map((project) => {
                                    const owner = isProjectOwner(project, currentUserId);
                                    const progress = calculateProjectProgress(project.objectives || []);
                                    const deadlineMeta = getDeadlineMeta(project.deadline, project.status, todayKey);
                                    const stats = countProjectStepStats(project, { isOwner: owner, currentEmail, todayKey });

                                    return (
                                        <div key={project.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-zinc-50/70 dark:hover:bg-[#09090b]/70 transition-colors">
                                            <div className="min-w-0 flex-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setExpandedId(project.id);
                                                            setViewMode('list');
                                                        }}
                                                        className="font-bold text-sm text-zinc-900 dark:text-white hover:underline truncate"
                                                    >
                                                        {project.title}
                                                    </button>
                                                    <span className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 text-[10px] font-mono text-zinc-600 dark:text-zinc-300">
                                                        {project.status}
                                                    </span>
                                                    <span className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold ${getPriorityBadgeStyle(project.priority)}`}>
                                                        {project.priority}
                                                    </span>
                                                    {stats.mySteps > 0 && (
                                                        <span className="px-2 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 text-[10px] font-mono text-zinc-700 dark:text-zinc-200">
                                                            {stats.mySteps} assignée{stats.mySteps > 1 ? 's' : ''}
                                                        </span>
                                                    )}
                                                </div>

                                                {(() => {
                                                    const items = extractObjectiveItems(project.objectives || []);
                                                    if (items.length === 0) return null;
                                                    return (
                                                        <div className="flex flex-wrap gap-1.5 mt-2">
                                                            {items.slice(0, 4).map((obj) => (
                                                                <span
                                                                    key={obj.id}
                                                                    className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                                                                        obj.completed
                                                                            ? 'border-emerald-500/30 text-emerald-500 bg-emerald-500/5 line-through'
                                                                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                                                                    }`}
                                                                >
                                                                    {obj.title}
                                                                </span>
                                                            ))}
                                                            {items.length > 4 && (
                                                                <span className="text-[10px] font-mono text-zinc-400 px-1">
                                                                    +{items.length - 4}
                                                                </span>
                                                            )}
                                                        </div>
                                                    );
                                                })()}
                                            </div>

                                            <div className="flex flex-wrap items-center gap-4 shrink-0">
                                                <div className="w-32">
                                                    <div className="flex justify-between text-[10px] font-mono text-zinc-500 mb-1">
                                                        <span>{stats.completedSteps}/{stats.totalSteps}</span>
                                                        <span className="font-bold text-zinc-900 dark:text-white">{progress}%</span>
                                                    </div>
                                                    <div className="w-full h-1.5 bg-zinc-100 dark:bg-zinc-900 rounded-full overflow-hidden">
                                                        <div
                                                            className={`h-full ${progress === 100 ? 'bg-emerald-500' : 'bg-zinc-900 dark:bg-white'}`}
                                                            style={{ width: `${progress}%` }}
                                                        />
                                                    </div>
                                                </div>

                                                <div className={`text-xs font-mono font-bold min-w-[90px] text-right ${
                                                    deadlineMeta.tone === 'overdue'
                                                        ? 'text-rose-500'
                                                        : deadlineMeta.tone === 'soon'
                                                            ? 'text-amber-500'
                                                            : 'text-zinc-500'
                                                }`}>
                                                    {deadlineMeta.label}
                                                </div>

                                                <button
                                                    type="button"
                                                    onClick={() => setFocusedProjectId(project.id)}
                                                    className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold hover:border-zinc-500 text-zinc-700 dark:text-zinc-200 flex items-center gap-1"
                                                >
                                                    <Maximize2 size={12} /> Focus
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                /* ================= LIST DETAIL VIEW ================= */
                <div className="space-y-4">
                    {filteredSortedProjects.map((project) => {
                        const isExpanded = expandedIdStr === String(project.id);
                        const progress = calculateProjectProgress(project.objectives || []);
                        const owner = isProjectOwner(project, currentUserId);
                        const { shares: projShares, assignees } = getProjectCollaborators(
                            project,
                            projectShares,
                            currentUserId,
                            currentEmail
                        );
                        const stepStats = countProjectStepStats(project, { isOwner: owner, currentEmail, todayKey });
                        const deadlineMeta = getDeadlineMeta(project.deadline, project.status, todayKey);
                        const health = getProjectHealth(project, { todayKey, stepStats });
                        const financialStatus = getProjectFinancialStatus(project);
                        const noteValue =
                            noteDrafts[String(project.id)] !== undefined
                                ? noteDrafts[String(project.id)]
                                : (project.notes || '');
                        const linkedNotes = allNotes.filter((n) => String(n.linkedProjectId) === String(project.id));
                        const objectives = extractObjectiveItems(project.objectives || []);

                        // Filter objectives in detail view according to stepViewFilter
                        const displayedObjectives = objectives.filter((obj) => {
                            if (stepViewFilter === 'all') return true;
                            const subs = obj.subObjectives || [];
                            if (stepViewFilter === 'pending') {
                                if (subs.length > 0) return subs.some((s) => !s.completed);
                                return !obj.completed;
                            }
                            if (stepViewFilter === 'mine') {
                                if (subs.length > 0) {
                                    return subs.some((s) => !s.completed && isAssigneeCurrentUser(s.assignee || obj.assignee, { isOwner: owner, currentEmail }));
                                }
                                return !obj.completed && isAssigneeCurrentUser(obj.assignee, { isOwner: owner, currentEmail });
                            }
                            if (stepViewFilter === 'overdue') {
                                if (subs.length > 0) {
                                    return subs.some((s) => !s.completed && (s.dueDate || obj.dueDate) && (s.dueDate || obj.dueDate) < todayKey);
                                }
                                return !obj.completed && obj.dueDate && obj.dueDate < todayKey;
                            }
                            return true;
                        });

                        return (
                            <div
                                key={project.id}
                                className={`bg-white dark:bg-[#111113] rounded-xl border transition-all ${
                                    isExpanded
                                        ? 'border-zinc-900 dark:border-zinc-600 shadow-lg'
                                        : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-700'
                                }`}
                            >
                                {/* Card Summary Row */}
                                <div
                                    onClick={() => {
                                        if (isExpanded) {
                                            flushProjectNotes(project.id);
                                            setExpandedId(null);
                                        } else {
                                            setExpandedId(project.id);
                                        }
                                    }}
                                    className="p-4 sm:p-5 cursor-pointer flex flex-col lg:flex-row lg:items-center justify-between gap-4 select-none"
                                >
                                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                                        <div
                                            className={`w-10 h-10 rounded-lg border flex items-center justify-center font-mono font-bold text-xs shrink-0 ${
                                                project.status === 'Terminé'
                                                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
                                                    : 'bg-zinc-100 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white'
                                            }`}
                                        >
                                            {progress}%
                                        </div>

                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h3 className={`font-bold text-base tracking-tight ${project.status === 'Terminé' ? 'line-through text-zinc-400' : 'text-zinc-900 dark:text-white'}`}>
                                                    {project.title}
                                                </h3>
                                                {(projShares.length > 0 || !owner) && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono text-zinc-600 dark:text-zinc-300">
                                                        <Users size={10} />
                                                        {owner ? `Partagé (${projShares.length})` : 'Collaborateur'}
                                                    </span>
                                                )}
                                                <span className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold ${getPriorityBadgeStyle(project.priority)}`}>
                                                    {project.priority}
                                                </span>
                                                <span className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold ${getHealthBadge(health)}`}>
                                                    {health.label}
                                                </span>
                                            </div>

                                            {project.description && (
                                                <p className="text-xs text-zinc-500 mt-1 line-clamp-1">{project.description}</p>
                                            )}

                                            <div className="flex flex-wrap items-center gap-3 mt-2 text-[11px] font-mono text-zinc-500">
                                                <span className={`inline-flex items-center gap-1 ${
                                                    deadlineMeta.tone === 'overdue'
                                                        ? 'text-rose-500 font-bold'
                                                        : deadlineMeta.tone === 'soon'
                                                            ? 'text-amber-500 font-bold'
                                                            : ''
                                                }`}>
                                                    <Clock size={11} /> {deadlineMeta.label}
                                                </span>
                                                <span>{stepStats.completedSteps}/{stepStats.totalSteps} étapes</span>
                                                {stepStats.mySteps > 0 && (
                                                    <span className="text-zinc-800 dark:text-zinc-200 font-bold">
                                                        {stepStats.mySteps} pour moi
                                                    </span>
                                                )}
                                                {linkedNotes.length > 0 && (
                                                    <span className="inline-flex items-center gap-1">
                                                        <StickyNote size={11} /> {linkedNotes.length} note{linkedNotes.length > 1 ? 's' : ''}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Card Right Controls */}
                                    <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                                        {stepStats.nextStep && project.status !== 'Terminé' && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (stepStats.nextStep.isSub) handleToggleSubObjective(project.id, stepStats.nextStep.objId, stepStats.nextStep.subId);
                                                    else handleToggleObjective(project.id, stepStats.nextStep.objId);
                                                }}
                                                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 hover:border-emerald-500 text-xs font-mono text-zinc-700 dark:text-zinc-300 max-w-[230px]"
                                                title={`Valider l'étape : ${stepStats.nextStep.displayText}`}
                                            >
                                                <ArrowRight size={12} className="text-zinc-400 shrink-0" />
                                                <span className="truncate">{stepStats.nextStep.title}</span>
                                            </button>
                                        )}

                                        <select
                                            value={project.status || 'À faire'}
                                            onChange={(e) => handleUpdateStatus(project.id, e.target.value)}
                                            className="px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold text-zinc-800 dark:text-zinc-200 outline-none"
                                        >
                                            {PROJECT_STATUSES.map((st) => (
                                                <option key={st} value={st}>{st}</option>
                                            ))}
                                        </select>

                                        <div className="flex items-center gap-1">
                                            <button
                                                type="button"
                                                onClick={() => setFocusedProjectId(project.id)}
                                                className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                                                title="Mode Focus"
                                            >
                                                <Maximize2 size={14} />
                                            </button>
                                            {owner && (
                                                <button
                                                    type="button"
                                                    onClick={() => setSharingProjectId(project.id)}
                                                    className={`p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-white ${
                                                        projShares.length > 0 ? 'text-zinc-900 dark:text-white bg-zinc-100 dark:bg-zinc-900' : 'text-zinc-500'
                                                    }`}
                                                    title="Partager"
                                                >
                                                    <Users size={14} />
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => handleDuplicateProject(project)}
                                                className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                                                title="Dupliquer"
                                            >
                                                <Copy size={14} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => openEditModal(project)}
                                                className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                                                title="Modifier"
                                            >
                                                <Edit2 size={14} />
                                            </button>
                                            {owner ? (
                                                <button
                                                    type="button"
                                                    onClick={() => setDeletingProjectId(project.id)}
                                                    className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-rose-500 hover:border-rose-500/40"
                                                    title="Supprimer"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => handleLeaveProject(project.id)}
                                                    className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-rose-500"
                                                    title="Quitter le projet"
                                                >
                                                    <LogOut size={14} />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Progress bar along bottom of summary */}
                                {!isExpanded && (
                                    <div className="h-1 w-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden rounded-b-xl">
                                        <div
                                            className={`h-full transition-all duration-300 ${progress === 100 ? 'bg-emerald-500' : 'bg-zinc-900 dark:bg-white'}`}
                                            style={{ width: `${progress}%` }}
                                        />
                                    </div>
                                )}

                                {/* ================= EXPANDED WORKSPACE ================= */}
                                {isExpanded && (
                                    <div className="border-t border-zinc-200 dark:border-zinc-800 p-4 sm:p-6 bg-zinc-50/40 dark:bg-[#09090b]/60 grid grid-cols-1 lg:grid-cols-12 gap-6">
                                        {/* Left 8 cols: Objectives & Sub-steps */}
                                        <div className="lg:col-span-8 space-y-4">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white flex items-center gap-2">
                                                    <Layers size={14} /> Objectifs & Étapes ({stepStats.completedSteps}/{stepStats.totalSteps})
                                                </h4>

                                                <div className="flex items-center gap-1 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg p-0.5">
                                                    {[
                                                        { id: 'all', label: 'Tout' },
                                                        { id: 'pending', label: 'Restants' },
                                                        ...(stepStats.mySteps > 0 ? [{ id: 'mine', label: `Mes étapes (${stepStats.mySteps})` }] : []),
                                                        ...(stepStats.overdueSteps > 0 ? [{ id: 'overdue', label: `Retard (${stepStats.overdueSteps})` }] : [])
                                                    ].map((tab) => (
                                                        <button
                                                            key={tab.id}
                                                            type="button"
                                                            onClick={() => setStepViewFilter(tab.id)}
                                                            className={`px-2 py-1 rounded text-[10px] font-mono font-bold transition-colors ${
                                                                stepViewFilter === tab.id
                                                                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]'
                                                                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                                            }`}
                                                        >
                                                            {tab.label}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>

                                            {objectives.length === 0 && (
                                                <div className="p-4 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#111113] text-center">
                                                    <p className="text-xs font-mono text-zinc-500">
                                                        Aucun objectif défini pour ce projet. Ajoutez votre première étape ci-dessous.
                                                    </p>
                                                </div>
                                            )}

                                            {/* Objectives List */}
                                            <div className="space-y-3">
                                                {displayedObjectives.map((obj) => {
                                                    const origIdx = objectives.findIndex((o) => String(o.id) === String(obj.id));
                                                    const subs = obj.subObjectives || [];
                                                    const objStepKey = String(obj.id);
                                                    const isEditingObj = editingStepKey === objStepKey;
                                                    const objDueMeta = obj.dueDate ? getDeadlineMeta(obj.dueDate, obj.completed ? 'Terminé' : '', todayKey) : null;
                                                    const subMeta = subMetaInputs[obj.id] || { show: false, dueDate: '', priority: 'medium', assignee: '' };

                                                    return (
                                                        <div key={obj.id} className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 space-y-2.5">
                                                            {isEditingObj ? (
                                                                <div className="space-y-2 bg-zinc-50 dark:bg-[#09090b] p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800">
                                                                    <input
                                                                        type="text"
                                                                        value={editingStepDraft.title}
                                                                        onChange={(e) => setEditingStepDraft((p) => ({ ...p, title: e.target.value }))}
                                                                        onKeyDown={(e) => {
                                                                            if (e.key === 'Enter') {
                                                                                e.preventDefault();
                                                                                saveEditingStep(project.id, obj.id, null);
                                                                            }
                                                                        }}
                                                                        className="w-full px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] text-xs font-mono font-bold text-zinc-900 dark:text-white outline-none"
                                                                        autoFocus
                                                                    />
                                                                    <div className="flex flex-wrap items-center gap-2">
                                                                        <input
                                                                            type="date"
                                                                            value={editingStepDraft.dueDate}
                                                                            onChange={(e) => setEditingStepDraft((p) => ({ ...p, dueDate: e.target.value }))}
                                                                            className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-[11px] font-mono text-zinc-700 dark:text-zinc-300"
                                                                        />
                                                                        <select
                                                                            value={editingStepDraft.priority}
                                                                            onChange={(e) => setEditingStepDraft((p) => ({ ...p, priority: e.target.value }))}
                                                                            className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-[11px] font-mono text-zinc-700 dark:text-zinc-300"
                                                                        >
                                                                            {STEP_PRIORITIES.map((sp) => (
                                                                                <option key={sp.id} value={sp.id}>{sp.label}</option>
                                                                            ))}
                                                                        </select>
                                                                        <select
                                                                            value={editingStepDraft.assignee}
                                                                            onChange={(e) => setEditingStepDraft((p) => ({ ...p, assignee: e.target.value }))}
                                                                            className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-[11px] font-mono text-zinc-700 dark:text-zinc-300"
                                                                        >
                                                                            <option value="">Non assigné</option>
                                                                            {assignees.map((a) => (
                                                                                <option key={a.id} value={a.id}>{a.label}</option>
                                                                            ))}
                                                                        </select>
                                                                        <div className="ml-auto flex gap-1.5">
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => setEditingStepKey(null)}
                                                                                className="px-2 py-1 rounded text-[11px] font-mono text-zinc-500"
                                                                            >
                                                                                Annuler
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => saveEditingStep(project.id, obj.id, null)}
                                                                                className="px-2.5 py-1 rounded bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-[11px] font-mono font-bold"
                                                                            >
                                                                                OK
                                                                            </button>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <div className="flex items-start justify-between gap-2 group">
                                                                    <div className="flex items-start gap-2.5 min-w-0">
                                                                        {subs.length === 0 ? (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => handleToggleObjective(project.id, obj.id)}
                                                                                className="mt-0.5 text-zinc-400 hover:text-emerald-500 shrink-0"
                                                                            >
                                                                                {obj.completed ? <CheckCircle2 size={16} className="text-emerald-500" /> : <Circle size={16} />}
                                                                            </button>
                                                                        ) : (
                                                                            <span className="mt-0.5 px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 text-[10px] font-mono font-bold text-zinc-600 dark:text-zinc-300 shrink-0">
                                                                                {subs.filter((s) => s.completed).length}/{subs.length}
                                                                            </span>
                                                                        )}
                                                                        <div className="min-w-0">
                                                                            <span className={`font-bold text-sm block ${obj.completed ? 'line-through text-zinc-400' : 'text-zinc-900 dark:text-white'}`}>
                                                                                {obj.title}
                                                                            </span>
                                                                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                                                {obj.priority && obj.priority !== 'medium' && (
                                                                                    <span className={`px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold ${getPriorityBadgeStyle(obj.priority)}`}>
                                                                                        {obj.priority === 'high' ? 'Haute' : 'Basse'}
                                                                                    </span>
                                                                                )}
                                                                                {objDueMeta && (
                                                                                    <span className={`text-[10px] font-mono ${objDueMeta.isOverdue ? 'text-rose-500 font-bold' : 'text-zinc-400'}`}>
                                                                                        <Clock size={10} className="inline mr-0.5" />{objDueMeta.label}
                                                                                    </span>
                                                                                )}
                                                                                {obj.assignee && (
                                                                                    <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 text-[10px] font-mono text-zinc-600 dark:text-zinc-300">
                                                                                        {formatAssigneeLabel(obj.assignee, { isOwner: owner, currentEmail })}
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                        </div>
                                                                    </div>

                                                                    <div className="flex items-center gap-1 shrink-0">
                                                                        {origIdx > 0 && (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => handleMoveObjective(project.id, origIdx, -1)}
                                                                                className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                                                                title="Monter"
                                                                            >
                                                                                <ChevronUp size={13} />
                                                                            </button>
                                                                        )}
                                                                        {origIdx >= 0 && origIdx < objectives.length - 1 && (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => handleMoveObjective(project.id, origIdx, 1)}
                                                                                className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                                                                title="Descendre"
                                                                            >
                                                                                <ChevronDown size={13} />
                                                                            </button>
                                                                        )}
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => startEditingStep(objStepKey, obj)}
                                                                            className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                                                            title="Éditer date / assigné / titre"
                                                                        >
                                                                            <Edit2 size={12} />
                                                                        </button>
                                                                        {subs.length === 0 && (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => handleSendStepToTodo(project, obj.title, obj.priority, obj.dueDate, objStepKey)}
                                                                                className={`p-1 text-[10px] font-mono rounded ${
                                                                                    todoFlashKey === objStepKey ? 'text-emerald-500' : 'text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                                                                                }`}
                                                                                title="Envoyer vers To-Do"
                                                                            >
                                                                                <CheckSquare size={12} />
                                                                            </button>
                                                                        )}
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleDeleteObjective(project.id, obj.id)}
                                                                            className="p-1 text-zinc-400 hover:text-rose-500"
                                                                            title="Supprimer l'objectif"
                                                                        >
                                                                            <Trash2 size={12} />
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                            )}

                                                            {/* Sub-objectives */}
                                                            {subs.length > 0 && (
                                                                <div className="pl-5 border-l border-zinc-200 dark:border-zinc-800 space-y-1.5">
                                                                    {subs.map((sub) => {
                                                                        const subKey = `${obj.id}:${sub.id}`;
                                                                        const isEditingSub = editingStepKey === subKey;
                                                                        const subDue = sub.dueDate || obj.dueDate;
                                                                        const subDueMeta = subDue ? getDeadlineMeta(subDue, sub.completed ? 'Terminé' : '', todayKey) : null;
                                                                        const effectiveAssignee = sub.assignee || obj.assignee;

                                                                        if (isEditingSub) {
                                                                            return (
                                                                                <div key={sub.id} className="space-y-1.5 bg-zinc-50 dark:bg-[#09090b] p-2 rounded-lg border border-zinc-200 dark:border-zinc-800">
                                                                                    <input
                                                                                        type="text"
                                                                                        value={editingStepDraft.title}
                                                                                        onChange={(e) => setEditingStepDraft((p) => ({ ...p, title: e.target.value }))}
                                                                                        onKeyDown={(e) => {
                                                                                            if (e.key === 'Enter') {
                                                                                                e.preventDefault();
                                                                                                saveEditingStep(project.id, obj.id, sub.id);
                                                                                            }
                                                                                        }}
                                                                                        className="w-full px-2 py-1 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] text-xs font-mono text-zinc-900 dark:text-white outline-none"
                                                                                        autoFocus
                                                                                    />
                                                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                                                        <input
                                                                                            type="date"
                                                                                            value={editingStepDraft.dueDate}
                                                                                            onChange={(e) => setEditingStepDraft((p) => ({ ...p, dueDate: e.target.value }))}
                                                                                            className="px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-[10px] font-mono text-zinc-700 dark:text-zinc-300"
                                                                                        />
                                                                                        <select
                                                                                            value={editingStepDraft.priority}
                                                                                            onChange={(e) => setEditingStepDraft((p) => ({ ...p, priority: e.target.value }))}
                                                                                            className="px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-[10px] font-mono text-zinc-700 dark:text-zinc-300"
                                                                                        >
                                                                                            {STEP_PRIORITIES.map((sp) => (
                                                                                                <option key={sp.id} value={sp.id}>{sp.label}</option>
                                                                                            ))}
                                                                                        </select>
                                                                                        <select
                                                                                            value={editingStepDraft.assignee}
                                                                                            onChange={(e) => setEditingStepDraft((p) => ({ ...p, assignee: e.target.value }))}
                                                                                            className="px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-[10px] font-mono text-zinc-700 dark:text-zinc-300"
                                                                                        >
                                                                                            <option value="">Hériter / Aucun</option>
                                                                                            {assignees.map((a) => (
                                                                                                <option key={a.id} value={a.id}>{a.label}</option>
                                                                                            ))}
                                                                                        </select>
                                                                                        <div className="ml-auto flex gap-1">
                                                                                            <button
                                                                                                type="button"
                                                                                                onClick={() => setEditingStepKey(null)}
                                                                                                className="px-2 py-0.5 text-[10px] font-mono text-zinc-500"
                                                                                            >
                                                                                                Annuler
                                                                                            </button>
                                                                                            <button
                                                                                                type="button"
                                                                                                onClick={() => saveEditingStep(project.id, obj.id, sub.id)}
                                                                                                className="px-2 py-0.5 rounded bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-[10px] font-mono font-bold"
                                                                                            >
                                                                                                OK
                                                                                            </button>
                                                                                        </div>
                                                                                    </div>
                                                                                </div>
                                                                            );
                                                                        }

                                                                        return (
                                                                            <div key={sub.id} className="flex items-center justify-between gap-2 py-1 px-2 rounded-lg hover:bg-zinc-50 dark:hover:bg-[#09090b] group">
                                                                                <div className="flex items-center gap-2 min-w-0">
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() => handleToggleSubObjective(project.id, obj.id, sub.id)}
                                                                                        className="text-zinc-400 hover:text-emerald-500 shrink-0"
                                                                                    >
                                                                                        {sub.completed ? <CheckCircle2 size={14} className="text-emerald-500" /> : <Circle size={14} />}
                                                                                    </button>
                                                                                    <span className={`text-xs font-mono truncate ${sub.completed ? 'line-through text-zinc-400' : 'text-zinc-800 dark:text-zinc-200'}`}>
                                                                                        {sub.title}
                                                                                    </span>
                                                                                    {sub.priority && sub.priority !== 'medium' && (
                                                                                        <span className={`px-1 rounded border text-[9px] font-mono font-bold shrink-0 ${getPriorityBadgeStyle(sub.priority)}`}>
                                                                                            {sub.priority === 'high' ? '!' : '↓'}
                                                                                        </span>
                                                                                    )}
                                                                                    {subDueMeta && (
                                                                                        <span className={`text-[10px] font-mono shrink-0 ${subDueMeta.isOverdue ? 'text-rose-500 font-bold' : 'text-zinc-400'}`}>
                                                                                            {subDueMeta.label}
                                                                                        </span>
                                                                                    )}
                                                                                    {effectiveAssignee && (
                                                                                        <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 text-[9px] font-mono text-zinc-600 dark:text-zinc-300 shrink-0">
                                                                                            {formatAssigneeLabel(effectiveAssignee, { isOwner: owner, currentEmail })}
                                                                                        </span>
                                                                                    )}
                                                                                </div>
                                                                                <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0">
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() => startEditingStep(subKey, sub)}
                                                                                        className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                                                                        title="Éditer"
                                                                                    >
                                                                                        <Edit2 size={11} />
                                                                                    </button>
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() => handleSendStepToTodo(project, `${obj.title} › ${sub.title}`, sub.priority || obj.priority, sub.dueDate || obj.dueDate, subKey)}
                                                                                        className={`p-1 ${todoFlashKey === subKey ? 'text-emerald-500' : 'text-zinc-400 hover:text-zinc-900 dark:hover:text-white'}`}
                                                                                        title={todoFlashKey === subKey ? 'Ajouté à To-Do' : 'Envoyer vers To-Do'}
                                                                                    >
                                                                                        <CheckSquare size={11} />
                                                                                    </button>
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() => handleDeleteSubObjective(project.id, obj.id, sub.id)}
                                                                                        className="p-1 text-zinc-400 hover:text-rose-500"
                                                                                        title="Supprimer"
                                                                                    >
                                                                                        <Trash2 size={11} />
                                                                                    </button>
                                                                                </div>
                                                                            </div>
                                                                        );
                                                                    })}
                                                                </div>
                                                            )}

                                                            {/* Add sub-objective row */}
                                                            <form onSubmit={(e) => handleAddSubObjective(project.id, obj.id, e)} className="pt-1 space-y-1.5">
                                                                <div className="flex gap-1.5">
                                                                    <input
                                                                        type="text"
                                                                        value={subInputs[obj.id] || ''}
                                                                        onChange={(e) => setSubInputs((p) => ({ ...p, [obj.id]: e.target.value }))}
                                                                        placeholder="+ Sous-étape..."
                                                                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs font-mono text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                                                                    />
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            setSubMetaInputs((prev) => ({
                                                                                ...prev,
                                                                                [obj.id]: { ...subMeta, show: !subMeta.show }
                                                                            }))
                                                                        }
                                                                        className={`px-2 py-1.5 rounded-lg border text-xs font-mono ${
                                                                            subMeta.show
                                                                                ? 'border-zinc-900 dark:border-white text-zinc-900 dark:text-white'
                                                                                : 'border-zinc-200 dark:border-zinc-800 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                                                                        }`}
                                                                        title="Options date / priorité / assigné"
                                                                    >
                                                                        <SlidersHorizontal size={12} />
                                                                    </button>
                                                                    <button
                                                                        type="submit"
                                                                        disabled={!(subInputs[obj.id] || '').trim()}
                                                                        className="px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-800 disabled:opacity-40 text-xs font-mono font-bold text-zinc-800 dark:text-zinc-200"
                                                                    >
                                                                        +
                                                                    </button>
                                                                </div>
                                                                {subMeta.show && (
                                                                    <div className="flex flex-wrap gap-1.5 pl-1">
                                                                        <input
                                                                            type="date"
                                                                            value={subMeta.dueDate || ''}
                                                                            onChange={(e) =>
                                                                                setSubMetaInputs((prev) => ({
                                                                                    ...prev,
                                                                                    [obj.id]: { ...subMeta, dueDate: e.target.value }
                                                                                }))
                                                                            }
                                                                            className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-[10px] font-mono text-zinc-700 dark:text-zinc-300"
                                                                        />
                                                                        <select
                                                                            value={subMeta.priority || 'medium'}
                                                                            onChange={(e) =>
                                                                                setSubMetaInputs((prev) => ({
                                                                                    ...prev,
                                                                                    [obj.id]: { ...subMeta, priority: e.target.value }
                                                                                }))
                                                                            }
                                                                            className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-[10px] font-mono text-zinc-700 dark:text-zinc-300"
                                                                        >
                                                                            {STEP_PRIORITIES.map((sp) => (
                                                                                <option key={sp.id} value={sp.id}>{sp.label}</option>
                                                                            ))}
                                                                        </select>
                                                                        <select
                                                                            value={subMeta.assignee || ''}
                                                                            onChange={(e) =>
                                                                                setSubMetaInputs((prev) => ({
                                                                                    ...prev,
                                                                                    [obj.id]: { ...subMeta, assignee: e.target.value }
                                                                                }))
                                                                            }
                                                                            className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-[10px] font-mono text-zinc-700 dark:text-zinc-300"
                                                                        >
                                                                            <option value="">Assigné : Aucun</option>
                                                                            {assignees.map((a) => (
                                                                                <option key={a.id} value={a.id}>{a.label}</option>
                                                                            ))}
                                                                        </select>
                                                                    </div>
                                                                )}
                                                            </form>
                                                        </div>
                                                    );
                                                })}
                                            </div>

                                            {/* Add new main objective */}
                                            <form onSubmit={(e) => handleAddObjective(project.id, e)} className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 space-y-2">
                                                <div className="flex gap-2">
                                                    <input
                                                        type="text"
                                                        value={newObjInput}
                                                        onChange={(e) => setNewObjInput(e.target.value)}
                                                        placeholder="Ajouter un nouvel objectif..."
                                                        className="flex-1 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs font-mono text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => setNewObjMeta((p) => ({ ...p, show: !p.show }))}
                                                        className={`px-2.5 py-2 rounded-lg border text-xs font-mono ${
                                                            newObjMeta.show
                                                                ? 'border-zinc-900 dark:border-white text-zinc-900 dark:text-white'
                                                                : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
                                                        }`}
                                                        title="Options date / priorité / assigné"
                                                    >
                                                        <SlidersHorizontal size={13} />
                                                    </button>
                                                    <button
                                                        type="submit"
                                                        disabled={!newObjInput.trim()}
                                                        className="px-4 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] disabled:opacity-40 text-xs font-mono font-bold flex items-center gap-1"
                                                    >
                                                        <Plus size={13} /> Objectif
                                                    </button>
                                                </div>
                                                {newObjMeta.show && (
                                                    <div className="flex flex-wrap gap-2">
                                                        <input
                                                            type="date"
                                                            value={newObjMeta.dueDate}
                                                            onChange={(e) => setNewObjMeta((p) => ({ ...p, dueDate: e.target.value }))}
                                                            className="px-2.5 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs font-mono text-zinc-700 dark:text-zinc-300"
                                                        />
                                                        <select
                                                            value={newObjMeta.priority}
                                                            onChange={(e) => setNewObjMeta((p) => ({ ...p, priority: e.target.value }))}
                                                            className="px-2.5 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs font-mono text-zinc-700 dark:text-zinc-300"
                                                        >
                                                            {STEP_PRIORITIES.map((sp) => (
                                                                <option key={sp.id} value={sp.id}>Priorité : {sp.label}</option>
                                                            ))}
                                                        </select>
                                                        <select
                                                            value={newObjMeta.assignee}
                                                            onChange={(e) => setNewObjMeta((p) => ({ ...p, assignee: e.target.value }))}
                                                            className="px-2.5 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs font-mono text-zinc-700 dark:text-zinc-300"
                                                        >
                                                            <option value="">Assigné : Aucun</option>
                                                            {assignees.map((a) => (
                                                                <option key={a.id} value={a.id}>{a.label}</option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                )}
                                            </form>
                                        </div>

                                        {/* Right 4 cols: Finance, Shared Notes, Linked Bloc-notes */}
                                        <div className="lg:col-span-4 space-y-4">
                                            {/* Financial Panel (strictly gated) */}
                                            {financialStatus && (
                                                <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white flex items-center gap-1.5">
                                                            <Wallet size={13} /> Budget & Trésorerie
                                                        </span>
                                                        <div className="flex items-center gap-1.5">
                                                            {financialStatus.isSharedAccount && (
                                                                <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[9px] font-mono text-zinc-500">
                                                                    Compte partagé
                                                                </span>
                                                            )}
                                                            {financialStatus.isPrivateOnly && <Lock size={12} className="text-zinc-400" />}
                                                            {financialStatus.canTransact && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setQuickTxProjectId((prev) => (String(prev) === String(project.id) ? null : project.id));
                                                                        setQuickTxAmount('');
                                                                        setQuickTxDesc('');
                                                                    }}
                                                                    className="px-2 py-0.5 rounded bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-[10px] font-mono font-bold hover:opacity-90"
                                                                >
                                                                    {String(quickTxProjectId) === String(project.id) ? 'Fermer' : '+ Opération'}
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {financialStatus.isPrivateOnly ? (
                                                        <div className="space-y-2.5">
                                                            <div className="flex justify-between text-xs font-mono">
                                                                <span className="text-zinc-500">Coût cible</span>
                                                                <span className="font-bold text-zinc-900 dark:text-white">{financialStatus.cost.toLocaleString()} €</span>
                                                            </div>
                                                            {financialStatus.fundingPercent !== null ? (
                                                                <>
                                                                    <div className="w-full h-1.5 bg-zinc-100 dark:bg-zinc-900 rounded-full overflow-hidden">
                                                                        <div
                                                                            className={`h-full transition-all duration-300 ${financialStatus.fundingPercent >= 100 ? 'bg-emerald-500' : 'bg-zinc-900 dark:bg-white'}`}
                                                                            style={{ width: `${financialStatus.fundingPercent}%` }}
                                                                        />
                                                                    </div>
                                                                    <div className="flex justify-between text-[11px] font-mono text-zinc-500">
                                                                        <span>Jauge confidentielle</span>
                                                                        <span className="font-bold text-zinc-900 dark:text-white">{financialStatus.fundingPercent}%</span>
                                                                    </div>
                                                                </>
                                                            ) : (
                                                                <p className="text-[11px] font-mono text-zinc-400">
                                                                    Compte non partagé — en attente de synchronisation de la jauge par l’hôte.
                                                                </p>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <>
                                                            <div className="flex justify-between items-baseline text-xs">
                                                                <span className="text-zinc-500 truncate pr-2">{financialStatus.accountName}</span>
                                                                <span className="font-mono font-bold text-zinc-900 dark:text-white">
                                                                    {isPrivacyMode ? '•••' : `${financialStatus.fundingPercent}%`}
                                                                </span>
                                                            </div>
                                                            <div className="w-full h-1.5 bg-zinc-100 dark:bg-zinc-900 rounded-full overflow-hidden">
                                                                <div
                                                                    className={`h-full ${financialStatus.fundingPercent >= 100 ? 'bg-emerald-500' : 'bg-zinc-900 dark:bg-white'}`}
                                                                    style={{ width: `${financialStatus.fundingPercent}%` }}
                                                                />
                                                            </div>
                                                            <div className="flex justify-between text-[11px] font-mono text-zinc-500">
                                                                <span>{isPrivacyMode ? 'Solde masqué' : `Dispo : ${financialStatus.availableBalance.toLocaleString()} €`}</span>
                                                                <span>Cible : {financialStatus.cost.toLocaleString()} €</span>
                                                            </div>
                                                            {String(quickTxProjectId) === String(project.id) && financialStatus.canTransact && (
                                                                <form
                                                                    onSubmit={(e) => {
                                                                        e.preventDefault();
                                                                        handleProjectQuickTransaction(project, {
                                                                            accountId: financialStatus.linkedAccountId,
                                                                            type: quickTxType,
                                                                            amount: quickTxAmount,
                                                                            description: quickTxDesc
                                                                        });
                                                                        setQuickTxAmount('');
                                                                        setQuickTxDesc('');
                                                                        setQuickTxProjectId(null);
                                                                    }}
                                                                    className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-2"
                                                                >
                                                                    <div className="grid grid-cols-2 gap-1">
                                                                        {[
                                                                            { id: 'expense', label: 'Dépense' },
                                                                            { id: 'income', label: 'Apport' }
                                                                        ].map((opt) => (
                                                                            <button
                                                                                key={opt.id}
                                                                                type="button"
                                                                                onClick={() => setQuickTxType(opt.id)}
                                                                                className={`py-1 rounded text-[10px] font-mono font-bold border ${
                                                                                    quickTxType === opt.id
                                                                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                                                                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
                                                                                }`}
                                                                            >
                                                                                {opt.label}
                                                                            </button>
                                                                        ))}
                                                                    </div>
                                                                    <div className="flex gap-1.5">
                                                                        <input
                                                                            type="number"
                                                                            step="any"
                                                                            min="0.01"
                                                                            required
                                                                            value={quickTxAmount}
                                                                            onChange={(e) => setQuickTxAmount(e.target.value)}
                                                                            placeholder="€"
                                                                            className="w-20 px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs font-mono text-zinc-900 dark:text-white outline-none"
                                                                        />
                                                                        <input
                                                                            type="text"
                                                                            value={quickTxDesc}
                                                                            onChange={(e) => setQuickTxDesc(e.target.value)}
                                                                            placeholder="Libellé..."
                                                                            className="flex-1 min-w-0 px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs font-mono text-zinc-900 dark:text-white outline-none"
                                                                        />
                                                                    </div>
                                                                    <button
                                                                        type="submit"
                                                                        className="w-full py-1.5 rounded bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-[11px] font-mono font-bold"
                                                                    >
                                                                        Enregistrer l’opération
                                                                    </button>
                                                                </form>
                                                            )}
                                                            {financialStatus.recentTx.length > 0 && !isPrivacyMode && (
                                                                <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-1">
                                                                    <span className="text-[10px] font-mono uppercase text-zinc-400 block">Derniers mouvements</span>
                                                                    {financialStatus.recentTx.map((tx) => (
                                                                        <div key={tx.id} className="flex justify-between text-[11px] font-mono">
                                                                            <span className="text-zinc-500 truncate pr-2">{tx.description || 'Opération'}</span>
                                                                            <span className={tx.type === 'income' ? 'text-emerald-500' : 'text-zinc-700 dark:text-zinc-300'}>
                                                                                {tx.type === 'income' ? '+' : '-'}{parseFloat(tx.amount).toLocaleString()} €
                                                                            </span>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </>
                                                    )}
                                                </div>
                                            )}

                                            {/* Shared Internal Notes */}
                                            <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-2.5">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white flex items-center gap-1.5">
                                                        <FileText size={13} /> Notes partagées
                                                    </span>
                                                    <span className="text-[10px] font-mono text-zinc-400">
                                                        {noteSaveState[String(project.id)] === 'saving'
                                                            ? 'Enregistrement...'
                                                            : 'Synchronisé'}
                                                    </span>
                                                </div>
                                                <textarea
                                                    value={noteValue}
                                                    onChange={(e) => handleNoteChange(project.id, e.target.value)}
                                                    onBlur={() => flushProjectNotes(project.id)}
                                                    rows={5}
                                                    placeholder="Spécifications, liens clés, décisions d'équipe..."
                                                    className="w-full p-3 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 focus:border-zinc-500 outline-none text-xs font-mono text-zinc-800 dark:text-zinc-200 resize-y"
                                                />
                                            </div>

                                            {/* Linked Bloc-notes */}
                                            <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white flex items-center gap-1.5">
                                                        <StickyNote size={13} /> Bloc-notes lié ({linkedNotes.length})
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setQuickNoteProjectId((prev) =>
                                                                String(prev) === String(project.id) ? null : project.id
                                                            )
                                                        }
                                                        className="text-[11px] font-mono font-bold text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
                                                    >
                                                        + Note
                                                    </button>
                                                </div>

                                                {String(quickNoteProjectId) === String(project.id) && (
                                                    <form onSubmit={(e) => handleCreateLinkedNote(project, e)} className="space-y-2 p-2.5 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800">
                                                        <input
                                                            type="text"
                                                            value={quickNoteTitle}
                                                            onChange={(e) => setQuickNoteTitle(e.target.value)}
                                                            placeholder="Titre de la note..."
                                                            className="w-full px-2.5 py-1.5 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-mono text-zinc-900 dark:text-white outline-none"
                                                        />
                                                        <textarea
                                                            rows={2}
                                                            value={quickNoteContent}
                                                            onChange={(e) => setQuickNoteContent(e.target.value)}
                                                            placeholder="Contenu..."
                                                            className="w-full px-2.5 py-1.5 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-mono text-zinc-900 dark:text-white outline-none resize-none"
                                                        />
                                                        <div className="flex justify-end gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => setQuickNoteProjectId(null)}
                                                                className="px-2 py-1 text-[11px] font-mono text-zinc-500"
                                                            >
                                                                Annuler
                                                            </button>
                                                            <button
                                                                type="submit"
                                                                disabled={!quickNoteTitle.trim() && !quickNoteContent.trim()}
                                                                className="px-2.5 py-1 rounded bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] disabled:opacity-40 text-[11px] font-mono font-bold"
                                                            >
                                                                Créer
                                                            </button>
                                                        </div>
                                                    </form>
                                                )}

                                                {linkedNotes.length > 0 ? (
                                                    <div className="space-y-1.5 max-h-40 overflow-y-auto custom-scrollbar">
                                                        {linkedNotes.map((n) => (
                                                            <button
                                                                key={n.id}
                                                                type="button"
                                                                onClick={() => handleOpenLinkedNote(n.id)}
                                                                className="w-full text-left px-2.5 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 flex items-center justify-between gap-2"
                                                            >
                                                                <span className="text-xs font-mono text-zinc-800 dark:text-zinc-200 truncate">
                                                                    {n.title || 'Sans titre'}
                                                                </span>
                                                                <ExternalLink size={11} className="text-zinc-400 shrink-0" />
                                                            </button>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <p className="text-[11px] font-mono text-zinc-400">
                                                        Aucune fiche Bloc-notes rattachée.
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Create / Edit Project Modal */}
            {isProjectModalOpen && (
                <div
                    className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4"
                    onClick={() => {
                        setIsProjectModalOpen(false);
                        setEditingProjectId(null);
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="bg-white dark:bg-[#111113] rounded-xl w-full max-w-lg border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden"
                    >
                        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
                            <h3 className="text-sm font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white flex items-center gap-2">
                                <Flag size={15} />
                                {activeEditingProject ? 'Modifier le projet' : 'Nouveau projet'}
                            </h3>
                            <button
                                type="button"
                                onClick={() => {
                                    setIsProjectModalOpen(false);
                                    setEditingProjectId(null);
                                }}
                                className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <form onSubmit={handleProjectSubmit} className="p-5 space-y-4">
                            <div>
                                <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 mb-1.5">
                                    Nom du projet *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={formData.title}
                                    onChange={(e) => setFormData((p) => ({ ...p, title: e.target.value }))}
                                    placeholder="Ex: Refonte plateforme SaaS..."
                                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-sm text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                                    autoFocus
                                />
                            </div>

                            <div>
                                <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 mb-1.5">
                                    Description
                                </label>
                                <textarea
                                    rows={2}
                                    value={formData.description}
                                    onChange={(e) => setFormData((p) => ({ ...p, description: e.target.value }))}
                                    placeholder="Périmètre, objectifs clés..."
                                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-sm text-zinc-900 dark:text-white outline-none focus:border-zinc-500 resize-none"
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 mb-1.5">
                                        Statut
                                    </label>
                                    <select
                                        value={formData.status}
                                        onChange={(e) => setFormData((p) => ({ ...p, status: e.target.value }))}
                                        className="w-full px-2.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs font-mono text-zinc-900 dark:text-white outline-none"
                                    >
                                        {PROJECT_STATUSES.map((st) => (
                                            <option key={st} value={st}>{st}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 mb-1.5">
                                        Priorité
                                    </label>
                                    <select
                                        value={formData.priority}
                                        onChange={(e) => setFormData((p) => ({ ...p, priority: e.target.value }))}
                                        className="w-full px-2.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs font-mono text-zinc-900 dark:text-white outline-none"
                                    >
                                        {PROJECT_PRIORITIES.map((pr) => (
                                            <option key={pr} value={pr}>{pr}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 mb-1.5">
                                        Échéance
                                    </label>
                                    <input
                                        type="date"
                                        value={formData.deadline}
                                        onChange={(e) => setFormData((p) => ({ ...p, deadline: e.target.value }))}
                                        className="w-full px-2.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs font-mono text-zinc-900 dark:text-white outline-none"
                                    />
                                </div>
                            </div>

                            {/* Host-only Financial Fields */}
                            {(!activeEditingProject || isProjectOwner(activeEditingProject, currentUserId)) && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 mb-1.5">
                                            Budget estimé (€)
                                        </label>
                                        <input
                                            type="number"
                                            min="0"
                                            step="any"
                                            value={formData.cost}
                                            onChange={(e) => setFormData((p) => ({ ...p, cost: e.target.value }))}
                                            placeholder="0"
                                            className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs font-mono text-zinc-900 dark:text-white outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 mb-1.5">
                                            Compte financier lié
                                        </label>
                                        <select
                                            value={formData.linkedAccountId}
                                            onChange={(e) => setFormData((p) => ({ ...p, linkedAccountId: e.target.value }))}
                                            className="w-full px-2.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs font-mono text-zinc-900 dark:text-white outline-none"
                                        >
                                            <option value="">Budget Libre Global</option>
                                            {accounts.map((acc) => (
                                                <option key={acc.id} value={acc.id}>{acc.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            )}

                            <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setIsProjectModalOpen(false);
                                        setEditingProjectId(null);
                                    }}
                                    className="px-4 py-2 rounded-lg text-xs font-mono text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                                >
                                    Annuler
                                </button>
                                <button
                                    type="submit"
                                    className="px-5 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold hover:opacity-90"
                                >
                                    {activeEditingProject ? 'Enregistrer' : 'Créer le projet'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Delete Confirmation Modal */}
            {activeDeletingProject && (
                <div
                    className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4"
                    onClick={() => setDeletingProjectId(null)}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="bg-white dark:bg-[#111113] rounded-xl w-full max-w-sm border border-zinc-200 dark:border-zinc-800 p-5 space-y-4 shadow-2xl"
                    >
                        <div className="flex items-center gap-2.5 text-rose-500">
                            <AlertTriangle size={18} />
                            <h3 className="text-sm font-mono font-bold uppercase tracking-wider">Supprimer le projet</h3>
                        </div>
                        <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                            Confirmer la suppression définitive de <strong>{activeDeletingProject.title}</strong> ainsi que de tous ses accès partagés ?
                        </p>
                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setDeletingProjectId(null)}
                                className="px-3.5 py-2 rounded-lg text-xs font-mono text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                            >
                                Annuler
                            </button>
                            <button
                                type="button"
                                onClick={confirmDeleteProject}
                                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-mono font-bold"
                            >
                                Supprimer
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Focus Mode Modal */}
            {activeFocusedProject && (
                <FocusProjectModal
                    project={activeFocusedProject}
                    onClose={() => setFocusedProjectId(null)}
                    updateProject={updateFromFocus}
                    accounts={accounts}
                    availableForProjects={availableForProjectsGlobal}
                    getAccountBalance={getAccountBalance}
                    currentUserId={currentUserId}
                    isPrivacyMode={isPrivacyMode}
                    shares={projectShares}
                    accountShares={accountShares}
                    currentEmail={currentEmail}
                    onLeaveProject={handleLeaveProject}
                    onQuickTransaction={(payload) => handleProjectQuickTransaction(activeFocusedProject, payload)}
                />
            )}

            {/* Share Project Modal */}
            {activeSharingProject && (
                <ShareProjectModal
                    project={activeSharingProject}
                    shares={projectShares.filter((s) => String(s.project_id) === String(activeSharingProject.id))}
                    onClose={() => setSharingProjectId(null)}
                    updateData={updateData}
                    data={data}
                />
            )}
        </div>
    );
}
