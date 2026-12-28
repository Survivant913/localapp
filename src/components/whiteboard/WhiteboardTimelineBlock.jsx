import { useState } from 'react';
import {
    Milestone, Plus, Trash2, GripVertical, ChevronLeft, ChevronRight,
    ChevronUp, ChevronDown, CheckCircle2, Clock, Circle, ArrowUpDown,
    Columns2, Rows3, Calendar, User, CheckSquare, ListChecks
} from 'lucide-react';
import {
    createElementId,
    formatDueCountdown,
    getWhiteboardColor,
    sortTimelineMilestones,
    WHITEBOARD_COLORS,
} from '../../utils/whiteboardEngine';

const STATUS_META = [
    { id: 'todo', label: 'À venir', color: 'amber', icon: Circle },
    { id: 'in_progress', label: 'En cours', color: 'blue', icon: Clock },
    { id: 'done', label: 'Validé', color: 'emerald', icon: CheckCircle2 },
];

const DUE_BADGE_CLS = {
    overdue: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30',
    soon: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    normal: 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700',
    done: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
};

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
    isFocusMode = false,
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
}) {
    const [newDate, setNewDate] = useState('');
    const [newDueDate, setNewDueDate] = useState('');
    const [newTag, setNewTag] = useState('');
    const [newTitle, setNewTitle] = useState('');
    const [statusFilter, setStatusFilter] = useState('all'); // all | todo | in_progress | done
    const [expandedMap, setExpandedMap] = useState({});
    const [subtaskDrafts, setSubtaskDrafts] = useState({});
    const [dragIndex, setDragIndex] = useState(null);

    const color = getWhiteboardColor(el.color);
    const isLocked = Boolean(el.locked) || !canEdit;
    const layout = el.layout === 'vertical' ? 'vertical' : 'horizontal';
    const milestones = Array.isArray(el.milestones) ? el.milestones : [];

    const keepSelectNoDrag = (e) => {
        onSelectElement?.(el.id);
        e.stopPropagation();
    };

    const toggleLayout = () => {
        if (isLocked) return;
        const nextLayout = layout === 'vertical' ? 'horizontal' : 'vertical';
        const patch = { layout: nextLayout };
        if (nextLayout === 'vertical' && Number(el.height || 0) < 380) {
            patch.height = 420;
        }
        onUpdateElement(el.id, patch);
    };

    const addMilestone = (e) => {
        e?.preventDefault();
        if (isLocked) return;
        const cleanTitle = newTitle.trim();
        if (!cleanTitle) return;
        const nextItem = {
            id: createElementId('mls'),
            date: newDate.trim() || (newDueDate ? newDueDate : `Étape ${milestones.length + 1}`),
            dueDate: newDueDate || '',
            title: cleanTitle,
            status: 'todo',
            color: 'amber',
            tag: newTag.trim(),
            owner: '',
            note: '',
            subtasks: [],
        };
        onUpdateElement(el.id, { milestones: [...milestones, nextItem] });
        setNewDate('');
        setNewDueDate('');
        setNewTag('');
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

    const cycleMilestoneColor = (m) => {
        if (isLocked) return;
        const curIdx = WHITEBOARD_COLORS.findIndex((c) => c.id === (m.color || 'amber'));
        const next = WHITEBOARD_COLORS[(curIdx + 1 + WHITEBOARD_COLORS.length) % WHITEBOARD_COLORS.length];
        updateMilestone(m.id, { color: next.id });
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

    const reorderByDrop = (fromIdx, toIdx) => {
        if (isLocked || fromIdx === null || toIdx === null || fromIdx === toIdx) return;
        if (fromIdx < 0 || fromIdx >= milestones.length || toIdx < 0 || toIdx >= milestones.length) return;
        const copy = [...milestones];
        const [moved] = copy.splice(fromIdx, 1);
        copy.splice(toIdx, 0, moved);
        onUpdateElement(el.id, { milestones: copy });
    };

    const handleSortChrono = () => {
        if (isLocked || milestones.length < 2) return;
        onUpdateElement(el.id, { milestones: sortTimelineMilestones(milestones) });
    };

    const deleteMilestone = (id) => {
        if (isLocked) return;
        onUpdateElement(el.id, { milestones: milestones.filter((m) => m.id !== id) });
    };

    const toggleExpand = (mId) => {
        setExpandedMap((prev) => ({ ...prev, [mId]: !prev[mId] }));
    };

    const addSubtask = (e, m) => {
        e?.preventDefault();
        if (isLocked) return;
        const text = String(subtaskDrafts[m.id] || '').trim();
        if (!text) return;
        const prevSubs = Array.isArray(m.subtasks) ? m.subtasks : [];
        updateMilestone(m.id, {
            subtasks: [...prevSubs, { id: createElementId('mst'), text, done: false }],
        });
        setSubtaskDrafts((prev) => ({ ...prev, [m.id]: '' }));
    };

    const toggleSubtask = (m, stId) => {
        if (isLocked) return;
        const nextSubs = (m.subtasks || []).map((st) => (st.id === stId ? { ...st, done: !st.done } : st));
        updateMilestone(m.id, { subtasks: nextSubs });
    };

    const deleteSubtask = (m, stId) => {
        if (isLocked) return;
        const nextSubs = (m.subtasks || []).filter((st) => st.id !== stId);
        updateMilestone(m.id, { subtasks: nextSubs });
    };

    const doneCount = milestones.filter((m) => m.status === 'done').length;
    const progressPct = milestones.length > 0 ? Math.round((doneCount / milestones.length) * 100) : 0;
    const visibleMilestones = statusFilter === 'all'
        ? milestones
        : milestones.filter((m) => m.status === statusFilter);

    const renderMilestoneCard = (m, idxInVisible) => {
        const realIdx = milestones.findIndex((item) => item.id === m.id);
        const st = STATUS_META.find((s) => s.id === m.status) || STATUS_META[0];
        const StIcon = st.icon;
        const mc = getWhiteboardColor(m.color || st.color);
        const dueInfo = formatDueCountdown(m.dueDate, new Date(), m.status === 'done');
        const subs = Array.isArray(m.subtasks) ? m.subtasks : [];
        const subsDone = subs.filter((s) => s.done).length;
        const isExpanded = expandedMap[m.id] ?? (isFocusMode && subs.length > 0);
        const allowReorder = statusFilter === 'all' && !isLocked;

        return (
            <div
                key={m.id}
                draggable={allowReorder}
                onDragStart={(e) => {
                    if (!allowReorder) return;
                    setDragIndex(realIdx);
                    e.dataTransfer?.setData('text/plain', String(realIdx));
                }}
                onDragOver={(e) => {
                    if (allowReorder && dragIndex !== null) e.preventDefault();
                }}
                onDrop={(e) => {
                    if (!allowReorder) return;
                    e.preventDefault();
                    reorderByDrop(dragIndex, realIdx);
                    setDragIndex(null);
                }}
                onDragEnd={() => setDragIndex(null)}
                className={`group/mls relative z-10 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/95 dark:bg-[#09090b]/95 p-2.5 flex flex-col gap-1.5 shadow-sm transition-all ${
                    layout === 'vertical' ? 'flex-1 min-w-0' : (isFocusMode ? 'w-60' : 'w-48')
                } ${dragIndex === realIdx ? 'opacity-50 ring-2 ring-blue-500' : ''}`}
                style={{ borderTopWidth: layout === 'horizontal' ? 3 : undefined, borderTopColor: layout === 'horizontal' ? mc.swatch : undefined }}
            >
                <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1 min-w-0">
                        <button
                            type="button"
                            disabled={isLocked}
                            onClick={() => cycleMilestoneColor(m)}
                            className={`w-2.5 h-2.5 rounded-full shrink-0 border border-black/15 ${!isLocked ? 'hover:scale-125 cursor-pointer' : ''}`}
                            style={{ backgroundColor: mc.swatch }}
                            title="Changer la couleur du jalon"
                        />
                        <button
                            type="button"
                            disabled={isLocked}
                            onClick={() => cycleStatus(m)}
                            style={{ color: mc.swatch }}
                            className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold truncate ${!isLocked ? 'hover:opacity-75 cursor-pointer' : ''}`}
                            title={`${st.label} (cliquer pour changer)`}
                        >
                            <StIcon size={11} className="shrink-0" />
                            <span>{st.label}</span>
                        </button>
                    </div>

                    {!isLocked && (
                        <div className="flex items-center gap-0.5 opacity-0 group-hover/mls:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                            {statusFilter === 'all' && (
                                <>
                                    <button
                                        type="button"
                                        disabled={realIdx <= 0}
                                        onClick={() => moveMilestone(realIdx, -1)}
                                        className="p-0.5 rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-25"
                                        title={layout === 'vertical' ? 'Monter' : 'Décaler à gauche'}
                                    >
                                        {layout === 'vertical' ? <ChevronUp size={11} /> : <ChevronLeft size={11} />}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={realIdx >= milestones.length - 1}
                                        onClick={() => moveMilestone(realIdx, 1)}
                                        className="p-0.5 rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-25"
                                        title={layout === 'vertical' ? 'Descendre' : 'Décaler à droite'}
                                    >
                                        {layout === 'vertical' ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                                    </button>
                                </>
                            )}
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

                <div className="flex items-center justify-between gap-1.5">
                    <input
                        type="text"
                        value={m.date || ''}
                        disabled={isLocked}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => updateMilestone(m.id, { date: e.target.value })}
                        placeholder="Date / Phase"
                        style={{ color: mc.swatch }}
                        className="flex-1 min-w-0 bg-transparent outline-none text-[10px] font-mono font-bold uppercase tracking-wider truncate"
                    />
                    {dueInfo && (
                        <span className={`px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold shrink-0 ${DUE_BADGE_CLS[dueInfo.severity]}`}>
                            {dueInfo.text}
                        </span>
                    )}
                </div>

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

                <div className="flex items-center justify-between gap-1 pt-0.5 border-t border-zinc-200/60 dark:border-zinc-800/70">
                    <div className="flex items-center gap-1 min-w-0 flex-1">
                        <input
                            type="text"
                            value={m.tag || ''}
                            disabled={isLocked}
                            onKeyDown={handleFieldKeyDown}
                            onChange={(e) => updateMilestone(m.id, { tag: e.target.value.slice(0, 16) })}
                            placeholder="Tag"
                            className="w-16 bg-transparent outline-none text-[9px] font-mono font-bold text-zinc-500 dark:text-zinc-400 truncate"
                        />
                        {(m.owner || isExpanded || isFocusMode) && (
                            <span className="inline-flex items-center gap-0.5 text-[9px] font-mono text-zinc-400 min-w-0">
                                <User size={9} className="shrink-0" />
                                <input
                                    type="text"
                                    value={m.owner || ''}
                                    disabled={isLocked}
                                    onKeyDown={handleFieldKeyDown}
                                    onChange={(e) => updateMilestone(m.id, { owner: e.target.value.slice(0, 14) })}
                                    placeholder="Resp."
                                    className="w-12 bg-transparent outline-none text-zinc-600 dark:text-zinc-300 truncate"
                                />
                            </span>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={() => toggleExpand(m.id)}
                        className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold flex items-center gap-1 transition-colors shrink-0 ${
                            isExpanded
                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-black'
                                : 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-300/70 dark:hover:bg-zinc-700'
                        }`}
                        title="Détails, échéance et sous-tâches du jalon"
                    >
                        <ListChecks size={10} />
                        <span>{subs.length > 0 ? `${subsDone}/${subs.length}` : '+'}</span>
                    </button>
                </div>

                {isExpanded && (
                    <div className="pt-1.5 mt-0.5 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5">
                        {!isLocked && (
                            <div className="flex items-center gap-1.5 text-[9px] font-mono text-zinc-500">
                                <Calendar size={10} className="shrink-0" />
                                <input
                                    type="date"
                                    value={m.dueDate || ''}
                                    onChange={(e) => updateMilestone(m.id, { dueDate: e.target.value })}
                                    className="flex-1 min-w-0 bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 rounded px-1 py-0.5 text-[9px] font-mono text-zinc-700 dark:text-zinc-300 outline-none"
                                />
                                <User size={10} className="shrink-0" />
                                <input
                                    type="text"
                                    value={m.owner || ''}
                                    onKeyDown={handleFieldKeyDown}
                                    onChange={(e) => updateMilestone(m.id, { owner: e.target.value.slice(0, 16) })}
                                    placeholder="Resp."
                                    className="w-14 bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 rounded px-1 py-0.5 text-[9px] text-zinc-700 dark:text-zinc-300 outline-none"
                                />
                            </div>
                        )}

                        {subs.length > 0 && (
                            <div className="space-y-1 max-h-24 overflow-y-auto custom-scrollbar">
                                {subs.map((stItem) => (
                                    <div key={stItem.id} className="flex items-center gap-1.5 text-[10px]">
                                        <button
                                            type="button"
                                            disabled={isLocked}
                                            onClick={() => toggleSubtask(m, stItem.id)}
                                            className={`w-3 h-3 rounded border flex items-center justify-center shrink-0 ${
                                                stItem.done
                                                    ? 'bg-emerald-500 border-emerald-500 text-white'
                                                    : 'border-zinc-300 dark:border-zinc-600'
                                            }`}
                                        >
                                            {stItem.done && <CheckSquare size={8} />}
                                        </button>
                                        <span className={`flex-1 min-w-0 truncate ${stItem.done ? 'line-through text-zinc-400' : 'text-zinc-700 dark:text-zinc-200'}`}>
                                            {stItem.text}
                                        </span>
                                        {!isLocked && (
                                            <button
                                                type="button"
                                                onClick={() => deleteSubtask(m, stItem.id)}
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
                            <form onSubmit={(e) => addSubtask(e, m)} className="flex items-center gap-1">
                                <input
                                    type="text"
                                    value={subtaskDrafts[m.id] || ''}
                                    onKeyDown={handleFieldKeyDown}
                                    onChange={(e) => setSubtaskDrafts((prev) => ({ ...prev, [m.id]: e.target.value }))}
                                    placeholder="+ Sous-étape..."
                                    className="flex-1 min-w-0 bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 rounded px-1.5 py-0.5 text-[10px] text-zinc-800 dark:text-zinc-200 outline-none"
                                />
                                <button
                                    type="submit"
                                    disabled={!String(subtaskDrafts[m.id] || '').trim()}
                                    className="p-0.5 rounded bg-zinc-900 dark:bg-white text-white dark:text-black disabled:opacity-30 shrink-0"
                                >
                                    <Plus size={10} />
                                </button>
                            </form>
                        )}
                    </div>
                )}

                {layout === 'horizontal' && idxInVisible === 0 && (
                    <span className="sr-only">Début chronologie</span>
                )}
            </div>
        );
    };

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
                    {milestones.length > 1 && (
                        <div className="hidden sm:flex items-center bg-zinc-200/60 dark:bg-zinc-900 rounded-md p-0.5 text-[9px] font-mono">
                            {[
                                { id: 'all', label: 'Tous' },
                                { id: 'todo', label: 'À venir' },
                                { id: 'in_progress', label: 'En cours' },
                                { id: 'done', label: 'Validés' },
                            ].map((tab) => (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setStatusFilter(tab.id)}
                                    className={`px-1.5 py-0.5 rounded transition-colors ${
                                        statusFilter === tab.id
                                            ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white font-bold shadow-sm'
                                            : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    )}

                    {!isLocked && milestones.length >= 2 && (
                        <button
                            type="button"
                            onClick={handleSortChrono}
                            className="px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-[10px] font-mono font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 flex items-center gap-1"
                            title="Trier chronologiquement par date"
                        >
                            <ArrowUpDown size={10} /> Chrono
                        </button>
                    )}

                    {!isLocked && (
                        <button
                            type="button"
                            onClick={toggleLayout}
                            className="px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-[10px] font-mono font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 flex items-center gap-1"
                            title={layout === 'vertical' ? 'Passer en frise horizontale' : 'Passer en roadmap verticale'}
                        >
                            {layout === 'vertical' ? <Columns2 size={10} /> : <Rows3 size={10} />}
                            {layout === 'vertical' ? 'Frise' : 'Liste'}
                        </button>
                    )}

                    <span className="text-[10px] font-mono font-bold text-zinc-500">
                        {doneCount}/{milestones.length}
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

            <div className="h-1 w-full bg-zinc-100 dark:bg-zinc-900 shrink-0">
                <div className="h-full transition-all duration-300" style={{ width: `${progressPct}%`, backgroundColor: color.swatch }} />
            </div>

            <div
                onPointerDown={keepSelectNoDrag}
                onWheel={(e) => e.stopPropagation()}
                className={`flex-1 min-h-0 custom-scrollbar px-4 py-3 ${
                    layout === 'vertical'
                        ? 'overflow-y-auto overflow-x-hidden'
                        : 'overflow-x-auto overflow-y-auto flex items-start'
                }`}
            >
                {visibleMilestones.length === 0 ? (
                    <div className="w-full h-full flex items-center justify-center text-xs font-mono text-zinc-400">
                        {milestones.length === 0 ? 'Aucun jalon — ajoutez une étape ci-dessous.' : 'Aucun jalon pour ce filtre.'}
                    </div>
                ) : layout === 'vertical' ? (
                    <div className="relative space-y-2.5 pl-6 py-1">
                        <div className="absolute left-2.5 top-3 bottom-3 w-0.5 bg-zinc-200 dark:bg-zinc-800 pointer-events-none" />
                        {visibleMilestones.map((m, idx) => {
                            const st = STATUS_META.find((s) => s.id === m.status) || STATUS_META[0];
                            const mc = getWhiteboardColor(m.color || st.color);
                            return (
                                <div key={m.id} className="relative flex items-start gap-2.5">
                                    <span
                                        className="absolute -left-[19px] top-3.5 w-3 h-3 rounded-full border-2 border-white dark:border-[#141417] shadow-sm shrink-0"
                                        style={{ backgroundColor: mc.swatch }}
                                    />
                                    {renderMilestoneCard(m, idx)}
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <div className="relative flex items-start gap-3 min-w-max py-1">
                        <div className="absolute left-6 right-6 top-6 h-0.5 bg-zinc-200 dark:bg-zinc-800 pointer-events-none" />
                        {visibleMilestones.map((m, idx) => renderMilestoneCard(m, idx))}
                    </div>
                )}
            </div>

            {!isLocked && (
                <form
                    onSubmit={addMilestone}
                    onPointerDown={keepSelectNoDrag}
                    className="px-3 py-1.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#09090b]/60 flex flex-wrap sm:flex-nowrap items-center gap-1.5 shrink-0"
                >
                    <input
                        type="text"
                        value={newDate}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => setNewDate(e.target.value)}
                        placeholder="Période (ex: 15 Mai)"
                        className="w-24 bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 rounded-md px-2 py-1 text-[11px] font-mono text-zinc-800 dark:text-zinc-200 outline-none"
                    />
                    <input
                        type="date"
                        value={newDueDate}
                        onChange={(e) => setNewDueDate(e.target.value)}
                        className="w-28 bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 rounded-md px-1.5 py-1 text-[10px] font-mono text-zinc-700 dark:text-zinc-300 outline-none"
                        title="Date cible (optionnelle)"
                    />
                    <input
                        type="text"
                        value={newTitle}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => setNewTitle(e.target.value)}
                        placeholder="Nom du jalon..."
                        className="flex-1 min-w-[120px] bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 rounded-md px-2 py-1 text-[11px] text-zinc-800 dark:text-zinc-200 outline-none"
                    />
                    <input
                        type="text"
                        value={newTag}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => setNewTag(e.target.value.slice(0, 16))}
                        placeholder="Tag"
                        className="hidden md:block w-20 bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 rounded-md px-2 py-1 text-[11px] font-mono text-zinc-700 dark:text-zinc-300 outline-none"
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
