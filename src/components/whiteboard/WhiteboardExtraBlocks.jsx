import { useState } from 'react';
import { CheckSquare, Layers, Plus, Trash2, GripVertical } from 'lucide-react';
import { createElementId, getWhiteboardColor } from '../../utils/whiteboardEngine';

const CARD_STATUSES = [
    { id: 'Idée', cls: 'bg-zinc-100 text-zinc-700 border-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700' },
    { id: 'À faire', cls: 'bg-amber-500/15 text-amber-700 border-amber-400/50 dark:text-amber-300' },
    { id: 'En cours', cls: 'bg-blue-500/15 text-blue-700 border-blue-400/50 dark:text-blue-300' },
    { id: 'Validé', cls: 'bg-emerald-500/15 text-emerald-700 border-emerald-400/50 dark:text-emerald-300' },
    { id: 'Prioritaire', cls: 'bg-rose-500/15 text-rose-700 border-rose-400/50 dark:text-rose-300' },
];

const handleFieldKeyDown = (e) => {
    if (e.key === 'Escape') {
        e.preventDefault();
        e.currentTarget.blur();
    }
    e.stopPropagation();
};

export function WhiteboardChecklistBlock({
    el,
    canEdit,
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
}) {
    const [newItemText, setNewItemText] = useState('');

    const color = getWhiteboardColor(el.color);
    const items = Array.isArray(el.items) ? el.items : [];
    const isLocked = Boolean(el.locked) || !canEdit;
    const doneCount = items.filter((i) => i?.done).length;
    const pct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0;

    const keepSelectNoDrag = (e) => {
        onSelectElement?.(el.id);
        e.stopPropagation();
    };

    const toggleItem = (id) => {
        if (isLocked) return;
        onUpdateElement(el.id, {
            items: items.map((i) => (i.id === id ? { ...i, done: !i.done } : i)),
        });
    };

    const updateItemText = (id, text) => {
        if (isLocked) return;
        onUpdateElement(el.id, {
            items: items.map((i) => (i.id === id ? { ...i, text } : i)),
        });
    };

    const deleteItem = (id) => {
        if (isLocked) return;
        onUpdateElement(el.id, { items: items.filter((i) => i.id !== id) });
    };

    const addItem = (e) => {
        e?.preventDefault();
        if (isLocked) return;
        const txt = newItemText.trim();
        if (!txt) return;
        const nextItems = [...items, { id: createElementId('chk'), text: txt, done: false }];
        const nextH = Math.max(Number(el.height || 230), 120 + nextItems.length * 32);
        onUpdateElement(el.id, { items: nextItems, height: Math.min(560, nextH) });
        setNewItemText('');
    };

    return (
        <div className={`w-full h-full rounded-xl border-2 ${color.cardBorder} bg-white dark:bg-[#141417] shadow-md flex flex-col overflow-hidden select-none`}>
            <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <GripVertical size={13} className="text-zinc-400 shrink-0" />
                    <CheckSquare size={13} style={{ color: color.swatch }} className="shrink-0" />
                    <input
                        type="text"
                        value={el.title || ''}
                        disabled={isLocked}
                        onPointerDown={keepSelectNoDrag}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                        placeholder="Checklist..."
                        className="bg-transparent text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white outline-none min-w-0 flex-1 truncate"
                    />
                </div>
                <div className="flex items-center gap-1.5 shrink-0" onPointerDown={keepSelectNoDrag}>
                    <span className="text-[10px] font-mono font-bold text-zinc-500">
                        {doneCount}/{items.length}
                    </span>
                    {!isLocked && onDeleteElement && (
                        <button
                            type="button"
                            onClick={() => onDeleteElement(el.id)}
                            className="p-1.5 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            title="Supprimer cette checklist"
                        >
                            <Trash2 size={13} />
                        </button>
                    )}
                </div>
            </div>

            <div className="h-1 w-full bg-zinc-100 dark:bg-zinc-900 shrink-0">
                <div className="h-full transition-all duration-200" style={{ width: `${pct}%`, backgroundColor: color.swatch }} />
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-2.5 space-y-1.5" onPointerDown={keepSelectNoDrag}>
                {items.map((item) => (
                    <div key={item.id} className="group/chk flex items-center gap-2">
                        <input
                            type="checkbox"
                            checked={Boolean(item.done)}
                            disabled={isLocked}
                            onChange={() => toggleItem(item.id)}
                            className="w-3.5 h-3.5 rounded accent-zinc-900 dark:accent-white shrink-0 cursor-pointer"
                        />
                        <input
                            type="text"
                            value={item.text || ''}
                            disabled={isLocked}
                            onKeyDown={handleFieldKeyDown}
                            onChange={(e) => updateItemText(item.id, e.target.value)}
                            className={`flex-1 min-w-0 bg-transparent outline-none text-xs ${
                                item.done ? 'line-through text-zinc-400 dark:text-zinc-500' : 'text-zinc-900 dark:text-zinc-100'
                            }`}
                        />
                        {!isLocked && (
                            <button
                                type="button"
                                onClick={() => deleteItem(item.id)}
                                className="p-0.5 rounded opacity-0 group-hover/chk:opacity-100 text-zinc-400 hover:text-rose-500 transition-opacity shrink-0"
                            >
                                <Trash2 size={11} />
                            </button>
                        )}
                    </div>
                ))}
            </div>

            {!isLocked && (
                <form onSubmit={addItem} onPointerDown={keepSelectNoDrag} className="p-2 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center gap-1.5 bg-zinc-50/70 dark:bg-[#09090b]/60 shrink-0">
                    <input
                        type="text"
                        value={newItemText}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => setNewItemText(e.target.value)}
                        placeholder="+ Ajouter un élément..."
                        className="flex-1 min-w-0 bg-transparent outline-none text-xs text-zinc-800 dark:text-zinc-200 placeholder-zinc-400 px-1"
                    />
                    <button
                        type="submit"
                        disabled={!newItemText.trim()}
                        className="p-1 rounded-md bg-zinc-900 dark:bg-white text-white dark:text-black disabled:opacity-30"
                    >
                        <Plus size={12} />
                    </button>
                </form>
            )}
        </div>
    );
}

export function WhiteboardCardBlock({
    el,
    canEdit,
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
}) {
    const color = getWhiteboardColor(el.color);
    const isLocked = Boolean(el.locked) || !canEdit;
    const statusLabel = el.status || 'Idée';
    const statusStyle = (CARD_STATUSES.find((s) => s.id === statusLabel) || CARD_STATUSES[0]).cls;
    const progress = Math.max(0, Math.min(100, Number(el.progress ?? 0) || 0));
    const descriptionValue = el.description !== undefined ? el.description : (el.code || '');

    const keepSelectNoDrag = (e) => {
        onSelectElement?.(el.id);
        e.stopPropagation();
    };

    const handleCycleStatus = () => {
        if (isLocked) return;
        const idx = CARD_STATUSES.findIndex((s) => s.id === statusLabel);
        const next = CARD_STATUSES[(idx + 1 + CARD_STATUSES.length) % CARD_STATUSES.length].id;
        onUpdateElement(el.id, { status: next });
    };

    const progressSteps = [0, 25, 50, 75, 100];

    return (
        <div className={`w-full h-full rounded-xl border-2 ${color.cardBorder} bg-white dark:bg-[#141417] shadow-md flex flex-col overflow-hidden select-none`}>
            <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <GripVertical size={13} className="text-zinc-400 shrink-0" />
                    <Layers size={13} style={{ color: color.swatch }} className="shrink-0" />
                    <input
                        type="text"
                        value={el.title || ''}
                        disabled={isLocked}
                        onPointerDown={keepSelectNoDrag}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                        placeholder="Titre de la fiche..."
                        className="bg-transparent text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white outline-none min-w-0 flex-1 truncate"
                    />
                </div>

                <div className="flex items-center gap-1.5 shrink-0" onPointerDown={keepSelectNoDrag}>
                    <button
                        type="button"
                        disabled={isLocked}
                        onClick={handleCycleStatus}
                        className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold transition-opacity ${statusStyle} ${!isLocked ? 'hover:opacity-80 cursor-pointer' : ''}`}
                        title={isLocked ? statusLabel : 'Cliquer pour changer le statut'}
                    >
                        {statusLabel}
                    </button>
                    {!isLocked && onDeleteElement && (
                        <button
                            type="button"
                            onClick={() => onDeleteElement(el.id)}
                            className="p-1.5 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            title="Supprimer cette fiche"
                        >
                            <Trash2 size={13} />
                        </button>
                    )}
                </div>
            </div>

            <textarea
                value={descriptionValue}
                disabled={isLocked}
                onPointerDown={keepSelectNoDrag}
                onKeyDown={handleFieldKeyDown}
                onChange={(e) => onUpdateElement(el.id, { description: e.target.value })}
                placeholder="Détails, contexte, décisions ou critères de validation..."
                className="flex-1 w-full bg-transparent px-3 py-2.5 resize-none outline-none text-xs text-zinc-800 dark:text-zinc-200 placeholder-zinc-400 leading-relaxed custom-scrollbar"
            />

            <div className="px-3 py-2 border-t border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090b]/60 flex items-center justify-between gap-2 shrink-0" onPointerDown={keepSelectNoDrag}>
                <div className="flex-1 h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                    <div
                        className="h-full transition-all duration-200 rounded-full"
                        style={{ width: `${progress}%`, backgroundColor: color.swatch }}
                    />
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                    {progressSteps.map((step) => (
                        <button
                            key={step}
                            type="button"
                            disabled={isLocked}
                            onClick={() => onUpdateElement(el.id, { progress: step })}
                            className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold transition-colors ${
                                progress === step
                                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-black'
                                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                            }`}
                            title={`Progression ${step}%`}
                        >
                            {step}%
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}
