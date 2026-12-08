import { useState, useEffect, useRef, useMemo } from 'react';
import { supabase } from '../supabaseClient';
import {
    Trophy, Plus, Trash2, Settings, Eye, EyeOff, X,
    Edit2, Check, Radar, Table as TableIcon
} from 'lucide-react';

const COLOR_HEX = {
    blue: '#3b82f6',
    red: '#ef4444',
    green: '#10b981',
    orange: '#f97316',
    purple: '#8b5cf6',
    pink: '#ec4899',
    cyan: '#06b6d4',
    yellow: '#eab308',
};

const DEFAULT_SCORES = { Prix: 3, Qualité: 3, Innovation: 3, Service: 3, Design: 3 };

export default function WorkspaceCompetitors({ venture }) {
    const [competitors, setCompetitors] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saveState, setSaveState] = useState('idle');
    const [viewMode, setViewMode] = useState('radar'); // 'radar' | 'matrix'
    const [hoveredId, setHoveredId] = useState(null);
    const [showConfig, setShowConfig] = useState(false);
    const [newCriterion, setNewCriterion] = useState('');
    const [renamingKey, setRenamingKey] = useState(null);
    const [renamingVal, setRenamingVal] = useState('');

    const saveTimeoutRef = useRef({});
    const dirtyCompRef = useRef(new Map()); // id -> patch object
    const channelRef = useRef(null);

    const flushPending = async () => {
        Object.keys(saveTimeoutRef.current).forEach(k => {
            clearTimeout(saveTimeoutRef.current[k]);
            delete saveTimeoutRef.current[k];
        });
        const entries = [...dirtyCompRef.current.entries()];
        dirtyCompRef.current.clear();
        for (const [id, patch] of entries) {
            const { error } = await supabase.from('venture_competitors').update(patch).eq('id', id);
            if (error) console.error('Erreur sauvegarde concurrent:', error);
        }
    };

    useEffect(() => {
        if (!venture?.id) return;
        const currentVentureId = venture.id;
        let isMounted = true;
        setLoading(true);
        setSaveState('idle');

        const load = async () => {
            const { data, error } = await supabase
                .from('venture_competitors')
                .select('*')
                .eq('venture_id', currentVentureId)
                .order('is_primary', { ascending: false });

            if (!isMounted) return;
            if (error) console.error('Erreur chargement venture_competitors:', error);

            if (data && data.length > 0) {
                setCompetitors(data);
            } else if (!error) {
                const me = { venture_id: currentVentureId, name: 'Mon Projet', is_primary: true, color: 'blue', is_visible: true, scores: { ...DEFAULT_SCORES } };
                const comp = { venture_id: currentVentureId, name: 'Concurrent A', is_primary: false, color: 'red', is_visible: true, scores: { ...DEFAULT_SCORES } };
                const { data: created } = await supabase.from('venture_competitors').insert([me, comp]).select();
                if (isMounted && created) setCompetitors(created);
            } else {
                setSaveState('error');
            }
            setLoading(false);
        };
        load();

        const channel = supabase
            .channel(`venture_competitors_${currentVentureId}`, { config: { broadcast: { self: false } } })
            .on('broadcast', { event: 'update' }, ({ payload }) => {
                if (payload?.competitors) setCompetitors(payload.competitors);
            })
            .subscribe();

        channelRef.current = channel;
        return () => {
            isMounted = false;
            flushPending();
            supabase.removeChannel(channel);
        };
    }, [venture?.id]);

    const handleUpdate = (id, field, value) => {
        const newComps = competitors.map(c => (c.id === id ? { ...c, [field]: value } : c));
        setCompetitors(newComps);
        setSaveState('saving');
        const prevPatch = dirtyCompRef.current.get(id) || {};
        dirtyCompRef.current.set(id, { ...prevPatch, [field]: value });

        channelRef.current?.send({ type: 'broadcast', event: 'update', payload: { competitors: newComps } });

        if (saveTimeoutRef.current[id]) clearTimeout(saveTimeoutRef.current[id]);
        saveTimeoutRef.current[id] = setTimeout(async () => {
            delete saveTimeoutRef.current[id];
            const patch = dirtyCompRef.current.get(id);
            dirtyCompRef.current.delete(id);
            if (!patch) return;
            const { error } = await supabase.from('venture_competitors').update(patch).eq('id', id);
            if (error) {
                console.error('Erreur sauvegarde concurrent:', error);
                setSaveState('error');
            } else {
                setSaveState('saved');
            }
        }, 700);
    };

    const toggleVisibility = (id) => {
        const comp = competitors.find(c => c.id === id);
        if (comp) handleUpdate(id, 'is_visible', !comp.is_visible);
    };

    const handleScore = (id, criterion, val) => {
        const comp = competitors.find(c => c.id === id);
        if (!comp) return;
        const newScores = { ...(comp.scores || {}), [criterion]: parseInt(val, 10) };
        handleUpdate(id, 'scores', newScores);
    };

    const criteria = useMemo(() => {
        const keys = new Set();
        competitors.forEach(c => {
            Object.keys(c.scores || {}).forEach(k => keys.add(k));
        });
        return keys.size > 0 ? [...keys] : Object.keys(DEFAULT_SCORES);
    }, [competitors]);

    const addCompetitor = async () => {
        const colorKeys = Object.keys(COLOR_HEX).filter(k => k !== 'blue');
        const nextColor = colorKeys[Math.max(0, competitors.length - 1) % colorKeys.length];
        const baseScores = {};
        criteria.forEach(k => { baseScores[k] = 3; });

        const { data, error } = await supabase
            .from('venture_competitors')
            .insert([{
                venture_id: venture.id,
                name: `Concurrent ${competitors.length}`,
                is_primary: false,
                color: nextColor,
                is_visible: true,
                scores: baseScores,
            }])
            .select();

        if (error) {
            alert(`Erreur : ${error.message}`);
            return;
        }
        if (data && data.length > 0) {
            const newComps = [...competitors, data[0]];
            setCompetitors(newComps);
            channelRef.current?.send({ type: 'broadcast', event: 'update', payload: { competitors: newComps } });
        }
    };

    const deleteCompetitor = async (id) => {
        if (!window.confirm('Supprimer ce concurrent ?')) return;
        const { error } = await supabase.from('venture_competitors').delete().eq('id', id);
        if (error) {
            alert(`Erreur suppression : ${error.message}`);
            return;
        }
        const newComps = competitors.filter(c => c.id !== id);
        setCompetitors(newComps);
        channelRef.current?.send({ type: 'broadcast', event: 'update', payload: { competitors: newComps } });
    };

    const updateAllScores = async (updatedCompetitors) => {
        setCompetitors(updatedCompetitors);
        setSaveState('saving');
        channelRef.current?.send({ type: 'broadcast', event: 'update', payload: { competitors: updatedCompetitors } });
        await Promise.all(
            updatedCompetitors.map(comp =>
                supabase.from('venture_competitors').update({ scores: comp.scores }).eq('id', comp.id)
            )
        );
        setSaveState('saved');
    };

    const addCriterion = async () => {
        if (!newCriterion.trim()) return;
        const key = newCriterion.trim();
        if (criteria.includes(key)) return alert('Ce critère existe déjà.');
        const updated = competitors.map(c => ({ ...c, scores: { ...(c.scores || {}), [key]: 3 } }));
        await updateAllScores(updated);
        setNewCriterion('');
    };

    const removeCriterion = async (key) => {
        if (criteria.length <= 3) return alert('Conservez au moins 3 critères pour tracer le radar.');
        if (!window.confirm(`Supprimer le critère "${key}" pour tous ?`)) return;
        const updated = competitors.map(c => {
            const s = { ...(c.scores || {}) };
            delete s[key];
            return { ...c, scores: s };
        });
        await updateAllScores(updated);
    };

    const saveCriterionRename = async (oldKey) => {
        const cleanNew = renamingVal.trim();
        setRenamingKey(null);
        if (!cleanNew || cleanNew === oldKey) return;
        const updated = competitors.map(c => {
            const s = { ...(c.scores || {}) };
            s[cleanNew] = s[oldKey] ?? 3;
            delete s[oldKey];
            return { ...c, scores: s };
        });
        await updateAllScores(updated);
    };

    const getAvgScore = (comp) => {
        if (!criteria.length) return 0;
        const total = criteria.reduce((acc, k) => acc + Number(comp.scores?.[k] || 0), 0);
        return total / criteria.length;
    };

    const rankedCompetitors = useMemo(() => {
        const calcAvg = (comp) => {
            if (!criteria.length) return 0;
            const total = criteria.reduce((acc, k) => acc + Number(comp.scores?.[k] || 0), 0);
            return total / criteria.length;
        };
        return [...competitors]
            .map(c => ({ ...c, avg: calcAvg(c) }))
            .sort((a, b) => b.avg - a.avg);
    }, [competitors, criteria]);

    const radius = 125;
    const center = 150;
    const angleSlice = (Math.PI * 2) / (criteria.length || 1);

    const getCoords = (val, i) => {
        const angle = i * angleSlice - Math.PI / 2;
        return {
            x: center + Math.cos(angle) * radius * (val / 5),
            y: center + Math.sin(angle) * radius * (val / 5),
        };
    };

    if (loading) {
        return <div className="h-full flex items-center justify-center text-zinc-500 font-mono text-xs uppercase tracking-widest">Chargement de l&apos;analyse...</div>;
    }

    return (
        <div className="h-full flex flex-col bg-zinc-50 dark:bg-[#09090b] overflow-hidden relative">
            {/* MODAL CRITÈRES (sans window.prompt) */}
            {showConfig && (
                <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => setShowConfig(false)}>
                    <div className="bg-white dark:bg-[#111113] p-6 rounded-2xl w-full max-w-sm shadow-2xl border border-zinc-200 dark:border-zinc-800" onClick={e => e.stopPropagation()}>
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="font-bold text-zinc-900 dark:text-white text-base">Critères du Radar</h3>
                            <button onClick={() => setShowConfig(false)} className="text-zinc-400 hover:text-zinc-600"><X size={18} /></button>
                        </div>
                        <div className="flex gap-2 mb-4">
                            <input
                                type="text"
                                value={newCriterion}
                                onChange={e => setNewCriterion(e.target.value)}
                                onKeyDown={e => e.key === 'Enter' && addCriterion()}
                                placeholder="Nouveau critère (ex: SEO, Rapidité)..."
                                className="flex-1 p-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl outline-none text-xs text-zinc-900 dark:text-white"
                            />
                            <button onClick={addCriterion} className="p-2 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-xl"><Plus size={16} /></button>
                        </div>
                        <div className="space-y-1.5 max-h-64 overflow-y-auto custom-scrollbar">
                            {criteria.map(c => (
                                <div key={c} className="flex justify-between items-center p-2.5 bg-zinc-50 dark:bg-[#09090b] rounded-xl border border-zinc-200 dark:border-zinc-800 gap-2">
                                    {renamingKey === c ? (
                                        <div className="flex items-center gap-1 flex-1">
                                            <input
                                                autoFocus
                                                type="text"
                                                value={renamingVal}
                                                onChange={e => setRenamingVal(e.target.value)}
                                                onKeyDown={e => {
                                                    if (e.key === 'Enter') saveCriterionRename(c);
                                                    if (e.key === 'Escape') setRenamingKey(null);
                                                }}
                                                className="flex-1 bg-white dark:bg-[#111113] border border-zinc-300 dark:border-zinc-700 rounded px-2 py-0.5 text-xs outline-none text-zinc-900 dark:text-white"
                                            />
                                            <button onClick={() => saveCriterionRename(c)} className="text-emerald-500 p-1"><Check size={13} /></button>
                                        </div>
                                    ) : (
                                        <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 truncate flex-1">{c}</span>
                                    )}
                                    <div className="flex items-center gap-1 shrink-0">
                                        <button onClick={() => { setRenamingKey(c); setRenamingVal(c); }} className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white p-1" title="Renommer"><Edit2 size={12} /></button>
                                        <button onClick={() => removeCriterion(c)} className="text-zinc-400 hover:text-rose-500 p-1" title="Supprimer"><Trash2 size={12} /></button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* HEADER */}
            <div className="px-6 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#111113] shrink-0">
                <div className="flex items-center gap-4">
                    <h3 className="font-bold text-sm text-zinc-900 dark:text-white flex items-center gap-2">
                        <Trophy size={16} /> Positionnement Concurrence
                    </h3>
                    <div className="flex bg-zinc-100 dark:bg-[#09090b] p-0.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono font-bold">
                        <button
                            onClick={() => setViewMode('radar')}
                            className={`px-2.5 py-1 rounded-md flex items-center gap-1.5 transition-all ${viewMode === 'radar' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                        >
                            <Radar size={13} /> Radar & Fiches
                        </button>
                        <button
                            onClick={() => setViewMode('matrix')}
                            className={`px-2.5 py-1 rounded-md flex items-center gap-1.5 transition-all ${viewMode === 'matrix' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                        >
                            <TableIcon size={13} /> Matrice
                        </button>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    {saveState !== 'idle' && (
                        <span className={`text-[10px] font-mono uppercase ${saveState === 'error' ? 'text-rose-500' : saveState === 'saving' ? 'text-zinc-400' : 'text-emerald-500'}`}>
                            {saveState === 'saving' ? 'Sync...' : saveState === 'error' ? 'Erreur' : 'Synchro OK'}
                        </span>
                    )}
                    <button onClick={() => setShowConfig(true)} className="px-3 py-1.5 bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 flex items-center gap-1.5">
                        <Settings size={13} /> Critères
                    </button>
                    <button onClick={addCompetitor} className="px-3.5 py-1.5 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-bold rounded-xl flex items-center gap-1.5 hover:opacity-90">
                        <Plus size={14} /> Concurrent
                    </button>
                </div>
            </div>

            {/* VUE RADAR & FICHES */}
            {viewMode === 'radar' && (
                <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 custom-scrollbar">
                    {/* Colonne Radar + Classement */}
                    <div className="lg:col-span-5 flex flex-col gap-5">
                        <div className="bg-white dark:bg-[#111113] p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col items-center">
                            <svg viewBox="-55 -25 410 350" className="w-full max-h-[380px] overflow-visible" preserveAspectRatio="xMidYMid meet">
                                {[1, 2, 3, 4, 5].map(level => (
                                    <polygon
                                        key={level}
                                        points={criteria.map((_, i) => `${getCoords(level, i).x},${getCoords(level, i).y}`).join(' ')}
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="1"
                                        className="text-zinc-200 dark:text-zinc-800"
                                    />
                                ))}
                                {criteria.map((c, i) => {
                                    const p = getCoords(5, i);
                                    return (
                                        <g key={c}>
                                            <line x1={center} y1={center} x2={p.x} y2={p.y} stroke="currentColor" strokeWidth="1" className="text-zinc-200 dark:text-zinc-800" />
                                            <text
                                                x={p.x}
                                                y={p.y}
                                                dx={Math.abs(p.x - center) < 10 ? 0 : p.x > center ? 10 : -10}
                                                dy={Math.abs(p.y - center) < 10 ? 4 : p.y > center ? 14 : -8}
                                                textAnchor={Math.abs(p.x - center) < 10 ? 'middle' : p.x > center ? 'start' : 'end'}
                                                className="text-[10px] font-mono font-bold fill-zinc-500 uppercase"
                                            >
                                                {c}
                                            </text>
                                        </g>
                                    );
                                })}
                                {competitors.map(c => {
                                    if (!c.is_visible) return null;
                                    const points = criteria.map((k, i) => {
                                        const p = getCoords(c.scores?.[k] || 0, i);
                                        return `${p.x},${p.y}`;
                                    }).join(' ');
                                    const hex = COLOR_HEX[c.color] || '#64748b';
                                    const isEmphasized = hoveredId === c.id || (hoveredId === null && c.is_primary);
                                    return (
                                        <polygon
                                            key={c.id}
                                            points={points}
                                            fill={hex}
                                            fillOpacity={hoveredId === c.id ? 0.25 : 0.1}
                                            stroke={hex}
                                            strokeOpacity={hoveredId && hoveredId !== c.id ? 0.35 : 1}
                                            strokeWidth={isEmphasized ? 3 : 1.75}
                                        />
                                    );
                                })}
                            </svg>

                            {/* Légende interactive */}
                            <div className="flex flex-wrap justify-center gap-1.5 mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800 w-full">
                                {competitors.map(c => (
                                    <button
                                        key={c.id}
                                        onClick={() => toggleVisibility(c.id)}
                                        onMouseEnter={() => setHoveredId(c.id)}
                                        onMouseLeave={() => setHoveredId(null)}
                                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 transition-all ${c.is_visible ? 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200' : 'opacity-45 border-transparent text-zinc-400 line-through'}`}
                                    >
                                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: COLOR_HEX[c.color] || '#64748b' }} />
                                        <span>{c.name}</span>
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Classement */}
                        <div className="bg-white dark:bg-[#111113] p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                            <h4 className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-500">Classement Benchmark</h4>
                            {rankedCompetitors.map((c, idx) => (
                                <div key={c.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <span className="text-[10px] font-mono font-bold text-zinc-400">#{idx + 1}</span>
                                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: COLOR_HEX[c.color] || '#64748b' }} />
                                        <span className="text-xs font-bold text-zinc-900 dark:text-white truncate">
                                            {c.name} {c.is_primary && <span className="text-[10px] font-mono text-blue-500">(Vous)</span>}
                                        </span>
                                    </div>
                                    <span className="text-xs font-mono font-bold text-zinc-700 dark:text-zinc-300 shrink-0">
                                        {c.avg.toFixed(1)} / 5
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Colonne Fiches Concurrents */}
                    <div className="lg:col-span-7 space-y-4">
                        {competitors.map(c => {
                            const avg = getAvgScore(c);
                            const hex = COLOR_HEX[c.color] || '#64748b';
                            return (
                                <div
                                    key={c.id}
                                    onMouseEnter={() => setHoveredId(c.id)}
                                    onMouseLeave={() => setHoveredId(null)}
                                    className={`p-5 rounded-2xl border transition-opacity ${c.is_primary ? 'bg-blue-50/50 border-blue-200 dark:bg-blue-950/15 dark:border-blue-900/60' : 'bg-white border-zinc-200 dark:bg-[#111113] dark:border-zinc-800'} ${!c.is_visible ? 'opacity-60' : ''}`}
                                >
                                    <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
                                        <div className="flex items-center gap-2.5 flex-1 min-w-[180px]">
                                            <button onClick={() => toggleVisibility(c.id)} className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white" title="Afficher/Masquer sur le radar">
                                                {c.is_visible ? <Eye size={16} /> : <EyeOff size={16} />}
                                            </button>
                                            <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: hex }} />
                                            <input
                                                type="text"
                                                value={c.name}
                                                onChange={e => handleUpdate(c.id, 'name', e.target.value)}
                                                className="font-bold bg-transparent outline-none text-zinc-900 dark:text-white text-sm flex-1 min-w-0"
                                            />
                                        </div>

                                        <div className="flex items-center gap-2">
                                            {/* Couleur */}
                                            <div className="flex gap-1">
                                                {Object.entries(COLOR_HEX).map(([colorKey, colorVal]) => (
                                                    <button
                                                        key={colorKey}
                                                        onClick={() => handleUpdate(c.id, 'color', colorKey)}
                                                        className={`w-3.5 h-3.5 rounded-full transition-transform ${c.color === colorKey ? 'scale-125 ring-2 ring-zinc-900 dark:ring-white' : 'opacity-40 hover:opacity-100'}`}
                                                        style={{ backgroundColor: colorVal }}
                                                        title={colorKey}
                                                    />
                                                ))}
                                            </div>
                                            <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300">
                                                {avg.toFixed(1)}/5
                                            </span>
                                            {!c.is_primary && (
                                                <button onClick={() => deleteCompetitor(c.id)} className="text-zinc-400 hover:text-rose-500 p-1">
                                                    <Trash2 size={14} />
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {c.is_visible && (
                                        <div className="space-y-4">
                                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                                {criteria.map(k => (
                                                    <div key={k}>
                                                        <div className="flex justify-between text-[10px] font-mono uppercase font-bold text-zinc-500 mb-1">
                                                            <span className="truncate">{k}</span>
                                                            <span className="text-zinc-800 dark:text-zinc-200">{c.scores?.[k] || 0}/5</span>
                                                        </div>
                                                        <input
                                                            type="range"
                                                            min="0"
                                                            max="5"
                                                            step="1"
                                                            value={c.scores?.[k] || 0}
                                                            onChange={e => handleScore(c.id, k, e.target.value)}
                                                            className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-zinc-900 dark:accent-white"
                                                        />
                                                    </div>
                                                ))}
                                            </div>
                                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                                <textarea value={c.strengths || ''} onChange={e => handleUpdate(c.id, 'strengths', e.target.value)} placeholder="Forces..." className="w-full bg-zinc-50 dark:bg-[#09090b] p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs resize-none h-20 outline-none focus:border-zinc-500 text-zinc-900 dark:text-zinc-100" />
                                                <textarea value={c.weaknesses || ''} onChange={e => handleUpdate(c.id, 'weaknesses', e.target.value)} placeholder="Faiblesses..." className="w-full bg-zinc-50 dark:bg-[#09090b] p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs resize-none h-20 outline-none focus:border-zinc-500 text-zinc-900 dark:text-zinc-100" />
                                                <textarea value={c.notes || ''} onChange={e => handleUpdate(c.id, 'notes', e.target.value)} placeholder="Différenciation / Stratégie..." className="w-full bg-amber-50/70 dark:bg-amber-950/20 p-2.5 rounded-xl border border-amber-200/70 dark:border-amber-900/30 text-xs resize-none h-20 outline-none focus:border-amber-500 text-zinc-800 dark:text-zinc-200" />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* VUE MATRICE COMPARATIVE */}
            {viewMode === 'matrix' && (
                <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
                    <div className="bg-white dark:bg-[#111113] rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs">
                                <thead>
                                    <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] font-mono uppercase text-[10px] text-zinc-500">
                                        <th className="text-left px-5 py-3">Critère</th>
                                        {competitors.map(c => (
                                            <th key={c.id} className="text-center px-4 py-3">
                                                <span className="inline-flex items-center gap-1.5 text-zinc-900 dark:text-white">
                                                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: COLOR_HEX[c.color] || '#64748b' }} />
                                                    {c.name}
                                                </span>
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                                    {criteria.map(k => {
                                        const bestScore = Math.max(...competitors.map(c => Number(c.scores?.[k] || 0)));
                                        return (
                                            <tr key={k} className="hover:bg-zinc-50 dark:hover:bg-[#141416]">
                                                <td className="px-5 py-3 font-semibold text-zinc-800 dark:text-zinc-200">{k}</td>
                                                {competitors.map(c => {
                                                    const val = Number(c.scores?.[k] || 0);
                                                    const isBest = val === bestScore && bestScore > 0;
                                                    return (
                                                        <td key={c.id} className="px-4 py-3 text-center font-mono">
                                                            <span className={`px-2 py-0.5 rounded font-bold ${isBest ? 'bg-emerald-500/15 text-emerald-500' : 'text-zinc-600 dark:text-zinc-400'}`}>
                                                                {val}/5
                                                            </span>
                                                        </td>
                                                    );
                                                })}
                                            </tr>
                                        );
                                    })}
                                    <tr className="bg-zinc-50 dark:bg-[#09090b] font-mono font-bold">
                                        <td className="px-5 py-3 uppercase text-[10px] text-zinc-500">Moyenne globale</td>
                                        {competitors.map(c => (
                                            <td key={c.id} className="px-4 py-3 text-center text-zinc-900 dark:text-white">
                                                {getAvgScore(c).toFixed(2)} / 5
                                            </td>
                                        ))}
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
