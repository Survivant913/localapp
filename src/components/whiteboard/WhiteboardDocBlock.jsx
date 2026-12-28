import { useRef, useState } from 'react';
import {
    FileText, GripVertical, Trash2, Plus, Heading1, Heading2, Pilcrow,
    List, CheckSquare, Quote, Minus, Bold
} from 'lucide-react';
import { createElementId, getWhiteboardColor } from '../../utils/whiteboardEngine';

const BLOCK_KINDS = [
    { id: 'h1', label: 'H1', icon: Heading1, title: 'Grand titre' },
    { id: 'h2', label: 'H2', icon: Heading2, title: 'Sous-titre' },
    { id: 'p', label: 'Texte', icon: Pilcrow, title: 'Paragraphe' },
    { id: 'bullet', label: 'Liste', icon: List, title: 'Liste à puces' },
    { id: 'todo', label: 'Tâche', icon: CheckSquare, title: 'Case à cocher' },
    { id: 'quote', label: 'Citation', icon: Quote, title: 'Bloc citation' },
];

const renderFormattedInline = (raw) => {
    const text = String(raw || '');
    if (!text) return null;
    const segments = text.split(/(\*\*[^*]+\*\*)/g);
    return segments.map((seg, i) => {
        if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
            return <strong key={i} className="font-bold text-zinc-950 dark:text-white">{seg.slice(2, -2)}</strong>;
        }
        return <span key={i}>{seg}</span>;
    });
};

export default function WhiteboardDocBlock({
    el,
    canEdit,
    isFocusMode = false,
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
}) {
    const [activeBlockId, setActiveBlockId] = useState(null);
    const inputRefs = useRef(new Map());

    const color = getWhiteboardColor(el.color);
    const isLocked = Boolean(el.locked) || !canEdit;
    const blocks = Array.isArray(el.blocks) && el.blocks.length > 0
        ? el.blocks
        : [{ id: createElementId('blk'), kind: 'p', text: '' }];

    const keepSelectNoDrag = (e) => {
        onSelectElement?.(el.id);
        e.stopPropagation();
    };

    const focusBlock = (blockId) => {
        setActiveBlockId(blockId);
        requestAnimationFrame(() => {
            const node = inputRefs.current.get(blockId);
            if (node && typeof node.focus === 'function') {
                node.focus();
            }
        });
    };

    const updateBlock = (blockId, patch) => {
        if (isLocked) return;
        onUpdateElement(el.id, {
            blocks: blocks.map((b) => (b.id === blockId ? { ...b, ...patch } : b)),
        });
    };

    const insertBlockAfter = (afterId, kind = 'p') => {
        if (isLocked) return;
        const idx = blocks.findIndex((b) => b.id === afterId);
        const insertAt = idx >= 0 ? idx + 1 : blocks.length;
        const nextId = createElementId('blk');
        const newBlk = kind === 'divider'
            ? { id: nextId, kind: 'divider', text: '' }
            : { id: nextId, kind, text: '', ...(kind === 'todo' ? { done: false } : {}) };
        const copy = [...blocks];
        copy.splice(insertAt, 0, newBlk);
        onUpdateElement(el.id, { blocks: copy });
        if (kind !== 'divider') focusBlock(nextId);
    };

    const removeBlock = (blockId) => {
        if (isLocked) return;
        if (blocks.length <= 1) {
            updateBlock(blockId, { text: '', kind: 'p' });
            return;
        }
        const idx = blocks.findIndex((b) => b.id === blockId);
        const prevBlk = idx > 0 ? blocks[idx - 1] : blocks[idx + 1];
        onUpdateElement(el.id, { blocks: blocks.filter((b) => b.id !== blockId) });
        if (prevBlk && prevBlk.kind !== 'divider') focusBlock(prevBlk.id);
    };

    const handleToolbarKind = (kind) => {
        if (isLocked) return;
        if (kind === 'divider') {
            const targetId = activeBlockId || blocks[blocks.length - 1]?.id;
            insertBlockAfter(targetId, 'divider');
            return;
        }
        const target = blocks.find((b) => b.id === activeBlockId);
        if (target && target.kind !== 'divider') {
            updateBlock(target.id, {
                kind,
                ...(kind === 'todo' ? { done: Boolean(target.done) } : {}),
            });
            focusBlock(target.id);
        } else {
            insertBlockAfter(blocks[blocks.length - 1]?.id, kind);
        }
    };

    const handleWrapBold = () => {
        if (isLocked) return;
        const targetId = activeBlockId || blocks.find((b) => b.kind !== 'divider')?.id;
        if (!targetId) return;
        const blk = blocks.find((b) => b.id === targetId);
        if (!blk || blk.kind === 'divider') return;
        const input = inputRefs.current.get(targetId);
        const curText = String(blk.text || '');
        if (input && typeof input.selectionStart === 'number' && typeof input.selectionEnd === 'number') {
            const start = input.selectionStart;
            const end = input.selectionEnd;
            if (end > start) {
                const selected = curText.slice(start, end);
                const updated = `${curText.slice(0, start)}**${selected}**${curText.slice(end)}`;
                updateBlock(targetId, { text: updated });
                return;
            }
        }
        updateBlock(targetId, { text: curText ? `${curText} **gras**` : '**gras**' });
    };

    const wordCount = blocks
        .map((b) => String(b.text || '').trim())
        .filter(Boolean)
        .join(' ')
        .split(/\s+/)
        .filter(Boolean).length;

    return (
        <div className={`w-full h-full rounded-xl border-2 ${color.cardBorder} bg-white dark:bg-[#141417] shadow-md flex flex-col overflow-hidden select-none`}>
            {/* EN-TÊTE */}
            <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    {!isFocusMode && <GripVertical size={13} className="text-zinc-400 shrink-0" />}
                    <FileText size={13} style={{ color: color.swatch }} className="shrink-0" />
                    <input
                        type="text"
                        value={el.title || ''}
                        disabled={isLocked}
                        onPointerDown={keepSelectNoDrag}
                        onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                                e.preventDefault();
                                e.currentTarget.blur();
                            }
                            e.stopPropagation();
                        }}
                        onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                        placeholder="Titre du document..."
                        className="bg-transparent text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white outline-none min-w-0 flex-1 truncate"
                    />
                </div>

                <div className="flex items-center gap-1.5 shrink-0" onPointerDown={keepSelectNoDrag}>
                    <span className="text-[10px] font-mono text-zinc-400 hidden sm:inline">
                        {wordCount} mots
                    </span>
                    {!isLocked && onDeleteElement && !isFocusMode && (
                        <button
                            type="button"
                            onClick={() => onDeleteElement(el.id)}
                            className="p-1 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            title="Supprimer ce document"
                        >
                            <Trash2 size={12} />
                        </button>
                    )}
                </div>
            </div>

            {/* BARRE FORMATAGE RICHE */}
            {!isLocked && (
                <div
                    onPointerDown={keepSelectNoDrag}
                    className="px-2.5 py-1.5 border-b border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090b]/50 flex flex-wrap items-center gap-1 shrink-0"
                >
                    {BLOCK_KINDS.map((k) => {
                        const Ico = k.icon;
                        const activeKind = blocks.find((b) => b.id === activeBlockId)?.kind === k.id;
                        return (
                            <button
                                key={k.id}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => handleToolbarKind(k.id)}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold flex items-center gap-1 transition-colors ${
                                    activeKind
                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-black'
                                        : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                                }`}
                                title={k.title}
                            >
                                <Ico size={11} />
                                {isFocusMode && <span>{k.label}</span>}
                            </button>
                        );
                    })}
                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleToolbarKind('divider')}
                        className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 flex items-center gap-1"
                        title="Insérer un séparateur"
                    >
                        <Minus size={11} />
                        {isFocusMode && <span>Ligne</span>}
                    </button>
                    <div className="w-px h-3.5 bg-zinc-200 dark:bg-zinc-800 mx-0.5" />
                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={handleWrapBold}
                        className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 flex items-center gap-1"
                        title="Mettre en gras (**texte**)"
                    >
                        <Bold size={11} />
                    </button>
                </div>
            )}

            {/* CONTENU DOCUMENT STRUCTURÉ */}
            <div
                onPointerDown={keepSelectNoDrag}
                onWheel={(e) => e.stopPropagation()}
                className={`flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-1.5 select-text ${
                    isFocusMode ? 'p-6 max-w-3xl w-full mx-auto space-y-2.5' : 'p-3'
                }`}
            >
                {blocks.map((blk) => {
                    if (blk.kind === 'divider') {
                        return (
                            <div key={blk.id} className="group/blk py-1.5 flex items-center gap-2">
                                <div className="flex-1 h-px bg-zinc-200 dark:bg-zinc-800" />
                                {!isLocked && (
                                    <button
                                        type="button"
                                        onClick={() => removeBlock(blk.id)}
                                        className="opacity-0 group-hover/blk:opacity-100 p-0.5 text-zinc-400 hover:text-rose-500 transition-opacity"
                                        title="Supprimer le séparateur"
                                    >
                                        <Trash2 size={10} />
                                    </button>
                                )}
                            </div>
                        );
                    }

                    const isEditingThis = !isLocked && activeBlockId === blk.id;
                    const textStyle = blk.kind === 'h1'
                        ? (isFocusMode ? 'text-xl font-bold tracking-tight text-zinc-950 dark:text-white' : 'text-sm font-bold text-zinc-950 dark:text-white')
                        : blk.kind === 'h2'
                            ? (isFocusMode ? 'text-base font-bold text-zinc-900 dark:text-zinc-100 mt-1' : 'text-xs font-bold uppercase tracking-wide text-zinc-800 dark:text-zinc-200')
                            : blk.kind === 'quote'
                                ? 'text-xs italic text-zinc-600 dark:text-zinc-300 leading-relaxed'
                                : blk.kind === 'todo' && blk.done
                                    ? 'text-xs line-through text-zinc-400 dark:text-zinc-500 leading-relaxed'
                                    : (isFocusMode ? 'text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed' : 'text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed');

                    return (
                        <div
                            key={blk.id}
                            className={`group/blk flex items-start gap-2 rounded-lg transition-colors ${
                                blk.kind === 'quote'
                                    ? 'border-l-2 pl-2.5 py-1 bg-zinc-50/70 dark:bg-[#09090b]/50'
                                    : 'px-1 py-0.5'
                            } ${isEditingThis ? 'bg-zinc-50 dark:bg-[#09090b]/60' : ''}`}
                            style={blk.kind === 'quote' ? { borderLeftColor: color.swatch } : undefined}
                        >
                            {blk.kind === 'bullet' && (
                                <span className="text-sm leading-none pt-1 font-bold shrink-0" style={{ color: color.swatch }}>•</span>
                            )}
                            {blk.kind === 'todo' && (
                                <input
                                    type="checkbox"
                                    checked={Boolean(blk.done)}
                                    disabled={isLocked}
                                    onChange={() => updateBlock(blk.id, { done: !blk.done })}
                                    className="mt-1 w-3.5 h-3.5 rounded accent-zinc-900 dark:accent-white shrink-0 cursor-pointer"
                                />
                            )}

                            <div className="flex-1 min-w-0">
                                {isEditingThis ? (
                                    <textarea
                                        ref={(node) => {
                                            if (node) inputRefs.current.set(blk.id, node);
                                            else inputRefs.current.delete(blk.id);
                                        }}
                                        value={blk.text || ''}
                                        rows={blk.kind === 'p' || blk.kind === 'quote' ? Math.max(1, Math.min(8, Math.ceil((blk.text || '').length / (isFocusMode ? 72 : 44)))) : 1}
                                        onChange={(e) => updateBlock(blk.id, { text: e.target.value })}
                                        onBlur={() => setActiveBlockId((cur) => (cur === blk.id ? null : cur))}
                                        onKeyDown={(e) => {
                                            e.stopPropagation();
                                            if (e.key === 'Escape') {
                                                e.currentTarget.blur();
                                                setActiveBlockId(null);
                                            } else if (e.key === 'Enter' && !e.shiftKey) {
                                                e.preventDefault();
                                                const nextKind = blk.kind === 'bullet' || blk.kind === 'todo' ? blk.kind : 'p';
                                                insertBlockAfter(blk.id, nextKind);
                                            } else if (e.key === 'Backspace' && !blk.text && blocks.length > 1) {
                                                e.preventDefault();
                                                removeBlock(blk.id);
                                            }
                                        }}
                                        placeholder={
                                            blk.kind === 'h1'
                                                ? 'Titre principal...'
                                                : blk.kind === 'h2'
                                                    ? 'Sous-titre...'
                                                    : blk.kind === 'quote'
                                                        ? 'Citation ou note...'
                                                        : 'Écrire ici (Entrée = bloc suivant)...'
                                        }
                                        className={`w-full bg-transparent resize-none outline-none ${textStyle}`}
                                    />
                                ) : (
                                    <div
                                        onClick={() => {
                                            if (!isLocked) focusBlock(blk.id);
                                        }}
                                        className={`min-h-[20px] whitespace-pre-wrap break-words ${textStyle} ${!isLocked ? 'cursor-text' : ''}`}
                                    >
                                        {blk.text ? renderFormattedInline(blk.text) : (
                                            <span className="text-zinc-400 italic font-normal text-[11px]">
                                                {isLocked ? '' : 'Cliquer pour rédiger...'}
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>

                            {!isLocked && blocks.length > 1 && (
                                <button
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => removeBlock(blk.id)}
                                    className="opacity-0 group-hover/blk:opacity-100 p-0.5 text-zinc-400 hover:text-rose-500 transition-opacity shrink-0"
                                    title="Supprimer ce bloc"
                                >
                                    <Trash2 size={10} />
                                </button>
                            )}
                        </div>
                    );
                })}
            </div>

            {!isLocked && (
                <div
                    onPointerDown={keepSelectNoDrag}
                    className="px-3 py-1.5 border-t border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090b]/60 flex items-center justify-between text-[10px] font-mono shrink-0"
                >
                    <button
                        type="button"
                        onClick={() => insertBlockAfter(blocks[blocks.length - 1]?.id, 'p')}
                        className="text-zinc-500 hover:text-zinc-900 dark:hover:text-white font-bold flex items-center gap-1"
                    >
                        <Plus size={11} /> Ajouter un bloc
                    </button>
                    <span className="text-zinc-400">{blocks.length} bloc(s)</span>
                </div>
            )}
        </div>
    );
}
