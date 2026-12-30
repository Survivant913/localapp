import { useState, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
    ChevronLeft, ChevronRight, Check, CheckSquare, FolderKanban, Wallet,
    Calendar as CalendarIcon, X, List, Bell, Flag, FileText,
    Plus, AlertTriangle, ArrowUpRight, Search, Clock
} from 'lucide-react';
import { filterAccessibleTodoLists, hasTodoAccess, isTodoCompleted, parseStrictISODate } from './utils/todoAccess';
import { formatTimeHM, getEventDaySegment } from './utils/calendarHelpers';
import { hasProjectAccess, isProjectFinished } from './utils/projectHelpers';

const RANGE_OPTIONS = [7, 14, 30];

const PRIORITY_BADGE = {
    high: 'text-rose-500 border-rose-500/30 bg-rose-500/10',
    medium: 'text-amber-500 border-amber-500/30 bg-amber-500/10',
    low: 'text-sky-500 border-sky-500/30 bg-sky-500/10',
};

const PRIORITY_LABEL = { high: 'Haute', medium: 'Moyenne', low: 'Basse' };

const formatMoney = (amount, isPrivacyMode, showSign = false) => {
    if (isPrivacyMode) return '•••• €';
    const num = Number(amount || 0);
    const absStr = Math.abs(num).toLocaleString('fr-FR', { maximumFractionDigits: 0 });
    if (showSign) return `${num >= 0 ? '+' : '-'}${absStr} €`;
    return `${num < 0 ? '-' : ''}${absStr} €`;
};

const formatDurationShort = (minutes) => {
    if (!minutes || minutes <= 0) return null;
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    if (h === 0) return `${m}m`;
    return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, '0')}`;
};

export default function DashboardCalendar({ data, filter, updateData, setView, isPrivacyMode = false }) {
    const [offsetDays, setOffsetDays] = useState(0);
    const [rangeDays, setRangeDays] = useState(14); // 7 | 14 | 30
    const [typeFilter, setTypeFilter] = useState('ALL'); // ALL | calendar | task | finance
    const [selectedDateStr, setSelectedDateStr] = useState(() => new Date().toLocaleDateString('fr-CA'));
    const [showGlobalDetail, setShowGlobalDetail] = useState(false);
    const [showOverdueDrawer, setShowOverdueDrawer] = useState(false);
    const [modalSearch, setModalSearch] = useState('');

    // Ajout rapide de tâche sur le jour sélectionné
    const [isAddingTask, setIsAddingTask] = useState(false);
    const [quickTaskText, setQuickTaskText] = useState('');
    const [quickTaskPriority, setQuickTaskPriority] = useState('medium');

    const dateStripRef = useRef(null);

    const accountsList = Array.isArray(data?.budget?.accounts) ? data.budget.accounts : [];
    const currentUserId = data?.profile?.id;
    const currentEmail = (data?.profile?.email || '').trim().toLowerCase();

    const todayStr = new Date().toLocaleDateString('fr-CA');

    const pendingInvitesCount = useMemo(() => {
        if (!currentEmail) return 0;
        return (data?.calendar_events || []).filter(e => {
            if (!e || e.user_id === currentUserId) return false;
            const st = e.my_status || e.status;
            const invitedList = String(e.invited_email || '').split(',').map(s => s.trim().toLowerCase());
            return st === 'pending' && invitedList.includes(currentEmail);
        }).length;
    }, [data?.calendar_events, currentEmail, currentUserId]);

    // Listes accessibles pour filtrer les tâches partagées vs privées
    const accessibleListIds = useMemo(() => {
        const cleanLists = filterAccessibleTodoLists({
            todoLists: data?.todoLists || [],
            todoListShares: data?.todo_list_shares || [],
            currentUserId,
            currentEmail,
        });
        const ids = new Set(['default']);
        cleanLists.forEach(l => ids.add(String(l.id)));
        return ids;
    }, [data?.todoLists, data?.todo_list_shares, currentEmail, currentUserId]);

    const { days, overdueItems, periodSummary } = useMemo(() => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const tStr = today.toLocaleDateString('fr-CA');

        const daySlots = [];
        for (let i = 0; i < rangeDays; i++) {
            const d = new Date(today);
            d.setDate(today.getDate() + offsetDays + i);
            daySlots.push({
                date: d,
                dateStr: d.toLocaleDateString('fr-CA'),
                dayName: d.toLocaleDateString('fr-FR', { weekday: 'short' }),
                dayNum: d.getDate(),
                monthShort: d.toLocaleDateString('fr-FR', { month: 'short' }),
                isToday: d.getTime() === today.getTime(),
                events: [],
                netFinance: 0,
                calendarMinutes: 0,
            });
        }

        const events = [];
        const overdue = [];
        const validAccountIds = new Set(accountsList.map(a => String(a.id)));
        const hiddenAccounts = data?.settings?.hidden_accounts || data?.profile?.settings?.hidden_accounts || [];
        const recurringMeta = data?.settings?.recurringMeta || data?.profile?.settings?.recurringMeta || {};

        const isRelevantAccount = (item) => {
            const accId = String(item.accountId || item.account_id || '');
            const targetId = String(item.targetAccountId || item.target_account_id || '');
            if (!validAccountIds.has(accId)) return false;
            if (!filter || filter === 'total') {
                if (hiddenAccounts.includes(accId)) return false;
                if (targetId && hiddenAccounts.includes(targetId)) return false;
                return true;
            }
            return accId === String(filter) || targetId === String(filter);
        };

        // 1. Agenda (calendar_events) — avec segmentation sur minuit pour événements à cheval sur 2 jours
        (data?.calendar_events || []).forEach(e => {
            const isOwner = !currentUserId || !e.user_id || e.user_id === currentUserId;
            const isDeclined = (e.my_status || e.status) === 'declined';
            if (!isOwner && isDeclined) return;
            if (!e.start_time) return;

            const isPending = !isOwner && (e.my_status || e.status) === 'pending';

            daySlots.forEach(slot => {
                const seg = getEventDaySegment(e.start_time, e.end_time, slot.date, Boolean(e.is_all_day));
                if (!seg) return;

                const timeStr = seg.isAllDay
                    ? 'Journée'
                    : seg.continuesFromPrevDay
                        ? `↳ ${formatTimeHM(seg.segStart)} – ${seg.continuesToNextDay ? '24:00 (+1j)' : formatTimeHM(seg.segEnd)}`
                        : `${formatTimeHM(seg.startDt)} – ${formatTimeHM(seg.endDt)}${seg.continuesToNextDay ? ' (+1j)' : ''}`;
                const durationMins = seg.isAllDay ? 0 : seg.segDuration;

                events.push({
                    id: `cal_${e.id}_${slot.dateStr}`,
                    type: 'calendar',
                    group: 'calendar',
                    label: isPending ? 'Invitation' : 'Agenda',
                    time: timeStr,
                    sortTime: seg.isAllDay || seg.continuesFromPrevDay ? '00:00' : formatTimeHM(seg.startDt),
                    durationMins,
                    title: e.title,
                    date: slot.dateStr,
                    isPending,
                    targetView: 'planning',
                    icon: <CalendarIcon size={14} />,
                });
            });
        });

        // 2. Projets (projects)
        const projectShares = Array.isArray(data?.project_shares) ? data.project_shares : [];
        (data?.projects || []).forEach(p => {
            if (!hasProjectAccess({ project: p, currentUserId, currentEmail, projectShares })) return;
            if (isProjectFinished(p)) return;
            const dlISO = parseStrictISODate(p.deadline);
            if (!dlISO) return;
            const evt = {
                id: `proj_${p.id}`,
                type: 'project',
                group: 'task',
                label: 'Projet',
                title: p.title,
                date: dlISO,
                priority: p.priority,
                targetView: 'projects',
                icon: <FolderKanban size={14} />,
            };
            events.push(evt);
            if (dlISO < tStr) overdue.push(evt);
        });

        // 3. Objectifs (goals)
        (data?.goals || []).forEach(g => {
            if (!g.deadline || g.status === 'completed' || g.status === 'done') return;
            const dlISO = parseStrictISODate(g.deadline);
            if (!dlISO) return;
            const evt = {
                id: `goal_${g.id}`,
                type: 'goal',
                group: 'task',
                label: 'Objectif',
                title: g.title,
                date: dlISO,
                priority: g.priority,
                targetView: 'goals',
                icon: <Flag size={14} />,
            };
            events.push(evt);
            if (dlISO < tStr) overdue.push(evt);
        });

        // 4. Tâches To-Do (todos) avec cloisonnement de sécurité
        (data?.todos || []).forEach(t => {
            if (!hasTodoAccess({
                todo: t,
                accessibleListIdsSet: accessibleListIds,
                currentUserId,
                currentEmail,
            })) return;

            const dlISO = parseStrictISODate(t.deadline);
            if (!dlISO && !t.scheduled_date) return;
            let dStr = dlISO;
            let schedTime = null;
            if (t.scheduled_date) {
                const sd = new Date(t.scheduled_date);
                if (!Number.isNaN(sd.getTime())) {
                    dStr = sd.toLocaleDateString('fr-CA');
                    schedTime = `${String(sd.getHours()).padStart(2, '0')}:${String(sd.getMinutes()).padStart(2, '0')}`;
                }
            }
            if (!dStr) return;

            const completed = isTodoCompleted(t);
            const evt = {
                id: `todo_${t.id}`,
                rawId: t.id,
                todoObj: t,
                type: 'task',
                group: 'task',
                label: completed ? 'Terminée' : (t.status === 'doing' ? 'En cours' : 'Tâche'),
                title: t.text,
                date: dStr,
                time: schedTime,
                sortTime: schedTime || '88:00',
                completed,
                priority: t.priority || 'medium',
                targetView: 'todo',
                icon: <CheckSquare size={14} />,
            };
            events.push(evt);
            if (!completed && dStr < tStr) overdue.push(evt);
        });

        // 5. Budget : Opérations planifiées
        (data?.budget?.scheduled || []).forEach(s => {
            if (!s.date || s.status !== 'pending' || !isRelevantAccount(s)) return;
            const d = new Date(s.date);
            if (Number.isNaN(d.getTime())) return;
            const amt = Number(s.amount || 0);
            const signedAmount = s.type === 'income' ? amt : (s.type === 'expense' ? -amt : 0);
            events.push({
                id: `sched_${s.id}`,
                type: 'scheduled',
                group: 'finance',
                label: 'Planifié',
                title: s.description || 'Opération planifiée',
                date: d.toLocaleDateString('fr-CA'),
                signedAmount,
                targetView: 'budget',
                icon: <Wallet size={14} />,
            });
        });

        // 6. Budget : Récurrences
        (data?.budget?.recurring || []).forEach(r => {
            if (recurringMeta?.[r.id]?.paused) return;
            const ndd = r.nextDueDate || r.next_due_date;
            if (!ndd || !isRelevantAccount(r)) return;
            const d = new Date(ndd);
            if (Number.isNaN(d.getTime())) return;
            const amt = Number(r.amount || 0);
            const signedAmount = r.type === 'income' ? amt : (r.type === 'expense' ? -amt : 0);
            events.push({
                id: `rec_${r.id}`,
                type: 'recurring',
                group: 'finance',
                label: 'Récurrent',
                title: r.description || 'Opération récurrente',
                date: d.toLocaleDateString('fr-CA'),
                signedAmount,
                targetView: 'budget',
                icon: <Wallet size={14} />,
            });
        });

        // 7. Budget : Transactions
        (data?.budget?.transactions || []).forEach(t => {
            if (!t.date || !isRelevantAccount(t)) return;
            const d = new Date(t.date);
            if (Number.isNaN(d.getTime())) return;
            const amt = Number(t.amount || 0);
            const signedAmount = t.type === 'income' ? amt : (t.type === 'expense' ? -amt : 0);
            events.push({
                id: `tx_${t.id}`,
                type: 'transaction',
                group: 'finance',
                label: 'Transaction',
                title: t.description || 'Opération',
                date: d.toLocaleDateString('fr-CA'),
                signedAmount,
                targetView: 'budget',
                icon: <Wallet size={14} />,
            });
        });

        // 8. Factures en attente (Sent) avec échéance
        (data?.invoices || []).forEach(inv => {
            const due = inv.dueDate || inv.due_date;
            if (!due || inv.status !== 'Sent') return;
            const d = new Date(due);
            if (Number.isNaN(d.getTime())) return;
            const dStr = d.toLocaleDateString('fr-CA');
            const evt = {
                id: `inv_${inv.id}`,
                type: 'invoice',
                group: 'finance',
                label: 'Échéance Facture',
                title: `Facture ${inv.number || ''} · ${inv.client_name || 'Client'}`.trim(),
                date: dStr,
                signedAmount: Number(inv.total || 0),
                targetView: 'clients',
                icon: <FileText size={14} />,
            };
            events.push(evt);
            if (dStr < tStr) overdue.push(evt);
        });

        const windowSet = new Set(daySlots.map(d => d.dateStr));
        const countsByGroup = { ALL: 0, calendar: 0, task: 0, finance: 0 };
        let periodFinanceNet = 0;

        events.forEach(ev => {
            if (!windowSet.has(ev.date)) return;
            countsByGroup.ALL += 1;
            countsByGroup[ev.group] = (countsByGroup[ev.group] || 0) + 1;
            if (typeof ev.signedAmount === 'number') {
                periodFinanceNet += ev.signedAmount;
            }
        });

        const filtered = typeFilter === 'ALL' ? events : events.filter(e => e.group === typeFilter);
        daySlots.forEach(day => {
            day.events = filtered
                .filter(e => e.date === day.dateStr)
                .sort((a, b) => {
                    if (Boolean(a.completed) !== Boolean(b.completed)) return a.completed ? 1 : -1;
                    return (a.sortTime || a.time || '99:99').localeCompare(b.sortTime || b.time || '99:99');
                });
            day.netFinance = day.events.reduce((s, e) => s + (e.signedAmount || 0), 0);
            day.calendarMinutes = day.events.reduce((s, e) => s + (e.durationMins || 0), 0);
        });

        overdue.sort((a, b) => a.date.localeCompare(b.date));

        return {
            days: daySlots,
            overdueItems: overdue,
            periodSummary: {
                counts: countsByGroup,
                financeNet: periodFinanceNet,
            },
        };
    }, [data, offsetDays, rangeDays, filter, typeFilter, accountsList, accessibleListIds, currentUserId, currentEmail]);

    const handlePrev = () => setOffsetDays(prev => prev - rangeDays);
    const handleNext = () => setOffsetDays(prev => prev + rangeDays);
    const handleToday = () => {
        setOffsetDays(0);
        setSelectedDateStr(todayStr);
        if (dateStripRef.current) {
            dateStripRef.current.scrollTo({ left: 0, behavior: 'smooth' });
        }
    };

    const toggleTodoFromTimeline = (todoObj, e) => {
        e.stopPropagation();
        if (!updateData || !todoObj) return;
        const nextCompleted = !todoObj.completed;
        const nextStatus = nextCompleted ? 'done' : 'todo';
        const nextTodos = (data?.todos || []).map(t =>
            String(t.id) === String(todoObj.id) ? { ...t, completed: nextCompleted, status: nextStatus } : t
        );
        updateData(
            { ...data, todos: nextTodos },
            {
                table: 'todos',
                id: todoObj.id,
                data: { completed: nextCompleted, status: nextStatus },
                action: 'update',
                expected_list_id: todoObj.listId || todoObj.list_id || 'default',
            }
        );
    };

    const handleAddQuickTask = (e) => {
        e.preventDefault();
        if (!updateData || !quickTaskText.trim()) return;
        const newTodo = {
            id: Date.now(),
            text: quickTaskText.trim(),
            completed: false,
            priority: quickTaskPriority,
            deadline: selectedDateStr,
            list_id: 'default',
            status: 'todo',
            user_id: currentUserId,
        };
        updateData(
            { ...data, todos: [...(data?.todos || []), newTodo] },
            { table: 'todos', data: newTodo, action: 'insert' }
        );
        setQuickTaskText('');
        setQuickTaskPriority('medium');
        setIsAddingTask(false);
    };

    const selectedDayData = days.find(d => d.dateStr === selectedDateStr) || {
        dateStr: selectedDateStr,
        events: [],
        netFinance: 0,
        calendarMinutes: 0,
    };

    const relDiffDays = useMemo(() => {
        const s = new Date(`${selectedDateStr}T00:00:00`);
        const t = new Date(`${todayStr}T00:00:00`);
        if (Number.isNaN(s.getTime()) || Number.isNaN(t.getTime())) return null;
        return Math.round((s - t) / 86400000);
    }, [selectedDateStr, todayStr]);

    const dayRelativeTag =
        relDiffDays === 0 ? "AUJOURD'HUI" :
            relDiffDays === 1 ? 'DEMAIN' :
                relDiffDays === -1 ? 'HIER' :
                    relDiffDays !== null ? (relDiffDays > 0 ? `J+${relDiffDays}` : `J${relDiffDays}`) : '';

    const modalDays = useMemo(() => {
        const q = modalSearch.trim().toLowerCase();
        return days
            .map(d => ({
                ...d,
                events: q
                    ? d.events.filter(ev => `${ev.title} ${ev.label}`.toLowerCase().includes(q))
                    : d.events,
            }))
            .filter(d => d.events.length > 0);
    }, [days, modalSearch]);

    const renderEventCard = (evt) => {
        const hasAmount = typeof evt.signedAmount === 'number' && evt.signedAmount !== 0;
        const prioCls = evt.priority ? PRIORITY_BADGE[evt.priority] : null;
        const isTask = evt.type === 'task' && evt.todoObj;

        return (
            <div
                key={evt.id}
                className={`group flex items-start gap-3 p-3.5 rounded-xl bg-white dark:bg-[#141416] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors ${evt.completed ? 'opacity-50' : ''}`}
            >
                {isTask && updateData ? (
                    <button
                        type="button"
                        onClick={(e) => toggleTodoFromTimeline(evt.todoObj, e)}
                        title={evt.completed ? 'Marquer à faire' : 'Marquer terminée'}
                        className={`mt-0.5 w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${evt.completed ? 'bg-emerald-500 border-emerald-500 text-white' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-300 dark:border-zinc-700 text-transparent hover:border-zinc-900 dark:hover:border-white'}`}
                    >
                        <Check size={14} strokeWidth={3} />
                    </button>
                ) : (
                    <div className="p-2 bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg shrink-0 text-zinc-700 dark:text-zinc-300">
                        {evt.icon}
                    </div>
                )}

                <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                        <p className={`font-semibold text-sm leading-snug line-clamp-2 ${evt.completed ? 'line-through text-zinc-500' : 'text-zinc-900 dark:text-zinc-100'}`}>
                            {evt.title}
                        </p>
                        <div className="flex items-center gap-1.5 shrink-0">
                            {hasAmount && (
                                <span className={`text-xs font-mono font-bold ${evt.signedAmount > 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                                    {formatMoney(evt.signedAmount, isPrivacyMode, true)}
                                </span>
                            )}
                            {setView && evt.targetView && (
                                <button
                                    type="button"
                                    onClick={() => { setShowGlobalDetail(false); setView(evt.targetView); }}
                                    title="Ouvrir le module"
                                    className="p-1 rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-white opacity-60 sm:opacity-0 group-hover:opacity-100 transition-opacity"
                                >
                                    <ArrowUpRight size={13} />
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5 font-mono text-[9px]">
                        <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 uppercase tracking-wider text-zinc-500">
                            {evt.label || evt.type}
                        </span>
                        {evt.time && (
                            <span className="font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1">
                                <Clock size={9} /> {evt.time}
                            </span>
                        )}
                        {prioCls && (
                            <span className={`font-bold uppercase px-1.5 py-0.5 rounded border ${prioCls}`}>
                                {PRIORITY_LABEL[evt.priority] || evt.priority}
                            </span>
                        )}
                        {evt.isPending && (
                            <span className="font-bold uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 border border-amber-500/30">
                                Invitation en attente
                            </span>
                        )}
                    </div>
                </div>
            </div>
        );
    };

    return (
        <>
            <div className="bg-white dark:bg-[#111113] p-5 md:p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 mb-6 flex flex-col gap-4">
                {/* HEADER */}
                <div className="flex flex-wrap justify-between items-center gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="text-base font-bold text-zinc-900 dark:text-white flex items-center gap-2.5 tracking-wider uppercase">
                            <span className="p-2 bg-zinc-100 dark:bg-[#09090b] rounded-lg text-zinc-900 dark:text-white border border-zinc-200 dark:border-zinc-800">
                                <CalendarIcon size={17} strokeWidth={2} />
                            </span>
                            Timeline
                        </h3>

                        {pendingInvitesCount > 0 && (
                            <button
                                onClick={() => setView?.('planning')}
                                className="px-2 py-1 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-500 text-[10px] font-mono font-bold flex items-center gap-1 hover:bg-amber-500/20"
                            >
                                <Bell size={10} /> {pendingInvitesCount} invit.
                            </button>
                        )}

                        {overdueItems.length > 0 && (
                            <button
                                onClick={() => setShowOverdueDrawer(v => !v)}
                                className={`px-2 py-1 rounded-md border text-[10px] font-mono font-bold flex items-center gap-1 transition-colors ${showOverdueDrawer ? 'bg-rose-500 text-white border-rose-500' : 'bg-rose-500/10 border-rose-500/30 text-rose-500 hover:bg-rose-500/20'}`}
                            >
                                <AlertTriangle size={10} /> {overdueItems.length} en retard
                            </button>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {/* Filtres avec compteurs */}
                        <div className="flex bg-zinc-100 dark:bg-[#09090b] p-0.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono font-bold">
                            {[
                                { id: 'ALL', label: `Tout (${periodSummary.counts.ALL})` },
                                { id: 'calendar', label: `Agenda (${periodSummary.counts.calendar})` },
                                { id: 'task', label: `Tâches (${periodSummary.counts.task})` },
                                { id: 'finance', label: `Finance (${periodSummary.counts.finance})` },
                            ].map(f => (
                                <button
                                    key={f.id}
                                    onClick={() => setTypeFilter(f.id)}
                                    className={`px-2 py-1 rounded-md transition-colors ${typeFilter === f.id ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                >
                                    {f.label}
                                </button>
                            ))}
                        </div>

                        {/* Horizon 7j / 14j / 30j */}
                        <div className="flex bg-zinc-100 dark:bg-[#09090b] p-0.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono font-bold">
                            {RANGE_OPTIONS.map(r => (
                                <button
                                    key={r}
                                    onClick={() => setRangeDays(r)}
                                    className={`px-2 py-1 rounded-md transition-colors ${rangeDays === r ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                >
                                    {r}j
                                </button>
                            ))}
                        </div>

                        {/* Contrôles navigation */}
                        <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-[#09090b] p-1 rounded-lg border border-zinc-200 dark:border-zinc-800">
                            <button onClick={() => setShowGlobalDetail(true)} className="p-1.5 hover:bg-white dark:hover:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white rounded transition-colors" title="Vue globale complète">
                                <List size={14} />
                            </button>
                            <div className="w-px h-3.5 bg-zinc-200 dark:bg-zinc-800 mx-0.5" />
                            <button onClick={handleToday} className="px-2 py-1 hover:bg-white dark:hover:bg-zinc-900 text-zinc-700 dark:text-zinc-300 rounded text-[10px] font-mono font-bold uppercase">
                                Auj.
                            </button>
                            <button onClick={handlePrev} className="p-1.5 hover:bg-white dark:hover:bg-zinc-900 text-zinc-600 dark:text-zinc-400 rounded" title={`-${rangeDays} jours`}>
                                <ChevronLeft size={14} />
                            </button>
                            <button onClick={handleNext} className="p-1.5 hover:bg-white dark:hover:bg-zinc-900 text-zinc-600 dark:text-zinc-400 rounded" title={`+${rangeDays} jours`}>
                                <ChevronRight size={14} />
                            </button>
                        </div>
                    </div>
                </div>

                {/* TIROIR ÉLÉMENTS EN RETARD (dépliable) */}
                {showOverdueDrawer && overdueItems.length > 0 && (
                    <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/5 space-y-2.5">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-rose-500 flex items-center gap-1.5">
                                <AlertTriangle size={13} /> Éléments en retard ({overdueItems.length})
                            </span>
                            <button onClick={() => setShowOverdueDrawer(false)} className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white"><X size={14} /></button>
                        </div>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto custom-scrollbar">
                            {overdueItems.map(item => (
                                <div key={item.id} className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-white dark:bg-[#111113] border border-rose-500/20">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        {item.type === 'task' && item.todoObj && updateData ? (
                                            <button
                                                type="button"
                                                onClick={(e) => toggleTodoFromTimeline(item.todoObj, e)}
                                                className="w-5 h-5 rounded border border-zinc-300 dark:border-zinc-700 hover:border-emerald-500 flex items-center justify-center shrink-0"
                                                title="Terminer"
                                            />
                                        ) : (
                                            <span className="text-rose-500 shrink-0">{item.icon}</span>
                                        )}
                                        <div className="min-w-0">
                                            <p className="text-xs font-semibold text-zinc-900 dark:text-white truncate">{item.title}</p>
                                            <p className="text-[10px] font-mono text-rose-500">{item.label} · {item.date}</p>
                                        </div>
                                    </div>
                                    {setView && item.targetView && (
                                        <button onClick={() => setView(item.targetView)} className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white shrink-0">
                                            <ArrowUpRight size={13} />
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* RUBAN CALENDRIER HORIZONTAL AVEC PASTILLES PAR CATÉGORIE */}
                <div className="-mx-2 px-2">
                    <div ref={dateStripRef} className="flex gap-2 overflow-x-auto pb-1.5 custom-scrollbar snap-x snap-mandatory">
                        {days.map(day => {
                            const isSelected = day.dateStr === selectedDateStr;
                            const hasCal = day.events.some(e => e.group === 'calendar');
                            const hasTask = day.events.some(e => e.group === 'task');
                            const hasFin = day.events.some(e => e.group === 'finance');

                            return (
                                <button
                                    key={day.dateStr}
                                    type="button"
                                    onClick={() => setSelectedDateStr(day.dateStr)}
                                    className={`w-[70px] shrink-0 snap-start rounded-xl p-2.5 transition-all relative flex flex-col items-center justify-center border ${
                                        isSelected
                                            ? 'bg-zinc-900 dark:bg-white border-zinc-900 dark:border-white text-white dark:text-[#09090b]'
                                            : 'bg-zinc-50 dark:bg-[#09090b] hover:border-zinc-400 dark:hover:border-zinc-600 border-zinc-200 dark:border-zinc-800'
                                    }`}
                                >
                                    <span className={`text-[10px] font-mono uppercase tracking-wider mb-0.5 ${isSelected ? 'opacity-75' : (day.isToday ? 'text-zinc-900 dark:text-white font-bold' : 'text-zinc-500')}`}>
                                        {day.dayName.replace('.', '')}
                                    </span>
                                    <span className={`text-lg font-black font-mono leading-none ${isSelected ? '' : (day.isToday ? 'text-zinc-900 dark:text-white' : 'text-zinc-700 dark:text-zinc-300')}`}>
                                        {day.dayNum}
                                    </span>

                                    {/* Pastilles par type : bleu = agenda, ambre = tâches/projets, émeraude/rose = finance */}
                                    <div className="h-2 flex items-center gap-1 mt-2">
                                        {hasCal && <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-blue-400' : 'bg-blue-500'}`} />}
                                        {hasTask && <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />}
                                        {hasFin && <span className={`w-1.5 h-1.5 rounded-full ${day.netFinance >= 0 ? 'bg-emerald-500' : 'bg-rose-500'}`} />}
                                    </div>

                                    {day.isToday && !isSelected && (
                                        <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-zinc-900 dark:bg-white rounded-full" />
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* DÉTAIL DU JOUR SÉLECTIONNÉ */}
                <div className="flex-1 min-h-[250px] bg-zinc-50 dark:bg-[#09090b] rounded-xl p-5 border border-zinc-200 dark:border-zinc-800 flex flex-col gap-4">
                    <div className="flex flex-wrap items-end justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800">
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-500">Programme du jour</span>
                                {dayRelativeTag && (
                                    <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300">
                                        {dayRelativeTag}
                                    </span>
                                )}
                            </div>
                            <h4 className="text-xl font-black text-zinc-900 dark:text-white capitalize">
                                {new Date(`${selectedDateStr}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
                            </h4>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 font-mono">
                            {selectedDayData.calendarMinutes > 0 && (
                                <span className="text-[11px] px-2.5 py-1 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300">
                                    Agenda : {formatDurationShort(selectedDayData.calendarMinutes)}
                                </span>
                            )}
                            {selectedDayData.netFinance !== 0 && (
                                <span className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border ${selectedDayData.netFinance > 0 ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500' : 'bg-rose-500/10 border-rose-500/30 text-rose-500'}`}>
                                    Flux jour : {formatMoney(selectedDayData.netFinance, isPrivacyMode, true)}
                                </span>
                            )}
                            {updateData && (
                                <button
                                    type="button"
                                    onClick={() => setIsAddingTask(v => !v)}
                                    className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-[10px] font-bold uppercase flex items-center gap-1 hover:opacity-90"
                                >
                                    <Plus size={12} /> Tâche ce jour
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Formulaire rapide d'ajout de tâche sur le jour */}
                    {isAddingTask && updateData && (
                        <form onSubmit={handleAddQuickTask} className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-white dark:bg-[#111113] border border-zinc-300 dark:border-zinc-700">
                            <input
                                autoFocus
                                type="text"
                                value={quickTaskText}
                                onChange={e => setQuickTaskText(e.target.value)}
                                placeholder={`Nouvelle tâche pour le ${selectedDateStr}...`}
                                className="flex-1 min-w-[180px] bg-transparent outline-none text-xs text-zinc-900 dark:text-white px-2"
                            />
                            <div className="flex items-center gap-1 font-mono text-[10px]">
                                {['low', 'medium', 'high'].map(p => (
                                    <button
                                        key={p}
                                        type="button"
                                        onClick={() => setQuickTaskPriority(p)}
                                        className={`px-2 py-1 rounded border font-bold ${quickTaskPriority === p ? PRIORITY_BADGE[p] : 'border-transparent text-zinc-500'}`}
                                    >
                                        {PRIORITY_LABEL[p]}
                                    </button>
                                ))}
                            </div>
                            <button type="submit" className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-[10px] font-mono font-bold">
                                Ajouter
                            </button>
                            <button type="button" onClick={() => setIsAddingTask(false)} className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white">
                                <X size={14} />
                            </button>
                        </form>
                    )}

                    <div className="flex-1 overflow-y-auto custom-scrollbar pr-1">
                        {selectedDayData.events.length === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center text-zinc-400 text-center py-8">
                                <CheckSquare size={26} className="mb-2 opacity-30" />
                                <p className="text-xs font-mono uppercase tracking-wider">Aucune échéance ce jour</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                                {selectedDayData.events.map(renderEventCard)}
                            </div>
                        )}
                    </div>

                    {/* Pied synthétique sur la période */}
                    <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-zinc-500">
                        <div className="flex items-center gap-3">
                            <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-blue-500" /> Agenda</span>
                            <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-500" /> Tâches / Projets</span>
                            <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-500" /> Finance</span>
                        </div>
                        <div>
                            Flux net sur {rangeDays}j :{' '}
                            <strong className={periodSummary.financeNet >= 0 ? 'text-emerald-500' : 'text-rose-500'}>
                                {formatMoney(periodSummary.financeNet, isPrivacyMode, true)}
                            </strong>
                        </div>
                    </div>
                </div>
            </div>

            {/* MODALE VUE GLOBALE SUR LA PÉRIODE (PORTAL) */}
            {showGlobalDetail && typeof document !== 'undefined' && createPortal(
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 md:p-8" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0 }}>
                    <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={() => setShowGlobalDetail(false)} />
                    <div className="bg-white dark:bg-[#111113] rounded-2xl w-full max-w-4xl shadow-2xl relative z-10 border border-zinc-200 dark:border-zinc-800 overflow-hidden flex flex-col max-h-[90vh]">
                        <div className="p-5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex flex-wrap justify-between items-center gap-3 shrink-0">
                            <div>
                                <h3 className="text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2.5 tracking-tight">
                                    <CalendarIcon size={18} /> Timeline Globale ({rangeDays} jours)
                                </h3>
                                <p className="text-zinc-500 mt-0.5 text-[11px] font-mono uppercase tracking-wider">
                                    {periodSummary.counts.ALL} élément{periodSummary.counts.ALL > 1 ? 's' : ''} · Flux prévu : {formatMoney(periodSummary.financeNet, isPrivacyMode, true)}
                                </p>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="relative">
                                    <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                                    <input
                                        type="text"
                                        value={modalSearch}
                                        onChange={e => setModalSearch(e.target.value)}
                                        placeholder="Rechercher..."
                                        className="w-44 pl-8 pr-3 py-1.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs outline-none text-zinc-900 dark:text-white"
                                    />
                                </div>
                                <button onClick={() => setShowGlobalDetail(false)} className="p-2 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white">
                                    <X size={18} />
                                </button>
                            </div>
                        </div>

                        <div className="p-6 overflow-y-auto flex-1 space-y-6 bg-white dark:bg-[#111113] custom-scrollbar">
                            {overdueItems.length > 0 && !modalSearch.trim() && (
                                <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/5 space-y-3">
                                    <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-rose-500 flex items-center gap-1.5">
                                        <AlertTriangle size={13} /> En retard ({overdueItems.length})
                                    </span>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                        {overdueItems.map(renderEventCard)}
                                    </div>
                                </div>
                            )}

                            {modalDays.length === 0 ? (
                                <div className="text-center py-12 text-zinc-400 font-mono text-xs uppercase">
                                    Aucun élément sur cette période.
                                </div>
                            ) : (
                                modalDays.map((day) => (
                                    <div key={day.dateStr} className="flex gap-5">
                                        <div className="w-16 shrink-0 text-right pt-1">
                                            <p className="text-[10px] font-mono uppercase tracking-widest text-zinc-500">{day.dayName}</p>
                                            <p className={`text-2xl font-black font-mono ${day.isToday ? 'text-zinc-900 dark:text-white' : 'text-zinc-500 dark:text-zinc-400'}`}>{day.dayNum}</p>
                                            <p className="text-[9px] font-mono uppercase text-zinc-400">{day.monthShort}</p>
                                        </div>
                                        <div className="flex-1 space-y-2 relative pl-4 border-l border-zinc-200 dark:border-zinc-800">
                                            {day.events.map(renderEventCard)}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </>
    );
}
