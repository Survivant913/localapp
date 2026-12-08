import { useState, useEffect, useRef, useLayoutEffect, useMemo } from 'react';
import { supabase } from '../supabaseClient';
import {
    Plus, Trash2, GitCommit, GripHorizontal, Minus,
    ZoomIn, ZoomOut, Maximize, LayoutGrid, Search,
    CheckSquare, FileText, X, Check
} from 'lucide-react';

const NODE_COLORS = [
    { id: 'white', bg: 'bg-white dark:bg-[#141416]', border: 'border-zinc-300 dark:border-zinc-700', header: 'bg-zinc-100 dark:bg-zinc-800', stroke: '#71717a' },
    { id: 'blue', bg: 'bg-blue-50 dark:bg-blue-950/35', border: 'border-blue-400 dark:border-blue-700', header: 'bg-blue-100 dark:bg-blue-900/50', stroke: '#3b82f6' },
    { id: 'green', bg: 'bg-emerald-50 dark:bg-emerald-950/35', border: 'border-emerald-400 dark:border-emerald-700', header: 'bg-emerald-100 dark:bg-emerald-900/50', stroke: '#10b981' },
    { id: 'yellow', bg: 'bg-amber-50 dark:bg-amber-950/35', border: 'border-amber-400 dark:border-amber-700', header: 'bg-amber-100 dark:bg-amber-900/50', stroke: '#f59e0b' },
    { id: 'red', bg: 'bg-rose-50 dark:bg-rose-950/35', border: 'border-rose-400 dark:border-rose-700', header: 'bg-rose-100 dark:bg-rose-900/50', stroke: '#f43f5e' },
    { id: 'purple', bg: 'bg-violet-50 dark:bg-violet-950/35', border: 'border-violet-400 dark:border-violet-700', header: 'bg-violet-100 dark:bg-violet-900/50', stroke: '#8b5cf6' },
];

const MindmapNode = ({
    node,
    selectedId,
    isHighlighted,
    setSelectedId,
    updateLabel,
    handleMouseDown,
    toggleCollapse,
    hasChildren,
    isVisible,
}) => {
    const textareaRef = useRef(null);

    const adjustHeight = () => {
        if (textareaRef.current) {
            textareaRef.current.style.height = 'auto';
            textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px';
        }
    };

    useLayoutEffect(() => {
        adjustHeight();
    }, [node.label, isVisible]);

    useEffect(() => {
        if (!textareaRef.current) return;
        const resizeObserver = new ResizeObserver(() => adjustHeight());
        resizeObserver.observe(textareaRef.current);
        return () => resizeObserver.disconnect();
    }, [isVisible]);

    if (!isVisible) return null;

    const style = NODE_COLORS.find(c => c.id === (node.color || 'white')) || NODE_COLORS[0];
    const isSelected = selectedId === node.id;

    return (
        <div
            style={{ transform: `translate(${node.x}px, ${node.y}px)`, width: '192px', height: 'auto' }}
            className={`absolute top-0 left-0 rounded-xl shadow-sm transition-shadow duration-150 flex flex-col z-10 ${style.bg} border-2 ${
                isSelected
                    ? 'border-zinc-900 dark:border-white shadow-xl z-50 ring-2 ring-zinc-900/15 dark:ring-white/20'
                    : isHighlighted
                        ? 'border-amber-500 shadow-lg z-40 ring-2 ring-amber-500/30'
                        : style.border
            }`}
            onClick={(e) => {
                e.stopPropagation();
                setSelectedId(node.id);
            }}
        >
            <div
                className={`h-6 rounded-t-[10px] w-full cursor-grab active:cursor-grabbing flex items-center justify-between px-2 ${style.header}`}
                onMouseDown={(e) => handleMouseDown(e, node.id)}
            >
                <span className="text-[9px] font-mono uppercase tracking-wider text-zinc-500">
                    {!node.parentId ? 'Racine' : 'Branche'}
                </span>
                <GripHorizontal size={13} className="text-zinc-400 opacity-70" />
                {node.note ? <FileText size={10} className="text-zinc-500" title="Contient une note" /> : <span className="w-2.5" />}
            </div>
            <div className="p-2.5 relative">
                <textarea
                    ref={textareaRef}
                    value={node.label}
                    onChange={(e) => updateLabel(node.id, e.target.value)}
                    onMouseDown={(e) => e.stopPropagation()}
                    className="w-full bg-transparent text-center outline-none resize-none overflow-hidden font-semibold text-sm text-zinc-800 dark:text-zinc-100 block"
                    placeholder="Idée..."
                    rows={1}
                />
                {hasChildren && (
                    <button
                        onClick={(e) => toggleCollapse(e, node.id)}
                        className="absolute -right-3 top-1/2 -translate-y-1/2 w-5 h-5 bg-white dark:bg-[#141416] border border-zinc-300 dark:border-zinc-700 rounded-full flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800 shadow-sm z-50"
                        title={node.collapsed ? 'Déplier' : 'Replier'}
                    >
                        {node.collapsed ? <Plus size={10} className="text-zinc-900 dark:text-white" /> : <Minus size={10} className="text-zinc-500" />}
                    </button>
                )}
            </div>
        </div>
    );
};

export default function WorkspaceMindmap({ venture, currentUserEmail }) {
    const [nodes, setNodes] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saveState, setSaveState] = useState('idle');
    const [selectedId, setSelectedId] = useState(null);
    const [pan, setPan] = useState({ x: 0, y: 0 });
    const [scale, setScale] = useState(1);
    const [isPanning, setIsPanning] = useState(false);
    const [draggingNode, setDraggingNode] = useState(null);
    const [lastMousePos, setLastMousePos] = useState({ x: 0, y: 0 });
    const [searchQuery, setSearchQuery] = useState('');
    const [taskNotice, setTaskNotice] = useState('');

    const nodesRef = useRef(nodes);
    nodesRef.current = nodes;

    const hasMovedRef = useRef(false);
    const containerRef = useRef(null);
    const saveTimeoutRef = useRef(null);
    const dirtyVentureIdRef = useRef(null);
    const channelRef = useRef(null);

    const flushSave = async (expectedVentureId = null) => {
        if (saveTimeoutRef.current) {
            clearTimeout(saveTimeoutRef.current);
            saveTimeoutRef.current = null;
        }
        if (!dirtyVentureIdRef.current) return;
        if (expectedVentureId && dirtyVentureIdRef.current !== expectedVentureId) return;
        const targetId = dirtyVentureIdRef.current;
        dirtyVentureIdRef.current = null;

        const { error } = await supabase
            .from('venture_mindmaps')
            .upsert({ venture_id: targetId, content: nodesRef.current, updated_at: new Date().toISOString() }, { onConflict: 'venture_id' });
        if (error) {
            console.error('Erreur sauvegarde mindmap:', error);
            setSaveState('error');
        } else {
            setSaveState('saved');
        }
    };

    const fitView = (nodeList) => {
        const list = (nodeList || nodesRef.current);
        if (!list.length || !containerRef.current) {
            setScale(1);
            setPan({ x: 100, y: 80 });
            return;
        }
        const cw = containerRef.current.clientWidth || 800;
        const ch = containerRef.current.clientHeight || 600;
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        list.forEach(n => {
            minX = Math.min(minX, n.x);
            minY = Math.min(minY, n.y);
            maxX = Math.max(maxX, n.x + 192);
            maxY = Math.max(maxY, n.y + 80);
        });
        const bw = Math.max(200, maxX - minX);
        const bh = Math.max(120, maxY - minY);
        const targetScale = Math.min(1.15, Math.max(0.35, Math.min((cw - 120) / bw, (ch - 120) / bh)));
        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;
        setScale(targetScale);
        setPan({ x: cw / 2 - cx * targetScale, y: ch / 2 - cy * targetScale });
    };

    useEffect(() => {
        if (!venture?.id) return;
        const currentVentureId = venture.id;
        let isMounted = true;
        setLoading(true);
        setSelectedId(null);
        setSaveState('idle');

        const load = async () => {
            const { data, error } = await supabase
                .from('venture_mindmaps')
                .select('content')
                .eq('venture_id', currentVentureId)
                .maybeSingle();

            if (!isMounted) return;
            if (error) console.error('Erreur chargement mindmap:', error);

            if (data?.content && Array.isArray(data.content) && data.content.length > 0) {
                nodesRef.current = data.content;
                setNodes(data.content);
                setTimeout(() => fitView(data.content), 30);
            } else if (!error) {
                const root = [{ id: 'root', x: 300, y: 240, label: venture.title || 'Idée Centrale', type: 'root', color: 'blue', collapsed: false, note: '' }];
                nodesRef.current = root;
                setNodes(root);
                setTimeout(() => fitView(root), 30);
                await supabase
                    .from('venture_mindmaps')
                    .upsert({ venture_id: currentVentureId, content: root, updated_at: new Date().toISOString() }, { onConflict: 'venture_id' });
            } else {
                setSaveState('error');
            }
            setLoading(false);
        };
        load();

        const channel = supabase
            .channel(`venture_mindmaps_${currentVentureId}`, { config: { broadcast: { self: false } } })
            .on('broadcast', { event: 'update' }, ({ payload }) => {
                if (payload?.nodes) {
                    nodesRef.current = payload.nodes;
                    setNodes(payload.nodes);
                }
            })
            .subscribe();

        channelRef.current = channel;
        return () => {
            isMounted = false;
            flushSave(currentVentureId);
            supabase.removeChannel(channel);
        };
    }, [venture?.id]);

    const broadcastAndSave = (newNodes) => {
        nodesRef.current = newNodes;
        setNodes(newNodes);
        dirtyVentureIdRef.current = venture.id;
        setSaveState('saving');

        channelRef.current?.send({ type: 'broadcast', event: 'update', payload: { nodes: newNodes } });

        if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
        const targetId = venture.id;
        saveTimeoutRef.current = setTimeout(() => {
            flushSave(targetId);
        }, 800);
    };

    const getDescendants = (nodeId, allNodes) => {
        let descendants = [];
        allNodes
            .filter(n => n.parentId === nodeId)
            .forEach(child => {
                descendants.push(child.id);
                descendants = [...descendants, ...getDescendants(child.id, allNodes)];
            });
        return descendants;
    };

    const isVisible = (nodeId, allNodes = nodes) => {
        const node = allNodes.find(n => n.id === nodeId);
        if (!node) return false;
        if (!node.parentId) return true;
        const parent = allNodes.find(n => n.id === node.parentId);
        if (!parent || parent.collapsed) return false;
        return isVisible(parent.id, allNodes);
    };

    const addNode = () => {
        const targetId = selectedId || nodesRef.current[0]?.id;
        if (!targetId) return;
        const all = nodesRef.current;
        const parent = all.find(n => n.id === targetId);
        if (!parent) return;

        let currentNodes = [...all];
        if (parent.collapsed) {
            currentNodes = currentNodes.map(n => (n.id === parent.id ? { ...n, collapsed: false } : n));
        }
        const existingChildren = currentNodes.filter(n => n.parentId === targetId);
        const nextY = existingChildren.length > 0
            ? Math.max(...existingChildren.map(c => c.y)) + 88
            : parent.y;

        const newNode = {
            id: Date.now().toString(),
            x: parent.x + 250,
            y: nextY,
            label: 'Nouvelle idée',
            parentId: targetId,
            type: 'child',
            color: parent.color || 'white',
            collapsed: false,
            note: '',
        };
        broadcastAndSave([...currentNodes, newNode]);
        setSelectedId(newNode.id);
    };

    const addRoot = () => {
        const viewportCenterX = (-pan.x + (containerRef.current?.clientWidth || 800) / 2) / (scale || 1);
        const viewportCenterY = (-pan.y + (containerRef.current?.clientHeight || 600) / 2) / (scale || 1);
        const newRoot = {
            id: Date.now().toString(),
            x: viewportCenterX - 96,
            y: viewportCenterY - 40,
            label: 'Nouvelle Source',
            type: 'root',
            color: 'blue',
            collapsed: false,
            note: '',
        };
        broadcastAndSave([...nodesRef.current, newRoot]);
        setSelectedId(newRoot.id);
    };

    const deleteNode = () => {
        if (!selectedId) return;
        const toDelete = new Set([selectedId, ...getDescendants(selectedId, nodesRef.current)]);
        broadcastAndSave(nodesRef.current.filter(n => !toDelete.has(n.id)));
        setSelectedId(null);
    };

    const toggleCollapse = (e, nodeId) => {
        e.stopPropagation();
        broadcastAndSave(nodesRef.current.map(n => (n.id === nodeId ? { ...n, collapsed: !n.collapsed } : n)));
    };

    const updateColor = (colorId) => {
        if (!selectedId) return;
        broadcastAndSave(nodesRef.current.map(n => (n.id === selectedId ? { ...n, color: colorId } : n)));
    };

    const updateLabel = (id, newLabel) => {
        broadcastAndSave(nodesRef.current.map(n => (n.id === id ? { ...n, label: newLabel } : n)));
    };

    const updateNote = (id, note) => {
        broadcastAndSave(nodesRef.current.map(n => (n.id === id ? { ...n, note } : n)));
    };

    // Auto-organisation en arbre propre sans chevauchement
    const autoLayout = () => {
        const all = nodesRef.current;
        if (!all.length) return;
        const nodeIds = new Set(all.map(n => n.id));
        const roots = all.filter(n => !n.parentId || !nodeIds.has(n.parentId));
        const positioned = new Map();
        const X_GAP = 260;
        const Y_GAP = 95;

        const getSubtreeHeight = (id) => {
            const node = all.find(n => n.id === id);
            if (!node || node.collapsed) return Y_GAP;
            const children = all.filter(n => n.parentId === id);
            if (children.length === 0) return Y_GAP;
            return children.reduce((sum, ch) => sum + getSubtreeHeight(ch.id), 0);
        };

        const placeNode = (id, depth, topY) => {
            const h = getSubtreeHeight(id);
            const node = all.find(n => n.id === id);
            positioned.set(id, { x: 100 + depth * X_GAP, y: topY + h / 2 - 40 });
            if (!node || node.collapsed) return;
            const children = all.filter(n => n.parentId === id);
            let curY = topY;
            children.forEach(ch => {
                const chH = getSubtreeHeight(ch.id);
                placeNode(ch.id, depth + 1, curY);
                curY += chH;
            });
        };

        let curRootY = 80;
        roots.forEach(r => {
            const h = getSubtreeHeight(r.id);
            placeNode(r.id, 0, curRootY);
            curRootY += h + 60;
        });

        const nextNodes = all.map(n => {
            const pos = positioned.get(n.id);
            return pos ? { ...n, x: pos.x, y: pos.y } : n;
        });
        broadcastAndSave(nextNodes);
        setTimeout(() => fitView(nextNodes), 20);
    };

    // Envoyer un nœud vers le module Tâches (venture_kanban)
    const sendNodeToTasks = async (node) => {
        if (!node || !venture?.id) return;
        const { data } = await supabase
            .from('venture_kanban')
            .select('content')
            .eq('venture_id', venture.id)
            .maybeSingle();

        const raw = data?.content;
        const newTask = {
            id: `task_${Date.now()}`,
            title: (node.label || 'Idée Mindmap').trim(),
            description: node.note || `Créée depuis la Mindmap`,
            status: 'todo',
            priority: 'medium',
            created_by: (currentUserEmail || '').toLowerCase(),
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        };

        let nextContent;
        if (raw && typeof raw === 'object' && !Array.isArray(raw) && Array.isArray(raw.tasks)) {
            const firstCol = raw.columns?.[0]?.id || 'todo';
            nextContent = { ...raw, tasks: [...raw.tasks, { ...newTask, status: firstCol }] };
        } else {
            const prevTasks = Array.isArray(raw) ? raw : [];
            nextContent = [...prevTasks, newTask];
        }

        const { error } = await supabase
            .from('venture_kanban')
            .upsert({ venture_id: venture.id, content: nextContent, updated_at: new Date().toISOString() }, { onConflict: 'venture_id' });

        if (!error) {
            setTaskNotice(`"${newTask.title}" ajouté aux Tâches`);
            setTimeout(() => setTaskNotice(''), 2500);
        }
    };

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return;
            if (e.key === 'Tab') {
                e.preventDefault();
                addNode();
            } else if (e.key === 'Enter' && selectedId) {
                e.preventDefault();
                const currentNodes = nodesRef.current;
                const selectedNode = currentNodes.find(n => n.id === selectedId);
                if (selectedNode && selectedNode.parentId) {
                    const siblings = currentNodes.filter(n => n.parentId === selectedNode.parentId);
                    const maxY = siblings.reduce((max, n) => Math.max(max, n.y), selectedNode.y);
                    const newNode = {
                        id: Date.now().toString(),
                        x: selectedNode.x,
                        y: maxY + 88,
                        label: 'Nouvelle idée',
                        parentId: selectedNode.parentId,
                        type: 'child',
                        color: selectedNode.color || 'white',
                        collapsed: false,
                        note: '',
                    };
                    broadcastAndSave([...currentNodes, newNode]);
                    setSelectedId(newNode.id);
                } else if (selectedNode && !selectedNode.parentId) {
                    addNode();
                }
            } else if (e.key === 'Delete' || e.key === 'Backspace') {
                deleteNode();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedId]);

    const handleMouseDown = (e, nodeId = null) => {
        if (nodeId) {
            e.stopPropagation();
            setSelectedId(nodeId);
            hasMovedRef.current = false;
            setDraggingNode({ id: nodeId, lastX: e.clientX, lastY: e.clientY });
        } else {
            setIsPanning(true);
            setLastMousePos({ x: e.clientX, y: e.clientY });
            setSelectedId(null);
        }
    };

    useEffect(() => {
        const handleMouseMove = (e) => {
            if (draggingNode) {
                const currentNodes = nodesRef.current;
                const safeScale = scale || 1;
                const deltaX = (e.clientX - draggingNode.lastX) / safeScale;
                const deltaY = (e.clientY - draggingNode.lastY) / safeScale;
                if (Math.abs(deltaX) > 0.5 || Math.abs(deltaY) > 0.5) hasMovedRef.current = true;
                const nodesToMove = new Set([draggingNode.id, ...getDescendants(draggingNode.id, currentNodes)]);
                const newNodes = currentNodes.map(n => (nodesToMove.has(n.id) ? { ...n, x: n.x + deltaX, y: n.y + deltaY } : n));
                nodesRef.current = newNodes;
                setNodes(newNodes);
                setDraggingNode(prev => (prev ? { ...prev, lastX: e.clientX, lastY: e.clientY } : null));
            } else if (isPanning) {
                const dx = e.clientX - lastMousePos.x;
                const dy = e.clientY - lastMousePos.y;
                setPan(prev => ({ x: prev.x + dx, y: prev.y + dy }));
                setLastMousePos({ x: e.clientX, y: e.clientY });
            }
        };
        const handleMouseUp = () => {
            if (draggingNode && hasMovedRef.current) {
                hasMovedRef.current = false;
                broadcastAndSave(nodesRef.current);
            }
            setDraggingNode(null);
            setIsPanning(false);
        };
        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };
    }, [draggingNode, isPanning, lastMousePos, scale]);

    const matchedIds = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return new Set();
        return new Set(
            nodes
                .filter(n => `${n.label || ''} ${n.note || ''}`.toLowerCase().includes(q))
                .map(n => n.id)
        );
    }, [nodes, searchQuery]);

    const focusNode = (node) => {
        if (!node || !containerRef.current) return;
        const cw = containerRef.current.clientWidth || 800;
        const ch = containerRef.current.clientHeight || 600;
        setSelectedId(node.id);
        setPan({ x: cw / 2 - (node.x + 96) * scale, y: ch / 2 - (node.y + 40) * scale });
    };

    const selectedNode = nodes.find(n => n.id === selectedId);

    const renderLines = () =>
        nodes.map(node => {
            if (!isVisible(node.id) || !node.parentId) return null;
            const parent = nodes.find(n => n.id === node.parentId);
            if (!parent) return null;
            const w = 192;
            const startX = parent.x + w;
            const startY = parent.y + 40;
            const endX = node.x;
            const endY = node.y + 40;
            const dist = Math.max(40, Math.abs(endX - startX) / 2);
            const pathData = `M ${startX} ${startY} C ${startX + dist} ${startY}, ${endX - dist} ${endY}, ${endX} ${endY}`;
            const style = NODE_COLORS.find(c => c.id === (node.color || 'white')) || NODE_COLORS[0];
            return <path key={`link-${node.id}`} d={pathData} fill="none" stroke={style.stroke} strokeOpacity={0.55} strokeWidth="2" />;
        });

    if (loading) {
        return <div className="h-full flex items-center justify-center text-zinc-500 font-mono text-xs uppercase tracking-widest">Chargement de la mindmap...</div>;
    }

    return (
        <div
            className="h-full w-full bg-zinc-50 dark:bg-[#09090b] relative overflow-hidden flex flex-col"
            style={{
                backgroundImage: 'radial-gradient(rgba(113, 113, 122, 0.22) 1px, transparent 1px)',
                backgroundSize: '22px 22px',
            }}
        >
            {/* BARRE D'OUTILS HAUT GAUCHE */}
            <div className="absolute top-4 left-4 z-20 flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#111113] rounded-xl shadow-lg border border-zinc-200 dark:border-zinc-800">
                    <button onClick={addNode} className="px-2.5 py-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-800 dark:text-zinc-200 rounded-lg transition-colors flex items-center gap-1.5 text-xs font-semibold" title="Ajouter une branche (Tab)">
                        <GitCommit size={15} className="text-blue-500" /> Branche
                    </button>
                    <button onClick={addRoot} className="px-2.5 py-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-800 dark:text-zinc-200 rounded-lg transition-colors flex items-center gap-1.5 text-xs font-semibold" title="Nouvelle idée racine">
                        <Plus size={15} className="text-emerald-500" /> Racine
                    </button>
                    <button onClick={autoLayout} className="px-2.5 py-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-700 dark:text-zinc-300 rounded-lg transition-colors flex items-center gap-1.5 text-xs font-semibold" title="Réorganiser l'arbre automatiquement">
                        <LayoutGrid size={14} /> Organiser
                    </button>
                    <div className="w-px h-5 bg-zinc-200 dark:bg-zinc-800 mx-0.5" />
                    <button onClick={deleteNode} disabled={!selectedId} className="p-1.5 hover:bg-rose-500/10 text-rose-500 rounded-lg transition-colors disabled:opacity-30" title="Supprimer (Suppr)">
                        <Trash2 size={16} />
                    </button>
                </div>

                {/* Recherche rapide de nœuds */}
                <div className="relative bg-white dark:bg-[#111113] rounded-xl shadow-lg border border-zinc-200 dark:border-zinc-800 flex items-center px-2.5">
                    <Search size={13} className="text-zinc-400 mr-1.5" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        onKeyDown={e => {
                            if (e.key === 'Enter' && matchedIds.size > 0) {
                                const first = nodes.find(n => matchedIds.has(n.id));
                                focusNode(first);
                            }
                        }}
                        placeholder="Chercher un nœud..."
                        className="w-32 py-1.5 bg-transparent text-xs outline-none text-zinc-900 dark:text-white"
                    />
                    {matchedIds.size > 0 && (
                        <span className="text-[10px] font-mono text-amber-500 font-bold ml-1">{matchedIds.size}</span>
                    )}
                </div>

                {saveState !== 'idle' && (
                    <span className={`px-2.5 py-1 rounded-lg bg-white/90 dark:bg-[#111113]/90 border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono uppercase ${saveState === 'error' ? 'text-rose-500' : saveState === 'saving' ? 'text-zinc-400' : 'text-emerald-500'}`}>
                        {saveState === 'saving' ? 'Sync...' : saveState === 'error' ? 'Erreur' : 'Synchro OK'}
                    </span>
                )}
            </div>

            {/* NOTIFICATION TÂCHE CRÉÉE */}
            {taskNotice && (
                <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 px-3.5 py-2 rounded-xl bg-emerald-500 text-black text-xs font-mono font-bold shadow-xl flex items-center gap-1.5">
                    <Check size={14} /> {taskNotice}
                </div>
            )}

            {/* INSPECTEUR NŒUD SÉLECTIONNÉ */}
            {selectedNode && (
                <div
                    className="absolute top-16 left-4 z-20 w-72 bg-white dark:bg-[#111113] rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3"
                    onClick={e => e.stopPropagation()}
                >
                    <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Nœud sélectionné</span>
                        <button onClick={() => setSelectedId(null)} className="text-zinc-400 hover:text-zinc-600"><X size={14} /></button>
                    </div>
                    <div className="flex gap-1.5">
                        {NODE_COLORS.map(c => (
                            <button
                                key={c.id}
                                onClick={() => updateColor(c.id)}
                                className={`w-6 h-6 rounded-full border-2 transition-transform ${selectedNode.color === c.id ? 'scale-110 ring-2 ring-zinc-900 dark:ring-white' : 'opacity-70 hover:opacity-100'} ${c.bg.split(' ')[0]} ${c.border.split(' ')[0]}`}
                            />
                        ))}
                    </div>
                    <div>
                        <label className="text-[10px] font-mono uppercase text-zinc-500 block mb-1">Note détaillée</label>
                        <textarea
                            rows={3}
                            value={selectedNode.note || ''}
                            onChange={e => updateNote(selectedNode.id, e.target.value)}
                            placeholder="Détails sur cette idée..."
                            className="w-full p-2 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-zinc-500 text-zinc-900 dark:text-white resize-none"
                        />
                    </div>
                    <button
                        onClick={() => sendNodeToTasks(selectedNode)}
                        className="w-full py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-bold flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity"
                    >
                        <CheckSquare size={13} /> Envoyer vers Tâches
                    </button>
                </div>
            )}

            {/* LÉGENDE RACCOURCIS */}
            <div className="hidden md:flex absolute bottom-4 left-4 z-20 px-3 py-1.5 rounded-xl bg-white/90 dark:bg-[#111113]/90 border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono text-zinc-500 gap-3">
                <span><strong className="text-zinc-800 dark:text-zinc-300">Tab</strong> Enfant</span>
                <span>•</span>
                <span><strong className="text-zinc-800 dark:text-zinc-300">Entrée</strong> Frère</span>
                <span>•</span>
                <span><strong className="text-zinc-800 dark:text-zinc-300">Suppr</strong> Effacer</span>
                <span>•</span>
                <span>{nodes.length} nœud{nodes.length > 1 ? 's' : ''}</span>
            </div>

            {/* CONTRÔLES ZOOM BAS DROITE */}
            <div className="absolute bottom-4 right-4 z-20 flex items-center gap-1 p-1 bg-white dark:bg-[#111113] rounded-xl shadow-lg border border-zinc-200 dark:border-zinc-800">
                <button onClick={() => setScale(s => Math.max(s - 0.15, 0.25))} className="p-2 hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-600 dark:text-zinc-300 rounded-lg" title="Dézoomer">
                    <ZoomOut size={17} />
                </button>
                <span className="text-[10px] font-mono font-bold text-zinc-500 px-1.5 min-w-[40px] text-center">
                    {Math.round(scale * 100)}%
                </span>
                <button onClick={() => setScale(s => Math.min(s + 0.15, 2.5))} className="p-2 hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-600 dark:text-zinc-300 rounded-lg" title="Zoomer">
                    <ZoomIn size={17} />
                </button>
                <button onClick={() => fitView()} className="p-2 hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-600 dark:text-zinc-300 rounded-lg" title="Recentrer la vue">
                    <Maximize size={17} />
                </button>
            </div>

            {/* CANVAS INTERACTIF */}
            <div
                ref={containerRef}
                className={`w-full h-full cursor-grab ${isPanning || draggingNode ? 'cursor-grabbing select-none' : ''}`}
                onMouseDown={(e) => handleMouseDown(e)}
                onWheel={(e) => {
                    if (!containerRef.current) return;
                    const delta = -e.deltaY * 0.0018;
                    const newScale = Math.min(Math.max(scale + delta, 0.2), 3);
                    const rect = containerRef.current.getBoundingClientRect();
                    const mouseX = e.clientX - rect.left;
                    const mouseY = e.clientY - rect.top;
                    const ratio = newScale / (scale || 1);
                    setScale(newScale);
                    setPan({
                        x: mouseX - (mouseX - pan.x) * ratio,
                        y: mouseY - (mouseY - pan.y) * ratio,
                    });
                }}
            >
                <div style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`, transformOrigin: '0 0', width: '100%', height: '100%', position: 'absolute' }}>
                    <svg className="absolute top-0 left-0 overflow-visible pointer-events-none z-0" width="100%" height="100%">
                        {renderLines()}
                    </svg>
                    {nodes.map(node => (
                        <MindmapNode
                            key={node.id}
                            node={node}
                            selectedId={selectedId}
                            isHighlighted={matchedIds.has(node.id)}
                            setSelectedId={setSelectedId}
                            updateLabel={updateLabel}
                            handleMouseDown={handleMouseDown}
                            toggleCollapse={toggleCollapse}
                            hasChildren={nodes.some(n => n.parentId === node.id)}
                            isVisible={isVisible(node.id)}
                        />
                    ))}
                </div>
            </div>
        </div>
    );
}
