import React, { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { supabase } from './supabaseClient';
import { 
  Plus, FileText, Users, ArrowLeft, Trash2, 
  Activity, Target, DollarSign, BarChart2, Share2, Menu, 
  Sun, Zap, AlertTriangle, Check, X, Box, Move, 
  ZoomIn, ZoomOut, Maximize, Minimize, GitCommit, GripHorizontal, Minus,
  Wallet, Clock, Trophy, Swords, Settings, Eye, EyeOff,
  Printer, Loader2, LogOut, LayoutList, MessageSquare, Send,
  PieChart, TrendingUp, TrendingDown, LayoutDashboard,
  ChevronUp, ChevronDown
} from 'lucide-react';
import WorkspaceEditor from './components/WorkspaceEditor';
import WorkspaceStrategy from './components/WorkspaceStrategy';
import WorkspaceMindmap from './components/WorkspaceMindmap';
import WorkspaceFinance from './components/WorkspaceFinance';
import WorkspaceCompetitors from './components/WorkspaceCompetitors';
import WorkspaceKanban from './components/WorkspaceKanban';

// --- MODULES ---
const MODULES = [
    { id: 'editor', label: 'Carnet', icon: FileText },
    { id: 'business', label: 'Stratégie', icon: Users },
    { id: 'mindmap', label: 'Mindmap', icon: Activity },
    { id: 'finance', label: 'Finance', icon: DollarSign },
    { id: 'competitors', label: 'Concurrence', icon: Swords },
    { id: 'kanban', label: 'Tâches', icon: LayoutList },
    { id: 'analytics', label: 'Analyses', icon: LayoutDashboard },
    { id: 'chat', label: 'Discussion', icon: MessageSquare },
];

// ==========================================
// 6. MODULE ANALYSES
// ==========================================
const AnalyticsModule = ({ venture }) => {
    const [charts, setCharts] = useState([]);
    const [activeChartId, setActiveChartId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saveTimer, setSaveTimer] = useState(null);
    
    // Champs de saisie
    const [newLabel, setNewLabel] = useState('');
    const [newVal, setNewVal] = useState('');

    const channelRef = useRef(null);

    useEffect(() => {
        if (!venture) return;
        const fetchCharts = async () => {
            const { data } = await supabase.from('venture_analytics').select('*').eq('venture_id', venture.id).order('created_at', { ascending: true });
            if (data) {
                setCharts(data);
                if (data.length > 0) setActiveChartId(data[0].id);
            }
            setLoading(false);
        };
        fetchCharts();
        const channel = supabase.channel(`venture_analytics_${venture.id}`, { config: { broadcast: { self: false } } })
            .on('broadcast', { event: 'update' }, ({ payload }) => {
                setCharts(payload.charts);
            })
            .subscribe();
            
        channelRef.current = channel;
        return () => supabase.removeChannel(channel);
    }, [venture]);

    const updateChart = (id, field, value) => {
        const updated = charts.map(c => c.id === id ? { ...c, [field]: value } : c);
        setCharts(updated);
        channelRef.current?.send({ type: 'broadcast', event: 'update', payload: { charts: updated } });
        
        if (saveTimer) clearTimeout(saveTimer);
        setSaveTimer(setTimeout(async () => {
            await supabase.from('venture_analytics').update({ [field]: value, updated_at: new Date().toISOString() }).eq('id', id);
        }, 1000));
    };

    const addChart = async () => {
        const newChart = { venture_id: venture.id, title: 'Nouvelle Analyse', chart_type: 'line', data_points: [], show_trend: true };
        const { data } = await supabase.from('venture_analytics').insert([newChart]).select();
        if (data && data.length > 0) {
            const newCharts = [...charts, data[0]];
            setCharts(newCharts);
            setActiveChartId(data[0].id);
            channelRef.current?.send({ type: 'broadcast', event: 'update', payload: { charts: newCharts } });
        }
    };

    const deleteChart = async (id, e) => {
        e.stopPropagation();
        if (!window.confirm("Supprimer ce graphique et toutes ses données ?")) return;
        await supabase.from('venture_analytics').delete().eq('id', id);
        const remaining = charts.filter(c => c.id !== id);
        setCharts(remaining);
        if (activeChartId === id) setActiveChartId(remaining[0]?.id || null);
        channelRef.current?.send({ type: 'broadcast', event: 'update', payload: { charts: remaining } });
    };

    const moveChart = async (index, direction, e) => {
        e.stopPropagation();
        const newCharts = [...charts];
        let current, swap;
        if (direction === 'up' && index > 0) {
            current = newCharts[index]; swap = newCharts[index - 1];
        } else if (direction === 'down' && index < newCharts.length - 1) {
            current = newCharts[index]; swap = newCharts[index + 1];
        } else return;
        
        const temp = current.created_at;
        current.created_at = swap.created_at;
        swap.created_at = temp;
        
        newCharts.sort((a,b) => new Date(a.created_at) - new Date(b.created_at));
        setCharts(newCharts);
        channelRef.current?.send({ type: 'broadcast', event: 'update', payload: { charts: newCharts } });
        await Promise.all([
            supabase.from('venture_analytics').update({ created_at: current.created_at }).eq('id', current.id),
            supabase.from('venture_analytics').update({ created_at: swap.created_at }).eq('id', swap.id)
        ]);
    };

    const activeChart = charts.find(c => c.id === activeChartId);

    const addDataPoint = () => {
        if (!newLabel.trim() || !newVal) return;
        const v = parseFloat(newVal);
        if (isNaN(v)) return;
        
        const pts = [...(activeChart.data_points || []), { id: crypto.randomUUID(), label: newLabel, value: v }];
        updateChart(activeChart.id, 'data_points', pts);
        setNewLabel('');
        setNewVal('');
    };

    const removeDataPoint = (ptId) => {
        const pts = (activeChart.data_points || []).filter(p => p.id !== ptId);
        updateChart(activeChart.id, 'data_points', pts);
    };

    // Calculs KPI
    const pts = activeChart?.data_points || [];
    const total = pts.reduce((sum, p) => sum + p.value, 0);
    const avg = pts.length > 0 ? total / pts.length : 0;
    const max = pts.length > 0 ? Math.max(...pts.map(p => p.value)) : 0;
    const trend = pts.length > 1 ? pts[pts.length - 1].value - pts[pts.length - 2].value : 0;

    const renderSVG = () => {
        if (!activeChart || pts.length === 0) return <div className="flex-1 flex items-center justify-center text-slate-400 text-sm">Ajoutez des données ci-dessous pour générer le graphique.</div>;
        
        const W = 800;
        const H = 350;
        const P = 50;
        
        const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899'];

        if (activeChart.chart_type === 'pie') {
            if (total === 0) return null;
            let startAngle = 0;
            const cx = W / 2;
            const cy = H / 2;
            const r = Math.min(W, H) / 2 - 20;
            
            return (
                <div className="flex items-center w-full h-full gap-8">
                    <svg viewBox={`0 0 ${W} ${H}`} className="w-2/3 h-full overflow-visible" preserveAspectRatio="xMidYMid meet">
                        {pts.map((p, i) => {
                            const angle = (Math.abs(p.value) / Math.abs(total)) * Math.PI * 2;
                            const endAngle = startAngle + angle;
                            
                            const x1 = cx + r * Math.cos(startAngle - Math.PI/2);
                            const y1 = cy + r * Math.sin(startAngle - Math.PI/2);
                            const x2 = cx + r * Math.cos(endAngle - Math.PI/2);
                            const y2 = cy + r * Math.sin(endAngle - Math.PI/2);
                            
                            const largeArc = angle > Math.PI ? 1 : 0;
                            const d = angle >= Math.PI * 2 * 0.999 
                                ? `M ${cx} ${cy-r} A ${r} ${r} 0 1 1 ${cx} ${cy+r} A ${r} ${r} 0 1 1 ${cx} ${cy-r}`
                                : `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
                            
                            startAngle += angle;
                            return <path key={p.id} d={d} fill={colors[i % colors.length]} stroke="#fff" strokeWidth="2" className="dark:stroke-slate-800" />;
                        })}
                    </svg>

                    <div className="w-1/3 max-h-full overflow-y-auto pr-4 custom-scrollbar flex flex-col gap-2 justify-center">
                        {pts.map((p, i) => (
                            <div key={p.id} className="flex items-center gap-3">
                                <div className="w-4 h-4 rounded" style={{ backgroundColor: colors[i % colors.length] }}></div>
                                <span className="text-sm text-slate-700 dark:text-slate-300 truncate flex-1">{p.label}</span>
                                <span className="text-xs font-bold text-slate-500">{((Math.abs(p.value) / Math.abs(total)) * 100).toFixed(1)}%</span>
                            </div>
                        ))}
                    </div>
                </div>
            );
        }

        const target = activeChart.target_value || 0;
        const dataMin = Math.min(...pts.map(p => p.value), target, 0); 
        const dataMax = Math.max(...pts.map(p => p.value), target, 1);
        const graphMin = dataMin < 0 ? dataMin * 1.1 : 0;
        const graphMax = dataMax > 0 ? dataMax * 1.1 : 0;
        const range = graphMax - graphMin || 1;

        const getX = (i) => P + (i * (W - 2 * P) / Math.max(1, pts.length - 1));
        const getBarX = (i) => P + (i * (W - 2 * P) / pts.length);
        const getY = (val) => (H - P) - ((val - graphMin) / range) * (H - 2 * P);
        
        const yZero = getY(0);

        const gridLines = [];
        const step = range / 4; 
        for (let i = 0; i <= 4; i++) {
            const val = graphMin + (step * i);
            gridLines.push({ val: val, y: getY(val) });
        }

        return (
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full overflow-visible" preserveAspectRatio="xMidYMid meet">
                {gridLines.map((line, i) => (
                    <g key={i}>
                        <line x1={P} y1={line.y} x2={W-P} y2={line.y} stroke="#e2e8f0" strokeWidth="1" strokeDasharray="4 4" className="dark:stroke-slate-700 opacity-50" />
                        <text x={P - 10} y={line.y + 4} textAnchor="end" className="text-[10px] fill-slate-400 font-medium">
                            {line.val.toFixed(0)}
                        </text>
                    </g>
                ))}

                {graphMin < 0 && (
                    <line x1={P} y1={yZero} x2={W-P} y2={yZero} stroke="#94a3b8" strokeWidth="1.5" className="dark:stroke-slate-500 opacity-50" />
                )}
                
                <line x1={P} y1={H-P} x2={W-P} y2={H-P} stroke="#cbd5e1" strokeWidth="2" className="dark:stroke-slate-600" />
                <line x1={P} y1={P} x2={P} y2={H-P} stroke="#cbd5e1" strokeWidth="2" className="dark:stroke-slate-600" />
                
                {target !== 0 && (
                    <line x1={P} y1={getY(target)} x2={W-P} y2={getY(target)} stroke="#f59e0b" strokeWidth="2" strokeDasharray="6 6" />
                )}

                {activeChart.chart_type === 'bar' ? (
                    pts.map((p, i) => {
                        const barW = Math.max((W - 2*P) / pts.length - 10, 10);
                        const x = getBarX(i) + ((W - 2*P) / pts.length - barW) / 2;
                        const y = getY(p.value);
                        const barHeight = Math.abs(yZero - y);
                        const startY = p.value >= 0 ? y : yZero;
                        
                        return (
                            <g key={p.id}>
                                <rect x={x} y={startY} width={barW} height={barHeight} fill={p.value >= 0 ? "#3b82f6" : "#ef4444"} rx="2" />
                                <text x={x + barW/2} y={H-P+15} textAnchor="middle" className="text-[10px] fill-slate-400 font-bold">{p.label}</text>
                            </g>
                        );
                    })
                ) : (
                    <>
                        <polyline points={pts.map((p, i) => `${getX(i)},${getY(p.value)}`).join(' ')} fill="none" stroke="#3b82f6" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                        {pts.map((p, i) => (
                            <g key={p.id}>
                                <circle cx={getX(i)} cy={getY(p.value)} r="4" fill="#fff" stroke="#3b82f6" strokeWidth="2" className="dark:fill-slate-800" />
                                <text x={getX(i)} y={H-P+15} textAnchor="middle" className="text-[10px] fill-slate-400 font-bold">{p.label}</text>
                            </g>
                        ))}
                        
                        {activeChart.show_trend && pts.length > 1 && (() => {
                            const n = pts.length;
                            let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
                            pts.forEach((p, i) => { sumX += i; sumY += p.value; sumXY += i * p.value; sumXX += i * i; });
                            const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
                            const intercept = (sumY - slope * sumX) / n;
                            const y1 = intercept;
                            const y2 = slope * (n - 1) + intercept;
                            return (
                                <line x1={getX(0)} y1={getY(y1)} x2={getX(n-1)} y2={getY(y2)} stroke="#ec4899" strokeWidth="2" strokeDasharray="4 4" className="opacity-50" />
                            );
                        })()}
                    </>
                )}
            </svg>
        );
    };

    if (loading) return <div className="h-full flex items-center justify-center text-slate-400">Chargement...</div>;

    return (
        <div className="flex h-full w-full bg-white dark:bg-[#111113]">
            <div className="w-64 bg-slate-50 dark:bg-[#09090b] border-r border-slate-200 dark:border-zinc-800 flex flex-col shrink-0">
                <div className="p-4 border-b border-slate-200 dark:border-zinc-800 flex justify-between items-center">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Graphiques</span>
                    <button onClick={addChart} className="p-1.5 hover:bg-white dark:hover:bg-zinc-900 rounded-lg text-slate-600 dark:text-slate-400 transition-colors"><Plus size={16}/></button>
                </div>
                <div className="flex-1 overflow-y-auto p-2 space-y-1">
                    {charts.map((c, index) => (
                        <div key={c.id} onClick={() => setActiveChartId(c.id)} className={`group flex items-center justify-between px-3 py-2.5 rounded-lg cursor-pointer text-sm transition-all ${activeChartId === c.id ? 'bg-white dark:bg-[#141416] shadow-sm text-zinc-900 dark:text-white font-medium' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-900'}`}>
                            <div className="flex flex-col gap-0.5 opacity-30 group-hover:opacity-100 mr-1">
                                <button onClick={(e) => moveChart(index, 'up', e)} disabled={index === 0} className="text-slate-400 hover:text-zinc-900 dark:text-white disabled:text-slate-200 dark:disabled:text-slate-700 p-0.5"><ChevronUp size={12}/></button>
                                <button onClick={(e) => moveChart(index, 'down', e)} disabled={index === charts.length - 1} className="text-slate-400 hover:text-zinc-900 dark:text-white disabled:text-slate-200 dark:disabled:text-slate-700 p-0.5"><ChevronDown size={12}/></button>
                            </div>
                            <div className="flex items-center gap-2 truncate flex-1">
                                {c.chart_type === 'pie' ? <PieChart size={14}/> : c.chart_type === 'bar' ? <BarChart2 size={14}/> : <TrendingUp size={14}/>}
                                <span className="truncate">{c.title}</span>
                            </div>
                            <button onClick={(e) => deleteChart(c.id, e)} className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-500"><Trash2 size={12}/></button>
                        </div>
                    ))}
                    {charts.length === 0 && <p className="text-xs text-slate-400 text-center py-4">Aucune analyse.</p>}
                </div>
            </div>

            <div className="flex-1 flex flex-col relative min-w-0 bg-slate-50 dark:bg-[#09090b] overflow-y-auto custom-scrollbar">
                {activeChart ? (
                    <div className="p-6 max-w-[1400px] mx-auto w-full flex flex-col gap-6 min-h-full">
                        
                        <div className="bg-white dark:bg-[#111113] p-5 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-sm flex flex-wrap gap-4 items-center justify-between">
                            <input type="text" value={activeChart.title} onChange={e => updateChart(activeChart.id, 'title', e.target.value)} className="text-xl font-bold bg-transparent outline-none text-slate-800 dark:text-white placeholder-slate-300 dark:placeholder-slate-700 min-w-[200px]"/>
                            
                            <div className="flex flex-wrap items-center gap-4">
                                <select value={activeChart.chart_type} onChange={e => updateChart(activeChart.id, 'chart_type', e.target.value)} className="bg-slate-50 dark:bg-[#141416] border border-slate-200 dark:border-zinc-800 text-sm font-medium rounded-lg px-3 py-2 outline-none text-slate-700 dark:text-slate-300 cursor-pointer">
                                    <option value="line">Courbe (Ligne)</option>
                                    <option value="bar">Barres (Histogramme)</option>
                                    <option value="pie">Camembert (Circulaire)</option>
                                </select>
                                
                                <div className="flex items-center gap-2 bg-slate-50 dark:bg-[#141416] border border-slate-200 dark:border-zinc-800 rounded-lg px-3 py-2">
                                    <Target size={14} className="text-slate-400"/>
                                    <input type="number" placeholder="Objectif (Ligne cible)" value={activeChart.target_value || ''} onChange={e => updateChart(activeChart.id, 'target_value', parseFloat(e.target.value) || null)} className="bg-transparent w-32 text-sm font-medium outline-none text-slate-700 dark:text-slate-300 placeholder-slate-400 dark:placeholder-slate-500"/>
                                </div>
                                
                                <label className="flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-400 cursor-pointer hover:text-indigo-600 transition-colors">
                                    <input type="checkbox" checked={activeChart.show_trend} onChange={e => updateChart(activeChart.id, 'show_trend', e.target.checked)} className="w-4 h-4 accent-indigo-600 cursor-pointer"/>
                                    Afficher Tendance
                                </label>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                            <div className="bg-white dark:bg-[#111113] p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-sm flex flex-col">
                                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Total Cumulé</span>
                                <span className="text-2xl font-black text-slate-800 dark:text-white">{total.toLocaleString('fr-FR')}</span>
                            </div>
                            <div className="bg-white dark:bg-[#111113] p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-sm flex flex-col">
                                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Moyenne</span>
                                <span className="text-2xl font-black text-slate-800 dark:text-white">{avg.toLocaleString('fr-FR', {maximumFractionDigits: 1})}</span>
                            </div>
                            <div className="bg-white dark:bg-[#111113] p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-sm flex flex-col">
                                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Pic Maximum</span>
                                <span className="text-2xl font-black text-slate-800 dark:text-white">{max.toLocaleString('fr-FR')}</span>
                            </div>
                            <div className={`p-4 rounded-2xl border shadow-sm flex flex-col ${trend >= 0 ? 'bg-emerald-50 border-emerald-200 dark:bg-emerald-900/10 dark:border-emerald-800' : 'bg-red-50 border-red-200 dark:bg-red-900/10 dark:border-red-800'}`}>
                                <span className={`text-xs font-bold uppercase tracking-wider mb-1 ${trend >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>Dernière Tendance</span>
                                <span className={`text-2xl font-black flex items-center gap-2 ${trend >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                                    {trend >= 0 ? <TrendingUp size={20}/> : <TrendingDown size={20}/>}
                                    {trend > 0 ? '+' : ''}{trend.toLocaleString('fr-FR')}
                                </span>
                            </div>
                        </div>

                        <div className="bg-white dark:bg-[#111113] p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-sm flex-1 min-h-[400px] flex flex-col">
                            <div className="flex-1 w-full flex items-center justify-center">
                                {renderSVG()}
                            </div>
                        </div>

                        <div className="bg-white dark:bg-[#111113] p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-sm">
                            <h3 className="font-bold text-slate-700 dark:text-white mb-4">Valeurs du graphique</h3>
                            
                            <div className="flex gap-2 mb-6">
                                <input type="text" placeholder="Libellé (ex: Janvier, Produit A...)" value={newLabel} onChange={e => setNewLabel(e.target.value)} onKeyDown={e => e.key === 'Enter' && addDataPoint()} className="flex-1 px-4 py-2 bg-slate-50 dark:bg-[#141416] border border-slate-200 dark:border-zinc-800 rounded-lg text-sm font-medium outline-none focus:border-zinc-500 text-slate-700 dark:text-white"/>
                                <input type="number" placeholder="Valeur" value={newVal} onChange={e => setNewVal(e.target.value)} onKeyDown={e => e.key === 'Enter' && addDataPoint()} className="w-32 px-4 py-2 bg-slate-50 dark:bg-[#141416] border border-slate-200 dark:border-zinc-800 rounded-lg text-sm font-medium outline-none focus:border-zinc-500 text-slate-700 dark:text-white"/>
                                <button onClick={addDataPoint} className="px-5 py-2 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-lg hover:bg-indigo-700 transition-colors font-bold flex items-center gap-2"><Plus size={18}/> Ajouter</button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                                {pts.map((p, i) => (
                                    <div key={p.id} className="flex justify-between items-center px-4 py-3 bg-slate-50 dark:bg-[#141416] rounded-xl border border-slate-100 dark:border-zinc-800">
                                        <div className="flex items-center gap-3">
                                            <span className="text-slate-400 font-black text-xs opacity-50">{i+1}</span>
                                            <span className="font-bold text-sm text-slate-700 dark:text-slate-200 truncate max-w-[100px]">{p.label}</span>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <span className="font-black text-zinc-900 dark:text-white">{p.value.toLocaleString('fr-FR')}</span>
                                            <button onClick={() => removeDataPoint(p.id)} className="text-slate-400 hover:text-red-500 transition-colors bg-white dark:bg-[#111113] p-1.5 rounded-lg shadow-sm border border-slate-100 dark:border-zinc-800"><Trash2 size={14}/></button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                    </div>
                ) : (
                    <div className="flex-1 flex flex-col items-center justify-center text-slate-300 dark:text-slate-700 h-full">
                        <LayoutDashboard size={64} className="mb-4 opacity-50"/>
                        <p className="text-lg font-medium">Sélectionnez ou créez un graphique d'analyse</p>
                    </div>
                )}
            </div>
        </div>
    );
};

// ==========================================
// WORKSPACE MAIN
// ==========================================

const ShareModal = ({ venture, onClose }) => {
    const [email, setEmail] = useState('');
    const [shares, setShares] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!venture) return;
        const fetchShares = async () => {
            const { data } = await supabase.from('venture_shares').select('*').eq('venture_id', venture.id);
            setShares(data || []);
            setLoading(false);
        };
        fetchShares();
    }, [venture]);

    const addShare = async (e) => {
        e.preventDefault();
        if (!email) return;
        try {
            const { data, error } = await supabase.from('venture_shares').insert([{ venture_id: venture.id, user_email: email, role: 'editor' }]).select();
            if (error) console.error(error);
            if (data && data.length > 0) setShares([...shares, data[0]]);
            setEmail('');
        } catch (err) {
            console.error("Share error details:", err);
            alert("Erreur lors du partage : " + (err.message || "Vérifiez vos permissions (RLS) sur la table venture_shares."));
        }
    };

    const removeShare = async (id) => {
        try {
            await supabase.from('venture_shares').delete().eq('id', id);
            setShares(shares.filter(s => s.id !== id));
        } catch (error) {
            console.error(error);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-[#111113] rounded-2xl w-full max-w-md shadow-2xl border border-slate-200 dark:border-zinc-800 flex flex-col max-h-[80vh]">
                <div className="flex items-center justify-between p-4 border-b border-slate-100 dark:border-zinc-800 shrink-0">
                    <h3 className="font-bold text-slate-800 dark:white flex items-center gap-2"><Share2 size={18}/> Partager "{venture?.title}"</h3>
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

// ==========================================
// MODULE CHAT
// ==========================================
const ChatModule = ({ venture, currentUserEmail }) => {
    const [messages, setMessages] = useState([]);
    const [newMessage, setNewMessage] = useState("");
    const [loading, setLoading] = useState(true);
    const messagesEndRef = useRef(null);

    useEffect(() => {
        const fetchMessages = async () => {
            const { data } = await supabase.from('venture_chats').select('*').eq('venture_id', venture.id).order('created_at', { ascending: true });
            if (data) setMessages(data);
            setLoading(false);
        };
        fetchMessages();

        const channel = supabase.channel(`venture_chats_${venture.id}`)
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'venture_chats', filter: `venture_id=eq.${venture.id}` }, (payload) => {
                setMessages(prev => [...prev, payload.new]);
            })
            .subscribe();

        return () => supabase.removeChannel(channel);
    }, [venture]);

    useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

    const sendMessage = async (e) => {
        e.preventDefault();
        if (!newMessage.trim()) return;
        const msg = newMessage.trim();
        setNewMessage("");
        await supabase.from('venture_chats').insert([{ venture_id: venture.id, user_email: currentUserEmail, message: msg }]);
    };

    if (loading) return <div className="h-full flex items-center justify-center text-slate-400">Chargement...</div>;

    return (
        <div className="h-full flex flex-col bg-zinc-50 dark:bg-[#09090b]">
            <div className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar">
                {messages.length === 0 ? <div className="text-center text-zinc-500 mt-10 text-sm">Aucun message. Commencez la discussion !</div> : messages.map(msg => {
                    const isMe = msg.user_email === currentUserEmail;
                    return (
                        <div key={msg.id} className={`flex flex-col max-w-[75%] min-w-0 ${isMe ? 'ml-auto items-end' : 'mr-auto items-start'}`}>
                            <span className="text-[10px] font-mono text-zinc-500 mb-1 px-1">{isMe ? 'Vous' : msg.user_email}</span>
                            <div className={`p-3 rounded-2xl text-sm break-words break-all whitespace-pre-wrap min-w-0 ${isMe ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-br-sm' : 'bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 rounded-bl-sm'}`}>
                                {msg.message}
                            </div>
                        </div>
                    );
                })}
                <div ref={messagesEndRef} />
            </div>
            <div className="p-4 bg-white dark:bg-[#111113] border-t border-zinc-200 dark:border-zinc-800 shrink-0">
                <form onSubmit={sendMessage} className="flex gap-2">
                    <input type="text" value={newMessage} onChange={e => setNewMessage(e.target.value)} placeholder="Écrire un message..." className="flex-1 px-4 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-sm outline-none focus:border-zinc-500 text-zinc-900 dark:text-white" />
                    <button type="submit" disabled={!newMessage.trim()} className="bg-zinc-900 dark:bg-white hover:opacity-90 disabled:opacity-40 text-white dark:text-[#09090b] p-2 px-4 rounded-xl transition-all"><Send size={18}/></button>
                </form>
            </div>
        </div>
    );
};

export default function Workspace({ data, updateData, workspaceFocus, setWorkspaceFocus, navigationId, setNavigationId }) {
    const rawVentures = data?.ventures || [];
    const myEmail = data?.profile?.email?.toLowerCase();
    const myId = data?.profile?.id;
    const myShares = new Set((data?.venture_shares || [])
        .filter(s => s.user_email?.toLowerCase() === myEmail)
        .map(s => s.venture_id));
        
    const ventures = rawVentures
        .filter(v => v.user_id === myId || myShares.has(v.id))
        .map(v => ({ ...v, isShared: v.user_id !== myId }));
    const [activeVenture, setActiveVenture] = useState(null);
    const loading = false;
    const [newVentureTitle, setNewVentureTitle] = useState("");
    const [activeModuleId, setActiveModuleId] = useState('editor');
    const [isExporting, setIsExporting] = useState(false);
    const [showShareModal, setShowShareModal] = useState(false);
    const [currentUserEmail, setCurrentUserEmail] = useState('');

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
                if (setNavigationId) setNavigationId(null);
            }
        }
    }, [navigationId, ventures, setNavigationId]);

    useEffect(() => {
        if (ventures.length > 0) {
            const pending = localStorage.getItem('pendingDeepLink');
            if (pending) {
                try {
                    const data = JSON.parse(pending);
                    if (data.type === 'venture' && Date.now() - data.timestamp < 10000) {
                        const v = ventures.find(ven => String(ven.id) === String(data.itemId));
                        if (v) {
                            setActiveVenture(v);
                            localStorage.removeItem('pendingDeepLink');
                        }
                    }
                } catch (e) {
                    console.error("Erreur lecture deep link:", e);
                }
            }
        }
    }, [ventures]);

    // --- NOUVEAU : EJECTION AUTOMATIQUE GHOST KILLER ---
    useEffect(() => {
        if (activeVenture && !ventures.find(v => String(v.id) === String(activeVenture.id))) {
            setActiveVenture(null);
            setWorkspaceFocus(false);
        }
    }, [ventures, activeVenture, setWorkspaceFocus]);

    const createVenture = async () => {
        if (!newVentureTitle.trim()) return;
        try { 
            const { data } = await supabase.from('ventures').insert([{ title: newVentureTitle, status: 'Idea' }]).select(); 
            if (data && data.length > 0) {
                // Rely on App.jsx realtime sync for new ventures, or just let it flow down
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
                const { error } = await supabase.from('venture_shares')
                    .delete()
                    .eq('venture_id', v.id);
                if (error) {
                    alert("Erreur de suppression : " + error.message);
                    console.error("Delete share error:", error);
                }
            } catch (err) {
                alert("Erreur réseau : " + err.message);
            }
        } else {
            if (!window.confirm("Supprimer définitivement ce projet pour tout le monde ?")) return;
            try {
                const { error } = await supabase.from('ventures').delete().eq('id', v.id);
                if (error) throw error;
            } catch (err) {
                alert("Erreur lors de la suppression : " + err.message);
            }
        }
        // App.jsx realtime will update ventures array automatically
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
                supabase.from('venture_financials').select('scenarios').eq('venture_id', activeVenture.id).single(),
                supabase.from('venture_competitors').select('*').eq('venture_id', activeVenture.id),
                supabase.from('venture_mindmaps').select('content').eq('venture_id', activeVenture.id).single(),
                supabase.from('venture_analytics').select('*').eq('venture_id', activeVenture.id)
            ]);

            const pagesData = pages.data || [];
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
                        .note-content { white-space: pre-wrap; color: #334155; font-size: 11pt; line-height: 1.7; }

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
                    <button 
                        onClick={() => setWorkspaceFocus(!workspaceFocus)}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border transition-colors ${workspaceFocus ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white' : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600'}`}
                    >
                        <Maximize size={15} className={workspaceFocus ? 'hidden' : 'block'}/>
                        <Minimize size={15} className={workspaceFocus ? 'block' : 'hidden'}/>
                        {workspaceFocus ? "Quitter Focus" : "Focus"}
                    </button>
                </div>
                <div className="bg-white dark:bg-[#111113] p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 flex gap-2"><input type="text" value={newVentureTitle} onChange={(e) => setNewVentureTitle(e.target.value)} placeholder="Nouveau projet..." className="flex-1 bg-transparent px-4 outline-none text-zinc-900 dark:text-white text-sm" onKeyDown={(e) => e.key === 'Enter' && createVenture()} /><button onClick={createVenture} className="bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] px-5 py-2 rounded-lg font-semibold hover:opacity-90 transition-all"><Plus size={18}/></button></div>{loading ? <div className="text-center py-20 text-zinc-500">Chargement...</div> : (<div className="grid grid-cols-1 md:grid-cols-3 gap-5">{ventures.map(v => (<div key={v.id} onClick={() => setActiveVenture(v)} className="group bg-white dark:bg-[#111113] p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 cursor-pointer relative transition-all"><button onClick={(e) => deleteVenture(v, e)} className="absolute top-4 right-4 text-zinc-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity" title={v.isShared ? "Quitter le projet" : "Supprimer le projet"}>{v.isShared ? <LogOut size={16}/> : <Trash2 size={16}/>}</button><h3 className="text-lg font-bold text-zinc-900 dark:text-white mb-2">{v.title}</h3><div className="text-zinc-500 dark:text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-white text-xs font-mono uppercase tracking-wider mt-4 flex items-center gap-2 transition-colors">Ouvrir <ArrowLeft size={14} className="rotate-180"/></div></div>))}</div>)}</div>
        );
    }

    return (
        <div className="h-full flex flex-col bg-zinc-50 dark:bg-[#09090b]">
            <header className="h-12 bg-white dark:bg-[#111113] border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between px-4 shrink-0 z-20">
                <div className="flex items-center gap-4">
                    <button onClick={() => setActiveVenture(null)} className="p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white"><ArrowLeft size={18}/></button>
                    <h2 className="text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-2">
                        {activeVenture.title}
                        {activeVenture.isShared && <span className="bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-[10px] px-2 py-0.5 rounded font-mono uppercase">Partagé</span>}
                    </h2>
                </div>
                <div className="flex items-center gap-2">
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
                        className="flex items-center gap-2 px-3 py-1.5 bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-lg text-xs font-semibold hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors"
                        title={workspaceFocus ? "Quitter le mode focus" : "Mode focus"}
                    >
                        <Maximize size={13}/>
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
            {showShareModal && <ShareModal venture={activeVenture} onClose={() => setShowShareModal(false)} />}
            <div className="flex-1 flex overflow-hidden"><nav className="w-14 bg-[#09090b] border-r border-zinc-800/80 flex flex-col items-center py-4 gap-2 z-30 shrink-0">{MODULES.map(module => (<button key={module.id} onClick={() => setActiveModuleId(module.id)} className={`p-2.5 rounded-xl transition-all ${activeModuleId === module.id ? 'bg-white text-[#09090b]' : 'text-zinc-500 hover:text-white hover:bg-zinc-900'}`} title={module.label}><module.icon size={18}/></button>))}</nav><main className="flex-1 overflow-hidden relative bg-white dark:bg-[#09090b]">{activeModuleId === 'editor' && <WorkspaceEditor venture={activeVenture} currentUserEmail={currentUserEmail} />}{activeModuleId === 'business' && <WorkspaceStrategy venture={activeVenture} currentUserEmail={currentUserEmail} />}{activeModuleId === 'mindmap' && <WorkspaceMindmap venture={activeVenture} currentUserEmail={currentUserEmail} />}{activeModuleId === 'finance' && <WorkspaceFinance venture={activeVenture} currentUserEmail={currentUserEmail} />}{activeModuleId === 'competitors' && <WorkspaceCompetitors venture={activeVenture} currentUserEmail={currentUserEmail} />}{activeModuleId === 'kanban' && <WorkspaceKanban venture={activeVenture} currentUserEmail={currentUserEmail} ventureShares={data?.venture_shares || []} />}{activeModuleId === 'analytics' && <AnalyticsModule venture={activeVenture} currentUserEmail={currentUserEmail} />}{activeModuleId === 'chat' && <ChatModule venture={activeVenture} currentUserEmail={currentUserEmail} />}</main></div>
        </div>
    );
}
// Trigger Vite HMR

