import { useMemo, useState } from 'react';
import {
    Repeat, Plus, Pause, Play, Trash2, Check, ArrowRightLeft
} from 'lucide-react';
import {
    getTodayISO,
    toISODate,
    formatEuro,
    resolveCategoryLabel,
    getVisibleAccounts,
    getValidDateForMonth,
    calculateNextOccurrence,
} from '../../utils/budgetEngine';

function normalizeMonthly(amount, periodicity) {
    const m = Number(amount) || 0;
    if (!periodicity) return m;
    const type = periodicity.type || 'months';
    const interval = Math.max(1, parseInt(periodicity.interval, 10) || 1);
    if (type === 'months') return m / interval;
    if (type === 'years') return (m / 12) / interval;
    if (type === 'weeks') return (m * (52 / 12)) / interval;
    if (type === 'days') return (m * (365 / 12)) / interval;
    return m;
}

function formatFrequencyLabel(periodicity, fallbackDay) {
    if (!periodicity) return `TOUS LES MOIS (LE ${fallbackDay || 1})`;
    const intv = periodicity.interval || 1;
    if (periodicity.type === 'months') {
        return intv === 1 ? `TOUS LES MOIS (LE ${periodicity.dayOfMonth || fallbackDay || 1})` : `TOUS LES ${intv} MOIS`;
    }
    if (periodicity.type === 'weeks') return intv === 1 ? 'TOUTES LES SEMAINES' : `TOUTES LES ${intv} SEMAINES`;
    if (periodicity.type === 'days') return intv === 1 ? 'TOUS LES JOURS' : `TOUS LES ${intv} JOURS`;
    if (periodicity.type === 'years') return intv === 1 ? 'TOUS LES ANS' : `TOUS LES ${intv} ANS`;
    return 'TOUS LES MOIS';
}

export default function BudgetRecurringTab({
    accounts,
    recurring,
    budgetConfig,
    onAddRecurring,
    onUpdateRecurringAmount,
    onUpdateRecurringPeriodicity,
    onTogglePauseRecurring,
    onDeleteRecurring,
}) {
    const today = getTodayISO();
    const visibleAccounts = useMemo(
        () => getVisibleAccounts(accounts, budgetConfig.hiddenAccounts),
        [accounts, budgetConfig.hiddenAccounts]
    );

    const [accountFilter, setAccountFilter] = useState('ALL');
    const [statusFilter, setStatusFilter] = useState('ALL'); // ALL | expense | income | transfer | pause
    const [editAmounts, setEditAmounts] = useState({});
    const [editFreqId, setEditFreqId] = useState(null);
    const [editFreqDraft, setEditFreqDraft] = useState({ interval: 1, type: 'months', dayOfMonth: 1 });

    // Formulaire
    const [type, setType] = useState('expense');
    const [accountId, setAccountId] = useState(visibleAccounts[0]?.id || accounts[0]?.id || '');
    const [targetAccountId, setTargetAccountId] = useState(visibleAccounts[1]?.id || visibleAccounts[0]?.id || '');
    const [category, setCategory] = useState(budgetConfig.budgetCategories?.expense?.[0] || 'Autre dépense');
    const [description, setDescription] = useState('');
    const [amount, setAmount] = useState('');
    const [interval, setInterval] = useState(1);
    const [unit, setUnit] = useState('months');
    const [dayOfMonth, setDayOfMonth] = useState(1);
    const [startDate, setStartDate] = useState(today);
    const [endDate, setEndDate] = useState('');

    const effectiveAccountId = visibleAccounts.some(a => String(a.id) === String(accountId))
        ? accountId
        : (visibleAccounts[0]?.id || accounts[0]?.id || '');
    const effectiveTargetAccountId = visibleAccounts.some(a => String(a.id) === String(targetAccountId))
        ? targetAccountId
        : (visibleAccounts.find(a => String(a.id) !== String(effectiveAccountId))?.id || visibleAccounts[0]?.id || '');

    const handleTypeChange = (next) => {
        setType(next);
        const list = next === 'income' ? budgetConfig.budgetCategories?.income : budgetConfig.budgetCategories?.expense;
        if (list?.length) setCategory(list[0]);
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!description.trim() || !amount) return;
        if (type === 'transfer' && String(effectiveAccountId) === String(effectiveTargetAccountId)) {
            alert('Le compte source et le compte destination doivent être différents.');
            return;
        }
        let nextDue = startDate || today;
        const intv = Math.max(1, parseInt(interval, 10) || 1);
        const targetDay = Math.min(31, Math.max(1, parseInt(dayOfMonth, 10) || 1));
        if (unit === 'months') {
            const [y, m] = nextDue.split('-').map(Number);
            let candidate = getValidDateForMonth(y, m - 1, targetDay);
            if (candidate < nextDue) {
                candidate = calculateNextOccurrence(candidate, { type: 'months', interval: 1, dayOfMonth: targetDay });
            }
            nextDue = candidate;
        }
        onAddRecurring({
            type,
            accountId: effectiveAccountId,
            targetAccountId: type === 'transfer' ? effectiveTargetAccountId : null,
            category,
            description: description.trim(),
            amount,
            dayOfMonth: targetDay,
            endDate: endDate || null,
            nextDueDate: `${nextDue}T12:00:00.000Z`,
            periodicity: {
                type: unit,
                interval: intv,
                dayOfMonth: unit === 'months' ? targetDay : null,
            },
        });
        setDescription('');
        setAmount('');
        setEndDate('');
    };

    const computed = useMemo(() => {
        let totalOutMonthly = 0;
        let totalInMonthly = 0;
        let pausedSavingsYearly = 0;
        const visibleIds = new Set(visibleAccounts.map(a => String(a.id)));

        const enriched = (recurring || []).map(r => {
            const meta = budgetConfig.recurringMeta?.[r.id] || {};
            const paused = !!meta.paused;
            const periodicity = meta.periodicity || {
                type: 'months',
                interval: 1,
                dayOfMonth: r.dayOfMonth || r.day_of_month || 1,
            };
            const monthly = normalizeMonthly(r.amount, periodicity);
            const srcId = String(r.accountId || r.account_id || '');
            const dstId = String(r.targetAccountId || r.target_account_id || '');
            return { ...r, paused, periodicity, monthly, srcId, dstId };
        });

        enriched.forEach(r => {
            if (accountFilter === 'ALL') {
                if (visibleIds.size > 0 && !visibleIds.has(r.srcId) && !visibleIds.has(r.dstId)) return;
            } else if (r.srcId !== String(accountFilter) && r.dstId !== String(accountFilter)) {
                return;
            }

            if (r.paused) {
                if (r.type === 'expense' || (r.type === 'transfer' && (accountFilter === 'ALL' || r.srcId === String(accountFilter)))) {
                    pausedSavingsYearly += r.monthly * 12;
                }
                return;
            }

            if (r.type === 'expense') {
                if (accountFilter === 'ALL' || r.srcId === String(accountFilter)) totalOutMonthly += r.monthly;
            } else if (r.type === 'income') {
                if (accountFilter === 'ALL' || r.srcId === String(accountFilter)) totalInMonthly += r.monthly;
            } else if (r.type === 'transfer') {
                if (accountFilter === r.srcId) totalOutMonthly += r.monthly;
                else if (accountFilter === r.dstId) totalInMonthly += r.monthly;
            }
        });

        const filtered = enriched.filter(r => {
            if (accountFilter === 'ALL') {
                if (visibleIds.size > 0 && !visibleIds.has(r.srcId) && !visibleIds.has(r.dstId)) return false;
            } else if (r.srcId !== String(accountFilter) && r.dstId !== String(accountFilter)) {
                return false;
            }
            if (statusFilter === 'expense') return r.type === 'expense' || (r.type === 'transfer' && (accountFilter === 'ALL' || r.srcId === String(accountFilter)));
            if (statusFilter === 'income') return r.type === 'income' || (r.type === 'transfer' && r.dstId === String(accountFilter));
            if (statusFilter === 'transfer') return r.type === 'transfer';
            if (statusFilter === 'pause') return r.paused;
            return true;
        });

        const netAfterFixed = totalInMonthly - totalOutMonthly;
        const engagementRate = totalInMonthly > 0 ? (totalOutMonthly / totalInMonthly) * 100 : 0;

        return { totalOutMonthly, totalInMonthly, netAfterFixed, engagementRate, pausedSavingsYearly, filtered };
    }, [recurring, budgetConfig.recurringMeta, visibleAccounts, accountFilter, statusFilter]);

    const getAccName = (id) => accounts.find(a => String(a.id) === String(id))?.name || 'Compte';

    return (
        <div className="space-y-6">
            {/* Barre supérieure */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-3">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white flex items-center gap-2">
                    <Repeat size={14} /> Cockpit des Charges Fixes & Abonnements
                </span>
                <select
                    value={accountFilter}
                    onChange={(e) => setAccountFilter(e.target.value)}
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold text-zinc-900 dark:text-white outline-none"
                >
                    <option value="ALL">TOUS LES COMPTES ({visibleAccounts.length})</option>
                    {visibleAccounts.map(a => (
                        <option key={a.id} value={a.id}>{a.name.toUpperCase()}</option>
                    ))}
                </select>
            </div>

            {/* 4 KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <p className="text-[10px] font-mono uppercase text-zinc-500">Poids Fixe Mensuel (Sorties)</p>
                    <p className="text-xl font-mono font-bold text-rose-500 mt-1.5">-{formatEuro(computed.totalOutMonthly)} / mois</p>
                </div>
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <p className="text-[10px] font-mono uppercase text-zinc-500">Revenus Fixes Réguliers</p>
                    <p className="text-xl font-mono font-bold text-emerald-500 mt-1.5">+{formatEuro(computed.totalInMonthly)} / mois</p>
                </div>
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <p className="text-[10px] font-mono uppercase text-zinc-500">Reste Après Fixes</p>
                    <p className={`text-xl font-mono font-bold mt-1.5 ${computed.netAfterFixed >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                        {computed.netAfterFixed >= 0 ? '+' : ''}{formatEuro(computed.netAfterFixed)} / mois
                    </p>
                </div>
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <p className="text-[10px] font-mono uppercase text-zinc-500">Taux d'Engagement Fixe</p>
                    <p className={`text-xl font-mono font-bold mt-1.5 ${computed.engagementRate > 60 ? 'text-rose-500' : 'text-zinc-900 dark:text-white'}`}>
                        {computed.engagementRate.toFixed(1)} %
                    </p>
                </div>
            </div>

            {/* Corps principal */}
            <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-6">
                {/* Formulaire ajout */}
                <form onSubmit={handleSubmit} className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-3.5 h-fit">
                    <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white pb-2 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2">
                        <Plus size={14} /> Nouvelle Charge / Abonnement
                    </h4>

                    <div>
                        <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Nature du flux</label>
                        <select value={type} onChange={(e) => handleTypeChange(e.target.value)} className="w-full p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none">
                            <option value="expense">Charge fixe / Abonnement (- Sortie)</option>
                            <option value="income">Revenu fixe régulier (+ Entrée)</option>
                            <option value="transfer">Virement récurrent (Entre comptes)</option>
                        </select>
                    </div>

                    <div>
                        <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">
                            {type === 'transfer' ? 'Compte source' : 'Compte rattaché'}
                        </label>
                        <select value={effectiveAccountId} onChange={(e) => setAccountId(e.target.value)} className="w-full p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none">
                            {visibleAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                        </select>
                    </div>

                    {type === 'transfer' && (
                        <div>
                            <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Compte destination</label>
                            <select value={effectiveTargetAccountId} onChange={(e) => setTargetAccountId(e.target.value)} className="w-full p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none">
                                {visibleAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                            </select>
                        </div>
                    )}

                    <div>
                        <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Catégorie</label>
                        <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none">
                            {((type === 'income' ? budgetConfig.budgetCategories?.income : budgetConfig.budgetCategories?.expense) || []).map(c => (
                                <option key={c} value={c}>{c}</option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Description</label>
                        <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description" required className="w-full p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none" />
                    </div>

                    <div>
                        <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Montant (€)</label>
                        <input type="number" step="0.01" min="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" required className="w-full p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold text-zinc-900 dark:text-white outline-none" />
                    </div>

                    <div className="p-3 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                        <p className="text-[10px] font-mono font-bold uppercase text-zinc-500">Fréquence de prélèvement</p>
                        <div className="flex flex-wrap gap-1">
                            {[
                                { label: '1x / sem.', i: 1, u: 'weeks' },
                                { label: '2 sem.', i: 2, u: 'weeks' },
                                { label: '4 sem.', i: 4, u: 'weeks' },
                                { label: '1 mois', i: 1, u: 'months' },
                                { label: '3 mois', i: 3, u: 'months' },
                                { label: '1 an', i: 1, u: 'years' },
                            ].map(p => {
                                const active = Number(interval) === p.i && unit === p.u;
                                return (
                                    <button
                                        key={p.label}
                                        type="button"
                                        onClick={() => { setInterval(p.i); setUnit(p.u); }}
                                        className={`px-2 py-1 rounded text-[10px] font-mono border ${
                                            active ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-transparent font-bold' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-500'
                                        }`}
                                    >
                                        {p.label}
                                    </button>
                                );
                            })}
                        </div>
                        <div className="flex items-center gap-2 text-xs">
                            <span className="text-[10px] font-mono text-zinc-500">TOUS LES</span>
                            <input type="number" min="1" value={interval} onChange={(e) => setInterval(e.target.value)} className="w-16 p-1.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-center font-mono text-zinc-900 dark:text-white" />
                            <select value={unit} onChange={(e) => setUnit(e.target.value)} className="flex-1 p-1.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white">
                                <option value="months">MOIS</option>
                                <option value="weeks">SEMAINE(S)</option>
                                <option value="days">JOUR(S)</option>
                                <option value="years">ANNÉE(S)</option>
                            </select>
                        </div>

                        {unit === 'months' && (
                            <div>
                                <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Jour du mois (1 à 31)</label>
                                <input type="number" min="1" max="31" value={dayOfMonth} onChange={(e) => setDayOfMonth(e.target.value)} className="w-full p-2 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-900 dark:text-white" />
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Départ</label>
                                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required className="w-full p-1.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-900 dark:text-white" />
                            </div>
                            <div>
                                <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Fin (opt.)</label>
                                <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full p-1.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-900 dark:text-white" />
                            </div>
                        </div>
                    </div>

                    <button type="submit" className="w-full py-2.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black font-mono font-bold text-xs uppercase hover:opacity-90">
                        Enregistrer
                    </button>
                </form>

                {/* Liste + économies */}
                <div className="space-y-4">
                    <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5">
                        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                            <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
                                Charges Fixes & Abonnements
                            </h4>
                            <div className="flex flex-wrap gap-1.5">
                                {[
                                    { id: 'ALL', label: 'Tout' },
                                    { id: 'expense', label: 'Sorties' },
                                    { id: 'income', label: 'Revenus' },
                                    { id: 'transfer', label: 'Virements' },
                                    { id: 'pause', label: 'En pause' },
                                ].map(f => (
                                    <button
                                        key={f.id}
                                        type="button"
                                        onClick={() => setStatusFilter(f.id)}
                                        className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold uppercase border ${
                                            statusFilter === f.id
                                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white'
                                                : 'bg-white dark:bg-[#111113] text-zinc-500 border-zinc-200 dark:border-zinc-800'
                                        }`}
                                    >
                                        {f.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {computed.filtered.length === 0 ? (
                            <p className="text-xs text-zinc-500 text-center py-8">Aucune charge fixe enregistrée.</p>
                        ) : (
                            <div className="space-y-2.5">
                                {computed.filtered.map(item => {
                                    const draftAmt = editAmounts[item.id] !== undefined ? editAmounts[item.id] : String(item.amount);
                                    const isTransfer = item.type === 'transfer';
                                    return (
                                        <div
                                            key={item.id}
                                            className={`bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 ${item.paused ? 'opacity-60' : ''}`}
                                        >
                                            <div className="min-w-0 flex-1">
                                                <div className="flex flex-wrap items-center gap-2 mb-1">
                                                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border ${
                                                        isTransfer ? 'border-sky-500/40 text-sky-400' : item.type === 'income' ? 'border-emerald-500/40 text-emerald-500' : 'border-rose-500/40 text-rose-500'
                                                    }`}>
                                                        {isTransfer ? 'VIREMENT' : item.type === 'income' ? 'REVENU' : 'SORTIE'}
                                                    </span>
                                                    <span className="text-sm font-bold text-zinc-900 dark:text-white">{item.description}</span>
                                                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border ${
                                                        item.paused ? 'border-amber-500/50 text-amber-400' : 'border-emerald-500/40 text-emerald-500'
                                                    }`}>
                                                        {item.paused ? 'EN PAUSE' : 'ACTIF'}
                                                    </span>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-zinc-500">
                                                    <span>{resolveCategoryLabel(item.category, item.type)}</span>
                                                    <span>•</span>
                                                    <span>
                                                        {isTransfer ? (
                                                            <span className="inline-flex items-center gap-1 text-sky-400">
                                                                {getAccName(item.srcId)} <ArrowRightLeft size={10} /> {getAccName(item.dstId)}
                                                            </span>
                                                        ) : getAccName(item.srcId)}
                                                    </span>
                                                    <span>•</span>
                                                    {editFreqId === item.id ? (
                                                        <span className="inline-flex items-center gap-1" onClick={e => e.stopPropagation()}>
                                                            <input
                                                                type="number"
                                                                min="1"
                                                                value={editFreqDraft.interval}
                                                                onChange={(e) => setEditFreqDraft(d => ({ ...d, interval: e.target.value }))}
                                                                className="w-12 px-1 py-0.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-white text-center"
                                                            />
                                                            <select
                                                                value={editFreqDraft.type}
                                                                onChange={(e) => setEditFreqDraft(d => ({ ...d, type: e.target.value }))}
                                                                className="px-1.5 py-0.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-white"
                                                            >
                                                                <option value="months">MOIS</option>
                                                                <option value="weeks">SEM.</option>
                                                                <option value="days">JOURS</option>
                                                                <option value="years">ANS</option>
                                                            </select>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    onUpdateRecurringPeriodicity?.(item.id, {
                                                                        type: editFreqDraft.type,
                                                                        interval: Math.max(1, parseInt(editFreqDraft.interval, 10) || 1),
                                                                        dayOfMonth: editFreqDraft.type === 'months' ? (item.periodicity?.dayOfMonth || 1) : null,
                                                                    });
                                                                    setEditFreqId(null);
                                                                }}
                                                                className="px-1.5 py-0.5 rounded bg-emerald-500 text-black font-bold"
                                                            >
                                                                OK
                                                            </button>
                                                        </span>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setEditFreqId(item.id);
                                                                setEditFreqDraft({
                                                                    interval: item.periodicity?.interval || 1,
                                                                    type: item.periodicity?.type || 'months',
                                                                    dayOfMonth: item.periodicity?.dayOfMonth || 1,
                                                                });
                                                            }}
                                                            className="underline decoration-dotted hover:text-zinc-900 dark:hover:text-white"
                                                            title="Modifier la fréquence"
                                                        >
                                                            {formatFrequencyLabel(item.periodicity, item.dayOfMonth || item.day_of_month)}
                                                        </button>
                                                    )}
                                                    <span>•</span>
                                                    <span>Prochaine : {toISODate(item.nextDueDate || item.next_due_date)}</span>
                                                </div>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                                                <div className="flex items-center gap-1">
                                                    <input
                                                        type="number"
                                                        step="0.01"
                                                        min="0.01"
                                                        value={draftAmt}
                                                        onChange={(e) => setEditAmounts(prev => ({ ...prev, [item.id]: e.target.value }))}
                                                        className="w-20 px-2 py-1 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold text-zinc-900 dark:text-white"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => onUpdateRecurringAmount(item.id, draftAmt)}
                                                        className="p-1.5 rounded border border-emerald-500/40 text-emerald-500 hover:bg-emerald-500 hover:text-black"
                                                        title="Mettre à jour le montant"
                                                    >
                                                        <Check size={12} />
                                                    </button>
                                                </div>

                                                <span className={`text-xs font-mono font-bold min-w-[100px] text-right ${
                                                    isTransfer ? 'text-sky-400' : item.type === 'income' ? 'text-emerald-500' : 'text-rose-500'
                                                }`}>
                                                    {isTransfer ? '⇄ ' : item.type === 'income' ? '+' : '-'}{formatEuro(item.monthly)}/mois
                                                </span>

                                                <button
                                                    type="button"
                                                    onClick={() => onTogglePauseRecurring(item.id)}
                                                    className={`px-2.5 py-1 rounded border text-[10px] font-mono font-bold flex items-center gap-1 ${
                                                        item.paused
                                                            ? 'border-emerald-500/50 text-emerald-500 hover:bg-emerald-500 hover:text-black'
                                                            : 'border-amber-500/50 text-amber-400 hover:bg-amber-500 hover:text-black'
                                                    }`}
                                                >
                                                    {item.paused ? <><Play size={10} /> RÉACTIVER</> : <><Pause size={10} /> PAUSE</>}
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() => onDeleteRecurring(item.id)}
                                                    className="p-1.5 rounded border border-rose-500/40 text-rose-500 hover:bg-rose-500 hover:text-white"
                                                    title="Supprimer"
                                                >
                                                    <Trash2 size={12} />
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Économies réalisées par les suspensions */}
                    <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-mono text-zinc-500 uppercase">Total économisé par les suspensions :</span>
                        <span className="text-lg font-mono font-bold text-emerald-500">{formatEuro(computed.pausedSavingsYearly)} / an</span>
                    </div>
                </div>
            </div>
        </div>
    );
}
