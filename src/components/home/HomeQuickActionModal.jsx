import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Check, CheckSquare, StickyNote, Wallet, X } from 'lucide-react';
import { supabase } from '../../supabaseClient';
import { getTodayISO, normalizeBudgetConfig } from '../../utils/budgetEngine';
import {
    formatDurationLabelFr,
    formatShortFrDay,
    resolveOvernightEventRange,
} from '../../utils/calendarHelpers';
import { normalizeEmail } from '../../utils/projectHelpers';

const EVENT_COLORS = [
    { id: 'blue', label: 'Bleu', cls: 'bg-blue-500' },
    { id: 'green', label: 'Vert', cls: 'bg-emerald-500' },
    { id: 'red', label: 'Rouge', cls: 'bg-rose-500' },
    { id: 'purple', label: 'Violet', cls: 'bg-purple-500' },
    { id: 'orange', label: 'Orange', cls: 'bg-orange-500' },
    { id: 'gray', label: 'Gris', cls: 'bg-zinc-500' },
];

export default function HomeQuickActionModal({ kind, data, updateData, user, onClose }) {
    const myId = data?.profile?.id || user?.id || null;
    const myEmail = normalizeEmail(data?.profile?.email || user?.email);

    const accounts = useMemo(() => {
        const myShares = new Set(
            (data?.account_shares || [])
                .filter((s) => myEmail && normalizeEmail(s?.user_email) === myEmail)
                .map((s) => String(s.account_id))
        );
        return (data?.budget?.accounts || []).filter(
            (a) => a && a.id && a.name && (!a.user_id || !myId || String(a.user_id) === String(myId) || myShares.has(String(a.id)))
        );
    }, [data?.budget?.accounts, data?.account_shares, myId, myEmail]);

    const accessibleLists = useMemo(() => {
        const shares = new Set(
            (data?.todo_list_shares || [])
                .filter((s) => myEmail && normalizeEmail(s?.user_email) === myEmail)
                .map((s) => String(s.list_id))
        );
        const list = [{ id: 'default', name: 'To-Do' }];
        (data?.todoLists || []).forEach((l) => {
            if (!l || l.id === 'default') return;
            if (!l.user_id || !myId || String(l.user_id) === String(myId) || shares.has(String(l.id))) {
                list.push({ id: String(l.id), name: l.name || 'Liste' });
            }
        });
        return list;
    }, [data?.todoLists, data?.todo_list_shares, myId, myEmail]);

    const budgetConfig = useMemo(
        () => normalizeBudgetConfig({ ...(data?.profile?.settings || {}), ...(data?.settings || {}) }),
        [data?.profile?.settings, data?.settings]
    );

    // Transaction state
    const [txType, setTxType] = useState('expense');
    const [amount, setAmount] = useState('');
    const [txDesc, setTxDesc] = useState('');
    const [category, setCategory] = useState(() => {
        const list = budgetConfig.budgetCategories.expense;
        return list.includes('Autre dépense') ? 'Autre dépense' : (list[0] || 'Autre dépense');
    });
    const [accountId, setAccountId] = useState(() => String(accounts[0]?.id || ''));

    // Todo state
    const [todoText, setTodoText] = useState('');
    const [priority, setPriority] = useState('medium');
    const [listId, setListId] = useState('default');
    const [deadline, setDeadline] = useState('');

    // Note state
    const [noteTitle, setNoteTitle] = useState('');
    const [noteContent, setNoteContent] = useState('');
    const [noteColor, setNoteColor] = useState('bg-gray-100');

    // Event state
    const [eventTitle, setEventTitle] = useState('');
    const [eventDate, setEventDate] = useState(() => getTodayISO());
    const [eventStart, setEventStart] = useState('09:00');
    const [eventEnd, setEventEnd] = useState('10:00');
    const [eventColor, setEventColor] = useState('blue');
    const [isAllDay, setIsAllDay] = useState(false);

    const [error, setError] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const savingRef = useRef(false);
    const firstInputRef = useRef(null);

    const activeCategories = txType === 'income'
        ? budgetConfig.budgetCategories.income
        : budgetConfig.budgetCategories.expense;
    const effectiveCategory = activeCategories.includes(category)
        ? category
        : (activeCategories[0] || (txType === 'income' ? 'Autre revenu' : 'Autre dépense'));
    const effectiveAccountId = accounts.some((a) => String(a.id) === String(accountId))
        ? String(accountId)
        : String(accounts[0]?.id || '');
    const effectiveListId = accessibleLists.some((l) => String(l.id) === String(listId))
        ? String(listId)
        : 'default';

    const handleTxTypeChange = (nextType) => {
        setTxType(nextType);
        const pool = nextType === 'income'
            ? budgetConfig.budgetCategories.income
            : budgetConfig.budgetCategories.expense;
        if (!pool.includes(category)) {
            const fallback = nextType === 'income'
                ? (pool.includes('Autre revenu') ? 'Autre revenu' : pool[0])
                : (pool.includes('Autre dépense') ? 'Autre dépense' : pool[0]);
            setCategory(fallback || '');
        }
    };

    const handleSafeClose = () => {
        if (!savingRef.current) onClose?.();
    };

    const resolveOwner = async () => {
        let ownerId = myId;
        let ownerEmail = myEmail;
        if (!ownerId || !ownerEmail) {
            const { data: authData } = await supabase.auth.getUser();
            ownerId = ownerId || authData?.user?.id || null;
            ownerEmail = ownerEmail || normalizeEmail(authData?.user?.email);
        }
        return { ownerId, ownerEmail };
    };

    useEffect(() => {
        requestAnimationFrame(() => firstInputRef.current?.focus());
    }, [kind]);

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape' && !savingRef.current) onClose?.();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        setError('');
        if (!updateData || !data) return;

        if (kind === 'expense') {
            const val = parseFloat(String(amount).replace(',', '.').replace(/\s/g, ''));
            if (!Number.isFinite(val) || val <= 0) {
                setError('Entrez un montant valide.');
                return;
            }
            if (!effectiveAccountId) {
                setError('Aucun compte bancaire disponible.');
                return;
            }
            savingRef.current = true;
            setIsSaving(true);
            try {
                const { ownerId } = await resolveOwner();
                if (!ownerId) {
                    setError('Session utilisateur introuvable. Reconnectez-vous.');
                    return;
                }
                const nowIso = new Date().toISOString();
                const parsedAccountId = isNaN(Number(effectiveAccountId)) ? effectiveAccountId : Number(effectiveAccountId);
                const newTx = {
                    id: Date.now(),
                    user_id: ownerId,
                    accountId: parsedAccountId,
                    account_id: parsedAccountId,
                    amount: Math.round(val * 100) / 100,
                    type: txType,
                    description: txDesc.trim() || (txType === 'income' ? 'Revenu' : 'Dépense'),
                    category: effectiveCategory || (txType === 'income' ? 'Autre revenu' : 'Autre dépense'),
                    date: nowIso,
                    archived: false,
                };
                await updateData(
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
                        data: {
                            id: newTx.id,
                            user_id: ownerId,
                            account_id: newTx.account_id,
                            amount: newTx.amount,
                            type: newTx.type,
                            description: newTx.description,
                            category: newTx.category,
                            date: newTx.date,
                            archived: false,
                        },
                    }
                );
                onClose?.();
            } catch (err) {
                console.error('Erreur ajout transaction rapide :', err);
                setError(err?.message || "Impossible d'enregistrer l'opération.");
            } finally {
                savingRef.current = false;
                setIsSaving(false);
            }
            return;
        }

        if (kind === 'todo') {
            const clean = todoText.trim();
            if (!clean) {
                setError('Entrez le nom de la tâche.');
                return;
            }
            savingRef.current = true;
            setIsSaving(true);
            try {
                const { ownerId } = await resolveOwner();
                if (!ownerId) {
                    setError('Session utilisateur introuvable. Reconnectez-vous.');
                    return;
                }
                const newTodo = {
                    id: Date.now(),
                    user_id: ownerId,
                    text: clean,
                    completed: false,
                    status: 'todo',
                    priority,
                    deadline: deadline || '',
                    scheduled_date: null,
                    duration_minutes: 60,
                    listId: effectiveListId,
                    list_id: effectiveListId,
                };
                await updateData(
                    (prev) => ({
                        ...prev,
                        todos: [newTodo, ...(prev?.todos || [])],
                    }),
                    {
                        table: 'todos',
                        action: 'insert',
                        data: {
                            id: newTodo.id,
                            user_id: ownerId,
                            text: newTodo.text,
                            completed: false,
                            status: 'todo',
                            priority: newTodo.priority,
                            deadline: deadline || null,
                            scheduled_date: null,
                            duration_minutes: 60,
                            list_id: effectiveListId,
                        },
                    }
                );
                onClose?.();
            } catch (err) {
                console.error('Erreur ajout tâche rapide :', err);
                setError(err?.message || "Impossible d'enregistrer la tâche.");
            } finally {
                savingRef.current = false;
                setIsSaving(false);
            }
            return;
        }

        if (kind === 'note') {
            const t = noteTitle.trim();
            const c = noteContent.trim();
            if (!t && !c) {
                setError('Ajoutez un titre ou du contenu.');
                return;
            }
            savingRef.current = true;
            setIsSaving(true);
            try {
                const { ownerId } = await resolveOwner();
                if (!ownerId) {
                    setError('Session utilisateur introuvable. Reconnectez-vous.');
                    return;
                }
                const createdAt = new Date().toISOString();
                const newNote = {
                    id: Date.now(),
                    user_id: ownerId,
                    title: t || 'Note rapide',
                    content: c,
                    color: noteColor,
                    isPinned: false,
                    is_pinned: false,
                    linkedProjectId: null,
                    linked_project_id: null,
                    created_at: createdAt,
                };
                await updateData(
                    (prev) => ({
                        ...prev,
                        notes: [newNote, ...(prev?.notes || [])],
                    }),
                    {
                        table: 'notes',
                        action: 'insert',
                        data: {
                            id: newNote.id,
                            user_id: ownerId,
                            title: newNote.title,
                            content: newNote.content,
                            color: newNote.color,
                            is_pinned: false,
                            linked_project_id: null,
                            created_at: createdAt,
                        },
                    }
                );
                onClose?.();
            } catch (err) {
                console.error('Erreur ajout note rapide :', err);
                setError(err?.message || "Impossible d'enregistrer la note.");
            } finally {
                savingRef.current = false;
                setIsSaving(false);
            }
            return;
        }

        if (kind === 'event') {
            const cleanTitle = eventTitle.trim();
            if (!cleanTitle || !eventDate) {
                setError('Indiquez un titre et une date.');
                return;
            }
            const range = resolveOvernightEventRange(
                eventDate,
                eventStart || '09:00',
                eventEnd || eventStart || '10:00',
                isAllDay
            );
            if (range.error || !range.startDt || !range.endDt) {
                setError(range.error || 'Date ou horaire invalide.');
                return;
            }
            const { startDt, endDt } = range;

            savingRef.current = true;
            setIsSaving(true);
            try {
                const { ownerId, ownerEmail } = await resolveOwner();
                if (!ownerId) {
                    setError('Session utilisateur introuvable. Reconnectez-vous.');
                    return;
                }
                const eventRow = {
                    id: Date.now(),
                    user_id: ownerId,
                    title: cleanTitle,
                    start_time: startDt.toISOString(),
                    end_time: endDt.toISOString(),
                    color: eventColor || 'blue',
                    is_all_day: isAllDay,
                    recurrence_type: 'none',
                    invited_email: '',
                    organizer_email: ownerEmail || null,
                    status: 'accepted',
                };
                const { data: insertedRows, error: insertErr } = await supabase
                    .from('calendar_events')
                    .insert(eventRow)
                    .select();
                if (insertErr) throw insertErr;

                const persisted = insertedRows?.[0] || eventRow;
                const createdEvent = {
                    ...eventRow,
                    ...persisted,
                    user_id: persisted.user_id || ownerId,
                    organizer_email: persisted.organizer_email || ownerEmail || null,
                    invited_email: persisted.invited_email ?? '',
                    participants: [],
                    my_status: 'accepted',
                };
                await updateData((prev) => {
                    const existing = prev?.calendar_events || [];
                    const nextEvents = existing.some((ev) => String(ev.id) === String(createdEvent.id))
                        ? existing.map((ev) => (String(ev.id) === String(createdEvent.id) ? createdEvent : ev))
                        : [...existing, createdEvent];
                    return {
                        ...prev,
                        calendar_events: nextEvents,
                    };
                });
                onClose?.();
            } catch (err) {
                console.error('Erreur ajout événement rapide :', err);
                setError(err?.message || "Impossible d'enregistrer l'événement.");
            } finally {
                savingRef.current = false;
                setIsSaving(false);
            }
        }
    };

    const meta = {
        expense: { title: 'Saisie rapide Budget', icon: Wallet },
        todo: { title: 'Nouvelle tâche', icon: CheckSquare },
        note: { title: 'Note rapide', icon: StickyNote },
        event: { title: 'Nouvel événement', icon: Calendar },
    }[kind] || { title: 'Action rapide', icon: Check };
    const HeaderIcon = meta.icon;

    return (
        <div
            onClick={handleSafeClose}
            className="fixed inset-0 z-[130] bg-black/60 backdrop-blur-md flex items-center justify-center p-4"
        >
            <form
                onSubmit={handleSubmit}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg rounded-2xl bg-white/95 dark:bg-[#111113]/95 backdrop-blur-2xl border border-zinc-200 dark:border-zinc-800 shadow-2xl p-6 space-y-4 text-zinc-900 dark:text-zinc-100"
            >
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                            <HeaderIcon size={16} />
                        </div>
                        <h3 className="text-sm font-bold">{meta.title}</h3>
                    </div>
                    <button
                        type="button"
                        onClick={handleSafeClose}
                        disabled={isSaving}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-40"
                    >
                        <X size={16} />
                    </button>
                </div>

                {kind === 'expense' && (
                    <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800">
                            {[
                                { id: 'expense', label: 'Dépense' },
                                { id: 'income', label: 'Revenu' },
                            ].map((opt) => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => handleTxTypeChange(opt.id)}
                                    className={`py-1.5 rounded-lg text-xs font-bold transition-all ${
                                        txType === opt.id
                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]'
                                            : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                        <div className="flex gap-2">
                            <input
                                ref={firstInputRef}
                                type="text"
                                inputMode="decimal"
                                value={amount}
                                onChange={(e) => setAmount(e.target.value)}
                                placeholder="Montant (€)"
                                className="w-36 px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-sm font-mono font-bold outline-none focus:border-zinc-500"
                            />
                            <select
                                value={effectiveAccountId}
                                onChange={(e) => setAccountId(e.target.value)}
                                className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs outline-none"
                            >
                                {accounts.length === 0 ? (
                                    <option value="">Aucun compte</option>
                                ) : (
                                    accounts.map((a) => (
                                        <option key={a.id} value={a.id}>{a.name}</option>
                                    ))
                                )}
                            </select>
                        </div>
                        <input
                            type="text"
                            value={txDesc}
                            onChange={(e) => setTxDesc(e.target.value)}
                            placeholder="Description (ex: Courses, Client X)..."
                            className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-sm outline-none focus:border-zinc-500"
                        />
                        <select
                            value={effectiveCategory}
                            onChange={(e) => setCategory(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs outline-none"
                        >
                            {activeCategories.map((c) => (
                                <option key={c} value={c}>{c}</option>
                            ))}
                        </select>
                    </div>
                )}

                {kind === 'todo' && (
                    <div className="space-y-3">
                        <input
                            ref={firstInputRef}
                            type="text"
                            value={todoText}
                            onChange={(e) => setTodoText(e.target.value)}
                            placeholder="Que devez-vous faire ?"
                            className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-sm outline-none focus:border-zinc-500"
                        />
                        <div className="grid grid-cols-3 gap-1.5">
                            {[
                                { id: 'low', label: 'Basse' },
                                { id: 'medium', label: 'Moyenne' },
                                { id: 'high', label: 'Haute' },
                            ].map((p) => (
                                <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => setPriority(p.id)}
                                    className={`py-1.5 rounded-xl border text-xs font-semibold transition-all ${
                                        priority === p.id
                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
                                    }`}
                                >
                                    {p.label}
                                </button>
                            ))}
                        </div>
                        <div className="flex gap-2">
                            <select
                                value={effectiveListId}
                                onChange={(e) => setListId(e.target.value)}
                                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs outline-none"
                            >
                                {accessibleLists.map((l) => (
                                    <option key={l.id} value={l.id}>{l.name}</option>
                                ))}
                            </select>
                            <input
                                type="date"
                                value={deadline}
                                onChange={(e) => setDeadline(e.target.value)}
                                className="px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs outline-none"
                            />
                        </div>
                    </div>
                )}

                {kind === 'note' && (
                    <div className="space-y-3">
                        <input
                            ref={firstInputRef}
                            type="text"
                            value={noteTitle}
                            onChange={(e) => setNoteTitle(e.target.value)}
                            placeholder="Titre de la note..."
                            className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-sm font-semibold outline-none focus:border-zinc-500"
                        />
                        <textarea
                            rows={4}
                            value={noteContent}
                            onChange={(e) => setNoteContent(e.target.value)}
                            placeholder="Votre note..."
                            className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-sm outline-none focus:border-zinc-500 resize-none"
                        />
                        <div className="flex items-center gap-2">
                            {[
                                { id: 'bg-gray-100', cls: 'bg-zinc-400' },
                                { id: 'bg-yellow-100', cls: 'bg-amber-400' },
                                { id: 'bg-blue-100', cls: 'bg-sky-400' },
                                { id: 'bg-green-100', cls: 'bg-emerald-400' },
                                { id: 'bg-red-100', cls: 'bg-rose-400' },
                                { id: 'bg-purple-100', cls: 'bg-violet-400' },
                            ].map((c) => (
                                <button
                                    key={c.id}
                                    type="button"
                                    onClick={() => setNoteColor(c.id)}
                                    className={`w-5 h-5 rounded-full ${c.cls} ${noteColor === c.id ? 'ring-2 ring-zinc-900 dark:ring-white scale-110' : 'opacity-70'}`}
                                />
                            ))}
                        </div>
                    </div>
                )}

                {kind === 'event' && (() => {
                    const previewRange = !isAllDay
                        ? resolveOvernightEventRange(eventDate, eventStart, eventEnd, false)
                        : null;
                    return (
                    <div className="space-y-3">
                        <input
                            ref={firstInputRef}
                            type="text"
                            value={eventTitle}
                            onChange={(e) => setEventTitle(e.target.value)}
                            placeholder="Nom de l'événement..."
                            className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-sm outline-none focus:border-zinc-500"
                        />
                        <div className="flex items-center gap-2">
                            <input
                                type="date"
                                value={eventDate}
                                onChange={(e) => setEventDate(e.target.value)}
                                className="flex-1 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs outline-none"
                            />
                            <label className="flex items-center gap-1.5 text-xs text-zinc-500 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={isAllDay}
                                    onChange={(e) => setIsAllDay(e.target.checked)}
                                />
                                Journée
                            </label>
                        </div>
                        {!isAllDay && (
                            <div className="space-y-1.5">
                                <div className="flex items-center gap-2">
                                    <input
                                        type="time"
                                        value={eventStart}
                                        onChange={(e) => setEventStart(e.target.value)}
                                        className="flex-1 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs outline-none"
                                    />
                                    <span className="text-xs text-zinc-400">→</span>
                                    <input
                                        type="time"
                                        value={eventEnd}
                                        onChange={(e) => setEventEnd(e.target.value)}
                                        className="flex-1 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs outline-none"
                                    />
                                </div>
                                {previewRange && !previewRange.error && (
                                    <p className={`text-[11px] font-mono ${previewRange.continuesPastMidnight ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-zinc-500'}`}>
                                        {previewRange.continuesPastMidnight
                                            ? `Passe minuit → fin le lendemain (${formatShortFrDay(previewRange.endDt)} à ${eventEnd}) · Durée ${formatDurationLabelFr(previewRange.durationMinutes)}`
                                            : previewRange.endsAtMidnight
                                                ? `Jusqu'à minuit · Durée ${formatDurationLabelFr(previewRange.durationMinutes)}`
                                                : `Durée ${formatDurationLabelFr(previewRange.durationMinutes)}`}
                                    </p>
                                )}
                            </div>
                        )}
                        <div className="flex items-center gap-2">
                            {EVENT_COLORS.map((c) => (
                                <button
                                    key={c.id}
                                    type="button"
                                    title={c.label}
                                    onClick={() => setEventColor(c.id)}
                                    className={`w-5 h-5 rounded-full ${c.cls} ${eventColor === c.id ? 'ring-2 ring-zinc-900 dark:ring-white scale-110' : 'opacity-70'}`}
                                />
                            ))}
                        </div>
                    </div>
                    );
                })()}

                {error && (
                    <p className="text-xs font-mono text-rose-500">{error}</p>
                )}

                <div className="flex justify-end gap-2 pt-1">
                    <button
                        type="button"
                        onClick={handleSafeClose}
                        disabled={isSaving}
                        className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold text-zinc-600 dark:text-zinc-300 disabled:opacity-50"
                    >
                        Annuler
                    </button>
                    <button
                        type="submit"
                        disabled={isSaving}
                        className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold hover:opacity-90 flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <Check size={13} /> {isSaving ? 'Ajout...' : 'Ajouter'}
                    </button>
                </div>
            </form>
        </div>
    );
}
