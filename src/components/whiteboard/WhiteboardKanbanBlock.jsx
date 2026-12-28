import { useState } from 'react';
import { Columns3, Plus, Trash2, GripVertical, ArrowLeft, ArrowRight } from 'lucide-react';
import { createElementId, getWhiteboardColor } from '../../utils/whiteboardEngine';

const CARD_TAGS = [
    { id: 'Normal', cls: 'bg-zinc-100 text-zinc-700 border-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700' },
    { id: 'Prioritaire', cls: 'bg-rose-500/15 text-rose-700 border-rose-400/50 dark:text-rose-300' },
    { id: 'En pause', cls: 'bg-amber-500/15 text-amber-700 border-amber-400/50 dark:text-amber-300' },
    { id: 'Validé', cls: 'bg-emerald-500/15 text-emerald-700 border-emerald-400/50 dark:text-emerald-300' },
];

const handleFieldKeyDown = (e) => {
    if (e.key === 'Escape') {
        e.preventDefault();
        e.currentTarget.blur();
    }
    e.stopPropagation();
};

export default function WhiteboardKanbanBlock({
    el,
    canEdit,
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
}) {
    const [draftTitles, setDraftTitles] = useState({});
    const [dragOverColId, setDragOverColId] = useState(null);

    const color = getWhiteboardColor(el.color);
    const columns = Array.isArray(el.columns) && el.columns.length > 0
        ? el.columns
        : [{ id: 'kcol_1', title: 'Idées' }];
    const cards = Array.isArray(el.cards) ? el.cards : [];
    const isLocked = Boolean(el.locked) || !canEdit;

    const keepSelectNoDrag = (e) => {
        onSelectElement?.(el.id);
        e.stopPropagation();
    };

    const handleAddColumn = () => {
        if (isLocked) return;
        const newCol = { id: createElementId('kcol'), title: `Colonne ${columns.length + 1}` };
        const nextCols = [...columns, newCol];
        const targetW = Math.max(Number(el.width || 680), nextCols.length * 215);
        onUpdateElement(el.id, { columns: nextCols, width: Math.min(1280, targetW) });
    };

    const handleRenameColumn = (colId, title) => {
        if (isLocked) return;
        onUpdateElement(el.id, {
            columns: columns.map((c) => (c.id === colId ? { ...c, title } : c)),
        });
    };

    const handleDeleteColumn = (colId) => {
        if (isLocked || columns.length <= 1) return;
        const remainingCols = columns.filter((c) => c.id !== colId);
        const fallbackId = remainingCols[0].id;
        onUpdateElement(el.id, {
            columns: remainingCols,
            cards: cards.map((card) => (card.columnId === colId ? { ...card, columnId: fallbackId } : card)),
        });
    };

    const handleAddCard = (e, colId) => {
        e?.preventDefault();
        if (isLocked) return;
        const txt = String(draftTitles[colId] || '').trim();
        if (!txt) return;
        const newCard = { id: createElementId('kcard'), columnId: colId, title: txt, tag: 'Normal', note: '' };
        onUpdateElement(el.id, { cards: [...cards, newCard] });
        setDraftTitles((prev) => ({ ...prev, [colId]: '' }));
    };

    const handleUpdateCard = (cardId, patch) => {
        if (isLocked) return;
        onUpdateElement(el.id, {
            cards: cards.map((c) => (c.id === cardId ? { ...c, ...patch } : c)),
        });
    };

    const handleDeleteCard = (cardId) => {
        if (isLocked) return;
        onUpdateElement(el.id, {
            cards: cards.filter((c) => c.id !== cardId),
        });
    };

    const handleCycleTag = (card) => {
        if (isLocked) return;
        const idx = CARD_TAGS.findIndex((t) => t.id === (card.tag || 'Normal'));
        const nextTag = CARD_TAGS[(idx + 1 + CARD_TAGS.length) % CARD_TAGS.length].id;
        handleUpdateCard(card.id, { tag: nextTag });
    };

    const handleMoveCardStep = (card, delta) => {
        if (isLocked) return;
        const curIdx = columns.findIndex((c) => c.id === card.columnId);
        const targetIdx = curIdx + delta;
        if (curIdx < 0 || targetIdx < 0 || targetIdx >= columns.length) return;
        handleUpdateCard(card.id, { columnId: columns[targetIdx].id });
    };

    const handleDropCard = (e, targetColId) => {
        e.preventDefault();
        e.stopPropagation();
        setDragOverColId(null);
        if (isLocked) return;
        try {
            const raw = e.dataTransfer?.getData('application/x-alife-wb-kanban');
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (String(parsed.blockId) !== String(el.id) || !parsed.cardId) return;
            handleUpdateCard(parsed.cardId, { columnId: targetColId });
        } catch {
            // Ignore malformed drop payloads
        }
    };

    return (
        <div className={`w-full h-full rounded-xl border-2 ${color.cardBorder} bg-white dark:bg-[#141417] shadow-md flex flex-col overflow-hidden select-none`}>
            {/* EN-TÊTE */}
            <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <GripVertical size={13} className="text-zinc-400 shrink-0" />
                    <Columns3 size={13} style={{ color: color.swatch }} className="shrink-0" />
                    <input
                        type="text"
                        value={el.title || ''}
                        disabled={isLocked}
                        onPointerDown={keepSelectNoDrag}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                        placeholder="Tableau Kanban..."
                        className="bg-transparent text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white outline-none min-w-0 flex-1 truncate"
                    />
                </div>

                <div className="flex items-center gap-1.5 shrink-0" onPointerDown={keepSelectNoDrag}>
                    <span className="px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-[10px] font-mono text-zinc-600 dark:text-zinc-300">
                        {cards.length} carte{cards.length > 1 ? 's' : ''}
                    </span>
                    {!isLocked && (
                        <>
                            <button
                                type="button"
                                onClick={handleAddColumn}
                                className="px-2 py-1 rounded-md bg-zinc-900 dark:bg-white text-white dark:text-black text-[10px] font-mono font-bold hover:opacity-90 flex items-center gap-1"
                                title="Ajouter une colonne"
                            >
                                <Plus size={10} /> Colonne
                            </button>
                            {onDeleteElement && (
                                <button
                                    type="button"
                                    onClick={() => onDeleteElement(el.id)}
                                    className="p-1.5 rounded-md text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                                    title="Supprimer ce Kanban"
                                >
                                    <Trash2 size={13} />
                                </button>
                            )}
                        </>
                    )}
                </div>
            </div>

            {/* COLONNES KANBAN */}
            <div className="flex-1 min-h-0 flex gap-2.5 p-2.5 overflow-x-auto custom-scrollbar" onPointerDown={keepSelectNoDrag}>
                {columns.map((col, colIdx) => {
                    const colCards = cards.filter((c) => c.columnId === col.id);
                    const isDropHot = dragOverColId === col.id;
                    return (
                        <div
                            key={col.id}
                            onDragOver={(e) => {
                                if (isLocked) return;
                                e.preventDefault();
                                setDragOverColId(col.id);
                            }}
                            onDragLeave={() => setDragOverColId((cur) => (cur === col.id ? null : cur))}
                            onDrop={(e) => handleDropCard(e, col.id)}
                            className={`flex-1 min-w-[185px] rounded-xl border flex flex-col overflow-hidden transition-colors ${
                                isDropHot
                                    ? 'border-blue-500 bg-blue-500/5'
                                    : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-[#09090b]/70'
                            }`}
                        >
                            <div className="px-2.5 py-2 border-b border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between gap-1 shrink-0">
                                <input
                                    type="text"
                                    value={col.title || ''}
                                    disabled={isLocked}
                                    onKeyDown={handleFieldKeyDown}
                                    onChange={(e) => handleRenameColumn(col.id, e.target.value)}
                                    className="bg-transparent outline-none text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-800 dark:text-zinc-200 min-w-0 flex-1 truncate"
                                />
                                <div className="flex items-center gap-1 shrink-0">
                                    <span className="text-[10px] font-mono font-bold text-zinc-400">{colCards.length}</span>
                                    {!isLocked && columns.length > 1 && (
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteColumn(col.id)}
                                            className="p-0.5 rounded text-zinc-400 hover:text-rose-500"
                                            title="Supprimer cette colonne"
                                        >
                                            <Trash2 size={11} />
                                        </button>
                                    )}
                                </div>
                            </div>

                            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-2 space-y-2">
                                {colCards.map((card) => {
                                    const tagStyle = (CARD_TAGS.find((t) => t.id === card.tag) || CARD_TAGS[0]).cls;
                                    return (
                                        <div
                                            key={card.id}
                                            draggable={!isLocked}
                                            onDragStart={(e) => {
                                                if (isLocked) return;
                                                e.stopPropagation();
                                                e.dataTransfer?.setData(
                                                    'application/x-alife-wb-kanban',
                                                    JSON.stringify({ blockId: el.id, cardId: card.id })
                                                );
                                            }}
                                            className="group/kcard rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141417] p-2 shadow-sm space-y-1.5"
                                        >
                                            <input
                                                type="text"
                                                value={card.title || ''}
                                                disabled={isLocked}
                                                onKeyDown={handleFieldKeyDown}
                                                onChange={(e) => handleUpdateCard(card.id, { title: e.target.value })}
                                                placeholder="Carte..."
                                                className="w-full bg-transparent outline-none text-xs font-medium text-zinc-900 dark:text-zinc-100"
                                            />
                                            <div className="flex items-center justify-between gap-1">
                                                <button
                                                    type="button"
                                                    disabled={isLocked}
                                                    onClick={() => handleCycleTag(card)}
                                                    className={`px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold ${tagStyle} ${!isLocked ? 'hover:opacity-80' : ''}`}
                                                >
                                                    {card.tag || 'Normal'}
                                                </button>
                                                {!isLocked && (
                                                    <div className="flex items-center gap-0.5 opacity-80 group-hover/kcard:opacity-100 transition-opacity">
                                                        {colIdx > 0 && (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleMoveCardStep(card, -1)}
                                                                className="p-0.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
                                                                title="Déplacer à gauche"
                                                            >
                                                                <ArrowLeft size={10} />
                                                            </button>
                                                        )}
                                                        {colIdx < columns.length - 1 && (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleMoveCardStep(card, 1)}
                                                                className="p-0.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
                                                                title="Déplacer à droite"
                                                            >
                                                                <ArrowRight size={10} />
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteCard(card.id)}
                                                            className="p-0.5 rounded text-zinc-400 hover:text-rose-500"
                                                            title="Supprimer cette carte"
                                                        >
                                                            <Trash2 size={10} />
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {!isLocked && (
                                <form onSubmit={(e) => handleAddCard(e, col.id)} className="p-1.5 border-t border-zinc-200/70 dark:border-zinc-800/70 flex items-center gap-1 shrink-0">
                                    <input
                                        type="text"
                                        value={draftTitles[col.id] || ''}
                                        onKeyDown={handleFieldKeyDown}
                                        onChange={(e) => setDraftTitles((prev) => ({ ...prev, [col.id]: e.target.value }))}
                                        placeholder="+ Carte..."
                                        className="flex-1 min-w-0 bg-transparent outline-none text-[11px] text-zinc-800 dark:text-zinc-200 placeholder-zinc-400 px-1"
                                    />
                                    <button
                                        type="submit"
                                        disabled={!String(draftTitles[col.id] || '').trim()}
                                        className="p-1 rounded bg-zinc-900 dark:bg-white text-white dark:text-black disabled:opacity-30"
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
    );
}
