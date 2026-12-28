import { useState } from 'react';
import { Filter, Plus, Trash2, GripVertical, ArrowUp, ArrowDown } from 'lucide-react';
import {
    computeFunnelMetrics,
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

export default function WhiteboardFunnelBlock({
    el,
    canEdit,
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
}) {
    const [newLabel, setNewLabel] = useState('');
    const [newValue, setNewValue] = useState('');

    const color = getWhiteboardColor(el.color);
    const isLocked = Boolean(el.locked) || !canEdit;
    const metrics = computeFunnelMetrics(el);
    const steps = metrics.steps;

    const keepSelectNoDrag = (e) => {
        onSelectElement?.(el.id);
        e.stopPropagation();
    };

    const addStep = (e) => {
        e?.preventDefault();
        if (isLocked) return;
        const lbl = newLabel.trim();
        if (!lbl) return;
        const val = Math.max(0, Number(String(newValue || '0').replace(',', '.')) || 0);
        const rawSteps = Array.isArray(el.steps) ? el.steps : [];
        const nextSteps = [
            ...rawSteps,
            {
                id: createElementId('fst'),
                label: lbl,
                value: val,
                color: WHITEBOARD_COLORS[(rawSteps.length + 2) % WHITEBOARD_COLORS.length].id,
            },
        ];
        onUpdateElement(el.id, { steps: nextSteps });
        setNewLabel('');
        setNewValue('');
    };

    const updateStep = (stId, patch) => {
        if (isLocked) return;
        onUpdateElement(el.id, {
            steps: (el.steps || []).map((s) => (s.id === stId ? { ...s, ...patch } : s)),
        });
    };

    const moveStep = (idx, dir) => {
        if (isLocked) return;
        const target = idx + dir;
        const raw = Array.isArray(el.steps) ? [...el.steps] : [];
        if (target < 0 || target >= raw.length) return;
        const [item] = raw.splice(idx, 1);
        raw.splice(target, 0, item);
        onUpdateElement(el.id, { steps: raw });
    };

    const deleteStep = (stId) => {
        if (isLocked || steps.length <= 1) return;
        onUpdateElement(el.id, {
            steps: (el.steps || []).filter((s) => s.id !== stId),
        });
    };

    const cycleStepColor = (st) => {
        if (isLocked) return;
        const idx = WHITEBOARD_COLORS.findIndex((c) => c.id === st.color);
        const next = WHITEBOARD_COLORS[(idx + 1 + WHITEBOARD_COLORS.length) % WHITEBOARD_COLORS.length];
        updateStep(st.id, { color: next.id });
    };

    return (
        <div className={`w-full h-full rounded-xl border-2 ${color.cardBorder} bg-white dark:bg-[#141417] shadow-md flex flex-col overflow-hidden select-none`}>
            <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <GripVertical size={13} className="text-zinc-400 shrink-0" />
                    <Filter size={13} style={{ color: color.swatch }} className="shrink-0" />
                    <input
                        type="text"
                        value={el.title || ''}
                        disabled={isLocked}
                        onPointerDown={keepSelectNoDrag}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                        placeholder="Tunnel de conversion..."
                        className="bg-transparent text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white outline-none min-w-0 flex-1 truncate"
                    />
                </div>
                <div className="flex items-center gap-1.5 shrink-0" onPointerDown={keepSelectNoDrag}>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px] font-mono font-bold">
                        Global {metrics.overallRate}%
                    </span>
                    {!isLocked && onDeleteElement && (
                        <button
                            type="button"
                            onClick={() => onDeleteElement(el.id)}
                            className="p-1 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            title="Supprimer ce tunnel"
                        >
                            <Trash2 size={12} />
                        </button>
                    )}
                </div>
            </div>

            <div
                onPointerDown={keepSelectNoDrag}
                onWheel={(e) => e.stopPropagation()}
                className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3 flex flex-col justify-evenly gap-2.5"
            >
                {steps.map((st, idx) => {
                    const sc = getWhiteboardColor(st.color);
                    const barPct = Math.max(10, Math.min(100, st.pctFromFirst));
                    return (
                        <div key={st.id} className="group/fst flex-1 min-h-[42px] max-h-[88px] flex flex-col justify-center gap-1">
                            <div className="flex items-center justify-between gap-2 text-xs shrink-0">
                                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                    <button
                                        type="button"
                                        disabled={isLocked}
                                        onClick={() => cycleStepColor(st)}
                                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/20"
                                        style={{ backgroundColor: sc.swatch }}
                                        title="Couleur"
                                    />
                                    <input
                                        type="text"
                                        value={st.label}
                                        disabled={isLocked}
                                        onKeyDown={handleFieldKeyDown}
                                        onChange={(e) => updateStep(st.id, { label: e.target.value })}
                                        className="flex-1 min-w-0 bg-transparent outline-none font-bold text-zinc-900 dark:text-zinc-100 truncate"
                                    />
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0 font-mono">
                                    <input
                                        type="number"
                                        min="0"
                                        value={st.value}
                                        disabled={isLocked}
                                        onKeyDown={handleFieldKeyDown}
                                        onChange={(e) => updateStep(st.id, { value: Math.max(0, Number(e.target.value) || 0) })}
                                        className="w-20 text-right px-1.5 py-0.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[11px] font-bold text-zinc-900 dark:text-white outline-none"
                                    />
                                    {idx > 0 && (
                                        <span className="w-12 text-right text-[10px] font-bold" style={{ color: sc.swatch }} title="Taux depuis l'étape précédente">
                                            {st.stepRate}%
                                        </span>
                                    )}
                                    {!isLocked && (
                                        <div className="flex items-center gap-0.5 opacity-0 group-hover/fst:opacity-100 transition-opacity">
                                            <button type="button" disabled={idx === 0} onClick={() => moveStep(idx, -1)} className="p-0.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-25">
                                                <ArrowUp size={10} />
                                            </button>
                                            <button type="button" disabled={idx === steps.length - 1} onClick={() => moveStep(idx, 1)} className="p-0.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-25">
                                                <ArrowDown size={10} />
                                            </button>
                                            {steps.length > 1 && (
                                                <button type="button" onClick={() => deleteStep(st.id)} className="p-0.5 text-zinc-400 hover:text-rose-500">
                                                    <Trash2 size={10} />
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="flex-1 min-h-[16px] max-h-9 w-full bg-zinc-100 dark:bg-zinc-900 rounded-md flex items-center justify-center overflow-hidden p-0.5">
                                <div
                                    className="h-full rounded transition-all duration-300 flex items-center justify-center text-[10px] font-mono font-bold text-white"
                                    style={{ width: `${barPct}%`, backgroundColor: sc.swatch }}
                                >
                                    {st.pctFromFirst >= 18 ? `${st.pctFromFirst}%` : ''}
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {!isLocked && (
                <form
                    onSubmit={addStep}
                    onPointerDown={keepSelectNoDrag}
                    className="px-3 py-1.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#09090b]/60 flex items-center gap-1.5 shrink-0"
                >
                    <input
                        type="text"
                        value={newLabel}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => setNewLabel(e.target.value)}
                        placeholder="+ Palier..."
                        className="flex-1 min-w-0 bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 rounded-md px-2 py-1 text-[11px] text-zinc-900 dark:text-zinc-100 outline-none"
                    />
                    <input
                        type="number"
                        min="0"
                        value={newValue}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => setNewValue(e.target.value)}
                        placeholder="Qté"
                        className="w-20 bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 rounded-md px-2 py-1 text-[11px] font-mono text-zinc-900 dark:text-zinc-100 outline-none"
                    />
                    <button
                        type="submit"
                        disabled={!newLabel.trim()}
                        className="px-2 py-1 rounded-md bg-zinc-900 dark:bg-white text-white dark:text-black text-[10px] font-mono font-bold disabled:opacity-30 flex items-center gap-1 shrink-0"
                    >
                        <Plus size={11} /> Étape
                    </button>
                </form>
            )}
        </div>
    );
}
