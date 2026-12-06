import { useMemo, useState } from 'react';
import {
    Search, Plus, Trash2, Archive, ArrowRightLeft, CalendarClock, Check, X, Tag
} from 'lucide-react';
import {
    formatEuro,
    extractTags,
    stripTags,
    isTransferTx,
    resolveCategoryLabel,
    getVisibleAccounts,
    toISODate,
    getTodayISO,
    getValidDateForMonth,
    calculateNextOccurrence,
} from '../../utils/budgetEngine';

const FREQ_PRESETS = [
    { label: '1x / semaine', interval: 1, unit: 'weeks' },
    { label: 'Toutes les 2 sem.', interval: 2, unit: 'weeks' },
    { label: 'Toutes les 4 sem.', interval: 4, unit: 'weeks' },
    { label: 'Tous les mois', interval: 1, unit: 'months' },
    { label: 'Tous les 3 mois', interval: 3, unit: 'months' },
    { label: 'Tous les ans', interval: 1, unit: 'years' },
];

export default function BudgetTransactionsTab({
    accounts,
    transactions,
    scheduled,
    budgetConfig,
    initialTagFilter,
    onClearTagFilter,
    onAddTransaction,
    onAddScheduled,
    onAddRecurring,
    onDeleteTransaction,
    onArchiveTransaction,
    onDeleteScheduled,
    onValidateScheduled,
}) {
    const visibleAccounts = useMemo(
        () => getVisibleAccounts(accounts, budgetConfig.hiddenAccounts),
        [accounts, budgetConfig.hiddenAccounts]
    );

    // Filtres
    const [searchText, setSearchText] = useState(initialTagFilter || '');
    const [accountFilter, setAccountFilter] = useState('ALL');
    const [typeFilter, setTypeFilter] = useState('ALL');
    const [categoryFilter, setCategoryFilter] = useState('ALL');
    const [showArchived, setShowArchived] = useState(false);

    // Formulaire rapide (Ponctuelle ou Récurrente)
    const [mode, setMode] = useState('single'); // 'single' | 'recurring'
    const [txType, setTxType] = useState('expense'); // 'expense' | 'income' | 'transfer'
    const [accountId, setAccountId] = useState(visibleAccounts[0]?.id || accounts[0]?.id || '');
    const [targetAccountId, setTargetAccountId] = useState(visibleAccounts[1]?.id || visibleAccounts[0]?.id || '');
    const [category, setCategory] = useState(budgetConfig.budgetCategories?.expense?.[0] || 'Autre dépense');
    const [description, setDescription] = useState('');
    const [amount, setAmount] = useState('');
    const [date, setDate] = useState(getTodayISO());
    const [recurInterval, setRecurInterval] = useState(1);
    const [recurUnit, setRecurUnit] = useState('months');
    const [recurDay, setRecurDay] = useState(1);
    const [recurEndDate, setRecurEndDate] = useState('');

    const effectiveAccountId = visibleAccounts.some(a => String(a.id) === String(accountId))
        ? accountId
        : (visibleAccounts[0]?.id || accounts[0]?.id || '');
    const effectiveTargetAccountId = visibleAccounts.some(a => String(a.id) === String(targetAccountId))
        ? targetAccountId
        : (visibleAccounts.find(a => String(a.id) !== String(effectiveAccountId))?.id || visibleAccounts[0]?.id || '');
    const isFutureSingleDate = mode === 'single' && date > getTodayISO();

    const activeCategories = txType === 'income'
        ? (budgetConfig.budgetCategories?.income || [])
        : (budgetConfig.budgetCategories?.expense || []);

    const handleTypeChange = (nextType) => {
        setTxType(nextType);
        const list = nextType === 'income'
            ? (budgetConfig.budgetCategories?.income || [])
            : (budgetConfig.budgetCategories?.expense || []);
        if (list.length > 0) setCategory(list[0]);
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!amount || !description.trim()) return;
        if (mode === 'single') {
            const payload = {
                type: txType,
                accountId: effectiveAccountId,
                targetAccountId: effectiveTargetAccountId,
                category,
                description: description.trim(),
                amount,
                date,
            };
            if (isFutureSingleDate) {
                onAddScheduled(payload);
            } else {
                onAddTransaction(payload);
            }
        } else if (mode === 'recurring' && onAddRecurring) {
            if (txType === 'transfer' && String(effectiveAccountId) === String(effectiveTargetAccountId)) {
                alert('Le compte source et le compte destination doivent être différents.');
                return;
            }
            let nextDue = date || getTodayISO();
            const intv = Math.max(1, parseInt(recurInterval, 10) || 1);
            const targetDay = Math.min(31, Math.max(1, parseInt(recurDay, 10) || 1));
            if (recurUnit === 'months') {
                const [y, m] = nextDue.split('-').map(Number);
                let candidate = getValidDateForMonth(y, m - 1, targetDay);
                if (candidate < nextDue) {
                    candidate = calculateNextOccurrence(candidate, { type: 'months', interval: 1, dayOfMonth: targetDay });
                }
                nextDue = candidate;
            }
            onAddRecurring({
                type: txType,
                accountId: effectiveAccountId,
                targetAccountId: txType === 'transfer' ? effectiveTargetAccountId : null,
                category,
                description: description.trim(),
                amount,
                dayOfMonth: targetDay,
                endDate: recurEndDate || null,
                nextDueDate: `${nextDue}T12:00:00.000Z`,
                periodicity: {
                    type: recurUnit,
                    interval: intv,
                    dayOfMonth: recurUnit === 'months' ? targetDay : null,
                },
            });
            setRecurEndDate('');
        }
        setDescription('');
        setAmount('');
    };

    // Synchroniser si un #tag est cliqué depuis le Dashboard
    const effectiveSearch = initialTagFilter || searchText;

    const allCategoriesForFilter = useMemo(() => {
        const set = new Set([
            ...(budgetConfig.budgetCategories?.expense || []),
            ...(budgetConfig.budgetCategories?.income || []),
        ]);
        (transactions || []).forEach(t => set.add(resolveCategoryLabel(t.category, t.type)));
        return Array.from(set).sort((a, b) => a.localeCompare(b));
    }, [budgetConfig.budgetCategories, transactions]);

    const filteredTransactions = useMemo(() => {
        const q = effectiveSearch.trim().toLowerCase();
        const visibleIds = new Set(visibleAccounts.map(a => String(a.id)));
        return (transactions || [])
            .filter(t => {
                if (!showArchived && t.archived) return false;
                const accId = String(t.accountId || t.account_id || '');
                if (accountFilter === 'ALL') {
                    if (visibleIds.size > 0 && !visibleIds.has(accId)) return false;
                } else if (accId !== String(accountFilter)) {
                    return false;
                }
                if (typeFilter === 'transfer' && !isTransferTx(t)) return false;
                if (typeFilter === 'expense' && (t.type !== 'expense' || isTransferTx(t))) return false;
                if (typeFilter === 'income' && (t.type !== 'income' || isTransferTx(t))) return false;

                const resolvedCat = resolveCategoryLabel(t.category, t.type);
                if (categoryFilter !== 'ALL' && resolvedCat !== categoryFilter) return false;

                if (q) {
                    const hay = `${t.description || ''} ${resolvedCat}`.toLowerCase();
                    if (!hay.includes(q)) return false;
                }
                return true;
            })
            .sort((a, b) => toISODate(b.date).localeCompare(toISODate(a.date)));
    }, [transactions, visibleAccounts, showArchived, accountFilter, typeFilter, categoryFilter, effectiveSearch]);

    const pendingScheduled = useMemo(
        () => (scheduled || [])
            .filter(s => s.status === 'pending')
            .sort((a, b) => toISODate(a.date).localeCompare(toISODate(b.date))),
        [scheduled]
    );

    const getAccountName = (id) => accounts.find(a => String(a.id) === String(id))?.name || 'Compte';

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Colonne gauche : Saisie rapide */}
                <form onSubmit={handleSubmit} className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4 h-fit">
                    <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
                        <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white flex items-center gap-2">
                            <Plus size={14} /> Nouvelle opération
                        </h3>
                        <div className="flex gap-1 bg-zinc-200 dark:bg-zinc-900 p-0.5 rounded-lg text-[10px] font-mono font-bold">
                            <button
                                type="button"
                                onClick={() => setMode('single')}
                                className={`px-2.5 py-1 rounded ${mode === 'single' ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white' : 'text-zinc-500'}`}
                            >
                                PONCTUELLE
                            </button>
                            <button
                                type="button"
                                onClick={() => setMode('recurring')}
                                className={`px-2.5 py-1 rounded ${mode === 'recurring' ? 'bg-purple-500 text-white' : 'text-zinc-500'}`}
                            >
                                RÉCURRENTE
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                        {[
                            { id: 'expense', label: 'Dépense', active: 'bg-rose-500 text-white border-rose-500' },
                            { id: 'income', label: 'Revenu', active: 'bg-emerald-500 text-black border-emerald-500' },
                            { id: 'transfer', label: 'Virement', active: 'bg-sky-500 text-black border-sky-500' },
                        ].map(opt => (
                            <button
                                key={opt.id}
                                type="button"
                                onClick={() => handleTypeChange(opt.id)}
                                className={`py-2 rounded-lg text-xs font-mono font-bold border transition-colors ${
                                    txType === opt.id
                                        ? opt.active
                                        : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500'
                                }`}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>

                    <div>
                        <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">
                            {txType === 'transfer' ? 'Compte source' : 'Compte'}
                        </label>
                        <select
                            value={effectiveAccountId}
                            onChange={(e) => setAccountId(e.target.value)}
                            className="w-full p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none"
                        >
                            {visibleAccounts.map(a => (
                                <option key={a.id} value={a.id}>{a.name}</option>
                            ))}
                        </select>
                    </div>

                    {txType === 'transfer' && (
                        <div>
                            <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Compte destination</label>
                            <select
                                value={effectiveTargetAccountId}
                                onChange={(e) => setTargetAccountId(e.target.value)}
                                className="w-full p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none"
                            >
                                {visibleAccounts.map(a => (
                                    <option key={a.id} value={a.id}>{a.name}</option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div>
                        <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Catégorie</label>
                        <select
                            value={category}
                            onChange={(e) => setCategory(e.target.value)}
                            className="w-full p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none"
                        >
                            {activeCategories.map(c => (
                                <option key={c} value={c}>{c}</option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">
                            Description (astuce : ajoutez #tag)
                        </label>
                        <input
                            type="text"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="Description (#tag optionnel)"
                            required
                            className="w-full p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none"
                        />
                    </div>

                    <div className={mode === 'recurring' ? '' : 'grid grid-cols-2 gap-3'}>
                        <div>
                            <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Montant (€)</label>
                            <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                value={amount}
                                onChange={(e) => setAmount(e.target.value)}
                                placeholder="0.00"
                                required
                                className="w-full p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold text-zinc-900 dark:text-white outline-none"
                            />
                        </div>
                        {mode !== 'recurring' && (
                            <div>
                                <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Date</label>
                                <input
                                    type="date"
                                    value={date}
                                    onChange={(e) => setDate(e.target.value)}
                                    required
                                    className="w-full p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-900 dark:text-white outline-none"
                                />
                            </div>
                        )}
                    </div>

                    {mode === 'recurring' && (
                        <div className="p-3 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                            <p className="text-[10px] font-mono font-bold uppercase text-zinc-500">Fréquence</p>
                            <div className="flex flex-wrap gap-1">
                                {FREQ_PRESETS.map(p => {
                                    const active = Number(recurInterval) === p.interval && recurUnit === p.unit;
                                    return (
                                        <button
                                            key={p.label}
                                            type="button"
                                            onClick={() => { setRecurInterval(p.interval); setRecurUnit(p.unit); }}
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
                                <input type="number" min="1" value={recurInterval} onChange={(e) => setRecurInterval(e.target.value)} className="w-16 p-1.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-center font-mono text-zinc-900 dark:text-white" />
                                <select value={recurUnit} onChange={(e) => setRecurUnit(e.target.value)} className="flex-1 p-1.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white">
                                    <option value="months">MOIS</option>
                                    <option value="weeks">SEMAINE(S)</option>
                                    <option value="days">JOUR(S)</option>
                                    <option value="years">ANNÉE(S)</option>
                                </select>
                            </div>
                            {recurUnit === 'months' && (
                                <div>
                                    <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Jour du mois (1 à 31)</label>
                                    <input type="number" min="1" max="31" value={recurDay} onChange={(e) => setRecurDay(e.target.value)} className="w-full p-2 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-900 dark:text-white" />
                                </div>
                            )}
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Date de début</label>
                                    <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required className="w-full p-1.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-900 dark:text-white" />
                                </div>
                                <div>
                                    <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Date de fin (opt.)</label>
                                    <input type="date" value={recurEndDate} onChange={(e) => setRecurEndDate(e.target.value)} className="w-full p-1.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-900 dark:text-white" />
                                </div>
                            </div>
                        </div>
                    )}

                    {isFutureSingleDate && (
                        <div className="px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] font-mono text-amber-400 flex items-center gap-2">
                            <CalendarClock size={13} className="shrink-0" />
                            <span>Date future : enregistrée en paiement planifié pour le {date}.</span>
                        </div>
                    )}

                    <button
                        type="submit"
                        className={`w-full py-2.5 rounded-lg font-mono font-bold text-xs uppercase hover:opacity-90 transition-opacity ${
                            isFutureSingleDate
                                ? 'bg-amber-500 text-black'
                                : 'bg-zinc-900 dark:bg-white text-white dark:text-black'
                        }`}
                    >
                        {mode === 'recurring' ? 'Créer la récurrence' : isFutureSingleDate ? 'Planifier l’opération' : 'Enregistrer la transaction'}
                    </button>
                </form>

                {/* Colonne droite : Filtres + Échéances planifiées + Historique */}
                <div className="lg:col-span-2 space-y-6">
                    {/* Planifiés en attente */}
                    {pendingScheduled.length > 0 && (
                        <div className="bg-zinc-50 dark:bg-[#09090b] border border-amber-500/40 rounded-xl p-4">
                            <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-400 flex items-center gap-2 mb-3">
                                <CalendarClock size={14} /> Paiements planifiés à venir ({pendingScheduled.length})
                            </h4>
                            <div className="space-y-2 max-h-48 overflow-y-auto">
                                {pendingScheduled.map(s => (
                                    <div key={s.id} className="flex items-center justify-between gap-3 p-2.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs">
                                        <div className="min-w-0">
                                            <span className="font-mono text-amber-400 mr-2">{toISODate(s.date)}</span>
                                            <span className="font-semibold text-zinc-900 dark:text-white">{s.description}</span>
                                            <span className="text-zinc-500 ml-2">({getAccountName(s.accountId || s.account_id)})</span>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            <span className={`font-mono font-bold ${s.type === 'income' ? 'text-emerald-500' : s.type === 'transfer' ? 'text-sky-400' : 'text-rose-500'}`}>
                                                {s.type === 'income' ? '+' : s.type === 'transfer' ? '⇄ ' : '-'}{formatEuro(s.amount)}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => onValidateScheduled(s)}
                                                className="px-2 py-1 rounded border border-emerald-500/40 text-emerald-500 hover:bg-emerald-500 hover:text-black text-[10px] font-mono font-bold"
                                                title="Valider maintenant"
                                            >
                                                <Check size={11} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => onDeleteScheduled(s.id)}
                                                className="p-1 text-zinc-400 hover:text-rose-500"
                                            >
                                                <Trash2 size={13} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Cockpit de filtres */}
                    <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                            <div className="relative">
                                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                                <input
                                    type="text"
                                    value={effectiveSearch}
                                    onChange={(e) => {
                                        if (initialTagFilter) onClearTagFilter();
                                        setSearchText(e.target.value);
                                    }}
                                    placeholder="Rechercher ou #tag..."
                                    className="w-full pl-8 pr-7 py-2 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none"
                                />
                                {effectiveSearch && (
                                    <button
                                        type="button"
                                        onClick={() => { setSearchText(''); onClearTagFilter(); }}
                                        className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                                    >
                                        <X size={12} />
                                    </button>
                                )}
                            </div>

                            <select
                                value={accountFilter}
                                onChange={(e) => setAccountFilter(e.target.value)}
                                className="p-2 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none"
                            >
                                <option value="ALL">Tous les comptes</option>
                                {visibleAccounts.map(a => (
                                    <option key={a.id} value={a.id}>{a.name}</option>
                                ))}
                            </select>

                            <select
                                value={typeFilter}
                                onChange={(e) => setTypeFilter(e.target.value)}
                                className="p-2 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none"
                            >
                                <option value="ALL">Tous les types</option>
                                <option value="expense">Dépenses (-)</option>
                                <option value="income">Revenus (+)</option>
                                <option value="transfer">Virements (⇄)</option>
                            </select>

                            <select
                                value={categoryFilter}
                                onChange={(e) => setCategoryFilter(e.target.value)}
                                className="p-2 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none"
                            >
                                <option value="ALL">Toutes catégories</option>
                                {allCategoriesForFilter.map(c => (
                                    <option key={c} value={c}>{c}</option>
                                ))}
                            </select>
                        </div>

                        <div className="flex items-center justify-between text-[11px] font-mono text-zinc-500">
                            <span>{filteredTransactions.length} opération(s) affichée(s)</span>
                            <label className="flex items-center gap-1.5 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={showArchived}
                                    onChange={(e) => setShowArchived(e.target.checked)}
                                    className="accent-zinc-500"
                                />
                                Afficher archivées
                            </label>
                        </div>
                    </div>

                    {/* Liste des transactions */}
                    <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
                        {filteredTransactions.length === 0 ? (
                            <p className="text-xs text-zinc-500 text-center py-10">Aucune transaction ne correspond à ces critères.</p>
                        ) : (
                            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 max-h-[540px] overflow-y-auto">
                                {filteredTransactions.map(t => {
                                    const tags = extractTags(t.description);
                                    const cleanDesc = stripTags(t.description) || t.description || '—';
                                    const transfer = isTransferTx(t);
                                    const catLabel = resolveCategoryLabel(t.category, t.type);
                                    return (
                                        <div key={t.id} className={`flex items-center justify-between gap-3 px-4 py-3 text-xs hover:bg-zinc-100/60 dark:hover:bg-zinc-900/50 transition-colors ${t.archived ? 'opacity-50' : ''}`}>
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-2 mb-0.5">
                                                    <span className="font-mono text-[11px] text-zinc-500">{toISODate(t.date)}</span>
                                                    <span className="px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-[10px] font-mono">
                                                        {getAccountName(t.accountId || t.account_id)}
                                                    </span>
                                                    <span className="text-[11px] text-zinc-500">{catLabel}</span>
                                                    {transfer && (
                                                        <span className="px-1.5 py-0.5 rounded border border-sky-500/40 text-sky-400 text-[9px] font-mono flex items-center gap-0.5">
                                                            <ArrowRightLeft size={9} /> VIR
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span className="font-semibold text-zinc-900 dark:text-white">{cleanDesc}</span>
                                                    {tags.map(tag => (
                                                        <button
                                                            key={tag}
                                                            type="button"
                                                            onClick={() => setSearchText(tag)}
                                                            className="px-1.5 py-0.5 rounded bg-sky-500/10 border border-sky-500/30 text-sky-400 hover:bg-sky-500/20 text-[10px] font-mono font-bold flex items-center gap-0.5"
                                                        >
                                                            <Tag size={9} /> {tag.replace(/^#/, '')}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2.5 shrink-0">
                                                <span className={`font-mono font-bold text-sm ${t.type === 'income' ? 'text-emerald-500' : 'text-rose-500'}`}>
                                                    {t.type === 'income' ? '+' : '-'}{formatEuro(t.amount)}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => onArchiveTransaction(t.id)}
                                                    className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                                    title={t.archived ? 'Désarchiver' : 'Archiver'}
                                                >
                                                    <Archive size={13} />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => onDeleteTransaction(t.id)}
                                                    className="p-1 text-zinc-400 hover:text-rose-500"
                                                    title="Supprimer"
                                                >
                                                    <Trash2 size={13} />
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
