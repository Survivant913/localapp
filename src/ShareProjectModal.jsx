import { useState, useEffect } from 'react';
import { X, Users, Mail, Trash2, Shield, CheckCircle2 } from 'lucide-react';
import { supabase } from './supabaseClient';

export default function ShareProjectModal({ project, shares = [], onClose, updateData, data }) {
    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const handleInvite = async (e) => {
        e.preventDefault();
        const cleanEmail = email.trim().toLowerCase();
        setError('');
        setSuccess('');

        if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
            setError('Adresse email invalide.');
            return;
        }
        if (shares.some(s => s.user_email?.trim().toLowerCase() === cleanEmail)) {
            setError('Cet utilisateur a déjà accès à ce projet.');
            return;
        }

        setLoading(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('Non connecté');

            if (cleanEmail === user.email?.trim().toLowerCase()) {
                setError('Vous ne pouvez pas vous inviter vous-même.');
                setLoading(false);
                return;
            }

            const { data: created, error: dbError } = await supabase
                .from('project_shares')
                .insert([{ project_id: project.id, user_email: cleanEmail, owner_id: user.id }])
                .select();

            if (dbError) {
                if (dbError.code === '23505') {
                    setError('Cet utilisateur est déjà invité.');
                } else {
                    throw dbError;
                }
            } else {
                if (created && created.length > 0 && updateData && data) {
                    const nextShares = (data.project_shares || []).some(s => s.id === created[0].id)
                        ? data.project_shares
                        : [...(data.project_shares || []), created[0]];
                    updateData(
                        { ...data, project_shares: nextShares },
                        { table: 'project_shares', action: 'broadcast', data: created[0] }
                    );
                }
                setSuccess('Accès accordé.');
                setEmail('');
            }
        } catch (err) {
            console.error(err);
            setError("Erreur lors du partage : " + (err.message || "Vérifiez vos permissions."));
        } finally {
            setLoading(false);
        }
    };

    const handleRemoveShare = async (shareId) => {
        setError('');
        setSuccess('');
        try {
            const { error: delError } = await supabase.from('project_shares').delete().eq('id', shareId);
            if (delError) throw delError;
            if (updateData && data) {
                const newShares = (data.project_shares || []).filter(s => s.id !== shareId);
                updateData(
                    { ...data, project_shares: newShares },
                    { table: 'project_shares', action: 'broadcast' }
                );
            }
        } catch (err) {
            console.error('Erreur lors de la suppression du partage:', err);
            setError("Impossible de retirer cet accès.");
        }
    };

    return (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50" onClick={onClose}>
            <div
                onClick={e => e.stopPropagation()}
                className="bg-white dark:bg-[#111113] rounded-xl shadow-2xl w-full max-w-md overflow-hidden border border-zinc-200 dark:border-zinc-800"
            >
                <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="p-2 bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white rounded-lg shrink-0">
                            <Users size={16} />
                        </div>
                        <div className="min-w-0">
                            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white">Partager le projet</h2>
                            <p className="text-xs text-zinc-500 truncate">{project.title}</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-1.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-white rounded-lg">
                        <X size={18} />
                    </button>
                </div>

                <div className="p-5 space-y-5">
                    <div>
                        <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 mb-2">
                            Ajouter un collaborateur
                        </label>
                        <form onSubmit={handleInvite} className="flex gap-2">
                            <div className="relative flex-1">
                                <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                                <input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="email@exemple.com"
                                    className="w-full pl-9 pr-3 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg focus:border-zinc-500 outline-none text-sm text-zinc-900 dark:text-white"
                                    required
                                />
                            </div>
                            <button
                                type="submit"
                                disabled={loading || !email.trim()}
                                className="px-4 py-2 bg-zinc-900 dark:bg-white hover:opacity-90 disabled:opacity-40 text-white dark:text-[#09090b] text-xs font-mono font-bold rounded-lg"
                            >
                                {loading ? '...' : 'Inviter'}
                            </button>
                        </form>
                        {error && <p className="text-rose-500 text-[11px] font-mono mt-2 flex items-center gap-1"><X size={12} /> {error}</p>}
                        {success && <p className="text-emerald-500 text-[11px] font-mono mt-2 flex items-center gap-1"><CheckCircle2 size={12} /> {success}</p>}
                    </div>

                    <div>
                        <h3 className="text-[10px] font-mono font-bold text-zinc-500 uppercase tracking-wider mb-2.5">
                            Membres ({shares.length + 1})
                        </h3>
                        <div className="space-y-1.5 max-h-60 overflow-y-auto custom-scrollbar">
                            <div className="flex items-center justify-between px-3 py-2 bg-zinc-50 dark:bg-[#09090b] rounded-lg border border-zinc-200 dark:border-zinc-800">
                                <div className="flex items-center gap-2.5">
                                    <span className="w-6 h-6 rounded bg-zinc-900 dark:bg-white flex items-center justify-center text-white dark:text-[#09090b] font-mono font-bold text-[10px]">
                                        MOI
                                    </span>
                                    <span className="text-xs font-semibold text-zinc-900 dark:text-white">Propriétaire</span>
                                </div>
                                <Shield size={13} className="text-zinc-400" />
                            </div>

                            {shares.map(share => (
                                <div key={share.id} className="flex items-center justify-between px-3 py-2 bg-zinc-50 dark:bg-[#09090b] rounded-lg border border-zinc-200 dark:border-zinc-800">
                                    <span className="text-xs font-mono text-zinc-800 dark:text-zinc-200 truncate pr-2">{share.user_email}</span>
                                    <button
                                        onClick={() => handleRemoveShare(share.id)}
                                        className="p-1 text-zinc-400 hover:text-rose-500 rounded"
                                        title="Retirer l'accès"
                                    >
                                        <Trash2 size={13} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
