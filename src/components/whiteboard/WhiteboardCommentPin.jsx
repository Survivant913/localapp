import { useState } from 'react';
import { MessageSquare, Check, Send, Trash2, X, RotateCcw } from 'lucide-react';
import { createElementId, getWhiteboardColor } from '../../utils/whiteboardEngine';

export default function WhiteboardCommentPin({
    el,
    canEdit,
    currentUserEmail,
    isOpen,
    onToggleOpen,
    onClose,
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
}) {
    const [replyText, setReplyText] = useState('');
    const color = getWhiteboardColor(el.color);
    const replies = Array.isArray(el.replies) ? el.replies : [];
    const isResolved = Boolean(el.resolved);
    const isLocked = Boolean(el.locked) || !canEdit;

    const keepSelectNoDrag = (e) => {
        onSelectElement?.(el.id);
        e.stopPropagation();
    };

    const handleSendReply = (e) => {
        e?.preventDefault();
        if (isLocked) return;
        const clean = replyText.trim();
        if (!clean) return;
        const nextReplies = [
            ...replies,
            {
                id: createElementId('msg'),
                authorEmail: currentUserEmail || 'Collaborateur',
                text: clean,
                createdAt: new Date().toISOString(),
            },
        ];
        onUpdateElement(el.id, { replies: nextReplies, resolved: false });
        setReplyText('');
    };

    const handleFieldKeyDown = (e) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            e.currentTarget.blur();
            onClose?.();
        }
        e.stopPropagation();
    };

    return (
        <div className="w-full h-full relative select-none">
            <button
                type="button"
                onClick={(e) => {
                    e.stopPropagation();
                    onSelectElement?.(el.id);
                    onToggleOpen?.(el.id);
                }}
                style={{
                    backgroundColor: isResolved ? '#10b981' : color.swatch,
                }}
                className={`w-10 h-10 rounded-full rounded-bl-sm border-2 border-white dark:border-zinc-900 text-white shadow-lg flex items-center justify-center transition-transform hover:scale-110 ${
                    isOpen ? 'ring-2 ring-blue-500 scale-110' : ''
                }`}
                title={isResolved ? 'Fil résolu' : `Commentaires (${replies.length})`}
            >
                {isResolved ? (
                    <Check size={15} strokeWidth={2.8} />
                ) : replies.length > 0 ? (
                    <span className="text-xs font-mono font-bold">{replies.length}</span>
                ) : (
                    <MessageSquare size={15} />
                )}
            </button>

            {isOpen && (
                <div
                    onPointerDown={keepSelectNoDrag}
                    onWheel={(e) => e.stopPropagation()}
                    className="absolute left-12 top-0 w-72 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] shadow-2xl z-[80] overflow-hidden flex flex-col"
                >
                    <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 flex items-center gap-1.5">
                            <MessageSquare size={12} style={{ color: color.swatch }} />
                            Fil ({replies.length})
                        </span>
                        <div className="flex items-center gap-1">
                            {!isLocked && (
                                <button
                                    type="button"
                                    onClick={() => onUpdateElement(el.id, { resolved: !isResolved })}
                                    className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold flex items-center gap-1 transition-colors ${
                                        isResolved
                                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                            : 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-emerald-500/15 hover:text-emerald-600'
                                    }`}
                                    title={isResolved ? 'Rouvrir le fil' : 'Marquer comme résolu'}
                                >
                                    {isResolved ? <><RotateCcw size={10} /> Rouvrir</> : <><Check size={10} /> Résolu</>}
                                </button>
                            )}
                            {!isLocked && onDeleteElement && (
                                <button
                                    type="button"
                                    onClick={() => onDeleteElement(el.id)}
                                    className="p-1 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10"
                                    title="Supprimer ce commentaire"
                                >
                                    <Trash2 size={12} />
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={onClose}
                                className="p-1 rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                title="Fermer"
                            >
                                <X size={12} />
                            </button>
                        </div>
                    </div>

                    <div className="max-h-52 overflow-y-auto custom-scrollbar p-2.5 space-y-2">
                        {replies.length === 0 ? (
                            <p className="text-[11px] text-zinc-400 italic py-2 text-center">
                                Aucune remarque pour le moment.
                            </p>
                        ) : (
                            replies.map((r) => (
                                <div key={r.id} className="rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200/70 dark:border-zinc-800/80 px-2.5 py-2 space-y-0.5">
                                    <div className="flex items-center justify-between gap-2 text-[9px] font-mono text-zinc-500">
                                        <span className="font-bold truncate">
                                            {String(r.authorEmail || 'Membre').split('@')[0]}
                                        </span>
                                        {r.createdAt && (
                                            <span>
                                                {new Date(r.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-xs text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap break-words leading-snug">
                                        {r.text}
                                    </p>
                                </div>
                            ))
                        )}
                    </div>

                    {!isLocked && (
                        <form onSubmit={handleSendReply} className="p-2 border-t border-zinc-200 dark:border-zinc-800 flex items-center gap-1.5 bg-zinc-50/70 dark:bg-[#09090b]/60">
                            <input
                                type="text"
                                autoFocus
                                value={replyText}
                                onKeyDown={handleFieldKeyDown}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder="Répondre ou noter..."
                                className="flex-1 min-w-0 bg-transparent outline-none text-xs text-zinc-900 dark:text-white placeholder-zinc-400 px-1"
                            />
                            <button
                                type="submit"
                                disabled={!replyText.trim()}
                                className="p-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black disabled:opacity-30"
                                title="Envoyer"
                            >
                                <Send size={11} />
                            </button>
                        </form>
                    )}
                </div>
            )}
        </div>
    );
}
