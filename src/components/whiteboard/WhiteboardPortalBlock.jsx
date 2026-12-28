import { Layers, ArrowUpRight, SplitSquareHorizontal, Trash2, GripVertical } from 'lucide-react';
import { getWhiteboardColor } from '../../utils/whiteboardEngine';

const handleFieldKeyDown = (e) => {
    if (e.key === 'Escape') {
        e.preventDefault();
        e.currentTarget.blur();
    }
    e.stopPropagation();
};

export default function WhiteboardPortalBlock({
    el,
    canEdit,
    itemCount = 0,
    activePeersInPortal = [],
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
    onOpenPortal,
    onSplitPortal,
}) {
    const color = getWhiteboardColor(el.color);
    const isLocked = Boolean(el.locked) || !canEdit;

    const keepSelectNoDrag = (e) => {
        onSelectElement?.(el.id);
        e.stopPropagation();
    };

    return (
        <div
            onDoubleClick={(e) => {
                e.stopPropagation();
                onOpenPortal?.(el);
            }}
            className={`w-full h-full rounded-2xl border-2 ${color.cardBorder} bg-white dark:bg-[#141417] shadow-md flex flex-col overflow-hidden select-none`}
        >
            <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <GripVertical size={13} className="text-zinc-400 shrink-0" />
                    <Layers size={13} style={{ color: color.swatch }} className="shrink-0" />
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 shrink-0">
                        Portail
                    </span>
                </div>
                <div className="flex items-center gap-1 shrink-0" onPointerDown={keepSelectNoDrag}>
                    <span className="px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-[10px] font-mono text-zinc-600 dark:text-zinc-300">
                        {itemCount} élém.
                    </span>
                    {!isLocked && onDeleteElement && (
                        <button
                            type="button"
                            onClick={() => onDeleteElement(el.id)}
                            className="p-1 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            title="Supprimer ce portail"
                        >
                            <Trash2 size={12} />
                        </button>
                    )}
                </div>
            </div>

            <div className="flex-1 min-h-0 p-3 flex flex-col justify-between gap-2" onPointerDown={keepSelectNoDrag}>
                <div className="space-y-1">
                    <input
                        type="text"
                        value={el.title || ''}
                        disabled={isLocked}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                        placeholder="Nom de la sous-toile..."
                        className="w-full bg-transparent outline-none text-sm font-bold text-zinc-900 dark:text-white truncate"
                    />
                    <input
                        type="text"
                        value={el.description || ''}
                        disabled={isLocked}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => onUpdateElement(el.id, { description: e.target.value })}
                        placeholder="Description courte..."
                        className="w-full bg-transparent outline-none text-[11px] text-zinc-500 dark:text-zinc-400 truncate"
                    />
                </div>

                <div className="flex items-center justify-between gap-1.5 pt-1">
                    <div className="flex items-center -space-x-1">
                        {activePeersInPortal.slice(0, 3).map((peer) => (
                            <span
                                key={peer.clientId}
                                style={{ backgroundColor: peer.color }}
                                title={`${peer.name} consulte cette sous-toile`}
                                className="w-5 h-5 rounded-full border-2 border-white dark:border-zinc-900 text-[9px] font-mono font-bold text-white flex items-center justify-center uppercase"
                            >
                                {String(peer.name || '?')[0]}
                            </span>
                        ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => onSplitPortal?.(el)}
                            className="px-2 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-[10px] font-mono font-bold text-zinc-700 dark:text-zinc-200 hover:border-zinc-400 flex items-center gap-1"
                            title="Ouvrir en panneau Split côte à côte"
                        >
                            <SplitSquareHorizontal size={11} /> Split
                        </button>
                        <button
                            type="button"
                            onClick={() => onOpenPortal?.(el)}
                            className="px-2.5 py-1 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black text-[10px] font-mono font-bold hover:opacity-90 flex items-center gap-1"
                            title="Entrer dans cette sous-toile"
                        >
                            Entrer <ArrowUpRight size={11} />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
