import { useRef, useState } from 'react';
import { ReactNodeViewRenderer, NodeViewWrapper, NodeViewContent } from '@tiptap/react';
import { Node, mergeAttributes } from '@tiptap/core';
import {
    AlignCenter,
    AlignLeft,
    AlignRight,
    AlertTriangle,
    ArrowDown,
    ArrowUp,
    Check,
    CheckCircle2,
    GripVertical,
    Info,
    StickyNote,
    Trash2,
    X,
} from 'lucide-react';
import {
    CALLOUT_TONES,
    CalloutBase,
    getImageContainerStyle,
    getImageInlineHtmlStyle,
    getNextImageAttrsForAlign,
    normalizeImgAlign,
    normalizeImgWidth,
    TaskItemBase,
} from './tiptapExtensions';

export const toHexColor = (val, fallback) => {
    const s = String(val || '').trim();
    if (/^#[0-9a-f]{6}$/i.test(s)) return s;
    const rgb = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (rgb) {
        return '#' + [rgb[1], rgb[2], rgb[3]]
            .map((n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0'))
            .join('');
    }
    return fallback;
};

function ImageNodeView({ node, updateAttributes, selected, editor, getPos, deleteNode }) {
    const wrapperRef = useRef(null);
    const [draftWidth, setDraftWidth] = useState(null);
    const align = normalizeImgAlign(node.attrs.align);
    const activeWidth = draftWidth || normalizeImgWidth(node.attrs.width);
    const containerStyle = getImageContainerStyle(activeWidth, align);
    const editable = editor?.isEditable !== false;

    const moveImageSibling = (dir) => {
        if (!editor || !editable || typeof getPos !== 'function') return;
        const pos = getPos();
        if (typeof pos !== 'number') return;
        const { state } = editor;
        const $pos = state.doc.resolve(pos);
        const parent = $pos.parent;
        const idx = $pos.index();

        if (dir === 'up') {
            if (idx <= 0) return;
            const prevChild = parent.child(idx - 1);
            const prevPos = pos - prevChild.nodeSize;
            const tr = state.tr
                .delete(pos, pos + node.nodeSize)
                .insert(prevPos, node);
            editor.view.dispatch(tr);
            editor.commands.setNodeSelection(prevPos);
            return;
        }

        if (dir === 'down') {
            if (idx >= parent.childCount - 1) return;
            const nextChild = parent.child(idx + 1);
            const insertAt = pos + node.nodeSize + nextChild.nodeSize;
            const tr = state.tr
                .insert(insertAt, node)
                .delete(pos, pos + node.nodeSize);
            const landedPos = insertAt - node.nodeSize;
            editor.view.dispatch(tr);
            editor.commands.setNodeSelection(landedPos);
        }
    };

    const startResize = (e, side) => {
        if (!editable) return;
        e.preventDefault();
        e.stopPropagation();

        const box = wrapperRef.current;
        const proseEl = box?.closest('.ProseMirror');
        if (!box || !proseEl) return;

        const maxW = Math.max(180, proseEl.clientWidth - 16);
        const startW = box.getBoundingClientRect().width;
        const startX = e.clientX;
        let latestPct = Math.round((startW / maxW) * 100);

        const onMove = (ev) => {
            const dx = ev.clientX - startX;
            const rawDelta = side === 'left' ? -dx : dx;
            const factor = align === 'center' ? 2 : 1;
            const nextPx = startW + rawDelta * factor;
            latestPct = Math.max(15, Math.min(100, Math.round((nextPx / maxW) * 100)));
            setDraftWidth(`${latestPct}%`);
        };

        const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
            setDraftWidth(null);
            updateAttributes({ width: `${latestPct}%` });
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
    };

    return (
        <NodeViewWrapper
            ref={wrapperRef}
            data-align={align}
            style={{ ...containerStyle, position: 'relative', zIndex: selected ? 10 : 1 }}
            className={`tiptap-image-node group my-2 rounded-xl select-none transition-[box-shadow] ${
                selected ? 'ring-2 ring-blue-500 ring-offset-2 ring-offset-white dark:ring-offset-[#111113]' : ''
            }`}
        >
            <div className="relative overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40">
                <img
                    src={node.attrs.src}
                    alt={node.attrs.alt || ''}
                    draggable={false}
                    className="w-full h-auto block rounded-xl"
                />

                {editable && (
                    <>
                        <div
                            data-drag-handle
                            contentEditable={false}
                            className="absolute top-2 left-2 px-1.5 py-1 rounded-lg bg-zinc-900/80 text-white opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity cursor-grab active:cursor-grabbing flex items-center gap-0.5 shadow-md"
                            title="Glisser pour déplacer l'image librement"
                        >
                            <GripVertical size={12} />
                        </div>

                        <div
                            contentEditable={false}
                            onPointerDown={(e) => e.stopPropagation()}
                            className={`absolute top-2 right-2 flex items-center gap-0.5 px-1.5 py-1 rounded-lg bg-zinc-900/85 text-white text-[10px] font-mono shadow-lg transition-opacity ${
                                selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                            }`}
                        >
                            <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => moveImageSibling('up')}
                                className="p-1 rounded hover:bg-white/15"
                                title="Déplacer au-dessus du paragraphe précédent"
                            >
                                <ArrowUp size={11} />
                            </button>
                            <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => moveImageSibling('down')}
                                className="p-1 rounded hover:bg-white/15"
                                title="Déplacer sous le paragraphe suivant"
                            >
                                <ArrowDown size={11} />
                            </button>
                            <div className="w-px h-3 bg-white/20 mx-0.5" />
                            <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => updateAttributes(getNextImageAttrsForAlign(activeWidth, 'float-left'))}
                                className={`p-1 rounded ${align === 'float-left' ? 'bg-blue-500 text-white' : 'hover:bg-white/15'}`}
                                title="À gauche (texte à droite)"
                            >
                                <AlignLeft size={11} />
                            </button>
                            <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => updateAttributes(getNextImageAttrsForAlign(activeWidth, 'center'))}
                                className={`p-1 rounded ${align === 'center' ? 'bg-blue-500 text-white' : 'hover:bg-white/15'}`}
                                title="Centré"
                            >
                                <AlignCenter size={11} />
                            </button>
                            <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => updateAttributes(getNextImageAttrsForAlign(activeWidth, 'float-right'))}
                                className={`p-1 rounded ${align === 'float-right' ? 'bg-blue-500 text-white' : 'hover:bg-white/15'}`}
                                title="À droite (texte à gauche)"
                            >
                                <AlignRight size={11} />
                            </button>
                            <div className="w-px h-3 bg-white/20 mx-0.5" />
                            <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => deleteNode?.()}
                                className="p-1 rounded hover:bg-rose-500/80 text-rose-300 hover:text-white"
                                title="Supprimer l'image"
                            >
                                <Trash2 size={11} />
                            </button>
                        </div>

                        <div
                            contentEditable={false}
                            onPointerDown={(e) => startResize(e, 'left')}
                            className={`absolute bottom-1.5 left-1.5 w-3.5 h-3.5 rounded bg-blue-500 border-2 border-white shadow cursor-nesw-resize transition-opacity ${
                                selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                            }`}
                            title="Tirer pour redimensionner"
                        />
                        <div
                            contentEditable={false}
                            onPointerDown={(e) => startResize(e, 'right')}
                            className={`absolute bottom-1.5 right-1.5 w-3.5 h-3.5 rounded bg-blue-500 border-2 border-white shadow cursor-nwse-resize transition-opacity ${
                                selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                            }`}
                            title="Tirer pour redimensionner"
                        />
                        {draftWidth && (
                            <div
                                contentEditable={false}
                                className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-zinc-900/90 text-white text-[10px] font-mono font-bold shadow"
                            >
                                {draftWidth}
                            </div>
                        )}
                    </>
                )}
            </div>
            {node.attrs.alt && (
                <div contentEditable={false} className="text-[11px] font-mono text-zinc-400 text-center mt-1 truncate px-1">
                    {node.attrs.alt}
                </div>
            )}
        </NodeViewWrapper>
    );
}

export const ResizableImage = Node.create({
    name: 'image',
    group: 'block',
    draggable: true,
    selectable: true,
    atom: true,

    addAttributes() {
        return {
            src: {
                default: null,
                parseHTML: (element) => element.getAttribute('src'),
                renderHTML: (attributes) => (attributes.src ? { src: attributes.src } : {}),
            },
            alt: {
                default: '',
                parseHTML: (element) => element.getAttribute('alt') || '',
                renderHTML: (attributes) => (attributes.alt ? { alt: attributes.alt } : {}),
            },
            width: {
                default: '100%',
                parseHTML: (element) => normalizeImgWidth(element.getAttribute('data-width') || element.style?.width || '100%'),
                renderHTML: (attributes) => ({ 'data-width': normalizeImgWidth(attributes.width) }),
            },
            align: {
                default: 'center',
                parseHTML: (element) => normalizeImgAlign(element.getAttribute('data-align') || element.style?.float || 'center'),
                renderHTML: (attributes) => ({ 'data-align': normalizeImgAlign(attributes.align) }),
            },
        };
    },

    parseHTML() {
        return [{ tag: 'img[src]' }];
    },

    renderHTML({ HTMLAttributes }) {
        return [
            'img',
            mergeAttributes(HTMLAttributes, {
                class: 'tiptap-image',
                style: getImageInlineHtmlStyle(HTMLAttributes['data-width'], HTMLAttributes['data-align']),
            }),
        ];
    },

    addNodeView() {
        return ReactNodeViewRenderer(ImageNodeView);
    },

    addCommands() {
        return {
            setImage: (options) => ({ commands }) => {
                if (!options?.src) return false;
                return commands.insertContent([
                    {
                        type: this.name,
                        attrs: {
                            src: options.src,
                            alt: options.alt || '',
                            width: normalizeImgWidth(options.width || '60%'),
                            align: normalizeImgAlign(options.align || 'center'),
                        },
                    },
                    { type: 'paragraph' },
                ]);
            },
        };
    },
});

function TaskItemView({ node, updateAttributes, editor }) {
    const checked = Boolean(node.attrs.checked);
    const editable = editor?.isEditable !== false;
    return (
        <NodeViewWrapper
            as="li"
            data-type="taskItem"
            data-checked={checked ? 'true' : 'false'}
            className="flex items-start gap-2.5 my-1 list-none"
        >
            <button
                type="button"
                contentEditable={false}
                disabled={!editable}
                onPointerDown={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editable && updateAttributes({ checked: !checked })}
                className={`mt-1 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                    checked
                        ? 'bg-emerald-500 border-emerald-500 text-white'
                        : 'border-zinc-300 dark:border-zinc-600 bg-white dark:bg-[#09090b] hover:border-zinc-500'
                }`}
                title={checked ? 'Décocher' : 'Cocher'}
            >
                {checked && <Check size={11} strokeWidth={3} />}
            </button>
            <NodeViewContent className={`flex-1 min-w-0 [&_p]:m-0 ${checked ? 'line-through text-zinc-400 dark:text-zinc-500' : ''}`} />
        </NodeViewWrapper>
    );
}

export const InteractiveTaskItem = TaskItemBase.extend({
    addNodeView() {
        return ReactNodeViewRenderer(TaskItemView);
    },
});

const CALLOUT_STYLE = {
    info: {
        cls: 'border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300',
        icon: Info,
    },
    warn: {
        cls: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
        icon: AlertTriangle,
    },
    ok: {
        cls: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
        icon: CheckCircle2,
    },
    note: {
        cls: 'border-zinc-400/50 bg-zinc-100/80 dark:bg-zinc-900/70 text-zinc-700 dark:text-zinc-300',
        icon: StickyNote,
    },
};

function CalloutNodeView({ node, updateAttributes, editor }) {
    const tone = CALLOUT_STYLE[node.attrs.tone] ? node.attrs.tone : 'info';
    const meta = CALLOUT_STYLE[tone];
    const ToneIcon = meta.icon;
    const toneInfo = CALLOUT_TONES.find((t) => t.id === tone) || CALLOUT_TONES[0];
    const editable = editor?.isEditable !== false;

    const cycleTone = () => {
        if (!editable) return;
        const idx = CALLOUT_TONES.findIndex((t) => t.id === tone);
        const next = CALLOUT_TONES[(idx + 1) % CALLOUT_TONES.length];
        updateAttributes({ tone: next.id });
    };

    return (
        <NodeViewWrapper
            data-callout=""
            data-tone={tone}
            className={`group/callout my-3 rounded-xl border-l-4 border px-4 py-3 ${meta.cls}`}
        >
            <div contentEditable={false} onPointerDown={(e) => e.stopPropagation()} className="flex items-center justify-between gap-2 mb-1 select-none">
                <button
                    type="button"
                    disabled={!editable}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={cycleTone}
                    className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider hover:opacity-80"
                    title="Cliquer pour changer le style d'encadré"
                >
                    <ToneIcon size={13} />
                    <span>{toneInfo.label}</span>
                </button>
                {editable && (
                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => editor?.chain().focus().lift('callout').run()}
                        className="opacity-0 group-hover/callout:opacity-100 transition-opacity p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10"
                        title="Retirer l'encadré (garder le texte)"
                    >
                        <X size={12} />
                    </button>
                )}
            </div>
            <NodeViewContent className="text-zinc-900 dark:text-zinc-100 [&_p]:my-1" />
        </NodeViewWrapper>
    );
}

export const InteractiveCallout = CalloutBase.extend({
    addNodeView() {
        return ReactNodeViewRenderer(CalloutNodeView);
    },
});
