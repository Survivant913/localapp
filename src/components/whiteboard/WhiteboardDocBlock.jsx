import { useEffect, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
    FileText, GripVertical, Trash2, Heading1, Heading2, Pilcrow,
    List, ListOrdered, Quote, Minus, Bold, Italic, Link2, Unlink, Check, X
} from 'lucide-react';
import {
    handleTiptapLinkClick,
    insertOrApplyTiptapLink,
    TIPTAP_LINK_HTML_ATTRIBUTES,
} from '../../utils/tiptapExtensions';
import { docBlocksToHtml, getWhiteboardColor, stripHtmlToText } from '../../utils/whiteboardEngine';

export default function WhiteboardDocBlock({
    el,
    canEdit,
    isFocusMode = false,
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
}) {
    const [, setUiTick] = useState(0);
    const [showLinkInput, setShowLinkInput] = useState(false);
    const [linkUrl, setLinkUrl] = useState('');
    const color = getWhiteboardColor(el.color);
    const isLocked = Boolean(el.locked) || !canEdit;

    const initialHtml = typeof el.contentHtml === 'string'
        ? el.contentHtml
        : docBlocksToHtml(el.blocks);

    const lastSentHtmlRef = useRef(initialHtml);
    const onUpdateRef = useRef(onUpdateElement);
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
                heading: { levels: [1, 2, 3] },
                link: {
                    openOnClick: false,
                    autolink: true,
                    linkOnPaste: true,
                    HTMLAttributes: TIPTAP_LINK_HTML_ATTRIBUTES,
                },
            }),
        ],
        content: initialHtml,
        editable: !isLocked,
        editorProps: {
            handleClick: (view, pos, event) => handleTiptapLinkClick(view, pos, event),
            attributes: {
                class: `prose dark:prose-invert max-w-none focus:outline-none ${
                    isFocusMode ? 'text-sm sm:text-base leading-relaxed [&_h1]:text-xl [&_h2]:text-base' : 'text-xs leading-snug [&_h1]:text-sm [&_h2]:text-xs'
                } [&_*]:my-1 [&_h1]:font-bold [&_h2]:font-bold [&_strong]:font-bold [&_strong]:text-zinc-950 dark:[&_strong]:text-white [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4 [&_blockquote]:border-l-2 [&_blockquote]:border-zinc-400 [&_blockquote]:pl-3 [&_blockquote]:italic [&_hr]:my-2`,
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
        if (!editor) return;
        editor.setEditable(!isLocked);
    }, [editor, isLocked]);

    // Synchroniser les mises à jour externes (Focus <-> Toile, Ctrl+Z, collaborateurs) sans casser le curseur
    useEffect(() => {
        if (!editor) return;
        const incoming = typeof el.contentHtml === 'string'
            ? el.contentHtml
            : docBlocksToHtml(el.blocks);
        if (!editor.isFocused && incoming !== editor.getHTML()) {
            lastSentHtmlRef.current = incoming;
            editor.commands.setContent(incoming, false);
        }
    }, [editor, el.contentHtml, el.blocks]);

    const plainText = editor
        ? editor.getText()
        : (el.contentText || stripHtmlToText(initialHtml));
    const wordCount = plainText.trim()
        ? plainText.trim().split(/\s+/).filter(Boolean).length
        : 0;

    const toolbarBtns = editor ? [
        {
            id: 'bold',
            label: 'Gras (Ctrl+B)',
            icon: Bold,
            active: editor.isActive('bold'),
            run: () => editor.chain().focus().toggleBold().run(),
        },
        {
            id: 'italic',
            label: 'Italique (Ctrl+I)',
            icon: Italic,
            active: editor.isActive('italic'),
            run: () => editor.chain().focus().toggleItalic().run(),
        },
        { sep: true },
        {
            id: 'h1',
            label: 'Grand titre',
            icon: Heading1,
            active: editor.isActive('heading', { level: 1 }),
            run: () => editor.chain().focus().toggleHeading({ level: 1 }).run(),
        },
        {
            id: 'h2',
            label: 'Sous-titre',
            icon: Heading2,
            active: editor.isActive('heading', { level: 2 }),
            run: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
        },
        {
            id: 'p',
            label: 'Texte normal',
            icon: Pilcrow,
            active: !editor.isActive('heading') && !editor.isActive('blockquote'),
            run: () => editor.chain().focus().setParagraph().run(),
        },
        { sep: true },
        {
            id: 'bullet',
            label: 'Liste à puces',
            icon: List,
            active: editor.isActive('bulletList'),
            run: () => editor.chain().focus().toggleBulletList().run(),
        },
        {
            id: 'ordered',
            label: 'Liste numérotée',
            icon: ListOrdered,
            active: editor.isActive('orderedList'),
            run: () => editor.chain().focus().toggleOrderedList().run(),
        },
        {
            id: 'quote',
            label: 'Citation',
            icon: Quote,
            active: editor.isActive('blockquote'),
            run: () => editor.chain().focus().toggleBlockquote().run(),
        },
        {
            id: 'hr',
            label: 'Séparateur',
            icon: Minus,
            active: false,
            run: () => editor.chain().focus().setHorizontalRule().run(),
        },
        { sep: true },
        {
            id: 'link',
            label: editor.isActive('link') ? 'Retirer le lien' : 'Ajouter un lien',
            icon: editor.isActive('link') ? Unlink : Link2,
            active: editor.isActive('link') || showLinkInput,
            run: () => {
                if (editor.isActive('link')) {
                    editor.chain().focus().unsetLink().run();
                    setShowLinkInput(false);
                } else {
                    setLinkUrl(editor.getAttributes('link').href || '');
                    setShowLinkInput((v) => !v);
                }
            },
        },
    ] : [];

    const applyLink = (e) => {
        e.preventDefault();
        const res = insertOrApplyTiptapLink(editor, linkUrl);
        if (res === false) return;
        setShowLinkInput(false);
        setLinkUrl('');
    };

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
                        {wordCount} mot{wordCount > 1 ? 's' : ''}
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

            {/* BARRE FORMATAGE RICHE WYSIWYG */}
            {!isLocked && editor && (
                <div
                    onPointerDown={keepSelectNoDrag}
                    className="px-2.5 py-1.5 border-b border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090b]/50 flex flex-wrap items-center gap-1 shrink-0"
                >
                    {toolbarBtns.map((btn, idx) => {
                        if (btn.sep) {
                            return <div key={`sep_${idx}`} className="w-px h-3.5 bg-zinc-200 dark:bg-zinc-800 mx-0.5" />;
                        }
                        const Ico = btn.icon;
                        return (
                            <button
                                key={btn.id}
                                type="button"
                                onMouseDown={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                }}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    btn.run();
                                }}
                                className={`p-1 rounded text-[10px] font-mono font-bold transition-colors ${
                                    btn.active
                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-black shadow-sm'
                                        : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                                }`}
                                title={btn.label}
                            >
                                <Ico size={12} />
                            </button>
                        );
                    })}
                </div>
            )}

            {showLinkInput && !isLocked && (
                <form
                    onSubmit={applyLink}
                    onPointerDown={keepSelectNoDrag}
                    className="px-2.5 py-1.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center gap-1.5 shrink-0"
                >
                    <Link2 size={12} className="text-zinc-400 shrink-0" />
                    <input
                        autoFocus
                        type="text"
                        value={linkUrl}
                        onKeyDown={(e) => e.stopPropagation()}
                        onChange={(e) => setLinkUrl(e.target.value)}
                        placeholder="https://exemple.com"
                        className="flex-1 min-w-0 px-2 py-0.5 rounded bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 text-[11px] outline-none text-zinc-900 dark:text-white"
                    />
                    <button type="submit" className="p-1 rounded bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]"><Check size={11} /></button>
                    <button type="button" onClick={() => setShowLinkInput(false)} className="p-1 text-zinc-400 hover:text-zinc-600"><X size={11} /></button>
                </form>
            )}

            {/* ÉDITEUR WYSIWYG */}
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
                className={`flex-1 min-h-0 overflow-y-auto custom-scrollbar select-text cursor-text ${
                    isFocusMode ? 'p-6 sm:px-12 w-full' : 'p-3'
                }`}
            >
                <EditorContent editor={editor} />
            </div>
        </div>
    );
}
