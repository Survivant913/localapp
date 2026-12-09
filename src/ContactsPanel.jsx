import React, { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';
import { insertNotifications } from './utils/notificationRouting';
import { X, UserPlus, MessageCircle, Check, Clock, UserMinus } from 'lucide-react';

export default function ContactsPanel({ isOpen, onClose, user, onStartChat, onlineUsers }) {
    const [contacts, setContacts] = useState([]);
    const [newEmail, setNewEmail] = useState('');
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!isOpen || !user) return;
        fetchContacts();
    }, [isOpen, user]);

    const fetchContacts = async () => {
        if (!user) return;
        const myEmailLower = (user.email || '').trim().toLowerCase();
        // Contacts où l'utilisateur est le propriétaire (user_id)
        const { data: myContacts } = await supabase.from('contacts').select('*').eq('user_id', user.id);
        // Contacts où l'utilisateur a été ajouté (contact_email)
        const { data: requests } = myEmailLower
            ? await supabase.from('contacts').select('*').ilike('contact_email', myEmailLower)
            : { data: [] };

        const merged = new Map();
        [...(myContacts || []), ...(requests || [])].forEach(c => {
            if (c?.id) merged.set(String(c.id), c);
        });
        setContacts(Array.from(merged.values()));
    };

    const handleAddContact = async (e) => {
        e.preventDefault();
        const targetEmail = newEmail.trim().toLowerCase();
        const myEmailLower = (user?.email || '').trim().toLowerCase();
        if (!targetEmail || targetEmail === myEmailLower) return;
        
        setLoading(true);
        try {
            const { error } = await supabase.from('contacts').insert([
                { user_id: user.id, contact_email: targetEmail, status: 'pending', sender_email: myEmailLower || user.email }
            ]);
            if (error) throw error;
            
            // Envoyer une notification à la personne invitée
            await insertNotifications(supabase, [{
                user_email: targetEmail,
                title: "Nouvelle demande d'ami",
                message: `${user.email} souhaite vous ajouter à ses contacts.`,
                type: 'contact_request',
                is_read: false,
                link: '?module=contacts',
            }]);

            setNewEmail('');
            fetchContacts();
        } catch (err) {
            alert("Erreur lors de l'ajout (Vérifiez que le script SQL a bien été exécuté) : " + err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleAccept = async (contactId, contactEmail) => {
        const { data, error } = await supabase.from('contacts').update({ status: 'accepted' }).eq('id', contactId).select();
        if (error) {
            alert("Erreur lors de l'acceptation. Détail: " + error.message);
            return;
        }
        
        if (!data || data.length === 0) {
            alert("Attention: L'action a été bloquée silencieusement par la base de données. C'est un problème de permissions (RLS). Veuillez vous assurer d'avoir exécuté le script 'fix_contacts_rls.sql' dans Supabase !");
            return;
        }

        // Envoyer une notification à l'expéditeur
        if (contactEmail) {
            await insertNotifications(supabase, [{
                user_email: contactEmail.trim().toLowerCase(),
                title: "Demande d'ami acceptée",
                message: `${user.email} a accepté votre demande de contact !`,
                type: 'contact_accepted',
                is_read: false,
                link: '?module=contacts',
            }]);
        }
        
        fetchContacts();
    };

    const handleDelete = async (contactId) => {
        const { data, error } = await supabase.from('contacts').delete().eq('id', contactId).select();
        if (error) {
            alert("Erreur lors de la suppression: " + error.message);
            return;
        }
        if (!data || data.length === 0) {
            alert("Attention: La suppression a été bloquée (RLS). Avez-vous exécuté 'fix_contacts_rls.sql' ?");
            return;
        }
        fetchContacts();
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-y-0 right-0 w-full md:w-96 bg-white dark:bg-[#111113] shadow-2xl z-[100] flex flex-col border-l border-zinc-200 dark:border-zinc-800 animate-slide-in-right">
            <div className="p-5 border-b border-zinc-200 dark:border-zinc-800 flex justify-between items-center">
                <h2 className="text-base font-bold text-zinc-900 dark:text-white uppercase tracking-widest flex items-center gap-2.5">
                    <div className="p-2 bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white rounded-lg">
                        <UserPlus size={18} />
                    </div>
                    Contacts
                </h2>
                <button onClick={onClose} className="p-2 text-zinc-400 hover:text-zinc-900 dark:hover:text-white bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg transition-all">
                    <X size={18} />
                </button>
            </div>

            <div className="p-5">
                <form onSubmit={handleAddContact} className="flex gap-2">
                    <input 
                        type="email" 
                        value={newEmail}
                        onChange={(e) => setNewEmail(e.target.value)}
                        placeholder="Email du contact..."
                        className="flex-1 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2 text-sm text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                        required
                    />
                    <button type="submit" disabled={loading} className="px-4 py-2 bg-zinc-900 dark:bg-white hover:opacity-90 text-white dark:text-[#09090b] rounded-xl text-xs font-semibold transition-all disabled:opacity-40">
                        Ajouter
                    </button>
                </form>
            </div>

            <div className="flex-1 overflow-y-auto p-6 pt-0 space-y-6 scrollbar-hide">
                {/* Demandes reçues */}
                {contacts.filter(c => c.contact_email?.trim().toLowerCase() === (user.email || '').trim().toLowerCase() && c.status === 'pending').length > 0 && (
                    <div>
                        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Demandes reçues</h3>
                        <div className="space-y-2">
                            {contacts.filter(c => c.contact_email?.trim().toLowerCase() === (user.email || '').trim().toLowerCase() && c.status === 'pending').map(c => (
                                <div key={c.id} className="p-3 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                                    <span className="text-sm font-medium dark:text-white truncate">
                                        De : {c.sender_email || 'Utilisateur inconnu'}
                                    </span>
                                    <div className="flex gap-2">
                                        <button onClick={() => handleAccept(c.id, c.sender_email)} className="p-1.5 bg-emerald-100 text-emerald-600 rounded-lg hover:bg-emerald-200"><Check size={14}/></button>
                                        <button onClick={() => handleDelete(c.id)} className="p-1.5 bg-rose-100 text-rose-600 rounded-lg hover:bg-rose-200"><X size={14}/></button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Mes Contacts */}
                <div>
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Mes Amis</h3>
                    <div className="space-y-2">
                        {contacts.filter(c => c.status === 'accepted').length === 0 ? (
                            <p className="text-sm text-slate-500 italic">Aucun contact pour le moment.</p>
                        ) : (
                            contacts.filter(c => c.status === 'accepted').map(c => {
                                const isMe = c.user_id === user.id;
                                const friendEmail = isMe ? c.contact_email : (c.sender_email || 'Ami');
                                const isOnline = onlineUsers.has(friendEmail);

                                return (
                                    <div key={c.id} className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-700/50 flex items-center gap-3 group">
                                        <div className="relative">
                                            <div className="w-10 h-10 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 flex items-center justify-center rounded-xl font-bold uppercase">
                                                {friendEmail.substring(0,2)}
                                            </div>
                                            <span className={`absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-slate-900 ${isOnline ? 'bg-emerald-500' : 'bg-slate-400'}`}></span>
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-bold text-slate-800 dark:text-white truncate">{friendEmail}</p>
                                            <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">{isOnline ? 'En ligne' : 'Hors ligne'}</p>
                                        </div>
                                        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <button onClick={() => { onStartChat(friendEmail); onClose(); }} className="p-2 bg-blue-500 text-white rounded-lg shadow-md hover:bg-blue-400" title="Discuter">
                                                <MessageCircle size={16} />
                                            </button>
                                            <button onClick={() => handleDelete(c.id)} className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg" title="Supprimer">
                                                <UserMinus size={16} />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* Demandes envoyées */}
                {contacts.filter(c => c.user_id === user.id && c.status === 'pending').length > 0 && (
                    <div>
                        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Demandes envoyées</h3>
                        <div className="space-y-2">
                            {contacts.filter(c => c.user_id === user.id && c.status === 'pending').map(c => (
                                <div key={c.id} className="p-3 bg-slate-50 dark:bg-slate-800/30 rounded-2xl border border-slate-100 dark:border-slate-700/30 flex items-center justify-between opacity-70">
                                    <div className="flex items-center gap-2">
                                        <Clock size={14} className="text-slate-400" />
                                        <span className="text-sm font-medium text-slate-500 truncate">{c.contact_email}</span>
                                    </div>
                                    <button onClick={() => handleDelete(c.id)} className="p-1.5 text-rose-400 hover:text-rose-500 rounded-lg"><X size={14}/></button>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
