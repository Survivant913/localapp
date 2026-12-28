import { useEffect, useRef } from 'react';
import { X, Maximize2, Lock } from 'lucide-react';
import { getWhiteboardColor, WHITEBOARD_COLORS } from '../../utils/whiteboardEngine';
import WhiteboardDocBlock from './WhiteboardDocBlock';
import WhiteboardTableBlock from './WhiteboardTableBlock';
import WhiteboardKanbanBlock from './WhiteboardKanbanBlock';
import WhiteboardMatrixBlock from './WhiteboardMatrixBlock';
import WhiteboardTimelineBlock from './WhiteboardTimelineBlock';
import { WhiteboardChecklistBlock, WhiteboardCardBlock } from './WhiteboardExtraBlocks';
import WhiteboardChartBlock from './WhiteboardChartBlock';
import WhiteboardScorecardBlock from './WhiteboardScorecardBlock';
import WhiteboardKpiBlock from './WhiteboardKpiBlock';
import WhiteboardWeekPlannerBlock from './WhiteboardWeekPlannerBlock';
import WhiteboardFunnelBlock from './WhiteboardFunnelBlock';
import WhiteboardProfitBlock from './WhiteboardProfitBlock';
import WhiteboardMoodboardBlock from './WhiteboardMoodboardBlock';

const FOCUS_LABELS = {
    doc: 'Carte Document',
    table: 'Mini-tableur à formules',
    chart: 'Graphique Visuel',
    scorecard: 'Comparatif Pondéré',
    kpi: 'Indicateur KPI',
    planner_week: 'Planning Semaine',
    funnel: 'Tunnel de Conversion',
    profitability: 'Simulateur Rentabilité',
    moodboard: 'Moodboard',
    kanban: 'Tableau Kanban',
    matrix: 'Matrice 2×2',
    timeline: 'Frise Chronologique',
    checklist: 'Checklist',
    card: 'Carte Fiche',
    sticky: 'Post-it',
    text: 'Bloc Texte',
};

export default function WhiteboardFocusModal({
    el,
    allElements = [],
    canEdit,
    remoteEditor,
    onUpdateElement,
    onClose,
}) {
    const backdropDownRef = useRef(false);

    useEffect(() => {
        if (!el) return undefined;
        const onKey = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                onClose?.();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [el, onClose]);

    if (!el) return null;
    const color = getWhiteboardColor(el.color);
    const isLocked = Boolean(el.locked) || !canEdit;
    const label = FOCUS_LABELS[el.type] || 'Focus';

    const renderFocusedBody = () => {
        if (el.type === 'doc') {
            return (
                <WhiteboardDocBlock
                    el={el}
                    canEdit={canEdit}
                    isFocusMode
                    onUpdateElement={onUpdateElement}
                />
            );
        }
        if (el.type === 'table') {
            return (
                <WhiteboardTableBlock
                    el={el}
                    canEdit={canEdit}
                    isFocusMode
                    onUpdateElement={onUpdateElement}
                />
            );
        }
        if (el.type === 'kanban') {
            return (
                <WhiteboardKanbanBlock
                    el={el}
                    canEdit={canEdit}
                    isFocusMode
                    onUpdateElement={onUpdateElement}
                />
            );
        }
        if (el.type === 'matrix') {
            return (
                <WhiteboardMatrixBlock
                    el={el}
                    canEdit={canEdit}
                    isFocusMode
                    onUpdateElement={onUpdateElement}
                />
            );
        }
        if (el.type === 'timeline') {
            return (
                <WhiteboardTimelineBlock
                    el={el}
                    canEdit={canEdit}
                    isFocusMode
                    onUpdateElement={onUpdateElement}
                />
            );
        }
        if (el.type === 'checklist') {
            return (
                <WhiteboardChecklistBlock
                    el={el}
                    canEdit={canEdit}
                    isFocusMode
                    onUpdateElement={onUpdateElement}
                />
            );
        }
        if (el.type === 'card') {
            return (
                <WhiteboardCardBlock
                    el={el}
                    canEdit={canEdit}
                    isFocusMode
                    onUpdateElement={onUpdateElement}
                />
            );
        }
        if (el.type === 'chart') {
            return (
                <WhiteboardChartBlock
                    el={el}
                    canEdit={canEdit}
                    isFocusMode
                    allElements={allElements}
                    onUpdateElement={onUpdateElement}
                />
            );
        }
        if (el.type === 'scorecard') {
            return (
                <WhiteboardScorecardBlock
                    el={el}
                    canEdit={canEdit}
                    isFocusMode
                    onUpdateElement={onUpdateElement}
                />
            );
        }
        if (el.type === 'kpi') {
            return (
                <WhiteboardKpiBlock
                    el={el}
                    canEdit={canEdit}
                    isFocusMode
                    allElements={allElements}
                    onUpdateElement={onUpdateElement}
                />
            );
        }
        if (el.type === 'planner_week') {
            return (
                <WhiteboardWeekPlannerBlock
                    el={el}
                    canEdit={canEdit}
                    isFocusMode
                    onUpdateElement={onUpdateElement}
                />
            );
        }
        if (el.type === 'funnel') {
            return (
                <WhiteboardFunnelBlock
                    el={el}
                    canEdit={canEdit}
                    isFocusMode
                    onUpdateElement={onUpdateElement}
                />
            );
        }
        if (el.type === 'profitability') {
            return (
                <WhiteboardProfitBlock
                    el={el}
                    canEdit={canEdit}
                    isFocusMode
                    allElements={allElements}
                    onUpdateElement={onUpdateElement}
                />
            );
        }
        if (el.type === 'moodboard') {
            return (
                <WhiteboardMoodboardBlock
                    el={el}
                    canEdit={canEdit}
                    isFocusMode
                    onUpdateElement={onUpdateElement}
                />
            );
        }

        return (
            <div className={`w-full h-full rounded-xl border-2 ${el.type === 'sticky' ? `${color.stickyBorder} ${color.stickyBg}` : `${color.cardBorder} ${color.cardBg}`} p-6 flex flex-col gap-3`}>
                {el.title !== undefined && (
                    <input
                        type="text"
                        value={el.title || ''}
                        disabled={isLocked}
                        onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                        placeholder="Titre..."
                        className="bg-transparent outline-none text-lg font-bold text-zinc-900 dark:text-white border-b border-black/10 dark:border-white/10 pb-2"
                    />
                )}
                <textarea
                    autoFocus={!isLocked}
                    value={el.text || ''}
                    disabled={isLocked}
                    onChange={(e) => onUpdateElement(el.id, { text: e.target.value })}
                    placeholder="Écrire sans distraction..."
                    className="flex-1 w-full bg-transparent resize-none outline-none text-base text-zinc-900 dark:text-zinc-100 leading-relaxed custom-scrollbar"
                />
            </div>
        );
    };

    return (
        <div
            onPointerDown={(e) => {
                e.stopPropagation();
                backdropDownRef.current = e.target === e.currentTarget;
            }}
            onClick={(e) => {
                e.stopPropagation();
                if (backdropDownRef.current && e.target === e.currentTarget) {
                    onClose?.();
                }
                backdropDownRef.current = false;
            }}
            onWheel={(e) => e.stopPropagation()}
            className="fixed inset-0 z-[130] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 md:p-8 animate-in fade-in duration-150"
        >
            <div
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-5xl h-[84vh] bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
            >
                <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color.swatch }} />
                        <Maximize2 size={14} className="text-zinc-500 shrink-0" />
                        <span className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-800 dark:text-zinc-200 truncate">
                            Mode Focus · {label}
                        </span>
                        {isLocked && (
                            <span className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[10px] font-mono text-zinc-500 flex items-center gap-1">
                                <Lock size={10} /> Lecture seule
                            </span>
                        )}
                        {remoteEditor && (
                            <span
                                className="px-2 py-0.5 rounded text-[10px] font-mono font-bold text-white"
                                style={{ backgroundColor: remoteEditor.color || '#3b82f6' }}
                            >
                                {remoteEditor.name} édite aussi
                            </span>
                        )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        {!isLocked && (
                            <div className="hidden sm:flex items-center gap-1 pr-2 border-r border-zinc-200 dark:border-zinc-800">
                                {WHITEBOARD_COLORS.map((c) => (
                                    <button
                                        key={c.id}
                                        type="button"
                                        onClick={() => onUpdateElement(el.id, { color: c.id })}
                                        className={`w-3.5 h-3.5 rounded-full border transition-transform hover:scale-125 ${
                                            el.color === c.id ? 'ring-2 ring-zinc-900 dark:ring-white scale-110' : 'border-black/20'
                                        }`}
                                        style={{ backgroundColor: c.swatch }}
                                        title={c.label}
                                    />
                                ))}
                            </div>
                        )}
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-3 py-1.5 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-black text-xs font-mono font-bold hover:opacity-90 flex items-center gap-1.5"
                        >
                            <X size={13} /> Quitter Focus
                        </button>
                    </div>
                </div>

                <div className="flex-1 min-h-0 p-4 md:p-5 overflow-hidden">
                    {renderFocusedBody()}
                </div>
            </div>
        </div>
    );
}
