import { useState, useEffect, useMemo, useRef } from 'react';
import {
    X, Wallet, ArrowRightLeft, Calendar, Repeat, Plus, Check,
    AlertCircle, CheckCircle2, ShoppingCart, Home, Navigation,
    Heart, Coffee, Laptop, Building, CreditCard, MoreHorizontal,
    CheckSquare, Square, Flag, Layers, ChevronDown, StickyNote,
    Pin, Link as LinkIcon, Clock, Hash, Eye, EyeOff, Copy,
    ArrowUpRight, CalendarClock
} from 'lucide-react';
import { supabase } from './supabaseClient';

const BUDGET_CATEGORIES = [
    { id: 'alim', label: 'Alimentation', icon: ShoppingCart },
    { id: 'logement', label: 'Logement', icon: Home },
    { id: 'abos', label: 'Abonnements', icon: Repeat },
    { id: 'transports', label: 'Transports', icon: Navigation },
    { id: 'sante', label: 'Santé', icon: Heart },
    { id: 'loisirs', label: 'Loisirs', icon: Coffee },
    { id: 'matos', label: 'Matériel Pro', icon: Laptop },
    { id: 'urssaf', label: 'URSSAF / Impôts', icon: Building },
    { id: 'frais_bancaires', label: 'Frais bancaires', icon: CreditCard },
    { id: 'autre', label: 'Autre', icon: MoreHorizontal },
    { id: 'salaire', label: 'Revenu / CA', icon: Wallet },
];

const TODO_PRIORITIES = [
    { id: 'high', label: 'Haute', cls: 'text-rose-500 border-rose-500/30 bg-rose-500/10' },
    { id: 'medium', label: 'Moyenne', cls: 'text-amber-500 border-amber-500/30 bg-amber-500/10' },
    { id: 'low', label: 'Basse', cls: 'text-sky-500 border-sky-500/30 bg-sky-500/10' },
];

const TODO_STATUSES = [
    { id: 'todo', label: 'À faire' },
    { id: 'doing', label: 'En cours' },
    { id: 'done', label: 'Terminé' },
];

const NOTE_COLORS = [
    { id: 'bg-gray-100', label: 'Neutre', dot: 'bg-zinc-400' },
    { id: 'bg-yellow-100', label: 'Ambre', dot: 'bg-amber-500' },
    { id: 'bg-blue-100', label: 'Bleu', dot: 'bg-sky-500' },
    { id: 'bg-green-100', label: 'Émeraude', dot: 'bg-emerald-500' },
    { id: 'bg-red-100', label: 'Rubis', dot: 'bg-rose-500' },
    { id: 'bg-purple-100', label: 'Violet', dot: 'bg-violet-500' },
];

const toLocalISO = (d = new Date()) => {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
};

const addDaysISO = (days) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return toLocalISO(d);
};

const parseAmount = (val) => {
    if (!val) return 0;
    const clean = String(val).replace(/,/g, '.').replace(/\s/g, '');
    const f = parseFloat(clean);
    return Number.isNaN(f) ? 0 : Math.round(f * 100) / 100;
};

const formatCurrency = (val, isPrivacyMode = false) => {
    if (isPrivacyMode) return '•••• €';
    return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(val) || 0);
};

const formatNowStamp = () => {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    return `[${dd}/${mm} ${hh}:${min}]`;
};

const mapNoteForDB = (note, userId) => ({
    id: note.id,
    user_id: note.user_id || userId,
    title: note.title,
    content: note.content,
    color: note.color,
    is_pinned: Boolean(note.isPinned),
    linked_project_id: note.linkedProjectId || null,
    created_at: note.created_at || new Date().toISOString(),
});

// ============================================================================
// 1. FOCUS FINANCE (IMMÉDIAT / PLANIFIÉ / RÉCURRENT)
// ============================================================================
function FinanceFocusModal({
    onClose,
    data,
    updateData,
    setView,
    defaultAccountId,
    isPrivacyMode,
}) {
    const accounts = useMemo(
        () => (data?.budget?.accounts || []).filter(a => a && a.id && a.name),
        [data?.budget?.accounts]
    );
    const transactions = data?.budget?.transactions || [];

    const initialSrc = accounts.some(a => String(a.id) === String(defaultAccountId))
        ? String(defaultAccountId)
        : String(accounts[0]?.id || '');
    const initialDst = String(accounts.find(a => String(a.id) !== initialSrc)?.id || accounts[0]?.id || '');

    const [mode, setMode] = useState('immediate'); // 'immediate' | 'scheduled' | 'recurring'
    const [opType, setOpType] = useState('expense'); // 'expense' | 'income' | 'transfer'
    const [amount, setAmount] = useState('');
    const [desc, setDesc] = useState('');
    const [category, setCategory] = useState('autre');
    const [srcAccountId, setSrcAccountId] = useState(initialSrc);
    const [dstAccountId, setDstAccountId] = useState(initialDst);
    const [opDate, setOpDate] = useState(toLocalISO());
    const [schedDate, setSchedDate] = useState(addDaysISO(1));
    const [recurDay, setRecurDay] = useState(() => new Date().getDate());
    const [recurEndDate, setRecurEndDate] = useState('');
    const [error, setError] = useState('');
    const [feedback, setFeedback] = useState('');

    const latestDataRef = useRef(data);
    useEffect(() => {
        latestDataRef.current = data;
    }, [data]);
    const amountInputRef = useRef(null);

    useEffect(() => {
        if (opType === 'income') setCategory('salaire');
        else if (opType === 'expense' && category === 'salaire') setCategory('autre');
    }, [opType]);

    useEffect(() => {
        requestAnimationFrame(() => amountInputRef.current?.focus());
    }, []);

    const getAccountBalance = (accId) => {
        return transactions
            .filter(t => String(t.accountId || t.account_id) === String(accId))
            .reduce((acc, t) => (t.type === 'income' ? acc + (parseFloat(t.amount) || 0) : acc - (parseFloat(t.amount) || 0)), 0);
    };

    const recentDescriptions = useMemo(() => {
        const targetType = opType === 'transfer' ? null : opType;
        const seen = new Set();
        const out = [];
        for (const t of transactions) {
            if (targetType && t.type !== targetType) continue;
            const d = (t.description || '').trim();
            if (!d || d.startsWith('Virement ')) continue;
            const key = d.toLowerCase();
            if (!seen.has(key)) {
                seen.add(key);
                out.push({ text: d, category: t.category || 'autre' });
            }
            if (out.length >= 6) break;
        }
        return out;
    }, [transactions, opType]);

    const parsedAmount = parseAmount(amount);
    const srcBalance = srcAccountId ? getAccountBalance(srcAccountId) : 0;
    const srcAfter = opType === 'income' ? srcBalance + parsedAmount : srcBalance - parsedAmount;
    const srcAccountName = accounts.find(a => String(a.id) === String(srcAccountId))?.name || '—';

    const saveFinanceOp = (keepOpen = false) => {
        setError('');
        setFeedback('');

        if (accounts.length === 0) {
            setError('Aucun compte bancaire disponible. Créez-en un dans Budget.');
            return;
        }
        if (parsedAmount <= 0) {
            setError('Entrez un montant supérieur à 0.');
            return;
        }
        if (!desc.trim()) {
            setError('Ajoutez un libellé ou une description.');
            return;
        }
        if (!srcAccountId || !accounts.some(a => String(a.id) === String(srcAccountId))) {
            setError('Sélectionnez un compte valide.');
            return;
        }
        if (opType === 'transfer') {
            if (accounts.length < 2) {
                setError('Ajoutez au moins deux comptes dans Budget pour effectuer un virement.');
                return;
            }
            if (!dstAccountId || !accounts.some(a => String(a.id) === String(dstAccountId)) || String(srcAccountId) === String(dstAccountId)) {
                setError('Choisissez deux comptes différents pour un virement.');
                return;
            }
        }

        const latest = latestDataRef.current;
        const latestBudget = latest?.budget || {};
        const cleanDesc = desc.trim();

        if (mode === 'immediate') {
            const isoDate = opDate ? `${opDate}T12:00:00.000Z` : new Date().toISOString();
            const baseId = Date.now();

            if (opType === 'transfer') {
                const srcName = accounts.find(a => String(a.id) === String(srcAccountId))?.name || 'Source';
                const dstName = accounts.find(a => String(a.id) === String(dstAccountId))?.name || 'Cible';
                const t1 = {
                    id: baseId,
                    amount: parsedAmount,
                    date: isoDate,
                    archived: false,
                    category: 'autre',
                    type: 'expense',
                    description: `Virement vers ${dstName} : ${cleanDesc}`,
                    accountId: srcAccountId,
                };
                const t2 = {
                    id: baseId + 1,
                    amount: parsedAmount,
                    date: isoDate,
                    archived: false,
                    category: 'autre',
                    type: 'income',
                    description: `Virement reçu de ${srcName} : ${cleanDesc}`,
                    accountId: dstAccountId,
                };
                const nextData = {
                    ...latest,
                    budget: {
                        ...latestBudget,
                        transactions: [t1, t2, ...(latestBudget.transactions || [])],
                    },
                };
                latestDataRef.current = nextData;
                updateData(nextData, {
                    table: 'transactions',
                    action: 'insert',
                    data: [
                        { ...t1, account_id: srcAccountId },
                        { ...t2, account_id: dstAccountId },
                    ],
                });
            } else {
                const tx = {
                    id: baseId,
                    amount: parsedAmount,
                    date: isoDate,
                    archived: false,
                    category,
                    type: opType,
                    description: cleanDesc,
                    accountId: srcAccountId,
                };
                const nextData = {
                    ...latest,
                    budget: {
                        ...latestBudget,
                        transactions: [tx, ...(latestBudget.transactions || [])],
                    },
                };
                latestDataRef.current = nextData;
                updateData(nextData, {
                    table: 'transactions',
                    action: 'insert',
                    data: { ...tx, account_id: srcAccountId },
                });
            }
        } else if (mode === 'scheduled') {
            if (!schedDate) {
                setError("Choisissez une date d'échéance.");
                return;
            }
            const newSch = {
                id: Date.now(),
                type: opType,
                amount: parsedAmount,
                description: cleanDesc,
                category: opType === 'transfer' ? 'autre' : category,
                date: schedDate,
                status: 'pending',
                accountId: srcAccountId,
                targetAccountId: opType === 'transfer' ? dstAccountId : null,
                target_account_id: opType === 'transfer' ? dstAccountId : null,
            };
            const nextScheduled = [...(latestBudget.scheduled || []), newSch].sort((a, b) => new Date(a.date) - new Date(b.date));
            const nextData = {
                ...latest,
                budget: { ...latestBudget, scheduled: nextScheduled },
            };
            latestDataRef.current = nextData;
            updateData(nextData, {
                table: 'scheduled',
                action: 'insert',
                data: {
                    ...newSch,
                    account_id: newSch.accountId,
                    target_account_id: newSch.targetAccountId,
                },
            });
        } else {
            const rawDay = String(recurDay ?? '').trim();
            const parsedDay = Number(rawDay);
            if (!rawDay || !Number.isInteger(parsedDay) || parsedDay < 1 || parsedDay > 31) {
                setError('Indiquez un jour du mois valide entre 1 et 31.');
                return;
            }
            const today = new Date();
            const targetDay = parsedDay;
            let targetYear = today.getFullYear();
            let targetMonth = today.getMonth();
            if (targetDay < today.getDate()) {
                targetMonth += 1;
                if (targetMonth > 11) {
                    targetMonth = 0;
                    targetYear += 1;
                }
            }
            const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
            const nextDueObj = new Date(targetYear, targetMonth, Math.min(targetDay, maxDay), 12, 0, 0);
            const nextDueLocalISO = toLocalISO(nextDueObj);
            if (recurEndDate && recurEndDate < nextDueLocalISO) {
                setError(`La date de fin doit être postérieure à la première échéance (${nextDueLocalISO.split('-').reverse().join('/')}).`);
                return;
            }
            const nextDueISO = nextDueObj.toISOString();

            const newRec = {
                id: Date.now(),
                type: opType,
                amount: parsedAmount,
                description: cleanDesc,
                category: opType === 'transfer' ? 'autre' : category,
                dayOfMonth: targetDay,
                endDate: recurEndDate || null,
                accountId: srcAccountId,
                targetAccountId: opType === 'transfer' ? dstAccountId : null,
                target_account_id: opType === 'transfer' ? dstAccountId : null,
                nextDueDate: nextDueISO,
            };
            const nextRecurring = [...(latestBudget.recurring || []), newRec].sort((a, b) => a.dayOfMonth - b.dayOfMonth);
            const nextData = {
                ...latest,
                budget: { ...latestBudget, recurring: nextRecurring },
            };
            latestDataRef.current = nextData;
            updateData(nextData, {
                table: 'recurring',
                action: 'insert',
                data: {
                    ...newRec,
                    account_id: newRec.accountId,
                    target_account_id: newRec.targetAccountId,
                    day_of_month: newRec.dayOfMonth,
                    end_date: newRec.endDate,
                    next_due_date: newRec.nextDueDate,
                },
            });
        }

        if (keepOpen) {
            setAmount('');
            setDesc('');
            setFeedback(`Enregistré : ${cleanDesc} (${formatCurrency(parsedAmount, isPrivacyMode)})`);
            requestAnimationFrame(() => amountInputRef.current?.focus());
        } else {
            onClose();
        }
    };

    return (
        <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#111113] w-full max-w-2xl max-h-[90vh] rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden"
        >
            {/* Header */}
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white">
                        <Wallet size={18} />
                    </div>
                    <div>
                        <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
                            Focus Opération Financière
                        </h3>
                        <p className="text-[11px] font-mono text-zinc-500">
                            {srcAccountName} · {formatCurrency(srcBalance, isPrivacyMode)}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => { onClose(); setView('budget'); }}
                        className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-[10px] font-mono font-bold uppercase text-zinc-500 hover:text-zinc-900 dark:hover:text-white flex items-center gap-1"
                    >
                        Budget <ArrowUpRight size={12} />
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                    >
                        <X size={16} />
                    </button>
                </div>
            </div>

            <div className="p-6 overflow-y-auto custom-scrollbar space-y-5 flex-1">
                {error && (
                    <div className="px-3.5 py-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-500 text-xs font-mono flex items-center gap-2">
                        <AlertCircle size={14} /> {error}
                    </div>
                )}
                {feedback && (
                    <div className="px-3.5 py-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-500 text-xs font-mono flex items-center gap-2">
                        <CheckCircle2 size={14} /> {feedback}
                    </div>
                )}

                {/* Mode + Type */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="grid grid-cols-3 gap-1 bg-zinc-100 dark:bg-[#09090b] p-1 rounded-lg border border-zinc-200 dark:border-zinc-800 font-mono text-[11px]">
                        {[
                            { id: 'immediate', label: 'Immédiat' },
                            { id: 'scheduled', label: 'Planifié' },
                            { id: 'recurring', label: 'Récurrent' },
                        ].map(m => (
                            <button
                                key={m.id}
                                type="button"
                                onClick={() => setMode(m.id)}
                                className={`py-1.5 rounded font-bold transition-colors ${mode === m.id ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                            >
                                {m.label}
                            </button>
                        ))}
                    </div>

                    <div className="grid grid-cols-3 gap-1 bg-zinc-100 dark:bg-[#09090b] p-1 rounded-lg border border-zinc-200 dark:border-zinc-800 font-mono text-[11px]">
                        <button
                            type="button"
                            onClick={() => setOpType('expense')}
                            className={`py-1.5 rounded font-bold transition-colors ${opType === 'expense' ? 'bg-rose-500 text-white' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                        >
                            Dépense
                        </button>
                        <button
                            type="button"
                            onClick={() => setOpType('income')}
                            className={`py-1.5 rounded font-bold transition-colors ${opType === 'income' ? 'bg-emerald-500 text-white' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                        >
                            Revenu
                        </button>
                        <button
                            type="button"
                            disabled={accounts.length < 2}
                            onClick={() => setOpType('transfer')}
                            className={`py-1.5 rounded font-bold transition-colors disabled:opacity-40 ${opType === 'transfer' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                            title={accounts.length < 2 ? 'Nécessite au moins 2 comptes' : 'Virement entre comptes'}
                        >
                            Virement
                        </button>
                    </div>
                </div>

                {/* Montant + Impact solde */}
                <div className="bg-zinc-50 dark:bg-[#09090b] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 font-bold">Montant (€)</span>
                        {parsedAmount > 0 && mode === 'immediate' && !isPrivacyMode && (
                            <span className="text-[11px] font-mono text-zinc-500">
                                Après opération :{' '}
                                <strong className={srcAfter >= 0 ? 'text-zinc-900 dark:text-white' : 'text-rose-500'}>
                                    {formatCurrency(srcAfter, false)}
                                </strong>
                            </span>
                        )}
                    </div>

                    <div className="flex items-center gap-2">
                        <input
                            ref={amountInputRef}
                            type="text"
                            inputMode="decimal"
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                            onKeyDown={(e) => {
                                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') saveFinanceOp(false);
                            }}
                            placeholder="0.00"
                            className="flex-1 px-4 py-3 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl font-mono text-2xl font-black text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                        />
                        <div className="hidden sm:flex items-center gap-1 font-mono text-xs">
                            {[10, 25, 50, 100].map(preset => (
                                <button
                                    key={preset}
                                    type="button"
                                    onClick={() => setAmount(String((parseAmount(amount) || 0) + preset))}
                                    className="px-2.5 py-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-zinc-600 dark:text-zinc-300 hover:border-zinc-400 font-bold"
                                >
                                    +{preset}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Libellé + Suggestions rapides */}
                <div className="space-y-2">
                    <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                        Libellé / Description
                    </label>
                    <input
                        type="text"
                        value={desc}
                        onChange={(e) => setDesc(e.target.value)}
                        onKeyDown={(e) => {
                            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') saveFinanceOp(false);
                        }}
                        placeholder={opType === 'transfer' ? 'Ex : Épargne mensuelle' : 'Ex : Courses Carrefour, Loyer, Facture client...'}
                        className="w-full px-3.5 py-2.5 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                    />
                    {recentDescriptions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                            {recentDescriptions.map((item, i) => (
                                <button
                                    key={i}
                                    type="button"
                                    onClick={() => {
                                        setDesc(item.text);
                                        if (opType !== 'transfer') setCategory(item.category);
                                    }}
                                    className="px-2 py-1 rounded bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono text-zinc-500 hover:text-zinc-900 dark:hover:text-white truncate max-w-[160px]"
                                >
                                    {item.text}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Comptes & Date / Récurrence */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                        <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                            {opType === 'transfer' ? 'Compte source' : 'Compte concerné'}
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                            {accounts.map(acc => (
                                <button
                                    key={acc.id}
                                    type="button"
                                    onClick={() => {
                                        const nextSrc = String(acc.id);
                                        setSrcAccountId(nextSrc);
                                        if (String(dstAccountId) === nextSrc) {
                                            const fallbackDst = accounts.find(a => String(a.id) !== nextSrc);
                                            if (fallbackDst) setDstAccountId(String(fallbackDst.id));
                                        }
                                    }}
                                    className={`px-3 py-2 rounded-lg border text-xs font-mono font-bold transition-colors ${String(srcAccountId) === String(acc.id) ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'}`}
                                >
                                    {acc.name}
                                </button>
                            ))}
                        </div>

                        {opType === 'transfer' && (
                            <div className="pt-2 space-y-1.5">
                                <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1">
                                    <ArrowRightLeft size={11} /> Compte destinataire
                                </label>
                                {accounts.length < 2 ? (
                                    <p className="text-[11px] font-mono text-amber-500">
                                        Ajoutez un second compte dans Budget pour effectuer un virement.
                                    </p>
                                ) : (
                                    <div className="flex flex-wrap gap-1.5">
                                        {accounts.map(acc => (
                                            <button
                                                key={acc.id}
                                                type="button"
                                                disabled={String(acc.id) === String(srcAccountId)}
                                                onClick={() => setDstAccountId(String(acc.id))}
                                                className={`px-3 py-2 rounded-lg border text-xs font-mono font-bold transition-colors disabled:opacity-35 ${String(dstAccountId) === String(acc.id) ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'}`}
                                            >
                                                {acc.name}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    <div className="space-y-1.5">
                        {mode === 'immediate' && (
                            <>
                                <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                                    Date de l&apos;opération
                                </label>
                                <input
                                    type="date"
                                    value={opDate}
                                    onChange={(e) => setOpDate(e.target.value)}
                                    className="w-full px-3 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-mono text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                                />
                            </>
                        )}
                        {mode === 'scheduled' && (
                            <>
                                <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                                    Date prévue
                                </label>
                                <input
                                    type="date"
                                    value={schedDate}
                                    onChange={(e) => setSchedDate(e.target.value)}
                                    className="w-full px-3 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-mono text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                                />
                                <div className="flex gap-1.5 font-mono text-[10px] pt-1">
                                    {[
                                        { label: 'Demain', d: 1 },
                                        { label: '+7j', d: 7 },
                                        { label: '+30j', d: 30 },
                                    ].map(p => (
                                        <button
                                            key={p.label}
                                            type="button"
                                            onClick={() => setSchedDate(addDaysISO(p.d))}
                                            className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                                        >
                                            {p.label}
                                        </button>
                                    ))}
                                </div>
                            </>
                        )}
                        {mode === 'recurring' && (
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 mb-1">
                                        Jour / mois (1-31)
                                    </label>
                                    <input
                                        type="number"
                                        min="1"
                                        max="31"
                                        value={recurDay}
                                        onChange={(e) => setRecurDay(e.target.value)}
                                        className="w-full px-3 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-mono text-zinc-900 dark:text-white outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 mb-1">
                                        Fin (optionnel)
                                    </label>
                                    <input
                                        type="date"
                                        value={recurEndDate}
                                        onChange={(e) => setRecurEndDate(e.target.value)}
                                        className="w-full px-3 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-mono text-zinc-900 dark:text-white outline-none"
                                    />
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Catégorie */}
                {opType !== 'transfer' && (
                    <div className="space-y-2">
                        <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                            Catégorie
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                            {BUDGET_CATEGORIES.map(cat => {
                                const Icon = cat.icon;
                                const active = category === cat.id;
                                return (
                                    <button
                                        key={cat.id}
                                        type="button"
                                        onClick={() => setCategory(cat.id)}
                                        className={`px-2.5 py-2 rounded-lg border text-xs font-medium flex items-center gap-2 transition-colors ${active ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white font-bold' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400'}`}
                                    >
                                        <Icon size={13} className="shrink-0" />
                                        <span className="truncate">{cat.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-mono text-zinc-400">
                    Ctrl/Cmd + Entrée pour enregistrer
                </span>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => saveFinanceOp(true)}
                        className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-mono font-bold text-zinc-700 dark:text-zinc-200 hover:border-zinc-400"
                    >
                        + &amp; continuer
                    </button>
                    <button
                        type="button"
                        onClick={() => saveFinanceOp(false)}
                        className="px-5 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold uppercase hover:opacity-90 flex items-center gap-1.5"
                    >
                        <Plus size={14} /> Enregistrer
                    </button>
                </div>
            </div>
        </div>
    );
}

// ============================================================================
// 2. FOCUS TO-DO & TÂCHES
// ============================================================================
function TodoFocusModal({ onClose, data, updateData, setView }) {
    const currentUserId = data?.profile?.id;
    const currentEmail = (data?.profile?.email || '').trim().toLowerCase();
    const todoListsRaw = data?.todoLists || [];
    const todoListShares = data?.todo_list_shares || [];
    const todos = data?.todos || [];

    const sharedListIds = useMemo(() => {
        return new Set(
            todoListShares
                .filter(s => s.user_email?.trim().toLowerCase() === currentEmail)
                .map(s => String(s.list_id))
        );
    }, [todoListShares, currentEmail]);

    const accessibleLists = useMemo(() => {
        return [
            { id: 'default', name: 'To-Do (Privé)', isShared: false },
            ...todoListsRaw
                .filter(l => l && l.id !== 'default' && (!l.user_id || l.user_id === currentUserId || sharedListIds.has(String(l.id))))
                .map(l => ({
                    ...l,
                    isShared: Boolean(l.user_id && currentUserId && l.user_id !== currentUserId) ||
                        todoListShares.some(s => String(s.list_id) === String(l.id)),
                })),
        ];
    }, [todoListsRaw, currentUserId, sharedListIds, todoListShares]);

    const [text, setText] = useState('');
    const [listId, setListId] = useState('default');
    const [priority, setPriority] = useState('medium');
    const [status, setStatus] = useState('todo');
    const [deadline, setDeadline] = useState('');
    const [scheduledDate, setScheduledDate] = useState('');
    const [listMenuOpen, setListMenuOpen] = useState(false);
    const [error, setError] = useState('');
    const [feedback, setFeedback] = useState('');

    const latestDataRef = useRef(data);
    useEffect(() => {
        latestDataRef.current = data;
    }, [data]);
    const textInputRef = useRef(null);
    const listMenuRef = useRef(null);

    useEffect(() => {
        requestAnimationFrame(() => textInputRef.current?.focus());
        const onDocClick = (e) => {
            if (listMenuRef.current && !listMenuRef.current.contains(e.target)) {
                setListMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', onDocClick);
        return () => document.removeEventListener('mousedown', onDocClick);
    }, []);

    useEffect(() => {
        if (!listMenuOpen) return;
        const onEsc = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                setListMenuOpen(false);
            }
        };
        window.addEventListener('keydown', onEsc, true);
        return () => window.removeEventListener('keydown', onEsc, true);
    }, [listMenuOpen]);

    const effectiveListId = accessibleLists.some(l => String(l.id) === String(listId))
        ? String(listId)
        : 'default';

    const activeListTodos = useMemo(() => {
        return todos
            .filter(t => {
                if (!t || t.completed) return false;
                const tid = String(t.listId || t.list_id || 'default');
                if (tid !== effectiveListId) return false;
                if (tid === 'default' && t.user_id && currentUserId && t.user_id !== currentUserId) return false;
                return true;
            })
            .sort((a, b) => {
                const rank = { high: 3, medium: 2, low: 1 };
                return (rank[b.priority] || 2) - (rank[a.priority] || 2);
            })
            .slice(0, 8);
    }, [todos, effectiveListId, currentUserId]);

    const saveTodo = (keepOpen = false) => {
        setError('');
        setFeedback('');
        const clean = text.trim();
        if (!clean) {
            setError('Saisissez un intitulé de tâche.');
            return;
        }
        const targetList = accessibleLists.find(l => String(l.id) === String(listId));
        if (String(listId) !== 'default' && !targetList) {
            setListId('default');
            setError('La liste partagée sélectionnée n’est plus accessible (bascule vers To-Do Privé). Vérifiez et validez.');
            return;
        }
        const finalListId = targetList ? targetList.id : 'default';

        const dbTodo = {
            id: Date.now(),
            text: clean,
            completed: status === 'done',
            priority,
            deadline: deadline || null,
            scheduled_date: scheduledDate || null,
            list_id: finalListId,
            status,
            user_id: currentUserId,
        };
        const clientTodo = { ...dbTodo, listId: finalListId };

        const latest = latestDataRef.current;
        const nextData = { ...latest, todos: [...(latest?.todos || []), clientTodo] };
        latestDataRef.current = nextData;
        updateData(nextData, { table: 'todos', action: 'insert', data: dbTodo });

        if (keepOpen) {
            setText('');
            setDeadline('');
            setScheduledDate('');
            setFeedback(`Tâche ajoutée : "${clean}"`);
            requestAnimationFrame(() => textInputRef.current?.focus());
        } else {
            onClose();
        }
    };

    const toggleExistingTodo = (todo) => {
        const latest = latestDataRef.current;
        const nextCompleted = !todo.completed;
        const nextStatus = nextCompleted ? 'done' : 'todo';
        const expectedListId = String(todo.listId || todo.list_id || 'default');
        const nextTodos = (latest?.todos || []).map(t =>
            t.id === todo.id ? { ...t, completed: nextCompleted, status: nextStatus } : t
        );
        const nextData = { ...latest, todos: nextTodos };
        latestDataRef.current = nextData;
        updateData(nextData, {
            table: 'todos',
            id: todo.id,
            action: 'update',
            data: { completed: nextCompleted, status: nextStatus },
            expected_list_id: expectedListId,
        });
    };

    const selectedListObj = accessibleLists.find(l => String(l.id) === effectiveListId) || accessibleLists[0];

    return (
        <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#111113] w-full max-w-2xl max-h-[90vh] rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden"
        >
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white">
                        <CheckSquare size={18} />
                    </div>
                    <div>
                        <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
                            Focus Tâches &amp; Planification
                        </h3>
                        <p className="text-[11px] font-mono text-zinc-500">
                            Créer, prioriser, planifier dans la Timeline ou cocher en direct
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => { onClose(); setView('todo'); }}
                        className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-[10px] font-mono font-bold uppercase text-zinc-500 hover:text-zinc-900 dark:hover:text-white flex items-center gap-1"
                    >
                        To-Do <ArrowUpRight size={12} />
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                    >
                        <X size={16} />
                    </button>
                </div>
            </div>

            <div className="p-6 overflow-y-auto custom-scrollbar space-y-5 flex-1">
                {error && (
                    <div className="px-3.5 py-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-500 text-xs font-mono flex items-center gap-2">
                        <AlertCircle size={14} /> {error}
                    </div>
                )}
                {feedback && (
                    <div className="px-3.5 py-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-500 text-xs font-mono flex items-center gap-2">
                        <CheckCircle2 size={14} /> {feedback}
                    </div>
                )}

                <div className="space-y-2">
                    <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                        Intitulé de la tâche
                    </label>
                    <input
                        ref={textInputRef}
                        type="text"
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        onKeyDown={(e) => {
                            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') saveTodo(false);
                        }}
                        placeholder="Ex : Relancer client Alpha, préparer maquette..."
                        className="w-full px-4 py-3 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-sm font-semibold text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                    />
                </div>

                {/* Liste & Statut & Priorité */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div ref={listMenuRef} className="relative">
                        <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 mb-1.5 flex items-center gap-1">
                            <Layers size={11} /> Liste cible
                        </label>
                        <button
                            type="button"
                            onClick={() => setListMenuOpen(p => !p)}
                            className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs font-mono font-bold text-zinc-900 dark:text-white flex items-center justify-between"
                        >
                            <span className="truncate">{selectedListObj?.name}</span>
                            <ChevronDown size={13} className="text-zinc-400 shrink-0" />
                        </button>
                        {listMenuOpen && (
                            <div className="absolute left-0 right-0 mt-1 z-30 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg shadow-xl p-1 max-h-48 overflow-y-auto custom-scrollbar text-xs font-mono">
                                {accessibleLists.map(l => (
                                    <button
                                        key={l.id}
                                        type="button"
                                        onClick={() => { setListId(String(l.id)); setListMenuOpen(false); }}
                                        className={`w-full text-left px-2.5 py-1.5 rounded flex items-center justify-between gap-2 ${effectiveListId === String(l.id) ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-bold' : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900'}`}
                                    >
                                        <span className="truncate">{l.name}</span>
                                        {l.isShared && <span className="text-[9px] uppercase opacity-70 shrink-0">Partagé</span>}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <div>
                        <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 mb-1.5 flex items-center gap-1">
                            <Flag size={11} /> Priorité
                        </label>
                        <div className="grid grid-cols-3 gap-1 font-mono text-[10px]">
                            {TODO_PRIORITIES.map(p => (
                                <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => setPriority(p.id)}
                                    className={`py-2 rounded-lg border font-bold ${priority === p.id ? p.cls : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                                >
                                    {p.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div>
                        <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 mb-1.5">
                            Statut
                        </label>
                        <div className="grid grid-cols-3 gap-1 font-mono text-[10px]">
                            {TODO_STATUSES.map(st => (
                                <button
                                    key={st.id}
                                    type="button"
                                    onClick={() => setStatus(st.id)}
                                    className={`py-2 rounded-lg border font-bold ${status === st.id ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                                >
                                    {st.label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Échéance & Timeline */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-zinc-50 dark:bg-[#09090b] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                    <div className="space-y-2">
                        <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                            <Calendar size={11} /> Échéance (Deadline)
                        </label>
                        <div className="flex flex-wrap gap-1 font-mono text-[10px]">
                            <button
                                type="button"
                                onClick={() => setDeadline(toLocalISO())}
                                className={`px-2 py-1 rounded border ${deadline === toLocalISO() ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-transparent font-bold' : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                            >
                                Aujourd&apos;hui
                            </button>
                            <button
                                type="button"
                                onClick={() => setDeadline(addDaysISO(1))}
                                className={`px-2 py-1 rounded border ${deadline === addDaysISO(1) ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-transparent font-bold' : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                            >
                                Demain
                            </button>
                            <button
                                type="button"
                                onClick={() => setDeadline(addDaysISO(7))}
                                className={`px-2 py-1 rounded border ${deadline === addDaysISO(7) ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-transparent font-bold' : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                            >
                                +7j
                            </button>
                            {deadline && (
                                <button
                                    type="button"
                                    onClick={() => setDeadline('')}
                                    className="px-2 py-1 rounded text-rose-500"
                                >
                                    Aucune
                                </button>
                            )}
                        </div>
                        <input
                            type="date"
                            value={deadline}
                            onChange={(e) => setDeadline(e.target.value)}
                            className="w-full px-3 py-1.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-mono text-zinc-900 dark:text-white outline-none"
                        />
                    </div>

                    <div className="space-y-2">
                        <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                            <CalendarClock size={11} /> Afficher dans la Timeline
                        </label>
                        <div className="flex flex-wrap gap-1 font-mono text-[10px]">
                            <button
                                type="button"
                                onClick={() => setScheduledDate(toLocalISO())}
                                className={`px-2 py-1 rounded border ${scheduledDate === toLocalISO() ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-transparent font-bold' : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                            >
                                Aujourd&apos;hui
                            </button>
                            {deadline && (
                                <button
                                    type="button"
                                    onClick={() => setScheduledDate(deadline)}
                                    className={`px-2 py-1 rounded border ${scheduledDate === deadline ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-transparent font-bold' : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                                >
                                    = Échéance
                                </button>
                            )}
                            {scheduledDate && (
                                <button
                                    type="button"
                                    onClick={() => setScheduledDate('')}
                                    className="px-2 py-1 rounded text-rose-500"
                                >
                                    Retirer
                                </button>
                            )}
                        </div>
                        <input
                            type="date"
                            value={scheduledDate}
                            onChange={(e) => setScheduledDate(e.target.value)}
                            className="w-full px-3 py-1.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-mono text-zinc-900 dark:text-white outline-none"
                        />
                    </div>
                </div>

                {/* File rapide des tâches actives de cette liste */}
                <div className="space-y-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 block">
                        En attente dans « {selectedListObj?.name} » ({activeListTodos.length})
                    </span>
                    {activeListTodos.length === 0 ? (
                        <p className="text-xs font-mono text-zinc-400 py-2">Aucune tâche en attente dans cette liste.</p>
                    ) : (
                        <div className="space-y-1.5 max-h-44 overflow-y-auto custom-scrollbar">
                            {activeListTodos.map(t => {
                                const pMeta = TODO_PRIORITIES.find(p => p.id === (t.priority || 'medium')) || TODO_PRIORITIES[1];
                                return (
                                    <div
                                        key={t.id}
                                        onClick={() => toggleExistingTodo(t)}
                                        className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 cursor-pointer"
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <Square size={14} className="text-zinc-400 shrink-0" />
                                            <span className="text-xs text-zinc-800 dark:text-zinc-200 truncate">{t.text}</span>
                                        </div>
                                        <div className="flex items-center gap-1.5 shrink-0 font-mono text-[9px]">
                                            {t.deadline && <span className="text-zinc-400">{String(t.deadline).slice(0, 10).split('-').reverse().join('/')}</span>}
                                            <span className={`px-1.5 py-0.5 rounded border font-bold uppercase ${pMeta.cls}`}>
                                                {pMeta.label}
                                            </span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>

            <div className="px-6 py-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-mono text-zinc-400">
                    Ctrl/Cmd + Entrée pour ajouter
                </span>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => saveTodo(true)}
                        className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-mono font-bold text-zinc-700 dark:text-zinc-200 hover:border-zinc-400"
                    >
                        + &amp; continuer
                    </button>
                    <button
                        type="button"
                        onClick={() => saveTodo(false)}
                        className="px-5 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold uppercase hover:opacity-90 flex items-center gap-1.5"
                    >
                        <Plus size={14} /> Ajouter la tâche
                    </button>
                </div>
            </div>
        </div>
    );
}

// ============================================================================
// 3. FOCUS BLOC-NOTES (NOTE STRUCTURÉE + BROUILLON RAPIDE)
// ============================================================================
function NoteFocusModal({ onClose, data, updateData, setView }) {
    const currentUserId = data?.profile?.id;
    const currentEmail = (data?.profile?.email || '').trim().toLowerCase();

    const projectShareIds = new Set(
        (data?.project_shares || [])
            .filter(s => s.user_email?.trim().toLowerCase() === currentEmail)
            .map(s => String(s.project_id))
    );
    const accessibleProjects = (Array.isArray(data?.projects) ? data.projects : [])
        .filter(p => p && (!p.user_id || !currentUserId || p.user_id === currentUserId || projectShareIds.has(String(p.id))))
        .sort((a, b) => (a.title || '').localeCompare(b.title || '', 'fr'));

    const [subMode, setSubMode] = useState('note'); // 'note' | 'scratchpad'
    const [title, setTitle] = useState('');
    const [content, setContent] = useState('');
    const [color, setColor] = useState('bg-gray-100');
    const [linkedProjectId, setLinkedProjectId] = useState('');
    const [isPinned, setIsPinned] = useState(false);
    const [showPreview, setShowPreview] = useState(false);
    const [projectMenuOpen, setProjectMenuOpen] = useState(false);
    const [error, setError] = useState('');
    const [feedback, setFeedback] = useState('');

    // Scratchpad state
    const [mainNote, setMainNote] = useState(data?.mainNote || '');
    const [mainSyncState, setMainSyncState] = useState('idle');
    const [copiedMain, setCopiedMain] = useState(false);

    const latestDataRef = useRef(data);
    useEffect(() => {
        latestDataRef.current = data;
    }, [data]);
    const dirtyMainRef = useRef(false);
    const mainTextRef = useRef(data?.mainNote || '');
    const mainTimerRef = useRef(null);
    const titleRef = useRef(null);
    const contentRef = useRef(null);
    const mainRef = useRef(null);
    const projectMenuRef = useRef(null);

    const flushMain = (isUnmount = false) => {
        if (mainTimerRef.current) {
            clearTimeout(mainTimerRef.current);
            mainTimerRef.current = null;
        }
        if (!dirtyMainRef.current) return;
        dirtyMainRef.current = false;
        const text = mainTextRef.current;
        const latest = latestDataRef.current;
        const baseSettings = { ...(latest?.profile?.settings || {}), ...(latest?.settings || {}) };
        const nextSettings = { ...baseSettings, mainNote: text };
        const nextData = {
            ...latest,
            mainNote: text,
            settings: nextSettings,
            profile: { ...(latest?.profile || {}), settings: nextSettings },
        };
        latestDataRef.current = nextData;
        updateData(nextData);

        if (isUnmount) {
            if (latest?.profile?.id) {
                supabase.from('profiles').update({ settings: nextSettings }).eq('id', latest.profile.id).then(({ error: err }) => {
                    if (err) console.error('Erreur flush brouillon Focus:', err);
                });
            }
            return;
        }
        setMainSyncState('saved');
        setTimeout(() => setMainSyncState(prev => (prev === 'saved' ? 'idle' : prev)), 1500);
    };

    useEffect(() => {
        requestAnimationFrame(() => titleRef.current?.focus());
        const onDocClick = (e) => {
            if (projectMenuRef.current && !projectMenuRef.current.contains(e.target)) {
                setProjectMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', onDocClick);
        return () => {
            document.removeEventListener('mousedown', onDocClick);
            flushMain(true);
        };
    }, []);

    useEffect(() => {
        if (!projectMenuOpen) return;
        const onEsc = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                setProjectMenuOpen(false);
            }
        };
        window.addEventListener('keydown', onEsc, true);
        return () => window.removeEventListener('keydown', onEsc, true);
    }, [projectMenuOpen]);

    const handleMainChange = (val) => {
        setMainNote(val);
        mainTextRef.current = val;
        dirtyMainRef.current = true;
        setMainSyncState('saving');
        if (mainTimerRef.current) clearTimeout(mainTimerRef.current);
        mainTimerRef.current = setTimeout(() => flushMain(false), 700);
    };

    const insertAtCursor = (ref, value, setter, snippet) => {
        const el = ref.current;
        if (!el) {
            setter((value ? `${value}\n` : '') + snippet);
            return;
        }
        const start = el.selectionStart ?? value.length;
        const end = el.selectionEnd ?? value.length;
        const prefix = value.slice(0, start);
        const suffix = value.slice(end);
        const needsNewline = prefix.length > 0 && !prefix.endsWith('\n') && snippet.startsWith('- ');
        const inserted = `${needsNewline ? '\n' : ''}${snippet}`;
        const next = `${prefix}${inserted}${suffix}`;
        setter(next);
        requestAnimationFrame(() => {
            el.focus();
            const pos = prefix.length + inserted.length;
            el.setSelectionRange(pos, pos);
        });
    };

    const selectedProject = accessibleProjects.find(p => String(p.id) === String(linkedProjectId));

    const saveStructuredNote = (keepOpen = false) => {
        setError('');
        setFeedback('');
        if (!title.trim() && !content.trim()) {
            setError('Renseignez un titre ou du contenu.');
            return;
        }
        if (linkedProjectId && !selectedProject) {
            setLinkedProjectId('');
            setError('Le projet partagé sélectionné n’est plus accessible (lien retiré). Vérifiez et enregistrez.');
            return;
        }

        const newNote = {
            id: Date.now(),
            user_id: currentUserId,
            title: title.trim() || 'Note sans titre',
            content,
            color,
            isPinned,
            linkedProjectId: selectedProject ? selectedProject.id : null,
            created_at: new Date().toISOString(),
        };

        const latest = latestDataRef.current;
        const nextData = { ...latest, notes: [newNote, ...(latest?.notes || [])] };
        latestDataRef.current = nextData;
        updateData(nextData, { table: 'notes', action: 'insert', data: mapNoteForDB(newNote, currentUserId) });

        if (keepOpen) {
            setTitle('');
            setContent('');
            setShowPreview(false);
            setFeedback(`Note enregistrée : "${newNote.title}"`);
            requestAnimationFrame(() => titleRef.current?.focus());
        } else {
            onClose();
        }
    };

    const convertMainToNote = () => {
        flushMain(false);
        const raw = mainNote.trim();
        if (!raw) return;
        const lines = raw.split('\n');
        const idx = lines.findIndex(l => l.trim().length > 0);
        const firstLine = idx >= 0 ? lines[idx].trim() : '';
        const rest = idx >= 0 ? lines.slice(idx + 1).join('\n').trim() : '';

        const newNote = {
            id: Date.now(),
            user_id: currentUserId,
            title: firstLine.length <= 70 ? firstLine : 'Note depuis Brouillon',
            content: rest || (firstLine.length > 70 ? raw : ''),
            color: 'bg-gray-100',
            isPinned: false,
            linkedProjectId: null,
            created_at: new Date().toISOString(),
        };

        const latest = latestDataRef.current;
        const nextData = { ...latest, notes: [newNote, ...(latest?.notes || [])] };
        latestDataRef.current = nextData;
        updateData(nextData, { table: 'notes', action: 'insert', data: mapNoteForDB(newNote, currentUserId) });
        setFeedback('Brouillon converti en note.');
    };

    return (
        <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#111113] w-full max-w-2xl max-h-[90vh] rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden"
        >
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white">
                        <StickyNote size={18} />
                    </div>
                    <div>
                        <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
                            Focus Bloc-notes &amp; Capture
                        </h3>
                        <p className="text-[11px] font-mono text-zinc-500">
                            Note structurée, checklist, lien projet ou brouillon instantané
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => { flushMain(true); onClose(); setView('notes'); }}
                        className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-[10px] font-mono font-bold uppercase text-zinc-500 hover:text-zinc-900 dark:hover:text-white flex items-center gap-1"
                    >
                        Bloc-notes <ArrowUpRight size={12} />
                    </button>
                    <button
                        type="button"
                        onClick={() => { flushMain(true); onClose(); }}
                        className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                    >
                        <X size={16} />
                    </button>
                </div>
            </div>

            <div className="p-6 overflow-y-auto custom-scrollbar space-y-4 flex-1">
                <div className="grid grid-cols-2 gap-1 bg-zinc-100 dark:bg-[#09090b] p-1 rounded-lg border border-zinc-200 dark:border-zinc-800 font-mono text-[11px]">
                    <button
                        type="button"
                        onClick={() => { flushMain(false); setSubMode('note'); requestAnimationFrame(() => titleRef.current?.focus()); }}
                        className={`py-1.5 rounded font-bold transition-colors ${subMode === 'note' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                    >
                        Nouvelle Note
                    </button>
                    <button
                        type="button"
                        onClick={() => { setSubMode('scratchpad'); requestAnimationFrame(() => mainRef.current?.focus()); }}
                        className={`py-1.5 rounded font-bold transition-colors ${subMode === 'scratchpad' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                    >
                        Brouillon Rapide
                    </button>
                </div>

                {error && (
                    <div className="px-3.5 py-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-500 text-xs font-mono flex items-center gap-2">
                        <AlertCircle size={14} /> {error}
                    </div>
                )}
                {feedback && (
                    <div className="px-3.5 py-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-500 text-xs font-mono flex items-center gap-2">
                        <CheckCircle2 size={14} /> {feedback}
                    </div>
                )}

                {subMode === 'note' ? (
                    <div className="space-y-4">
                        <div className="flex flex-col sm:flex-row gap-3">
                            <input
                                ref={titleRef}
                                type="text"
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                placeholder="Titre de la note..."
                                className="flex-1 px-3.5 py-2.5 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg font-bold text-sm text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                            />
                            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800">
                                {NOTE_COLORS.map(c => (
                                    <button
                                        key={c.id}
                                        type="button"
                                        onClick={() => setColor(c.id)}
                                        className={`w-5 h-5 rounded-full ${c.dot} transition-transform ${color === c.id ? 'ring-2 ring-offset-2 ring-zinc-900 dark:ring-white dark:ring-offset-[#09090b] scale-110' : 'opacity-65 hover:opacity-100'}`}
                                        title={c.label}
                                    />
                                ))}
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono">
                            <div className="flex flex-wrap items-center gap-1">
                                <button
                                    type="button"
                                    onClick={() => insertAtCursor(contentRef, content, setContent, '- [ ] ')}
                                    className="px-2 py-1 rounded bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400 flex items-center gap-1"
                                >
                                    <CheckSquare size={11} /> Checklist
                                </button>
                                <button
                                    type="button"
                                    onClick={() => insertAtCursor(contentRef, content, setContent, '- ')}
                                    className="px-2 py-1 rounded bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400"
                                >
                                    • Puce
                                </button>
                                <button
                                    type="button"
                                    onClick={() => insertAtCursor(contentRef, content, setContent, '\n---\n')}
                                    className="px-2 py-1 rounded bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400"
                                >
                                    Séparateur
                                </button>
                                <button
                                    type="button"
                                    onClick={() => insertAtCursor(contentRef, content, setContent, `${formatNowStamp()} `)}
                                    className="px-2 py-1 rounded bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400 flex items-center gap-1"
                                >
                                    <Clock size={11} /> Heure
                                </button>
                                <button
                                    type="button"
                                    onClick={() => insertAtCursor(contentRef, content, setContent, '#')}
                                    className="px-2 py-1 rounded bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400 flex items-center gap-1"
                                >
                                    <Hash size={11} /> Tag
                                </button>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowPreview(p => !p)}
                                className={`px-2 py-1 rounded border flex items-center gap-1 ${showPreview ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-transparent' : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                            >
                                {showPreview ? <EyeOff size={11} /> : <Eye size={11} />} Aperçu
                            </button>
                        </div>

                        {showPreview ? (
                            <div className="min-h-[160px] p-4 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 space-y-1.5 text-xs text-zinc-700 dark:text-zinc-300">
                                {(content || '').split('\n').map((line, i) => {
                                    const m = line.match(/^(\s*(?:[-*]\s+)?)\[( |x|X)\]\s+(.*)$/);
                                    if (m) {
                                        const done = m[2].toLowerCase() === 'x';
                                        return (
                                            <div key={i} className="flex items-start gap-2">
                                                {done ? <CheckSquare size={13} className="text-emerald-500 mt-0.5" /> : <Square size={13} className="text-zinc-400 mt-0.5" />}
                                                <span className={done ? 'line-through text-zinc-400' : ''}>{m[3]}</span>
                                            </div>
                                        );
                                    }
                                    if (line.trim() === '---') return <hr key={i} className="border-zinc-200 dark:border-zinc-800 my-1" />;
                                    return <p key={i}>{line || '\u00A0'}</p>;
                                })}
                            </div>
                        ) : (
                            <textarea
                                ref={contentRef}
                                rows={7}
                                value={content}
                                onChange={(e) => setContent(e.target.value)}
                                onKeyDown={(e) => {
                                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                                        e.preventDefault();
                                        saveStructuredNote(false);
                                    }
                                }}
                                placeholder="Votre note... Utilisez '- [ ]' pour des checklists ou '#tag' pour classer."
                                className="w-full px-3.5 py-3 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-sm text-zinc-900 dark:text-zinc-100 outline-none focus:border-zinc-500 resize-y"
                            />
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div ref={projectMenuRef} className="relative">
                                <button
                                    type="button"
                                    onClick={() => setProjectMenuOpen(p => !p)}
                                    className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs font-mono text-zinc-700 dark:text-zinc-200 hover:border-zinc-400 flex items-center gap-2 min-w-[180px] justify-between"
                                >
                                    <span className="flex items-center gap-1.5 truncate max-w-[170px]">
                                        <LinkIcon size={12} className="text-zinc-400 shrink-0" />
                                        {selectedProject ? selectedProject.title : 'Lier à un projet'}
                                    </span>
                                    <ChevronDown size={12} className="text-zinc-400 shrink-0" />
                                </button>
                                {projectMenuOpen && (
                                    <div className="absolute left-0 mt-1 w-64 max-h-48 overflow-y-auto custom-scrollbar z-30 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg shadow-xl p-1 text-xs">
                                        <button
                                            type="button"
                                            onClick={() => { setLinkedProjectId(''); setProjectMenuOpen(false); }}
                                            className={`w-full text-left px-2.5 py-1.5 rounded font-mono ${!linkedProjectId ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-bold' : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900'}`}
                                        >
                                            Aucun projet lié
                                        </button>
                                        {accessibleProjects.map(p => (
                                            <button
                                                key={p.id}
                                                type="button"
                                                onClick={() => { setLinkedProjectId(String(p.id)); setProjectMenuOpen(false); }}
                                                className={`w-full text-left px-2.5 py-1.5 rounded truncate ${String(linkedProjectId) === String(p.id) ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-bold' : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900'}`}
                                            >
                                                {p.title}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <button
                                type="button"
                                onClick={() => setIsPinned(p => !p)}
                                className={`px-3 py-2 rounded-lg border text-xs font-mono flex items-center gap-1.5 transition-colors ${isPinned ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white font-bold' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                            >
                                <Pin size={12} className={isPinned ? 'fill-current' : ''} />
                                Épingler Dashboard
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono">
                            <div className="flex flex-wrap items-center gap-1">
                                <button
                                    type="button"
                                    onClick={() => insertAtCursor(mainRef, mainNote, handleMainChange, '- [ ] ')}
                                    className="px-2 py-1 rounded bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center gap-1"
                                >
                                    <CheckSquare size={11} /> Tâche
                                </button>
                                <button
                                    type="button"
                                    onClick={() => insertAtCursor(mainRef, mainNote, handleMainChange, `${formatNowStamp()} `)}
                                    className="px-2 py-1 rounded bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center gap-1"
                                >
                                    <Clock size={11} /> Heure
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        navigator.clipboard?.writeText(mainNote || '');
                                        setCopiedMain(true);
                                        setTimeout(() => setCopiedMain(false), 1500);
                                    }}
                                    disabled={!mainNote.trim()}
                                    className="px-2 py-1 rounded bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 disabled:opacity-40 flex items-center gap-1"
                                >
                                    {copiedMain ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                                    {copiedMain ? 'Copié' : 'Copier'}
                                </button>
                            </div>
                            <span className={mainSyncState === 'saving' ? 'text-amber-500' : mainSyncState === 'saved' ? 'text-emerald-500' : 'text-zinc-400'}>
                                {mainSyncState === 'saving' ? 'Sync...' : mainSyncState === 'saved' ? 'Sync OK' : 'Auto-save'}
                            </span>
                        </div>

                        <textarea
                            ref={mainRef}
                            rows={10}
                            value={mainNote}
                            onChange={(e) => handleMainChange(e.target.value)}
                            onBlur={() => flushMain(false)}
                            placeholder="Votre brouillon libre synchronisé avec le module Bloc-notes..."
                            className="w-full p-4 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-sm text-zinc-900 dark:text-zinc-100 outline-none focus:border-zinc-500 resize-y leading-relaxed"
                        />

                        <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
                            <span>{mainNote.trim() ? mainNote.trim().split(/\s+/).length : 0} mots · {(mainNote || '').split('\n').length} lignes</span>
                            <button
                                type="button"
                                disabled={!mainNote.trim()}
                                onClick={convertMainToNote}
                                className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-bold disabled:opacity-40"
                            >
                                + Convertir en note
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {subMode === 'note' ? (
                <div className="px-6 py-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-mono text-zinc-400">Ctrl/Cmd + Entrée pour enregistrer</span>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => saveStructuredNote(true)}
                            className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-mono font-bold text-zinc-700 dark:text-zinc-200 hover:border-zinc-400"
                        >
                            + &amp; continuer
                        </button>
                        <button
                            type="button"
                            onClick={() => saveStructuredNote(false)}
                            className="px-5 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold uppercase hover:opacity-90 flex items-center gap-1.5"
                        >
                            <Plus size={14} /> Enregistrer
                        </button>
                    </div>
                </div>
            ) : (
                <div className="px-6 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex justify-end">
                    <button
                        type="button"
                        onClick={() => { flushMain(true); onClose(); }}
                        className="px-5 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold uppercase"
                    >
                        Fermer
                    </button>
                </div>
            )}
        </div>
    );
}

// ============================================================================
// PORTAIL CONTAINER GÉNÉRIQUE
// ============================================================================
export default function DashboardQuickModals({
    activeModal,
    onClose,
    data,
    updateData,
    setView,
    defaultAccountId,
    isPrivacyMode = false,
}) {
    useEffect(() => {
        if (!activeModal) return;
        const onKey = (e) => {
            if (e.key === 'Escape' && !e.defaultPrevented) onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [activeModal, onClose]);

    if (!activeModal) return null;

    return (
        <div
            className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 fade-in"
            onClick={onClose}
        >
            {activeModal === 'finance' && (
                <FinanceFocusModal
                    onClose={onClose}
                    data={data}
                    updateData={updateData}
                    setView={setView}
                    defaultAccountId={defaultAccountId}
                    isPrivacyMode={isPrivacyMode}
                />
            )}
            {activeModal === 'todo' && (
                <TodoFocusModal
                    onClose={onClose}
                    data={data}
                    updateData={updateData}
                    setView={setView}
                />
            )}
            {activeModal === 'note' && (
                <NoteFocusModal
                    onClose={onClose}
                    data={data}
                    updateData={updateData}
                    setView={setView}
                />
            )}
        </div>
    );
}
