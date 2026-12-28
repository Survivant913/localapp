import { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';
import { insertNotifications } from './utils/notificationRouting';
import {
  Plus, FileText, Users, ArrowLeft, Trash2,
  Activity, DollarSign, Share2, X,
  Maximize, Minimize, Swords, Printer, Loader2, LogOut,
  LayoutList, MessageSquare, LayoutDashboard, LayoutGrid, ArrowRight, Folder
} from 'lucide-react';
import { isWorkspaceFolderRecord, parseWorkspaceRecord } from './utils/workspaceTree';
import WorkspaceEditor from './components/WorkspaceEditor';
import WorkspaceStrategy from './components/WorkspaceStrategy';
import WorkspaceMindmap from './components/WorkspaceMindmap';
import WorkspaceFinance from './components/WorkspaceFinance';
import WorkspaceCompetitors from './components/WorkspaceCompetitors';
import WorkspaceKanban from './components/WorkspaceKanban';
import WorkspaceAnalytics from './components/WorkspaceAnalytics';
import WorkspaceChat from './components/WorkspaceChat';

// --- MODULES ---
const MODULES = [
    { id: 'editor', label: 'Carnet', menuTitle: 'Carnet & Dossiers', desc: 'Dossiers, sous-dossiers et documents structurés', icon: FileText },
    { id: 'business', label: 'Stratégie', menuTitle: 'Stratégie', desc: 'Business Model Canvas et analyse SWOT', icon: Users },
    { id: 'mindmap', label: 'Mindmap', menuTitle: 'Mindmap', desc: 'Arborescence d’idées et structure visuelle', icon: Activity },
    { id: 'finance', label: 'Finance', menuTitle: 'Finance', desc: 'Scénarios financiers et rentabilité', icon: DollarSign },
    { id: 'competitors', label: 'Concurrence', menuTitle: 'Concurrence', desc: 'Radar comparatif, forces et faiblesses', icon: Swords },
    { id: 'kanban', label: 'Tâches', menuTitle: 'Tâches', desc: 'Tableau Kanban et suivi d’équipe', icon: LayoutList },
    { id: 'analytics', label: 'Analyses', menuTitle: 'Analyses', desc: 'Graphiques, métriques et objectifs', icon: LayoutDashboard },
    { id: 'chat', label: 'Discussion', menuTitle: 'Discussion', desc: 'Messagerie dédiée à cet espace', icon: MessageSquare },
];

// ==========================================
// WORKSPACE MAIN
// ==========================================

const ShareModal = ({ venture, onClose, data, updateData }) => {
    const [email, setEmail] = useState('');
    const [shares, setShares] = useState([]);
    const [loading, setLoading] = useState(true);
    const myEmailLower = (data?.profile?.email || '').trim().toLowerCase();

    useEffect(() => {
        if (!venture) return;
        const fetchShares = async () => {
            const { data: shareRows } = await supabase.from('venture_shares').select('*').eq('venture_id', venture.id);
            setShares(shareRows || []);
            setLoading(false);
        };
        fetchShares();
    }, [venture]);

    const addShare = async (e) => {
        e.preventDefault();
        const cleanEmail = email.trim().toLowerCase();
        if (!cleanEmail) return;
        if (myEmailLower && cleanEmail === myEmailLower) {
            alert('Vous êtes déjà propriétaire de cet espace.');
            return;
        }
        if (shares.some(s => s.user_email?.trim().toLowerCase() === cleanEmail)) {
            alert('Cet utilisateur est déjà collaborateur.');
            return;
        }
        try {
            const { data: inserted, error } = await supabase
                .from('venture_shares')
                .insert([{ venture_id: venture.id, user_email: cleanEmail, role: 'editor' }])
                .select();
            if (error) throw error;
            if (inserted && inserted.length > 0) {
                setShares(prev => (prev.some(s => String(s.id) === String(inserted[0].id)) ? prev : [...prev, inserted[0]]));
                updateData?.(prev => ({
                    ...prev,
                    venture_shares: (prev?.venture_shares || []).some(s => String(s.id) === String(inserted[0].id))
                        ? prev.venture_shares
                        : [...(prev?.venture_shares || []), inserted[0]],
                }));
            }
            await insertNotifications(supabase, [{
                user_email: cleanEmail,
                title: 'Espace Workspace partagé',
                message: `${myEmailLower || 'Un collaborateur'} vous a invité sur « ${venture.title || 'Workspace'} »`,
                type: 'workspace',
                link: `?module=workspace&id=${venture.id}`,
            }]);
            setEmail('');
        } catch (err) {
            console.error("Share error details:", err);
            alert("Erreur lors du partage : " + (err.message || "Vérifiez vos permissions (RLS) sur la table venture_shares."));
        }
    };

    const removeShare = async (id) => {
        try {
            const { error } = await supabase.from('venture_shares').delete().eq('id', id);
            if (error) throw error;
            setShares(prev => prev.filter(s => String(s.id) !== String(id)));
            updateData?.(prev => ({
                ...prev,
                venture_shares: (prev?.venture_shares || []).filter(s => String(s.id) !== String(id)),
            }));
        } catch (error) {
            console.error(error);
            alert("Erreur lors de la suppression du partage : " + (error.message || "Permission refusée."));
        }
    };

    return (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-[#111113] rounded-2xl w-full max-w-md shadow-2xl border border-slate-200 dark:border-zinc-800 flex flex-col max-h-[80vh]">
                <div className="flex items-center justify-between p-4 border-b border-slate-100 dark:border-zinc-800 shrink-0">
                    <h3 className="font-bold text-slate-800 dark:text-white flex items-center gap-2"><Share2 size={18}/> Partager "{venture?.title}"</h3>
                    <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 rounded-lg"><X size={20}/></button>
                </div>
                <div className="p-4 flex-1 overflow-y-auto">
                    <form onSubmit={addShare} className="flex gap-2 mb-6">
                        <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email du collaborateur" className="flex-1 bg-slate-50 dark:bg-[#141416] border border-slate-200 dark:border-zinc-800 px-4 py-2 rounded-lg text-sm text-slate-800 dark:text-white outline-none focus:border-zinc-500" />
                        <button type="submit" className="bg-zinc-900 dark:bg-white hover:opacity-90 text-white dark:text-[#09090b] px-4 py-2 rounded-lg text-sm font-bold transition-colors">Inviter</button>
                    </form>
                    <div className="space-y-2">
                        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Collaborateurs ({shares.length})</h4>
                        {loading ? <p className="text-sm text-slate-500">Chargement...</p> : shares.length === 0 ? <p className="text-sm text-slate-500">Aucun collaborateur.</p> : shares.map(s => (
                            <div key={s.id} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-[#141416]/50 rounded-xl border border-slate-100 dark:border-zinc-800">
                                <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{s.user_email}</span>
                                <button onClick={() => removeShare(s.id)} className="text-slate-400 hover:text-red-500 transition-colors p-1"><Trash2 size={16}/></button>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default function Workspace({ data, updateData, workspaceFocus, setWorkspaceFocus, navigationId, setNavigationId }) {
    const rawVentures = data?.ventures || [];
    const myEmail = (data?.profile?.email || '').trim().toLowerCase();
    const myId = data?.profile?.id;
    const myShares = new Set((data?.venture_shares || [])
        .filter(s => s.user_email?.trim().toLowerCase() === myEmail)
        .map(s => String(s.venture_id)));
        
    const ventures = rawVentures
        .filter(v => v && ((!v.user_id && !myId) || v.user_id === myId || myShares.has(String(v.id))))
        .map(v => ({ ...v, isShared: Boolean(myId && v.user_id && v.user_id !== myId) }));
    const [activeVenture, setActiveVenture] = useState(null);
    const loading = false;
    const [newVentureTitle, setNewVentureTitle] = useState("");
    const [activeModuleId, setActiveModuleId] = useState('menu');
    const [hubStats, setHubStats] = useState(null);
    const [isExporting, setIsExporting] = useState(false);
    const [showShareModal, setShowShareModal] = useState(false);
    const [currentUserEmail, setCurrentUserEmail] = useState('');

    useEffect(() => {
        if (!activeVenture) setWorkspaceFocus?.(false);
    }, [activeVenture, setWorkspaceFocus]);

    const openVenture = (venture, targetModule = 'menu') => {
        setActiveVenture(venture);
        setActiveModuleId(targetModule);
    };

    const closeVenture = () => {
        setActiveVenture(null);
        setWorkspaceFocus?.(false);
        setActiveModuleId('menu');
    };

    useEffect(() => {
        if (data?.profile?.email) {
            setCurrentUserEmail(data.profile.email);
        }
    }, [data?.profile?.email]);

    useEffect(() => {
        if (navigationId && ventures.length > 0) {
            const v = ventures.find(ven => String(ven.id) === String(navigationId));
            if (v) {
                setActiveVenture(v);
                setActiveModuleId('menu');
                if (setNavigationId) setNavigationId(null);
            }
        }
    }, [navigationId, ventures, setNavigationId]);

    useEffect(() => {
        if (ventures.length === 0) return;

        const applyDeepLink = (raw = null) => {
            try {
                const dl = raw || JSON.parse(localStorage.getItem('pendingDeepLink') || 'null');
                if (!dl || dl.type !== 'venture') return;
                if (dl.timestamp && Date.now() - dl.timestamp > 15000) {
                    localStorage.removeItem('pendingDeepLink');
                    return;
                }
                if (dl.itemId) {
                    const v = ventures.find(ven => String(ven.id) === String(dl.itemId));
                    if (v) {
                        setActiveVenture(v);
                        setActiveModuleId(dl.subTab && MODULES.some(m => m.id === dl.subTab) ? dl.subTab : 'menu');
                        localStorage.removeItem('pendingDeepLink');
                        if (setNavigationId) setNavigationId(null);
                    }
                } else if (dl.subTab && MODULES.some(m => m.id === dl.subTab)) {
                    setActiveModuleId(dl.subTab);
                    localStorage.removeItem('pendingDeepLink');
                }
            } catch (e) {
                console.error("Erreur lecture deep link:", e);
            }
        };

        applyDeepLink();
        const onDeepLinkEvt = (e) => applyDeepLink(e?.detail || null);
        window.addEventListener('alife:deeplink', onDeepLinkEvt);
        return () => window.removeEventListener('alife:deeplink', onDeepLinkEvt);
    }, [ventures, setNavigationId]);

    // --- GHOST KILLER + STATS HUB MENU ---
    useEffect(() => {
        if (activeVenture && !ventures.find(v => String(v.id) === String(activeVenture.id))) {
            setActiveVenture(null);
            setWorkspaceFocus(false);
        }
    }, [ventures, activeVenture, setWorkspaceFocus]);

    useEffect(() => {
        if (!activeVenture?.id || activeModuleId !== 'menu') return;
        let cancelled = false;
        const vid = activeVenture.id;

        Promise.allSettled([
            supabase.from('venture_pages').select('id, content').eq('venture_id', vid),
            supabase.from('venture_strategies').select('id').eq('venture_id', vid),
            supabase.from('venture_mindmaps').select('content').eq('venture_id', vid).maybeSingle(),
            supabase.from('venture_competitors').select('id', { count: 'exact', head: true }).eq('venture_id', vid),
            supabase.from('venture_kanban').select('content').eq('venture_id', vid).maybeSingle(),
            supabase.from('venture_analytics').select('id', { count: 'exact', head: true }).eq('venture_id', vid),
            supabase.from('venture_chats').select('id', { count: 'exact', head: true }).eq('venture_id', vid),
        ]).then(([pagesRes, stratRes, mindRes, compRes, kanbanRes, analyticsRes, chatRes]) => {
            if (cancelled) return;
            const rawPages = pagesRes.status === 'fulfilled' ? (pagesRes.value.data || []) : [];
            const foldersCount = rawPages.filter((r) => isWorkspaceFolderRecord(r)).length;
            const docsCount = rawPages.length - foldersCount;
            const stratCount = stratRes.status === 'fulfilled' ? (stratRes.value.data || []).length : 0;
            const mindNodes = mindRes.status === 'fulfilled' && Array.isArray(mindRes.value.data?.content) ? mindRes.value.data.content.length : 0;
            const compCount = compRes.status === 'fulfilled' ? (compRes.value.count || 0) : 0;
            const kanbanContent = kanbanRes.status === 'fulfilled' ? kanbanRes.value.data?.content : null;
            const kanbanCount = Array.isArray(kanbanContent?.tasks) ? kanbanContent.tasks.length : (Array.isArray(kanbanContent) ? kanbanContent.length : 0);
            const chartsCount = analyticsRes.status === 'fulfilled' ? (analyticsRes.value.count || 0) : 0;
            const msgCount = chatRes.status === 'fulfilled' ? (chatRes.value.count || 0) : 0;

            setHubStats({
                editor: `${foldersCount} dossier${foldersCount > 1 ? 's' : ''} · ${docsCount} doc${docsCount > 1 ? 's' : ''}`,
                business: stratCount > 0 ? `${stratCount} section${stratCount > 1 ? 's' : ''} active${stratCount > 1 ? 's' : ''}` : 'Canvas & SWOT',
                mindmap: mindNodes > 0 ? `${mindNodes} nœud${mindNodes > 1 ? 's' : ''}` : 'Carte mentale',
                finance: '3 scénarios',
                competitors: compCount > 0 ? `${compCount} concurrent${compCount > 1 ? 's' : ''}` : 'Analyse marché',
                kanban: kanbanCount > 0 ? `${kanbanCount} tâche${kanbanCount > 1 ? 's' : ''}` : 'Tableau Kanban',
                analytics: chartsCount > 0 ? `${chartsCount} graphique${chartsCount > 1 ? 's' : ''}` : 'Suivi KPI',
                chat: msgCount > 0 ? `${msgCount} message${msgCount > 1 ? 's' : ''}` : 'Échanges équipe',
            });
        });

        return () => { cancelled = true; };
    }, [activeVenture?.id, activeModuleId]);

    const createVenture = async () => {
        if (!newVentureTitle.trim()) return;
        try { 
            const { data: created, error } = await supabase.from('ventures').insert([{ title: newVentureTitle.trim(), status: 'Idea' }]).select(); 
            if (error) throw error;
            if (created && created.length > 0) {
                updateData?.(prev => ({
                    ...prev,
                    ventures: (prev?.ventures || []).some(v => String(v.id) === String(created[0].id))
                        ? prev.ventures
                        : [...(prev?.ventures || []), created[0]],
                }));
            }
            setNewVentureTitle(""); 
        } 
        catch (err) { alert("Erreur: " + err.message); }
    };

    const deleteVenture = async (v, e) => {
        e.stopPropagation(); 
        if (v.isShared) {
            if (!window.confirm("Quitter ce projet partagé ?")) return;
            try {
                let delErr = null;
                if (myEmail) {
                    const { data: removed, error } = await supabase
                        .from('venture_shares')
                        .delete()
                        .eq('venture_id', v.id)
                        .ilike('user_email', myEmail)
                        .select('id');
                    delErr = error;
                    if (!error && (!removed || removed.length === 0)) {
                        const fallback = await supabase.from('venture_shares').delete().eq('venture_id', v.id);
                        delErr = fallback.error;
                    }
                } else {
                    const { error } = await supabase.from('venture_shares').delete().eq('venture_id', v.id);
                    delErr = error;
                }
                if (delErr) {
                    alert("Erreur de suppression : " + delErr.message);
                    console.error("Delete share error:", delErr);
                    return;
                }
                updateData?.(prev => ({
                    ...prev,
                    venture_shares: (prev?.venture_shares || []).filter(
                        s => !(String(s.venture_id) === String(v.id) && s.user_email?.trim().toLowerCase() === myEmail)
                    ),
                    ventures: (prev?.ventures || []).filter(ven => String(ven.id) !== String(v.id)),
                }));
                if (String(activeVenture?.id) === String(v.id)) {
                    setActiveVenture(null);
                    setWorkspaceFocus(false);
                }
            } catch (err) {
                alert("Erreur réseau : " + err.message);
            }
        } else {
            if (!window.confirm("Supprimer définitivement ce projet pour tout le monde ?")) return;
            try {
                const childTables = [
                    'venture_shares',
                    'venture_pages',
                    'venture_strategies',
                    'venture_financials',
                    'venture_competitors',
                    'venture_mindmaps',
                    'venture_kanban',
                    'venture_analytics',
                    'venture_chats',
                ];
                await Promise.allSettled(
                    childTables.map(tbl => supabase.from(tbl).delete().eq('venture_id', v.id))
                );
                const { error } = await supabase.from('ventures').delete().eq('id', v.id); 
                if (error) throw error;
                updateData?.(prev => ({
                    ...prev,
                    ventures: (prev?.ventures || []).filter(ven => String(ven.id) !== String(v.id)),
                    venture_shares: (prev?.venture_shares || []).filter(s => String(s.venture_id) !== String(v.id)),
                }));
                if (String(activeVenture?.id) === String(v.id)) {
                    setActiveVenture(null);
                    setWorkspaceFocus(false);
                }
            } catch (err) {
                alert("Erreur lors de la suppression : " + err.message);
            }
        }
    };

    // --- EXPORT PDF V4 : PREMIUM EDITION ---
    const generateBusinessPlan = async () => {
        if (!activeVenture) return;
        setIsExporting(true);
        
        try {
            // 1. Récupérer TOUTES les données
            const [pages, strat, fin, comps, mind, analytics] = await Promise.all([
                supabase.from('venture_pages').select('*').eq('venture_id', activeVenture.id),
                supabase.from('venture_strategies').select('*').eq('venture_id', activeVenture.id),
                supabase.from('venture_financials').select('scenarios').eq('venture_id', activeVenture.id).maybeSingle(),
                supabase.from('venture_competitors').select('*').eq('venture_id', activeVenture.id),
                supabase.from('venture_mindmaps').select('content').eq('venture_id', activeVenture.id).maybeSingle(),
                supabase.from('venture_analytics').select('*').eq('venture_id', activeVenture.id)
            ]);

            const pagesData = (pages.data || [])
                .filter(p => !isWorkspaceFolderRecord(p))
                .map(p => ({ ...p, content: parseWorkspaceRecord(p).cleanHtml }));
            const stratData = strat.data || [];
            const f = fin.data?.scenarios || { realistic: {}, optimistic: {}, pessimistic: {} };
            const compData = comps.data || [];
            const mindData = mind.data?.content || [];
            const analyticsData = analytics.data || [];

            const calcProfit = (s) => (s?.target * s?.price) - (s?.fixed + (s?.target * s?.var));
            
            const getList = (sectionId) => {
                const items = stratData.find(s => s.section_id === sectionId)?.content || [];
                if (items.length === 0) return '<li>-</li>';
                return items.map(i => `<li>${i.text}</li>`).join('');
            };

            // --- HTML TEMPLATE ---
            const htmlContent = `
                <!DOCTYPE html>
                <html>
                <head>
                    <title>Dossier - ${activeVenture.title}</title>
                    <style>
                        @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;700;800&display=swap');
                        @page { margin: 15mm; size: A4 portrait; }
                        body { 
                            font-family: 'Outfit', sans-serif; 
                            color: #0f172a; 
                            line-height: 1.6; 
                            background: #fff; 
                            font-size: 10pt;
                            -webkit-print-color-adjust: exact;
                            print-color-adjust: exact;
                            margin: 0;
                            padding: 0;
                        }
                        
                        .section { page-break-after: always; padding: 5mm 0; }
                        .section:last-child { page-break-after: auto; }
                        
                        h1, h2, h3 { color: #0f172a; margin-top: 0; }
                        h2 { font-size: 18pt; border-bottom: 2px solid #3b82f6; padding-bottom: 10px; margin-bottom: 20px; font-weight: 800; color: #1e293b; }
                        h3 { font-size: 14pt; font-weight: 700; color: #334155; margin-bottom: 15px; margin-top: 25px; }

                        /* COVER */
                        .cover { height: 250mm; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; border: 4px solid #3b82f6; padding: 20mm; border-radius: 20px; box-sizing: border-box; }
                        .cover h1 { font-size: 42pt; font-weight: 800; color: #2563eb; margin: 0; line-height: 1.1; }
                        .cover .subtitle { font-size: 16pt; color: #475569; margin-top: 20px; font-weight: 400; letter-spacing: 2px; text-transform: uppercase; }
                        .cover .meta { margin-top: auto; font-size: 10pt; color: #64748b; font-weight: 500; }

                        /* NOTES */
                        .note-item { margin-bottom: 20px; page-break-inside: avoid; background: #f8fafc; padding: 20px; border-radius: 12px; border-left: 4px solid #3b82f6; box-shadow: 0 1px 3px rgba(0,0,0,0.05); }
                        .note-title { font-weight: 800; font-size: 14pt; color: #1e293b; margin-bottom: 8px; }
                        .note-content { color: #334155; font-size: 11pt; line-height: 1.7; }
                        .note-content h1, .note-content h2, .note-content h3 { color: #0f172a; border: none; margin: 12px 0 6px; padding: 0; }
                        .note-content p { margin: 0 0 8px; }
                        .note-content ul, .note-content ol { padding-left: 20px; margin: 6px 0; }
                        .note-content blockquote { border-left: 3px solid #cbd5e1; padding-left: 10px; color: #475569; margin: 8px 0; }
                        .note-content::after { content: ''; display: table; clear: both; }
                        .note-content ul[data-type="taskList"] { list-style: none; padding-left: 0; }
                        .note-content li[data-type="taskItem"]::before { content: '☐ '; }
                        .note-content li[data-type="taskItem"][data-checked="true"]::before { content: '☑ '; color: #10b981; }
                        .note-content div[data-callout] { border-left: 4px solid #3b82f6; background: #f8fafc; padding: 10px 14px; border-radius: 6px; margin: 10px 0; }
                        .note-content img { max-width: 100%; height: auto; border-radius: 8px; }

                        /* CANVAS */
                        .canvas-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px; }
                        .canvas-box { border: 1px solid #e2e8f0; border-radius: 10px; padding: 15px; font-size: 9pt; background: #fff; page-break-inside: avoid; box-shadow: 0 1px 2px rgba(0,0,0,0.05); }
                        .canvas-box.highlight { background: #f0fdf4; border-color: #bbf7d0; }
                        .canvas-header { font-weight: 800; font-size: 9pt; text-transform: uppercase; margin-bottom: 10px; color: #2563eb; }
                        .canvas-list { padding-left: 15px; margin: 0; color: #475569; }
                        .canvas-list li { margin-bottom: 5px; }

                        /* SWOT */
                        .swot-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
                        .swot-box { padding: 20px; border-radius: 12px; page-break-inside: avoid; }
                        .swot-box.s { background: #f0fdf4; border: 1px solid #bbf7d0; }
                        .swot-box.w { background: #fef2f2; border: 1px solid #fecaca; }
                        .swot-box.o { background: #eff6ff; border: 1px solid #bfdbfe; }
                        .swot-box.t { background: #fffbeb; border: 1px solid #fde68a; }
                        .swot-title { font-weight: 800; font-size: 12pt; margin-bottom: 12px; text-transform: uppercase; }
                        .swot-box.s .swot-title { color: #166534; }
                        .swot-box.w .swot-title { color: #991b1b; }
                        .swot-box.o .swot-title { color: #1e40af; }
                        .swot-box.t .swot-title { color: #b45309; }

                        /* TABLES */
                        table { width: 100%; border-collapse: separate; border-spacing: 0; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; margin-bottom: 25px; page-break-inside: avoid; }
                        th, td { padding: 12px 15px; text-align: right; border-bottom: 1px solid #e2e8f0; }
                        th { background: #f8fafc; color: #475569; font-weight: 700; font-size: 10pt; text-align: left; }
                        th:not(:first-child) { text-align: right; }
                        td:first-child { text-align: left; font-weight: 600; color: #1e293b; }
                        tr:last-child td { border-bottom: none; }
                        .highlight-row { background: #eff6ff; }
                        .highlight-row td { font-weight: 800; font-size: 11pt; }
                        .positive { color: #059669; font-weight: 800; }
                        .negative { color: #dc2626; font-weight: 800; }

                        /* MINDMAP */
                        .mindmap-box { padding: 15px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; page-break-inside: avoid; }
                        .mindmap-list { list-style: none; padding: 0; margin: 0; }
                        .mindmap-list li { position: relative; padding-left: 20px; margin-bottom: 8px; color: #334155; font-weight: 500; }
                        .mindmap-list li::before { content: "→"; position: absolute; left: 0; color: #3b82f6; font-weight: bold; }
                    </style>
                </head>
                <body>
                    
                    <div class="cover section">
                        <h1>${activeVenture.title}</h1>
                        <div class="subtitle">Dossier Stratégique & Prévisionnel</div>
                        <div class="meta">Généré le ${new Date().toLocaleDateString('fr-FR')}</div>
                    </div>

                    <div class="section">
                        <h2>1. Résumé Exécutif & Notes</h2>
                        ${pagesData.length === 0 ? '<p style="color:#64748b;">Aucune note enregistrée.</p>' : pagesData.map(p => `
                            <div class="note-item">
                                <div class="note-title">${p.title}</div>
                                <div class="note-content">${p.content || ''}</div>
                            </div>
                        `).join('')}
                    </div>

                    <div class="section">
                        <h2>2. Business Model Canvas</h2>
                        <div class="canvas-grid">
                            <div class="canvas-box highlight">
                                <div class="canvas-header">PROPOSITIONS DE VALEUR</div>
                                <ul class="canvas-list">${getList('valueProps')}</ul>
                            </div>
                            <div class="canvas-box">
                                <div class="canvas-header">SEGMENTS CLIENTS</div>
                                <ul class="canvas-list">${getList('segments')}</ul>
                            </div>
                            <div class="canvas-box">
                                <div class="canvas-header">CANAUX</div>
                                <ul class="canvas-list">${getList('channels')}</ul>
                            </div>
                            <div class="canvas-box">
                                <div class="canvas-header">RELATIONS CLIENT</div>
                                <ul class="canvas-list">${getList('relationships')}</ul>
                            </div>
                            <div class="canvas-box">
                                <div class="canvas-header">REVENUS</div>
                                <ul class="canvas-list">${getList('revenue')}</ul>
                            </div>
                            <div class="canvas-box">
                                <div class="canvas-header">RESSOURCES CLÉS</div>
                                <ul class="canvas-list">${getList('resources')}</ul>
                            </div>
                            <div class="canvas-box">
                                <div class="canvas-header">ACTIVITÉS CLÉS</div>
                                <ul class="canvas-list">${getList('activities')}</ul>
                            </div>
                            <div class="canvas-box">
                                <div class="canvas-header">PARTENAIRES CLÉS</div>
                                <ul class="canvas-list">${getList('partners')}</ul>
                            </div>
                            <div class="canvas-box">
                                <div class="canvas-header">COÛTS</div>
                                <ul class="canvas-list">${getList('cost')}</ul>
                            </div>
                        </div>
                        
                        ${mindData.length > 0 ? `
                        <h3>Structure des Idées (Mindmap)</h3>
                        <div class="mindmap-box">
                            <ul class="mindmap-list">
                                ${mindData.map(n => `<li>${n.label}</li>`).join('')}
                            </ul>
                        </div>
                        ` : ''}
                    </div>

                    <div class="section">
                        <h2>3. Analyse SWOT</h2>
                        <div class="swot-grid">
                            <div class="swot-box s">
                                <div class="swot-title">Forces (Interne)</div>
                                <ul class="canvas-list">${getList('strengths')}</ul>
                            </div>
                            <div class="swot-box w">
                                <div class="swot-title">Faiblesses (Interne)</div>
                                <ul class="canvas-list">${getList('weaknesses')}</ul>
                            </div>
                            <div class="swot-box o">
                                <div class="swot-title">Opportunités (Externe)</div>
                                <ul class="canvas-list">${getList('opportunities')}</ul>
                            </div>
                            <div class="swot-box t">
                                <div class="swot-title">Menaces (Externe)</div>
                                <ul class="canvas-list">${getList('threats')}</ul>
                            </div>
                        </div>
                    </div>

                    <div class="section">
                        <h2>4. Marché & Concurrence</h2>
                        ${compData.length > 0 ? `
                        <table>
                            <thead><tr><th>Concurrent</th><th>Forces / Faiblesses</th><th>Note Moyenne</th></tr></thead>
                            <tbody>
                                ${compData.filter(c => c.is_visible).map(c => {
                                    const vals = Object.values(c.scores || {});
                                    const score = vals.length > 0 ? (vals.reduce((a,b)=>a+b,0) / vals.length) : 0;
                                    return `<tr>
                                        <td>${c.name} ${c.is_primary ? '<strong style="color:#2563eb;">(Vous)</strong>' : ''}</td>
                                        <td style="font-size: 9pt; text-align: right; color: #64748b;">
                                            ${c.strengths ? `<span style="color:#166534;">+ ${c.strengths}</span>` : ''} 
                                            ${c.strengths && c.weaknesses ? '<br>' : ''}
                                            ${c.weaknesses ? `<span style="color:#991b1b;">- ${c.weaknesses}</span>` : ''}
                                        </td>
                                        <td><strong>${score.toFixed(1)} / 5</strong></td>
                                    </tr>`
                                }).join('')}
                            </tbody>
                        </table>
                        ` : '<p style="color:#64748b;">Aucune donnée de concurrence.</p>'}
                        
                        ${analyticsData.length > 0 ? `
                        <h3>Métriques & Analyses</h3>
                        <div class="canvas-grid" style="grid-template-columns: repeat(2, 1fr);">
                            ${analyticsData.map(c => `
                                <div class="canvas-box">
                                    <div class="canvas-header" style="color:#0f172a;">${c.title}</div>
                                    <table style="margin-bottom:0; box-shadow:none; border:none;">
                                        <tbody>
                                            ${(c.data_points || []).map(p => `<tr><td style="padding:4px 0; border:none; text-align:left;">${p.label}</td><td style="padding:4px 0; border:none;"><strong>${p.value}</strong></td></tr>`).join('')}
                                        </tbody>
                                    </table>
                                </div>
                            `).join('')}
                        </div>
                        ` : ''}
                    </div>

                    <div class="section">
                        <h2>5. Prévisions Financières</h2>
                        <table>
                            <thead>
                                <tr>
                                    <th style="width: 40%">Indicateur</th>
                                    <th>Pessimiste</th>
                                    <th>Réaliste</th>
                                    <th>Optimiste</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr><td>Prix de Vente Unitaire</td><td>${f.pessimistic?.price || 0} €</td><td><strong>${f.realistic?.price || 0} €</strong></td><td>${f.optimistic?.price || 0} €</td></tr>
                                <tr><td>Coût Variable Unitaire</td><td>${f.pessimistic?.var || 0} €</td><td>${f.realistic?.var || 0} €</td><td>${f.optimistic?.var || 0} €</td></tr>
                                <tr><td>Coûts Fixes (Mensuels)</td><td>${f.pessimistic?.fixed || 0} €</td><td>${f.realistic?.fixed || 0} €</td><td>${f.optimistic?.fixed || 0} €</td></tr>
                                <tr><td>Volume de Ventes Objectif</td><td>${f.pessimistic?.target || 0}</td><td><strong>${f.realistic?.target || 0}</strong></td><td>${f.optimistic?.target || 0}</td></tr>
                                <tr class="highlight-row">
                                    <td>RÉSULTAT NET PROJETÉ</td>
                                    <td class="${calcProfit(f.pessimistic) >= 0 ? 'positive' : 'negative'}">${(calcProfit(f.pessimistic) || 0).toFixed(2)} €</td>
                                    <td class="${calcProfit(f.realistic) >= 0 ? 'positive' : 'negative'}">${(calcProfit(f.realistic) || 0).toFixed(2)} €</td>
                                    <td class="${calcProfit(f.optimistic) >= 0 ? 'positive' : 'negative'}">${(calcProfit(f.optimistic) || 0).toFixed(2)} €</td>
                                </tr>
                            </tbody>
                        </table>
                        <p style="text-align: center; color: #64748b; font-size: 9pt; margin-top: 20px;">
                            Fin du document.
                        </p>
                    </div>

                </body>
                </html>
            `;

            // 4. Ouvrir et Imprimer
            const printWindow = window.open('', '_blank');
            if (!printWindow) {
                alert("Veuillez autoriser l'ouverture des fenêtres pop-up pour exporter le Business Plan.");
                setIsExporting(false);
                return;
            }
            printWindow.document.write(htmlContent);
            printWindow.document.close();
            
            setTimeout(() => {
                printWindow.print();
                setIsExporting(false);
            }, 800);

        } catch (error) {
            console.error(error);
            alert("Erreur lors de la génération.");
            setIsExporting(false);
        }
    };

    if (!activeVenture) {
        return (
            <div className="fade-in p-6 max-w-6xl mx-auto space-y-8">
                <div className="flex justify-between items-center">
                    <h2 className="text-2xl font-bold text-zinc-900 dark:text-white tracking-tight">Workspace</h2>
                </div>
                <div className="bg-white dark:bg-[#111113] p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 flex gap-2"><input type="text" value={newVentureTitle} onChange={(e) => setNewVentureTitle(e.target.value)} placeholder="Nouveau projet..." className="flex-1 bg-transparent px-4 outline-none text-zinc-900 dark:text-white text-sm" onKeyDown={(e) => e.key === 'Enter' && createVenture()} /><button onClick={createVenture} className="bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] px-5 py-2 rounded-lg font-semibold hover:opacity-90 transition-all"><Plus size={18}/></button></div>{loading ? <div className="text-center py-20 text-zinc-500">Chargement...</div> : (<div className="grid grid-cols-1 md:grid-cols-3 gap-5">{ventures.map(v => (<div key={v.id} onClick={() => openVenture(v)} className="group bg-white dark:bg-[#111113] p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 cursor-pointer relative transition-all"><button onClick={(e) => deleteVenture(v, e)} className="absolute top-4 right-4 text-zinc-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity" title={v.isShared ? "Quitter le projet" : "Supprimer le projet"}>{v.isShared ? <LogOut size={16}/> : <Trash2 size={16}/>}</button><h3 className="text-lg font-bold text-zinc-900 dark:text-white mb-2">{v.title}</h3><div className="text-zinc-500 dark:text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-white text-xs font-mono uppercase tracking-wider mt-4 flex items-center gap-2 transition-colors">Ouvrir <ArrowLeft size={14} className="rotate-180"/></div></div>))}</div>)}</div>
        );
    }

    const activeModuleObj = MODULES.find(m => m.id === activeModuleId) || null;

    return (
        <div className="h-full flex flex-col bg-zinc-50 dark:bg-[#09090b]">
            <header className="h-12 bg-white dark:bg-[#111113] border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between px-4 shrink-0 z-20">
                <div className="flex items-center gap-3 min-w-0">
                    <button onClick={closeVenture} className="p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white" title="Retour aux workspaces"><ArrowLeft size={18}/></button>
                    <h2
                        onClick={() => setActiveModuleId('menu')}
                        className="text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-2 cursor-pointer hover:opacity-80 truncate"
                        title="Revenir au menu du workspace"
                    >
                        <span className="truncate">{activeVenture.title}</span>
                        {activeVenture.isShared && <span className="bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-[10px] px-2 py-0.5 rounded font-mono uppercase shrink-0">Partagé</span>}
                    </h2>
                    {activeModuleObj && (
                        <button
                            type="button"
                            onClick={() => setActiveModuleId('menu')}
                            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-600 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600 shrink-0"
                            title="Revenir au menu des modules"
                        >
                            <LayoutGrid size={12} /> Menu <span className="opacity-40">/</span> <span className="font-bold text-zinc-900 dark:text-white">{activeModuleObj.label}</span>
                        </button>
                    )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    {!activeVenture.isShared && (
                        <button 
                            onClick={() => setShowShareModal(true)}
                            className="flex items-center gap-2 px-3 py-1.5 bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-lg text-xs font-semibold hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors"
                        >
                            <Share2 size={13}/> Partager
                        </button>
                    )}
                    <button 
                        onClick={() => setWorkspaceFocus(!workspaceFocus)}
                        className={`flex items-center gap-2 px-3 py-1.5 border rounded-lg text-xs font-semibold transition-colors ${workspaceFocus ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white' : 'bg-zinc-100 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600'}`}
                        title={workspaceFocus ? "Quitter le mode focus" : "Mode focus"}
                    >
                        {workspaceFocus ? <Minimize size={13}/> : <Maximize size={13}/>}
                        {workspaceFocus ? "Quitter Focus" : "Focus"}
                    </button>
                    <button 
                        onClick={generateBusinessPlan} 
                        disabled={isExporting}
                        className="flex items-center gap-2 px-3 py-1.5 bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-lg text-xs font-semibold hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors"
                    >
                        {isExporting ? <Loader2 size={13} className="animate-spin"/> : <Printer size={13}/>}
                        Imprimer
                    </button>
                </div>
            </header>
            {showShareModal && <ShareModal venture={activeVenture} data={data} updateData={updateData} onClose={() => setShowShareModal(false)} />}
            <div className="flex-1 flex overflow-hidden">
                <nav className="w-14 bg-[#09090b] border-r border-zinc-800/80 flex flex-col items-center py-4 gap-2 z-30 shrink-0">
                    <button
                        onClick={() => setActiveModuleId('menu')}
                        className={`p-2.5 rounded-xl transition-all ${activeModuleId === 'menu' ? 'bg-white text-[#09090b]' : 'text-zinc-500 hover:text-white hover:bg-zinc-900'}`}
                        title="Menu du Workspace"
                    >
                        <LayoutGrid size={18}/>
                    </button>
                    <div className="w-6 h-px bg-zinc-800 my-1" />
                    {MODULES.map(module => (
                        <button key={module.id} onClick={() => setActiveModuleId(module.id)} className={`p-2.5 rounded-xl transition-all ${activeModuleId === module.id ? 'bg-white text-[#09090b]' : 'text-zinc-500 hover:text-white hover:bg-zinc-900'}`} title={module.label}>
                            <module.icon size={18}/>
                        </button>
                    ))}
                </nav>
                <main className="flex-1 overflow-hidden relative bg-white dark:bg-[#09090b]">
                    {activeModuleId === 'menu' && (
                        <div className="h-full overflow-y-auto custom-scrollbar p-6 md:p-10 bg-zinc-50/60 dark:bg-[#09090b]">
                            <div className="max-w-5xl mx-auto space-y-6">
                                <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
                                    <div>
                                        <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-zinc-400">
                                            Espace de travail
                                        </span>
                                        <h1 className="text-2xl sm:text-3xl font-black text-zinc-900 dark:text-white tracking-tight mt-0.5">
                                            {activeVenture.title}
                                        </h1>
                                        <p className="text-xs text-zinc-500 mt-1">
                                            Choisissez l’outil dans lequel vous souhaitez travailler.
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setActiveModuleId('editor')}
                                        className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold hover:opacity-90 flex items-center gap-2"
                                    >
                                        <Folder size={14} /> Ouvrir le Carnet
                                    </button>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                    {MODULES.map((m) => {
                                        const IconComp = m.icon;
                                        const stat = hubStats?.[m.id];
                                        return (
                                            <button
                                                key={m.id}
                                                type="button"
                                                onClick={() => setActiveModuleId(m.id)}
                                                className="group text-left p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] hover:border-zinc-400 dark:hover:border-zinc-600 transition-all flex flex-col justify-between gap-4 shadow-sm hover:shadow-md"
                                            >
                                                <div className="space-y-3">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <div className="p-2.5 rounded-xl bg-zinc-100 dark:bg-[#09090b] border border-zinc-200/80 dark:border-zinc-800 text-zinc-800 dark:text-zinc-100 group-hover:bg-zinc-900 group-hover:text-white dark:group-hover:bg-white dark:group-hover:text-[#09090b] transition-colors">
                                                            <IconComp size={18} />
                                                        </div>
                                                        <ArrowRight size={15} className="text-zinc-300 dark:text-zinc-700 group-hover:text-zinc-900 dark:group-hover:text-white group-hover:translate-x-0.5 transition-all" />
                                                    </div>
                                                    <div>
                                                        <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                                                            {m.menuTitle || m.label}
                                                        </h3>
                                                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                                                            {m.desc}
                                                        </p>
                                                    </div>
                                                </div>
                                                <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800/80 text-[10px] font-mono text-zinc-400 flex items-center justify-between">
                                                    <span>{stat || 'Ouvrir'}</span>
                                                    <span className="uppercase tracking-wider text-zinc-500 group-hover:text-zinc-900 dark:group-hover:text-white font-bold">Accéder</span>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    )}
                    {activeModuleId === 'editor' && <WorkspaceEditor venture={activeVenture} currentUserEmail={currentUserEmail} />}
                    {activeModuleId === 'business' && <WorkspaceStrategy venture={activeVenture} currentUserEmail={currentUserEmail} />}
                    {activeModuleId === 'mindmap' && <WorkspaceMindmap venture={activeVenture} currentUserEmail={currentUserEmail} />}
                    {activeModuleId === 'finance' && <WorkspaceFinance venture={activeVenture} currentUserEmail={currentUserEmail} />}
                    {activeModuleId === 'competitors' && <WorkspaceCompetitors venture={activeVenture} currentUserEmail={currentUserEmail} />}
                    {activeModuleId === 'kanban' && <WorkspaceKanban venture={activeVenture} currentUserEmail={currentUserEmail} ventureShares={data?.venture_shares || []} />}
                    {activeModuleId === 'analytics' && <WorkspaceAnalytics venture={activeVenture} currentUserEmail={currentUserEmail} />}
                    {activeModuleId === 'chat' && <WorkspaceChat venture={activeVenture} currentUserEmail={currentUserEmail} ventureShares={data?.venture_shares || []} />}
                </main>
            </div>
        </div>
    );
}
// Trigger Vite HMR

