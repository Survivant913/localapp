import { useEffect, useMemo, useRef, useState } from 'react';
import {
    Wallet, ShieldCheck, TrendingUp, Activity, Pin, X, Check, ArrowRight,
    Repeat, CalendarClock, ArrowRightLeft
} from 'lucide-react';
import {
    getTodayISO,
    addDaysISO,
    formatEuro,
    extractTags,
    stripTags,
    isTransferTx,
    resolveCategoryLabel,
    getVisibleAccounts,
    calculateTotalBalance,
    calculateSafetyBase,
    getSimulatedFutureFlows,
    buildDashboardSeries,
    toISODate,
} from '../../utils/budgetEngine';

export default function BudgetDashboardTab({
    accounts,
    transactions,
    scheduled,
    recurring,
    safetyBases,
    budgetConfig,
    onUpdateSettings,
    onValidateFutureItem,
    onNavigateTab,
    onSelectTag,
}) {
    const [accountFilter, setAccountFilter] = useState('ALL');
    const [horizonDays, setHorizonDays] = useState(15);
    const [isPinModalOpen, setIsPinModalOpen] = useState(false);
    const [pinSelection, setPinSelection] = useState([]);
    const canvasRef = useRef(null);

    const visibleAccounts = useMemo(
        () => getVisibleAccounts(accounts, budgetConfig.hiddenAccounts),
        [accounts, budgetConfig.hiddenAccounts]
    );

    const soldeReel = useMemo(
        () => calculateTotalBalance(accounts, transactions, budgetConfig.hiddenAccounts, accountFilter),
        [accounts, transactions, budgetConfig.hiddenAccounts, accountFilter]
    );

    const baseSecu = useMemo(
        () => calculateSafetyBase(safetyBases, accounts, budgetConfig.hiddenAccounts, accountFilter),
        [safetyBases, accounts, budgetConfig.hiddenAccounts, accountFilter]
    );

    const dispoHorsSecu = Math.round((soldeReel - baseSecu) * 100) / 100;

    const series = useMemo(
        () => buildDashboardSeries(
            accounts,
            transactions,
            scheduled,
            recurring,
            budgetConfig.recurringMeta,
            budgetConfig.hiddenAccounts,
            horizonDays,
            accountFilter
        ),
        [accounts, transactions, scheduled, recurring, budgetConfig.recurringMeta, budgetConfig.hiddenAccounts, horizonDays, accountFilter]
    );

    const soldeProj = series.length > 0 ? series[series.length - 1].value : soldeReel;

    // Flux net du mois en cours (hors virements internes en vue globale, jusqu'à aujourd'hui)
    const netMois = useMemo(() => {
        const todayISO = getTodayISO();
        const monthPrefix = todayISO.slice(0, 7);
        const visibleIds = new Set(visibleAccounts.map(a => String(a.id)));
        let ent = 0;
        let sor = 0;
        (transactions || []).forEach(t => {
            const accId = String(t.accountId || t.account_id || '');
            if (accountFilter === 'ALL') {
                if (visibleIds.size > 0 && !visibleIds.has(accId)) return;
                if (isTransferTx(t)) return;
            } else if (accId !== String(accountFilter)) {
                return;
            }
            const txDate = toISODate(t.date);
            if (txDate.startsWith(monthPrefix) && txDate <= todayISO) {
                const amt = Number(t.amount) || 0;
                if (t.type === 'income') ent += amt;
                else if (t.type === 'expense') sor += amt;
            }
        });
        return Math.round((ent - sor) * 100) / 100;
    }, [transactions, visibleAccounts, accountFilter]);

    // Budgets mensuels épinglés
    const pinnedBudgetCards = useMemo(() => {
        const todayISO = getTodayISO();
        const monthPrefix = todayISO.slice(0, 7);
        const visibleIds = new Set(visibleAccounts.map(a => String(a.id)));
        const spentByCat = {};
        (transactions || []).forEach(t => {
            if (t.type !== 'expense') return;
            const accId = String(t.accountId || t.account_id || '');
            if (accountFilter === 'ALL') {
                if (visibleIds.size > 0 && !visibleIds.has(accId)) return;
            } else if (accId !== String(accountFilter)) {
                return;
            }
            const txDate = toISODate(t.date);
            if (txDate.startsWith(monthPrefix) && txDate <= todayISO) {
                const cat = resolveCategoryLabel(t.category, 'expense');
                spentByCat[cat] = (spentByCat[cat] || 0) + (Number(t.amount) || 0);
            }
        });

        const budgets = budgetConfig.categoryBudgets || {};
        return (budgetConfig.pinnedBudgets || [])
            .filter(cat => Number(budgets[cat]) > 0)
            .map(cat => {
                const ceiling = Number(budgets[cat]) || 0;
                const spent = Math.round((spentByCat[cat] || 0) * 100) / 100;
                const pct = ceiling > 0 ? (spent / ceiling) * 100 : 0;
                const rest = Math.round((ceiling - spent) * 100) / 100;
                return { cat, ceiling, spent, pct, rest, exceeded: rest < 0 };
            });
    }, [transactions, visibleAccounts, accountFilter, budgetConfig.categoryBudgets, budgetConfig.pinnedBudgets]);

    // Prochaines échéances sur 30 jours
    const upcomingFlows = useMemo(() => {
        const today = getTodayISO();
        const in30d = addDaysISO(today, 30);
        return getSimulatedFutureFlows(
            scheduled,
            recurring,
            budgetConfig.recurringMeta,
            accounts,
            budgetConfig.hiddenAccounts,
            today,
            in30d,
            accountFilter
        ).slice(0, 8);
    }, [scheduled, recurring, budgetConfig.recurringMeta, accounts, budgetConfig.hiddenAccounts, accountFilter]);

    // 8 dernières transactions réelles
    const recentTransactions = useMemo(() => {
        const visibleIds = new Set(visibleAccounts.map(a => String(a.id)));
        return (transactions || [])
            .filter(t => {
                if (t.archived) return false;
                const accId = String(t.accountId || t.account_id || '');
                if (accountFilter === 'ALL') return visibleIds.size === 0 || visibleIds.has(accId);
                return accId === String(accountFilter);
            })
            .sort((a, b) => toISODate(b.date).localeCompare(toISODate(a.date)))
            .slice(0, 8);
    }, [transactions, visibleAccounts, accountFilter]);

    // Rendu Canvas du graphique Passé + Projection
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const draw = () => {
            const parent = canvas.parentElement;
            const rect = parent ? parent.getBoundingClientRect() : null;
            const W = Math.max(300, Math.round(rect?.width || 800));
            const H = Math.max(220, Math.round(rect?.height || 260));
            const dpr = window.devicePixelRatio || 1;
            canvas.width = W * dpr;
            canvas.height = H * dpr;
            canvas.style.width = `${W}px`;
            canvas.style.height = `${H}px`;

            const ctx = canvas.getContext('2d');
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, W, H);

            if (!series || series.length < 2) return;

            const vals = series.map(p => p.value);
            if (baseSecu > 0) vals.push(baseSecu);

            let minVal = Math.min(...vals);
            let maxVal = Math.max(...vals);
            if (minVal === maxVal) {
                const delta = Math.max(50, Math.abs(minVal) * 0.1 || 50);
                minVal -= delta;
                maxVal += delta;
            } else {
                const delta = Math.max(30, (maxVal - minVal) * 0.2);
                minVal -= delta;
                maxVal += delta;
            }

            const padL = 72, padR = 24, padT = 20, padB = 30;
            const plotW = W - padL - padR;
            const plotH = H - padT - padB;
            const getX = (idx) => padL + (idx / (series.length - 1)) * plotW;
            const getY = (v) => padT + plotH - ((v - minVal) / (maxVal - minVal)) * plotH;

            // Grille horizontale
            ctx.strokeStyle = '#27272a';
            ctx.lineWidth = 1;
            ctx.fillStyle = '#71717a';
            ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
            for (let i = 0; i <= 4; i++) {
                const v = minVal + (i / 4) * (maxVal - minVal);
                const y = getY(v);
                ctx.beginPath();
                ctx.moveTo(padL, y);
                ctx.lineTo(W - padR, y);
                ctx.stroke();
                ctx.fillText(`${Math.round(v)} €`, 6, y + 4);
            }

            // Ligne seuil de sécurité
            if (baseSecu > 0) {
                const ySecu = getY(baseSecu);
                ctx.save();
                ctx.strokeStyle = '#52525b';
                ctx.setLineDash([4, 4]);
                ctx.beginPath();
                ctx.moveTo(padL, ySecu);
                ctx.lineTo(W - padR, ySecu);
                ctx.stroke();
                ctx.fillStyle = '#a1a1aa';
                ctx.fillText('SEUIL SÉCURITÉ', W - padR - 108, ySecu - 6);
                ctx.restore();
            }

            const idxToday = horizonDays;
            const xToday = getX(idxToday);

            // Ligne verticale AUJOURD'HUI
            ctx.strokeStyle = '#3f3f46';
            ctx.beginPath();
            ctx.moveTo(xToday, padT);
            ctx.lineTo(xToday, H - padB);
            ctx.stroke();
            ctx.fillStyle = '#e4e4e7';
            ctx.fillText("AUJOURD'HUI", xToday - 36, H - 8);

            // Dégradé sous courbe passée
            ctx.save();
            const grad = ctx.createLinearGradient(0, padT, 0, H - padB);
            grad.addColorStop(0, 'rgba(16, 185, 129, 0.16)');
            grad.addColorStop(1, 'rgba(16, 185, 129, 0.0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(getX(0), H - padB);
            for (let i = 0; i <= idxToday; i++) ctx.lineTo(getX(i), getY(series[i].value));
            ctx.lineTo(xToday, H - padB);
            ctx.closePath();
            ctx.fill();
            ctx.restore();

            // Courbe passée (plein vert)
            ctx.strokeStyle = '#10b981';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            for (let i = 0; i <= idxToday; i++) {
                const x = getX(i);
                const y = getY(series[i].value);
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.stroke();

            // Courbe future (pointillé cyan)
            ctx.save();
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 5]);
            ctx.beginPath();
            for (let i = idxToday; i < series.length; i++) {
                const x = getX(i);
                const y = getY(series[i].value);
                if (i === idxToday) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.stroke();
            ctx.restore();

            // Point Aujourd'hui
            const yToday = getY(series[idxToday].value);
            ctx.fillStyle = '#10b981';
            ctx.beginPath();
            ctx.arc(xToday, yToday, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            // Dates début / fin
            ctx.fillStyle = '#71717a';
            ctx.fillText(series[0].date, padL, H - 8);
            ctx.fillText(series[series.length - 1].date, W - padR - 72, H - 8);
        };

        draw();
        const ro = new ResizeObserver(draw);
        if (canvas.parentElement) ro.observe(canvas.parentElement);
        return () => ro.disconnect();
    }, [series, baseSecu, horizonDays]);

    const openPinModal = () => {
        setPinSelection([...(budgetConfig.pinnedBudgets || [])]);
        setIsPinModalOpen(true);
    };

    const savePinnedBudgets = () => {
        onUpdateSettings({ pinnedBudgets: pinSelection });
        setIsPinModalOpen(false);
    };

    const unpinBudget = (cat) => {
        onUpdateSettings({
            pinnedBudgets: (budgetConfig.pinnedBudgets || []).filter(c => c !== cat),
        });
    };

    const getAccountName = (id) => accounts.find(a => String(a.id) === String(id))?.name || 'Compte';

    const categoriesWithBudget = useMemo(() => {
        const b = budgetConfig.categoryBudgets || {};
        return Object.keys(b).filter(cat => Number(b[cat]) > 0);
    }, [budgetConfig.categoryBudgets]);

    return (
        <div className="space-y-6">
            {/* Barre de filtre compte */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-3">
                <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    <Wallet size={14} />
                    <span>Périmètre d'analyse</span>
                </div>
                <select
                    value={accountFilter}
                    onChange={(e) => setAccountFilter(e.target.value)}
                    className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-1.5 text-xs font-mono font-bold text-zinc-900 dark:text-white outline-none cursor-pointer"
                >
                    <option value="ALL">TOUS LES COMPTES VISIBLES ({visibleAccounts.length})</option>
                    {visibleAccounts.map(acc => (
                        <option key={acc.id} value={acc.id}>{acc.name.toUpperCase()}</option>
                    ))}
                </select>
            </div>

            {/* 4 KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">Solde Actuel Réel</p>
                    <p className={`text-2xl font-mono font-bold mt-2 ${soldeReel >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                        {formatEuro(soldeReel)}
                    </p>
                </div>

                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <div className="flex items-center justify-between">
                        <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">Disponible Hors Sécurité</p>
                        <ShieldCheck size={14} className="text-zinc-500" />
                    </div>
                    <p className={`text-2xl font-mono font-bold mt-2 ${dispoHorsSecu >= 0 ? 'text-zinc-900 dark:text-white' : 'text-rose-500'}`}>
                        {formatEuro(dispoHorsSecu)}
                    </p>
                    <p className="text-[10px] font-mono text-zinc-500 mt-1">Seuil : {formatEuro(baseSecu)}</p>
                </div>

                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <div className="flex items-center justify-between">
                        <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">Projection +{horizonDays}J</p>
                        <TrendingUp size={14} className="text-sky-400" />
                    </div>
                    <p className={`text-2xl font-mono font-bold mt-2 ${soldeProj >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                        {formatEuro(soldeProj)}
                    </p>
                </div>

                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <div className="flex items-center justify-between">
                        <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">Flux Net Mois en Cours</p>
                        <Activity size={14} className="text-zinc-500" />
                    </div>
                    <p className={`text-2xl font-mono font-bold mt-2 ${netMois >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                        {netMois >= 0 ? '+' : ''}{formatEuro(netMois)}
                    </p>
                </div>
            </div>

            {/* Budgets Mensuels Épinglés */}
            <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                    <div className="flex items-center gap-2.5">
                        <Pin size={15} className="text-amber-400" />
                        <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
                            Budgets Mensuels
                        </h3>
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded border border-amber-500/40 text-amber-400 bg-amber-500/10">
                            {pinnedBudgetCards.length} ÉPINGLÉ(S)
                        </span>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={openPinModal}
                            className="px-2.5 py-1 rounded-lg border border-amber-500/50 text-amber-400 hover:bg-amber-500 hover:text-black text-[11px] font-mono font-bold transition-colors"
                        >
                            GÉRER
                        </button>
                        <button
                            type="button"
                            onClick={() => onNavigateTab('analytics')}
                            className="px-2.5 py-1 rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-[11px] font-mono font-bold transition-colors"
                        >
                            TOUT VOIR
                        </button>
                    </div>
                </div>

                {pinnedBudgetCards.length === 0 ? (
                    <div className="border border-dashed border-zinc-300 dark:border-zinc-800 rounded-xl p-4 text-center">
                        <p className="text-xs text-zinc-500 mb-2">
                            {categoriesWithBudget.length === 0
                                ? 'Aucun plafond mensuel défini. Configurez vos enveloppes dans Paramètres > Budgets.'
                                : 'Aucun budget épinglé sur le tableau de bord.'}
                        </p>
                        {categoriesWithBudget.length > 0 && (
                            <button
                                type="button"
                                onClick={openPinModal}
                                className="px-3 py-1.5 rounded-lg bg-amber-500 text-black text-xs font-mono font-bold hover:bg-amber-400 transition-colors"
                            >
                                + ÉPINGLER UN BUDGET
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {pinnedBudgetCards.map(b => (
                            <div
                                key={b.cat}
                                className={`bg-white dark:bg-[#111113] rounded-xl p-3.5 border ${
                                    b.exceeded
                                        ? 'border-rose-500/70'
                                        : b.pct > 80
                                            ? 'border-amber-500/60'
                                            : 'border-zinc-200 dark:border-zinc-800'
                                }`}
                            >
                                <div className="flex items-center justify-between gap-2 mb-2">
                                    <span className="text-xs font-mono font-bold uppercase text-zinc-900 dark:text-white truncate">{b.cat}</span>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <span className={`text-xs font-mono font-bold ${b.exceeded ? 'text-rose-500' : b.pct > 80 ? 'text-amber-400' : 'text-emerald-500'}`}>
                                            {b.pct.toFixed(0)} %
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => unpinBudget(b.cat)}
                                            className="p-0.5 rounded border border-rose-500/40 text-rose-500 hover:bg-rose-500 hover:text-white transition-colors"
                                            title="Dépingler"
                                        >
                                            <X size={11} />
                                        </button>
                                    </div>
                                </div>
                                <div className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-900 rounded-full overflow-hidden mb-2">
                                    <div
                                        className={`h-full transition-all ${b.exceeded ? 'bg-rose-500' : b.pct > 80 ? 'bg-amber-400' : 'bg-emerald-500'}`}
                                        style={{ width: `${Math.min(100, b.pct)}%` }}
                                    />
                                </div>
                                <div className="flex items-center justify-between text-[11px] font-mono">
                                    <span>
                                        <strong className="text-zinc-900 dark:text-white">{formatEuro(b.spent)}</strong>
                                        <span className="text-zinc-500"> / {formatEuro(b.ceiling)}</span>
                                    </span>
                                    {b.exceeded ? (
                                        <span className="text-rose-500 font-bold">DÉPASSÉ : {formatEuro(Math.abs(b.rest))}</span>
                                    ) : (
                                        <span className="text-emerald-500">DISPO : {formatEuro(b.rest)}</span>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Graphique Évolution + Projection */}
            <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                    <div>
                        <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
                            Évolution du compte (Historique + Projection)
                        </h3>
                        <p className="text-[11px] font-mono text-zinc-500 mt-0.5">
                            Trait plein : réel passé • Pointillé bleu : projection future
                        </p>
                    </div>
                    <div className="flex gap-1.5">
                        {[7, 15, 30].map(d => (
                            <button
                                key={d}
                                type="button"
                                onClick={() => setHorizonDays(d)}
                                className={`px-3 py-1 rounded-lg text-xs font-mono font-bold border transition-colors ${
                                    horizonDays === d
                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white'
                                        : 'bg-white dark:bg-[#111113] text-zinc-500 border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-white'
                                }`}
                            >
                                {d} JOURS
                            </button>
                        ))}
                    </div>
                </div>
                <div className="w-full h-[260px] relative">
                    <canvas ref={canvasRef} className="w-full h-full block" />
                </div>
            </div>

            {/* Tableaux bas : Prochaines échéances + Dernières transactions */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Prochaines échéances */}
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5">
                    <div className="flex items-center justify-between mb-4 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                        <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white flex items-center gap-2">
                            <CalendarClock size={15} className="text-zinc-500" /> Prochaines échéances (30J)
                        </h3>
                        <button
                            type="button"
                            onClick={() => onNavigateTab('transactions')}
                            className="text-[11px] font-mono font-bold text-zinc-500 hover:text-zinc-900 dark:hover:text-white flex items-center gap-1"
                        >
                            GÉRER <ArrowRight size={12} />
                        </button>
                    </div>

                    {upcomingFlows.length === 0 ? (
                        <p className="text-xs text-zinc-500 text-center py-6">Aucune échéance programmée sur les 30 prochains jours.</p>
                    ) : (
                        <div className="space-y-2">
                            {upcomingFlows.map((item, idx) => (
                                <div key={`${item.source}-${item.id}-${idx}`} className="flex items-center justify-between gap-3 p-3 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs">
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2 mb-0.5">
                                            <span className="font-mono text-[11px] text-zinc-500">{item.date}</span>
                                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border ${
                                                item.isTransfer
                                                    ? 'border-sky-500/40 text-sky-400'
                                                    : item.source === 'RÉCURRENT'
                                                        ? 'border-purple-500/40 text-purple-400'
                                                        : 'border-amber-500/40 text-amber-400'
                                            }`}>
                                                {item.isTransfer ? 'VIREMENT' : item.source}
                                            </span>
                                        </div>
                                        <p className="font-semibold text-zinc-900 dark:text-white truncate">{item.description}</p>
                                    </div>
                                    <div className="flex items-center gap-2.5 shrink-0">
                                        <span className={`font-mono font-bold ${
                                            item.isTransfer
                                                ? 'text-sky-400'
                                                : item.impact >= 0
                                                    ? 'text-emerald-500'
                                                    : 'text-rose-500'
                                        }`}>
                                            {item.isTransfer && item.impact === 0
                                                ? `⇄ ${formatEuro(item.amount)}`
                                                : `${item.impact >= 0 ? '+' : ''}${formatEuro(item.impact)}`}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => onValidateFutureItem(item)}
                                            className="px-2 py-1 rounded border border-emerald-500/50 text-emerald-500 hover:bg-emerald-500 hover:text-black font-mono font-bold text-[10px] transition-colors flex items-center gap-1"
                                            title="Valider et comptabiliser aujourd'hui"
                                        >
                                            <Check size={11} /> VALIDER
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Dernières transactions réelles */}
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5">
                    <div className="flex items-center justify-between mb-4 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                        <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white flex items-center gap-2">
                            <Repeat size={15} className="text-zinc-500" /> Dernières transactions réelles
                        </h3>
                        <button
                            type="button"
                            onClick={() => onNavigateTab('transactions')}
                            className="text-[11px] font-mono font-bold text-zinc-500 hover:text-zinc-900 dark:hover:text-white flex items-center gap-1"
                        >
                            HISTORIQUE <ArrowRight size={12} />
                        </button>
                    </div>

                    {recentTransactions.length === 0 ? (
                        <p className="text-xs text-zinc-500 text-center py-6">Aucune opération enregistrée.</p>
                    ) : (
                        <div className="space-y-2">
                            {recentTransactions.map(t => {
                                const tags = extractTags(t.description);
                                const cleanDesc = stripTags(t.description) || t.description || '—';
                                const transfer = isTransferTx(t);
                                return (
                                    <div key={t.id} className="flex items-center justify-between gap-3 p-3 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs">
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 mb-0.5 text-[11px] font-mono text-zinc-500">
                                                <span>{toISODate(t.date)}</span>
                                                <span>•</span>
                                                <span className="truncate">{getAccountName(t.accountId || t.account_id)}</span>
                                                {transfer && (
                                                    <span className="px-1 rounded border border-sky-500/40 text-sky-400 text-[9px] flex items-center gap-0.5">
                                                        <ArrowRightLeft size={9} /> VIR
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="font-semibold text-zinc-900 dark:text-white truncate">{cleanDesc}</span>
                                                {tags.map(tag => (
                                                    <button
                                                        key={tag}
                                                        type="button"
                                                        onClick={() => onSelectTag(tag)}
                                                        className="px-1.5 py-0.5 rounded bg-sky-500/10 border border-sky-500/30 text-sky-400 hover:bg-sky-500/20 text-[10px] font-mono font-bold"
                                                    >
                                                        {tag}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                        <span className={`font-mono font-bold shrink-0 ${t.type === 'income' ? 'text-emerald-500' : 'text-rose-500'}`}>
                                            {t.type === 'income' ? '+' : '-'}{formatEuro(t.amount)}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>

            {/* Modal Gestion des Budgets Épinglés */}
            {isPinModalOpen && (
                <div
                    className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
                    onClick={() => setIsPinModalOpen(false)}
                >
                    <div
                        className="w-full max-w-md bg-white dark:bg-[#111113] border border-amber-500/60 rounded-2xl p-5 shadow-2xl"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between pb-3 mb-4 border-b border-zinc-200 dark:border-zinc-800">
                            <h4 className="text-sm font-mono font-bold uppercase text-zinc-900 dark:text-white">
                                Budgets Épinglés au Dashboard
                            </h4>
                            <button type="button" onClick={() => setIsPinModalOpen(false)} className="text-zinc-500 hover:text-white">
                                <X size={16} />
                            </button>
                        </div>

                        <div className="flex gap-2 mb-3">
                            <button
                                type="button"
                                onClick={() => setPinSelection([...categoriesWithBudget])}
                                className="px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 text-[10px] font-mono font-bold text-zinc-700 dark:text-zinc-300"
                            >
                                TOUT ÉPINGLER
                            </button>
                            <button
                                type="button"
                                onClick={() => setPinSelection([])}
                                className="px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 text-[10px] font-mono font-bold text-zinc-700 dark:text-zinc-300"
                            >
                                TOUT DÉPINGLER
                            </button>
                        </div>

                        <div className="max-h-64 overflow-y-auto space-y-1.5">
                            {categoriesWithBudget.length === 0 ? (
                                <p className="text-xs text-zinc-500 text-center py-6">
                                    Aucun plafond configuré. Définissez vos budgets mensuels dans Paramètres.
                                </p>
                            ) : (
                                categoriesWithBudget.map(cat => {
                                    const checked = pinSelection.includes(cat);
                                    const ceiling = budgetConfig.categoryBudgets[cat];
                                    return (
                                        <label
                                            key={cat}
                                            className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 cursor-pointer"
                                        >
                                            <div className="flex items-center gap-2.5">
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() => setPinSelection(prev =>
                                                        prev.includes(cat) ? prev.filter(c => c !== cat) : [...prev, cat]
                                                    )}
                                                    className="accent-amber-500 w-4 h-4"
                                                />
                                                <span className="text-xs font-semibold text-zinc-900 dark:text-white">{cat}</span>
                                            </div>
                                            <span className="text-[10px] font-mono text-zinc-500">{formatEuro(ceiling)} / mois</span>
                                        </label>
                                    );
                                })
                            )}
                        </div>

                        <div className="flex justify-end gap-2 mt-4 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                            <button
                                type="button"
                                onClick={() => setIsPinModalOpen(false)}
                                className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-mono text-zinc-500"
                            >
                                ANNULER
                            </button>
                            <button
                                type="button"
                                onClick={savePinnedBudgets}
                                className="px-4 py-1.5 rounded-lg bg-amber-500 text-black text-xs font-mono font-bold hover:bg-amber-400"
                            >
                                ENREGISTRER
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
