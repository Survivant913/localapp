import { useEffect, useRef, useState } from 'react';
import {
    LayoutGrid, Plus, Trash2, GripVertical, ArrowRightLeft,
    ArrowUpDown, MessageSquare, Grid3X3, Minus, X, Check
} from 'lucide-react';
import {
    buildMatrixCells,
    clampMatrixDim,
    createElementId,
    getWhiteboardColor,
    MATRIX_PRESETS,
    resizeMatrixElement,
    WHITEBOARD_COLORS,
} from '../../utils/whiteboardEngine';

const PRIORITY_CYCLE = ['', 'P1', 'P2', 'P3'];
const PRIORITY_RANK = { P1: 1, P2: 2, P3: 3, '': 9 };
const PRIORITY_CLS = {
    P1: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/40',
    P2: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40',
    P3: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/40',
    '': 'bg-zinc-200/60 dark:bg-zinc-800 text-zinc-400 border-transparent',
};

const QUICK_DIMS = [
    [1, 2], [2, 1], [1, 3], [2, 2],
    [2, 3], [3, 2], [3, 3], [4, 4],
];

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
    const [showGridMenu, setShowGridMenu] = useState(false);
    const menuRef = useRef(null);

    const color = getWhiteboardColor(el.color);
    const isLocked = Boolean(el.locked) || !canEdit;
    const rawQuads = Array.isArray(el.quadrants) && el.quadrants.length > 0
        ? el.quadrants
        : MATRIX_PRESETS[0].quadrants;
    const rows = clampMatrixDim(el.rows ?? (rawQuads.length === 4 ? 2 : 1), 2);
    const cols = clampMatrixDim(el.cols ?? (rawQuads.length === 4 ? 2 : rawQuads.length), 2);
    const quadrants = rawQuads.length === rows * cols
        ? rawQuads
        : buildMatrixCells(rows, cols, rawQuads);
    const items = Array.isArray(el.items) ? el.items : [];
    const showAxes = el.showAxes !== false;

    useEffect(() => {
        if (!showGridMenu) return undefined;
        const onDocDown = (ev) => {
            if (menuRef.current && !menuRef.current.contains(ev.target)) {
                setShowGridMenu(false);
            }
        };
        document.addEventListener('pointerdown', onDocDown);
        return () => document.removeEventListener('pointerdown', onDocDown);
    }, [showGridMenu]);

    const keepSelectNoDrag = (e) => {
        onSelectElement?.(el.id);
        e.stopPropagation();
    };

    const applyGridDimensions = (nextRows, nextCols) => {
        if (isLocked) return;
        const nr = clampMatrixDim(nextRows, rows);
        const nc = clampMatrixDim(nextCols, cols);
        const resized = resizeMatrixElement({ ...el, rows, cols, quadrants }, nr, nc);
        const patch = {
            ...resized,
        };
        if (!isFocusMode) {
            if (nc > cols && nc >= 3 && Number(el.width || 640) < nc * 185) {
                patch.width = Math.min(980, nc * 200);
            }
            if (nr > rows && nr >= 3 && Number(el.height || 480) < nr * 145) {
                patch.height = Math.min(760, nr * 155);
            }
        }
        onUpdateElement(el.id, patch);
    };

    const applyPreset = (preset) => {
        if (isLocked || !preset) return;
        const pr = clampMatrixDim(preset.rows ?? 2, 2);
        const pc = clampMatrixDim(preset.cols ?? 2, 2);
        const baseResized = resizeMatrixElement({ ...el, rows, cols, quadrants }, pr, pc);
        const nextQuadrants = preset.quadrants.map((pq, idx) => ({
            id: baseResized.quadrants[idx]?.id || pq.id || createElementId('q'),
            title: pq.title,
            color: pq.color,
        }));
        const idSet = new Set(nextQuadrants.map((q) => q.id));
        const remappedItems = baseResized.items.map((it) =>
            idSet.has(it.quadrantId) ? it : { ...it, quadrantId: nextQuadrants[0].id }
        );
        const patch = {
            title: preset.title,
            rows: pr,
            cols: pc,
            showAxes: preset.showAxes !== false,
            xAxisLabel: preset.xAxisLabel ?? '',
            yAxisLabel: preset.yAxisLabel ?? '',
            quadrants: nextQuadrants,
            items: remappedItems,
        };
        if (!isFocusMode) {
            if (pc >= 3 && Number(el.width || 640) < pc * 185) patch.width = Math.min(980, pc * 200);
            if (pr >= 3 && Number(el.height || 480) < pr * 145) patch.height = Math.min(760, pr * 155);
        }
        onUpdateElement(el.id, patch);
        setShowGridMenu(false);
    };

    const handleCyclePreset = () => {
        if (isLocked) return;
        const curIdx = MATRIX_PRESETS.findIndex((p) => p.title === el.title);
        const nextPreset = MATRIX_PRESETS[(curIdx + 1) % MATRIX_PRESETS.length];
        applyPreset(nextPreset);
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

    const cycleCellColor = (qId) => {
        if (isLocked) return;
        onUpdateElement(el.id, {
            quadrants: quadrants.map((q) => {
                if (q.id !== qId) return q;
                const idx = WHITEBOARD_COLORS.findIndex((c) => c.id === q.color);
                const nextColor = WHITEBOARD_COLORS[(idx + 1) % WHITEBOARD_COLORS.length].id;
                return { ...q, color: nextColor };
            }),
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
        <div className={`relative w-full h-full rounded-xl border-2 ${color.cardBorder} bg-white dark:bg-[#141417] shadow-md flex flex-col overflow-hidden select-none`}>
            <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    {!isFocusMode && <GripVertical size={13} className="text-zinc-400 shrink-0" />}
                    <LayoutGrid size={13} style={{ color: color.swatch }} className="shrink-0" />
                    <input
                        type="text"
                        value={el.title || ''}
                        disabled={isLocked}
                        onPointerDown={keepSelectNoDrag}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                        placeholder={`Matrice ${rows}×${cols}...`}
                        className="bg-transparent text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white outline-none min-w-0 flex-1 truncate"
                    />
                </div>

                <div className="flex items-center gap-1.5 shrink-0" onPointerDown={keepSelectNoDrag}>
                    {!isLocked && (
                        <button
                            type="button"
                            onClick={() => setShowGridMenu((v) => !v)}
                            className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold flex items-center gap-1 transition-colors ${
                                showGridMenu
                                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white'
                                    : 'border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                            }`}
                            title="Personnaliser le nombre de lignes et colonnes (1×1 à 6×6) et modèles"
                        >
                            <Grid3X3 size={10} /> {rows}×{cols}
                        </button>
                    )}
                    {!isLocked && items.length >= 2 && (
                        <button
                            type="button"
                            onClick={handleSortByPriority}
                            className="px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-[10px] font-mono font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 hidden sm:flex items-center gap-1"
                            title="Trier chaque case par priorité (P1 → P3)"
                        >
                            <ArrowUpDown size={10} /> P1→P3
                        </button>
                    )}
                    {!isLocked && (
                        <button
                            type="button"
                            onClick={handleCyclePreset}
                            className="px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-[10px] font-mono font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 hidden sm:flex items-center gap-1"
                            title="Changer rapidement de modèle"
                        >
                            <ArrowRightLeft size={10} /> Modèle
                        </button>
                    )}
                    <span className="text-[10px] font-mono text-zinc-500">
                        {items.length} élém.
                    </span>
                    {!isLocked && onDeleteElement && !isFocusMode && (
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

            {showGridMenu && !isLocked && (
                <div
                    ref={menuRef}
                    onPointerDown={keepSelectNoDrag}
                    onWheel={(e) => e.stopPropagation()}
                    className="absolute top-10 right-2 z-50 w-72 max-w-[92%] max-h-[85%] overflow-y-auto custom-scrollbar rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#111113] shadow-2xl p-3 space-y-3 text-xs font-mono"
                >
                    <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                            Grille personnalisée ({rows}×{cols})
                        </span>
                        <button
                            type="button"
                            onClick={() => setShowGridMenu(false)}
                            className="p-0.5 rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                        >
                            <X size={13} />
                        </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <div className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] space-y-1">
                            <span className="block text-[9px] uppercase text-zinc-400">Lignes</span>
                            <div className="flex items-center justify-between">
                                <button
                                    type="button"
                                    disabled={rows <= 1}
                                    onClick={() => applyGridDimensions(rows - 1, cols)}
                                    className="p-1 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 disabled:opacity-25 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                                >
                                    <Minus size={11} />
                                </button>
                                <span className="font-bold text-zinc-900 dark:text-white">{rows}</span>
                                <button
                                    type="button"
                                    disabled={rows >= 6}
                                    onClick={() => applyGridDimensions(rows + 1, cols)}
                                    className="p-1 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 disabled:opacity-25 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                                >
                                    <Plus size={11} />
                                </button>
                            </div>
                        </div>

                        <div className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] space-y-1">
                            <span className="block text-[9px] uppercase text-zinc-400">Colonnes</span>
                            <div className="flex items-center justify-between">
                                <button
                                    type="button"
                                    disabled={cols <= 1}
                                    onClick={() => applyGridDimensions(rows, cols - 1)}
                                    className="p-1 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 disabled:opacity-25 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                                >
                                    <Minus size={11} />
                                </button>
                                <span className="font-bold text-zinc-900 dark:text-white">{cols}</span>
                                <button
                                    type="button"
                                    disabled={cols >= 6}
                                    onClick={() => applyGridDimensions(rows, cols + 1)}
                                    className="p-1 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 disabled:opacity-25 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                                >
                                    <Plus size={11} />
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-1">
                        <span className="block text-[9px] uppercase text-zinc-400">Tailles rapides</span>
                        <div className="grid grid-cols-4 gap-1">
                            {QUICK_DIMS.map(([r, c]) => {
                                const active = r === rows && c === cols;
                                return (
                                    <button
                                        key={`${r}x${c}`}
                                        type="button"
                                        onClick={() => applyGridDimensions(r, c)}
                                        className={`py-1 rounded border text-[10px] font-bold transition-colors ${
                                            active
                                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white'
                                                : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                        }`}
                                    >
                                        {r}×{c}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => onUpdateElement(el.id, { showAxes: !showAxes })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-[11px] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                    >
                        <span>Axes X / Y</span>
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold flex items-center gap-0.5 ${
                            showAxes ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500'
                        }`}>
                            {showAxes && <Check size={9} />}
                            {showAxes ? 'Affichés' : 'Masqués'}
                        </span>
                    </button>

                    <div className="space-y-1">
                        <span className="block text-[9px] uppercase text-zinc-400">Modèles</span>
                        <div className="space-y-1">
                            {MATRIX_PRESETS.map((preset) => (
                                <button
                                    key={preset.id}
                                    type="button"
                                    onClick={() => applyPreset(preset)}
                                    className="w-full px-2 py-1.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800 text-left flex items-center justify-between gap-2 text-[10px] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                >
                                    <span className="truncate font-semibold">{preset.title}</span>
                                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 shrink-0">
                                        {preset.rows}×{preset.cols}
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {items.length > 0 && (
                <div className="h-1.5 w-full flex overflow-hidden bg-zinc-100 dark:bg-zinc-900 shrink-0" title="Répartition par case">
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
                {showAxes && (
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
                )}

                <div
                    onWheel={(e) => e.stopPropagation()}
                    className="flex-1 min-w-0 min-h-0 overflow-auto custom-scrollbar bg-zinc-200 dark:bg-zinc-800"
                >
                    <div
                        className="w-full h-full grid bg-zinc-200 dark:bg-zinc-800 gap-px"
                        style={{
                            gridTemplateColumns: `repeat(${cols}, minmax(${isFocusMode ? 190 : 140}px, 1fr))`,
                            gridTemplateRows: `repeat(${rows}, minmax(${isFocusMode ? 150 : 115}px, 1fr))`,
                        }}
                    >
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
                                        <button
                                            type="button"
                                            disabled={isLocked}
                                            onClick={() => cycleCellColor(q.id)}
                                            className={`w-2.5 h-2.5 rounded-full shrink-0 transition-transform ${!isLocked ? 'hover:scale-125 cursor-pointer' : ''}`}
                                            style={{ backgroundColor: qc.swatch }}
                                            title={!isLocked ? 'Changer la couleur de cette case' : undefined}
                                        />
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
                                                                    title="Déplacer vers une autre case"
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
            </div>

            {showAxes && (
                <div className="px-3 py-1 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-center shrink-0" onPointerDown={keepSelectNoDrag}>
                    <input
                        type="text"
                        value={el.xAxisLabel || ''}
                        disabled={isLocked}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => onUpdateElement(el.id, { xAxisLabel: e.target.value })}
                        className="bg-transparent text-center text-[9px] font-mono font-bold uppercase tracking-wider text-zinc-500 outline-none w-52"
                        placeholder="Axe horizontal →"
                    />
                </div>
            )}
        </div>
    );
}
