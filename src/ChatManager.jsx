import { useState, useEffect, useRef, useMemo } from 'react';
import { 
  MessageSquare, Send, Plus, User, Check, X, Clock, 
  Trash2, Search, AlertCircle, Ban, Users, PanelLeft,
  LogOut, MoreVertical, Settings, UserPlus, Pencil, Edit2, 
  Reply, CornerDownRight, Pin, PinOff, ChevronLeft, ChevronRight
} from 'lucide-react';
import { supabase } from './supabaseClient';
import { insertNotifications } from './utils/notificationRouting';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';

export default function ChatManager({ user }) {
    // --- ÉTATS ---
    const [rooms, setRooms] = useState([]);
    const [activeRoom, setActiveRoom] = useState(null);
    const [messages, setMessages] = useState([]);
    const [newMessage, setNewMessage] = useState('');
    const [isCreating, setIsCreating] = useState(false);
    const [participants, setParticipants] = useState([]); 
    
    // État pour stocker les compteurs non lus { room_id: 5 }
    const [unreadCounts, setUnreadCounts] = useState({});

    // États Action
    const [editingMessageId, setEditingMessageId] = useState(null); 
    const [replyingTo, setReplyingTo] = useState(null);
    
    // État Carousel Épinglé
    const [currentPinIndex, setCurrentPinIndex] = useState(0);

    // État Présence & Frappe
    const [onlineUsers, setOnlineUsers] = useState(new Set());
    const [typingUsers, setTypingUsers] = useState(new Set());
    const typingTimeoutRef = useRef(null);
    const isTypingRef = useRef(false);
    
    // UI States
    const [isSidebarOpen, setIsSidebarOpen] = useState(true);
    const [showGroupDetails, setShowGroupDetails] = useState(false);

    // Formulaires
    const [newChatName, setNewChatName] = useState('');
    const [inviteEmails, setInviteEmails] = useState('');
    const [newMemberEmail, setNewMemberEmail] = useState('');
    
    const messagesEndRef = useRef(null);
    const channelRef = useRef(null);

    // --- 1. CHARGEMENT DES DISCUSSIONS ET DES COMPTEURS ---
    useEffect(() => {
        fetchRooms();
        
        const roomSubscription = supabase
            .channel('room-updates')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_participants' }, () => { fetchRooms(); })
            .subscribe();

        const globalMessageSubscription = supabase
            .channel('sidebar-badges')
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, (payload) => {
                if (payload.new.sender_id !== user.id) {
                    fetchRooms(); 
                }
            })
            .subscribe();

        return () => { 
            supabase.removeChannel(roomSubscription); 
            supabase.removeChannel(globalMessageSubscription);
        };
    }, [user]);

    const fetchRooms = async () => {
        if (!user) return;
        const { data: myParticipations } = await supabase
            .from('chat_participants')
            .select('room_id, status, last_read_at, chat_rooms(name, created_by)')
            .eq('user_email', user.email);
        
        if (myParticipations) {
            const validRooms = myParticipations
                .filter(p => p.chat_rooms) 
                .map(p => ({
                    id: p.room_id,
                    name: p.chat_rooms.name || "Discussion sans titre",
                    status: p.status,
                    isOwner: p.chat_rooms.created_by === user.id,
                    lastRead: p.last_read_at
                }));
            setRooms(validRooms);

            const counts = {};
            for (const room of validRooms) {
                if (room.status === 'accepted') {
                    const { count } = await supabase
                        .from('chat_messages')
                        .select('*', { count: 'exact', head: true })
                        .eq('room_id', room.id)
                        .gt('created_at', room.lastRead || '1970-01-01');
                    counts[room.id] = count || 0;
                }
            }
            setUnreadCounts(counts);
        }
    };

    const markRoomAsRead = async (roomId) => {
        if (!user || !roomId) return;
        setUnreadCounts(prev => ({ ...prev, [roomId]: 0 }));
        await supabase.from('chat_participants')
            .update({ last_read_at: new Date().toISOString() })
            .match({ room_id: roomId, user_email: user.email });
    };

    // --- 2. LOGIQUE ACTIVE ROOM ---
    useEffect(() => {
        if (!activeRoom) return;
        
        if (activeRoom.status === 'accepted') {
            markRoomAsRead(activeRoom.id);
        }

        fetchParticipants(activeRoom.id);
        setShowGroupDetails(false); 
        setNewMemberEmail('');
        setOnlineUsers(new Set());
        setTypingUsers(new Set());
        setEditingMessageId(null);
        setReplyingTo(null);
        setNewMessage('');
        setCurrentPinIndex(0); 

        if (activeRoom.status === 'pending') {
            setMessages([]); 
            return; 
        }

        fetchMessages(activeRoom.id);

        const channel = supabase.channel(`room-${activeRoom.id}`, {
            config: { presence: { key: user.id } },
        });
        channelRef.current = channel;

        channel
            .on('postgres_changes', { 
                event: '*', 
                schema: 'public', 
                table: 'chat_messages',
                filter: `room_id=eq.${activeRoom.id}` 
            }, (payload) => {
                if (payload.eventType === 'INSERT') {
                    setMessages(current => {
                        if (current.some(m => m.id === payload.new.id)) return current;
                        
                        // Remplacer le message temporaire s'il existe (Optimistic UI)
                        const tempIndex = current.findIndex(m => 
                            String(m.id).startsWith('temp-') && 
                            m.sender_id === payload.new.sender_id && 
                            m.content === payload.new.content
                        );
                        
                        if (tempIndex !== -1) {
                            const newArr = [...current];
                            newArr[tempIndex] = payload.new;
                            return newArr;
                        }
                        
                        return [...current, payload.new];
                    });
                    scrollToBottom();
                    markRoomAsRead(activeRoom.id);
                } 
                else if (payload.eventType === 'DELETE') {
                    setMessages(current => current.filter(msg => msg.id !== payload.old.id));
                }
                else if (payload.eventType === 'UPDATE') {
                    setMessages(current => current.map(msg => msg.id === payload.new.id ? payload.new : msg));
                }
            })
            .on('postgres_changes', { 
                event: '*', 
                schema: 'public', 
                table: 'chat_participants', 
                filter: `room_id=eq.${activeRoom.id}` 
            }, () => { fetchParticipants(activeRoom.id); })
            .on('presence', { event: 'sync' }, () => {
                const newState = channel.presenceState();
                const online = new Set();
                const typing = new Set();
                Object.keys(newState).forEach(key => {
                    online.add(key);
                    const userState = newState[key][0];
                    if (userState && userState.isTyping && key !== user.id) typing.add(key);
                });
                setOnlineUsers(online);
                setTypingUsers(typing);
                if (typing.size > 0) scrollToBottom();
            })
            .subscribe(async (status) => {
                if (status === 'SUBSCRIBED') {
                    await channel.track({ online_at: new Date().toISOString(), isTyping: false });
                }
            });

        return () => { channel.unsubscribe(); };
    }, [activeRoom]);

    const handleInputChange = (e) => {
        setNewMessage(e.target.value);
        if (!activeRoom || activeRoom.status !== 'accepted') return;
        
        if (!isTypingRef.current) {
            isTypingRef.current = true;
            if (channelRef.current) channelRef.current.track({ online_at: new Date().toISOString(), isTyping: true });
        }
        
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = setTimeout(() => {
            isTypingRef.current = false;
            if (channelRef.current) channelRef.current.track({ online_at: new Date().toISOString(), isTyping: false });
        }, 2000);
    };

    const fetchParticipants = async (roomId) => {
        const { data } = await supabase.from('chat_participants').select('*').eq('room_id', roomId);
        setParticipants(data || []);
    };

    const fetchMessages = async (roomId) => {
        const { data } = await supabase
            .from('chat_messages')
            .select('*')
            .eq('room_id', roomId)
            .order('created_at', { ascending: true });
        if (data) {
            setMessages(data);
            scrollToBottom();
        }
    };

    const scrollToBottom = () => {
        setTimeout(() => { messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, 100);
    };

    // --- ACTIONS ---
    const handleSendMessage = async (e) => {
        e.preventDefault();
        if (!newMessage.trim() || !activeRoom) return;

        const text = newMessage;
        isTypingRef.current = false;
        if (channelRef.current) channelRef.current.track({ online_at: new Date().toISOString(), isTyping: false });
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);

        if (editingMessageId) {
            const oldMessages = [...messages];
            setMessages(current => current.map(msg => msg.id === editingMessageId ? { ...msg, content: text } : msg));
            setEditingMessageId(null); setNewMessage('');
            const { error } = await supabase.from('chat_messages').update({ content: text }).eq('id', editingMessageId);
            if (error) { alert("Erreur modification"); setMessages(oldMessages); }
        } else {
            setNewMessage(''); setReplyingTo(null);
            
            // Generate a temporary ID for immediate display (Optimistic UI)
            const tempId = 'temp-' + Date.now();
            const tempMessage = {
                id: tempId,
                room_id: activeRoom.id,
                sender_id: user.id,
                content: text,
                reply_to_id: replyingTo ? replyingTo.id : null,
                created_at: new Date().toISOString(),
                is_pinned: false
            };
            setMessages(current => [...current, tempMessage]);
            
            const payload = { room_id: activeRoom.id, sender_id: user.id, content: text, reply_to_id: replyingTo ? replyingTo.id : null };
            const { error } = await supabase.from('chat_messages').insert([payload]);
            if (error) { 
                alert("Erreur envoi"); 
                setNewMessage(text); 
                setMessages(current => current.filter(m => m.id !== tempId));
            } else { 
                markRoomAsRead(activeRoom.id);
            }
        }
    };

    const handleTogglePin = async (msg) => {
        const newStatus = !msg.is_pinned;
        setMessages(current => current.map(m => m.id === msg.id ? { ...m, is_pinned: newStatus } : m));
        const { error } = await supabase.from('chat_messages').update({ is_pinned: newStatus }).eq('id', msg.id);
        if (error) {
            alert("Erreur épinglage");
            setMessages(current => current.map(m => m.id === msg.id ? { ...m, is_pinned: !newStatus } : m));
        }
    };

    const handleDeleteMessage = async (messageId) => {
        if (!window.confirm("Supprimer ce message ?")) return;
        const oldMessages = [...messages];
        setMessages(current => current.filter(msg => msg.id !== messageId));
        const { error } = await supabase.from('chat_messages').delete().eq('id', messageId);
        if (error) { alert("Erreur suppression"); setMessages(oldMessages); }
    };

    const startEditing = (msg) => { setReplyingTo(null); setEditingMessageId(msg.id); setNewMessage(msg.content); };
    const startReplying = (msg) => { setEditingMessageId(null); setReplyingTo(msg); };
    const cancelAction = () => { setEditingMessageId(null); setReplyingTo(null); setNewMessage(''); };
    
    // --- GESTION DE GROUPE (MODIFIÉ POUR SUPPRESSION MESSAGES) ---
    
    const createChat = async () => {
        if (!inviteEmails || !newChatName) return alert("Champs requis");
        const myEmailLower = (user.email || '').trim().toLowerCase();
        const emailList = [...new Set(
            inviteEmails
                .split(',')
                .map(e => e.trim().toLowerCase())
                .filter(e => e.length > 0 && e !== myEmailLower)
        )];
        if (emailList.length === 0) return alert("Aucun email valide");
        try {
            const { data: roomData, error: roomError } = await supabase
                .from('chat_rooms')
                .insert([{ name: newChatName.trim(), created_by: user.id }])
                .select()
                .single();
            if (roomError) throw roomError;
            const participantsToAdd = [{ room_id: roomData.id, user_email: myEmailLower || user.email, user_id: user.id, status: 'accepted' }];
            emailList.forEach(email => participantsToAdd.push({ room_id: roomData.id, user_email: email, status: 'pending' }));
            const { error: partErr } = await supabase.from('chat_participants').insert(participantsToAdd);
            if (partErr) throw partErr;

            await insertNotifications(
                supabase,
                emailList.map(email => ({
                    user_email: email,
                    title: 'Invitation à un groupe',
                    message: `${myEmailLower || 'Un collaborateur'} vous invite dans « ${newChatName.trim()} »`,
                    type: 'chat',
                    link: `?module=chat&roomId=${roomData.id}`,
                }))
            );

            setIsCreating(false);
            setInviteEmails('');
            setNewChatName('');
            fetchRooms();
        } catch (err) {
            alert("Erreur: " + err.message);
        }
    };
    
    const handleAddMember = async () => {
        const cleanMember = newMemberEmail.trim().toLowerCase();
        if (!cleanMember || !activeRoom) return;
        const myEmailLower = (user.email || '').trim().toLowerCase();
        if (cleanMember === myEmailLower) return alert("Vous êtes déjà membre");
        if (participants.some(p => (p.user_email || '').trim().toLowerCase() === cleanMember)) return alert("Déjà membre");
        try {
            const { error: addErr } = await supabase
                .from('chat_participants')
                .insert([{ room_id: activeRoom.id, user_email: cleanMember, status: 'pending' }]);
            if (addErr) throw addErr;

            await insertNotifications(supabase, [{
                user_email: cleanMember,
                title: 'Invitation à un groupe',
                message: `${myEmailLower || 'Un collaborateur'} vous a ajouté au groupe « ${activeRoom.name || 'Discussion'} »`,
                type: 'chat',
                link: `?module=chat&roomId=${activeRoom.id}`,
            }]);

            setNewMemberEmail('');
            fetchParticipants(activeRoom.id);
        } catch (err) {
            alert("Erreur: " + err.message);
        }
    };
    
    const handleInvitation = async (roomId, accept) => { if (accept) { await supabase.from('chat_participants').update({ status: 'accepted', user_id: user.id }).match({ room_id: roomId, user_email: user.email }); const updatedRoom = { ...activeRoom, status: 'accepted' }; setActiveRoom(updatedRoom); fetchRooms(); } else { await supabase.from('chat_participants').delete().match({ room_id: roomId, user_email: user.email }); fetchRooms(); setActiveRoom(null); } };
    
    const handleDeleteRoom = async (roomId) => { if (!window.confirm("Supprimer ?")) return; await supabase.from('chat_rooms').delete().eq('id', roomId); setActiveRoom(null); fetchRooms(); };
    
    // --- MODIFIÉ : Quitter supprime aussi MES messages ---
    const handleLeaveRoom = async () => { 
        if (!window.confirm("Quitter et supprimer tous vos messages ?")) return; 
        
        // 1. Supprimer mes messages
        await supabase.from('chat_messages')
            .delete()
            .match({ room_id: activeRoom.id, sender_id: user.id });

        // 2. Supprimer ma participation
        await supabase.from('chat_participants')
            .delete()
            .match({ room_id: activeRoom.id, user_email: user.email }); 
            
        setActiveRoom(null); 
        fetchRooms();
    };

    // --- MODIFIÉ : Virer quelqu'un supprime SES messages ---
    const handleKickParticipant = async (participant) => { 
        if (!window.confirm("Retirer ce membre et supprimer tous ses messages ?")) return; 
        
        // 1. Supprimer ses messages (si l'utilisateur a déjà un ID)
        if (participant.user_id) {
            await supabase.from('chat_messages')
                .delete()
                .match({ room_id: activeRoom.id, sender_id: participant.user_id });
        }

        // 2. Supprimer le participant
        await supabase.from('chat_participants').delete().eq('id', participant.id);
        
        // Rafraîchir la liste des participants
        fetchParticipants(activeRoom.id);
        // Rafraîchir les messages pour voir qu'ils ont disparu
        fetchMessages(activeRoom.id);
    };

    // --- RENDER ---
    const pinnedMessages = messages.filter(m => m.is_pinned);
    
    const renderedMessages = useMemo(() => {
        const participantDict = {};
        participants.forEach(p => participantDict[p.user_id] = p);
        
        const messageDict = {};
        messages.forEach(m => messageDict[m.id] = m);

        
        try {
            return messages.map(msg => {

            const isMe = msg.sender_id === user.id;
            const sender = participantDict[msg.sender_id];
            const senderName = (sender && sender.user_email) ? sender.user_email.split('@')[0] : 'Inconnu';
            const avatarColor = ['bg-blue-500', 'bg-green-500', 'bg-purple-500', 'bg-amber-500', 'bg-rose-500'][senderName.length % 5];
            const replyOrigin = msg.reply_to_id ? messageDict[msg.reply_to_id] : null;
            const replySender = replyOrigin ? (participantDict[replyOrigin.sender_id]?.user_email?.split('@')[0] || 'Inconnu') : 'Message supprim�';

            return (
                <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} group ${msg.is_pinned ? 'bg-amber-50/50 dark:bg-amber-900/10 -mx-4 px-4 py-2 rounded-lg' : ''}`}>
                    {!isMe && (
                        <div className="flex items-center gap-2 ml-1 mb-1">
                            <div className={`w-4 h-4 rounded-full ${avatarColor} flex items-center justify-center text-[8px] text-white font-bold uppercase`}>{senderName[0]}</div>
                            <span className="text-[10px] text-slate-400 font-medium">{senderName}</span>
                            {msg.is_pinned && <Pin size={10} className="text-amber-500 fill-amber-500"/>}
                        </div>
                    )}
                    
                    <div className="relative max-w-[75%] md:max-w-[60%]">
                        {msg.reply_to_id && (
                            <div className={`mb-1 px-3 py-2 text-xs rounded-lg opacity-80 ${isMe ? 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-800 dark:text-indigo-200' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'} border-l-2 border-indigo-400 flex flex-col`}>
                                <span className="font-bold flex items-center gap-1"><CornerDownRight size={10}/> R�ponse � {replySender}</span>
                                <span className="truncate italic">{replyOrigin ? replyOrigin.content : 'Message introuvable'}</span>
                            </div>
                        )}

                        <div className={`p-3 rounded-2xl shadow-sm text-sm break-words ${isMe ? 'bg-indigo-600 text-white rounded-br-none' : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-bl-none border border-slate-100 dark:border-slate-700'} ${msg.is_pinned ? 'ring-2 ring-amber-400 ring-offset-1 dark:ring-offset-slate-900' : ''}`}>
                            <p>{msg.content}</p>
                            <div className={`text-[10px] mt-1 text-right ${isMe ? 'text-indigo-200' : 'text-slate-400'} flex justify-end gap-1 items-center`}>
                                {isMe && msg.is_pinned && <Pin size={8} className="text-indigo-200 fill-indigo-200"/>}
                                {format(new Date(msg.created_at), 'HH:mm')}
                            </div>
                        </div>

                        <div className={`absolute ${isMe ? '-left-28' : '-right-28'} top-1/2 -translate-y-1/2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity z-10`}>
                            <button onClick={() => startReplying(msg)} className="p-1.5 bg-white dark:bg-slate-800 text-slate-500 hover:text-indigo-600 rounded-full shadow border border-slate-200 dark:border-slate-700" title="R�pondre"><Reply size={12}/></button>
                            {(isMe || activeRoom?.isOwner) && (
                                <button onClick={() => handleTogglePin(msg)} className={`p-1.5 bg-white dark:bg-slate-800 rounded-full shadow border border-slate-200 dark:border-slate-700 ${msg.is_pinned ? 'text-amber-500 hover:text-slate-500' : 'text-slate-500 hover:text-amber-500'}`} title={msg.is_pinned ? "D�s�pingler" : "�pingler"}>
                                    {msg.is_pinned ? <PinOff size={12}/> : <Pin size={12}/>}
                                </button>
                            )}
                            {isMe && (
                                <>
                                    <button onClick={() => startEditing(msg)} className="p-1.5 bg-white dark:bg-slate-800 text-slate-500 hover:text-indigo-600 rounded-full shadow border border-slate-200 dark:border-slate-700" title="Modifier"><Pencil size={12}/></button>
                                    <button onClick={() => handleDeleteMessage(msg.id)} className="p-1.5 bg-white dark:bg-slate-800 text-slate-500 hover:text-red-600 rounded-full shadow border border-slate-200 dark:border-slate-700" title="Supprimer"><Trash2 size={12}/></button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            );
        });
        } catch (error) {
            console.error("CHAT RENDER ERROR:", error);
            return [<div key="error" className="p-4 bg-red-100 text-red-600 rounded">Erreur d'affichage : {error.message}</div>];
        }
    }, [messages, participants, user.id, activeRoom?.isOwner]);

    const displayedPin = pinnedMessages.length > 0 ? pinnedMessages[currentPinIndex >= pinnedMessages.length ? 0 : currentPinIndex] : null;

    const nextPin = () => setCurrentPinIndex((prev) => (prev + 1) % pinnedMessages.length);
    const prevPin = () => setCurrentPinIndex((prev) => (prev - 1 + pinnedMessages.length) % pinnedMessages.length);

    return (
        <div className="flex h-full w-full bg-zinc-100 dark:bg-[#09090b] overflow-hidden">
            {/* SIDEBAR */}
            <div className={`${isSidebarOpen ? 'w-80' : 'w-0'} bg-white dark:bg-[#09090b] border-r border-zinc-200 dark:border-zinc-800/80 transition-all duration-300 flex flex-col shrink-0 overflow-hidden`}>
                <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center shrink-0">
                    <h2 className="font-bold text-lg dark:text-white truncate">Discussions</h2>
                    <button onClick={() => setIsCreating(true)} className="p-2 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-lg hover:opacity-90 shrink-0"><Plus size={18}/></button>
                </div>
                <div className="flex-1 overflow-y-auto p-2 space-y-2">
                    {rooms.map(room => (
                        <div key={room.id} onClick={() => { setActiveRoom(room); if (window.innerWidth < 768) setIsSidebarOpen(false); }} className={`group relative p-3 rounded-xl cursor-pointer transition-all border ${activeRoom?.id === room.id ? 'bg-zinc-900 dark:bg-white border-zinc-900 dark:border-white text-white dark:text-[#09090b]' : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-700'}`}>
                            <div className="flex justify-between items-start mb-1 pr-6">
                                <span className={`font-bold truncate ${activeRoom?.id === room.id ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-700 dark:text-slate-200'}`}>{room.name}</span>
                                {room.status === 'pending' && <span className="bg-amber-100 text-amber-700 text-[10px] px-2 py-0.5 rounded-full font-bold">Invité</span>}
                                {unreadCounts[room.id] > 0 && room.id !== activeRoom?.id && (
                                    <span className="absolute top-3 right-3 bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full animate-pulse">
                                        {unreadCounts[room.id]}
                                    </span>
                                )}
                            </div>
                            <div className="text-xs text-slate-400 flex items-center gap-1">
                                {room.isOwner ? <User size={12}/> : <Users size={12}/>} {room.isOwner ? 'Propriétaire' : 'Participant'}
                            </div>
                        </div>
                    ))}
                    {rooms.length === 0 && <div className="text-center text-slate-400 text-sm mt-10">Aucune discussion</div>}
                </div>
            </div>

            {/* TOGGLE */}
            <div className="flex flex-col items-center py-4 bg-slate-50 dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 w-4 shrink-0 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer transition-colors z-10" onClick={() => setIsSidebarOpen(!isSidebarOpen)}>
                <div className="w-1 h-8 bg-slate-300 dark:bg-slate-700 rounded-full my-auto"></div>
            </div>

            {/* CHAT */}
            <div className="flex-1 flex flex-col bg-zinc-50 dark:bg-[#09090b] relative min-w-0">
                {activeRoom ? (
                    <>
                        <div className="h-16 bg-white dark:bg-[#111113] border-b border-zinc-200 dark:border-zinc-800 flex items-center px-4 justify-between shrink-0 z-20">
                            <div className="flex items-center gap-3 overflow-hidden">
                                {!isSidebarOpen && <button onClick={() => setIsSidebarOpen(true)} className="p-2 -ml-2 text-slate-400 hover:text-slate-600"><PanelLeft size={20}/></button>}
                                <div className="flex flex-col truncate">
                                    <h3 className="font-bold text-lg text-slate-800 dark:text-white flex items-center gap-2 truncate">
                                        <MessageSquare size={20} className="text-indigo-500 shrink-0"/> <span className="truncate">{activeRoom.name}</span>
                                    </h3>
                                    {activeRoom.status === 'accepted' && (
                                        <span className="text-xs text-slate-400 flex items-center gap-1">
                                            <div className={`w-2 h-2 rounded-full ${(onlineUsers.has(user.id) ? onlineUsers.size - 1 : onlineUsers.size) > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'}`}></div> {onlineUsers.has(user.id) ? onlineUsers.size - 1 : onlineUsers.size} en ligne
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <button onClick={() => setShowGroupDetails(true)} className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full relative">
                                    <Users size={20}/>
                                    {participants.some(p => p.status === 'pending') && <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-amber-500 rounded-full border-2 border-white dark:border-slate-900"></span>}
                                </button>
                            </div>
                        </div>

                        {/* CAROUSEL MESSAGES ÉPINGLÉS */}
                        {displayedPin && activeRoom.status === 'accepted' && (
                            <div className="bg-amber-50 dark:bg-amber-900/20 border-b border-amber-100 dark:border-amber-900/30 px-4 py-2 flex items-center gap-3 shrink-0">
                                <Pin size={16} className="text-amber-600 dark:text-amber-500 shrink-0 fill-amber-600 dark:fill-amber-500"/>
                                
                                <div className="flex-1 overflow-hidden flex flex-col justify-center">
                                    <div className="flex justify-between items-center">
                                        <p className="text-xs font-bold text-amber-700 dark:text-amber-400 truncate">
                                            Message épinglé ({currentPinIndex + 1}/{pinnedMessages.length})
                                        </p>
                                    </div>
                                    <p className="text-xs text-amber-600 dark:text-amber-500 truncate italic">
                                        "{displayedPin.content}"
                                    </p>
                                </div>

                                {pinnedMessages.length > 1 && (
                                    <div className="flex items-center gap-1">
                                        <button onClick={prevPin} className="p-1 hover:bg-amber-200 dark:hover:bg-amber-800 rounded text-amber-700 dark:text-amber-300"><ChevronLeft size={14}/></button>
                                        <button onClick={nextPin} className="p-1 hover:bg-amber-200 dark:hover:bg-amber-800 rounded text-amber-700 dark:text-amber-300"><ChevronRight size={14}/></button>
                                    </div>
                                )}
                            </div>
                        )}

                        {activeRoom.status === 'accepted' ? (
                            <>
                                <div className="flex-1 overflow-y-auto p-6 space-y-4">
                                    {renderedMessages}
                                    {typingUsers.size > 0 && (
                                        <div className="flex items-center gap-2 ml-4 text-xs text-slate-400 italic animate-pulse">
                                            <div className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce"></div>
                                            <div className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce delay-75"></div>
                                            <div className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce delay-150"></div>
                                            Quelqu'un écrit...
                                        </div>
                                    )}
                                    <div ref={messagesEndRef} />
                                </div>
                                <div className="p-4 bg-white dark:bg-[#111113] border-t border-zinc-200 dark:border-zinc-800">
                                    {(editingMessageId || replyingTo) && (
                                        <div className="flex items-center justify-between bg-indigo-50 dark:bg-indigo-900/20 px-4 py-2 rounded-t-xl text-xs text-indigo-600 dark:text-indigo-400 border-b border-indigo-100 dark:border-indigo-800">
                                            <span className="flex items-center gap-1 font-bold">
                                                {editingMessageId ? <><Edit2 size={12}/> Modification</> : <><Reply size={12}/> Réponse à un message</>}
                                            </span>
                                            {replyingTo && <span className="truncate max-w-[200px] opacity-75 ml-2 italic">"{replyingTo.content}"</span>}
                                            <button onClick={cancelAction} className="ml-auto hover:bg-indigo-100 dark:hover:bg-indigo-800 p-1 rounded"><X size={14}/></button>
                                        </div>
                                    )}
                                    <form onSubmit={handleSendMessage} className={`flex gap-2 ${(editingMessageId || replyingTo) ? 'bg-indigo-50 dark:bg-indigo-900/20 p-2 rounded-b-xl' : ''}`}>
                                        <input type="text" value={newMessage} onChange={handleInputChange} placeholder={replyingTo ? "Votre réponse..." : "Écrivez votre message..."} className="flex-1 bg-slate-100 dark:bg-slate-800 border-transparent focus:bg-white dark:focus:bg-slate-950 focus:border-indigo-500 border rounded-xl px-4 py-3 outline-none transition-all dark:text-white"/>
                                        <button type="submit" className="px-4 py-2.5 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-xl hover:opacity-90 transition-all">
                                            {editingMessageId ? <Check size={20}/> : <Send size={20}/>}
                                        </button>
                                    </form>
                                </div>
                            </>
                        ) : (
                            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                                <h2 className="text-2xl font-bold dark:text-white mb-4">Invitation reçue</h2>
                                <p className="text-slate-500 mb-6 max-w-md">Acceptez l'invitation pour participer.</p>
                                <div className="flex gap-4">
                                    <button onClick={() => handleInvitation(activeRoom.id, false)} className="px-6 py-3 border border-slate-300 rounded-xl font-bold">Refuser</button>
                                    <button onClick={() => handleInvitation(activeRoom.id, true)} className="px-6 py-3 bg-indigo-600 text-white rounded-xl font-bold">Accepter</button>
                                </div>
                            </div>
                        )}
                    </>
                ) : (
                    <div className="flex-1 flex flex-col items-center justify-center text-slate-300">
                        <MessageSquare size={64} className="opacity-20 mb-4"/>
                        <p>Sélectionnez une discussion</p>
                    </div>
                )}
            </div>
            
            {/* MODALS */}
            {showGroupDetails && activeRoom && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-xl w-full max-w-sm animate-in zoom-in-95 flex flex-col max-h-[90vh]">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-bold dark:text-white">Membres</h3>
                            <button onClick={() => setShowGroupDetails(false)}><X size={20} className="text-slate-400"/></button>
                        </div>
                        <div className="flex-1 overflow-y-auto space-y-3 mb-4 custom-scrollbar">
                            {participants.map(p => {
                                const isMe = p.user_email === user.email;
                                const isOnline = p.user_id && onlineUsers.has(p.user_id);
                                const statusText = p.status === 'pending' ? 'En attente...' : (isOnline ? 'En ligne' : 'Hors ligne');
                                const statusColor = p.status === 'pending' ? 'text-amber-500' : (isOnline ? 'text-emerald-600' : 'text-slate-400');
                                const statusDot = p.status === 'pending' ? 'bg-amber-400' : (isOnline ? 'bg-emerald-500' : 'bg-slate-300');
                                return (
                                    <div key={p.id} className="flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-800 rounded-lg">
                                        <div className="flex items-center gap-3">
                                            <div className="relative w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center font-bold text-xs">
                                                {p.user_email[0].toUpperCase()}
                                                <div className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white ${statusDot}`}></div>
                                            </div>
                                            <div><p className="text-sm font-medium dark:text-white">{p.user_email} {isMe && "(Moi)"}</p><p className={`text-[10px] ${statusColor}`}>{statusText}</p></div>
                                        </div>
                                        {/* BOUTON VIRER MODIFIÉ : on passe tout l'objet p */}
                                        {activeRoom.isOwner && p.user_email !== user.email && <button onClick={() => handleKickParticipant(p)} className="p-1.5 text-red-400 hover:bg-red-50 rounded"><Ban size={16}/></button>}
                                    </div>
                                );
                            })}
                        </div>
                        {activeRoom.isOwner && (
                            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 mb-4 flex gap-2">
                                <input type="email" value={newMemberEmail} onChange={e => setNewMemberEmail(e.target.value)} placeholder="Ajouter email..." className="flex-1 p-2 bg-slate-100 dark:bg-slate-800 rounded-lg text-sm dark:text-white"/>
                                <button onClick={handleAddMember} className="p-2 bg-indigo-600 text-white rounded-lg"><UserPlus size={18}/></button>
                            </div>
                        )}
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                             {activeRoom.isOwner ? <button onClick={() => handleDeleteRoom(activeRoom.id)} className="w-full p-3 text-red-600 bg-red-50 rounded-xl font-bold text-sm">Supprimer</button> : <button onClick={handleLeaveRoom} className="w-full p-3 text-slate-500 bg-slate-100 rounded-xl font-bold text-sm">Quitter</button>}
                        </div>
                    </div>
                </div>
            )}
            {isCreating && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-6 rounded-2xl shadow-xl w-full max-w-sm">
                        <h3 className="text-lg font-bold mb-4 dark:text-white">Nouveau Groupe</h3>
                        <input type="text" value={newChatName} onChange={e => setNewChatName(e.target.value)} className="w-full p-2 mb-2 bg-slate-100 dark:bg-slate-800 rounded-lg dark:text-white" placeholder="Nom"/>
                        <input type="text" value={inviteEmails} onChange={e => setInviteEmails(e.target.value)} className="w-full p-2 mb-4 bg-slate-100 dark:bg-slate-800 rounded-lg dark:text-white" placeholder="Emails (séparés par virgule)"/>
                        <div className="flex gap-2">
                            <button onClick={() => setIsCreating(false)} className="flex-1 py-3 border rounded-xl">Annuler</button>
                            <button onClick={createChat} className="flex-1 py-3 bg-indigo-600 text-white rounded-xl">Créer</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}