import { useState, useMemo, useEffect } from 'react';
import {
    X, CheckCircle2, Circle, Layers, Clock, ArrowRight, Flag, Plus,
    Users, Lock, FileText, SkipForward, RotateCcw, LogOut
} from 'lucide-react';
import {
    PROJECT_STATUSES,
    calculateProjectProgress,
    countProjectStepStats,
    extractObjectiveItems,
    flattenProjectSteps,
    formatAssigneeLabel,
    getDeadlineMeta,
    getProjectBudgetSnapshot,
    getProjectCollaborators,
    getProjectHealth,
    isAssigneeCurrentUser,
    isProjectOwner,
    mergeProjectBudgetSnapshot,
    resolveProjectFundingState,
    toggleProjectStepInObjectives
} from './utils/projectHelpers';

export default function FocusProjectModal({
    project,
    onClose,
    updateProject,
    accounts = [],
    availableForProjects,
    getAccountBalance,
    currentUserId,
    isPrivacyMode,
    shares = [],
    accountShares = [],
    currentEmail = '',
    onLeaveProject = null,
    onQuickTransaction = null
}) {
    const [activeTab, setActiveTab] = useState('execution'); // 'execution' | 'notes'
    const [stepFilter, setStepFilter] = useState('pending'); // 'pending' | 'mine' | 'all'
    const [selectedStepId, setSelectedStepId] = useState(null);
    const [quickStepTitle, setQuickStepTitle] = useState('');
    const [showQuickTx, setShowQuickTx] = useState(false);
    const [quickTxType, setQuickTxType] = useState('expense');
    const [quickTxAmount, setQuickTxAmount] = useState('');
    const [quickTxDesc, setQuickTxDesc] = useState('');
    const [notesDraft, setNotesDraft] = useState(null);
    const notesDirty = notesDraft !== null;
    const currentNotesValue = notesDraft !== null ? notesDraft : (project?.notes || '');

    const isOwner = isProjectOwner(project, currentUserId);
    const { shares: projectShares } = useMemo(
        () => getProjectCollaborators(project, shares, currentUserId, currentEmail),
        [project, shares, currentUserId, currentEmail]
    );

    const progress = calculateProjectProgress(project?.objectives || []);
    const allSteps = useMemo(() => flattenProjectSteps(project?.objectives || []), [project?.objectives]);
    const stepStats = useMemo(
        () => countProjectStepStats(project, { isOwner, currentEmail }),
        [project, isOwner, currentEmail]
    );
    const deadlineMeta = useMemo(
        () => getDeadlineMeta(project?.deadline, project?.status),
        [project?.deadline, project?.status]
    );
    const health = useMemo(
        () => getProjectHealth(project, { stepStats }),
        [project, stepStats]
    );

    const filteredSteps = useMemo(() => {
        if (stepFilter === 'all') return allSteps;
        if (stepFilter === 'mine') {
            return allSteps.filter((s) => !s.completed && isAssigneeCurrentUser(s.assignee, { isOwner, currentEmail }));
        }
        return allSteps.filter((s) => !s.completed);
    }, [allSteps, stepFilter, isOwner, currentEmail]);

    const activeStep = useMemo(() => {
        if (selectedStepId) {
            const match = allSteps.find((s) => s.id === selectedStepId);
            if (match) return match;
        }
        return stepStats.nextStep || allSteps[0] || null;
    }, [allSteps, selectedStepId, stepStats.nextStep]);

    const completeStep = (step) => {
        if (!step || !project) return;
        const newObjectives = toggleProjectStepInObjectives(project.objectives || [], {
            objId: step.objId,
            subId: step.subId
        });
        const newProgress = calculateProjectProgress(newObjectives);
        updateProject(
            { ...project, objectives: newObjectives, progress: newProgress },
            { objectives: newObjectives, progress: newProgress }
        );
    };

    const handleCycleNextStep = () => {
        const pendingSteps = allSteps.filter((s) => !s.completed);
        if (pendingSteps.length === 0) return;
        const idx = activeStep ? pendingSteps.findIndex((s) => s.id === activeStep.id) : -1;
        const nextIdx = (idx + 1) % pendingSteps.length;
        setSelectedStepId(pendingSteps[nextIdx].id);
    };

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape') {
                onClose();
                return;
            }
            const tag = e.target?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            if (e.key === 'ArrowDown' && filteredSteps.length > 0) {
                e.preventDefault();
                const idx = activeStep ? filteredSteps.findIndex((s) => s.id === activeStep.id) : -1;
                const next = filteredSteps[(idx + 1) % filteredSteps.length];
                if (next) setSelectedStepId(next.id);
            } else if (e.key === 'ArrowUp' && filteredSteps.length > 0) {
                e.preventDefault();
                const idx = activeStep ? filteredSteps.findIndex((s) => s.id === activeStep.id) : 0;
                const prev = filteredSteps[(idx - 1 + filteredSteps.length) % filteredSteps.length];
                if (prev) setSelectedStepId(prev.id);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose, filteredSteps, activeStep]);

    if (!project) return null;

    const handleStatusChange = (nextStatus) => {
        if (!nextStatus || nextStatus === project.status) return;
        updateProject({ ...project, status: nextStatus }, { status: nextStatus });
    };

    const handleQuickAddStep = (e) => {
        e.preventDefault();
        const title = quickStepTitle.trim();
        if (!title) return;

        const objectives = extractObjectiveItems(project.objectives || []);
        const snapshot = getProjectBudgetSnapshot(project.objectives || []);
        let nextObjectives;
        if (activeStep?.objId && activeStep.isSub) {
            nextObjectives = objectives.map((obj) =>
                String(obj.id) === String(activeStep.objId)
                    ? {
                        ...obj,
                        completed: false,
                        subObjectives: [
                            ...(obj.subObjectives || []),
                            {
                                id: `${Date.now()}`,
                                title,
                                completed: false,
                                priority: 'medium',
                                dueDate: '',
                                assignee: ''
                            }
                        ]
                    }
                    : obj
            );
        } else {
            nextObjectives = [
                ...objectives,
                {
                    id: `${Date.now()}`,
                    title,
                    completed: false,
                    priority: 'medium',
                    dueDate: '',
                    assignee: '',
                    subObjectives: []
                }
            ];
        }
        const mergedObjectives = mergeProjectBudgetSnapshot(nextObjectives, snapshot);
        const nextProgress = calculateProjectProgress(mergedObjectives);
        updateProject(
            { ...project, objectives: mergedObjectives, progress: nextProgress },
            { objectives: mergedObjectives, progress: nextProgress }
        );
        setQuickStepTitle('');
    };

    const handleSaveNotes = () => {
        if (notesDraft === null) return;
        updateProject(
            { ...project, notes: notesDraft },
            { internal_notes: notesDraft }
        );
        setNotesDraft(null);
    };

    const handleCloseModal = () => {
        if (notesDraft !== null) {
            updateProject(
                { ...project, notes: notesDraft },
                { internal_notes: notesDraft }
            );
            setNotesDraft(null);
        }
        onClose();
    };

    const isSharedProject = projectShares.length > 0 || !isOwner;
    const financeInfo = resolveProjectFundingState({
        project,
        accounts,
        accountShares,
        getAccountBalance,
        availableForProjectsGlobal: availableForProjects,
        currentUserId,
        currentEmail
    });

    const handleSubmitQuickTx = (e) => {
        e.preventDefault();
        if (!financeInfo?.canTransact || !onQuickTransaction || !financeInfo.linkedAccountId) return;
        const parsed = parseFloat(String(quickTxAmount).replace(',', '.'));
        if (!parsed || parsed <= 0) return;
        const label = quickTxDesc.trim() || `${quickTxType === 'expense' ? 'Dépense' : 'Apport'} — ${project.title}`;
        onQuickTransaction({
            accountId: financeInfo.linkedAccountId,
            type: quickTxType,
            amount: parsed,
            description: label
        });
        setQuickTxAmount('');
        setQuickTxDesc('');
        setShowQuickTx(false);
    };

    const priorityStyle = (p) => {
        if (p === 'Haute' || p === 'high') return 'border-rose-500/40 text-rose-500 bg-rose-500/5';
        if (p === 'Basse' || p === 'low') return 'border-zinc-300 dark:border-zinc-700 text-zinc-400';
        return 'border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300';
    };

    const healthBadgeClass =
        health.code === 'done'
            ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30'
            : health.code === 'overdue'
                ? 'bg-rose-500/10 text-rose-500 border-rose-500/30'
                : health.code === 'at_risk'
                    ? 'bg-amber-500/10 text-amber-500 border-amber-500/30'
                    : health.code === 'paused'
                        ? 'bg-zinc-500/10 text-zinc-400 border-zinc-500/30'
                        : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800';

    return (
        <div
            className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 sm:p-6 animate-fade-in"
            onClick={handleCloseModal}
        >
            <div
                onClick={(e) => e.stopPropagation()}
                className="bg-white dark:bg-[#111113] rounded-xl w-full max-w-4xl border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
                {/* Header */}
                <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap justify-between items-center gap-3 shrink-0 bg-zinc-50/70 dark:bg-[#09090b]">
                    <div className="flex items-center gap-3 min-w-0">
                        <span className="p-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] shrink-0">
                            <Layers size={16} />
                        </span>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h2 className="font-bold text-base sm:text-lg text-zinc-900 dark:text-white tracking-tight truncate">
                                    {project.title}
                                </h2>
                                {isSharedProject && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider bg-zinc-200/70 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                                        <Users size={10} />
                                        {isOwner ? `Partagé (${projectShares.length})` : 'Collaborateur'}
                                    </span>
                                )}
                                <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${healthBadgeClass}`}>
                                    {health.label}
                                </span>
                            </div>
                            {project.description && (
                                <p className="text-xs text-zinc-500 truncate mt-0.5">{project.description}</p>
                            )}
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <select
                            value={project.status || 'À faire'}
                            onChange={(e) => handleStatusChange(e.target.value)}
                            className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-mono font-semibold text-zinc-800 dark:text-zinc-200 outline-none focus:border-zinc-500"
                            title="Statut du projet"
                        >
                            {PROJECT_STATUSES.map((st) => (
                                <option key={st} value={st}>{st}</option>
                            ))}
                        </select>

                        {!isOwner && onLeaveProject && (
                            <button
                                onClick={() => onLeaveProject(project.id)}
                                className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-500 hover:text-rose-500 hover:border-rose-500/40 flex items-center gap-1"
                                title="Quitter ce projet partagé"
                            >
                                <LogOut size={13} /> Quitter
                            </button>
                        )}

                        <button
                            onClick={handleCloseModal}
                            className="p-2 text-zinc-400 hover:text-zinc-900 dark:hover:text-white rounded-lg"
                            title="Fermer (Échap)"
                        >
                            <X size={18} />
                        </button>
                    </div>
                </div>

                {/* Main Content Split */}
                <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-12 min-h-0">
                    {/* Left Column: Metrics & Controls */}
                    <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 bg-zinc-50/50 dark:bg-[#09090b] flex flex-col justify-between gap-5">
                        <div className="space-y-4">
                            <div>
                                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block mb-1">
                                    Avancement global
                                </span>
                                <div className="flex items-baseline justify-between mb-2">
                                    <span className="text-3xl font-mono font-bold text-zinc-900 dark:text-white tabular-nums">
                                        {progress}%
                                    </span>
                                    <span className="text-xs font-mono text-zinc-500">
                                        {stepStats.completedSteps}/{stepStats.totalSteps} étapes
                                    </span>
                                </div>
                                <div className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                                    <div
                                        className={`h-full transition-all duration-300 ${progress === 100 ? 'bg-emerald-500' : 'bg-zinc-900 dark:bg-white'}`}
                                        style={{ width: `${progress}%` }}
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                                <div className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113]">
                                    <span className="text-[9px] font-mono uppercase text-zinc-400 block">Priorité</span>
                                    <span className={`inline-block mt-1 px-1.5 py-0.5 rounded text-[11px] font-mono font-bold border ${priorityStyle(project.priority)}`}>
                                        <Flag size={10} className="inline mr-1" />{project.priority || 'Normale'}
                                    </span>
                                </div>
                                <div className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113]">
                                    <span className="text-[9px] font-mono uppercase text-zinc-400 block">Échéance</span>
                                    <span className={`inline-flex items-center gap-1 mt-1 text-xs font-mono font-bold ${
                                        deadlineMeta.tone === 'overdue'
                                            ? 'text-rose-500'
                                            : deadlineMeta.tone === 'soon'
                                                ? 'text-amber-500'
                                                : 'text-zinc-800 dark:text-zinc-200'
                                    }`}>
                                        <Clock size={11} />
                                        {deadlineMeta.label}
                                    </span>
                                </div>
                            </div>

                            {financeInfo && (
                                <div className="p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113]">
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 flex items-center gap-1">
                                            {financeInfo.isPrivateOnly && <Lock size={10} />}
                                            {financeInfo.isPrivateOnly ? 'Budget projet' : 'Financement'}
                                            {financeInfo.isSharedAccount && (
                                                <span className="px-1 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 text-[9px] text-zinc-500">Partagé</span>
                                            )}
                                        </span>
                                        {financeInfo.canTransact && onQuickTransaction && (
                                            <button
                                                type="button"
                                                onClick={() => setShowQuickTx((prev) => !prev)}
                                                className="text-[10px] font-mono font-bold text-zinc-700 dark:text-zinc-200 hover:underline"
                                            >
                                                {showQuickTx ? 'Fermer' : '+ Opération'}
                                            </button>
                                        )}
                                    </div>
                                    {financeInfo.isPrivateOnly ? (
                                        <div className="space-y-2">
                                            <div className="flex justify-between items-center text-xs font-mono">
                                                <span className="text-zinc-500">Coût cible</span>
                                                <span className="font-bold text-zinc-900 dark:text-white">{financeInfo.cost.toLocaleString()} €</span>
                                            </div>
                                            {financeInfo.fundingPercent !== null ? (
                                                <>
                                                    <div className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                                                        <div
                                                            className={`h-full transition-all duration-300 ${financeInfo.fundingPercent >= 100 ? 'bg-emerald-500' : 'bg-zinc-900 dark:bg-white'}`}
                                                            style={{ width: `${financeInfo.fundingPercent}%` }}
                                                        />
                                                    </div>
                                                    <div className="flex justify-between text-[11px] font-mono text-zinc-500">
                                                        <span>Jauge confidentielle</span>
                                                        <span className="font-bold text-zinc-900 dark:text-white">{financeInfo.fundingPercent}%</span>
                                                    </div>
                                                </>
                                            ) : (
                                                <p className="text-[11px] font-mono text-zinc-400">Jauge en attente de mise à jour par l’hôte.</p>
                                            )}
                                        </div>
                                    ) : (
                                        <>
                                            <div className="flex justify-between items-baseline text-xs mb-1.5">
                                                <span className="text-zinc-500 truncate pr-2">{financeInfo.accountName}</span>
                                                <span className="font-mono font-bold text-zinc-900 dark:text-white shrink-0">
                                                    {isPrivacyMode ? '•••' : `${financeInfo.fundingPercent}%`}
                                                </span>
                                            </div>
                                            <div className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden mb-1.5">
                                                <div
                                                    className={`h-full ${financeInfo.fundingPercent >= 100 ? 'bg-emerald-500' : 'bg-zinc-900 dark:bg-white'}`}
                                                    style={{ width: `${financeInfo.fundingPercent}%` }}
                                                />
                                            </div>
                                            <div className="text-[11px] font-mono text-zinc-500">
                                                {isPrivacyMode
                                                    ? 'Solde masqué'
                                                    : (financeInfo.missingAmount === 0
                                                        ? 'Financé à 100%'
                                                        : `Manque ${financeInfo.missingAmount.toLocaleString()} € / ${financeInfo.cost.toLocaleString()} €`)}
                                            </div>
                                            {showQuickTx && financeInfo.canTransact && onQuickTransaction && (
                                                <form onSubmit={handleSubmitQuickTx} className="mt-2.5 pt-2.5 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5">
                                                    <div className="grid grid-cols-2 gap-1">
                                                        {[
                                                            { id: 'expense', label: 'Dépense' },
                                                            { id: 'income', label: 'Apport' }
                                                        ].map((t) => (
                                                            <button
                                                                key={t.id}
                                                                type="button"
                                                                onClick={() => setQuickTxType(t.id)}
                                                                className={`py-1 rounded text-[10px] font-mono font-bold border ${
                                                                    quickTxType === t.id
                                                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                                                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
                                                                }`}
                                                            >
                                                                {t.label}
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
                                                        className="w-full py-1 rounded bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-[10px] font-mono font-bold"
                                                    >
                                                        Valider
                                                    </button>
                                                </form>
                                            )}
                                        </>
                                    )}
                                </div>
                            )}

                            {/* Mode Switch: Execution vs Notes */}
                            <div className="grid grid-cols-2 gap-1.5 p-1 bg-zinc-200/70 dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800">
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('execution')}
                                    className={`py-1.5 rounded-md text-xs font-mono font-bold transition-colors ${
                                        activeTab === 'execution'
                                            ? 'bg-white dark:bg-[#111113] text-zinc-900 dark:text-white shadow-sm'
                                            : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                    }`}
                                >
                                    Exécution ({stepStats.remainingSteps})
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('notes')}
                                    className={`py-1.5 rounded-md text-xs font-mono font-bold flex items-center justify-center gap-1 transition-colors ${
                                        activeTab === 'notes'
                                            ? 'bg-white dark:bg-[#111113] text-zinc-900 dark:text-white shadow-sm'
                                            : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                    }`}
                                >
                                    <FileText size={12} /> Notes {notesDirty && '*'}
                                </button>
                            </div>
                        </div>

                        <div className="text-[11px] font-mono text-zinc-400 hidden md:block">
                            Navigation clavier : ↑ / ↓ pour parcourir les étapes • Échap pour fermer
                        </div>
                    </div>

                    {/* Right Column */}
                    <div className="md:col-span-8 p-5 sm:p-6 flex flex-col justify-between gap-5 overflow-y-auto custom-scrollbar">
                        {activeTab === 'notes' ? (
                            <div className="flex-1 flex flex-col gap-3">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
                                            Notes partagées du projet
                                        </h3>
                                        <p className="text-xs text-zinc-500">Synchronisées sans écraser les objectifs en cours.</p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={handleSaveNotes}
                                        disabled={!notesDirty}
                                        className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] disabled:opacity-40 text-xs font-mono font-bold"
                                    >
                                        {notesDirty ? 'Enregistrer' : 'À jour'}
                                    </button>
                                </div>
                                <textarea
                                    value={currentNotesValue}
                                    onChange={(e) => setNotesDraft(e.target.value)}
                                    onBlur={handleSaveNotes}
                                    placeholder="Compte-rendu, liens utiles, blocages, spécifications partagées..."
                                    className="w-full flex-1 min-h-[260px] p-4 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 focus:border-zinc-500 outline-none text-sm font-mono text-zinc-800 dark:text-zinc-200 resize-none"
                                />
                            </div>
                        ) : (
                            <>
                                {/* Current Focus Action Card */}
                                <div>
                                    <div className="flex items-center justify-between gap-2 mb-3">
                                        <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 font-bold">
                                            {activeStep
                                                ? (activeStep.completed ? 'Étape terminée sélectionnée' : 'Étape active')
                                                : 'Avancement'}
                                        </span>
                                        {stepStats.remainingSteps > 1 && (
                                            <button
                                                type="button"
                                                onClick={handleCycleNextStep}
                                                className="inline-flex items-center gap-1 text-[11px] font-mono text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                                            >
                                                <SkipForward size={12} /> Passer à la suivante
                                            </button>
                                        )}
                                    </div>

                                    {activeStep ? (
                                        <div className="p-5 sm:p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#09090b] mb-5">
                                            {activeStep.isSub && (
                                                <p className="text-[11px] font-mono text-zinc-500 uppercase tracking-wider mb-1">
                                                    {activeStep.objTitle}
                                                </p>
                                            )}
                                            <h3 className={`text-lg sm:text-xl font-bold mb-3 leading-snug ${activeStep.completed ? 'line-through text-zinc-400' : 'text-zinc-900 dark:text-white'}`}>
                                                {activeStep.title}
                                            </h3>

                                            <div className="flex flex-wrap items-center gap-2 mb-5">
                                                <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${priorityStyle(activeStep.priority)}`}>
                                                    {activeStep.priority === 'high' ? 'Priorité Haute' : activeStep.priority === 'low' ? 'Priorité Basse' : 'Priorité Normale'}
                                                </span>
                                                {activeStep.dueDate && (
                                                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono border border-zinc-200 dark:border-zinc-800 ${
                                                        getDeadlineMeta(activeStep.dueDate, activeStep.completed ? 'Terminé' : '').isOverdue
                                                            ? 'text-rose-500 border-rose-500/30'
                                                            : 'text-zinc-600 dark:text-zinc-300'
                                                    }`}>
                                                        <Clock size={10} className="inline mr-1" />
                                                        {getDeadlineMeta(activeStep.dueDate, activeStep.completed ? 'Terminé' : '').label}
                                                    </span>
                                                )}
                                                {activeStep.assignee && (
                                                    <span className="px-2 py-0.5 rounded text-[10px] font-mono border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-zinc-700 dark:text-zinc-300">
                                                        Assigné : {formatAssigneeLabel(activeStep.assignee, { isOwner, currentEmail })}
                                                    </span>
                                                )}
                                            </div>

                                            <button
                                                type="button"
                                                onClick={() => completeStep(activeStep)}
                                                className={`px-5 py-2.5 rounded-lg font-mono text-xs font-bold flex items-center gap-2 transition-colors ${
                                                    activeStep.completed
                                                        ? 'border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/50 dark:hover:bg-zinc-800'
                                                        : 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] hover:opacity-90'
                                                }`}
                                            >
                                                {activeStep.completed ? (
                                                    <>
                                                        <RotateCcw size={14} /> Rouvrir cette étape
                                                    </>
                                                ) : (
                                                    <>
                                                        <CheckCircle2 size={15} /> Valider cette étape <ArrowRight size={13} />
                                                    </>
                                                )}
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] mb-5 text-center">
                                            <Layers size={22} className="mx-auto mb-2 text-zinc-400" />
                                            <h3 className="text-base font-bold text-zinc-900 dark:text-white mb-1">
                                                Aucune étape définie
                                            </h3>
                                            <p className="text-xs text-zinc-500">
                                                Ajoutez une première étape ci-dessous pour piloter ce projet en mode focus.
                                            </p>
                                        </div>
                                    )}

                                    {/* Quick Complete Banner */}
                                    {allSteps.length > 0 && stepStats.remainingSteps === 0 && project.status !== 'Terminé' && (
                                        <div className="mb-4 px-4 py-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 flex items-center justify-between gap-3">
                                            <span className="text-xs font-mono text-emerald-700 dark:text-emerald-300">
                                                Toutes les étapes sont cochées (100%).
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => handleStatusChange('Terminé')}
                                                className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-mono font-bold shrink-0"
                                            >
                                                Clôturer le projet
                                            </button>
                                        </div>
                                    )}

                                    {/* Quick Add Step */}
                                    <form onSubmit={handleQuickAddStep} className="flex gap-2 mb-5">
                                        <input
                                            type="text"
                                            value={quickStepTitle}
                                            onChange={(e) => setQuickStepTitle(e.target.value)}
                                            placeholder={
                                                activeStep?.isSub
                                                    ? `Ajouter une sous-étape à "${activeStep.objTitle}"...`
                                                    : 'Ajouter un nouvel objectif / étape rapide...'
                                            }
                                            className="flex-1 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#09090b] text-xs font-mono text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                                        />
                                        <button
                                            type="submit"
                                            disabled={!quickStepTitle.trim()}
                                            className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 disabled:opacity-40 text-xs font-mono font-bold text-zinc-900 dark:text-white flex items-center gap-1"
                                        >
                                            <Plus size={13} /> Ajouter
                                        </button>
                                    </form>
                                </div>

                                {/* Steps Queue */}
                                {allSteps.length > 0 && (
                                    <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800">
                                        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                                            <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 font-bold">
                                                File d’exécution ({filteredSteps.length})
                                            </span>
                                            <div className="flex items-center gap-1">
                                                {[
                                                    { id: 'pending', label: `À faire (${stepStats.remainingSteps})` },
                                                    ...(stepStats.mySteps > 0 ? [{ id: 'mine', label: `Mes étapes (${stepStats.mySteps})` }] : []),
                                                    { id: 'all', label: `Tout (${allSteps.length})` }
                                                ].map((tab) => (
                                                    <button
                                                        key={tab.id}
                                                        type="button"
                                                        onClick={() => setStepFilter(tab.id)}
                                                        className={`px-2 py-1 rounded text-[10px] font-mono font-bold transition-colors ${
                                                            stepFilter === tab.id
                                                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]'
                                                                : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                                        }`}
                                                    >
                                                        {tab.label}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        <div className="space-y-1.5 max-h-48 overflow-y-auto custom-scrollbar pr-1">
                                            {filteredSteps.map((step) => {
                                                const isFocused = activeStep && step.id === activeStep.id;
                                                return (
                                                    <div
                                                        key={step.id}
                                                        onClick={() => setSelectedStepId(step.id)}
                                                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border cursor-pointer transition-colors ${
                                                            isFocused
                                                                ? 'border-zinc-900 dark:border-white bg-zinc-100/80 dark:bg-zinc-900'
                                                                : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-700 bg-white dark:bg-[#09090b]'
                                                        }`}
                                                    >
                                                        <div className="flex items-center gap-2.5 min-w-0">
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    completeStep(step);
                                                                }}
                                                                className="text-zinc-400 hover:text-emerald-500 shrink-0"
                                                                title={step.completed ? 'Rouvrir' : 'Valider'}
                                                            >
                                                                {step.completed ? <CheckCircle2 size={14} className="text-emerald-500" /> : <Circle size={14} />}
                                                            </button>
                                                            <span className={`text-xs font-mono truncate ${step.completed ? 'line-through text-zinc-400' : 'text-zinc-800 dark:text-zinc-200'}`}>
                                                                {step.displayText}
                                                            </span>
                                                        </div>
                                                        <div className="flex items-center gap-1.5 shrink-0">
                                                            {step.assignee && (
                                                                <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[10px] font-mono text-zinc-600 dark:text-zinc-300">
                                                                    {formatAssigneeLabel(step.assignee, { isOwner, currentEmail })}
                                                                </span>
                                                            )}
                                                            {step.dueDate && (
                                                                <span className={`text-[10px] font-mono ${
                                                                    getDeadlineMeta(step.dueDate, step.completed ? 'Terminé' : '').isOverdue
                                                                        ? 'text-rose-500'
                                                                        : 'text-zinc-400'
                                                                }`}>
                                                                    {getDeadlineMeta(step.dueDate, step.completed ? 'Terminé' : '').label}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
