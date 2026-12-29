import { useState } from 'react';
import { X, ArrowUpRight, Plus, Trash2, CheckSquare, StickyNote, Layers } from 'lucide-react';
import { getWhiteboardColor, makeDefaultElement, stripHtmlToText } from '../../utils/whiteboardEngine';

export default function WhiteboardSplitPanel({
    portal,
    elements = [],
    canEdit,
    userEmail,
    onAddPortalElement,
    onUpdatePortalElement,
    onDeletePortalElement,
    onEnterFullPortal,
    onClose,
}) {
    const [quickText, setQuickText] = useState('');
    const [quickKind, setQuickKind] = useState('sticky');

    if (!portal) return null;

    const handleQuickAdd = (e) => {
        e.preventDefault();
        if (!canEdit) return;
        const txt = quickText.trim();
        if (!txt) return;
        const maxY = elements.reduce((m, el) => Math.max(m, Number(el.y || 0) + Number(el.height || 140)), -120);
        const y = elements.length === 0 ? -100 : maxY + 24;
        const newEl = quickKind === 'card'
            ? makeDefaultElement('card', { x: -140, y, title: txt, status: 'Idée', authorEmail: userEmail })
            : makeDefaultElement('sticky', { x: -110, y, text: txt, color: 'amber', authorEmail: userEmail });
        if (newEl) onAddPortalElement?.(portal.portalId, newEl);
        setQuickText('');
    };

    const nonConnectors = elements.filter((e) => e && e.type !== 'connector');

    return (
        <aside
            onPointerDown={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            className="absolute top-[68px] right-4 bottom-20 w-[340px] max-w-[92vw] z-40 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-[#111113]/95 backdrop-blur-md shadow-2xl flex flex-col overflow-hidden"
        >
            <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                    <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-zinc-400 block">
                        Vue Split · Sous-toile
                    </span>
                    <h3 className="text-xs font-bold text-zinc-900 dark:text-white truncate">
                        {portal.title || 'Sous-toile'}
                    </h3>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                    <button
                        type="button"
                        onClick={() => onEnterFullPortal?.(portal)}
                        className="px-2 py-1 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black text-[10px] font-mono font-bold hover:opacity-90 flex items-center gap-1"
                        title="Ouvrir cette sous-toile en plein écran"
                    >
                        Ouvrir <ArrowUpRight size={11} />
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        title="Fermer Split"
                    >
                        <X size={14} />
                    </button>
                </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3 space-y-2.5">
                {nonConnectors.length === 0 ? (
                    <div className="py-8 text-center text-xs font-mono text-zinc-400">
                        Sous-toile vide ({elements.length} élément).
                    </div>
                ) : (
                    nonConnectors.map((item) => {
                        const c = getWhiteboardColor(item.color);
                        const title = item.title || item.label || item.stampKind || '';
                        return (
                            <div
                                key={item.id}
                                className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#09090b]/70 p-2.5 space-y-1.5"
                                style={{ borderLeftWidth: 4, borderLeftColor: c.swatch }}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[9px] font-mono font-bold uppercase text-zinc-400">
                                        {item.type}
                                    </span>
                                    {canEdit && !item.locked && (
                                        <button
                                            type="button"
                                            onClick={() => onDeletePortalElement?.(portal.portalId, item.id)}
                                            className="p-1 rounded text-zinc-400 hover:text-rose-500"
                                            title="Supprimer"
                                        >
                                            <Trash2 size={11} />
                                        </button>
                                    )}
                                </div>

                                {title && (
                                    <p className="text-xs font-bold text-zinc-900 dark:text-white break-words">
                                        {title}
                                    </p>
                                )}

                                {(item.type === 'sticky' || item.type === 'text' || item.type === 'mindmap_node') && (
                                    <textarea
                                        value={item.text || ''}
                                        disabled={!canEdit || item.locked}
                                        rows={2}
                                        onChange={(e) => onUpdatePortalElement?.(portal.portalId, item.id, { text: e.target.value })}
                                        className="w-full bg-transparent resize-none outline-none text-xs text-zinc-700 dark:text-zinc-300 leading-snug"
                                    />
                                )}

                                {item.type === 'card' && (
                                    <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                                        {item.status || 'Idée'} · {Number(item.progress || 0)}%
                                        {item.description ? ` — ${item.description}` : ''}
                                    </p>
                                )}

                                {item.type === 'checklist' && Array.isArray(item.items) && (
                                    <div className="space-y-1">
                                        {item.items.slice(0, 6).map((chk) => (
                                            <label key={chk.id} className="flex items-center gap-1.5 text-[11px] text-zinc-700 dark:text-zinc-300 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={Boolean(chk.done)}
                                                    disabled={!canEdit || item.locked}
                                                    onChange={() => {
                                                        const nextItems = item.items.map((x) => x.id === chk.id ? { ...x, done: !x.done } : x);
                                                        onUpdatePortalElement?.(portal.portalId, item.id, { items: nextItems });
                                                    }}
                                                    className="w-3 h-3 rounded"
                                                />
                                                <span className={chk.done ? 'line-through text-zinc-400' : ''}>{chk.text}</span>
                                            </label>
                                        ))}
                                    </div>
                                )}

                                {item.type === 'kanban' && (
                                    <div className="text-[11px] font-mono text-zinc-500 flex items-center gap-1.5">
                                        <CheckSquare size={11} />
                                        {(item.columns || []).length} colonnes · {(item.cards || []).length} cartes
                                    </div>
                                )}

                                {item.type === 'matrix' && (
                                    <div className="text-[11px] font-mono text-zinc-500">
                                        Matrice {Math.max(1, Number(item.rows) || 2)}×{Math.max(1, Number(item.cols) || 2)} · {(item.items || []).length} élément(s)
                                    </div>
                                )}

                                {item.type === 'timeline' && (
                                    <div className="text-[11px] font-mono text-zinc-500">
                                        Frise · {(item.milestones || []).length} jalon(s)
                                    </div>
                                )}

                                {(item.type === 'doc' || item.type === 'notebook') && (
                                    <div className="text-[11px] text-zinc-600 dark:text-zinc-400 line-clamp-2">
                                        {item.contentText || stripHtmlToText(item.contentHtml) || (item.blocks || []).filter((b) => b?.text).map((b) => b.text).slice(0, 2).join(' — ') || (item.type === 'notebook' ? 'Bloc Carnet' : 'Document')}
                                    </div>
                                )}
                            </div>
                        );
                    })
                )}
            </div>

            {canEdit && (
                <form onSubmit={handleQuickAdd} className="p-2.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] space-y-2 shrink-0">
                    <div className="flex items-center gap-1 text-[10px] font-mono">
                        <button
                            type="button"
                            onClick={() => setQuickKind('sticky')}
                            className={`px-2 py-0.5 rounded flex items-center gap-1 ${quickKind === 'sticky' ? 'bg-zinc-900 dark:bg-white text-white dark:text-black font-bold' : 'text-zinc-500'}`}
                        >
                            <StickyNote size={10} /> Post-it
                        </button>
                        <button
                            type="button"
                            onClick={() => setQuickKind('card')}
                            className={`px-2 py-0.5 rounded flex items-center gap-1 ${quickKind === 'card' ? 'bg-zinc-900 dark:bg-white text-white dark:text-black font-bold' : 'text-zinc-500'}`}
                        >
                            <Layers size={10} /> Fiche
                        </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <input
                            type="text"
                            value={quickText}
                            onChange={(e) => setQuickText(e.target.value)}
                            placeholder={`Ajouter dans ${portal.title || 'sous-toile'}...`}
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none"
                        />
                        <button
                            type="submit"
                            disabled={!quickText.trim()}
                            className="p-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black disabled:opacity-30"
                        >
                            <Plus size={14} />
                        </button>
                    </div>
                </form>
            )}
        </aside>
    );
}
