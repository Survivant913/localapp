import { useMemo, useState } from 'react';
import {
    Printer, RotateCcw, Plus, Trash2, ChevronLeft, ChevronRight, ShieldAlert, ShieldCheck, Calendar as CalendarIcon
} from 'lucide-react';
import {
    getTodayISO,
    toISODate,
    addDaysISO,
    formatEuro,
    isTransferTx,
    resolveCategoryLabel,
    getVisibleAccounts,
    calculateTotalBalance,
    calculateSafetyBase,
    getSimulatedFutureFlows,
    loadWhatIfSimulation,
    saveWhatIfSimulation,
    getAllWhatIfFlows,
} from '../../utils/budgetEngine';

const MONTH_NAMES = [
    'JANVIER', 'FÉVRIER', 'MARS', 'AVRIL', 'MAI', 'JUIN',
    'JUILLET', 'AOÛT', 'SEPTEMBRE', 'OCTOBRE', 'NOVEMBRE', 'DÉCEMBRE',
];

export default function BudgetForecastTab({
    accounts,
    transactions,
    scheduled,
    recurring,
    safetyBases,
    budgetConfig,
}) {
    const today = getTodayISO();
    const now = new Date();

    const [accountFilter, setAccountFilter] = useState('ALL');
    const [calYear, setCalYear] = useState(now.getFullYear());
    const [calMonth, setCalMonth] = useState(now.getMonth());
    const [selectedDate, setSelectedDate] = useState(today);

    const visibleAccounts = useMemo(
        () => getVisibleAccounts(accounts, budgetConfig.hiddenAccounts),
        [accounts, budgetConfig.hiddenAccounts]
    );

    // Simulateur What-If (initialisé depuis localStorage)
    const initialSim = useMemo(() => loadWhatIfSimulation(), []);
    const [chocs, setChocs] = useState(initialSim.chocs || []);
    const [vars, setVars] = useState(initialSim.vars || []);

    // Formulaire Choc ponctuel
    const [chocType, setChocType] = useState('depense');
    const [chocCat, setChocCat] = useState(budgetConfig.budgetCategories?.expense?.[0] || 'Autre dépense');
    const [chocAccount, setChocAccount] = useState('ALL');
    const [chocDesc, setChocDesc] = useState('');
    const [chocAmount, setChocAmount] = useState('');
    const [chocDate, setChocDate] = useState(today);

    // Formulaire Variation récurrente
    const [varType, setVarType] = useState('depense');
    const [varCat, setVarCat] = useState(budgetConfig.budgetCategories?.expense?.[0] || 'Autre dépense');
    const [varAccount, setVarAccount] = useState('ALL');
    const [varDesc, setVarDesc] = useState('');
    const [varAmount, setVarAmount] = useState('');
    const [varInterval, setVarInterval] = useState(1);
    const [varUnit, setVarUnit] = useState('months');
    const [varStart, setVarStart] = useState(today);

    const persistSim = (nextChocs, nextVars) => {
        setChocs(nextChocs);
        setVars(nextVars);
        saveWhatIfSimulation(nextChocs, nextVars);
    };

    // Inclure la saisie en direct dans le calcul (comme le brouillon)
    const effectiveChocs = useMemo(() => {
        const list = [...chocs];
        const val = parseFloat(chocAmount);
        if (!isNaN(val) && val !== 0 && chocDate) {
            list.push({
                id: 'choc_live',
                type: chocType === 'revenu' ? 'income' : 'expense',
                category: chocCat,
                accountId: chocAccount,
                description: chocDesc.trim() || (chocType === 'depense' ? 'Dépense simulée' : 'Rentrée simulée'),
                amount: chocType === 'depense' ? -Math.abs(val) : Math.abs(val),
                date: chocDate,
                enCours: true,
            });
        }
        return list;
    }, [chocs, chocAmount, chocDate, chocType, chocCat, chocAccount, chocDesc]);

    const effectiveVars = useMemo(() => {
        const list = [...vars];
        const val = parseFloat(varAmount);
        if (!isNaN(val) && val !== 0 && varStart) {
            list.push({
                id: 'var_live',
                type: varType === 'revenu' ? 'income' : 'expense',
                category: varCat,
                accountId: varAccount,
                description: varDesc.trim() || (varType === 'depense' ? 'Charge périodique' : 'Rentrée périodique'),
                amount: varType === 'depense' ? -Math.abs(val) : Math.abs(val),
                cadence: { intervalle: Math.max(1, parseInt(varInterval, 10) || 1), unite: varUnit },
                debut: varStart,
                enCours: true,
            });
        }
        return list;
    }, [vars, varAmount, varStart, varType, varCat, varAccount, varDesc, varInterval, varUnit]);

    const addChoc = () => {
        const val = parseFloat(chocAmount);
        if (isNaN(val) || val === 0 || !chocDate) return;
        const next = [
            ...chocs,
            {
                id: `choc_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
                type: chocType === 'revenu' ? 'income' : 'expense',
                category: chocCat,
                accountId: chocAccount,
                description: chocDesc.trim() || (chocType === 'depense' ? 'Dépense ponctuelle' : 'Rentrée ponctuelle'),
                amount: chocType === 'depense' ? -Math.abs(val) : Math.abs(val),
                date: chocDate,
            },
        ];
        setChocDesc('');
        setChocAmount('');
        persistSim(next, vars);
    };

    const addVar = () => {
        const val = parseFloat(varAmount);
        if (isNaN(val) || val === 0 || !varStart) return;
        const next = [
            ...vars,
            {
                id: `var_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
                type: varType === 'revenu' ? 'income' : 'expense',
                category: varCat,
                accountId: varAccount,
                description: varDesc.trim() || (varType === 'depense' ? 'Charge périodique' : 'Rentrée périodique'),
                amount: varType === 'depense' ? -Math.abs(val) : Math.abs(val),
                cadence: { intervalle: Math.max(1, parseInt(varInterval, 10) || 1), unite: varUnit },
                debut: varStart,
            },
        ];
        setVarDesc('');
        setVarAmount('');
        persistSim(chocs, next);
    };

    const resetWhatIf = () => {
        setChocDesc('');
        setChocAmount('');
        setVarDesc('');
        setVarAmount('');
        persistSim([], []);
    };

    const isSimActive = effectiveChocs.length > 0 || effectiveVars.length > 0;

    // Calcul 12 mois + KPIs What-If
    const forecast12M = useMemo(() => {
        const startY = now.getFullYear();
        const startM = now.getMonth();
        const soldeActuel = calculateTotalBalance(accounts, transactions, budgetConfig.hiddenAccounts, accountFilter, today);
        const baseSecu = calculateSafetyBase(safetyBases, accounts, budgetConfig.hiddenAccounts, accountFilter);

        const endSimISO = addDaysISO(today, 380);
        const futureFlows = getSimulatedFutureFlows(
            scheduled,
            recurring,
            budgetConfig.recurringMeta,
            accounts,
            budgetConfig.hiddenAccounts,
            addDaysISO(today, 1),
            endSimISO,
            accountFilter
        );
        const simFlows = getAllWhatIfFlows(effectiveChocs, effectiveVars, today, endSimISO, accountFilter);

        const visibleIds = new Set(visibleAccounts.map(a => String(a.id)));
        const rows = [];
        let solde6M = soldeActuel;
        let solde12M = soldeActuel;
        let firstBreach = null;
        let minSafetyGap = Infinity;

        for (let i = 0; i < 12; i++) {
            const mIdx = (startM + i) % 12;
            const yIdx = startY + Math.floor((startM + i) / 12);
            const debISO = toISODate(new Date(yIdx, mIdx, 1));
            const finISO = toISODate(new Date(yIdx, mIdx + 1, 0));

            let ent = 0;
            let sor = 0;
            let simMonth = 0;

            (transactions || []).forEach(t => {
                const accId = String(t.accountId || t.account_id || '');
                if (accountFilter === 'ALL') {
                    if (visibleIds.size > 0 && !visibleIds.has(accId)) return;
                    if (isTransferTx(t)) return;
                } else if (accId !== String(accountFilter)) {
                    return;
                }
                const d = toISODate(t.date);
                if (d >= debISO && d <= finISO && d <= today) {
                    const amt = Number(t.amount) || 0;
                    if (t.type === 'income') ent += amt;
                    else if (t.type === 'expense') sor += amt;
                }
            });

            futureFlows.forEach(f => {
                if (f.date >= debISO && f.date <= finISO && f.date > today) {
                    if (f.isTransfer && accountFilter === 'ALL') return;
                    if (f.impact > 0) ent += f.impact;
                    else if (f.impact < 0) sor += Math.abs(f.impact);
                }
            });

            simFlows.forEach(s => {
                if (s.date >= debISO && s.date <= finISO && s.date >= today) {
                    simMonth += s.amount;
                    if (s.amount >= 0) ent += s.amount;
                    else sor += Math.abs(s.amount);
                }
            });

            let endBal = soldeActuel;
            if (finISO >= today) {
                futureFlows.forEach(f => { if (f.date > today && f.date <= finISO) endBal += f.impact; });
                simFlows.forEach(s => { if (s.date >= today && s.date <= finISO) endBal += s.amount; });
            }

            if (i === 5) solde6M = endBal;
            if (i === 11) solde12M = endBal;

            const gap = endBal - baseSecu;
            if (gap < minSafetyGap) minSafetyGap = gap;
            if (gap < 0 && !firstBreach) firstBreach = `${MONTH_NAMES[mIdx]} ${yIdx}`;

            rows.push({
                label: `${MONTH_NAMES[mIdx]} ${yIdx}`,
                ent,
                sor,
                net: ent - sor,
                endBal,
                gap,
                simMonth,
            });
        }

        const date6M = addDaysISO(today, 180);
        const date12M = addDaysISO(today, 365);
        let impact6M = 0;
        let impact12M = 0;
        simFlows.forEach(s => {
            if (s.date >= today && s.date <= date6M) impact6M += s.amount;
            if (s.date >= today && s.date <= date12M) impact12M += s.amount;
        });

        return {
            soldeActuel,
            solde6M,
            solde12M,
            diff12M: solde12M - soldeActuel,
            impact6M,
            impact12M,
            firstBreach,
            minSafetyGap,
            rows,
        };
    }, [accounts, transactions, scheduled, recurring, safetyBases, budgetConfig, accountFilter, today, effectiveChocs, effectiveVars, visibleAccounts]);

    // Calendrier du mois affiché
    const calendarData = useMemo(() => {
        const firstDay = new Date(calYear, calMonth, 1);
        const lastDay = new Date(calYear, calMonth + 1, 0);
        const nbDays = lastDay.getDate();
        let startWeekday = firstDay.getDay() - 1;
        if (startWeekday === -1) startWeekday = 6;

        const debISO = toISODate(firstDay);
        const finISO = toISODate(lastDay);
        const visibleIds = new Set(visibleAccounts.map(a => String(a.id)));

        const futureFlows = getSimulatedFutureFlows(
            scheduled,
            recurring,
            budgetConfig.recurringMeta,
            accounts,
            budgetConfig.hiddenAccounts,
            today,
            finISO,
            accountFilter
        );
        const simFlows = getAllWhatIfFlows(effectiveChocs, effectiveVars, debISO, finISO, accountFilter);

        const dayMap = {};
        const ensure = (d) => {
            if (!dayMap[d]) dayMap[d] = { plus: 0, moins: 0, transfer: 0, simCount: 0 };
            return dayMap[d];
        };

        (transactions || []).forEach(t => {
            const accId = String(t.accountId || t.account_id || '');
            if (accountFilter === 'ALL') {
                if (visibleIds.size > 0 && !visibleIds.has(accId)) return;
            } else if (accId !== String(accountFilter)) return;
            const d = toISODate(t.date);
            if (d < debISO || d > finISO) return;
            const entry = ensure(d);
            const amt = Number(t.amount) || 0;
            if (isTransferTx(t)) {
                if (accountFilter === 'ALL') {
                    if (t.type === 'expense') entry.transfer += amt;
                } else {
                    entry.transfer += amt;
                    if (t.type === 'income') entry.plus += amt;
                    else entry.moins += amt;
                }
            } else if (t.type === 'income') entry.plus += amt;
            else entry.moins += amt;
        });

        futureFlows.forEach(f => {
            if (f.date <= today) return;
            const entry = ensure(f.date);
            if (f.isTransfer) {
                entry.transfer += f.amount;
                if (accountFilter !== 'ALL') {
                    if (f.impact > 0) entry.plus += f.impact;
                    else entry.moins += Math.abs(f.impact);
                }
            } else if (f.impact > 0) entry.plus += f.impact;
            else entry.moins += Math.abs(f.impact);
        });

        simFlows.forEach(s => {
            const entry = ensure(s.date);
            entry.simCount += 1;
            if (s.amount >= 0) entry.plus += s.amount;
            else entry.moins += Math.abs(s.amount);
        });

        return { startWeekday, nbDays, dayMap };
    }, [calYear, calMonth, visibleAccounts, accounts, transactions, scheduled, recurring, budgetConfig, accountFilter, today, effectiveChocs, effectiveVars]);

    // Détail du jour sélectionné
    const selectedDayDetail = useMemo(() => {
        const baseSecu = calculateSafetyBase(safetyBases, accounts, budgetConfig.hiddenAccounts, accountFilter);
        let dayBalance = 0;
        if (selectedDate < today) {
            dayBalance = calculateTotalBalance(accounts, transactions, budgetConfig.hiddenAccounts, accountFilter, selectedDate);
        } else {
            dayBalance = calculateTotalBalance(accounts, transactions, budgetConfig.hiddenAccounts, accountFilter, today);
            const fut = getSimulatedFutureFlows(scheduled, recurring, budgetConfig.recurringMeta, accounts, budgetConfig.hiddenAccounts, addDaysISO(today, 1), selectedDate, accountFilter);
            fut.forEach(f => { dayBalance += f.impact; });
            const simF = getAllWhatIfFlows(effectiveChocs, effectiveVars, today, selectedDate, accountFilter);
            simF.forEach(s => { dayBalance += s.amount; });
        }

        const ops = [];
        const visibleIds = new Set(visibleAccounts.map(a => String(a.id)));
        (transactions || []).forEach(t => {
            const accId = String(t.accountId || t.account_id || '');
            if (accountFilter === 'ALL') {
                if (visibleIds.size > 0 && !visibleIds.has(accId)) return;
            } else if (accId !== String(accountFilter)) return;
            if (toISODate(t.date) === selectedDate) {
                const amt = Number(t.amount) || 0;
                ops.push({
                    id: `tx-${t.id}`,
                    description: t.description,
                    category: resolveCategoryLabel(t.category, t.type),
                    amount: amt,
                    impact: t.type === 'income' ? amt : -amt,
                    source: 'RÉEL',
                    isTransfer: isTransferTx(t),
                });
            }
        });

        if (selectedDate > today) {
            getSimulatedFutureFlows(scheduled, recurring, budgetConfig.recurringMeta, accounts, budgetConfig.hiddenAccounts, selectedDate, selectedDate, accountFilter)
                .forEach((f, idx) => {
                    ops.push({
                        id: `fut-${f.id}-${idx}`,
                        description: f.description,
                        category: f.category,
                        amount: f.amount,
                        impact: f.impact,
                        source: f.source,
                        isTransfer: f.isTransfer,
                    });
                });
        }

        getAllWhatIfFlows(effectiveChocs, effectiveVars, selectedDate, selectedDate, accountFilter)
            .forEach(s => {
                ops.push({
                    id: `sim-${s.id}`,
                    description: `[SIMULATION] ${s.description}`,
                    category: s.category,
                    amount: Math.abs(s.amount),
                    impact: s.amount,
                    source: 'SIMULATION',
                    isTransfer: false,
                });
            });

        return { dayBalance, baseSecu, gap: dayBalance - baseSecu, ops };
    }, [selectedDate, today, safetyBases, accounts, transactions, scheduled, recurring, budgetConfig, accountFilter, effectiveChocs, effectiveVars, visibleAccounts]);

    const getAccName = (id) => accounts.find(a => String(a.id) === String(id))?.name || 'Compte';

    const changeMonth = (delta) => {
        let m = calMonth + delta;
        let y = calYear;
        if (m > 11) { m = 0; y++; }
        else if (m < 0) { m = 11; y--; }
        setCalMonth(m);
        setCalYear(y);
    };

    const chocCats = chocType === 'revenu' ? (budgetConfig.budgetCategories?.income || []) : (budgetConfig.budgetCategories?.expense || []);
    const varCats = varType === 'revenu' ? (budgetConfig.budgetCategories?.income || []) : (budgetConfig.budgetCategories?.expense || []);

    return (
        <div className="space-y-6">
            {/* Barre supérieure */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-3">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
                    Prévisions 12 Mois & Calendrier
                </span>
                <div className="flex flex-wrap items-center gap-2">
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
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-xs font-mono font-bold flex items-center gap-1.5"
                    >
                        <Printer size={13} /> IMPRIMER / PDF
                    </button>
                </div>
            </div>

            {/* 4 KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <p className="text-[10px] font-mono uppercase text-zinc-500">Solde Actuel Réel</p>
                    <p className={`text-2xl font-mono font-bold mt-1.5 ${forecast12M.soldeActuel >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                        {formatEuro(forecast12M.soldeActuel)}
                    </p>
                </div>
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <p className="text-[10px] font-mono uppercase text-zinc-500">Solde Estimé à +6 Mois</p>
                    <p className={`text-2xl font-mono font-bold mt-1.5 ${forecast12M.solde6M >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                        {formatEuro(forecast12M.solde6M)}
                    </p>
                </div>
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <p className="text-[10px] font-mono uppercase text-zinc-500">Solde Estimé à +12 Mois</p>
                    <p className={`text-2xl font-mono font-bold mt-1.5 ${forecast12M.solde12M >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                        {formatEuro(forecast12M.solde12M)}
                    </p>
                </div>
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <p className="text-[10px] font-mono uppercase text-zinc-500">Variation Cumulée (1 An)</p>
                    <p className={`text-2xl font-mono font-bold mt-1.5 ${forecast12M.diff12M >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                        {forecast12M.diff12M >= 0 ? '+' : ''}{formatEuro(forecast12M.diff12M)}
                    </p>
                </div>
            </div>

            {/* Simulateur What-If */}
            <div className="bg-zinc-50 dark:bg-[#09090b] border border-amber-500/60 rounded-xl p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-amber-400 uppercase tracking-wider">// SIMULATEUR WHAT-IF</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${isSimActive ? 'bg-amber-500 text-black' : 'border border-zinc-300 dark:border-zinc-700 text-zinc-500'}`}>
                            {isSimActive ? `ACTIF (${effectiveChocs.length} CHOC, ${effectiveVars.length} RÉC.)` : 'MODE NORMAL'}
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={resetWhatIf}
                        className="px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 text-zinc-500 hover:text-white text-[11px] font-mono font-bold flex items-center gap-1"
                    >
                        <RotateCcw size={11} /> RÉINITIALISER
                    </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Bloc 1 : Chocs ponctuels */}
                    <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5 space-y-2.5">
                        <div className="flex justify-between items-center text-[11px] font-mono font-bold">
                            <span className="text-zinc-900 dark:text-white">PAIEMENTS UNIQUES (CHOCS)</span>
                            <span className="text-zinc-500">{chocs.length} enregistré(s)</span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-[11px]">
                            <select value={chocType} onChange={(e) => { setChocType(e.target.value); setChocCat((e.target.value === 'revenu' ? budgetConfig.budgetCategories?.income : budgetConfig.budgetCategories?.expense)?.[0] || 'Autre'); }} className="p-1.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white">
                                <option value="depense">SORTIE (-)</option>
                                <option value="revenu">ENTRÉE (+)</option>
                            </select>
                            <select value={chocCat} onChange={(e) => setChocCat(e.target.value)} className="p-1.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white">
                                {chocCats.map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                            <select value={chocAccount} onChange={(e) => setChocAccount(e.target.value)} className="p-1.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white">
                                <option value="ALL">TOUS COMPTES</option>
                                {visibleAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                            </select>
                        </div>
                        <div className="grid grid-cols-[1.3fr_0.9fr_1fr_auto] gap-2 text-[11px]">
                            <input type="text" value={chocDesc} onChange={(e) => setChocDesc(e.target.value)} placeholder="Motif..." className="p-1.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white" />
                            <input type="number" step="10" value={chocAmount} onChange={(e) => setChocAmount(e.target.value)} placeholder="Montant €" className="p-1.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 font-mono text-zinc-900 dark:text-white" />
                            <input type="date" value={chocDate} onChange={(e) => setChocDate(e.target.value)} className="p-1.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 font-mono text-zinc-900 dark:text-white" />
                            <button type="button" onClick={addChoc} className="px-2.5 py-1.5 rounded bg-amber-500 text-black font-mono font-bold flex items-center gap-1 hover:bg-amber-400">
                                <Plus size={12} />
                            </button>
                        </div>
                        <div className="max-h-28 overflow-y-auto space-y-1">
                            {effectiveChocs.map(c => (
                                <div key={c.id} className={`flex items-center justify-between px-2 py-1 rounded text-[11px] font-mono bg-zinc-50 dark:bg-[#09090b] border ${c.enCours ? 'border-amber-500' : 'border-zinc-200 dark:border-zinc-800'}`}>
                                    <div className="flex items-center gap-2 truncate">
                                        <span className="text-amber-400">{c.date}</span>
                                        <span className="text-zinc-900 dark:text-white font-semibold truncate">{c.description}</span>
                                        {c.accountId !== 'ALL' && <span className="text-zinc-500">[{getAccName(c.accountId)}]</span>}
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <span className={c.amount >= 0 ? 'text-emerald-500 font-bold' : 'text-rose-500 font-bold'}>
                                            {c.amount >= 0 ? '+' : ''}{formatEuro(c.amount)}
                                        </span>
                                        {!c.enCours && (
                                            <button type="button" onClick={() => persistSim(chocs.filter(x => x.id !== c.id), vars)} className="text-zinc-400 hover:text-rose-500">
                                                <Trash2 size={11} />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Bloc 2 : Variations périodiques */}
                    <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5 space-y-2.5">
                        <div className="flex justify-between items-center text-[11px] font-mono font-bold">
                            <span className="text-zinc-900 dark:text-white">VARIATIONS PÉRIODIQUES (RÉCURRENCES)</span>
                            <span className="text-zinc-500">{vars.length} enregistrée(s)</span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-[11px]">
                            <select value={varType} onChange={(e) => { setVarType(e.target.value); setVarCat((e.target.value === 'revenu' ? budgetConfig.budgetCategories?.income : budgetConfig.budgetCategories?.expense)?.[0] || 'Autre'); }} className="p-1.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white">
                                <option value="depense">SORTIE (-)</option>
                                <option value="revenu">ENTRÉE (+)</option>
                            </select>
                            <select value={varCat} onChange={(e) => setVarCat(e.target.value)} className="p-1.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white">
                                {varCats.map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                            <select value={varAccount} onChange={(e) => setVarAccount(e.target.value)} className="p-1.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white">
                                <option value="ALL">TOUS COMPTES</option>
                                {visibleAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                            </select>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-[11px]">
                            <input type="text" value={varDesc} onChange={(e) => setVarDesc(e.target.value)} placeholder="Motif..." className="p-1.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white" />
                            <input type="number" step="10" value={varAmount} onChange={(e) => setVarAmount(e.target.value)} placeholder="Montant €" className="p-1.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 font-mono text-zinc-900 dark:text-white" />
                        </div>
                        <div className="grid grid-cols-[1.3fr_1fr_auto] gap-2 text-[11px]">
                            <div className="flex items-center gap-1">
                                <input type="number" min="1" value={varInterval} onChange={(e) => setVarInterval(e.target.value)} className="w-12 p-1.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-center font-mono text-zinc-900 dark:text-white" />
                                <select value={varUnit} onChange={(e) => setVarUnit(e.target.value)} className="flex-1 p-1.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white">
                                    <option value="months">MOIS</option>
                                    <option value="weeks">SEMAINE(S)</option>
                                    <option value="days">JOUR(S)</option>
                                    <option value="years">ANNÉE(S)</option>
                                </select>
                            </div>
                            <input type="date" value={varStart} onChange={(e) => setVarStart(e.target.value)} className="p-1.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 font-mono text-zinc-900 dark:text-white" />
                            <button type="button" onClick={addVar} className="px-2.5 py-1.5 rounded bg-amber-500 text-black font-mono font-bold flex items-center gap-1 hover:bg-amber-400">
                                <Plus size={12} />
                            </button>
                        </div>
                        <div className="max-h-28 overflow-y-auto space-y-1">
                            {effectiveVars.map(v => (
                                <div key={v.id} className={`flex items-center justify-between px-2 py-1 rounded text-[11px] font-mono bg-zinc-50 dark:bg-[#09090b] border ${v.enCours ? 'border-amber-500' : 'border-zinc-200 dark:border-zinc-800'}`}>
                                    <div className="flex items-center gap-2 truncate">
                                        <span className="text-amber-400">{v.cadence.intervalle} {v.cadence.unite}</span>
                                        <span className="text-zinc-900 dark:text-white font-semibold truncate">{v.description}</span>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <span className={v.amount >= 0 ? 'text-emerald-500 font-bold' : 'text-rose-500 font-bold'}>
                                            {v.amount >= 0 ? '+' : ''}{formatEuro(v.amount)}
                                        </span>
                                        {!v.enCours && (
                                            <button type="button" onClick={() => persistSim(chocs, vars.filter(x => x.id !== v.id))} className="text-zinc-400 hover:text-rose-500">
                                                <Trash2 size={11} />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Verdict What-If */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg p-3">
                        <p className="text-[10px] font-mono text-zinc-500 uppercase">Impact +6 Mois</p>
                        <p className={`text-base font-mono font-bold ${forecast12M.impact6M >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                            {forecast12M.impact6M >= 0 ? '+' : ''}{formatEuro(forecast12M.impact6M)}
                        </p>
                    </div>
                    <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg p-3">
                        <p className="text-[10px] font-mono text-zinc-500 uppercase">Impact +12 Mois</p>
                        <p className={`text-base font-mono font-bold ${forecast12M.impact12M >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                            {forecast12M.impact12M >= 0 ? '+' : ''}{formatEuro(forecast12M.impact12M)}
                        </p>
                    </div>
                    <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg p-3 flex flex-col justify-center">
                        <p className="text-[10px] font-mono text-zinc-500 uppercase mb-0.5">Résistance Sécurité</p>
                        {forecast12M.firstBreach ? (
                            <p className="text-xs font-mono font-bold text-rose-500 flex items-center gap-1">
                                <ShieldAlert size={13} /> RUPTURE : SEUIL FRANCHI EN {forecast12M.firstBreach}
                            </p>
                        ) : (
                            <p className="text-xs font-mono font-bold text-emerald-500 flex items-center gap-1">
                                <ShieldCheck size={13} /> SÉCURISÉ (+{formatEuro(forecast12M.minSafetyGap)})
                            </p>
                        )}
                    </div>
                </div>
            </div>

            {/* Tableau 12 prochains mois */}
            <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 overflow-x-auto">
                <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white mb-4 pb-2 border-b border-zinc-200 dark:border-zinc-800">
                    Tableau des 12 Prochains Mois (Soldes de fin de mois)
                </h4>
                <table className="w-full text-xs">
                    <thead>
                        <tr className="text-[10px] font-mono uppercase text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                            <th className="text-left pb-2">Mois</th>
                            <th className="text-right pb-2">Entrées prévues</th>
                            <th className="text-right pb-2">Sorties prévues</th>
                            <th className="text-right pb-2">Flux net</th>
                            <th className="text-right pb-2">Solde fin de mois</th>
                            <th className="text-right pb-2">Seuil sécurité</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
                        {forecast12M.rows.map(r => (
                            <tr key={r.label} className={r.simMonth !== 0 ? 'bg-amber-500/5' : ''}>
                                <td className="py-2.5 font-mono font-bold text-zinc-900 dark:text-white whitespace-nowrap">
                                    {r.label}
                                    {r.simMonth !== 0 && (
                                        <span className="ml-2 px-1.5 py-0.5 rounded border border-amber-500/50 text-amber-400 text-[9px]">
                                            SIMUL {r.simMonth > 0 ? '+' : ''}{formatEuro(r.simMonth)}
                                        </span>
                                    )}
                                </td>
                                <td className="py-2.5 text-right font-mono text-emerald-500">+{formatEuro(r.ent)}</td>
                                <td className="py-2.5 text-right font-mono text-rose-500">-{formatEuro(r.sor)}</td>
                                <td className={`py-2.5 text-right font-mono font-bold ${r.net >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                                    {r.net >= 0 ? '+' : ''}{formatEuro(r.net)}
                                </td>
                                <td className={`py-2.5 text-right font-mono font-bold text-sm ${r.endBal >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                                    {formatEuro(r.endBal)}
                                </td>
                                <td className="py-2.5 text-right font-mono">
                                    {r.gap >= 0 ? (
                                        <span className="px-2 py-0.5 rounded border border-emerald-500/40 text-emerald-500 text-[10px]">
                                            SECU OK : +{formatEuro(r.gap)}
                                        </span>
                                    ) : (
                                        <span className="px-2 py-0.5 rounded border border-rose-500 text-rose-500 bg-rose-500/10 text-[10px] font-bold">
                                            SOUS SECU : {formatEuro(r.gap)}
                                        </span>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Calendrier interactif jour par jour */}
            <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-6">
                {/* Détail du jour sélectionné */}
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4 h-fit">
                    <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white pb-2 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2">
                        <CalendarIcon size={14} /> Détail de la journée
                    </h4>
                    <p className="font-mono font-bold text-base text-zinc-900 dark:text-white">{selectedDate}</p>
                    <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                        <p className="text-[10px] font-mono uppercase text-zinc-500">Solde estimé fin de journée</p>
                        <p className={`text-2xl font-mono font-bold mt-1 ${selectedDayDetail.dayBalance >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                            {formatEuro(selectedDayDetail.dayBalance)}
                        </p>
                        <p className="text-[11px] font-mono text-zinc-500 mt-1">
                            Base sécurité : {formatEuro(selectedDayDetail.baseSecu)} (Écart : {formatEuro(selectedDayDetail.gap)})
                        </p>
                    </div>
                    <div>
                        <p className="text-[10px] font-mono uppercase text-zinc-500 mb-2">Opérations de ce jour</p>
                        {selectedDayDetail.ops.length === 0 ? (
                            <p className="text-xs text-zinc-500 py-3">Aucun flux enregistré ou prévu pour ce jour.</p>
                        ) : (
                            <div className="space-y-2 max-h-64 overflow-y-auto">
                                {selectedDayDetail.ops.map(op => (
                                    <div
                                        key={op.id}
                                        className={`p-2.5 rounded-lg bg-white dark:bg-[#111113] border text-xs flex justify-between items-center gap-2 ${
                                            op.source === 'SIMULATION' ? 'border-amber-500/60' : op.isTransfer ? 'border-sky-500/40' : 'border-zinc-200 dark:border-zinc-800'
                                        }`}
                                    >
                                        <div className="min-w-0">
                                            <p className="font-semibold text-zinc-900 dark:text-white truncate">{op.description}</p>
                                            <p className="text-[10px] font-mono text-zinc-500">[{op.source}] • {op.category}</p>
                                        </div>
                                        <span className={`font-mono font-bold shrink-0 ${op.impact >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                                            {op.impact >= 0 ? '+' : '-'}{formatEuro(op.amount)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Grille du calendrier */}
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                        <h4 className="text-sm font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
                            {MONTH_NAMES[calMonth]} {calYear}
                        </h4>
                        <div className="flex gap-1.5">
                            <button type="button" onClick={() => changeMonth(-1)} className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-mono flex items-center gap-1 text-zinc-700 dark:text-zinc-300">
                                <ChevronLeft size={13} /> PRÉC.
                            </button>
                            <button type="button" onClick={() => { setCalYear(now.getFullYear()); setCalMonth(now.getMonth()); setSelectedDate(today); }} className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-mono text-zinc-900 dark:text-white font-bold">
                                AUJOURD'HUI
                            </button>
                            <button type="button" onClick={() => changeMonth(1)} className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-mono flex items-center gap-1 text-zinc-700 dark:text-zinc-300">
                                SUIV. <ChevronRight size={13} />
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-7 gap-1.5 mb-1.5">
                        {['LUN', 'MAR', 'MER', 'JEU', 'VEN', 'SAM', 'DIM'].map(d => (
                            <div key={d} className="text-center text-[10px] font-mono font-bold text-zinc-500 py-1.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded">
                                {d}
                            </div>
                        ))}
                    </div>

                    <div className="grid grid-cols-7 gap-1.5">
                        {Array.from({ length: calendarData.startWeekday }).map((_, i) => (
                            <div key={`empty-${i}`} className="min-h-[74px] rounded-lg bg-zinc-100/40 dark:bg-zinc-900/30 border border-zinc-200/40 dark:border-zinc-800/40 opacity-40" />
                        ))}
                        {Array.from({ length: calendarData.nbDays }).map((_, idx) => {
                            const dayNum = idx + 1;
                            const dISO = toISODate(new Date(calYear, calMonth, dayNum));
                            const isToday = dISO === today;
                            const isSel = dISO === selectedDate;
                            const info = calendarData.dayMap[dISO];
                            return (
                                <button
                                    key={dISO}
                                    type="button"
                                    onClick={() => setSelectedDate(dISO)}
                                    className={`min-h-[74px] p-1.5 rounded-lg border text-left flex flex-col justify-between transition-colors ${
                                        isSel
                                            ? 'bg-emerald-500/10 border-emerald-500'
                                            : info?.simCount > 0
                                                ? 'bg-white dark:bg-[#111113] border-amber-500/70'
                                                : isToday
                                                    ? 'bg-white dark:bg-[#111113] border-emerald-500/60'
                                                    : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                                    }`}
                                >
                                    <div className="flex items-center justify-between w-full">
                                        <span className={`text-[11px] font-mono font-bold ${isToday ? 'text-emerald-500' : 'text-zinc-900 dark:text-white'}`}>{dayNum}</span>
                                        {info?.simCount > 0 && (
                                            <span className="px-1 rounded bg-amber-500/20 text-amber-400 text-[8px] font-mono font-bold">SIM</span>
                                        )}
                                    </div>
                                    {info && (
                                        <div className="flex flex-col gap-0.5 text-[9px] font-mono font-bold leading-tight w-full overflow-hidden">
                                            {info.transfer > 0 && <span className="text-sky-400 truncate">⇄ {formatEuro(info.transfer)}</span>}
                                            {info.plus > 0 && <span className="text-emerald-500 truncate">+{formatEuro(info.plus)}</span>}
                                            {info.moins > 0 && <span className="text-rose-500 truncate">-{formatEuro(info.moins)}</span>}
                                        </div>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
}
