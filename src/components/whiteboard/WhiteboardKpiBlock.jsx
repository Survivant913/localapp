import { useState } from 'react';
import { Gauge, Trash2, GripVertical, Link2, SlidersHorizontal, Unlink } from 'lucide-react';
import { computeTableColumnTotals, getWhiteboardColor, resolveKpiMetrics } from '../../utils/whiteboardEngine';

const handleFieldKeyDown = (e) => {
    if (e.key === 'Escape') {
        e.preventDefault();
        e.currentTarget.blur();
    }
    e.stopPropagation();
};

export default function WhiteboardKpiBlock({
    el,
    canEdit,
    isFocusMode = false,
    allElements = [],
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
}) {
    const [showConfig, setShowConfig] = useState(isFocusMode);
    const color = getWhiteboardColor(el.color);
    const isLocked = Boolean(el.locked) || !canEdit;
    const kpi = resolveKpiMetrics(el, allElements);
    const tables = (allElements || []).filter((e) => e && e.type === 'table');

    const isLargeKpi = isFocusMode || Number(el.width || 290) >= 360 || Number(el.height || 175) >= 240;

    const keepSelectNoDrag = (e) => {
        onSelectElement?.(el.id);
        e.stopPropagation();
    };

    const trendTrim = String(el.trend || '').trim();
    const trendStyle = trendTrim.startsWith('+')
        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
        : trendTrim.startsWith('-')
            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
            : 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700';

    const linkedTable = el.linkedTableId
        ? tables.find((t) => String(t.id) === String(el.linkedTableId)) || null
        : null;
    const linkedTotals = linkedTable ? computeTableColumnTotals(linkedTable) : {};
    const numericCols = linkedTable
        ? (linkedTable.columns || []).filter((c) => Boolean(linkedTotals[c.id]))
        : [];

    return (
        <div className={`w-full h-full rounded-xl border-2 ${color.cardBorder} bg-white dark:bg-[#141417] shadow-md flex flex-col overflow-hidden select-none`}>
            <div className="px-3 py-1.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <GripVertical size={12} className="text-zinc-400 shrink-0" />
                    <Gauge size={13} style={{ color: color.swatch }} className="shrink-0" />
                    <input
                        type="text"
                        value={el.title || ''}
                        disabled={isLocked}
                        onPointerDown={keepSelectNoDrag}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                        placeholder="Indicateur KPI..."
                        className="bg-transparent text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white outline-none min-w-0 flex-1 truncate"
                    />
                </div>
                <div className="flex items-center gap-1 shrink-0" onPointerDown={keepSelectNoDrag}>
                    {kpi.isLinked && (
                        <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30 text-[9px] font-mono font-bold">
                            <Link2 size={9} className="inline mr-0.5" />Auto
                        </span>
                    )}
                    {!isLocked && (
                        <button
                            type="button"
                            onClick={() => setShowConfig((v) => !v)}
                            className={`p-1 rounded border transition-colors ${
                                showConfig
                                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white'
                                    : 'border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                            }`}
                            title="Configurer la valeur, la cible ou la liaison tableur"
                        >
                            <SlidersHorizontal size={11} />
                        </button>
                    )}
                    {!isLocked && onDeleteElement && (
                        <button
                            type="button"
                            onClick={() => onDeleteElement(el.id)}
                            className="p-1 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            title="Supprimer ce KPI"
                        >
                            <Trash2 size={11} />
                        </button>
                    )}
                </div>
            </div>

            <div className={`flex-1 min-h-0 ${isLargeKpi ? 'p-4' : 'p-3'} flex flex-col justify-between gap-2 overflow-y-auto custom-scrollbar`}>
                <div className="flex items-baseline justify-between gap-2 flex-wrap">
                    <div className="flex items-baseline gap-1 min-w-0">
                        <span className={`${isLargeKpi ? 'text-4xl sm:text-5xl' : 'text-2xl sm:text-3xl'} font-mono font-extrabold tracking-tight text-zinc-900 dark:text-white truncate`}>
                            {kpi.formattedValue || '0'}
                        </span>
                        {kpi.unit && (
                            <span className={`${isLargeKpi ? 'text-base sm:text-lg' : 'text-sm'} font-mono font-bold`} style={{ color: color.swatch }}>
                                {kpi.unit}
                            </span>
                        )}
                    </div>
                    {trendTrim && (
                        <span className={`px-2 py-0.5 rounded-full border ${isLargeKpi ? 'text-xs px-2.5 py-1' : 'text-[10px]'} font-mono font-bold shrink-0 ${trendStyle}`}>
                            {trendTrim}
                        </span>
                    )}
                </div>

                {kpi.hasTarget ? (
                    <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
                            <span>Cible : {kpi.formattedTarget}{kpi.unit ? ` ${kpi.unit}` : ''}</span>
                            <span className="font-bold text-zinc-900 dark:text-white">{kpi.rawPct}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                            <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{ width: `${kpi.pctClamped}%`, backgroundColor: color.swatch }}
                            />
                        </div>
                    </div>
                ) : (
                    <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 truncate">
                        {el.subtitle || (kpi.isLinked ? `Total : ${kpi.linkedTableTitle}` : 'Objectif libre')}
                    </p>
                )}

                {showConfig && !isLocked && (
                    <div
                        onPointerDown={keepSelectNoDrag}
                        className="pt-2 mt-1 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5 text-[10px] font-mono"
                    >
                        <div className="grid grid-cols-2 gap-1.5">
                            <input
                                type="text"
                                disabled={Boolean(el.linkedTableId)}
                                value={el.linkedTableId ? String(kpi.numericValue ?? kpi.formattedValue) : (el.value ?? '')}
                                onKeyDown={handleFieldKeyDown}
                                onChange={(e) => onUpdateElement(el.id, { value: e.target.value })}
                                placeholder="Valeur..."
                                className="px-2 py-1 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white outline-none disabled:opacity-50"
                            />
                            <input
                                type="text"
                                value={el.target ?? ''}
                                onKeyDown={handleFieldKeyDown}
                                onChange={(e) => onUpdateElement(el.id, { target: e.target.value })}
                                placeholder="Cible (opt.)"
                                className="px-2 py-1 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white outline-none"
                            />
                            <input
                                type="text"
                                value={el.unit ?? ''}
                                onKeyDown={handleFieldKeyDown}
                                onChange={(e) => onUpdateElement(el.id, { unit: e.target.value.slice(0, 8) })}
                                placeholder="Unité (€, %...)"
                                className="px-2 py-1 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white outline-none"
                            />
                            <input
                                type="text"
                                value={el.trend ?? ''}
                                onKeyDown={handleFieldKeyDown}
                                onChange={(e) => onUpdateElement(el.id, { trend: e.target.value.slice(0, 12) })}
                                placeholder="Tendance (+14%)"
                                className="px-2 py-1 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white outline-none"
                            />
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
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
                                    const firstCid = Object.keys(tots)[0] || null;
                                    onUpdateElement(el.id, { linkedTableId: tid, linkedColId: firstCid });
                                }}
                                className="flex-1 min-w-0 px-1.5 py-1 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white outline-none"
                            >
                                <option value="">Valeur manuelle</option>
                                {tables.map((t) => (
                                    <option key={t.id} value={t.id}>Somme : {t.title || 'Tableau'}</option>
                                ))}
                            </select>

                            {linkedTable && numericCols.length > 0 && (
                                <select
                                    value={el.linkedColId || ''}
                                    onChange={(e) => onUpdateElement(el.id, { linkedColId: e.target.value || null })}
                                    className="px-1.5 py-1 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white outline-none"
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
                                    className="p-1 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                                    title="Délier"
                                >
                                    <Unlink size={10} />
                                </button>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
