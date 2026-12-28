import { useState } from 'react';
import { Milestone, Plus, Trash2, GripVertical, ChevronLeft, ChevronRight, CheckCircle2, Clock, Circle } from 'lucide-react';
import { createElementId, getWhiteboardColor } from '../../utils/whiteboardEngine';

const STATUS_META = [
    { id: 'todo', label: 'À venir', color: 'amber', icon: Circle },
    { id: 'in_progress', label: 'En cours', color: 'blue', icon: Clock },
    { id: 'done', label: 'Validé', color: 'emerald', icon: CheckCircle2 },
];

const handleFieldKeyDown = (e) => {
    if (e.key === 'Escape') {
        e.preventDefault();
        e.currentTarget.blur();
    }
    e.stopPropagation();
};

export default function WhiteboardTimelineBlock({
    el,
    canEdit,
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
}) {
    const [newDate, setNewDate] = useState('');
    const [newTitle, setNewTitle] = useState('');

    const color = getWhiteboardColor(el.color);
    const isLocked = Boolean(el.locked) || !canEdit;
    const milestones = Array.isArray(el.milestones) ? el.milestones : [];

    const keepSelectNoDrag = (e) => {
        onSelectElement?.(el.id);
        e.stopPropagation();
    };

    const addMilestone = (e) => {
        e?.preventDefault();
        if (isLocked) return;
        const cleanTitle = newTitle.trim();
        if (!cleanTitle) return;
        const nextItem = {
            id: createElementId('mls'),
            date: newDate.trim() || `Étape ${milestones.length + 1}`,
            title: cleanTitle,
            status: 'todo',
            color: 'amber',
            note: '',
        };
        onUpdateElement(el.id, { milestones: [...milestones, nextItem] });
        setNewDate('');
        setNewTitle('');
    };

    const updateMilestone = (id, patch) => {
        if (isLocked) return;
        onUpdateElement(el.id, {
            milestones: milestones.map((m) => (m.id === id ? { ...m, ...patch } : m)),
        });
    };

    const cycleStatus = (m) => {
        if (isLocked) return;
        const curIdx = STATUS_META.findIndex((s) => s.id === m.status);
        const next = STATUS_META[(curIdx + 1) % STATUS_META.length];
        updateMilestone(m.id, { status: next.id, color: next.color });
    };

    const moveMilestone = (idx, dir) => {
        if (isLocked) return;
        const target = idx + dir;
        if (target < 0 || target >= milestones.length) return;
        const copy = [...milestones];
        const [item] = copy.splice(idx, 1);
        copy.splice(target, 0, item);
        onUpdateElement(el.id, { milestones: copy });
    };

    const deleteMilestone = (id) => {
        if (isLocked) return;
        onUpdateElement(el.id, { milestones: milestones.filter((m) => m.id !== id) });
    };

    const doneCount = milestones.filter((m) => m.status === 'done').length;

    return (
        <div className={`w-full h-full rounded-xl border-2 ${color.cardBorder} bg-white dark:bg-[#141417] shadow-md flex flex-col overflow-hidden select-none`}>
            <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <GripVertical size={13} className="text-zinc-400 shrink-0" />
                    <Milestone size={13} style={{ color: color.swatch }} className="shrink-0" />
                    <input
                        type="text"
                        value={el.title || ''}
                        disabled={isLocked}
                        onPointerDown={keepSelectNoDrag}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                        placeholder="Frise Chronologique..."
                        className="bg-transparent text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white outline-none min-w-0 flex-1 truncate"
                    />
                </div>
                <div className="flex items-center gap-1.5 shrink-0" onPointerDown={keepSelectNoDrag}>
                    <span className="text-[10px] font-mono text-zinc-500">
                        {doneCount}/{milestones.length} jalons
                    </span>
                    {!isLocked && onDeleteElement && (
                        <button
                            type="button"
                            onClick={() => onDeleteElement(el.id)}
                            className="p-1 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            title="Supprimer cette frise"
                        >
                            <Trash2 size={12} />
                        </button>
                    )}
                </div>
            </div>

            <div
                onPointerDown={keepSelectNoDrag}
                onWheel={(e) => e.stopPropagation()}
                className="flex-1 min-h-0 overflow-x-auto overflow-y-hidden custom-scrollbar px-4 py-3 flex items-center"
            >
                {milestones.length === 0 ? (
                    <div className="w-full text-center text-xs font-mono text-zinc-400">
                        Aucun jalon — ajoutez une date ou étape ci-dessous.
                    </div>
                ) : (
                    <div className="relative flex items-stretch gap-3 min-w-max py-1">
                        {/* Ligne horizontale continue derrière les jalons */}
                        <div className="absolute left-6 right-6 top-6 h-0.5 bg-zinc-200 dark:bg-zinc-800 pointer-events-none" />

                        {milestones.map((m, idx) => {
                            const st = STATUS_META.find((s) => s.id === m.status) || STATUS_META[0];
                            const StIcon = st.icon;
                            const mc = getWhiteboardColor(m.color || st.color);
                            return (
                                <div
                                    key={m.id}
                                    className="group/mls relative z-10 w-44 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/90 dark:bg-[#09090b]/90 p-2.5 flex flex-col gap-1.5 shadow-sm"
                                >
                                    <div className="flex items-center justify-between gap-1">
                                        <button
                                            type="button"
                                            disabled={isLocked}
                                            onClick={() => cycleStatus(m)}
                                            style={{ color: mc.swatch }}
                                            className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold ${!isLocked ? 'hover:opacity-75 cursor-pointer' : ''}`}
                                            title={`${st.label} (cliquer pour changer)`}
                                        >
                                            <StIcon size={12} />
                                            <span>{st.label}</span>
                                        </button>

                                        {!isLocked && (
                                            <div className="flex items-center gap-0.5 opacity-0 group-hover/mls:opacity-100 focus-within:opacity-100 transition-opacity">
                                                <button
                                                    type="button"
                                                    disabled={idx === 0}
                                                    onClick={() => moveMilestone(idx, -1)}
                                                    className="p-0.5 rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-25"
                                                    title="Décaler à gauche"
                                                >
                                                    <ChevronLeft size={11} />
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={idx === milestones.length - 1}
                                                    onClick={() => moveMilestone(idx, 1)}
                                                    className="p-0.5 rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-25"
                                                    title="Décaler à droite"
                                                >
                                                    <ChevronRight size={11} />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => deleteMilestone(m.id)}
                                                    className="p-0.5 rounded text-zinc-400 hover:text-rose-500"
                                                    title="Supprimer ce jalon"
                                                >
                                                    <Trash2 size={11} />
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    <input
                                        type="text"
                                        value={m.date || ''}
                                        disabled={isLocked}
                                        onKeyDown={handleFieldKeyDown}
                                        onChange={(e) => updateMilestone(m.id, { date: e.target.value })}
                                        placeholder="Date / Étape"
                                        style={{ color: mc.swatch }}
                                        className="bg-transparent outline-none text-[10px] font-mono font-bold uppercase tracking-wider truncate"
                                    />
                                    <input
                                        type="text"
                                        value={m.title || ''}
                                        disabled={isLocked}
                                        onKeyDown={handleFieldKeyDown}
                                        onChange={(e) => updateMilestone(m.id, { title: e.target.value })}
                                        placeholder="Nom du jalon..."
                                        className="bg-transparent outline-none text-xs font-bold text-zinc-900 dark:text-white truncate"
                                    />
                                    <input
                                        type="text"
                                        value={m.note || ''}
                                        disabled={isLocked}
                                        onKeyDown={handleFieldKeyDown}
                                        onChange={(e) => updateMilestone(m.id, { note: e.target.value })}
                                        placeholder="Livrable / note..."
                                        className="bg-transparent outline-none text-[10px] text-zinc-500 dark:text-zinc-400 truncate"
                                    />
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {!isLocked && (
                <form
                    onSubmit={addMilestone}
                    onPointerDown={keepSelectNoDrag}
                    className="px-3 py-1.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#09090b]/60 flex items-center gap-2 shrink-0"
                >
                    <input
                        type="text"
                        value={newDate}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => setNewDate(e.target.value)}
                        placeholder="Date (ex: 15 Mai)"
                        className="w-28 bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 rounded-md px-2 py-1 text-[11px] font-mono text-zinc-800 dark:text-zinc-200 outline-none"
                    />
                    <input
                        type="text"
                        value={newTitle}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => setNewTitle(e.target.value)}
                        placeholder="Nom du nouveau jalon..."
                        className="flex-1 min-w-0 bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 rounded-md px-2 py-1 text-[11px] text-zinc-800 dark:text-zinc-200 outline-none"
                    />
                    <button
                        type="submit"
                        disabled={!newTitle.trim()}
                        className="px-2.5 py-1 rounded-md bg-zinc-900 dark:bg-white text-white dark:text-black text-[10px] font-mono font-bold disabled:opacity-30 flex items-center gap-1 shrink-0"
                    >
                        <Plus size={11} /> Jalon
                    </button>
                </form>
            )}
        </div>
    );
}
