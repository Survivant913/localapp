export const PROJECT_STATUSES = ['À faire', 'En cours', 'En pause', 'Terminé'];
export const PROJECT_PRIORITIES = ['Haute', 'Moyenne', 'Basse'];

const FINISHED_PROJECT_STATUSES = new Set([
    'terminé',
    'termine',
    'done',
    'completed',
    'archived',
    'archivé',
    'archive',
    'annulé',
    'annule',
    'cancelled',
    'canceled',
]);

export const isProjectFinished = (project) => {
    const status = String(project?.status || '').trim().toLowerCase();
    return Boolean(status && FINISHED_PROJECT_STATUSES.has(status));
};
export const STEP_PRIORITIES = [
    { id: 'high', label: 'Haute' },
    { id: 'medium', label: 'Normale' },
    { id: 'low', label: 'Basse' }
];

export const BUDGET_META_ID = '__budget_meta__';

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

export const isBudgetMetaItem = (obj) =>
    Boolean(obj && (obj.isBudgetMeta === true || obj.id === BUDGET_META_ID));

export const extractObjectiveItems = (objectives = []) => {
    if (!Array.isArray(objectives)) return [];
    return objectives.filter((obj) => obj && !isBudgetMetaItem(obj));
};

export const getProjectBudgetSnapshot = (objectives = []) => {
    if (!Array.isArray(objectives)) return null;
    const meta = objectives.find((obj) => isBudgetMetaItem(obj));
    if (!meta || typeof meta.fundingPercent !== 'number') return null;
    return {
        fundingPercent: Math.min(100, Math.max(0, Math.round(meta.fundingPercent))),
        isFunded: Boolean(meta.isFunded)
    };
};

export const mergeProjectBudgetSnapshot = (objectives = [], snapshot) => {
    const cleanItems = extractObjectiveItems(objectives);
    if (!snapshot || typeof snapshot.fundingPercent !== 'number') {
        return cleanItems;
    }
    const pct = Math.min(100, Math.max(0, Math.round(snapshot.fundingPercent)));
    const isFunded = Boolean(snapshot.isFunded);
    return [
        ...cleanItems,
        {
            id: BUDGET_META_ID,
            isBudgetMeta: true,
            fundingPercent: pct,
            isFunded
        }
    ];
};

export const calculateProjectProgress = (objectives = []) => {
    const items = extractObjectiveItems(objectives);
    if (items.length === 0) return 0;
    let total = 0;
    const weight = 100 / items.length;
    for (const obj of items) {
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
    const items = extractObjectiveItems(objectives);
    const steps = [];
    for (const obj of items) {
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
    const isCompleted = status === 'Terminé' || status === 'done';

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
    if (project.status === 'Terminé' || project.status === 'done') {
        return { code: 'done', label: 'Terminé', reason: 'Projet clôturé' };
    }
    if (project.status === 'En pause' || project.status === 'on_hold') {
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
    const budgetMeta = objectives.find((o) => isBudgetMetaItem(o));
    const toggled = extractObjectiveItems(objectives).map((obj) => {
        if (String(obj.id) !== String(objId)) return obj;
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
    return budgetMeta ? [...toggled, budgetMeta] : toggled;
};

/**
 * Vérifie si l'utilisateur courant dispose d'un accès actif au compte bancaire lié au projet.
 * - Compte libre global (sans linkedAccountId) : réservé uniquement au propriétaire du projet.
 * - Compte lié (linkedAccountId) : accessible si le compte figure dans `accounts` ET que
 *   l'utilisateur est propriétaire du compte OU dispose d'une ligne active dans `account_shares`.
 */
export const canAccessProjectLinkedAccount = ({
    project,
    accounts = [],
    accountShares = [],
    currentUserId = null,
    currentEmail = ''
}) => {
    const owner = isProjectOwner(project, currentUserId);
    if (!project?.linkedAccountId) {
        return {
            isProjectOwner: owner,
            hasAccountAccess: owner,
            isSharedAccount: false,
            linkedAccount: null
        };
    }

    const linkedAcc = (accounts || []).find((a) => a && String(a.id) === String(project.linkedAccountId)) || null;
    if (!linkedAcc) {
        return {
            isProjectOwner: owner,
            hasAccountAccess: false,
            isSharedAccount: false,
            linkedAccount: null
        };
    }

    const normEmail = normalizeEmail(currentEmail);
    const isAccOwner = !linkedAcc.user_id || !currentUserId || String(linkedAcc.user_id) === String(currentUserId);
    const activeShareForUser = Boolean(
        normEmail &&
        (accountShares || []).some(
            (s) => String(s?.account_id) === String(linkedAcc.id) && normalizeEmail(s?.user_email) === normEmail
        )
    );
    const hasAnyShare = (accountShares || []).some((s) => String(s?.account_id) === String(linkedAcc.id));

    return {
        isProjectOwner: owner,
        hasAccountAccess: isAccOwner || activeShareForUser,
        isSharedAccount: hasAnyShare || (!isAccOwner && activeShareForUser),
        linkedAccount: linkedAcc
    };
};

/**
 * Résout l'état financier complet d'un projet selon les droits réels sur le compte :
 * - Si l'utilisateur a accès au compte (propriétaire ou invité actif via `account_shares`) :
 *   solde exact, jauge, montant manquant, transactions et droit d'ajouter des opérations.
 * - Sinon (compte privé du propriétaire ou accès compte révoqué) :
 *   aucun détail bancaire privé, uniquement coût cible + jauge de progression (%) synchronisée.
 */
export const resolveProjectFundingState = ({
    project,
    accounts = [],
    accountShares = [],
    transactions = [],
    getAccountBalance = null,
    availableForProjectsGlobal = 0,
    currentUserId = null,
    currentEmail = ''
}) => {
    const cost = parseFloat(project?.cost) || 0;
    if (cost <= 0) return null;

    const access = canAccessProjectLinkedAccount({
        project,
        accounts,
        accountShares,
        currentUserId,
        currentEmail
    });

    if (access.hasAccountAccess) {
        let accountName = 'Budget Libre Global';
        let availableBalance = Number(availableForProjectsGlobal) || 0;
        let recentTx = [];

        if (access.linkedAccount) {
            accountName = access.linkedAccount.name || 'Compte lié';
            if (typeof getAccountBalance === 'function') {
                availableBalance = getAccountBalance(access.linkedAccount.id);
            } else {
                const txs = (transactions || []).filter((t) => String(t.accountId || t.account_id) === String(access.linkedAccount.id));
                const net = txs.reduce((sum, t) => (t.type === 'income' ? sum + parseFloat(t.amount || 0) : sum - parseFloat(t.amount || 0)), 0);
                availableBalance = (parseFloat(access.linkedAccount.initialBalance) || 0) + net;
            }
            recentTx = (transactions || [])
                .filter((t) => String(t.accountId || t.account_id) === String(access.linkedAccount.id))
                .slice(0, 3);
        }

        const safeBalance = Math.max(0, availableBalance);
        const fundingPercent = Math.min(100, Math.max(0, Math.round((safeBalance / cost) * 100)));
        const missingAmount = Math.max(0, cost - safeBalance);

        return {
            cost,
            availableBalance,
            fundingPercent,
            isFunded: safeBalance >= cost,
            missingAmount,
            accountName,
            linkedAccountId: access.linkedAccount ? access.linkedAccount.id : null,
            recentTx,
            isSharedAccount: access.isSharedAccount,
            canTransact: Boolean(access.linkedAccount),
            hasAccountAccess: true,
            isPrivateOnly: false
        };
    }

    const snapshot = getProjectBudgetSnapshot(project?.objectives || []);
    return {
        cost,
        availableBalance: null,
        fundingPercent: snapshot ? snapshot.fundingPercent : null,
        isFunded: snapshot ? snapshot.isFunded : false,
        missingAmount: null,
        accountName: 'Budget privé du projet',
        linkedAccountId: null,
        recentTx: [],
        isSharedAccount: false,
        canTransact: false,
        hasAccountAccess: false,
        isPrivateOnly: true
    };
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

export const normalizeProjectSafetyConfig = (settings = {}) => {
    const mode = settings?.projectSafetyMode === 'custom' ? 'custom' : 'budget';
    const rawBases = settings?.projectSafetyBases && typeof settings.projectSafetyBases === 'object'
        ? settings.projectSafetyBases
        : {};
    const customSafetyBases = {};
    Object.entries(rawBases).forEach(([accId, val]) => {
        const num = parseFloat(val);
        if (Number.isFinite(num) && num > 0) {
            customSafetyBases[String(accId)] = Math.round(num * 100) / 100;
        }
    });
    return {
        mode,
        customSafetyBases,
        deductPlannerItems: mode === 'budget' ? true : Boolean(settings?.projectSafetyDeductPlanner),
    };
};

/**
 * Calcule les capacités financières disponibles pour le module Projets :
 * - En mode `'budget'` (défaut) : utilise les bases de sécurité du Planificateur Budget & Finance
 *   et déduit les envies planifiées du montant global.
 * - En mode `'custom'` : utilise des bases de sécurité dédiées et indépendantes (`settings.projectSafetyBases`),
 *   n'affectant ni le Planificateur Budget ni ses envies (sauf si `projectSafetyDeductPlanner` est explicitement actif).
 */
export const computeProjectBudgetHeadroom = ({
    accounts = [],
    transactions = [],
    budgetPlanner = {},
    settings = {},
} = {}) => {
    const safetyConfig = normalizeProjectSafetyConfig(settings);
    const budgetSafetyBases = {};
    Object.entries(budgetPlanner?.safetyBases || {}).forEach(([accId, val]) => {
        const num = parseFloat(val);
        if (Number.isFinite(num) && num > 0) {
            budgetSafetyBases[String(accId)] = Math.round(num * 100) / 100;
        }
    });

    const activeSafetyBases = safetyConfig.mode === 'custom'
        ? safetyConfig.customSafetyBases
        : budgetSafetyBases;

    const getRawAccountBalance = (accountId) => {
        const targetAcc = (accounts || []).find((a) => String(a?.id) === String(accountId));
        if (!targetAcc) return 0;
        const txs = (transactions || []).filter((t) => String(t?.accountId || t?.account_id) === String(accountId));
        const txBalance = txs.reduce((acc, t) => (t?.type === 'income' ? acc + (parseFloat(t?.amount) || 0) : acc - (parseFloat(t?.amount) || 0)), 0);
        return (parseFloat(targetAcc.initialBalance) || 0) + txBalance;
    };

    const getProjectAccountBalance = (accountId) => {
        const raw = getRawAccountBalance(accountId);
        const safety = Number(activeSafetyBases[String(accountId)]) || 0;
        return Math.round((raw - safety) * 100) / 100;
    };

    const totalRawBalance = (accounts || []).reduce((sum, acc) => sum + getRawAccountBalance(acc.id), 0);
    const validAccIdSet = new Set((accounts || []).filter((a) => a && a.id).map((a) => String(a.id)));
    const sumValidSafety = (basesMap) =>
        Object.entries(basesMap).reduce(
            (sum, [accId, v]) => (validAccIdSet.has(String(accId)) ? sum + (Number(v) || 0) : sum),
            0
        );
    const totalBudgetSafety = sumValidSafety(budgetSafetyBases);
    const totalCustomSafety = sumValidSafety(safetyConfig.customSafetyBases);
    const totalActiveSafety = sumValidSafety(activeSafetyBases);
    const totalPlannerItemsCost = (budgetPlanner?.items || []).reduce((sum, item) => sum + (parseFloat(item?.cost) || 0), 0);

    const plannerDeduction = safetyConfig.deductPlannerItems ? totalPlannerItemsCost : 0;
    const availableForProjectsGlobal = Math.max(
        0,
        Math.round((totalRawBalance - totalActiveSafety - plannerDeduction) * 100) / 100
    );

    return {
        mode: safetyConfig.mode,
        deductPlannerItems: safetyConfig.deductPlannerItems,
        activeSafetyBases,
        budgetSafetyBases,
        customSafetyBases: safetyConfig.customSafetyBases,
        totalRawBalance,
        totalActiveSafety,
        totalBudgetSafety,
        totalCustomSafety,
        totalPlannerItemsCost,
        availableForProjectsGlobal,
        getRawAccountBalance,
        getProjectAccountBalance,
    };
};
