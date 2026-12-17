import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, Check, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { buildHabitWeekCalendarGrid, toLocalISO } from '../../utils/habitEngine';

const STATUS_STYLES = {
    done: {
        badge: 'Fait',
        badgeCls: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
        textCls: 'text-zinc-400 dark:text-zinc-500 line-through',
        cardCls: 'bg-zinc-50/80 dark:bg-[#09090b]/80 border-zinc-200 dark:border-zinc-800/80',
    },
    compensated: {
        badge: 'Rattrapée',
        badgeCls: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
        textCls: 'text-zinc-400 dark:text-zinc-500 line-through',
        cardCls: 'bg-zinc-50/80 dark:bg-[#09090b]/80 border-zinc-200 dark:border-zinc-800/80',
    },
    catchup: {
        badge: 'Rattrapage',
        badgeCls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
        textCls: 'text-zinc-900 dark:text-zinc-100',
        cardCls: 'bg-white dark:bg-[#111113] border-amber-500/35',
    },
    upcoming_catchup: {
        badge: 'Rattrapage',
        badgeCls: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25',
        textCls: 'text-zinc-800 dark:text-zinc-200',
        cardCls: 'bg-white dark:bg-[#111113] border-amber-500/25',
    },
    deferred: {
        badge: 'Reportée',
        badgeCls: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
        textCls: 'text-zinc-500 dark:text-zinc-400',
        cardCls: 'bg-zinc-50/70 dark:bg-[#09090b]/60 border-zinc-200/80 dark:border-zinc-800/80',
    },
    missed: {
        badge: 'Manquée',
        badgeCls: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20',
        textCls: 'text-zinc-500 dark:text-zinc-400',
        cardCls: 'bg-red-500/[0.03] dark:bg-red-500/[0.04] border-red-500/20',
    },
    due: {
        badge: null,
        badgeCls: '',
        textCls: 'text-zinc-900 dark:text-zinc-100',
        cardCls: 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800',
    },
    upcoming: {
        badge: null,
        badgeCls: '',
        textCls: 'text-zinc-700 dark:text-zinc-300',
        cardCls: 'bg-white dark:bg-[#111113] border-zinc-200/80 dark:border-zinc-800/80',
    },
};

function toSafeDate(value) {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
        return new Date(value.getFullYear(), value.getMonth(), value.getDate(), 12, 0, 0);
    }
    const iso = toLocalISO(value) || toLocalISO(new Date());
    return new Date(`${iso}T12:00:00`);
}

function shiftDateDays(value, deltaDays) {
    const base = toSafeDate(value);
    return new Date(base.getFullYear(), base.getMonth(), base.getDate() + deltaDays, 12, 0, 0);
}

function formatWeekRangeLabel(weekStartISO, weekEndISO) {
    if (!weekStartISO || !weekEndISO) return '';
    const start = new Date(`${weekStartISO}T12:00:00`);
    const end = new Date(`${weekEndISO}T12:00:00`);
    const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
    const startLabel = sameMonth
        ? String(start.getDate())
        : start.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
    const endLabel = end.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
    return `${startLabel} – ${endLabel}`;
}

/**
 * Grille calendrier Lun -> Dim des habitudes pour une semaine donnée.
 */
export function HabitWeekOverview({
    habits = [],
    logs = null,
    refDate = null,
    onRefDateChange = null,
    selectedDateStr = '',
    onSelectDay = null,
    isDaySelectable = null,
    globalStartDate = '',
    onClose = null,
    compact = false,
}) {
    const [internalRefDate, setInternalRefDate] = useState(() => toSafeDate(refDate || new Date()));
    const activeRefDate = onRefDateChange && refDate ? toSafeDate(refDate) : internalRefDate;
    const updateRefDate = (nextDate) => {
        if (onRefDateChange) {
            onRefDateChange(nextDate);
        } else {
            setInternalRefDate(nextDate);
        }
    };

    const realToday = useMemo(() => new Date(), []);
    const todayISO = toLocalISO(realToday);

    const grid = useMemo(() => (
        buildHabitWeekCalendarGrid(habits, logs, activeRefDate, realToday, { globalStartDate })
    ), [habits, logs, activeRefDate, realToday, globalStartDate]);

    const isCurrentWeek = todayISO >= grid.weekStart && todayISO <= grid.weekEnd;
    const weekRate = grid.totalSessions > 0 ? Math.round((grid.completedSessions / grid.totalSessions) * 100) : 0;

    return (
        <div className={`bg-white dark:bg-[#111113] rounded-2xl border border-zinc-200 dark:border-zinc-800 ${compact ? 'p-4' : 'p-5 md:p-6'} space-y-4`}>
            {/* Barre supérieure : Titre, plage, navigation semaine */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300">
                        <Calendar size={15} />
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
                                Aperçu semaine
                            </h3>
                            {grid.totalSessions > 0 && (
                                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 tabular-nums">
                                    {grid.completedSessions}/{grid.totalSessions} · {weekRate}%
                                </span>
                            )}
                        </div>
                        <p className="text-[11px] font-mono text-zinc-500 capitalize">
                            {formatWeekRangeLabel(grid.weekStart, grid.weekEnd)}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => updateRefDate(shiftDateDays(activeRefDate, -7))}
                        className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors"
                        title="Semaine précédente"
                        aria-label="Semaine précédente"
                    >
                        <ChevronLeft size={14} />
                    </button>
                    <button
                        type="button"
                        onClick={() => updateRefDate(toSafeDate(new Date()))}
                        className={`px-2.5 py-1 rounded-lg border text-[10px] font-mono font-bold uppercase tracking-wider transition-colors ${isCurrentWeek
                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                            : 'bg-zinc-50 dark:bg-[#09090b] text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                            }`}
                    >
                        Aujourd&apos;hui
                    </button>
                    <button
                        type="button"
                        onClick={() => updateRefDate(shiftDateDays(activeRefDate, 7))}
                        className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors"
                        title="Semaine suivante"
                        aria-label="Semaine suivante"
                    >
                        <ChevronRight size={14} />
                    </button>
                    {onClose && (
                        <button
                            type="button"
                            onClick={onClose}
                            className="ml-1 p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
                            title="Fermer"
                            aria-label="Fermer l'aperçu semaine"
                        >
                            <X size={14} />
                        </button>
                    )}
                </div>
            </div>

            {/* Grille 7 jours (Lun -> Dim) */}
            {habits.length === 0 ? (
                <div className="py-8 text-center text-xs font-mono text-zinc-500 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
                    Aucune habitude configurée.
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5">
                    {grid.days.map((day) => {
                        const isSelected = Boolean(selectedDateStr) && selectedDateStr === day.dateStr;
                        const canSelect = typeof onSelectDay === 'function' && (!isDaySelectable || isDaySelectable(day));
                        return (
                            <div
                                key={day.dateStr}
                                onClick={canSelect ? () => onSelectDay(day.dateObj, day) : undefined}
                                role={canSelect ? 'button' : undefined}
                                tabIndex={canSelect ? 0 : undefined}
                                onKeyDown={canSelect ? (e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        onSelectDay(day.dateObj, day);
                                    }
                                } : undefined}
                                className={`flex flex-col rounded-xl border p-2.5 min-h-[140px] transition-all ${canSelect ? 'cursor-pointer hover:border-zinc-400 dark:hover:border-zinc-600' : ''} ${isSelected
                                    ? 'border-zinc-900 dark:border-white bg-zinc-50 dark:bg-[#09090b] ring-1 ring-zinc-900/20 dark:ring-white/25'
                                    : day.isToday
                                        ? 'border-zinc-400 dark:border-zinc-500 bg-zinc-50/70 dark:bg-[#09090b]/80'
                                        : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-[#09090b]/40'
                                    }`}
                            >
                                {/* En-tête du jour */}
                                <div className="flex items-center justify-between gap-1 pb-2 mb-2 border-b border-zinc-200/80 dark:border-zinc-800/80">
                                    <div className="flex items-baseline gap-1.5 min-w-0">
                                        <span className={`text-[10px] font-mono font-bold uppercase ${day.isToday ? 'text-zinc-900 dark:text-white' : 'text-zinc-500'}`}>
                                            {day.label}
                                        </span>
                                        <span className={`text-xs font-mono font-bold tabular-nums ${day.isToday ? 'text-zinc-900 dark:text-white' : 'text-zinc-700 dark:text-zinc-300'}`}>
                                            {day.dayNum}
                                        </span>
                                        {day.isToday && (
                                            <span className="text-[8px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]">
                                                Auj.
                                            </span>
                                        )}
                                    </div>
                                    {day.plannedCount > 0 && (
                                        <span className={`text-[10px] font-mono font-bold tabular-nums shrink-0 ${day.doneCount === day.plannedCount
                                            ? 'text-emerald-600 dark:text-emerald-400'
                                            : 'text-zinc-400'
                                            }`}>
                                            {day.doneCount}/{day.plannedCount}
                                        </span>
                                    )}
                                </div>

                                {/* Habitudes du jour */}
                                {day.items.length === 0 ? (
                                    <div className="flex-1 flex items-center justify-center">
                                        <span className="text-[10px] font-mono text-zinc-400 dark:text-zinc-600">
                                            Repos
                                        </span>
                                    </div>
                                ) : (
                                    <div className="space-y-1.5 flex-1">
                                        {day.items.map((item) => {
                                            const st = STATUS_STYLES[item.status] || STATUS_STYLES.upcoming;
                                            const borderAccent = item.colorMeta?.borderLeftCls || '';
                                            const dotCls = item.colorMeta?.dotCls || 'bg-zinc-400 dark:bg-zinc-500';
                                            return (
                                                <div
                                                    key={`${day.dateStr}-${item.habitId}`}
                                                    className={`px-2 py-1.5 rounded-lg border text-left transition-colors ${st.cardCls} ${borderAccent}`}
                                                >
                                                    <div className="flex items-start gap-1.5">
                                                        <span className="mt-1 shrink-0">
                                                            {item.isDone || item.isCompensated ? (
                                                                <Check size={10} strokeWidth={3} className="text-emerald-500" />
                                                            ) : (
                                                                <span className={`block w-2 h-2 rounded-full ${dotCls}`} />
                                                            )}
                                                        </span>
                                                        <div className="min-w-0 flex-1">
                                                            <p className={`text-[11px] font-medium leading-tight break-words ${st.textCls}`}>
                                                                {item.name}
                                                            </p>
                                                            {st.badge && (
                                                                <span className={`inline-block mt-1 text-[8px] font-mono font-bold uppercase px-1 py-0.5 rounded border ${st.badgeCls}`}>
                                                                    {st.badge}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Légende discrète */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] font-mono text-zinc-500">
                <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                        <Check size={11} strokeWidth={3} className="text-emerald-500" /> Complétée
                    </span>
                    <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-zinc-400 dark:bg-zinc-500" /> Prévue
                    </span>
                    <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-amber-500" /> Rattrapage / Reportée
                    </span>
                    <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-red-500" /> Manquée
                    </span>
                </div>
                {onSelectDay && (
                    <span className="text-[10px] font-mono text-zinc-400">
                        {isDaySelectable ? "Cliquez sur aujourd'hui ou un jour passé pour l'ouvrir" : "Cliquez sur un jour pour ouvrir le tracker"}
                    </span>
                )}
            </div>
        </div>
    );
}

function HabitWeekCalendarModalContent({
    habits = [],
    logs = null,
    initialDate = null,
    globalStartDate = '',
    onClose,
    onOpenTracker = null,
}) {
    const [weekRefDate, setWeekRefDate] = useState(() => toSafeDate(initialDate || new Date()));

    useEffect(() => {
        const handleKey = (e) => {
            if (e.key === 'Escape') onClose?.();
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [onClose]);

    return (
        <div
            className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose?.();
            }}
        >
            <div className="w-full max-w-5xl my-auto animate-in fade-in zoom-in-95 duration-150">
                <HabitWeekOverview
                    habits={habits}
                    logs={logs}
                    refDate={weekRefDate}
                    onRefDateChange={setWeekRefDate}
                    globalStartDate={globalStartDate}
                    onClose={onClose}
                    onSelectDay={onOpenTracker ? (dateObj) => {
                        onClose?.();
                        onOpenTracker(dateObj);
                    } : null}
                />
            </div>
        </div>
    );
}

/**
 * Modale calendrier semaine (portail) déclenchée depuis le widget Routines du Dashboard.
 */
export function HabitWeekCalendarModal({
    isOpen,
    onClose,
    habits = [],
    logs = null,
    initialDate = null,
    globalStartDate = '',
    onOpenTracker = null,
}) {
    if (!isOpen || typeof document === 'undefined') return null;

    return createPortal(
        <HabitWeekCalendarModalContent
            habits={habits}
            logs={logs}
            initialDate={initialDate}
            globalStartDate={globalStartDate}
            onClose={onClose}
            onOpenTracker={onOpenTracker}
        />,
        document.body
    );
}
