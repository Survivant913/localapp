import { useState, useEffect, useMemo } from 'react';
import { X, Users, Mail, Trash2, Shield, CheckCircle2, Lock, UserPlus } from 'lucide-react';
import { supabase } from './supabaseClient';
import { getRecentCollaboratorEmails, isValidEmail, normalizeEmail } from './utils/projectHelpers';
import { insertNotifications } from './utils/notificationRouting';

export default function ShareProjectModal({ project, shares = [], onClose, updateData, data }) {
    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(false);
    const [removingId, setRemovingId] = useState(null);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const currentUserEmail = normalizeEmail(data?.profile?.email);

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const normalizedShares = useMemo(() => {
        const seen = new Set();
        const result = [];
        for (const share of shares || []) {
            if (!share) continue;
            const norm = normalizeEmail(share.user_email);
            if (!norm || seen.has(norm)) continue;
            seen.add(norm);
            result.push({ ...share, user_email: norm });
        }
        return result;
    }, [shares]);

    const recentSuggestions = useMemo(() => {
        const exclude = [currentUserEmail, ...normalizedShares.map((s) => s.user_email)];
        return getRecentCollaboratorEmails(data, exclude).slice(0, 6);
    }, [data, currentUserEmail, normalizedShares]);

    const inviteEmail = async (rawEmail) => {
        const cleanEmail = normalizeEmail(rawEmail);
        setError('');
        setSuccess('');

        if (!isValidEmail(cleanEmail)) {
            setError('Adresse email invalide.');
            return;
        }
        if (normalizedShares.some((s) => s.user_email === cleanEmail)) {
            setError('Cet utilisateur a déjà accès à ce projet.');
            return;
        }

        setLoading(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('Non connecté');

            if (project?.user_id && String(project.user_id) !== String(user.id)) {
                setError('Seul le propriétaire peut inviter de nouveaux collaborateurs.');
                setLoading(false);
                return;
            }

            if (cleanEmail === normalizeEmail(user.email)) {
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
                if (created && created.length > 0 && updateData) {
                    const createdRow = created[0];
                    updateData(
                        (prev) => {
                            const prevShares = prev?.project_shares || [];
                            const nextShares = prevShares.some((s) => String(s.id) === String(createdRow.id))
                                ? prevShares
                                : [...prevShares, createdRow];
                            return { ...prev, project_shares: nextShares };
                        },
                        { table: 'project_shares', action: 'broadcast', data: createdRow }
                    );
                }
                await insertNotifications(supabase, [
                    {
                        user_email: cleanEmail,
                        title: 'Nouveau projet partagé',
                        message: `${normalizeEmail(user.email) || 'Un membre'} vous a invité sur « ${project.title} »`,
                        type: 'project',
                        link: `?module=projects&id=${project.id}`
                    }
                ]);
                setSuccess(`Accès accordé à ${cleanEmail}.`);
                setEmail('');
            }
        } catch (err) {
            console.error('Erreur lors du partage:', err);
            setError("Erreur lors de l'invitation.");
        } finally {
            setLoading(false);
        }
    };

    const handleInvite = async (e) => {
        e.preventDefault();
        await inviteEmail(email);
    };

    const handleRemoveShare = async (share) => {
        if (!share?.id || removingId) return;
        const shareEmail = normalizeEmail(share.user_email);
        setRemovingId(share.id);
        setError('');
        setSuccess('');
        try {
            const { error: delError } = await supabase.from('project_shares').delete().eq('id', share.id);
            if (delError) throw delError;

            if (shareEmail && project?.id) {
                await supabase
                    .from('project_shares')
                    .delete()
                    .eq('project_id', project.id)
                    .ilike('user_email', shareEmail);
            }

            if (updateData) {
                updateData(
                    (prev) => {
                        const prevShares = prev?.project_shares || [];
                        const nextShares = prevShares.filter(
                            (s) =>
                                String(s.id) !== String(share.id) &&
                                !(
                                    shareEmail &&
                                    String(s.project_id) === String(project.id) &&
                                    normalizeEmail(s.user_email) === shareEmail
                                )
                        );
                        return { ...prev, project_shares: nextShares };
                    },
                    { table: 'project_shares', action: 'broadcast' }
                );
            }
            setSuccess(`Accès retiré pour ${shareEmail || 'cet utilisateur'}.`);
        } catch (err) {
            console.error('Erreur lors de la suppression du partage:', err);
            setError("Impossible de retirer cet accès.");
        } finally {
            setRemovingId(null);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50" onClick={onClose}>
            <div
                onClick={(e) => e.stopPropagation()}
                className="bg-white dark:bg-[#111113] rounded-xl shadow-2xl w-full max-w-md overflow-hidden border border-zinc-200 dark:border-zinc-800"
            >
                <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="p-2 bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white rounded-lg shrink-0">
                            <Users size={16} />
                        </div>
                        <div className="min-w-0">
                            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white">Partager le projet</h2>
                            <p className="text-xs text-zinc-500 truncate">{project?.title}</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-1.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-white rounded-lg" title="Fermer (Échap)">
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
                                className="px-4 py-2 bg-zinc-900 dark:bg-white hover:opacity-90 disabled:opacity-40 text-white dark:text-[#09090b] text-xs font-mono font-bold rounded-lg shrink-0"
                            >
                                {loading ? '...' : 'Inviter'}
                            </button>
                        </form>

                        {recentSuggestions.length > 0 && (
                            <div className="mt-2.5">
                                <div className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider mb-1.5">Suggestions récentes</div>
                                <div className="flex flex-wrap gap-1.5">
                                    {recentSuggestions.map((suggested) => (
                                        <button
                                            key={suggested}
                                            type="button"
                                            disabled={loading}
                                            onClick={() => inviteEmail(suggested)}
                                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] hover:border-zinc-400 dark:hover:border-zinc-600 text-[11px] font-mono text-zinc-700 dark:text-zinc-300 transition-colors"
                                        >
                                            <UserPlus size={11} />
                                            {suggested}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {error && <p className="text-rose-500 text-[11px] font-mono mt-2 flex items-center gap-1"><X size={12} /> {error}</p>}
                        {success && <p className="text-emerald-500 text-[11px] font-mono mt-2 flex items-center gap-1"><CheckCircle2 size={12} /> {success}</p>}
                    </div>

                    <div>
                        <h3 className="text-[10px] font-mono font-bold text-zinc-500 uppercase tracking-wider mb-2.5">
                            Membres ({normalizedShares.length + 1})
                        </h3>
                        <div className="space-y-1.5 max-h-52 overflow-y-auto custom-scrollbar">
                            <div className="flex items-center justify-between px-3 py-2 bg-zinc-50 dark:bg-[#09090b] rounded-lg border border-zinc-200 dark:border-zinc-800">
                                <div className="flex items-center gap-2.5">
                                    <span className="w-6 h-6 rounded bg-zinc-900 dark:bg-white flex items-center justify-center text-white dark:text-[#09090b] font-mono font-bold text-[10px]">
                                        MOI
                                    </span>
                                    <span className="text-xs font-semibold text-zinc-900 dark:text-white">Propriétaire</span>
                                </div>
                                <Shield size={13} className="text-zinc-400" />
                            </div>

                            {normalizedShares.map((share) => (
                                <div key={share.id} className="flex items-center justify-between px-3 py-2 bg-zinc-50 dark:bg-[#09090b] rounded-lg border border-zinc-200 dark:border-zinc-800">
                                    <div className="flex items-center gap-2 min-w-0 pr-2">
                                        <span className="w-6 h-6 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-center text-[10px] font-mono font-bold text-zinc-600 dark:text-zinc-300 shrink-0">
                                            {share.user_email.slice(0, 2).toUpperCase()}
                                        </span>
                                        <span className="text-xs font-mono text-zinc-800 dark:text-zinc-200 truncate">{share.user_email}</span>
                                    </div>
                                    <button
                                        onClick={() => handleRemoveShare(share)}
                                        disabled={removingId === share.id}
                                        className="p-1 text-zinc-400 hover:text-rose-500 disabled:opacity-40 rounded"
                                        title="Retirer l'accès"
                                    >
                                        <Trash2 size={13} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500 leading-relaxed">
                        <Lock size={13} className="mt-0.5 shrink-0 text-zinc-400" />
                        <span>
                            Les collaborateurs peuvent éditer les objectifs, le statut et les notes partagées. Votre compte bancaire lié et votre solde restent strictement privés.
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
}
