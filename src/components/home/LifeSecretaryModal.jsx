import { useEffect, useState } from 'react';
import {
    Activity,
    ArrowUpRight,
    CalendarRange,
    Check,
    CheckSquare,
    Clock,
    Copy,
    FileText,
    TrendingDown,
    TrendingUp,
    Wallet,
    X,
} from 'lucide-react';
import { formatLifeSecretaryPlainText } from '../../utils/lifeSecretaryEngine';

function VisualSectionCard({ title, icon: Icon, view, onNavigate, onClose, children, className = '' }) {
    return (
        <section
            className={`p-5 rounded-2xl bg-zinc-50/85 dark:bg-white/[0.03] border border-zinc-200/80 dark:border-white/[0.08] flex flex-col gap-3.5 ${className}`}
        >
            <div className="flex items-center justify-between gap-2">
                <h4 className="text-[11px] font-mono font-bold uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400 flex items-center gap-2">
                    <span className="p-1.5 rounded-lg bg-zinc-200/70 dark:bg-white/[0.07] text-zinc-700 dark:text-zinc-200">
                        <Icon size={13} />
                    </span>
                    {title}
                </h4>
                {view && (
                    <button
                        type="button"
                        onClick={() => {
                            onClose?.();
                            onNavigate?.(view);
                        }}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/60 dark:hover:bg-white/[0.06] flex items-center gap-1 transition-colors"
                    >
                        Ouvrir <ArrowUpRight size={12} />
                    </button>
                )}
            </div>
            {children}
        </section>
    );
}

const kpiToneStyles = (tone) => {
    if (tone === 'rose') {
        return {
            border: 'border-rose-500/25 bg-rose-500/[0.06]',
            dot: 'bg-rose-500',
            text: 'text-rose-700 dark:text-rose-300',
        };
    }
    if (tone === 'amber') {
        return {
            border: 'border-amber-500/25 bg-amber-500/[0.06]',
            dot: 'bg-amber-500',
            text: 'text-amber-700 dark:text-amber-300',
        };
    }
    if (tone === 'emerald') {
        return {
            border: 'border-emerald-500/25 bg-emerald-500/[0.06]',
            dot: 'bg-emerald-500',
            text: 'text-emerald-700 dark:text-emerald-300',
        };
    }
    return {
        border: 'border-zinc-200/80 dark:border-white/[0.08] bg-zinc-50/80 dark:bg-white/[0.03]',
        dot: 'bg-zinc-400 dark:bg-zinc-500',
        text: 'text-zinc-900 dark:text-white',
    };
};

const ceilingBarFill = (status) => {
    if (status === 'exceeded') return 'bg-rose-500';
    if (status === 'warning' || status === 'fast_pace') return 'bg-amber-500';
    return 'bg-emerald-500';
};

const ceilingBadgeCls = (status) => {
    if (status === 'exceeded') return 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/25';
    if (status === 'warning' || status === 'fast_pace') return 'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/25';
    return 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/25';
};

const priorityCls = (tone) => {
    if (tone === 'rose') return 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300';
    if (tone === 'amber') return 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300';
    if (tone === 'emerald') return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
    return 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300';
};

export default function LifeSecretaryModal({ report, onNavigate, onClose }) {
    const [activeTab, setActiveTab] = useState(() => (report?.meta?.isSunday ? 'all' : 'now'));
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape') onClose?.();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    if (!report) return null;

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(formatLifeSecretaryPlainText(report));
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
        } catch (_) {}
    };

    const showNow = activeTab === 'now' || activeTab === 'all';
    const showWeek = activeTab === 'week' || activeTab === 'all';
    const visuals = report.visuals || {};
    const kpis = visuals.kpis || [];
    const ceilings = visuals.ceilings || [];
    const todayAgenda = visuals.todayAgenda || [];
    const habitStatus = visuals.habitStatus || [];
    const focusWin = visuals.focusWindow;
    const weekCompare = visuals.weekCompare || null;

    return (
        <div
            onClick={onClose}
            className="fixed inset-0 z-[130] bg-black/75 backdrop-blur-xl flex items-center justify-center p-2.5 sm:p-5"
        >
            <div
                onClick={(e) => e.stopPropagation()}
                className="relative w-full max-w-7xl h-[92vh] max-h-[960px] rounded-3xl bg-white/95 dark:bg-[#0d0d10]/95 backdrop-blur-3xl border border-zinc-200/90 dark:border-white/[0.1] shadow-[0_32px_100px_-20px_rgba(0,0,0,0.65)] flex flex-col overflow-hidden text-zinc-900 dark:text-zinc-100 animate-in fade-in zoom-in-95 duration-150"
            >
                {/* Halo discret de profondeur */}
                <div className="pointer-events-none absolute -top-28 right-10 w-80 h-56 rounded-full bg-indigo-500/[0.07] dark:bg-indigo-400/[0.08] blur-[100px]" />
                <div className="pointer-events-none absolute -bottom-24 left-12 w-72 h-52 rounded-full bg-emerald-500/[0.06] dark:bg-emerald-400/[0.06] blur-[100px]" />

                {/* En-tête */}
                <header className="relative z-10 px-5 sm:px-7 py-4 sm:py-5 border-b border-zinc-200/80 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-10 h-10 rounded-2xl bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] flex items-center justify-center shrink-0 shadow-sm">
                            <FileText size={18} />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded-full bg-zinc-200/80 dark:bg-white/[0.08] text-[10px] font-mono font-bold uppercase tracking-widest text-zinc-600 dark:text-zinc-300">
                                    Bilan
                                </span>
                                <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 truncate">
                                    {report.dateTimeLabel}
                                </span>
                            </div>
                            <h3 className="text-lg sm:text-xl font-black tracking-tight text-zinc-900 dark:text-white mt-0.5 truncate">
                                {report.meta.modalTitle}
                            </h3>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <div className="hidden md:flex items-center p-1 rounded-xl bg-zinc-100 dark:bg-white/[0.05] border border-zinc-200/80 dark:border-white/[0.08]">
                            {[
                                { id: 'now', label: report.meta.period === 'evening' ? 'Aujourd’hui & soir' : 'Aujourd’hui' },
                                { id: 'week', label: 'Semaine' },
                                ...(report.meta.isSunday ? [{ id: 'all', label: 'Complet' }] : []),
                            ].map((t) => (
                                <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => setActiveTab(t.id)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                                        activeTab === t.id
                                            ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-sm'
                                            : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                    }`}
                                >
                                    {t.label}
                                </button>
                            ))}
                        </div>

                        <button
                            type="button"
                            onClick={handleCopy}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 dark:border-white/[0.1] bg-white/70 dark:bg-white/[0.04] text-xs font-mono font-bold text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white transition-colors"
                        >
                            {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                            <span>{copied ? 'Copié' : 'Copier'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-2 rounded-xl border border-transparent hover:border-zinc-200 dark:hover:border-white/[0.1] text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
                            title="Fermer"
                        >
                            <X size={18} />
                        </button>
                    </div>
                </header>

                {/* Onglets mobile */}
                <div className="md:hidden relative z-10 px-5 py-2 flex items-center gap-1.5 border-b border-zinc-200/80 dark:border-white/[0.08] bg-zinc-50/70 dark:bg-white/[0.02]">
                    {[
                        { id: 'now', label: report.meta.period === 'evening' ? 'Aujourd’hui & soir' : 'Aujourd’hui' },
                        { id: 'week', label: 'Semaine' },
                        ...(report.meta.isSunday ? [{ id: 'all', label: 'Complet' }] : []),
                    ].map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => setActiveTab(t.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                                activeTab === t.id
                                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]'
                                    : 'text-zinc-500'
                            }`}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>

                {/* Contenu immersif */}
                <div className="relative z-10 flex-1 overflow-y-auto custom-scrollbar p-5 sm:p-7 space-y-5">
                    {/* Synthèse narrative + 4 KPI visuels */}
                    <div className="rounded-2xl p-5 bg-gradient-to-br from-zinc-100/90 via-zinc-50/80 to-white dark:from-white/[0.06] dark:via-white/[0.03] dark:to-transparent border border-zinc-200/80 dark:border-white/[0.1] space-y-4">
                        <p className="text-sm sm:text-base leading-relaxed font-medium text-zinc-900 dark:text-zinc-100">
                            {report.intro}
                        </p>

                        {kpis.length > 0 && (
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                                {kpis.map((kpi) => {
                                    const st = kpiToneStyles(kpi.tone);
                                    return (
                                        <button
                                            key={kpi.id}
                                            type="button"
                                            onClick={() => {
                                                onClose?.();
                                                onNavigate?.(kpi.view);
                                            }}
                                            className={`group text-left p-3.5 rounded-xl border transition-all hover:-translate-y-0.5 hover:shadow-md ${st.border}`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                                                    <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                                                    {kpi.label}
                                                </span>
                                                <ArrowUpRight size={12} className="text-zinc-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                                            </div>
                                            <div className={`text-lg sm:text-xl font-black tracking-tight tabular-nums mt-1 ${st.text}`}>
                                                {kpi.value}
                                            </div>
                                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                                                {kpi.sub}
                                            </div>
                                            {typeof kpi.progressPct === 'number' && (
                                                <div className="mt-2 h-1.5 rounded-full bg-zinc-200/80 dark:bg-white/10 overflow-hidden">
                                                    <div
                                                        className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                                                        style={{ width: `${Math.min(100, Math.max(0, kpi.progressPct))}%` }}
                                                    />
                                                </div>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Priorités d'action immédiate */}
                    {showNow && report.recommendedActions?.length > 0 && (
                        <div className="space-y-2">
                            <span className="block text-[10px] font-mono font-bold uppercase tracking-[0.16em] text-zinc-400">
                                Priorités immédiates
                            </span>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                                {report.recommendedActions.map((act, i) => (
                                    <button
                                        key={i}
                                        type="button"
                                        onClick={() => {
                                            onClose?.();
                                            onNavigate?.(act.view);
                                        }}
                                        className={`text-left px-3.5 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2.5 transition-all hover:opacity-90 hover:scale-[1.01] ${priorityCls(act.tone)}`}
                                    >
                                        <span className="line-clamp-2 leading-snug">{act.label}</span>
                                        <ArrowUpRight size={14} className="shrink-0 opacity-75" />
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Grille visuelle 2 colonnes - Aujourd'hui */}
                    {showNow && (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                            {/* Colonne Gauche : Agenda & Tâches */}
                            <div className="space-y-4">
                                <VisualSectionCard
                                    title={report.sections.agenda.title}
                                    icon={CalendarRange}
                                    view={report.sections.agenda.view}
                                    onNavigate={onNavigate}
                                    onClose={onClose}
                                >
                                    {focusWin && (
                                        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-700 dark:text-blue-300">
                                            <span className="text-xs font-bold flex items-center gap-2">
                                                <Clock size={14} /> Meilleur bloc libre
                                            </span>
                                            <span className="text-xs font-mono font-bold tabular-nums">
                                                {focusWin.durationLabel} · {focusWin.timeRange}
                                            </span>
                                        </div>
                                    )}

                                    {todayAgenda.length > 0 && (
                                        <div className="space-y-1.5 border-l-2 border-zinc-200 dark:border-white/10 pl-3.5 ml-1">
                                            {todayAgenda.map((ev) => (
                                                <div
                                                    key={ev.id}
                                                    className={`flex items-center justify-between gap-3 py-1 text-xs ${
                                                        ev.isPast ? 'opacity-45 line-through' : ''
                                                    }`}
                                                >
                                                    <span className="font-semibold text-zinc-800 dark:text-zinc-100 truncate">
                                                        {ev.title}
                                                    </span>
                                                    <span className="text-[11px] font-mono text-zinc-500 shrink-0 tabular-nums">
                                                        {ev.timeLabel}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    <div className="space-y-1.5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                                        {report.sections.agenda.paragraphs.map((p, idx) => (
                                            <p key={idx}>{p}</p>
                                        ))}
                                    </div>
                                </VisualSectionCard>

                                <VisualSectionCard
                                    title={report.sections.tasks.title}
                                    icon={CheckSquare}
                                    view={report.sections.tasks.view}
                                    onNavigate={onNavigate}
                                    onClose={onClose}
                                >
                                    <div className="space-y-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                                        {report.sections.tasks.paragraphs.map((p, idx) => (
                                            <p key={idx}>{p}</p>
                                        ))}
                                    </div>
                                    {report.sections.tasks.highlights?.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5 pt-1">
                                            {report.sections.tasks.highlights.map((h, i) => (
                                                <button
                                                    key={i}
                                                    type="button"
                                                    onClick={() => {
                                                        onClose?.();
                                                        onNavigate?.(h.view);
                                                    }}
                                                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 transition-opacity hover:opacity-85 ${priorityCls(h.tone)}`}
                                                >
                                                    <span className="truncate max-w-[200px]">{h.label}</span>
                                                    <span className="text-[9px] font-mono uppercase opacity-75 shrink-0">{h.badge}</span>
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </VisualSectionCard>
                            </div>

                            {/* Colonne Droite : Finances & Habitudes */}
                            <div className="space-y-4">
                                <VisualSectionCard
                                    title={report.sections.finance.title}
                                    icon={Wallet}
                                    view={report.sections.finance.view}
                                    onNavigate={onNavigate}
                                    onClose={onClose}
                                >
                                    {ceilings.length > 0 && (
                                        <div className="space-y-2.5 pb-1">
                                            {ceilings.map((c) => (
                                                <div key={c.category} className="space-y-1">
                                                    <div className="flex items-center justify-between gap-2 text-xs">
                                                        <span className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                                                            {c.category}
                                                        </span>
                                                        <div className="flex items-center gap-2 shrink-0">
                                                            <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
                                                                {c.spentLabel} / {c.ceilingLabel}
                                                            </span>
                                                            <span className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold tabular-nums ${ceilingBadgeCls(c.status)}`}>
                                                                {c.pct}%
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <div className="h-1.5 rounded-full bg-zinc-200/80 dark:bg-white/10 overflow-hidden">
                                                        <div
                                                            className={`h-full rounded-full transition-all duration-300 ${ceilingBarFill(c.status)}`}
                                                            style={{ width: `${Math.min(100, Math.max(2, c.pct))}%` }}
                                                        />
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    <div className="space-y-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                                        {report.sections.finance.paragraphs.map((p, idx) => (
                                            <p key={idx}>{p}</p>
                                        ))}
                                    </div>
                                </VisualSectionCard>

                                <VisualSectionCard
                                    title={report.sections.habits.title}
                                    icon={Activity}
                                    view={report.sections.habits.view}
                                    onNavigate={onNavigate}
                                    onClose={onClose}
                                >
                                    {habitStatus.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5">
                                            {habitStatus.map((h) => (
                                                <span
                                                    key={h.id}
                                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold ${
                                                        h.done
                                                            ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                                                            : h.isCatchup
                                                                ? 'bg-amber-500/10 border-amber-500/25 text-amber-800 dark:text-amber-300'
                                                                : 'bg-zinc-200/60 dark:bg-white/[0.05] border-zinc-300/70 dark:border-white/[0.09] text-zinc-600 dark:text-zinc-300'
                                                    }`}
                                                >
                                                    {h.done && <Check size={12} />}
                                                    <span>{h.name}</span>
                                                    {h.isCatchup && !h.done && (
                                                        <span className="text-[9px] font-mono uppercase opacity-75">Rattrapage</span>
                                                    )}
                                                </span>
                                            ))}
                                        </div>
                                    )}

                                    <div className="space-y-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                                        {report.sections.habits.paragraphs.map((p, idx) => (
                                            <p key={idx}>{p}</p>
                                        ))}
                                    </div>
                                </VisualSectionCard>
                            </div>
                        </div>
                    )}

                    {/* Vue Semaine : Comparatif chiffré + cartes côte à côte */}
                    {showWeek && (
                        <div className="space-y-4">
                            {weekCompare && (
                                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                                    <div className="p-3.5 rounded-xl bg-zinc-50/85 dark:bg-white/[0.03] border border-zinc-200/80 dark:border-white/[0.08]">
                                        <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Dépenses semaine</span>
                                        <div className="flex items-center gap-2 mt-1">
                                            <span className="text-lg font-black tabular-nums">{weekCompare.weekSpentLabel}</span>
                                            {weekCompare.deltaPct !== null && (
                                                <span className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                                                    weekCompare.deltaPct > 0
                                                        ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                                        : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                                }`}>
                                                    {weekCompare.deltaPct > 0 ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                                                    {weekCompare.deltaPct > 0 ? `+${weekCompare.deltaPct}%` : `${weekCompare.deltaPct}%`}
                                                </span>
                                            )}
                                        </div>
                                        {weekCompare.prevWeekSpentLabel && (
                                            <p className="text-[11px] text-zinc-500 mt-0.5">S-1 : {weekCompare.prevWeekSpentLabel}</p>
                                        )}
                                    </div>

                                    <div className="p-3.5 rounded-xl bg-zinc-50/85 dark:bg-white/[0.03] border border-zinc-200/80 dark:border-white/[0.08]">
                                        <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Encaissements</span>
                                        <div className="text-lg font-black tabular-nums mt-1 text-emerald-600 dark:text-emerald-400">
                                            {weekCompare.weekIncomeLabel}
                                        </div>
                                        {weekCompare.topCategoryLabel && (
                                            <p className="text-[11px] text-zinc-500 truncate mt-0.5">Top : {weekCompare.topCategoryLabel}</p>
                                        )}
                                    </div>

                                    <div className="p-3.5 rounded-xl bg-zinc-50/85 dark:bg-white/[0.03] border border-zinc-200/80 dark:border-white/[0.08]">
                                        <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Solde net semaine</span>
                                        <div className={`text-lg font-black tabular-nums mt-1 ${
                                            weekCompare.weekNetPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                                        }`}>
                                            {weekCompare.weekNetLabel}
                                        </div>
                                    </div>

                                    <div className="p-3.5 rounded-xl bg-zinc-50/85 dark:bg-white/[0.03] border border-zinc-200/80 dark:border-white/[0.08]">
                                        <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Régularité habitudes</span>
                                        <div className="text-lg font-black tabular-nums mt-1">
                                            {weekCompare.weekHabitRate !== null ? `${weekCompare.weekHabitRate}%` : '—'}
                                        </div>
                                    </div>
                                </div>
                            )}

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                                <VisualSectionCard
                                    title={report.sections.weekPast.title}
                                    icon={FileText}
                                    onNavigate={onNavigate}
                                    onClose={onClose}
                                >
                                    <div className="space-y-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                                        {report.sections.weekPast.paragraphs.map((p, idx) => (
                                            <p key={idx}>{p}</p>
                                        ))}
                                    </div>
                                </VisualSectionCard>

                                <VisualSectionCard
                                    title={report.sections.weekNext.title}
                                    icon={CalendarRange}
                                    view="planning"
                                    onNavigate={onNavigate}
                                    onClose={onClose}
                                >
                                    <div className="space-y-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                                        {report.sections.weekNext.paragraphs.map((p, idx) => (
                                            <p key={idx}>{p}</p>
                                        ))}
                                    </div>
                                </VisualSectionCard>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
