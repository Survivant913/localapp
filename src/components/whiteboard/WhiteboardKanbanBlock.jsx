import { useState } from 'react';
import {
    Columns3, Plus, Trash2, GripVertical, ArrowLeft, ArrowRight,
    Calendar, User, ListChecks, ChevronDown, CheckSquare, Search
} from 'lucide-react';
import { createElementId, formatDueCountdown, getWhiteboardColor } from '../../utils/whiteboardEngine';

const CARD_TAGS = [
    { id: 'Normal', cls: 'bg-zinc-100 text-zinc-700 border-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700' },
    { id: 'Prioritaire', cls: 'bg-rose-500/15 text-rose-700 border-rose-400/50 dark:text-rose-300' },
    { id: 'En pause', cls: 'bg-amber-500/15 text-amber-700 border-amber-400/50 dark:text-amber-300' },
    { id: 'Validé', cls: 'bg-emerald-500/15 text-emerald-700 border-emerald-400/50 dark:text-emerald-300' },
];

const WIP_SEQUENCE = [null, 2, 3, 4, 5, 8];

const DUE_BADGE_CLS = {
    overdue: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30',
    soon: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    normal: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700',
    done: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
};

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
    isFocusMode = false,
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
}) {
    const [draftTitles, setDraftTitles] = useState({});
    const [dragOverColId, setDragOverColId] = useState(null);
    const [expandedCards, setExpandedCards] = useState({});
    const [subtaskDrafts, setSubtaskDrafts] = useState({});
    const [tagFilter, setTagFilter] = useState('ALL');
    const [queryFilter, setQueryFilter] = useState('');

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

    const handleCycleWipLimit = (col) => {
        if (isLocked) return;
        const curWip = Number(col.wipLimit) > 0 ? Number(col.wipLimit) : null;
        const idx = WIP_SEQUENCE.indexOf(curWip);
        const nextWip = WIP_SEQUENCE[(idx + 1) % WIP_SEQUENCE.length];
        onUpdateElement(el.id, {
            columns: columns.map((c) => {
                if (c.id !== col.id) return c;
                if (!nextWip) {
                    const { wipLimit: _removed, ...rest } = c;
                    return rest;
                }
                return { ...c, wipLimit: nextWip };
            }),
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
        const newCard = {
            id: createElementId('kcard'),
            columnId: colId,
            title: txt,
            tag: tagFilter !== 'ALL' ? tagFilter : 'Normal',
            note: '',
            owner: '',
            dueDate: '',
            subtasks: [],
        };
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

    const handleAddSubtask = (e, card) => {
        e?.preventDefault();
        if (isLocked) return;
        const txt = String(subtaskDrafts[card.id] || '').trim();
        if (!txt) return;
        const prevSubs = Array.isArray(card.subtasks) ? card.subtasks : [];
        handleUpdateCard(card.id, {
            subtasks: [...prevSubs, { id: createElementId('kst'), text: txt, done: false }],
        });
        setSubtaskDrafts((prev) => ({ ...prev, [card.id]: '' }));
    };

    const handleToggleSubtask = (card, stId) => {
        if (isLocked) return;
        const next = (card.subtasks || []).map((st) => (st.id === stId ? { ...st, done: !st.done } : st));
        handleUpdateCard(card.id, { subtasks: next });
    };

    const handleDeleteSubtask = (card, stId) => {
        if (isLocked) return;
        const next = (card.subtasks || []).filter((st) => st.id !== stId);
        handleUpdateCard(card.id, { subtasks: next });
    };

    const qLower = queryFilter.trim().toLowerCase();
    const visibleCards = cards.filter((c) => {
        if (tagFilter !== 'ALL' && (c.tag || 'Normal') !== tagFilter) return false;
        if (qLower) {
            const blob = `${c.title || ''} ${c.note || ''} ${c.owner || ''}`.toLowerCase();
            if (!blob.includes(qLower)) return false;
        }
        return true;
    });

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
                    {(isFocusMode || cards.length >= 3) && (
                        <>
                            <div className="hidden md:flex items-center gap-1 bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 rounded-md px-1.5 py-0.5">
                                <Search size={10} className="text-zinc-400 shrink-0" />
                                <input
                                    type="text"
                                    value={queryFilter}
                                    onKeyDown={handleFieldKeyDown}
                                    onChange={(e) => setQueryFilter(e.target.value)}
                                    className="w-16 bg-transparent outline-none text-[10px] text-zinc-800 dark:text-zinc-200"
                                    aria-label="Filtrer les cartes"
                                />
                            </div>
                            <select
                                value={tagFilter}
                                onChange={(e) => setTagFilter(e.target.value)}
                                className="hidden sm:block px-1.5 py-0.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141417] text-[10px] font-mono text-zinc-700 dark:text-zinc-300 outline-none"
                                title="Filtrer par tag"
                            >
                                <option value="ALL">Tous tags</option>
                                {CARD_TAGS.map((t) => (
                                    <option key={t.id} value={t.id}>{t.id}</option>
                                ))}
                            </select>
                        </>
                    )}
                    <span className="px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-[10px] font-mono text-zinc-600 dark:text-zinc-300">
                        {visibleCards.length}{visibleCards.length !== cards.length ? `/${cards.length}` : ''}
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
                    const allColCards = cards.filter((c) => c.columnId === col.id);
                    const colCards = visibleCards.filter((c) => c.columnId === col.id);
                    const wipLimit = Number(col.wipLimit) > 0 ? Number(col.wipLimit) : null;
                    const wipExceeded = Boolean(wipLimit && allColCards.length > wipLimit);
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
                            className={`flex-1 min-w-[200px] rounded-xl border flex flex-col overflow-hidden transition-colors ${
                                isDropHot
                                    ? 'border-blue-500 bg-blue-500/5'
                                    : wipExceeded
                                        ? 'border-rose-500/60 bg-rose-500/5'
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
                                    <button
                                        type="button"
                                        disabled={isLocked}
                                        onClick={() => handleCycleWipLimit(col)}
                                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition-colors ${
                                            wipExceeded
                                                ? 'bg-rose-500/20 text-rose-600 dark:text-rose-400'
                                                : wipLimit
                                                    ? 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200'
                                                    : 'text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-800'
                                        }`}
                                        title="Limite WIP par colonne (cliquer pour régler max cartes)"
                                    >
                                        {allColCards.length}{wipLimit ? `/${wipLimit}` : ''}
                                    </button>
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
                                    const subs = Array.isArray(card.subtasks) ? card.subtasks : [];
                                    const subsDone = subs.filter((s) => s.done).length;
                                    const isOpen = expandedCards[card.id] ?? (isFocusMode && (Boolean(card.note) || subs.length > 0));
                                    const dueInfo = formatDueCountdown(card.dueDate, new Date(), card.tag === 'Validé');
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
                                            <div className="flex items-start justify-between gap-1">
                                                <input
                                                    type="text"
                                                    value={card.title || ''}
                                                    disabled={isLocked}
                                                    onKeyDown={handleFieldKeyDown}
                                                    onChange={(e) => handleUpdateCard(card.id, { title: e.target.value })}
                                                    placeholder="Carte..."
                                                    className="flex-1 min-w-0 bg-transparent outline-none text-xs font-medium text-zinc-900 dark:text-zinc-100"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setExpandedCards((prev) => ({ ...prev, [card.id]: !prev[card.id] }))}
                                                    className={`p-0.5 rounded text-[9px] font-mono shrink-0 flex items-center gap-0.5 ${
                                                        isOpen || subs.length > 0 || card.note
                                                            ? 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                                            : 'text-zinc-400 opacity-70 hover:opacity-100'
                                                    }`}
                                                    title="Détails, note et sous-tâches"
                                                >
                                                    {subs.length > 0 && (
                                                        <span className="font-bold mr-0.5">{subsDone}/{subs.length}</span>
                                                    )}
                                                    <ChevronDown size={11} className={`transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                                                </button>
                                            </div>

                                            <div className="flex items-center justify-between gap-1 flex-wrap">
                                                <div className="flex items-center gap-1 flex-wrap">
                                                    <button
                                                        type="button"
                                                        disabled={isLocked}
                                                        onClick={() => handleCycleTag(card)}
                                                        className={`px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold ${tagStyle} ${!isLocked ? 'hover:opacity-80' : ''}`}
                                                    >
                                                        {card.tag || 'Normal'}
                                                    </button>
                                                    {dueInfo && (
                                                        <span className={`px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold ${DUE_BADGE_CLS[dueInfo.severity]}`}>
                                                            {dueInfo.text}
                                                        </span>
                                                    )}
                                                    {card.owner && (
                                                        <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[9px] font-mono text-zinc-600 dark:text-zinc-300 flex items-center gap-0.5">
                                                            <User size={8} /> {card.owner}
                                                        </span>
                                                    )}
                                                </div>
                                                {!isLocked && (
                                                    <div className="flex items-center gap-0.5 opacity-80 group-hover/kcard:opacity-100 transition-opacity shrink-0">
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

                                            {isOpen && (
                                                <div className="pt-1.5 mt-1 border-t border-zinc-100 dark:border-zinc-800 space-y-1.5">
                                                    {!isLocked && (
                                                        <div className="grid grid-cols-2 gap-1 text-[9px] font-mono">
                                                            <div className="flex items-center gap-1 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded px-1.5 py-0.5">
                                                                <User size={9} className="text-zinc-400 shrink-0" />
                                                                <input
                                                                    type="text"
                                                                    value={card.owner || ''}
                                                                    onKeyDown={handleFieldKeyDown}
                                                                    onChange={(e) => handleUpdateCard(card.id, { owner: e.target.value.slice(0, 16) })}
                                                                    placeholder="Resp."
                                                                    className="w-full bg-transparent outline-none text-zinc-800 dark:text-zinc-200"
                                                                />
                                                            </div>
                                                            <div className="flex items-center gap-1 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded px-1 py-0.5">
                                                                <Calendar size={9} className="text-zinc-400 shrink-0" />
                                                                <input
                                                                    type="date"
                                                                    value={card.dueDate || ''}
                                                                    onChange={(e) => handleUpdateCard(card.id, { dueDate: e.target.value })}
                                                                    className="w-full bg-transparent outline-none text-zinc-800 dark:text-zinc-200"
                                                                />
                                                            </div>
                                                        </div>
                                                    )}

                                                    <textarea
                                                        rows={2}
                                                        value={card.note || ''}
                                                        disabled={isLocked}
                                                        onKeyDown={handleFieldKeyDown}
                                                        onChange={(e) => handleUpdateCard(card.id, { note: e.target.value })}
                                                        placeholder="Notes / détails..."
                                                        className="w-full bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded px-1.5 py-1 resize-none outline-none text-[10px] text-zinc-700 dark:text-zinc-300"
                                                    />

                                                    {subs.length > 0 && (
                                                        <div className="space-y-1">
                                                            {subs.map((st) => (
                                                                <div key={st.id} className="flex items-center gap-1.5 text-[10px]">
                                                                    <button
                                                                        type="button"
                                                                        disabled={isLocked}
                                                                        onClick={() => handleToggleSubtask(card, st.id)}
                                                                        className={`w-3 h-3 rounded border flex items-center justify-center shrink-0 ${
                                                                            st.done
                                                                                ? 'bg-emerald-500 border-emerald-500 text-white'
                                                                                : 'border-zinc-300 dark:border-zinc-600'
                                                                        }`}
                                                                    >
                                                                        {st.done && <CheckSquare size={8} />}
                                                                    </button>
                                                                    <span className={`flex-1 min-w-0 truncate ${st.done ? 'line-through text-zinc-400' : 'text-zinc-700 dark:text-zinc-200'}`}>
                                                                        {st.text}
                                                                    </span>
                                                                    {!isLocked && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleDeleteSubtask(card, st.id)}
                                                                            className="text-zinc-400 hover:text-rose-500 shrink-0"
                                                                        >
                                                                            <Trash2 size={9} />
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}

                                                    {!isLocked && (
                                                        <form onSubmit={(e) => handleAddSubtask(e, card)} className="flex items-center gap-1">
                                                            <ListChecks size={10} className="text-zinc-400 shrink-0" />
                                                            <input
                                                                type="text"
                                                                value={subtaskDrafts[card.id] || ''}
                                                                onKeyDown={handleFieldKeyDown}
                                                                onChange={(e) => setSubtaskDrafts((prev) => ({ ...prev, [card.id]: e.target.value }))}
                                                                placeholder="+ Sous-tâche..."
                                                                className="flex-1 min-w-0 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded px-1.5 py-0.5 text-[10px] text-zinc-800 dark:text-zinc-200 outline-none"
                                                            />
                                                            <button
                                                                type="submit"
                                                                disabled={!String(subtaskDrafts[card.id] || '').trim()}
                                                                className="p-0.5 rounded bg-zinc-900 dark:bg-white text-white dark:text-black disabled:opacity-30 shrink-0"
                                                            >
                                                                <Plus size={10} />
                                                            </button>
                                                        </form>
                                                    )}
                                                </div>
                                            )}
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
