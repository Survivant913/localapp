import { useState } from 'react';
import { LayoutGrid, Plus, Trash2, GripVertical, ArrowRightLeft } from 'lucide-react';
import { createElementId, getWhiteboardColor, MATRIX_PRESETS } from '../../utils/whiteboardEngine';

const handleFieldKeyDown = (e) => {
    if (e.key === 'Escape') {
        e.preventDefault();
        e.currentTarget.blur();
    }
    e.stopPropagation();
};

export default function WhiteboardMatrixBlock({
    el,
    canEdit,
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
}) {
    const [drafts, setDrafts] = useState({});
    const [draggingItemId, setDraggingItemId] = useState(null);
    const [dragOverQId, setDragOverQId] = useState(null);

    const color = getWhiteboardColor(el.color);
    const isLocked = Boolean(el.locked) || !canEdit;
    const quadrants = Array.isArray(el.quadrants) && el.quadrants.length === 4
        ? el.quadrants
        : MATRIX_PRESETS[0].quadrants;
    const items = Array.isArray(el.items) ? el.items : [];

    const keepSelectNoDrag = (e) => {
        onSelectElement?.(el.id);
        e.stopPropagation();
    };

    const handleCyclePreset = () => {
        if (isLocked) return;
        const curIdx = MATRIX_PRESETS.findIndex((p) => p.title === el.title);
        const nextPreset = MATRIX_PRESETS[(curIdx + 1) % MATRIX_PRESETS.length];
        onUpdateElement(el.id, {
            title: nextPreset.title,
            xAxisLabel: nextPreset.xAxisLabel,
            yAxisLabel: nextPreset.yAxisLabel,
            quadrants: nextPreset.quadrants.map((q, i) => ({
                ...q,
                id: quadrants[i]?.id || q.id,
            })),
        });
    };

    const updateQuadrantTitle = (qId, title) => {
        if (isLocked) return;
        onUpdateElement(el.id, {
            quadrants: quadrants.map((q) => (q.id === qId ? { ...q, title } : q)),
        });
    };

    const addItem = (e, qId) => {
        e?.preventDefault();
        if (isLocked) return;
        const txt = String(drafts[qId] || '').trim();
        if (!txt) return;
        const nextItem = { id: createElementId('mit'), quadrantId: qId, text: txt, note: '' };
        onUpdateElement(el.id, { items: [...items, nextItem] });
        setDrafts((prev) => ({ ...prev, [qId]: '' }));
    };

    const updateItemText = (itemId, text) => {
        if (isLocked) return;
        onUpdateElement(el.id, {
            items: items.map((it) => (it.id === itemId ? { ...it, text } : it)),
        });
    };

    const moveItemToQuadrant = (itemId, targetQId) => {
        if (isLocked) return;
        onUpdateElement(el.id, {
            items: items.map((it) => (it.id === itemId ? { ...it, quadrantId: targetQId } : it)),
        });
    };

    const deleteItem = (itemId) => {
        if (isLocked) return;
        onUpdateElement(el.id, { items: items.filter((it) => it.id !== itemId) });
    };

    return (
        <div className={`w-full h-full rounded-xl border-2 ${color.cardBorder} bg-white dark:bg-[#141417] shadow-md flex flex-col overflow-hidden select-none`}>
            <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <GripVertical size={13} className="text-zinc-400 shrink-0" />
                    <LayoutGrid size={13} style={{ color: color.swatch }} className="shrink-0" />
                    <input
                        type="text"
                        value={el.title || ''}
                        disabled={isLocked}
                        onPointerDown={keepSelectNoDrag}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                        placeholder="Matrice 2×2..."
                        className="bg-transparent text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white outline-none min-w-0 flex-1 truncate"
                    />
                </div>

                <div className="flex items-center gap-1.5 shrink-0" onPointerDown={keepSelectNoDrag}>
                    {!isLocked && (
                        <button
                            type="button"
                            onClick={handleCyclePreset}
                            className="px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-[10px] font-mono font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 flex items-center gap-1"
                            title="Changer de modèle d'axes (Impact/Effort, Eisenhower, Valeur/Complexité)"
                        >
                            <ArrowRightLeft size={10} /> Axes
                        </button>
                    )}
                    <span className="text-[10px] font-mono text-zinc-500">
                        {items.length} élém.
                    </span>
                    {!isLocked && onDeleteElement && (
                        <button
                            type="button"
                            onClick={() => onDeleteElement(el.id)}
                            className="p-1 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            title="Supprimer cette matrice"
                        >
                            <Trash2 size={12} />
                        </button>
                    )}
                </div>
            </div>

            <div className="flex-1 min-h-0 flex overflow-hidden" onPointerDown={keepSelectNoDrag}>
                {/* Axe Y vertical */}
                <div className="w-6 shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#09090b]/50 flex items-center justify-center overflow-hidden">
                    <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-zinc-500 -rotate-90 whitespace-nowrap">
                        {el.yAxisLabel || '↑ Impact'}
                    </span>
                </div>

                <div className="flex-1 min-w-0 grid grid-cols-2 grid-rows-2 bg-zinc-200 dark:bg-zinc-800 gap-px">
                    {quadrants.map((q) => {
                        const qc = getWhiteboardColor(q.color);
                        const qItems = items.filter((it) => it.quadrantId === q.id);
                        const isOver = dragOverQId === q.id;
                        return (
                            <div
                                key={q.id}
                                onDragOver={(e) => {
                                    if (isLocked) return;
                                    e.preventDefault();
                                    if (dragOverQId !== q.id) setDragOverQId(q.id);
                                }}
                                onDragLeave={() => {
                                    if (dragOverQId === q.id) setDragOverQId(null);
                                }}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    setDragOverQId(null);
                                    const droppedId = draggingItemId || e.dataTransfer?.getData('text/plain');
                                    if (droppedId) moveItemToQuadrant(droppedId, q.id);
                                    setDraggingItemId(null);
                                }}
                                className={`flex flex-col min-h-0 bg-white dark:bg-[#141417] transition-colors ${
                                    isOver ? 'ring-2 ring-inset ring-blue-500 bg-blue-50/40 dark:bg-blue-950/20' : ''
                                }`}
                            >
                                <div className="px-2.5 py-1.5 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-1.5 shrink-0">
                                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: qc.swatch }} />
                                    <input
                                        type="text"
                                        value={q.title || ''}
                                        disabled={isLocked}
                                        onKeyDown={handleFieldKeyDown}
                                        onChange={(e) => updateQuadrantTitle(q.id, e.target.value)}
                                        className="flex-1 min-w-0 bg-transparent outline-none text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-200 truncate"
                                    />
                                    <span className="text-[9px] font-mono text-zinc-400 shrink-0">{qItems.length}</span>
                                </div>

                                <div
                                    onWheel={(e) => e.stopPropagation()}
                                    className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-2 space-y-1.5"
                                >
                                    {qItems.map((item) => (
                                        <div
                                            key={item.id}
                                            draggable={!isLocked}
                                            onDragStart={(e) => {
                                                setDraggingItemId(item.id);
                                                e.dataTransfer?.setData('text/plain', item.id);
                                            }}
                                            onDragEnd={() => {
                                                setDraggingItemId(null);
                                                setDragOverQId(null);
                                            }}
                                            className="group/mit rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] px-2 py-1.5 flex items-center gap-1.5"
                                            style={{ borderLeftWidth: 3, borderLeftColor: qc.swatch }}
                                        >
                                            <input
                                                type="text"
                                                value={item.text || ''}
                                                disabled={isLocked}
                                                onKeyDown={handleFieldKeyDown}
                                                onChange={(e) => updateItemText(item.id, e.target.value)}
                                                className="flex-1 min-w-0 bg-transparent outline-none text-[11px] text-zinc-900 dark:text-zinc-100"
                                            />
                                            {!isLocked && (
                                                <div className="flex items-center gap-0.5 opacity-0 group-hover/mit:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                                                    <select
                                                        value={item.quadrantId}
                                                        onChange={(e) => moveItemToQuadrant(item.id, e.target.value)}
                                                        className="bg-transparent text-[9px] font-mono text-zinc-500 outline-none cursor-pointer max-w-[54px]"
                                                        title="Déplacer vers un autre quadrant"
                                                    >
                                                        {quadrants.map((opt) => (
                                                            <option key={opt.id} value={opt.id}>{opt.title}</option>
                                                        ))}
                                                    </select>
                                                    <button
                                                        type="button"
                                                        onClick={() => deleteItem(item.id)}
                                                        className="p-0.5 text-zinc-400 hover:text-rose-500"
                                                        title="Supprimer"
                                                    >
                                                        <Trash2 size={10} />
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>

                                {!isLocked && (
                                    <form
                                        onSubmit={(e) => addItem(e, q.id)}
                                        className="px-2 py-1 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center gap-1 bg-zinc-50/50 dark:bg-[#09090b]/40 shrink-0"
                                    >
                                        <input
                                            type="text"
                                            value={drafts[q.id] || ''}
                                            onKeyDown={handleFieldKeyDown}
                                            onChange={(e) => setDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))}
                                            placeholder="+ Idée..."
                                            className="flex-1 min-w-0 bg-transparent outline-none text-[11px] text-zinc-800 dark:text-zinc-200 placeholder-zinc-400"
                                        />
                                        <button
                                            type="submit"
                                            disabled={!String(drafts[q.id] || '').trim()}
                                            className="p-0.5 rounded bg-zinc-900 dark:bg-white text-white dark:text-black disabled:opacity-25"
                                        >
                                            <Plus size={11} />
                                        </button>
                                    </form>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>

            <div className="px-3 py-1 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-center shrink-0" onPointerDown={keepSelectNoDrag}>
                <input
                    type="text"
                    value={el.xAxisLabel || ''}
                    disabled={isLocked}
                    onKeyDown={handleFieldKeyDown}
                    onChange={(e) => onUpdateElement(el.id, { xAxisLabel: e.target.value })}
                    className="bg-transparent text-center text-[9px] font-mono font-bold uppercase tracking-wider text-zinc-500 outline-none w-48"
                    placeholder="Effort →"
                />
            </div>
        </div>
    );
}
