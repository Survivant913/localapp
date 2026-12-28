import { useState, useEffect, useMemo } from 'react';
import { X, Users, Mail, Trash2, Shield, CheckCircle2, Lock, UserPlus, LogOut, Eye, Edit3 } from 'lucide-react';
import { supabase } from '../../supabaseClient';
import { getRecentCollaboratorEmails } from '../../utils/projectHelpers';
import { getWhiteboardShares, isValidEmail, normalizeEmail, sendWhiteboardCollabSignal } from '../../utils/whiteboardEngine';
import { insertNotifications } from '../../utils/notificationRouting';

export default function ShareWhiteboardModal({
    board,
    shares = [],
    currentUser,
    data,
    onClose,
    onSharesChanged,
    onLeaveBoard,
    onBroadcastControl,
}) {
    const [email, setEmail] = useState('');
    const [inviteRole, setInviteRole] = useState('editor');
    const [loading, setLoading] = useState(false);
    const [busyId, setBusyId] = useState(null);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const currentUserId = currentUser?.id;
    const currentUserEmail = normalizeEmail(currentUser?.email || data?.profile?.email);
    const isOwner = !board?.user_id || (currentUserId && String(board.user_id) === String(currentUserId));

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const boardShares = useMemo(
        () => getWhiteboardShares(board?.id, shares),
        [board?.id, shares]
    );

    const recentSuggestions = useMemo(() => {
        if (!isOwner) return [];
        const exclude = [currentUserEmail, ...boardShares.map((s) => s.user_email)];
        return getRecentCollaboratorEmails(data, exclude).slice(0, 6);
    }, [data, isOwner, currentUserEmail, boardShares]);

    const inviteEmail = async (rawEmail) => {
        if (!isOwner || !board) return;
        const cleanEmail = normalizeEmail(rawEmail);
        setError('');
        setSuccess('');

        if (!isValidEmail(cleanEmail)) {
            setError('Adresse email invalide.');
            return;
        }
        if (cleanEmail === currentUserEmail) {
            setError('Vous êtes déjà propriétaire de ce tableau.');
            return;
        }
        if (boardShares.some((s) => s.user_email === cleanEmail)) {
            setError('Cet utilisateur a déjà accès à ce tableau.');
            return;
        }

        setLoading(true);
        try {
            const payload = {
                board_id: board.id,
                user_email: cleanEmail,
                owner_id: currentUserId,
                role: inviteRole === 'viewer' ? 'viewer' : 'editor',
            };
            const { data: created, error: dbError } = await supabase
                .from('whiteboard_shares')
                .insert([payload])
                .select();

            if (dbError) {
                if (dbError.code === '23505') {
                    setError('Cet utilisateur est déjà invité.');
                } else {
                    throw dbError;
                }
            } else {
                const insertedRow = created?.[0] || payload;
                onSharesChanged?.('add', insertedRow);

                const notifMsg = `${currentUserEmail || 'Un collaborateur'} vous a invité (${payload.role === 'viewer' ? 'Lecteur' : 'Éditeur'}) sur "${board.title}".`;
                const { error: notifErr } = await insertNotifications(supabase, [{
                    user_email: cleanEmail,
                    title: 'Invitation Tableau Blanc',
                    message: notifMsg,
                    type: 'whiteboard_share',
                    is_read: false,
                    link: `?module=whiteboard&id=${board.id}`,
                }]);

                await sendWhiteboardCollabSignal(supabase, {
                    type: 'invited',
                    boardId: board.id,
                    boardTitle: board.title || 'Tableau Blanc',
                    targetEmail: cleanEmail,
                    senderEmail: currentUserEmail,
                    role: payload.role,
                    share: insertedRow,
                    message: notifMsg,
                    link: `?module=whiteboard&id=${board.id}`,
                });

                setEmail('');
                if (notifErr) {
                    setSuccess(`${cleanEmail} ajouté (${payload.role === 'viewer' ? 'Lecteur' : 'Éditeur'}), alerte directe envoyée (vérifiez RLS notifications : ${notifErr.message}).`);
                } else {
                    setSuccess(`${cleanEmail} ajouté (${payload.role === 'viewer' ? 'Lecteur' : 'Éditeur'}).`);
                }
            }
        } catch (err) {
            console.error('Erreur invitation whiteboard:', err);
            setError(err.message || "Erreur lors de l'invitation.");
        } finally {
            setLoading(false);
        }
    };

    const handleToggleRole = async (share) => {
        if (!isOwner) return;
        const nextRole = share.role === 'viewer' ? 'editor' : 'viewer';
        setBusyId(share.id);
        setError('');
        try {
            const { error: updErr } = await supabase
                .from('whiteboard_shares')
                .update({ role: nextRole })
                .eq('id', share.id);
            if (updErr) throw updErr;

            const updated = { ...share, role: nextRole };
            onSharesChanged?.('update', updated);
            onBroadcastControl?.({ boardId: board.id, type: 'role_changed', userEmail: share.user_email, role: nextRole });
            sendWhiteboardCollabSignal(supabase, {
                type: 'role_changed',
                boardId: board.id,
                targetEmail: share.user_email,
                role: nextRole,
            });
        } catch (err) {
            setError(err.message || 'Impossible de modifier le rôle.');
        } finally {
            setBusyId(null);
        }
    };

    const handleRemoveShare = async (share) => {
        if (!isOwner) return;
        setBusyId(share.id);
        setError('');
        setSuccess('');
        try {
            const { error: delErr } = await supabase
                .from('whiteboard_shares')
                .delete()
                .eq('id', share.id);
            if (delErr) throw delErr;

            onSharesChanged?.('remove', share);
            onBroadcastControl?.({ boardId: board.id, type: 'revoked', userEmail: share.user_email });
            sendWhiteboardCollabSignal(supabase, {
                type: 'revoked',
                boardId: board.id,
                targetEmail: share.user_email,
            });
            setSuccess(`Accès retiré pour ${share.user_email}.`);
        } catch (err) {
            setError(err.message || 'Impossible de retirer cet accès.');
        } finally {
            setBusyId(null);
        }
    };

    return (
        <div
            className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
            onClick={onClose}
        >
            <div
                className="w-full max-w-md bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-4 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                    <div className="min-w-0">
                        <h3 className="text-sm font-mono font-bold uppercase text-zinc-900 dark:text-white flex items-center gap-2">
                            <Users size={15} /> Partager le Tableau
                        </h3>
                        <p className="text-xs text-zinc-500 truncate mt-0.5">{board?.title || 'Tableau Blanc'}</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                    >
                        <X size={16} />
                    </button>
                </div>

                {error && (
                    <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-400 font-medium">
                        {error}
                    </div>
                )}
                {success && (
                    <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-2">
                        <CheckCircle2 size={14} className="shrink-0" /> {success}
                    </div>
                )}

                {isOwner ? (
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            inviteEmail(email);
                        }}
                        className="space-y-2.5"
                    >
                        <label className="text-[10px] font-mono uppercase tracking-wider font-bold text-zinc-500 block">
                            Inviter un collaborateur
                        </label>
                        <div className="flex gap-2">
                            <div className="relative flex-1">
                                <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                                <input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="email@exemple.com"
                                    className="w-full pl-9 pr-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                                />
                            </div>
                            <select
                                value={inviteRole}
                                onChange={(e) => setInviteRole(e.target.value)}
                                className="px-2.5 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-900 dark:text-white outline-none"
                                title="Niveau d'accès"
                            >
                                <option value="editor">Éditeur</option>
                                <option value="viewer">Lecteur</option>
                            </select>
                            <button
                                type="submit"
                                disabled={loading || !email.trim()}
                                className="px-3.5 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black text-xs font-mono font-bold hover:opacity-90 disabled:opacity-40 flex items-center gap-1.5"
                            >
                                <UserPlus size={14} /> Inviter
                            </button>
                        </div>

                        {recentSuggestions.length > 0 && (
                            <div className="pt-1">
                                <span className="text-[10px] font-mono text-zinc-500 block mb-1.5">Contacts récents :</span>
                                <div className="flex flex-wrap gap-1.5">
                                    {recentSuggestions.map((sug) => (
                                        <button
                                            key={sug}
                                            type="button"
                                            onClick={() => inviteEmail(sug)}
                                            className="px-2 py-1 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors"
                                        >
                                            + {sug}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </form>
                ) : (
                    <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                            <Lock size={14} /> Seul le propriétaire gère les invitations.
                        </div>
                        {onLeaveBoard && (
                            <button
                                type="button"
                                onClick={() => onLeaveBoard(board.id)}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-[11px] font-mono font-bold flex items-center gap-1 hover:bg-rose-500/20"
                            >
                                <LogOut size={12} /> Quitter
                            </button>
                        )}
                    </div>
                )}

                <div className="space-y-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                    <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                        <span>Accès autorisés ({boardShares.length})</span>
                        <span className="flex items-center gap-1"><Shield size={11} /> Temps réel Yjs</span>
                    </div>

                    {boardShares.length === 0 ? (
                        <p className="text-xs text-zinc-500 italic py-3 text-center">
                            Tableau privé — aucun collaborateur invité.
                        </p>
                    ) : (
                        <div className="space-y-1.5 max-h-56 overflow-y-auto custom-scrollbar pr-1">
                            {boardShares.map((s) => (
                                <div
                                    key={s.id || s.user_email}
                                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800"
                                >
                                    <div className="min-w-0 flex-1">
                                        <p className="text-xs font-mono text-zinc-900 dark:text-zinc-100 truncate">
                                            {s.user_email}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        {isOwner ? (
                                            <button
                                                type="button"
                                                disabled={busyId === s.id}
                                                onClick={() => handleToggleRole(s)}
                                                className={`px-2 py-1 rounded-md border text-[10px] font-mono font-bold flex items-center gap-1 transition-colors ${
                                                    s.role === 'viewer'
                                                        ? 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700'
                                                        : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                                                }`}
                                                title="Cliquer pour basculer Éditeur / Lecteur"
                                            >
                                                {s.role === 'viewer' ? <Eye size={11} /> : <Edit3 size={11} />}
                                                {s.role === 'viewer' ? 'Lecteur' : 'Éditeur'}
                                            </button>
                                        ) : (
                                            <span className="px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono text-zinc-500">
                                                {s.role === 'viewer' ? 'Lecteur' : 'Éditeur'}
                                            </span>
                                        )}

                                        {isOwner && (
                                            <button
                                                type="button"
                                                disabled={busyId === s.id}
                                                onClick={() => handleRemoveShare(s)}
                                                className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                                                title="Retirer l'accès"
                                            >
                                                <Trash2 size={13} />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
