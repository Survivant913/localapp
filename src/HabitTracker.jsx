import { useState, useEffect, useMemo, useRef } from 'react';
// CHEMIN CORRIGÉ : ./ car on est à la racine de src
import { supabase } from './supabaseClient';
import * as Icons from 'lucide-react';
import {
    Plus, Trash2, Check, BarChart2,
    Settings, Target, ChevronLeft, ChevronRight, Loader2, List, CheckCircle2,
    Edit2, RotateCcw, RefreshCw, AlertTriangle, Calendar, Lock, Flame
} from 'lucide-react';
import {
    FRENCH_WEEK_ORDER,
    HABIT_COLORS,
    toLocalISO,
    addDaysISO,
    getHabitDays,
    getHabitImportance,
    isHabitCatchup,
    getHabitCycleDays,
    getHabitExplicitStartDate,
    getHabitEffectiveStartDate,
    getHabitColor,
    getHabitColorMeta,
    getHabitDoneSet,
    evaluateHabitWeek,
    computeWeeklySummary,
    calculateHabitStreak,
    withForcedHabitStartDate,
} from './utils/habitEngine';
import { HabitWeekOverview } from './components/habits/HabitWeekOverview';
import HabitStreakBadge from './components/habits/HabitStreakBadge';

const PREMIUM_ICONS = [
    "Activity", "HeartPulse", "Dumbbell", "Bike", "Footprints", "GlassWater", "Apple", "Pill", "BedDouble",
    "Briefcase", "Laptop", "Code", "PenTool", "BookOpen", "BrainCircuit", "Target", "AlarmClock",
    "Wallet", "PiggyBank", "CreditCard", "TrendingUp", "DollarSign",
    "Music", "Camera", "Gamepad2", "Plane", "Coffee", "Home", "ShoppingCart", "Utensils", "Sun", "Moon", "Leaf"
];

const DynamicIcon = ({ name, size = 24, className = "" }) => {
    if (!name) return null;
    const pascalName = name.charAt(0).toUpperCase() + name.slice(1);
    const IconComponent = Icons[pascalName] || Icons[name];
    if (!IconComponent) return <span className="text-xs">?</span>;
    return <IconComponent size={size} className={className} />;
};

const Badge = ({ color, text }) => (
    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${color || 'bg-gray-100 text-gray-500 dark:bg-slate-700 dark:text-gray-400'}`}>
        {text}
    </span>
);

const getLocalYYYYMMDD = (dateObj) => toLocalISO(dateObj);

export default function HabitTracker({ data, updateData }) {
    const globalStartDate = data?.settings?.habitTrackerStartDate || '';
    const [startDateFeedback, setStartDateFeedback] = useState('');
    const [isGlobalDateUnlocked, setIsGlobalDateUnlocked] = useState(false);
    const [pendingGlobalDate, setPendingGlobalDate] = useState(null);

    const syncAppHabits = (nextHabits) => {
        if (updateData) {
            updateData((prev) => ({ ...(prev || {}), habits: nextHabits }));
        }
    };

    const applyGlobalStartDate = async (rawDateStr) => {
        const cleanDate = rawDateStr ? (toLocalISO(rawDateStr) || '') : '';
        const nextHabits = habits.map((h) => withForcedHabitStartDate(h, cleanDate));

        setHabits(nextHabits);
        if (updateData) {
            updateData((prev) => {
                const nextSettings = { ...(prev?.settings || {}), habitTrackerStartDate: cleanDate };
                return {
                    ...(prev || {}),
                    settings: nextSettings,
                    profile: { ...(prev?.profile || {}), settings: nextSettings },
                    habits: nextHabits,
                };
            });
        }

        const nextSettingsForDb = { ...(data?.settings || {}), habitTrackerStartDate: cleanDate };
        if (data?.profile?.id) {
            supabase
                .from('profiles')
                .update({ settings: nextSettingsForDb })
                .eq('id', data.profile.id)
                .then(({ error }) => {
                    if (error) console.error('Erreur sauvegarde réglages tracker:', error);
                });
        }

        if (nextHabits.length > 0) {
            Promise.all(
                nextHabits.map((h) =>
                    supabase.from('habits').update({ days_of_week: h.days_of_week }).eq('id', h.id)
                )
            ).catch((err) => console.error('Erreur mise à jour dates habitudes:', err));
        }

        const label = cleanDate
            ? `Date globale appliquée à ${nextHabits.length} habitude(s) : ${new Date(`${cleanDate}T12:00:00`).toLocaleDateString('fr-FR')}`
            : `Date globale effacée sur ${nextHabits.length} habitude(s).`;
        setStartDateFeedback(label);
        setPendingGlobalDate(null);
        setIsGlobalDateUnlocked(false);
        setTimeout(() => setStartDateFeedback((prev) => (prev === label ? '' : prev)), 3500);
    };
    const [activeTab, setActiveTab] = useState('daily');
    const [selectedDate, setSelectedDate] = useState(new Date());
    const [statRange, setStatRange] = useState(7);

    const [categories, setCategories] = useState([]);
    const [habits, setHabits] = useState([]);
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [processingHabits, setProcessingHabits] = useState(new Set());

    // NOUVEAU : ÉTAT D'ÉDITION & APERÇU SEMAINE
    const [editingHabit, setEditingHabit] = useState(null);
    const [isWeekPreviewOpen, setIsWeekPreviewOpen] = useState(false);
    const [recentlyCheckedId, setRecentlyCheckedId] = useState(null);

    useEffect(() => {
        loadHabitData();
    }, []);

    const loadHabitData = async () => {
        try {
            setLoading(true);
            const { data: cats } = await supabase.from('habit_categories').select('*').order('name');
            const { data: habs } = await supabase.from('habits').select('*').order('created_at');

            const d = new Date(); d.setDate(d.getDate() - 365);
            const { data: lgs } = await supabase
                .from('habit_logs')
                .select('*')
                .gte('date', getLocalYYYYMMDD(d))
                .limit(10000);

            const catsData = cats || [];
            const habsData = habs || [];
            const lgsData = lgs || [];

            setCategories(catsData);
            setHabits(habsData);
            setLogs(lgsData);

            // AUTO-REPAIR: Sync missing logs to habit.history
            const logsByHabit = {};
            for (const lg of lgsData) {
                if (!logsByHabit[lg.habit_id]) logsByHabit[lg.habit_id] = [];
                logsByHabit[lg.habit_id].push(lg.date);
            }

            let repairedHabits = false;
            const syncedHabs = habsData.map(h => {
                const existing = h.history || [];
                const logged = logsByHabit[h.id] || [];
                const merged = [...new Set([...existing, ...logged])];
                if (merged.length !== existing.length) {
                    repairedHabits = true;
                    // Mettre à jour en arrière-plan sans bloquer
                    supabase.from('habits').update({ history: merged }).eq('id', h.id).then();
                    return { ...h, history: merged };
                }
                return h;
            });

            setHabits(syncedHabs);
            syncAppHabits(syncedHabs);

        } catch (e) {
            console.error("Erreur chargement habitudes:", e);
        } finally {
            setLoading(false);
        }
    };

    const toggleHabit = async (habitId) => {
        if (processingHabits.has(habitId)) return;
        setProcessingHabits(prev => new Set(prev).add(habitId));

        try {
            const dateStr = getLocalYYYYMMDD(selectedDate);
            const targetHabit = habits.find(h => h.id === habitId);
            const isCurrentlyDone = targetHabit
                ? getHabitDoneSet(targetHabit, logs).has(dateStr)
                : logs.some(l => l.habit_id === habitId && toLocalISO(l.date) === dateStr);

            if (isCurrentlyDone) {
                const newLogs = logs.filter(l => !(l.habit_id === habitId && toLocalISO(l.date) === dateStr));
                setLogs(newLogs);
                await supabase.from('habit_logs').delete().eq('habit_id', habitId).eq('date', dateStr);

                // SYNC HISTORY FOR DASHBOARD
                if (targetHabit) {
                    const newHistory = (targetHabit.history || []).filter(d => toLocalISO(d) !== dateStr);
                    const nextStreak = calculateHabitStreak({ ...targetHabit, history: newHistory }, newLogs, new Date(), { globalStartDate });
                    const nextHabits = habits.map(h => h.id === habitId ? { ...h, history: newHistory, streak: nextStreak } : h);
                    setHabits(nextHabits);
                    syncAppHabits(nextHabits);
                    await supabase.from('habits').update({ history: newHistory, streak: nextStreak }).eq('id', habitId);
                }
            } else {
                const alreadyLogged = logs.some(l => l.habit_id === habitId && toLocalISO(l.date) === dateStr);
                const newEntry = alreadyLogged ? null : { id: Date.now(), habit_id: habitId, date: dateStr, completed: true };
                const updatedLogs = newEntry ? [...logs, newEntry] : logs;
                if (!alreadyLogged) {
                    setLogs(updatedLogs);

                    const { data: inserted } = await supabase.from('habit_logs').insert({
                        habit_id: habitId, date: dateStr, completed: true
                    }).select().single();

                    if (inserted) {
                        setLogs(prev => prev.map(l => l.id === newEntry.id ? inserted : l));
                    }
                }

                // SYNC HISTORY FOR DASHBOARD
                if (targetHabit) {
                    const newHistory = [...new Set([...(targetHabit.history || []).map(toLocalISO).filter(Boolean), dateStr])];
                    const nextStreak = calculateHabitStreak({ ...targetHabit, history: newHistory }, updatedLogs, new Date(), { globalStartDate });
                    const nextHabits = habits.map(h => h.id === habitId ? { ...h, history: newHistory, streak: nextStreak } : h);
                    setHabits(nextHabits);
                    syncAppHabits(nextHabits);
                    setRecentlyCheckedId(habitId);
                    setTimeout(() => setRecentlyCheckedId(prev => (prev === habitId ? null : prev)), 700);
                    await supabase.from('habits').update({ history: newHistory, streak: nextStreak }).eq('id', habitId);
                }
            }
        } catch (error) {
            console.error("Erreur toggle:", error);
            loadHabitData();
        } finally {
            setProcessingHabits(prev => {
                const next = new Set(prev);
                next.delete(habitId);
                return next;
            });
        }
    };

    const addCategory = async (name, color) => {
        const { data: newCat } = await supabase.from('habit_categories').insert({ name, color }).select().single();
        if (newCat) setCategories([...categories, newCat].sort((a, b) => a.name.localeCompare(b.name)));
    };

    const deleteCategory = async (id) => {
        if (!window.confirm("⚠️ ATTENTION : Supprimer cette catégorie effacera DÉFINITIVEMENT toutes les habitudes et l'historique associés. Continuer ?")) return;

        // Suppression DB (Logs d'abord, puis habitudes, puis catégorie)
        const habitsToDelete = habits.filter(h => h.category_id === id).map(h => h.id);
        if (habitsToDelete.length > 0) {
            const { error: logsErr } = await supabase.from('habit_logs').delete().in('habit_id', habitsToDelete);
            if (logsErr) { alert(`Erreur suppression historique : ${logsErr.message}`); return; }
            const { error: habsErr } = await supabase.from('habits').delete().eq('category_id', id);
            if (habsErr) { alert(`Erreur suppression habitudes : ${habsErr.message}`); return; }
        }
        const { error: catErr } = await supabase.from('habit_categories').delete().eq('id', id);
        if (catErr) { alert(`Erreur suppression catégorie : ${catErr.message}`); return; }

        // Suppression locale une fois persistée
        const deletedHabitSet = new Set(habitsToDelete.map(String));
        const nextCategories = categories.filter(c => c.id !== id);
        const nextHabits = habits.filter(h => h.category_id !== id);
        setCategories(nextCategories);
        setHabits(nextHabits);
        setLogs(logs.filter(l => !deletedHabitSet.has(String(l.habit_id))));
        syncAppHabits(nextHabits);
    };

    // --- LOGIQUE AMÉLIORÉE : AJOUT / MODIFICATION ---
    const addHabit = async (name, categoryId, daysOfWeek, icon, importance, catchup, cycleDays = 7, startDate = '', color = '') => {
        const cleanCycle = [7, 10, 14].includes(Number(cycleDays)) ? Number(cycleDays) : 7;
        const cleanStart = toLocalISO(startDate) || globalStartDate || toLocalISO(new Date());
        const cleanColor = HABIT_COLORS.some(c => c.id === color) ? color : '';
        const payload = {
            name,
            category_id: (categoryId === "" || categoryId === "null") ? null : categoryId,
            days_of_week: {
                days: daysOfWeek,
                importance: importance || 1,
                catchup: Boolean(catchup),
                cycleDays: cleanCycle,
                startDate: cleanStart,
                ...(cleanColor ? { color: cleanColor } : {}),
            },
            icon: icon || null
        };

        if (editingHabit) {
            // MODIFICATION D'UNE HABITUDE EXISTANTE
            const { data: updatedHab, error } = await supabase.from('habits').update(payload).eq('id', editingHabit.id).select().single();
            if (error) {
                console.error("Erreur mise à jour:", error);
                alert(`Erreur: ${error.message}`);
            } else if (updatedHab) {
                const nextHabits = habits.map(h => h.id === editingHabit.id ? updatedHab : h);
                setHabits(nextHabits);
                syncAppHabits(nextHabits);
                setEditingHabit(null); // On sort du mode édition
            }
        } else {
            // CRÉATION NOUVELLE HABITUDE (Original)
            const { data: newHab, error } = await supabase.from('habits').insert(payload).select().single();
            if (error) {
                console.error("Erreur ajout habitude:", error);
                alert(`Erreur: ${error.message}.`);
            } else if (newHab) {
                const nextHabits = [...habits, newHab];
                setHabits(nextHabits);
                syncAppHabits(nextHabits);
            }
        }
    };

    const startEditingHabit = (habit) => {
        setEditingHabit(habit);
        // Le formulaire d'ajout va récupérer cet état pour se pré-remplir
    };

    // --- SUPPRESSION / RESET ---
    const deleteHabit = async (id) => {
        if (!window.confirm("Supprimer DÉFINITIVEMENT cette habitude et tout son historique ?")) return;

        // Suppression en base de données
        const { error: logsErr } = await supabase.from('habit_logs').delete().eq('habit_id', id);
        if (logsErr) { alert(`Erreur suppression historique : ${logsErr.message}`); return; }
        const { error: habErr } = await supabase.from('habits').delete().eq('id', id);
        if (habErr) { alert(`Erreur suppression habitude : ${habErr.message}`); return; }

        // Mise à jour de l'interface une fois supprimée en DB
        const nextHabits = habits.filter(h => h.id !== id);
        setHabits(nextHabits);
        syncAppHabits(nextHabits);
        setLogs(logs.filter(l => l.habit_id !== id));
        if (editingHabit && editingHabit.id === id) setEditingHabit(null);
    };

    const resetHabitHistory = async (id) => {
        if (!window.confirm("Voulez-vous vraiment remettre l'historique de cette habitude à ZÉRO ? Cela effacera tous les jours cochés, mais l'habitude restera.")) return;
        const { error } = await supabase.from('habit_logs').delete().eq('habit_id', id);
        if (error) { alert(`Erreur réinitialisation historique : ${error.message}`); return; }
        setLogs(logs.filter(l => l.habit_id !== id));
        const nextHabits = habits.map(h => h.id === id ? { ...h, history: [] } : h);
        setHabits(nextHabits);
        syncAppHabits(nextHabits);
    };

    const stats = useMemo(() => {
        const today = new Date();
        today.setHours(12, 0, 0, 0);
        const engineOpts = { globalStartDate };

        const dates = [];
        for (let i = statRange - 1; i >= 0; i--) {
            const d = new Date(today);
            d.setDate(d.getDate() - i);
            dates.push({
                str: getLocalYYYYMMDD(d),
                dayIndex: d.getDay(),
            });
        }

        const logSetByHabit = {};
        const effectiveStartByHabit = {};
        const compensatedByHabit = {};
        habits.forEach(h => {
            logSetByHabit[h.id] = getHabitDoneSet(h, logs);
            effectiveStartByHabit[h.id] = getHabitEffectiveStartDate(h, logs, globalStartDate);
            compensatedByHabit[h.id] = new Set();
            if (isHabitCatchup(h)) {
                const seenCycleKeys = new Set();
                dates.forEach(d => {
                    const dt = new Date(`${d.str}T12:00:00`);
                    const ev = evaluateHabitWeek(h, logs, dt, today, engineOpts);
                    const key = `${ev.cycleKey || d.str}:${ev.cycleDays || 7}`;
                    if (!seenCycleKeys.has(key)) {
                        seenCycleKeys.add(key);
                        ev.weekDays.forEach(wd => {
                            if (wd.isCompensated) compensatedByHabit[h.id].add(wd.dateStr);
                        });
                    }
                });
            }
        });

        let totalGlobalPossible = 0;
        let totalGlobalDone = 0;

        const domainStats = categories.map(cat => {
            const catHabits = habits.filter(h => h.category_id === cat.id);
            if (catHabits.length === 0) return null;

            let totalPossible = 0;
            let totalDone = 0;

            catHabits.forEach(h => {
                const hLogs = logSetByHabit[h.id] || new Set();
                const effectiveStart = effectiveStartByHabit[h.id];
                const scheduledDays = getHabitDays(h);
                const imp = getHabitImportance(h);
                dates.forEach(d => {
                    const isActiveDay = !effectiveStart || d.str >= effectiveStart;
                    const isDone = isActiveDay && hLogs.has(d.str);
                    const isScheduled = isActiveDay && scheduledDays.includes(d.dayIndex);
                    const isCompensated = compensatedByHabit[h.id]?.has(d.str);
                    if (isDone) {
                        totalDone += imp;
                        totalPossible += imp;
                    } else if (isScheduled && !h.is_archived && !isCompensated) {
                        totalPossible += imp;
                    }
                });
            });

            return {
                ...cat,
                type: 'category',
                percent: totalPossible === 0 ? null : Math.round((totalDone / totalPossible) * 100),
            };
        }).filter(Boolean);

        const todayISO = getLocalYYYYMMDD(today);
        const habitStats = habits.map(h => {
            const hLogs = logSetByHabit[h.id] || new Set();
            const effectiveStart = effectiveStartByHabit[h.id];
            const scheduledDays = getHabitDays(h);
            const imp = getHabitImportance(h);
            let totalPossible = 0;
            let totalDone = 0;
            let doneSessions = 0;
            let plannedSessions = 0;

            dates.forEach(d => {
                const isActiveDay = !effectiveStart || d.str >= effectiveStart;
                const isDone = isActiveDay && hLogs.has(d.str);
                const isScheduled = isActiveDay && scheduledDays.includes(d.dayIndex);
                const isCompensated = compensatedByHabit[h.id]?.has(d.str);
                if (isDone) {
                    doneSessions++;
                    plannedSessions++;
                    totalDone += imp;
                    totalPossible += imp;
                } else if (isScheduled && !h.is_archived && !isCompensated) {
                    plannedSessions++;
                    totalPossible += imp;
                }
            });

            const catName = categories.find(c => c.id === h.category_id)?.name || 'Sans domaine';
            const streak = calculateHabitStreak(h, logs, today, engineOpts);
            const notStartedYet = Boolean(effectiveStart && effectiveStart > todayISO);

            return {
                id: h.id,
                name: h.name,
                icon: h.icon,
                categoryName: catName,
                catchup: isHabitCatchup(h),
                cycleDays: getHabitCycleDays(h),
                effectiveStart,
                notStartedYet,
                importance: imp,
                streak,
                doneSessions,
                plannedSessions,
                percent: totalPossible === 0 ? null : Math.round((totalDone / totalPossible) * 100),
            };
        }).sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1));

        let perfectDaysCount = 0;
        let activeDaysCount = 0;
        const weekdayBuckets = FRENCH_WEEK_ORDER.map(d => ({
            dayIndex: d.dayIndex,
            label: d.label,
            done: 0,
            possible: 0,
        }));

        const consistencyData = dates.map(dObj => {
            let activeHabitsCount = 0;
            let doneCount = 0;

            habits.forEach(h => {
                const effectiveStart = effectiveStartByHabit[h.id];
                const isActiveDay = !effectiveStart || dObj.str >= effectiveStart;
                const isDone = isActiveDay && (logSetByHabit[h.id] || new Set()).has(dObj.str);
                const scheduledDays = getHabitDays(h);
                const isScheduled = isActiveDay && scheduledDays.includes(dObj.dayIndex);
                const isCompensated = compensatedByHabit[h.id]?.has(dObj.str);
                const imp = getHabitImportance(h);

                if (isDone) {
                    doneCount += imp;
                    activeHabitsCount += imp;
                } else if (isScheduled && !h.is_archived && !isCompensated) {
                    activeHabitsCount += imp;
                }
            });

            totalGlobalDone += doneCount;
            totalGlobalPossible += activeHabitsCount;

            const bucket = weekdayBuckets.find(b => b.dayIndex === dObj.dayIndex);
            if (bucket) {
                bucket.done += doneCount;
                bucket.possible += activeHabitsCount;
            }

            if (activeHabitsCount === 0) return null;
            activeDaysCount++;
            const pct = Math.round((doneCount / activeHabitsCount) * 100);
            if (pct === 100) perfectDaysCount++;
            return pct;
        });

        const weekdayStats = weekdayBuckets.map(b => ({
            ...b,
            percent: b.possible > 0 ? Math.round((b.done / b.possible) * 100) : null,
        }));

        const globalPercent = totalGlobalPossible > 0 ? Math.round((totalGlobalDone / totalGlobalPossible) * 100) : null;
        const maxStreak = habitStats.reduce((m, h) => Math.max(m, h.streak), 0);

        return {
            domainStats,
            habitStats,
            consistencyData,
            weekdayStats,
            globalPercent,
            perfectDaysCount,
            activeDaysCount,
            maxStreak,
            dates: dates.map(d => d.str),
        };
    }, [statRange, categories, habits, logs, globalStartDate]);

    const changeDate = (days) => {
        const newDate = new Date(selectedDate);
        newDate.setDate(newDate.getDate() + days);
        setSelectedDate(newDate);
    };

    const isToday = getLocalYYYYMMDD(selectedDate) === getLocalYYYYMMDD(new Date());
    const dateStr = getLocalYYYYMMDD(selectedDate);

    const weeklySummary = useMemo(
        () => computeWeeklySummary(habits, logs, selectedDate, new Date(), { globalStartDate }),
        [habits, logs, selectedDate, globalStartDate]
    );

    const currentWeeklySummary = useMemo(
        () => computeWeeklySummary(habits, logs, new Date(), new Date(), { globalStartDate }),
        [habits, logs, globalStartDate]
    );

    const currentEvalByHabitId = useMemo(() => {
        const map = {};
        currentWeeklySummary.evaluations.forEach(ev => { map[ev.habit.id] = ev; });
        return map;
    }, [currentWeeklySummary]);

    const evalByHabitId = useMemo(() => {
        const map = {};
        weeklySummary.evaluations.forEach(ev => { map[ev.habit.id] = ev; });
        return map;
    }, [weeklySummary]);

    const streakByHabitId = useMemo(() => {
        const map = {};
        const today = new Date();
        habits.forEach(h => {
            map[h.id] = calculateHabitStreak(h, logs, today, { globalStartDate });
        });
        return map;
    }, [habits, logs, globalStartDate]);

    const visibleHabits = useMemo(
        () => weeklySummary.evaluations.filter(ev => ev.isDueOnTarget).map(ev => ev.habit),
        [weeklySummary]
    );

    const tomorrowHabits = useMemo(
        () => weeklySummary.evaluations
            .filter(ev => ev.isDueTomorrow)
            .map(ev => ({ ...ev.habit, _isCatchupTomorrow: ev.isCatchupTomorrow })),
        [weeklySummary]
    );

    const uncategorizedVisibleHabits = visibleHabits.filter(h => !h.category_id);
    const categorizedVisibleHabits = categories.map(cat => ({
        ...cat,
        habits: visibleHabits.filter(h => h.category_id === cat.id)
    })).filter(c => c.habits.length > 0);

    const activeHabitsForManagement = habits;

    const dailyProgress = useMemo(() => {
        if (visibleHabits.length === 0) return 0;
        let totalImp = 0;
        let doneImp = 0;
        let hasCompensated = false;

        visibleHabits.forEach(h => {
            const isDone = Boolean(evalByHabitId[h.id]?.isDoneOnTarget);
            const dayInfo = evalByHabitId[h.id]?.weekDays?.find(w => w.dateStr === dateStr);
            const imp = getHabitImportance(h);
            if (isDone) {
                doneImp += imp;
                totalImp += imp;
            } else if (dayInfo?.isCompensated) {
                hasCompensated = true;
            } else {
                totalImp += imp;
            }
        });

        if (totalImp === 0) return hasCompensated ? 100 : 0;
        return Math.round((doneImp / totalImp) * 100);
    }, [visibleHabits, logs, dateStr, evalByHabitId]);

    return (
        <div className="flex flex-col h-full bg-zinc-100 dark:bg-[#09090b] transition-colors duration-200">
            {/* HEADER */}
            <div className="bg-white dark:bg-[#111113] border-b border-zinc-200 dark:border-zinc-800 px-6 md:px-8 py-4 flex flex-wrap justify-between items-center gap-3 shrink-0 z-30">
                <div className="flex bg-zinc-100 dark:bg-[#09090b] p-1 rounded-xl border border-zinc-200 dark:border-zinc-800">
                    <button onClick={() => setActiveTab('daily')} className={`flex items-center gap-2 px-5 py-2 rounded-lg text-xs font-mono font-bold transition-all ${activeTab === 'daily' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'}`}>
                        <CheckCircle2 size={15} /> AUJOURD'HUI
                    </button>
                    <button onClick={() => setActiveTab('stats')} className={`flex items-center gap-2 px-5 py-2 rounded-lg text-xs font-mono font-bold transition-all ${activeTab === 'stats' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'}`}>
                        <BarChart2 size={15} /> ANALYSE
                    </button>
                    <button onClick={() => setActiveTab('settings')} className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-mono font-bold transition-all ${activeTab === 'settings' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'}`}>
                        <Settings size={16} />
                    </button>
                </div>

                <button
                    type="button"
                    onClick={() => setIsWeekPreviewOpen(prev => !prev)}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-mono font-bold border transition-all ${isWeekPreviewOpen
                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                        : 'bg-zinc-50 dark:bg-[#09090b] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                        }`}
                    title="Afficher / masquer l'aperçu calendrier de la semaine"
                >
                    <Calendar size={14} />
                    <span>Aperçu semaine</span>
                </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 md:px-6 py-6 custom-scrollbar">
                {isWeekPreviewOpen && (
                    <div className="mb-6 animate-in fade-in slide-in-from-top-2 duration-200">
                        <HabitWeekOverview
                            habits={habits}
                            logs={logs}
                            refDate={selectedDate}
                            selectedDateStr={activeTab === 'daily' ? dateStr : ''}
                            isDaySelectable={(day) => !day.isFuture}
                            onSelectDay={(dateObj, day) => {
                                if (day?.isFuture) return;
                                setSelectedDate(dateObj);
                                setActiveTab('daily');
                            }}
                            globalStartDate={globalStartDate}
                            onClose={() => setIsWeekPreviewOpen(false)}
                        />
                    </div>
                )}

                {/* VUE QUOTIDIENNE */}
                {activeTab === 'daily' && (
                    <div className="w-full space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
                        <div className="bg-white dark:bg-[#111113] rounded-2xl p-6 md:p-7 border border-zinc-200 dark:border-zinc-800 flex flex-col md:flex-row items-center gap-8">
                            <div className="relative w-28 h-28 flex items-center justify-center shrink-0">
                                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                                    <circle cx="50" cy="50" r="42" stroke="currentColor" strokeWidth="9" fill="none" className="text-zinc-200 dark:text-zinc-800" />
                                    <circle cx="50" cy="50" r="42" stroke="currentColor" strokeWidth="9" fill="none" strokeDasharray="263.89" strokeDashoffset={263.89 - (dailyProgress / 100) * 263.89} className="text-zinc-900 dark:text-white transition-all duration-1000 ease-out" strokeLinecap="round" />
                                </svg>
                                <div className="absolute flex flex-col items-center">
                                    <span className="text-2xl font-mono font-bold dark:text-white">{dailyProgress}%</span>
                                </div>
                            </div>
                            <div className="flex-1 text-center md:text-left">
                                <div className="flex items-center justify-center md:justify-start gap-3 mb-2">
                                    <button onClick={() => changeDate(-1)} className="p-2 hover:bg-zinc-100 dark:hover:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg transition-colors text-zinc-500"><ChevronLeft size={18} /></button>
                                    <h3 className="font-bold text-2xl capitalize dark:text-white">
                                        {selectedDate.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
                                    </h3>
                                    <button onClick={() => changeDate(1)} className={`p-2 hover:bg-zinc-100 dark:hover:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg transition-colors text-zinc-500 ${isToday ? 'invisible' : ''}`} disabled={isToday}><ChevronRight size={18} /></button>
                                </div>
                                <p className="text-zinc-500 font-mono text-sm">Focus du jour : {visibleHabits.filter(h => evalByHabitId[h.id]?.isDoneOnTarget).length} / {visibleHabits.length} tâches accomplies.</p>
                            </div>
                        </div>

                        {/* JAUGE SEMAINE INTELLIGENTE */}
                        {habits.length > 0 && (
                            <div className="bg-white dark:bg-[#111113] rounded-2xl p-5 md:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                        <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-zinc-500">
                                            Accomplissement {weeklySummary.extendedCycleCount > 0 ? 'Cycles (Lun→Dim + 10j/14j)' : 'Semaine (Lun → Dim)'}
                                        </span>
                                        <div className="flex items-baseline gap-3 mt-1">
                                            <span className="text-2xl font-mono font-bold text-zinc-900 dark:text-white">{weeklySummary.percent}%</span>
                                            <span className="text-xs font-mono text-zinc-500">
                                                {weeklySummary.totalSessionsDone} / {weeklySummary.totalSessionsTarget} séances
                                            </span>
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                                        {weeklySummary.totalCatchupPending > 0 && (
                                            <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-500 font-bold flex items-center gap-1.5">
                                                <RefreshCw size={12} /> {weeklySummary.totalCatchupPending} à rattraper
                                            </span>
                                        )}
                                        {weeklySummary.totalMissedSessions > 0 && (
                                            <span className="px-2.5 py-1 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-500 font-bold flex items-center gap-1.5">
                                                <AlertTriangle size={12} /> {weeklySummary.totalMissedSessions} ratée(s)
                                            </span>
                                        )}
                                        {weeklySummary.totalCatchupPending === 0 && weeklySummary.totalMissedSessions === 0 && (
                                            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 font-bold">
                                                {weeklySummary.extendedCycleCount > 0 ? 'Cycles propres' : 'Semaine propre'}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div className="w-full h-2.5 bg-zinc-100 dark:bg-zinc-900 rounded-full overflow-hidden flex border border-zinc-200 dark:border-zinc-800">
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

                                {(weeklySummary.missedItems.length > 0 || weeklySummary.catchupItems.length > 0 || weeklySummary.notStartedCount > 0) && (
                                    <div className="flex flex-wrap gap-2 pt-1">
                                        {weeklySummary.catchupItems.map(item => (
                                            <span key={`cu-${item.id}`} className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-amber-500/30 text-amber-400">
                                                Rattrapage : {item.name} ({item.count}x{item.cycleDays > 7 ? ` · ${item.cycleDays}j` : ''})
                                            </span>
                                        ))}
                                        {weeklySummary.missedItems.map(item => (
                                            <span key={`ms-${item.id}`} className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-rose-500/30 text-rose-400">
                                                Raté : {item.name} ({item.labels.join(', ')})
                                            </span>
                                        ))}
                                        {weeklySummary.evaluations
                                            .filter(ev => ev.isNotStartedOnTarget && ev.effectiveStartDate && ev.effectiveStartDate > dateStr)
                                            .map(ev => (
                                                <span key={`ns-${ev.habit.id}`} className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-500">
                                                    À venir : {ev.habit.name} (dès {new Date(`${ev.effectiveStartDate}T12:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })})
                                                </span>
                                            ))}
                                    </div>
                                )}
                            </div>
                        )}

                        {loading ? (
                            <div className="flex flex-col items-center justify-center py-20 gap-4">
                                <Loader2 className="animate-spin text-zinc-900 dark:text-white w-10 h-10" />
                            </div>
                        ) : visibleHabits.length === 0 ? (
                            <div className="text-center py-14 bg-white dark:bg-[#111113] rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800">
                                <h3 className="text-sm font-mono font-semibold text-zinc-500 uppercase tracking-wider">Aucune habitude programmée</h3>
                            </div>
                        ) : (
                            <div className="space-y-10">
                                {uncategorizedVisibleHabits.length > 0 && (
                                    <div className="animate-in fade-in duration-500">
                                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                            {uncategorizedVisibleHabits.map(h => (
                                                <HabitCard
                                                    key={h.id}
                                                    habit={h}
                                                    evalInfo={evalByHabitId[h.id]}
                                                    streak={streakByHabitId[h.id] || 0}
                                                    justCompleted={recentlyCheckedId === h.id}
                                                    dateStr={dateStr}
                                                    isToday={isToday}
                                                    isDone={Boolean(evalByHabitId[h.id]?.isDoneOnTarget)}
                                                    isProcessing={processingHabits.has(h.id)}
                                                    onToggle={() => toggleHabit(h.id)}
                                                />
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {categorizedVisibleHabits.map(cat => (
                                    <div key={cat.id} className="animate-in fade-in duration-500">
                                        <div className="flex items-center justify-between px-1 mb-4 border-b border-zinc-200 dark:border-zinc-800 pb-2">
                                            <h4 className="font-bold text-base text-zinc-800 dark:text-white flex items-center gap-2.5">
                                                <span className={`w-2.5 h-2.5 rounded-full ${cat.color || 'bg-zinc-400'}`}></span>
                                                {cat.name}
                                            </h4>
                                            <span className="text-xs font-mono bg-zinc-100 dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 px-2.5 py-0.5 rounded-md text-zinc-500">
                                                {cat.habits.filter(h => evalByHabitId[h.id]?.isDoneOnTarget).length}/{cat.habits.length}
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                            {cat.habits.map(h => (
                                                <HabitCard
                                                    key={h.id}
                                                    habit={h}
                                                    evalInfo={evalByHabitId[h.id]}
                                                    streak={streakByHabitId[h.id] || 0}
                                                    justCompleted={recentlyCheckedId === h.id}
                                                    dateStr={dateStr}
                                                    isToday={isToday}
                                                    isDone={Boolean(evalByHabitId[h.id]?.isDoneOnTarget)}
                                                    isProcessing={processingHabits.has(h.id)}
                                                    onToggle={() => toggleHabit(h.id)}
                                                />
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Aperçu Demain */}
                        {tomorrowHabits.length > 0 && isToday && (
                            <div className="mt-12 pt-8 pb-8 border-t border-zinc-200 dark:border-zinc-800">
                                <h4 className="font-bold text-lg text-zinc-800 dark:text-white flex items-center gap-3 mb-5">
                                    Prévu pour Demain
                                </h4>
                                <div className="flex flex-wrap gap-3">
                                    {tomorrowHabits.map(h => {
                                        const cMeta = getHabitColorMeta(h);
                                        return (
                                            <div key={h.id} className={`bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 flex items-center gap-2.5 opacity-75 hover:opacity-100 transition-opacity ${cMeta ? cMeta.borderLeftCls : ''}`}>
                                                {cMeta && <span className={`w-2 h-2 rounded-full shrink-0 ${cMeta.dotCls}`} />}
                                                <DynamicIcon name={h.icon} size={16} className="text-zinc-500" />
                                                <span className="font-medium text-zinc-700 dark:text-zinc-300 text-sm">{h.name}</span>
                                                {h._isCatchupTomorrow && (
                                                    <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 border border-amber-500/30">Rattrapage</span>
                                                )}
                                                {getHabitImportance(h) > 1 && (
                                                    <span className="text-[10px] font-mono bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 px-1.5 py-0.5 rounded ml-1">x{getHabitImportance(h)}</span>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* VUE ANALYSE */}
                {activeTab === 'stats' && (
                    <div className="w-full space-y-6 animate-in fade-in duration-300">
                        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                            <div className="bg-zinc-200/70 dark:bg-[#111113] p-1 rounded-xl flex gap-1 border border-zinc-200 dark:border-zinc-800 flex-wrap">
                                {[4, 7, 10, 15, 21, 30, 40, 50, 60].map(d => (
                                    <button key={d} onClick={() => setStatRange(d)} className={`px-3 py-1.5 rounded-lg text-[10px] font-mono font-bold uppercase tracking-wider transition-all ${statRange === d ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'}`}>{d} Jours</button>
                                ))}
                            </div>
                        </div>

                        {/* 4 KPIs PÉRIODE */}
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                            <div className="bg-white dark:bg-[#111113] p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800">
                                <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-500">Consistance ({statRange}j)</span>
                                <p className="text-2xl font-mono font-bold text-zinc-900 dark:text-white mt-1.5">
                                    {stats.globalPercent === null ? '—' : `${stats.globalPercent}%`}
                                </p>
                            </div>
                            <div className="bg-white dark:bg-[#111113] p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800">
                                <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-500">Jours Parfaits (100%)</span>
                                <p className="text-2xl font-mono font-bold text-emerald-500 mt-1.5">{stats.perfectDaysCount} <span className="text-xs text-zinc-500 font-normal">/ {stats.activeDaysCount}j actifs</span></p>
                            </div>
                            <div className="bg-white dark:bg-[#111113] p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800">
                                <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-500">Meilleure Série Active</span>
                                <div className="flex items-center gap-2 mt-1.5">
                                    <Flame
                                        size={19}
                                        strokeWidth={2.4}
                                        className={stats.maxStreak >= 7 ? 'text-amber-500 fill-amber-500/25' : stats.maxStreak >= 1 ? 'text-zinc-900 dark:text-white' : 'text-zinc-400'}
                                    />
                                    <p className="text-2xl font-mono font-bold text-zinc-900 dark:text-white tabular-nums">{stats.maxStreak}j</p>
                                </div>
                            </div>
                            <div className="bg-white dark:bg-[#111113] p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800">
                                <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-500">
                                    {currentWeeklySummary.extendedCycleCount > 0 ? 'Cycles en cours' : 'Semaine en cours'}
                                </span>
                                <p className="text-2xl font-mono font-bold text-zinc-900 dark:text-white mt-1.5">
                                    {currentWeeklySummary.percent}%
                                    <span className="text-xs text-zinc-500 font-normal ml-2">{currentWeeklySummary.totalSessionsDone}/{currentWeeklySummary.totalSessionsTarget}</span>
                                </p>
                            </div>
                        </div>

                        {/* COURBE JOURNALIÈRE + PERFORMANCE PAR JOUR */}
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                            <div className="lg:col-span-2 bg-white dark:bg-[#111113] p-6 md:p-7 rounded-2xl border border-zinc-200 dark:border-zinc-800">
                                <div className="flex items-center justify-between mb-5">
                                    <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-zinc-500">Régularité quotidienne</span>
                                    <span className="text-xs font-mono font-bold text-zinc-900 dark:text-white">
                                        Moyenne : {stats.globalPercent === null ? '—' : `${stats.globalPercent}%`}
                                    </span>
                                </div>
                                <div className="h-64 w-full flex items-end justify-between gap-1 md:gap-1.5">
                                    {stats.consistencyData.map((val, i) => (
                                        <div key={i} className="flex-1 flex flex-col justify-end group relative h-full">
                                            <div
                                                className={`w-full rounded-t-md transition-all duration-500 ease-out hover:brightness-110 ${val === null ? 'bg-zinc-200/40 dark:bg-zinc-800/40 border border-dashed border-zinc-300 dark:border-zinc-800 h-1.5' : val >= 80 ? 'bg-zinc-900 dark:bg-white' : val >= 50 ? 'bg-zinc-500 dark:bg-zinc-400' : val > 0 ? 'bg-zinc-300 dark:bg-zinc-700' : 'bg-zinc-100 dark:bg-zinc-900 h-2'}`}
                                                style={{ height: val === null ? '6px' : val > 0 ? `${Math.max(val, 5)}%` : '8px' }}
                                            ></div>
                                            <div className="absolute bottom-full mb-3 left-1/2 -translate-x-1/2 hidden group-hover:flex flex-col items-center z-20 pointer-events-none">
                                                <div className="bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-[10px] px-2.5 py-1.5 rounded-lg shadow-xl whitespace-nowrap font-mono font-bold uppercase">
                                                    {new Date(`${stats.dates[i]}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} <span className="ml-1.5">{val === null ? 'Non démarré' : `${val}%`}</span>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="bg-white dark:bg-[#111113] p-6 md:p-7 rounded-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between">
                                <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-zinc-500 mb-4">Performance par jour</span>
                                <div className="space-y-3">
                                    {stats.weekdayStats.map(w => (
                                        <div key={w.dayIndex} className="flex items-center gap-3">
                                            <span className="w-8 text-[11px] font-mono font-bold text-zinc-500 uppercase">{w.label}</span>
                                            <div className="flex-1 h-2 bg-zinc-100 dark:bg-zinc-900 rounded-full overflow-hidden">
                                                <div
                                                    className={`h-full rounded-full transition-all duration-500 ${w.percent === null ? 'bg-zinc-300 dark:bg-zinc-800' : w.percent >= 80 ? 'bg-zinc-900 dark:bg-white' : w.percent >= 50 ? 'bg-zinc-500' : 'bg-rose-500'}`}
                                                    style={{ width: `${w.percent ?? 0}%` }}
                                                />
                                            </div>
                                            <span className="w-10 text-right text-[11px] font-mono font-bold text-zinc-900 dark:text-white">{w.percent === null ? '—' : `${w.percent}%`}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* DOMAINES */}
                        {stats.domainStats.length > 0 && (
                            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                                {stats.domainStats.map(cat => (
                                    <div key={'cat-' + cat.id} className="bg-white dark:bg-[#111113] p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col items-center transition-all duration-200 hover:border-zinc-400 dark:hover:border-zinc-600">
                                        <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest mb-3 text-center truncate w-full">{cat.name}</span>
                                        <div className="relative w-16 h-16 flex items-center justify-center">
                                            <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                                                <path className="text-zinc-200 dark:text-zinc-800" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="currentColor" strokeWidth="4" />
                                                <path className="text-zinc-900 dark:text-white transition-all duration-1000 ease-in-out" strokeDasharray={`${cat.percent ?? 0}, 100`} d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
                                            </svg>
                                            <span className="absolute text-sm font-mono font-bold dark:text-white">{cat.percent === null ? '—' : `${cat.percent}%`}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* DÉTAIL DE TOUTES LES HABITUDES */}
                        {stats.habitStats.length > 0 && (
                            <div className="bg-white dark:bg-[#111113] p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-4">
                                <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-zinc-500 block">Détail par habitude ({statRange} jours)</span>
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                    {stats.habitStats.map(hab => {
                                        const ev = currentEvalByHabitId[hab.id];
                                        return (
                                            <div key={hab.id} className="p-4 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        <DynamicIcon name={hab.icon} size={15} className="text-zinc-400 shrink-0" />
                                                        <span className="font-semibold text-sm text-zinc-900 dark:text-white truncate">{hab.name}</span>
                                                    </div>
                                                    <span className="font-mono font-bold text-sm text-zinc-900 dark:text-white shrink-0">
                                                        {hab.percent === null ? '—' : `${hab.percent}%`}
                                                    </span>
                                                </div>
                                                <div className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-900 rounded-full overflow-hidden">
                                                    <div
                                                        className={`h-full rounded-full ${hab.percent === null ? 'bg-zinc-300 dark:bg-zinc-800' : hab.percent >= 80 ? 'bg-zinc-900 dark:bg-white' : hab.percent >= 50 ? 'bg-zinc-500' : 'bg-rose-500'}`}
                                                        style={{ width: `${hab.percent ?? 0}%` }}
                                                    />
                                                </div>
                                                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-zinc-500">
                                                    <div className="flex items-center gap-2">
                                                        <span>
                                                            {hab.notStartedYet && hab.plannedSessions === 0
                                                                ? `Démarre le ${new Date(`${hab.effectiveStart}T12:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}`
                                                                : `${hab.doneSessions}/${hab.plannedSessions} séances`}
                                                        </span>
                                                        {!hab.notStartedYet && hab.streak > 0 && (
                                                            <HabitStreakBadge streak={hab.streak} catchup={hab.catchup} size="xs" />
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-1.5">
                                                        {hab.cycleDays > 7 && (
                                                            <span className="px-1.5 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 text-zinc-500">
                                                                {hab.cycleDays}j
                                                            </span>
                                                        )}
                                                        <span className={`px-1.5 py-0.5 rounded border ${hab.catchup ? 'border-amber-500/30 text-amber-500 bg-amber-500/10' : 'border-zinc-300 dark:border-zinc-800 text-zinc-500'}`}>
                                                            {hab.catchup ? 'Rattrapable' : 'Strict'}
                                                        </span>
                                                        {ev && ev.missedCount > 0 && (
                                                            <span className="px-1.5 py-0.5 rounded bg-rose-500/10 border border-rose-500/30 text-rose-500">
                                                                {ev.missedCount} raté(s) cycle
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* VUE REGLAGES (MISE EN SERVICE GLOBALE + DOMAINES + CATALOGUE) */}
                {activeTab === 'settings' && (
                    <div className="w-full space-y-6 animate-in fade-in duration-300">
                        <div className="bg-white dark:bg-[#111113] p-6 md:p-7 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-4">
                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                                <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2.5">
                                        <h3 className="font-bold text-base dark:text-white flex items-center gap-2 uppercase tracking-wider">
                                            <Calendar size={17} /> Date de mise en service du Tracker
                                        </h3>
                                        {globalStartDate && (
                                            <span className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-600 dark:text-zinc-300">
                                                Dès le {new Date(`${globalStartDate}T12:00:00`).toLocaleDateString('fr-FR')}
                                            </span>
                                        )}
                                    </div>
                                    {startDateFeedback && (
                                        <p className="text-[11px] font-mono font-bold text-emerald-500 pt-1">
                                            ✓ {startDateFeedback}
                                        </p>
                                    )}
                                </div>

                                {!isGlobalDateUnlocked ? (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setIsGlobalDateUnlocked(true);
                                            setPendingGlobalDate(null);
                                        }}
                                        className="px-4 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090b] hover:border-zinc-500 text-xs font-mono font-bold text-zinc-800 dark:text-zinc-200 flex items-center gap-2 shrink-0"
                                    >
                                        <Lock size={14} /> Modifier la date globale
                                    </button>
                                ) : (
                                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                                        <input
                                            type="date"
                                            value={pendingGlobalDate !== null ? pendingGlobalDate : globalStartDate}
                                            onChange={(e) => setPendingGlobalDate(e.target.value)}
                                            className="px-3 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-mono text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setPendingGlobalDate(addDaysISO(toLocalISO(new Date()), -1))}
                                            className={`px-3 py-2 rounded-lg border text-[11px] font-mono font-bold ${(pendingGlobalDate ?? globalStartDate) === addDaysISO(toLocalISO(new Date()), -1) ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'}`}
                                        >
                                            Hier
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setPendingGlobalDate(toLocalISO(new Date()))}
                                            className={`px-3 py-2 rounded-lg border text-[11px] font-mono font-bold ${(pendingGlobalDate ?? globalStartDate) === toLocalISO(new Date()) ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'}`}
                                        >
                                            Aujourd&apos;hui
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setPendingGlobalDate(addDaysISO(toLocalISO(new Date()), 1))}
                                            className={`px-3 py-2 rounded-lg border text-[11px] font-mono font-bold ${(pendingGlobalDate ?? globalStartDate) === addDaysISO(toLocalISO(new Date()), 1) ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'}`}
                                        >
                                            Demain
                                        </button>
                                        {(globalStartDate || habits.some(h => getHabitExplicitStartDate(h))) && (
                                            <button
                                                type="button"
                                                onClick={() => setPendingGlobalDate('')}
                                                className={`px-3 py-2 rounded-lg border text-[11px] font-mono font-bold ${pendingGlobalDate === '' ? 'bg-rose-600 text-white border-rose-600' : 'border-zinc-200 dark:border-zinc-800 text-rose-500 hover:bg-rose-500/10'}`}
                                            >
                                                Effacer
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setPendingGlobalDate(null);
                                                setIsGlobalDateUnlocked(false);
                                            }}
                                            className="px-2.5 py-2 rounded-lg text-[11px] font-mono text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                        >
                                            Fermer
                                        </button>
                                    </div>
                                )}
                            </div>

                            {/* Étape 2 : Confirmation explicite avant écrasement des dates individuelles */}
                            {isGlobalDateUnlocked && pendingGlobalDate !== null && (() => {
                                const targetLabel = pendingGlobalDate
                                    ? new Date(`${pendingGlobalDate}T12:00:00`).toLocaleDateString('fr-FR')
                                    : 'Effacer la date globale';

                                return (
                                    <div className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 flex flex-wrap items-center justify-between gap-3">
                                        <div className="flex items-center gap-2.5 text-xs font-mono">
                                            <AlertTriangle size={16} className="text-amber-500 shrink-0" />
                                            <span className="font-bold text-zinc-900 dark:text-white">
                                                Appliquer « {targetLabel} » aux {habits.length} habitude(s) ?
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => setPendingGlobalDate(null)}
                                                className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] text-xs font-mono text-zinc-600 dark:text-zinc-300"
                                            >
                                                Annuler
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => applyGlobalStartDate(pendingGlobalDate)}
                                                className="px-4 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold hover:opacity-90"
                                            >
                                                Confirmer ({habits.length})
                                            </button>
                                        </div>
                                    </div>
                                );
                            })()}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="bg-white dark:bg-[#111113] p-6 md:p-7 rounded-2xl border border-zinc-200 dark:border-zinc-800">
                            <h3 className="font-bold text-lg mb-6 dark:text-white flex items-center gap-2.5"><List size={18} /> Domaines</h3>
                            <div className="space-y-2.5 mb-6">
                                {categories.map(c => (
                                    <div key={c.id} className="flex justify-between items-center p-3.5 bg-zinc-50 dark:bg-[#09090b] rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-700 transition-all">
                                        <div className="flex items-center gap-3">
                                            <div className={`w-2.5 h-2.5 rounded-full ${c.color || 'bg-zinc-400'}`}></div>
                                            <span className="font-semibold text-sm text-zinc-800 dark:text-zinc-200">{c.name}</span>
                                        </div>
                                        <button onClick={() => deleteCategory(c.id)} className="p-1.5 text-zinc-400 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-all"><Trash2 size={15} /></button>
                                    </div>
                                ))}
                            </div>
                            <form onSubmit={(e) => { e.preventDefault(); const name = e.target.catName.value; const color = e.target.catColor.value; if (name) { addCategory(name, color); e.target.reset(); } }} className="flex gap-2 pt-5 border-t border-zinc-200 dark:border-zinc-800">
                                <input name="catName" placeholder="Nom..." className="flex-1 p-2.5 bg-zinc-50 dark:bg-[#09090b] rounded-xl outline-none border border-zinc-200 dark:border-zinc-800 focus:border-zinc-500 dark:text-white transition-all text-sm font-medium" required />
                                <select name="catColor" className="p-2.5 bg-zinc-50 dark:bg-[#09090b] rounded-xl outline-none border border-zinc-200 dark:border-zinc-800 focus:border-zinc-500 dark:text-white cursor-pointer text-sm font-medium">
                                    <option value="bg-blue-500">Bleu</option>
                                    <option value="bg-green-500">Vert</option>
                                    <option value="bg-purple-500">Violet</option>
                                    <option value="bg-orange-500">Orange</option>
                                    <option value="bg-red-500">Rouge</option>
                                </select>
                                <button type="submit" className="p-2.5 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-xl hover:opacity-90 transition-all"><Plus size={18} /></button>
                            </form>
                        </div>

                        <div className="bg-white dark:bg-[#111113] p-6 md:p-7 rounded-2xl border border-zinc-200 dark:border-zinc-800">
                            <h3 className="font-bold text-lg mb-6 dark:text-white flex items-center gap-2.5"><Target size={18} /> Catalogue Habitudes</h3>
                            <div className="space-y-2.5 mb-6 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                                {activeHabitsForManagement.map(h => {
                                    const cMeta = getHabitColorMeta(h);
                                    return (
                                    <div key={h.id} className={`flex justify-between items-center p-3.5 bg-zinc-50 dark:bg-[#09090b] rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-700 transition-all group ${cMeta ? cMeta.borderLeftCls : ''}`}>
                                        <div>
                                            <div className="font-semibold text-sm text-zinc-800 dark:text-zinc-200 flex flex-wrap items-center gap-2">
                                                {cMeta && <span className={`w-2 h-2 rounded-full shrink-0 ${cMeta.dotCls}`} title={cMeta.label} />}
                                                <DynamicIcon name={h.icon} size={16} className="text-zinc-400" />
                                                <span>{h.name}</span>
                                                {getHabitCycleDays(h) > 7 && (
                                                    <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                                                        {getHabitCycleDays(h)}j
                                                    </span>
                                                )}
                                                {isHabitCatchup(h) && (
                                                    <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-500 border border-amber-500/30">Rattrapable</span>
                                                )}
                                                {getHabitExplicitStartDate(h) && (
                                                    <span className="text-[9px] font-mono text-zinc-500">
                                                        dès {new Date(`${getHabitExplicitStartDate(h)}T12:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex gap-1 mt-2">
                                                {FRENCH_WEEK_ORDER.map(d => (
                                                    <span key={d.dayIndex} className={`text-[8px] w-4 h-4 flex items-center justify-center rounded font-mono font-bold ${(getHabitDays(h)).includes(d.dayIndex) ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-400 dark:text-zinc-600'}`}>{d.short}</span>
                                                ))}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all">
                                            <button onClick={() => resetHabitHistory(h.id)} className="p-2 text-zinc-400 hover:text-amber-500 hover:bg-amber-500/10 rounded-lg transition-all" title="Remettre à zéro l'historique"><RotateCcw size={15} /></button>
                                            <button onClick={() => startEditingHabit(h)} className="p-2 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-all" title="Modifier"><Edit2 size={15} /></button>
                                            <button onClick={() => deleteHabit(h.id)} className="p-2 text-zinc-400 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-all" title="Supprimer complètement"><Trash2 size={15} /></button>
                                        </div>
                                    </div>
                                    );
                                })}
                            </div>

                            {/* COMPOSANT HABITCREATOR avec les props nécessaires */}
                            <HabitCreator
                                categories={categories}
                                onAdd={addHabit}
                                editingHabit={editingHabit}
                                onCancelEdit={() => setEditingHabit(null)}
                                globalStartDate={globalStartDate}
                            />
                        </div>
                    </div>
                    </div>
                )}
            </div>
        </div>
    );
}

function HabitCard({ habit, evalInfo, streak = 0, justCompleted = false, dateStr, isToday = true, isDone, isProcessing, onToggle, colorClass, iconColor }) {
    const colorMeta = getHabitColorMeta(habit);
    const isCatchup = Boolean(evalInfo?.isCatchupOnTarget);
    const dayInfo = evalInfo?.weekDays?.find(w => w.dateStr === dateStr);
    const isCompensated = !isDone && Boolean(dayInfo?.isCompensated);
    const subtitleText = isDone
        ? 'Complété'
        : isCompensated
            ? 'Reportée et rattrapée sur le cycle'
            : dayInfo?.status === 'missed'
                ? 'Séance manquée'
                : dayInfo?.status === 'deferred'
                    ? 'Manquée · à rattraper'
                    : isCatchup
                        ? (isToday ? 'Séance reportée à aujourd\'hui' : 'Séance de rattrapage')
                        : (isToday ? 'À faire aujourd\'hui' : 'Prévu ce jour');
    return (
        <div
            onClick={() => !isProcessing && onToggle()}
            className={`
                group relative flex items-center justify-between p-5 rounded-2xl border transition-all duration-200 cursor-pointer select-none active:scale-[0.99] overflow-hidden
                ${isDone || isCompensated
                    ? 'bg-zinc-50 dark:bg-[#09090b] border-zinc-300 dark:border-zinc-700'
                    : isCatchup
                        ? 'bg-white dark:bg-[#111113] border-amber-500/40 hover:border-amber-500'
                        : `bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 ${colorClass || ''}`
                }
                ${colorMeta ? colorMeta.borderLeftCls : ''}
            `}
        >
            <div className="flex items-center gap-4 relative z-10 min-w-0">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center transition-all duration-200 border shrink-0 ${isDone ? 'bg-zinc-900 dark:bg-white border-zinc-900 dark:border-white text-white dark:text-[#09090b]' : `${iconColor || 'bg-zinc-100 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-white'}`}`}>
                    {isProcessing ? (
                        <Loader2 size={20} className="animate-spin" />
                    ) : isDone ? (
                        <Check size={22} strokeWidth={3} />
                    ) : habit.icon ? (
                        <DynamicIcon name={habit.icon} size={20} />
                    ) : (
                        <Target size={20} />
                    )}
                </div>
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        {colorMeta && (
                            <span className={`w-2 h-2 rounded-full shrink-0 ${colorMeta.dotCls}`} title={colorMeta.label} />
                        )}
                        <span className={`text-base font-semibold block transition-all truncate ${isDone || isCompensated ? 'text-zinc-400 dark:text-zinc-500 line-through' : 'text-zinc-900 dark:text-zinc-100'}`}>
                            {habit.name}
                        </span>
                        {isCatchup && !isDone && (
                            <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 border border-amber-500/30">
                                Rattrapage
                            </span>
                        )}
                        {!isCatchup && !isDone && (evalInfo?.catchupPendingCount || 0) > 0 && (
                            <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-500 border border-amber-500/25">
                                +{evalInfo.catchupPendingCount} à rattraper
                            </span>
                        )}
                        {isCompensated && (
                            <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                                Rattrapée
                            </span>
                        )}
                    </div>
                    <span className="text-[11px] font-mono text-zinc-500">
                        {subtitleText}
                        {evalInfo ? ` • ${evalInfo.doneCount}/${evalInfo.targetCount} (${evalInfo.cycleDays || 7}j)` : ''}
                    </span>
                </div>
            </div>

            <div className="relative z-10 flex items-center gap-2.5 shrink-0">
                <HabitStreakBadge
                    streak={streak}
                    catchup={isHabitCatchup(habit)}
                    celebrate={justCompleted}
                    size="sm"
                />
                <div className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-all ${isDone ? 'bg-zinc-900 dark:bg-white border-zinc-900 dark:border-white text-white dark:text-[#09090b]' : 'border-zinc-300 dark:border-zinc-700 text-transparent group-hover:border-zinc-500'}`}>
                    <Check size={14} strokeWidth={3} />
                </div>
            </div>
        </div>
    );
}

// --- FORMULAIRE MODIFIÉ POUR SUPPORTER L'ÉDITION + CYCLE + START DATE ---
function HabitCreator({ categories, onAdd, editingHabit, onCancelEdit, globalStartDate = '' }) {
    const todayISO = toLocalISO(new Date());
    const yesterdayISO = addDaysISO(todayISO, -1);
    const tomorrowISO = addDaysISO(todayISO, 1);

    const [name, setName] = useState('');
    const [categoryId, setCategoryId] = useState('');
    const [selectedDays, setSelectedDays] = useState([0, 1, 2, 3, 4, 5, 6]);
    const [selectedIcon, setSelectedIcon] = useState('');
    const [importance, setImportance] = useState(1);
    const [catchup, setCatchup] = useState(false);
    const [cycleDays, setCycleDays] = useState(7);
    const [startDate, setStartDate] = useState(() => globalStartDate || todayISO);
    const [color, setColor] = useState('');

    // Pré-remplir en mode édition ou réinitialiser proprement à l'annulation
    useEffect(() => {
        if (editingHabit) {
            setName(editingHabit.name);
            setCategoryId(editingHabit.category_id || '');
            setSelectedDays(Array.isArray(editingHabit?.days_of_week) ? editingHabit.days_of_week : (editingHabit?.days_of_week?.days || [0, 1, 2, 3, 4, 5, 6]));
            setSelectedIcon(editingHabit.icon || '');
            setImportance(Array.isArray(editingHabit?.days_of_week) ? 1 : (editingHabit?.days_of_week?.importance || 1));
            setCatchup(isHabitCatchup(editingHabit));
            setCycleDays(getHabitCycleDays(editingHabit));
            setStartDate(getHabitExplicitStartDate(editingHabit) || globalStartDate || toLocalISO(editingHabit.created_at) || todayISO);
            setColor(getHabitColor(editingHabit) || '');
        } else {
            setName('');
            setCategoryId('');
            setSelectedDays([0, 1, 2, 3, 4, 5, 6]);
            setSelectedIcon('');
            setImportance(1);
            setCatchup(false);
            setCycleDays(7);
            setStartDate(globalStartDate || todayISO);
            setColor('');
        }
    }, [editingHabit, todayISO, globalStartDate]);

    const toggleDay = (dayIndex) => {
        if (selectedDays.includes(dayIndex)) {
            setSelectedDays(selectedDays.filter(d => d !== dayIndex));
        } else {
            setSelectedDays([...selectedDays, dayIndex].sort());
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (name) {
            onAdd(name, categoryId, selectedDays, selectedIcon, importance, catchup, cycleDays, startDate, color);
            setName('');
            setCategoryId('');
            setSelectedDays([0, 1, 2, 3, 4, 5, 6]);
            setSelectedIcon('');
            setImportance(1);
            setCatchup(false);
            setCycleDays(7);
            setStartDate(globalStartDate || toLocalISO(new Date()));
            setColor('');
        }
    };

    return (
        <form onSubmit={handleSubmit} className={`pt-6 border-t space-y-5 ${editingHabit ? 'border-white' : 'border-zinc-200 dark:border-zinc-800'}`}>
            {editingHabit && <div className="text-[10px] font-mono font-bold text-zinc-900 dark:text-white uppercase tracking-widest bg-zinc-200 dark:bg-zinc-800 px-3 py-1 rounded w-fit">Mode Modification</div>}
            <div className="space-y-4">
                <div className="flex flex-col md:flex-row gap-2">
                    <input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Nom de l'habitude..."
                        className="flex-1 w-full p-3 bg-zinc-50 dark:bg-[#09090b] rounded-xl outline-none border border-zinc-200 dark:border-zinc-800 focus:border-zinc-500 dark:text-white transition-all font-semibold text-sm"
                        required
                    />
                    <select
                        value={categoryId}
                        onChange={(e) => setCategoryId(e.target.value)}
                        className="p-3 w-full md:w-1/3 bg-zinc-50 dark:bg-[#09090b] rounded-xl outline-none border border-zinc-200 dark:border-zinc-800 focus:border-zinc-500 dark:text-white cursor-pointer font-semibold text-sm"
                    >
                        <option value="">Sans Domaine</option>
                        {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                </div>

                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 p-3.5 rounded-xl">
                    <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto custom-scrollbar pr-2">
                        {PREMIUM_ICONS.map(iconName => (
                            <button
                                key={iconName}
                                type="button"
                                onClick={() => setSelectedIcon(iconName === selectedIcon ? '' : iconName)}
                                className={`w-9 h-9 flex items-center justify-center rounded-lg transition-all border ${selectedIcon === iconName ? 'bg-zinc-900 dark:bg-white border-zinc-900 dark:border-white text-white dark:text-[#09090b]' : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'}`}
                                title={iconName}
                            >
                                <DynamicIcon name={iconName} size={18} />
                            </button>
                        ))}
                    </div>
                </div>

                <div className="flex flex-col xl:flex-row items-start xl:items-center justify-between gap-3">
                    <div className="flex-1 w-full bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 p-3.5 rounded-xl flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                        <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest shrink-0">Fréquence</span>
                        <div className="flex flex-wrap gap-1 justify-end">
                            {FRENCH_WEEK_ORDER.map((d) => (
                                <button key={d.dayIndex} type="button" onClick={() => toggleDay(d.dayIndex)} className={`w-7 h-7 rounded-md text-[10px] font-mono font-bold transition-all duration-150 shrink-0 ${selectedDays.includes(d.dayIndex) ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-white'}`}>{d.short}</button>
                            ))}
                        </div>
                    </div>
                    <div className="flex-1 w-full bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 p-3.5 rounded-xl flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                        <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest shrink-0">Importance</span>
                        <div className="flex flex-wrap gap-1 justify-end">
                            {[1, 2, 3, 4, 5].map((val) => (
                                <button key={val} type="button" onClick={() => setImportance(val)} className={`w-7 h-7 rounded-md text-[10px] font-mono font-bold transition-all duration-150 shrink-0 ${importance === val ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-white'}`}>x{val}</button>
                            ))}
                        </div>
                    </div>
                </div>
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 p-3.5 rounded-xl flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest block">Couleur (optionnel)</span>
                        <span className="text-[11px] text-zinc-500">Repère visuel discret sur la carte et le calendrier.</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setColor('')}
                            className={`px-2.5 py-1 rounded-lg border text-[10px] font-mono font-bold transition-all ${!color
                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-transparent'
                                : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                }`}
                        >
                            Aucune
                        </button>
                        {HABIT_COLORS.map((c) => {
                            const selected = color === c.id;
                            return (
                                <button
                                    key={c.id}
                                    type="button"
                                    onClick={() => setColor(selected ? '' : c.id)}
                                    title={c.label}
                                    aria-label={`Couleur ${c.label}`}
                                    className={`w-6 h-6 rounded-full transition-all flex items-center justify-center ${c.dotCls} ${selected
                                        ? 'ring-2 ring-offset-2 ring-zinc-900 dark:ring-white ring-offset-zinc-50 dark:ring-offset-[#09090b] scale-110'
                                        : 'opacity-75 hover:opacity-100'
                                        }`}
                                />
                            );
                        })}
                    </div>
                </div>
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 p-3.5 rounded-xl space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <span className="text-[10px] font-mono font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-widest block">Rattrapage &amp; Fenêtre de cycle</span>
                            <span className="text-[11px] text-zinc-500">
                                {!catchup
                                    ? 'Mode strict : aucune séance reportée.'
                                    : selectedDays.length === 7
                                        ? '7/7 jours sélectionnés : aucun jour libre disponible pour reporter.'
                                        : cycleDays === 7
                                            ? 'Si manqué, reporte sur les jours libres de la semaine (Lun → Dim).'
                                            : `Si manqué, rattrapable sur un cycle de ${cycleDays} jours depuis la date de démarrage.`}
                            </span>
                        </div>
                        <div className="flex gap-1.5 shrink-0">
                            <button
                                type="button"
                                onClick={() => setCatchup(false)}
                                className={`px-3 py-1.5 rounded-lg text-[10px] font-mono font-bold uppercase border transition-all ${!catchup ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-transparent' : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                            >
                                Non (Strict)
                            </button>
                            <button
                                type="button"
                                onClick={() => setCatchup(true)}
                                className={`px-3 py-1.5 rounded-lg text-[10px] font-mono font-bold uppercase border transition-all ${catchup ? 'bg-amber-500 text-black border-transparent' : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                            >
                                Oui (Reporter)
                            </button>
                        </div>
                    </div>

                    <div className="pt-2.5 border-t border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-500">Durée du cycle</span>
                        <div className="grid grid-cols-3 gap-1.5 font-mono text-[10px]">
                            {[
                                { val: 7, label: '7j (Semaine)' },
                                { val: 10, label: '10 jours' },
                                { val: 14, label: '14j (2 sem.)' },
                            ].map(opt => (
                                <button
                                    key={opt.val}
                                    type="button"
                                    onClick={() => setCycleDays(opt.val)}
                                    className={`px-2.5 py-1.5 rounded-lg border font-bold transition-all ${cycleDays === opt.val ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-transparent' : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 p-3.5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <span className="text-[10px] font-mono font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-widest block">Démarrage de cette habitude</span>
                        <span className="text-[11px] text-zinc-500">
                            {globalStartDate && startDate < globalStartDate
                                ? `La date globale (${new Date(`${globalStartDate}T12:00:00`).toLocaleDateString('fr-FR')}) protégera aussi vos stats jusque-là.`
                                : 'Par défaut : aujourd\'hui. Utile pour démarrer cette habitude plus tard.'}
                        </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => setStartDate(yesterdayISO)}
                            className={`px-2.5 py-1.5 rounded-lg border text-[10px] font-mono font-bold ${startDate === yesterdayISO ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-transparent' : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                        >
                            Hier
                        </button>
                        <button
                            type="button"
                            onClick={() => setStartDate(todayISO)}
                            className={`px-2.5 py-1.5 rounded-lg border text-[10px] font-mono font-bold ${startDate === todayISO ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-transparent' : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                        >
                            Aujourd&apos;hui
                        </button>
                        <button
                            type="button"
                            onClick={() => setStartDate(tomorrowISO)}
                            className={`px-2.5 py-1.5 rounded-lg border text-[10px] font-mono font-bold ${startDate === tomorrowISO ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-transparent' : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                        >
                            Demain
                        </button>
                        <input
                            type="date"
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-[11px] font-mono text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                        />
                    </div>
                </div>
                <div className="flex flex-wrap justify-end gap-2 mt-4">
                    {editingHabit ? (
                        <>
                            <button type="button" onClick={onCancelEdit} className="px-4 py-2.5 bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 rounded-xl hover:bg-zinc-300 dark:hover:bg-zinc-700 transition-all font-mono font-bold text-xs uppercase tracking-wider shrink-0">Annuler</button>
                            <button type="submit" className="px-5 py-2.5 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-xl hover:opacity-90 transition-all font-mono font-bold text-xs uppercase tracking-wider shrink-0">Sauver</button>
                        </>
                    ) : (
                        <button type="submit" className="px-5 py-2.5 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-xl flex items-center justify-center gap-2 font-mono font-bold uppercase tracking-wider text-xs hover:opacity-90 active:scale-95 transition-all shrink-0 w-full sm:w-auto">
                            <Plus size={16} /> Ajouter
                        </button>
                    )}
                </div>
            </div>
        </form>
    );
}