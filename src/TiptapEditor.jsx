import React, { useEffect, useState, useRef } from 'react';
import { useEditor, EditorContent, ReactNodeViewRenderer, NodeViewWrapper, NodeViewContent } from '@tiptap/react';
import { Node, mergeAttributes } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Collaboration from '@tiptap/extension-collaboration';
import CollaborationCaret from '@tiptap/extension-collaboration-caret';
import Highlight from '@tiptap/extension-highlight';
import * as Y from 'yjs';
import { SupabaseBroadcastProvider } from './SupabaseBroadcastProvider';
import { supabase } from './supabaseClient';
import TextAlign from '@tiptap/extension-text-align';
import { compressImageFileToDataUrl } from './components/whiteboard/WhiteboardMediaModal';
import {
    CALLOUT_TONES,
    CalloutBase,
    getImageContainerStyle,
    getImageInlineHtmlStyle,
    getNextImageAttrsForAlign,
    normalizeImgAlign,
    normalizeImgWidth,
    TaskItemBase,
    TaskList,
    TextColor,
} from './utils/tiptapExtensions';
import {
    Bold, Italic, Underline, Strikethrough, List, ListOrdered,
    Heading1, Heading2, Heading3, Pilcrow, Quote, Maximize2, Minimize2, Printer, Highlighter,
    AlignLeft, AlignCenter, AlignRight, AlignJustify, Minus, Link2, Unlink, Check, X,
    Image as ImageIcon, Upload, Trash2, CheckSquare, PanelLeft, ArrowUp, ArrowDown,
    GripVertical, Baseline, Info, AlertTriangle, CheckCircle2, StickyNote, ChevronDown, SlidersHorizontal
} from 'lucide-react';

const colors = ['#958DF1', '#F98181', '#FBBC88', '#FAF594', '#70CFF8', '#94FADB', '#B9F18D'];

const toHexColor = (val, fallback) => {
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

        const maxW = Math.max(220, proseEl.clientWidth - 16);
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
                        {/* Poignée de glisser-déposer libre */}
                        <div
                            data-drag-handle
                            contentEditable={false}
                            className="absolute top-2 left-2 px-1.5 py-1 rounded-lg bg-zinc-900/80 text-white opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity cursor-grab active:cursor-grabbing flex items-center gap-0.5 shadow-md"
                            title="Glisser pour déplacer l'image librement"
                        >
                            <GripVertical size={12} />
                        </div>

                        {/* Actions rapides position / déplacement */}
                        <div
                            contentEditable={false}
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

                        {/* Poignées de redimensionnement fluide (coins gauche & droit) */}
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

const ResizableImage = Node.create({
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
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editable && updateAttributes({ checked: !checked })}
                className={`mt-1.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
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

const InteractiveTaskItem = TaskItemBase.extend({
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
            <div contentEditable={false} className="flex items-center justify-between gap-2 mb-1 select-none">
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

const InteractiveCallout = CalloutBase.extend({
    addNodeView() {
        return ReactNodeViewRenderer(CalloutNodeView);
    },
});

export default function TiptapEditor(props) {
    const [state] = useState(() => {
        const ydoc = new Y.Doc();
        const provider = new SupabaseBroadcastProvider(ydoc, supabase, `journal-${props.pageId}`);
        return { ydoc, provider };
    });

    useEffect(() => {
        return () => {
            state.provider.destroy();
            state.ydoc.destroy();
        };
    }, [state]);

    return <TiptapEditorCore {...props} ydoc={state.ydoc} provider={state.provider} />;
}

function TiptapEditorCore({ pageId, initialTitle, initialContent, onUpdate, currentUserEmail, isZenMode, onToggleZenMode, onPrint, header, ydoc, provider }) {
    const [status, setStatus] = useState('connecting');
    const [showLinkInput, setShowLinkInput] = useState(false);
    const [linkUrl, setLinkUrl] = useState('');
    const [showImagePanel, setShowImagePanel] = useState(false);
    const [imageUrl, setImageUrl] = useState('');
    const [imageAlt, setImageAlt] = useState('');
    const [imageBusy, setImageBusy] = useState(false);
    const [imageErr, setImageErr] = useState('');
    const [isFocusToolsOpen, setIsFocusToolsOpen] = useState(false);
    const titleRef = useRef(null);
    const hasSeededRef = useRef(false);
    const editorRef = useRef(null);

    useEffect(() => {
        setIsFocusToolsOpen(false);
        setShowLinkInput(false);
        setShowImagePanel(false);
    }, [isZenMode]);

    useEffect(() => {
        if (!isZenMode) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape' && (isFocusToolsOpen || showLinkInput || showImagePanel)) {
                e.preventDefault();
                setIsFocusToolsOpen(false);
                setShowLinkInput(false);
                setShowImagePanel(false);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isZenMode, isFocusToolsOpen, showLinkInput, showImagePanel]);

    useEffect(() => {
        if (titleRef.current && document.activeElement !== titleRef.current) {
            titleRef.current.value = initialTitle || 'Sans titre';
        }

        const handleStatus = (args) => {
            if (Array.isArray(args)) {
                setStatus(args[0]?.status || 'connecting');
            } else if (args && args.status) {
                setStatus(args.status);
            }
        };

        provider.on('status', handleStatus);

        return () => {
            provider.off?.('status', handleStatus);
        };
    }, [provider, initialTitle]);

    const editor = useEditor({
        extensions: [
            StarterKit.configure({
                undoRedo: false,
                code: false,
                codeBlock: false,
                link: {
                    openOnClick: false,
                    HTMLAttributes: {
                        class: 'text-blue-600 dark:text-blue-400 underline underline-offset-2 cursor-pointer',
                    },
                },
            }),
            ResizableImage,
            TextColor,
            TaskList,
            InteractiveTaskItem,
            InteractiveCallout,
            Highlight.configure({
                multicolor: true,
            }),
            TextAlign.configure({
                types: ['heading', 'paragraph'],
            }),
            Collaboration.configure({
                document: ydoc,
            }),
            CollaborationCaret.configure({
                provider: provider,
                user: {
                    name: currentUserEmail?.split('@')[0] || 'Anonyme',
                    color: colors[Math.floor(Math.random() * colors.length)],
                },
            }),
        ],
        editorProps: {
            handlePaste: (_view, event) => {
                const file = Array.from(event.clipboardData?.files || []).find((f) => f.type?.startsWith('image/'));
                if (!file) return false;
                event.preventDefault();
                compressImageFileToDataUrl(file, 1100, 0.82)
                    .then((compressed) => {
                        editorRef.current?.chain().focus().setImage({
                            src: compressed.src,
                            alt: file.name?.replace(/\.[^/.]+$/, '') || 'Image',
                        }).run();
                    })
                    .catch(() => {});
                return true;
            },
            handleDrop: (view, event, _slice, moved) => {
                if (moved) return false;
                const file = Array.from(event.dataTransfer?.files || []).find((f) => f.type?.startsWith('image/'));
                if (!file) return false;
                event.preventDefault();
                const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
                compressImageFileToDataUrl(file, 1100, 0.82)
                    .then((compressed) => {
                        const ed = editorRef.current;
                        if (!ed) return;
                        if (coords?.pos !== undefined) {
                            ed.chain().focus().setTextSelection(coords.pos).setImage({
                                src: compressed.src,
                                alt: file.name?.replace(/\.[^/.]+$/, '') || 'Image',
                            }).run();
                        } else {
                            ed.chain().focus().setImage({
                                src: compressed.src,
                                alt: file.name?.replace(/\.[^/.]+$/, '') || 'Image',
                            }).run();
                        }
                    })
                    .catch(() => {});
                return true;
            },
        },
        onUpdate: ({ editor }) => {
            const html = editor.getHTML();
            const currentTitle = titleRef.current?.value ?? '';
            onUpdate(currentTitle.trim() ? currentTitle : 'Sans titre', html);
        },
    }, [pageId]);

    useEffect(() => {
        editorRef.current = editor;
    }, [editor]);

    useEffect(() => {
        hasSeededRef.current = false;
    }, [pageId]);

    useEffect(() => {
        if (!editor || !initialContent || hasSeededRef.current) return;

        const timer = setTimeout(() => {
            if (hasSeededRef.current) return;
            const fragment = ydoc.getXmlFragment('default');
            if (fragment.firstChild === null) {
                hasSeededRef.current = true;
                editor.commands.setContent(initialContent, false);
            }
        }, 600);

        return () => clearTimeout(timer);
    }, [editor, initialContent, ydoc]);

    const ToolbarButton = ({ onClick, isActive, icon: Icon, title }) => (
        <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => { e.preventDefault(); onClick(); }}
            className={`p-2 rounded-lg transition-colors ${isActive ? 'bg-zinc-900 text-white dark:bg-white dark:text-[#09090b]' : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white'}`}
            title={title}
        >
            <Icon size={17} />
        </button>
    );

    const applyLink = (e) => {
        e.preventDefault();
        if (!editor) return;
        const cleanUrl = linkUrl.trim();
        if (!cleanUrl) {
            editor.chain().focus().unsetLink().run();
        } else {
            const href = /^https?:\/\//i.test(cleanUrl) ? cleanUrl : `https://${cleanUrl}`;
            editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
        }
        setShowLinkInput(false);
        setLinkUrl('');
    };

    const insertImageFromUrl = (e) => {
        e.preventDefault();
        if (!editor) return;
        setImageErr('');
        const raw = imageUrl.trim();
        if (!raw) {
            setImageErr('Entrez un lien image ou importez un fichier depuis votre PC.');
            return;
        }
        const isSafe = /^https?:\/\//i.test(raw) || /^data:image\//i.test(raw);
        if (!isSafe) {
            setImageErr('Le lien doit commencer par https:// ou http://');
            return;
        }
        editor.chain().focus().setImage({ src: raw, alt: imageAlt.trim() }).run();
        setShowImagePanel(false);
        setImageUrl('');
        setImageAlt('');
    };

    const handleImageFileUpload = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file || !editor) return;
        setImageBusy(true);
        setImageErr('');
        try {
            const compressed = await compressImageFileToDataUrl(file, 1100, 0.82);
            editor.chain().focus().setImage({
                src: compressed.src,
                alt: imageAlt.trim() || file.name.replace(/\.[^/.]+$/, ''),
            }).run();
            setShowImagePanel(false);
            setImageUrl('');
            setImageAlt('');
        } catch (err) {
            setImageErr(err?.message || "Impossible d'importer cette image.");
        } finally {
            setImageBusy(false);
        }
    };

    const isImageSelected = Boolean(editor?.isActive('image'));
    const selectedImageAttrs = isImageSelected ? editor.getAttributes('image') : {};
    const selectedAlign = normalizeImgAlign(selectedImageAttrs.align);
    const selectedWidth = normalizeImgWidth(selectedImageAttrs.width);

    return (
        <div className="flex flex-col h-full w-full relative">
            {!isZenMode && editor && (
                <div className="border-b border-zinc-200 dark:border-zinc-800 flex flex-col bg-white dark:bg-[#111113] z-20 sticky top-0">
                    <div className="flex flex-wrap items-center gap-1 p-2 min-h-[3.25rem]">
                        <ToolbarButton onClick={() => editor.chain().focus().setParagraph().run()} isActive={editor.isActive('paragraph')} icon={Pilcrow} title="Texte Normal" />
                        <ToolbarButton onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} isActive={editor.isActive('heading', { level: 1 })} icon={Heading1} title="Titre 1" />
                        <ToolbarButton onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} isActive={editor.isActive('heading', { level: 2 })} icon={Heading2} title="Titre 2" />
                        <ToolbarButton onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} isActive={editor.isActive('heading', { level: 3 })} icon={Heading3} title="Titre 3" />
                        <div className="w-px h-5 bg-zinc-200 dark:bg-zinc-800 mx-1"></div>
                        <ToolbarButton onClick={() => editor.chain().focus().toggleBold().run()} isActive={editor.isActive('bold')} icon={Bold} title="Gras (Ctrl+B)" />
                        <ToolbarButton onClick={() => editor.chain().focus().toggleItalic().run()} isActive={editor.isActive('italic')} icon={Italic} title="Italique (Ctrl+I)" />
                        <ToolbarButton onClick={() => editor.chain().focus().toggleUnderline().run()} isActive={editor.isActive('underline')} icon={Underline} title="Souligner (Ctrl+U)" />
                        <ToolbarButton onClick={() => editor.chain().focus().toggleStrike().run()} isActive={editor.isActive('strike')} icon={Strikethrough} title="Barré" />
                        <div className="flex items-center">
                            <ToolbarButton
                                onClick={() => {
                                    if (editor.isActive('textColor')) editor.chain().focus().unsetTextColor().run();
                                    else editor.chain().focus().setTextColor('#3b82f6').run();
                                }}
                                isActive={editor.isActive('textColor')}
                                icon={Baseline}
                                title={editor.isActive('textColor') ? 'Retirer la couleur du texte' : 'Couleur du texte'}
                            />
                            <input
                                type="color"
                                onInput={(e) => editor.chain().focus().setTextColor(e.target.value).run()}
                                value={toHexColor(editor.getAttributes('textColor').color, '#3b82f6')}
                                className="w-5 h-5 ml-0.5 p-0 border border-zinc-200 dark:border-zinc-700 cursor-pointer rounded bg-transparent [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch]:rounded"
                                title="Choisir la couleur du texte"
                            />
                        </div>
                        <div className="flex items-center">
                            <ToolbarButton onClick={() => editor.chain().focus().toggleHighlight().run()} isActive={editor.isActive('highlight')} icon={Highlighter} title="Surligner" />
                            <input
                                type="color"
                                onInput={(e) => editor.chain().focus().setHighlight({ color: e.target.value }).run()}
                                value={toHexColor(editor.getAttributes('highlight').color, '#fef08a')}
                                className="w-5 h-5 ml-0.5 p-0 border border-zinc-200 dark:border-zinc-700 cursor-pointer rounded bg-transparent [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch]:rounded"
                                title="Couleur du surligneur"
                            />
                        </div>
                        <div className="w-px h-5 bg-zinc-200 dark:bg-zinc-800 mx-1"></div>
                        <ToolbarButton onClick={() => editor.chain().focus().setTextAlign('left').run()} isActive={editor.isActive({ textAlign: 'left' })} icon={AlignLeft} title="Aligner à gauche" />
                        <ToolbarButton onClick={() => editor.chain().focus().setTextAlign('center').run()} isActive={editor.isActive({ textAlign: 'center' })} icon={AlignCenter} title="Centrer" />
                        <ToolbarButton onClick={() => editor.chain().focus().setTextAlign('right').run()} isActive={editor.isActive({ textAlign: 'right' })} icon={AlignRight} title="Aligner à droite" />
                        <ToolbarButton onClick={() => editor.chain().focus().setTextAlign('justify').run()} isActive={editor.isActive({ textAlign: 'justify' })} icon={AlignJustify} title="Justifier" />
                        <div className="w-px h-5 bg-zinc-200 dark:bg-zinc-800 mx-1"></div>
                        <ToolbarButton onClick={() => editor.chain().focus().toggleBulletList().run()} isActive={editor.isActive('bulletList')} icon={List} title="Liste à puces" />
                        <ToolbarButton onClick={() => editor.chain().focus().toggleOrderedList().run()} isActive={editor.isActive('orderedList')} icon={ListOrdered} title="Liste numérotée" />
                        <ToolbarButton onClick={() => editor.chain().focus().toggleTaskList().run()} isActive={editor.isActive('taskList')} icon={CheckSquare} title="Liste de tâches (cases à cocher)" />
                        <ToolbarButton onClick={() => editor.chain().focus().toggleBlockquote().run()} isActive={editor.isActive('blockquote')} icon={Quote} title="Citation" />
                        <ToolbarButton onClick={() => editor.chain().focus().toggleCallout().run()} isActive={editor.isActive('callout')} icon={PanelLeft} title="Encadré mis en avant (Info / Alerte / Validé)" />
                        <ToolbarButton onClick={() => editor.chain().focus().setHorizontalRule().run()} isActive={false} icon={Minus} title="Séparateur horizontal" />
                        <ToolbarButton
                            onClick={() => {
                                setShowImagePanel(false);
                                if (editor.isActive('link')) {
                                    editor.chain().focus().unsetLink().run();
                                    setShowLinkInput(false);
                                } else {
                                    setLinkUrl(editor.getAttributes('link').href || '');
                                    setShowLinkInput((v) => !v);
                                }
                            }}
                            isActive={editor.isActive('link') || showLinkInput}
                            icon={editor.isActive('link') ? Unlink : Link2}
                            title={editor.isActive('link') ? 'Retirer le lien' : 'Ajouter un lien'}
                        />
                        <ToolbarButton
                            onClick={() => {
                                setShowLinkInput(false);
                                setImageErr('');
                                setShowImagePanel((v) => !v);
                            }}
                            isActive={isImageSelected || showImagePanel}
                            icon={ImageIcon}
                            title="Insérer une image (lien ou PC)"
                        />
                        <div className="flex-1"></div>
                        <div className="flex items-center gap-1.5">
                            <button onClick={onToggleZenMode} className="p-2 text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-all" title="Mode Zen (Focus)"><Maximize2 size={17} /></button>
                            <button onClick={() => onPrint && onPrint(editor?.getHTML(), titleRef.current?.value)} className="p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors" title="Imprimer"><Printer size={17} /></button>
                        </div>
                    </div>

                    {showLinkInput && (
                        <form onSubmit={applyLink} className="px-3 py-2 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center gap-2">
                            <Link2 size={14} className="text-zinc-400 shrink-0" />
                            <input
                                autoFocus
                                type="text"
                                value={linkUrl}
                                onChange={(e) => setLinkUrl(e.target.value)}
                                placeholder="https://exemple.com"
                                className="flex-1 max-w-md px-2.5 py-1 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                            />
                            <button type="submit" className="p-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]"><Check size={13} /></button>
                            <button type="button" onClick={() => setShowLinkInput(false)} className="p-1.5 text-zinc-400 hover:text-zinc-600"><X size={13} /></button>
                        </form>
                    )}

                    {showImagePanel && (
                        <form onSubmit={insertImageFromUrl} className="px-3 py-2 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex flex-wrap items-center gap-2">
                            <label className="px-2.5 py-1 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold cursor-pointer hover:opacity-90 flex items-center gap-1.5 shrink-0">
                                <Upload size={13} />
                                {imageBusy ? 'Compression...' : 'Depuis le PC'}
                                <input
                                    type="file"
                                    accept="image/*"
                                    disabled={imageBusy}
                                    onChange={handleImageFileUpload}
                                    className="hidden"
                                />
                            </label>
                            <span className="text-[10px] font-mono text-zinc-400 uppercase">ou</span>
                            <input
                                autoFocus
                                type="text"
                                value={imageUrl}
                                onChange={(e) => { setImageUrl(e.target.value); setImageErr(''); }}
                                placeholder="https://.../photo.jpg"
                                className="flex-1 min-w-[180px] max-w-sm px-2.5 py-1 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                            />
                            <input
                                type="text"
                                value={imageAlt}
                                onChange={(e) => setImageAlt(e.target.value)}
                                placeholder="Légende (opt.)"
                                className="w-36 px-2.5 py-1 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                            />
                            <button type="submit" disabled={imageBusy} className="p-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] disabled:opacity-40" title="Insérer via lien"><Check size={13} /></button>
                            <button type="button" onClick={() => setShowImagePanel(false)} className="p-1.5 text-zinc-400 hover:text-zinc-600"><X size={13} /></button>
                            {imageErr && (
                                <span className="text-[11px] font-mono text-rose-500 w-full">{imageErr}</span>
                            )}
                        </form>
                    )}

                    {isImageSelected && !showImagePanel && (
                        <div className="px-3 py-1.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex flex-wrap items-center gap-2 text-[11px] font-mono">
                            <ImageIcon size={13} className="text-zinc-400" />
                            <span className="text-zinc-500">Largeur ({selectedWidth}) :</span>
                            {['25%', '45%', '65%', '100%'].map((w) => (
                                <button
                                    key={w}
                                    type="button"
                                    onClick={() => editor.chain().focus().updateAttributes('image', { width: w }).run()}
                                    className={`px-2 py-0.5 rounded border transition-colors ${
                                        selectedWidth === w
                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white font-bold'
                                            : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800'
                                    }`}
                                >
                                    {w}
                                </button>
                            ))}
                            <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-800 mx-0.5" />
                            <span className="text-zinc-500">Placement :</span>
                            {[
                                { id: 'float-left', label: 'Gauche + texte' },
                                { id: 'center', label: 'Centré' },
                                { id: 'float-right', label: 'Droite + texte' },
                            ].map((opt) => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => editor.chain().focus().updateAttributes('image', getNextImageAttrsForAlign(selectedWidth, opt.id)).run()}
                                    className={`px-2 py-0.5 rounded border transition-colors ${
                                        selectedAlign === opt.id
                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white font-bold'
                                            : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800'
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            ))}
                            <div className="flex-1" />
                            <button
                                type="button"
                                onClick={() => editor.chain().focus().deleteSelection().run()}
                                className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 flex items-center gap-1 font-bold"
                                title="Supprimer l'image"
                            >
                                <Trash2 size={12} /> Supprimer
                            </button>
                        </div>
                    )}
                </div>
            )}
            {isZenMode && editor && (
                <div className="absolute top-5 right-6 z-50 flex flex-col items-end gap-2">
                    <div
                        onMouseDown={(e) => e.preventDefault()}
                        className="flex items-center gap-1 p-1 rounded-full bg-white/88 dark:bg-[#141417]/88 backdrop-blur-xl border border-zinc-200/80 dark:border-zinc-800 shadow-[0_12px_36px_-10px_rgba(0,0,0,0.28)] animate-in fade-in slide-in-from-top-3 duration-300"
                    >
                        <button
                            type="button"
                            onClick={() => setIsFocusToolsOpen((v) => !v)}
                            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                                isFocusToolsOpen || showLinkInput || showImagePanel
                                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] shadow-sm'
                                    : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100/90 dark:hover:bg-zinc-800/90'
                            }`}
                            title={isFocusToolsOpen ? 'Masquer les outils de mise en forme' : 'Déplier les outils de mise en forme'}
                        >
                            <SlidersHorizontal size={13} />
                            <span>Outils</span>
                            <ChevronDown size={13} className={`transition-transform duration-200 ${isFocusToolsOpen ? 'rotate-180' : ''}`} />
                        </button>

                        {onPrint && (
                            <button
                                type="button"
                                onClick={() => onPrint(editor?.getHTML(), titleRef.current?.value)}
                                className="p-2 rounded-full text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100/90 dark:hover:bg-zinc-800/90 transition-colors"
                                title="Imprimer / Exporter PDF"
                            >
                                <Printer size={14} />
                            </button>
                        )}

                        <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-800 mx-0.5" />

                        <button
                            type="button"
                            onClick={onToggleZenMode}
                            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white transition-colors"
                            title="Quitter le mode Focus"
                        >
                            <Minimize2 size={13} />
                            <span className="hidden sm:inline">Quitter Focus</span>
                        </button>
                    </div>

                    {isFocusToolsOpen && (
                        <div
                            onMouseDown={(e) => {
                                if (!e.target?.closest?.('input, label, select, textarea')) e.preventDefault();
                            }}
                            className="w-[348px] sm:w-[392px] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-5.75rem)] overflow-y-auto custom-scrollbar rounded-2xl bg-white/95 dark:bg-[#111113]/95 backdrop-blur-2xl border border-zinc-200/90 dark:border-zinc-800 shadow-[0_24px_64px_-16px_rgba(0,0,0,0.4)] p-3.5 space-y-3 animate-in fade-in slide-in-from-top-2 duration-200"
                        >
                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400">
                                    <span>Structure</span>
                                    <button
                                        type="button"
                                        onClick={() => setIsFocusToolsOpen(false)}
                                        className="p-0.5 rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                        title="Fermer le menu (Échap)"
                                    >
                                        <X size={13} />
                                    </button>
                                </div>
                                <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-zinc-100/80 dark:bg-[#09090b]/80 border border-zinc-200/70 dark:border-zinc-800/80">
                                    {[
                                        { label: 'Normal', active: editor.isActive('paragraph'), run: () => editor.chain().focus().setParagraph().run(), icon: Pilcrow },
                                        { label: 'Titre 1', active: editor.isActive('heading', { level: 1 }), run: () => editor.chain().focus().toggleHeading({ level: 1 }).run(), icon: Heading1 },
                                        { label: 'Titre 2', active: editor.isActive('heading', { level: 2 }), run: () => editor.chain().focus().toggleHeading({ level: 2 }).run(), icon: Heading2 },
                                        { label: 'Titre 3', active: editor.isActive('heading', { level: 3 }), run: () => editor.chain().focus().toggleHeading({ level: 3 }).run(), icon: Heading3 },
                                    ].map((item) => {
                                        const IconComp = item.icon;
                                        return (
                                            <button
                                                key={item.label}
                                                type="button"
                                                onClick={item.run}
                                                className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-all ${
                                                    item.active
                                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] shadow-sm'
                                                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                                                }`}
                                            >
                                                <IconComp size={13} />
                                                <span className="truncate">{item.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <span className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400">Mise en forme</span>
                                <div className="flex flex-wrap items-center gap-1">
                                    <ToolbarButton onClick={() => editor.chain().focus().toggleBold().run()} isActive={editor.isActive('bold')} icon={Bold} title="Gras (Ctrl+B)" />
                                    <ToolbarButton onClick={() => editor.chain().focus().toggleItalic().run()} isActive={editor.isActive('italic')} icon={Italic} title="Italique (Ctrl+I)" />
                                    <ToolbarButton onClick={() => editor.chain().focus().toggleUnderline().run()} isActive={editor.isActive('underline')} icon={Underline} title="Souligner (Ctrl+U)" />
                                    <ToolbarButton onClick={() => editor.chain().focus().toggleStrike().run()} isActive={editor.isActive('strike')} icon={Strikethrough} title="Barré" />
                                    <div className="w-px h-5 bg-zinc-200 dark:bg-zinc-800 mx-0.5" />
                                    <div className="flex items-center">
                                        <ToolbarButton
                                            onClick={() => {
                                                if (editor.isActive('textColor')) editor.chain().focus().unsetTextColor().run();
                                                else editor.chain().focus().setTextColor('#3b82f6').run();
                                            }}
                                            isActive={editor.isActive('textColor')}
                                            icon={Baseline}
                                            title={editor.isActive('textColor') ? 'Retirer la couleur du texte' : 'Couleur du texte'}
                                        />
                                        <input
                                            type="color"
                                            onInput={(e) => editor.chain().focus().setTextColor(e.target.value).run()}
                                            value={toHexColor(editor.getAttributes('textColor').color, '#3b82f6')}
                                            className="w-5 h-5 ml-0.5 p-0 border border-zinc-200 dark:border-zinc-700 cursor-pointer rounded bg-transparent [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch]:rounded"
                                            title="Choisir la couleur du texte"
                                        />
                                    </div>
                                    <div className="flex items-center">
                                        <ToolbarButton onClick={() => editor.chain().focus().toggleHighlight().run()} isActive={editor.isActive('highlight')} icon={Highlighter} title="Surligner" />
                                        <input
                                            type="color"
                                            onInput={(e) => editor.chain().focus().setHighlight({ color: e.target.value }).run()}
                                            value={toHexColor(editor.getAttributes('highlight').color, '#fef08a')}
                                            className="w-5 h-5 ml-0.5 p-0 border border-zinc-200 dark:border-zinc-700 cursor-pointer rounded bg-transparent [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch]:rounded"
                                            title="Couleur du surligneur"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <span className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400">Paragraphe &amp; Blocs</span>
                                <div className="flex flex-wrap items-center gap-1">
                                    <ToolbarButton onClick={() => editor.chain().focus().setTextAlign('left').run()} isActive={editor.isActive({ textAlign: 'left' })} icon={AlignLeft} title="Aligner à gauche" />
                                    <ToolbarButton onClick={() => editor.chain().focus().setTextAlign('center').run()} isActive={editor.isActive({ textAlign: 'center' })} icon={AlignCenter} title="Centrer" />
                                    <ToolbarButton onClick={() => editor.chain().focus().setTextAlign('right').run()} isActive={editor.isActive({ textAlign: 'right' })} icon={AlignRight} title="Aligner à droite" />
                                    <ToolbarButton onClick={() => editor.chain().focus().setTextAlign('justify').run()} isActive={editor.isActive({ textAlign: 'justify' })} icon={AlignJustify} title="Justifier" />
                                    <div className="w-px h-5 bg-zinc-200 dark:bg-zinc-800 mx-0.5" />
                                    <ToolbarButton onClick={() => editor.chain().focus().toggleBulletList().run()} isActive={editor.isActive('bulletList')} icon={List} title="Liste à puces" />
                                    <ToolbarButton onClick={() => editor.chain().focus().toggleOrderedList().run()} isActive={editor.isActive('orderedList')} icon={ListOrdered} title="Liste numérotée" />
                                    <ToolbarButton onClick={() => editor.chain().focus().toggleTaskList().run()} isActive={editor.isActive('taskList')} icon={CheckSquare} title="Liste de tâches (cases à cocher)" />
                                    <ToolbarButton onClick={() => editor.chain().focus().toggleBlockquote().run()} isActive={editor.isActive('blockquote')} icon={Quote} title="Citation" />
                                    <ToolbarButton onClick={() => editor.chain().focus().toggleCallout().run()} isActive={editor.isActive('callout')} icon={PanelLeft} title="Encadré mis en avant" />
                                    <ToolbarButton onClick={() => editor.chain().focus().setHorizontalRule().run()} isActive={false} icon={Minus} title="Séparateur horizontal" />
                                </div>
                            </div>

                            <div className="space-y-2 pt-1 border-t border-zinc-200/80 dark:border-zinc-800">
                                <span className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400">Liens &amp; Médias</span>
                                <div className="grid grid-cols-2 gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowImagePanel(false);
                                            if (editor.isActive('link')) {
                                                editor.chain().focus().unsetLink().run();
                                                setShowLinkInput(false);
                                            } else {
                                                setLinkUrl(editor.getAttributes('link').href || '');
                                                setShowLinkInput((v) => !v);
                                            }
                                        }}
                                        className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                                            editor.isActive('link') || showLinkInput
                                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                                : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-zinc-700 dark:text-zinc-200 hover:border-zinc-400 dark:hover:border-zinc-600'
                                        }`}
                                    >
                                        {editor.isActive('link') ? <Unlink size={14} /> : <Link2 size={14} />}
                                        {editor.isActive('link') ? 'Retirer lien' : 'Ajouter un lien'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowLinkInput(false);
                                            setImageErr('');
                                            setShowImagePanel((v) => !v);
                                        }}
                                        className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                                            isImageSelected || showImagePanel
                                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                                : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-zinc-700 dark:text-zinc-200 hover:border-zinc-400 dark:hover:border-zinc-600'
                                        }`}
                                    >
                                        <ImageIcon size={14} />
                                        Insérer image
                                    </button>
                                </div>

                                {showLinkInput && (
                                    <form onSubmit={applyLink} className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center gap-1.5">
                                        <input
                                            autoFocus
                                            type="text"
                                            value={linkUrl}
                                            onChange={(e) => setLinkUrl(e.target.value)}
                                            placeholder="https://exemple.com"
                                            className="flex-1 min-w-0 px-2.5 py-1 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                                        />
                                        <button type="submit" className="p-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]"><Check size={13} /></button>
                                        <button type="button" onClick={() => setShowLinkInput(false)} className="p-1.5 text-zinc-400 hover:text-zinc-600"><X size={13} /></button>
                                    </form>
                                )}

                                {showImagePanel && (
                                    <form onSubmit={insertImageFromUrl} className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] space-y-2">
                                        <div className="flex items-center gap-2">
                                            <label className="w-full px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold cursor-pointer hover:opacity-90 flex items-center justify-center gap-1.5">
                                                <Upload size={13} />
                                                {imageBusy ? 'Compression...' : 'Importer depuis le PC'}
                                                <input
                                                    type="file"
                                                    accept="image/*"
                                                    disabled={imageBusy}
                                                    onChange={handleImageFileUpload}
                                                    className="hidden"
                                                />
                                            </label>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <input
                                                type="text"
                                                value={imageUrl}
                                                onChange={(e) => { setImageUrl(e.target.value); setImageErr(''); }}
                                                placeholder="ou https://.../photo.jpg"
                                                className="flex-1 min-w-0 px-2.5 py-1 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                                            />
                                            <button type="submit" disabled={imageBusy} className="p-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] disabled:opacity-40" title="Insérer via lien"><Check size={13} /></button>
                                            <button type="button" onClick={() => setShowImagePanel(false)} className="p-1.5 text-zinc-400 hover:text-zinc-600"><X size={13} /></button>
                                        </div>
                                        <input
                                            type="text"
                                            value={imageAlt}
                                            onChange={(e) => setImageAlt(e.target.value)}
                                            placeholder="Légende (optionnel)"
                                            className="w-full px-2.5 py-1 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                                        />
                                        {imageErr && (
                                            <span className="block text-[11px] font-mono text-rose-500">{imageErr}</span>
                                        )}
                                    </form>
                                )}

                                {isImageSelected && !showImagePanel && (
                                    <div className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] space-y-2 text-[11px] font-mono">
                                        <div className="flex items-center justify-between">
                                            <span className="text-zinc-500 flex items-center gap-1.5"><ImageIcon size={12} /> Image ({selectedWidth})</span>
                                            <button
                                                type="button"
                                                onClick={() => editor.chain().focus().deleteSelection().run()}
                                                className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 flex items-center gap-1 font-bold"
                                            >
                                                <Trash2 size={11} /> Suppr.
                                            </button>
                                        </div>
                                        <div className="grid grid-cols-4 gap-1">
                                            {['25%', '45%', '65%', '100%'].map((w) => (
                                                <button
                                                    key={w}
                                                    type="button"
                                                    onClick={() => editor.chain().focus().updateAttributes('image', { width: w }).run()}
                                                    className={`py-1 rounded border transition-colors ${
                                                        selectedWidth === w
                                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white font-bold'
                                                            : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800'
                                                    }`}
                                                >
                                                    {w}
                                                </button>
                                            ))}
                                        </div>
                                        <div className="grid grid-cols-3 gap-1">
                                            {[
                                                { id: 'float-left', label: 'Gauche' },
                                                { id: 'center', label: 'Centré' },
                                                { id: 'float-right', label: 'Droite' },
                                            ].map((opt) => (
                                                <button
                                                    key={opt.id}
                                                    type="button"
                                                    onClick={() => editor.chain().focus().updateAttributes('image', getNextImageAttrsForAlign(selectedWidth, opt.id)).run()}
                                                    className={`py-1 rounded border transition-colors ${
                                                        selectedAlign === opt.id
                                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white font-bold'
                                                            : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800'
                                                    }`}
                                                >
                                                    {opt.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {!isFocusToolsOpen && isImageSelected && (
                        <div
                            onMouseDown={(e) => e.preventDefault()}
                            className="flex flex-wrap items-center gap-1 p-1.5 rounded-2xl bg-white/92 dark:bg-[#141417]/92 backdrop-blur-xl border border-zinc-200/80 dark:border-zinc-800 shadow-xl text-[10px] font-mono animate-in fade-in slide-in-from-top-1 duration-150"
                        >
                            {['25%', '45%', '65%', '100%'].map((w) => (
                                <button
                                    key={w}
                                    type="button"
                                    onClick={() => editor.chain().focus().updateAttributes('image', { width: w }).run()}
                                    className={`px-2 py-0.5 rounded-lg border transition-colors ${
                                        selectedWidth === w
                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white font-bold'
                                            : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                    }`}
                                >
                                    {w}
                                </button>
                            ))}
                            <div className="w-px h-3.5 bg-zinc-200 dark:bg-zinc-800 mx-0.5" />
                            {[
                                { id: 'float-left', label: 'G' },
                                { id: 'center', label: 'C' },
                                { id: 'float-right', label: 'D' },
                            ].map((opt) => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => editor.chain().focus().updateAttributes('image', getNextImageAttrsForAlign(selectedWidth, opt.id)).run()}
                                    className={`px-2 py-0.5 rounded-lg border transition-colors ${
                                        selectedAlign === opt.id
                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white font-bold'
                                            : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                    }`}
                                    title={opt.id === 'float-left' ? 'Gauche + texte' : opt.id === 'center' ? 'Centré' : 'Droite + texte'}
                                >
                                    {opt.label}
                                </button>
                            ))}
                            <button
                                type="button"
                                onClick={() => editor.chain().focus().deleteSelection().run()}
                                className="p-1 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20"
                                title="Supprimer l'image"
                            >
                                <Trash2 size={11} />
                            </button>
                        </div>
                    )}
                </div>
            )}

            <div className={`flex-1 overflow-y-auto ${isZenMode ? 'custom-scrollbar-none' : ''}`}>
                <div className={`mx-auto py-12 ${isZenMode ? 'w-full max-w-7xl px-8' : 'w-full px-4 md:px-12 max-w-4xl'}`}>
                    <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-2xl min-h-[1122px] px-12 py-16 flex flex-col relative">
                        {header}
                        <input
                            ref={titleRef}
                            type="text"
                            defaultValue={initialTitle}
                            onChange={() => onUpdate(titleRef.current?.value ?? '', editor?.getHTML() || initialContent)}
                            onBlur={() => {
                                const val = (titleRef.current?.value || '').trim();
                                if (!val && titleRef.current) {
                                    titleRef.current.value = 'Sans titre';
                                    onUpdate('Sans titre', editor?.getHTML() || initialContent);
                                }
                            }}
                            className={`w-full ${isZenMode ? 'text-5xl' : 'text-4xl'} font-black bg-transparent outline-none mb-10 text-slate-900 dark:text-white placeholder:text-slate-200 dark:placeholder:text-slate-800 leading-tight`}
                            placeholder="Titre du document..."
                        />
                        <div className={`prose dark:prose-invert max-w-none flex-1 outline-none ${isZenMode ? 'text-xl' : 'text-lg'} leading-loose`}>
                            {editor ? <EditorContent editor={editor} className="outline-none h-full min-h-[500px]" /> : <div className="animate-pulse h-full bg-slate-100 dark:bg-slate-800 rounded"></div>}
                        </div>
                    </div>
                </div>
            </div>

            <style>{`
                .ProseMirror { outline: none !important; min-height: 500px; }
                .ProseMirror::after { content: ''; display: table; clear: both; }
                .ProseMirror h1, .ProseMirror h2, .ProseMirror hr { clear: both; }
                .ProseMirror mark { background-color: #fef08a; color: #09090b; padding: 0 2px; border-radius: 2px; }
                .ProseMirror u { text-decoration: underline; text-underline-offset: 3px; }
                .ProseMirror hr { border: none; border-top: 1px solid #3f3f46; margin: 1.5rem 0; }
                .ProseMirror ul[data-type="taskList"] { padding-left: 0.25rem; list-style: none; margin: 0.75rem 0; }
                .ProseMirror p.is-editor-empty:first-child::before {
                    content: attr(data-placeholder);
                    float: left;
                    color: #adb5bd;
                    pointer-events: none;
                    height: 0;
                }
                .collaboration-cursor__caret {
                    border-left: 1px solid #0D0D0D;
                    border-right: 1px solid #0D0D0D;
                    margin-left: -1px;
                    margin-right: -1px;
                    pointer-events: none;
                    position: relative;
                    word-break: normal;
                }
                .collaboration-cursor__label {
                    border-radius: 3px 3px 3px 0;
                    color: #0D0D0D;
                    font-size: 12px;
                    font-style: normal;
                    font-weight: 600;
                    left: -1px;
                    line-height: normal;
                    padding: 0.1rem 0.3rem;
                    position: absolute;
                    top: -1.4em;
                    user-select: none;
                    white-space: nowrap;
                }
            `}</style>
        </div>
    );
}
