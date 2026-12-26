import { useState, useMemo, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
// AJOUT : Import de supabase pour la synchronisation parfaite avec le Tracker
import { supabase } from './supabaseClient';
import * as AllIcons from 'lucide-react';
import {
    LayoutDashboard, Wallet, TrendingUp, TrendingDown,
    CheckSquare, StickyNote, Plus, FolderKanban,
    Calendar, Eye, EyeOff, CheckCircle2, List, Target, Euro, Flag, Clock, ArrowRightLeft, ArrowRight,
    Repeat, RotateCcw, Check, Coffee, Activity, ChevronLeft, ChevronRight, ChevronUp, ChevronDown,
    Flame, Trophy, X, RefreshCw, AlertTriangle, Maximize2, Users, ShieldCheck,
    Pin, Copy, Link as LinkIcon, Square, CalendarClock, CalendarRange, LayoutGrid, Settings2, GripVertical, SlidersHorizontal
} from 'lucide-react';
import {
    calculateProjectProgress,
    canAccessProjectLinkedAccount,
    computeProjectBudgetHeadroom,
    extractObjectiveItems,
    getNextProjectStep,
    hasProjectAccess,
    resolveProjectFundingState,
    toggleProjectStepInObjectives
} from './utils/projectHelpers';
import { isTodoCompleted } from './utils/todoAccess';
import { emitDeepLink } from './utils/notificationRouting';
import FocusProjectModal from './FocusProjectModal';
import DashboardCalendar from './DashboardCalendar';
import DashboardQuickModals from './DashboardQuickModals';
import DashboardGridCustomizer from './components/dashboard/DashboardGridCustomizer';
import { HabitWeekCalendarModal } from './components/habits/HabitWeekOverview';
import HabitStreakBadge from './components/habits/HabitStreakBadge';
import {
    getHabitImportance,
    getHabitColorMeta,
    isHabitCatchup,
    computeWeeklySummary,
    calculateHabitStreak,
    toLocalISO,
} from './utils/habitEngine';
import {
    normalizeBudgetConfig,
    calculateTotalBalance,
    getSimulatedFutureFlows,
    buildDashboardSeries,
    computePlannerItemsState,
    getTodayISO,
    addDaysISO,
    toISODate,
    executeFutureBudgetOperation,
    rescheduleFutureBudgetOperation,
} from './utils/budgetEngine';
import {
    COL_SPAN_CLASSES,
    SPAN_LABELS,
    WIDGET_DEF_MAP,
    normalizeDashboardLayout,
    applyDashboardLayoutToSettings,
} from './utils/dashboardLayout';

// --- COMPOSANT ROUTINE FOCUS MODAL ---
const RoutineFocusModal = ({ habits, updateHabit, onClose, globalStartDate = '' }) => {
    const todayStrInit = toLocalISO(new Date());
    // Trier les habitudes : non complétées d'abord
    const [localHabits, setLocalHabits] = useState(() => {
        return [...habits].sort((a, b) => {
            const aDone = Boolean(a.history?.some(d => toLocalISO(d) === todayStrInit));
            const bDone = Boolean(b.history?.some(d => toLocalISO(d) === todayStrInit));
            if (aDone === bDone) return 0;
            return aDone ? 1 : -1;
        });
    });

    const [animatingId, setAnimatingId] = useState(null);

    const handleCheck = async (habit) => {
        const todayStr = toLocalISO(new Date());
        const newHistory = [...new Set([...(habit.history || []).map(toLocalISO).filter(Boolean), todayStr])];
        const { _isCatchupToday, ...cleanHabit } = habit;
        const nextStreak = calculateHabitStreak({ ...cleanHabit, history: newHistory }, null, new Date(), { globalStartDate });
        const nextHabitPayload = { ...cleanHabit, history: newHistory, streak: nextStreak };

        setAnimatingId(habit.id);
        setLocalHabits(prev => prev.map(h => h.id === habit.id ? { ...h, history: newHistory, streak: nextStreak } : h));
        updateHabit(nextHabitPayload);

        try {
            const { data: existing } = await supabase
                .from('habit_logs')
                .select('id')
                .eq('habit_id', habit.id)
                .eq('date', todayStr)
                .limit(1);
            if (!existing || existing.length === 0) {
                await supabase.from('habit_logs').insert({ habit_id: habit.id, date: todayStr, completed: true });
            }
        } catch (err) { console.error(err); }

        setTimeout(() => {
            setLocalHabits(prev => [...prev].sort((a, b) => {
                const aDone = a.history?.some(d => toLocalISO(d) === todayStr);
                const bDone = b.history?.some(d => toLocalISO(d) === todayStr);
                if (aDone === bDone) return 0;
                return aDone ? 1 : -1;
            }));
            setAnimatingId(null);
        }, 650);
    };

    const todayStr = toLocalISO(new Date());
    const completedCount = localHabits.filter(h => h.history?.some(d => toLocalISO(d) === todayStr)).length;
    const totalImp = localHabits.reduce((acc, h) => acc + getHabitImportance(h), 0);
    const completedImp = localHabits.filter(h => h.history?.some(d => toLocalISO(d) === todayStr)).reduce((acc, h) => acc + getHabitImportance(h), 0);
    const progress = totalImp > 0 ? (completedImp / totalImp) * 100 : 0;
    const modalStreaks = localHabits.map(h => ({
        id: h.id,
        streak: calculateHabitStreak(h, null, new Date(), { globalStartDate }),
    }));
    const bestModalStreak = modalStreaks.reduce((m, s) => Math.max(m, s.streak), 0);

    return createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6">
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm transition-opacity" onClick={onClose}></div>
            <div className="bg-white dark:bg-[#111113] rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 w-full max-w-md relative z-10 flex flex-col max-h-[90vh] overflow-hidden animate-in fade-in zoom-in-95 duration-200">

                {/* En-tête */}
                <div className="p-6 pb-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
                    <div>
                        <h2 className="text-xl font-bold text-zinc-900 dark:text-white tracking-tight">Routine du jour</h2>
                        <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 mt-1">{completedCount} / {localHabits.length} terminées</p>
                    </div>
                    <div className="flex items-center gap-2">
                        {bestModalStreak > 0 && (
                            <HabitStreakBadge streak={bestModalStreak} prefix="Top" size="sm" />
                        )}
                        <button onClick={onClose} className="p-2 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-all">
                            <X size={18} />
                        </button>
                    </div>
                </div>

                {/* Jauge de progression */}
                <div className="px-6 py-3 shrink-0">
                    <div className="h-1.5 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                        <div className="h-full bg-zinc-900 dark:bg-white rounded-full transition-all duration-500 ease-out" style={{ width: `${progress}%` }}></div>
                    </div>
                </div>

                {/* Liste des habitudes */}
                <div className="flex-1 overflow-y-auto p-6 pt-2 space-y-2.5 scrollbar-hide">
                    {localHabits.map((habit) => {
                        const isDone = habit.history?.some(d => toLocalISO(d) === todayStr);
                        const streak = modalStreaks.find(s => s.id === habit.id)?.streak ?? 0;
                        const isAnimating = animatingId === habit.id;
                        const colorMeta = getHabitColorMeta(habit);
                        const catchupEnabled = isHabitCatchup(habit);

                        return (
                            <div
                                key={habit.id}
                                onClick={() => !isDone && handleCheck(habit)}
                                className={`group relative p-3.5 rounded-xl border transition-all duration-200 flex items-center gap-3.5
                                    ${isDone && !isAnimating
                                        ? 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200/60 dark:border-zinc-800/50 opacity-65'
                                        : isAnimating
                                            ? 'bg-emerald-500/[0.06] dark:bg-emerald-500/[0.08] border-emerald-500/40 scale-[1.01]'
                                            : 'bg-white dark:bg-[#141416] border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 cursor-pointer'
                                    }
                                    ${colorMeta ? colorMeta.borderLeftCls : ''}
                                `}
                            >
                                {/* Checkbox / Icône */}
                                <div className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 transition-colors duration-200 border
                                    ${isAnimating
                                        ? 'bg-emerald-500 border-emerald-500 text-white'
                                        : isDone
                                            ? 'bg-zinc-900 dark:bg-white border-zinc-900 dark:border-white text-white dark:text-[#09090b]'
                                            : 'bg-zinc-100 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 group-hover:bg-zinc-900 group-hover:text-white dark:group-hover:bg-white dark:group-hover:text-[#09090b]'}
                                `}>
                                    {isDone ? <Check size={20} strokeWidth={3} /> : <DynamicIcon name={habit.icon} size={20} />}
                                </div>

                                {/* Infos */}
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                        {colorMeta && <span className={`w-2 h-2 rounded-full shrink-0 ${colorMeta.dotCls}`} title={colorMeta.label} />}
                                        <h3 className={`font-semibold text-sm truncate transition-colors ${isDone && !isAnimating ? 'text-zinc-400 line-through' : 'text-zinc-900 dark:text-zinc-100'}`}>
                                            {habit.name}
                                        </h3>
                                        {habit._isCatchupToday && !isDone && (
                                            <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 border border-amber-500/30 shrink-0">
                                                Rattrapage
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-[10px] font-mono text-zinc-500 mt-0.5">
                                        {isDone
                                            ? 'Validée aujourd\'hui'
                                            : habit._isCatchupToday
                                                ? 'Séance de rattrapage'
                                                : catchupEnabled
                                                    ? 'Série protégée par rattrapage'
                                                    : 'Validation requise aujourd\'hui'}
                                    </p>
                                </div>

                                <HabitStreakBadge
                                    streak={streak}
                                    catchup={catchupEnabled}
                                    celebrate={isAnimating}
                                    size="sm"
                                />
                            </div>
                        );
                    })}

                    {localHabits.length === 0 && (
                        <div className="text-center py-10 opacity-50">
                            <Coffee size={32} className="mx-auto mb-3" />
                            <p className="text-sm font-bold uppercase tracking-widest">Rien de prévu aujourd'hui</p>
                        </div>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
};

// --- COMPOSANT DYNAMIC ICON ---
const DynamicIcon = ({ name, size = 18, className = "" }) => {
    if (!name) return <Target size={size} className={className} />;
    const pascalName = name.charAt(0).toUpperCase() + name.slice(1);
    const IconComponent = AllIcons[pascalName] || AllIcons[name];
    if (!IconComponent) return <span className="text-xs">{name}</span>;
    return <IconComponent size={size} className={className} />;
};

// --- COMPOSANT HABIT STRIP (WIDGET RÉSUMÉ INTELLIGENT) ---
const HabitStrip = ({ habits, updateHabit, setView, globalStartDate = '' }) => {
    const todayStr = toLocalISO(new Date());

    const weeklySummary = useMemo(
        () => computeWeeklySummary(Array.isArray(habits) ? habits : [], null, new Date(), new Date(), { globalStartDate }),
        [habits, globalStartDate]
    );

    const todayHabits = useMemo(
        () => weeklySummary.evaluations
            .filter(ev => ev.isDueOnTarget)
            .map(ev => ({ ...ev.habit, _isCatchupToday: ev.isCatchupOnTarget })),
        [weeklySummary]
    );

    const tomorrowHabits = useMemo(
        () => weeklySummary.evaluations
            .filter(ev => ev.isDueTomorrow)
            .map(ev => ({ ...ev.habit, _isCatchupTomorrow: ev.isCatchupTomorrow })),
        [weeklySummary]
    );

    const completedHabits = todayHabits.filter(h => h.history?.some(d => toLocalISO(d) === todayStr));
    const catchupTodayCount = todayHabits.filter(h => h._isCatchupToday && !h.history?.some(d => toLocalISO(d) === todayStr)).length;
    const isAllDone = todayHabits.length > 0 && completedHabits.length === todayHabits.length;

    const bestHabitStreak = useMemo(() => {
        const list = Array.isArray(habits) ? habits : [];
        let best = 0;
        let bestCatchup = false;
        for (const h of list) {
            const s = calculateHabitStreak(h, null, new Date(), { globalStartDate });
            if (s > best) {
                best = s;
                bestCatchup = isHabitCatchup(h);
            }
        }
        return { streak: best, catchup: bestCatchup };
    }, [habits, globalStartDate]);

    const [isFocusModalOpen, setIsFocusModalOpen] = useState(false);

    return (
        <div className="space-y-3">
            {/* JAUGE SEMAINE COMPACTE */}
            {Array.isArray(habits) && habits.length > 0 && (
                <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-zinc-500">
                                {weeklySummary.extendedCycleCount > 0 ? 'Cycles' : 'Semaine'}
                            </span>
                            <span className="text-sm font-mono font-bold text-zinc-900 dark:text-white">{weeklySummary.percent}%</span>
                            <span className="text-[10px] font-mono text-zinc-500">
                                ({weeklySummary.totalSessionsDone}/{weeklySummary.totalSessionsTarget})
                            </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            {weeklySummary.totalCatchupPending > 0 && (
                                <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-500 border border-amber-500/30 flex items-center gap-1">
                                    <RefreshCw size={9} /> {weeklySummary.totalCatchupPending}
                                </span>
                            )}
                            {weeklySummary.totalMissedSessions > 0 && (
                                <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-500 border border-rose-500/30 flex items-center gap-1">
                                    <AlertTriangle size={9} /> {weeklySummary.totalMissedSessions} ratée(s)
                                </span>
                            )}
                            {bestHabitStreak.streak > 0 && (
                                <HabitStreakBadge
                                    streak={bestHabitStreak.streak}
                                    catchup={bestHabitStreak.catchup}
                                    prefix="Top"
                                    size="xs"
                                />
                            )}
                            <button
                                type="button"
                                onClick={() => setView && setView('habits')}
                                className="text-[10px] font-mono font-bold text-zinc-500 hover:text-zinc-900 dark:hover:text-white px-1.5 py-0.5 rounded hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors"
                            >
                                Détails →
                            </button>
                        </div>
                    </div>

                    <div className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-900 rounded-full overflow-hidden flex">
                        <div
                            className="h-full bg-zinc-900 dark:bg-white transition-all duration-500"
                            style={{ width: `${weeklySummary.percent}%` }}
                        />
                        {weeklySummary.missedPercent > 0 && (
                            <div
                                className="h-full bg-rose-500 transition-all duration-500"
                                style={{ width: `${weeklySummary.missedPercent}%` }}
                            />
                        )}
                    </div>

                    {weeklySummary.missedItems.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {weeklySummary.missedItems.slice(0, 3).map(m => (
                                <span key={m.id} className="text-[10px] font-mono text-rose-500 bg-rose-500/10 border border-rose-500/20 px-2 py-0.5 rounded">
                                    Raté : {m.name} ({m.labels.join(', ')})
                                </span>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* CARTE ROUTINE DU JOUR */}
            {todayHabits.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-5 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 opacity-60">
                    <Coffee size={20} className="text-zinc-400 mb-1.5" />
                    <span className="text-[10px] font-mono font-bold text-zinc-500 uppercase tracking-widest">Repos aujourd'hui</span>
                </div>
            ) : (
                <div
                    onClick={() => setIsFocusModalOpen(true)}
                    className={`group cursor-pointer relative overflow-hidden rounded-xl border p-4 transition-all duration-200 flex items-center justify-between
                    ${isAllDone
                            ? 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200/60 dark:border-zinc-800/60 opacity-75'
                            : 'bg-white dark:bg-[#141416] border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                        }`}
                >
                    <div className="flex items-center gap-4 relative z-10">
                        <div className={`w-11 h-11 rounded-lg flex items-center justify-center transition-colors border
                            ${isAllDone ? 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-400' : 'bg-zinc-900 dark:bg-white border-zinc-900 dark:border-white text-white dark:text-[#09090b]'}
                        `}>
                            {isAllDone ? <Check size={18} strokeWidth={3} /> : <Activity size={18} strokeWidth={2.5} />}
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h3 className={`font-semibold text-sm tracking-tight ${isAllDone ? 'text-zinc-500' : 'text-zinc-900 dark:text-white'}`}>
                                    {isAllDone ? "Routine terminée" : "Routine du jour"}
                                </h3>
                                {catchupTodayCount > 0 && !isAllDone && (
                                    <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 border border-amber-500/30">
                                        {catchupTodayCount} rattrapage
                                    </span>
                                )}
                            </div>
                            <p className="text-[11px] font-mono text-zinc-500 uppercase tracking-wider mt-0.5">
                                {completedHabits.length} / {todayHabits.length}
                            </p>
                        </div>
                    </div>

                    <div className="relative z-10 flex items-center gap-2">
                        <span className={`text-xs font-medium ${isAllDone ? 'text-zinc-500' : 'text-zinc-900 dark:text-white'} opacity-0 group-hover:opacity-100 transition-opacity translate-x-2 group-hover:translate-x-0 hidden sm:block`}>
                            {isAllDone ? "Voir" : "Commencer"}
                        </span>
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors border border-zinc-200 dark:border-zinc-800
                            ${isAllDone ? 'bg-zinc-100 dark:bg-zinc-900 text-zinc-400' : 'bg-zinc-100 dark:bg-zinc-900 group-hover:bg-zinc-900 group-hover:text-white dark:group-hover:bg-white dark:group-hover:text-[#09090b]'}
                        `}>
                            <ChevronRight size={15} strokeWidth={2.5} />
                        </div>
                    </div>
                </div>
            )}

            {isFocusModalOpen && (
                <RoutineFocusModal
                    habits={todayHabits}
                    updateHabit={updateHabit}
                    onClose={() => setIsFocusModalOpen(false)}
                    globalStartDate={globalStartDate}
                />
            )}

            {tomorrowHabits.length > 0 && (
                <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800">
                    <h4 className="text-[10px] font-mono font-semibold text-zinc-500 uppercase tracking-widest mb-2 flex items-center gap-2">
                        Prévu demain
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                        {tomorrowHabits.map(h => {
                            const cMeta = getHabitColorMeta(h);
                            return (
                                <div key={h.id} className={`flex items-center gap-1.5 px-2.5 py-1 bg-white dark:bg-[#141416] rounded-md border border-zinc-200 dark:border-zinc-800 ${cMeta ? cMeta.borderLeftCls : ''}`}>
                                    {cMeta && <span className={`w-2 h-2 rounded-full shrink-0 ${cMeta.dotCls}`} title={cMeta.label} />}
                                    <DynamicIcon name={h.icon} size={12} className="text-zinc-500" />
                                    <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300">{h.name}</span>
                                    {h._isCatchupTomorrow && (
                                        <span className="text-[8px] font-mono font-bold uppercase px-1 py-0.5 rounded bg-amber-500/15 text-amber-500">Ratt.</span>
                                    )}
                                    {getHabitImportance(h) > 1 && (
                                        <span className="text-[9px] font-mono font-bold text-zinc-500 ml-0.5">x{getHabitImportance(h)}</span>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
};

// --- NOUVEAU COMPOSANT PREMIUM CHART (Graphique Lissé avec Prévision) ---
const PremiumChart = ({ data, height = 80 }) => {
    if (!data || !data.past || !data.future) return null;
    const allPoints = [...data.past, data.current, ...data.future];
    if (allPoints.length < 2) return null;

    let min = Math.min(...allPoints);
    let max = Math.max(...allPoints);
    // Petit padding visuel pour éviter de toucher les bords
    if (min === max) { min -= 10; max += 10; }

    const range = max - min;
    const width = 200;

    // Ratio visuel : 60% pour le passé (plus aéré), 40% pour le futur (compressé comme demandé)
    const pastWidthRatio = 0.6;

    // Fonction Y inversée (0 est en haut du SVG) avec padding de 10px
    const getY = (val) => height - 5 - ((val - min) / range) * (height - 10);

    const pastLength = data.past.length;
    const futureLength = data.future.length;

    // Calcul des coordonnées pour la partie Passé (Solide)
    const pastPointsStr = data.past.map((val, i) => {
        const x = (i / pastLength) * (width * pastWidthRatio);
        return `${x},${getY(val)}`;
    }).join(' ') + ` ${width * pastWidthRatio},${getY(data.current)}`;

    // Calcul des coordonnées pour la partie Future (Pointillée)
    const futurePointsStr = `${width * pastWidthRatio},${getY(data.current)} ` + data.future.map((val, i) => {
        const x = (width * pastWidthRatio) + ((i + 1) / futureLength) * (width * (1 - pastWidthRatio));
        return `${x},${getY(val)}`;
    }).join(' ');

    const todayX = width * pastWidthRatio;
    const todayY = getY(data.current);

    const gradientId = "premium-grad-" + Math.random().toString(36).substr(2, 9);
    // Le polygone de remplissage s'arrête exactement à "Aujourd'hui"
    const fillPolygon = `0,${height} ${pastPointsStr} ${todayX},${height}`;

    return (
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full overflow-visible text-zinc-900 dark:text-white" preserveAspectRatio="none">
            <defs>
                <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="currentColor" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
            </defs>

            {/* Remplissage uniquement sous la courbe passée */}
            <polygon points={fillPolygon} fill={`url(#${gradientId})`} />

            {/* Ligne du 0€ si on passe en négatif (repère visuel discret) */}
            {min < 0 && max > 0 && (
                <line x1="0" y1={getY(0)} x2={width} y2={getY(0)} stroke="currentColor" className="text-zinc-300 dark:text-zinc-700" strokeWidth="0.5" strokeDasharray="2" opacity="0.8" />
            )}

            {/* Ligne Verticale "Aujourd'hui" */}
            <line x1={todayX} y1="0" x2={todayX} y2={height} stroke="currentColor" className="text-zinc-400/40 dark:text-zinc-600/60" strokeWidth="1" strokeDasharray="2 2" />

            {/* Courbe Future (Prévision) - Compressée, Pointillée, Teinte différente */}
            <polyline fill="none" stroke="currentColor" className="text-zinc-400 dark:text-zinc-600" strokeWidth="1.5" strokeDasharray="3 3" points={futurePointsStr} vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />

            {/* Courbe Passée (Réel) - Solide et lisse */}
            <polyline fill="none" stroke="currentColor" strokeWidth="2" points={pastPointsStr} vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />

            {/* Marqueur "Aujourd'hui" */}
            <circle cx={todayX} cy={todayY} r="3" className="fill-white dark:fill-[#09090b] stroke-zinc-900 dark:stroke-white" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            <circle cx={todayX} cy={todayY} r="1.5" className="fill-zinc-900 dark:fill-white" vectorEffect="non-scaling-stroke" />
        </svg>
    );
};

export default function Dashboard({ data, updateData, setView }) {
    const [dashboardFilter, setDashboardFilter] = useState('total');
    const [focusedProjectId, setFocusedProjectId] = useState(null);
    const [copiedDashNoteId, setCopiedDashNoteId] = useState(null);
    const [quickModal, setQuickModal] = useState(null); // 'finance' | 'todo' | 'note' | 'event' | null
    const [reschedulingOpUid, setReschedulingOpUid] = useState(null);
    const [reschedulingOpDate, setReschedulingOpDate] = useState('');
    const [dashFeedback, setDashFeedback] = useState('');
    const [actionTodoTab, setActionTodoTab] = useState('all'); // 'all' | 'due' | 'high'
    const [isGridEditMode, setIsGridEditMode] = useState(false);
    const [isGridModalOpen, setIsGridModalOpen] = useState(false);
    const [isRoutinesWeekModalOpen, setIsRoutinesWeekModalOpen] = useState(false);
    const [draggedWidgetId, setDraggedWidgetId] = useState(null);
    const [dragOverWidgetId, setDragOverWidgetId] = useState(null);

    const mergedSettings = { ...(data?.profile?.settings || {}), ...(data?.settings || {}) };
    const dashboardLayout = normalizeDashboardLayout(mergedSettings);

    useEffect(() => {
        const onKey = (e) => {
            if (e.key !== 'Escape' || e.defaultPrevented) return;
            if (isRoutinesWeekModalOpen) return;
            if (isGridModalOpen) {
                e.preventDefault();
                setIsGridModalOpen(false);
                return;
            }
            if (reschedulingOpUid) {
                e.preventDefault();
                setReschedulingOpUid(null);
                return;
            }
            if (isGridEditMode && !quickModal && !focusedProjectId) {
                setIsGridEditMode(false);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isRoutinesWeekModalOpen, isGridModalOpen, reschedulingOpUid, isGridEditMode, quickModal, focusedProjectId]);

    const saveDashboardLayout = (nextLayout) => {
        const nextSettings = applyDashboardLayoutToSettings(mergedSettings, nextLayout);
        updateData({
            ...data,
            settings: nextSettings,
            profile: { ...(data?.profile || {}), settings: nextSettings },
        });
    };

    const showFeedback = (msg) => {
        setDashFeedback(msg);
        setTimeout(() => setDashFeedback(prev => (prev === msg ? '' : prev)), 2500);
    };

    const isPrivacyMode = mergedSettings.privacyMode || false;
    const togglePrivacyMode = () => {
        const nextSettings = { ...mergedSettings, privacyMode: !isPrivacyMode };
        updateData({
            ...data,
            settings: nextSettings,
            profile: { ...(data?.profile || {}), settings: nextSettings },
        });
    };

    // SÉCURISATION DES DONNÉES
    const todos = Array.isArray(data.todos) ? data.todos : [];
    const projects = Array.isArray(data.projects) ? data.projects : [];
    const notes = Array.isArray(data.notes) ? data.notes : [];
    const habits = Array.isArray(data.habits) ? data.habits : [];

    const budget = data.budget || {};
    const transactions = Array.isArray(budget.transactions) ? budget.transactions : [];
    const scheduled = Array.isArray(budget.scheduled) ? budget.scheduled : [];
    const recurring = Array.isArray(budget.recurring) ? budget.recurring : [];
    const accounts = Array.isArray(budget.accounts) ? budget.accounts : [];

    const labels = data.customLabels || {};

    // --- FILTRES ---
    const validAccountIds = new Set(accounts.map(a => String(a.id)));

    const isRelevantItem = (item) => {
        const hiddenAccounts = data.profile?.settings?.hidden_accounts || [];
        const accId = String(item.accountId || item.account_id || '');
        const targetId = String(item.targetAccountId || item.target_account_id || '');

        if (!validAccountIds.has(accId)) return false;

        if (dashboardFilter === 'total') {
            return !hiddenAccounts.includes(accId) && (!targetId || !hiddenAccounts.includes(targetId));
        }
        return accId === String(dashboardFilter) || targetId === String(dashboardFilter);
    };

    // --- AUTO-REPAIR HABITS HISTORY IN DASHBOARD ---
    useEffect(() => {
        const repairHabits = async () => {
            if (!habits || habits.length === 0) return;
            try {
                // Fetch recent logs
                const d = new Date(); d.setDate(d.getDate() - 365);
                const year = d.getFullYear(); const month = String(d.getMonth() + 1).padStart(2, '0'); const day = String(d.getDate()).padStart(2, '0');
                const dStr = `${year}-${month}-${day}`;

                const { data: logs } = await supabase.from('habit_logs').select('habit_id, date').gte('date', dStr);
                if (!logs) return;

                const logsByHabit = {};
                for (const lg of logs) {
                    if (!logsByHabit[lg.habit_id]) logsByHabit[lg.habit_id] = [];
                    logsByHabit[lg.habit_id].push(lg.date);
                }

                let repaired = false;
                const syncedHabs = habits.map(h => {
                    const existing = h.history || [];
                    const logged = logsByHabit[h.id] || [];
                    const merged = [...new Set([...existing, ...logged])];
                    if (merged.length !== existing.length) {
                        repaired = true;
                        // Background update in DB
                        supabase.from('habits').update({ history: merged }).eq('id', h.id).then();
                        return { ...h, history: merged };
                    }
                    return h;
                });

                if (repaired && updateData) {
                    updateData({ ...data, habits: syncedHabs });
                }
            } catch (e) { console.error("Dashboard habit repair error:", e); }
        };
        repairHabits();
    }, [habits.length]); // Only run when habits count changes to avoid infinite loops if data changes

    const getFinancialImpact = (item) => {
        const amount = parseFloat(item.amount || 0);
        const type = item.type;
        const accId = String(item.accountId || item.account_id);
        const targetId = String(item.targetAccountId || item.target_account_id);

        if (dashboardFilter === 'total') {
            if (type === 'income') return amount;
            if (type === 'expense') return -amount;
            if (type === 'transfer') return 0;
            return -amount;
        }
        if (type === 'transfer') {
            if (targetId === String(dashboardFilter)) return amount;
            if (accId === String(dashboardFilter)) return -amount;
            return 0;
        }
        if (type === 'income') return amount;
        return -amount;
    };

    const budgetConfig = normalizeBudgetConfig({ ...(data?.profile?.settings || {}), ...(data?.settings || {}) });
    const dashAccountFilter = dashboardFilter === 'total' ? 'ALL' : dashboardFilter;
    const todayEngineISO = getTodayISO();
    const currentBalance = calculateTotalBalance(accounts, transactions, budgetConfig.hiddenAccounts, dashAccountFilter, todayEngineISO);

    const renderAmount = (val, withSign = false) => {
        if (isPrivacyMode) return '**** €';
        const formatted = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Math.abs(val));
        if (withSign) {
            if (val > 0) return '+' + formatted;
            if (val < 0) return '-' + formatted;
            return formatted;
        }
        return (val < 0 ? '-' : '') + formatted;
    };

    const getProjectedEndOfMonth = () => {
        const [y, m] = todayEngineISO.split('-').map(Number);
        const endOfMonthISO = toISODate(new Date(y, m, 0));
        const flows = getSimulatedFutureFlows(
            scheduled,
            recurring,
            budgetConfig.recurringMeta,
            accounts,
            budgetConfig.hiddenAccounts,
            addDaysISO(todayEngineISO, 1),
            endOfMonthISO,
            dashAccountFilter
        );
        let projected = currentBalance;
        flows.forEach(f => { projected += f.impact; });
        return Math.round(projected * 100) / 100;
    };
    const projectedBalance = getProjectedEndOfMonth();
    const balanceDiff = projectedBalance - currentBalance;

    // --- ALGORITHME DU GRAPHIQUE PREMIUM (30J PASSÉ + AUJOURD'HUI + 30J FUTUR) ---
    const getPremiumSparklineData = () => {
        try {
            const pts = buildDashboardSeries(
                accounts,
                transactions,
                scheduled,
                recurring,
                budgetConfig.recurringMeta,
                budgetConfig.hiddenAccounts,
                30,
                dashAccountFilter
            );
            const past = pts.slice(0, 30).map(p => Number(p.value.toFixed(2)));
            const current = pts[30] ? Number(pts[30].value.toFixed(2)) : Number(currentBalance.toFixed(2));
            const future = pts.slice(31).map(p => Number(p.value.toFixed(2)));
            return { past, current, future };
        } catch (e) {
            return { past: [0], current: 0, future: [0] };
        }
    };

    const premiumData = getPremiumSparklineData();
    // On extrait le solde final simulé à J+30
    const forecast30Days = premiumData.future[premiumData.future.length - 1] || currentBalance;

    const upcomingEventsAll = (() => {
        try {
            const events = [];
            const accNameMap = new Map(accounts.map(a => [String(a.id), a.name]));
            scheduled.forEach(s => {
                if (s.status !== 'pending') return;
                if (!isRelevantItem(s)) return;
                const dISO = toISODate(s.date);
                const srcId = String(s.accountId || s.account_id || '');
                const dstId = String(s.targetAccountId || s.target_account_id || '');
                events.push({
                    uid: `s-${s.id}`,
                    id: s.id,
                    source: 'PLANIFIÉ',
                    dateISO: dISO,
                    isOverdue: dISO < todayEngineISO,
                    isToday: dISO === todayEngineISO,
                    amount: Number(s.amount || 0),
                    description: s.description || 'Opération planifiée',
                    type: s.type,
                    accountLabel: s.type === 'transfer' && dstId
                        ? `${accNameMap.get(srcId) || 'Source'} → ${accNameMap.get(dstId) || 'Cible'}`
                        : (accNameMap.get(srcId) || ''),
                    data: s,
                });
            });
            recurring.forEach(r => {
                const meta = budgetConfig.recurringMeta?.[r.id] || {};
                if (meta.paused) return;
                if (!isRelevantItem(r)) return;
                const dISO = toISODate(r.nextDueDate || r.next_due_date || todayEngineISO);
                const endISO = (r.endDate || r.end_date) ? toISODate(r.endDate || r.end_date) : null;
                if (endISO && dISO > endISO) return;
                const srcId = String(r.accountId || r.account_id || '');
                const dstId = String(r.targetAccountId || r.target_account_id || '');
                events.push({
                    uid: `r-${r.id}`,
                    id: r.id,
                    source: 'RÉCURRENT',
                    dateISO: dISO,
                    isOverdue: dISO < todayEngineISO,
                    isToday: dISO === todayEngineISO,
                    amount: Number(r.amount || 0),
                    description: r.description || 'Opération récurrente',
                    type: r.type,
                    accountLabel: r.type === 'transfer' && dstId
                        ? `${accNameMap.get(srcId) || 'Source'} → ${accNameMap.get(dstId) || 'Cible'}`
                        : (accNameMap.get(srcId) || ''),
                    data: r,
                });
            });
            return events.sort((a, b) => a.dateISO.localeCompare(b.dateISO));
        } catch (e) {
            return [];
        }
    })();

    const handleValidateUpcomingOp = (op, e) => {
        if (e) e.stopPropagation();
        const res = executeFutureBudgetOperation({
            item: { id: op.id, source: op.source, amount: op.amount, date: op.dateISO },
            data,
            targetDateISO: todayEngineISO,
        });
        if (!res) {
            showFeedback('Impossible de valider cette opération (compte indisponible ou déjà traitée).');
            return;
        }
        updateData(res.nextData, res.dbReqs);
        showFeedback(`Opération validée : ${op.description}`);
    };

    const handlePostponeUpcomingOp = (op, newDateISO, e) => {
        if (e) e.stopPropagation();
        const res = rescheduleFutureBudgetOperation({
            item: { id: op.id, source: op.source },
            data,
            newDateISO,
        });
        if (!res) {
            showFeedback('Impossible de décaler cette opération.');
            return;
        }
        setReschedulingOpUid(null);
        updateData(res.nextData, res.dbReqs);
        showFeedback(`Échéance décalée au ${newDateISO.split('-').reverse().join('/')}`);
    };

    const getNextCalendarEvents = () => {
        try {
            const now = new Date(); const today = new Date(); today.setHours(0, 0, 0, 0);
            const validEvents = (data.calendar_events || []).filter(e => {
                const isOwner = e.user_id === data.profile?.id;
                const isDeclined = (e.my_status || e.status) === 'declined';
                return isOwner || !isDeclined;
            });
            const calEvents = validEvents.map(e => ({ id: e.id, title: e.title, start_time: e.start_time, is_todo: false, is_all_day: e.is_all_day }));
            return calEvents.filter(e => {
                const evtDate = new Date(e.start_time);
                if (e.is_all_day) return evtDate >= today;
                return evtDate > now;
            }).sort((a, b) => new Date(a.start_time) - new Date(b.start_time)).slice(0, 4);
        } catch (e) { return []; }
    };
    const nextCalendarEvents = getNextCalendarEvents();

    const getDayCounterLabel = (dateStr) => {
        const today = new Date(); today.setHours(0, 0, 0, 0);
        const target = new Date(dateStr); target.setHours(0, 0, 0, 0);
        const diffTime = target - today;
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        if (diffDays === 0) return { text: 'Auj.', color: 'text-[#09090b] bg-white border border-zinc-200' };
        if (diffDays === 1) return { text: 'Demain', color: 'text-zinc-200 bg-zinc-800 border border-zinc-700' };
        if (diffDays < 0) return { text: 'Passé', color: 'text-zinc-500 bg-zinc-900 border border-zinc-800' };
        return { text: `J-${diffDays}`, color: 'text-zinc-300 bg-zinc-900 border border-zinc-800' };
    };

    const currentUserId = data.profile?.id;
    const currentEmail = (data.profile?.email || '').trim().toLowerCase();

    const accessibleTodoListMap = (() => {
        const shares = Array.isArray(data.todo_list_shares) ? data.todo_list_shares : [];
        const myShareIds = new Set(
            shares
                .filter(s => s.user_email?.trim().toLowerCase() === currentEmail)
                .map(s => String(s.list_id))
        );
        const map = new Map();
        map.set('default', { id: 'default', name: 'To-Do', isShared: false });
        (Array.isArray(data.todoLists) ? data.todoLists : []).forEach(l => {
            if (!l || l.id === 'default') return;
            const isOwn = !l.user_id || !currentUserId || l.user_id === currentUserId;
            const isInvited = myShareIds.has(String(l.id));
            if (isOwn || isInvited) {
                const isShared = !isOwn || shares.some(s => String(s.list_id) === String(l.id));
                map.set(String(l.id), { id: l.id, name: l.name || 'Liste', isShared });
            }
        });
        return map;
    })();

    const toggleTodo = (id) => {
        const target = todos.find(t => t.id === id);
        if (!target) return;
        const lid = String(target.listId || target.list_id || 'default');
        const nextCompleted = !target.completed;
        const nextStatus = nextCompleted ? 'done' : 'todo';
        const newTodos = todos.map(t => t.id === id ? { ...t, completed: nextCompleted, status: nextStatus } : t);
        updateData(
            { ...data, todos: newTodos },
            { table: 'todos', id, data: { completed: nextCompleted, status: nextStatus }, action: 'update', expected_list_id: lid }
        );
    };

    const postponeTodo = (todo, days, e) => {
        if (e) e.stopPropagation();
        if (!todo) return;
        const lid = String(todo.listId || todo.list_id || 'default');
        if (lid === 'default' && todo.user_id && currentUserId && todo.user_id !== currentUserId) return;
        if (!accessibleTodoListMap.has(lid)) {
            showFeedback("Cette liste partagée n'est plus accessible.");
            return;
        }
        const targetISO = addDaysISO(todayEngineISO, days);
        const patch = {};
        if (todo.deadline) {
            patch.deadline = targetISO;
            if (todo.scheduled_date && String(todo.scheduled_date).slice(0, 10) <= todayEngineISO) {
                const timeSuffix = String(todo.scheduled_date).includes('T')
                    ? `T${String(todo.scheduled_date).split('T')[1]}`
                    : '';
                patch.scheduled_date = `${targetISO}${timeSuffix}`;
            }
        } else if (todo.scheduled_date) {
            const timeSuffix = String(todo.scheduled_date).includes('T')
                ? `T${String(todo.scheduled_date).split('T')[1]}`
                : '';
            patch.scheduled_date = `${targetISO}${timeSuffix}`;
        } else {
            patch.deadline = targetISO;
        }
        const newTodos = todos.map(t => (t.id === todo.id ? { ...t, ...patch } : t));
        updateData(
            { ...data, todos: newTodos },
            { table: 'todos', id: todo.id, action: 'update', data: patch, expected_list_id: lid }
        );
        showFeedback(`Tâche reportée au ${targetISO.split('-').reverse().join('/')}`);
    };

    const updateHabit = (updatedHabit) => {
        const newHabits = habits.map(h => h.id === updatedHabit.id ? updatedHabit : h);
        updateData({ ...data, habits: newHabits }, { table: 'habits', id: updatedHabit.id, action: 'update', data: { history: updatedHabit.history, streak: updatedHabit.streak } });
    };

    const projectBudgetHeadroom = useMemo(
        () =>
            computeProjectBudgetHeadroom({
                accounts,
                transactions,
                budgetPlanner: data.budget?.planner || {},
                settings: mergedSettings,
            }),
        [accounts, transactions, data.budget?.planner, mergedSettings]
    );

    const getAccountBalanceForProject = (accId) => projectBudgetHeadroom.getProjectAccountBalance(accId);
    const availableForProjectsGlobal = projectBudgetHeadroom.availableForProjectsGlobal;

    const pinnedPlannerCards = useMemo(() => {
        const pinnedIds = budgetConfig.pinnedPlannerIds || [];
        if (pinnedIds.length === 0) return [];
        const plannerItems = Array.isArray(budget?.planner?.items) ? budget.planner.items : [];
        if (plannerItems.length === 0) return [];
        const state = computePlannerItemsState({
            accounts,
            transactions,
            scheduled,
            recurring,
            plannerItems,
            safetyBases: budget?.planner?.safetyBases || {},
            budgetConfig,
            plannerCategories: mergedSettings?.plannerCategories || {},
            accountFilter: 'ALL',
            includeSim: false,
            todayISO: todayEngineISO,
        });
        const cardById = new Map(state.cards.map(c => [String(c.item.id), c]));
        return pinnedIds.map(id => cardById.get(String(id))).filter(Boolean);
    }, [accounts, transactions, scheduled, recurring, budget?.planner, budgetConfig, mergedSettings?.plannerCategories, todayEngineISO]);

    const unpinPlannerItem = (itemId) => {
        const idStr = String(itemId);
        const nextPinned = (budgetConfig.pinnedPlannerIds || []).filter(p => String(p) !== idStr);
        const nextSettings = { ...mergedSettings, pinnedPlannerIds: nextPinned };
        updateData(
            {
                ...data,
                settings: nextSettings,
                profile: { ...(data?.profile || {}), settings: nextSettings },
            },
            currentUserId ? { table: 'profiles', id: currentUserId, data: { settings: nextSettings }, action: 'update' } : null
        );
    };

    const accountShares = Array.isArray(data.account_shares) ? data.account_shares : [];
    const projectShares = Array.isArray(data.project_shares) ? data.project_shares : [];
    const visibleProjects = projects.filter(p => hasProjectAccess({ project: p, currentUserId, currentEmail, projectShares }));
    const focusedProject = visibleProjects.find(p => String(p.id) === String(focusedProjectId)) || null;

    const priorityWeight = { Haute: 3, Moyenne: 2, Basse: 1, high: 3, medium: 2, low: 1, none: 0 };
    const allActiveProjects = [...visibleProjects.filter(p => !['Terminé', 'done', 'En pause', 'on_hold'].includes(p.status))].sort((a, b) => {
        const diffP = (priorityWeight[b.priority] || 0) - (priorityWeight[a.priority] || 0);
        if (diffP !== 0) return diffP;
        if (a.deadline && b.deadline) return new Date(`${a.deadline}T00:00:00`) - new Date(`${b.deadline}T00:00:00`);
        if (a.deadline) return -1;
        if (b.deadline) return 1;
        return 0;
    });
    const activeProjects = allActiveProjects.slice(0, 4);

    const handleAutoFocus = () => {
        if (allActiveProjects.length === 0) return;
        setFocusedProjectId(allActiveProjects[0].id);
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

    const updateProjectFromFocus = (updatedProject, partialDbPatch = null) => {
        const dbPatch = partialDbPatch || mapProjectForDB(updatedProject);
        updateData(
            (prev) => ({
                ...prev,
                projects: (prev?.projects || []).map(p => (String(p.id) === String(updatedProject.id) ? updatedProject : p))
            }),
            { table: 'projects', id: updatedProject.id, action: 'update', data: dbPatch }
        );
    };

    const handleQuickProjectTransaction = (project, { accountId, type, amount, description }) => {
        if (!project || !accountId) return;
        const accAccess = canAccessProjectLinkedAccount({
            project,
            accounts,
            accountShares,
            currentUserId,
            currentEmail,
        });
        if (!accAccess.hasAccountAccess || !accAccess.linkedAccount) return;
        const parsedAmt = parseFloat(String(amount).replace(',', '.'));
        if (!parsedAmt || parsedAmt <= 0) return;

        const newTx = {
            id: Date.now(),
            amount: parsedAmt,
            type: type === 'income' ? 'income' : 'expense',
            description: String(description || `${type === 'income' ? 'Apport' : 'Dépense'} — ${project.title}`).trim(),
            date: new Date().toISOString(),
            accountId,
            archived: false,
            category: 'autre',
        };

        updateData(
            (prev) => ({
                ...prev,
                budget: {
                    ...(prev?.budget || {}),
                    transactions: [newTx, ...(prev?.budget?.transactions || [])],
                },
            }),
            {
                table: 'transactions',
                action: 'insert',
                data: { ...newTx, account_id: accountId },
            }
        );
    };

    const completeNextProjectStep = (project, nextStep, e) => {
        e.stopPropagation();
        if (!nextStep) return;
        const updatedObjectives = toggleProjectStepInObjectives(project.objectives || [], {
            objId: nextStep.objId,
            subId: nextStep.subId,
        });
        const totalProg = calculateProjectProgress(updatedObjectives);
        updateProjectFromFocus(
            { ...project, objectives: updatedObjectives, progress: totalProg },
            { objectives: updatedObjectives, progress: totalProg }
        );
    };

    const DASH_NOTE_COLORS = {
        'bg-gray-100': { dot: 'bg-zinc-400', leftBorder: 'border-l-zinc-400 dark:border-l-zinc-500' },
        'bg-yellow-100': { dot: 'bg-amber-500', leftBorder: 'border-l-amber-500' },
        'bg-blue-100': { dot: 'bg-sky-500', leftBorder: 'border-l-sky-500' },
        'bg-green-100': { dot: 'bg-emerald-500', leftBorder: 'border-l-emerald-500' },
        'bg-red-100': { dot: 'bg-rose-500', leftBorder: 'border-l-rose-500' },
        'bg-purple-100': { dot: 'bg-violet-500', leftBorder: 'border-l-violet-500' },
    };

    const ownNotes = notes.filter(n => n && (!n.user_id || !currentUserId || n.user_id === currentUserId));
    const pinnedNotes = ownNotes.filter(n => n.isPinned).slice(0, 4);
    const dashboardNotes = pinnedNotes.length > 0 ? pinnedNotes : ownNotes.slice(0, 2);
    const hasNotesContent = ownNotes.length > 0 || Boolean((data.mainNote || '').trim());

    const openNoteInModule = (noteId) => {
        if (noteId) {
            try {
                localStorage.setItem('pendingDeepLink', JSON.stringify({ type: 'note', itemId: noteId, timestamp: Date.now() }));
            } catch (_) { }
        }
        setView('notes');
    };

    const toggleDashNotePin = (note, e) => {
        e.stopPropagation();
        const nextPinned = !note.isPinned;
        const nextNotes = notes.map(n => (n.id === note.id ? { ...n, isPinned: nextPinned } : n));
        updateData(
            { ...data, notes: nextNotes },
            { table: 'notes', id: note.id, action: 'update', data: { is_pinned: nextPinned } }
        );
    };

    const copyDashNote = (note, e) => {
        e.stopPropagation();
        if (!navigator.clipboard) return;
        navigator.clipboard.writeText(`${note.title || ''}\n\n${note.content || ''}`).then(() => {
            setCopiedDashNoteId(note.id);
            setTimeout(() => setCopiedDashNoteId(prev => (prev === note.id ? null : prev)), 1500);
        });
    };

    const togglePinnedNoteChecklist = (note, lineIndex, e) => {
        e.stopPropagation();
        const lines = (note.content || '').split('\n');
        const line = lines[lineIndex];
        if (line === undefined) return;
        const m = line.match(/^(\s*(?:[-*]\s+)?)\[( |x|X)\]\s+(.*)$/);
        if (!m) return;
        const nextMark = m[2].toLowerCase() === 'x' ? ' ' : 'x';
        lines[lineIndex] = `${m[1] || '- '}[${nextMark}] ${m[3]}`;
        const nextContent = lines.join('\n');
        const nextNotes = notes.map(n => (n.id === note.id ? { ...n, content: nextContent } : n));
        updateData(
            { ...data, notes: nextNotes },
            { table: 'notes', id: note.id, action: 'update', data: { content: nextContent } }
        );
    };

    const tomorrowISO = addDaysISO(todayEngineISO, 1);
    const enrichedTodos = todos
        .filter(t => {
            if (!t || isTodoCompleted(t)) return false;
            const lid = String(t.listId || t.list_id || 'default');
            if (lid === 'default' && t.user_id && currentUserId && t.user_id !== currentUserId) return false;
            return accessibleTodoListMap.has(lid);
        })
        .map(t => {
            const lid = String(t.listId || t.list_id || 'default');
            const listMeta = accessibleTodoListMap.get(lid) || { id: 'default', name: 'To-Do', isShared: false };
            const deadlineISO = t.deadline ? toISODate(t.deadline) : null;
            const schedISO = t.scheduled_date ? toISODate(t.scheduled_date) : null;
            const effectiveDueISO = deadlineISO || schedISO;
            const isOverdue = Boolean(effectiveDueISO && effectiveDueISO < todayEngineISO);
            const isDueToday = Boolean(effectiveDueISO && effectiveDueISO === todayEngineISO);
            const isHigh = t.priority === 'high' || t.priority === 'warm';
            let overdueDays = 0;
            if (isOverdue && effectiveDueISO) {
                const a = new Date(`${todayEngineISO}T00:00:00`);
                const b = new Date(`${effectiveDueISO}T00:00:00`);
                overdueDays = Math.max(1, Math.round((a - b) / 86400000));
            }
            return { ...t, lid, listMeta, deadlineISO, schedISO, effectiveDueISO, isOverdue, isDueToday, isHigh, overdueDays };
        })
        .filter(t => t.isOverdue || t.isDueToday || t.isHigh)
        .sort((a, b) => {
            if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
            if (a.isOverdue && b.isOverdue && a.effectiveDueISO !== b.effectiveDueISO) {
                return a.effectiveDueISO.localeCompare(b.effectiveDueISO);
            }
            if (a.isDueToday !== b.isDueToday) return a.isDueToday ? -1 : 1;
            const rank = { high: 3, warm: 3, medium: 2, low: 1 };
            const rDiff = (rank[b.priority] || 2) - (rank[a.priority] || 2);
            if (rDiff !== 0) return rDiff;
            if ((a.status === 'doing') !== (b.status === 'doing')) return a.status === 'doing' ? -1 : 1;
            return Number(b.id) - Number(a.id);
        });

    const overdueTodoCount = enrichedTodos.filter(t => t.isOverdue).length;
    const dueTodoList = enrichedTodos.filter(t => t.isOverdue || t.isDueToday);
    const highTodoList = enrichedTodos.filter(t => t.isHigh);
    const filteredActionTodos = actionTodoTab === 'due'
        ? dueTodoList
        : actionTodoTab === 'high'
            ? highTodoList
            : enrichedTodos;

    const todayDate = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const visibleGridWidgets = dashboardLayout.filter(w => w.visible);
    const hiddenGridWidgets = dashboardLayout.filter(w => !w.visible);

    const moveGridWidget = (widgetId, dir) => {
        const idx = dashboardLayout.findIndex(w => w.id === widgetId);
        if (idx === -1) return;
        let target = idx + dir;
        while (target >= 0 && target < dashboardLayout.length && !dashboardLayout[target].visible) {
            target += dir;
        }
        if (target < 0 || target >= dashboardLayout.length) return;
        const copy = [...dashboardLayout];
        [copy[idx], copy[target]] = [copy[target], copy[idx]];
        saveDashboardLayout(copy);
    };

    const dropGridWidget = (targetId) => {
        if (!draggedWidgetId || draggedWidgetId === targetId) {
            setDraggedWidgetId(null);
            setDragOverWidgetId(null);
            return;
        }
        const fromIdx = dashboardLayout.findIndex(w => w.id === draggedWidgetId);
        const toIdx = dashboardLayout.findIndex(w => w.id === targetId);
        if (fromIdx === -1 || toIdx === -1) return;
        const copy = [...dashboardLayout];
        const [moved] = copy.splice(fromIdx, 1);
        copy.splice(toIdx, 0, moved);
        saveDashboardLayout(copy);
        setDraggedWidgetId(null);
        setDragOverWidgetId(null);
    };

    const updateGridWidgetProp = (widgetId, patch) => {
        saveDashboardLayout(dashboardLayout.map(w => (w.id === widgetId ? { ...w, ...patch } : w)));
    };

    const renderWidgetBody = (w) => {
        const pad = w.density === 'compact' ? 'p-4 md:p-5' : 'p-6';
        switch (w.id) {
            case 'solde': {
                const chartH = w.density === 'compact' ? 56 : w.density === 'expanded' ? 110 : 80;
                const chartHeightCls = w.density === 'compact' ? 'h-14' : w.density === 'expanded' ? 'h-28' : 'h-20';
                const diff30d = forecast30Days - currentBalance;
                return (
                    <div className={`bg-white dark:bg-[#111113] ${pad} rounded-2xl border border-zinc-200 dark:border-zinc-800 relative overflow-hidden flex flex-col group h-full transition-all hover:border-zinc-400 dark:hover:border-zinc-700`}>
                        <div className={`relative z-10 flex justify-between items-start ${w.density === 'compact' ? 'mb-4' : 'mb-7'}`}>
                            <div className="p-3 bg-zinc-100 dark:bg-[#09090b] rounded-xl text-zinc-900 dark:text-white border border-zinc-200 dark:border-zinc-800"><Wallet size={20} /></div>
                            <button onClick={togglePrivacyMode} className="p-2 text-zinc-400 dark:text-zinc-600 hover:text-zinc-900 dark:hover:text-white transition-all" title={isPrivacyMode ? 'Afficher les montants' : 'Masquer les montants'}>
                                {isPrivacyMode ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                        <div className="relative z-10 mb-5">
                            <h3 className={`${w.density === 'compact' ? 'text-3xl' : 'text-4xl md:text-5xl'} font-bold font-mono text-zinc-900 dark:text-white tracking-tight mb-2`}>{renderAmount(currentBalance)}</h3>
                            <p className="text-[11px] font-mono text-zinc-500 uppercase tracking-widest">TRÉSORERIE {dashboardFilter === 'total' ? 'GLOBALE' : 'COMPTE'}</p>
                            {!isPrivacyMode && (
                                <div className="mt-3 flex flex-wrap items-center gap-2">
                                    <div className="inline-flex items-center gap-2 px-3 py-1 bg-zinc-100 dark:bg-[#09090b] rounded-lg border border-zinc-200 dark:border-zinc-800">
                                        <span className="text-[10px] font-mono text-zinc-500 uppercase">Fin de mois :</span>
                                        <span className={`text-xs font-mono font-bold ${balanceDiff >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>{renderAmount(projectedBalance)}</span>
                                    </div>
                                    {w.density === 'expanded' && (
                                        <div className="inline-flex items-center gap-2 px-3 py-1 bg-zinc-100 dark:bg-[#09090b] rounded-lg border border-zinc-200 dark:border-zinc-800">
                                            <span className="text-[10px] font-mono text-zinc-500 uppercase">+30J :</span>
                                            <span className={`text-xs font-mono font-bold ${diff30d >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>{renderAmount(diff30d, true)}</span>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                        <div className="w-full mt-auto bg-zinc-50 dark:bg-[#09090b] rounded-xl p-4 border border-zinc-200 dark:border-zinc-800 relative group/chart">
                            <div className="flex justify-between items-center mb-3">
                                <span className="text-[9px] font-mono uppercase tracking-widest text-zinc-500">Passé (30J)</span>
                                <span className="text-[9px] font-mono uppercase tracking-widest text-zinc-900 dark:text-white bg-zinc-200 dark:bg-zinc-800 px-2 py-0.5 rounded">Aujourd&apos;hui</span>
                                <span className="text-[9px] font-mono uppercase tracking-widest text-zinc-500 text-right">Prévu (+30J)</span>
                            </div>
                            <div className={`${chartHeightCls} w-full`}>
                                <PremiumChart data={premiumData} height={chartH} />
                            </div>
                            {!isPrivacyMode && (
                                <div className="absolute -top-3 right-4 opacity-0 group-hover/chart:opacity-100 transition-opacity duration-200 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-[10px] font-mono font-bold px-3 py-1.5 rounded-lg shadow-xl pointer-events-none z-20">
                                    Projection 30J : <span className={forecast30Days >= currentBalance ? 'text-emerald-400 dark:text-emerald-600' : 'text-rose-400 dark:text-rose-600'}>{renderAmount(forecast30Days)}</span>
                                </div>
                            )}
                        </div>

                        {pinnedPlannerCards.length > 0 && (
                            <div className="relative z-10 mt-4 pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                                        <Pin size={11} className="text-zinc-900 dark:text-white" />
                                        {pinnedPlannerCards.length > 1 ? `Envies épinglées (${pinnedPlannerCards.length})` : 'Envie du planificateur'}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            emitDeepLink({ deepLinkType: 'budget', module: 'budget', subTab: 'planner' });
                                            setView('budget');
                                        }}
                                        className="text-[10px] font-mono font-bold text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors"
                                    >
                                        Planificateur →
                                    </button>
                                </div>

                                <div className="space-y-2">
                                    {pinnedPlannerCards.map((c) => (
                                        <div
                                            key={c.item.id}
                                            className={`p-3 rounded-xl border transition-colors ${
                                                c.isComplete
                                                    ? 'bg-emerald-500/[0.05] border-emerald-500/40'
                                                    : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800'
                                            }`}
                                        >
                                            <div className="flex items-start justify-between gap-2 mb-1.5">
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="text-xs font-mono font-bold text-zinc-900 dark:text-white truncate uppercase">
                                                            {c.item.name}
                                                        </span>
                                                        <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border shrink-0 ${
                                                            c.isComplete
                                                                ? 'border-emerald-500/40 text-emerald-500 bg-emerald-500/10'
                                                                : 'border-amber-500/40 text-amber-500 bg-amber-500/10'
                                                        }`}>
                                                            {c.pct.toFixed(0)}%
                                                        </span>
                                                    </div>
                                                    <p className="text-[10px] font-mono text-zinc-500 truncate mt-0.5">
                                                        {c.accName}
                                                        {c.estBase?.immediate
                                                            ? ' · Finançable maintenant'
                                                            : c.estBase?.date
                                                                ? ` · Prévu le ${c.estBase.date.split('-').reverse().join('/')}`
                                                                : Number.isFinite(c.estBase?.days)
                                                                    ? ` · ~${Math.ceil(c.estBase.days / 30)} mois`
                                                                    : ' · Revenus insuffisants'}
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => unpinPlannerItem(c.item.id)}
                                                    className="p-1 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors shrink-0"
                                                    title="Désépingler du Dashboard"
                                                    aria-label="Désépingler du Dashboard"
                                                >
                                                    <X size={12} />
                                                </button>
                                            </div>

                                            <div className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-900 rounded-full overflow-hidden mb-1.5">
                                                <div
                                                    className={`h-full transition-all duration-500 ${c.isComplete ? 'bg-emerald-500' : 'bg-amber-400'}`}
                                                    style={{ width: `${c.pct}%` }}
                                                />
                                            </div>

                                            <div className="flex items-center justify-between text-[10px] font-mono">
                                                <span className="text-zinc-600 dark:text-zinc-300 tabular-nums">
                                                    <strong>{renderAmount(c.allocated)}</strong> / {renderAmount(c.targetCost)}
                                                </span>
                                                <span className={`font-bold tabular-nums ${c.isComplete ? 'text-emerald-500' : 'text-rose-500'}`}>
                                                    {c.isComplete ? 'Prêt' : `Manque ${renderAmount(c.missing)}`}
                                                </span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                );
            }

            case 'operations': {
                const maxOps = w.density === 'compact' ? 3 : w.density === 'expanded' ? 8 : 5;
                const shownOps = upcomingEventsAll.slice(0, maxOps);
                const overdueOpsCount = upcomingEventsAll.filter(o => o.isOverdue).length;
                const upcomingNet30d = upcomingEventsAll
                    .filter(o => o.dateISO <= addDaysISO(todayEngineISO, 30))
                    .reduce((sum, o) => sum + getFinancialImpact(o.data), 0);

                return (
                    <div className={`bg-white dark:bg-[#111113] ${pad} rounded-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col h-full transition-all hover:border-zinc-400 dark:hover:border-zinc-700`}>
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                            <div className="flex items-center gap-2.5">
                                <div className="p-2 bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-white"><Calendar size={18} /></div>
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-base font-bold text-zinc-900 dark:text-white uppercase tracking-wider">Opérations à venir</h3>
                                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-500">
                                            {upcomingEventsAll.length}
                                        </span>
                                        {overdueOpsCount > 0 && (
                                            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded border border-rose-500/30 bg-rose-500/10 text-rose-500">
                                                {overdueOpsCount} retard
                                            </span>
                                        )}
                                    </div>
                                    {w.density === 'expanded' && !isPrivacyMode && upcomingEventsAll.length > 0 && (
                                        <p className="text-[10px] font-mono text-zinc-500 mt-0.5">
                                            Impact net 30J : <span className={upcomingNet30d >= 0 ? 'text-emerald-500 font-bold' : 'text-rose-500 font-bold'}>{renderAmount(upcomingNet30d, true)}</span>
                                        </p>
                                    )}
                                </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setQuickModal('finance')}
                                    className="p-1.5 rounded-lg bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
                                    title="Ajouter une opération"
                                >
                                    <Plus size={14} />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setView('budget')}
                                    className="px-2.5 py-1.5 bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 text-zinc-700 dark:text-zinc-300 rounded-lg text-[10px] font-mono font-bold uppercase tracking-wider"
                                >
                                    Budget
                                </button>
                            </div>
                        </div>

                        <div className="flex-1 flex flex-col gap-2.5">
                            {shownOps.length === 0 ? (
                                <div className="flex-1 flex flex-col items-center justify-center text-zinc-500 py-8 font-mono text-xs gap-2">
                                    <span className="opacity-60 tracking-widest uppercase">Tranquillité totale</span>
                                    <button
                                        type="button"
                                        onClick={() => setQuickModal('finance')}
                                        className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-[10px] font-bold text-zinc-700 dark:text-zinc-300 hover:border-zinc-400"
                                    >
                                        + Planifier une opération
                                    </button>
                                </div>
                            ) : (
                                shownOps.map((op) => {
                                    const impact = getFinancialImpact(op.data);
                                    const isNeutral = impact === 0;
                                    const isPositive = impact > 0;
                                    const baseShiftISO = op.dateISO < todayEngineISO ? todayEngineISO : op.dateISO;
                                    const formattedDate = op.dateISO.split('-').reverse().join('/');
                                    const isPickingDate = reschedulingOpUid === op.uid;

                                    return (
                                        <div key={op.uid} className="group/op flex flex-col gap-2 p-3.5 bg-zinc-50 dark:bg-[#09090b] rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 transition-all">
                                            <div className="flex items-center justify-between gap-3">
                                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                                    <div className="p-2 bg-white dark:bg-[#141416] rounded-lg text-zinc-500 dark:text-zinc-400 shrink-0 border border-zinc-200 dark:border-zinc-800">
                                                        {op.type === 'transfer' ? <ArrowRightLeft size={15} /> : op.source === 'PLANIFIÉ' ? <Calendar size={15} /> : <TrendingUp size={15} />}
                                                    </div>
                                                    <div className="min-w-0 flex-1">
                                                        <p className="font-semibold text-zinc-900 dark:text-white text-sm truncate">{op.description}</p>
                                                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-zinc-500 mt-0.5">
                                                            {op.isOverdue ? (
                                                                <span className="px-1.5 py-0.2 rounded border border-rose-500/30 bg-rose-500/10 text-rose-500 font-bold uppercase">Retard · {formattedDate}</span>
                                                            ) : op.isToday ? (
                                                                <span className="px-1.5 py-0.2 rounded border border-emerald-500/30 bg-emerald-500/10 text-emerald-500 font-bold uppercase">Aujourd&apos;hui</span>
                                                            ) : (
                                                                <span>{formattedDate}</span>
                                                            )}
                                                            <span>• {op.source === 'RÉCURRENT' ? 'RÉC.' : 'PLAN.'}</span>
                                                            {op.accountLabel && <span className="truncate max-w-[140px] text-zinc-400">• {op.accountLabel}</span>}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-2 shrink-0">
                                                    <span className={`font-mono font-bold text-sm ${isNeutral ? 'text-zinc-400' : isPositive ? 'text-emerald-500' : 'text-rose-500'}`}>
                                                        {isNeutral ? 'TRANS.' : renderAmount(impact, true)}
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Actions rapides : Valider / Décaler +1j / +7j / Date */}
                                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-200/70 dark:border-zinc-800/80">
                                                <div className="flex items-center gap-1 font-mono text-[10px]">
                                                    <button
                                                        type="button"
                                                        onClick={(e) => handleValidateUpcomingOp(op, e)}
                                                        className="px-2 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500 hover:text-white font-bold flex items-center gap-1 transition-colors"
                                                        title={op.source === 'RÉCURRENT' ? 'Valider et passer à la prochaine échéance' : 'Valider et convertir en transaction'}
                                                    >
                                                        <Check size={11} /> Valider
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => handlePostponeUpcomingOp(op, addDaysISO(baseShiftISO, 1), e)}
                                                        className="px-2 py-1 rounded-md bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400 font-bold transition-colors"
                                                        title="Décaler d'un jour"
                                                    >
                                                        +1j
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => handlePostponeUpcomingOp(op, addDaysISO(baseShiftISO, 7), e)}
                                                        className="px-2 py-1 rounded-md bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400 font-bold transition-colors"
                                                        title="Décaler d'une semaine"
                                                    >
                                                        +7j
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            if (isPickingDate) {
                                                                setReschedulingOpUid(null);
                                                            } else {
                                                                setReschedulingOpUid(op.uid);
                                                                setReschedulingOpDate(op.dateISO);
                                                            }
                                                        }}
                                                        className={`px-2 py-1 rounded-md border flex items-center gap-1 transition-colors ${isPickingDate ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-transparent font-bold' : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                                        title="Choisir une autre date"
                                                    >
                                                        <CalendarClock size={11} /> Date
                                                    </button>
                                                </div>

                                                {isPickingDate && (
                                                    <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                                                        <input
                                                            type="date"
                                                            value={reschedulingOpDate}
                                                            onChange={(e) => setReschedulingOpDate(e.target.value)}
                                                            className="px-2 py-1 rounded-md bg-white dark:bg-[#111113] border border-zinc-300 dark:border-zinc-700 text-[11px] font-mono text-zinc-900 dark:text-white outline-none"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={(e) => handlePostponeUpcomingOp(op, reschedulingOpDate, e)}
                                                            className="px-2 py-1 rounded-md bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-[10px] font-mono font-bold"
                                                        >
                                                            OK
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                );
            }

            case 'timeline':
                return (
                    <DashboardCalendar
                        data={data}
                        filter={dashboardFilter}
                        updateData={updateData}
                        setView={setView}
                        isPrivacyMode={isPrivacyMode}
                    />
                );

            case 'routines':
                return (
                    <div className={`bg-white dark:bg-[#111113] rounded-2xl border border-zinc-200 dark:border-zinc-800 ${pad} relative overflow-hidden h-full`}>
                        <div className="flex justify-between items-center gap-2 mb-5 relative z-10 flex-wrap">
                            <h3 className="text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-2.5 uppercase tracking-widest">
                                <div className="p-2 bg-zinc-100 dark:bg-[#09090b] rounded-lg text-zinc-900 dark:text-white border border-zinc-200 dark:border-zinc-800"><Activity size={16} strokeWidth={2.5} /></div>
                                Routines
                            </h3>
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setIsRoutinesWeekModalOpen(true)}
                                    className="flex items-center gap-1.5 px-2.5 py-1 bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 text-zinc-700 dark:text-zinc-300 rounded-lg text-[10px] font-mono font-bold uppercase tracking-wider transition-colors"
                                    title="Aperçu calendrier de la semaine"
                                >
                                    <Calendar size={12} />
                                    <span>Aperçu semaine</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setView('habits')}
                                    className="px-2.5 py-1 bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 text-zinc-700 dark:text-zinc-300 rounded-lg text-[10px] font-mono font-bold uppercase tracking-wider"
                                >
                                    Tracker
                                </button>
                            </div>
                        </div>
                        <div className="relative z-10">
                            {habits.length === 0 ? (
                                <p className="text-xs font-mono text-zinc-500 py-4 text-center">Aucune habitude configurée pour le moment.</p>
                            ) : (
                                <HabitStrip
                                    habits={habits}
                                    updateHabit={updateHabit}
                                    setView={setView}
                                    globalStartDate={data.settings?.habitTrackerStartDate}
                                />
                            )}
                        </div>
                    </div>
                );

            case 'notes': {
                const maxNotes = w.density === 'compact' ? 2 : w.density === 'expanded' ? 6 : 4;
                const notesToRender = (pinnedNotes.length > 0 ? ownNotes.filter(n => n.isPinned) : ownNotes).slice(0, maxNotes);
                const notesGridCls = w.span <= 4
                    ? 'grid-cols-1'
                    : w.span >= 12
                        ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                        : 'grid-cols-1 sm:grid-cols-2';
                return (
                    <div className={`bg-white dark:bg-[#111113] ${pad} rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-4 h-full flex flex-col`}>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                <h3 className="text-base font-bold text-zinc-900 dark:text-white flex items-center gap-2.5 tracking-wider uppercase">
                                    <div className="p-2 bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-white"><StickyNote size={18} /></div>
                                    {pinnedNotes.length > 0 ? 'Notes Épinglées' : 'Bloc-notes'}
                                </h3>
                                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-500">
                                    {pinnedNotes.length > 0 ? `${pinnedNotes.length} épinglée${pinnedNotes.length > 1 ? 's' : ''}` : `${ownNotes.length} note${ownNotes.length > 1 ? 's' : ''}`}
                                </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setQuickModal('note')}
                                    className="p-1.5 rounded-lg bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
                                    title="Nouvelle note"
                                >
                                    <Plus size={14} />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setView('notes')}
                                    className="px-3 py-1.5 bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 text-zinc-700 dark:text-zinc-300 rounded-lg text-[10px] font-mono font-bold uppercase tracking-wider"
                                >
                                    Ouvrir
                                </button>
                            </div>
                        </div>

                        {!hasNotesContent ? (
                            <p className="text-xs font-mono text-zinc-500 py-6 text-center">Aucune note épinglée ou brouillon actif.</p>
                        ) : (
                            <>
                                {notesToRender.length > 0 && (
                                    <div className={`grid ${notesGridCls} gap-3.5`}>
                                        {notesToRender.map(n => {
                                            const accent = DASH_NOTE_COLORS[n.color] || DASH_NOTE_COLORS['bg-gray-100'];
                                            const linkedProj = visibleProjects.find(p => String(p.id) === String(n.linkedProjectId));
                                            const lines = (n.content || '').split('\n');
                                            const checklistRows = lines
                                                .map((line, idx) => {
                                                    const m = line.match(/^(\s*(?:[-*]\s+)?)\[( |x|X)\]\s+(.*)$/);
                                                    return m ? { idx, checked: m[2].toLowerCase() === 'x', text: m[3] } : null;
                                                })
                                                .filter(Boolean);

                                            return (
                                                <div
                                                    key={n.id}
                                                    onClick={() => openNoteInModule(n.id)}
                                                    className={`p-4 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 border-l-4 ${accent.leftBorder} hover:border-zinc-400 dark:hover:border-zinc-600 transition-all cursor-pointer group flex flex-col justify-between gap-3`}
                                                >
                                                    <div>
                                                        <div className="flex items-start justify-between gap-2 mb-2">
                                                            <div className="flex items-center gap-2 min-w-0">
                                                                <span className={`w-2 h-2 rounded-full ${accent.dot} shrink-0`} />
                                                                <h4 className="font-bold text-sm text-zinc-900 dark:text-white truncate">{n.title || 'Note sans titre'}</h4>
                                                            </div>
                                                            <div className="flex items-center gap-1 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => copyDashNote(n, e)}
                                                                    className="p-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                                                    title="Copier le contenu"
                                                                >
                                                                    {copiedDashNoteId === n.id ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => toggleDashNotePin(n, e)}
                                                                    className={`p-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] ${n.isPinned ? 'text-zinc-900 dark:text-white' : 'text-zinc-400 hover:text-zinc-900 dark:hover:text-white'}`}
                                                                    title={n.isPinned ? 'Détacher' : 'Épingler'}
                                                                >
                                                                    <Pin size={12} className={n.isPinned ? 'fill-current' : ''} />
                                                                </button>
                                                            </div>
                                                        </div>

                                                        {checklistRows.length > 0 ? (
                                                            <div className="space-y-1">
                                                                {checklistRows.slice(0, 4).map(row => (
                                                                    <div
                                                                        key={row.idx}
                                                                        onClick={(e) => togglePinnedNoteChecklist(n, row.idx, e)}
                                                                        className="flex items-start gap-2 text-xs hover:bg-zinc-200/50 dark:hover:bg-zinc-900 px-1 -mx-1 py-0.5 rounded"
                                                                    >
                                                                        {row.checked ? <CheckSquare size={13} className="text-emerald-500 shrink-0 mt-0.5" /> : <Square size={13} className="text-zinc-400 shrink-0 mt-0.5" />}
                                                                        <span className={`truncate ${row.checked ? 'line-through text-zinc-400' : 'text-zinc-700 dark:text-zinc-300'}`}>{row.text}</span>
                                                                    </div>
                                                                ))}
                                                                {checklistRows.length > 4 && (
                                                                    <p className="text-[10px] font-mono text-zinc-400">+ {checklistRows.length - 4} autre(s)</p>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed line-clamp-3 whitespace-pre-wrap">
                                                                {n.content || 'Note sans texte.'}
                                                            </p>
                                                        )}
                                                    </div>

                                                    {linkedProj && (
                                                        <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800/80 flex items-center gap-1.5 text-[10px] font-mono text-zinc-500">
                                                            <LinkIcon size={10} className="shrink-0" />
                                                            <span className="truncate">{linkedProj.title}</span>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}

                                {Boolean((data.mainNote || '').trim()) && (
                                    <div
                                        onClick={() => setView('notes')}
                                        className="px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 cursor-pointer flex items-center justify-between gap-3 transition-colors mt-auto"
                                    >
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span className="text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 shrink-0">
                                                Brouillon
                                            </span>
                                            <p className="text-xs text-zinc-600 dark:text-zinc-400 truncate">
                                                {(data.mainNote || '').replace(/\s+/g, ' ').trim()}
                                            </p>
                                        </div>
                                        <ArrowRight size={13} className="text-zinc-400 shrink-0" />
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                );
            }

            case 'projets': {
                const maxProj = w.density === 'compact' ? 2 : w.density === 'expanded' ? 6 : 4;
                const projectsToRender = allActiveProjects.slice(0, maxProj);
                const projGridCls = w.span >= 12 ? 'grid grid-cols-1 md:grid-cols-2 gap-3' : 'space-y-3';
                return (
                    <div className={`bg-white dark:bg-[#111113] ${pad} rounded-2xl border border-zinc-200 dark:border-zinc-800 h-full flex flex-col`}>
                        <div className="flex flex-wrap justify-between items-center gap-3 mb-5">
                            <div className="flex items-center gap-2.5">
                                <h3 className="text-base font-bold text-zinc-900 dark:text-white flex items-center gap-2.5 tracking-wider uppercase">
                                    <div className="p-2 bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-white"><FolderKanban size={18} /></div>
                                    Projets Actifs
                                </h3>
                                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-500">
                                    {allActiveProjects.length} en cours
                                </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <span
                                    className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono text-zinc-500"
                                    title={projectBudgetHeadroom.mode === 'custom'
                                        ? 'Base de sécurité indépendante Projets active'
                                        : 'Utilise la base de sécurité de Budget & Finance'}
                                >
                                    <ShieldCheck size={11} className={projectBudgetHeadroom.mode === 'custom' ? 'text-emerald-500' : 'text-zinc-400'} />
                                    <span>{projectBudgetHeadroom.mode === 'custom' ? 'Sécu Projets' : 'Sécu Budget'}</span>
                                    {!isPrivacyMode && (
                                        <span className="font-bold text-zinc-900 dark:text-white tabular-nums">
                                            · {renderAmount(availableForProjectsGlobal)}
                                        </span>
                                    )}
                                </span>
                                <button onClick={() => setView('projects')} className="px-3 py-1.5 bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 text-zinc-700 dark:text-zinc-300 rounded-lg text-[10px] font-mono font-bold uppercase tracking-wider">
                                    Tous les projets
                                </button>
                                {allActiveProjects.length > 0 && (
                                    <button onClick={handleAutoFocus} className="px-3.5 py-1.5 bg-zinc-900 dark:bg-white hover:opacity-90 text-white dark:text-[#09090b] rounded-lg text-[10px] font-mono font-bold uppercase tracking-widest active:scale-95 transition-all">
                                        FOCUS
                                    </button>
                                )}
                            </div>
                        </div>

                        {projectsToRender.length === 0 ? (
                            <p className="text-xs font-mono text-zinc-500 py-6 text-center">Aucun projet actif pour le moment.</p>
                        ) : (
                            <div className={projGridCls}>
                                {projectsToRender.map(p => {
                                    const isOwner = !p.user_id || !currentUserId || p.user_id === currentUserId;
                                    const sharesCount = projectShares.filter(s => String(s.project_id) === String(p.id)).length;
                                    const cost = parseFloat(p.cost || 0);
                                    const funding = resolveProjectFundingState({
                                        project: p,
                                        accounts,
                                        accountShares,
                                        transactions,
                                        getAccountBalance: getAccountBalanceForProject,
                                        availableForProjectsGlobal,
                                        currentUserId,
                                        currentEmail,
                                    });
                                    const hasBudgetGauge = Boolean(funding && funding.fundingPercent !== null);
                                    const isFunded = Boolean(funding?.isFunded);
                                    const safeProgress = calculateProjectProgress(p.objectives || []);
                                    const safeFunding = funding?.fundingPercent ?? 0;
                                    const globalScore = cost > 0 && hasBudgetGauge ? (safeProgress + safeFunding) / 2 : safeProgress;
                                    const nextAction = getNextProjectStep(p);

                                    let deadlineTag = null;
                                    if (p.deadline) {
                                        const d = new Date(`${p.deadline}T00:00:00`);
                                        const todayZero = new Date();
                                        todayZero.setHours(0, 0, 0, 0);
                                        if (!Number.isNaN(d.getTime())) {
                                            const diff = Math.round((d - todayZero) / 86400000);
                                            if (diff < 0) deadlineTag = { text: `RETARD ${Math.abs(diff)}J`, cls: 'text-rose-500 border-rose-500/30 bg-rose-500/10' };
                                            else if (diff === 0) deadlineTag = { text: "AUJOURD'HUI", cls: 'text-rose-500 border-rose-500/30 bg-rose-500/10' };
                                            else if (diff <= 7) deadlineTag = { text: `J-${diff}`, cls: 'text-amber-500 border-amber-500/30 bg-amber-500/10' };
                                        }
                                    }

                                    let totalSteps = 0;
                                    let doneSteps = 0;
                                    extractObjectiveItems(p.objectives || []).forEach(o => {
                                        if (o.subObjectives && o.subObjectives.length > 0) {
                                            totalSteps += o.subObjectives.length;
                                            doneSteps += o.subObjectives.filter(s => s.completed).length;
                                        } else {
                                            totalSteps += 1;
                                            if (o.completed) doneSteps += 1;
                                        }
                                    });

                                    return (
                                        <div key={p.id} className="bg-zinc-50 dark:bg-[#09090b] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 transition-all cursor-pointer group" onClick={() => setView('projects')}>
                                            <div className="flex items-start justify-between gap-3 mb-3.5">
                                                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                                                    <div className="relative w-12 h-12 shrink-0">
                                                        <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                                                            <path className="text-zinc-200 dark:text-zinc-800" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="currentColor" strokeWidth="3" />
                                                            <path className={`transition-all duration-700 ${globalScore >= 100 ? 'text-emerald-500' : 'text-zinc-900 dark:text-white'}`} strokeDasharray={`${globalScore}, 100`} d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                                                        </svg>
                                                        <span className="absolute inset-0 flex items-center justify-center text-[10px] font-mono font-bold dark:text-white">{Math.round(globalScore)}%</span>
                                                    </div>

                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <h4 className="font-bold text-zinc-900 dark:text-white text-sm truncate">{p.title}</h4>
                                                            {!isOwner ? (
                                                                <span className="text-[8px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border border-amber-500/30 bg-amber-500/10 text-amber-500 flex items-center gap-1">
                                                                    <Users size={9} /> Invité
                                                                </span>
                                                            ) : sharesCount > 0 && (
                                                                <span className="text-[8px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 text-zinc-500 flex items-center gap-1">
                                                                    <Users size={9} /> Partagé ({sharesCount})
                                                                </span>
                                                            )}
                                                            {deadlineTag && (
                                                                <span className={`text-[8px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border ${deadlineTag.cls}`}>
                                                                    {deadlineTag.text}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="text-xs text-zinc-500 truncate mt-0.5">{p.description || 'Aucun descriptif'}</p>
                                                    </div>
                                                </div>

                                                <button
                                                    type="button"
                                                    onClick={(e) => { e.stopPropagation(); setFocusedProjectId(p.id); }}
                                                    className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-zinc-400 hover:text-zinc-900 dark:hover:text-white opacity-70 sm:opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                                                    title="Mode Focus sur ce projet"
                                                >
                                                    <Maximize2 size={13} />
                                                </button>
                                            </div>

                                            {nextAction && (
                                                <div className="mb-3 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 flex items-center gap-2 text-xs">
                                                    <button
                                                        type="button"
                                                        onClick={(e) => completeNextProjectStep(p, nextAction, e)}
                                                        className="w-4 h-4 rounded border border-zinc-400 dark:border-zinc-600 hover:border-emerald-500 flex items-center justify-center shrink-0"
                                                        title="Valider cette prochaine étape"
                                                    />
                                                    <span className="text-[9px] font-mono uppercase text-zinc-400 shrink-0">Suivant :</span>
                                                    <span className="font-medium text-zinc-800 dark:text-zinc-200 truncate">{nextAction.title}</span>
                                                </div>
                                            )}

                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                <div className="space-y-1">
                                                    <div className="flex justify-between text-[10px] font-mono text-zinc-500 uppercase">
                                                        <span className="flex items-center gap-1"><List size={10} /> Étapes ({doneSteps}/{totalSteps})</span>
                                                        <span className="dark:text-white font-bold">{Math.round(safeProgress)}%</span>
                                                    </div>
                                                    <div className="h-1.5 w-full bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                                                        <div className="h-full bg-zinc-900 dark:bg-white transition-all duration-500" style={{ width: `${safeProgress}%` }} />
                                                    </div>
                                                </div>
                                                {cost > 0 && hasBudgetGauge && (
                                                    <div className="space-y-1">
                                                        <div className="flex justify-between text-[10px] font-mono text-zinc-500 uppercase">
                                                            <span className="flex items-center gap-1"><Euro size={10} /> Budget</span>
                                                            <span className={isFunded ? 'text-emerald-500 font-bold' : 'text-amber-500 font-bold'}>
                                                                {isPrivacyMode && funding?.hasAccountAccess ? '•••' : `${Math.round(safeFunding)}%`}
                                                            </span>
                                                        </div>
                                                        <div className="h-1.5 w-full bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                                                            <div className={`h-full rounded-full transition-all duration-500 ${isFunded ? 'bg-emerald-500' : 'bg-amber-500'}`} style={{ width: `${isPrivacyMode && funding?.hasAccountAccess ? 0 : safeFunding}%` }} />
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                );
            }

            case 'agenda': {
                const maxEvts = w.density === 'compact' ? 2 : w.density === 'expanded' ? 6 : 4;
                const shownEvts = nextCalendarEvents.slice(0, maxEvts);
                return (
                    <div className={`bg-white dark:bg-[#111113] ${pad} rounded-2xl border border-zinc-200 dark:border-zinc-800 relative overflow-hidden group transition-all h-full flex flex-col cursor-pointer`} onClick={() => setView('planning')}>
                        <div className="flex justify-between items-center mb-5 relative z-10">
                            <h3 className="text-base font-bold text-zinc-900 dark:text-white flex items-center gap-2.5 uppercase tracking-wider">
                                <div className="p-2 bg-zinc-100 dark:bg-[#09090b] rounded-lg text-zinc-900 dark:text-white border border-zinc-200 dark:border-zinc-800"><Clock size={18} strokeWidth={2} /></div>
                                Agenda
                            </h3>
                            <button onClick={(e) => { e.stopPropagation(); setView('planning'); }} className="p-2 hover:bg-zinc-100 dark:bg-[#09090b] text-zinc-500 hover:text-zinc-900 dark:hover:text-white rounded-lg transition-all border border-zinc-200 dark:border-zinc-800">
                                <ArrowRight size={16} />
                            </button>
                        </div>

                        <div className="space-y-4 relative z-10 flex-1">
                            {shownEvts.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-10 opacity-40">
                                    <div className="p-4 bg-zinc-100 dark:bg-zinc-900 rounded-full mb-3"><Clock size={28} /></div>
                                    <p className="text-xs font-mono uppercase tracking-widest text-center">Calendrier vierge</p>
                                </div>
                            ) : (
                                <div className="flex flex-col">
                                    {(() => {
                                        const evt = shownEvts[0];
                                        const d = new Date(evt.start_time);
                                        const dayLabel = getDayCounterLabel(evt.start_time);
                                        return (
                                            <div key={`${evt.type}-${evt.id}`} className="mb-4 relative overflow-hidden rounded-xl p-4 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 group/next transition-all hover:border-zinc-400 dark:hover:border-zinc-600 cursor-pointer">
                                                <div className="flex justify-between items-start mb-3 relative z-10">
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-[10px] font-mono font-bold uppercase tracking-wider">
                                                        <span className="w-1.5 h-1.5 bg-current rounded-full"></span> Prochainement
                                                    </span>
                                                    <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded uppercase tracking-wider ${dayLabel.color}`}>{dayLabel.text}</span>
                                                </div>

                                                <div className="flex gap-4 items-center relative z-10">
                                                    <div className="flex flex-col items-center justify-center w-14 h-14 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-xl shrink-0">
                                                        <span className="text-[10px] font-mono uppercase leading-none opacity-75">{d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')}</span>
                                                        <span className="text-xl font-bold font-mono leading-none mt-1">{d.getDate()}</span>
                                                    </div>
                                                    <div className="min-w-0 flex-1">
                                                        <p className="text-base font-bold text-zinc-900 dark:text-white truncate tracking-tight">{evt.title}</p>
                                                        <p className="text-[11px] font-mono uppercase mt-1 flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
                                                            <Clock size={12} strokeWidth={2.5} />
                                                            {evt.is_all_day ? 'Toute la journée' : d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                                                            {evt.is_todo && <CheckCircle2 size={12} className="text-zinc-400 ml-1" />}
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })()}

                                    {shownEvts.length > 1 && (
                                        <div className="relative pl-5 space-y-2.5">
                                            <div className="absolute left-[1.05rem] top-2 bottom-4 w-px bg-zinc-200 dark:bg-zinc-800"></div>
                                            {shownEvts.slice(1).map((evt) => {
                                                const d = new Date(evt.start_time);
                                                const dayLabel = getDayCounterLabel(evt.start_time);
                                                return (
                                                    <div key={`${evt.type}-${evt.id}`} className="relative flex items-center gap-3 cursor-pointer group/item">
                                                        <div className="absolute -left-[1.35rem] w-2.5 h-2.5 rounded-full bg-white dark:bg-[#111113] border-2 border-zinc-300 dark:border-zinc-700 group-hover/item:border-white transition-all"></div>
                                                        <div className="flex flex-col items-center justify-center w-11 h-11 bg-zinc-50 dark:bg-[#09090b] text-zinc-700 dark:text-zinc-300 rounded-lg border border-zinc-200 dark:border-zinc-800 shrink-0">
                                                            <span className="text-[9px] font-mono uppercase leading-none text-zinc-500">{d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')}</span>
                                                            <span className="text-base font-bold font-mono leading-none mt-0.5">{d.getDate()}</span>
                                                        </div>
                                                        <div className="min-w-0 flex-1 bg-zinc-50 dark:bg-[#09090b] p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 group-hover/item:border-zinc-400 dark:group-hover/item:border-zinc-600 transition-all">
                                                            <div className="flex items-center justify-between gap-2 mb-0.5">
                                                                <p className="text-sm font-semibold text-zinc-900 dark:text-white truncate">{evt.title}</p>
                                                                <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded uppercase shrink-0 ${dayLabel.color}`}>{dayLabel.text}</span>
                                                            </div>
                                                            <p className="text-[10px] font-mono uppercase text-zinc-500 flex items-center gap-1">
                                                                {evt.is_all_day ? 'Journée' : d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                                                                {evt.is_todo && <CheckCircle2 size={10} className="text-zinc-400" />}
                                                            </p>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                );
            }

            case 'priorites': {
                const maxTodos = w.density === 'compact' ? 4 : w.density === 'expanded' ? 10 : 6;
                const displayedTodos = filteredActionTodos.slice(0, maxTodos);
                return (
                    <div className={`bg-white dark:bg-[#111113] ${pad} rounded-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col h-full transition-all`}>
                        <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
                            <div className="flex items-center gap-2">
                                <h3 className="text-xs font-bold text-zinc-900 dark:text-white flex items-center gap-2 uppercase tracking-[0.2em]">
                                    <Target size={15} className="text-zinc-400" />
                                    Action Requise
                                </h3>
                                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-500">
                                    {enrichedTodos.length}
                                </span>
                                {overdueTodoCount > 0 && (
                                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border border-rose-500/30 bg-rose-500/10 text-rose-500">
                                        {overdueTodoCount} retard
                                    </span>
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={() => setQuickModal('todo')}
                                className="p-1.5 rounded-lg bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
                                title="Nouvelle tâche rapide"
                            >
                                <Plus size={14} />
                            </button>
                        </div>

                        {/* Onglets Tout / Échéance / Prioritaires */}
                        <div className="grid grid-cols-3 gap-1 bg-zinc-100 dark:bg-[#09090b] p-1 rounded-lg border border-zinc-200 dark:border-zinc-800 font-mono text-[10px] mb-3">
                            {[
                                { id: 'all', label: `Tout (${enrichedTodos.length})` },
                                { id: 'due', label: `Échéance (${dueTodoList.length})` },
                                { id: 'high', label: `Urgent (${highTodoList.length})` },
                            ].map(tab => (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setActionTodoTab(tab.id)}
                                    className={`py-1 px-1.5 rounded font-bold transition-colors truncate ${actionTodoTab === tab.id
                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]'
                                            : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                        }`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>

                        <div className="flex flex-col gap-2 flex-1">
                            {displayedTodos.length === 0 ? (
                                <div className="flex-1 flex flex-col items-center justify-center py-6 text-center gap-2">
                                    <p className="text-xs font-mono text-zinc-500">
                                        {actionTodoTab === 'due'
                                            ? 'Aucune tâche en retard ni due aujourd’hui.'
                                            : actionTodoTab === 'high'
                                                ? 'Aucune tâche prioritaire en attente.'
                                                : 'Rien d’urgent — tout est sous contrôle.'}
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => setQuickModal('todo')}
                                        className="px-3 py-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-[10px] font-mono font-bold text-zinc-600 dark:text-zinc-300 hover:border-zinc-400"
                                    >
                                        + Ajouter une tâche
                                    </button>
                                </div>
                            ) : (
                                displayedTodos.map(t => (
                                    <div
                                        key={t.id}
                                        className="group/task flex flex-col gap-2 p-3 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 transition-all cursor-pointer"
                                        onClick={() => toggleTodo(t.id)}
                                    >
                                        <div className="flex items-start gap-3">
                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); toggleTodo(t.id); }}
                                                className="shrink-0 w-5 h-5 mt-0.5 rounded-full border border-zinc-300 dark:border-zinc-700 flex items-center justify-center group-hover/task:border-emerald-500 transition-all text-transparent group-hover/task:text-emerald-500"
                                                title="Marquer comme terminée"
                                            >
                                                <Check size={11} strokeWidth={3} />
                                            </button>
                                            <div className="flex-1 min-w-0">
                                                <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200 leading-snug line-clamp-2 block group-hover/task:text-zinc-900 dark:group-hover/task:text-white transition-colors">
                                                    {t.text}
                                                </span>
                                                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[9px]">
                                                    <span className="px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-zinc-500 flex items-center gap-1">
                                                        {t.listMeta.isShared && <Users size={9} />}
                                                        <span className="truncate max-w-[100px]">{t.listMeta.name}</span>
                                                    </span>
                                                    {t.isOverdue ? (
                                                        <span className="px-1.5 py-0.5 rounded border border-rose-500/30 bg-rose-500/10 text-rose-500 font-bold uppercase">
                                                            Retard {t.overdueDays}j
                                                        </span>
                                                    ) : t.isDueToday ? (
                                                        <span className="px-1.5 py-0.5 rounded border border-amber-500/30 bg-amber-500/10 text-amber-500 font-bold uppercase">
                                                            Aujourd&apos;hui
                                                        </span>
                                                    ) : t.effectiveDueISO ? (
                                                        <span className="px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-800 text-zinc-500">
                                                            {t.effectiveDueISO.slice(5).split('-').reverse().join('/')}
                                                        </span>
                                                    ) : null}
                                                    {t.isHigh && (
                                                        <span className="px-1.5 py-0.5 rounded border border-rose-500/30 bg-rose-500/10 text-rose-500 font-bold uppercase">
                                                            Prioritaire
                                                        </span>
                                                    )}
                                                    {t.status === 'doing' && (
                                                        <span className="px-1.5 py-0.5 rounded border border-amber-500/30 bg-amber-500/10 text-amber-500 font-bold uppercase">
                                                            En cours
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-end gap-1.5 pl-8 font-mono text-[10px]">
                                            <button
                                                type="button"
                                                onClick={(e) => postponeTodo(t, 1, e)}
                                                className="px-2 py-0.5 rounded bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:border-zinc-400 transition-colors"
                                                title={`Reporter au ${tomorrowISO.split('-').reverse().join('/')}`}
                                            >
                                                Demain
                                            </button>
                                            <button
                                                type="button"
                                                onClick={(e) => postponeTodo(t, 7, e)}
                                                className="px-2 py-0.5 rounded bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:border-zinc-400 transition-colors"
                                                title="Reporter à +7 jours"
                                            >
                                                +7j
                                            </button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>

                        <button
                            type="button"
                            onClick={() => setView('todo')}
                            className="mt-4 flex items-center justify-center gap-2 w-full py-2.5 bg-zinc-50 dark:bg-[#09090b] hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-700 dark:text-zinc-300 text-[10px] font-mono font-bold uppercase tracking-[0.2em] rounded-xl transition-all border border-zinc-200 dark:border-zinc-800"
                        >
                            Voir toutes les tâches
                        </button>
                    </div>
                );
            }

            default:
                return null;
        }
    };

    return (
        <div className="space-y-6 fade-in p-6 pb-24 md:pb-20 w-full transition-all duration-300">
            {focusedProject && (
                <FocusProjectModal
                    project={focusedProject}
                    onClose={() => setFocusedProjectId(null)}
                    updateProject={updateProjectFromFocus}
                    accounts={accounts}
                    availableForProjects={availableForProjectsGlobal}
                    getAccountBalance={getAccountBalanceForProject}
                    currentUserId={currentUserId}
                    isPrivacyMode={isPrivacyMode}
                    shares={data?.project_shares || []}
                    accountShares={accountShares}
                    currentEmail={data?.profile?.email || ''}
                    onQuickTransaction={(payload) => handleQuickProjectTransaction(focusedProject, payload)}
                />
            )}

            <DashboardQuickModals
                activeModal={quickModal}
                onClose={() => setQuickModal(null)}
                data={data}
                updateData={updateData}
                setView={setView}
                defaultAccountId={dashboardFilter !== 'total' ? dashboardFilter : undefined}
                isPrivacyMode={isPrivacyMode}
            />

            {isGridModalOpen && createPortal(
                <div
                    className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 fade-in"
                    onClick={() => setIsGridModalOpen(false)}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="bg-white dark:bg-[#111113] w-full max-w-4xl max-h-[90vh] rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden"
                    >
                        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white">
                                    <LayoutGrid size={18} />
                                </div>
                                <div>
                                    <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
                                        Personnalisation de la grille Dashboard
                                    </h3>
                                    <p className="text-[11px] font-mono text-zinc-500">
                                        Réorganisez l&apos;ordre, la largeur, la densité ou appliquez un préréglage
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsGridModalOpen(false)}
                                className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <div className="p-6 overflow-y-auto custom-scrollbar flex-1">
                            <DashboardGridCustomizer layout={dashboardLayout} onChange={saveDashboardLayout} />
                        </div>

                        <div className="px-6 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex justify-end">
                            <button
                                type="button"
                                onClick={() => setIsGridModalOpen(false)}
                                className="px-5 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold uppercase"
                            >
                                Terminer
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* HEADER */}
            <div className="flex flex-col lg:flex-row gap-6">
                <div className="flex-1 bg-white dark:bg-[#111113] p-4 md:px-6 md:py-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col justify-center relative overflow-hidden">
                    <div className="grid grid-cols-1 md:grid-cols-3 items-center gap-3 relative z-10 w-full">
                        <div className="flex flex-wrap items-center justify-start gap-2">
                            <select value={dashboardFilter} onChange={(e) => setDashboardFilter(e.target.value)} className="px-3 py-1.5 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-mono font-semibold outline-none text-zinc-800 dark:text-zinc-200">
                                <option value="total">GLOBAL</option>
                                {accounts.filter(acc => !(data.profile?.settings?.hidden_accounts || []).includes(String(acc.id))).map(acc => <option key={acc.id} value={acc.id}>{acc.name}</option>)}
                            </select>
                            <button
                                type="button"
                                onClick={() => setIsGridEditMode(p => !p)}
                                className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono font-semibold flex items-center gap-1.5 transition-all ${isGridEditMode
                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                        : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400'
                                    }`}
                                title="Réorganiser directement les blocs sur la grille"
                            >
                                <LayoutGrid size={14} />
                                <span className="hidden sm:inline">{isGridEditMode ? 'Fin édition' : 'Éditer grille'}</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setIsGridModalOpen(true)}
                                className="p-1.5 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white rounded-lg hover:border-zinc-400 transition-all"
                                title="Préréglages et configuration avancée de la grille"
                            >
                                <Settings2 size={15} />
                            </button>
                        </div>
                        <div className="text-center">
                            <p className="text-zinc-500 dark:text-zinc-400 text-xs font-mono uppercase tracking-[0.2em]">{todayDate}</p>
                        </div>
                        <div className="flex justify-end gap-2">
                            <button
                                onClick={() => setQuickModal('finance')}
                                className="p-2 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-lg hover:opacity-90 active:scale-95 transition-all"
                                title="Nouvelle opération financière (Dépense, Revenu, Virement, Planifiée)"
                            >
                                <Plus size={16} />
                            </button>
                            <button
                                onClick={() => setQuickModal('todo')}
                                className="p-2 bg-zinc-50 dark:bg-[#09090b] text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 rounded-lg hover:border-zinc-400 dark:hover:border-zinc-600 transition-all"
                                title="Focus Tâches & To-Do rapide"
                            >
                                <CheckSquare size={16} />
                            </button>
                            <button
                                onClick={() => setQuickModal('note')}
                                className="p-2 bg-zinc-50 dark:bg-[#09090b] text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 rounded-lg hover:border-zinc-400 dark:hover:border-zinc-600 transition-all"
                                title="Focus Bloc-notes & Brouillon rapide"
                            >
                                <StickyNote size={16} />
                            </button>
                            <button
                                onClick={() => setQuickModal('event')}
                                className="p-2 bg-zinc-50 dark:bg-[#09090b] text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 rounded-lg hover:border-zinc-400 dark:hover:border-zinc-600 transition-all"
                                title="Focus Événement & Nouvel agenda"
                            >
                                <CalendarRange size={16} />
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {dashFeedback && (
                <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-mono font-bold flex items-center gap-2">
                    <CheckCircle2 size={14} /> {dashFeedback}
                </div>
            )}

            {/* BARRE D'ÉDITION EN DIRECT DE LA GRILLE */}
            {isGridEditMode && (
                <div className="p-4 rounded-2xl bg-white dark:bg-[#111113] border border-zinc-300 dark:border-zinc-700 flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-mono font-bold text-zinc-900 dark:text-white uppercase tracking-wider">
                            <GripVertical size={15} className="text-zinc-400" />
                            Mode Édition de Grille — Glissez les widgets ou ajustez largeur &amp; densité
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setIsGridModalOpen(true)}
                                className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-[10px] font-mono font-bold uppercase text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 flex items-center gap-1.5"
                            >
                                <SlidersHorizontal size={12} /> Préréglages &amp; Vue liste
                            </button>
                            <button
                                type="button"
                                onClick={() => setIsGridEditMode(false)}
                                className="px-3.5 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-[10px] font-mono font-bold uppercase"
                            >
                                Terminer
                            </button>
                        </div>
                    </div>

                    {hiddenGridWidgets.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-zinc-200 dark:border-zinc-800 font-mono text-[10px]">
                            <span className="text-zinc-500 uppercase mr-1">Masqués :</span>
                            {hiddenGridWidgets.map(hw => (
                                <button
                                    key={hw.id}
                                    type="button"
                                    onClick={() => updateGridWidgetProp(hw.id, { visible: true })}
                                    className="px-2.5 py-1 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090b] text-zinc-600 dark:text-zinc-300 hover:border-zinc-500 hover:text-zinc-900 dark:hover:text-white flex items-center gap-1"
                                >
                                    <Plus size={11} /> {WIDGET_DEF_MAP[hw.id]?.label}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* GRILLE PERSONNALISABLE 12 COLONNES */}
            {visibleGridWidgets.length === 0 ? (
                <div className="p-12 rounded-2xl bg-white dark:bg-[#111113] border border-dashed border-zinc-300 dark:border-zinc-800 text-center space-y-3">
                    <p className="text-sm font-mono text-zinc-500">Aucun widget affiché sur le Tableau de bord.</p>
                    <button
                        type="button"
                        onClick={() => setIsGridModalOpen(true)}
                        className="px-4 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold uppercase"
                    >
                        Configurer la grille
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-6 items-stretch">
                    {visibleGridWidgets.map((w, vIdx) => {
                        const def = WIDGET_DEF_MAP[w.id];
                        if (!def) return null;
                        const spanCls = COL_SPAN_CLASSES[w.span] || COL_SPAN_CLASSES[def.defaultSpan];
                        const isDragging = draggedWidgetId === w.id;
                        const isDropOver = dragOverWidgetId === w.id && draggedWidgetId !== w.id;

                        return (
                            <div
                                key={w.id}
                                draggable={isGridEditMode}
                                onDragStart={isGridEditMode ? (e) => {
                                    setDraggedWidgetId(w.id);
                                    e.dataTransfer.effectAllowed = 'move';
                                } : undefined}
                                onDragOver={isGridEditMode ? (e) => {
                                    e.preventDefault();
                                    if (dragOverWidgetId !== w.id) setDragOverWidgetId(w.id);
                                } : undefined}
                                onDrop={isGridEditMode ? (e) => {
                                    e.preventDefault();
                                    dropGridWidget(w.id);
                                } : undefined}
                                onDragEnd={isGridEditMode ? () => {
                                    setDraggedWidgetId(null);
                                    setDragOverWidgetId(null);
                                } : undefined}
                                className={`${spanCls} relative flex flex-col transition-all ${isDragging ? 'opacity-50 scale-[0.99]' : ''
                                    } ${isDropOver ? 'ring-2 ring-zinc-900 dark:ring-white rounded-2xl' : ''}`}
                            >
                                {isGridEditMode && (
                                    <div className="mb-2 px-3 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-950 text-white border border-zinc-700 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <GripVertical size={14} className="text-zinc-400 cursor-grab shrink-0" />
                                            <span className="font-bold uppercase tracking-wider truncate">{def.label}</span>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <button
                                                type="button"
                                                disabled={vIdx === 0}
                                                onClick={() => moveGridWidget(w.id, -1)}
                                                className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 disabled:opacity-30"
                                                title="Déplacer avant"
                                            >
                                                <ChevronUp size={12} />
                                            </button>
                                            <button
                                                type="button"
                                                disabled={vIdx === visibleGridWidgets.length - 1}
                                                onClick={() => moveGridWidget(w.id, 1)}
                                                className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 disabled:opacity-30"
                                                title="Déplacer après"
                                            >
                                                <ChevronDown size={12} />
                                            </button>
                                            <div className="flex items-center bg-zinc-800 rounded p-0.5 gap-0.5">
                                                {def.allowedSpans.map(sp => (
                                                    <button
                                                        key={sp}
                                                        type="button"
                                                        onClick={() => updateGridWidgetProp(w.id, { span: sp })}
                                                        className={`px-1.5 py-0.5 rounded font-bold ${w.span === sp ? 'bg-white text-[#09090b]' : 'text-zinc-400 hover:text-white'}`}
                                                    >
                                                        {SPAN_LABELS[sp]}
                                                    </button>
                                                ))}
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const order = ['compact', 'standard', 'expanded'];
                                                    const next = order[(order.indexOf(w.density) + 1) % order.length];
                                                    updateGridWidgetProp(w.id, { density: next });
                                                }}
                                                className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 uppercase"
                                                title="Changer la densité"
                                            >
                                                {w.density === 'compact' ? 'Compact' : w.density === 'expanded' ? 'Étendu' : 'Std'}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => updateGridWidgetProp(w.id, { visible: false })}
                                                className="p-1 rounded bg-rose-500/20 text-rose-300 hover:bg-rose-500 hover:text-white"
                                                title="Masquer ce widget"
                                            >
                                                <EyeOff size={12} />
                                            </button>
                                        </div>
                                    </div>
                                )}
                                <div className="flex-1">
                                    {renderWidgetBody(w)}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            <HabitWeekCalendarModal
                isOpen={isRoutinesWeekModalOpen}
                onClose={() => setIsRoutinesWeekModalOpen(false)}
                habits={habits}
                logs={null}
                globalStartDate={mergedSettings?.habitTrackerStartDate || ''}
                onOpenTracker={() => setView('habits')}
            />
        </div>
    );
}
