import { useState, useEffect, useRef, useMemo } from 'react';
import { supabase } from '../supabaseClient';
import {
    Send, Search, Trash2, Copy, CornerUpLeft, Check, X,
    Users, MessageSquare
} from 'lucide-react';

const formatMessageDay = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    if (sameDay(d, today)) return "Aujourd'hui";
    if (sameDay(d, yesterday)) return 'Hier';
    return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
};

const formatMessageTime = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
};

export default function WorkspaceChat({ venture, currentUserEmail, ventureShares = [] }) {
    const cleanCurrentEmail = (currentUserEmail || '').trim().toLowerCase();

    const [messages, setMessages] = useState([]);
    const [newMessage, setNewMessage] = useState('');
    const [loading, setLoading] = useState(true);
    const [sending, setSending] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [replyingTo, setReplyingTo] = useState(null);
    const [copiedId, setCopiedId] = useState(null);
    const [typingUsers, setTypingUsers] = useState({}); // email -> timestamp

    const messagesEndRef = useRef(null);
    const textareaRef = useRef(null);
    const channelRef = useRef(null);
    const lastTypingSentRef = useRef(0);
    const copyTimerRef = useRef(null);

    useEffect(() => {
        if (!venture?.id) return;
        const currentVentureId = venture.id;
        let isMounted = true;
        setLoading(true);
        setReplyingTo(null);
        setTypingUsers({});

        const fetchMessages = async () => {
            const { data, error } = await supabase
                .from('venture_chats')
                .select('*')
                .eq('venture_id', currentVentureId)
                .order('created_at', { ascending: true });
            if (!isMounted) return;
            if (error) console.error('Erreur chargement venture_chats:', error);
            setMessages(data || []);
            setLoading(false);
        };
        fetchMessages();

        const channel = supabase
            .channel(`venture_chats_${currentVentureId}`, { config: { broadcast: { self: false } } })
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'venture_chats', filter: `venture_id=eq.${currentVentureId}` },
                (payload) => {
                    if (!payload?.new) return;
                    setMessages(prev => (prev.some(m => String(m.id) === String(payload.new.id)) ? prev : [...prev, payload.new]));
                    const sender = payload.new.user_email?.toLowerCase();
                    if (sender) {
                        setTypingUsers(prev => {
                            if (!prev[sender]) return prev;
                            const next = { ...prev };
                            delete next[sender];
                            return next;
                        });
                    }
                }
            )
            .on(
                'postgres_changes',
                { event: 'DELETE', schema: 'public', table: 'venture_chats', filter: `venture_id=eq.${currentVentureId}` },
                (payload) => {
                    if (payload?.old?.id) {
                        setMessages(prev => prev.filter(m => String(m.id) !== String(payload.old.id)));
                    }
                }
            )
            .on('broadcast', { event: 'typing' }, ({ payload }) => {
                const who = payload?.email?.toLowerCase();
                if (!who || who === cleanCurrentEmail) return;
                setTypingUsers(prev => ({ ...prev, [who]: Date.now() }));
            })
            .subscribe();

        channelRef.current = channel;

        const pruneTimer = setInterval(() => {
            const cutoff = Date.now() - 3500;
            setTypingUsers(prev => {
                const active = {};
                let changed = false;
                Object.entries(prev).forEach(([k, ts]) => {
                    if (ts >= cutoff) active[k] = ts;
                    else changed = true;
                });
                return changed ? active : prev;
            });
        }, 1500);

        return () => {
            isMounted = false;
            clearInterval(pruneTimer);
            if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
            supabase.removeChannel(channel);
        };
    }, [venture?.id, cleanCurrentEmail]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages.length]);

    const collaborators = useMemo(() => {
        const emailSet = new Set();
        if (cleanCurrentEmail) emailSet.add(cleanCurrentEmail);
        (ventureShares || [])
            .filter(s => String(s.venture_id) === String(venture?.id))
            .forEach(s => {
                if (s.user_email) emailSet.add(s.user_email.trim().toLowerCase());
            });
        messages.forEach(m => {
            if (m.user_email) emailSet.add(m.user_email.trim().toLowerCase());
        });
        return [...emailSet];
    }, [cleanCurrentEmail, ventureShares, venture?.id, messages]);

    const notifyTyping = () => {
        const now = Date.now();
        if (now - lastTypingSentRef.current < 1800) return;
        lastTypingSentRef.current = now;
        channelRef.current?.send({
            type: 'broadcast',
            event: 'typing',
            payload: { email: cleanCurrentEmail },
        });
    };

    const sendMessage = async (e) => {
        if (e) e.preventDefault();
        if (!newMessage.trim() || sending) return;
        const body = newMessage.trim();
        const prevReply = replyingTo;
        const quotedPrefix = prevReply
            ? `> @${(prevReply.user_email || '').split('@')[0]} : ${(prevReply.message || '').replace(/\n+/g, ' ').slice(0, 90)}\n`
            : '';
        const finalText = `${quotedPrefix}${body}`;

        setSending(true);
        setNewMessage('');
        setReplyingTo(null);

        const { data: inserted, error } = await supabase
            .from('venture_chats')
            .insert([{
                venture_id: venture.id,
                user_email: cleanCurrentEmail || currentUserEmail,
                message: finalText,
            }])
            .select();

        setSending(false);
        if (error) {
            alert(`Impossible d'envoyer le message : ${error.message}`);
            setNewMessage(body);
            setReplyingTo(prevReply);
            return;
        }
        if (inserted && inserted.length > 0) {
            setMessages(prev => (prev.some(m => String(m.id) === String(inserted[0].id)) ? prev : [...prev, inserted[0]]));
        }
    };

    const deleteMessage = async (msgId) => {
        const { error } = await supabase.from('venture_chats').delete().eq('id', msgId);
        if (error) {
            alert(`Suppression impossible : ${error.message}`);
            return;
        }
        setMessages(prev => prev.filter(m => String(m.id) !== String(msgId)));
    };

    const copyMessage = (msg) => {
        navigator.clipboard?.writeText(msg.message || '');
        setCopiedId(msg.id);
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => setCopiedId(null), 1500);
    };

    const insertMention = (email) => {
        const handle = `@${email.split('@')[0]} `;
        setNewMessage(prev => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${handle}`);
        textareaRef.current?.focus();
    };

    const filteredMessages = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return messages;
        return messages.filter(m => `${m.message || ''} ${m.user_email || ''}`.toLowerCase().includes(q));
    }, [messages, searchQuery]);

    const activeTypers = Object.keys(typingUsers);

    if (loading) {
        return <div className="h-full flex items-center justify-center text-zinc-500 font-mono text-xs uppercase tracking-widest">Chargement de la discussion...</div>;
    }

    return (
        <div className="h-full flex flex-col bg-zinc-50 dark:bg-[#09090b]">
            {/* HEADER DISCUSSION */}
            <div className="px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3">
                    <span className="text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-2">
                        <MessageSquare size={15} /> Discussion projet
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-500 flex items-center gap-1">
                        <Users size={11} /> {collaborators.length} membre{collaborators.length > 1 ? 's' : ''}
                    </span>
                </div>

                <div className="flex items-center gap-2">
                    <div className="hidden md:flex items-center gap-1">
                        {collaborators.filter(e => e !== cleanCurrentEmail).slice(0, 4).map(email => (
                            <button
                                key={email}
                                onClick={() => insertMention(email)}
                                className="px-2 py-1 rounded-lg bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono text-zinc-600 dark:text-zinc-300 hover:border-zinc-400"
                                title={`Mentionner ${email}`}
                            >
                                @{email.split('@')[0]}
                            </button>
                        ))}
                    </div>
                    <div className="relative">
                        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            placeholder="Rechercher..."
                            className="w-40 focus:w-52 transition-all pl-8 pr-2.5 py-1.5 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                        />
                    </div>
                </div>
            </div>

            {/* MESSAGES */}
            <div className="flex-1 overflow-y-auto p-5 space-y-2 custom-scrollbar">
                {filteredMessages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-zinc-400 text-center">
                        <MessageSquare size={36} className="mb-3 opacity-40" />
                        <p className="text-xs font-mono uppercase tracking-wider">
                            {messages.length === 0 ? 'Aucun message. Commencez la discussion !' : 'Aucun message correspondant'}
                        </p>
                    </div>
                ) : (
                    filteredMessages.map((msg, idx) => {
                        const msgEmail = (msg.user_email || '').trim().toLowerCase();
                        const isMe = Boolean(cleanCurrentEmail && msgEmail === cleanCurrentEmail);
                        const prevMsg = filteredMessages[idx - 1];
                        const dayLabel = formatMessageDay(msg.created_at);
                        const prevDayLabel = prevMsg ? formatMessageDay(prevMsg.created_at) : '';
                        const showDaySeparator = dayLabel && dayLabel !== prevDayLabel;
                        const timeGapMs = prevMsg ? Math.abs(new Date(msg.created_at) - new Date(prevMsg.created_at)) : Infinity;
                        const isSameSenderAsPrev = !showDaySeparator && prevMsg && (prevMsg.user_email || '').trim().toLowerCase() === msgEmail && timeGapMs <= 5 * 60 * 1000;

                        const lines = (msg.message || '').split('\n');
                        const hasQuote = lines.length > 1 && lines[0].startsWith('> ');
                        const quoteText = hasQuote ? lines[0].slice(2) : null;
                        const bodyText = hasQuote ? lines.slice(1).join('\n') : msg.message;

                        return (
                            <div key={msg.id}>
                                {showDaySeparator && (
                                    <div className="flex items-center gap-3 my-4">
                                        <div className="flex-1 h-px bg-zinc-200 dark:bg-zinc-800" />
                                        <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-500 px-2">{dayLabel}</span>
                                        <div className="flex-1 h-px bg-zinc-200 dark:bg-zinc-800" />
                                    </div>
                                )}

                                <div className={`flex flex-col max-w-[80%] min-w-0 group ${isMe ? 'ml-auto items-end' : 'mr-auto items-start'} ${isSameSenderAsPrev ? 'mt-0.5' : 'mt-3'}`}>
                                    {!isSameSenderAsPrev && (
                                        <div className="flex items-center gap-2 mb-1 px-1">
                                            <span className="text-[10px] font-mono font-bold text-zinc-500">
                                                {isMe ? 'Vous' : (msg.user_email || 'Collaborateur')}
                                            </span>
                                            <span className="text-[10px] font-mono text-zinc-400">{formatMessageTime(msg.created_at)}</span>
                                        </div>
                                    )}

                                    <div className={`flex items-end gap-1.5 ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
                                        <div className={`px-3.5 py-2.5 rounded-2xl text-sm break-words whitespace-pre-wrap min-w-0 border ${
                                            isMe
                                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white rounded-br-sm'
                                                : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 rounded-bl-sm'
                                        }`}>
                                            {hasQuote && (
                                                <div className={`text-[11px] mb-1.5 pb-1.5 border-b ${isMe ? 'border-white/20 dark:border-black/15 opacity-80' : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}>
                                                    {quoteText}
                                                </div>
                                            )}
                                            {bodyText}
                                        </div>

                                        <div className="flex items-center gap-0.5 opacity-60 sm:opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                            <button
                                                onClick={() => { setReplyingTo(msg); textareaRef.current?.focus(); }}
                                                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                                title="Répondre"
                                            >
                                                <CornerUpLeft size={13} />
                                            </button>
                                            <button
                                                onClick={() => copyMessage(msg)}
                                                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                                title="Copier"
                                            >
                                                {copiedId === msg.id ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                                            </button>
                                            {isMe && (
                                                <button
                                                    onClick={() => deleteMessage(msg.id)}
                                                    className="p-1 rounded-lg text-zinc-400 hover:text-rose-500"
                                                    title="Supprimer"
                                                >
                                                    <Trash2 size={13} />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })
                )}
                <div ref={messagesEndRef} />
            </div>

            {/* INDICATEUR D'ÉCRITURE */}
            {activeTypers.length > 0 && (
                <div className="px-5 py-1 text-[11px] font-mono text-zinc-500 shrink-0">
                    {activeTypers.map(e => e.split('@')[0]).join(', ')} {activeTypers.length > 1 ? 'écrivent...' : 'écrit...'}
                </div>
            )}

            {/* BANDEAU RÉPONSE */}
            {replyingTo && (
                <div className="px-5 py-2 bg-zinc-100 dark:bg-[#111113] border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 text-xs shrink-0">
                    <div className="flex items-center gap-2 min-w-0 text-zinc-600 dark:text-zinc-300">
                        <CornerUpLeft size={13} className="shrink-0 text-zinc-400" />
                        <span className="font-mono font-bold shrink-0">{(replyingTo.user_email || '').split('@')[0]} :</span>
                        <span className="truncate text-zinc-500">{replyingTo.message}</span>
                    </div>
                    <button onClick={() => setReplyingTo(null)} className="text-zinc-400 hover:text-zinc-600"><X size={14} /></button>
                </div>
            )}

            {/* FORMULAIRE ENVOI */}
            <div className="p-4 bg-white dark:bg-[#111113] border-t border-zinc-200 dark:border-zinc-800 shrink-0">
                <form onSubmit={sendMessage} className="flex items-end gap-2">
                    <textarea
                        ref={textareaRef}
                        rows={Math.min(4, Math.max(1, newMessage.split('\n').length))}
                        value={newMessage}
                        onChange={e => {
                            setNewMessage(e.target.value);
                            notifyTyping();
                        }}
                        onKeyDown={e => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                sendMessage();
                            }
                        }}
                        placeholder="Écrire un message... (Entrée pour envoyer, Maj+Entrée pour ligne)"
                        className="flex-1 px-4 py-2.5 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-sm outline-none focus:border-zinc-500 text-zinc-900 dark:text-white resize-none max-h-32"
                    />
                    <button
                        type="submit"
                        disabled={!newMessage.trim() || sending}
                        className="bg-zinc-900 dark:bg-white hover:opacity-90 disabled:opacity-40 text-white dark:text-[#09090b] p-2.5 px-4 rounded-xl transition-all shrink-0"
                    >
                        <Send size={17} />
                    </button>
                </form>
            </div>
        </div>
    );
}
