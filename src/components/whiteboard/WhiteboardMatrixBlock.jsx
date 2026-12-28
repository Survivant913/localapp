import { useState } from 'react';
import { LayoutGrid, Plus, Trash2, GripVertical, ArrowRightLeft, ArrowUpDown, MessageSquare } from 'lucide-react';
import { createElementId, getWhiteboardColor, MATRIX_PRESETS } from '../../utils/whiteboardEngine';

const PRIORITY_CYCLE = ['', 'P1', 'P2', 'P3'];
const PRIORITY_RANK = { P1: 1, P2: 2, P3: 3, '': 9 };
const PRIORITY_CLS = {
    P1: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/40',
    P2: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40',
    P3: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/40',
    '': 'bg-zinc-200/60 dark:bg-zinc-800 text-zinc-400 border-transparent',
};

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
    isFocusMode = false,
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
}) {
    const [drafts, setDrafts] = useState({});
    const [draggingItemId, setDraggingItemId] = useState(null);
    const [dragOverQId, setDragOverQId] = useState(null);
    const [openNoteIds, setOpenNoteIds] = useState({});
    const [editingYAxis, setEditingYAxis] = useState(false);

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

    const handleSortByPriority = () => {
        if (isLocked || items.length < 2) return;
        const sorted = [...items].sort((a, b) => {
            const ra = PRIORITY_RANK[a.priority || ''] ?? 9;
            const rb = PRIORITY_RANK[b.priority || ''] ?? 9;
            return ra - rb;
        });
        onUpdateElement(el.id, { items: sorted });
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
        const nextItem = { id: createElementId('mit'), quadrantId: qId, text: txt, note: '', priority: 'P2' };
        onUpdateElement(el.id, { items: [...items, nextItem] });
        setDrafts((prev) => ({ ...prev, [qId]: '' }));
    };

    const updateItem = (itemId, patch) => {
        if (isLocked) return;
        onUpdateElement(el.id, {
            items: items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)),
        });
    };

    const cyclePriority = (item) => {
        if (isLocked) return;
        const idx = PRIORITY_CYCLE.indexOf(item.priority || '');
        const next = PRIORITY_CYCLE[(idx + 1) % PRIORITY_CYCLE.length];
        updateItem(item.id, { priority: next });
    };

    const moveItemToQuadrant = (itemId, targetQId) => {
        if (isLocked) return;
        updateItem(itemId, { quadrantId: targetQId });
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
                    {!isLocked && items.length >= 2 && (
                        <button
                            type="button"
                            onClick={handleSortByPriority}
                            className="px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-[10px] font-mono font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 flex items-center gap-1"
                            title="Trier chaque quadrant par priorité (P1 → P3)"
                        >
                            <ArrowUpDown size={10} /> P1→P3
                        </button>
                    )}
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

            {items.length > 0 && (
                <div className="h-1.5 w-full flex overflow-hidden bg-zinc-100 dark:bg-zinc-900 shrink-0" title="Répartition par quadrant">
                    {quadrants.map((q) => {
                        const qc = getWhiteboardColor(q.color);
                        const count = items.filter((it) => it.quadrantId === q.id).length;
                        if (count === 0) return null;
                        return (
                            <div
                                key={q.id}
                                style={{ width: `${(count / items.length) * 100}%`, backgroundColor: qc.swatch }}
                                className="h-full transition-all duration-200"
                            />
                        );
                    })}
                </div>
            )}

            <div className="flex-1 min-h-0 flex overflow-hidden" onPointerDown={keepSelectNoDrag}>
                {/* Axe Y vertical éditable */}
                <div
                    onClick={() => !isLocked && setEditingYAxis(true)}
                    className={`w-7 shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#09090b]/50 flex items-center justify-center overflow-hidden ${!isLocked ? 'cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-900' : ''}`}
                    title={!isLocked ? "Cliquer pour renommer l'axe vertical" : undefined}
                >
                    {editingYAxis && !isLocked ? (
                        <input
                            type="text"
                            autoFocus
                            value={el.yAxisLabel || ''}
                            onBlur={() => setEditingYAxis(false)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === 'Escape') {
                                    e.preventDefault();
                                    setEditingYAxis(false);
                                }
                                e.stopPropagation();
                            }}
                            onChange={(e) => onUpdateElement(el.id, { yAxisLabel: e.target.value })}
                            className={`${isFocusMode || Number(el.height || 420) >= 480 ? 'w-36' : 'w-28'} -rotate-90 bg-white dark:bg-[#141417] border border-zinc-300 dark:border-zinc-700 rounded px-1 text-center text-[9px] font-mono font-bold uppercase text-zinc-900 dark:text-white outline-none`}
                        />
                    ) : (
                        <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-zinc-500 -rotate-90 whitespace-nowrap">
                            {el.yAxisLabel || '↑ Impact'}
                        </span>
                    )}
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
                                    {qItems.map((item) => {
                                        const pri = item.priority || '';
                                        const noteOpen = openNoteIds[item.id] ?? (isFocusMode && Boolean(item.note));
                                        return (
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
                                                className="group/mit rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] px-2 py-1.5 space-y-1"
                                                style={{ borderLeftWidth: 3, borderLeftColor: qc.swatch }}
                                            >
                                                <div className="flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        disabled={isLocked}
                                                        onClick={() => cyclePriority(item)}
                                                        className={`px-1 py-0.5 rounded border text-[9px] font-mono font-bold shrink-0 ${PRIORITY_CLS[pri] || PRIORITY_CLS['']} ${!isLocked ? 'hover:opacity-80 cursor-pointer' : ''}`}
                                                        title="Priorité (cliquer pour basculer P1 / P2 / P3)"
                                                    >
                                                        {pri || '·'}
                                                    </button>
                                                    <input
                                                        type="text"
                                                        value={item.text || ''}
                                                        disabled={isLocked}
                                                        onKeyDown={handleFieldKeyDown}
                                                        onChange={(e) => updateItem(item.id, { text: e.target.value })}
                                                        className="flex-1 min-w-0 bg-transparent outline-none text-[11px] text-zinc-900 dark:text-zinc-100"
                                                    />
                                                    {!isLocked && (
                                                        <div className="flex items-center gap-0.5 opacity-0 group-hover/mit:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                                                            <button
                                                                type="button"
                                                                onClick={() => setOpenNoteIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                                                                className={`p-0.5 rounded ${noteOpen || item.note ? 'text-blue-500' : 'text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'}`}
                                                                title="Note / précision"
                                                            >
                                                                <MessageSquare size={10} />
                                                            </button>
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
                                                {(noteOpen || Boolean(item.note)) && (
                                                    <input
                                                        type="text"
                                                        value={item.note || ''}
                                                        disabled={isLocked}
                                                        onKeyDown={handleFieldKeyDown}
                                                        onChange={(e) => updateItem(item.id, { note: e.target.value })}
                                                        placeholder="Contexte / précision..."
                                                        className="w-full bg-transparent outline-none text-[10px] text-zinc-500 dark:text-zinc-400 pl-6"
                                                    />
                                                )}
                                            </div>
                                        );
                                    })}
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
                                            placeholder="+ Élément..."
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
