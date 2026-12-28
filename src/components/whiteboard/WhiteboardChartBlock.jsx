import { useState } from 'react';
import { BarChart3, TrendingUp, PieChart, Plus, Trash2, GripVertical, Link2, Unlink, SlidersHorizontal } from 'lucide-react';
import {
    createElementId,
    getWhiteboardColor,
    resolveChartSeries,
    WHITEBOARD_COLORS,
} from '../../utils/whiteboardEngine';

const CHART_TYPES = [
    { id: 'bar', label: 'Barres', icon: BarChart3 },
    { id: 'line', label: 'Courbe', icon: TrendingUp },
    { id: 'donut', label: 'Secteurs', icon: PieChart },
];

const handleFieldKeyDown = (e) => {
    if (e.key === 'Escape') {
        e.preventDefault();
        e.currentTarget.blur();
    }
    e.stopPropagation();
};

const formatCompact = (val, unit = '') => {
    const n = Math.round(Number(val || 0) * 100) / 100;
    const str = n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
    return unit ? `${str} ${unit}` : str;
};

export default function WhiteboardChartBlock({
    el,
    canEdit,
    isFocusMode = false,
    allElements = [],
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
}) {
    const [showConfig, setShowConfig] = useState(isFocusMode);
    const [newLabel, setNewLabel] = useState('');
    const [newValue, setNewValue] = useState('');
    const [hoverIdx, setHoverIdx] = useState(null);

    const color = getWhiteboardColor(el.color);
    const isLocked = Boolean(el.locked) || !canEdit;
    const tables = (allElements || []).filter((e) => e && e.type === 'table');
    const resolved = resolveChartSeries(el, allElements);
    const points = resolved.points;
    const chartType = ['bar', 'line', 'donut'].includes(el.chartType) ? el.chartType : 'bar';

    const keepSelectNoDrag = (e) => {
        onSelectElement?.(el.id);
        e.stopPropagation();
    };

    const linkedTable = el.linkedTableId
        ? tables.find((t) => String(t.id) === String(el.linkedTableId)) || null
        : null;
    const linkedCols = Array.isArray(linkedTable?.columns) ? linkedTable.columns : [];

    const addManualPoint = (e) => {
        e?.preventDefault();
        if (isLocked || el.linkedTableId) return;
        const lbl = newLabel.trim();
        const val = Number(String(newValue || '0').replace(',', '.'));
        if (!lbl || !Number.isFinite(val)) return;
        const nextSeries = [
            ...(Array.isArray(el.series) ? el.series : []),
            {
                id: createElementId('cpt'),
                label: lbl,
                value: val,
                color: WHITEBOARD_COLORS[(points.length + 2) % WHITEBOARD_COLORS.length].id,
            },
        ];
        onUpdateElement(el.id, { series: nextSeries });
        setNewLabel('');
        setNewValue('');
    };

    const updateManualPoint = (ptId, patch) => {
        if (isLocked || el.linkedTableId) return;
        onUpdateElement(el.id, {
            series: (el.series || []).map((pt) => (pt.id === ptId ? { ...pt, ...patch } : pt)),
        });
    };

    const deleteManualPoint = (ptId) => {
        if (isLocked || el.linkedTableId) return;
        onUpdateElement(el.id, {
            series: (el.series || []).filter((pt) => pt.id !== ptId),
        });
    };

    const cyclePointColor = (ptId, curColorId) => {
        if (isLocked || el.linkedTableId) return;
        const idx = WHITEBOARD_COLORS.findIndex((c) => c.id === curColorId);
        const next = WHITEBOARD_COLORS[(idx + 1 + WHITEBOARD_COLORS.length) % WHITEBOARD_COLORS.length];
        updateManualPoint(ptId, { color: next.id });
    };

    const renderSvgChart = () => {
        if (points.length === 0) {
            return (
                <div className="w-full h-full flex items-center justify-center text-xs font-mono text-zinc-400">
                    Aucune donnée à tracer
                </div>
            );
        }

        if (chartType === 'donut') {
            const total = points.reduce((acc, p) => acc + Math.max(0, Number(p.value) || 0), 0);
            const isCompact = !isFocusMode && Number(el.width || 430) < 350 && !showConfig;
            const r = 46;
            const cx = 62;
            const cy = 62;
            let angle = -Math.PI / 2;

            return (
                <div
                    className={`w-full h-full min-h-0 flex items-center justify-center ${
                        isCompact ? 'flex-col gap-2 px-2 py-1' : 'flex-row gap-4 sm:gap-6 px-3'
                    }`}
                >
                    <div
                        className={
                            isCompact
                                ? 'flex-1 min-h-[100px] w-full max-w-[200px] flex items-center justify-center'
                                : 'h-full max-w-[54%] aspect-square min-w-[96px] min-h-[96px] flex items-center justify-center shrink-0'
                        }
                    >
                        <svg viewBox="0 0 124 124" preserveAspectRatio="xMidYMid meet" className="w-full h-full overflow-visible">
                            {total <= 0 ? (
                                <circle cx={cx} cy={cy} r={r} fill="none" stroke="currentColor" strokeWidth={18} className="text-zinc-200 dark:text-zinc-800" />
                            ) : (
                                points.map((pt, idx) => {
                                    const val = Math.max(0, Number(pt.value) || 0);
                                    const slice = (val / total) * Math.PI * 2;
                                    const pc = getWhiteboardColor(pt.color);
                                    const startAng = angle;
                                    angle += slice;
                                    if (slice <= 0.005) return null;
                                    if (slice >= Math.PI * 2 - 0.001) {
                                        return (
                                            <circle
                                                key={pt.id}
                                                cx={cx}
                                                cy={cy}
                                                r={r}
                                                fill="none"
                                                stroke={pc.swatch}
                                                strokeWidth={22}
                                                onMouseEnter={() => setHoverIdx(idx)}
                                                onMouseLeave={() => setHoverIdx(null)}
                                            />
                                        );
                                    }
                                    const x1 = cx + r * Math.cos(startAng);
                                    const y1 = cy + r * Math.sin(startAng);
                                    const x2 = cx + r * Math.cos(startAng + slice);
                                    const y2 = cy + r * Math.sin(startAng + slice);
                                    const large = slice > Math.PI ? 1 : 0;
                                    return (
                                        <path
                                            key={pt.id}
                                            d={`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`}
                                            fill={pc.swatch}
                                            opacity={hoverIdx === null || hoverIdx === idx ? 0.92 : 0.45}
                                            className="transition-opacity cursor-pointer"
                                            onMouseEnter={() => setHoverIdx(idx)}
                                            onMouseLeave={() => setHoverIdx(null)}
                                        />
                                    );
                                })
                            )}
                            <circle cx={cx} cy={cy} r={26} className="fill-white dark:fill-[#141417]" />
                            <text x={cx} y={cy + 3} textAnchor="middle" className="fill-zinc-900 dark:fill-white text-[10px] font-mono font-bold">
                                {hoverIdx !== null && points[hoverIdx]
                                    ? formatCompact(points[hoverIdx].value, resolved.unit)
                                    : formatCompact(total, resolved.unit)}
                            </text>
                        </svg>
                    </div>

                    <div
                        className={`${
                            isCompact
                                ? 'w-full max-h-[42%] text-[10px] space-y-1'
                                : isFocusMode
                                    ? 'flex-1 min-w-0 max-w-[340px] max-h-full text-xs space-y-1.5'
                                    : 'flex-1 min-w-0 max-w-[300px] max-h-full text-[10px] sm:text-[11px] space-y-1'
                        } overflow-y-auto custom-scrollbar font-mono`}
                    >
                        {points.map((pt, idx) => {
                            const val = Math.max(0, Number(pt.value) || 0);
                            const pct = total > 0 ? Math.round((val / total) * 100) : 0;
                            const pc = getWhiteboardColor(pt.color);
                            return (
                                <div
                                    key={pt.id}
                                    onMouseEnter={() => setHoverIdx(idx)}
                                    onMouseLeave={() => setHoverIdx(null)}
                                    className="flex items-center justify-between gap-2 px-1.5 py-0.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800/70"
                                >
                                    <span className="flex items-center gap-1.5 min-w-0">
                                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: pc.swatch }} />
                                        <span className="truncate text-zinc-700 dark:text-zinc-200">{pt.label}</span>
                                    </span>
                                    <span className="font-bold text-zinc-900 dark:text-white shrink-0">
                                        {pct}% ({formatCompact(val, resolved.unit)})
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </div>
            );
        }

        const vw = 360;
        const vh = 155;
        const padL = 14;
        const padR = 14;
        const padT = 20;
        const padB = 26;
        const plotW = vw - padL - padR;
        const plotH = vh - padT - padB;
        const maxVal = Math.max(1, ...points.map((p) => Math.max(0, Number(p.value) || 0)));

        if (chartType === 'line') {
            const stepX = points.length > 1 ? plotW / (points.length - 1) : 0;
            const coords = points.map((pt, idx) => {
                const v = Math.max(0, Number(pt.value) || 0);
                return {
                    id: pt.id,
                    label: pt.label,
                    val: v,
                    x: points.length === 1 ? padL + plotW / 2 : padL + idx * stepX,
                    y: padT + plotH - (v / maxVal) * plotH,
                };
            });
            const lineD = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
            const areaD = `${lineD} L ${coords[coords.length - 1].x} ${padT + plotH} L ${coords[0].x} ${padT + plotH} Z`;

            return (
                <svg viewBox={`0 0 ${vw} ${vh}`} className="w-full h-full overflow-visible">
                    {[0.25, 0.5, 0.75, 1].map((g) => (
                        <line
                            key={g}
                            x1={padL}
                            y1={padT + plotH * (1 - g)}
                            x2={padL + plotW}
                            y2={padT + plotH * (1 - g)}
                            stroke="currentColor"
                            className="text-zinc-200 dark:text-zinc-800"
                            strokeDasharray="3 3"
                        />
                    ))}
                    <path d={areaD} fill={color.swatch} fillOpacity={0.14} />
                    <path d={lineD} fill="none" stroke={color.swatch} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
                    {coords.map((c, idx) => (
                        <g
                            key={c.id}
                            className="cursor-pointer"
                            onMouseEnter={() => setHoverIdx(idx)}
                            onMouseLeave={() => setHoverIdx(null)}
                        >
                            <circle cx={c.x} cy={c.y} r={hoverIdx === idx ? 5.5 : 4} fill={color.swatch} className="stroke-white dark:stroke-[#141417]" strokeWidth={2} />
                            <text x={c.x} y={c.y - 8} textAnchor="middle" className="fill-zinc-700 dark:fill-zinc-200 text-[9px] font-mono font-bold">
                                {formatCompact(c.val, resolved.unit)}
                            </text>
                            <text x={c.x} y={padT + plotH + 15} textAnchor="middle" className="fill-zinc-500 text-[9px] font-mono">
                                {String(c.label || '').slice(0, 10)}
                            </text>
                        </g>
                    ))}
                </svg>
            );
        }

        const slotW = plotW / points.length;
        const barW = Math.max(14, Math.min(44, slotW * 0.62));
        return (
            <svg viewBox={`0 0 ${vw} ${vh}`} className="w-full h-full overflow-visible">
                {[0.5, 1].map((g) => (
                    <line
                        key={g}
                        x1={padL}
                        y1={padT + plotH * (1 - g)}
                        x2={padL + plotW}
                        y2={padT + plotH * (1 - g)}
                        stroke="currentColor"
                        className="text-zinc-200 dark:text-zinc-800"
                        strokeDasharray="3 3"
                    />
                ))}
                {points.map((pt, idx) => {
                    const v = Math.max(0, Number(pt.value) || 0);
                    const bh = Math.max(4, (v / maxVal) * plotH);
                    const bx = padL + idx * slotW + (slotW - barW) / 2;
                    const by = padT + plotH - bh;
                    const pc = getWhiteboardColor(pt.color);
                    return (
                        <g
                            key={pt.id}
                            className="cursor-pointer"
                            onMouseEnter={() => setHoverIdx(idx)}
                            onMouseLeave={() => setHoverIdx(null)}
                        >
                            <rect
                                x={bx}
                                y={by}
                                width={barW}
                                height={bh}
                                rx={5}
                                fill={pc.swatch}
                                opacity={hoverIdx === null || hoverIdx === idx ? 0.92 : 0.55}
                            />
                            <text x={bx + barW / 2} y={by - 5} textAnchor="middle" className="fill-zinc-700 dark:fill-zinc-200 text-[9px] font-mono font-bold">
                                {formatCompact(v, resolved.unit)}
                            </text>
                            <text x={bx + barW / 2} y={padT + plotH + 15} textAnchor="middle" className="fill-zinc-500 text-[9px] font-mono">
                                {String(pt.label || '').slice(0, 10)}
                            </text>
                        </g>
                    );
                })}
            </svg>
        );
    };

    return (
        <div className={`w-full h-full rounded-xl border-2 ${color.cardBorder} bg-white dark:bg-[#141417] shadow-md flex flex-col overflow-hidden select-none`}>
            <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <GripVertical size={13} className="text-zinc-400 shrink-0" />
                    <BarChart3 size={13} style={{ color: color.swatch }} className="shrink-0" />
                    <input
                        type="text"
                        value={el.title || ''}
                        disabled={isLocked}
                        onPointerDown={keepSelectNoDrag}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                        placeholder="Graphique..."
                        className="bg-transparent text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white outline-none min-w-0 flex-1 truncate"
                    />
                </div>

                <div className="flex items-center gap-1 shrink-0" onPointerDown={keepSelectNoDrag}>
                    {resolved.isLinked && (
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border flex items-center gap-1 ${
                            resolved.tableMissing
                                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30'
                                : 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30'
                        }`}>
                            <Link2 size={10} /> {resolved.tableMissing ? 'Source manquante' : 'Tableur lié'}
                        </span>
                    )}
                    {!isLocked && (
                        <>
                            <div className="flex items-center rounded border border-zinc-200 dark:border-zinc-700 overflow-hidden">
                                {CHART_TYPES.map((ct) => {
                                    const Ico = ct.icon;
                                    return (
                                        <button
                                            key={ct.id}
                                            type="button"
                                            onClick={() => onUpdateElement(el.id, { chartType: ct.id })}
                                            title={ct.label}
                                            className={`p-1 transition-colors ${
                                                chartType === ct.id
                                                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-black'
                                                    : 'text-zinc-500 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                                            }`}
                                        >
                                            <Ico size={11} />
                                        </button>
                                    );
                                })}
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowConfig((v) => !v)}
                                className={`p-1 rounded border transition-colors ${
                                    showConfig
                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white'
                                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                }`}
                                title="Modifier les données ou lier un Mini-tableur"
                            >
                                <SlidersHorizontal size={11} />
                            </button>
                        </>
                    )}
                    {!isLocked && onDeleteElement && (
                        <button
                            type="button"
                            onClick={() => onDeleteElement(el.id)}
                            className="p-1 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            title="Supprimer ce graphique"
                        >
                            <Trash2 size={12} />
                        </button>
                    )}
                </div>
            </div>

            <div className="flex-1 min-h-0 p-2.5 flex flex-col gap-2">
                <div className={`${showConfig ? (isFocusMode ? 'h-[48%] min-h-[210px] max-h-[380px] shrink-0' : 'h-44 shrink-0') : 'flex-1 min-h-0'} w-full`}>
                    {renderSvgChart()}
                </div>

                {showConfig && !isLocked && (
                    <div
                        onPointerDown={keepSelectNoDrag}
                        className="flex-1 min-h-0 border-t border-zinc-200 dark:border-zinc-800 pt-2 flex flex-col gap-2 text-[11px] font-mono overflow-y-auto custom-scrollbar"
                    >
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-bold uppercase text-zinc-500">Source :</span>
                            <select
                                value={el.linkedTableId || ''}
                                onChange={(e) => {
                                    const tid = e.target.value || null;
                                    if (!tid) {
                                        onUpdateElement(el.id, { linkedTableId: null, labelColId: null, valueColId: null });
                                        return;
                                    }
                                    const t = tables.find((tb) => String(tb.id) === String(tid));
                                    const cols = Array.isArray(t?.columns) ? t.columns : [];
                                    const lCol = cols.find((c) => c.type === 'text' || c.type === 'tag') || cols[0];
                                    const vCol = cols.find((c) => ['currency', 'number', 'percent'].includes(c.type)) || cols.find((c) => c.id !== lCol?.id) || cols[cols.length - 1];
                                    onUpdateElement(el.id, {
                                        linkedTableId: tid,
                                        labelColId: lCol?.id || null,
                                        valueColId: vCol?.id || null,
                                    });
                                }}
                                className="px-2 py-1 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-700 text-[10px] text-zinc-900 dark:text-white outline-none max-w-[170px]"
                            >
                                <option value="">Saisie manuelle</option>
                                {tables.map((t) => (
                                    <option key={t.id} value={t.id}>
                                        Tableur : {t.title || 'Sans titre'}
                                    </option>
                                ))}
                            </select>

                            {linkedTable && linkedCols.length > 0 && (
                                <>
                                    <select
                                        value={el.labelColId || ''}
                                        onChange={(e) => onUpdateElement(el.id, { labelColId: e.target.value || null })}
                                        className="px-1.5 py-1 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-700 text-[10px] text-zinc-800 dark:text-zinc-200 outline-none"
                                        title="Colonne des libellés"
                                    >
                                        {linkedCols.map((c) => (
                                            <option key={c.id} value={c.id}>Lib : {c.label}</option>
                                        ))}
                                    </select>
                                    <select
                                        value={el.valueColId || ''}
                                        onChange={(e) => onUpdateElement(el.id, { valueColId: e.target.value || null })}
                                        className="px-1.5 py-1 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-700 text-[10px] text-zinc-800 dark:text-zinc-200 outline-none"
                                        title="Colonne des valeurs"
                                    >
                                        {linkedCols.map((c) => (
                                            <option key={c.id} value={c.id}>Val : {c.label}</option>
                                        ))}
                                    </select>
                                    <button
                                        type="button"
                                        onClick={() => onUpdateElement(el.id, { linkedTableId: null, labelColId: null, valueColId: null, series: points })}
                                        className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-700 text-[10px] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-1"
                                        title="Figer ces valeurs en mode manuel"
                                    >
                                        <Unlink size={10} /> Délier
                                    </button>
                                </>
                            )}

                            {!el.linkedTableId && (
                                <input
                                    type="text"
                                    value={el.unit || ''}
                                    onKeyDown={handleFieldKeyDown}
                                    onChange={(e) => onUpdateElement(el.id, { unit: e.target.value.slice(0, 8) })}
                                    placeholder="Unité (€, %...)"
                                    className="w-24 px-2 py-1 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-700 text-[10px] text-zinc-900 dark:text-white outline-none"
                                />
                            )}
                        </div>

                        {!el.linkedTableId && (
                            <div className="space-y-1">
                                {(el.series || []).map((pt) => {
                                    const pc = getWhiteboardColor(pt.color);
                                    return (
                                        <div key={pt.id} className="flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => cyclePointColor(pt.id, pt.color)}
                                                className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/20"
                                                style={{ backgroundColor: pc.swatch }}
                                                title="Changer couleur"
                                            />
                                            <input
                                                type="text"
                                                value={pt.label || ''}
                                                onKeyDown={handleFieldKeyDown}
                                                onChange={(e) => updateManualPoint(pt.id, { label: e.target.value })}
                                                className="flex-1 min-w-0 px-2 py-0.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white outline-none"
                                            />
                                            <input
                                                type="number"
                                                step="any"
                                                value={pt.value ?? 0}
                                                onKeyDown={handleFieldKeyDown}
                                                onChange={(e) => updateManualPoint(pt.id, { value: Number(e.target.value || 0) })}
                                                className="w-24 px-2 py-0.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-right text-zinc-900 dark:text-white outline-none"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => deleteManualPoint(pt.id)}
                                                className="p-0.5 rounded text-zinc-400 hover:text-rose-500"
                                            >
                                                <Trash2 size={11} />
                                            </button>
                                        </div>
                                    );
                                })}

                                <form onSubmit={addManualPoint} className="flex items-center gap-1.5 pt-1">
                                    <input
                                        type="text"
                                        value={newLabel}
                                        onKeyDown={handleFieldKeyDown}
                                        onChange={(e) => setNewLabel(e.target.value)}
                                        placeholder="Libellé..."
                                        className="flex-1 min-w-0 px-2 py-1 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white outline-none"
                                    />
                                    <input
                                        type="number"
                                        step="any"
                                        value={newValue}
                                        onKeyDown={handleFieldKeyDown}
                                        onChange={(e) => setNewValue(e.target.value)}
                                        placeholder="Valeur"
                                        className="w-24 px-2 py-1 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-right text-zinc-900 dark:text-white outline-none"
                                    />
                                    <button
                                        type="submit"
                                        disabled={!newLabel.trim()}
                                        className="px-2 py-1 rounded bg-zinc-900 dark:bg-white text-white dark:text-black font-bold disabled:opacity-30 flex items-center gap-1"
                                    >
                                        <Plus size={11} /> Ajouter
                                    </button>
                                </form>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
