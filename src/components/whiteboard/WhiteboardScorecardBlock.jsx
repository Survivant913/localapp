import { useState } from 'react';
import { Scale, Plus, Trash2, GripVertical, Award } from 'lucide-react';
import {
    computeScorecardResults,
    createElementId,
    getWhiteboardColor,
    WHITEBOARD_COLORS,
} from '../../utils/whiteboardEngine';

const handleFieldKeyDown = (e) => {
    if (e.key === 'Escape') {
        e.preventDefault();
        e.currentTarget.blur();
    }
    e.stopPropagation();
};

export default function WhiteboardScorecardBlock({
    el,
    canEdit,
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
}) {
    const [newCriterion, setNewCriterion] = useState('');
    const [newOption, setNewOption] = useState('');

    const color = getWhiteboardColor(el.color);
    const isLocked = Boolean(el.locked) || !canEdit;
    const options = Array.isArray(el.options) ? el.options : [];
    const criteria = Array.isArray(el.criteria) ? el.criteria : [];
    const results = computeScorecardResults(el);

    const keepSelectNoDrag = (e) => {
        onSelectElement?.(el.id);
        e.stopPropagation();
    };

    const toggleScale = () => {
        if (isLocked) return;
        const nextMax = results.scaleMax === 10 ? 5 : 10;
        const nextCriteria = criteria.map((cr) => {
            const nextScores = {};
            for (const opt of options) {
                const cur = Number(cr?.scores?.[opt.id] ?? 0);
                nextScores[opt.id] = results.scaleMax === 5 ? Math.min(10, cur * 2) : Math.max(0, Math.round(cur / 2));
            }
            return { ...cr, scores: nextScores };
        });
        onUpdateElement(el.id, { scaleMax: nextMax, criteria: nextCriteria });
    };

    const addOption = (e) => {
        e?.preventDefault();
        if (isLocked) return;
        const name = newOption.trim();
        if (!name) return;
        const opt = {
            id: createElementId('opt'),
            name,
            color: WHITEBOARD_COLORS[(options.length + 2) % WHITEBOARD_COLORS.length].id,
        };
        const nextOpts = [...options, opt];
        const targetW = Math.max(Number(el.width || 560), 210 + nextOpts.length * 105);
        onUpdateElement(el.id, { options: nextOpts, width: Math.min(1040, targetW) });
        setNewOption('');
    };

    const updateOptionName = (optId, name) => {
        if (isLocked) return;
        onUpdateElement(el.id, {
            options: options.map((o) => (o.id === optId ? { ...o, name } : o)),
        });
    };

    const deleteOption = (optId) => {
        if (isLocked || options.length <= 1) return;
        onUpdateElement(el.id, {
            options: options.filter((o) => o.id !== optId),
            criteria: criteria.map((cr) => {
                const nextScores = { ...(cr.scores || {}) };
                delete nextScores[optId];
                return { ...cr, scores: nextScores };
            }),
        });
    };

    const addCriterion = (e) => {
        e?.preventDefault();
        if (isLocked) return;
        const name = newCriterion.trim();
        if (!name) return;
        const cr = {
            id: createElementId('crt'),
            name,
            weight: 2,
            scores: Object.fromEntries(options.map((o) => [o.id, Math.ceil(results.scaleMax / 2)])),
        };
        const nextCr = [...criteria, cr];
        const targetH = Math.max(Number(el.height || 330), 175 + nextCr.length * 38);
        onUpdateElement(el.id, { criteria: nextCr, height: Math.min(680, targetH) });
        setNewCriterion('');
    };

    const updateCriterion = (crId, patch) => {
        if (isLocked) return;
        onUpdateElement(el.id, {
            criteria: criteria.map((cr) => (cr.id === crId ? { ...cr, ...patch } : cr)),
        });
    };

    const cycleCriterionWeight = (cr) => {
        if (isLocked) return;
        const next = ((Number(cr.weight || 1)) % 5) + 1;
        updateCriterion(cr.id, { weight: next });
    };

    const deleteCriterion = (crId) => {
        if (isLocked || criteria.length <= 1) return;
        onUpdateElement(el.id, {
            criteria: criteria.filter((cr) => cr.id !== crId),
        });
    };

    const cycleScore = (cr, optId) => {
        if (isLocked) return;
        const cur = Number(cr?.scores?.[optId] ?? 0);
        const next = cur >= results.scaleMax ? 1 : cur + 1;
        updateCriterion(cr.id, {
            scores: { ...(cr.scores || {}), [optId]: next },
        });
    };

    return (
        <div className={`w-full h-full rounded-xl border-2 ${color.cardBorder} bg-white dark:bg-[#141417] shadow-md flex flex-col overflow-hidden select-none`}>
            <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <GripVertical size={13} className="text-zinc-400 shrink-0" />
                    <Scale size={13} style={{ color: color.swatch }} className="shrink-0" />
                    <input
                        type="text"
                        value={el.title || ''}
                        disabled={isLocked}
                        onPointerDown={keepSelectNoDrag}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                        placeholder="Comparatif Pondéré..."
                        className="bg-transparent text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white outline-none min-w-0 flex-1 truncate"
                    />
                </div>
                <div className="flex items-center gap-1.5 shrink-0" onPointerDown={keepSelectNoDrag}>
                    {!isLocked && (
                        <button
                            type="button"
                            onClick={toggleScale}
                            className="px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-[10px] font-mono font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
                            title="Basculer l'échelle de notation (0-5 ou 0-10)"
                        >
                            /{results.scaleMax}
                        </button>
                    )}
                    {!isLocked && onDeleteElement && (
                        <button
                            type="button"
                            onClick={() => onDeleteElement(el.id)}
                            className="p-1 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            title="Supprimer ce comparatif"
                        >
                            <Trash2 size={12} />
                        </button>
                    )}
                </div>
            </div>

            {/* BANDEAU SCORE GLOBAL PAR OPTION */}
            {options.length > 0 && (
                <div className="px-3 py-2 border-b border-zinc-100 dark:border-zinc-800/80 grid gap-2 bg-zinc-50/50 dark:bg-[#09090b]/40 shrink-0" style={{ gridTemplateColumns: `repeat(${Math.min(4, options.length)}, minmax(0, 1fr))` }}>
                    {options.map((opt) => {
                        const st = results.totalsByOptionId[opt.id] || { weightedScore: 0, pct: 0, isBest: false };
                        const oc = getWhiteboardColor(opt.color);
                        return (
                            <div
                                key={opt.id}
                                className={`rounded-lg border px-2 py-1.5 flex flex-col gap-1 ${
                                    st.isBest
                                        ? 'border-emerald-500/50 bg-emerald-500/10'
                                        : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141417]'
                                }`}
                            >
                                <div className="flex items-center justify-between gap-1 text-[10px] font-mono font-bold">
                                    <span className="truncate text-zinc-800 dark:text-zinc-100 flex items-center gap-1">
                                        {st.isBest && <Award size={11} className="text-emerald-500 shrink-0" />}
                                        {opt.name}
                                    </span>
                                    <span className="shrink-0" style={{ color: st.isBest ? '#10b981' : oc.swatch }}>
                                        {st.pct}%
                                    </span>
                                </div>
                                <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                                    <div className="h-full rounded-full transition-all" style={{ width: `${st.pct}%`, backgroundColor: oc.swatch }} />
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* GRILLE CRITÈRES × OPTIONS */}
            <div className="flex-1 min-h-0 overflow-auto custom-scrollbar" onPointerDown={keepSelectNoDrag}>
                <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 z-10 bg-zinc-50 dark:bg-[#111113] border-b border-zinc-200 dark:border-zinc-800">
                        <tr>
                            <th className="px-2.5 py-1.5 text-[10px] font-mono font-bold uppercase text-zinc-500 min-w-[140px]">
                                Critère (Coeff)
                            </th>
                            {options.map((opt) => {
                                const st = results.totalsByOptionId[opt.id];
                                return (
                                    <th key={opt.id} className="px-2 py-1.5 min-w-[92px] border-l border-zinc-200/70 dark:border-zinc-800">
                                        <div className="flex items-center justify-between gap-1">
                                            <input
                                                type="text"
                                                value={opt.name || ''}
                                                disabled={isLocked}
                                                onKeyDown={handleFieldKeyDown}
                                                onChange={(e) => updateOptionName(opt.id, e.target.value)}
                                                className={`bg-transparent outline-none text-[11px] font-mono font-bold min-w-0 flex-1 ${
                                                    st?.isBest ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-900 dark:text-white'
                                                }`}
                                            />
                                            {!isLocked && options.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => deleteOption(opt.id)}
                                                    className="text-zinc-400 hover:text-rose-500 p-0.5 shrink-0"
                                                    title="Supprimer cette option"
                                                >
                                                    <Trash2 size={10} />
                                                </button>
                                            )}
                                        </div>
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody>
                        {criteria.map((cr) => (
                            <tr key={cr.id} className="group/cr border-b border-zinc-100 dark:border-zinc-800/70 hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40">
                                <td className="px-2.5 py-1.5">
                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            disabled={isLocked}
                                            onClick={() => cycleCriterionWeight(cr)}
                                            className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[10px] font-mono font-bold text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 shrink-0 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                                            title="Cliquer pour ajuster le coefficient (×1 à ×5)"
                                        >
                                            ×{cr.weight || 1}
                                        </button>
                                        <input
                                            type="text"
                                            value={cr.name || ''}
                                            disabled={isLocked}
                                            onKeyDown={handleFieldKeyDown}
                                            onChange={(e) => updateCriterion(cr.id, { name: e.target.value })}
                                            className="flex-1 min-w-0 bg-transparent outline-none text-xs text-zinc-900 dark:text-zinc-100"
                                        />
                                        {!isLocked && criteria.length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => deleteCriterion(cr.id)}
                                                className="opacity-0 group-hover/cr:opacity-100 text-zinc-400 hover:text-rose-500 p-0.5 shrink-0"
                                            >
                                                <Trash2 size={10} />
                                            </button>
                                        )}
                                    </div>
                                </td>
                                {options.map((opt) => {
                                    const score = Number(cr?.scores?.[opt.id] ?? 0);
                                    const ratio = results.scaleMax > 0 ? score / results.scaleMax : 0;
                                    const oc = getWhiteboardColor(opt.color);
                                    return (
                                        <td key={opt.id} className="px-2 py-1.5 border-l border-zinc-100 dark:border-zinc-800/70 text-center">
                                            <button
                                                type="button"
                                                disabled={isLocked}
                                                onClick={() => cycleScore(cr, opt.id)}
                                                className={`w-full py-1 px-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono font-bold transition-colors ${
                                                    !isLocked ? 'hover:border-zinc-400 dark:hover:border-zinc-600 cursor-pointer' : ''
                                                }`}
                                                style={{
                                                    backgroundColor: ratio >= 0.75 ? oc.fill : undefined,
                                                    color: ratio >= 0.75 ? oc.swatch : undefined,
                                                }}
                                                title={`Cliquer pour noter (actuel : ${score}/${results.scaleMax})`}
                                            >
                                                {score}/{results.scaleMax}
                                            </button>
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {!isLocked && (
                <div className="px-2.5 py-1.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#09090b]/60 flex flex-wrap items-center gap-2 text-[10px] font-mono shrink-0" onPointerDown={keepSelectNoDrag}>
                    <form onSubmit={addCriterion} className="flex items-center gap-1 flex-1 min-w-[140px]">
                        <input
                            type="text"
                            value={newCriterion}
                            onKeyDown={handleFieldKeyDown}
                            onChange={(e) => setNewCriterion(e.target.value)}
                            placeholder="+ Critère..."
                            className="flex-1 min-w-0 bg-transparent outline-none text-zinc-800 dark:text-zinc-200 placeholder-zinc-400"
                        />
                        <button type="submit" disabled={!newCriterion.trim()} className="px-1.5 py-0.5 rounded bg-zinc-900 dark:bg-white text-white dark:text-black font-bold disabled:opacity-30">
                            <Plus size={10} />
                        </button>
                    </form>
                    <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-800" />
                    <form onSubmit={addOption} className="flex items-center gap-1 flex-1 min-w-[130px]">
                        <input
                            type="text"
                            value={newOption}
                            onKeyDown={handleFieldKeyDown}
                            onChange={(e) => setNewOption(e.target.value)}
                            placeholder="+ Option..."
                            className="flex-1 min-w-0 bg-transparent outline-none text-zinc-800 dark:text-zinc-200 placeholder-zinc-400"
                        />
                        <button type="submit" disabled={!newOption.trim()} className="px-1.5 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 font-bold disabled:opacity-30">
                            <Plus size={10} />
                        </button>
                    </form>
                </div>
            )}
        </div>
    );
}
