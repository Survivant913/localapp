import { useEffect } from 'react';
import { X, ChevronLeft, CheckCircle2, AlertCircle, Calendar, Check } from 'lucide-react';

const calculateObjectivesProgress = (objectives) => {
    if (!objectives || objectives.length === 0) return 0;
    const totalProgress = objectives.reduce((acc, obj) => {
        if (!obj.subObjectives || obj.subObjectives.length === 0) return acc + (obj.completed ? 100 : 0);
        const completedSubs = obj.subObjectives.filter(sub => sub.completed).length;
        return acc + (completedSubs / obj.subObjectives.length) * 100;
    }, 0);
    return Math.round(totalProgress / objectives.length);
};

export default function FocusProjectModal({
    project,
    onClose,
    updateProject,
    accounts = [],
    availableForProjects = 0,
    getAccountBalance,
    currentUserId,
    isPrivacyMode = false,
}) {
    useEffect(() => {
        if (!project) return;
        const onKey = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [project, onClose]);

    if (!project) return null;

    const formatCurrency = (val) => {
        if (isPrivacyMode) return '•••• €';
        return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(val);
    };

    const allSteps = [];
    (project.objectives || []).forEach(obj => {
        if (obj.subObjectives && obj.subObjectives.length > 0) {
            obj.subObjectives.forEach(sub => {
                if (!sub.completed) {
                    allSteps.push({
                        type: 'sub',
                        objId: obj.id,
                        id: sub.id,
                        title: sub.title,
                        parentTitle: obj.title,
                        siblings: obj.subObjectives,
                    });
                }
            });
        } else if (!obj.completed) {
            allSteps.push({
                type: 'main',
                id: obj.id,
                title: obj.title,
            });
        }
    });

    const nextStep = allSteps[0] || null;
    const upcomingTasks = allSteps.slice(1);

    const completeStep = (step) => {
        if (!step) return;
        let updatedObjectives = [...(project.objectives || [])];
        if (step.type === 'sub') {
            updatedObjectives = updatedObjectives.map(o => {
                if (o.id === step.objId) {
                    return {
                        ...o,
                        subObjectives: o.subObjectives.map(s => (s.id === step.id ? { ...s, completed: true } : s)),
                    };
                }
                return o;
            });
        } else {
            updatedObjectives = updatedObjectives.map(o => (o.id === step.id ? { ...o, completed: true } : o));
        }

        updateProject({
            ...project,
            objectives: updatedObjectives,
            progress: calculateObjectivesProgress(updatedObjectives),
        });
    };

    // Sécurité partage : ne jamais exposer ou utiliser la trésorerie personnelle de l'invité sur le projet de l'hôte
    const isOwner = !project.user_id || !currentUserId || project.user_id === currentUserId;
    const hasAccessibleAccount = project.linkedAccountId
        ? accounts.some(a => String(a.id) === String(project.linkedAccountId))
        : isOwner;

    const financeInfo = project.cost > 0 && hasAccessibleAccount && getAccountBalance
        ? (() => {
            const balance = project.linkedAccountId ? getAccountBalance(project.linkedAccountId) : availableForProjects;
            const safeBalance = Math.max(0, balance);
            const pct = Math.min(100, (safeBalance / project.cost) * 100);
            const missing = Math.max(0, project.cost - safeBalance);
            return { pct, missing, isFunded: safeBalance >= project.cost };
        })()
        : null;

    let currentChapterProgress = 0;
    if (nextStep?.siblings) {
        const done = nextStep.siblings.filter(s => s.completed).length;
        currentChapterProgress = Math.round((done / nextStep.siblings.length) * 100);
    }

    const safeProgress = Math.round(project.progress || 0);

    return (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 fade-in" onClick={onClose}>
            <div
                onClick={e => e.stopPropagation()}
                className="bg-white dark:bg-[#111113] w-full max-w-5xl max-h-[90vh] rounded-2xl shadow-2xl overflow-hidden flex flex-col md:flex-row border border-zinc-200 dark:border-zinc-800"
            >
                {/* SIDEBAR FOCUS */}
                <div className="md:w-1/3 bg-zinc-50 dark:bg-[#09090b] p-6 flex flex-col justify-between border-b md:border-b-0 md:border-r border-zinc-200 dark:border-zinc-800">
                    <div>
                        <button onClick={onClose} className="mb-5 flex items-center gap-1.5 text-xs font-mono text-zinc-500 hover:text-zinc-900 dark:hover:text-white">
                            <ChevronLeft size={14} /> Retour
                        </button>
                        <div className="flex items-center gap-2 mb-1">
                            {!isOwner && (
                                <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border border-amber-500/30 bg-amber-500/10 text-amber-500">
                                    Partagé
                                </span>
                            )}
                        </div>
                        <h2 className="text-xl font-black text-zinc-900 dark:text-white mb-2 leading-tight">{project.title}</h2>
                        <p className="text-zinc-500 text-xs mb-6 line-clamp-3">{project.description || 'Aucune description'}</p>

                        <div className="space-y-3">
                            <div className="bg-white dark:bg-[#111113] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                                <div className="flex justify-between items-end mb-2">
                                    <span className="text-[10px] font-mono uppercase text-zinc-500 tracking-wider">Progression</span>
                                    <span className="text-lg font-mono font-bold text-zinc-900 dark:text-white">{safeProgress}%</span>
                                </div>
                                <div className="h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                                    <div className="h-full bg-zinc-900 dark:bg-white transition-all duration-300" style={{ width: `${safeProgress}%` }} />
                                </div>
                            </div>

                            {project.cost > 0 && (
                                <div className="bg-white dark:bg-[#111113] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                                    <div className="flex justify-between items-end mb-1.5">
                                        <span className="text-[10px] font-mono uppercase text-zinc-500 tracking-wider">Budget estimé</span>
                                        <span className="text-xs font-mono font-bold text-zinc-900 dark:text-white">
                                            {formatCurrency(project.cost)}
                                        </span>
                                    </div>
                                    {financeInfo ? (
                                        <>
                                            <div className="h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden mt-2">
                                                <div className={`h-full transition-all duration-300 ${financeInfo.isFunded ? 'bg-emerald-500' : 'bg-amber-500'}`} style={{ width: `${financeInfo.pct}%` }} />
                                            </div>
                                            <p className="text-[10px] font-mono text-zinc-500 mt-1.5 text-right">
                                                {financeInfo.isFunded ? 'Financé à 100%' : `Manque ${formatCurrency(financeInfo.missing)}`}
                                            </p>
                                        </>
                                    ) : (
                                        <p className="text-[10px] font-mono text-zinc-500">Suivi bancaire géré par le propriétaire</p>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="mt-6 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                        <p className="text-[10px] font-mono text-zinc-500 uppercase mb-1">Échéance</p>
                        <div className="flex items-center gap-2 text-zinc-800 dark:text-zinc-200 font-mono text-xs">
                            <Calendar size={14} className="text-zinc-500" />
                            {project.deadline
                                ? new Date(`${project.deadline}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
                                : 'Aucune date'}
                        </div>
                    </div>
                </div>

                {/* ZONE CENTRALE ACTION */}
                <div className="md:w-2/3 p-6 md:p-7 flex flex-col relative bg-white dark:bg-[#111113] overflow-y-auto">
                    <button onClick={onClose} className="absolute top-5 right-5 p-2 text-zinc-400 hover:text-zinc-900 dark:hover:text-white bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg">
                        <X size={16} />
                    </button>

                    <div className="flex-1 flex flex-col justify-center items-center text-center max-w-lg mx-auto w-full py-4">
                        <div className="mb-4 px-2.5 py-1 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white rounded text-[10px] font-mono font-bold uppercase tracking-widest">
                            Mode Focus · {allSteps.length} étape{allSteps.length > 1 ? 's' : ''} restante{allSteps.length > 1 ? 's' : ''}
                        </div>

                        {nextStep ? (
                            <div className="w-full">
                                <div className="relative p-6 md:p-7 bg-zinc-50 dark:bg-[#09090b] rounded-xl border border-zinc-200 dark:border-zinc-800 mb-5 text-left">
                                    <div className="absolute top-3 right-5 text-4xl font-mono font-black text-zinc-200 dark:text-zinc-800 select-none">01</div>
                                    {nextStep.parentTitle && (
                                        <div className="flex items-center gap-2 mb-2.5">
                                            <span className="text-[9px] font-mono font-bold uppercase bg-zinc-200 dark:bg-zinc-800 text-zinc-900 dark:text-white px-2 py-0.5 rounded">
                                                Objectif
                                            </span>
                                            <span className="text-xs text-zinc-500 font-medium truncate pr-10">{nextStep.parentTitle}</span>
                                        </div>
                                    )}
                                    <h3 className="text-zinc-500 font-mono text-[10px] mb-1 uppercase tracking-wider">Prochaine action</h3>
                                    <p className="text-xl font-bold text-zinc-900 dark:text-white leading-snug mb-4 pr-8">{nextStep.title}</p>
                                    {nextStep.type === 'sub' && (
                                        <div className="space-y-1.5">
                                            <div className="flex justify-between text-[10px] font-mono text-zinc-500 uppercase">
                                                <span>Progression de l&apos;objectif</span>
                                                <span>{currentChapterProgress}%</span>
                                            </div>
                                            <div className="h-1.5 w-full bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                                                <div className="h-full bg-zinc-900 dark:bg-white transition-all duration-300" style={{ width: `${currentChapterProgress}%` }} />
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <button
                                    onClick={() => completeStep(nextStep)}
                                    className="inline-flex items-center justify-center gap-2.5 px-6 py-3 font-mono font-bold text-white dark:text-[#09090b] bg-zinc-900 dark:bg-white text-xs uppercase tracking-wider rounded-lg hover:opacity-90 w-full md:w-auto"
                                >
                                    <CheckCircle2 size={16} />
                                    <span>Terminer cette étape</span>
                                </button>
                            </div>
                        ) : (
                            <div className="text-center py-8 space-y-3">
                                <div className="inline-flex items-center justify-center w-16 h-16 bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 rounded-xl">
                                    <CheckCircle2 size={30} />
                                </div>
                                <h2 className="text-xl font-bold text-zinc-900 dark:text-white">Toutes les tâches sont achevées</h2>
                                {financeInfo && !financeInfo.isFunded && (
                                    <p className="text-amber-500 font-mono text-xs flex items-center gap-1.5 justify-center">
                                        <AlertCircle size={14} /> Financement incomplet ({formatCurrency(financeInfo.missing)} manquants)
                                    </p>
                                )}
                            </div>
                        )}
                    </div>

                    <div className="mt-auto pt-4 border-t border-zinc-200 dark:border-zinc-800">
                        <p className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider mb-2.5">
                            File d&apos;attente ({upcomingTasks.length}) — cliquer pour valider directement
                        </p>
                        <div className="flex gap-2.5 overflow-x-auto pb-1 custom-scrollbar">
                            {upcomingTasks.slice(0, 8).map((task, idx) => (
                                <button
                                    key={task.id}
                                    type="button"
                                    onClick={() => completeStep(task)}
                                    className="text-left shrink-0 w-56 p-3 bg-zinc-50 dark:bg-[#09090b] rounded-lg border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors group"
                                    title="Cliquer pour marquer comme terminée"
                                >
                                    <div className="flex items-center justify-between mb-1">
                                        <span className="bg-zinc-200 dark:bg-zinc-800 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold text-zinc-700 dark:text-zinc-300">
                                            #{idx + 2}
                                        </span>
                                        <span className="opacity-0 group-hover:opacity-100 text-emerald-500 transition-opacity">
                                            <Check size={12} />
                                        </span>
                                    </div>
                                    {task.parentTitle && <p className="text-[10px] font-mono text-zinc-400 truncate mb-0.5">{task.parentTitle}</p>}
                                    <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 line-clamp-2">{task.title}</p>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
