import { Calculator, Trash2, GripVertical, Link2, Unlink } from 'lucide-react';
import {
    computeProfitabilityMetrics,
    computeTableColumnTotals,
    getWhiteboardColor,
} from '../../utils/whiteboardEngine';

const handleFieldKeyDown = (e) => {
    if (e.key === 'Escape') {
        e.preventDefault();
        e.currentTarget.blur();
    }
    e.stopPropagation();
};

const fmtMoney = (n, cur) => `${Math.round((Number(n) || 0) * 100) / 100} ${cur}`.replace('.', ',');

export default function WhiteboardProfitBlock({
    el,
    canEdit,
    allElements = [],
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
}) {
    const color = getWhiteboardColor(el.color);
    const isLocked = Boolean(el.locked) || !canEdit;
    const pm = computeProfitabilityMetrics(el, allElements);
    const tables = (allElements || []).filter((e) => e && e.type === 'table');
    const linkedTable = el.linkedTableId
        ? tables.find((t) => String(t.id) === String(el.linkedTableId)) || null
        : null;
    const linkedTotals = linkedTable ? computeTableColumnTotals(linkedTable) : {};
    const numericCols = linkedTable
        ? (linkedTable.columns || []).filter((c) => Boolean(linkedTotals[c.id]))
        : [];

    const keepSelectNoDrag = (e) => {
        onSelectElement?.(el.id);
        e.stopPropagation();
    };

    const numChange = (field, raw) => {
        if (isLocked) return;
        const val = Number(String(raw).replace(',', '.'));
        onUpdateElement(el.id, { [field]: Number.isFinite(val) ? val : 0 });
    };

    return (
        <div className={`w-full h-full rounded-xl border-2 ${color.cardBorder} bg-white dark:bg-[#141417] shadow-md flex flex-col overflow-hidden select-none`}>
            <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <GripVertical size={13} className="text-zinc-400 shrink-0" />
                    <Calculator size={13} style={{ color: color.swatch }} className="shrink-0" />
                    <input
                        type="text"
                        value={el.title || ''}
                        disabled={isLocked}
                        onPointerDown={keepSelectNoDrag}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                        placeholder="Simulateur Rentabilité..."
                        className="bg-transparent text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white outline-none min-w-0 flex-1 truncate"
                    />
                </div>
                <div className="flex items-center gap-1.5 shrink-0" onPointerDown={keepSelectNoDrag}>
                    {pm.isLinked && (
                        <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30 text-[9px] font-mono font-bold">
                            <Link2 size={9} className="inline mr-0.5" />Tableur
                        </span>
                    )}
                    {!isLocked && onDeleteElement && (
                        <button
                            type="button"
                            onClick={() => onDeleteElement(el.id)}
                            className="p-1 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            title="Supprimer ce simulateur"
                        >
                            <Trash2 size={12} />
                        </button>
                    )}
                </div>
            </div>

            <div
                onPointerDown={keepSelectNoDrag}
                onWheel={(e) => e.stopPropagation()}
                className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3 space-y-3"
            >
                {/* RÉSULTAT PRINCIPAL & POINT MORT */}
                <div className="grid grid-cols-2 gap-2">
                    <div className={`rounded-xl border p-2.5 ${
                        pm.netProfit >= 0
                            ? 'border-emerald-500/30 bg-emerald-500/10'
                            : 'border-rose-500/30 bg-rose-500/10'
                    }`}>
                        <div className="text-[9px] font-mono font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            Résultat net / période
                        </div>
                        <div className={`text-lg font-mono font-extrabold mt-0.5 truncate ${
                            pm.netProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                        }`}>
                            {pm.netProfit >= 0 ? '+' : ''}{pm.netProfit.toLocaleString('fr-FR')} {pm.currency}
                        </div>
                        <div className="text-[10px] font-mono text-zinc-500 truncate mt-0.5">
                            CA : {pm.revenue.toLocaleString('fr-FR')} {pm.currency}
                        </div>
                    </div>

                    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] p-2.5">
                        <div className="text-[9px] font-mono font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            Seuil de rentabilité
                        </div>
                        {pm.viable ? (
                            <>
                                <div className="text-lg font-mono font-extrabold text-zinc-900 dark:text-white mt-0.5 truncate">
                                    {pm.breakEvenUnits} ventes
                                </div>
                                <div className="text-[10px] font-mono text-zinc-500 truncate mt-0.5">
                                    CA min : {pm.breakEvenRevenue.toLocaleString('fr-FR')} {pm.currency}
                                </div>
                            </>
                        ) : (
                            <div className="text-xs font-mono font-bold text-rose-500 mt-1">
                                Impossible (marge ≤ 0)
                            </div>
                        )}
                    </div>
                </div>

                {/* BARRE PROGRESSION POINT MORT */}
                <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono">
                        <span className="text-zinc-500">
                            Marge unit. : <strong className="text-zinc-900 dark:text-white">{fmtMoney(pm.unitMargin, pm.currency)}</strong> ({pm.marginRatePct}%)
                        </span>
                        {pm.viable && (
                            <span className="font-bold text-zinc-700 dark:text-zinc-300">
                                {pm.progressToBreakEvenPct}% du seuil
                            </span>
                        )}
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                        <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                                width: `${pm.progressToBreakEvenPct}%`,
                                backgroundColor: pm.netProfit >= 0 ? '#10b981' : color.swatch,
                            }}
                        />
                    </div>
                </div>

                {/* CHAMPS HYPOTHÈSES */}
                <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                    <label className="space-y-0.5">
                        <span className="text-[9px] uppercase text-zinc-400">Prix unitaire ({pm.currency})</span>
                        <input
                            type="number"
                            step="any"
                            value={el.unitPrice ?? 90}
                            disabled={isLocked}
                            onKeyDown={handleFieldKeyDown}
                            onChange={(e) => numChange('unitPrice', e.target.value)}
                            className="w-full px-2 py-1 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 font-bold text-zinc-900 dark:text-white outline-none"
                        />
                    </label>
                    <label className="space-y-0.5">
                        <span className="text-[9px] uppercase text-zinc-400">Coût var. / unité</span>
                        <input
                            type="number"
                            step="any"
                            value={el.unitCost ?? 30}
                            disabled={isLocked}
                            onKeyDown={handleFieldKeyDown}
                            onChange={(e) => numChange('unitCost', e.target.value)}
                            className="w-full px-2 py-1 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 font-bold text-zinc-900 dark:text-white outline-none"
                        />
                    </label>
                    <label className="space-y-0.5">
                        <span className="text-[9px] uppercase text-zinc-400">
                            Coûts fixes {pm.isLinked ? '(Tableur)' : `(${pm.currency})`}
                        </span>
                        <input
                            type="number"
                            step="any"
                            value={pm.isLinked ? pm.fixedCosts : (el.fixedCosts ?? 2400)}
                            disabled={isLocked || pm.isLinked}
                            onKeyDown={handleFieldKeyDown}
                            onChange={(e) => numChange('fixedCosts', e.target.value)}
                            className="w-full px-2 py-1 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 font-bold text-zinc-900 dark:text-white outline-none disabled:opacity-60"
                        />
                    </label>
                    <label className="space-y-0.5">
                        <span className="text-[9px] uppercase text-zinc-400">Volume / ventes prévues</span>
                        <input
                            type="number"
                            min="0"
                            value={el.units ?? 60}
                            disabled={isLocked}
                            onKeyDown={handleFieldKeyDown}
                            onChange={(e) => numChange('units', Math.max(0, Number(e.target.value) || 0))}
                            className="w-full px-2 py-1 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 font-bold text-zinc-900 dark:text-white outline-none"
                        />
                    </label>
                </div>

                {!isLocked && tables.length > 0 && (
                    <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                        <select
                            value={el.linkedTableId || ''}
                            onChange={(e) => {
                                const tid = e.target.value || null;
                                if (!tid) {
                                    onUpdateElement(el.id, { linkedTableId: null, linkedColId: null });
                                    return;
                                }
                                const t = tables.find((tb) => String(tb.id) === String(tid));
                                const tots = t ? computeTableColumnTotals(t) : {};
                                onUpdateElement(el.id, { linkedTableId: tid, linkedColId: Object.keys(tots)[0] || null });
                            }}
                            className="flex-1 min-w-0 px-2 py-1 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 outline-none"
                        >
                            <option value="">Coûts fixes manuels</option>
                            {tables.map((t) => (
                                <option key={t.id} value={t.id}>Coûts fixes : {t.title || 'Tableau'}</option>
                            ))}
                        </select>
                        {linkedTable && numericCols.length > 0 && (
                            <select
                                value={el.linkedColId || ''}
                                onChange={(e) => onUpdateElement(el.id, { linkedColId: e.target.value || null })}
                                className="px-2 py-1 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 outline-none"
                            >
                                {numericCols.map((c) => (
                                    <option key={c.id} value={c.id}>{c.label}</option>
                                ))}
                            </select>
                        )}
                        {el.linkedTableId && (
                            <button
                                type="button"
                                onClick={() => onUpdateElement(el.id, { linkedTableId: null, linkedColId: null })}
                                className="p-1 rounded border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                                title="Délier"
                            >
                                <Unlink size={10} />
                            </button>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
