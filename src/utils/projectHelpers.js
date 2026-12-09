export const PROJECT_STATUSES = ['À faire', 'En cours', 'En pause', 'Terminé'];
export const PROJECT_PRIORITIES = ['Haute', 'Moyenne', 'Basse'];
export const STEP_PRIORITIES = [
    { id: 'high', label: 'Haute' },
    { id: 'medium', label: 'Normale' },
    { id: 'low', label: 'Basse' }
];

export const PROJECT_TEMPLATES = [
    {
        id: 'saas',
        label: 'Lancement SaaS',
        description: 'Cadrage MVP, développement, tests et mise en production.',
        objectives: [
            {
                title: '1. Cadrage & Architecture',
                priority: 'high',
                subObjectives: [
                    { title: 'Valider le périmètre MVP', priority: 'high' },
                    { title: 'Structurer la base de données', priority: 'high' },
                    { title: 'Maquetter les écrans clés', priority: 'medium' }
                ]
            },
            {
                title: '2. Développement Core',
                priority: 'high',
                subObjectives: [
                    { title: 'Authentification & permissions', priority: 'high' },
                    { title: 'Fonctionnalité principale', priority: 'high' },
                    { title: 'Paiement / facturation', priority: 'medium' }
                ]
            },
            {
                title: '3. Mise en ligne & Acquisition',
                priority: 'medium',
                subObjectives: [
                    { title: 'Recette & correction des bugs', priority: 'high' },
                    { title: 'Déploiement production', priority: 'high' },
                    { title: 'Annonce de lancement', priority: 'medium' }
                ]
            }
        ]
    },
    {
        id: 'client',
        label: 'Prestation Client',
        description: 'De la découverte client jusqu’à la livraison finale.',
        objectives: [
            {
                title: '1. Onboarding & Cahier des charges',
                priority: 'high',
                subObjectives: [
                    { title: 'Récolter les accès et ressources', priority: 'high' },
                    { title: 'Valider les livrables et délais', priority: 'high' }
                ]
            },
            {
                title: '2. Production & Points d’étape',
                priority: 'high',
                subObjectives: [
                    { title: 'Livrer la V1 pour revue', priority: 'high' },
                    { title: 'Intégrer les retours client', priority: 'medium' }
                ]
            },
            {
                title: '3. Livraison & Clôture',
                priority: 'medium',
                subObjectives: [
                    { title: 'Validation finale & recette', priority: 'high' },
                    { title: 'Facture de solde & documentation', priority: 'low' }
                ]
            }
        ]
    },
    {
        id: 'marketing',
        label: 'Campagne Marketing',
        description: 'Positionnement, assets créatifs, diffusion et bilan.',
        objectives: [
            {
                title: '1. Offre & Angle éditorial',
                priority: 'high',
                subObjectives: [
                    { title: 'Définir la cible et la promesse', priority: 'high' },
                    { title: 'Rédiger le message principal', priority: 'medium' }
                ]
            },
            {
                title: '2. Production des contenus',
                priority: 'medium',
                subObjectives: [
                    { title: 'Visuels / page de capture', priority: 'high' },
                    { title: 'Séquence de messages / emails', priority: 'medium' }
                ]
            },
            {
                id: 'launch',
                title: '3. Diffusion & Analyse KPI',
                priority: 'medium',
                subObjectives: [
                    { title: 'Programmer et lancer la campagne', priority: 'high' },
                    { title: 'Mesurer le ROI à J+7', priority: 'low' }
                ]
            }
        ]
    },
    {
        id: 'sprint',
        label: 'Sprint Produit',
        description: 'Cycle court orienté exécution rapide.',
        objectives: [
            {
                title: 'Backlog prioritaire',
                priority: 'high',
                subObjectives: [
                    { title: 'Corriger les bloquants critiques', priority: 'high' },
                    { title: 'Déployer l’amélioration clé', priority: 'medium' },
                    { title: 'Vérifier les métriques post-déploiement', priority: 'low' }
                ]
            }
        ]
    }
];

export const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

export const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email));

export const isProjectOwner = (project, currentUserId) => {
    if (!project) return false;
    if (!project.user_id) return true;
    return Boolean(currentUserId) && String(project.user_id) === String(currentUserId);
};

export const hasProjectAccess = ({ project, currentUserId, currentEmail, projectShares = [] }) => {
    if (!project) return false;
    if (isProjectOwner(project, currentUserId)) return true;
    const normEmail = normalizeEmail(currentEmail);
    if (!normEmail) return false;
    return (projectShares || []).some(
        (s) => String(s?.project_id) === String(project.id) && normalizeEmail(s?.user_email) === normEmail
    );
};

export const getProjectShares = (projectId, projectShares = []) => {
    const seen = new Set();
    const result = [];
    for (const share of projectShares || []) {
        if (!share || String(share.project_id) !== String(projectId)) continue;
        const email = normalizeEmail(share.user_email);
        if (!email || seen.has(email)) continue;
        seen.add(email);
        result.push({ ...share, user_email: email });
    }
    return result;
};

export const getProjectCollaborators = (project, projectShares = [], currentUserId, currentEmail) => {
    const isOwner = isProjectOwner(project, currentUserId);
    const normCurrent = normalizeEmail(currentEmail);
    const shares = project ? getProjectShares(project.id, projectShares) : [];

    const assignees = [
        {
            id: '__owner__',
            label: isOwner ? 'Moi (Hôte)' : 'Hôte',
            shortLabel: isOwner ? 'Moi' : 'Hôte',
            isOwner: true,
            isCurrentUser: isOwner
        }
    ];

    for (const share of shares) {
        const email = share.user_email;
        const isCurrentUser = Boolean(normCurrent && email === normCurrent);
        assignees.push({
            id: email,
            email,
            label: isCurrentUser ? `Moi (${email})` : email,
            shortLabel: isCurrentUser ? 'Moi' : email.split('@')[0],
            isOwner: false,
            isCurrentUser
        });
    }

    return { isOwner, shares, assignees };
};

export const isAssigneeCurrentUser = (assignee, { isOwner = false, currentEmail = '' } = {}) => {
    if (!assignee) return false;
    if (assignee === '__owner__') return Boolean(isOwner);
    const normCurrent = normalizeEmail(currentEmail);
    return Boolean(normCurrent && normalizeEmail(assignee) === normCurrent);
};

export const formatAssigneeLabel = (assignee, { isOwner = false, currentEmail = '' } = {}) => {
    if (!assignee) return '';
    if (assignee === '__owner__') return isOwner ? 'Moi (Hôte)' : 'Hôte';
    const norm = normalizeEmail(assignee);
    const normCurrent = normalizeEmail(currentEmail);
    if (normCurrent && norm === normCurrent) return 'Moi';
    return norm.includes('@') ? norm.split('@')[0] : assignee;
};

export const calculateProjectProgress = (objectives = []) => {
    if (!Array.isArray(objectives) || objectives.length === 0) return 0;
    let total = 0;
    const weight = 100 / objectives.length;
    for (const obj of objectives) {
        if (!obj) continue;
        const subs = Array.isArray(obj.subObjectives) ? obj.subObjectives : [];
        if (subs.length > 0) {
            const doneCount = subs.filter((s) => s?.completed).length;
            total += (doneCount / subs.length) * weight;
        } else if (obj.completed) {
            total += weight;
        }
    }
    return Math.min(100, Math.max(0, Math.round(total)));
};

export const flattenProjectSteps = (objectives = []) => {
    if (!Array.isArray(objectives)) return [];
    const steps = [];
    for (const obj of objectives) {
        if (!obj) continue;
        const subs = Array.isArray(obj.subObjectives) ? obj.subObjectives : [];
        if (subs.length > 0) {
            for (const sub of subs) {
                if (!sub) continue;
                steps.push({
                    id: `${obj.id}:${sub.id}`,
                    objId: obj.id,
                    subId: sub.id,
                    objTitle: obj.title || '',
                    title: sub.title || '',
                    text: `${obj.title || ''}: ${sub.title || ''}`,
                    displayText: `${obj.title || ''} › ${sub.title || ''}`,
                    completed: Boolean(sub.completed),
                    dueDate: sub.dueDate || obj.dueDate || '',
                    priority: sub.priority || obj.priority || 'medium',
                    assignee: sub.assignee || obj.assignee || '',
                    isSub: true
                });
            }
        } else {
            steps.push({
                id: `${obj.id}`,
                objId: obj.id,
                subId: null,
                objTitle: obj.title || '',
                title: obj.title || '',
                text: obj.title || '',
                displayText: obj.title || '',
                completed: Boolean(obj.completed),
                dueDate: obj.dueDate || '',
                priority: obj.priority || 'medium',
                assignee: obj.assignee || '',
                isSub: false
            });
        }
    }
    return steps;
};

export const getNextProjectStep = (project) => {
    const steps = flattenProjectSteps(project?.objectives || []);
    return steps.find((s) => !s.completed) || null;
};

export const toLocalDateKey = (date = new Date()) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

export const parseLocalDateKey = (dateStr) => {
    if (!dateStr || typeof dateStr !== 'string') return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
    if (!match) return null;
    const y = Number(match[1]);
    const m = Number(match[2]) - 1;
    const d = Number(match[3]);
    const parsed = new Date(y, m, d);
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed;
};

export const getDeadlineMeta = (deadlineStr, status = '', todayKey = toLocalDateKey()) => {
    if (!deadlineStr) {
        return {
            dateStr: '',
            formatted: '',
            diffDays: null,
            isOverdue: false,
            isToday: false,
            isSoon: false,
            label: 'Sans échéance',
            tone: 'none'
        };
    }

    const target = parseLocalDateKey(deadlineStr);
    const today = parseLocalDateKey(todayKey) || new Date();
    if (!target) {
        return {
            dateStr: deadlineStr,
            formatted: deadlineStr,
            diffDays: null,
            isOverdue: false,
            isToday: false,
            isSoon: false,
            label: deadlineStr,
            tone: 'normal'
        };
    }

    const msPerDay = 86400000;
    const diffDays = Math.round((target.getTime() - today.getTime()) / msPerDay);
    const formatted = target.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
    const isCompleted = status === 'Terminé';

    if (isCompleted) {
        return {
            dateStr: deadlineStr,
            formatted,
            diffDays,
            isOverdue: false,
            isToday: diffDays === 0,
            isSoon: false,
            label: formatted,
            tone: 'done'
        };
    }

    if (diffDays < 0) {
        const absDays = Math.abs(diffDays);
        return {
            dateStr: deadlineStr,
            formatted,
            diffDays,
            isOverdue: true,
            isToday: false,
            isSoon: false,
            label: absDays === 1 ? 'Retard 1 j' : `Retard ${absDays} j`,
            tone: 'overdue'
        };
    }

    if (diffDays === 0) {
        return {
            dateStr: deadlineStr,
            formatted,
            diffDays: 0,
            isOverdue: false,
            isToday: true,
            isSoon: true,
            label: "Aujourd'hui",
            tone: 'soon'
        };
    }

    if (diffDays <= 3) {
        return {
            dateStr: deadlineStr,
            formatted,
            diffDays,
            isOverdue: false,
            isToday: false,
            isSoon: true,
            label: diffDays === 1 ? 'Demain' : `Dans ${diffDays} j`,
            tone: 'soon'
        };
    }

    return {
        dateStr: deadlineStr,
        formatted,
        diffDays,
        isOverdue: false,
        isToday: false,
        isSoon: false,
        label: formatted,
        tone: 'normal'
    };
};

export const countProjectStepStats = (
    project,
    { isOwner = false, currentEmail = '', todayKey = toLocalDateKey() } = {}
) => {
    const steps = flattenProjectSteps(project?.objectives || []);
    let completedSteps = 0;
    let overdueSteps = 0;
    let mySteps = 0;
    let nextStep = null;

    for (const step of steps) {
        if (step.completed) {
            completedSteps += 1;
            continue;
        }
        if (!nextStep) nextStep = step;
        if (step.dueDate && step.dueDate < todayKey) {
            overdueSteps += 1;
        }
        if (isAssigneeCurrentUser(step.assignee, { isOwner, currentEmail })) {
            mySteps += 1;
        }
    }

    return {
        totalSteps: steps.length,
        completedSteps,
        remainingSteps: steps.length - completedSteps,
        overdueSteps,
        mySteps,
        nextStep
    };
};

export const getProjectHealth = (project, { todayKey = toLocalDateKey(), stepStats = null } = {}) => {
    if (!project) return { code: 'on_track', label: 'En bonne voie', reason: '' };
    if (project.status === 'Terminé') {
        return { code: 'done', label: 'Terminé', reason: 'Projet clôturé' };
    }
    if (project.status === 'En pause') {
        return { code: 'paused', label: 'En pause', reason: 'Projet suspendu' };
    }

    const deadlineMeta = getDeadlineMeta(project.deadline, project.status, todayKey);
    const stats = stepStats || countProjectStepStats(project, { todayKey });
    const progress = calculateProjectProgress(project.objectives || []);

    if (deadlineMeta.isOverdue) {
        return { code: 'overdue', label: 'En retard', reason: deadlineMeta.label };
    }
    if (stats.overdueSteps > 0) {
        return {
            code: 'overdue',
            label: 'Étapes en retard',
            reason: `${stats.overdueSteps} étape${stats.overdueSteps > 1 ? 's' : ''} dépassée${stats.overdueSteps > 1 ? 's' : ''}`
        };
    }
    if (deadlineMeta.isSoon && progress < 70) {
        return { code: 'at_risk', label: 'À surveiller', reason: `${deadlineMeta.label} • ${progress}%` };
    }
    return { code: 'on_track', label: 'Dans les temps', reason: '' };
};

export const toggleProjectStepInObjectives = (objectives = [], { objId, subId = null }) => {
    return (objectives || []).map((obj) => {
        if (!obj || String(obj.id) !== String(objId)) return obj;
        if (subId !== null && subId !== undefined) {
            const subs = Array.isArray(obj.subObjectives) ? obj.subObjectives : [];
            const nextSubs = subs.map((sub) =>
                String(sub.id) === String(subId) ? { ...sub, completed: !sub.completed } : sub
            );
            const allDone = nextSubs.length > 0 && nextSubs.every((s) => s.completed);
            return { ...obj, subObjectives: nextSubs, completed: allDone };
        }
        return { ...obj, completed: !obj.completed };
    });
};

export const instantiateProjectTemplate = (templateId, seed = Date.now()) => {
    const tpl = PROJECT_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return [];
    let counter = 1;
    return tpl.objectives.map((obj) => {
        const objId = `${seed}-${counter++}`;
        return {
            id: objId,
            title: obj.title,
            completed: false,
            priority: obj.priority || 'medium',
            dueDate: '',
            assignee: '',
            subObjectives: (obj.subObjectives || []).map((sub) => ({
                id: `${seed}-${counter++}`,
                title: sub.title,
                completed: false,
                priority: sub.priority || 'medium',
                dueDate: '',
                assignee: ''
            }))
        };
    });
};

export const getRecentCollaboratorEmails = (data = {}, excludeEmails = []) => {
    const excluded = new Set((excludeEmails || []).map(normalizeEmail).filter(Boolean));
    const found = new Set();
    const shareLists = [
        data.project_shares,
        data.venture_shares,
        data.todo_list_shares,
        data.journal_shares,
        data.account_shares
    ];

    for (const list of shareLists) {
        if (!Array.isArray(list)) continue;
        for (const row of list) {
            const email = normalizeEmail(row?.user_email || row?.email);
            if (email && !excluded.has(email) && isValidEmail(email)) {
                found.add(email);
            }
        }
    }
    return [...found].sort();
};

export const mapProjectForDB = (p) => ({
    id: p.id,
    user_id: p.user_id,
    title: p.title,
    description: p.description,
    status: p.status,
    priority: p.priority,
    deadline: p.deadline,
    progress: p.progress,
    cost: p.cost,
    linked_account_id: p.linkedAccountId || null,
    objectives: p.objectives || [],
    internal_notes: p.notes || ''
});
