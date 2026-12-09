import { useEffect, useMemo, useRef, useState } from 'react';
import {
    PhoneCall, Plus, Users, Trash2, ArrowLeft, Edit3, Check, X, LogOut,
    Table2, Columns3, FileText, Search, Settings2
} from 'lucide-react';
import { supabase } from './supabaseClient';
import { insertNotifications } from './utils/notificationRouting';
import { createDefaultBoardData, normalizeBoardData, PROSPECTION_STATUSES } from './utils/prospectionDefaults';
import ProspectionTableView from './components/prospection/ProspectionTableView';
import DeptManageModal from './components/prospection/DeptManageModal';
import ProspectionKanbanView from './components/prospection/ProspectionKanbanView';
import CompanyDrawer from './components/prospection/CompanyDrawer';
import EmailTemplateModal from './components/prospection/EmailTemplateModal';
import ScriptSidePanel from './components/prospection/ScriptSidePanel';

export default function ProspectionManager({ currentUser }) {
    const [boards, setBoards] = useState([]);
    const [shares, setShares] = useState([]);
    const [loading, setLoading] = useState(true);
    const [syncStatus, setSyncStatus] = useState('TEMPS RÉEL OK');

    const [activeBoardId, setActiveBoardId] = useState(null);
    const [activeView, setActiveView] = useState('list'); // list | kanban | calculator

    const [newBoardTitle, setNewBoardTitle] = useState('');
    const [editingBoardId, setEditingBoardId] = useState(null);
    const [editingBoardTitle, setEditingBoardTitle] = useState('');

    const [sharingBoardId, setSharingBoardId] = useState(null);
    const [inviteEmail, setInviteEmail] = useState('');

    // Filtres, tri & sélection sur la carte active
    const [searchQuery, setSearchQuery] = useState('');
    const [deptFilter, setDeptFilter] = useState('ALL');
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [materialFilter, setMaterialFilter] = useState('ALL');
    const [contactFilter, setContactFilter] = useState('ALL');
    const [sortBy, setSortBy] = useState('DEFAULT');
    const [selectedIds, setSelectedIds] = useState([]);
    const [bulkStatus, setBulkStatus] = useState('À voir (Piste ouverte)');

    const [isDeptModalOpen, setIsDeptModalOpen] = useState(false);
    const [isAddCompanyOpen, setIsAddCompanyOpen] = useState(false);
    const [newCompany, setNewCompany] = useState({ name: '', dept: '66', phone: '', email: '', address: '', status: 'À appeler', notes: '' });
    const [drawerCompanyId, setDrawerCompanyId] = useState(null);
    const [emailCompanyId, setEmailCompanyId] = useState(null);
    const [isScriptOpen, setIsScriptOpen] = useState(false);

    const channelRef = useRef(null);
    const clientIdRef = useRef(`cli_${Math.random().toString(36).slice(2, 10)}`);

    const fetchBoardsAndShares = async () => {
        try {
            const [boardsRes, sharesRes] = await Promise.all([
                supabase.from('prospection_boards').select('*').order('created_at', { ascending: false }),
                supabase.from('prospection_shares').select('*').order('created_at', { ascending: true }),
            ]);
            if (boardsRes.data) setBoards(boardsRes.data);
            if (sharesRes.data) setShares(sharesRes.data);
        } catch (err) {
            console.error('Erreur chargement démarchage:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchBoardsAndShares();

        const dbChannel = supabase
            .channel('prospection_db_sync')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'prospection_boards' }, (payload) => {
                if (payload.eventType === 'INSERT') {
                    setBoards(prev => prev.some(b => b.id === payload.new.id) ? prev : [payload.new, ...prev]);
                } else if (payload.eventType === 'UPDATE') {
                    setBoards(prev => prev.map(b => b.id === payload.new.id ? payload.new : b));
                } else if (payload.eventType === 'DELETE') {
                    setBoards(prev => prev.filter(b => b.id !== payload.old.id));
                    setActiveBoardId(cur => cur === payload.old.id ? null : cur);
                }
            })
            .on('postgres_changes', { event: '*', schema: 'public', table: 'prospection_shares' }, () => {
                fetchBoardsAndShares();
            })
            .subscribe();

        return () => {
            supabase.removeChannel(dbChannel);
        };
    }, []);

    // Canal broadcast dédié à la carte active pour synchronisation instantanée (<100ms)
    useEffect(() => {
        if (!activeBoardId) {
            if (channelRef.current) {
                supabase.removeChannel(channelRef.current);
                channelRef.current = null;
            }
            return;
        }

        const ch = supabase
            .channel(`prospection_board_${activeBoardId}`)
            .on('broadcast', { event: 'board_patch' }, ({ payload }) => {
                if (!payload || payload.senderId === clientIdRef.current) return;
                if (payload.deleted) {
                    setBoards(prev => prev.filter(b => b.id !== payload.boardId));
                    setShares(prev => prev.filter(s => String(s.board_id) !== String(payload.boardId)));
                    setActiveBoardId(cur => (cur === payload.boardId ? null : cur));
                    setDrawerCompanyId(null);
                    setEmailCompanyId(null);
                    return;
                }
                setBoards(prev => prev.map(b => b.id === payload.boardId ? { ...b, data: payload.data, title: payload.title ?? b.title } : b));
            })
            .subscribe();

        channelRef.current = ch;
        return () => {
            supabase.removeChannel(ch);
            channelRef.current = null;
        };
    }, [activeBoardId]);

    const createBoard = async (e) => {
        e.preventDefault();
        const title = newBoardTitle.trim() || 'Nouvelle Campagne';
        const newBoard = {
            id: `pb_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            user_id: currentUser?.id,
            title,
            data: createDefaultBoardData(),
        };
        setBoards(prev => [newBoard, ...prev]);
        setNewBoardTitle('');

        const { error } = await supabase.from('prospection_boards').insert([newBoard]);
        if (error) {
            console.error('Erreur création carte:', error);
            setSyncStatus('ERREUR SYNC');
        } else {
            setActiveBoardId(newBoard.id);
        }
    };

    const renameBoard = async (boardId) => {
        const title = editingBoardTitle.trim();
        if (!title) return;
        setBoards(prev => prev.map(b => b.id === boardId ? { ...b, title } : b));
        setEditingBoardId(null);
        await supabase.from('prospection_boards').update({ title, updated_at: new Date().toISOString() }).eq('id', boardId);
    };

    const deleteBoard = async (board) => {
        if (!window.confirm(`Supprimer définitivement la carte "${board.title}" et toutes ses entreprises ?`)) return;
        const { error: shareErr } = await supabase.from('prospection_shares').delete().eq('board_id', board.id);
        if (shareErr) console.error('Erreur nettoyage partages démarchage:', shareErr);
        const { error } = await supabase.from('prospection_boards').delete().eq('id', board.id);
        if (error) {
            alert(`Suppression impossible : ${error.message}`);
            fetchBoardsAndShares();
            return;
        }
        setBoards(prev => prev.filter(b => b.id !== board.id));
        setShares(prev => prev.filter(s => String(s.board_id) !== String(board.id)));
        if (activeBoardId === board.id) {
            setActiveBoardId(null);
            setDrawerCompanyId(null);
            setEmailCompanyId(null);
        }
        if (channelRef.current) {
            channelRef.current.send({
                type: 'broadcast',
                event: 'board_patch',
                payload: { boardId: board.id, deleted: true, senderId: clientIdRef.current },
            }).catch(() => { });
        }
    };

    const updateBoardData = async (boardId, nextData) => {
        setSyncStatus('SYNCHRO...');
        setBoards(prev => prev.map(b => b.id === boardId ? { ...b, data: nextData } : b));

        if (channelRef.current) {
            channelRef.current.send({
                type: 'broadcast',
                event: 'board_patch',
                payload: { boardId, data: nextData, senderId: clientIdRef.current },
            }).catch(() => { });
        }

        const { error } = await supabase
            .from('prospection_boards')
            .update({ data: nextData, updated_at: new Date().toISOString() })
            .eq('id', boardId);

        setSyncStatus(error ? 'ERREUR SYNC' : 'TEMPS RÉEL OK');
    };

    const inviteCollaborator = async (e) => {
        e.preventDefault();
        const cleanEmail = inviteEmail.trim().toLowerCase();
        if (!cleanEmail || !sharingBoardId) return;
        if (cleanEmail === currentUser?.email?.toLowerCase()) {
            alert('Vous êtes déjà propriétaire de cette carte.');
            return;
        }
        const already = shares.some(s => s.board_id === sharingBoardId && s.user_email.toLowerCase() === cleanEmail);
        if (already) {
            alert('Cet utilisateur est déjà invité sur cette carte.');
            return;
        }

        const newShare = {
            board_id: sharingBoardId,
            user_email: cleanEmail,
            owner_id: currentUser?.id,
        };
        const { data: inserted, error } = await supabase.from('prospection_shares').insert([newShare]).select();
        if (error) {
            alert(`Erreur d'invitation : ${error.message}`);
            return;
        }
        if (inserted?.[0]) setShares(prev => [...prev, inserted[0]]);
        setInviteEmail('');

        const board = boards.find(b => b.id === sharingBoardId);
        await insertNotifications(supabase, [{
            user_email: cleanEmail,
            title: 'Invitation Démarchage',
            message: `${currentUser?.email} vous a invité sur la carte "${board?.title || 'Démarchage'}".`,
            type: 'prospection_share',
            is_read: false,
            link: `?module=prospection&id=${sharingBoardId}`,
        }]);
    };

    const removeShare = async (shareId) => {
        const { error } = await supabase.from('prospection_shares').delete().eq('id', shareId);
        if (error) {
            alert(`Impossible de retirer l'accès : ${error.message}`);
            fetchBoardsAndShares();
            return;
        }
        setShares(prev => prev.filter(s => s.id !== shareId));
    };

    const leaveBoard = async (boardId) => {
        const myEmail = currentUser?.email?.trim().toLowerCase();
        const myShare = shares.find(s => String(s.board_id) === String(boardId) && s.user_email?.trim().toLowerCase() === myEmail);
        if (!myShare) return;
        if (!window.confirm('Quitter cette carte partagée ?')) return;

        let delError = null;
        if (myEmail) {
            const { data: removed, error } = await supabase
                .from('prospection_shares')
                .delete()
                .eq('board_id', boardId)
                .ilike('user_email', myEmail)
                .select('id');
            delError = error;
            if (!error && (!removed || removed.length === 0)) {
                const fb = await supabase.from('prospection_shares').delete().eq('id', myShare.id);
                delError = fb.error;
            }
        } else {
            const { error } = await supabase.from('prospection_shares').delete().eq('id', myShare.id);
            delError = error;
        }
        if (delError) {
            alert(`Impossible de quitter la carte : ${delError.message}`);
            return;
        }

        setShares(prev => prev.filter(
            s => !(String(s.board_id) === String(boardId) && s.user_email?.trim().toLowerCase() === myEmail)
        ));
        setBoards(prev => prev.filter(b => String(b.id) !== String(boardId)));
        if (String(activeBoardId) === String(boardId)) {
            setActiveBoardId(null);
            setDrawerCompanyId(null);
            setEmailCompanyId(null);
        }
    };

    const myEmailLower = (currentUser?.email || '').trim().toLowerCase();
    const myShareBoardIds = useMemo(() => {
        return new Set(
            shares
                .filter(s => s.user_email?.trim().toLowerCase() === myEmailLower)
                .map(s => String(s.board_id))
        );
    }, [shares, myEmailLower]);

    const accessibleBoards = useMemo(() => {
        return boards.filter(b => b && (!b.user_id || !currentUser?.id || b.user_id === currentUser.id || myShareBoardIds.has(String(b.id))));
    }, [boards, currentUser?.id, myShareBoardIds]);

    const activeBoard = useMemo(
        () => accessibleBoards.find(b => b.id === activeBoardId) || null,
        [accessibleBoards, activeBoardId]
    );
    const activeBoardData = useMemo(() => normalizeBoardData(activeBoard?.data || {}), [activeBoard]);

    // Garde temps réel si une carte partagée ou une entreprise est retirée / révoquée
    useEffect(() => {
        if (loading) return;
        if (activeBoardId && !activeBoard) {
            setActiveBoardId(null);
            setDrawerCompanyId(null);
            setEmailCompanyId(null);
            setSharingBoardId(null);
        }
    }, [loading, activeBoardId, activeBoard]);

    // Ouverture directe via Recherche Globale (pendingDeepLink + alife:deeplink)
    useEffect(() => {
        if (loading) return;

        const applyDeepLink = (raw = null) => {
            try {
                const link = raw || JSON.parse(localStorage.getItem('pendingDeepLink') || 'null');
                if (!link || (link.type !== 'prospection_board' && link.type !== 'prospection_company')) return;
                if (link.timestamp && Date.now() - link.timestamp > 15000) {
                    localStorage.removeItem('pendingDeepLink');
                    return;
                }
                const targetBoard = accessibleBoards.find(b => String(b.id) === String(link.itemId));
                if (targetBoard) {
                    setActiveBoardId(targetBoard.id);
                    if (link.type === 'prospection_company' && link.companyId) {
                        const norm = normalizeBoardData(targetBoard.data || {});
                        const foundComp = norm.companies.find(c => String(c.id) === String(link.companyId));
                        setDrawerCompanyId(foundComp ? foundComp.id : null);
                    } else {
                        setDrawerCompanyId(null);
                    }
                    setEmailCompanyId(null);
                }
                localStorage.removeItem('pendingDeepLink');
            } catch (_) {}
        };

        applyDeepLink();

        const onDeepLinkEvt = (e) => applyDeepLink(e?.detail || null);
        window.addEventListener('alife:deeplink', onDeepLinkEvt);
        return () => window.removeEventListener('alife:deeplink', onDeepLinkEvt);
    }, [loading, accessibleBoards]);

    const filteredCompanies = useMemo(() => {
        const todayStr = new Date().toISOString().split('T')[0];
        const q = searchQuery.trim().toLowerCase();
        let list = activeBoardData.companies.filter(c => {
            if (deptFilter !== 'ALL' && c.dept !== deptFilter) return false;
            if (statusFilter !== 'ALL' && (c.status || 'À appeler') !== statusFilter) return false;
            if (materialFilter !== 'ALL' && !(c.materials || []).includes(materialFilter)) return false;
            if (contactFilter === 'OVERDUE' && !(c.followUpDate && c.followUpDate <= todayStr)) return false;
            if (contactFilter === 'HAS_FOLLOWUP' && !c.followUpDate) return false;
            if (contactFilter === 'NO_CALL' && (Number(c.calls) || 0) > 0) return false;
            if (contactFilter === 'HAS_PHONE' && !c.phone) return false;
            if (contactFilter === 'HAS_EMAIL' && !c.email) return false;
            if (q) {
                const hay = `${c.name || ''} ${c.address || ''} ${c.phone || ''} ${c.email || ''} ${c.notes || ''} ${c.action || ''}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        if (sortBy === 'NAME_ASC') list = [...list].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        else if (sortBy === 'DEPT_ASC') list = [...list].sort((a, b) => (a.dept || '').localeCompare(b.dept || ''));
        else if (sortBy === 'CALLS_DESC') list = [...list].sort((a, b) => (b.calls || 0) - (a.calls || 0));
        else if (sortBy === 'CALLS_ASC') list = [...list].sort((a, b) => (a.calls || 0) - (b.calls || 0));
        else if (sortBy === 'FOLLOWUP_ASC') list = [...list].sort((a, b) => (a.followUpDate || '9999').localeCompare(b.followUpDate || '9999'));

        return list;
    }, [activeBoardData.companies, searchQuery, deptFilter, statusFilter, materialFilter, contactFilter, sortBy]);

    const hasActiveFilters = searchQuery || deptFilter !== 'ALL' || statusFilter !== 'ALL' || materialFilter !== 'ALL' || contactFilter !== 'ALL' || sortBy !== 'DEFAULT';
    const resetFilters = () => {
        setSearchQuery('');
        setDeptFilter('ALL');
        setStatusFilter('ALL');
        setMaterialFilter('ALL');
        setContactFilter('ALL');
        setSortBy('DEFAULT');
    };

    const kpis = useMemo(() => {
        const comps = activeBoardData.companies;
        const open = comps.filter(c => c.status === 'À voir (Piste ouverte)' || c.status === 'Offre reçue').length;
        const followup = comps.filter(c => c.status === 'À rappeler' || c.status === 'Mail envoyé').length;
        const calls = comps.reduce((s, c) => s + (Number(c.calls) || 0), 0);
        const margin = activeBoardData.lots.reduce((s, l) => {
            const qty = Number(l.qty) || 0;
            const buy = Number(l.buyPrice) || 0;
            const sell = Number(l.sellPrice) || 0;
            const tr = Number(l.transport) || 0;
            return s + (qty * (sell - buy) - tr);
        }, 0);
        return { total: comps.length, open, followup, calls, margin };
    }, [activeBoardData]);

    const handleInlineUpdate = (companyId, field, value) => {
        if (!activeBoard) return;
        const nextCompanies = activeBoardData.companies.map(c => c.id === companyId ? { ...c, [field]: value } : c);
        updateBoardData(activeBoard.id, { ...activeBoardData, companies: nextCompanies });
    };

    const handleIncrementCall = (companyId) => {
        if (!activeBoard) return;
        const stamp = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) + ' ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
        const nextCompanies = activeBoardData.companies.map(c => c.id === companyId ? {
            ...c,
            calls: (Number(c.calls) || 0) + 1,
            lastCall: stamp,
        } : c);
        updateBoardData(activeBoard.id, { ...activeBoardData, companies: nextCompanies });
    };

    const handleAddCompany = (e) => {
        e.preventDefault();
        if (!activeBoard || !newCompany.name.trim()) return;
        const created = {
            id: `comp_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            name: newCompany.name.trim(),
            dept: newCompany.dept || activeBoardData.departments[0]?.code || '66',
            phone: newCompany.phone.trim(),
            email: newCompany.email.trim(),
            address: newCompany.address.trim(),
            status: newCompany.status || 'À appeler',
            action: '',
            period: '',
            followUpDate: '',
            notes: newCompany.notes.trim(),
            materials: [],
            calls: 0,
            lastCall: '',
            logs: [],
        };
        updateBoardData(activeBoard.id, { ...activeBoardData, companies: [created, ...activeBoardData.companies] });
        setNewCompany({ name: '', dept: activeBoardData.departments[0]?.code || '66', phone: '', email: '', address: '', status: 'À appeler', notes: '' });
        setIsAddCompanyOpen(false);
    };

    const handleDeleteCompany = (companyId) => {
        if (!activeBoard || !window.confirm('Supprimer cette entreprise ?')) return;
        updateBoardData(activeBoard.id, {
            ...activeBoardData,
            companies: activeBoardData.companies.filter(c => c.id !== companyId),
        });
        setSelectedIds(prev => prev.filter(id => id !== companyId));
    };

    const applyBulkStatus = () => {
        if (!activeBoard || selectedIds.length === 0) return;
        const idSet = new Set(selectedIds);
        const nextCompanies = activeBoardData.companies.map(c => idSet.has(c.id) ? { ...c, status: bulkStatus } : c);
        updateBoardData(activeBoard.id, { ...activeBoardData, companies: nextCompanies });
        setSelectedIds([]);
    };

    const deleteSelected = () => {
        if (!activeBoard || selectedIds.length === 0) return;
        if (!window.confirm(`Supprimer ${selectedIds.length} entreprise(s) ?`)) return;
        const idSet = new Set(selectedIds);
        updateBoardData(activeBoard.id, {
            ...activeBoardData,
            companies: activeBoardData.companies.filter(c => !idSet.has(c.id)),
        });
        setSelectedIds([]);
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64 text-zinc-500 font-mono text-xs animate-pulse">
                Chargement des cartes de démarchage...
            </div>
        );
    }

    // VUE LISTE DES CARTES / CAMPAGNES
    if (!activeBoard) {
        return (
            <div className="p-6 max-w-6xl mx-auto space-y-6 fade-in">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="p-3 bg-zinc-200 dark:bg-[#111113] border border-zinc-300 dark:border-zinc-800 rounded-xl">
                            <PhoneCall size={22} className="text-zinc-900 dark:text-white" />
                        </div>
                        <div>
                            <h2 className="text-2xl font-bold text-zinc-900 dark:text-white">Démarchage Téléphonique</h2>
                        </div>
                    </div>

                    <form onSubmit={createBoard} className="flex items-center gap-2">
                        <input
                            type="text"
                            value={newBoardTitle}
                            onChange={(e) => setNewBoardTitle(e.target.value)}
                            placeholder="Nom de la carte / campagne..."
                            className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none w-56"
                        />
                        <button
                            type="submit"
                            className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-black text-xs font-mono font-bold flex items-center gap-1.5 hover:opacity-90"
                        >
                            <Plus size={14} /> Nouvelle Carte
                        </button>
                    </form>
                </div>

                {accessibleBoards.length === 0 ? (
                    <div className="bg-white dark:bg-[#111113] border border-dashed border-zinc-300 dark:border-zinc-800 rounded-2xl p-12 text-center space-y-3">
                        <PhoneCall size={36} className="mx-auto text-zinc-500 opacity-40" />
                        <p className="text-sm font-semibold text-zinc-900 dark:text-white">Aucune carte de démarchage</p>
                        <p className="text-xs text-zinc-500">Crée une carte ci-dessus et invite ton équipe pour prospecter en temps réel.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {accessibleBoards.map(board => {
                            const bData = normalizeBoardData(board.data);
                            const isOwner = board.user_id === currentUser?.id;
                            const boardShares = shares.filter(s => s.board_id === board.id);
                            const openLeads = bData.companies.filter(c => c.status === 'À voir (Piste ouverte)' || c.status === 'Offre reçue').length;
                            const todayISO = new Date().toLocaleDateString('fr-CA');
                            const toRecall = bData.companies.filter(c => c.status === 'À rappeler' || (c.followUpDate && c.followUpDate <= todayISO)).length;

                            return (
                                <div
                                    key={board.id}
                                    onClick={() => setActiveBoardId(board.id)}
                                    className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 rounded-2xl p-5 cursor-pointer transition-all flex flex-col justify-between gap-4"
                                >
                                    <div>
                                        <div className="flex items-start justify-between gap-2 mb-3">
                                            {editingBoardId === board.id ? (
                                                <div className="flex items-center gap-1.5 flex-1" onClick={e => e.stopPropagation()}>
                                                    <input
                                                        type="text"
                                                        value={editingBoardTitle}
                                                        onChange={(e) => setEditingBoardTitle(e.target.value)}
                                                        className="flex-1 px-2 py-1 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-300 dark:border-zinc-700 text-sm font-bold text-zinc-900 dark:text-white outline-none"
                                                        autoFocus
                                                    />
                                                    <button type="button" onClick={() => renameBoard(board.id)} className="p-1 text-emerald-500"><Check size={14} /></button>
                                                    <button type="button" onClick={() => setEditingBoardId(null)} className="p-1 text-zinc-500"><X size={14} /></button>
                                                </div>
                                            ) : (
                                                <h3 className="text-base font-bold text-zinc-900 dark:text-white truncate">{board.title}</h3>
                                            )}

                                            <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border shrink-0 ${isOwner
                                                ? boardShares.length > 0
                                                    ? 'border-emerald-500/40 text-emerald-500'
                                                    : 'border-zinc-300 dark:border-zinc-700 text-zinc-500'
                                                : 'border-sky-500/40 text-sky-400'
                                                }`}>
                                                {isOwner ? (boardShares.length > 0 ? `PARTAGÉ (${boardShares.length})` : 'PERSO') : 'INVITÉ'}
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-3 gap-2 text-center">
                                            <div className="p-2 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800">
                                                <p className="text-sm font-mono font-bold text-zinc-900 dark:text-white">{bData.companies.length}</p>
                                                <p className="text-[10px] font-mono text-zinc-500">Entreprises</p>
                                            </div>
                                            <div className="p-2 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800">
                                                <p className="text-sm font-mono font-bold text-emerald-500">{openLeads}</p>
                                                <p className="text-[10px] font-mono text-zinc-500">Pistes</p>
                                            </div>
                                            <div className="p-2 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800">
                                                <p className="text-sm font-mono font-bold text-amber-500">{toRecall}</p>
                                                <p className="text-[10px] font-mono text-zinc-500">À rappeler</p>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between pt-3 border-t border-zinc-200 dark:border-zinc-800" onClick={e => e.stopPropagation()}>
                                        <button
                                            type="button"
                                            onClick={() => setSharingBoardId(board.id)}
                                            className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-1.5"
                                        >
                                            <Users size={12} /> Collaborateurs ({boardShares.length})
                                        </button>

                                        <div className="flex items-center gap-1">
                                            {isOwner ? (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => { setEditingBoardId(board.id); setEditingBoardTitle(board.title); }}
                                                        className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                                        title="Renommer"
                                                    >
                                                        <Edit3 size={14} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => deleteBoard(board)}
                                                        className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500"
                                                        title="Supprimer"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => leaveBoard(board.id)}
                                                    className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500"
                                                    title="Quitter"
                                                >
                                                    <LogOut size={14} />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                {/* Modal Invitation Collaborateurs */}
                {sharingBoardId && (
                    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setSharingBoardId(null)}>
                        <div className="w-full max-w-md bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-4 shadow-2xl" onClick={e => e.stopPropagation()}>
                            <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
                                <h3 className="text-sm font-mono font-bold uppercase text-zinc-900 dark:text-white flex items-center gap-2">
                                    <Users size={16} /> Collaborateurs sur la carte
                                </h3>
                                <button type="button" onClick={() => setSharingBoardId(null)} className="text-zinc-500 hover:text-zinc-900 dark:hover:text-white"><X size={16} /></button>
                            </div>

                            <form onSubmit={inviteCollaborator} className="flex gap-2">
                                <input
                                    type="email"
                                    value={inviteEmail}
                                    onChange={(e) => setInviteEmail(e.target.value)}
                                    placeholder="email@collaborateur.com"
                                    required
                                    className="flex-1 px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none"
                                />
                                <button type="submit" className="px-3.5 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black text-xs font-mono font-bold">
                                    Inviter
                                </button>
                            </form>

                            <div className="space-y-2 max-h-48 overflow-y-auto">
                                {shares.filter(s => s.board_id === sharingBoardId).length === 0 ? (
                                    <p className="text-xs text-zinc-500 text-center py-4">Aucun collaborateur invité pour le moment.</p>
                                ) : (
                                    shares.filter(s => s.board_id === sharingBoardId).map(s => (
                                        <div key={s.id} className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs">
                                            <span className="text-zinc-900 dark:text-white font-mono">{s.user_email}</span>
                                            <button type="button" onClick={() => removeShare(s.id)} className="text-rose-500 hover:underline text-[10px] font-mono font-bold">
                                                Retirer
                                            </button>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </div>
        );
    }

    // VUE CARTE ACTIVE (En-tête + switchers compatibles thème clair & sombre)
    return (
        <div className="h-full flex flex-col bg-zinc-100 dark:bg-[#09090b]">
            <header className="bg-white dark:bg-[#111113] border-b border-zinc-200 dark:border-zinc-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <button
                        type="button"
                        onClick={() => setActiveBoardId(null)}
                        className="p-2 rounded-lg bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
                        title="Retour aux cartes"
                    >
                        <ArrowLeft size={16} />
                    </button>
                    <div>
                        <h2 className="text-sm font-bold text-zinc-900 dark:text-white">{activeBoard.title}</h2>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
                        [{syncStatus}]
                    </span>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    <button
                        type="button"
                        onClick={() => setIsAddCompanyOpen(true)}
                        className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black text-xs font-mono font-bold flex items-center gap-1 hover:opacity-90"
                    >
                        <Plus size={13} /> Entreprise
                    </button>

                    <div className="flex bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 p-1 rounded-lg text-xs font-mono">
                        {[
                            { id: 'list', label: 'Tableau', icon: Table2 },
                            { id: 'kanban', label: 'Kanban', icon: Columns3 },
                        ].map(v => {
                            const Icon = v.icon;
                            return (
                                <button
                                    key={v.id}
                                    type="button"
                                    onClick={() => setActiveView(v.id)}
                                    className={`px-3 py-1 rounded flex items-center gap-1.5 font-bold transition-colors ${activeView === v.id ? 'bg-zinc-900 dark:bg-white text-white dark:text-black' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                                        }`}
                                >
                                    <Icon size={13} /> {v.label}
                                </button>
                            );
                        })}
                    </div>

                    <button
                        type="button"
                        onClick={() => setIsScriptOpen(p => !p)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-mono font-bold flex items-center gap-1.5 ${isScriptOpen ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white' : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-zinc-700 dark:text-zinc-200 hover:border-zinc-400'
                            }`}
                    >
                        <FileText size={13} /> Script
                    </button>

                    <button
                        type="button"
                        onClick={() => setSharingBoardId(activeBoard.id)}
                        className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] hover:border-zinc-400 text-xs font-mono text-zinc-700 dark:text-zinc-200 flex items-center gap-1.5"
                    >
                        <Users size={13} /> Inviter ({shares.filter(s => s.board_id === activeBoard.id).length})
                    </button>
                </div>
            </header>

            {/* Départements + Filtres + KPIs */}
            <div className="bg-white/90 dark:bg-[#111113] border-b border-zinc-200 dark:border-zinc-800 px-4 py-2.5 space-y-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => setDeptFilter('ALL')}
                        className={`px-2.5 py-1 rounded-lg font-mono text-[11px] border ${deptFilter === 'ALL' ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white font-bold' : 'bg-zinc-50 dark:bg-[#09090b] text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400'}`}
                    >
                        Tous ({activeBoardData.companies.length})
                    </button>
                    {activeBoardData.departments.map(d => {
                        const count = activeBoardData.companies.filter(c => c.dept === d.code).length;
                        return (
                            <button
                                key={d.code}
                                type="button"
                                onClick={() => setDeptFilter(d.code)}
                                className={`px-2.5 py-1 rounded-lg font-mono text-[11px] border ${deptFilter === d.code ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white font-bold' : 'bg-zinc-50 dark:bg-[#09090b] text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'}`}
                            >
                                {d.code} · {d.name} ({count})
                            </button>
                        );
                    })}
                    <button
                        type="button"
                        onClick={() => setIsDeptModalOpen(true)}
                        className="px-2 py-1 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-500 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white font-mono text-[11px] flex items-center gap-1"
                    >
                        <Settings2 size={11} /> Dépts
                    </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="relative">
                            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Rechercher..."
                                className="pl-7 pr-3 py-1 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none w-44 focus:border-zinc-500"
                            />
                        </div>
                        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 text-[11px] px-2.5 py-1 rounded-lg outline-none">
                            <option value="ALL">Statut : Tous</option>
                            {PROSPECTION_STATUSES.map(st => <option key={st} value={st}>{st}</option>)}
                        </select>
                        <select value={materialFilter} onChange={(e) => setMaterialFilter(e.target.value)} className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 text-[11px] px-2.5 py-1 rounded-lg outline-none">
                            <option value="ALL">Tags : Tous</option>
                            {activeBoardData.materials.map(m => <option key={m} value={m}>{m}</option>)}
                        </select>
                        <select value={contactFilter} onChange={(e) => setContactFilter(e.target.value)} className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 text-[11px] px-2.5 py-1 rounded-lg outline-none">
                            <option value="ALL">Relance : Tous</option>
                            <option value="OVERDUE">Relance due / aujourd'hui</option>
                            <option value="HAS_FOLLOWUP">Avec date de relance</option>
                            <option value="NO_CALL">0 appel</option>
                            <option value="HAS_PHONE">Avec tél</option>
                            <option value="HAS_EMAIL">Avec email</option>
                        </select>
                        <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 text-[11px] px-2.5 py-1 rounded-lg outline-none">
                            <option value="DEFAULT">Tri : Ajout</option>
                            <option value="NAME_ASC">Nom (A→Z)</option>
                            <option value="DEPT_ASC">Département</option>
                            <option value="CALLS_DESC">Appels (+→-)</option>
                            <option value="CALLS_ASC">Appels (-→+)</option>
                            <option value="FOLLOWUP_ASC">Date relance</option>
                        </select>
                        {hasActiveFilters && (
                            <button type="button" onClick={resetFilters} className="px-2 py-1 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-zinc-900 dark:text-white font-mono text-[11px]">
                                ✕ Reset
                            </button>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono">
                        <span className="text-zinc-500">Parc <strong className="text-zinc-900 dark:text-white">{kpis.total}</strong></span>
                        <span className="text-zinc-500">Pistes <strong className="text-white dark:text-black bg-zinc-900 dark:bg-white px-1.5 py-0.5 rounded">{kpis.open}</strong></span>
                        <span className="text-zinc-500">Relances <strong className="text-zinc-800 dark:text-zinc-200">{kpis.followup}</strong></span>
                        <span className="text-zinc-500">Appels <strong className="text-zinc-800 dark:text-zinc-200">{kpis.calls}</strong></span>
                        <span className="text-zinc-500">{filteredCompanies.length}/{kpis.total}</span>
                    </div>
                </div>
            </div>

            {/* Barre d'actions groupées */}
            {selectedIds.length > 0 && (
                <div className="bg-zinc-200/80 dark:bg-[#18181b] border-b border-zinc-300 dark:border-zinc-700 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-3">
                        <span className="font-mono font-bold text-zinc-900 dark:text-white bg-zinc-900/10 dark:bg-white/10 px-2 py-0.5 rounded">{selectedIds.length} sélectionnée(s)</span>
                        <select value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)} className="bg-white dark:bg-[#09090b] border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-white px-2 py-1 rounded text-xs">
                            {PROSPECTION_STATUSES.map(st => <option key={st} value={st}>{st}</option>)}
                        </select>
                        <button type="button" onClick={applyBulkStatus} className="px-3 py-1 rounded bg-zinc-900 dark:bg-white text-white dark:text-black font-mono font-bold">Appliquer</button>
                    </div>
                    <div className="flex items-center gap-2">
                        <button type="button" onClick={deleteSelected} className="px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white font-mono">Supprimer</button>
                        <button type="button" onClick={() => setSelectedIds([])} className="px-2 py-1 text-zinc-500 hover:text-zinc-900 dark:hover:text-white">✕</button>
                    </div>
                </div>
            )}

            <div className="flex-1 flex overflow-hidden">
                <div className="flex-1 p-4 overflow-y-auto">
                    {activeView === 'list' && (
                        <ProspectionTableView
                            companies={filteredCompanies}
                            selectedIds={selectedIds}
                            onToggleSelect={(id, checked) => setSelectedIds(prev => checked ? [...prev, id] : prev.filter(x => x !== id))}
                            onToggleSelectAll={(checked) => setSelectedIds(checked ? filteredCompanies.map(c => c.id) : [])}
                            onInlineUpdate={handleInlineUpdate}
                            onIncrementCall={handleIncrementCall}
                            onOpenDrawer={(id) => setDrawerCompanyId(id)}
                            onOpenEmail={(id) => setEmailCompanyId(id)}
                            onDeleteCompany={handleDeleteCompany}
                        />
                    )}

                    {activeView === 'kanban' && (
                        <ProspectionKanbanView
                            companies={filteredCompanies}
                            onMoveStatus={(id, status) => handleInlineUpdate(id, 'status', status)}
                            onOpenDrawer={(id) => setDrawerCompanyId(id)}
                            onIncrementCall={handleIncrementCall}
                        />
                    )}
                </div>

                {isScriptOpen && (
                    <ScriptSidePanel
                        script={activeBoardData.script}
                        onSaveScript={(nextScript) => updateBoardData(activeBoard.id, { ...activeBoardData, script: nextScript })}
                        onClose={() => setIsScriptOpen(false)}
                    />
                )}
            </div>

            {drawerCompanyId && (() => {
                const comp = activeBoardData.companies.find(c => c.id === drawerCompanyId);
                if (!comp) return null;
                return (
                    <CompanyDrawer
                        company={comp}
                        departments={activeBoardData.departments}
                        materials={activeBoardData.materials}
                        onSave={(updatedComp, closeAfter) => {
                            const nextCompanies = activeBoardData.companies.map(c => c.id === updatedComp.id ? updatedComp : c);
                            updateBoardData(activeBoard.id, { ...activeBoardData, companies: nextCompanies });
                            if (closeAfter) setDrawerCompanyId(null);
                        }}
                        onDelete={(id) => {
                            handleDeleteCompany(id);
                            setDrawerCompanyId(null);
                        }}
                        onAddMaterialTag={(tag) => {
                            if (!activeBoardData.materials.includes(tag)) {
                                updateBoardData(activeBoard.id, { ...activeBoardData, materials: [...activeBoardData.materials, tag] });
                            }
                        }}
                        onRemoveMaterialTag={(tag) => {
                            const nextMaterials = activeBoardData.materials.filter(m => m !== tag);
                            const nextCompanies = activeBoardData.companies.map(c => ({
                                ...c,
                                materials: Array.isArray(c.materials) ? c.materials.filter(m => m !== tag) : [],
                            }));
                            if (materialFilter === tag) setMaterialFilter('ALL');
                            updateBoardData(activeBoard.id, { ...activeBoardData, materials: nextMaterials, companies: nextCompanies });
                        }}
                        onClose={() => setDrawerCompanyId(null)}
                    />
                );
            })()}

            {emailCompanyId && (() => {
                const comp = activeBoardData.companies.find(c => c.id === emailCompanyId);
                if (!comp) return null;
                return (
                    <EmailTemplateModal
                        company={comp}
                        onMarkSent={(id) => {
                            handleInlineUpdate(id, 'status', 'Mail envoyé');
                            setEmailCompanyId(null);
                        }}
                        onClose={() => setEmailCompanyId(null)}
                    />
                );
            })()}

            {isDeptModalOpen && (
                <DeptManageModal
                    departments={activeBoardData.departments}
                    onSaveDepartments={(nextDepts) => updateBoardData(activeBoard.id, { ...activeBoardData, departments: nextDepts })}
                    onClose={() => setIsDeptModalOpen(false)}
                />
            )}

            {isAddCompanyOpen && (
                <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4" onClick={() => setIsAddCompanyOpen(false)}>
                    <form onSubmit={handleAddCompany} className="w-full max-w-md bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-3 shadow-2xl" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-between pb-2 border-b border-zinc-200 dark:border-zinc-800">
                            <h3 className="text-xs font-mono font-bold uppercase text-zinc-900 dark:text-white">Nouvelle Entreprise</h3>
                            <button type="button" onClick={() => setIsAddCompanyOpen(false)} className="text-zinc-500 hover:text-zinc-900 dark:hover:text-white"><X size={15} /></button>
                        </div>
                        <input type="text" value={newCompany.name} onChange={(e) => setNewCompany(p => ({ ...p, name: e.target.value }))} placeholder="Nom de l'entreprise *" required className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none" />
                        <div className="grid grid-cols-2 gap-2">
                            <select value={newCompany.dept} onChange={(e) => setNewCompany(p => ({ ...p, dept: e.target.value }))} className="px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none">
                                {activeBoardData.departments.map(d => <option key={d.code} value={d.code}>{d.code} · {d.name}</option>)}
                            </select>
                            <select value={newCompany.status} onChange={(e) => setNewCompany(p => ({ ...p, status: e.target.value }))} className="px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none">
                                {PROSPECTION_STATUSES.map(st => <option key={st} value={st}>{st}</option>)}
                            </select>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <input type="text" value={newCompany.phone} onChange={(e) => setNewCompany(p => ({ ...p, phone: e.target.value }))} placeholder="Téléphone" className="px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-900 dark:text-white outline-none" />
                            <input type="email" value={newCompany.email} onChange={(e) => setNewCompany(p => ({ ...p, email: e.target.value }))} placeholder="Email" className="px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none" />
                        </div>
                        <input type="text" value={newCompany.address} onChange={(e) => setNewCompany(p => ({ ...p, address: e.target.value }))} placeholder="Adresse / Ville" className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none" />
                        <textarea value={newCompany.notes} onChange={(e) => setNewCompany(p => ({ ...p, notes: e.target.value }))} placeholder="Notes initiales..." rows={2} className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none resize-none" />
                        <button type="submit" className="w-full py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black text-xs font-mono font-bold hover:opacity-90">Ajouter</button>
                    </form>
                </div>
            )}

            {sharingBoardId && (
                <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setSharingBoardId(null)}>
                    <div className="w-full max-w-md bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-4 shadow-2xl" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
                            <h3 className="text-sm font-mono font-bold uppercase text-zinc-900 dark:text-white flex items-center gap-2">
                                <Users size={16} /> Collaborateurs sur la carte
                            </h3>
                            <button type="button" onClick={() => setSharingBoardId(null)} className="text-zinc-500 hover:text-zinc-900 dark:hover:text-white"><X size={16} /></button>
                        </div>

                        <form onSubmit={inviteCollaborator} className="flex gap-2">
                            <input
                                type="email"
                                value={inviteEmail}
                                onChange={(e) => setInviteEmail(e.target.value)}
                                placeholder="email@collaborateur.com"
                                required
                                className="flex-1 px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none"
                            />
                            <button type="submit" className="px-3.5 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black text-xs font-mono font-bold">
                                Inviter
                            </button>
                        </form>

                        <div className="space-y-2 max-h-48 overflow-y-auto">
                            {shares.filter(s => s.board_id === sharingBoardId).length === 0 ? (
                                <p className="text-xs text-zinc-500 text-center py-4">Aucun collaborateur invité pour le moment.</p>
                            ) : (
                                shares.filter(s => s.board_id === sharingBoardId).map(s => (
                                    <div key={s.id} className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs">
                                        <span className="text-zinc-900 dark:text-white font-mono">{s.user_email}</span>
                                        <button type="button" onClick={() => removeShare(s.id)} className="text-rose-500 hover:underline text-[10px] font-mono font-bold">
                                            Retirer
                                        </button>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
