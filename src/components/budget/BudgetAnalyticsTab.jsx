import { useEffect, useMemo, useRef, useState } from 'react';
import {
    Printer, TrendingUp, TrendingDown, Activity, ShieldCheck, Pin, Tag, ArrowRight, RotateCcw, X
} from 'lucide-react';
import {
    DEFAULT_CATEGORY_PALETTE,
    getTodayISO,
    toISODate,
    addDaysISO,
    formatEuro,
    extractTags,
    stripTags,
    isTransferTx,
    resolveCategoryChartColors,
    resolveCategoryLabel,
    getVisibleAccounts,
    calculateTotalBalance,
    calculateSafetyBase,
    getSimulatedFutureFlows,
    loadWhatIfSimulation,
    getAllWhatIfFlows,
} from '../../utils/budgetEngine';

function DonutChart({ dataMap, total, emptyLabel, customColors = {}, onChangeCategoryColor }) {
    const canvasRef = useRef(null);
    const [editingCat, setEditingCat] = useState(null);

    const categories = useMemo(
        () => Object.keys(dataMap)
            .map(name => ({ name, amount: dataMap[name] }))
            .filter(c => c.amount > 0)
            .sort((a, b) => b.amount - a.amount),
        [dataMap]
    );

    const colorMap = useMemo(
        () => resolveCategoryChartColors(categories.map(c => c.name), customColors),
        [categories, customColors]
    );

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const size = 200;
        const dpr = window.devicePixelRatio || 1;
        canvas.width = size * dpr;
        canvas.height = size * dpr;
        canvas.style.width = `${size}px`;
        canvas.style.height = `${size}px`;
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, size, size);

        const cx = size / 2;
        const cy = size / 2;
        const radius = 76;
        const isDark = typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : true;

        if (categories.length === 0 || total <= 0) {
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            ctx.strokeStyle = isDark ? '#27272a' : '#e4e4e7';
            ctx.lineWidth = 20;
            ctx.stroke();

            ctx.fillStyle = '#71717a';
            ctx.font = '11px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(emptyLabel || 'AUCUNE DONNÉE', cx, cy);
            return;
        }

        let currentAngle = -Math.PI / 2;
        categories.forEach((cat) => {
            const slice = (cat.amount / total) * Math.PI * 2;
            ctx.beginPath();
            ctx.arc(cx, cy, radius, currentAngle, currentAngle + slice);
            ctx.strokeStyle = colorMap[cat.name] || '#71717a';
            ctx.lineWidth = 22;
            ctx.stroke();
            currentAngle += slice;
        });

        ctx.fillStyle = isDark ? '#fafafa' : '#18181b';
        ctx.font = 'bold 12px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(formatEuro(total), cx, cy);
    }, [categories, colorMap, total, emptyLabel]);

    const activeHex = editingCat ? (colorMap[editingCat] || '#3b82f6') : '#3b82f6';
    const hasCustomActive = Boolean(editingCat && customColors?.[editingCat]);

    return (
        <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-4 items-center">
                <div className="mx-auto">
                    <canvas ref={canvasRef} />
                </div>
                <div className="max-h-52 overflow-y-auto pr-1">
                    {categories.length === 0 ? (
                        <p className="text-xs text-zinc-500 py-4 text-center">Aucune donnée sur cette période.</p>
                    ) : (
                        <table className="w-full text-xs">
                            <thead>
                                <tr className="text-[10px] font-mono uppercase text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                                    <th className="text-left pb-1.5">Catégorie</th>
                                    <th className="text-right pb-1.5">Montant</th>
                                    <th className="text-right pb-1.5">%</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
                                {categories.map((cat) => {
                                    const pct = total > 0 ? ((cat.amount / total) * 100).toFixed(1) : '0.0';
                                    const catColor = colorMap[cat.name] || '#71717a';
                                    const isEditing = editingCat === cat.name;
                                    return (
                                        <tr key={cat.name}>
                                            <td className="py-1.5 pr-2">
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditingCat(isEditing ? null : cat.name)}
                                                        className={`w-3.5 h-3.5 rounded-sm shrink-0 border transition-transform hover:scale-125 ${
                                                            isEditing ? 'ring-2 ring-zinc-900 dark:ring-white scale-110 border-white' : 'border-black/20 dark:border-white/20'
                                                        }`}
                                                        style={{ backgroundColor: catColor }}
                                                        title="Choisir la couleur de cette catégorie"
                                                        aria-label={`Choisir la couleur pour ${cat.name}`}
                                                    />
                                                    <span className="text-zinc-800 dark:text-zinc-200 truncate max-w-[150px]">{cat.name}</span>
                                                </div>
                                            </td>
                                            <td className="py-1.5 text-right font-mono font-bold text-zinc-900 dark:text-white whitespace-nowrap">{formatEuro(cat.amount)}</td>
                                            <td className="py-1.5 text-right font-mono text-zinc-500 pl-2">{pct}%</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>

            {editingCat && onChangeCategoryColor && (
                <div className="p-3 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                        <span className="w-3 h-3 rounded-sm shrink-0 border border-black/20" style={{ backgroundColor: activeHex }} />
                        <span className="font-mono font-bold text-[11px] text-zinc-900 dark:text-white truncate max-w-[190px]">
                            {editingCat}
                        </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                        {DEFAULT_CATEGORY_PALETTE.slice(0, 14).map((hex) => (
                            <button
                                key={hex}
                                type="button"
                                onClick={() => onChangeCategoryColor(editingCat, hex)}
                                className={`w-4 h-4 rounded-full border transition-transform hover:scale-125 ${
                                    activeHex === hex ? 'ring-2 ring-zinc-900 dark:ring-white scale-110 border-white' : 'border-black/20'
                                }`}
                                style={{ backgroundColor: hex }}
                                title={hex}
                            />
                        ))}
                        <label
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090b] text-[10px] font-mono font-bold text-zinc-700 dark:text-zinc-200 cursor-pointer hover:border-zinc-400"
                            title="Palette libre"
                        >
                            <span>Perso</span>
                            <input
                                type="color"
                                value={activeHex}
                                onChange={(e) => onChangeCategoryColor(editingCat, e.target.value)}
                                className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                            />
                        </label>
                        {hasCustomActive && (
                            <button
                                type="button"
                                onClick={() => onChangeCategoryColor(editingCat, null)}
                                className="px-2 py-0.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[10px] font-mono text-zinc-500 hover:text-zinc-900 dark:hover:text-white flex items-center gap-1"
                                title="Revenir à une couleur automatique distincte"
                            >
                                <RotateCcw size={10} /> Auto
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setEditingCat(null)}
                            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                            title="Fermer"
                        >
                            <X size={13} />
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}

function DiagnosticSection({ title, total, catMap, poles, isExpense, onGoToSettings }) {
    const stats = useMemo(() => {
        const assigned = new Set();
        const poleList = (poles || []).map(p => {
            let sum = 0;
            const details = [];
            (p.categories || []).forEach(cat => {
                assigned.add(cat);
                const val = Number(catMap[cat]) || 0;
                if (val > 0) {
                    sum += val;
                    details.push({ name: cat, amount: val });
                }
            });
            return {
                id: p.id,
                name: p.nom,
                color: p.couleur || (isExpense ? '#ef4444' : '#10b981'),
                amount: sum,
                assignedCount: (p.categories || []).length,
                details: details.sort((a, b) => b.amount - a.amount),
            };
        });

        let orphanSum = 0;
        const orphanDetails = [];
        Object.keys(catMap).forEach(cat => {
            const val = Number(catMap[cat]) || 0;
            if (!assigned.has(cat) && val > 0) {
                orphanSum += val;
                orphanDetails.push({ name: cat, amount: val });
            }
        });
        if (orphanSum > 0) {
            poleList.push({
                id: 'grp_orphan',
                name: 'Autres (Non assignés)',
                color: '#71717a',
                amount: orphanSum,
                assignedCount: orphanDetails.length,
                details: orphanDetails.sort((a, b) => b.amount - a.amount),
            });
        }
        return poleList;
    }, [poles, catMap, isExpense]);

    return (
        <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                <h4 className={`text-xs font-mono font-bold uppercase tracking-wider ${isExpense ? 'text-rose-500' : 'text-emerald-500'}`}>
                    {title}
                </h4>
                <div className="flex items-center gap-3">
                    <span className={`font-mono font-bold text-sm ${isExpense ? 'text-rose-500' : 'text-emerald-500'}`}>
                        {isExpense ? '-' : '+'}{formatEuro(total)}
                    </span>
                    {onGoToSettings && (
                        <button
                            type="button"
                            onClick={onGoToSettings}
                            className="px-2.5 py-1 rounded-lg border border-zinc-300 dark:border-zinc-700 text-[10px] font-mono font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                        >
                            CONFIGURER PÔLES
                        </button>
                    )}
                </div>
            </div>

            {/* Barre empilée */}
            <div className="w-full h-3 bg-zinc-200 dark:bg-zinc-900 rounded-full overflow-hidden flex mb-4 border border-zinc-300 dark:border-zinc-800">
                {total > 0 && stats.map(p => {
                    const pct = (p.amount / total) * 100;
                    if (pct <= 0) return null;
                    return (
                        <div
                            key={p.id}
                            style={{ width: `${pct.toFixed(2)}%`, backgroundColor: p.color }}
                            title={`${p.name} : ${formatEuro(p.amount)} (${pct.toFixed(1)}%)`}
                            className="h-full transition-all"
                        />
                    );
                })}
            </div>

            {total <= 0 ? (
                <p className="text-xs text-zinc-500 text-center py-4">Aucune opération sur cette période.</p>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {stats.map(p => {
                        const pct = total > 0 ? (p.amount / total) * 100 : 0;
                        return (
                            <div
                                key={p.id}
                                className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 flex flex-col justify-between"
                                style={{ borderTopWidth: '3px', borderTopColor: p.color }}
                            >
                                <div>
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="text-xs font-mono font-bold uppercase" style={{ color: p.color }}>{p.name}</span>
                                        <span className="text-xs font-mono font-bold text-zinc-900 dark:text-white">{pct.toFixed(1)} %</span>
                                    </div>
                                    <div className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-900 rounded-full overflow-hidden mb-3">
                                        <div className="h-full" style={{ width: `${Math.min(100, pct)}%`, backgroundColor: p.color }} />
                                    </div>
                                    <p className="text-lg font-mono font-bold text-zinc-900 dark:text-white mb-3">{formatEuro(p.amount)}</p>
                                </div>
                                <div className="flex flex-wrap gap-1.5 pt-2.5 border-t border-zinc-200 dark:border-zinc-800">
                                    {p.details.length > 0 ? (
                                        <>
                                            {p.details.slice(0, 4).map(d => (
                                                <span key={d.name} className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono text-zinc-600 dark:text-zinc-400">
                                                    {d.name}: {formatEuro(d.amount)}
                                                </span>
                                            ))}
                                            {p.details.length > 4 && (
                                                <span className="text-[10px] font-mono text-zinc-500">+{p.details.length - 4} autre(s)</span>
                                            )}
                                        </>
                                    ) : (
                                        <span className="text-[10px] font-mono text-zinc-500">{p.assignedCount} catégorie(s) assignée(s)</span>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

export default function BudgetAnalyticsTab({
    accounts,
    transactions,
    scheduled,
    recurring,
    safetyBases,
    budgetConfig,
    onUpdateSettings,
    onNavigateTab,
    onSelectTag,
}) {
    const today = getTodayISO();
    const now = new Date();
    const [accountFilter, setAccountFilter] = useState('ALL');
    const [periodMode, setPeriodMode] = useState('ce_mois');
    const [dateStart, setDateStart] = useState(toISODate(new Date(now.getFullYear(), now.getMonth(), 1)));
    const [dateEnd, setDateEnd] = useState(toISODate(new Date(now.getFullYear(), now.getMonth() + 1, 0)));
    const [includeWhatIf, setIncludeWhatIf] = useState(true);
    const chartRef = useRef(null);

    const visibleAccounts = useMemo(
        () => getVisibleAccounts(accounts, budgetConfig.hiddenAccounts),
        [accounts, budgetConfig.hiddenAccounts]
    );

    const applyPeriod = (mode) => {
        setPeriodMode(mode);
        const y = now.getFullYear();
        const m = now.getMonth();
        if (mode === 'ce_mois') {
            setDateStart(toISODate(new Date(y, m, 1)));
            setDateEnd(toISODate(new Date(y, m + 1, 0)));
        } else if (mode === 'mois_dernier') {
            setDateStart(toISODate(new Date(y, m - 1, 1)));
            setDateEnd(toISODate(new Date(y, m, 0)));
        } else if (mode === 'annee') {
            setDateStart(`${y}-01-01`);
            setDateEnd(`${y}-12-31`);
        } else if (mode === 'proj_3m') {
            setDateStart(today);
            setDateEnd(addDaysISO(today, 90));
        } else if (mode === 'proj_6m') {
            setDateStart(today);
            setDateEnd(addDaysISO(today, 180));
        } else if (mode === 'tout') {
            setDateStart('2020-01-01');
            setDateEnd(addDaysISO(today, 365));
        }
    };

    const sim = useMemo(() => loadWhatIfSimulation(), []);
    const hasWhatIf = (sim.chocs?.length || 0) > 0 || (sim.vars?.length || 0) > 0;

    // Agrégation complète sur la période
    const analysis = useMemo(() => {
        const visibleIds = new Set(visibleAccounts.map(a => String(a.id)));
        const txInPeriod = (transactions || []).filter(t => {
            const d = toISODate(t.date);
            if (d < dateStart || d > dateEnd || d > today) return false;
            const accId = String(t.accountId || t.account_id || '');
            if (accountFilter === 'ALL') return visibleIds.size === 0 || visibleIds.has(accId);
            return accId === String(accountFilter);
        });

        const futureFlows = dateEnd > today
            ? getSimulatedFutureFlows(
                scheduled,
                recurring,
                budgetConfig.recurringMeta,
                accounts,
                budgetConfig.hiddenAccounts,
                dateStart > today ? dateStart : addDaysISO(today, 1),
                dateEnd,
                accountFilter
            )
            : [];

        const whatIfFlows = hasWhatIf
            ? getAllWhatIfFlows(sim.chocs, sim.vars, dateStart > today ? dateStart : today, dateEnd, accountFilter)
            : [];

        let totalIn = 0;
        let totalOut = 0;
        let transferVolume = 0;
        const expenseByCat = {};
        const incomeByCat = {};
        const expensesList = [];

        txInPeriod.forEach(t => {
            const amt = Number(t.amount) || 0;
            const transfer = isTransferTx(t);
            const cat = resolveCategoryLabel(t.category, t.type);
            if (transfer) {
                if (accountFilter === 'ALL') {
                    if (t.type === 'expense') transferVolume += amt;
                    return;
                }
                transferVolume += amt;
            }
            if (t.type === 'income') {
                totalIn += amt;
                incomeByCat[cat] = (incomeByCat[cat] || 0) + amt;
            } else if (t.type === 'expense') {
                totalOut += amt;
                expenseByCat[cat] = (expenseByCat[cat] || 0) + amt;
                expensesList.push({ ...t, resolvedCat: cat, dateISO: toISODate(t.date) });
            }
        });

        futureFlows.forEach(f => {
            const amt = Number(f.amount) || 0;
            if (f.isTransfer) {
                transferVolume += amt;
                if (accountFilter === 'ALL') return;
            }
            if (f.impact > 0) {
                totalIn += f.impact;
                incomeByCat[f.category] = (incomeByCat[f.category] || 0) + f.impact;
            } else if (f.impact < 0) {
                const absVal = Math.abs(f.impact);
                totalOut += absVal;
                expenseByCat[f.category] = (expenseByCat[f.category] || 0) + absVal;
                expensesList.push({
                    id: `fut-${f.id}-${f.date}`,
                    dateISO: f.date,
                    accountId: f.accountId,
                    resolvedCat: f.category,
                    description: `[PRÉVU] ${f.description}`,
                    amount: absVal,
                });
            }
        });

        let whatIfImpact = 0;
        let whatIfCount = 0;
        if (hasWhatIf && includeWhatIf) {
            whatIfFlows.forEach(s => {
                const m = Number(s.amount) || 0;
                whatIfImpact += m;
                whatIfCount++;
                const cat = s.category || (m >= 0 ? 'Autre revenu' : 'Autre dépense');
                if (m >= 0) {
                    totalIn += m;
                    incomeByCat[cat] = (incomeByCat[cat] || 0) + m;
                } else {
                    const absM = Math.abs(m);
                    totalOut += absM;
                    expenseByCat[cat] = (expenseByCat[cat] || 0) + absM;
                    expensesList.push({
                        id: `sim-${s.id}`,
                        dateISO: s.date,
                        accountId: s.accountId === 'ALL' ? visibleAccounts[0]?.id : s.accountId,
                        resolvedCat: cat,
                        description: `[SIMULATION] ${s.description}`,
                        amount: absM,
                    });
                }
            });
        } else if (hasWhatIf) {
            whatIfFlows.forEach(s => { whatIfImpact += Number(s.amount) || 0; });
        }

        const netResult = totalIn - totalOut;
        const savingsRate = totalIn > 0 ? (netResult / totalIn) * 100 : 0;

        let endBalance = 0;
        if (dateEnd <= today) {
            endBalance = calculateTotalBalance(accounts, transactions, budgetConfig.hiddenAccounts, accountFilter, dateEnd);
        } else {
            endBalance = calculateTotalBalance(accounts, transactions, budgetConfig.hiddenAccounts, accountFilter, today);
            const allFut = getSimulatedFutureFlows(scheduled, recurring, budgetConfig.recurringMeta, accounts, budgetConfig.hiddenAccounts, addDaysISO(today, 1), dateEnd, accountFilter);
            allFut.forEach(fl => { endBalance += fl.impact; });
            if (hasWhatIf && includeWhatIf) {
                getAllWhatIfFlows(sim.chocs, sim.vars, today, dateEnd, accountFilter).forEach(s => {
                    endBalance += Number(s.amount) || 0;
                });
            }
        }

        const dt1 = new Date(dateStart);
        const dt2 = new Date(dateEnd);
        const daysCount = Math.max(1, Math.round((dt2 - dt1) / (1000 * 60 * 60 * 24)) + 1);

        let topCatName = '—';
        let topCatAmount = 0;
        Object.keys(expenseByCat).forEach(c => {
            if (expenseByCat[c] > topCatAmount) {
                topCatAmount = expenseByCat[c];
                topCatName = c;
            }
        });

        const top10 = [...expensesList].sort((a, b) => Number(b.amount) - Number(a.amount)).slice(0, 10);

        return {
            totalIn,
            totalOut,
            netResult,
            savingsRate,
            endBalance,
            daysCount,
            opCount: txInPeriod.length + futureFlows.length + whatIfCount,
            transferVolume,
            topCatName,
            topCatAmount,
            expenseByCat,
            incomeByCat,
            top10,
            whatIfImpact,
        };
    }, [visibleAccounts, transactions, scheduled, recurring, budgetConfig, accounts, accountFilter, dateStart, dateEnd, today, hasWhatIf, includeWhatIf, sim]);

    const baseSecu = useMemo(
        () => calculateSafetyBase(safetyBases, accounts, budgetConfig.hiddenAccounts, accountFilter),
        [safetyBases, accounts, budgetConfig.hiddenAccounts, accountFilter]
    );

    // Courbe temporelle de la période
    useEffect(() => {
        const canvas = chartRef.current;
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

            const dtDeb = new Date(dateStart);
            const dtFin = new Date(dateEnd);
            const nbJours = Math.max(1, Math.round((dtFin - dtDeb) / (1000 * 60 * 60 * 24)) + 1);
            const step = Math.max(1, Math.ceil(nbJours / 50));

            const futureFlows = dateEnd > today
                ? getSimulatedFutureFlows(scheduled, recurring, budgetConfig.recurringMeta, accounts, budgetConfig.hiddenAccounts, addDaysISO(today, 1), dateEnd, accountFilter)
                : [];
            const simFlows = (hasWhatIf && includeWhatIf && dateEnd >= today)
                ? getAllWhatIfFlows(sim.chocs, sim.vars, today, dateEnd, accountFilter)
                : [];
            const todayBal = calculateTotalBalance(accounts, transactions, budgetConfig.hiddenAccounts, accountFilter, today);

            const points = [];
            for (let i = 0; i < nbJours; i += step) {
                const dISO = addDaysISO(dateStart, i);
                if (dISO > dateEnd) break;
                const isFut = dISO > today;
                let val = 0;
                if (!isFut) {
                    val = calculateTotalBalance(accounts, transactions, budgetConfig.hiddenAccounts, accountFilter, dISO);
                } else {
                    val = todayBal;
                    futureFlows.forEach(f => { if (f.date > today && f.date <= dISO) val += f.impact; });
                    simFlows.forEach(s => { if (s.date >= today && s.date <= dISO) val += Number(s.amount) || 0; });
                }
                points.push({ date: dISO, value: val, future: isFut });
            }
            if (points.length < 2) return;

            const vals = points.map(p => p.value);
            if (baseSecu > 0) vals.push(baseSecu);
            let minVal = Math.min(...vals);
            let maxVal = Math.max(...vals);
            const margin = Math.max(50, (maxVal - minVal) * 0.15);
            minVal -= margin;
            maxVal += margin;

            const padL = 72, padR = 24, padT = 20, padB = 30;
            const plotW = W - padL - padR;
            const plotH = H - padT - padB;
            const getX = (idx) => padL + (idx / (points.length - 1)) * plotW;
            const getY = (v) => padT + plotH - ((v - minVal) / (maxVal - minVal)) * plotH;

            ctx.strokeStyle = '#27272a';
            ctx.lineWidth = 1;
            ctx.fillStyle = '#71717a';
            ctx.font = '11px ui-monospace, monospace';
            for (let i = 0; i <= 4; i++) {
                const v = minVal + (i / 4) * (maxVal - minVal);
                const y = getY(v);
                ctx.beginPath();
                ctx.moveTo(padL, y);
                ctx.lineTo(W - padR, y);
                ctx.stroke();
                ctx.fillText(`${Math.round(v)} €`, 6, y + 4);
            }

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

            let lastPastIdx = -1;
            ctx.strokeStyle = '#10b981';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            points.forEach((p, idx) => {
                if (!p.future) {
                    const x = getX(idx);
                    const y = getY(p.value);
                    if (lastPastIdx === -1) ctx.moveTo(x, y);
                    else ctx.lineTo(x, y);
                    lastPastIdx = idx;
                }
            });
            if (lastPastIdx >= 0) ctx.stroke();

            if (lastPastIdx < points.length - 1) {
                ctx.save();
                ctx.strokeStyle = '#38bdf8';
                ctx.lineWidth = 2;
                ctx.setLineDash([5, 5]);
                ctx.beginPath();
                const startIdx = Math.max(0, lastPastIdx);
                ctx.moveTo(getX(startIdx), getY(points[startIdx].value));
                for (let i = startIdx + 1; i < points.length; i++) {
                    ctx.lineTo(getX(i), getY(points[i].value));
                }
                ctx.stroke();
                ctx.restore();

                if (lastPastIdx >= 0) {
                    const xToday = getX(lastPastIdx);
                    ctx.strokeStyle = '#3f3f46';
                    ctx.beginPath();
                    ctx.moveTo(xToday, padT);
                    ctx.lineTo(xToday, H - padB);
                    ctx.stroke();
                    ctx.fillStyle = '#e4e4e7';
                    ctx.fillText("AUJOURD'HUI", xToday - 36, H - 8);
                }
            }

            ctx.fillStyle = '#71717a';
            ctx.fillText(points[0].date, padL, H - 8);
            ctx.fillText(points[points.length - 1].date, W - padR - 72, H - 8);
        };

        draw();
        const ro = new ResizeObserver(draw);
        if (chartRef.current?.parentElement) ro.observe(chartRef.current.parentElement);
        return () => ro.disconnect();
    }, [dateStart, dateEnd, accountFilter, today, scheduled, recurring, budgetConfig, accounts, transactions, baseSecu, hasWhatIf, includeWhatIf, sim]);

    // Budgets mensuels du mois en cours
    const monthlyBudgetCards = useMemo(() => {
        const monthPrefix = today.slice(0, 7);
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
            if (toISODate(t.date).startsWith(monthPrefix)) {
                const cat = resolveCategoryLabel(t.category, 'expense');
                spentByCat[cat] = (spentByCat[cat] || 0) + (Number(t.amount) || 0);
            }
        });
        const budgets = budgetConfig.categoryBudgets || {};
        return Object.keys(budgets)
            .filter(cat => Number(budgets[cat]) > 0)
            .map(cat => {
                const ceiling = Number(budgets[cat]) || 0;
                const spent = Math.round((spentByCat[cat] || 0) * 100) / 100;
                const pct = ceiling > 0 ? (spent / ceiling) * 100 : 0;
                const rest = Math.round((ceiling - spent) * 100) / 100;
                const pinned = (budgetConfig.pinnedBudgets || []).includes(cat);
                return { cat, ceiling, spent, pct, rest, exceeded: rest < 0, pinned };
            });
    }, [today, visibleAccounts, transactions, accountFilter, budgetConfig.categoryBudgets, budgetConfig.pinnedBudgets]);

    const togglePinBudget = (cat) => {
        const current = budgetConfig.pinnedBudgets || [];
        const next = current.includes(cat) ? current.filter(c => c !== cat) : [...current, cat];
        onUpdateSettings({ pinnedBudgets: next });
    };

    const handleChangeCategoryColor = (catName, hexOrNull) => {
        if (!onUpdateSettings || !catName) return;
        const next = { ...(budgetConfig.categoryColors || {}) };
        if (hexOrNull) next[catName] = String(hexOrNull).toLowerCase();
        else delete next[catName];
        onUpdateSettings({ categoryColors: next });
    };

    const getAccountName = (id) => accounts.find(a => String(a.id) === String(id))?.name || 'Compte';

    return (
        <div className="space-y-6">
            {/* Barre de filtrage */}
            <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                        {[
                            { id: 'ce_mois', label: 'Ce mois' },
                            { id: 'mois_dernier', label: 'Mois précédent' },
                            { id: 'annee', label: 'Année en cours' },
                            { id: 'proj_3m', label: '+3 Mois (Proj.)' },
                            { id: 'proj_6m', label: '+6 Mois (Proj.)' },
                            { id: 'tout', label: 'Tout' },
                        ].map(p => (
                            <button
                                key={p.id}
                                type="button"
                                onClick={() => applyPeriod(p.id)}
                                className={`px-3 py-1.5 rounded-lg text-[11px] font-mono font-bold uppercase border transition-colors ${
                                    periodMode === p.id
                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white'
                                        : 'bg-white dark:bg-[#111113] text-zinc-500 border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-white'
                                }`}
                            >
                                {p.label}
                            </button>
                        ))}
                    </div>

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

                <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-500">
                    <span>DU</span>
                    <input
                        type="date"
                        value={dateStart}
                        onChange={(e) => { setPeriodMode('custom'); setDateStart(e.target.value); }}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white"
                    />
                    <span>AU</span>
                    <input
                        type="date"
                        value={dateEnd}
                        onChange={(e) => { setPeriodMode('custom'); setDateEnd(e.target.value); }}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white"
                    />
                </div>
            </div>

            {/* Bannière What-If */}
            {hasWhatIf && (
                <div className="bg-amber-500/10 border border-amber-500/50 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono">
                        <span className="px-2 py-0.5 rounded bg-amber-500 text-black font-bold text-[10px]">SIMULATION WHAT-IF ACTIVE</span>
                        <span className="text-amber-400 font-bold">
                            {sim.chocs?.length || 0} choc(s) | {sim.vars?.length || 0} récurrence(s)
                        </span>
                        <span className={analysis.whatIfImpact >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                            Impact période : {analysis.whatIfImpact >= 0 ? '+' : ''}{formatEuro(analysis.whatIfImpact)}
                        </span>
                    </div>
                    <div className="flex items-center gap-3">
                        <label className="flex items-center gap-2 text-xs font-mono font-bold text-zinc-900 dark:text-white cursor-pointer">
                            <input
                                type="checkbox"
                                checked={includeWhatIf}
                                onChange={(e) => setIncludeWhatIf(e.target.checked)}
                                className="accent-amber-500 w-4 h-4"
                            />
                            INTÉGRER À L'ANALYSE
                        </label>
                        <button
                            type="button"
                            onClick={() => onNavigateTab('forecast')}
                            className="px-2.5 py-1 rounded border border-amber-500/60 text-amber-400 hover:bg-amber-500 hover:text-black text-[10px] font-mono font-bold flex items-center gap-1"
                        >
                            GÉRER <ArrowRight size={11} />
                        </button>
                    </div>
                </div>
            )}

            {/* 5 KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <p className="text-[10px] font-mono uppercase text-zinc-500 flex items-center gap-1"><TrendingUp size={12} className="text-emerald-500" /> Entrées période</p>
                    <p className="text-xl font-mono font-bold text-emerald-500 mt-1.5">+{formatEuro(analysis.totalIn)}</p>
                </div>
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <p className="text-[10px] font-mono uppercase text-zinc-500 flex items-center gap-1"><TrendingDown size={12} className="text-rose-500" /> Sorties période</p>
                    <p className="text-xl font-mono font-bold text-rose-500 mt-1.5">-{formatEuro(analysis.totalOut)}</p>
                </div>
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <p className="text-[10px] font-mono uppercase text-zinc-500 flex items-center gap-1"><Activity size={12} /> Résultat net</p>
                    <p className={`text-xl font-mono font-bold mt-1.5 ${analysis.netResult >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                        {analysis.netResult >= 0 ? '+' : ''}{formatEuro(analysis.netResult)}
                    </p>
                </div>
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <p className="text-[10px] font-mono uppercase text-zinc-500">Taux d'épargne</p>
                    <p className={`text-xl font-mono font-bold mt-1.5 ${analysis.savingsRate >= 0 ? 'text-zinc-900 dark:text-white' : 'text-rose-500'}`}>
                        {analysis.savingsRate >= 0 ? '+' : ''}{analysis.savingsRate.toFixed(1)} %
                    </p>
                </div>
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <p className="text-[10px] font-mono uppercase text-zinc-500 flex items-center gap-1"><ShieldCheck size={12} /> Solde fin période</p>
                    <p className={`text-xl font-mono font-bold mt-1.5 ${analysis.endBalance >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                        {formatEuro(analysis.endBalance)}
                    </p>
                </div>
            </div>

            {/* Diagnostic Sorties & Entrées par Pôles */}
            <DiagnosticSection
                title="Diagnostic Sorties d'Argent (Pôles)"
                total={analysis.totalOut}
                catMap={analysis.expenseByCat}
                poles={budgetConfig.diagnosticPoles?.expense}
                isExpense={true}
            />

            <DiagnosticSection
                title="Diagnostic Entrées d'Argent (Pôles)"
                total={analysis.totalIn}
                catMap={analysis.incomeByCat}
                poles={budgetConfig.diagnosticPoles?.income}
                isExpense={false}
            />

            {/* Courbe Temporelle de la Période */}
            <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                    <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
                        Courbe Temporelle de la Période (Historique Réel + Projections Futures)
                    </h4>
                    <span className="text-[11px] font-mono text-zinc-500">DU {dateStart} AU {dateEnd}</span>
                </div>
                <div className="w-full h-[250px] relative">
                    <canvas ref={chartRef} className="w-full h-full block" />
                </div>
            </div>

            {/* Budgets Mensuels par Catégorie */}
            <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5">
                <div className="flex items-center justify-between mb-4 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                    <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
                        Budgets Mensuels par Catégorie (Mois en cours)
                    </h4>
                    <span className="text-[10px] font-mono text-zinc-500">Plafonds configurables dans Paramètres</span>
                </div>
                {monthlyBudgetCards.length === 0 ? (
                    <p className="text-xs text-zinc-500 text-center py-6">
                        Aucun plafond mensuel défini. Rendez-vous dans <strong>Paramètres</strong> pour allouer des budgets par catégorie.
                    </p>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {monthlyBudgetCards.map(b => (
                            <div
                                key={b.cat}
                                className={`bg-white dark:bg-[#111113] rounded-xl p-4 border ${
                                    b.exceeded ? 'border-rose-500/70' : b.pct > 80 ? 'border-amber-500/60' : 'border-zinc-200 dark:border-zinc-800'
                                }`}
                            >
                                <div className="flex items-center justify-between gap-2 mb-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <span className="text-xs font-mono font-bold uppercase text-zinc-900 dark:text-white truncate">{b.cat}</span>
                                        <button
                                            type="button"
                                            onClick={() => togglePinBudget(b.cat)}
                                            className={`px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold flex items-center gap-0.5 shrink-0 ${
                                                b.pinned ? 'border-amber-500 text-amber-400' : 'border-zinc-300 dark:border-zinc-700 text-zinc-500'
                                            }`}
                                        >
                                            <Pin size={9} /> {b.pinned ? 'ÉPINGLÉ' : 'ÉPINGLER'}
                                        </button>
                                    </div>
                                    <span className={`text-xs font-mono font-bold ${b.exceeded ? 'text-rose-500' : b.pct > 80 ? 'text-amber-400' : 'text-emerald-500'}`}>
                                        {b.pct.toFixed(0)} %
                                    </span>
                                </div>
                                <div className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-900 rounded-full overflow-hidden mb-2">
                                    <div
                                        className={`h-full ${b.exceeded ? 'bg-rose-500' : b.pct > 80 ? 'bg-amber-400' : 'bg-emerald-500'}`}
                                        style={{ width: `${Math.min(100, b.pct)}%` }}
                                    />
                                </div>
                                <div className="flex justify-between text-[11px] font-mono">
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

            {/* Double Camembert */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5">
                    <div className="flex items-center justify-between gap-2 mb-4 pb-2 border-b border-zinc-200 dark:border-zinc-800">
                        <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-rose-500">
                            Répartition des Dépenses par Catégorie
                        </h4>
                        <span className="text-[10px] font-mono text-zinc-400">Cliquer une pastille pour changer la couleur</span>
                    </div>
                    <DonutChart
                        dataMap={analysis.expenseByCat}
                        total={analysis.totalOut}
                        customColors={budgetConfig.categoryColors}
                        onChangeCategoryColor={handleChangeCategoryColor}
                    />
                </div>

                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5">
                    <div className="flex items-center justify-between gap-2 mb-4 pb-2 border-b border-zinc-200 dark:border-zinc-800">
                        <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-500">
                            Répartition des Entrées par Catégorie
                        </h4>
                        <span className="text-[10px] font-mono text-zinc-400">Cliquer une pastille pour changer la couleur</span>
                    </div>
                    <DonutChart
                        dataMap={analysis.incomeByCat}
                        total={analysis.totalIn}
                        customColors={budgetConfig.categoryColors}
                        onChangeCategoryColor={handleChangeCategoryColor}
                    />
                </div>
            </div>

            {/* Cadence Journalière + Top 10 Dépenses */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
                    <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white pb-2 border-b border-zinc-200 dark:border-zinc-800">
                        Données Avancées & Cadence
                    </h4>
                    <div>
                        <p className="text-[10px] font-mono text-zinc-500 uppercase">Dépense moyenne / jour</p>
                        <p className="text-lg font-mono font-bold text-rose-500">{formatEuro(analysis.totalOut / analysis.daysCount)} /j</p>
                    </div>
                    <div>
                        <p className="text-[10px] font-mono text-zinc-500 uppercase">Revenu moyen / jour</p>
                        <p className="text-lg font-mono font-bold text-emerald-500">{formatEuro(analysis.totalIn / analysis.daysCount)} /j</p>
                    </div>
                    <div>
                        <p className="text-[10px] font-mono text-zinc-500 uppercase">Plus gros poste de dépense</p>
                        <p className="text-sm font-mono font-bold text-zinc-900 dark:text-white">{analysis.topCatName}</p>
                        <p className="text-[11px] font-mono text-zinc-500">
                            {formatEuro(analysis.topCatAmount)} ({analysis.totalOut > 0 ? ((analysis.topCatAmount / analysis.totalOut) * 100).toFixed(1) : 0}%)
                        </p>
                    </div>
                    <div>
                        <p className="text-[10px] font-mono text-zinc-500 uppercase">Nombre d'opérations période</p>
                        <p className="text-lg font-mono font-bold text-zinc-900 dark:text-white">{analysis.opCount}</p>
                    </div>
                    <div>
                        <p className="text-[10px] font-mono text-zinc-500 uppercase">Volume virements internes</p>
                        <p className="text-lg font-mono font-bold text-sky-400">{formatEuro(analysis.transferVolume)}</p>
                    </div>
                </div>

                <div className="lg:col-span-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5">
                    <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white pb-2 mb-4 border-b border-zinc-200 dark:border-zinc-800">
                        Top 10 des Plus Fortes Dépenses
                    </h4>
                    {analysis.top10.length === 0 ? (
                        <p className="text-xs text-zinc-500 text-center py-8">Aucune dépense enregistrée sur cette période.</p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs">
                                <thead>
                                    <tr className="text-[10px] font-mono uppercase text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                                        <th className="text-left pb-2">#</th>
                                        <th className="text-left pb-2">Date</th>
                                        <th className="text-left pb-2">Compte</th>
                                        <th className="text-left pb-2">Catégorie</th>
                                        <th className="text-left pb-2">Description</th>
                                        <th className="text-right pb-2">Montant</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
                                    {analysis.top10.map((t, idx) => {
                                        const tags = extractTags(t.description);
                                        const cleanDesc = stripTags(t.description) || t.description || '—';
                                        return (
                                            <tr key={t.id}>
                                                <td className="py-2 pr-2 font-mono font-bold text-zinc-500">#{idx + 1}</td>
                                                <td className="py-2 pr-2 font-mono text-zinc-500 whitespace-nowrap">{t.dateISO}</td>
                                                <td className="py-2 pr-2 text-zinc-500 whitespace-nowrap">{getAccountName(t.accountId)}</td>
                                                <td className="py-2 pr-2 text-zinc-700 dark:text-zinc-300">{t.resolvedCat}</td>
                                                <td className="py-2 pr-2">
                                                    <div className="flex flex-wrap items-center gap-1">
                                                        <span className="font-semibold text-zinc-900 dark:text-white">{cleanDesc}</span>
                                                        {tags.map(tag => (
                                                            <button
                                                                key={tag}
                                                                type="button"
                                                                onClick={() => onSelectTag(tag)}
                                                                className="px-1.5 py-0.5 rounded bg-sky-500/10 border border-sky-500/30 text-sky-400 text-[10px] font-mono font-bold flex items-center gap-0.5"
                                                            >
                                                                <Tag size={9} /> {tag.replace(/^#/, '')}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </td>
                                                <td className="py-2 text-right font-mono font-bold text-rose-500 whitespace-nowrap">
                                                    -{formatEuro(t.amount)}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
