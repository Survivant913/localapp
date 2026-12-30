import { memo, useCallback } from 'react';
import {
    Lock, Plus, ChevronDown, ChevronRight, ExternalLink, Image as ImageIcon,
    CheckCircle2, RotateCcw, AlertTriangle, HelpCircle, Zap, Ban, Maximize2
} from 'lucide-react';
import { getWhiteboardColor, pointsToSmoothSvgPath } from '../../utils/whiteboardEngine';
import WhiteboardTableBlock from './WhiteboardTableBlock';
import { WhiteboardChecklistBlock, WhiteboardCardBlock } from './WhiteboardExtraBlocks';
import WhiteboardKanbanBlock from './WhiteboardKanbanBlock';
import WhiteboardCommentPin from './WhiteboardCommentPin';
import WhiteboardPortalBlock from './WhiteboardPortalBlock';
import WhiteboardMatrixBlock from './WhiteboardMatrixBlock';
import WhiteboardTimelineBlock from './WhiteboardTimelineBlock';
import WhiteboardDocBlock from './WhiteboardDocBlock';
import WhiteboardChartBlock from './WhiteboardChartBlock';
import WhiteboardScorecardBlock from './WhiteboardScorecardBlock';
import WhiteboardKpiBlock from './WhiteboardKpiBlock';
import WhiteboardWeekPlannerBlock from './WhiteboardWeekPlannerBlock';
import WhiteboardFunnelBlock from './WhiteboardFunnelBlock';
import WhiteboardProfitBlock from './WhiteboardProfitBlock';
import WhiteboardMoodboardBlock from './WhiteboardMoodboardBlock';
import WhiteboardBookmarksBlock from './WhiteboardBookmarksBlock';
import WhiteboardNotebookBlock from './WhiteboardNotebookBlock';

const FOCUSABLE_TYPES = new Set([
    'doc', 'notebook', 'table', 'kanban', 'matrix', 'timeline', 'checklist', 'card',
    'sticky', 'text', 'chart', 'scorecard', 'kpi', 'planner_week',
    'funnel', 'profitability', 'moodboard', 'bookmarks',
]);

const STAMP_ICON_MAP = {
    'VALIDÉ': CheckCircle2,
    'À REVOIR': RotateCcw,
    'URGENT': AlertTriangle,
    'QUESTION': HelpCircle,
    'IDÉE CLÉ': Zap,
    'BLOQUÉ': Ban,
};

const sanitizeHttpUrl = (raw) => {
    const str = String(raw || '').trim();
    if (!str) return null;
    try {
        const parsed = new URL(str.startsWith('http://') || str.startsWith('https://') ? str : `https://${str}`);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
    } catch {
        return null;
    }
};

const extractDomainLabel = (raw) => {
    const safe = sanitizeHttpUrl(raw);
    if (!safe) return 'Lien web';
    try {
        return new URL(safe).hostname.replace(/^www\./, '');
    } catch {
        return 'Lien web';
    }
};

const TEXT_SIZE_CLASSES = {
    sm: 'text-xs',
    md: 'text-sm',
    lg: 'text-base',
    xl: 'text-xl font-bold',
};

const TEXT_ALIGN_CLASSES = {
    left: 'text-left',
    center: 'text-center',
    right: 'text-right',
};

const HANDLES = [
    { id: 'nw', cursor: 'nwse-resize', style: { top: -6, left: -6 } },
    { id: 'n', cursor: 'ns-resize', style: { top: -5, left: '50%', transform: 'translateX(-50%)' } },
    { id: 'ne', cursor: 'nesw-resize', style: { top: -6, right: -6 } },
    { id: 'e', cursor: 'ew-resize', style: { top: '50%', right: -5, transform: 'translateY(-50%)' } },
    { id: 'se', cursor: 'nwse-resize', style: { bottom: -6, right: -6 } },
    { id: 's', cursor: 'ns-resize', style: { bottom: -5, left: '50%', transform: 'translateX(-50%)' } },
    { id: 'sw', cursor: 'nesw-resize', style: { bottom: -6, left: -6 } },
    { id: 'w', cursor: 'ew-resize', style: { top: '50%', left: -5, transform: 'translateY(-50%)' } },
];

const CORNER_HANDLES = HANDLES.filter((h) => h.id.length === 2);

const ANCHORS = [
    { id: 'top', style: { top: -20, left: '50%', transform: 'translateX(-50%)' } },
    { id: 'right', style: { top: '50%', right: -20, transform: 'translateY(-50%)' } },
    { id: 'bottom', style: { bottom: -20, left: '50%', transform: 'translateX(-50%)' } },
    { id: 'left', style: { top: '50%', left: -20, transform: 'translateY(-50%)' } },
];

function WhiteboardElementCard({
    el,
    allElements = [],
    isSelected,
    isSearchHighlight = false,
    isFramePassThrough = false,
    allowFrameHeader = false,
    isEditing,
    canEdit,
    showAnchors,
    highlightedAnchor,
    currentUserEmail,
    remoteEditor,
    onPointerDown,
    onSelectCapture,
    onContextMenu,
    onDoubleClick,
    onStartResize,
    onStartConnector,
    onUpdateElement,
    onDeleteElement,
    onFinishEdit,
    isCommentOpen,
    onToggleCommentOpen,
    onCloseComment,
    portalItemCount,
    portalActivePeers,
    onOpenPortal,
    onSplitPortal,
    onOpenFocus,
    onAddMindmapChild,
    onToggleMindmapCollapse,
    mindmapHasChildren,
    mindmapCollapsedCount,
}) {
    const color = getWhiteboardColor(el.color);

    const stopPropagation = (e) => e.stopPropagation();
    const handleSelectChild = useCallback(() => {
        onSelectCapture?.(el);
    }, [onSelectCapture, el]);

    const renderContent = () => {
        if (el.type === 'frame') {
            return (
                <div
                    className={`w-full h-full rounded-2xl border-2 border-dashed ${color.cardBorder} relative transition-shadow`}
                    style={{ backgroundColor: color.fill }}
                >
                    <div
                        style={{ pointerEvents: allowFrameHeader ? 'auto' : 'none' }}
                        className="absolute -top-7 left-0 flex items-center gap-1.5 px-2.5 py-1 rounded-t-lg border border-b-0 border-zinc-300 dark:border-zinc-700 bg-white/90 dark:bg-[#141417]/95 backdrop-blur-sm shadow-sm max-w-full"
                        onDoubleClick={(e) => {
                            e.stopPropagation();
                            if (canEdit && !el.locked) onDoubleClick?.(el.id);
                        }}
                    >
                        {isEditing ? (
                            <input
                                type="text"
                                autoFocus
                                value={el.title || ''}
                                onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                                onBlur={onFinishEdit}
                                onKeyDown={(e) => {
                                    e.stopPropagation();
                                    if (e.key === 'Enter' || e.key === 'Escape') onFinishEdit();
                                }}
                                onPointerDown={stopPropagation}
                                className="bg-transparent text-xs font-mono font-bold text-zinc-900 dark:text-white outline-none min-w-[120px]"
                            />
                        ) : (
                            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-200 truncate">
                                {el.title || 'Zone sans titre'}
                            </span>
                        )}
                        {el.locked && <Lock size={11} className="text-zinc-400 shrink-0" />}
                    </div>
                </div>
            );
        }

        if (el.type === 'sticky') {
            const sizeCls = TEXT_SIZE_CLASSES[el.fontSize || 'md'] || TEXT_SIZE_CLASSES.md;
            return (
                <div className={`w-full h-full rounded-xl border-2 ${color.stickyBg} ${color.stickyBorder} shadow-md flex flex-col justify-between p-3 select-none`}>
                    <div className="flex-1 min-h-0 flex flex-col">
                        {isEditing ? (
                            <textarea
                                autoFocus
                                value={el.text || ''}
                                onChange={(e) => onUpdateElement(el.id, { text: e.target.value })}
                                onBlur={onFinishEdit}
                                onKeyDown={(e) => {
                                    e.stopPropagation();
                                    if (e.key === 'Escape') onFinishEdit();
                                }}
                                onPointerDown={stopPropagation}
                                placeholder="Écrire une idée..."
                                className={`w-full h-full bg-transparent resize-none outline-none font-medium text-zinc-900 dark:text-zinc-100 placeholder-zinc-500/70 leading-relaxed ${sizeCls}`}
                            />
                        ) : (
                            <div className={`w-full h-full overflow-y-auto custom-scrollbar font-medium text-zinc-900 dark:text-zinc-100 whitespace-pre-wrap break-words leading-relaxed ${sizeCls}`}>
                                {el.text || <span className="text-zinc-500/70 italic text-xs">Double-cliquez pour écrire...</span>}
                            </div>
                        )}
                    </div>

                    <div className="pt-2 mt-1 border-t border-black/10 dark:border-white/10 flex items-center justify-between gap-2 text-[10px] font-mono">
                        <span className="text-zinc-600 dark:text-zinc-400 truncate">
                            {el.authorEmail ? el.authorEmail.split('@')[0] : 'Post-it'}
                        </span>
                    </div>
                </div>
            );
        }

        if (el.type === 'section') {
            const titleCls = el.fontSize === 'md'
                ? 'text-lg font-extrabold'
                : el.fontSize === 'lg'
                    ? 'text-2xl font-extrabold'
                    : 'text-3xl font-black tracking-tight';
            return (
                <div className="w-full h-full flex items-stretch gap-3 px-2 py-1 select-none group/sec">
                    <div
                        className="w-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: color.swatch }}
                    />
                    <div className="flex-1 min-w-0 flex flex-col justify-center gap-1 border-b border-zinc-300/70 dark:border-zinc-800 pb-1.5">
                        {isEditing ? (
                            <div className="flex flex-col gap-1" onPointerDown={stopPropagation}>
                                <input
                                    type="text"
                                    autoFocus
                                    value={el.title || ''}
                                    onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                                    onKeyDown={(e) => {
                                        e.stopPropagation();
                                        if (e.key === 'Enter' || e.key === 'Escape') onFinishEdit();
                                    }}
                                    placeholder="Titre de section..."
                                    className={`w-full bg-transparent outline-none text-zinc-900 dark:text-white ${titleCls}`}
                                />
                                <input
                                    type="text"
                                    value={el.subtitle || ''}
                                    onChange={(e) => onUpdateElement(el.id, { subtitle: e.target.value })}
                                    onBlur={onFinishEdit}
                                    onKeyDown={(e) => {
                                        e.stopPropagation();
                                        if (e.key === 'Enter' || e.key === 'Escape') onFinishEdit();
                                    }}
                                    placeholder="Sous-titre / description (optionnel)..."
                                    className="w-full bg-transparent outline-none text-xs font-mono text-zinc-500 dark:text-zinc-400"
                                />
                            </div>
                        ) : (
                            <>
                                <h2 className={`text-zinc-900 dark:text-white truncate ${titleCls}`}>
                                    {el.title || 'Nouvelle Section'}
                                </h2>
                                {el.subtitle && (
                                    <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 truncate">
                                        {el.subtitle}
                                    </p>
                                )}
                            </>
                        )}
                    </div>
                </div>
            );
        }

        if (el.type === 'text') {
            const isCard = el.variant !== 'plain';
            const sizeCls = TEXT_SIZE_CLASSES[el.fontSize || 'md'] || TEXT_SIZE_CLASSES.md;
            const alignCls = TEXT_ALIGN_CLASSES[el.align || 'left'] || TEXT_ALIGN_CLASSES.left;
            return (
                <div
                    className={`w-full h-full rounded-xl p-3 flex flex-col gap-1.5 select-none ${
                        isCard
                            ? `${color.cardBg} border ${color.cardBorder} shadow-sm`
                            : 'bg-transparent border border-transparent hover:border-zinc-300/60 dark:hover:border-zinc-700/60'
                    }`}
                >
                    {isEditing ? (
                        <div className="flex flex-col h-full gap-1.5" onPointerDown={stopPropagation}>
                            {isCard && (
                                <input
                                    type="text"
                                    value={el.title || ''}
                                    onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                                    onKeyDown={(e) => {
                                        e.stopPropagation();
                                        if (e.key === 'Escape') onFinishEdit();
                                    }}
                                    placeholder="Titre (optionnel)..."
                                    className={`w-full bg-transparent outline-none text-xs font-mono font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 border-b border-zinc-200 dark:border-zinc-800 pb-1 ${alignCls}`}
                                />
                            )}
                            <textarea
                                autoFocus
                                value={el.text || ''}
                                onChange={(e) => onUpdateElement(el.id, { text: e.target.value })}
                                onBlur={onFinishEdit}
                                onKeyDown={(e) => {
                                    e.stopPropagation();
                                    if (e.key === 'Escape') onFinishEdit();
                                }}
                                placeholder="Saisissez votre texte..."
                                className={`flex-1 w-full bg-transparent resize-none outline-none text-zinc-900 dark:text-zinc-100 leading-relaxed ${sizeCls} ${alignCls}`}
                            />
                        </div>
                    ) : (
                        <div className={`w-full h-full overflow-y-auto custom-scrollbar flex flex-col gap-1 ${alignCls}`}>
                            {isCard && el.title && (
                                <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 border-b border-zinc-200/70 dark:border-zinc-800 pb-1">
                                    {el.title}
                                </div>
                            )}
                            <div className={`whitespace-pre-wrap break-words text-zinc-900 dark:text-zinc-100 leading-relaxed ${sizeCls}`}>
                                {el.text || <span className="text-zinc-400 italic text-xs">Double-cliquez pour éditer...</span>}
                            </div>
                        </div>
                    )}
                </div>
            );
        }

        if (el.type === 'shape') {
            const kind = el.shapeKind || 'rounded';
            const fillMode = el.fillMode || 'soft';
            const dashed = el.borderStyle === 'dashed';
            const w = Math.max(80, Number(el.width || 200));
            const h = Math.max(60, Number(el.height || 120));
            const shapeFill = fillMode === 'solid' ? color.swatch : fillMode === 'transparent' ? 'none' : color.fill;
            const sizeCls = TEXT_SIZE_CLASSES[el.fontSize || 'md'] || TEXT_SIZE_CLASSES.md;
            const txtColorCls = fillMode === 'solid' ? 'text-white' : 'text-zinc-900 dark:text-zinc-100';
            const skew = Math.min(28, Math.round(w * 0.16));
            const cylRy = Math.min(18, Math.max(10, Math.round(h * 0.15)));

            return (
                <div className="w-full h-full relative flex items-center justify-center select-none">
                    <svg className="absolute inset-0 w-full h-full overflow-visible pointer-events-none" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
                        {kind === 'circle' ? (
                            <ellipse
                                cx={w / 2}
                                cy={h / 2}
                                rx={Math.max(10, w / 2 - 2)}
                                ry={Math.max(10, h / 2 - 2)}
                                fill={shapeFill}
                                stroke={color.stroke}
                                strokeWidth={2}
                                strokeDasharray={dashed ? '7 5' : undefined}
                            />
                        ) : kind === 'diamond' ? (
                            <polygon
                                points={`${w / 2},2 ${w - 2},${h / 2} ${w / 2},${h - 2} 2,${h / 2}`}
                                fill={shapeFill}
                                stroke={color.stroke}
                                strokeWidth={2}
                                strokeLinejoin="round"
                                strokeDasharray={dashed ? '7 5' : undefined}
                            />
                        ) : kind === 'triangle' ? (
                            <polygon
                                points={`${w / 2},3 ${w - 3},${h - 3} 3,${h - 3}`}
                                fill={shapeFill}
                                stroke={color.stroke}
                                strokeWidth={2}
                                strokeLinejoin="round"
                                strokeDasharray={dashed ? '7 5' : undefined}
                            />
                        ) : kind === 'parallelogram' ? (
                            <polygon
                                points={`${skew},3 ${w - 3},3 ${w - skew},${h - 3} 3,${h - 3}`}
                                fill={shapeFill}
                                stroke={color.stroke}
                                strokeWidth={2}
                                strokeLinejoin="round"
                                strokeDasharray={dashed ? '7 5' : undefined}
                            />
                        ) : kind === 'cylinder' ? (
                            <>
                                <path
                                    d={`M 3 ${cylRy + 2} L 3 ${h - cylRy - 2} A ${Math.max(10, w / 2 - 3)} ${cylRy} 0 0 0 ${w - 3} ${h - cylRy - 2} L ${w - 3} ${cylRy + 2} Z`}
                                    fill={shapeFill}
                                    stroke={color.stroke}
                                    strokeWidth={2}
                                    strokeLinejoin="round"
                                    strokeDasharray={dashed ? '7 5' : undefined}
                                />
                                <ellipse
                                    cx={w / 2}
                                    cy={cylRy + 2}
                                    rx={Math.max(10, w / 2 - 3)}
                                    ry={cylRy}
                                    fill={shapeFill}
                                    stroke={color.stroke}
                                    strokeWidth={2}
                                    strokeDasharray={dashed ? '7 5' : undefined}
                                />
                            </>
                        ) : (
                            <rect
                                x={2}
                                y={2}
                                width={Math.max(10, w - 4)}
                                height={Math.max(10, h - 4)}
                                rx={kind === 'rounded' ? 14 : 3}
                                fill={shapeFill}
                                stroke={color.stroke}
                                strokeWidth={2}
                                strokeDasharray={dashed ? '7 5' : undefined}
                            />
                        )}
                    </svg>

                    <div className={`relative z-10 w-full h-full flex items-center justify-center ${kind === 'diamond' || kind === 'triangle' ? 'px-8 py-6' : kind === 'cylinder' ? 'px-4 pt-8 pb-4' : 'px-4 py-3'}`}>
                        {isEditing ? (
                            <textarea
                                autoFocus
                                value={el.text || ''}
                                onChange={(e) => onUpdateElement(el.id, { text: e.target.value })}
                                onBlur={onFinishEdit}
                                onKeyDown={(e) => {
                                    e.stopPropagation();
                                    if (e.key === 'Escape') onFinishEdit();
                                }}
                                onPointerDown={stopPropagation}
                                placeholder="Texte..."
                                className={`w-full h-full bg-transparent resize-none outline-none text-center font-semibold leading-snug pt-2 ${sizeCls} ${txtColorCls}`}
                            />
                        ) : (
                            <div className={`text-center font-semibold whitespace-pre-wrap break-words leading-snug ${sizeCls} ${txtColorCls}`}>
                                {el.text || ''}
                            </div>
                        )}
                    </div>
                </div>
            );
        }

        if (el.type === 'table') {
            return (
                <WhiteboardTableBlock
                    el={el}
                    canEdit={canEdit}
                    onUpdateElement={onUpdateElement}
                    onDeleteElement={onDeleteElement}
                    onSelectElement={handleSelectChild}
                />
            );
        }

        if (el.type === 'checklist') {
            return (
                <WhiteboardChecklistBlock
                    el={el}
                    canEdit={canEdit}
                    onUpdateElement={onUpdateElement}
                    onDeleteElement={onDeleteElement}
                    onSelectElement={handleSelectChild}
                />
            );
        }

        if (el.type === 'card' || el.type === 'code') {
            return (
                <WhiteboardCardBlock
                    el={el}
                    canEdit={canEdit}
                    onUpdateElement={onUpdateElement}
                    onDeleteElement={onDeleteElement}
                    onSelectElement={handleSelectChild}
                />
            );
        }

        if (el.type === 'kanban') {
            return (
                <WhiteboardKanbanBlock
                    el={el}
                    canEdit={canEdit}
                    onUpdateElement={onUpdateElement}
                    onDeleteElement={onDeleteElement}
                    onSelectElement={handleSelectChild}
                />
            );
        }

        if (el.type === 'stamp') {
            const StampIco = STAMP_ICON_MAP[el.stampKind] || CheckCircle2;
            return (
                <div
                    className={`w-full h-full rounded-full border-2 px-3.5 py-1.5 flex items-center justify-center gap-2 shadow-md select-none ${color.cardBg}`}
                    style={{ borderColor: color.stroke, backgroundColor: color.fill }}
                >
                    <StampIco size={15} style={{ color: color.swatch }} className="shrink-0" />
                    {isEditing ? (
                        <input
                            type="text"
                            autoFocus
                            value={el.label ?? el.stampKind ?? ''}
                            onChange={(e) => onUpdateElement(el.id, { label: e.target.value })}
                            onBlur={onFinishEdit}
                            onKeyDown={(e) => {
                                e.stopPropagation();
                                if (e.key === 'Enter' || e.key === 'Escape') onFinishEdit();
                            }}
                            onPointerDown={stopPropagation}
                            className="bg-transparent outline-none text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white w-full text-center"
                        />
                    ) : (
                        <span className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white truncate">
                            {el.label || el.stampKind || 'VALIDÉ'}
                        </span>
                    )}
                </div>
            );
        }

        if (el.type === 'comment') {
            return (
                <WhiteboardCommentPin
                    el={el}
                    canEdit={canEdit}
                    currentUserEmail={currentUserEmail}
                    isOpen={Boolean(isCommentOpen)}
                    onToggleOpen={onToggleCommentOpen}
                    onClose={onCloseComment}
                    onUpdateElement={onUpdateElement}
                    onDeleteElement={onDeleteElement}
                    onSelectElement={handleSelectChild}
                />
            );
        }

        if (el.type === 'portal') {
            return (
                <WhiteboardPortalBlock
                    el={el}
                    canEdit={canEdit}
                    itemCount={portalItemCount || 0}
                    activePeersInPortal={portalActivePeers || []}
                    onUpdateElement={onUpdateElement}
                    onDeleteElement={onDeleteElement}
                    onSelectElement={handleSelectChild}
                    onOpenPortal={onOpenPortal}
                    onSplitPortal={onSplitPortal}
                />
            );
        }

        if (el.type === 'matrix') {
            return (
                <WhiteboardMatrixBlock
                    el={el}
                    canEdit={canEdit}
                    onUpdateElement={onUpdateElement}
                    onDeleteElement={onDeleteElement}
                    onSelectElement={handleSelectChild}
                />
            );
        }

        if (el.type === 'timeline') {
            return (
                <WhiteboardTimelineBlock
                    el={el}
                    canEdit={canEdit}
                    onUpdateElement={onUpdateElement}
                    onDeleteElement={onDeleteElement}
                    onSelectElement={handleSelectChild}
                />
            );
        }

        if (el.type === 'doc') {
            return (
                <WhiteboardDocBlock
                    el={el}
                    canEdit={canEdit}
                    onUpdateElement={onUpdateElement}
                    onDeleteElement={onDeleteElement}
                    onSelectElement={handleSelectChild}
                />
            );
        }

        if (el.type === 'notebook') {
            return (
                <WhiteboardNotebookBlock
                    el={el}
                    canEdit={canEdit}
                    onUpdateElement={onUpdateElement}
                    onDeleteElement={onDeleteElement}
                    onSelectElement={handleSelectChild}
                    onOpenFocus={onOpenFocus}
                />
            );
        }

        if (el.type === 'chart') {
            return (
                <WhiteboardChartBlock
                    el={el}
                    canEdit={canEdit}
                    allElements={allElements}
                    onUpdateElement={onUpdateElement}
                    onDeleteElement={onDeleteElement}
                    onSelectElement={handleSelectChild}
                />
            );
        }

        if (el.type === 'scorecard') {
            return (
                <WhiteboardScorecardBlock
                    el={el}
                    canEdit={canEdit}
                    onUpdateElement={onUpdateElement}
                    onDeleteElement={onDeleteElement}
                    onSelectElement={handleSelectChild}
                />
            );
        }

        if (el.type === 'kpi') {
            return (
                <WhiteboardKpiBlock
                    el={el}
                    canEdit={canEdit}
                    allElements={allElements}
                    onUpdateElement={onUpdateElement}
                    onDeleteElement={onDeleteElement}
                    onSelectElement={handleSelectChild}
                />
            );
        }

        if (el.type === 'planner_week') {
            return (
                <WhiteboardWeekPlannerBlock
                    el={el}
                    canEdit={canEdit}
                    onUpdateElement={onUpdateElement}
                    onDeleteElement={onDeleteElement}
                    onSelectElement={handleSelectChild}
                />
            );
        }

        if (el.type === 'funnel') {
            return (
                <WhiteboardFunnelBlock
                    el={el}
                    canEdit={canEdit}
                    onUpdateElement={onUpdateElement}
                    onDeleteElement={onDeleteElement}
                    onSelectElement={handleSelectChild}
                />
            );
        }

        if (el.type === 'profitability') {
            return (
                <WhiteboardProfitBlock
                    el={el}
                    canEdit={canEdit}
                    allElements={allElements}
                    onUpdateElement={onUpdateElement}
                    onDeleteElement={onDeleteElement}
                    onSelectElement={handleSelectChild}
                />
            );
        }

        if (el.type === 'moodboard') {
            return (
                <WhiteboardMoodboardBlock
                    el={el}
                    canEdit={canEdit}
                    onUpdateElement={onUpdateElement}
                    onDeleteElement={onDeleteElement}
                    onSelectElement={handleSelectChild}
                />
            );
        }

        if (el.type === 'bookmarks') {
            return (
                <WhiteboardBookmarksBlock
                    el={el}
                    canEdit={canEdit}
                    onUpdateElement={onUpdateElement}
                    onDeleteElement={onDeleteElement}
                    onSelectElement={handleSelectChild}
                />
            );
        }

        if (el.type === 'mindmap_node') {
            const isRoot = Boolean(el.isRoot || !el.parentId);
            return (
                <div
                    className={`w-full h-full rounded-2xl border-2 px-3 py-2 flex items-center justify-center relative shadow-md select-none ${
                        isRoot ? 'bg-zinc-900 dark:bg-white text-white dark:text-black' : `${color.cardBg} text-zinc-900 dark:text-zinc-100`
                    }`}
                    style={!isRoot ? { borderColor: color.stroke } : { borderColor: color.swatch }}
                >
                    {isEditing ? (
                        <textarea
                            autoFocus
                            value={el.text || ''}
                            onChange={(e) => onUpdateElement(el.id, { text: e.target.value })}
                            onBlur={onFinishEdit}
                            onKeyDown={(e) => {
                                e.stopPropagation();
                                if (e.key === 'Escape') onFinishEdit();
                                if (e.key === 'Tab') {
                                    e.preventDefault();
                                    onFinishEdit();
                                    onAddMindmapChild?.(el, 'right');
                                }
                            }}
                            onPointerDown={stopPropagation}
                            placeholder="Branche..."
                            className={`w-full h-full bg-transparent resize-none outline-none text-center text-xs font-bold leading-snug pt-2 ${
                                isRoot ? 'text-white dark:text-black placeholder-zinc-400' : 'text-zinc-900 dark:text-zinc-100'
                            }`}
                        />
                    ) : (
                        <div className={`text-center text-xs font-bold whitespace-pre-wrap break-words leading-snug ${isRoot ? 'text-sm' : ''}`}>
                            {el.text || 'Branche'}
                        </div>
                    )}

                    {/* Bouton Replier / Déplier la branche */}
                    {(mindmapHasChildren || mindmapCollapsedCount > 0) && (
                        <button
                            type="button"
                            onPointerDown={stopPropagation}
                            onClick={(e) => {
                                e.stopPropagation();
                                onToggleMindmapCollapse?.(el.id);
                            }}
                            disabled={!canEdit}
                            className="absolute -bottom-4 right-7 px-2 py-0.5 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-black border border-zinc-700 dark:border-zinc-300 text-[9px] font-mono font-bold shadow flex items-center gap-0.5 z-40"
                            title={el.collapsed ? 'Déplier la branche' : 'Replier les enfants'}
                        >
                            {el.collapsed ? <ChevronRight size={10} /> : <ChevronDown size={10} />}
                            {el.collapsed && mindmapCollapsedCount > 0 && <span>+{mindmapCollapsedCount}</span>}
                        </button>
                    )}

                    {/* Boutons + rapides pour ramifier la Mindmap (éloignés des coins et masqués en mode Connecteur) */}
                    {canEdit && !el.locked && !isEditing && !showAnchors && (
                        <>
                            {[
                                { dir: 'right', pos: { top: '50%', right: -38, transform: 'translateY(-50%)' }, label: 'Ajouter enfant à droite' },
                                { dir: 'bottom', pos: { bottom: -38, left: '50%', transform: 'translateX(-50%)' }, label: 'Ajouter enfant en bas' },
                                { dir: 'left', pos: { top: '50%', left: -38, transform: 'translateY(-50%)' }, label: 'Ajouter enfant à gauche' },
                                { dir: 'top', pos: { top: -38, left: '50%', transform: 'translateX(-50%)' }, label: 'Ajouter enfant en haut' },
                            ].map((btn) => (
                                <button
                                    key={btn.dir}
                                    type="button"
                                    onPointerDown={stopPropagation}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onAddMindmapChild?.(el, btn.dir);
                                    }}
                                    style={btn.pos}
                                    title={btn.label}
                                    className={`absolute w-6 h-6 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-black border-2 border-white dark:border-zinc-900 shadow-lg flex items-center justify-center transition-all hover:scale-115 z-40 ${
                                        isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-95'
                                    }`}
                                >
                                    <Plus size={13} strokeWidth={2.5} />
                                </button>
                            ))}
                        </>
                    )}
                </div>
            );
        }

        if (el.type === 'image') {
            return (
                <div className={`w-full h-full rounded-xl border-2 ${color.cardBorder} bg-white dark:bg-[#141417] shadow-md overflow-hidden flex flex-col select-none`}>
                    <div className="flex-1 min-h-0 bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center overflow-hidden">
                        {el.src ? (
                            <img
                                src={el.src}
                                alt={el.caption || 'Image tableau'}
                                draggable={false}
                                className="w-full h-full object-contain pointer-events-none"
                            />
                        ) : (
                            <div className="text-zinc-400 flex flex-col items-center gap-1 text-xs font-mono">
                                <ImageIcon size={22} />
                                <span>Image vide</span>
                            </div>
                        )}
                    </div>
                    {(isEditing || el.caption) && (
                        <div className="px-2.5 py-1.5 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141417]">
                            {isEditing ? (
                                <input
                                    type="text"
                                    autoFocus
                                    value={el.caption || ''}
                                    onChange={(e) => onUpdateElement(el.id, { caption: e.target.value })}
                                    onBlur={onFinishEdit}
                                    onKeyDown={(e) => {
                                        e.stopPropagation();
                                        if (e.key === 'Enter' || e.key === 'Escape') onFinishEdit();
                                    }}
                                    onPointerDown={stopPropagation}
                                    placeholder="Légende..."
                                    className="w-full bg-transparent outline-none text-[11px] font-mono text-zinc-800 dark:text-zinc-200"
                                />
                            ) : (
                                <p className="text-[11px] font-mono text-zinc-600 dark:text-zinc-400 truncate">{el.caption}</p>
                            )}
                        </div>
                    )}
                </div>
            );
        }

        if (el.type === 'link') {
            const safeHref = sanitizeHttpUrl(el.url);
            const domain = extractDomainLabel(el.url);
            return (
                <div className={`w-full h-full rounded-xl border-2 ${color.cardBorder} ${color.cardBg} shadow-md p-3 flex flex-col justify-between gap-1.5 select-none`}>
                    <div className="flex items-start justify-between gap-2 min-w-0">
                        <div className="min-w-0 flex-1">
                            <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-zinc-500 block truncate">
                                {domain}
                            </span>
                            {isEditing ? (
                                <input
                                    type="text"
                                    autoFocus
                                    value={el.title || ''}
                                    onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                                    onKeyDown={(e) => {
                                        e.stopPropagation();
                                        if (e.key === 'Escape') onFinishEdit();
                                    }}
                                    onPointerDown={stopPropagation}
                                    placeholder="Titre du lien..."
                                    className="w-full bg-transparent outline-none text-xs font-bold text-zinc-900 dark:text-white border-b border-zinc-300 dark:border-zinc-700 pb-0.5 mt-0.5"
                                />
                            ) : (
                                <h4 className="text-xs font-bold text-zinc-900 dark:text-white truncate mt-0.5">
                                    {el.title || domain}
                                </h4>
                            )}
                        </div>

                        {safeHref && (
                            <a
                                href={safeHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                onPointerDown={stopPropagation}
                                onClick={stopPropagation}
                                className="p-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black shrink-0 hover:opacity-85 transition-opacity"
                                title={safeHref}
                            >
                                <ExternalLink size={12} />
                            </a>
                        )}
                    </div>

                    {isEditing ? (
                        <div className="space-y-1" onPointerDown={stopPropagation}>
                            <input
                                type="text"
                                value={el.url || ''}
                                onChange={(e) => onUpdateElement(el.id, { url: e.target.value })}
                                onKeyDown={(e) => {
                                    e.stopPropagation();
                                    if (e.key === 'Escape') onFinishEdit();
                                }}
                                placeholder="https://..."
                                className="w-full bg-transparent outline-none text-[10px] font-mono text-blue-600 dark:text-blue-400"
                            />
                            <input
                                type="text"
                                value={el.note || ''}
                                onChange={(e) => onUpdateElement(el.id, { note: e.target.value })}
                                onBlur={onFinishEdit}
                                onKeyDown={(e) => {
                                    e.stopPropagation();
                                    if (e.key === 'Enter' || e.key === 'Escape') onFinishEdit();
                                }}
                                placeholder="Note courte..."
                                className="w-full bg-transparent outline-none text-[11px] text-zinc-700 dark:text-zinc-300"
                            />
                        </div>
                    ) : (
                        safeHref ? (
                            <a
                                href={safeHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                onPointerDown={stopPropagation}
                                onClick={stopPropagation}
                                className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline truncate block"
                                title={`Ouvrir ${safeHref}`}
                            >
                                {el.note || el.url || domain}
                            </a>
                        ) : (
                            <p className="text-[11px] text-zinc-600 dark:text-zinc-400 truncate">
                                {el.note || el.url || 'Double-cliquez pour configurer le lien'}
                            </p>
                        )
                    )}
                </div>
            );
        }

        if (el.type === 'path') {
            const baseW = Math.max(10, Number(el.baseWidth || el.width || 40));
            const baseH = Math.max(10, Number(el.baseHeight || el.height || 40));
            const d = pointsToSmoothSvgPath(el.points);
            const isHi = el.mode === 'highlighter';
            const sw = Number(el.strokeWidth || (isHi ? 18 : 3.5));

            return (
                <svg
                    className="w-full h-full overflow-visible"
                    viewBox={`0 0 ${baseW} ${baseH}`}
                    preserveAspectRatio="none"
                >
                    <path
                        d={d}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={Math.max(16, sw + 10)}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                        style={{ pointerEvents: 'stroke' }}
                    />
                    <path
                        d={d}
                        fill="none"
                        stroke={color.swatch}
                        strokeOpacity={isHi ? 0.36 : 1}
                        strokeWidth={sw}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                        style={{ pointerEvents: 'none' }}
                    />
                </svg>
            );
        }

        return null;
    };

    const cardPointerEvents =
        el.type === 'path' && !isSelected
            ? 'none'
            : el.type === 'frame' && !allowFrameHeader
                ? 'none'
                : isFramePassThrough && !isSelected
                    ? 'none'
                    : 'auto';

    const isUnfoldedNotebook = el.type === 'notebook' && el.collapsed === false;
    const rawZ = Number(el.zIndex) || 10;
    const clampedZ = Math.min(2147483000, Math.max(10, rawZ));
    const cardZ = isCommentOpen
        ? 2147483645
        : isUnfoldedNotebook
            ? 2147483640
            : el.type === 'frame'
                ? 1
                : isSelected
                    ? Math.max(clampedZ, 2147483200)
                    : clampedZ;

    return (
        <div
            data-wb-id={el.id}
            style={{
                position: 'absolute',
                left: el.x,
                top: el.y,
                width: el.width,
                height: el.height,
                pointerEvents: cardPointerEvents,
                zIndex: cardZ,
            }}
            onPointerDownCapture={(e) => {
                if (e.button === 0 && !e.shiftKey) onSelectCapture?.(el);
            }}
            onPointerDown={(e) => onPointerDown(e, el)}
            onContextMenu={(e) => onContextMenu?.(e, el)}
            onDoubleClick={(e) => {
                e.stopPropagation();
                if (canEdit && !el.locked) onDoubleClick?.(el.id);
            }}
            className={`group ${
                el.locked ? 'cursor-default' : (canEdit ? 'cursor-grab active:cursor-grabbing' : 'cursor-default')
            } ${
                isSelected ? 'ring-2 ring-blue-500 ring-offset-2 ring-offset-transparent rounded-xl' : ''
            } ${
                isSearchHighlight ? 'ring-4 ring-amber-400 ring-offset-2 ring-offset-transparent rounded-xl animate-pulse' : ''
            } ${
                remoteEditor ? 'ring-2 rounded-xl' : ''
            }`}
        >
            {remoteEditor && (
                <div
                    className="absolute -top-6 right-0 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold text-white shadow z-50 pointer-events-none"
                    style={{ backgroundColor: remoteEditor.color || '#3b82f6' }}
                >
                    {remoteEditor.name}
                </div>
            )}

            {onOpenFocus && !isEditing && FOCUSABLE_TYPES.has(el.type) && (
                <button
                    type="button"
                    onPointerDown={stopPropagation}
                    onClick={(e) => {
                        e.stopPropagation();
                        onOpenFocus(el.id);
                    }}
                    className={`absolute -top-7 left-0 px-2 py-0.5 rounded-md bg-zinc-900 dark:bg-white text-white dark:text-black text-[10px] font-mono font-bold shadow-md flex items-center gap-1 transition-opacity z-50 hover:opacity-90 ${
                        isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    }`}
                    title="Ouvrir en Mode Focus"
                >
                    <Maximize2 size={10} /> Focus
                </button>
            )}

            {el.locked && el.type !== 'frame' && (
                <div className="absolute top-1.5 right-1.5 z-20 p-1 rounded bg-black/20 dark:bg-white/10 text-zinc-700 dark:text-zinc-300 pointer-events-none">
                    <Lock size={10} />
                </div>
            )}

            {renderContent()}

            {/* Poignées de redimensionnement (coins uniquement sur Mindmap ou petits blocs) */}
            {isSelected && canEdit && !el.locked && !isEditing && el.type !== 'comment' && (
                <>
                    {(el.type === 'mindmap_node' || Number(el.width) < 180 || Number(el.height) < 140 ? CORNER_HANDLES : HANDLES).map((h) => (
                        <div
                            key={h.id}
                            onPointerDown={(e) => {
                                e.stopPropagation();
                                onStartResize(e, el, h.id);
                            }}
                            style={{ ...h.style, cursor: h.cursor }}
                            className="absolute w-3 h-3 bg-white dark:bg-zinc-900 border-2 border-blue-500 rounded-sm z-50 shadow-sm hover:scale-125 transition-transform"
                        />
                    ))}
                </>
            )}

            {/* Ports d'ancrage pour connecteurs aimantés */}
            {canEdit && showAnchors && el.type !== 'frame' && el.type !== 'path' && el.type !== 'comment' && (
                <>
                    {ANCHORS.map((a) => {
                        const isHighlighted = highlightedAnchor === a.id;
                        return (
                            <button
                                key={a.id}
                                type="button"
                                onPointerDown={(e) => {
                                    e.stopPropagation();
                                    onStartConnector?.(e, el, a.id);
                                }}
                                style={a.style}
                                title="Tirer une flèche depuis ce bord"
                                className={`absolute w-3.5 h-3.5 rounded-full border-2 z-50 transition-all ${
                                    isHighlighted
                                        ? 'bg-blue-500 border-white scale-125 shadow-md'
                                        : 'bg-white dark:bg-zinc-900 border-blue-500 opacity-75 hover:opacity-100 hover:scale-125'
                                }`}
                            />
                        );
                    })}
                </>
            )}
        </div>
    );
}

export default memo(WhiteboardElementCard);
