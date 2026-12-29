import { useMemo, useState } from 'react';
import {
    Layers, X, Lock, Unlock, Crosshair, ChevronDown, ChevronRight,
    Frame, Box, Table2, BarChart3, Scale, Gauge, CalendarDays, FileText, BookOpen,
    Columns3, LayoutGrid, Milestone, StickyNote, Type, Network, Heading1, PenTool
} from 'lucide-react';
import { getWhiteboardColor } from '../../utils/whiteboardEngine';

const TYPE_META = {
    frame: { label: 'Zone', group: 'zones', icon: Frame },
    portal: { label: 'Portail', group: 'zones', icon: Box },
    section: { label: 'Section', group: 'zones', icon: Heading1 },
    table: { label: 'Tableur', group: 'blocks', icon: Table2 },
    chart: { label: 'Graphique', group: 'blocks', icon: BarChart3 },
    scorecard: { label: 'Comparatif', group: 'blocks', icon: Scale },
    kpi: { label: 'KPI', group: 'blocks', icon: Gauge },
    planner_week: { label: 'Planning', group: 'blocks', icon: CalendarDays },
    doc: { label: 'Document', group: 'blocks', icon: FileText },
    notebook: { label: 'Bloc Carnet', group: 'blocks', icon: BookOpen },
    kanban: { label: 'Kanban', group: 'blocks', icon: Columns3 },
    matrix: { label: 'Matrice', group: 'blocks', icon: LayoutGrid },
    timeline: { label: 'Timeline', group: 'blocks', icon: Milestone },
    sticky: { label: 'Post-it', group: 'notes', icon: StickyNote },
    text: { label: 'Texte', group: 'notes', icon: Type },
    mindmap_node: { label: 'Mindmap', group: 'notes', icon: Network },
};

const getElementDisplayName = (el) => {
    const raw = el?.title || el?.text || el?.label || el?.stampKind || el?.caption || el?.url;
    if (raw && String(raw).trim()) return String(raw).trim().slice(0, 42);
    return TYPE_META[el?.type]?.label || el?.type || 'Élément';
};

export default function WhiteboardLayersPanel({
    elements = [],
    selectedIds = [],
    canEdit,
    onSelectAndJump,
    onToggleLock,
    onClose,
}) {
    const [filterGroup, setFilterGroup] = useState('all'); // all | zones | blocks | notes
    const [showPaths, setShowPaths] = useState(false);

    const { structuralItems, pathItems } = useMemo(() => {
        const list = Array.isArray(elements) ? elements : [];
        const nonConns = list.filter((e) => e && e.type !== 'connector');
        const paths = nonConns.filter((e) => e.type === 'path');
        const structured = nonConns
            .filter((e) => e.type !== 'path')
            .sort((a, b) => {
                const rankA = a.type === 'frame' || a.type === 'portal' || a.type === 'section' ? 0 : 1;
                const rankB = b.type === 'frame' || b.type === 'portal' || b.type === 'section' ? 0 : 1;
                if (rankA !== rankB) return rankA - rankB;
                return (Number(b.zIndex) || 10) - (Number(a.zIndex) || 10);
            });
        return { structuralItems: structured, pathItems: paths };
    }, [elements]);

    const visibleItems = useMemo(() => {
        if (filterGroup === 'all') return structuralItems;
        return structuralItems.filter((el) => {
            const grp = TYPE_META[el.type]?.group || 'notes';
            return grp === filterGroup;
        });
    }, [structuralItems, filterGroup]);

    return (
        <div
            onPointerDown={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            className="absolute top-[68px] right-4 z-40 w-72 max-h-[68vh] rounded-2xl bg-white/95 dark:bg-[#111113]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden text-xs font-mono"
        >
            <div className="px-3 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[11px] text-zinc-900 dark:text-white">
                    <Layers size={13} /> Plan ({structuralItems.length})
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    className="p-1 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    title="Fermer le panneau Plan"
                >
                    <X size={13} />
                </button>
            </div>

            <div className="px-2.5 py-2 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center gap-1 shrink-0">
                {[
                    { id: 'all', label: 'Tout' },
                    { id: 'zones', label: 'Zones' },
                    { id: 'blocks', label: 'Blocs' },
                    { id: 'notes', label: 'Notes' },
                ].map((tab) => (
                    <button
                        key={tab.id}
                        type="button"
                        onClick={() => setFilterGroup(tab.id)}
                        className={`flex-1 py-1 rounded-lg text-[10px] font-bold transition-colors ${
                            filterGroup === tab.id
                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-black'
                                : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-2 space-y-1">
                {visibleItems.length === 0 ? (
                    <p className="text-[11px] text-zinc-400 italic text-center py-6">
                        Aucun élément dans cette catégorie.
                    </p>
                ) : (
                    visibleItems.map((el) => {
                        const meta = TYPE_META[el.type] || { label: el.type, icon: Layers };
                        const Ico = meta.icon;
                        const c = getWhiteboardColor(el.color);
                        const isSel = selectedIds.includes(el.id);

                        return (
                            <div
                                key={el.id}
                                className={`group flex items-center gap-1.5 px-2 py-1.5 rounded-xl border transition-colors ${
                                    isSel
                                        ? 'border-blue-500 bg-blue-500/10'
                                        : 'border-transparent hover:border-zinc-200 dark:hover:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900/60'
                                }`}
                            >
                                <button
                                    type="button"
                                    onClick={() => onSelectAndJump?.(el)}
                                    className="flex-1 min-w-0 flex items-center gap-2 text-left"
                                    title="Centrer sur cet élément"
                                >
                                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: c.swatch }} />
                                    <Ico size={12} className="text-zinc-500 shrink-0" />
                                    <span className="truncate text-[11px] font-semibold text-zinc-800 dark:text-zinc-200">
                                        {getElementDisplayName(el)}
                                    </span>
                                </button>
                                <div className="flex items-center gap-0.5 shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => onSelectAndJump?.(el)}
                                        className="p-1 rounded text-zinc-400 hover:text-blue-500 opacity-0 group-hover:opacity-100 transition-opacity"
                                        title="Localiser"
                                    >
                                        <Crosshair size={11} />
                                    </button>
                                    {canEdit && (
                                        <button
                                            type="button"
                                            onClick={() => onToggleLock?.(el)}
                                            className={`p-1 rounded transition-opacity ${
                                                el.locked
                                                    ? 'text-amber-500 opacity-100'
                                                    : 'text-zinc-400 hover:text-zinc-900 dark:hover:text-white opacity-0 group-hover:opacity-100'
                                            }`}
                                            title={el.locked ? 'Déverrouiller' : 'Verrouiller'}
                                        >
                                            {el.locked ? <Lock size={11} /> : <Unlock size={11} />}
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })
                )}

                {pathItems.length > 0 && filterGroup === 'all' && (
                    <div className="pt-2 mt-2 border-t border-zinc-200 dark:border-zinc-800">
                        <button
                            type="button"
                            onClick={() => setShowPaths((v) => !v)}
                            className="w-full px-2 py-1 rounded-lg text-[10px] font-bold text-zinc-500 hover:text-zinc-900 dark:hover:text-white flex items-center justify-between"
                        >
                            <span className="flex items-center gap-1.5">
                                <PenTool size={11} /> Tracés libres ({pathItems.length})
                            </span>
                            {showPaths ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                        </button>
                        {showPaths && (
                            <div className="mt-1 space-y-0.5 pl-2">
                                {pathItems.map((p, idx) => (
                                    <button
                                        key={p.id}
                                        type="button"
                                        onClick={() => onSelectAndJump?.(p)}
                                        className="w-full text-left px-2 py-1 rounded-lg text-[10px] text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 truncate"
                                    >
                                        {p.mode === 'highlighter' ? 'Surligneur' : 'Tracé'} #{idx + 1}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
