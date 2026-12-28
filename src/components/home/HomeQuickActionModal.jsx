import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Check, CheckSquare, StickyNote, Wallet, X } from 'lucide-react';
import { getTodayISO } from '../../utils/budgetEngine';
import { normalizeEmail } from '../../utils/projectHelpers';

const CATEGORIES = [
    { id: 'alim', label: 'Alimentation' },
    { id: 'logement', label: 'Logement' },
    { id: 'abos', label: 'Abonnements' },
    { id: 'transports', label: 'Transports' },
    { id: 'sante', label: 'Santé' },
    { id: 'loisirs', label: 'Loisirs' },
    { id: 'matos', label: 'Matériel Pro' },
    { id: 'urssaf', label: 'URSSAF / Impôts' },
    { id: 'frais_bancaires', label: 'Frais bancaires' },
    { id: 'autre', label: 'Autre' },
    { id: 'salaire', label: 'Revenu / CA' },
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

    // Transaction state
    const [txType, setTxType] = useState('expense');
    const [amount, setAmount] = useState('');
    const [txDesc, setTxDesc] = useState('');
    const [category, setCategory] = useState('autre');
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
    const [isAllDay, setIsAllDay] = useState(false);

    const [error, setError] = useState('');
    const firstInputRef = useRef(null);

    useEffect(() => {
        requestAnimationFrame(() => firstInputRef.current?.focus());
    }, [kind]);

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape') onClose?.();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        if (!updateData || !data) return;

        if (kind === 'expense') {
            const val = parseFloat(String(amount).replace(',', '.').replace(/\s/g, ''));
            if (!Number.isFinite(val) || val <= 0) {
                setError('Entrez un montant valide.');
                return;
            }
            if (!accountId) {
                setError('Aucun compte bancaire disponible.');
                return;
            }
            const nowIso = new Date().toISOString();
            const newTx = {
                id: Date.now(),
                accountId: isNaN(Number(accountId)) ? accountId : Number(accountId),
                account_id: isNaN(Number(accountId)) ? accountId : Number(accountId),
                amount: Math.round(val * 100) / 100,
                type: txType,
                description: txDesc.trim() || (txType === 'income' ? 'Revenu' : 'Dépense'),
                category: txType === 'income' ? 'salaire' : category,
                date: nowIso,
                archived: false,
            };
            await updateData(
                {
                    ...data,
                    budget: {
                        ...(data.budget || {}),
                        transactions: [newTx, ...(data.budget?.transactions || [])],
                    },
                },
                {
                    table: 'transactions',
                    action: 'insert',
                    data: {
                        id: newTx.id,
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
            return;
        }

        if (kind === 'todo') {
            const clean = todoText.trim();
            if (!clean) {
                setError('Entrez le nom de la tâche.');
                return;
            }
            const newTodo = {
                id: Date.now(),
                text: clean,
                completed: false,
                status: 'todo',
                priority,
                deadline: deadline || '',
                listId,
                list_id: listId,
            };
            await updateData(
                {
                    ...data,
                    todos: [newTodo, ...(data.todos || [])],
                },
                {
                    table: 'todos',
                    action: 'insert',
                    data: {
                        id: newTodo.id,
                        text: newTodo.text,
                        completed: false,
                        status: 'todo',
                        priority: newTodo.priority,
                        deadline: deadline || null,
                        list_id: listId,
                    },
                }
            );
            onClose?.();
            return;
        }

        if (kind === 'note') {
            const t = noteTitle.trim();
            const c = noteContent.trim();
            if (!t && !c) {
                setError('Ajoutez un titre ou du contenu.');
                return;
            }
            const createdAt = new Date().toISOString();
            const newNote = {
                id: Date.now(),
                title: t || 'Note rapide',
                content: c,
                color: noteColor,
                isPinned: false,
                is_pinned: false,
                created_at: createdAt,
            };
            await updateData(
                {
                    ...data,
                    notes: [newNote, ...(data.notes || [])],
                },
                {
                    table: 'notes',
                    action: 'insert',
                    data: {
                        id: newNote.id,
                        title: newNote.title,
                        content: newNote.content,
                        color: newNote.color,
                        is_pinned: false,
                        created_at: createdAt,
                    },
                }
            );
            onClose?.();
            return;
        }

        if (kind === 'event') {
            const cleanTitle = eventTitle.trim();
            if (!cleanTitle || !eventDate) {
                setError('Indiquez un titre et une date.');
                return;
            }
            const startIso = isAllDay
                ? new Date(`${eventDate}T00:00:00`).toISOString()
                : new Date(`${eventDate}T${eventStart || '09:00'}:00`).toISOString();
            const endIso = isAllDay
                ? new Date(`${eventDate}T23:59:59`).toISOString()
                : new Date(`${eventDate}T${eventEnd || eventStart || '10:00'}:00`).toISOString();

            const newEv = {
                id: Date.now(),
                title: cleanTitle,
                start_time: startIso,
                end_time: endIso,
                color: 'blue',
                is_all_day: isAllDay,
                my_status: 'accepted',
                status: 'accepted',
            };
            await updateData(
                {
                    ...data,
                    calendar_events: [...(data.calendar_events || []), newEv],
                },
                {
                    table: 'calendar_events',
                    action: 'insert',
                    data: {
                        id: newEv.id,
                        title: newEv.title,
                        start_time: newEv.start_time,
                        end_time: newEv.end_time,
                        color: newEv.color,
                        is_all_day: newEv.is_all_day,
                        status: 'accepted',
                    },
                }
            );
            onClose?.();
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
            onClick={onClose}
            className="fixed inset-0 z-[130] bg-black/60 backdrop-blur-md flex items-center justify-center p-4"
        >
            <form
                onSubmit={handleSubmit}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-2xl bg-white/95 dark:bg-[#111113]/95 backdrop-blur-2xl border border-zinc-200 dark:border-zinc-800 shadow-2xl p-5 space-y-4 text-zinc-900 dark:text-zinc-100"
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
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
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
                                    onClick={() => setTxType(opt.id)}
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
                                value={accountId}
                                onChange={(e) => setAccountId(e.target.value)}
                                className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs outline-none"
                            >
                                {accounts.map((a) => (
                                    <option key={a.id} value={a.id}>{a.name}</option>
                                ))}
                            </select>
                        </div>
                        <input
                            type="text"
                            value={txDesc}
                            onChange={(e) => setTxDesc(e.target.value)}
                            placeholder="Description (ex: Courses, Client X)..."
                            className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-sm outline-none focus:border-zinc-500"
                        />
                        {txType === 'expense' && (
                            <select
                                value={category}
                                onChange={(e) => setCategory(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs outline-none"
                            >
                                {CATEGORIES.map((c) => (
                                    <option key={c.id} value={c.id}>{c.label}</option>
                                ))}
                            </select>
                        )}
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
                                value={listId}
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

                {kind === 'event' && (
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
                        )}
                    </div>
                )}

                {error && (
                    <p className="text-xs font-mono text-rose-500">{error}</p>
                )}

                <div className="flex justify-end gap-2 pt-1">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold text-zinc-600 dark:text-zinc-300"
                    >
                        Annuler
                    </button>
                    <button
                        type="submit"
                        className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold hover:opacity-90 flex items-center gap-1.5"
                    >
                        <Check size={13} /> Ajouter
                    </button>
                </div>
            </form>
        </div>
    );
}
