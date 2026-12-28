import { useState } from 'react';
import {
    GripVertical, ChevronUp, ChevronDown, RotateCcw,
    Eye, EyeOff, LayoutGrid, SlidersHorizontal, Columns3
} from 'lucide-react';
import {
    WIDGET_DEF_MAP,
    COL_SPAN_CLASSES,
    SPAN_LABELS,
    DEFAULT_DASHBOARD_LAYOUT,
    DASHBOARD_PRESETS,
} from '../../utils/dashboardLayout';

const DENSITY_OPTIONS = [
    { id: 'compact', label: 'Compact' },
    { id: 'standard', label: 'Std' },
    { id: 'expanded', label: 'Étendu' },
];

export default function DashboardGridCustomizer({ layout, onChange }) {
    const [draggedId, setDraggedId] = useState(null);
    const [dragOverId, setDragOverId] = useState(null);

    const visibleWidgets = (layout || []).filter(w => w.visible);

    const moveItem = (idx, dir) => {
        const targetIdx = idx + dir;
        if (targetIdx < 0 || targetIdx >= layout.length) return;
        const copy = [...layout];
        [copy[idx], copy[targetIdx]] = [copy[targetIdx], copy[idx]];
        onChange(copy);
    };

    const handleDrop = (targetId) => {
        if (!draggedId || draggedId === targetId) {
            setDraggedId(null);
            setDragOverId(null);
            return;
        }
        const fromIdx = layout.findIndex(w => w.id === draggedId);
        const toIdx = layout.findIndex(w => w.id === targetId);
        if (fromIdx === -1 || toIdx === -1) return;
        const copy = [...layout];
        const [moved] = copy.splice(fromIdx, 1);
        copy.splice(toIdx, 0, moved);
        onChange(copy);
        setDraggedId(null);
        setDragOverId(null);
    };

    const updateWidget = (id, patch) => {
        onChange(layout.map(w => (w.id === id ? { ...w, ...patch } : w)));
    };

    const applyPreset = (preset) => {
        onChange(preset.layout.map(item => ({ ...item })));
    };

    const isPresetActive = (preset) => {
        if (preset.layout.length !== layout.length) return false;
        return preset.layout.every((p, idx) => {
            const cur = layout[idx];
            return cur && cur.id === p.id && cur.visible === p.visible && cur.span === p.span && cur.density === p.density;
        });
    };

    return (
        <div className="space-y-6">
            {/* Préréglages & Réinitialisation */}
            <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                        <SlidersHorizontal size={12} /> Préréglages rapides
                    </span>
                    <button
                        type="button"
                        onClick={() => onChange(DEFAULT_DASHBOARD_LAYOUT.map(item => ({ ...item })))}
                        className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-[10px] font-mono font-bold text-zinc-600 dark:text-zinc-300 hover:border-zinc-400 flex items-center gap-1.5 transition-colors"
                    >
                        <RotateCcw size={11} /> Réinitialiser
                    </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {DASHBOARD_PRESETS.map(preset => {
                        const active = isPresetActive(preset);
                        return (
                            <button
                                key={preset.id}
                                type="button"
                                onClick={() => applyPreset(preset)}
                                className={`text-left p-3 rounded-xl border transition-all ${
                                    active
                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                        : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:border-zinc-400 dark:hover:border-zinc-600'
                                }`}
                            >
                                <p className="text-xs font-mono font-bold uppercase tracking-wider">{preset.label}</p>
                                <p className={`text-[11px] mt-1 leading-snug ${active ? 'opacity-80' : 'text-zinc-500'}`}>
                                    {preset.desc}
                                </p>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Aperçu miniature 12 colonnes */}
            <div className="hidden sm:block p-4 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                    <span className="flex items-center gap-1.5 font-bold">
                        <LayoutGrid size={12} /> Aperçu en direct (Grille 12 colonnes)
                    </span>
                    <span>{visibleWidgets.length} / {layout.length} actif{visibleWidgets.length > 1 ? 's' : ''}</span>
                </div>

                {visibleWidgets.length === 0 ? (
                    <div className="py-4 text-center text-xs font-mono text-zinc-400 border border-dashed border-zinc-300 dark:border-zinc-800 rounded-lg">
                        Tous les widgets sont masqués. Activez-en au moins un ci-dessous.
                    </div>
                ) : (
                    <div className="grid grid-cols-12 gap-1.5">
                        {visibleWidgets.map(w => {
                            const def = WIDGET_DEF_MAP[w.id];
                            if (!def) return null;
                            const spanClass = {
                                4: 'col-span-4',
                                6: 'col-span-6',
                                8: 'col-span-8',
                                12: 'col-span-12',
                            }[w.span] || 'col-span-4';

                            return (
                                <div
                                    key={w.id}
                                    className={`${spanClass} px-2.5 py-2 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 min-w-0`}
                                >
                                    <span className="text-[10px] font-mono font-bold text-zinc-800 dark:text-zinc-200 truncate">
                                        {def.label}
                                    </span>
                                    <span className="text-[9px] font-mono text-zinc-400 shrink-0">
                                        {SPAN_LABELS[w.span]}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Liste ordonnée des widgets (Drag & Drop + Flèches + Taille + Densité + Visibilité) */}
            <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                    <span className="font-bold flex items-center gap-1.5">
                        <Columns3 size={12} /> Ordre, Largeur &amp; Densité des Widgets
                    </span>
                    <span className="hidden md:inline text-[10px]">Glissez-déposez ou utilisez les flèches</span>
                </div>

                <div className="space-y-2">
                    {layout.map((item, idx) => {
                        const def = WIDGET_DEF_MAP[item.id];
                        if (!def) return null;
                        const isDragging = draggedId === item.id;
                        const isOver = dragOverId === item.id && draggedId !== item.id;

                        return (
                            <div
                                key={item.id}
                                draggable
                                onDragStart={(e) => {
                                    setDraggedId(item.id);
                                    e.dataTransfer.effectAllowed = 'move';
                                }}
                                onDragOver={(e) => {
                                    e.preventDefault();
                                    if (dragOverId !== item.id) setDragOverId(item.id);
                                }}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    handleDrop(item.id);
                                }}
                                onDragEnd={() => {
                                    setDraggedId(null);
                                    setDragOverId(null);
                                }}
                                className={`p-3.5 rounded-xl border transition-all flex flex-col xl:flex-row xl:items-center justify-between gap-3 ${
                                    isDragging
                                        ? 'opacity-50 border-zinc-400 dark:border-zinc-600 bg-zinc-100 dark:bg-[#09090b]'
                                        : isOver
                                            ? 'border-zinc-900 dark:border-white ring-1 ring-zinc-900 dark:ring-white bg-zinc-50 dark:bg-[#09090b]'
                                            : item.visible
                                                ? 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800'
                                                : 'bg-zinc-50/50 dark:bg-[#09090b]/50 border-zinc-200/70 dark:border-zinc-800/60 opacity-65'
                                }`}
                            >
                                {/* Poignée + Nom + Description */}
                                <div className="flex items-center gap-3 min-w-0">
                                    <div
                                        className="cursor-grab active:cursor-grabbing text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 p-1 shrink-0"
                                        title="Glisser pour réordonner"
                                    >
                                        <GripVertical size={16} />
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                        <button
                                            type="button"
                                            disabled={idx === 0}
                                            onClick={() => moveItem(idx, -1)}
                                            className="p-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-zinc-500 hover:text-zinc-900 dark:hover:text-white disabled:opacity-30"
                                            title="Monter"
                                        >
                                            <ChevronUp size={13} />
                                        </button>
                                        <button
                                            type="button"
                                            disabled={idx === layout.length - 1}
                                            onClick={() => moveItem(idx, 1)}
                                            className="p-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-zinc-500 hover:text-zinc-900 dark:hover:text-white disabled:opacity-30"
                                            title="Descendre"
                                        >
                                            <ChevronDown size={13} />
                                        </button>
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] font-mono text-zinc-400">#{idx + 1}</span>
                                            <p className="text-sm font-bold text-zinc-900 dark:text-white truncate">{def.label}</p>
                                        </div>
                                        <p className="text-xs text-zinc-500 truncate">{def.desc}</p>
                                    </div>
                                </div>

                                {/* Contrôles Largeur + Densité + Visibilité */}
                                <div className="flex flex-wrap items-center gap-2 shrink-0 pl-8 xl:pl-0">
                                    {/* Largeur */}
                                    <div className="flex items-center gap-0.5 bg-white dark:bg-[#111113] p-0.5 rounded-lg border border-zinc-200 dark:border-zinc-800 font-mono text-[10px]">
                                        {def.allowedSpans.map(sp => (
                                            <button
                                                key={sp}
                                                type="button"
                                                disabled={!item.visible}
                                                onClick={() => updateWidget(item.id, { span: sp })}
                                                className={`px-2 py-1 rounded font-bold transition-colors disabled:opacity-40 ${
                                                    item.span === sp
                                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]'
                                                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                                }`}
                                                title={`Largeur ${SPAN_LABELS[sp]} (${COL_SPAN_CLASSES[sp]})`}
                                            >
                                                {SPAN_LABELS[sp]}
                                            </button>
                                        ))}
                                    </div>

                                    {/* Densité */}
                                    <div className="flex items-center gap-0.5 bg-white dark:bg-[#111113] p-0.5 rounded-lg border border-zinc-200 dark:border-zinc-800 font-mono text-[10px]">
                                        {DENSITY_OPTIONS.map(dOpt => (
                                            <button
                                                key={dOpt.id}
                                                type="button"
                                                disabled={!item.visible}
                                                onClick={() => updateWidget(item.id, { density: dOpt.id })}
                                                className={`px-2 py-1 rounded font-bold transition-colors disabled:opacity-40 ${
                                                    item.density === dOpt.id
                                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]'
                                                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                                }`}
                                            >
                                                {dOpt.label}
                                            </button>
                                        ))}
                                    </div>

                                    {/* Afficher / Masquer */}
                                    <button
                                        type="button"
                                        onClick={() => updateWidget(item.id, { visible: !item.visible })}
                                        className={`px-2.5 py-1.5 rounded-lg border text-[10px] font-mono font-bold uppercase flex items-center gap-1.5 transition-colors ${
                                            item.visible
                                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                                : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                        }`}
                                        title={item.visible ? 'Masquer ce widget' : 'Afficher ce widget'}
                                    >
                                        {item.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                                        {item.visible ? 'Actif' : 'Masqué'}
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
