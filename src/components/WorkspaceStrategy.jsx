import { useState, useEffect, useRef, useLayoutEffect, useMemo } from 'react';
import { supabase } from '../supabaseClient';
import {
    Plus, Trash2, Check, X, Settings, Search,
    Activity, Target, DollarSign, BarChart2, Share2, Menu,
    Sun, TrendingUp, AlertTriangle, Box, Wallet, Clock, Trophy,
    Swords, LayoutList, PieChart, Users
} from 'lucide-react';

const AVAILABLE_ICONS = {
    Activity, Target, DollarSign, BarChart2, Share2, Menu,
    Sun, TrendingUp, AlertTriangle, Check, X, Box, Wallet, Clock,
    Trophy, Swords, Settings, LayoutList, PieChart, Users
};

const LEGACY_ICON_ALIASES = {
    Zap: TrendingUp,
};

const COLOR_STYLES = {
    blue: {
        icon: 'text-blue-500',
        dot: 'bg-blue-500',
        postit: 'bg-blue-50/90 border-blue-200/80 dark:bg-blue-950/25 dark:border-blue-800/60',
    },
    red: {
        icon: 'text-rose-500',
        dot: 'bg-rose-500',
        postit: 'bg-rose-50/90 border-rose-200/80 dark:bg-rose-950/25 dark:border-rose-800/60',
    },
    green: {
        icon: 'text-emerald-500',
        dot: 'bg-emerald-500',
        postit: 'bg-emerald-50/90 border-emerald-200/80 dark:bg-emerald-950/25 dark:border-emerald-800/60',
    },
    yellow: {
        icon: 'text-amber-500',
        dot: 'bg-amber-500',
        postit: 'bg-amber-50/90 border-amber-200/80 dark:bg-amber-950/25 dark:border-amber-800/60',
    },
    purple: {
        icon: 'text-violet-500',
        dot: 'bg-violet-500',
        postit: 'bg-violet-50/90 border-violet-200/80 dark:bg-violet-950/25 dark:border-violet-800/60',
    },
    indigo: {
        icon: 'text-indigo-500',
        dot: 'bg-indigo-500',
        postit: 'bg-indigo-50/90 border-indigo-200/80 dark:bg-indigo-950/25 dark:border-indigo-800/60',
    },
    zinc: {
        icon: 'text-zinc-500',
        dot: 'bg-zinc-500',
        postit: 'bg-zinc-100/80 border-zinc-200 dark:bg-[#09090b] dark:border-zinc-800',
    },
};

const DEFAULT_BOARD_STRUCTURE = [
    {
        id: 'canvas',
        title: 'Business Model',
        windows: [
            { id: 'partners', label: 'Partenaires Clés', icon: 'Share2', col: 'md:col-span-2 md:row-span-2', color: 'blue' },
            { id: 'activities', label: 'Activités Clés', icon: 'Activity', col: 'md:col-span-2 md:row-span-1', color: 'yellow' },
            { id: 'valueProps', label: 'Propositions de Valeur', icon: 'Sun', col: 'md:col-span-2 md:row-span-2', color: 'red' },
            { id: 'relationships', label: 'Relations Client', icon: 'Users', col: 'md:col-span-2 md:row-span-1', color: 'green' },
            { id: 'segments', label: 'Segments Clients', icon: 'Target', col: 'md:col-span-2 md:row-span-2', color: 'green' },
            { id: 'resources', label: 'Ressources Clés', icon: 'Box', col: 'md:col-span-2 md:row-span-1', color: 'yellow' },
            { id: 'channels', label: 'Canaux', icon: 'Menu', col: 'md:col-span-2 md:row-span-1', color: 'green' },
            { id: 'cost', label: 'Structure de Coûts', icon: 'DollarSign', col: 'md:col-span-5 md:row-span-1', color: 'red' },
            { id: 'revenue', label: 'Flux de Revenus', icon: 'BarChart2', col: 'md:col-span-5 md:row-span-1', color: 'green' },
        ],
    },
    {
        id: 'swot',
        title: 'SWOT',
        windows: [
            { id: 'strengths', label: 'Forces', icon: 'Check', col: 'md:col-span-5 md:row-span-1', color: 'green' },
            { id: 'weaknesses', label: 'Faiblesses', icon: 'X', col: 'md:col-span-5 md:row-span-1', color: 'red' },
            { id: 'opportunities', label: 'Opportunités', icon: 'TrendingUp', col: 'md:col-span-5 md:row-span-1', color: 'blue' },
            { id: 'threats', label: 'Menaces', icon: 'AlertTriangle', col: 'md:col-span-5 md:row-span-1', color: 'yellow' },
        ],
    },
];

const getBoardTemplates = () => {
    const uid = Date.now();
    return [
        {
            id: 'empty',
            label: 'Tableau vierge',
            build: () => ({ id: `board_${uid}`, title: 'Nouveau Tableau', windows: [] }),
        },
        {
            id: 'lean',
            label: 'Lean Canvas',
            build: () => ({
                id: `board_${uid}`,
                title: 'Lean Canvas',
                windows: [
                    { id: `sec_${uid}_1`, label: 'Problème', icon: 'AlertTriangle', col: 'md:col-span-5', color: 'red' },
                    { id: `sec_${uid}_2`, label: 'Solution', icon: 'TrendingUp', col: 'md:col-span-5', color: 'blue' },
                    { id: `sec_${uid}_3`, label: 'Avantage Déloyal', icon: 'Trophy', col: 'md:col-span-3', color: 'purple' },
                    { id: `sec_${uid}_4`, label: 'Métriques Clés', icon: 'BarChart2', col: 'md:col-span-4', color: 'indigo' },
                    { id: `sec_${uid}_5`, label: 'Early Adopters', icon: 'Target', col: 'md:col-span-3', color: 'green' },
                ],
            }),
        },
        {
            id: 'gtm',
            label: 'Go-To-Market & Acquisition',
            build: () => ({
                id: `board_${uid}`,
                title: 'Go-To-Market',
                windows: [
                    { id: `sec_${uid}_1`, label: 'Client Idéal (ICP)', icon: 'Users', col: 'md:col-span-5', color: 'blue' },
                    { id: `sec_${uid}_2`, label: 'Promesse & Hook', icon: 'Sun', col: 'md:col-span-5', color: 'yellow' },
                    { id: `sec_${uid}_3`, label: 'Canaux d\'Acquisition', icon: 'Share2', col: 'md:col-span-5', color: 'green' },
                    { id: `sec_${uid}_4`, label: 'Objectifs 90 Jours', icon: 'Trophy', col: 'md:col-span-5', color: 'purple' },
                ],
            }),
        },
        {
            id: 'okr',
            label: 'Objectifs & OKR',
            build: () => ({
                id: `board_${uid}`,
                title: 'OKR Trimestre',
                windows: [
                    { id: `sec_${uid}_1`, label: 'Objectif Produit', icon: 'Box', col: 'md:col-span-5', color: 'indigo' },
                    { id: `sec_${uid}_2`, label: 'Objectif Croissance', icon: 'Activity', col: 'md:col-span-5', color: 'green' },
                    { id: `sec_${uid}_3`, label: 'Risques & Blocages', icon: 'AlertTriangle', col: 'md:col-span-10', color: 'red' },
                ],
            }),
        },
    ];
};

const PostIt = ({ item, winId, update, remove, toggleDone, color, onDragStart }) => {
    const textareaRef = useRef(null);
    const style = COLOR_STYLES[color] || COLOR_STYLES.yellow;

    const adjustHeight = () => {
        if (textareaRef.current) {
            textareaRef.current.style.height = 'auto';
            textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px';
        }
    };

    useLayoutEffect(() => {
        adjustHeight();
    }, [item.text]);

    useEffect(() => {
        if (!textareaRef.current) return;
        const resizeObserver = new ResizeObserver(() => adjustHeight());
        resizeObserver.observe(textareaRef.current);
        return () => resizeObserver.disconnect();
    }, []);

    return (
        <div
            draggable
            onDragStart={(e) => onDragStart(e, winId, item)}
            className={`p-2.5 rounded-xl border text-xs group relative shrink-0 transition-all cursor-grab active:cursor-grabbing ${style.postit} ${item.done ? 'opacity-60' : ''}`}
        >
            <div className="flex items-start gap-2">
                <button
                    onClick={() => toggleDone(item.id)}
                    className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${item.done ? 'bg-emerald-500 border-emerald-500 text-black' : 'border-zinc-400/60 dark:border-zinc-600 text-transparent hover:border-zinc-600 dark:hover:border-zinc-400'}`}
                    title={item.done ? 'Marquer actif' : 'Valider ce point'}
                >
                    <Check size={10} strokeWidth={3} />
                </button>
                <textarea
                    ref={textareaRef}
                    value={item.text || ''}
                    onChange={e => update(item.id, 'text', e.target.value)}
                    onMouseDown={e => e.stopPropagation()}
                    className={`w-full bg-transparent outline-none resize-none overflow-hidden block leading-relaxed ${item.done ? 'line-through text-zinc-500' : 'text-zinc-800 dark:text-zinc-200'}`}
                    rows={1}
                    placeholder="Nouvelle note..."
                    style={{ minHeight: '24px' }}
                />
                <button
                    onClick={() => remove(item.id)}
                    className="opacity-60 sm:opacity-0 group-hover:opacity-100 transition-opacity text-zinc-400 hover:text-rose-500 p-0.5 shrink-0"
                    title="Supprimer"
                >
                    <Trash2 size={12} />
                </button>
            </div>
        </div>
    );
};

export default function WorkspaceStrategy({ venture }) {
    const [data, setData] = useState({});
    const [structure, setStructure] = useState(DEFAULT_BOARD_STRUCTURE);
    const [activeBoardId, setActiveBoardId] = useState('canvas');
    const [loading, setLoading] = useState(true);
    const [saveState, setSaveState] = useState('idle');
    const [searchQuery, setSearchQuery] = useState('');
    const [showBoardTemplates, setShowBoardTemplates] = useState(false);

    // Drag & Drop post-it entre fenêtres
    const [draggedNote, setDraggedNote] = useState(null);
    const [dragOverWinId, setDragOverWinId] = useState(null);

    // UI states
    const [isEditingBoard, setIsEditingBoard] = useState(null);
    const [isEditingWindow, setIsEditingWindow] = useState(null);
    const [newBoardName, setNewBoardName] = useState('');
    const [windowForm, setWindowForm] = useState({ label: '', icon: 'Box', color: 'blue', col: 'md:col-span-5' });

    const saveTimeoutRef = useRef({});
    const dirtySectionsRef = useRef(new Map()); // sectionId -> { ventureId, content }
    const channelRef = useRef(null);

    const flushAllPending = async (expectedVentureId = null) => {
        Object.keys(saveTimeoutRef.current).forEach(k => {
            clearTimeout(saveTimeoutRef.current[k]);
            delete saveTimeoutRef.current[k];
        });
        const entries = [...dirtySectionsRef.current.entries()];
        if (entries.length === 0) return;

        for (const [sectionId, payload] of entries) {
            if (expectedVentureId && payload.ventureId !== expectedVentureId) continue;
            dirtySectionsRef.current.delete(sectionId);
            const { error } = await supabase
                .from('venture_strategies')
                .upsert(
                    { venture_id: payload.ventureId, type: 'custom_board', section_id: sectionId, content: payload.content },
                    { onConflict: 'venture_id, section_id' }
                );
            if (error) {
                console.error('Erreur sauvegarde venture_strategies:', error);
                setSaveState('error');
            } else {
                setSaveState('saved');
            }
        }
    };

    useEffect(() => {
        if (!venture?.id) return;
        const currentVentureId = venture.id;
        let isMounted = true;
        setLoading(true);
        setSaveState('idle');

        const loadStrategy = async () => {
            const { data: rows, error } = await supabase
                .from('venture_strategies')
                .select('*')
                .eq('venture_id', currentVentureId);
            if (!isMounted) return;
            if (error) console.error('Erreur chargement venture_strategies:', error);

            const formatted = {};
            if (rows) {
                rows.forEach(row => {
                    formatted[row.section_id] = row.content;
                });
            }
            if (Array.isArray(formatted['__board_structure__']) && formatted['__board_structure__'].length > 0) {
                setStructure(formatted['__board_structure__']);
                setActiveBoardId(prevId =>
                    formatted['__board_structure__'].some(b => b.id === prevId)
                        ? prevId
                        : formatted['__board_structure__'][0].id
                );
            } else if (!error) {
                setStructure(DEFAULT_BOARD_STRUCTURE);
                setActiveBoardId(DEFAULT_BOARD_STRUCTURE[0].id);
                supabase
                    .from('venture_strategies')
                    .upsert(
                        { venture_id: currentVentureId, type: 'custom_board', section_id: '__board_structure__', content: DEFAULT_BOARD_STRUCTURE },
                        { onConflict: 'venture_id, section_id' }
                    );
            } else {
                setStructure(DEFAULT_BOARD_STRUCTURE);
                setActiveBoardId(DEFAULT_BOARD_STRUCTURE[0].id);
                setSaveState('error');
            }
            setData(formatted);
            setLoading(false);
        };
        loadStrategy();

        const channel = supabase
            .channel(`venture_strategies_${currentVentureId}`, { config: { broadcast: { self: false } } })
            .on('broadcast', { event: 'update' }, ({ payload }) => {
                if (!payload) return;
                setData(prev => ({ ...prev, [payload.sectionId]: payload.newItems }));
                if (payload.sectionId === '__board_structure__') {
                    setStructure(payload.newItems);
                }
            })
            .subscribe();

        channelRef.current = channel;
        return () => {
            isMounted = false;
            flushAllPending(currentVentureId);
            supabase.removeChannel(channel);
        };
    }, [venture?.id]);

    const handleUpdate = (sectionId, newItems) => {
        setData(prev => ({ ...prev, [sectionId]: newItems }));
        if (sectionId === '__board_structure__') setStructure(newItems);
        setSaveState('saving');
        dirtySectionsRef.current.set(sectionId, { ventureId: venture.id, content: newItems });

        channelRef.current?.send({
            type: 'broadcast',
            event: 'update',
            payload: { sectionId, newItems },
        });

        if (saveTimeoutRef.current[sectionId]) clearTimeout(saveTimeoutRef.current[sectionId]);
        const targetVentureId = venture.id;
        saveTimeoutRef.current[sectionId] = setTimeout(async () => {
            delete saveTimeoutRef.current[sectionId];
            dirtySectionsRef.current.delete(sectionId);
            const { error } = await supabase
                .from('venture_strategies')
                .upsert(
                    { venture_id: targetVentureId, type: 'custom_board', section_id: sectionId, content: newItems },
                    { onConflict: 'venture_id, section_id' }
                );
            if (error) {
                console.error('Erreur sauvegarde stratégie:', error);
                setSaveState('error');
            } else {
                setSaveState('saved');
            }
        }, 700);
    };

    const handleAddBoard = (tpl) => {
        const newBoard = tpl.build();
        const newStruct = [...structure, newBoard];
        handleUpdate('__board_structure__', newStruct);
        setActiveBoardId(newBoard.id);
        setShowBoardTemplates(false);
    };

    const handleRenameBoard = (boardId) => {
        if (!newBoardName.trim()) return;
        const newStruct = structure.map(b => (b.id === boardId ? { ...b, title: newBoardName.trim() } : b));
        handleUpdate('__board_structure__', newStruct);
        setIsEditingBoard(null);
    };

    const handleDeleteBoard = (boardId) => {
        if (structure.length <= 1) return alert('Conservez au moins un tableau.');
        if (!window.confirm('Supprimer ce tableau ?')) return;
        const newStruct = structure.filter(b => b.id !== boardId);
        handleUpdate('__board_structure__', newStruct);
        if (activeBoardId === boardId) setActiveBoardId(newStruct[0]?.id || null);
        setIsEditingBoard(null);
    };

    const handleSaveWindow = () => {
        const board = structure.find(b => b.id === activeBoardId);
        if (!board || !windowForm.label.trim()) return;

        let newWindows;
        if (isEditingWindow === 'new') {
            const newWin = { id: 'win_' + Date.now(), ...windowForm, label: windowForm.label.trim() };
            newWindows = [...board.windows, newWin];
        } else {
            newWindows = board.windows.map(w => (w.id === isEditingWindow ? { ...w, ...windowForm, label: windowForm.label.trim() } : w));
        }

        const newStruct = structure.map(b => (b.id === activeBoardId ? { ...b, windows: newWindows } : b));
        handleUpdate('__board_structure__', newStruct);
        setIsEditingWindow(null);
    };

    const handleDeleteWindow = (winId) => {
        if (!window.confirm('Supprimer cette fenêtre ?')) return;
        const board = structure.find(b => b.id === activeBoardId);
        if (!board) return;
        const newWindows = board.windows.filter(w => w.id !== winId);
        const newStruct = structure.map(b => (b.id === activeBoardId ? { ...b, windows: newWindows } : b));
        handleUpdate('__board_structure__', newStruct);
        setIsEditingWindow(null);
    };

    // Drag & Drop post-it entre fenêtres
    const handlePostItDragStart = (e, fromWinId, item) => {
        setDraggedNote({ fromWinId, item });
        e.dataTransfer.effectAllowed = 'move';
    };

    const handleDropOnWindow = (e, targetWinId) => {
        e.preventDefault();
        setDragOverWinId(null);
        if (!draggedNote || draggedNote.fromWinId === targetWinId) {
            setDraggedNote(null);
            return;
        }
        const { fromWinId, item } = draggedNote;
        const sourceItems = (data[fromWinId] || []).filter(i => i.id !== item.id);
        const targetItems = [...(data[targetWinId] || []), item];
        handleUpdate(fromWinId, sourceItems);
        handleUpdate(targetWinId, targetItems);
        setDraggedNote(null);
    };

    const activeBoard = structure.find(b => b.id === activeBoardId);

    const boardStats = useMemo(() => {
        if (!activeBoard) return { filled: 0, totalWins: 0, totalItems: 0, doneItems: 0 };
        let filled = 0;
        let totalItems = 0;
        let doneItems = 0;
        activeBoard.windows.forEach(w => {
            const list = Array.isArray(data[w.id]) ? data[w.id] : [];
            if (list.length > 0) filled++;
            totalItems += list.length;
            doneItems += list.filter(i => i.done).length;
        });
        return { filled, totalWins: activeBoard.windows.length, totalItems, doneItems };
    }, [activeBoard, data]);

    if (loading) {
        return <div className="h-full flex items-center justify-center text-zinc-500 font-mono text-xs uppercase tracking-widest">Chargement de la stratégie...</div>;
    }

    return (
        <div className="flex flex-col h-full bg-zinc-50 dark:bg-[#09090b] overflow-hidden relative">
            {/* BARRE SUPÉRIEURE */}
            <div className="px-5 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none relative">
                    {structure.map(board => (
                        <div key={board.id} className="flex items-center group">
                            {isEditingBoard === board.id ? (
                                <div className="flex items-center gap-1 bg-zinc-100 dark:bg-[#141416] rounded-lg p-1 border border-zinc-200 dark:border-zinc-800">
                                    <input
                                        autoFocus
                                        type="text"
                                        className="bg-white dark:bg-[#09090b] text-xs font-medium px-2 py-1 rounded outline-none border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white"
                                        value={newBoardName}
                                        onChange={e => setNewBoardName(e.target.value)}
                                        onKeyDown={e => e.key === 'Enter' && handleRenameBoard(board.id)}
                                    />
                                    <button onClick={() => handleRenameBoard(board.id)} className="p-1 text-emerald-500 hover:bg-emerald-500/10 rounded"><Check size={13} /></button>
                                    {structure.length > 1 && (
                                        <button onClick={() => handleDeleteBoard(board.id)} className="p-1 text-rose-500 hover:bg-rose-500/10 rounded"><Trash2 size={13} /></button>
                                    )}
                                    <button onClick={() => setIsEditingBoard(null)} className="p-1 text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded"><X size={13} /></button>
                                </div>
                            ) : (
                                <button
                                    onClick={() => setActiveBoardId(board.id)}
                                    onDoubleClick={() => { setNewBoardName(board.title); setIsEditingBoard(board.id); }}
                                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 border ${
                                        activeBoardId === board.id
                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                            : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900'
                                    }`}
                                >
                                    {board.title}
                                    <Settings
                                        size={12}
                                        className="opacity-0 group-hover:opacity-80 transition-opacity"
                                        onClick={(e) => { e.stopPropagation(); setNewBoardName(board.title); setIsEditingBoard(board.id); }}
                                    />
                                </button>
                            )}
                        </div>
                    ))}

                    <button
                        onClick={() => setShowBoardTemplates(v => !v)}
                        className="px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600 flex items-center gap-1 transition-colors"
                        title="Nouveau tableau / Modèle"
                    >
                        <Plus size={14} /> Tableau
                    </button>
                </div>

                <div className="flex items-center gap-3">
                    {activeBoard && (
                        <span className="hidden md:inline-flex items-center gap-2 text-[10px] font-mono text-zinc-500 uppercase tracking-wider">
                            <span>{boardStats.filled}/{boardStats.totalWins} blocs remplis</span>
                            <span>•</span>
                            <span>{boardStats.totalItems} note{boardStats.totalItems > 1 ? 's' : ''}</span>
                            {boardStats.doneItems > 0 && <span>({boardStats.doneItems} validée{boardStats.doneItems > 1 ? 's' : ''})</span>}
                        </span>
                    )}

                    <div className="relative">
                        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            placeholder="Filtrer les notes..."
                            className="w-36 focus:w-48 transition-all pl-8 pr-2.5 py-1.5 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                        />
                    </div>

                    {saveState !== 'idle' && (
                        <span className={`text-[10px] font-mono uppercase tracking-wider ${saveState === 'error' ? 'text-rose-500' : saveState === 'saving' ? 'text-zinc-400' : 'text-emerald-500'}`}>
                            {saveState === 'saving' ? 'Sync...' : saveState === 'error' ? 'Erreur' : 'Synchro OK'}
                        </span>
                    )}
                </div>
            </div>

            {/* SÉLECTEUR DE MODÈLES DE TABLEAU */}
            {showBoardTemplates && (
                <div className="px-5 py-2.5 bg-zinc-100/80 dark:bg-[#0d0d0f] border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center gap-2 shrink-0">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 flex items-center gap-1 mr-1">
                        <LayoutList size={12} /> Modèle :
                    </span>
                    {getBoardTemplates().map(tpl => (
                        <button
                            key={tpl.id}
                            onClick={() => handleAddBoard(tpl)}
                            className="px-3 py-1 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors"
                        >
                            + {tpl.label}
                        </button>
                    ))}
                    <button onClick={() => setShowBoardTemplates(false)} className="ml-auto p-1 text-zinc-400 hover:text-zinc-600"><X size={14} /></button>
                </div>
            )}

            {/* GRILLE DE FENÊTRES */}
            <div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
                {activeBoard ? (
                    <div className="grid grid-cols-1 md:grid-cols-10 gap-4 auto-rows-[360px]">
                        {activeBoard.windows.map(win => {
                            const Icon = AVAILABLE_ICONS[win.icon] || LEGACY_ICON_ALIASES[win.icon] || Box;
                            const style = COLOR_STYLES[win.color] || COLOR_STYLES.blue;
                            const allItems = Array.isArray(data[win.id]) ? data[win.id] : [];
                            const q = searchQuery.trim().toLowerCase();
                            const visibleItems = q
                                ? allItems.filter(i => (i.text || '').toLowerCase().includes(q))
                                : allItems;
                            const isDragTarget = dragOverWinId === win.id;

                            return (
                                <div
                                    key={win.id}
                                    onDragOver={(e) => { e.preventDefault(); if (dragOverWinId !== win.id) setDragOverWinId(win.id); }}
                                    onDragLeave={() => { if (dragOverWinId === win.id) setDragOverWinId(null); }}
                                    onDrop={(e) => handleDropOnWindow(e, win.id)}
                                    className={`${win.col || 'md:col-span-5'} bg-white dark:bg-[#111113] p-3.5 rounded-2xl border flex flex-col h-full overflow-hidden relative group transition-colors ${isDragTarget ? 'border-zinc-900 dark:border-white ring-1 ring-zinc-900/20 dark:ring-white/20' : 'border-zinc-200 dark:border-zinc-800'}`}
                                >
                                    <div className="flex items-center justify-between gap-2 mb-2.5 shrink-0">
                                        <h3 className="font-bold text-zinc-800 dark:text-zinc-200 flex items-center gap-2 text-xs uppercase tracking-wider truncate">
                                            <Icon size={14} className={style.icon} />
                                            <span className="truncate">{win.label}</span>
                                            <span className="text-[10px] font-mono text-zinc-400">({allItems.length})</span>
                                        </h3>
                                        <button
                                            onClick={() => {
                                                setWindowForm({ label: win.label, icon: win.icon, color: win.color, col: win.col || 'md:col-span-5' });
                                                setIsEditingWindow(win.id);
                                            }}
                                            className="opacity-60 sm:opacity-0 group-hover:opacity-100 p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded transition-all shrink-0"
                                            title="Configurer ce bloc"
                                        >
                                            <Settings size={13} />
                                        </button>
                                    </div>

                                    <div className="flex-1 overflow-y-auto min-h-0 pr-1 custom-scrollbar space-y-2">
                                        {visibleItems.map(item => (
                                            <PostIt
                                                key={item.id}
                                                winId={win.id}
                                                item={item}
                                                color={win.color}
                                                onDragStart={handlePostItDragStart}
                                                update={(id, f, v) =>
                                                    handleUpdate(win.id, allItems.map(x => (x.id === id ? { ...x, [f]: v } : x)))
                                                }
                                                toggleDone={(id) =>
                                                    handleUpdate(win.id, allItems.map(x => (x.id === id ? { ...x, done: !x.done } : x)))
                                                }
                                                remove={(id) =>
                                                    handleUpdate(win.id, allItems.filter(x => x.id !== id))
                                                }
                                            />
                                        ))}
                                        {visibleItems.length === 0 && (
                                            <div className="h-full min-h-[120px] flex items-center justify-center text-[10px] font-mono uppercase text-zinc-400 border border-dashed border-zinc-200 dark:border-zinc-800/80 rounded-xl">
                                                {q ? 'Aucun résultat' : 'Glissez ou ajoutez une note'}
                                            </div>
                                        )}
                                    </div>

                                    <button
                                        onClick={() => handleUpdate(win.id, [...allItems, { id: Date.now(), text: '', done: false }])}
                                        className="mt-2.5 w-full py-2 text-xs font-semibold text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-zinc-900 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 shrink-0 transition-colors"
                                    >
                                        <Plus size={12} className="inline mr-1" /> Ajouter
                                    </button>
                                </div>
                            );
                        })}

                        <div
                            onClick={() => {
                                setWindowForm({ label: 'Nouveau Bloc', icon: 'Box', color: 'blue', col: 'md:col-span-5' });
                                setIsEditingWindow('new');
                            }}
                            className="md:col-span-2 border-2 border-dashed border-zinc-300 dark:border-zinc-800 hover:border-zinc-500 dark:hover:border-zinc-600 rounded-2xl flex items-center justify-center cursor-pointer text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100/50 dark:hover:bg-zinc-900/30 transition-all min-h-[180px]"
                        >
                            <div className="flex flex-col items-center gap-1.5">
                                <Plus size={22} />
                                <span className="text-xs font-mono font-bold uppercase tracking-wider">Nouveau Bloc</span>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="h-full flex items-center justify-center text-zinc-400">Aucun tableau sélectionné</div>
                )}
            </div>

            {/* MODAL EDIT WINDOW */}
            {isEditingWindow && (
                <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => setIsEditingWindow(null)}>
                    <div className="bg-white dark:bg-[#111113] rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 p-6 w-full max-w-md" onClick={e => e.stopPropagation()}>
                        <h2 className="text-lg font-bold text-zinc-900 dark:text-white mb-5">
                            {isEditingWindow === 'new' ? 'Nouveau Bloc' : 'Configurer le Bloc'}
                        </h2>

                        <div className="space-y-4 mb-6">
                            <div>
                                <label className="block text-[11px] font-mono uppercase tracking-wider text-zinc-500 mb-1.5">Nom du bloc</label>
                                <input
                                    type="text"
                                    value={windowForm.label}
                                    onChange={e => setWindowForm(prev => ({ ...prev, label: e.target.value }))}
                                    className="w-full bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-sm text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                                />
                            </div>

                            <div>
                                <label className="block text-[11px] font-mono uppercase tracking-wider text-zinc-500 mb-1.5">Largeur (Grille / 10)</label>
                                <select
                                    value={windowForm.col}
                                    onChange={e => setWindowForm(prev => ({ ...prev, col: e.target.value }))}
                                    className="w-full bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-sm text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                                >
                                    <option value="md:col-span-2">20% (Très petit)</option>
                                    <option value="md:col-span-3">30% (Petit)</option>
                                    <option value="md:col-span-4">40%</option>
                                    <option value="md:col-span-5">50% (Moitié)</option>
                                    <option value="md:col-span-6">60%</option>
                                    <option value="md:col-span-7">70%</option>
                                    <option value="md:col-span-8">80% (Grand)</option>
                                    <option value="md:col-span-10">100% (Pleine largeur)</option>
                                </select>
                            </div>

                            <div>
                                <label className="block text-[11px] font-mono uppercase tracking-wider text-zinc-500 mb-1.5">Couleur</label>
                                <div className="flex gap-2">
                                    {['blue', 'red', 'green', 'yellow', 'purple', 'indigo', 'zinc'].map(c => (
                                        <button
                                            key={c}
                                            type="button"
                                            onClick={() => setWindowForm(prev => ({ ...prev, color: c }))}
                                            className={`w-7 h-7 rounded-full ${COLOR_STYLES[c].dot} border-2 ${windowForm.color === c ? 'border-zinc-900 dark:border-white scale-110' : 'border-transparent opacity-60 hover:opacity-100'} transition-all`}
                                        />
                                    ))}
                                </div>
                            </div>

                            <div>
                                <label className="block text-[11px] font-mono uppercase tracking-wider text-zinc-500 mb-2">Icône</label>
                                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto custom-scrollbar p-1">
                                    {Object.keys(AVAILABLE_ICONS).map(iconName => {
                                        const Icon = AVAILABLE_ICONS[iconName];
                                        return (
                                            <button
                                                key={iconName}
                                                type="button"
                                                onClick={() => setWindowForm(prev => ({ ...prev, icon: iconName }))}
                                                className={`p-2 rounded-lg border transition-colors ${windowForm.icon === iconName ? 'bg-zinc-900 dark:bg-white border-zinc-900 dark:border-white text-white dark:text-[#09090b]' : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900'}`}
                                            >
                                                <Icon size={16} />
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        <div className="flex justify-between items-center pt-4 border-t border-zinc-200 dark:border-zinc-800">
                            {isEditingWindow !== 'new' ? (
                                <button onClick={() => handleDeleteWindow(isEditingWindow)} className="px-3.5 py-2 text-xs text-rose-500 hover:bg-rose-500/10 font-bold rounded-xl transition-colors">
                                    Supprimer
                                </button>
                            ) : <div />}
                            <div className="flex gap-2">
                                <button onClick={() => setIsEditingWindow(null)} className="px-4 py-2 text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-xl font-bold transition-colors">
                                    Annuler
                                </button>
                                <button onClick={handleSaveWindow} className="px-4 py-2 text-xs bg-zinc-900 dark:bg-white hover:opacity-90 text-white dark:text-[#09090b] rounded-xl font-bold transition-colors">
                                    Sauvegarder
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
