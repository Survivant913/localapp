import { useEffect, useMemo, useRef, useState } from 'react';
import {
    PenTool, Plus, Search, Users, Trash2, Edit3, Check, X, LogOut,
    Copy, RefreshCw, AlertTriangle, Grid, CircleDot, Square, ArrowRight,
    Layers, Eye, Upload, BookmarkPlus, Shield
} from 'lucide-react';
import { supabase } from './supabaseClient';
import {
    buildCustomTemplateFromBoard,
    buildInitialWhiteboardState,
    filterAccessibleWhiteboards,
    getWhiteboardRole,
    getWhiteboardShares,
    normalizeEmail,
    normalizeWhiteboardData,
    sendWhiteboardCollabSignal,
} from './utils/whiteboardEngine';
import ShareWhiteboardModal from './components/whiteboard/ShareWhiteboardModal';
import WhiteboardCanvas from './components/whiteboard/WhiteboardCanvas';

export const WHITEBOARD_SETUP_SQL = `-- Script SQL à coller dans Supabase -> SQL Editor (idempotent)
CREATE TABLE IF NOT EXISTS public.whiteboards (
  id text NOT NULL PRIMARY KEY,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'Nouveau Tableau Blanc',
  bg_style text NOT NULL DEFAULT 'dots',
  data jsonb NOT NULL DEFAULT '{"version":1,"bgStyle":"dots","elements":[]}'::jsonb,
  yjs_state jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.whiteboard_shares (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  board_id text NOT NULL REFERENCES public.whiteboards(id) ON DELETE CASCADE,
  user_email text NOT NULL,
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'editor',
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT whiteboard_shares_unique UNIQUE (board_id, user_email)
);

CREATE OR REPLACE FUNCTION public.has_whiteboard_share_access(target_board_id text, require_editor boolean DEFAULT false)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.whiteboard_shares ws
    WHERE ws.board_id = target_board_id
      AND lower(trim(ws.user_email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
      AND (NOT require_editor OR coalesce(lower(ws.role), 'editor') <> 'viewer')
  );
$$;
GRANT EXECUTE ON FUNCTION public.has_whiteboard_share_access(text, boolean) TO authenticated;

ALTER TABLE public.whiteboards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whiteboard_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whiteboards REPLICA IDENTITY FULL;
ALTER TABLE public.whiteboard_shares REPLICA IDENTITY FULL;

DROP POLICY IF EXISTS "whiteboards_select" ON public.whiteboards;
CREATE POLICY "whiteboards_select" ON public.whiteboards FOR SELECT
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.whiteboard_shares ws
      WHERE ws.board_id = whiteboards.id
        AND lower(trim(ws.user_email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
    )
  );

DROP POLICY IF EXISTS "whiteboards_insert" ON public.whiteboards;
CREATE POLICY "whiteboards_insert" ON public.whiteboards FOR INSERT
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "whiteboards_update" ON public.whiteboards;
CREATE POLICY "whiteboards_update" ON public.whiteboards FOR UPDATE
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.whiteboard_shares ws
      WHERE ws.board_id = whiteboards.id
        AND lower(trim(ws.user_email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
        AND coalesce(lower(ws.role), 'editor') <> 'viewer'
    )
  );

DROP POLICY IF EXISTS "whiteboards_delete" ON public.whiteboards;
CREATE POLICY "whiteboards_delete" ON public.whiteboards FOR DELETE
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "whiteboard_shares_select" ON public.whiteboard_shares;
CREATE POLICY "whiteboard_shares_select" ON public.whiteboard_shares FOR SELECT
  USING (
    owner_id = auth.uid()
    OR lower(trim(user_email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
  );

DROP POLICY IF EXISTS "whiteboard_shares_insert" ON public.whiteboard_shares;
CREATE POLICY "whiteboard_shares_insert" ON public.whiteboard_shares FOR INSERT
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "whiteboard_shares_update" ON public.whiteboard_shares;
CREATE POLICY "whiteboard_shares_update" ON public.whiteboard_shares FOR UPDATE
  USING (owner_id = auth.uid());

DROP POLICY IF EXISTS "whiteboard_shares_delete" ON public.whiteboard_shares;
CREATE POLICY "whiteboard_shares_delete" ON public.whiteboard_shares FOR DELETE
  USING (
    owner_id = auth.uid()
    OR lower(trim(user_email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
  );

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'whiteboards') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.whiteboards;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'whiteboard_shares') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.whiteboard_shares;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'notifications') THEN
    ALTER TABLE public.notifications REPLICA IDENTITY FULL;
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
    END IF;
  END IF;
END $$;`;

export default function WhiteboardManager({ currentUser, data, updateData }) {
    const [boards, setBoards] = useState([]);
    const [shares, setShares] = useState([]);
    const [loading, setLoading] = useState(true);
    const [schemaMissing, setSchemaMissing] = useState(false);
    const [showSqlPanel, setShowSqlPanel] = useState(false);
    const [dbErrorMsg, setDbErrorMsg] = useState('');
    const [copiedSql, setCopiedSql] = useState(false);
    const [isDraggingJson, setIsDraggingJson] = useState(false);
    const [hubToast, setHubToast] = useState('');

    const [activeBoardId, setActiveBoardId] = useState(null);
    const [sharingBoardId, setSharingBoardId] = useState(null);

    const [newTitle, setNewTitle] = useState('');
    const [newBgStyle, setNewBgStyle] = useState('dots');
    const [newTemplate, setNewTemplate] = useState('blank');
    const [isCreating, setIsCreating] = useState(false);

    const [searchQuery, setSearchQuery] = useState('');
    const [ownershipFilter, setOwnershipFilter] = useState('all'); // all | owned | shared
    const [editingId, setEditingId] = useState(null);
    const [editingTitle, setEditingTitle] = useState('');
    const [pendingAction, setPendingAction] = useState(null); // { board, kind: 'delete' | 'leave' }
    const [actionError, setActionError] = useState('');
    const [busyBoardId, setBusyBoardId] = useState(null);

    const ctrlChannelRef = useRef(null);
    const clientIdRef = useRef(`wbcli_${Math.random().toString(36).slice(2, 10)}`);

    const currentUserId = currentUser?.id;
    const currentEmail = normalizeEmail(currentUser?.email || data?.profile?.email);

    const templateStorageKey = currentUserId ? `alife_wb_templates_${currentUserId}` : 'alife_wb_templates_guest';
    const [localTemplates, setLocalTemplates] = useState(() => {
        try {
            const raw = localStorage.getItem(templateStorageKey);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    });

    const customTemplates = useMemo(() => {
        const remote = data?.settings?.whiteboard_templates;
        if (Array.isArray(remote) && remote.length > 0) return remote;
        return localTemplates;
    }, [data?.settings?.whiteboard_templates, localTemplates]);

    useEffect(() => {
        if (!hubToast) return;
        const t = setTimeout(() => setHubToast(''), 3200);
        return () => clearTimeout(t);
    }, [hubToast]);

    const persistCustomTemplates = (nextList) => {
        setLocalTemplates(nextList);
        try {
            localStorage.setItem(templateStorageKey, JSON.stringify(nextList));
        } catch (_) {}
        if (updateData && data) {
            updateData({
                ...data,
                settings: {
                    ...(data.settings || {}),
                    whiteboard_templates: nextList,
                },
            });
        }
    };

    const saveCustomTemplate = ({ name, elements, bgStyle }) => {
        const tpl = buildCustomTemplateFromBoard({ name, elements, bgStyle });
        const nextList = [tpl, ...customTemplates.filter((t) => String(t.id) !== String(tpl.id))];
        persistCustomTemplates(nextList);
        setHubToast(`Modèle « ${tpl.name} » enregistré`);
    };

    const deleteCustomTemplate = (tplId) => {
        const nextList = customTemplates.filter((t) => String(t.id) !== String(tplId));
        persistCustomTemplates(nextList);
        if (String(newTemplate) === String(tplId)) setNewTemplate('blank');
    };

    const fetchWhiteboards = async () => {
        try {
            const [bRes, sRes] = await Promise.all([
                supabase.from('whiteboards').select('*').order('updated_at', { ascending: false }),
                supabase.from('whiteboard_shares').select('*').order('created_at', { ascending: true }),
            ]);
            const missingErr = [bRes.error, sRes.error].find((err) => {
                if (!err) return false;
                const msg = String(err.message || '').toLowerCase();
                return (
                    err.code === '42P01' ||
                    err.code === 'PGRST205' ||
                    (msg.includes('could not find') && (msg.includes('whiteboards') || msg.includes('whiteboard_shares')))
                );
            });
            const otherErr = [bRes.error, sRes.error].find((err) => err && err !== missingErr);

            if (missingErr) {
                setSchemaMissing(true);
                setDbErrorMsg('');
            } else if (otherErr) {
                setSchemaMissing(false);
                setDbErrorMsg(otherErr.message || 'Erreur de permissions RLS Supabase');
                if (bRes.data) setBoards(bRes.data);
                if (sRes.data) setShares(sRes.data);
            } else {
                setSchemaMissing(false);
                setDbErrorMsg('');
                if (bRes.data) setBoards(bRes.data);
                if (sRes.data) setShares(sRes.data);
            }
        } catch (err) {
            console.error('Erreur chargement Tableaux Blancs:', err);
            setDbErrorMsg(err?.message || 'Erreur réseau Supabase');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchWhiteboards();

        const dbChannel = supabase
            .channel(`whiteboards_db_${clientIdRef.current}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'whiteboards' }, (payload) => {
                if (payload.eventType === 'INSERT') {
                    setBoards((prev) => prev.some((b) => String(b.id) === String(payload.new.id)) ? prev : [payload.new, ...prev]);
                } else if (payload.eventType === 'UPDATE') {
                    setBoards((prev) => prev.map((b) => String(b.id) === String(payload.new.id) ? payload.new : b));
                } else if (payload.eventType === 'DELETE') {
                    const delId = payload.old?.id;
                    setBoards((prev) => prev.filter((b) => String(b.id) !== String(delId)));
                    setActiveBoardId((cur) => String(cur) === String(delId) ? null : cur);
                }
            })
            .on('postgres_changes', { event: '*', schema: 'public', table: 'whiteboard_shares' }, () => {
                fetchWhiteboards();
            })
            .subscribe();

        const handleCollabEvent = (evt) => {
            const payload = evt?.detail;
            if (!payload) return;
            const target = normalizeEmail(payload.targetEmail);
            const myEmail = normalizeEmail(currentUser?.email || data?.profile?.email);

            if (payload.type === 'deleted' && payload.boardId) {
                setBoards((prev) => prev.filter((b) => String(b.id) !== String(payload.boardId)));
                setShares((prev) => prev.filter((s) => String(s.board_id) !== String(payload.boardId)));
                setActiveBoardId((cur) => (String(cur) === String(payload.boardId) ? null : cur));
                setSharingBoardId((cur) => (String(cur) === String(payload.boardId) ? null : cur));
                return;
            }
            if (payload.type === 'revoked' && target && target === myEmail) {
                setShares((prev) => prev.filter(
                    (s) => !(String(s.board_id) === String(payload.boardId) && normalizeEmail(s.user_email) === myEmail)
                ));
                setBoards((prev) => prev.filter((b) => String(b.id) !== String(payload.boardId)));
                setActiveBoardId((cur) => (String(cur) === String(payload.boardId) ? null : cur));
                setSharingBoardId((cur) => (String(cur) === String(payload.boardId) ? null : cur));
                return;
            }
            if (payload.type === 'role_changed' && target && target === myEmail) {
                setShares((prev) => prev.map((s) =>
                    String(s.board_id) === String(payload.boardId) && normalizeEmail(s.user_email) === myEmail
                        ? { ...s, role: payload.role }
                        : s
                ));
                return;
            }
            if (payload.type === 'invited' && target && target === myEmail) {
                if (payload.share) {
                    setShares((prev) => prev.some((s) => String(s.id) === String(payload.share.id)) ? prev : [...prev, payload.share]);
                }
                fetchWhiteboards();
                return;
            }
            if (payload.type === 'revoked' || payload.type === 'role_changed') {
                fetchWhiteboards();
            }
        };

        window.addEventListener('alife:whiteboard_collab', handleCollabEvent);

        return () => {
            supabase.removeChannel(dbChannel);
            window.removeEventListener('alife:whiteboard_collab', handleCollabEvent);
        };
    }, [currentUser?.email, data?.profile?.email]);

    // Canal broadcast de contrôle (expulsion immédiate, suppression, changement de rôle)
    const ctrlTargetId = activeBoardId || sharingBoardId;
    useEffect(() => {
        if (!ctrlTargetId) {
            if (ctrlChannelRef.current) {
                supabase.removeChannel(ctrlChannelRef.current);
                ctrlChannelRef.current = null;
            }
            return;
        }

        const ch = supabase
            .channel(`whiteboard_ctrl_${ctrlTargetId}`)
            .on('broadcast', { event: 'ctrl' }, ({ payload }) => {
                if (!payload || payload.senderId === clientIdRef.current) return;
                if (String(payload.boardId) !== String(ctrlTargetId)) return;

                if (payload.type === 'deleted') {
                    setBoards((prev) => prev.filter((b) => String(b.id) !== String(payload.boardId)));
                    setShares((prev) => prev.filter((s) => String(s.board_id) !== String(payload.boardId)));
                    setActiveBoardId(null);
                    setSharingBoardId(null);
                } else if (payload.type === 'revoked' && normalizeEmail(payload.userEmail) === currentEmail) {
                    setShares((prev) => prev.filter(
                        (s) => !(String(s.board_id) === String(payload.boardId) && normalizeEmail(s.user_email) === currentEmail)
                    ));
                    setBoards((prev) => prev.filter((b) => String(b.id) !== String(payload.boardId)));
                    setActiveBoardId(null);
                    setSharingBoardId(null);
                } else if (payload.type === 'role_changed' && normalizeEmail(payload.userEmail) === currentEmail) {
                    setShares((prev) => prev.map((s) =>
                        String(s.board_id) === String(payload.boardId) && normalizeEmail(s.user_email) === currentEmail
                            ? { ...s, role: payload.role }
                            : s
                    ));
                }
            })
            .subscribe();

        ctrlChannelRef.current = ch;
        return () => {
            supabase.removeChannel(ch);
            ctrlChannelRef.current = null;
        };
    }, [ctrlTargetId, currentEmail]);

    const sendControlBroadcast = (payload) => {
        if (!ctrlChannelRef.current) return;
        ctrlChannelRef.current.send({
            type: 'broadcast',
            event: 'ctrl',
            payload: { ...payload, senderId: clientIdRef.current },
        }).catch(() => {});
    };

    const accessibleBoards = useMemo(() => {
        return filterAccessibleWhiteboards({
            boards,
            shares,
            currentUserId,
            currentEmail,
        });
    }, [boards, shares, currentUserId, currentEmail]);

    const activeBoard = useMemo(
        () => accessibleBoards.find((b) => String(b.id) === String(activeBoardId)) || null,
        [accessibleBoards, activeBoardId]
    );

    const activeRole = useMemo(() => {
        if (!activeBoard) return null;
        return getWhiteboardRole({ board: activeBoard, currentUserId, currentEmail, shares });
    }, [activeBoard, currentUserId, currentEmail, shares]);

    // Garde temps réel si l'accès au tableau ouvert est retiré ou supprimé
    useEffect(() => {
        if (loading) return;
        if (activeBoardId && !activeBoard) {
            setActiveBoardId(null);
            setSharingBoardId(null);
        }
        if (sharingBoardId && !accessibleBoards.some((b) => String(b.id) === String(sharingBoardId))) {
            setSharingBoardId(null);
        }
    }, [loading, activeBoardId, activeBoard, sharingBoardId, accessibleBoards]);

    // Deep-link depuis Recherche Globale ou NotificationCenter
    useEffect(() => {
        if (loading) return;
        const applyDeepLink = (raw = null) => {
            try {
                const link = raw || JSON.parse(localStorage.getItem('pendingDeepLink') || 'null');
                if (!link || link.type !== 'whiteboard') return;
                if (link.timestamp && Date.now() - link.timestamp > 20000) {
                    localStorage.removeItem('pendingDeepLink');
                    return;
                }
                const target = accessibleBoards.find((b) => String(b.id) === String(link.itemId));
                if (target) {
                    setActiveBoardId(target.id);
                    localStorage.removeItem('pendingDeepLink');
                }
            } catch (_) {}
        };
        applyDeepLink();
        const onEvt = (e) => applyDeepLink(e?.detail || null);
        window.addEventListener('alife:deeplink', onEvt);
        return () => window.removeEventListener('alife:deeplink', onEvt);
    }, [loading, accessibleBoards]);

    const createBoard = async (e) => {
        e.preventDefault();
        if (!currentUserId || isCreating) return;
        setIsCreating(true);
        const title = newTitle.trim() || 'Tableau Blanc sans titre';
        const initial = buildInitialWhiteboardState(newTemplate, newBgStyle, customTemplates);
        const row = {
            id: `wb_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            user_id: currentUserId,
            title,
            bg_style: initial.bg_style,
            data: initial.data,
            yjs_state: initial.yjs_state,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        };

        try {
            const { error } = await supabase.from('whiteboards').insert([row]);
            if (error) {
                if (error.code === '42P01' || error.code === 'PGRST205') {
                    setSchemaMissing(true);
                    return;
                }
                throw error;
            }
            setBoards((prev) => [row, ...prev]);
            setNewTitle('');
            setActiveBoardId(row.id);
        } catch (err) {
            alert(`Création impossible : ${err.message}`);
        } finally {
            setIsCreating(false);
        }
    };

    const duplicateBoard = async (board) => {
        if (!currentUserId || !board) return;
        const norm = normalizeWhiteboardData(board.data);
        const copyRow = {
            id: `wb_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            user_id: currentUserId,
            title: `${board.title} (Copie)`,
            bg_style: board.bg_style || norm.bgStyle || 'dots',
            data: norm,
            yjs_state: Array.isArray(board.yjs_state) ? board.yjs_state : null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        };
        const { error } = await supabase.from('whiteboards').insert([copyRow]);
        if (error) {
            alert(`Duplication impossible : ${error.message}`);
            return;
        }
        setBoards((prev) => [copyRow, ...prev]);
    };

    const renameBoard = async (boardId, rawTitle) => {
        const clean = String(rawTitle || '').trim();
        if (!clean) {
            setEditingId(null);
            return;
        }
        setBoards((prev) => prev.map((b) => String(b.id) === String(boardId) ? { ...b, title: clean, updated_at: new Date().toISOString() } : b));
        setEditingId(null);
        await supabase.from('whiteboards').update({ title: clean, updated_at: new Date().toISOString() }).eq('id', boardId);
    };

    const importBoardFromJsonFile = async (file) => {
        if (!file || !currentUserId) return;
        try {
            const rawText = await file.text();
            const parsed = JSON.parse(rawText);
            const norm = normalizeWhiteboardData(parsed?.data || parsed);
            const title = String(parsed?.title || file.name.replace(/\.json$/i, '') || 'Tableau importé').slice(0, 120);
            const initial = buildInitialWhiteboardState('blank', norm.bgStyle);
            const importedSnapshot = {
                ...initial,
                data: norm,
                bg_style: norm.bgStyle,
                yjs_state: null,
            };
            const row = {
                id: `wb_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
                user_id: currentUserId,
                title,
                ...importedSnapshot,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
            };
            const { error } = await supabase.from('whiteboards').insert([row]);
            if (error) throw error;
            setBoards((prev) => [row, ...prev]);
            setActiveBoardId(row.id);
        } catch (err) {
            alert(`Import JSON invalide : ${err.message}`);
        }
    };

    const handleImportJsonFile = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        await importBoardFromJsonFile(file);
    };

    const deleteBoard = async (board) => {
        if (!board?.id || busyBoardId === board.id) return;
        setBusyBoardId(board.id);
        setActionError('');
        try {
            const { error: shareErr } = await supabase
                .from('whiteboard_shares')
                .delete()
                .eq('board_id', board.id);
            if (shareErr) {
                console.warn('Nettoyage partages whiteboard:', shareErr.message);
            }

            const { data: removed, error } = await supabase
                .from('whiteboards')
                .delete()
                .eq('id', board.id)
                .select('id');

            if (error) {
                setActionError(`Suppression impossible : ${error.message}`);
                fetchWhiteboards();
                return;
            }
            if (!removed || removed.length === 0) {
                setActionError('Suppression refusée : seul le propriétaire du tableau peut le supprimer.');
                fetchWhiteboards();
                return;
            }

            setPendingAction(null);
            sendControlBroadcast({ boardId: board.id, type: 'deleted' });
            sendWhiteboardCollabSignal(supabase, { type: 'deleted', boardId: board.id });
            setShares((prev) => prev.filter((s) => String(s.board_id) !== String(board.id)));
            setBoards((prev) => prev.filter((b) => String(b.id) !== String(board.id)));
            if (String(activeBoardId) === String(board.id)) setActiveBoardId(null);
            if (String(sharingBoardId) === String(board.id)) setSharingBoardId(null);
        } catch (err) {
            setActionError(`Suppression impossible : ${err?.message || 'Erreur inconnue'}`);
        } finally {
            setBusyBoardId(null);
        }
    };

    const leaveBoard = async (boardId) => {
        const myShare = shares.find(
            (s) => String(s.board_id) === String(boardId) && normalizeEmail(s.user_email) === currentEmail
        );
        if (!myShare || busyBoardId === boardId) return;
        setBusyBoardId(boardId);
        setActionError('');

        try {
            let delError = null;
            if (currentEmail) {
                const { data: removed, error } = await supabase
                    .from('whiteboard_shares')
                    .delete()
                    .eq('board_id', boardId)
                    .ilike('user_email', currentEmail)
                    .select('id');
                delError = error;
                if (!error && (!removed || removed.length === 0)) {
                    const fb = await supabase.from('whiteboard_shares').delete().eq('id', myShare.id);
                    delError = fb.error;
                }
            } else {
                const fb = await supabase.from('whiteboard_shares').delete().eq('id', myShare.id);
                delError = fb.error;
            }

            if (delError) {
                setActionError(`Impossible de quitter : ${delError.message}`);
                return;
            }

            setPendingAction(null);
            sendWhiteboardCollabSignal(supabase, { type: 'revoked', boardId, targetEmail: currentEmail });
            setShares((prev) => prev.filter(
                (s) => !(String(s.board_id) === String(boardId) && normalizeEmail(s.user_email) === currentEmail)
            ));
            setBoards((prev) => prev.filter((b) => String(b.id) !== String(boardId)));
            if (String(activeBoardId) === String(boardId)) setActiveBoardId(null);
            if (String(sharingBoardId) === String(boardId)) setSharingBoardId(null);
        } catch (err) {
            setActionError(`Impossible de quitter : ${err?.message || 'Erreur inconnue'}`);
        } finally {
            setBusyBoardId(null);
        }
    };

    const handleSharesChanged = (op, shareRow) => {
        if (!shareRow) return;
        if (op === 'add') {
            setShares((prev) => prev.some((s) => String(s.id) === String(shareRow.id)) ? prev : [...prev, shareRow]);
        } else if (op === 'update') {
            setShares((prev) => prev.map((s) => String(s.id) === String(shareRow.id) ? shareRow : s));
        } else if (op === 'remove') {
            setShares((prev) => prev.filter((s) => String(s.id) !== String(shareRow.id)));
        }
    };

    const visibleBoards = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return accessibleBoards.filter((b) => {
            const role = getWhiteboardRole({ board: b, currentUserId, currentEmail, shares });
            if (ownershipFilter === 'owned' && role !== 'owner') return false;
            if (ownershipFilter === 'shared' && role === 'owner') return false;
            if (q && !String(b.title || '').toLowerCase().includes(q)) return false;
            return true;
        });
    }, [accessibleBoards, ownershipFilter, searchQuery, currentUserId, currentEmail, shares]);

    const sharingBoard = useMemo(
        () => accessibleBoards.find((b) => String(b.id) === String(sharingBoardId)) || null,
        [accessibleBoards, sharingBoardId]
    );

    if (activeBoard) {
        return (
            <>
                <WhiteboardCanvas
                    key={activeBoard.id}
                    board={activeBoard}
                    role={activeRole}
                    currentUser={currentUser}
                    shares={getWhiteboardShares(activeBoard.id, shares)}
                    onBack={() => {
                        setActiveBoardId(null);
                        fetchWhiteboards();
                    }}
                    onRenameBoard={(title) => renameBoard(activeBoard.id, title)}
                    onOpenShare={() => setSharingBoardId(activeBoard.id)}
                    onBoardSaved={(updatedFields) => {
                        setBoards((prev) => prev.map((b) =>
                            String(b.id) === String(activeBoard.id) ? { ...b, ...updatedFields } : b
                        ));
                    }}
                    onSaveAsTemplate={saveCustomTemplate}
                />
                {sharingBoard && (
                    <ShareWhiteboardModal
                        board={sharingBoard}
                        shares={shares}
                        currentUser={currentUser}
                        data={data}
                        onClose={() => setSharingBoardId(null)}
                        onSharesChanged={handleSharesChanged}
                        onLeaveBoard={(id) => leaveBoard(id)}
                        onBroadcastControl={sendControlBroadcast}
                    />
                )}
            </>
        );
    }

    return (
        <div
            onDragOver={(e) => {
                if (Array.from(e.dataTransfer?.types || []).includes('Files')) {
                    e.preventDefault();
                    setIsDraggingJson(true);
                }
            }}
            onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) setIsDraggingJson(false);
            }}
            onDrop={async (e) => {
                setIsDraggingJson(false);
                const file = Array.from(e.dataTransfer?.files || []).find(
                    (f) => f.name?.toLowerCase().endsWith('.json') || f.type === 'application/json'
                );
                if (file) {
                    e.preventDefault();
                    await importBoardFromJsonFile(file);
                }
            }}
            className="h-full w-full overflow-y-auto custom-scrollbar bg-zinc-50 dark:bg-[#09090b] p-6 md:p-8 relative"
        >
            {isDraggingJson && (
                <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center pointer-events-none">
                    <div className="px-6 py-4 rounded-2xl border-2 border-dashed border-white bg-zinc-900 text-white text-sm font-mono font-bold shadow-2xl">
                        Déposer le fichier .json pour créer le tableau
                    </div>
                </div>
            )}
            <div className="max-w-6xl mx-auto space-y-6 pb-16">
                {/* HEADER BRUT AVEC BADGE BETA */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
                    <div className="flex items-center gap-3.5">
                        <div className="p-3 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 shadow-sm">
                            <PenTool size={22} className="text-zinc-900 dark:text-white" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2.5">
                                <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
                                    Tableau Blanc
                                </h1>
                                <span className="px-1.5 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-200/70 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 text-[9px] font-mono font-bold uppercase tracking-widest">
                                    BETA
                                </span>
                            </div>
                            <p className="text-xs font-mono text-zinc-500 uppercase tracking-wider mt-0.5">
                                Toile infinie collaborative temps réel · {accessibleBoards.length} tableau(x)
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <div className="relative">
                            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Filtrer mes tableaux..."
                                className="pl-8 pr-3 py-2 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none focus:border-zinc-500 w-52"
                            />
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowSqlPanel((v) => !v)}
                            className={`px-2.5 py-2 rounded-xl border transition-colors inline-flex items-center gap-1.5 text-[11px] font-bold ${
                                showSqlPanel || dbErrorMsg
                                    ? 'bg-amber-500/10 border-amber-500/40 text-amber-600 dark:text-amber-400'
                                    : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                            }`}
                            title="Script SQL & permissions collaboratives Supabase"
                        >
                            <Shield size={14} />
                            <span>Config SQL</span>
                        </button>
                        <button
                            type="button"
                            onClick={fetchWhiteboards}
                            className="p-2 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors"
                            title="Actualiser"
                        >
                            <RefreshCw size={15} />
                        </button>
                        <label
                            className="px-3 py-2 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold text-zinc-700 dark:text-zinc-200 hover:border-zinc-400 dark:hover:border-zinc-600 cursor-pointer flex items-center gap-1.5"
                            title="Importer un tableau exporté (.json)"
                        >
                            <Upload size={14} /> Importer JSON
                            <input type="file" accept=".json,application/json" className="hidden" onChange={handleImportJsonFile} />
                        </label>
                    </div>
                </div>

                {/* MIGRATION / RÉPARATION SQL COLLABORATIVE */}
                {(schemaMissing || showSqlPanel || dbErrorMsg) && (
                    <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3">
                                <AlertTriangle size={18} className="text-amber-500 shrink-0 mt-0.5" />
                                <div>
                                    <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                                        {schemaMissing
                                            ? 'Initialisation requise dans Supabase (1 seule fois)'
                                            : dbErrorMsg
                                                ? 'Erreur permissions / RLS collaboratif Supabase'
                                                : 'Script SQL Collaboratif & Temps Réel Supabase'}
                                    </h3>
                                    <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                                        {dbErrorMsg
                                            ? `Détail : ${dbErrorMsg}. Exécutez ce script SQL idempotent dans Supabase SQL Editor puis cliquez sur Vérifier.`
                                            : 'Copiez et exécutez ce script SQL dans votre Supabase SQL Editor pour activer les tables, politiques d’accès invités (RLS) et la diffusion temps réel.'}
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => {
                                        navigator.clipboard?.writeText(WHITEBOARD_SETUP_SQL);
                                        setCopiedSql(true);
                                        setTimeout(() => setCopiedSql(false), 2000);
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black text-xs font-mono font-bold flex items-center gap-1.5"
                                >
                                    <Copy size={13} /> {copiedSql ? 'Copié !' : 'Copier le SQL'}
                                </button>
                                <button
                                    type="button"
                                    onClick={fetchWhiteboards}
                                    className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-mono font-bold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/50 dark:hover:bg-zinc-800"
                                >
                                    Vérifier
                                </button>
                            </div>
                        </div>
                        <pre className="p-3 rounded-xl bg-zinc-950 text-zinc-300 text-[10px] font-mono overflow-x-auto max-h-48 border border-zinc-800">
                            {WHITEBOARD_SETUP_SQL}
                        </pre>
                    </div>
                )}

                {/* BARRE DE CRÉATION RAPIDE */}
                <form
                    onSubmit={createBoard}
                    className="p-4 rounded-2xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 flex flex-col lg:flex-row items-stretch lg:items-center gap-3 shadow-sm"
                >
                    <input
                        type="text"
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        placeholder="Nom du nouveau tableau (ex: Architecture Produit, Brainstorm Q1)..."
                        className="flex-1 px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                    />

                    <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-1 text-xs font-mono">
                            {[
                                { id: 'dots', label: 'Points', icon: CircleDot },
                                { id: 'grid', label: 'Grille', icon: Grid },
                                { id: 'plain', label: 'Uni', icon: Square },
                            ].map((opt) => {
                                const Ico = opt.icon;
                                return (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => setNewBgStyle(opt.id)}
                                        className={`px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors ${
                                            newBgStyle === opt.id
                                                ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-sm font-bold'
                                                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                                        }`}
                                    >
                                        <Ico size={12} /> {opt.label}
                                    </button>
                                );
                            })}
                        </div>

                        <select
                            value={newTemplate}
                            onChange={(e) => setNewTemplate(e.target.value)}
                            className="px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-800 dark:text-zinc-200 outline-none max-w-[220px]"
                            title="Modèle de départ"
                        >
                            <option value="blank">Toile vierge</option>
                            <option value="brainstorm">Kit Brainstorm (Cadre + Idées)</option>
                            <option value="mindmap">Carte Mentale</option>
                            <option value="kanban">Tableau Kanban</option>
                            {customTemplates.length > 0 && (
                                <optgroup label="Mes modèles">
                                    {customTemplates.map((tpl) => (
                                        <option key={tpl.id} value={tpl.id}>{tpl.name}</option>
                                    ))}
                                </optgroup>
                            )}
                        </select>

                        <button
                            type="submit"
                            disabled={isCreating || schemaMissing}
                            className="px-4 py-2.5 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold hover:opacity-90 disabled:opacity-40 flex items-center gap-1.5"
                        >
                            <Plus size={15} /> Nouveau tableau
                        </button>
                    </div>
                </form>

                {customTemplates.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                        <span className="text-zinc-500 mr-1">Modèles perso :</span>
                        {customTemplates.map((tpl) => (
                            <span
                                key={tpl.id}
                                className={`inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-lg border transition-colors ${
                                    String(newTemplate) === String(tpl.id)
                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white font-bold'
                                        : 'bg-white dark:bg-[#111113] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                                }`}
                            >
                                <button type="button" onClick={() => setNewTemplate(tpl.id)} className="hover:underline">
                                    {tpl.name}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => deleteCustomTemplate(tpl.id)}
                                    className="p-0.5 rounded opacity-60 hover:opacity-100 hover:text-rose-500"
                                    title="Supprimer ce modèle"
                                >
                                    <X size={11} />
                                </button>
                            </span>
                        ))}
                    </div>
                )}

                {/* ONGLETS FILTRE PROPRIÉTAIRE / PARTAGÉS */}
                <div className="flex items-center gap-2">
                    {[
                        { id: 'all', label: `Tous (${accessibleBoards.length})` },
                        {
                            id: 'owned',
                            label: `Mes tableaux (${accessibleBoards.filter((b) => getWhiteboardRole({ board: b, currentUserId, currentEmail, shares }) === 'owner').length})`,
                        },
                        {
                            id: 'shared',
                            label: `Partagés (${accessibleBoards.filter((b) => getWhiteboardRole({ board: b, currentUserId, currentEmail, shares }) !== 'owner').length})`,
                        },
                    ].map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setOwnershipFilter(tab.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition-colors ${
                                ownershipFilter === tab.id
                                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white'
                                    : 'bg-white dark:bg-[#111113] text-zinc-500 border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-white'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* GRILLE DES TABLEAUX (vide si aucune carte) */}
                {loading ? (
                    <div className="py-16 text-center text-xs font-mono text-zinc-500">Chargement des tableaux...</div>
                ) : visibleBoards.length === 0 ? null : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {visibleBoards.map((board) => {
                            const role = getWhiteboardRole({ board, currentUserId, currentEmail, shares });
                            const isOwner = role === 'owner';
                            const norm = normalizeWhiteboardData(board.data);
                            const elCount = norm.elements.length;
                            const frameCount = norm.elements.filter((e) => e.type === 'frame').length;
                            const boardShares = getWhiteboardShares(board.id, shares);
                            const isEditing = editingId === board.id;

                            return (
                                <div
                                    key={board.id}
                                    className="group rounded-2xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 transition-all p-5 flex flex-col justify-between gap-4 shadow-sm"
                                >
                                    <div className="space-y-3">
                                        <div className="flex items-start justify-between gap-2">
                                            {isEditing ? (
                                                <form
                                                    onSubmit={(e) => {
                                                        e.preventDefault();
                                                        renameBoard(board.id, editingTitle);
                                                    }}
                                                    className="flex items-center gap-1.5 flex-1"
                                                >
                                                    <input
                                                        type="text"
                                                        value={editingTitle}
                                                        onChange={(e) => setEditingTitle(e.target.value)}
                                                        autoFocus
                                                        className="flex-1 px-2.5 py-1 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-300 dark:border-zinc-700 text-sm font-bold text-zinc-900 dark:text-white outline-none"
                                                    />
                                                    <button type="submit" className="p-1.5 rounded-lg bg-emerald-500 text-white"><Check size={13} /></button>
                                                    <button type="button" onClick={() => setEditingId(null)} className="p-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"><X size={13} /></button>
                                                </form>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => setActiveBoardId(board.id)}
                                                    className="text-left flex-1 min-w-0"
                                                >
                                                    <h3 className="font-bold text-base text-zinc-900 dark:text-white truncate group-hover:underline">
                                                        {board.title || 'Sans titre'}
                                                    </h3>
                                                </button>
                                            )}

                                            <span className={`px-2 py-0.5 rounded border text-[9px] font-mono font-bold uppercase tracking-wider shrink-0 flex items-center gap-1 ${
                                                isOwner
                                                    ? 'bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                                                    : role === 'viewer'
                                                        ? 'bg-zinc-100 dark:bg-zinc-900 text-zinc-500 border-zinc-200 dark:border-zinc-800'
                                                        : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30'
                                            }`}>
                                                {role === 'viewer' && <Eye size={10} />}
                                                {isOwner ? 'Proprio' : role === 'viewer' ? 'Lecteur' : 'Éditeur'}
                                            </span>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-zinc-500">
                                            <span className="flex items-center gap-1">
                                                <Layers size={12} /> {elCount} élément(s)
                                            </span>
                                            {frameCount > 0 && <span>· {frameCount} cadre(s)</span>}
                                            {boardShares.length > 0 && (
                                                <span className="flex items-center gap-1 text-zinc-700 dark:text-zinc-300">
                                                    · <Users size={12} /> {boardShares.length + 1}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-1">
                                            {isOwner && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setEditingId(board.id);
                                                        setEditingTitle(board.title || '');
                                                    }}
                                                    className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                                                    title="Renommer"
                                                >
                                                    <Edit3 size={14} />
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => setSharingBoardId(board.id)}
                                                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                                                title="Partager / Accès"
                                            >
                                                <Users size={14} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => duplicateBoard(board)}
                                                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                                                title="Dupliquer dans mes tableaux"
                                            >
                                                <Copy size={14} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => saveCustomTemplate({
                                                    name: board.title || 'Modèle perso',
                                                    elements: norm.elements,
                                                    bgStyle: norm.bgStyle,
                                                    portals: norm.portals || null,
                                                })}
                                                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                                                title="Enregistrer comme modèle réutilisable"
                                            >
                                                <BookmarkPlus size={14} />
                                            </button>
                                            {isOwner ? (
                                                <button
                                                    type="button"
                                                    disabled={busyBoardId === board.id}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setActionError('');
                                                        setPendingAction({ board, kind: 'delete' });
                                                    }}
                                                    className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                                                    title="Supprimer ce tableau"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            ) : (
                                                <button
                                                    type="button"
                                                    disabled={busyBoardId === board.id}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setActionError('');
                                                        setPendingAction({ board, kind: 'leave' });
                                                    }}
                                                    className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                                                    title="Quitter ce tableau partagé"
                                                >
                                                    <LogOut size={14} />
                                                </button>
                                            )}
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => setActiveBoardId(board.id)}
                                            className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold hover:opacity-90 flex items-center gap-1.5"
                                        >
                                            Ouvrir <ArrowRight size={13} />
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {hubToast && (
                <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-mono font-bold shadow-2xl border border-zinc-700 dark:border-zinc-300">
                    {hubToast}
                </div>
            )}

            {pendingAction && (
                <div
                    className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
                    onClick={() => {
                        if (!busyBoardId) {
                            setPendingAction(null);
                            setActionError('');
                        }
                    }}
                >
                    <div
                        className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 shadow-2xl space-y-4"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="space-y-1">
                            <h3 className="text-sm font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
                                {pendingAction.kind === 'delete' ? 'Supprimer ce tableau blanc ?' : 'Quitter ce tableau partagé ?'}
                            </h3>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                                {pendingAction.kind === 'delete'
                                    ? `Le tableau « ${pendingAction.board?.title || 'Sans titre'} » et tous ses éléments seront définitivement supprimés pour vous et tous les invités.`
                                    : `Vous n'aurez plus accès au tableau « ${pendingAction.board?.title || 'Sans titre'} ».`}
                            </p>
                        </div>

                        {actionError && (
                            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400 font-mono">
                                {actionError}
                            </div>
                        )}

                        <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                                type="button"
                                disabled={Boolean(busyBoardId)}
                                onClick={() => {
                                    setPendingAction(null);
                                    setActionError('');
                                }}
                                className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-mono font-bold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
                            >
                                Annuler
                            </button>
                            <button
                                type="button"
                                disabled={Boolean(busyBoardId)}
                                onClick={() => {
                                    if (pendingAction.kind === 'delete') deleteBoard(pendingAction.board);
                                    else leaveBoard(pendingAction.board.id);
                                }}
                                className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-mono font-bold hover:bg-rose-500 disabled:opacity-50"
                            >
                                {busyBoardId
                                    ? 'En cours...'
                                    : pendingAction.kind === 'delete'
                                        ? 'Supprimer définitivement'
                                        : 'Quitter le tableau'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {sharingBoard && (
                <ShareWhiteboardModal
                    board={sharingBoard}
                    shares={shares}
                    currentUser={currentUser}
                    data={data}
                    onClose={() => setSharingBoardId(null)}
                    onSharesChanged={handleSharesChanged}
                    onLeaveBoard={(id) => leaveBoard(id)}
                    onBroadcastControl={sendControlBroadcast}
                />
            )}
        </div>
    );
}
