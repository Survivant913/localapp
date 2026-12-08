import React, { useEffect, useState, useRef } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Collaboration from '@tiptap/extension-collaboration';
import CollaborationCaret from '@tiptap/extension-collaboration-caret';
import Highlight from '@tiptap/extension-highlight';
import * as Y from 'yjs';
import { SupabaseBroadcastProvider } from './SupabaseBroadcastProvider';
import { supabase } from './supabaseClient';
import TextAlign from '@tiptap/extension-text-align';
import { 
    Bold, Italic, Underline, Strikethrough, List, ListOrdered,
    Heading1, Heading2, Heading3, Pilcrow, Quote, Maximize2, Minimize2, Printer, Highlighter,
    AlignLeft, AlignCenter, AlignRight, AlignJustify, Code, Code2, Minus, Link2, Unlink, Check, X
} from 'lucide-react';

const colors = ['#958DF1', '#F98181', '#FBBC88', '#FAF594', '#70CFF8', '#94FADB', '#B9F18D'];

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
    const titleRef = useRef(null);
    const hasSeededRef = useRef(false);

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
                link: {
                    openOnClick: false,
                    HTMLAttributes: {
                        class: 'text-blue-600 dark:text-blue-400 underline underline-offset-2 cursor-pointer',
                    },
                },
            }),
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
        onUpdate: ({ editor }) => {
            const html = editor.getHTML();
            const currentTitle = titleRef.current?.value ?? '';
            onUpdate(currentTitle.trim() ? currentTitle : 'Sans titre', html);
        },
    }, [pageId]);

    useEffect(() => {
        hasSeededRef.current = false;
    }, [pageId]);

    useEffect(() => {
        if (!editor || !initialContent || hasSeededRef.current) return;
        
        // Wait to see if we receive state from other users via broadcast
        const timer = setTimeout(() => {
            if (hasSeededRef.current) return;
            const fragment = ydoc.getXmlFragment('default');
            // If the document is still completely empty (no nodes at all), it means
            // we are the first user to open it, so we load the DB content.
            if (fragment.firstChild === null) {
                hasSeededRef.current = true;
                editor.commands.setContent(initialContent, false);
            }
        }, 600);
        
        return () => clearTimeout(timer);
    }, [editor, initialContent, ydoc]);

    const ToolbarButton = ({ onClick, isActive, icon: Icon, title }) => (
        <button 
            onClick={(e) => { e.preventDefault(); onClick(); }}
            className={`p-2 rounded-lg transition-colors ${isActive ? 'bg-zinc-900 text-white dark:bg-white dark:text-[#09090b]' : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white'}`}
            title={title}
        >
            <Icon size={17}/>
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
                        <ToolbarButton onClick={() => editor.chain().focus().toggleCode().run()} isActive={editor.isActive('code')} icon={Code} title="Code en ligne" />
                        <div className="flex items-center">
                            <ToolbarButton onClick={() => editor.chain().focus().toggleHighlight().run()} isActive={editor.isActive('highlight')} icon={Highlighter} title="Surligner" />
                            <input 
                                type="color" 
                                onInput={(e) => editor.chain().focus().setHighlight({ color: e.target.value }).run()}
                                value={editor.getAttributes('highlight').color || '#fef08a'}
                                className="w-5 h-5 ml-1 p-0 border border-zinc-200 dark:border-zinc-700 cursor-pointer rounded bg-transparent [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch]:rounded"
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
                        <ToolbarButton onClick={() => editor.chain().focus().toggleBlockquote().run()} isActive={editor.isActive('blockquote')} icon={Quote} title="Citation" />
                        <ToolbarButton onClick={() => editor.chain().focus().toggleCodeBlock().run()} isActive={editor.isActive('codeBlock')} icon={Code2} title="Bloc de code" />
                        <ToolbarButton onClick={() => editor.chain().focus().setHorizontalRule().run()} isActive={false} icon={Minus} title="Séparateur horizontal" />
                        <ToolbarButton
                            onClick={() => {
                                if (editor.isActive('link')) {
                                    editor.chain().focus().unsetLink().run();
                                    setShowLinkInput(false);
                                } else {
                                    setLinkUrl(editor.getAttributes('link').href || '');
                                    setShowLinkInput(v => !v);
                                }
                            }}
                            isActive={editor.isActive('link') || showLinkInput}
                            icon={editor.isActive('link') ? Unlink : Link2}
                            title={editor.isActive('link') ? 'Retirer le lien' : 'Ajouter un lien'}
                        />
                        <div className="flex-1"></div>
                        <div className="flex items-center gap-1.5">
                            <button onClick={onToggleZenMode} className="p-2 text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-all" title="Mode Zen (Focus)"><Maximize2 size={17}/></button>
                            <button onClick={() => onPrint && onPrint(editor?.getHTML(), titleRef.current?.value)} className="p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors" title="Imprimer"><Printer size={17}/></button>
                        </div>
                    </div>

                    {showLinkInput && (
                        <form onSubmit={applyLink} className="px-3 py-2 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center gap-2">
                            <Link2 size={14} className="text-zinc-400 shrink-0" />
                            <input
                                autoFocus
                                type="text"
                                value={linkUrl}
                                onChange={e => setLinkUrl(e.target.value)}
                                placeholder="https://exemple.com"
                                className="flex-1 max-w-md px-2.5 py-1 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                            />
                            <button type="submit" className="p-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]"><Check size={13} /></button>
                            <button type="button" onClick={() => setShowLinkInput(false)} className="p-1.5 text-zinc-400 hover:text-zinc-600"><X size={13} /></button>
                        </form>
                    )}
                </div>
            )}
            {isZenMode && (
                <div className="absolute top-6 right-10 z-50 animate-in fade-in slide-in-from-top-4 duration-500">
                    <button 
                        onClick={onToggleZenMode}
                        className="flex items-center gap-2 px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 rounded-full text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-all shadow-lg border border-slate-200 dark:border-slate-700"
                    >
                        <Minimize2 size={14}/> Quitter le mode Focus
                    </button>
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
                .ProseMirror mark { background-color: #fef08a; color: #09090b; padding: 0 2px; border-radius: 2px; }
                .ProseMirror u { text-decoration: underline; text-underline-offset: 3px; }
                .ProseMirror code { background: rgba(113, 113, 122, 0.16); padding: 0.15rem 0.35rem; border-radius: 0.35rem; font-size: 0.88em; }
                .ProseMirror pre { background: #18181b; color: #f4f4f5; padding: 0.9rem 1rem; border-radius: 0.75rem; overflow-x: auto; }
                .ProseMirror pre code { background: transparent; padding: 0; color: inherit; }
                .ProseMirror hr { border: none; border-top: 1px solid #3f3f46; margin: 1.5rem 0; }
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

