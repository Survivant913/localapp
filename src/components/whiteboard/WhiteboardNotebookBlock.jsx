import { useEffect, useMemo, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import {
    AlignCenter,
    AlignJustify,
    AlignLeft,
    AlignRight,
    Baseline,
    Bold,
    BookOpen,
    Check,
    CheckSquare,
    ChevronDown,
    ChevronUp,
    GripVertical,
    Heading1,
    Heading2,
    Heading3,
    Highlighter,
    Image as ImageIcon,
    Italic,
    Link2,
    List,
    ListOrdered,
    Maximize2,
    Minus,
    PanelLeft,
    Pilcrow,
    Quote,
    Strikethrough,
    Trash2,
    Underline,
    Unlink,
    Upload,
    X,
} from 'lucide-react';
import {
    getNextImageAttrsForAlign,
    normalizeImgAlign,
    normalizeImgWidth,
    TaskList,
    TextColor,
} from '../../utils/tiptapExtensions';
import {
    InteractiveCallout,
    InteractiveTaskItem,
    ResizableImage,
    toHexColor,
} from '../../utils/tiptapRichNodes';
import {
    computeNotebookMetrics,
    getWhiteboardColor,
    stripHtmlToText,
} from '../../utils/whiteboardEngine';
import { compressImageFileToDataUrl } from './WhiteboardMediaModal';

function NotebookRichEditor({
    el,
    isLocked,
    isFocusMode,
    canEdit,
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
    onToggleCollapse,
    onOpenFocus,
}) {
    const [, setUiTick] = useState(0);
    const [showLinkInput, setShowLinkInput] = useState(false);
    const [linkUrl, setLinkUrl] = useState('');
    const [showImagePanel, setShowImagePanel] = useState(false);
    const [imageUrl, setImageUrl] = useState('');
    const [imageAlt, setImageAlt] = useState('');
    const [imageBusy, setImageBusy] = useState(false);
    const [imageErr, setImageErr] = useState('');

    const color = getWhiteboardColor(el.color);
    const initialHtml = typeof el.contentHtml === 'string' && el.contentHtml.trim() ? el.contentHtml : '<p></p>';
    const lastSentHtmlRef = useRef(initialHtml);
    const onUpdateRef = useRef(onUpdateElement);
    const editorRef = useRef(null);

    useEffect(() => {
        onUpdateRef.current = onUpdateElement;
    }, [onUpdateElement]);

    const keepSelectNoDrag = (e) => {
        onSelectElement?.(el.id);
        e.stopPropagation();
    };

    const editor = useEditor({
        extensions: [
            StarterKit.configure({
                undoRedo: true,
                code: false,
                codeBlock: false,
                heading: { levels: [1, 2, 3] },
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
            Highlight.configure({ multicolor: true }),
            TextAlign.configure({ types: ['heading', 'paragraph'] }),
        ],
        content: initialHtml,
        editable: !isLocked,
        editorProps: {
            attributes: {
                class: `prose dark:prose-invert max-w-none focus:outline-none ${
                    isFocusMode
                        ? 'text-base sm:text-[17px] leading-relaxed [&_h1]:text-2xl [&_h2]:text-xl [&_h3]:text-lg'
                        : 'text-xs sm:text-[13px] leading-relaxed [&_h1]:text-base [&_h2]:text-sm [&_h3]:text-xs'
                } [&_*]:my-1.5 [&_h1]:font-black [&_h2]:font-bold [&_h3]:font-bold [&_strong]:font-bold [&_strong]:text-zinc-950 dark:[&_strong]:text-white [&_ul:not([data-type="taskList"])]:list-disc [&_ul:not([data-type="taskList"])]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:border-l-2 [&_blockquote]:border-zinc-400 [&_blockquote]:pl-3 [&_blockquote]:italic [&_hr]:my-3`,
            },
            handlePaste: (_view, event) => {
                if (isLocked) return false;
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
                if (moved || isLocked) return false;
                const file = Array.from(event.dataTransfer?.files || []).find((f) => f.type?.startsWith('image/'));
                if (!file) return false;
                event.preventDefault();
                event.stopPropagation();
                compressImageFileToDataUrl(file, 1100, 0.82)
                    .then((compressed) => {
                        const ed = editorRef.current;
                        if (!ed) return;
                        const pos = view.posAtCoords({ left: event.clientX, top: event.clientY });
                        if (pos && typeof pos.pos === 'number') {
                            ed.chain().focus().setTextSelection(pos.pos).setImage({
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
        onUpdate: ({ editor: ed }) => {
            const html = ed.getHTML();
            if (html === lastSentHtmlRef.current) return;
            lastSentHtmlRef.current = html;
            onUpdateRef.current?.(el.id, {
                contentHtml: html,
                contentText: ed.getText(),
            });
        },
        onSelectionUpdate: () => setUiTick((t) => (t + 1) % 10000),
        onTransaction: () => setUiTick((t) => (t + 1) % 10000),
    }, [el.id, isFocusMode]);

    useEffect(() => {
        editorRef.current = editor;
    }, [editor]);

    useEffect(() => {
        if (!editor) return;
        editor.setEditable(!isLocked);
    }, [editor, isLocked]);

    useEffect(() => {
        if (!editor) return;
        const incoming = typeof el.contentHtml === 'string' && el.contentHtml.trim() ? el.contentHtml : '<p></p>';
        if (!editor.isFocused && incoming !== editor.getHTML()) {
            lastSentHtmlRef.current = incoming;
            editor.commands.setContent(incoming, false);
        }
    }, [editor, el.contentHtml]);

    const currentHtml = editor ? editor.getHTML() : initialHtml;
    const metrics = useMemo(() => computeNotebookMetrics(currentHtml), [currentHtml]);

    const applyLink = (e) => {
        e.preventDefault();
        const trimmed = linkUrl.trim();
        if (!trimmed) {
            editor?.chain().focus().unsetLink().run();
            setShowLinkInput(false);
            return;
        }
        const safe = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
        editor?.chain().focus().setLink({ href: safe }).run();
        setShowLinkInput(false);
        setLinkUrl('');
    };

    const insertImageFromUrl = (e) => {
        e.preventDefault();
        if (!editor) return;
        const raw = imageUrl.trim();
        if (!raw) return;
        if (!/^https?:\/\//i.test(raw)) {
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

    const handleCollapseClick = () => {
        const html = editor ? editor.getHTML() : initialHtml;
        const text = editor ? editor.getText() : stripHtmlToText(html);
        onToggleCollapse?.(html, text);
    };

    return (
        <div
            onDrop={(e) => e.stopPropagation()}
            className={`w-full h-full rounded-xl border-2 ${color.cardBorder} bg-white dark:bg-[#141417] shadow-xl flex flex-col overflow-hidden select-none`}
        >
            {/* EN-TÊTE */}
            <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    {!isFocusMode && <GripVertical size={13} className="text-zinc-400 shrink-0" />}
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color.swatch }} />
                    <BookOpen size={13} style={{ color: color.swatch }} className="shrink-0" />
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
                        onChange={(e) => onUpdateElement?.(el.id, { title: e.target.value })}
                        placeholder="Titre du bloc..."
                        className={`bg-transparent font-bold text-zinc-900 dark:text-white outline-none min-w-0 flex-1 truncate ${
                            isFocusMode ? 'text-base sm:text-lg' : 'text-xs font-mono uppercase tracking-wider'
                        }`}
                    />
                </div>

                <div className="flex items-center gap-1.5 shrink-0" onPointerDown={keepSelectNoDrag}>
                    <span className="text-[10px] font-mono text-zinc-400 hidden sm:inline">
                        {metrics.wordCount} mot{metrics.wordCount > 1 ? 's' : ''}
                    </span>
                    {metrics.tasksTotal > 0 && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold">
                            ✓ {metrics.tasksDone}/{metrics.tasksTotal}
                        </span>
                    )}
                    {!isFocusMode && onOpenFocus && (
                        <button
                            type="button"
                            onClick={() => onOpenFocus(el.id)}
                            className="p-1 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors"
                            title="Plein écran (Mode Focus)"
                        >
                            <Maximize2 size={11} />
                        </button>
                    )}
                    {!isFocusMode && (
                        <button
                            type="button"
                            onClick={handleCollapseClick}
                            className="px-2 py-1 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-[10px] font-mono font-bold hover:opacity-90 flex items-center gap-1 transition-opacity"
                            title="Replier en fiche compacte"
                        >
                            <ChevronUp size={12} />
                            <span>Replier</span>
                        </button>
                    )}
                    {canEdit && !el.locked && onDeleteElement && !isFocusMode && (
                        <button
                            type="button"
                            onClick={() => onDeleteElement(el.id)}
                            className="p-1 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            title="Supprimer ce bloc"
                        >
                            <Trash2 size={12} />
                        </button>
                    )}
                </div>
            </div>

            {/* BARRE D'OUTILS COMPLÈTE TYPE CARNET */}
            {!isLocked && editor && (
                <div
                    onPointerDown={keepSelectNoDrag}
                    className="border-b border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090b]/55 shrink-0"
                >
                    <div className="px-2.5 py-1.5 flex flex-wrap items-center gap-0.5">
                        <ToolBtn active={editor.isActive('paragraph')} icon={Pilcrow} label="Texte normal" onClick={() => editor.chain().focus().setParagraph().run()} />
                        <ToolBtn active={editor.isActive('heading', { level: 1 })} icon={Heading1} label="Titre 1" onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} />
                        <ToolBtn active={editor.isActive('heading', { level: 2 })} icon={Heading2} label="Titre 2" onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} />
                        <ToolBtn active={editor.isActive('heading', { level: 3 })} icon={Heading3} label="Titre 3" onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} />
                        <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-800 mx-1" />

                        <ToolBtn active={editor.isActive('bold')} icon={Bold} label="Gras (Ctrl+B)" onClick={() => editor.chain().focus().toggleBold().run()} />
                        <ToolBtn active={editor.isActive('italic')} icon={Italic} label="Italique (Ctrl+I)" onClick={() => editor.chain().focus().toggleItalic().run()} />
                        <ToolBtn active={editor.isActive('underline')} icon={Underline} label="Souligner (Ctrl+U)" onClick={() => editor.chain().focus().toggleUnderline().run()} />
                        <ToolBtn active={editor.isActive('strike')} icon={Strikethrough} label="Barré" onClick={() => editor.chain().focus().toggleStrike().run()} />

                        <div className="flex items-center">
                            <ToolBtn
                                active={editor.isActive('textColor')}
                                icon={Baseline}
                                label={editor.isActive('textColor') ? 'Retirer la couleur du texte' : 'Couleur du texte'}
                                onClick={() => {
                                    if (editor.isActive('textColor')) editor.chain().focus().unsetTextColor().run();
                                    else editor.chain().focus().setTextColor('#3b82f6').run();
                                }}
                            />
                            <input
                                type="color"
                                onMouseDown={(e) => e.stopPropagation()}
                                onInput={(e) => editor.chain().focus().setTextColor(e.target.value).run()}
                                value={toHexColor(editor.getAttributes('textColor').color, '#3b82f6')}
                                className="w-4 h-4 ml-0.5 p-0 border border-zinc-200 dark:border-zinc-700 cursor-pointer rounded bg-transparent [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch]:rounded"
                                title="Choisir la couleur du texte"
                            />
                        </div>

                        <div className="flex items-center">
                            <ToolBtn
                                active={editor.isActive('highlight')}
                                icon={Highlighter}
                                label="Surligner"
                                onClick={() => editor.chain().focus().toggleHighlight().run()}
                            />
                            <input
                                type="color"
                                onMouseDown={(e) => e.stopPropagation()}
                                onInput={(e) => editor.chain().focus().setHighlight({ color: e.target.value }).run()}
                                value={toHexColor(editor.getAttributes('highlight').color, '#fef08a')}
                                className="w-4 h-4 ml-0.5 p-0 border border-zinc-200 dark:border-zinc-700 cursor-pointer rounded bg-transparent [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch]:rounded"
                                title="Couleur du surligneur"
                            />
                        </div>
                        <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-800 mx-1" />

                        <ToolBtn active={editor.isActive({ textAlign: 'left' })} icon={AlignLeft} label="Aligner à gauche" onClick={() => editor.chain().focus().setTextAlign('left').run()} />
                        <ToolBtn active={editor.isActive({ textAlign: 'center' })} icon={AlignCenter} label="Centrer" onClick={() => editor.chain().focus().setTextAlign('center').run()} />
                        <ToolBtn active={editor.isActive({ textAlign: 'right' })} icon={AlignRight} label="Aligner à droite" onClick={() => editor.chain().focus().setTextAlign('right').run()} />
                        <ToolBtn active={editor.isActive({ textAlign: 'justify' })} icon={AlignJustify} label="Justifier" onClick={() => editor.chain().focus().setTextAlign('justify').run()} />
                        <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-800 mx-1" />

                        <ToolBtn active={editor.isActive('bulletList')} icon={List} label="Liste à puces" onClick={() => editor.chain().focus().toggleBulletList().run()} />
                        <ToolBtn active={editor.isActive('orderedList')} icon={ListOrdered} label="Liste numérotée" onClick={() => editor.chain().focus().toggleOrderedList().run()} />
                        <ToolBtn active={editor.isActive('taskList')} icon={CheckSquare} label="Cases à cocher" onClick={() => editor.chain().focus().toggleTaskList().run()} />
                        <ToolBtn active={editor.isActive('callout')} icon={PanelLeft} label="Encadré (Info / Important / Validé)" onClick={() => editor.chain().focus().toggleCallout().run()} />
                        <ToolBtn active={editor.isActive('blockquote')} icon={Quote} label="Citation" onClick={() => editor.chain().focus().toggleBlockquote().run()} />
                        <ToolBtn active={false} icon={Minus} label="Séparateur horizontal" onClick={() => editor.chain().focus().setHorizontalRule().run()} />

                        <ToolBtn
                            active={editor.isActive('link') || showLinkInput}
                            icon={editor.isActive('link') ? Unlink : Link2}
                            label={editor.isActive('link') ? 'Retirer le lien' : 'Ajouter un lien'}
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
                        />
                        <ToolBtn
                            active={isImageSelected || showImagePanel}
                            icon={ImageIcon}
                            label="Insérer une image (PC ou lien)"
                            onClick={() => {
                                setShowLinkInput(false);
                                setImageErr('');
                                setShowImagePanel((v) => !v);
                            }}
                        />
                    </div>

                    {showLinkInput && (
                        <form onSubmit={applyLink} className="px-2.5 py-1.5 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] flex items-center gap-2">
                            <Link2 size={13} className="text-zinc-400 shrink-0" />
                            <input
                                autoFocus
                                type="text"
                                value={linkUrl}
                                onKeyDown={(e) => e.stopPropagation()}
                                onChange={(e) => setLinkUrl(e.target.value)}
                                placeholder="https://exemple.com"
                                className="flex-1 min-w-0 px-2 py-1 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded text-xs outline-none text-zinc-900 dark:text-white"
                            />
                            <button type="submit" className="p-1 rounded bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]"><Check size={12} /></button>
                            <button type="button" onClick={() => setShowLinkInput(false)} className="p-1 text-zinc-400 hover:text-zinc-600"><X size={12} /></button>
                        </form>
                    )}

                    {showImagePanel && (
                        <form onSubmit={insertImageFromUrl} className="px-2.5 py-1.5 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] flex flex-wrap items-center gap-1.5">
                            <label className="px-2 py-1 rounded bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-[11px] font-mono font-bold cursor-pointer hover:opacity-90 flex items-center gap-1 shrink-0">
                                <Upload size={12} />
                                {imageBusy ? 'Compression...' : 'PC'}
                                <input
                                    type="file"
                                    accept="image/*"
                                    disabled={imageBusy}
                                    onChange={handleImageFileUpload}
                                    className="hidden"
                                />
                            </label>
                            <input
                                autoFocus
                                type="text"
                                value={imageUrl}
                                onKeyDown={(e) => e.stopPropagation()}
                                onChange={(e) => { setImageUrl(e.target.value); setImageErr(''); }}
                                placeholder="https://.../photo.jpg"
                                className="flex-1 min-w-[140px] px-2 py-1 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded text-xs outline-none text-zinc-900 dark:text-white"
                            />
                            <input
                                type="text"
                                value={imageAlt}
                                onKeyDown={(e) => e.stopPropagation()}
                                onChange={(e) => setImageAlt(e.target.value)}
                                placeholder="Légende..."
                                className="w-24 px-2 py-1 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded text-xs outline-none text-zinc-900 dark:text-white"
                            />
                            <button type="submit" disabled={imageBusy} className="p-1 rounded bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] disabled:opacity-40"><Check size={12} /></button>
                            <button type="button" onClick={() => setShowImagePanel(false)} className="p-1 text-zinc-400 hover:text-zinc-600"><X size={12} /></button>
                            {imageErr && <span className="text-[10px] font-mono text-rose-500 w-full">{imageErr}</span>}
                        </form>
                    )}

                    {isImageSelected && !showImagePanel && (
                        <div className="px-2.5 py-1 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                            <span className="text-zinc-500">Largeur ({selectedWidth}) :</span>
                            {['25%', '45%', '65%', '100%'].map((w) => (
                                <button
                                    key={w}
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => editor.chain().focus().updateAttributes('image', { width: w }).run()}
                                    className={`px-1.5 py-0.5 rounded border ${
                                        selectedWidth === w
                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white font-bold'
                                            : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                                    }`}
                                >
                                    {w}
                                </button>
                            ))}
                            <div className="w-px h-3.5 bg-zinc-200 dark:bg-zinc-800" />
                            {[
                                { id: 'float-left', label: 'Gauche + texte' },
                                { id: 'center', label: 'Centré' },
                                { id: 'float-right', label: 'Droite + texte' },
                            ].map((opt) => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => editor.chain().focus().updateAttributes('image', getNextImageAttrsForAlign(selectedWidth, opt.id)).run()}
                                    className={`px-1.5 py-0.5 rounded border ${
                                        selectedAlign === opt.id
                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white font-bold'
                                            : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            ))}
                            <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => editor.chain().focus().deleteSelection().run()}
                                className="ml-auto px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold"
                            >
                                Supprimer
                            </button>
                        </div>
                    )}
                </div>
            )}

            {/* CONTENU ÉDITABLE */}
            <div
                onPointerDown={keepSelectNoDrag}
                onWheel={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                        editor?.commands?.blur();
                        return;
                    }
                    e.stopPropagation();
                }}
                onClick={() => {
                    if (!isLocked && editor && !editor.isFocused) {
                        editor.commands.focus();
                    }
                }}
                className={`wb-notebook-prose flex-1 min-h-0 overflow-y-auto custom-scrollbar select-text cursor-text ${
                    isFocusMode ? 'px-6 sm:px-12 py-6 w-full' : 'p-3.5'
                }`}
            >
                <EditorContent editor={editor} />
            </div>

            <style>{`
                .wb-notebook-prose .ProseMirror { outline: none !important; min-height: 120px; }
                .wb-notebook-prose .ProseMirror::after { content: ''; display: table; clear: both; }
                .wb-notebook-prose .ProseMirror h1,
                .wb-notebook-prose .ProseMirror h2,
                .wb-notebook-prose .ProseMirror h3,
                .wb-notebook-prose .ProseMirror hr { clear: both; }
                .wb-notebook-prose .ProseMirror mark { padding: 0 2px; border-radius: 2px; }
                .wb-notebook-prose .ProseMirror u { text-decoration: underline; text-underline-offset: 3px; }
                .wb-notebook-prose .ProseMirror hr { border: none; border-top: 1px solid rgba(113,113,122,0.45); margin: 0.9rem 0; }
                .wb-notebook-prose .ProseMirror ul[data-type="taskList"] { padding-left: 0.15rem; list-style: none; margin: 0.5rem 0; }
            `}</style>
        </div>
    );
}

function ToolBtn({ active, icon: IconComp, label, onClick }) {
    return (
        <button
            type="button"
            onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
            }}
            onClick={(e) => {
                e.stopPropagation();
                onClick?.();
            }}
            className={`p-1 rounded transition-colors ${
                active
                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-black shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
            }`}
            title={label}
        >
            <IconComp size={13} />
        </button>
    );
}

export default function WhiteboardNotebookBlock({
    el,
    canEdit,
    isFocusMode = false,
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
    onOpenFocus,
}) {
    const color = getWhiteboardColor(el.color);
    const isLocked = Boolean(el.locked) || !canEdit;
    const isCollapsed = isFocusMode ? false : el.collapsed !== false;

    const metrics = useMemo(
        () => computeNotebookMetrics(el.contentHtml || el.contentText || ''),
        [el.contentHtml, el.contentText]
    );

    const keepSelectNoDrag = (e) => {
        onSelectElement?.(el.id);
        e.stopPropagation();
    };

    const handleUnfold = () => {
        if (!canEdit || el.locked) {
            onOpenFocus?.(el.id);
            return;
        }
        const compactW = Math.max(165, Number(el.width || el.compactWidth || 232));
        const compactH = Math.max(68, Number(el.height || el.compactHeight || 108));
        const expandedW = Math.max(360, Number(el.expandedWidth || 580));
        const expandedH = Math.max(260, Number(el.expandedHeight || 480));
        onUpdateElement?.(el.id, {
            collapsed: false,
            compactWidth: compactW,
            compactHeight: compactH,
            width: expandedW,
            height: expandedH,
        });
    };

    const handleCollapse = (latestHtml, latestText) => {
        if (!canEdit || el.locked) return;
        const expandedW = Math.max(360, Number(el.width || el.expandedWidth || 580));
        const expandedH = Math.max(260, Number(el.height || el.expandedHeight || 480));
        const compactW = Math.max(165, Number(el.compactWidth || 232));
        const compactH = Math.max(68, Number(el.compactHeight || 108));
        onUpdateElement?.(el.id, {
            collapsed: true,
            expandedWidth: expandedW,
            expandedHeight: expandedH,
            width: compactW,
            height: compactH,
            contentHtml: latestHtml,
            contentText: latestText,
        });
    };

    if (isCollapsed) {
        const cardH = Number(el.height || 108);
        const cardW = Number(el.width || 232);
        const showPreview = cardH >= 88;
        const showCompactTextBtn = cardW >= 210;

        return (
            <div
                onDoubleClick={(e) => {
                    e.stopPropagation();
                    handleUnfold();
                }}
                style={{ borderLeftWidth: 3, borderLeftColor: color.swatch }}
                className={`w-full h-full rounded-xl border ${color.cardBorder} bg-white dark:bg-[#141417] shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between overflow-hidden select-none`}
            >
                <div className="px-2.5 py-2 flex items-center justify-between gap-1.5 shrink-0">
                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <GripVertical size={12} className="text-zinc-400 shrink-0" />
                        <BookOpen size={13} style={{ color: color.swatch }} className="shrink-0" />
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
                            onChange={(e) => onUpdateElement?.(el.id, { title: e.target.value })}
                            placeholder="Bloc Carnet..."
                            className="bg-transparent text-xs font-bold text-zinc-900 dark:text-white outline-none min-w-0 flex-1 truncate"
                        />
                    </div>

                    <div className="flex items-center gap-1 shrink-0" onPointerDown={keepSelectNoDrag}>
                        <button
                            type="button"
                            onClick={handleUnfold}
                            className="px-1.5 py-0.5 rounded-md bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-[10px] font-mono font-bold hover:opacity-90 flex items-center gap-0.5"
                            title="Déplier pour lire et modifier sur la toile"
                        >
                            <ChevronDown size={11} />
                            {showCompactTextBtn && <span>Déplier</span>}
                        </button>
                        {onOpenFocus && (
                            <button
                                type="button"
                                onClick={() => onOpenFocus(el.id)}
                                className="p-1 rounded-md text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                title="Ouvrir en plein écran (Focus)"
                            >
                                <Maximize2 size={11} />
                            </button>
                        )}
                        {!isLocked && onDeleteElement && (
                            <button
                                type="button"
                                onClick={() => onDeleteElement(el.id)}
                                className="p-1 rounded-md text-zinc-400 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity"
                                title="Supprimer"
                            >
                                <Trash2 size={11} />
                            </button>
                        )}
                    </div>
                </div>

                {showPreview && (
                    <div className="px-2.5 pb-2 pt-0.5 flex flex-col justify-between gap-1 min-h-0 flex-1">
                        <p className="text-[11px] leading-snug text-zinc-500 dark:text-zinc-400 line-clamp-2">
                            {metrics.previewText || 'Cliquer sur Déplier pour rédiger...'}
                        </p>
                        {(metrics.wordCount > 0 || metrics.tasksTotal > 0 || metrics.imageCount > 0) && (
                            <div className="flex items-center gap-1.5 text-[9px] font-mono text-zinc-400 pt-0.5">
                                {metrics.wordCount > 0 && <span>{metrics.wordCount} mots</span>}
                                {metrics.tasksTotal > 0 && (
                                    <span className="px-1 py-0.2 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold">
                                        ✓ {metrics.tasksDone}/{metrics.tasksTotal}
                                    </span>
                                )}
                                {metrics.imageCount > 0 && <span>{metrics.imageCount} img</span>}
                            </div>
                        )}
                    </div>
                )}
            </div>
        );
    }

    return (
        <NotebookRichEditor
            key={`${el.id}_${isFocusMode ? 'focus' : 'open'}`}
            el={el}
            isLocked={isLocked}
            isFocusMode={isFocusMode}
            canEdit={canEdit}
            onUpdateElement={onUpdateElement}
            onDeleteElement={onDeleteElement}
            onSelectElement={onSelectElement}
            onToggleCollapse={handleCollapse}
            onOpenFocus={onOpenFocus}
        />
    );
}
