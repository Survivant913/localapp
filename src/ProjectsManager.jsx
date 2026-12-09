import { useState, useEffect, useRef, useMemo } from 'react';
import {
    FolderKanban, Calendar, List, Euro, Briefcase, Plus, X,
    ChevronRight, CheckSquare, Square, Link as LinkIcon,
    StickyNote, Trash2, Edit, Maximize2, Share2, LogOut,
    Search, Users, AlertCircle, Copy, Check
} from 'lucide-react';
import FocusProjectModal from './FocusProjectModal';
import ShareProjectModal from './ShareProjectModal';
import { supabase } from './supabaseClient';

const PRIORITY_OPTIONS = [
    { id: 'none', label: 'Normale', badge: 'text-zinc-500 border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b]', rank: 0 },
    { id: 'low', label: 'Basse', badge: 'text-sky-600 dark:text-sky-400 border-sky-500/30 bg-sky-500/10', rank: 1 },
    { id: 'medium', label: 'Moyenne', badge: 'text-amber-600 dark:text-amber-400 border-amber-500/30 bg-amber-500/10', rank: 2 },
    { id: 'high', label: 'Haute', badge: 'text-rose-600 dark:text-rose-400 border-rose-500/30 bg-rose-500/10', rank: 3 },
];

const PRIORITY_MAP = Object.fromEntries(PRIORITY_OPTIONS.map(p => [p.id, p]));

const STATUS_LABELS = {
    todo: 'À faire',
    in_progress: 'En cours',
    on_hold: 'En pause',
    done: 'Terminé',
};

const STATUS_COLORS = {
    todo: 'bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:border-zinc-800',
    in_progress: 'bg-zinc-900 text-white border-zinc-900 dark:bg-white dark:text-[#09090b] dark:border-white',
    on_hold: 'bg-zinc-200 text-zinc-700 border-zinc-300 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700',
    done: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30',
};

const parseAmount = (val) => {
    if (!val) return 0;
    const cleanVal = val.toString().replace(/,/g, '.').replace(/\s/g, '');
    const floatVal = parseFloat(cleanVal);
    return Number.isNaN(floatVal) ? 0 : floatVal;
};

const formatCurrency = (val) =>
    new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(val || 0);

const calculateProgress = (objectives) => {
    if (!objectives || objectives.length === 0) return 0;
    const totalProgress = objectives.reduce((acc, obj) => {
        if (!obj.subObjectives || obj.subObjectives.length === 0) return acc + (obj.completed ? 100 : 0);
        const completedSubs = obj.subObjectives.filter(sub => sub.completed).length;
        return acc + (completedSubs / obj.subObjectives.length) * 100;
    }, 0);
    return Math.round(totalProgress / objectives.length);
};

const getDeadlineMeta = (deadline, isDone) => {
    if (!deadline) return null;
    const d = new Date(`${deadline}T00:00:00`);
    if (Number.isNaN(d.getTime())) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diffDays = Math.round((d - today) / 86400000);
    const formatted = d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });

    if (isDone) {
        return { label: formatted, badge: 'border-zinc-200 dark:border-zinc-800 text-zinc-500 bg-zinc-50 dark:bg-[#09090b]', diffDays };
    }
    if (diffDays < 0) {
        return { label: `RETARD ${Math.abs(diffDays)}J`, badge: 'border-rose-500/30 bg-rose-500/10 text-rose-500', diffDays };
    }
    if (diffDays === 0) {
        return { label: "AUJOURD'HUI", badge: 'border-rose-500/30 bg-rose-500/10 text-rose-500', diffDays };
    }
    if (diffDays <= 7) {
        return { label: `J-${diffDays} (${formatted})`, badge: 'border-amber-500/30 bg-amber-500/10 text-amber-500', diffDays };
    }
    return { label: formatted, badge: 'border-zinc-200 dark:border-zinc-800 text-zinc-500 bg-zinc-50 dark:bg-[#09090b]', diffDays };
};

const getNextAction = (project) => {
    for (const obj of project.objectives || []) {
        if (obj.subObjectives && obj.subObjectives.length > 0) {
            const nextSub = obj.subObjectives.find(s => !s.completed);
            if (nextSub) return { type: 'sub', objId: obj.id, item: nextSub, parentTitle: obj.title };
        } else if (!obj.completed) {
            return { type: 'main', item: obj };
        }
    }
    return null;
};

const mapProjectForDB = (p) => ({
    id: p.id,
    user_id: p.user_id,
    title: p.title,
    description: p.description,
    status: p.status,
    priority: p.priority,
    deadline: p.deadline,
    progress: p.progress,
    cost: p.cost,
    linked_account_id: p.linkedAccountId,
    objectives: p.objectives || [],
    internal_notes: p.notes,
});

export default function ProjectsManager({ data, updateData }) {
    const currentUserId = data?.profile?.id;
    const currentEmail = (data?.profile?.email || '').trim().toLowerCase();

    // Formulaire projet
    const [newProjectTitle, setNewProjectTitle] = useState('');
    const [newProjectDesc, setNewProjectDesc] = useState('');
    const [newProjectDeadline, setNewProjectDeadline] = useState('');
    const [newProjectPriority, setNewProjectPriority] = useState('none');
    const [newProjectCost, setNewProjectCost] = useState('');
    const [linkedAccountId, setLinkedAccountId] = useState('');
    const [isCreatingAccount, setIsCreatingAccount] = useState(false);
    const [tempAccountName, setTempAccountName] = useState('');

    // Interface, filtres & modales par ID
    const [showForm, setShowForm] = useState(false);
    const [editingProjectId, setEditingProjectId] = useState(null);
    const [focusedProjectId, setFocusedProjectId] = useState(null);
    const [sharingProjectId, setSharingProjectId] = useState(null);
    const [deletingProjectId, setDeletingProjectId] = useState(null);
    const [expandedProjects, setExpandedProjects] = useState({});

    const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'todo' | 'in_progress' | 'on_hold' | 'done' | 'shared'
    const [searchQuery, setSearchQuery] = useState('');
    const [sortBy, setSortBy] = useState('priority'); // 'priority' | 'deadline' | 'progress' | 'alpha'
    const [syncNotice, setSyncNotice] = useState(null);

    // Saisie objectifs / sous-tâches / brouillon
    const [newObjectiveText, setNewObjectiveText] = useState({});
    const [newSubObjectiveText, setNewSubObjectiveText] = useState({});
    const [notesDrafts, setNotesDrafts] = useState({});
    const [noteSyncState, setNoteSyncState] = useState({}); // projectId -> 'saving' | 'saved'

    const noteTimersRef = useRef({});
    const dirtyNotesRef = useRef(new Map()); // projectId -> note text
    const latestDataRef = useRef(data);
    latestDataRef.current = data;

    const rawAccounts = data?.budget?.accounts || [];
    const accounts = rawAccounts.filter(a => a && a.id && a.name);
    const projectShares = data?.project_shares || [];

    const mySharedProjectIds = useMemo(() => {
        return new Set(
            projectShares
                .filter(s => s.user_email?.trim().toLowerCase() === currentEmail)
                .map(s => String(s.project_id))
        );
    }, [projectShares, currentEmail]);

    const visibleProjects = useMemo(() => {
        return (data?.projects || []).filter(p => {
            if (!p) return false;
            if (!p.user_id || !currentUserId || p.user_id === currentUserId) return true;
            return mySharedProjectIds.has(String(p.id));
        });
    }, [data?.projects, currentUserId, mySharedProjectIds]);

    const focusedProject = visibleProjects.find(p => String(p.id) === String(focusedProjectId)) || null;
    const sharingProject = visibleProjects.find(p => String(p.id) === String(sharingProjectId)) || null;

    const resetForm = () => {
        setEditingProjectId(null);
        setShowForm(false);
        setNewProjectTitle('');
        setNewProjectDesc('');
        setNewProjectDeadline('');
        setNewProjectPriority('none');
        setNewProjectCost('');
        setLinkedAccountId('');
        setIsCreatingAccount(false);
        setTempAccountName('');
    };

    // Éjection sécurisée si un projet partagé est retiré ou supprimé pendant l'édition / Focus / Partage
    useEffect(() => {
        if (focusedProjectId && !visibleProjects.some(p => String(p.id) === String(focusedProjectId))) {
            setFocusedProjectId(null);
            setSyncNotice("Ce projet a été supprimé ou vous n'y avez plus accès.");
        }
        if (sharingProjectId && !visibleProjects.some(p => String(p.id) === String(sharingProjectId))) {
            setSharingProjectId(null);
        }
        if (editingProjectId && !visibleProjects.some(p => String(p.id) === String(editingProjectId))) {
            resetForm();
            setSyncNotice("Le projet en cours d'édition n'est plus accessible.");
        }
    }, [visibleProjects, focusedProjectId, sharingProjectId, editingProjectId]);

    // DeepLink depuis NotificationCenter (pendingDeepLink + alife:deeplink)
    useEffect(() => {
        const applyDeepLink = (raw = null) => {
            try {
                const dl = raw || JSON.parse(localStorage.getItem('pendingDeepLink') || 'null');
                if (!dl || dl.type !== 'project') return;
                if (dl.timestamp && Date.now() - dl.timestamp > 15000) {
                    localStorage.removeItem('pendingDeepLink');
                    return;
                }
                if (dl.itemId) {
                    const target = visibleProjects.find(p => String(p.id) === String(dl.itemId));
                    if (!target) return;
                    setStatusFilter('all');
                    setFocusedProjectId(target.id);
                }
                localStorage.removeItem('pendingDeepLink');
            } catch {
                // ignore malformed deep link
            }
        };

        applyDeepLink();
        const onDeepLinkEvt = (e) => applyDeepLink(e?.detail || null);
        window.addEventListener('alife:deeplink', onDeepLinkEvt);
        return () => window.removeEventListener('alife:deeplink', onDeepLinkEvt);
    }, [visibleProjects]);

    // Flush des brouillons débouncés au démontage
    const flushProjectNotes = async (projectId) => {
        if (noteTimersRef.current[projectId]) {
            clearTimeout(noteTimersRef.current[projectId]);
            delete noteTimersRef.current[projectId];
        }
        if (!dirtyNotesRef.current.has(projectId)) return;
        const text = dirtyNotesRef.current.get(projectId);
        dirtyNotesRef.current.delete(projectId);

        const latest = latestDataRef.current;
        const nextProjects = (latest?.projects || []).map(p =>
            String(p.id) === String(projectId) ? { ...p, notes: text } : p
        );
        setNoteSyncState(prev => ({ ...prev, [projectId]: 'saved' }));
        updateData(
            { ...latest, projects: nextProjects },
            { table: 'projects', id: projectId, action: 'update', data: { internal_notes: text } }
        );
    };

    useEffect(() => {
        return () => {
            Object.keys(noteTimersRef.current).forEach(pid => {
                clearTimeout(noteTimersRef.current[pid]);
                delete noteTimersRef.current[pid];
            });
            const pendingEntries = [...dirtyNotesRef.current.entries()];
            dirtyNotesRef.current.clear();
            pendingEntries.forEach(([pid, text]) => {
                supabase.from('projects').update({ internal_notes: text }).eq('id', pid).then(({ error }) => {
                    if (error) console.error('Erreur flush note projet:', error);
                });
            });
        };
    }, []);

    // Calculs financiers sécurisés (respecte l'isolation bancaire entre propriétaire et invité)
    const getAccountBalance = (accId) => {
        const rawBalance = (data?.budget?.transactions || [])
            .filter(t => String(t.accountId || t.account_id) === String(accId))
            .reduce((acc, t) => (t.type === 'income' ? acc + parseFloat(t.amount || 0) : acc - parseFloat(t.amount || 0)), 0);
        const safetyBase = data?.budget?.planner?.safetyBases?.[accId] || 0;
        return rawBalance - safetyBase;
    };

    const currentTotalBalance = useMemo(() => {
        const rawTotal = (data?.budget?.transactions || [])
            .reduce((acc, t) => (t.type === 'income' ? acc + parseFloat(t.amount || 0) : acc - parseFloat(t.amount || 0)), 0);
        const totalSafetyBase = Object.values(data?.budget?.planner?.safetyBases || {}).reduce((sum, val) => sum + (parseFloat(val) || 0), 0);
        return rawTotal - totalSafetyBase;
    }, [data?.budget?.transactions, data?.budget?.planner?.safetyBases]);

    const isProjectOwner = (project) => !project?.user_id || !currentUserId || project.user_id === currentUserId;

    const getProjectFinancialStatus = (project) => {
        const cost = Number(project?.cost || 0);
        if (!cost || cost <= 0) return null;
        const owner = isProjectOwner(project);

        if (project.linkedAccountId) {
            const hasAccAccess = accounts.some(a => String(a.id) === String(project.linkedAccountId));
            if (!hasAccAccess) {
                return { ownerView: false, isFunded: null, missing: null, available: null, fundingPercentage: null, isLinked: true };
            }
            const linkedAccountBalance = getAccountBalance(project.linkedAccountId);
            const fundingPercentage = Math.min(100, (Math.max(0, linkedAccountBalance) / cost) * 100);
            return { ownerView: true, isFunded: linkedAccountBalance >= cost, missing: Math.max(0, cost - linkedAccountBalance), available: linkedAccountBalance, fundingPercentage, isLinked: true };
        }

        if (!owner) {
            // Pour un invité sur financement global : ne pas exposer/mélanger la trésorerie personnelle de l'invité
            return { ownerView: false, isFunded: null, missing: null, available: null, fundingPercentage: null, isLinked: false };
        }

        const availableForProjects = Math.max(0, currentTotalBalance);
        const fundingPercentage = Math.min(100, (availableForProjects / cost) * 100);
        return { ownerView: true, isFunded: availableForProjects >= cost, missing: Math.max(0, cost - availableForProjects), available: availableForProjects, fundingPercentage, isLinked: false };
    };

    const getProjectHealth = (project, financialStatus) => {
        let status = 'healthy';
        if (project.status === 'done') return 'healthy';
        if (project.deadline) {
            const meta = getDeadlineMeta(project.deadline, false);
            if (meta && meta.diffDays <= 0) return 'critical';
            if (meta && meta.diffDays <= 7) status = 'warning';
        }
        if (financialStatus?.ownerView && !financialStatus.isFunded) {
            if (status !== 'critical') status = 'warning';
        }
        return status;
    };

    // Partage : quitter le projet côté invité
    const handleLeaveProject = async (projectId) => {
        if (!window.confirm('Êtes-vous sûr de vouloir quitter ce projet partagé ?')) return;
        try {
            const myShare = projectShares.find(
                s => String(s.project_id) === String(projectId) && s.user_email?.trim().toLowerCase() === currentEmail
            );
            if (!myShare) return;
            let delErr = null;
            if (currentEmail) {
                const { data: removed, error } = await supabase
                    .from('project_shares')
                    .delete()
                    .eq('project_id', projectId)
                    .ilike('user_email', currentEmail)
                    .select('id');
                delErr = error;
                if (!error && (!removed || removed.length === 0)) {
                    const fb = await supabase.from('project_shares').delete().eq('id', myShare.id);
                    delErr = fb.error;
                }
            } else {
                const { error } = await supabase.from('project_shares').delete().eq('id', myShare.id);
                delErr = error;
            }
            if (delErr) throw delErr;

            const nextShares = projectShares.filter(
                s => !(String(s.project_id) === String(projectId) && s.user_email?.trim().toLowerCase() === currentEmail)
            );
            const nextProjects = (data?.projects || []).filter(p => String(p.id) !== String(projectId));
            if (String(focusedProjectId) === String(projectId)) setFocusedProjectId(null);
            if (String(editingProjectId) === String(projectId)) resetForm();

            updateData(
                { ...data, project_shares: nextShares, projects: nextProjects },
                { table: 'project_shares', action: 'broadcast' }
            );
        } catch (err) {
            console.error('Erreur lors de la sortie du projet:', err);
            alert('Impossible de quitter le projet : ' + (err.message || 'Erreur réseau'));
        }
    };

    // CRUD Projet & Objectifs
    const updateFullProject = (updatedProject) => {
        const nextProjects = (data?.projects || []).map(p => (p.id === updatedProject.id ? updatedProject : p));
        updateData(
            { ...data, projects: nextProjects },
            { table: 'projects', id: updatedProject.id, action: 'update', data: mapProjectForDB(updatedProject) }
        );
    };

    const saveNewAccount = (e) => {
        if (e) e.preventDefault();
        if (!tempAccountName.trim()) return;
        const newId = Date.now().toString();
        const newAccount = { id: newId, name: tempAccountName.trim(), user_id: currentUserId };
        const nextBudget = { ...data.budget, accounts: [...accounts, newAccount] };
        updateData(
            { ...data, budget: nextBudget },
            { table: 'accounts', action: 'insert', data: newAccount }
        );
        setLinkedAccountId(newId);
        setTempAccountName('');
        setIsCreatingAccount(false);
    };

    const handleProjectSubmit = (e) => {
        e.preventDefault();
        if (!newProjectTitle.trim()) return;
        setSyncNotice(null);

        const payloadData = {
            title: newProjectTitle.trim(),
            description: newProjectDesc.trim(),
            deadline: newProjectDeadline || null,
            priority: newProjectPriority,
            cost: parseAmount(newProjectCost) || 0,
            linkedAccountId: linkedAccountId || null,
        };

        if (editingProjectId) {
            const target = visibleProjects.find(p => p.id === editingProjectId);
            if (!target) {
                resetForm();
                return;
            }
            const updated = { ...target, ...payloadData };
            updateFullProject(updated);
            resetForm();
        } else {
            const newProject = {
                id: Date.now(),
                user_id: currentUserId,
                ...payloadData,
                progress: 0,
                objectives: [],
                status: 'todo',
                notes: '',
            };
            updateData(
                { ...data, projects: [...(data?.projects || []), newProject] },
                { table: 'projects', action: 'insert', data: mapProjectForDB(newProject) }
            );
            setExpandedProjects(prev => ({ ...prev, [newProject.id]: true }));
            resetForm();
        }
    };

    const startEditProject = (project) => {
        setEditingProjectId(project.id);
        setNewProjectTitle(project.title || '');
        setNewProjectDesc(project.description || '');
        setNewProjectDeadline(project.deadline || '');
        setNewProjectPriority(project.priority || 'none');
        setNewProjectCost(project.cost || '');
        setLinkedAccountId(project.linkedAccountId ? String(project.linkedAccountId) : '');
        setShowForm(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const duplicateProject = (project) => {
        const clonedObjectives = (project.objectives || []).map((obj, idx) => ({
            ...obj,
            id: Date.now() + idx + 1,
            completed: false,
            subObjectives: (obj.subObjectives || []).map((sub, sIdx) => ({
                ...sub,
                id: Date.now() + idx * 100 + sIdx + 10,
                completed: false,
            })),
        }));
        const copyProj = {
            id: Date.now(),
            user_id: currentUserId,
            title: `${project.title} (copie)`,
            description: project.description || '',
            deadline: project.deadline || null,
            priority: project.priority || 'none',
            cost: project.cost || 0,
            linkedAccountId: isProjectOwner(project) ? (project.linkedAccountId || null) : null,
            progress: 0,
            objectives: clonedObjectives,
            status: 'todo',
            notes: project.notes || '',
        };
        updateData(
            { ...data, projects: [...(data?.projects || []), copyProj] },
            { table: 'projects', action: 'insert', data: mapProjectForDB(copyProj) }
        );
    };

    const confirmDeleteProject = async (projectId) => {
        if (noteTimersRef.current[projectId]) {
            clearTimeout(noteTimersRef.current[projectId]);
            delete noteTimersRef.current[projectId];
        }
        dirtyNotesRef.current.delete(projectId);

        try {
            await supabase.from('project_shares').delete().eq('project_id', projectId);
        } catch (e) {
            console.error('Nettoyage partages projet:', e);
        }

        const nextProjects = (data?.projects || []).filter(p => p.id !== projectId);
        const nextShares = projectShares.filter(s => String(s.project_id) !== String(projectId));

        if (String(focusedProjectId) === String(projectId)) setFocusedProjectId(null);
        if (String(sharingProjectId) === String(projectId)) setSharingProjectId(null);
        if (String(editingProjectId) === String(projectId)) resetForm();
        setDeletingProjectId(null);

        updateData(
            { ...data, projects: nextProjects, project_shares: nextShares },
            { table: 'projects', id: projectId, action: 'delete' }
        );
    };

    const addObjective = (projectId) => {
        const text = (newObjectiveText[projectId] || '').trim();
        if (!text) return;
        const proj = visibleProjects.find(p => p.id === projectId);
        if (!proj) return;

        const newObjectives = [...(proj.objectives || []), { id: Date.now(), title: text, completed: false, subObjectives: [] }];
        updateFullProject({ ...proj, objectives: newObjectives, progress: calculateProgress(newObjectives) });
        setNewObjectiveText(prev => ({ ...prev, [projectId]: '' }));
    };

    const toggleObjective = (projectId, objId) => {
        const proj = visibleProjects.find(p => p.id === projectId);
        if (!proj) return;
        const newObjectives = (proj.objectives || []).map(o => {
            if (o.id !== objId) return o;
            const nextDone = !o.completed;
            const nextSubs = (o.subObjectives || []).map(s => ({ ...s, completed: nextDone }));
            return { ...o, completed: nextDone, subObjectives: nextSubs };
        });
        updateFullProject({ ...proj, objectives: newObjectives, progress: calculateProgress(newObjectives) });
    };

    const deleteObjective = (projectId, objId) => {
        const proj = visibleProjects.find(p => p.id === projectId);
        if (!proj) return;
        const newObjectives = (proj.objectives || []).filter(o => o.id !== objId);
        updateFullProject({ ...proj, objectives: newObjectives, progress: calculateProgress(newObjectives) });
    };

    const addSubObjective = (projectId, objId) => {
        const key = `${projectId}-${objId}`;
        const text = (newSubObjectiveText[key] || '').trim();
        if (!text) return;
        const proj = visibleProjects.find(p => p.id === projectId);
        if (!proj) return;

        const newObjectives = (proj.objectives || []).map(o =>
            o.id === objId
                ? { ...o, subObjectives: [...(o.subObjectives || []), { id: Date.now(), title: text, completed: false }] }
                : o
        );
        updateFullProject({ ...proj, objectives: newObjectives, progress: calculateProgress(newObjectives) });
        setNewSubObjectiveText(prev => ({ ...prev, [key]: '' }));
    };

    const toggleSubObjective = (projectId, objId, subId) => {
        const proj = visibleProjects.find(p => p.id === projectId);
        if (!proj) return;
        const newObjectives = (proj.objectives || []).map(o => {
            if (o.id !== objId) return o;
            const newSubs = (o.subObjectives || []).map(s => (s.id === subId ? { ...s, completed: !s.completed } : s));
            return { ...o, subObjectives: newSubs };
        });
        updateFullProject({ ...proj, objectives: newObjectives, progress: calculateProgress(newObjectives) });
    };

    const deleteSubObjective = (projectId, objId, subId) => {
        const proj = visibleProjects.find(p => p.id === projectId);
        if (!proj) return;
        const newObjectives = (proj.objectives || []).map(o =>
            o.id === objId
                ? { ...o, subObjectives: (o.subObjectives || []).filter(s => s.id !== subId) }
                : o
        );
        updateFullProject({ ...proj, objectives: newObjectives, progress: calculateProgress(newObjectives) });
    };

    const completeNextStepInline = (project, step, e) => {
        e.stopPropagation();
        if (!step) return;
        if (step.type === 'sub') {
            toggleSubObjective(project.id, step.objId, step.item.id);
        } else {
            toggleObjective(project.id, step.item.id);
        }
    };

    const updateProjectStatus = (projectId, newStatus) => {
        const nextProjects = (data?.projects || []).map(p => (p.id === projectId ? { ...p, status: newStatus } : p));
        updateData(
            { ...data, projects: nextProjects },
            { table: 'projects', id: projectId, action: 'update', data: { status: newStatus } }
        );
    };

    const handleNoteDraftChange = (projectId, newNotes) => {
        setNotesDrafts(prev => ({ ...prev, [projectId]: newNotes }));
        dirtyNotesRef.current.set(projectId, newNotes);
        setNoteSyncState(prev => ({ ...prev, [projectId]: 'saving' }));

        if (noteTimersRef.current[projectId]) clearTimeout(noteTimersRef.current[projectId]);
        noteTimersRef.current[projectId] = setTimeout(() => {
            flushProjectNotes(projectId);
        }, 700);
    };

    // Métriques globales & filtrage/tri (sans muter data.projects !)
    const portfolioStats = useMemo(() => {
        const active = visibleProjects.filter(p => p.status !== 'done' && p.status !== 'on_hold');
        const avgProgress = visibleProjects.length > 0
            ? Math.round(visibleProjects.reduce((s, p) => s + Number(p.progress || 0), 0) / visibleProjects.length)
            : 0;
        const criticalCount = visibleProjects.filter(p => {
            const fs = getProjectFinancialStatus(p);
            return getProjectHealth(p, fs) === 'critical';
        }).length;
        const totalCost = visibleProjects
            .filter(p => isProjectOwner(p))
            .reduce((s, p) => s + Number(p.cost || 0), 0);

        return {
            total: visibleProjects.length,
            activeCount: active.length,
            avgProgress,
            criticalCount,
            totalCost,
        };
    }, [visibleProjects, accounts, currentTotalBalance]);

    const filteredSortedProjects = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return [...visibleProjects]
            .filter(p => {
                if (statusFilter === 'shared') {
                    const hasOutShares = projectShares.some(s => String(s.project_id) === String(p.id));
                    if (isProjectOwner(p) && !hasOutShares) return false;
                } else if (statusFilter !== 'all' && (p.status || 'todo') !== statusFilter) {
                    return false;
                }
                if (q) {
                    const objTxt = (p.objectives || []).map(o => o.title).join(' ');
                    if (!`${p.title || ''} ${p.description || ''} ${objTxt}`.toLowerCase().includes(q)) return false;
                }
                return true;
            })
            .sort((a, b) => {
                if (sortBy === 'alpha') return (a.title || '').localeCompare(b.title || '', 'fr');
                if (sortBy === 'progress') return Number(b.progress || 0) - Number(a.progress || 0);
                if (sortBy === 'deadline') {
                    if (a.deadline && b.deadline) return new Date(a.deadline) - new Date(b.deadline);
                    if (a.deadline) return -1;
                    if (b.deadline) return 1;
                }
                const diffP = (PRIORITY_MAP[b.priority || 'none']?.rank || 0) - (PRIORITY_MAP[a.priority || 'none']?.rank || 0);
                if (diffP !== 0) return diffP;
                if (a.deadline && b.deadline) return new Date(a.deadline) - new Date(b.deadline);
                if (a.deadline) return -1;
                if (b.deadline) return 1;
                return 0;
            });
    }, [visibleProjects, statusFilter, searchQuery, sortBy, projectShares]);

    const inputClass = 'w-full px-3.5 py-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-zinc-900 dark:text-white placeholder-zinc-400 outline-none focus:border-zinc-500 text-sm';
    const labelClass = 'block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 mb-1.5';

    return (
        <div className="space-y-6 fade-in w-full max-w-[1920px] mx-auto p-6 md:p-8 pb-24">
            {sharingProject && (
                <ShareProjectModal
                    project={sharingProject}
                    shares={projectShares.filter(s => String(s.project_id) === String(sharingProject.id))}
                    onClose={() => setSharingProjectId(null)}
                    updateData={updateData}
                    data={data}
                />
            )}

            {focusedProject && (
                <FocusProjectModal
                    project={focusedProject}
                    onClose={() => setFocusedProjectId(null)}
                    updateProject={updateFullProject}
                    accounts={accounts}
                    availableForProjects={currentTotalBalance}
                    getAccountBalance={getAccountBalance}
                    currentUserId={currentUserId}
                />
            )}

            {syncNotice && (
                <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-mono">
                    <span className="flex items-center gap-2"><AlertCircle size={14} /> {syncNotice}</span>
                    <button onClick={() => setSyncNotice(null)} className="hover:opacity-70"><X size={14} /></button>
                </div>
            )}

            {/* EN-TÊTE + KPIs BRUTS */}
            <div className="flex flex-wrap justify-between items-center gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
                <div>
                    <h2 className="text-2xl font-black tracking-tight text-zinc-900 dark:text-white flex items-center gap-2.5">
                        <FolderKanban size={22} /> Projets
                    </h2>
                    <p className="text-xs font-mono text-zinc-500 mt-1">
                        Pilotage des objectifs, suivi budgétaire et collaboration temps réel
                    </p>
                </div>
                {!showForm && (
                    <button
                        onClick={() => setShowForm(true)}
                        className="px-4 py-2.5 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-lg text-xs font-mono font-bold flex items-center gap-2 hover:opacity-90"
                    >
                        <Plus size={15} /> Nouveau Projet
                    </button>
                )}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white dark:bg-[#111113] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Projets Actifs</span>
                    <p className="text-2xl font-black font-mono text-zinc-900 dark:text-white mt-1">
                        {portfolioStats.activeCount} <span className="text-sm font-normal text-zinc-400">/ {portfolioStats.total}</span>
                    </p>
                </div>
                <div className="bg-white dark:bg-[#111113] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Progression Moyenne</span>
                    <p className="text-2xl font-black font-mono text-zinc-900 dark:text-white mt-1">{portfolioStats.avgProgress}%</p>
                </div>
                <div className={`p-4 rounded-xl border ${portfolioStats.criticalCount > 0 ? 'bg-rose-500/5 border-rose-500/30' : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800'}`}>
                    <span className={`text-[10px] font-mono uppercase tracking-wider ${portfolioStats.criticalCount > 0 ? 'text-rose-500' : 'text-zinc-500'}`}>Critiques / Retard</span>
                    <p className={`text-2xl font-black font-mono mt-1 ${portfolioStats.criticalCount > 0 ? 'text-rose-500' : 'text-zinc-900 dark:text-white'}`}>{portfolioStats.criticalCount}</p>
                </div>
                <div className="bg-white dark:bg-[#111113] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Budget Total Engagé</span>
                    <p className="text-2xl font-black font-mono text-zinc-900 dark:text-white mt-1">{formatCurrency(portfolioStats.totalCost)}</p>
                </div>
            </div>

            {/* FORMULAIRE CRÉATION / ÉDITION */}
            {showForm && (
                <div className="bg-white dark:bg-[#111113] p-6 rounded-xl border border-zinc-300 dark:border-zinc-700 space-y-5">
                    <div className="flex justify-between items-center pb-4 border-b border-zinc-200 dark:border-zinc-800">
                        <h3 className="text-sm font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white flex items-center gap-2">
                            {editingProjectId ? <Edit size={16} /> : <Plus size={16} />}
                            {editingProjectId ? 'Modifier le projet' : 'Nouveau projet'}
                        </h3>
                        <button onClick={resetForm} className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-500 hover:text-rose-500 flex items-center gap-1">
                            <X size={14} /> Annuler
                        </button>
                    </div>

                    <form onSubmit={handleProjectSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="md:col-span-2">
                            <label className={labelClass}>Nom du projet</label>
                            <input type="text" required value={newProjectTitle} onChange={e => setNewProjectTitle(e.target.value)} className={`${inputClass} font-bold text-base`} placeholder="Ex : Refonte Plateforme..." autoFocus />
                        </div>
                        <div className="md:col-span-2">
                            <label className={labelClass}>Description</label>
                            <input type="text" value={newProjectDesc} onChange={e => setNewProjectDesc(e.target.value)} className={inputClass} placeholder="Objectif principal du projet..." />
                        </div>

                        <div>
                            <label className={labelClass}>Priorité</label>
                            <div className="grid grid-cols-4 gap-1.5 font-mono text-[11px]">
                                {PRIORITY_OPTIONS.map(p => (
                                    <button
                                        key={p.id}
                                        type="button"
                                        onClick={() => setNewProjectPriority(p.id)}
                                        className={`py-2 rounded-lg border font-bold transition-colors ${newProjectPriority === p.id ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                                    >
                                        {p.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div>
                            <label className={labelClass}>Échéance</label>
                            <input type="date" value={newProjectDeadline} onChange={e => setNewProjectDeadline(e.target.value)} className={inputClass} />
                        </div>

                        <div className="md:col-span-2 bg-zinc-50 dark:bg-[#09090b] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className={labelClass}>Coût estimé (€)</label>
                                <input type="text" value={newProjectCost} onChange={e => setNewProjectCost(e.target.value)} className={inputClass} placeholder="0" />
                            </div>
                            <div>
                                <label className={labelClass}>Compte dédié (Optionnel)</label>
                                <div className="flex gap-2">
                                    {isCreatingAccount ? (
                                        <div className="flex-1 flex gap-2">
                                            <input type="text" value={tempAccountName} onChange={e => setTempAccountName(e.target.value)} className={`${inputClass} flex-1`} placeholder="Nom du compte..." autoFocus />
                                            <button type="button" onClick={saveNewAccount} className="px-3 bg-emerald-500 text-white rounded-lg text-xs font-mono font-bold"><Check size={15} /></button>
                                            <button type="button" onClick={() => setIsCreatingAccount(false)} className="px-3 bg-zinc-200 dark:bg-zinc-800 text-zinc-500 rounded-lg"><X size={15} /></button>
                                        </div>
                                    ) : (
                                        <>
                                            <select value={linkedAccountId || ''} onChange={e => setLinkedAccountId(e.target.value)} className={`${inputClass} flex-1`}>
                                                <option value="">(Financement Global)</option>
                                                {accounts.map(acc => <option key={acc.id} value={String(acc.id)}>{acc.name}</option>)}
                                            </select>
                                            <button type="button" onClick={() => setIsCreatingAccount(true)} className="px-3 bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-lg hover:opacity-80" title="Créer un compte">
                                                <Plus size={16} />
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="md:col-span-2 flex justify-end gap-2">
                            <button type="submit" className="px-6 py-2.5 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-mono font-bold text-xs uppercase rounded-lg hover:opacity-90">
                                {editingProjectId ? 'Enregistrer' : 'Créer le projet'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* BARRE FILTRES, RECHERCHE & TRI */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-1 rounded-lg text-[11px] font-mono">
                    {[
                        { id: 'all', label: 'Tous' },
                        { id: 'todo', label: 'À faire' },
                        { id: 'in_progress', label: 'En cours' },
                        { id: 'on_hold', label: 'En pause' },
                        { id: 'done', label: 'Terminés' },
                        { id: 'shared', label: 'Partagés' },
                    ].map(f => (
                        <button
                            key={f.id}
                            onClick={() => setStatusFilter(f.id)}
                            className={`px-2.5 py-1 rounded-md font-bold transition-colors ${statusFilter === f.id ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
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
                            { id: 'progress', label: 'Avancement' },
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
                            placeholder="Rechercher..."
                            className="w-44 pl-8 pr-7 py-1.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                        />
                        {searchQuery && (
                            <button onClick={() => setSearchQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400"><X size={12} /></button>
                        )}
                    </div>
                </div>
            </div>

            {/* LISTE DES PROJETS */}
            <div className="space-y-5">
                {filteredSortedProjects.length === 0 && !showForm && (
                    <div className="text-center py-20 bg-white dark:bg-[#111113] rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800">
                        <FolderKanban className="mx-auto h-12 w-12 text-zinc-300 dark:text-zinc-700 mb-3" />
                        <p className="text-xs font-mono uppercase tracking-wider text-zinc-400">Aucun projet correspondant</p>
                    </div>
                )}

                {filteredSortedProjects.map(project => {
                    const isOwner = isProjectOwner(project);
                    const financialStatus = getProjectFinancialStatus(project);
                    const safeProgress = Math.min(100, Math.max(0, Number(project.progress || 0)));
                    const globalScore = project.cost > 0 && financialStatus?.ownerView && financialStatus.fundingPercentage !== null
                        ? (safeProgress + financialStatus.fundingPercentage) / 2
                        : safeProgress;

                    const health = getProjectHealth(project, financialStatus);
                    const deadlineMeta = getDeadlineMeta(project.deadline, project.status === 'done');
                    const prioInfo = PRIORITY_MAP[project.priority || 'none'] || PRIORITY_MAP.none;
                    const sharesForThisProject = projectShares.filter(s => String(s.project_id) === String(project.id));
                    const nextAction = getNextAction(project);
                    const linkedNotes = (data?.notes || []).filter(n =>
                        String(n.linkedProjectId) === String(project.id) && (!n.user_id || !currentUserId || n.user_id === currentUserId)
                    );
                    const displayNotes = notesDrafts[project.id] !== undefined ? notesDrafts[project.id] : (project.notes || '');

                    let totalSubCount = 0;
                    let doneSubCount = 0;
                    (project.objectives || []).forEach(o => {
                        if (o.subObjectives && o.subObjectives.length > 0) {
                            totalSubCount += o.subObjectives.length;
                            doneSubCount += o.subObjectives.filter(s => s.completed).length;
                        } else {
                            totalSubCount += 1;
                            if (o.completed) doneSubCount += 1;
                        }
                    });

                    return (
                        <div key={project.id} className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden hover:border-zinc-400 dark:hover:border-zinc-700 transition-colors">
                            {/* EN-TÊTE CARTE */}
                            <div className="p-5 md:p-6 cursor-pointer" onClick={() => setExpandedProjects(prev => ({ ...prev, [project.id]: !prev[project.id] }))}>
                                <div className="flex flex-col sm:flex-row justify-between items-start gap-4 mb-5">
                                    <div className="flex items-start gap-5 w-full min-w-0">
                                        {/* Score Circulaire */}
                                        <div className="relative inline-flex items-center justify-center w-16 h-16 shrink-0">
                                            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 80 80">
                                                <circle cx="40" cy="40" r="34" stroke="currentColor" strokeWidth="6" fill="none" className="text-zinc-200 dark:text-zinc-800" />
                                                <circle cx="40" cy="40" r="34" stroke="currentColor" strokeWidth="6" fill="none" strokeDasharray={34 * 2 * Math.PI} strokeDashoffset={34 * 2 * Math.PI * (1 - globalScore / 100)} className={`transition-all duration-700 ${globalScore >= 100 ? 'text-emerald-500' : 'text-zinc-900 dark:text-white'}`} strokeLinecap="round" />
                                            </svg>
                                            <span className="absolute text-sm font-mono font-bold text-zinc-900 dark:text-white">{Math.round(globalScore)}%</span>
                                        </div>

                                        <div className="flex-1 min-w-0">
                                            <div className="flex flex-wrap items-center gap-2 mb-1.5">
                                                <h3 className="text-lg md:text-xl font-black text-zinc-900 dark:text-white leading-tight truncate">{project.title}</h3>
                                                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${health === 'critical' ? 'bg-rose-500' : health === 'warning' ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                                            </div>

                                            <div className="flex flex-wrap items-center gap-1.5 mb-2 font-mono text-[9px]">
                                                <span className={`px-2 py-0.5 rounded border font-bold uppercase ${STATUS_COLORS[project.status || 'todo']}`}>
                                                    {STATUS_LABELS[project.status || 'todo']}
                                                </span>
                                                {project.priority && project.priority !== 'none' && (
                                                    <span className={`px-2 py-0.5 rounded border font-bold uppercase ${prioInfo.badge}`}>
                                                        Priorité {prioInfo.label}
                                                    </span>
                                                )}
                                                {deadlineMeta && (
                                                    <span className={`flex items-center gap-1 px-2 py-0.5 rounded border font-bold uppercase ${deadlineMeta.badge}`}>
                                                        <Calendar size={10} /> {deadlineMeta.label}
                                                    </span>
                                                )}
                                                {!isOwner ? (
                                                    <span className="flex items-center gap-1 px-2 py-0.5 rounded border border-amber-500/30 bg-amber-500/10 text-amber-500 font-bold uppercase">
                                                        <Users size={10} /> Invité
                                                    </span>
                                                ) : sharesForThisProject.length > 0 && (
                                                    <span className="flex items-center gap-1 px-2 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 text-zinc-500 font-bold uppercase">
                                                        <Users size={10} /> Partagé ({sharesForThisProject.length})
                                                    </span>
                                                )}
                                            </div>

                                            {project.description && (
                                                <p className="text-zinc-500 dark:text-zinc-400 text-xs line-clamp-2">{project.description}</p>
                                            )}

                                            {nextAction && (
                                                <div className="mt-2.5 inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs max-w-full">
                                                    <button
                                                        type="button"
                                                        onClick={(e) => completeNextStepInline(project, nextAction, e)}
                                                        className="w-4 h-4 rounded border border-zinc-400 dark:border-zinc-600 hover:border-emerald-500 flex items-center justify-center shrink-0"
                                                        title="Valider cette prochaine étape"
                                                    />
                                                    <span className="text-[10px] font-mono uppercase text-zinc-400 shrink-0">Suivant :</span>
                                                    <span className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">{nextAction.item.title}</span>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Actions Capsule */}
                                    <div className="flex items-center gap-1 bg-zinc-50 dark:bg-[#09090b] p-1 rounded-lg border border-zinc-200 dark:border-zinc-800 ml-auto sm:ml-0 shrink-0">
                                        {!isOwner ? (
                                            <button
                                                onClick={(e) => { e.stopPropagation(); handleLeaveProject(project.id); }}
                                                className="text-zinc-400 hover:text-rose-500 p-1.5 rounded transition-colors"
                                                title="Quitter le projet partagé"
                                            >
                                                <LogOut size={16} />
                                            </button>
                                        ) : (
                                            <button
                                                onClick={(e) => { e.stopPropagation(); setSharingProjectId(project.id); }}
                                                className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white p-1.5 rounded transition-colors relative"
                                                title="Partager"
                                            >
                                                <Share2 size={16} />
                                                {sharesForThisProject.length > 0 && (
                                                    <span className="absolute top-1 right-1 w-1.5 h-1.5 bg-amber-500 rounded-full" />
                                                )}
                                            </button>
                                        )}

                                        <button
                                            onClick={(e) => { e.stopPropagation(); setFocusedProjectId(project.id); }}
                                            className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white p-1.5 rounded transition-colors"
                                            title="Mode Focus"
                                        >
                                            <Maximize2 size={16} />
                                        </button>

                                        {isOwner && (
                                            <>
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); duplicateProject(project); }}
                                                    className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white p-1.5 rounded transition-colors"
                                                    title="Dupliquer"
                                                >
                                                    <Copy size={15} />
                                                </button>
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); startEditProject(project); }}
                                                    className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white p-1.5 rounded transition-colors"
                                                    title="Modifier"
                                                >
                                                    <Edit size={15} />
                                                </button>
                                                {deletingProjectId === project.id ? (
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); confirmDeleteProject(project.id); }}
                                                        className="px-2.5 py-1 bg-rose-600 text-white text-[10px] font-mono font-bold rounded hover:bg-rose-700"
                                                    >
                                                        Confirmer
                                                    </button>
                                                ) : (
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); setDeletingProjectId(project.id); }}
                                                        className="text-zinc-400 hover:text-rose-500 p-1.5 rounded transition-colors"
                                                        title="Supprimer"
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                )}
                                            </>
                                        )}

                                        <div className="w-px h-5 bg-zinc-200 dark:bg-zinc-800 mx-0.5" />
                                        <div className={`p-1 text-zinc-400 transition-transform duration-200 ${expandedProjects[project.id] ? 'rotate-90 text-zinc-900 dark:text-white' : ''}`}>
                                            <ChevronRight size={17} />
                                        </div>
                                    </div>
                                </div>

                                {/* Barres progression & budget */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-zinc-100 dark:border-zinc-800/80">
                                    <div className="space-y-1.5">
                                        <div className="flex justify-between text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                                            <span className="flex items-center gap-1.5"><Briefcase size={12} /> Objectifs & Étapes ({doneSubCount}/{totalSubCount})</span>
                                            <span className="font-bold text-zinc-900 dark:text-white">{safeProgress}%</span>
                                        </div>
                                        <div className="h-1.5 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                                            <div className="h-full transition-all duration-500 bg-zinc-900 dark:bg-white rounded-full" style={{ width: `${safeProgress}%` }} />
                                        </div>
                                    </div>

                                    {project.cost > 0 && financialStatus && (
                                        <div className="space-y-1.5">
                                            <div className="flex justify-between text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                                                <span className="flex items-center gap-1.5"><Euro size={12} /> {financialStatus.isLinked ? 'Budget (Compte lié)' : 'Budget (Global)'}</span>
                                                {financialStatus.ownerView ? (
                                                    <span className={financialStatus.fundingPercentage >= 100 ? 'text-emerald-500 font-bold' : 'text-amber-500 font-bold'}>
                                                        {Math.round(financialStatus.fundingPercentage)}% · {formatCurrency(financialStatus.available)} / {formatCurrency(project.cost)}
                                                    </span>
                                                ) : (
                                                    <span className="font-bold text-zinc-900 dark:text-white">
                                                        Coût estimé : {formatCurrency(project.cost)}
                                                    </span>
                                                )}
                                            </div>
                                            {financialStatus.ownerView && (
                                                <div className="h-1.5 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                                                    <div className={`h-full transition-all duration-500 rounded-full ${financialStatus.fundingPercentage >= 100 ? 'bg-emerald-500' : 'bg-amber-500'}`} style={{ width: `${financialStatus.fundingPercentage}%` }} />
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* CONTENU DÉPLIÉ */}
                            {expandedProjects[project.id] && (
                                <div className="p-5 md:p-6 bg-zinc-50 dark:bg-[#09090b] border-t border-zinc-200 dark:border-zinc-800 space-y-6">
                                    {/* Statut Switcher */}
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex flex-wrap gap-1.5">
                                            {Object.entries(STATUS_LABELS).map(([key, label]) => (
                                                <button
                                                    key={key}
                                                    onClick={() => updateProjectStatus(project.id, key)}
                                                    className={`px-3 py-1.5 text-[11px] font-mono font-bold uppercase tracking-wider rounded-lg border transition-colors ${(project.status || 'todo') === key ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white' : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                                >
                                                    {label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                        {/* OBJECTIFS & SOUS-TÂCHES */}
                                        <div className="bg-white dark:bg-[#111113] p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-5">
                                            <h4 className="text-xs font-mono font-bold text-zinc-900 dark:text-white flex items-center gap-2 uppercase tracking-wider border-b border-zinc-200 dark:border-zinc-800 pb-3">
                                                <List size={14} /> Objectifs & Étapes
                                            </h4>

                                            <div className="space-y-4">
                                                {(project.objectives || []).map(obj => {
                                                    const hasSubs = obj.subObjectives && obj.subObjectives.length > 0;
                                                    const objProgress = hasSubs
                                                        ? Math.round((obj.subObjectives.filter(s => s.completed).length / obj.subObjectives.length) * 100)
                                                        : (obj.completed ? 100 : 0);

                                                    return (
                                                        <div key={obj.id} className="group/obj space-y-2">
                                                            <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800">
                                                                <div
                                                                    onClick={() => { if (!hasSubs) toggleObjective(project.id, obj.id); }}
                                                                    className={`flex items-center gap-2.5 flex-1 min-w-0 ${!hasSubs ? 'cursor-pointer' : ''}`}
                                                                >
                                                                    {!hasSubs ? (
                                                                        obj.completed ? <CheckSquare size={15} className="text-emerald-500 shrink-0" /> : <Square size={15} className="text-zinc-400 shrink-0" />
                                                                    ) : (
                                                                        <span className={`w-1.5 h-4 rounded-full shrink-0 ${objProgress === 100 ? 'bg-emerald-500' : 'bg-zinc-900 dark:bg-white'}`} />
                                                                    )}
                                                                    <span className={`text-xs font-bold truncate ${objProgress === 100 ? 'line-through text-zinc-400' : 'text-zinc-900 dark:text-white'}`}>
                                                                        {obj.title}
                                                                    </span>
                                                                </div>
                                                                <div className="flex items-center gap-2 shrink-0">
                                                                    <span className="text-[10px] font-mono text-zinc-400">{objProgress}%</span>
                                                                    <button onClick={() => deleteObjective(project.id, obj.id)} className="text-zinc-400 hover:text-rose-500 opacity-60 sm:opacity-0 group-hover/obj:opacity-100 transition-opacity p-0.5">
                                                                        <X size={13} />
                                                                    </button>
                                                                </div>
                                                            </div>

                                                            <div className="pl-4 ml-1.5 border-l border-zinc-200 dark:border-zinc-800 space-y-1">
                                                                {(obj.subObjectives || []).map(sub => (
                                                                    <div
                                                                        key={sub.id}
                                                                        onClick={() => toggleSubObjective(project.id, obj.id, sub.id)}
                                                                        className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg cursor-pointer group/sub hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
                                                                    >
                                                                        {sub.completed ? <CheckSquare size={15} className="text-emerald-500 shrink-0" /> : <Square size={15} className="text-zinc-400 shrink-0" />}
                                                                        <span className={`text-xs flex-1 min-w-0 break-words ${sub.completed ? 'line-through text-zinc-400' : 'text-zinc-700 dark:text-zinc-200'}`}>
                                                                            {sub.title}
                                                                        </span>
                                                                        <button
                                                                            onClick={(e) => { e.stopPropagation(); deleteSubObjective(project.id, obj.id, sub.id); }}
                                                                            className="text-zinc-400 hover:text-rose-500 opacity-60 sm:opacity-0 group-hover/sub:opacity-100 p-0.5 shrink-0"
                                                                        >
                                                                            <X size={12} />
                                                                        </button>
                                                                    </div>
                                                                ))}
                                                                <div className="flex gap-1.5 pt-1">
                                                                    <input
                                                                        type="text"
                                                                        className="flex-1 text-xs bg-transparent border-b border-zinc-200 dark:border-zinc-800 focus:border-zinc-500 outline-none py-1.5 text-zinc-900 dark:text-white placeholder:text-zinc-400"
                                                                        placeholder="Ajouter une étape..."
                                                                        value={newSubObjectiveText[`${project.id}-${obj.id}`] || ''}
                                                                        onChange={(e) => setNewSubObjectiveText(prev => ({ ...prev, [`${project.id}-${obj.id}`]: e.target.value }))}
                                                                        onKeyDown={(e) => e.key === 'Enter' && addSubObjective(project.id, obj.id)}
                                                                    />
                                                                    <button
                                                                        onClick={() => addSubObjective(project.id, obj.id)}
                                                                        className="p-1.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                                                                    >
                                                                        <Plus size={14} />
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>

                                            <div className="flex gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                                                <input
                                                    type="text"
                                                    className="flex-1 px-3 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                                                    placeholder="Nouvel objectif principal..."
                                                    value={newObjectiveText[project.id] || ''}
                                                    onChange={(e) => setNewObjectiveText(prev => ({ ...prev, [project.id]: e.target.value }))}
                                                    onKeyDown={(e) => e.key === 'Enter' && addObjective(project.id)}
                                                />
                                                <button onClick={() => addObjective(project.id)} className="px-3.5 py-2 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold rounded-lg hover:opacity-90">
                                                    Ajouter
                                                </button>
                                            </div>
                                        </div>

                                        {/* NOTES & BROUILLON DÉBOUNCÉ */}
                                        <div className="space-y-5">
                                            <div className="bg-white dark:bg-[#111113] p-5 rounded-xl border border-zinc-200 dark:border-zinc-800">
                                                <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3 mb-4">
                                                    <h4 className="text-xs font-mono font-bold text-zinc-900 dark:text-white flex items-center gap-2 uppercase tracking-wider">
                                                        <StickyNote size={14} /> Notes & Brouillon partagé
                                                    </h4>
                                                    {noteSyncState[project.id] && (
                                                        <span className={`text-[10px] font-mono uppercase ${noteSyncState[project.id] === 'saving' ? 'text-zinc-400' : 'text-emerald-500'}`}>
                                                            {noteSyncState[project.id] === 'saving' ? 'Sync...' : 'Sync OK'}
                                                        </span>
                                                    )}
                                                </div>
                                                <textarea
                                                    value={displayNotes}
                                                    onChange={(e) => handleNoteDraftChange(project.id, e.target.value)}
                                                    onBlur={() => flushProjectNotes(project.id)}
                                                    rows={6}
                                                    className="w-full p-3.5 text-xs bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg focus:border-zinc-500 outline-none resize-y text-zinc-900 dark:text-zinc-200 custom-scrollbar"
                                                    placeholder="Notes internes, spécifications, liens utiles..."
                                                />
                                            </div>

                                            <div className="bg-white dark:bg-[#111113] p-5 rounded-xl border border-zinc-200 dark:border-zinc-800">
                                                <h4 className="text-xs font-mono font-bold text-zinc-900 dark:text-white mb-3.5 flex items-center gap-2 uppercase tracking-wider border-b border-zinc-200 dark:border-zinc-800 pb-3">
                                                    <LinkIcon size={14} /> Notes du Bloc-notes ({linkedNotes.length})
                                                </h4>
                                                {linkedNotes.length > 0 ? (
                                                    <div className="space-y-2 max-h-48 overflow-y-auto custom-scrollbar">
                                                        {linkedNotes.map(note => (
                                                            <div key={note.id} className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b]">
                                                                <h5 className="font-bold text-xs text-zinc-900 dark:text-white">{note.title}</h5>
                                                                <p className="text-[11px] text-zinc-500 line-clamp-2 mt-0.5">{note.content}</p>
                                                            </div>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <p className="text-xs font-mono text-zinc-400 text-center py-3">Aucune note liée.</p>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
