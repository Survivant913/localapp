import { useEffect, useMemo, useState } from 'react';
import {
    ArrowUpRight,
    ChevronRight,
    Clock,
    HelpCircle,
    Search,
    Star,
    X,
} from 'lucide-react';
import { QUESTION_CATEGORIES } from '../../utils/lifeQuestionsEngine';

const highlightCls = (tone) => {
    if (tone === 'rose') return 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300';
    if (tone === 'amber') return 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300';
    if (tone === 'emerald') return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
    return 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300';
};

const barFillCls = (tone) => {
    if (tone === 'rose') return 'bg-rose-500';
    if (tone === 'amber') return 'bg-amber-500';
    if (tone === 'emerald') return 'bg-emerald-500';
    if (tone === 'indigo') return 'bg-indigo-500';
    return 'bg-zinc-900 dark:bg-white';
};

const metricBoxCls = (tone) => {
    if (tone === 'rose') return 'border-rose-500/25 bg-rose-500/[0.06] text-rose-700 dark:text-rose-300';
    if (tone === 'amber') return 'border-amber-500/25 bg-amber-500/[0.06] text-amber-700 dark:text-amber-300';
    if (tone === 'emerald') return 'border-emerald-500/25 bg-emerald-500/[0.06] text-emerald-700 dark:text-emerald-300';
    return 'border-zinc-200/80 dark:border-white/[0.08] bg-zinc-50/85 dark:bg-white/[0.03] text-zinc-900 dark:text-white';
};

export default function HomeQuestionsModal({
    questions = [],
    favoriteIds = [],
    onToggleFavorite,
    onNavigate,
    onClose,
}) {
    const [activeCategory, setActiveCategory] = useState('favorites');
    const [filterText, setFilterText] = useState('');
    const [selectedId, setSelectedId] = useState(null);

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape') onClose?.();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const favoriteSet = useMemo(
        () => new Set((favoriteIds || []).map(String)),
        [favoriteIds]
    );

    const favoriteCount = useMemo(
        () => (questions || []).filter((q) => favoriteSet.has(String(q.id))).length,
        [questions, favoriteSet]
    );

    const filteredQuestions = useMemo(() => {
        const q = filterText.trim().toLowerCase();
        return (questions || []).filter((item) => {
            if (activeCategory === 'favorites') {
                if (!favoriteSet.has(String(item.id))) return false;
            } else if (activeCategory !== 'all' && item.category !== activeCategory) {
                return false;
            }
            if (!q) return true;
            return (
                item.question.toLowerCase().includes(q) ||
                (item.summaryText || '').toLowerCase().includes(q) ||
                item.headline.toLowerCase().includes(q) ||
                item.categoryLabel.toLowerCase().includes(q)
            );
        });
    }, [questions, activeCategory, filterText, favoriteSet]);

    // Ne sélectionne rien automatiquement : reste vide tant que l'utilisateur n'a pas cliqué une question
    const activeItem = useMemo(() => {
        if (!selectedId) return null;
        return filteredQuestions.find((q) => String(q.id) === String(selectedId)) || null;
    }, [filteredQuestions, selectedId]);

    const renderVisual = (visual) => {
        if (!visual || !Array.isArray(visual.items) || visual.items.length === 0) return null;

        if (visual.type === 'metrics') {
            const cols = visual.items.length === 4 ? 'sm:grid-cols-4' : visual.items.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3';
            return (
                <div className={`grid grid-cols-1 ${cols} gap-3`}>
                    {visual.items.map((m, i) => (
                        <div key={i} className={`p-4 rounded-2xl border ${metricBoxCls(m.tone)}`}>
                            <span className="block text-[10px] font-mono font-bold uppercase tracking-wider opacity-70">
                                {m.label}
                            </span>
                            <div className="text-xl sm:text-2xl font-black tracking-tight tabular-nums mt-1">
                                {m.value}
                            </div>
                            {m.sub && (
                                <p className="text-xs opacity-75 truncate mt-0.5">{m.sub}</p>
                            )}
                        </div>
                    ))}
                </div>
            );
        }

        if (visual.type === 'bars') {
            return (
                <div className="p-4 sm:p-5 rounded-2xl bg-zinc-50/85 dark:bg-white/[0.03] border border-zinc-200/80 dark:border-white/[0.08] space-y-3.5">
                    {visual.items.map((b, i) => (
                        <div key={i} className="space-y-1.5">
                            <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
                                <span className="font-semibold text-zinc-900 dark:text-white truncate">{b.label}</span>
                                <div className="flex items-center gap-2 shrink-0">
                                    <span className="text-xs font-mono text-zinc-500 tabular-nums">{b.valueText}</span>
                                    <span className={`px-2 py-0.5 rounded-md border text-[11px] font-mono font-bold tabular-nums ${highlightCls(b.tone)}`}>
                                        {b.badge}
                                    </span>
                                </div>
                            </div>
                            <div className="h-2 rounded-full bg-zinc-200/80 dark:bg-white/10 overflow-hidden">
                                <div
                                    className={`h-full rounded-full transition-all duration-300 ${barFillCls(b.tone)}`}
                                    style={{ width: `${Math.min(100, Math.max(3, Number(b.pct) || 0))}%` }}
                                />
                            </div>
                            {b.sub && (
                                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{b.sub}</p>
                            )}
                        </div>
                    ))}
                </div>
            );
        }

        if (visual.type === 'timeline') {
            return (
                <div className="p-4 sm:p-5 rounded-2xl bg-zinc-50/85 dark:bg-white/[0.03] border border-zinc-200/80 dark:border-white/[0.08] space-y-2.5">
                    {visual.items.map((it, i) => (
                        <div
                            key={i}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white/80 dark:bg-[#09090b]/55 border border-zinc-200/70 dark:border-white/[0.06]"
                        >
                            <div className="flex items-center gap-3 min-w-0">
                                <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-zinc-500 dark:text-zinc-400 shrink-0 tabular-nums">
                                    <Clock size={12} />
                                    {it.time}
                                </span>
                                <span className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-white truncate">
                                    {it.title}
                                </span>
                            </div>
                            {it.tag && (
                                <span className={`px-2 py-0.5 rounded-lg border text-[11px] font-mono font-bold shrink-0 ${highlightCls(it.tone)}`}>
                                    {it.tag}
                                </span>
                            )}
                        </div>
                    ))}
                </div>
            );
        }

        if (visual.type === 'chips') {
            return (
                <div className="p-4 sm:p-5 rounded-2xl bg-zinc-50/85 dark:bg-white/[0.03] border border-zinc-200/80 dark:border-white/[0.08] flex flex-wrap gap-2">
                    {visual.items.map((c, i) => (
                        <span
                            key={i}
                            className={`px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-2 ${highlightCls(c.tone)}`}
                        >
                            <span>{c.label}</span>
                            {c.badge && <span className="text-[10px] font-mono uppercase opacity-75">{c.badge}</span>}
                        </span>
                    ))}
                </div>
            );
        }

        return null;
    };

    return (
        <div
            onClick={onClose}
            className="fixed inset-0 z-[130] bg-black/75 backdrop-blur-xl flex items-center justify-center p-1.5 sm:p-4"
        >
            <div
                onClick={(e) => e.stopPropagation()}
                className="relative w-full max-w-[1480px] h-[93vh] rounded-2xl sm:rounded-3xl bg-white/95 dark:bg-[#0d0d10]/95 backdrop-blur-3xl border border-zinc-200/90 dark:border-white/[0.1] shadow-[0_32px_100px_-20px_rgba(0,0,0,0.65)] flex flex-col overflow-hidden text-zinc-900 dark:text-zinc-100 animate-in fade-in zoom-in-95 duration-150"
            >
                {/* En-tête */}
                <header className="px-5 sm:px-7 py-4 border-b border-zinc-200/80 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-2xl bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] flex items-center justify-center shrink-0">
                            <HelpCircle size={17} />
                        </div>
                        <h3 className="text-lg font-black tracking-tight truncate">Questions rapides</h3>
                    </div>

                    <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end max-w-xs">
                        <div className="relative flex-1 sm:w-64">
                            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                            <input
                                type="text"
                                value={filterText}
                                onChange={(e) => setFilterText(e.target.value)}
                                placeholder="Filtrer les questions..."
                                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-zinc-100/90 dark:bg-white/[0.05] border border-zinc-200/80 dark:border-white/[0.08] text-xs outline-none focus:border-zinc-400 dark:focus:border-white/25"
                            />
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-2 rounded-xl text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
                            title="Fermer"
                        >
                            <X size={18} />
                        </button>
                    </div>
                </header>

                {/* Filtres catégories */}
                <div className="px-5 sm:px-7 py-2.5 border-b border-zinc-200/80 dark:border-white/[0.08] flex items-center gap-1.5 overflow-x-auto custom-scrollbar">
                    {QUESTION_CATEGORIES.map((cat) => {
                        const active = activeCategory === cat.id;
                        const isFavTab = cat.id === 'favorites';
                        return (
                            <button
                                key={cat.id}
                                type="button"
                                onClick={() => {
                                    setActiveCategory(cat.id);
                                    setSelectedId(null);
                                }}
                                className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all inline-flex items-center gap-1.5 ${
                                    active
                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]'
                                        : 'bg-zinc-100/80 dark:bg-white/[0.04] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                                }`}
                            >
                                {isFavTab && (
                                    <Star size={12} className={active ? 'fill-amber-400 text-amber-400' : 'text-amber-500'} />
                                )}
                                <span>{cat.label}</span>
                                {isFavTab && favoriteCount > 0 && (
                                    <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                                        active ? 'bg-white/20 dark:bg-zinc-900/15' : 'bg-zinc-200/80 dark:bg-white/10'
                                    }`}>
                                        {favoriteCount}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>

                {/* Corps 2 colonnes : Questions / Réponse Visuelle */}
                <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12">
                    {/* Colonne Gauche : Liste des questions */}
                    <div className="md:col-span-4 lg:col-span-4 border-b md:border-b-0 md:border-r border-zinc-200/80 dark:border-white/[0.08] overflow-y-auto custom-scrollbar p-3 sm:p-4 space-y-1.5 max-h-[34vh] md:max-h-none">
                        {filteredQuestions.length === 0 ? (
                            <div className="py-10 px-4 text-center space-y-3">
                                <p className="text-xs text-zinc-500">
                                    {activeCategory === 'favorites' && filterText.trim() === ''
                                        ? 'Aucune question en favori pour le moment.'
                                        : 'Aucune question correspondante.'}
                                </p>
                                {activeCategory === 'favorites' && filterText.trim() === '' && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setActiveCategory('all');
                                            setSelectedId(null);
                                        }}
                                        className="px-3.5 py-1.5 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-bold hover:opacity-90 transition-opacity"
                                    >
                                        Parcourir toutes les questions
                                    </button>
                                )}
                            </div>
                        ) : (
                            filteredQuestions.map((item) => {
                                const selected = activeItem?.id === item.id;
                                const isFav = favoriteSet.has(String(item.id));
                                return (
                                    <div
                                        key={item.id}
                                        className={`rounded-xl border transition-all flex items-stretch overflow-hidden ${
                                            selected
                                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white shadow-sm'
                                                : 'bg-zinc-50/70 dark:bg-white/[0.02] border-zinc-200/70 dark:border-white/[0.06] text-zinc-700 dark:text-zinc-200 hover:border-zinc-400 dark:hover:border-white/25'
                                        }`}
                                    >
                                        <button
                                            type="button"
                                            onClick={() => setSelectedId(item.id)}
                                            className="flex-1 min-w-0 text-left px-3.5 py-2.5 flex items-center justify-between gap-2"
                                        >
                                            <div className="min-w-0">
                                                <span className={`block text-[9px] font-mono uppercase tracking-wider mb-0.5 ${
                                                    selected ? 'opacity-70' : 'text-zinc-400'
                                                }`}>
                                                    {item.categoryLabel}
                                                </span>
                                                <span className="block text-xs sm:text-[13px] font-semibold leading-snug">
                                                    {item.question}
                                                </span>
                                            </div>
                                            <ChevronRight size={14} className="shrink-0 opacity-60" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => onToggleFavorite?.(item.id)}
                                            title={isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                                            aria-label={isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                                            className={`px-2.5 flex items-center justify-center border-l transition-colors shrink-0 ${
                                                selected
                                                    ? 'border-white/15 dark:border-zinc-900/15 hover:bg-white/10 dark:hover:bg-black/5'
                                                    : 'border-zinc-200/60 dark:border-white/[0.05] hover:bg-zinc-200/50 dark:hover:bg-white/[0.05]'
                                            }`}
                                        >
                                            <Star
                                                size={14}
                                                className={
                                                    isFav
                                                        ? 'fill-amber-400 text-amber-400'
                                                        : selected
                                                            ? 'opacity-50 hover:opacity-100'
                                                            : 'text-zinc-400 hover:text-amber-500'
                                                }
                                            />
                                        </button>
                                    </div>
                                );
                            })
                        )}
                    </div>

                    {/* Colonne Droite : Vide tant qu'aucune question n'est sélectionnée */}
                    <div className="md:col-span-8 lg:col-span-8 overflow-y-auto custom-scrollbar p-5 sm:p-7 flex flex-col justify-between gap-6">
                        {activeItem ? (
                            <>
                                <div className="space-y-5">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="space-y-1.5 min-w-0">
                                            <span className="inline-block px-2.5 py-0.5 rounded-full bg-zinc-100 dark:bg-white/[0.07] text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-300">
                                                {activeItem.categoryLabel}
                                            </span>
                                            <h4 className="text-xl sm:text-2xl font-black tracking-tight text-zinc-900 dark:text-white">
                                                {activeItem.question}
                                            </h4>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => onToggleFavorite?.(activeItem.id)}
                                            title={favoriteSet.has(String(activeItem.id)) ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                                            className="p-2 rounded-xl border border-zinc-200/80 dark:border-white/[0.09] hover:border-amber-400/60 transition-colors shrink-0"
                                        >
                                            <Star
                                                size={16}
                                                className={
                                                    favoriteSet.has(String(activeItem.id))
                                                        ? 'fill-amber-400 text-amber-400'
                                                        : 'text-zinc-400 hover:text-amber-500'
                                                }
                                            />
                                        </button>
                                    </div>

                                    {/* Phrase intelligente façon Bilan */}
                                    <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-zinc-100/90 to-zinc-50/70 dark:from-white/[0.06] dark:to-white/[0.02] border border-zinc-200/80 dark:border-white/[0.09]">
                                        <p className="text-[14px] sm:text-base font-medium leading-relaxed text-zinc-900 dark:text-zinc-100">
                                            {activeItem.summaryText || activeItem.headline}
                                        </p>
                                    </div>

                                    {/* Visuel direct structuré */}
                                    {renderVisual(activeItem.visual)}

                                    {/* Précisions complémentaires */}
                                    {activeItem.details?.length > 0 && (
                                        <div className="p-4 rounded-2xl bg-zinc-50/80 dark:bg-white/[0.025] border border-zinc-200/75 dark:border-white/[0.07] space-y-2">
                                            {activeItem.details.map((line, i) => (
                                                <p key={i} className="text-xs sm:text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                                                    {line}
                                                </p>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {activeItem.view && (
                                    <div className="flex items-center justify-end pt-3 border-t border-zinc-200/70 dark:border-white/[0.08]">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                onClose?.();
                                                onNavigate?.(activeItem.view);
                                            }}
                                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-bold shadow-sm hover:opacity-90 transition-opacity"
                                        >
                                            <span>{activeItem.actionLabel || 'Ouvrir'}</span>
                                            <ArrowUpRight size={14} />
                                        </button>
                                    </div>
                                )}
                            </>
                        ) : (
                            <div className="flex-1 flex items-center justify-center">
                                <span className="text-xs text-zinc-400/70 select-none">
                                    Sélectionnez une question
                                </span>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
