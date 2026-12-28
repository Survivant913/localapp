import { useState } from 'react';
import {
    CalendarDays, Plus, Trash2, GripVertical, ArrowLeft, ArrowRight,
    Check, Star, Clock, Copy
} from 'lucide-react';
import {
    createElementId,
    formatMinutesCompact,
    getWhiteboardColor,
    parseDurationToMinutes,
    parseTimeSortMinutes,
    WHITEBOARD_COLORS,
} from '../../utils/whiteboardEngine';

const DAY_NAMES_EXTRA = ['Sam', 'Dim'];

const handleFieldKeyDown = (e) => {
    if (e.key === 'Escape') {
        e.preventDefault();
        e.currentTarget.blur();
    }
    e.stopPropagation();
};

export default function WhiteboardWeekPlannerBlock({
    el,
    canEdit,
    isFocusMode = false,
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
}) {
    const [draftTitles, setDraftTitles] = useState({});
    const [draftTimes, setDraftTimes] = useState({});
    const [draftDurations, setDraftDurations] = useState({});
    const [dragOverColId, setDragOverColId] = useState(null);

    const color = getWhiteboardColor(el.color);
    const columns = Array.isArray(el.columns) && el.columns.length > 0
        ? el.columns
        : [{ id: 'pcol_1', title: 'Lun' }];
    const items = Array.isArray(el.items) ? el.items : [];
    const isLocked = Boolean(el.locked) || !canEdit;

    const keepSelectNoDrag = (e) => {
        onSelectElement?.(el.id);
        e.stopPropagation();
    };

    const handleAddColumn = () => {
        if (isLocked || columns.length >= 7) return;
        const used = new Set(columns.map((c) => c.title));
        const suggested = DAY_NAMES_EXTRA.find((d) => !used.has(d)) || `Col ${columns.length + 1}`;
        const nextCols = [...columns, { id: createElementId('pcol'), title: suggested }];
        const targetW = Math.max(Number(el.width || 760), nextCols.length * 145);
        onUpdateElement(el.id, { columns: nextCols, width: Math.min(1320, targetW) });
    };

    const handleRenameColumn = (colId, title) => {
        if (isLocked) return;
        onUpdateElement(el.id, {
            columns: columns.map((c) => (c.id === colId ? { ...c, title } : c)),
        });
    };

    const handleDeleteColumn = (colId) => {
        if (isLocked || columns.length <= 1) return;
        const remaining = columns.filter((c) => c.id !== colId);
        const fallbackId = remaining[0].id;
        onUpdateElement(el.id, {
            columns: remaining,
            items: items.map((it) => (it.columnId === colId ? { ...it, columnId: fallbackId } : it)),
        });
    };

    const handleSortAllByTime = () => {
        if (isLocked || items.length < 2) return;
        const sorted = [...items].sort((a, b) => {
            if (a.columnId !== b.columnId) return 0;
            return parseTimeSortMinutes(a.time) - parseTimeSortMinutes(b.time);
        });
        onUpdateElement(el.id, { items: sorted });
    };

    const handleAddItem = (e, colId) => {
        e?.preventDefault();
        if (isLocked) return;
        const title = String(draftTitles[colId] || '').trim();
        if (!title) return;
        const time = String(draftTimes[colId] || '').trim();
        const duration = String(draftDurations[colId] || '').trim();
        const nextItem = {
            id: createElementId('pitem'),
            columnId: colId,
            time,
            duration,
            title,
            color: 'blue',
            done: false,
            priority: false,
        };
        onUpdateElement(el.id, { items: [...items, nextItem] });
        setDraftTitles((prev) => ({ ...prev, [colId]: '' }));
        setDraftTimes((prev) => ({ ...prev, [colId]: '' }));
        setDraftDurations((prev) => ({ ...prev, [colId]: '' }));
    };

    const updateItem = (itemId, patch) => {
        if (isLocked) return;
        onUpdateElement(el.id, {
            items: items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)),
        });
    };

    const duplicateItem = (item) => {
        if (isLocked) return;
        const curColIdx = columns.findIndex((c) => c.id === item.columnId);
        const nextCol = columns[curColIdx + 1] || columns[curColIdx];
        const clone = {
            ...item,
            id: createElementId('pitem'),
            columnId: nextCol?.id || item.columnId,
            done: false,
        };
        onUpdateElement(el.id, { items: [...items, clone] });
    };

    const deleteItem = (itemId) => {
        if (isLocked) return;
        onUpdateElement(el.id, { items: items.filter((it) => it.id !== itemId) });
    };

    const moveItemStep = (item, delta) => {
        if (isLocked) return;
        const idx = columns.findIndex((c) => c.id === item.columnId);
        const target = idx + delta;
        if (idx < 0 || target < 0 || target >= columns.length) return;
        updateItem(item.id, { columnId: columns[target].id });
    };

    const handleDropItem = (e, targetColId) => {
        e.preventDefault();
        e.stopPropagation();
        setDragOverColId(null);
        if (isLocked) return;
        try {
            const raw = e.dataTransfer?.getData('application/x-alife-wb-planner');
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (String(parsed.blockId) !== String(el.id) || !parsed.itemId) return;
            updateItem(parsed.itemId, { columnId: targetColId });
        } catch {
            // Ignore invalid drops
        }
    };

    const cycleItemColor = (item) => {
        if (isLocked) return;
        const idx = WHITEBOARD_COLORS.findIndex((c) => c.id === (item.color || 'blue'));
        const next = WHITEBOARD_COLORS[(idx + 1 + WHITEBOARD_COLORS.length) % WHITEBOARD_COLORS.length];
        updateItem(item.id, { color: next.id });
    };

    const totalWeekMinutes = items.reduce((acc, it) => acc + parseDurationToMinutes(it.duration), 0);
    const totalWeekLabel = formatMinutesCompact(totalWeekMinutes);

    return (
        <div className={`w-full h-full rounded-xl border-2 ${color.cardBorder} bg-white dark:bg-[#141417] shadow-md flex flex-col overflow-hidden select-none`}>
            <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <GripVertical size={13} className="text-zinc-400 shrink-0" />
                    <CalendarDays size={13} style={{ color: color.swatch }} className="shrink-0" />
                    <input
                        type="text"
                        value={el.title || ''}
                        disabled={isLocked}
                        onPointerDown={keepSelectNoDrag}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                        placeholder="Planning Semaine..."
                        className="bg-transparent text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white outline-none min-w-0 flex-1 truncate"
                    />
                </div>
                <div className="flex items-center gap-1.5 shrink-0" onPointerDown={keepSelectNoDrag}>
                    {totalWeekLabel && (
                        <span className="px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-[10px] font-mono font-bold text-zinc-700 dark:text-zinc-200 flex items-center gap-1">
                            <Clock size={10} /> {totalWeekLabel}
                        </span>
                    )}
                    {!isLocked && items.length >= 2 && (
                        <button
                            type="button"
                            onClick={handleSortAllByTime}
                            className="px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-[10px] font-mono font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
                            title="Trier les créneaux par heure dans chaque journée"
                        >
                            Trier h
                        </button>
                    )}
                    {!isLocked && columns.length < 7 && (
                        <button
                            type="button"
                            onClick={handleAddColumn}
                            className="px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-[10px] font-mono font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 flex items-center gap-1"
                            title="Ajouter une colonne / journée"
                        >
                            <Plus size={11} /> Colonne
                        </button>
                    )}
                    {!isLocked && onDeleteElement && (
                        <button
                            type="button"
                            onClick={() => onDeleteElement(el.id)}
                            className="p-1 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            title="Supprimer ce planning"
                        >
                            <Trash2 size={12} />
                        </button>
                    )}
                </div>
            </div>

            <div
                onPointerDown={keepSelectNoDrag}
                className="flex-1 min-h-0 flex gap-2 p-2.5 overflow-x-auto overflow-y-hidden custom-scrollbar bg-zinc-50/40 dark:bg-[#0c0c0f]"
            >
                {columns.map((col, colIdx) => {
                    const colItems = items.filter((it) => it.columnId === col.id);
                    const dayMins = colItems.reduce((acc, it) => acc + parseDurationToMinutes(it.duration), 0);
                    const dayLoadLabel = formatMinutesCompact(dayMins);
                    const isOver = dragOverColId === col.id;
                    return (
                        <div
                            key={col.id}
                            onDragOver={(e) => {
                                if (isLocked) return;
                                e.preventDefault();
                                e.stopPropagation();
                                setDragOverColId(col.id);
                            }}
                            onDragLeave={() => setDragOverColId((cur) => (cur === col.id ? null : cur))}
                            onDrop={(e) => handleDropItem(e, col.id)}
                            className={`flex-1 ${isFocusMode ? 'min-w-[175px]' : 'min-w-[140px]'} h-full rounded-xl border flex flex-col overflow-hidden transition-colors ${
                                isOver
                                    ? 'border-blue-500 bg-blue-500/5'
                                    : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141417]'
                            }`}
                        >
                            <div className="px-2 py-1.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-between gap-1 shrink-0">
                                <input
                                    type="text"
                                    value={col.title || ''}
                                    disabled={isLocked}
                                    onKeyDown={handleFieldKeyDown}
                                    onChange={(e) => handleRenameColumn(col.id, e.target.value)}
                                    className="bg-transparent text-[11px] font-mono font-bold uppercase text-zinc-900 dark:text-white outline-none min-w-0 flex-1 truncate"
                                />
                                {dayLoadLabel ? (
                                    <span className="text-[9px] font-mono font-bold text-blue-600 dark:text-blue-400 shrink-0">{dayLoadLabel}</span>
                                ) : (
                                    <span className="text-[10px] font-mono text-zinc-400 shrink-0">{colItems.length}</span>
                                )}
                                {!isLocked && columns.length > 1 && (
                                    <button
                                        type="button"
                                        onClick={() => handleDeleteColumn(col.id)}
                                        className="p-0.5 rounded text-zinc-400 hover:text-rose-500 shrink-0"
                                        title="Supprimer cette colonne"
                                    >
                                        <Trash2 size={10} />
                                    </button>
                                )}
                            </div>

                            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-1.5 space-y-1.5">
                                {colItems.map((it) => {
                                    const ic = getWhiteboardColor(it.color || 'blue');
                                    return (
                                        <div
                                            key={it.id}
                                            draggable={!isLocked}
                                            onDragStart={(e) => {
                                                if (isLocked) return;
                                                e.stopPropagation();
                                                e.dataTransfer?.setData(
                                                    'application/x-alife-wb-planner',
                                                    JSON.stringify({ blockId: el.id, itemId: it.id })
                                                );
                                            }}
                                            className={`group/pit rounded-lg border p-2 space-y-1 transition-all ${
                                                it.done
                                                    ? 'border-zinc-200 dark:border-zinc-800/70 bg-zinc-50 dark:bg-zinc-900/50 opacity-65'
                                                    : it.priority
                                                        ? 'border-amber-400/60 dark:border-amber-500/40 bg-amber-500/5 shadow-sm'
                                                        : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#09090b] shadow-sm'
                                            }`}
                                            style={!it.done ? { borderLeftWidth: 3, borderLeftColor: ic.swatch } : undefined}
                                        >
                                            <div className="flex items-center justify-between gap-1">
                                                <div className="flex items-center gap-1 min-w-0">
                                                    <button
                                                        type="button"
                                                        disabled={isLocked}
                                                        onClick={() => updateItem(it.id, { done: !it.done })}
                                                        className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 ${
                                                            it.done
                                                                ? 'bg-emerald-500 border-emerald-500 text-white'
                                                                : 'border-zinc-300 dark:border-zinc-600'
                                                        }`}
                                                        title={it.done ? 'Marquer à faire' : 'Marquer terminé'}
                                                    >
                                                        {it.done && <Check size={9} strokeWidth={3} />}
                                                    </button>
                                                    <input
                                                        type="text"
                                                        value={it.time || ''}
                                                        disabled={isLocked}
                                                        onKeyDown={handleFieldKeyDown}
                                                        onChange={(e) => updateItem(it.id, { time: e.target.value.slice(0, 10) })}
                                                        placeholder="09h"
                                                        className="w-11 bg-transparent outline-none text-[10px] font-mono font-bold text-zinc-500 dark:text-zinc-400"
                                                    />
                                                    <input
                                                        type="text"
                                                        value={it.duration || ''}
                                                        disabled={isLocked}
                                                        onKeyDown={handleFieldKeyDown}
                                                        onChange={(e) => updateItem(it.id, { duration: e.target.value.slice(0, 8) })}
                                                        placeholder="durée"
                                                        className="w-10 bg-transparent outline-none text-[9px] font-mono text-zinc-400 dark:text-zinc-500"
                                                        title="Durée (ex: 45m, 1h30)"
                                                    />
                                                </div>
                                                <button
                                                    type="button"
                                                    disabled={isLocked}
                                                    onClick={() => updateItem(it.id, { priority: !it.priority })}
                                                    className={`p-0.5 rounded shrink-0 transition-opacity ${
                                                        it.priority
                                                            ? 'text-amber-500 opacity-100'
                                                            : 'text-zinc-300 dark:text-zinc-700 opacity-0 group-hover/pit:opacity-100 hover:text-amber-400'
                                                    }`}
                                                    title="Marquer prioritaire"
                                                >
                                                    <Star size={10} fill={it.priority ? 'currentColor' : 'none'} />
                                                </button>
                                            </div>
                                            <div className="flex items-center justify-between gap-1">
                                                <input
                                                    type="text"
                                                    value={it.title || ''}
                                                    disabled={isLocked}
                                                    onKeyDown={handleFieldKeyDown}
                                                    onChange={(e) => updateItem(it.id, { title: e.target.value })}
                                                    placeholder="Créneau..."
                                                    className={`flex-1 min-w-0 bg-transparent outline-none text-[11px] font-medium ${
                                                        it.done ? 'line-through text-zinc-400' : 'text-zinc-900 dark:text-zinc-100'
                                                    }`}
                                                />
                                                {!isLocked && (
                                                    <div className="flex items-center gap-0.5 opacity-0 group-hover/pit:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                                                        <button
                                                            type="button"
                                                            onClick={() => cycleItemColor(it)}
                                                            className="w-2.5 h-2.5 rounded-full border border-black/20"
                                                            style={{ backgroundColor: ic.swatch }}
                                                            title="Couleur"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => duplicateItem(it)}
                                                            className="p-0.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                                            title="Dupliquer au jour suivant"
                                                        >
                                                            <Copy size={9} />
                                                        </button>
                                                        {colIdx > 0 && (
                                                            <button type="button" onClick={() => moveItemStep(it, -1)} className="p-0.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-white">
                                                                <ArrowLeft size={9} />
                                                            </button>
                                                        )}
                                                        {colIdx < columns.length - 1 && (
                                                            <button type="button" onClick={() => moveItemStep(it, 1)} className="p-0.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-white">
                                                                <ArrowRight size={9} />
                                                            </button>
                                                        )}
                                                        <button type="button" onClick={() => deleteItem(it.id)} className="p-0.5 text-zinc-400 hover:text-rose-500">
                                                            <Trash2 size={9} />
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {!isLocked && (
                                <form onSubmit={(e) => handleAddItem(e, col.id)} className="p-1.5 border-t border-zinc-200 dark:border-zinc-800 space-y-1 bg-zinc-50/70 dark:bg-[#09090b]/60 shrink-0">
                                    <div className="flex items-center gap-1">
                                        <input
                                            type="text"
                                            value={draftTimes[col.id] || ''}
                                            onKeyDown={handleFieldKeyDown}
                                            onChange={(e) => setDraftTimes((prev) => ({ ...prev, [col.id]: e.target.value.slice(0, 10) }))}
                                            placeholder="09h"
                                            className="w-10 px-1 py-0.5 rounded bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 outline-none text-[10px] font-mono text-zinc-700 dark:text-zinc-300"
                                        />
                                        <input
                                            type="text"
                                            value={draftDurations[col.id] || ''}
                                            onKeyDown={handleFieldKeyDown}
                                            onChange={(e) => setDraftDurations((prev) => ({ ...prev, [col.id]: e.target.value.slice(0, 8) }))}
                                            placeholder="1h"
                                            className="w-9 px-1 py-0.5 rounded bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 outline-none text-[10px] font-mono text-zinc-700 dark:text-zinc-300"
                                        />
                                        <input
                                            type="text"
                                            value={draftTitles[col.id] || ''}
                                            onKeyDown={handleFieldKeyDown}
                                            onChange={(e) => setDraftTitles((prev) => ({ ...prev, [col.id]: e.target.value }))}
                                            placeholder="+ Bloc..."
                                            className="flex-1 min-w-0 bg-transparent outline-none text-[11px] text-zinc-900 dark:text-zinc-100 placeholder-zinc-400"
                                        />
                                        <button
                                            type="submit"
                                            disabled={!String(draftTitles[col.id] || '').trim()}
                                            className="p-1 rounded bg-zinc-900 dark:bg-white text-white dark:text-black disabled:opacity-30 shrink-0"
                                        >
                                            <Plus size={10} />
                                        </button>
                                    </div>
                                </form>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
