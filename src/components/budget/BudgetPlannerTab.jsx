import { useMemo, useState } from 'react';
import {
    Plus, ChevronUp, ChevronDown, Trash2, CheckCircle2, ShieldCheck, ArrowRight
} from 'lucide-react';
import {
    getTodayISO,
    addDaysISO,
    formatEuro,
    getVisibleAccounts,
    calculateAccountBalance,
    getSimulatedFutureFlows,
    loadWhatIfSimulation,
    getAllWhatIfFlows,
} from '../../utils/budgetEngine';

export default function BudgetPlannerTab({
    accounts,
    transactions,
    scheduled,
    recurring,
    plannerItems,
    safetyBases,
    budgetConfig,
    plannerCategories,
    onUpdateSettings,
    onSaveSafetyBase,
    onAddPlannerItem,
    onDeletePlannerItem,
    onBuyPlannerItem,
    onNavigateTab,
}) {
    const today = getTodayISO();
    const visibleAccounts = useMemo(
        () => getVisibleAccounts(accounts, budgetConfig.hiddenAccounts),
        [accounts, budgetConfig.hiddenAccounts]
    );

    const [accountFilter, setAccountFilter] = useState('ALL');
    const [name, setName] = useState('');
    const [cost, setCost] = useState('');
    const [targetAccountId, setTargetAccountId] = useState(visibleAccounts[0]?.id || accounts[0]?.id || '');
    const [category, setCategory] = useState(budgetConfig.budgetCategories?.expense?.[0] || 'Autre dépense');

    const [safetyAccId, setSafetyAccId] = useState(visibleAccounts[0]?.id || accounts[0]?.id || '');
    const [safetyInput, setSafetyInput] = useState(() => {
        const id = visibleAccounts[0]?.id || accounts[0]?.id || '';
        const v = Number(safetyBases?.[id]) || 0;
        return v === 0 ? '' : String(v);
    });

    const sim = useMemo(() => loadWhatIfSimulation(), []);
    const hasSimulation = (sim.chocs?.length || 0) > 0 || (sim.vars?.length || 0) > 0;
    const [includeSim, setIncludeSim] = useState(() => {
        const saved = localStorage.getItem('alife_plan_whatif');
        if (saved === null) return hasSimulation;
        return saved === 'true';
    });

    const toggleSim = (checked) => {
        setIncludeSim(checked);
        localStorage.setItem('alife_plan_whatif', checked ? 'true' : 'false');
    };

    const mode = budgetConfig.plannerMode || 'cas_par_cas';
    const setMode = (nextMode) => onUpdateSettings({ plannerMode: nextMode });

    // Ordonner les projets selon plannerOrder
    const orderedItems = useMemo(() => {
        const order = budgetConfig.plannerOrder || [];
        const items = [...(plannerItems || [])];
        items.sort((a, b) => {
            const ia = order.indexOf(String(a.id));
            const ib = order.indexOf(String(b.id));
            if (ia === -1 && ib === -1) return 0;
            if (ia === -1) return 1;
            if (ib === -1) return -1;
            return ia - ib;
        });
        return accountFilter === 'ALL'
            ? items
            : items.filter(i => String(i.targetAccountId || i.target_account_id) === String(accountFilter));
    }, [plannerItems, budgetConfig.plannerOrder, accountFilter]);

    const moveItem = (id, direction) => {
        const allIds = orderedItems.map(i => String(i.id));
        const idx = allIds.indexOf(String(id));
        const targetIdx = idx + direction;
        if (idx === -1 || targetIdx < 0 || targetIdx >= allIds.length) return;
        const copy = [...allIds];
        [copy[idx], copy[targetIdx]] = [copy[targetIdx], copy[idx]];
        onUpdateSettings({ plannerOrder: copy });
    };

    // Disponibilité hors sécurité par compte
    const availableByAccount = useMemo(() => {
        const map = {};
        visibleAccounts.forEach(acc => {
            const bal = calculateAccountBalance(transactions, acc.id, today);
            const secu = Number(safetyBases?.[acc.id]) || 0;
            map[acc.id] = Math.max(0, Math.round((bal - secu) * 100) / 100);
        });
        return map;
    }, [visibleAccounts, transactions, safetyBases, today]);

    // Estimation de la date d'achat (jusqu'à 730 jours)
    const estimatePurchaseDate = (accId, targetCost, cumulatedBefore, withSim) => {
        const baseSecu = Number(safetyBases?.[accId]) || 0;
        const realBal = calculateAccountBalance(transactions, accId, today);
        let initBal = realBal;

        if (withSim) {
            (sim.chocs || []).forEach(c => {
                if (c.date <= today && (!c.accountId || c.accountId === 'ALL' || String(c.accountId) === String(accId))) {
                    initBal += Number(c.amount) || 0;
                }
            });
            (sim.vars || []).forEach(v => {
                if (v.debut <= today && (!v.accountId || v.accountId === 'ALL' || String(v.accountId) === String(accId))) {
                    initBal += Number(v.amount) || 0;
                }
            });
        }

        const required = baseSecu + cumulatedBefore + targetCost;
        if (initBal >= required) {
            return { reached: true, immediate: true, date: null, days: 0, text: '[FINANCEMENT DISPONIBLE MAINTENANT]' };
        }

        const horizon = 730;
        const endISO = addDaysISO(today, horizon);
        const future = getSimulatedFutureFlows(scheduled, recurring, budgetConfig.recurringMeta, accounts, budgetConfig.hiddenAccounts, addDaysISO(today, 1), endISO, accId);
        const fluxMap = {};
        future.forEach(f => { fluxMap[f.date] = (fluxMap[f.date] || 0) + f.impact; });

        if (withSim) {
            getAllWhatIfFlows(sim.chocs, sim.vars, addDaysISO(today, 1), endISO, accId).forEach(fs => {
                fluxMap[fs.date] = (fluxMap[fs.date] || 0) + (Number(fs.amount) || 0);
            });
        }

        let cur = initBal;
        let totalNet = 0;
        for (let i = 1; i <= horizon; i++) {
            const dISO = addDaysISO(today, i);
            const delta = fluxMap[dISO] || 0;
            cur += delta;
            totalNet += delta;
            if (cur >= required) {
                return { reached: true, immediate: false, date: dISO, days: i, text: `DATE ESTIMÉE : ${dISO} (DANS ${i} JOURS)` };
            }
        }

        if (totalNet > 0) {
            const missing = required - cur;
            const dailyAvg = totalNet / horizon;
            const extraDays = Math.ceil(missing / dailyAvg);
            const months = Math.ceil((horizon + extraDays) / 30);
            return { reached: false, immediate: false, date: null, days: horizon + extraDays, text: `ESTIMATION : ENVIRON ${months} MOIS` };
        }

        return { reached: false, immediate: false, date: null, days: Infinity, text: 'FLUX NETS INSUFFISANTS (AUGMENTER ENTRÉES)' };
    };

    // Calcul des cartes projets + KPIs
    const computed = useMemo(() => {
        const remainingCascade = { ...availableByAccount };
        const cumBase = {};
        const cumSim = {};
        visibleAccounts.forEach(a => { cumBase[a.id] = 0; cumSim[a.id] = 0; });

        let totalBudget = 0;
        let readyCount = 0;
        let inProgressCount = 0;
        let readySimCount = 0;
        const activeSim = hasSimulation && includeSim;

        const cards = orderedItems.map((item, index) => {
            const accId = String(item.targetAccountId || item.target_account_id || visibleAccounts[0]?.id || '');
            const targetCost = Number(item.cost) || 0;
            totalBudget += targetCost;

            let allocated = 0;
            if (mode === 'cas_par_cas') {
                allocated = Math.min(targetCost, availableByAccount[accId] || 0);
            } else {
                const rem = remainingCascade[accId] || 0;
                allocated = Math.min(targetCost, rem);
                remainingCascade[accId] = Math.max(0, Math.round((rem - allocated) * 100) / 100);
            }

            const pct = targetCost > 0 ? Math.min(100, (allocated / targetCost) * 100) : 0;
            const missing = Math.max(0, Math.round((targetCost - allocated) * 100) / 100);
            const isComplete = pct >= 100;
            if (isComplete) readyCount++;
            else inProgressCount++;

            const estBase = estimatePurchaseDate(accId, targetCost, cumBase[accId] || 0, false);
            const estSim = activeSim ? estimatePurchaseDate(accId, targetCost, cumSim[accId] || 0, true) : null;
            if (estSim?.immediate) readySimCount++;

            if (mode === 'cascade') {
                cumBase[accId] = (cumBase[accId] || 0) + targetCost;
                if (activeSim) cumSim[accId] = (cumSim[accId] || 0) + targetCost;
            }

            const itemCat = plannerCategories?.[item.id] || 'Autre dépense';
            return {
                item,
                index,
                accId,
                accName: accounts.find(a => String(a.id) === accId)?.name || 'Compte',
                secuBase: Number(safetyBases?.[accId]) || 0,
                category: itemCat,
                targetCost,
                allocated,
                pct,
                missing,
                isComplete,
                estBase,
                estSim,
            };
        });

        const totalCapacity = accountFilter === 'ALL'
            ? visibleAccounts.reduce((s, a) => s + (availableByAccount[a.id] || 0), 0)
            : (availableByAccount[accountFilter] || 0);

        return { cards, totalCapacity, totalBudget, readyCount, inProgressCount, readySimCount, activeSim };
    }, [orderedItems, availableByAccount, visibleAccounts, mode, hasSimulation, includeSim, plannerCategories, accounts, safetyBases, accountFilter]);

    const handleAddSubmit = (e) => {
        e.preventDefault();
        if (!name.trim() || !cost || !targetAccountId) return;
        onAddPlannerItem({ name: name.trim(), cost, targetAccountId, category });
        setName('');
        setCost('');
    };

    const handleSafetyAccountChange = (id) => {
        setSafetyAccId(id);
        const v = Number(safetyBases?.[id]) || 0;
        setSafetyInput(v === 0 ? '' : String(v));
    };

    return (
        <div className="space-y-6">
            {/* Barre supérieure */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-3">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
                    Planificateur d'Objectifs & Achats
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
                    <p className="text-[10px] font-mono uppercase text-zinc-500">Capacité Achat (Hors Sécu)</p>
                    <p className="text-2xl font-mono font-bold text-emerald-500 mt-1.5">{formatEuro(computed.totalCapacity)}</p>
                </div>
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <p className="text-[10px] font-mono uppercase text-zinc-500">Budget Total Projets</p>
                    <p className="text-2xl font-mono font-bold text-zinc-900 dark:text-white mt-1.5">{formatEuro(computed.totalBudget)}</p>
                </div>
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <p className="text-[10px] font-mono uppercase text-zinc-500">Objectifs à 100%</p>
                    <p className="text-2xl font-mono font-bold text-emerald-500 mt-1.5">
                        {computed.readyCount}
                        {computed.activeSim && computed.readySimCount > computed.readyCount && (
                            <span className="text-xs ml-2 text-amber-400">({computed.readySimCount} AVEC SIMUL)</span>
                        )}
                    </p>
                </div>
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <p className="text-[10px] font-mono uppercase text-zinc-500">Objectifs en Cours</p>
                    <p className="text-2xl font-mono font-bold text-amber-400 mt-1.5">{computed.inProgressCount}</p>
                </div>
            </div>

            {/* Bannière What-If */}
            <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 text-xs font-mono font-bold text-zinc-900 dark:text-white cursor-pointer">
                        <input
                            type="checkbox"
                            checked={includeSim}
                            onChange={(e) => toggleSim(e.target.checked)}
                            className="accent-emerald-500 w-4 h-4"
                        />
                        INTÉGRER LA SIMULATION WHAT-IF
                    </label>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                        !hasSimulation
                            ? 'border-zinc-300 dark:border-zinc-700 text-zinc-500'
                            : includeSim
                                ? 'border-emerald-500 text-emerald-500 bg-emerald-500/10'
                                : 'border-amber-500 text-amber-400'
                    }`}>
                        {!hasSimulation
                            ? 'AUCUNE SIMULATION'
                            : `${sim.chocs?.length || 0} CHOC(S), ${sim.vars?.length || 0} RÉC.`}
                    </span>
                </div>
                <button
                    type="button"
                    onClick={() => onNavigateTab('forecast')}
                    className="text-xs font-mono font-bold text-sky-400 hover:underline flex items-center gap-1"
                >
                    AJUSTER DANS PRÉVISIONS <ArrowRight size={12} />
                </button>
            </div>

            {/* Corps principal */}
            <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-6">
                {/* Colonne gauche */}
                <div className="space-y-6">
                    <form onSubmit={handleAddSubmit} className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
                        <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white pb-2 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2">
                            <Plus size={14} /> Nouveau Projet / Achat
                        </h4>
                        <div>
                            <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Nom du projet</label>
                            <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: Moto MT-07, PC Pro..." required className="w-full p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none" />
                        </div>
                        <div>
                            <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Montant cible (€)</label>
                            <input type="number" step="0.01" min="0.01" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0.00" required className="w-full p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold text-zinc-900 dark:text-white outline-none" />
                        </div>
                        <div>
                            <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Compte source</label>
                            <select value={targetAccountId} onChange={(e) => setTargetAccountId(e.target.value)} className="w-full p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none">
                                {visibleAccounts.map(a => (
                                    <option key={a.id} value={a.id}>
                                        {a.name} (Dispo: {formatEuro(availableByAccount[a.id] || 0)})
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Catégorie</label>
                            <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none">
                                {(budgetConfig.budgetCategories?.expense || []).map(c => (
                                    <option key={c} value={c}>{c}</option>
                                ))}
                            </select>
                        </div>
                        <button type="submit" className="w-full py-2.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black font-mono font-bold text-xs uppercase hover:opacity-90">
                            Ajouter le projet
                        </button>
                    </form>

                    {/* Seuil de sécurité rapide */}
                    <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-3">
                        <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white pb-2 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2">
                            <ShieldCheck size={14} className="text-emerald-500" /> Seuil de sécurité
                        </h4>
                        <select value={safetyAccId} onChange={(e) => handleSafetyAccountChange(e.target.value)} className="w-full p-2 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none">
                            {visibleAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                        </select>
                        <div className="flex gap-2">
                            <input
                                type="number"
                                step="10"
                                min="0"
                                value={safetyInput}
                                onChange={(e) => setSafetyInput(e.target.value)}
                                placeholder="0 €"
                                className="flex-1 p-2 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold text-zinc-900 dark:text-white outline-none"
                            />
                            <button
                                type="button"
                                onClick={() => onSaveSafetyBase(safetyAccId, safetyInput)}
                                className="px-3 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black text-xs font-mono font-bold"
                            >
                                OK
                            </button>
                        </div>
                    </div>
                </div>

                {/* Colonne droite : Liste des objectifs */}
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                        <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
                            Progression des Objectifs d'Achat
                        </h4>
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] font-mono text-zinc-500">MODE :</span>
                            <div className="flex gap-1">
                                <button
                                    type="button"
                                    onClick={() => setMode('cascade')}
                                    className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold border ${
                                        mode === 'cascade'
                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white'
                                            : 'bg-white dark:bg-[#111113] text-zinc-500 border-zinc-200 dark:border-zinc-800'
                                    }`}
                                >
                                    CASCADE (PRIORITÉ)
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setMode('cas_par_cas')}
                                    className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold border ${
                                        mode === 'cas_par_cas'
                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white'
                                            : 'bg-white dark:bg-[#111113] text-zinc-500 border-zinc-200 dark:border-zinc-800'
                                    }`}
                                >
                                    CAS PAR CAS
                                </button>
                            </div>
                        </div>
                    </div>

                    {computed.cards.length === 0 ? (
                        <p className="text-xs text-zinc-500 text-center py-10">
                            Aucun projet d'achat enregistré. Utilisez le formulaire à gauche pour ajouter un objectif.
                        </p>
                    ) : (
                        <div className="space-y-4">
                            {computed.cards.map(c => (
                                <div
                                    key={c.item.id}
                                    className={`bg-white dark:bg-[#111113] rounded-xl p-4 border ${
                                        c.isComplete ? 'border-emerald-500/70' : 'border-zinc-200 dark:border-zinc-800'
                                    }`}
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                                        <div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                                                    c.isComplete ? 'border-emerald-500 text-emerald-500' : 'border-amber-500 text-amber-400'
                                                }`}>
                                                    {c.isComplete ? 'FINANCÉ 100%' : `EN COURS ${c.pct.toFixed(0)}%`}
                                                </span>
                                                <h5 className="text-sm font-mono font-bold uppercase text-zinc-900 dark:text-white">{c.item.name}</h5>
                                                {computed.activeSim && c.estSim?.immediate && !c.isComplete && (
                                                    <span className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500 text-emerald-400 text-[10px] font-mono font-bold">
                                                        FINANÇABLE AVEC SIMULATION
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-[11px] font-mono text-zinc-500 mt-1">
                                                COMPTE : <span className="text-zinc-900 dark:text-zinc-200">{c.accName}</span> (Sécu : {formatEuro(c.secuBase)}) • {c.category}
                                            </p>
                                        </div>

                                        <div className="flex items-center gap-1.5">
                                            {c.isComplete && (
                                                <button
                                                    type="button"
                                                    onClick={() => onBuyPlannerItem({ ...c.item, category: c.category })}
                                                    className="px-3 py-1.5 rounded-lg bg-emerald-500 text-black font-mono font-bold text-[11px] flex items-center gap-1 hover:bg-emerald-400"
                                                >
                                                    <CheckCircle2 size={13} /> CONCRÉTISER L'ACHAT
                                                </button>
                                            )}
                                            <button type="button" onClick={() => moveItem(c.item.id, -1)} className="p-1.5 rounded border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-white" title="Monter">
                                                <ChevronUp size={13} />
                                            </button>
                                            <button type="button" onClick={() => moveItem(c.item.id, 1)} className="p-1.5 rounded border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-white" title="Descendre">
                                                <ChevronDown size={13} />
                                            </button>
                                            <button type="button" onClick={() => onDeletePlannerItem(c.item.id)} className="p-1.5 rounded border border-rose-500/40 text-rose-500 hover:bg-rose-500 hover:text-white" title="Supprimer">
                                                <Trash2 size={13} />
                                            </button>
                                        </div>
                                    </div>

                                    <div className="w-full h-2.5 bg-zinc-200 dark:bg-zinc-900 rounded-full overflow-hidden mb-2.5">
                                        <div
                                            className={`h-full transition-all ${c.isComplete ? 'bg-emerald-500' : 'bg-amber-400'}`}
                                            style={{ width: `${c.pct}%` }}
                                        />
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono mb-2">
                                        <div>
                                            <strong className={c.isComplete ? 'text-emerald-500' : 'text-zinc-900 dark:text-white'}>{formatEuro(c.allocated)}</strong>
                                            <span className="text-zinc-500"> / {formatEuro(c.targetCost)}</span>
                                            <span className={`ml-2 font-bold ${c.isComplete ? 'text-emerald-500' : 'text-amber-400'}`}>({c.pct.toFixed(1)}%)</span>
                                        </div>
                                        {c.missing > 0 ? (
                                            <span className="text-rose-500 font-bold">MANQUE {formatEuro(c.missing)}</span>
                                        ) : (
                                            <span className="text-emerald-500 font-bold">SOMME DISPONIBLE</span>
                                        )}
                                    </div>

                                    <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center gap-2 text-[11px] font-mono">
                                        <span className={`px-1.5 py-0.5 rounded border text-[9px] ${mode === 'cascade' ? 'border-sky-500/40 text-sky-400' : 'border-zinc-400/40 text-zinc-500'}`}>
                                            {mode === 'cascade' ? `CASCADE #${c.index + 1}` : 'INDÉPENDANT'}
                                        </span>
                                        {!computed.activeSim || !c.estSim ? (
                                            <span className={c.estBase.immediate ? 'text-emerald-500 font-bold' : c.estBase.date ? 'text-sky-400 font-bold' : 'text-zinc-500'}>
                                                {c.estBase.text}
                                            </span>
                                        ) : c.estBase.immediate && c.estSim.immediate ? (
                                            <span className="text-emerald-500 font-bold">[FINANCEMENT DISPONIBLE MAINTENANT]</span>
                                        ) : c.estBase.date && c.estSim.date ? (
                                            (() => {
                                                const diff = c.estBase.days - c.estSim.days;
                                                return (
                                                    <>
                                                        <span className="text-zinc-500">SANS SIMUL : {c.estBase.date}</span>
                                                        <span className={`px-2 py-0.5 rounded font-bold ${diff >= 0 ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'}`}>
                                                            AVEC SIMUL : {c.estSim.date} ({diff > 0 ? `GAGNÉ ${diff}J` : diff < 0 ? `RETARDÉ ${Math.abs(diff)}J` : 'INCHANGÉ'})
                                                        </span>
                                                    </>
                                                );
                                            })()
                                        ) : (
                                            <span className="text-amber-400 font-bold">{c.estSim.text}</span>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
