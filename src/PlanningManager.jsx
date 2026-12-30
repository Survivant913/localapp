import { useState, useEffect, useRef } from 'react';
import {
    ChevronLeft, ChevronRight, Plus, Repeat, Trash2,
    X, Clock, Pencil, Calendar, UserPlus, Check, Ban, Bell, Users, UserX,
    LayoutGrid, CalendarDays, List, CheckSquare, Square, Search,
    PanelRightOpen, PanelRightClose, GripVertical, AlertCircle
} from 'lucide-react';
import {
    format, addDays, startOfWeek, addWeeks, subWeeks,
    startOfMonth, endOfMonth, endOfWeek, addMonths, subMonths,
    isSameDay, isSameMonth, parseISO, getHours, getMinutes,
    setHours, setMinutes, addMinutes, differenceInMinutes, parse, isValid, startOfDay
} from 'date-fns';
import { fr } from 'date-fns/locale';
import { supabase } from './supabaseClient';
import { insertNotifications } from './utils/notificationRouting';
import {
    addMinutesToTimeHM,
    formatDurationLabelFr,
    formatEventTimeSummary,
    formatShortFrDay,
    formatTimeHM,
    getEventDaySegment,
    resolveOvernightEventRange,
} from './utils/calendarHelpers';
import { isTodoCompleted } from './utils/todoAccess';

const COLOR_STYLES = {
    blue: {
        grid: 'bg-zinc-100 dark:bg-[#18181b] border-l-zinc-900 dark:border-l-white text-zinc-900 dark:text-white',
        pill: 'bg-zinc-100 dark:bg-zinc-900 border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-white border-l-zinc-900 dark:border-l-white',
        dot: 'bg-blue-500',
    },
    green: {
        grid: 'bg-emerald-100 dark:bg-emerald-950/60 border-l-emerald-500 text-emerald-900 dark:text-emerald-100',
        pill: 'bg-emerald-100 dark:bg-emerald-900/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 border-l-emerald-500',
        dot: 'bg-emerald-500',
    },
    red: {
        grid: 'bg-red-100 dark:bg-red-950/60 border-l-red-500 text-red-900 dark:text-red-100',
        pill: 'bg-red-100 dark:bg-red-900/40 border-red-200 dark:border-red-800 text-red-800 dark:text-red-300 border-l-red-500',
        dot: 'bg-red-500',
    },
    purple: {
        grid: 'bg-purple-100 dark:bg-purple-950/60 border-l-purple-500 text-purple-900 dark:text-purple-100',
        pill: 'bg-purple-100 dark:bg-purple-900/40 border-purple-200 dark:border-purple-800 text-purple-800 dark:text-purple-300 border-l-purple-500',
        dot: 'bg-purple-500',
    },
    orange: {
        grid: 'bg-orange-100 dark:bg-orange-950/60 border-l-orange-500 text-orange-900 dark:text-orange-100',
        pill: 'bg-orange-100 dark:bg-orange-900/40 border-orange-200 dark:border-orange-800 text-orange-800 dark:text-orange-300 border-l-orange-500',
        dot: 'bg-orange-500',
    },
    gray: {
        grid: 'bg-zinc-100 dark:bg-zinc-900 border-l-zinc-500 text-zinc-700 dark:text-zinc-300',
        pill: 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 border-l-zinc-500',
        dot: 'bg-zinc-500',
    },
};

export default function PlanningManager({ data, updateData }) {
    const [viewMode, setViewMode] = useState('week'); // 'week' | 'month' | 'agenda'
    const [currentDate, setCurrentDate] = useState(new Date());
    const [selectedEvent, setSelectedEvent] = useState(null);
    const [isCreating, setIsCreating] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [confirmMode, setConfirmMode] = useState(null);
    const [pendingUpdate, setPendingUpdate] = useState(null);

    // Drag & Drop
    const [draggedItem, setDraggedItem] = useState(null);
    const [previewSlot, setPreviewSlot] = useState(null);

    // Resize
    const [resizingEvent, setResizingEvent] = useState(null);
    const resizeRef = useRef(null);
    const ignoreNextClick = useRef(false);

    // Panneau latéral "À planifier" (To-Do Time-blocking)
    const [isTodoPanelOpen, setIsTodoPanelOpen] = useState(true);
    const [todoSearch, setTodoSearch] = useState('');
    const [todoListFilter, setTodoListFilter] = useState('__all__');
    const [todoTab, setTodoTab] = useState('unscheduled'); // 'unscheduled' | 'scheduled'
    const [defaultTaskDuration, setDefaultTaskDuration] = useState(60);
    const [quickTodoText, setQuickTodoText] = useState('');
    const [selectedTodoTask, setSelectedTodoTask] = useState(null);
    const [syncNotice, setSyncNotice] = useState('');

    const events = Array.isArray(data?.calendar_events) ? data.calendar_events : [];
    const currentUserId = data?.profile?.id;
    const currentUserEmail = (data?.profile?.email || '').trim().toLowerCase();

    const showSyncNotice = (msg) => {
        setSyncNotice(msg);
        setTimeout(() => setSyncNotice(prev => (prev === msg ? '' : prev)), 3500);
    };

    // Isolation stricte des listes To-Do accessibles (privé vs partagé)
    const myTodoShareIds = new Set(
        (Array.isArray(data?.todo_list_shares) ? data.todo_list_shares : [])
            .filter(s => s.user_email?.trim().toLowerCase() === currentUserEmail)
            .map(s => String(s.list_id))
    );
    const accessibleTodoLists = [
        { id: 'default', name: 'To-Do (Privé)', isShared: false },
        ...(Array.isArray(data?.todoLists) ? data.todoLists : [])
            .filter(l => l && l.id !== 'default' && (!l.user_id || !currentUserId || l.user_id === currentUserId || myTodoShareIds.has(String(l.id))))
            .map(l => ({
                id: String(l.id),
                name: l.name || 'Liste',
                isShared: Boolean(l.user_id && currentUserId && l.user_id !== currentUserId) ||
                    (Array.isArray(data?.todo_list_shares) && data.todo_list_shares.some(s => String(s.list_id) === String(l.id))),
            })),
    ];
    const accessibleTodoListMap = new Map(accessibleTodoLists.map(l => [String(l.id), l]));

    const accessibleTodos = (Array.isArray(data?.todos) ? data.todos : []).filter(t => {
        if (!t) return false;
        const lid = String(t.listId || t.list_id || 'default');
        if (lid === 'default') return !t.user_id || !currentUserId || t.user_id === currentUserId;
        return accessibleTodoListMap.has(lid);
    });

    const isTodoTimed = (t) => Boolean(t?.scheduled_date && String(t.scheduled_date).includes('T'));
    const getTodoTimeBounds = (t) => {
        if (!t?.scheduled_date) return null;
        const raw = String(t.scheduled_date);
        if (raw.includes('T')) {
            const st = new Date(raw);
            if (Number.isNaN(st.getTime())) return null;
            const dur = Math.max(15, Number(t.duration_minutes) || 60);
            const en = addMinutes(st, dur);
            return { startStr: st.toISOString(), endStr: en.toISOString(), isAllDay: false, duration: dur };
        }
        const dOnly = parse(raw.slice(0, 10), 'yyyy-MM-dd', new Date());
        if (!isValid(dOnly)) return null;
        return {
            startStr: setMinutes(setHours(dOnly, 0), 0).toISOString(),
            endStr: setMinutes(setHours(dOnly, 23), 59).toISOString(),
            isAllDay: true,
            duration: 60,
        };
    };

    const effectiveTodoListFilter = (todoListFilter !== '__all__' && !accessibleTodoListMap.has(String(todoListFilter)))
        ? '__all__'
        : todoListFilter;

    const panelTodos = accessibleTodos
        .filter(t => {
            if (isTodoCompleted(t)) return false;
            const lid = String(t.listId || t.list_id || 'default');
            if (effectiveTodoListFilter !== '__all__' && lid !== String(effectiveTodoListFilter)) return false;
            const hasTimedSlot = isTodoTimed(t);
            if (todoTab === 'unscheduled' && hasTimedSlot) return false;
            if (todoTab === 'scheduled' && !hasTimedSlot) return false;
            if (todoSearch.trim() && !(t.text || '').toLowerCase().includes(todoSearch.trim().toLowerCase())) return false;
            return true;
        })
        .sort((a, b) => {
            const rank = { high: 3, warm: 3, medium: 2, low: 1 };
            const rDiff = (rank[b.priority] || 2) - (rank[a.priority] || 2);
            if (rDiff !== 0) return rDiff;
            return Number(b.id) - Number(a.id);
        });

    const activeSelectedTodo = selectedTodoTask
        ? (accessibleTodos.find(t => String(t.id) === String(selectedTodoTask.id)) || null)
        : null;

    useEffect(() => {
        if (selectedTodoTask && !activeSelectedTodo) {
            setSelectedTodoTask(null);
            showSyncNotice("La tâche sélectionnée n'est plus accessible (liste retirée ou déplacée).");
        }
    }, [selectedTodoTask, activeSelectedTodo]);

    // DeepLink depuis NotificationCenter (pendingDeepLink + alife:deeplink)
    useEffect(() => {
        const applyDeepLink = (raw = null) => {
            try {
                const link = raw || JSON.parse(localStorage.getItem('pendingDeepLink') || 'null');
                if (!link || (link.type !== 'planning' && link.type !== 'calendar_invite')) return;
                if (link.timestamp && Date.now() - link.timestamp > 15000) {
                    localStorage.removeItem('pendingDeepLink');
                    return;
                }
                if (link.itemId) {
                    const targetEv = events.find(ev => String(ev.id) === String(link.itemId));
                    if (!targetEv) return;
                    const st = targetEv.start_time ? new Date(targetEv.start_time) : null;
                    if (st && !Number.isNaN(st.getTime())) {
                        setCurrentDate(st);
                    }
                    setSelectedEvent({ type: 'event', data: targetEv });
                    setIsCreating(false);
                }
                localStorage.removeItem('pendingDeepLink');
            } catch {
                // ignore malformed deep link
            }
        };

        applyDeepLink();
        const onDeepLinkEvt = (e) => applyDeepLink(e?.detail || null);
        window.addEventListener('alife:deeplink', onDeepLinkEvt);
        return () => window.removeEventListener('alife:deeplink', onDeepLinkEvt);
    }, [events]);

    useEffect(() => {
        const onEsc = (e) => {
            if (e.key !== 'Escape') return;
            if (selectedTodoTask) {
                setSelectedTodoTask(null);
                return;
            }
            if (isCreating) {
                setIsCreating(false);
                setConfirmMode(null);
                return;
            }
            if (selectedEvent) {
                setSelectedEvent(null);
                setConfirmMode(null);
            }
        };
        window.addEventListener('keydown', onEsc);
        return () => window.removeEventListener('keydown', onEsc);
    }, [selectedTodoTask, isCreating, selectedEvent]);

    const currentWeekStart = startOfWeek(currentDate, { weekStartsOn: 1 });
    const currentMonthStart = startOfMonth(currentDate);

    const [eventForm, setEventForm] = useState({
        id: null,
        title: '',
        date: format(new Date(), 'yyyy-MM-dd'),
        startHour: 9,
        startMin: 0,
        startTime: '09:00',
        endTime: '10:00',
        duration: 60,
        recurrence: false,
        recurrenceType: 'weekly',
        recurrenceWeeks: 12,
        recurrenceGroupId: null,
        color: 'blue',
        isAllDay: false,
        invitedEmail: '',
    });

    const isEventOwner = (evt) => {
        if (!evt || !currentUserId) return false;
        if (evt.user_id) return evt.user_id === currentUserId;
        const myMail = (currentUserEmail || '').trim().toLowerCase();
        const orgEmail = (evt.organizer_email || '').trim().toLowerCase();
        if (orgEmail && myMail && orgEmail !== myMail) return false;
        if (!orgEmail && myMail && hasInvitedEmail(evt.invited_email, myMail)) return false;
        return true;
    };

    const hasInvitedEmail = (invitedStr, targetEmail) => {
        if (!invitedStr || !targetEmail) return false;
        const cleanTarget = targetEmail.trim().toLowerCase();
        return invitedStr.split(',').map(s => s.trim().toLowerCase()).includes(cleanTarget);
    };

    const isPendingInviteForMe = (evt) => {
        if (!evt || isEventOwner(evt)) return false;
        const st = evt.my_status || evt.status;
        return st === 'pending' && hasInvitedEmail(evt.invited_email, currentUserEmail);
    };

    const visibleEvents = events.filter(e => {
        if (isEventOwner(e)) return true;
        return (e.my_status || e.status) !== 'declined';
    });

    const pendingInvites = visibleEvents.filter(isPendingInviteForMe);

    const isItemAllDay = (item) => item?.kind === 'todo' ? Boolean(item.isAllDay) : Boolean(item?.data?.is_all_day);

    const safeParseISO = (isoStr) => {
        if (!isoStr || typeof isoStr !== 'string') return null;
        const d = parseISO(isoStr);
        return isValid(d) ? d : null;
    };

    const safeFormatDate = (isoStr, fmtStr) => {
        const d = safeParseISO(isoStr);
        return d ? format(d, fmtStr, { locale: fr }) : '';
    };

    const activeSelectedEvent = selectedEvent?.data
        ? (visibleEvents.find(e => String(e.id) === String(selectedEvent.data.id)) || null)
        : null;

    const handleInvitation = async (evt, newStatus, applyToSeries = false) => {
        if (!currentUserEmail) return;

        let idsToUpdate = [evt.id];
        if (applyToSeries && evt.recurrence_group_id) {
            idsToUpdate = events
                .filter(ev => ev.recurrence_group_id === evt.recurrence_group_id)
                .map(ev => ev.id);
        }

        const rows = idsToUpdate.map(id => ({
            event_id: id,
            user_email: currentUserEmail,
            status: newStatus,
        }));

        const { error } = await supabase
            .from('event_participants')
            .upsert(rows, { onConflict: 'event_id, user_email' });

        if (error) {
            console.error('Erreur réponse invitation:', error);
            alert(`Impossible d'enregistrer votre réponse : ${error.message}`);
            return;
        }

        updateData(prev => {
            const idSet = new Set(idsToUpdate.map(String));
            const nextAllParts = [...(prev.all_participants || [])];
            idsToUpdate.forEach(evId => {
                const idxAll = nextAllParts.findIndex(p => String(p.event_id) === String(evId) && p?.user_email?.toLowerCase() === currentUserEmail);
                const rowObj = { event_id: evId, user_email: currentUserEmail, status: newStatus };
                if (idxAll !== -1) nextAllParts[idxAll] = { ...nextAllParts[idxAll], status: newStatus };
                else nextAllParts.push(rowObj);
            });
            return {
                ...prev,
                all_participants: nextAllParts,
                calendar_events: (prev.calendar_events || []).map(ev => {
                    if (!idSet.has(String(ev.id))) return ev;
                    const prevParts = Array.isArray(ev.participants) ? ev.participants : [];
                    const idx = prevParts.findIndex(p => p.user_email?.toLowerCase() === currentUserEmail);
                    const nextPart = { event_id: ev.id, user_email: currentUserEmail, status: newStatus };
                    const nextParts = idx !== -1
                        ? prevParts.map((p, i) => (i === idx ? { ...p, status: newStatus } : p))
                        : [...prevParts, nextPart];
                    return { ...ev, my_status: newStatus, participants: nextParts };
                }),
            };
        });

        setSelectedEvent(null);
        setConfirmMode(null);
    };

    const handleUninviteSingle = async (evt, emailToRemove) => {
        if (!window.confirm(`Retirer ${emailToRemove} de l'événement ?`)) return;

        const cleanTarget = emailToRemove.toLowerCase();
        const currentEmails = (evt.invited_email || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
        const newEmailString = currentEmails.filter(e => e !== cleanTarget).join(', ');

        const { error: evErr } = await supabase
            .from('calendar_events')
            .update({ invited_email: newEmailString })
            .eq('id', evt.id);

        if (evErr) {
            alert(`Erreur : ${evErr.message}`);
            return;
        }

        const { error } = await supabase
            .from('event_participants')
            .delete()
            .eq('event_id', evt.id)
            .in('user_email', [...new Set([cleanTarget, emailToRemove.trim()])]);

        if (error) {
            alert(`Erreur : ${error.message}`);
            return;
        }

        supabase.channel('calendar-sync-master').send({
            type: 'broadcast',
            event: 'calendar_uninvite',
            payload: { eventIds: [evt.id], removedEmails: [cleanTarget] },
        });

        updateData(prev => ({
            ...prev,
            all_participants: (prev.all_participants || []).filter(p => !(String(p.event_id) === String(evt.id) && p?.user_email?.toLowerCase() === cleanTarget)),
            calendar_events: (prev.calendar_events || []).map(ev =>
                String(ev.id) === String(evt.id)
                    ? {
                        ...ev,
                        invited_email: newEmailString,
                        participants: (ev.participants || []).filter(p => p.user_email?.toLowerCase() !== cleanTarget),
                    }
                    : ev
            ),
        }));

        if (selectedEvent) {
            setSelectedEvent(prev => prev ? ({
                ...prev,
                data: {
                    ...prev.data,
                    invited_email: newEmailString,
                    participants: (prev.data.participants || []).filter(p => p.user_email?.toLowerCase() !== cleanTarget),
                },
            }) : null);
        }
    };

    const cleanPastEvents = async () => {
        const now = new Date();
        const ownPastEvents = events.filter(ev => {
            if (!isEventOwner(ev)) return false;
            const endDt = safeParseISO(ev.end_time);
            return !endDt || endDt <= now;
        });
        const ownPastIds = ownPastEvents.map(ev => ev.id);
        if (ownPastIds.length === 0) return alert('Agenda déjà propre !');
        if (window.confirm(`Supprimer ${ownPastIds.length} événement(s) passé(s) dont vous êtes propriétaire ?`)) {
            const idSet = new Set(ownPastIds.map(String));
            const removedEmails = [...new Set(
                ownPastEvents.flatMap(e => (e.invited_email || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean))
            )];
            updateData(prev => ({
                ...prev,
                all_participants: (prev.all_participants || []).filter(p => !idSet.has(String(p.event_id))),
                calendar_events: (prev.calendar_events || []).filter(ev => !idSet.has(String(ev.id))),
            }));
            try {
                await supabase.from('event_participants').delete().in('event_id', ownPastIds);
                await supabase.from('calendar_events').delete().in('id', ownPastIds);
                if (removedEmails.length > 0) {
                    supabase.channel('calendar-sync-master').send({
                        type: 'broadcast',
                        event: 'calendar_uninvite',
                        payload: { eventIds: ownPastIds, removedEmails },
                    });
                }
            } catch (err) {
                console.error(err);
            }
        }
    };

    useEffect(() => {
        const handleMouseMove = (e) => {
            if (!resizeRef.current) return;
            const { startY, startDuration } = resizeRef.current;
            const deltaY = e.clientY - startY;
            const newDuration = Math.max(15, Math.round((startDuration + deltaY) / 15) * 15);
            setResizingEvent(prev => (prev ? { ...prev, currentDuration: newDuration } : null));
            resizeRef.current.currentDurationTemp = newDuration;
        };
        const handleMouseUp = () => {
            if (!resizeRef.current) return;
            ignoreNextClick.current = true;
            setTimeout(() => { ignoreNextClick.current = false; }, 200);
            const finalDuration = resizeRef.current.currentDurationTemp;
            if (resizeRef.current.kind === 'todo') {
                finishTodoResize(resizeRef.current.event, finalDuration);
            } else {
                finishResize(resizeRef.current.event, finalDuration);
            }
            setResizingEvent(null);
            resizeRef.current = null;
        };
        if (resizingEvent) {
            window.addEventListener('mousemove', handleMouseMove);
            window.addEventListener('mouseup', handleMouseUp);
        }
        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };
    }, [resizingEvent]);

    const startResize = (e, itemData, kind = 'event') => {
        e.stopPropagation();
        e.preventDefault();
        if (kind === 'todo') {
            const bounds = getTodoTimeBounds(itemData);
            if (!bounds || bounds.isAllDay) return;
            const lid = String(itemData.listId || itemData.list_id || 'default');
            if (!accessibleTodoListMap.has(lid)) return;
            const dur = bounds.duration;
            const initData = { id: `todo_${itemData.id}`, kind: 'todo', startY: e.clientY, startDuration: dur, currentDuration: dur, currentDurationTemp: dur, event: itemData };
            setResizingEvent(initData);
            resizeRef.current = initData;
            return;
        }
        if (itemData.is_all_day || !isEventOwner(itemData)) return;
        const startTime = parseISO(itemData.start_time);
        const endTime = parseISO(itemData.end_time);
        const dur = Math.max(15, differenceInMinutes(endTime, startTime) || 60);
        const initData = { id: itemData.id, kind: 'event', startY: e.clientY, startDuration: dur, currentDuration: dur, currentDurationTemp: dur, event: itemData };
        setResizingEvent(initData);
        resizeRef.current = initData;
    };

    const finishTodoResize = (todo, newDuration) => {
        if (!todo) return;
        const lid = String(todo.listId || todo.list_id || 'default');
        if (lid === 'default' && todo.user_id && currentUserId && todo.user_id !== currentUserId) return;
        if (!accessibleTodoListMap.has(lid)) {
            showSyncNotice("Cette liste partagée n'est plus accessible.");
            return;
        }
        const safeDur = Math.max(15, newDuration);
        updateData(
            prev => ({
                ...prev,
                todos: (prev.todos || []).map(td =>
                    String(td.id) === String(todo.id) ? { ...td, duration_minutes: safeDur } : td
                ),
            }),
            { table: 'todos', id: todo.id, action: 'update', data: { duration_minutes: safeDur }, expected_list_id: lid }
        );
    };

    const finishResize = (evt, newDuration) => {
        const start = parseISO(evt.start_time);
        const newEnd = addMinutes(start, newDuration);
        if (evt.recurrence_group_id) {
            setEventForm({
                ...eventForm,
                id: evt.id,
                title: evt.title,
                color: evt.color || 'blue',
                recurrenceGroupId: evt.recurrence_group_id,
                duration: newDuration,
                date: format(start, 'yyyy-MM-dd'),
                startHour: getHours(start),
                startMin: getMinutes(start),
                startTime: format(start, 'HH:mm'),
                endTime: format(newEnd, 'HH:mm'),
                recurrence: true,
                invitedEmail: evt.invited_email || '',
            });
            setPendingUpdate({
                newStart: start,
                newEnd,
                title: evt.title,
                color: evt.color || 'blue',
                recurrenceGroupId: evt.recurrence_group_id,
                duration: newDuration,
                isAllDay: false,
                invitedEmail: evt.invited_email || '',
            });
            setConfirmMode('ask_update');
            setIsCreating(true);
        } else {
            updateData(prev => ({
                ...prev,
                calendar_events: (prev.calendar_events || []).map(ev =>
                    String(ev.id) === String(evt.id) ? { ...ev, end_time: newEnd.toISOString() } : ev
                ),
            }), { table: 'calendar_events', id: evt.id, action: 'update', data: { end_time: newEnd.toISOString() } });
        }
    };

    const handleEventClick = (e, itemData) => {
        e.stopPropagation();
        if (ignoreNextClick.current) { ignoreNextClick.current = false; return; }
        setSelectedEvent({ type: 'event', data: itemData });
    };

    const handlePrev = () => {
        if (viewMode === 'month') setCurrentDate(subMonths(currentDate, 1));
        else setCurrentDate(subWeeks(currentDate, 1));
    };
    const handleNext = () => {
        if (viewMode === 'month') setCurrentDate(addMonths(currentDate, 1));
        else setCurrentDate(addWeeks(currentDate, 1));
    };
    const handleToday = () => setCurrentDate(new Date());

    const getLayoutForDay = (dayItems) => {
        const timedItems = dayItems.filter(item => !isItemAllDay(item) && item.segment);
        const sorted = [...timedItems].sort((a, b) => a.segment.startMin - b.segment.startMin);
        const columns = [];
        sorted.forEach((item) => {
            const top = Math.max(0, item.segment.startMin);
            const duration = Math.max(15, item.segment.segDuration);
            let placed = false;
            for (const col of columns) {
                if (!col.some(ev => {
                    const otherTop = Math.max(0, ev.segment.startMin);
                    const evD = Math.max(15, ev.segment.segDuration);
                    return top < otherTop + evD && top + duration > otherTop;
                })) {
                    col.push({ ...item, top, height: duration });
                    placed = true;
                    break;
                }
            }
            if (!placed) columns.push([{ ...item, top, height: duration }]);
        });
        const result = [];
        columns.forEach((col, colIndex) => {
            col.forEach(item => {
                result.push({
                    ...item,
                    style: {
                        top: `${item.top}px`,
                        height: `${Math.min(item.height, Math.max(15, 1440 - item.top))}px`,
                        width: `${100 / columns.length}%`,
                        left: `${(colIndex * 100) / columns.length}%`,
                        position: 'absolute',
                    },
                });
            });
        });
        return result;
    };

    const openCreateModal = (targetDateObj = new Date(), hour = 9, isAllDay = false, title = '') => {
        const startTime = `${String(hour).padStart(2, '0')}:00`;
        const endTime = addMinutesToTimeHM(startTime, 60);
        setEventForm({
            id: null,
            title,
            date: format(targetDateObj, 'yyyy-MM-dd'),
            startHour: hour,
            startMin: 0,
            startTime,
            endTime,
            duration: 60,
            recurrence: false,
            recurrenceType: 'weekly',
            recurrenceWeeks: 12,
            recurrenceGroupId: null,
            color: 'blue',
            isAllDay,
            invitedEmail: '',
        });
        setConfirmMode(null);
        setIsCreating(true);
        setSelectedEvent(null);
    };

    const openEditModal = (evt) => {
        const start = parseISO(evt.start_time);
        const end = parseISO(evt.end_time);
        const safeStart = isValid(start) ? start : new Date();
        const duration = evt.is_all_day ? 60 : Math.max(15, (isValid(end) && end > safeStart) ? differenceInMinutes(end, safeStart) : 60);
        const startTime = format(safeStart, 'HH:mm');
        const endTime = (isValid(end) && end > safeStart) ? format(end, 'HH:mm') : addMinutesToTimeHM(startTime, duration);
        setEventForm({
            id: evt.id,
            title: evt.title,
            date: format(safeStart, 'yyyy-MM-dd'),
            startHour: getHours(safeStart),
            startMin: getMinutes(safeStart),
            startTime,
            endTime,
            duration,
            recurrence: !!evt.recurrence_group_id,
            recurrenceType: evt.recurrence_type || 'weekly',
            recurrenceWeeks: 12,
            recurrenceGroupId: evt.recurrence_group_id,
            color: evt.color || 'blue',
            isAllDay: evt.is_all_day || false,
            invitedEmail: evt.invited_email || '',
        });
        setConfirmMode(null);
        setIsCreating(true);
        setSelectedEvent(null);
    };

    const handleSave = async () => {
        if (!eventForm.title.trim()) return alert('Titre requis');
        const range = resolveOvernightEventRange(
            eventForm.date,
            eventForm.startTime || '09:00',
            eventForm.endTime || '10:00',
            eventForm.isAllDay
        );
        if (range.error || !range.startDt || !range.endDt) {
            return alert(range.error || 'Date ou horaire invalide');
        }
        const newStart = range.startDt;
        const newEnd = range.endDt;
        const resolvedDuration = range.durationMinutes;

        const isRecurringSave = !eventForm.id ? eventForm.recurrence : Boolean(eventForm.recurrenceGroupId);
        const invitedEmails = isRecurringSave
            ? []
            : (eventForm.invitedEmail || '')
                .split(',')
                .map(e => e.trim().toLowerCase())
                .filter(e => e && e !== currentUserEmail);
        const finalEmail = isRecurringSave ? '' : [...new Set(invitedEmails)].join(', ');

        if (!eventForm.id) {
            setIsSaving(true);
            try {
                let ownerId = currentUserId;
                let ownerEmail = currentUserEmail;
                if (!ownerId) {
                    const { data: authData } = await supabase.auth.getUser();
                    ownerId = authData?.user?.id;
                    ownerEmail = ownerEmail || authData?.user?.email?.toLowerCase() || '';
                }
                if (!ownerId) {
                    alert('Session utilisateur introuvable, veuillez recharger la page.');
                    return;
                }

                const groupId = eventForm.recurrence ? Date.now().toString() : null;
                const eventBase = {
                    user_id: ownerId,
                    title: eventForm.title.trim(),
                    color: eventForm.color,
                    recurrence_group_id: groupId,
                    recurrence_type: eventForm.recurrence ? eventForm.recurrenceType : null,
                    is_all_day: eventForm.isAllDay,
                    invited_email: finalEmail,
                    status: 'accepted',
                    organizer_email: ownerEmail,
                };

                const newEvts = [];
                const count = eventForm.recurrence ? Math.min(52, Math.max(1, parseInt(eventForm.recurrenceWeeks, 10) || 1)) : 1;
                const seedId = Date.now();
                for (let i = 0; i < count; i++) {
                    let iterStart = newStart;
                    let iterEnd = newEnd;
                    if (eventForm.recurrence) {
                        if (eventForm.recurrenceType === 'daily') {
                            iterStart = addDays(newStart, i);
                            iterEnd = addDays(newEnd, i);
                        } else if (eventForm.recurrenceType === 'monthly') {
                            iterStart = addMonths(newStart, i);
                            iterEnd = addMonths(newEnd, i);
                        } else {
                            iterStart = addWeeks(newStart, i);
                            iterEnd = addWeeks(newEnd, i);
                        }
                    }
                    newEvts.push({
                        ...eventBase,
                        id: seedId + i,
                        start_time: iterStart.toISOString(),
                        end_time: iterEnd.toISOString(),
                    });
                }

                const { data: createdEvts, error } = await supabase
                    .from('calendar_events')
                    .insert(newEvts)
                    .select();

                if (error) {
                    console.error('Erreur insertion événement:', error);
                    alert(`Impossible d'enregistrer l'événement : ${error.message}`);
                    return;
                }

                const savedList = createdEvts && createdEvts.length > 0 ? createdEvts : newEvts;
                let insertedParts = [];

                if (invitedEmails.length > 0) {
                    const participants = [];
                    savedList.forEach(evt => {
                        invitedEmails.forEach(email => {
                            participants.push({ event_id: evt.id, user_email: email, status: 'pending' });
                        });
                    });
                    const { data: partsRes, error: partErr } = await supabase
                        .from('event_participants')
                        .insert(participants)
                        .select();
                    if (partErr) {
                        console.error('Erreur insertion participants:', partErr);
                    } else if (partsRes) {
                        insertedParts = partsRes;
                    }

                    const primaryEventId = savedList[0]?.id;
                    const notifs = invitedEmails.map(email => ({
                        user_email: email,
                        title: 'Invitation Agenda',
                        message: `${ownerEmail || 'Un collaborateur'} vous a invité à "${eventBase.title}" (${format(newStart, 'd MMM HH:mm', { locale: fr })}).`,
                        type: 'calendar_invite',
                        is_read: false,
                        link: primaryEventId ? `?module=planning&id=${primaryEventId}` : '?module=planning',
                    }));
                    insertNotifications(supabase, notifs);
                }

                const enriched = savedList.map(ev => ({
                    ...ev,
                    participants: insertedParts.filter(p => String(p.event_id) === String(ev.id)),
                    my_status: 'accepted',
                }));

                updateData(prev => {
                    const prevEvts = prev.calendar_events || [];
                    const enrichedIds = new Set(enriched.map(e => String(e.id)));
                    const mergedEvts = [
                        ...prevEvts.filter(e => !enrichedIds.has(String(e.id))),
                        ...enriched,
                    ];
                    const nextAllParts = [
                        ...(prev.all_participants || []).filter(p => !enrichedIds.has(String(p.event_id))),
                        ...insertedParts,
                    ];
                    return {
                        ...prev,
                        all_participants: nextAllParts,
                        calendar_events: mergedEvts,
                    };
                });
                setIsCreating(false);
            } finally {
                setIsSaving(false);
            }
            return;
        }

        if (eventForm.recurrenceGroupId) {
            setPendingUpdate({ newStart, newEnd, ...eventForm, duration: resolvedDuration, invitedEmail: finalEmail });
            setConfirmMode('ask_update');
            setIsCreating(true);
        } else {
            applyUpdate(eventForm.id, newStart, newEnd, { ...eventForm, duration: resolvedDuration, invitedEmail: finalEmail }, 'single');
        }
    };

    const applyUpdate = async (targetId, startObj, endObj, formData, mode) => {
        const isRecurringTarget = mode === 'series' || Boolean(formData.recurrenceGroupId);
        const invitedEmails = isRecurringTarget
            ? []
            : (formData.invitedEmail || '')
                .split(',')
                .map(e => e.trim().toLowerCase())
                .filter(e => e && e !== currentUserEmail);
        const origEvt = events.find(e => String(e.id) === String(targetId));
        const finalEmailStr = isRecurringTarget ? (origEvt?.invited_email || '') : [...new Set(invitedEmails)].join(', ');

        const computeUpdatedList = (baseList) => {
            if (mode === 'series' && formData.recurrenceGroupId) {
                const origStart = origEvt?.start_time ? parseISO(origEvt.start_time) : startObj;
                const dayDelta = Math.round((startOfDay(startObj) - startOfDay(origStart)) / 86400000);
                return (baseList || []).map(ev => {
                    if (ev.recurrence_group_id === formData.recurrenceGroupId) {
                        let s = parseISO(ev.start_time);
                        if (dayDelta !== 0) s = addDays(s, dayDelta);
                        const ns = formData.isAllDay
                            ? setMinutes(setHours(s, 0), 0)
                            : setMinutes(setHours(s, getHours(startObj)), getMinutes(startObj));
                        return {
                            ...ev,
                            title: formData.title,
                            color: formData.color,
                            start_time: ns.toISOString(),
                            end_time: addMinutes(ns, formData.duration).toISOString(),
                            is_all_day: formData.isAllDay,
                        };
                    }
                    return ev;
                });
            }
            return (baseList || []).map(ev => {
                if (String(ev.id) !== String(targetId)) return ev;
                const keptParts = isRecurringTarget
                    ? (ev.participants || [])
                    : (ev.participants || []).filter(p => invitedEmails.includes(p?.user_email?.toLowerCase()));
                if (!isRecurringTarget) {
                    invitedEmails.forEach(em => {
                        if (!keptParts.some(p => p?.user_email?.toLowerCase() === em)) {
                            keptParts.push({ event_id: targetId, user_email: em, status: 'pending' });
                        }
                    });
                }
                return {
                    ...ev,
                    user_id: ev.user_id || currentUserId,
                    organizer_email: ev.organizer_email || currentUserEmail || null,
                    title: formData.title,
                    color: formData.color,
                    start_time: startObj.toISOString(),
                    end_time: endObj.toISOString(),
                    recurrence_group_id: null,
                    is_all_day: formData.isAllDay,
                    invited_email: finalEmailStr,
                    participants: keptParts,
                    my_status: isEventOwner(ev) ? 'accepted' : ev.my_status,
                };
            });
        };

        const syncSnapshot = computeUpdatedList(events);
        const toSave = syncSnapshot.filter(
            ev => String(ev.id) === String(targetId) || (mode === 'series' && formData.recurrenceGroupId && ev.recurrence_group_id === formData.recurrenceGroupId)
        );

        updateData(prev => {
            const nextEvents = computeUpdatedList(prev.calendar_events || []);
            let nextAllParts = [...(prev.all_participants || [])];
            if (!isRecurringTarget) {
                nextAllParts = nextAllParts.filter(p => String(p.event_id) !== String(targetId) || invitedEmails.includes(p?.user_email?.toLowerCase()));
                invitedEmails.forEach(em => {
                    if (!nextAllParts.some(p => String(p.event_id) === String(targetId) && p?.user_email?.toLowerCase() === em)) {
                        nextAllParts.push({ event_id: targetId, user_email: em, status: 'pending' });
                    }
                });
            }
            return { ...prev, all_participants: nextAllParts, calendar_events: nextEvents };
        });

        for (const ev of toSave) {
            const { id, user_id, participants, my_status, ...cleanEv } = ev;
            void id;
            void user_id;
            void participants;
            void my_status;
            const { error: updErr } = await supabase
                .from('calendar_events')
                .update({ ...cleanEv, organizer_email: currentUserEmail || cleanEv.organizer_email })
                .eq('id', ev.id);
            if (updErr) console.error('Erreur mise à jour événement:', updErr);
        }

        if (!isRecurringTarget && origEvt) {
            const oldEmails = (origEvt.invited_email || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
            const addedEmails = invitedEmails.filter(e => !oldEmails.includes(e));
            const removedEmails = oldEmails.filter(e => !invitedEmails.includes(e));
            if (addedEmails.length > 0) {
                await supabase.from('event_participants').upsert(
                    addedEmails.map(email => ({ event_id: targetId, user_email: email, status: 'pending' })),
                    { onConflict: 'event_id, user_email' }
                );
                const notifs = addedEmails.map(email => ({
                    user_email: email,
                    title: 'Invitation Agenda',
                    message: `${currentUserEmail || 'Un collaborateur'} vous a invité à "${formData.title}" (${format(startObj, 'd MMM HH:mm', { locale: fr })}).`,
                    type: 'calendar_invite',
                    is_read: false,
                    link: `?module=planning&id=${targetId}`,
                }));
                insertNotifications(supabase, notifs);
            }
            if (removedEmails.length > 0) {
                await supabase.from('event_participants').delete().eq('event_id', targetId).in('user_email', removedEmails);
                supabase.channel('calendar-sync-master').send({
                    type: 'broadcast',
                    event: 'calendar_uninvite',
                    payload: { eventIds: [targetId], removedEmails },
                });
            }
        }

        setConfirmMode(null);
        setIsCreating(false);
    };

    const handleDeleteRequest = (evt) => {
        const isOwner = isEventOwner(evt);
        if (evt.recurrence_group_id) {
            setSelectedEvent({ type: 'event', data: evt });
            setConfirmMode(isOwner ? 'ask_delete' : 'ask_cancel_series');
        } else {
            if (isOwner) {
                if (window.confirm('Supprimer cet événement ?')) performDelete(evt, false);
            } else {
                if (window.confirm('Quitter cet événement ?')) handleInvitation(evt, 'declined', false);
            }
        }
    };

    const performDelete = async (evt, series) => {
        const targetEvents = series && evt.recurrence_group_id
            ? events.filter(e => e.recurrence_group_id === evt.recurrence_group_id)
            : [evt];
        const targetIds = targetEvents.map(e => e.id);
        const removedEmails = [...new Set(
            targetEvents.flatMap(e => (e.invited_email || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean))
        )];

        if (targetIds.length > 0) {
            await supabase.from('event_participants').delete().in('event_id', targetIds);
        }

        if (removedEmails.length > 0) {
            supabase.channel('calendar-sync-master').send({
                type: 'broadcast',
                event: 'calendar_uninvite',
                payload: { eventIds: targetIds, removedEmails },
            });
        }

        const idSet = new Set(targetIds.map(String));
        updateData(
            prev => ({
                ...prev,
                all_participants: (prev.all_participants || []).filter(p => !idSet.has(String(p.event_id))),
                calendar_events: (prev.calendar_events || []).filter(e =>
                    series ? e.recurrence_group_id !== evt.recurrence_group_id : String(e.id) !== String(evt.id)
                ),
            }),
            series
                ? { table: 'calendar_events', filter: { column: 'recurrence_group_id', value: evt.recurrence_group_id }, action: 'delete' }
                : { table: 'calendar_events', id: evt.id, action: 'delete' }
        );
        setSelectedEvent(null);
        setConfirmMode(null);
    };

    const scheduleTodoAt = (todo, startDateObj, durationMins, isAllDaySlot = false) => {
        if (!todo) return;
        const lid = String(todo.listId || todo.list_id || 'default');
        if (lid === 'default' && todo.user_id && currentUserId && todo.user_id !== currentUserId) return;
        if (!accessibleTodoListMap.has(lid)) {
            showSyncNotice("Cette liste partagée n'est plus accessible.");
            return;
        }
        const safeDur = Math.max(15, Number(durationMins) || defaultTaskDuration || 60);
        const patch = isAllDaySlot
            ? { scheduled_date: format(startDateObj, 'yyyy-MM-dd'), duration_minutes: null }
            : { scheduled_date: startDateObj.toISOString(), duration_minutes: safeDur };

        updateData(
            prev => ({
                ...prev,
                todos: (prev.todos || []).map(td =>
                    String(td.id) === String(todo.id) ? { ...td, ...patch } : td
                ),
            }),
            { table: 'todos', id: todo.id, action: 'update', data: patch, expected_list_id: lid }
        );
    };

    const unscheduleTodo = (todo) => {
        if (!todo) return;
        const lid = String(todo.listId || todo.list_id || 'default');
        if (!accessibleTodoListMap.has(lid)) {
            showSyncNotice("Cette liste partagée n'est plus accessible.");
            return;
        }
        const patch = { scheduled_date: null, duration_minutes: null };
        updateData(
            prev => ({
                ...prev,
                todos: (prev.todos || []).map(td =>
                    String(td.id) === String(todo.id) ? { ...td, ...patch } : td
                ),
            }),
            { table: 'todos', id: todo.id, action: 'update', data: patch, expected_list_id: lid }
        );
        setSelectedTodoTask(null);
    };

    const toggleTodoCompleted = (todo, e) => {
        if (e) e.stopPropagation();
        if (!todo) return;
        const lid = String(todo.listId || todo.list_id || 'default');
        if (!accessibleTodoListMap.has(lid)) {
            showSyncNotice("Cette liste partagée n'est plus accessible.");
            return;
        }
        const nextCompleted = !todo.completed;
        const nextStatus = nextCompleted ? 'done' : 'todo';
        updateData(
            prev => ({
                ...prev,
                todos: (prev.todos || []).map(td =>
                    String(td.id) === String(todo.id) ? { ...td, completed: nextCompleted, status: nextStatus } : td
                ),
            }),
            { table: 'todos', id: todo.id, action: 'update', data: { completed: nextCompleted, status: nextStatus }, expected_list_id: lid }
        );
        if (selectedTodoTask && String(selectedTodoTask.id) === String(todo.id) && nextCompleted) {
            setSelectedTodoTask(null);
        }
    };

    const handleQuickAddTodo = (e) => {
        e.preventDefault();
        const clean = quickTodoText.trim();
        if (!clean) return;
        const targetListId = (effectiveTodoListFilter !== '__all__' && accessibleTodoListMap.has(String(effectiveTodoListFilter)))
            ? String(effectiveTodoListFilter)
            : 'default';

        const dbTodo = {
            id: Date.now(),
            text: clean,
            completed: false,
            priority: 'medium',
            deadline: null,
            scheduled_date: null,
            duration_minutes: defaultTaskDuration,
            list_id: targetListId,
            status: 'todo',
            user_id: currentUserId,
        };
        const clientTodo = { ...dbTodo, listId: targetListId };
        updateData(
            prev => ({ ...prev, todos: [...(prev.todos || []), clientTodo] }),
            { table: 'todos', action: 'insert', data: dbTodo }
        );
        setQuickTodoText('');
        setTodoTab('unscheduled');
    };

    const onDragStart = (e, item) => {
        if (resizeRef.current || !isEventOwner(item)) return e.preventDefault();
        setDraggedItem({ type: 'event', data: item });
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'event', id: item.id }));
        const img = new Image();
        img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
        e.dataTransfer.setDragImage(img, 0, 0);
    };

    const onDragStartTodo = (e, todo) => {
        if (resizeRef.current) return e.preventDefault();
        const lid = String(todo.listId || todo.list_id || 'default');
        if (!accessibleTodoListMap.has(lid)) return e.preventDefault();
        setDraggedItem({ type: 'todo', data: todo });
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'todo', id: todo.id }));
    };

    const resolveDraggedPayload = (e) => {
        if (draggedItem) return draggedItem;
        try {
            const raw = e.dataTransfer?.getData('text/plain');
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (parsed.type === 'todo') {
                const td = accessibleTodos.find(t => String(t.id) === String(parsed.id));
                return td ? { type: 'todo', data: td } : null;
            }
            if (parsed.type === 'event') {
                const ev = visibleEvents.find(x => String(x.id) === String(parsed.id));
                return ev ? { type: 'event', data: ev } : null;
            }
        } catch {
            return null;
        }
        return null;
    };

    const onDragOverGrid = (e, dayIdx) => {
        e.preventDefault();
        const rect = e.currentTarget.getBoundingClientRect();
        const clampedY = Math.max(0, Math.min(1425, e.clientY - rect.top));
        let h = Math.floor(clampedY / 60);
        let snap = Math.round((clampedY % 60) / 15) * 15;
        if (snap === 60) { snap = 0; h = Math.min(23, h + 1); }

        let dur = defaultTaskDuration || 60;
        let labelTitle = '';
        if (draggedItem?.type === 'todo') {
            dur = Math.max(15, Number(draggedItem.data.duration_minutes) || defaultTaskDuration || 60);
            labelTitle = draggedItem.data.text || '';
        } else if (draggedItem?.type === 'event') {
            dur = (draggedItem.data.is_all_day || !draggedItem.data.start_time || !draggedItem.data.end_time)
                ? 60
                : Math.max(15, differenceInMinutes(parseISO(draggedItem.data.end_time), parseISO(draggedItem.data.start_time)));
            labelTitle = draggedItem.data.title || '';
        }
        setPreviewSlot({
            dayIndex: dayIdx,
            top: h * 60 + snap,
            height: Math.max(30, dur),
            timeLabel: `${h}:${snap.toString().padStart(2, '0')}`,
            title: labelTitle,
        });
    };

    const onDropGrid = (e, day) => {
        e.preventDefault();
        setPreviewSlot(null);
        const activeDrag = resolveDraggedPayload(e);
        if (!activeDrag) {
            setDraggedItem(null);
            return;
        }
        const rect = e.currentTarget.getBoundingClientRect();
        const clampedY = Math.max(0, Math.min(1425, e.clientY - rect.top));
        let h = Math.floor(clampedY / 60);
        let m = Math.round((clampedY % 60) / 15) * 15;
        if (m === 60) { m = 0; h = Math.min(23, h + 1); }
        const start = setMinutes(setHours(day, h), m);

        if (activeDrag.type === 'todo') {
            const todo = activeDrag.data;
            const dur = Math.max(15, Number(todo.duration_minutes) || defaultTaskDuration || 60);
            scheduleTodoAt(todo, start, dur, false);
            setDraggedItem(null);
            return;
        }

        const evt = activeDrag.data;
        const dur = (evt.is_all_day || !evt.start_time || !evt.end_time) ? 60 : Math.max(15, differenceInMinutes(parseISO(evt.end_time), parseISO(evt.start_time)));
        const newEnd = addMinutes(start, dur);

        if (evt.recurrence_group_id) {
            setEventForm({
                ...eventForm,
                id: evt.id,
                title: evt.title,
                color: evt.color || 'blue',
                recurrenceGroupId: evt.recurrence_group_id,
                duration: dur,
                date: format(start, 'yyyy-MM-dd'),
                startHour: h,
                startMin: m,
                startTime: format(start, 'HH:mm'),
                endTime: format(newEnd, 'HH:mm'),
                recurrence: true,
                invitedEmail: evt.invited_email || '',
            });
            setPendingUpdate({
                newStart: start,
                newEnd,
                title: evt.title,
                color: evt.color || 'blue',
                recurrenceGroupId: evt.recurrence_group_id,
                duration: dur,
                isAllDay: false,
                invitedEmail: evt.invited_email || '',
            });
            setConfirmMode('ask_update');
            setIsCreating(true);
        } else {
            updateData(
                prev => ({
                    ...prev,
                    calendar_events: (prev.calendar_events || []).map(ev =>
                        String(ev.id) === String(evt.id)
                            ? { ...ev, start_time: start.toISOString(), end_time: newEnd.toISOString(), is_all_day: false }
                            : ev
                    ),
                }),
                {
                    table: 'calendar_events',
                    id: evt.id,
                    action: 'update',
                    data: { start_time: start.toISOString(), end_time: newEnd.toISOString(), is_all_day: false },
                }
            );
        }
        setDraggedItem(null);
    };

    const onDropMonthDay = (e, day) => {
        e.preventDefault();
        const activeDrag = resolveDraggedPayload(e);
        if (!activeDrag) {
            setDraggedItem(null);
            return;
        }
        if (activeDrag.type === 'todo') {
            const todo = activeDrag.data;
            const prevTimed = todo.scheduled_date && String(todo.scheduled_date).includes('T')
                ? new Date(todo.scheduled_date)
                : null;
            const start = prevTimed && !Number.isNaN(prevTimed.getTime())
                ? setMinutes(setHours(day, prevTimed.getHours()), prevTimed.getMinutes())
                : setMinutes(setHours(day, 9), 0);
            const dur = Math.max(15, Number(todo.duration_minutes) || defaultTaskDuration || 60);
            scheduleTodoAt(todo, start, dur, false);
            setDraggedItem(null);
            return;
        }
        const evt = activeDrag.data;
        if (!isEventOwner(evt) || evt.recurrence_group_id) {
            setDraggedItem(null);
            return;
        }
        const origStart = safeParseISO(evt.start_time) || setMinutes(setHours(day, 9), 0);
        const origEnd = safeParseISO(evt.end_time) || addMinutes(origStart, 60);
        const dur = evt.is_all_day ? 60 : Math.max(15, differenceInMinutes(origEnd, origStart));
        const newStart = evt.is_all_day
            ? setMinutes(setHours(day, 0), 0)
            : setMinutes(setHours(day, getHours(origStart)), getMinutes(origStart));
        const newEnd = evt.is_all_day
            ? setMinutes(setHours(day, 23), 59)
            : addMinutes(newStart, dur);
        updateData(
            prev => ({
                ...prev,
                calendar_events: (prev.calendar_events || []).map(ev =>
                    String(ev.id) === String(evt.id)
                        ? { ...ev, start_time: newStart.toISOString(), end_time: newEnd.toISOString() }
                        : ev
                ),
            }),
            { table: 'calendar_events', id: evt.id, action: 'update', data: { start_time: newStart.toISOString(), end_time: newEnd.toISOString() } }
        );
        setDraggedItem(null);
    };

    const weekDays = Array.from({ length: 7 }).map((_, i) => addDays(currentWeekStart, i));

    // Grille mois (lundi -> dimanche couvrant tout le mois)
    const monthGridStart = startOfWeek(currentMonthStart, { weekStartsOn: 1 });
    const monthGridEnd = endOfWeek(endOfMonth(currentMonthStart), { weekStartsOn: 1 });
    const monthDays = [];
    for (let d = monthGridStart; d <= monthGridEnd; d = addDays(d, 1)) {
        monthDays.push(d);
    }

    // Vue Agenda (prochains événements triés)
    const upcomingAgenda = [...visibleEvents]
        .filter(e => {
            const refDt = safeParseISO(e.end_time || e.start_time);
            return refDt && refDt >= startOfDay(new Date());
        })
        .sort((a, b) => (safeParseISO(a.start_time)?.getTime() || 0) - (safeParseISO(b.start_time)?.getTime() || 0));

    return (
        <div className="fade-in flex flex-col h-full w-full overflow-hidden bg-zinc-100 dark:bg-[#09090b] font-sans">
            <div className="flex-1 p-4 md:p-5 overflow-hidden flex flex-col min-w-0">
                <div className="flex-1 bg-white dark:bg-[#111113] rounded-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col overflow-hidden relative">

                    {/* HEADER */}
                    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-[#111113]/95 backdrop-blur z-30">
                        <div className="flex flex-wrap items-center gap-3 md:gap-5">
                            <h2 className="text-lg font-bold text-zinc-900 dark:text-white capitalize flex items-center gap-2">
                                <Calendar className="text-zinc-900 dark:text-white" size={18} />
                                {format(viewMode === 'month' ? currentMonthStart : currentWeekStart, 'MMMM yyyy', { locale: fr })}
                            </h2>
                            {viewMode !== 'agenda' && (
                                <div className="flex items-center bg-zinc-100 dark:bg-[#09090b] rounded-xl p-1 border border-zinc-200 dark:border-zinc-800">
                                    <button onClick={handlePrev} className="p-1.5 hover:bg-white dark:hover:bg-zinc-900 rounded-lg text-zinc-600 dark:text-zinc-400"><ChevronLeft size={16} /></button>
                                    <button onClick={handleToday} className="px-2.5 text-[11px] font-mono font-bold text-zinc-700 dark:text-zinc-300">Auj.</button>
                                    <button onClick={handleNext} className="p-1.5 hover:bg-white dark:hover:bg-zinc-900 rounded-lg text-zinc-600 dark:text-zinc-400"><ChevronRight size={16} /></button>
                                </div>
                            )}

                            <div className="flex bg-zinc-100 dark:bg-[#09090b] p-1 rounded-xl border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono font-bold">
                                <button
                                    onClick={() => setViewMode('week')}
                                    className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all ${viewMode === 'week' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                >
                                    <CalendarDays size={13} /> Semaine
                                </button>
                                <button
                                    onClick={() => setViewMode('month')}
                                    className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all ${viewMode === 'month' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                >
                                    <LayoutGrid size={13} /> Mois
                                </button>
                                <button
                                    onClick={() => setViewMode('agenda')}
                                    className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all ${viewMode === 'agenda' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                >
                                    <List size={13} /> À venir
                                </button>
                            </div>
                        </div>

                        <div className="flex items-center gap-2">
                            {pendingInvites.length > 0 && (
                                <button
                                    onClick={() => setViewMode('agenda')}
                                    className="px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-500 text-xs font-mono font-bold flex items-center gap-1.5"
                                >
                                    <Bell size={13} /> {pendingInvites.length} invitation(s)
                                </button>
                            )}
                            <button onClick={cleanPastEvents} className="flex items-center gap-1.5 px-3 py-2 text-zinc-500 hover:text-red-500 hover:bg-red-500/10 rounded-xl font-semibold text-xs transition-colors border border-transparent hover:border-red-500/20" title="Nettoyer les événements passés">
                                <Trash2 size={14} /> <span className="hidden xl:inline">Nettoyer</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setIsTodoPanelOpen(p => !p)}
                                className={`py-2 px-3 rounded-xl font-mono font-bold text-xs border transition-all flex items-center gap-1.5 ${
                                    isTodoPanelOpen
                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                        : 'bg-zinc-50 dark:bg-[#09090b] text-zinc-700 dark:text-zinc-200 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400'
                                }`}
                                title="Afficher / masquer le panneau À planifier"
                            >
                                {isTodoPanelOpen ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
                                <span>À planifier</span>
                                <span className={`px-1.5 py-0.2 rounded text-[10px] ${isTodoPanelOpen ? 'bg-white/20 dark:bg-black/15' : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'}`}>
                                    {accessibleTodos.filter(t => !t.completed && !isTodoTimed(t)).length}
                                </span>
                            </button>
                            <button onClick={() => openCreateModal(new Date())} className="py-2 px-4 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-xl font-semibold text-xs hover:opacity-90 transition-all flex items-center gap-1.5">
                                <Plus size={15} /> Planifier
                            </button>
                        </div>
                    </div>

                    {syncNotice && (
                        <div className="px-5 py-2 bg-rose-500/10 border-b border-rose-500/30 text-rose-500 text-xs font-mono flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2"><AlertCircle size={13} /> {syncNotice}</span>
                            <button type="button" onClick={() => setSyncNotice('')} className="hover:opacity-75"><X size={13} /></button>
                        </div>
                    )}

                    {/* CONTENU + PANNEAU LATÉRAL "À PLANIFIER" */}
                    <div className="flex-1 flex overflow-hidden min-h-0 relative">
                        <div className="flex-1 flex flex-col overflow-hidden min-w-0">

                    {/* BANDEAU INVITATIONS EN ATTENTE */}
                    {pendingInvites.length > 0 && viewMode !== 'agenda' && (
                        <div className="px-5 py-2.5 bg-amber-500/10 border-b border-amber-500/20 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 text-amber-500 font-mono font-bold">
                                <Bell size={14} />
                                <span>
                                    Invitation en attente : {pendingInvites[0].title} ({safeFormatDate(pendingInvites[0].start_time, 'd MMM HH:mm')}) — de {pendingInvites[0].organizer_email || 'collaborateur'}
                                </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <button onClick={() => handleInvitation(pendingInvites[0], 'accepted', !!pendingInvites[0].recurrence_group_id)} className="px-2.5 py-1 rounded-lg bg-emerald-500 text-black font-mono font-bold text-[10px] hover:opacity-90">
                                    Accepter
                                </button>
                                <button onClick={() => handleInvitation(pendingInvites[0], 'declined', !!pendingInvites[0].recurrence_group_id)} className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-400 border border-rose-500/30 font-mono font-bold text-[10px]">
                                    Refuser
                                </button>
                            </div>
                        </div>
                    )}

                    {/* VUE SEMAINE */}
                    {viewMode === 'week' && (
                        <div className="flex-1 overflow-y-auto overflow-x-auto relative custom-scrollbar select-none bg-white dark:bg-[#111113]">
                            <div className="flex w-full h-full min-h-[1440px] min-w-[680px]">
                                <div className="w-16 flex-shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] sticky left-0 z-20">
                                    <div className="h-14 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113]"></div>
                                    <div className="h-24 border-b-2 border-zinc-200 dark:border-zinc-800 flex flex-col justify-center items-center p-2 text-[10px] font-mono font-bold text-zinc-500 bg-white dark:bg-[#111113] z-10"><span>ALL</span><span>DAY</span></div>
                                    {Array.from({ length: 24 }).map((_, i) => (
                                        <div key={i} className="h-[60px] relative w-full border-b border-transparent">
                                            <span className="absolute -top-2.5 right-2 text-[11px] font-mono font-semibold text-zinc-500">{i}:00</span>
                                        </div>
                                    ))}
                                </div>

                                <div className="flex-1 grid grid-cols-7 divide-x divide-zinc-200 dark:divide-zinc-800">
                                    {weekDays.map((day, dayIndex) => {
                                        const isToday = isSameDay(day, new Date());
                                        const rawCalendarEvents = visibleEvents
                                            .map(e => {
                                                const overrideDur = (resizingEvent && resizingEvent.kind !== 'todo' && String(e.id) === String(resizingEvent.id))
                                                    ? resizingEvent.currentDuration
                                                    : null;
                                                const segment = getEventDaySegment(e.start_time, e.end_time, day, Boolean(e.is_all_day), overrideDur);
                                                if (!segment) return null;
                                                return { kind: 'event', data: e, startStr: e.start_time, endStr: e.end_time, isAllDay: Boolean(e.is_all_day), segment };
                                            })
                                            .filter(Boolean);
                                        const rawTodoEvents = accessibleTodos
                                            .filter(t => t.scheduled_date)
                                            .map(t => {
                                                const bounds = getTodoTimeBounds(t);
                                                if (!bounds) return null;
                                                const overrideDur = (resizingEvent && resizingEvent.kind === 'todo' && String(`todo_${t.id}`) === String(resizingEvent.id))
                                                    ? resizingEvent.currentDuration
                                                    : null;
                                                const segment = getEventDaySegment(bounds.startStr, bounds.endStr, day, bounds.isAllDay, overrideDur);
                                                if (!segment) return null;
                                                return { kind: 'todo', data: t, startStr: bounds.startStr, endStr: bounds.endStr, isAllDay: bounds.isAllDay, segment };
                                            })
                                            .filter(Boolean);
                                        const rawEvents = [...rawCalendarEvents, ...rawTodoEvents];
                                        const layoutItems = getLayoutForDay(rawEvents);

                                        return (
                                            <div key={dayIndex} className="relative min-w-0 bg-white dark:bg-[#111113]">
                                                <div
                                                    onClick={() => openCreateModal(day)}
                                                    className={`h-14 flex flex-col items-center justify-center border-b border-zinc-200 dark:border-zinc-800 sticky top-0 bg-white/95 dark:bg-[#111113]/95 backdrop-blur z-30 cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-900/60 ${isToday ? 'bg-zinc-50 dark:bg-[#141416]' : ''}`}
                                                    title="Cliquer pour planifier ce jour"
                                                >
                                                    <span className={`text-[10px] font-mono uppercase tracking-wider ${isToday ? 'text-zinc-900 dark:text-white font-bold' : 'text-zinc-500'}`}>{format(day, 'EEE', { locale: fr })}</span>
                                                    <span className={`text-sm font-mono font-bold mt-0.5 ${isToday ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] w-7 h-7 rounded-lg flex items-center justify-center' : 'text-zinc-800 dark:text-zinc-200'}`}>{format(day, 'd')}</span>
                                                </div>
                                                <div
                                                    className={`h-24 border-b-2 border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-[#09090b]/40 p-1 flex flex-col gap-1 overflow-y-auto custom-scrollbar transition-colors ${draggedItem ? 'hover:bg-zinc-100 dark:hover:bg-zinc-900/50' : ''}`}
                                                    onDragOver={e => { e.preventDefault(); setPreviewSlot(null); }}
                                                    onDrop={e => {
                                                        e.preventDefault();
                                                        const activeDrag = resolveDraggedPayload(e);
                                                        if (activeDrag?.type === 'todo') {
                                                            scheduleTodoAt(activeDrag.data, day, 60, true);
                                                        } else if (activeDrag?.type === 'event') {
                                                            const st = setMinutes(setHours(day, 0), 0);
                                                            const et = setMinutes(setHours(day, 23), 59);
                                                            updateData(
                                                                prev => ({
                                                                    ...prev,
                                                                    calendar_events: (prev.calendar_events || []).map(ev =>
                                                                        String(ev.id) === String(activeDrag.data.id)
                                                                            ? { ...ev, start_time: st.toISOString(), end_time: et.toISOString(), is_all_day: true }
                                                                            : ev
                                                                    ),
                                                                }),
                                                                { table: 'calendar_events', id: activeDrag.data.id, action: 'update', data: { start_time: st.toISOString(), end_time: et.toISOString(), is_all_day: true } }
                                                            );
                                                        }
                                                        setDraggedItem(null);
                                                    }}
                                                >
                                                    {rawEvents.filter(i => isItemAllDay(i)).map(item => {
                                                        if (item.kind === 'todo') {
                                                            const td = item.data;
                                                            return (
                                                                <div
                                                                    key={`td-${td.id}`}
                                                                    draggable
                                                                    onDragStart={(e) => onDragStartTodo(e, td)}
                                                                    onDragEnd={() => { setDraggedItem(null); setPreviewSlot(null); }}
                                                                    onClick={(e) => { e.stopPropagation(); setSelectedTodoTask(td); }}
                                                                    className={`text-[10px] font-semibold px-2 py-1 rounded border border-l-[3px] border-l-amber-500 bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200 truncate cursor-pointer flex items-center gap-1 ${td.completed ? 'line-through opacity-50' : ''}`}
                                                                >
                                                                    <CheckSquare size={10} className="shrink-0" />
                                                                    <span className="truncate">{td.text}</span>
                                                                </div>
                                                            );
                                                        }
                                                        const isOwner = isEventOwner(item.data);
                                                        const styleSet = COLOR_STYLES[item.data.color] || COLOR_STYLES.blue;
                                                        const isPending = isPendingInviteForMe(item.data);
                                                        return (
                                                            <div key={item.data.id} draggable={isOwner} onDragStart={(e) => onDragStart(e, item.data)} onDragEnd={() => { setDraggedItem(null); setPreviewSlot(null); }} onClick={(e) => handleEventClick(e, item.data)} className={`text-[10px] font-semibold px-2 py-1 rounded border border-l-[3px] truncate cursor-pointer hover:opacity-80 transition-all ${styleSet.pill} ${isPending ? 'border-dashed opacity-75' : ''}`}>
                                                                {isPending && '🔔 '}{item.data.title}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                                <div
                                                    className={`relative h-[1440px] transition-colors bg-white dark:bg-[#111113] ${draggedItem && previewSlot?.dayIndex !== dayIndex ? 'hover:bg-zinc-50 dark:hover:bg-[#141416]' : ''}`}
                                                    onDragOver={(e) => onDragOverGrid(e, dayIndex)}
                                                    onDrop={(e) => onDropGrid(e, day)}
                                                    onDoubleClick={(e) => {
                                                        const rect = e.currentTarget.getBoundingClientRect();
                                                        const h = Math.min(23, Math.max(0, Math.floor((e.clientY - rect.top) / 60)));
                                                        openCreateModal(day, h);
                                                    }}
                                                >
                                                    {Array.from({ length: 24 }).map((_, i) => <div key={i} className="absolute w-full border-t border-zinc-100 dark:border-zinc-800/60 h-[60px]" style={{ top: `${i * 60}px` }}></div>)}
                                                    {isToday && (<div className="absolute w-full border-t border-red-500 z-10 pointer-events-none flex items-center" style={{ top: `${getHours(new Date()) * 60 + getMinutes(new Date())}px` }}><div className="w-2 h-2 bg-red-500 rounded-full -ml-[4px]"></div></div>)}
                                                    {previewSlot && previewSlot.dayIndex === dayIndex && (
                                                        <div
                                                            className="absolute z-20 rounded-lg bg-zinc-900/10 dark:bg-white/15 border-2 border-dashed border-zinc-900 dark:border-white pointer-events-none flex items-center justify-center px-2 text-xs font-mono font-bold text-zinc-900 dark:text-white truncate"
                                                            style={{ top: `${previewSlot.top}px`, height: `${Math.min(previewSlot.height, Math.max(15, 1440 - previewSlot.top))}px`, left: '2px', right: '2px' }}
                                                        >
                                                            <span className="truncate">{previewSlot.timeLabel}{previewSlot.title ? ` · ${previewSlot.title}` : ''}</span>
                                                        </div>
                                                    )}
                                                    {layoutItems.map((item) => {
                                                        const seg = item.segment;
                                                        const contShapeCls = `${seg?.continuesFromPrevDay ? 'rounded-t-none border-t-dashed' : ''} ${seg?.continuesToNextDay ? 'rounded-b-none border-b-dashed' : ''}`;
                                                        if (item.kind === 'todo') {
                                                            const td = item.data;
                                                            const listMeta = accessibleTodoListMap.get(String(td.listId || td.list_id || 'default'));
                                                            const todoTimeLabel = seg?.continuesFromPrevDay
                                                                ? `↳ 00:00 - ${seg.continuesToNextDay ? '24:00' : formatTimeHM(seg.endDt)}`
                                                                : `${formatTimeHM(seg.startDt)} - ${formatTimeHM(seg.endDt)}${seg?.continuesToNextDay ? ' (+1j)' : ''}`;

                                                            return (
                                                                <div
                                                                    key={`todo_${td.id}_${dayIndex}`}
                                                                    style={item.style}
                                                                    draggable={!resizeRef.current}
                                                                    onDragStart={(e) => onDragStartTodo(e, td)}
                                                                    onDragEnd={() => { setDraggedItem(null); setPreviewSlot(null); }}
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        if (ignoreNextClick.current) { ignoreNextClick.current = false; return; }
                                                                        setSelectedTodoTask(td);
                                                                    }}
                                                                    className={`absolute rounded ${contShapeCls} p-2 text-xs cursor-pointer hover:brightness-105 hover:z-30 transition-all z-10 overflow-hidden flex flex-col group/item select-none border border-amber-500/35 border-l-[3px] border-l-amber-500 bg-amber-50 dark:bg-amber-950/50 text-amber-950 dark:text-amber-100 ${td.completed ? 'opacity-50' : ''}`}
                                                                >
                                                                    <div className="flex items-start gap-1.5 min-w-0">
                                                                        <button
                                                                            type="button"
                                                                            onClick={(e) => toggleTodoCompleted(td, e)}
                                                                            className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400 hover:scale-110 transition-transform"
                                                                            title="Cocher la tâche"
                                                                        >
                                                                            {td.completed ? <CheckSquare size={12} /> : <Square size={12} />}
                                                                        </button>
                                                                        <span className={`font-semibold truncate leading-tight text-[11px] ${td.completed ? 'line-through' : ''}`}>
                                                                            {td.text}
                                                                        </span>
                                                                    </div>
                                                                    <div className="flex items-center justify-between gap-1 mt-auto pt-1 opacity-80 mb-1">
                                                                        <span className="text-[10px] font-mono">{todoTimeLabel}</span>
                                                                        {listMeta?.isShared && <Users size={10} className="shrink-0" />}
                                                                    </div>
                                                                    {!seg?.continuesToNextDay && (
                                                                        <div
                                                                            className="absolute bottom-0 left-0 w-full h-3 cursor-s-resize hover:bg-black/5 dark:hover:bg-white/10 transition-colors z-50 flex items-center justify-center opacity-0 group-hover/item:opacity-100"
                                                                            onMouseDown={(e) => startResize(e, td, 'todo')}
                                                                        >
                                                                            <div className="w-8 h-1 bg-amber-500/40 rounded-full"></div>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            );
                                                        }

                                                        const dataItem = item.data;
                                                        const isOwner = isEventOwner(dataItem);
                                                        const isPending = isPendingInviteForMe(dataItem);
                                                        const styleSet = COLOR_STYLES[dataItem.color] || COLOR_STYLES.blue;
                                                        const evTimeLabel = seg?.continuesFromPrevDay
                                                            ? `↳ 00:00 - ${seg.continuesToNextDay ? '24:00' : formatTimeHM(seg.endDt)}`
                                                            : `${formatTimeHM(seg.startDt)} - ${formatTimeHM(seg.endDt)}${seg?.continuesToNextDay ? ' (+1j)' : ''}`;

                                                        return (
                                                            <div
                                                                key={`${item.data.id}_${dayIndex}`}
                                                                style={{ ...item.style, opacity: isPending ? 0.72 : 1 }}
                                                                draggable={isOwner && !resizeRef.current}
                                                                onDragStart={(e) => onDragStart(e, dataItem)}
                                                                onDragEnd={() => { setDraggedItem(null); setPreviewSlot(null); }}
                                                                onClick={(e) => handleEventClick(e, dataItem)}
                                                                className={`absolute rounded ${contShapeCls} p-2 text-xs cursor-pointer hover:brightness-110 hover:z-30 transition-all z-10 overflow-hidden flex flex-col group/item select-none border border-zinc-200/60 dark:border-zinc-800 border-l-[3px] ${styleSet.grid} ${isPending ? 'border-dashed' : ''}`}
                                                            >
                                                                <span className="font-semibold truncate leading-tight text-[11px] flex items-center gap-1">
                                                                    {isPending && <Bell size={10} className="text-amber-500 shrink-0" />}
                                                                    {dataItem.title}
                                                                </span>
                                                                <div className="flex items-center gap-1 mt-auto pt-1 opacity-75 mb-1">
                                                                    <span className="text-[10px] font-mono">{evTimeLabel}</span>
                                                                    {!!dataItem.recurrence_group_id && <Repeat size={10} />}
                                                                </div>
                                                                {isOwner && !isPending && !seg?.continuesToNextDay && (
                                                                    <div className="absolute bottom-0 left-0 w-full h-3 cursor-s-resize hover:bg-black/5 dark:hover:bg-white/10 transition-colors z-50 flex items-center justify-center opacity-0 group-hover/item:opacity-100" onMouseDown={(e) => startResize(e, dataItem)}>
                                                                        <div className="w-8 h-1 bg-black/20 dark:bg-white/30 rounded-full"></div>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* VUE MOIS */}
                    {viewMode === 'month' && (
                        <div className="flex-1 flex flex-col overflow-hidden bg-white dark:bg-[#111113]">
                            <div className="grid grid-cols-7 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b]">
                                {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map(label => (
                                    <div key={label} className="py-2.5 text-center text-[10px] font-mono font-bold uppercase tracking-widest text-zinc-500 border-r last:border-r-0 border-zinc-200 dark:border-zinc-800">
                                        {label}
                                    </div>
                                ))}
                            </div>
                            <div className="flex-1 grid grid-cols-7 auto-rows-fr overflow-y-auto custom-scrollbar">
                                {monthDays.map((day, idx) => {
                                    const inMonth = isSameMonth(day, currentMonthStart);
                                    const isToday = isSameDay(day, new Date());
                                    const dayCalEvts = visibleEvents
                                        .map(e => {
                                            const segment = getEventDaySegment(e.start_time, e.end_time, day, Boolean(e.is_all_day));
                                            if (!segment) return null;
                                            return { kind: 'event', id: `ev-${e.id}-${idx}`, start_time: e.start_time, is_all_day: e.is_all_day, title: e.title, color: e.color, segment, data: e };
                                        })
                                        .filter(Boolean);
                                    const dayTodoEvts = accessibleTodos
                                        .filter(t => t.scheduled_date)
                                        .map(t => {
                                            const b = getTodoTimeBounds(t);
                                            if (!b) return null;
                                            const segment = getEventDaySegment(b.startStr, b.endStr, day, b.isAllDay);
                                            if (!segment) return null;
                                            return { kind: 'todo', id: `td-${t.id}-${idx}`, start_time: b.startStr, is_all_day: b.isAllDay, title: t.text, completed: t.completed, segment, data: t };
                                        })
                                        .filter(Boolean);
                                    const dayEvts = [...dayCalEvts, ...dayTodoEvts]
                                        .sort((a, b) => (a.segment?.startMin || 0) - (b.segment?.startMin || 0));

                                    return (
                                        <div
                                            key={idx}
                                            onClick={() => openCreateModal(day)}
                                            onDragOver={(e) => e.preventDefault()}
                                            onDrop={(e) => onDropMonthDay(e, day)}
                                            className={`min-h-[110px] p-2 border-b border-r border-zinc-200 dark:border-zinc-800 flex flex-col gap-1 cursor-pointer transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/40 ${!inMonth ? 'opacity-40 bg-zinc-50/50 dark:bg-[#09090b]/50' : ''}`}
                                        >
                                            <div className="flex items-center justify-between mb-1">
                                                <span className={`text-xs font-mono font-bold ${isToday ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] w-6 h-6 rounded-md flex items-center justify-center' : 'text-zinc-700 dark:text-zinc-300'}`}>
                                                    {format(day, 'd')}
                                                </span>
                                                {dayEvts.length > 0 && (
                                                    <span className="text-[9px] font-mono text-zinc-500">{dayEvts.length}</span>
                                                )}
                                            </div>
                                            <div className="space-y-1 overflow-y-auto max-h-[82px] custom-scrollbar">
                                                {dayEvts.slice(0, 4).map(item => {
                                                    const seg = item.segment;
                                                    const pillTime = item.is_all_day
                                                        ? ''
                                                        : seg?.continuesFromPrevDay
                                                            ? `↳${seg.continuesToNextDay ? '24h' : formatTimeHM(seg.endDt)}`
                                                            : `${formatTimeHM(seg.startDt)}${seg?.continuesToNextDay ? '→+1j' : ''}`;
                                                    if (item.kind === 'todo') {
                                                        return (
                                                            <div
                                                                key={item.id}
                                                                draggable
                                                                onDragStart={(e) => onDragStartTodo(e, item.data)}
                                                                onDragEnd={() => { setDraggedItem(null); setPreviewSlot(null); }}
                                                                onClick={(e) => { e.stopPropagation(); setSelectedTodoTask(item.data); }}
                                                                className={`px-1.5 py-0.5 rounded border border-l-[3px] border-l-amber-500 bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200 text-[10px] font-medium truncate flex items-center gap-1 ${item.completed ? 'line-through opacity-50' : ''}`}
                                                            >
                                                                {pillTime && (
                                                                    <span className="font-mono text-[9px] opacity-70 shrink-0">{pillTime}</span>
                                                                )}
                                                                <span className="truncate">{item.title}</span>
                                                            </div>
                                                        );
                                                    }
                                                    const ev = item.data;
                                                    const styleSet = COLOR_STYLES[ev.color] || COLOR_STYLES.blue;
                                                    const isPending = isPendingInviteForMe(ev);
                                                    return (
                                                        <div
                                                            key={item.id}
                                                            draggable={isEventOwner(ev)}
                                                            onDragStart={(e) => onDragStart(e, ev)}
                                                            onDragEnd={() => { setDraggedItem(null); setPreviewSlot(null); }}
                                                            onClick={(e) => handleEventClick(e, ev)}
                                                            className={`px-1.5 py-0.5 rounded border border-l-[3px] text-[10px] font-medium truncate flex items-center gap-1 ${styleSet.pill} ${isPending ? 'border-dashed' : ''}`}
                                                        >
                                                            {pillTime && (
                                                                <span className="font-mono text-[9px] opacity-70 shrink-0">{pillTime}</span>
                                                            )}
                                                            <span className="truncate">{ev.title}</span>
                                                        </div>
                                                    );
                                                })}
                                                {dayEvts.length > 4 && (
                                                    <span className="text-[9px] font-mono text-zinc-500 pl-1">+{dayEvts.length - 4} autre(s)</span>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* VUE AGENDA / À VENIR */}
                    {viewMode === 'agenda' && (
                        <div className="flex-1 overflow-y-auto p-5 md:p-6 space-y-6 custom-scrollbar bg-white dark:bg-[#111113]">
                            {pendingInvites.length > 0 && (
                                <div className="space-y-2.5">
                                    <h3 className="text-[11px] font-mono font-bold uppercase tracking-widest text-amber-500 flex items-center gap-2">
                                        <Bell size={13} /> Invitations en attente ({pendingInvites.length})
                                    </h3>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        {pendingInvites.map(inv => (
                                            <div key={inv.id} className="p-4 rounded-xl bg-amber-500/5 border border-amber-500/30 flex items-center justify-between gap-3">
                                                <div className="min-w-0">
                                                    <p className="font-bold text-sm text-zinc-900 dark:text-white truncate">{inv.title}</p>
                                                    <p className="text-xs font-mono text-zinc-500 mt-0.5">
                                                        {safeFormatDate(inv.start_time, 'EEEE d MMM • HH:mm')} • de {inv.organizer_email || 'collaborateur'}
                                                    </p>
                                                </div>
                                                <div className="flex items-center gap-1.5 shrink-0">
                                                    <button onClick={() => handleInvitation(inv, 'accepted', !!inv.recurrence_group_id)} className="px-3 py-1.5 rounded-lg bg-emerald-500 text-black font-mono font-bold text-xs">Accepter</button>
                                                    <button onClick={() => handleInvitation(inv, 'declined', !!inv.recurrence_group_id)} className="px-3 py-1.5 rounded-lg bg-rose-500/15 text-rose-500 border border-rose-500/30 font-mono font-bold text-xs">Refuser</button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="space-y-2.5">
                                <h3 className="text-[11px] font-mono font-bold uppercase tracking-widest text-zinc-500">
                                    Événements à venir ({upcomingAgenda.length})
                                </h3>
                                {upcomingAgenda.length === 0 ? (
                                    <div className="text-center py-14 rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800">
                                        <p className="text-xs font-mono text-zinc-500 uppercase">Aucun événement à venir</p>
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {upcomingAgenda.map(ev => {
                                            const styleSet = COLOR_STYLES[ev.color] || COLOR_STYLES.blue;
                                            const isPending = isPendingInviteForMe(ev);
                                            return (
                                                <div
                                                    key={ev.id}
                                                    onClick={(e) => handleEventClick(e, ev)}
                                                    className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 flex items-center justify-between gap-4 cursor-pointer transition-colors"
                                                >
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${styleSet.dot}`} />
                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-2">
                                                                <span className="font-semibold text-sm text-zinc-900 dark:text-white truncate">{ev.title}</span>
                                                                {ev.recurrence_group_id && <Repeat size={12} className="text-zinc-500 shrink-0" />}
                                                                {isPending && <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 border border-amber-500/30">En attente</span>}
                                                            </div>
                                                            <p className="text-[11px] font-mono text-zinc-500 mt-0.5">
                                                                {safeFormatDate(ev.start_time, 'EEEE d MMMM yyyy')} • {formatEventTimeSummary(ev.start_time, ev.end_time, ev.is_all_day)}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    {ev.invited_email && (
                                                        <span className="text-[10px] font-mono text-zinc-500 flex items-center gap-1 shrink-0">
                                                            <Users size={12} /> {ev.invited_email.split(',').filter(Boolean).length}
                                                        </span>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                        </div>

                        {/* PANNEAU LATÉRAL "À PLANIFIER" (GLISSER-DÉPOSER SUR CRÉNEAU) */}
                        {isTodoPanelOpen && (
                            <aside className="absolute md:static inset-y-0 right-0 z-40 w-80 max-w-full border-l border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex flex-col shrink-0 shadow-2xl md:shadow-none">
                                <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 space-y-3 bg-white dark:bg-[#111113]">
                                    <div className="flex items-center justify-between gap-2">
                                        <div>
                                            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white flex items-center gap-1.5">
                                                <CheckSquare size={14} className="text-amber-500" /> À planifier
                                            </h3>
                                            <p className="text-[10px] font-mono text-zinc-500 mt-0.5">
                                                Glissez une tâche sur un créneau horaire
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setIsTodoPanelOpen(false)}
                                            className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                            title="Fermer le panneau"
                                        >
                                            <X size={14} />
                                        </button>
                                    </div>

                                    <div className="grid grid-cols-2 gap-1 bg-zinc-100 dark:bg-[#09090b] p-1 rounded-lg border border-zinc-200 dark:border-zinc-800 font-mono text-[10px]">
                                        <button
                                            type="button"
                                            onClick={() => setTodoTab('unscheduled')}
                                            className={`py-1 rounded font-bold transition-colors ${todoTab === 'unscheduled' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                        >
                                            À horairer ({accessibleTodos.filter(t => !t.completed && !isTodoTimed(t)).length})
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setTodoTab('scheduled')}
                                            className={`py-1 rounded font-bold transition-colors ${todoTab === 'scheduled' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                        >
                                            Sur créneau ({accessibleTodos.filter(t => !t.completed && isTodoTimed(t)).length})
                                        </button>
                                    </div>

                                    <div className="space-y-2">
                                        <div className="relative">
                                            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                                            <input
                                                type="text"
                                                value={todoSearch}
                                                onChange={(e) => setTodoSearch(e.target.value)}
                                                placeholder="Filtrer les tâches..."
                                                className="w-full pl-7 pr-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                                            />
                                        </div>

                                        <div className="flex items-center gap-1.5">
                                            <select
                                                value={effectiveTodoListFilter}
                                                onChange={(e) => setTodoListFilter(e.target.value)}
                                                className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-700 dark:text-zinc-200 outline-none"
                                            >
                                                <option value="__all__">Toutes les listes</option>
                                                {accessibleTodoLists.map(l => (
                                                    <option key={l.id} value={l.id}>{l.name}{l.isShared ? ' (Partagée)' : ''}</option>
                                                ))}
                                            </select>

                                            <select
                                                value={defaultTaskDuration}
                                                onChange={(e) => setDefaultTaskDuration(Number(e.target.value) || 60)}
                                                className="px-2 py-1 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono font-bold text-zinc-700 dark:text-zinc-200 outline-none"
                                                title="Durée par défaut lors du dépôt"
                                            >
                                                <option value={30}>30m</option>
                                                <option value={45}>45m</option>
                                                <option value={60}>1h</option>
                                                <option value={90}>1h30</option>
                                                <option value={120}>2h</option>
                                            </select>
                                        </div>
                                    </div>
                                </div>

                                <form onSubmit={handleQuickAddTodo} className="px-3 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex gap-1.5">
                                    <input
                                        type="text"
                                        value={quickTodoText}
                                        onChange={(e) => setQuickTodoText(e.target.value)}
                                        placeholder="+ Tâche rapide..."
                                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                                    />
                                    <button
                                        type="submit"
                                        disabled={!quickTodoText.trim()}
                                        className="px-2.5 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-bold disabled:opacity-40"
                                        title="Ajouter à la liste"
                                    >
                                        <Plus size={14} />
                                    </button>
                                </form>

                                <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-2">
                                    {panelTodos.length === 0 ? (
                                        <div className="py-10 text-center text-xs font-mono text-zinc-500">
                                            {todoTab === 'unscheduled'
                                                ? 'Aucune tâche à planifier.'
                                                : 'Aucune tâche sur créneau horaire.'}
                                        </div>
                                    ) : (
                                        panelTodos.map(t => {
                                            const lid = String(t.listId || t.list_id || 'default');
                                            const listMeta = accessibleTodoListMap.get(lid);
                                            const bounds = getTodoTimeBounds(t);
                                            const pCls = t.priority === 'high'
                                                ? 'text-rose-500 border-rose-500/30 bg-rose-500/10'
                                                : t.priority === 'low'
                                                    ? 'text-sky-500 border-sky-500/30 bg-sky-500/10'
                                                    : 'text-amber-500 border-amber-500/30 bg-amber-500/10';

                                            return (
                                                <div
                                                    key={t.id}
                                                    draggable
                                                    onDragStart={(e) => onDragStartTodo(e, t)}
                                                    onDragEnd={() => { setDraggedItem(null); setPreviewSlot(null); }}
                                                    onClick={() => todoTab === 'scheduled' && setSelectedTodoTask(t)}
                                                    className="p-2.5 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 cursor-grab active:cursor-grabbing transition-all group space-y-1.5"
                                                >
                                                    <div className="flex items-start gap-2">
                                                        <GripVertical size={13} className="text-zinc-400 shrink-0 mt-0.5" />
                                                        <button
                                                            type="button"
                                                            onClick={(e) => toggleTodoCompleted(t, e)}
                                                            className="mt-0.5 text-zinc-400 hover:text-emerald-500 shrink-0"
                                                            title="Marquer comme terminée"
                                                        >
                                                            <Square size={13} />
                                                        </button>
                                                        <p className="text-xs font-semibold text-zinc-900 dark:text-white leading-snug flex-1 min-w-0 line-clamp-2">
                                                            {t.text}
                                                        </p>
                                                    </div>

                                                    <div className="flex flex-wrap items-center justify-between gap-1 pl-5 font-mono text-[9px]">
                                                        <div className="flex flex-wrap items-center gap-1">
                                                            <span className={`px-1.5 py-0.2 rounded border font-bold uppercase ${pCls}`}>
                                                                {t.priority === 'high' ? 'Haute' : t.priority === 'low' ? 'Basse' : 'Moy.'}
                                                            </span>
                                                            {listMeta && (
                                                                <span className="px-1.5 py-0.2 rounded border border-zinc-200 dark:border-zinc-800 text-zinc-500 flex items-center gap-0.5 max-w-[110px] truncate">
                                                                    {listMeta.isShared && <Users size={8} className="shrink-0" />}
                                                                    <span className="truncate">{listMeta.name}</span>
                                                                </span>
                                                            )}
                                                            {t.deadline && (
                                                                <span className="px-1.5 py-0.2 rounded bg-zinc-100 dark:bg-zinc-900 text-zinc-500">
                                                                    Éch. {String(t.deadline).slice(0, 10).slice(5).split('-').reverse().join('/')}
                                                                </span>
                                                            )}
                                                        </div>

                                                        {todoTab === 'scheduled' && bounds && !bounds.isAllDay ? (
                                                            <div className="flex items-center gap-1">
                                                                <span className="text-amber-500 font-bold">
                                                                    {safeFormatDate(bounds.startStr, 'd/MM HH:mm')}
                                                                </span>
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => { e.stopPropagation(); unscheduleTodo(t); }}
                                                                    className="text-zinc-400 hover:text-rose-500 p-0.5"
                                                                    title="Retirer du créneau"
                                                                >
                                                                    <X size={10} />
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    const now = new Date();
                                                                    const nextH = Math.min(23, now.getHours() + 1);
                                                                    const start = setMinutes(setHours(now, nextH), 0);
                                                                    scheduleTodoAt(t, start, defaultTaskDuration, false);
                                                                }}
                                                                className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white font-bold"
                                                                title="Planifier à la prochaine heure aujourd'hui"
                                                            >
                                                                + Auj.
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </aside>
                        )}
                    </div>
                </div>
            </div>

            {/* MODAL CRÉATION / ÉDITION */}
            {isCreating && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
                    <div className="bg-white dark:bg-[#111113] p-6 rounded-2xl shadow-2xl w-full max-w-sm border border-zinc-200 dark:border-zinc-800 animate-in zoom-in-95">
                        {confirmMode === 'ask_update' ? (
                            <div className="text-center space-y-4">
                                <div className="w-12 h-12 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white rounded-full flex items-center justify-center mx-auto mb-2"><Repeat size={22} /></div>
                                <h3 className="font-bold text-lg dark:text-white">Modifier la récurrence ?</h3>
                                <div className="grid gap-2.5">
                                    <button onClick={() => applyUpdate(eventForm.id, pendingUpdate.newStart, pendingUpdate.newEnd, pendingUpdate, 'single')} className="w-full py-2.5 border border-zinc-200 dark:border-zinc-800 rounded-xl font-semibold text-sm hover:bg-zinc-50 dark:hover:bg-zinc-900 dark:text-white">Juste celui-là</button>
                                    <button onClick={() => applyUpdate(eventForm.id, pendingUpdate.newStart, pendingUpdate.newEnd, pendingUpdate, 'series')} className="w-full py-2.5 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-xl font-semibold text-sm">Toute la série</button>
                                    <button onClick={() => { setIsCreating(false); setConfirmMode(null); }} className="text-xs text-zinc-500 hover:underline mt-2">Annuler</button>
                                </div>
                            </div>
                        ) : (() => {
                            const isRecurringForm = !eventForm.id ? eventForm.recurrence : Boolean(eventForm.recurrenceGroupId);
                            return (
                            <>
                                <h3 className="text-lg font-bold mb-5 text-zinc-900 dark:text-white flex items-center gap-2"><Calendar size={18} />{eventForm.id ? 'Modifier' : 'Planifier'}</h3>
                                <div className="space-y-4">
                                    <div>
                                        <label className="text-[11px] font-mono text-zinc-500 uppercase tracking-wide">Titre</label>
                                        <input autoFocus type="text" value={eventForm.title} onChange={e => setEventForm({ ...eventForm, title: e.target.value })} className="w-full mt-1.5 p-2.5 bg-zinc-50 dark:bg-[#09090b] rounded-xl border border-zinc-200 dark:border-zinc-800 outline-none focus:border-zinc-500 dark:text-white text-sm" placeholder="Titre..." />
                                    </div>
                                    <div>
                                        <label className="text-[11px] font-mono text-zinc-500 uppercase tracking-wide">Inviter (Emails, séparés par virgule)</label>
                                        <div className="relative">
                                            <UserPlus className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={15} />
                                            <input
                                                type="text"
                                                disabled={isRecurringForm}
                                                value={isRecurringForm ? '' : eventForm.invitedEmail}
                                                onChange={e => setEventForm({ ...eventForm, invitedEmail: e.target.value })}
                                                className={`w-full mt-1.5 pl-9 pr-3 py-2.5 bg-zinc-50 dark:bg-[#09090b] rounded-xl border border-zinc-200 dark:border-zinc-800 outline-none focus:border-zinc-500 dark:text-white text-sm ${isRecurringForm ? 'opacity-50 cursor-not-allowed' : ''}`}
                                                placeholder={isRecurringForm ? 'Événement unique uniquement' : 'email@exemple.com'}
                                            />
                                        </div>
                                        {isRecurringForm && (
                                            <p className="text-[10px] font-mono text-amber-500 mt-1">Invitation impossible sur un événement récurrent.</p>
                                        )}
                                    </div>
                                    <div>
                                        <label className="text-[11px] font-mono text-zinc-500 uppercase tracking-wide">Date</label>
                                        <input type="date" value={eventForm.date} onChange={e => setEventForm({ ...eventForm, date: e.target.value })} className="w-full mt-1.5 p-2.5 bg-zinc-50 dark:bg-[#09090b] rounded-xl border border-zinc-200 dark:border-zinc-800 text-sm dark:text-white outline-none" />
                                    </div>
                                    <div className="flex items-center gap-2 py-1">
                                        <input type="checkbox" id="allDay" checked={eventForm.isAllDay} onChange={e => setEventForm({ ...eventForm, isAllDay: e.target.checked })} className="w-4 h-4 accent-white rounded" />
                                        <label htmlFor="allDay" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Toute la journée</label>
                                    </div>
                                    {!eventForm.isAllDay && (() => {
                                        const previewRange = resolveOvernightEventRange(
                                            eventForm.date,
                                            eventForm.startTime || '09:00',
                                            eventForm.endTime || '10:00',
                                            false
                                        );
                                        const activeDur = previewRange && !previewRange.error ? previewRange.durationMinutes : eventForm.duration;
                                        return (
                                        <div className="space-y-2">
                                            <div className="grid grid-cols-2 gap-3">
                                                <div>
                                                    <label className="text-[11px] font-mono text-zinc-500 uppercase tracking-wide">Début</label>
                                                    <input
                                                        type="time"
                                                        value={eventForm.startTime || '09:00'}
                                                        onChange={e => {
                                                            const nextStart = e.target.value;
                                                            const [sh, sm] = String(nextStart || '09:00').split(':').map(n => parseInt(n, 10));
                                                            setEventForm(prev => ({
                                                                ...prev,
                                                                startTime: nextStart,
                                                                startHour: Number.isFinite(sh) ? sh : prev.startHour,
                                                                startMin: Number.isFinite(sm) ? sm : prev.startMin,
                                                            }));
                                                        }}
                                                        className="w-full mt-1.5 p-2.5 bg-zinc-50 dark:bg-[#09090b] rounded-xl border border-zinc-200 dark:border-zinc-800 text-sm dark:text-white outline-none font-mono"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="text-[11px] font-mono text-zinc-500 uppercase tracking-wide">Fin</label>
                                                    <input
                                                        type="time"
                                                        value={eventForm.endTime || '10:00'}
                                                        onChange={e => setEventForm(prev => ({ ...prev, endTime: e.target.value }))}
                                                        className="w-full mt-1.5 p-2.5 bg-zinc-50 dark:bg-[#09090b] rounded-xl border border-zinc-200 dark:border-zinc-800 text-sm dark:text-white outline-none font-mono"
                                                    />
                                                </div>
                                            </div>
                                            {previewRange && !previewRange.error && (
                                                <p className={`text-[11px] font-mono ${previewRange.continuesPastMidnight ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-zinc-500'}`}>
                                                    {previewRange.continuesPastMidnight
                                                        ? `Passe minuit → lendemain (${formatShortFrDay(previewRange.endDt)} à ${eventForm.endTime}) · ${formatDurationLabelFr(previewRange.durationMinutes)}`
                                                        : previewRange.endsAtMidnight
                                                            ? `Jusqu'à minuit · ${formatDurationLabelFr(previewRange.durationMinutes)}`
                                                            : `Durée : ${formatDurationLabelFr(previewRange.durationMinutes)}`}
                                                </p>
                                            )}
                                            <div className="flex flex-wrap gap-1.5">
                                                {[
                                                    { l: '30m', v: 30 },
                                                    { l: '1h', v: 60 },
                                                    { l: '1h30', v: 90 },
                                                    { l: '2h', v: 120 },
                                                    { l: '3h', v: 180 },
                                                    { l: '4h', v: 240 },
                                                ].map(d => (
                                                    <button
                                                        key={d.v}
                                                        type="button"
                                                        onClick={() => setEventForm(prev => ({
                                                            ...prev,
                                                            duration: d.v,
                                                            endTime: addMinutesToTimeHM(prev.startTime || '09:00', d.v),
                                                        }))}
                                                        className={`px-2 py-1 rounded-lg border text-[11px] font-mono ${!previewRange?.error && activeDur === d.v ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-transparent font-bold' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                                                    >
                                                        {d.l}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                        );
                                    })()}
                                    {!eventForm.id && (
                                        <div className="p-3 bg-zinc-50 dark:bg-[#09090b] rounded-xl border border-zinc-200 dark:border-zinc-800">
                                            <label className="flex items-center gap-2 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={eventForm.recurrence}
                                                    onChange={e => setEventForm({
                                                        ...eventForm,
                                                        recurrence: e.target.checked,
                                                        invitedEmail: e.target.checked ? '' : eventForm.invitedEmail,
                                                    })}
                                                    className="w-4 h-4 accent-white rounded"
                                                />
                                                <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Répéter l'événement</span>
                                            </label>
                                            {eventForm.recurrence && (
                                                <div className="flex items-center gap-2 mt-3 flex-wrap">
                                                    <select value={eventForm.recurrenceType} onChange={e => setEventForm({ ...eventForm, recurrenceType: e.target.value })} className="p-1.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded text-sm dark:text-white outline-none">
                                                        <option value="daily">Quotidien</option>
                                                        <option value="weekly">Hebdomadaire</option>
                                                        <option value="monthly">Mensuel</option>
                                                    </select>
                                                    <span className="text-xs text-zinc-500 ml-2">Pendant</span>
                                                    <input type="number" min="1" max="52" value={eventForm.recurrenceWeeks} onChange={e => setEventForm({ ...eventForm, recurrenceWeeks: e.target.value })} className="w-16 p-1 text-center bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded text-sm dark:text-white outline-none" />
                                                    <span className="text-xs text-zinc-500">fois</span>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                    <div className="flex gap-2 flex-wrap pt-1">
                                        {['blue', 'green', 'gray', 'red', 'purple', 'orange'].map(c => (
                                            <button key={c} type="button" onClick={() => setEventForm({ ...eventForm, color: c })} className={`w-7 h-7 rounded-full transition-transform ${eventForm.color === c ? 'scale-110 ring-2 ring-offset-2 ring-zinc-900 dark:ring-white dark:ring-offset-[#111113]' : 'opacity-60 hover:opacity-100'} ${COLOR_STYLES[c].dot}`}></button>
                                        ))}
                                    </div>
                                    <div className="flex gap-3 pt-3">
                                        <button type="button" onClick={() => setIsCreating(false)} className="flex-1 py-2.5 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-xl font-semibold text-sm">Annuler</button>
                                        <button type="button" disabled={isSaving} onClick={handleSave} className="flex-1 py-2.5 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-xl font-semibold text-sm disabled:opacity-50">{isSaving ? '...' : eventForm.id ? 'Sauver' : 'Créer'}</button>
                                    </div>
                                </div>
                            </>
                            );
                        })()}
                    </div>
                </div>
            )}

            {/* MODAL DÉTAIL / INVITATION */}
            {activeSelectedEvent && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
                    <div className="bg-white dark:bg-[#111113] p-6 rounded-2xl shadow-2xl w-full max-w-sm border border-zinc-200 dark:border-zinc-800 animate-in zoom-in-95">
                        {confirmMode === 'ask_delete' || confirmMode === 'ask_cancel_series' ? (
                            <div className="text-center space-y-4">
                                <div className="w-12 h-12 bg-red-500/10 border border-red-500/20 text-red-500 rounded-full flex items-center justify-center mx-auto mb-2"><Trash2 size={22} /></div>
                                <h3 className="font-bold text-lg dark:text-white">{confirmMode === 'ask_delete' ? 'Supprimer la récurrence ?' : 'Quitter la récurrence ?'}</h3>
                                <div className="grid gap-2.5">
                                    <button onClick={() => confirmMode === 'ask_delete' ? performDelete(activeSelectedEvent, false) : handleInvitation(activeSelectedEvent, 'declined', false)} className="w-full py-2.5 border border-zinc-200 dark:border-zinc-800 rounded-xl font-semibold text-sm hover:bg-zinc-50 dark:hover:bg-zinc-900 dark:text-white">Juste celui-là</button>
                                    <button onClick={() => confirmMode === 'ask_delete' ? performDelete(activeSelectedEvent, true) : handleInvitation(activeSelectedEvent, 'declined', true)} className="w-full py-2.5 bg-red-600 text-white rounded-xl font-semibold text-sm hover:bg-red-700">Toute la série</button>
                                    <button onClick={() => setConfirmMode(null)} className="text-xs text-zinc-500 hover:underline mt-2">Annuler</button>
                                </div>
                            </div>
                        ) : (
                            <>
                                <div className="flex justify-between items-start mb-5">
                                    <h3 className="text-lg font-bold text-zinc-900 dark:text-white leading-tight pr-4">{activeSelectedEvent.title}</h3>
                                    <button onClick={() => { setSelectedEvent(null); setConfirmMode(null); }} className="p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-lg"><X size={18} className="text-zinc-400" /></button>
                                </div>

                                {isPendingInviteForMe(activeSelectedEvent) ? (
                                    <div className="space-y-5">
                                        <div className="p-4 bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-sm flex gap-3 text-zinc-700 dark:text-zinc-300">
                                            <Bell size={18} className="shrink-0 text-amber-500" />
                                            <span>Invitation reçue de <strong>{activeSelectedEvent.organizer_email || 'un collaborateur'}</strong>.</span>
                                        </div>
                                        <div className="grid gap-2.5">
                                            {activeSelectedEvent.recurrence_group_id ? (
                                                <>
                                                    <button onClick={() => handleInvitation(activeSelectedEvent, 'accepted', true)} className="w-full py-2.5 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-xl font-semibold flex items-center justify-center gap-2 transition-colors"><Check size={16} /> Accepter toute la série</button>
                                                    <button onClick={() => handleInvitation(activeSelectedEvent, 'accepted', false)} className="w-full py-2.5 border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-white rounded-xl font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors">Juste ce jour</button>
                                                    <button onClick={() => handleInvitation(activeSelectedEvent, 'declined', true)} className="w-full py-2.5 bg-red-500/10 text-red-500 rounded-xl font-semibold hover:bg-red-500/20 transition-colors">Refuser tout</button>
                                                </>
                                            ) : (
                                                <>
                                                    <button onClick={() => handleInvitation(activeSelectedEvent, 'accepted', false)} className="w-full py-2.5 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-xl font-semibold flex items-center justify-center gap-2 transition-colors"><Check size={16} /> Accepter l'invitation</button>
                                                    <button onClick={() => handleInvitation(activeSelectedEvent, 'declined', false)} className="w-full py-2.5 bg-red-500/10 text-red-500 rounded-xl font-semibold flex items-center justify-center gap-2 hover:bg-red-500/20 transition-colors"><Ban size={16} /> Refuser</button>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                ) : (
                                    <>
                                        <div className="mb-5 p-4 bg-zinc-50 dark:bg-[#09090b] rounded-xl border border-zinc-200 dark:border-zinc-800 flex gap-3.5 items-center">
                                            <div className="p-2.5 bg-white dark:bg-[#141416] border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-white"><Clock size={20} /></div>
                                            <div>
                                                <p className="text-[10px] font-mono text-zinc-500 uppercase tracking-wide">Horaire</p>
                                                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                                                    {activeSelectedEvent.is_all_day
                                                        ? `${safeFormatDate(activeSelectedEvent.start_time, 'EEEE d MMMM')} • Toute la journée`
                                                        : `${safeFormatDate(activeSelectedEvent.start_time, 'EEEE d MMMM')} • ${formatEventTimeSummary(activeSelectedEvent.start_time, activeSelectedEvent.end_time, false)}`}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="mb-5 space-y-4">
                                            <div className="flex items-center gap-2 text-xs text-zinc-500">
                                                <Users size={14} />
                                                <span>Organisé par : <strong>{activeSelectedEvent.organizer_email || 'Moi'}</strong></span>
                                            </div>

                                            {activeSelectedEvent.invited_email && (
                                                <div className="flex flex-col gap-2 border-t border-zinc-200 dark:border-zinc-800 pt-4">
                                                    <div className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest mb-1">Participants :</div>
                                                    <div className="space-y-2">
                                                        {activeSelectedEvent.invited_email.split(',').filter(s => s.trim()).map((email, idx) => {
                                                            const cleanEmail = email.trim().toLowerCase();
                                                            const part = (activeSelectedEvent.participants || []).find(p => p.user_email?.toLowerCase() === cleanEmail);
                                                            const status = part ? part.status : 'pending';
                                                            return (
                                                                <div key={idx} className="flex items-center justify-between group/user">
                                                                    <div className="flex items-center gap-2">
                                                                        <div className={`p-1 rounded-full ${status === 'accepted' ? 'bg-emerald-500/20 text-emerald-400' : status === 'declined' ? 'bg-red-500/20 text-red-400' : 'bg-zinc-800 text-zinc-400'}`}>
                                                                            {status === 'accepted' ? <Check size={10} /> : status === 'declined' ? <X size={10} /> : <Clock size={10} />}
                                                                        </div>
                                                                        <span className={`text-[11px] font-medium truncate max-w-[170px] ${status === 'declined' ? 'line-through text-zinc-500' : 'dark:text-zinc-300'}`}>{cleanEmail}</span>
                                                                    </div>
                                                                    {isEventOwner(activeSelectedEvent) && (
                                                                        <button onClick={() => handleUninviteSingle(activeSelectedEvent, cleanEmail)} className="opacity-70 sm:opacity-0 group-hover/user:opacity-100 p-1 text-zinc-400 hover:text-red-500 transition-all" title="Retirer l'invité">
                                                                            <UserX size={14} />
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex gap-3">
                                            {isEventOwner(activeSelectedEvent) && (
                                                <button onClick={() => openEditModal(activeSelectedEvent)} className="flex-1 py-2.5 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-xl font-semibold flex items-center justify-center gap-2 hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors text-sm"><Pencil size={15} /> Modifier</button>
                                            )}
                                            <button onClick={() => handleDeleteRequest(activeSelectedEvent)} className="flex-1 py-2.5 bg-red-500/10 text-red-500 border border-red-500/20 rounded-xl font-semibold flex items-center justify-center gap-2 hover:bg-red-500/20 transition-colors text-sm"><Trash2 size={15} /> {isEventOwner(activeSelectedEvent) ? 'Supprimer' : 'Quitter'}</button>
                                        </div>
                                    </>
                                )}
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* MODAL DÉTAIL D'UNE TÂCHE PLANIFIÉE SUR CRÉNEAU */}
            {activeSelectedTodo && (() => {
                const bounds = getTodoTimeBounds(activeSelectedTodo);
                const listMeta = accessibleTodoListMap.get(String(activeSelectedTodo.listId || activeSelectedTodo.list_id || 'default'));
                return (
                    <div
                        className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
                        onClick={() => setSelectedTodoTask(null)}
                    >
                        <div
                            onClick={(e) => e.stopPropagation()}
                            className="bg-white dark:bg-[#111113] p-6 rounded-2xl shadow-2xl w-full max-w-sm border border-zinc-200 dark:border-zinc-800 space-y-4"
                        >
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-500 flex items-center gap-1">
                                        <CheckSquare size={11} /> Tâche To-Do planifiée
                                    </span>
                                    <h3 className="text-base font-bold text-zinc-900 dark:text-white mt-1 leading-snug">
                                        {activeSelectedTodo.text}
                                    </h3>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setSelectedTodoTask(null)}
                                    className="p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-lg text-zinc-400"
                                >
                                    <X size={16} />
                                </button>
                            </div>

                            <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 space-y-2 text-xs font-mono">
                                <div className="flex items-center justify-between text-zinc-600 dark:text-zinc-300">
                                    <span>Créneau</span>
                                    <span className="font-bold">
                                        {bounds
                                            ? (bounds.isAllDay
                                                ? `${safeFormatDate(bounds.startStr, 'd MMM yyyy')} · Journée`
                                                : `${safeFormatDate(bounds.startStr, 'd MMM • HH:mm')} - ${safeFormatDate(bounds.endStr, 'HH:mm')}`)
                                            : 'Non défini'}
                                    </span>
                                </div>
                                {listMeta && (
                                    <div className="flex items-center justify-between text-zinc-500">
                                        <span>Liste</span>
                                        <span className="flex items-center gap-1">{listMeta.isShared && <Users size={11} />}{listMeta.name}</span>
                                    </div>
                                )}
                                {bounds && !bounds.isAllDay && (
                                    <div className="flex items-center justify-between text-zinc-500 pt-1 border-t border-zinc-200 dark:border-zinc-800">
                                        <span>Durée</span>
                                        <div className="flex items-center gap-1">
                                            {[30, 60, 90, 120].map(dur => (
                                                <button
                                                    key={dur}
                                                    type="button"
                                                    onClick={() => finishTodoResize(activeSelectedTodo, dur)}
                                                    className={`px-2 py-0.5 rounded font-bold border ${bounds.duration === dur ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-transparent' : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                                                >
                                                    {dur === 60 ? '1h' : dur === 90 ? '1h30' : dur === 120 ? '2h' : `${dur}m`}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={(e) => toggleTodoCompleted(activeSelectedTodo, e)}
                                    className="flex-1 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-mono font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-emerald-500 hover:text-white transition-colors"
                                >
                                    <Check size={14} /> Terminer
                                </button>
                                <button
                                    type="button"
                                    onClick={() => unscheduleTodo(activeSelectedTodo)}
                                    className="flex-1 py-2.5 rounded-xl bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 font-mono font-bold text-xs flex items-center justify-center gap-1.5 hover:border-rose-500/40 hover:text-rose-500 transition-colors"
                                >
                                    <X size={14} /> Déplanifier
                                </button>
                            </div>
                        </div>
                    </div>
                );
            })()}
        </div>
    );
}
