import { useState, useEffect } from 'react';
import { CheckSquare, Code2, Copy, Check, Plus, Trash2, GripVertical } from 'lucide-react';
import { createElementId, getWhiteboardColor } from '../../utils/whiteboardEngine';

export function WhiteboardChecklistBlock({
    el,
    canEdit,
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
}) {
    const [newItemText, setNewItemText] = useState('');
    const [confirmDel, setConfirmDel] = useState(false);

    const color = getWhiteboardColor(el.color);
    const items = Array.isArray(el.items) ? el.items : [];
    const isLocked = Boolean(el.locked) || !canEdit;
    const doneCount = items.filter((i) => i?.done).length;
    const pct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0;

    useEffect(() => {
        if (!confirmDel) return;
        const t = setTimeout(() => setConfirmDel(false), 3000);
        return () => clearTimeout(t);
    }, [confirmDel]);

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
                        onKeyDown={(e) => e.stopPropagation()}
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
                        confirmDel ? (
                            <button
                                type="button"
                                onClick={() => onDeleteElement(el.id)}
                                className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-mono font-bold"
                            >
                                Suppr ?
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={() => setConfirmDel(true)}
                                className="p-1 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10"
                                title="Supprimer cette checklist"
                            >
                                <Trash2 size={12} />
                            </button>
                        )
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
                            onKeyDown={(e) => e.stopPropagation()}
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
                        onKeyDown={(e) => e.stopPropagation()}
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

export function WhiteboardCodeBlock({
    el,
    canEdit,
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
}) {
    const [copied, setCopied] = useState(false);
    const [confirmDel, setConfirmDel] = useState(false);

    const color = getWhiteboardColor(el.color);
    const isLocked = Boolean(el.locked) || !canEdit;

    useEffect(() => {
        if (!confirmDel) return;
        const t = setTimeout(() => setConfirmDel(false), 3000);
        return () => clearTimeout(t);
    }, [confirmDel]);

    const keepSelectNoDrag = (e) => {
        onSelectElement?.(el.id);
        e.stopPropagation();
    };

    const handleCopy = () => {
        navigator.clipboard?.writeText(el.code || '');
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
    };

    return (
        <div className="w-full h-full rounded-xl border-2 bg-[#0d0d10] shadow-lg flex flex-col overflow-hidden select-none" style={{ borderColor: color.stroke }}>
            <div className="px-3 py-2 border-b border-zinc-800 bg-[#141418] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <GripVertical size={13} className="text-zinc-500 shrink-0" />
                    <Code2 size={13} style={{ color: color.swatch }} className="shrink-0" />
                    <input
                        type="text"
                        value={el.title || ''}
                        disabled={isLocked}
                        onPointerDown={keepSelectNoDrag}
                        onKeyDown={(e) => e.stopPropagation()}
                        onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                        placeholder="Snippet..."
                        className="bg-transparent text-xs font-mono font-bold text-zinc-100 outline-none min-w-0 flex-1 truncate"
                    />
                </div>
                <div className="flex items-center gap-1 shrink-0" onPointerDown={keepSelectNoDrag}>
                    <select
                        value={el.language || 'text'}
                        disabled={isLocked}
                        onChange={(e) => onUpdateElement(el.id, { language: e.target.value })}
                        className="bg-zinc-900 border border-zinc-700 rounded px-1.5 py-0.5 text-[10px] font-mono text-zinc-300 outline-none"
                    >
                        {['text', 'js', 'ts', 'sql', 'json', 'html', 'css', 'py'].map((lang) => (
                            <option key={lang} value={lang}>{lang}</option>
                        ))}
                    </select>
                    <button
                        type="button"
                        onClick={handleCopy}
                        className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[10px] font-mono flex items-center gap-1"
                        title="Copier le code"
                    >
                        {copied ? <Check size={10} className="text-emerald-400" /> : <Copy size={10} />}
                        {copied ? 'Copié' : 'Copier'}
                    </button>
                    {!isLocked && onDeleteElement && (
                        confirmDel ? (
                            <button
                                type="button"
                                onClick={() => onDeleteElement(el.id)}
                                className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-mono font-bold"
                            >
                                Suppr ?
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={() => setConfirmDel(true)}
                                className="p-1 rounded text-zinc-400 hover:text-rose-400 hover:bg-rose-500/15"
                                title="Supprimer ce bloc"
                            >
                                <Trash2 size={12} />
                            </button>
                        )
                    )}
                </div>
            </div>

            <textarea
                value={el.code || ''}
                disabled={isLocked}
                onPointerDown={keepSelectNoDrag}
                onKeyDown={(e) => e.stopPropagation()}
                onChange={(e) => onUpdateElement(el.id, { code: e.target.value })}
                placeholder="// Écrivez du code, SQL, commandes ou notes techniques..."
                spellCheck={false}
                className="flex-1 w-full bg-transparent p-3 resize-none outline-none font-mono text-xs text-emerald-300/95 placeholder-zinc-600 leading-relaxed custom-scrollbar"
            />
        </div>
    );
}
