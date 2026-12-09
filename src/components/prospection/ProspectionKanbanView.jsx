import { useState } from 'react';
import { Phone } from 'lucide-react';
import { PROSPECTION_STATUSES } from '../../utils/prospectionDefaults';

export default function ProspectionKanbanView({
    companies,
    onMoveStatus,
    onOpenDrawer,
    onIncrementCall,
}) {
    const [draggedId, setDraggedId] = useState(null);
    const [hoverStatus, setHoverStatus] = useState(null);

    return (
        <div className="overflow-x-auto pb-2">
            <div className="grid grid-cols-7 gap-3 min-w-[1260px]">
                {PROSPECTION_STATUSES.map(status => {
                    const colItems = companies.filter(c => (c.status || 'À appeler') === status);
                    const isHover = hoverStatus === status;
                    return (
                        <div
                            key={status}
                            onDragOver={(e) => { e.preventDefault(); setHoverStatus(status); }}
                            onDragLeave={() => setHoverStatus(null)}
                            onDrop={(e) => {
                                e.preventDefault();
                                setHoverStatus(null);
                                const id = e.dataTransfer.getData('text/plain') || draggedId;
                                if (id) onMoveStatus(id, status);
                                setDraggedId(null);
                            }}
                            className={`bg-white dark:bg-[#111113] border rounded-xl p-2.5 flex flex-col gap-2 min-h-[420px] transition-colors ${
                                isHover ? 'border-zinc-900 dark:border-white' : 'border-zinc-200 dark:border-zinc-800'
                            }`}
                        >
                            <div className="flex items-center justify-between px-1 pb-2 border-b border-zinc-200 dark:border-zinc-800">
                                <span className="text-[11px] font-mono font-bold text-zinc-800 dark:text-zinc-200 truncate">{status}</span>
                                <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
                                    {colItems.length}
                                </span>
                            </div>

                            <div className="space-y-2 flex-1">
                                {colItems.map(c => (
                                    <div
                                        key={c.id}
                                        draggable
                                        onDragStart={(e) => {
                                            setDraggedId(c.id);
                                            e.dataTransfer.setData('text/plain', c.id);
                                        }}
                                        onClick={() => onOpenDrawer(c.id)}
                                        className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-500 rounded-lg p-2.5 cursor-pointer space-y-1.5"
                                    >
                                        <div className="flex items-start justify-between gap-1.5">
                                            <p className="text-xs font-bold text-zinc-900 dark:text-white leading-snug">{c.name}</p>
                                            {c.dept && (
                                                <span className="px-1 rounded bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-[9px] font-mono text-zinc-500 dark:text-zinc-400 shrink-0">
                                                    {c.dept}
                                                </span>
                                            )}
                                        </div>

                                        {c.phone && (
                                            <p className="text-[10px] font-mono text-zinc-600 dark:text-zinc-400 flex items-center gap-1">
                                                <Phone size={9} /> {c.phone}
                                            </p>
                                        )}

                                        {c.action && (
                                            <p className="text-[10px] text-zinc-600 dark:text-zinc-400 truncate">{c.action}</p>
                                        )}

                                        {Array.isArray(c.materials) && c.materials.length > 0 && (
                                            <div className="flex flex-wrap gap-1">
                                                {c.materials.slice(0, 3).map(m => (
                                                    <span key={m} className="px-1 py-0.5 rounded bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-[9px] font-mono text-zinc-600 dark:text-zinc-400">
                                                        {m}
                                                    </span>
                                                ))}
                                            </div>
                                        )}

                                        <div className="flex items-center justify-between pt-1 border-t border-zinc-200 dark:border-zinc-800/80 text-[10px] font-mono">
                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); onIncrementCall(c.id); }}
                                                className="text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
                                            >
                                                +1 Appel ({c.calls || 0})
                                            </button>
                                            {c.followUpDate && (
                                                <span className="text-amber-600 dark:text-amber-400">{c.followUpDate}</span>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
