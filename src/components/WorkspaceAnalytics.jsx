import { useState, useEffect, useRef, useMemo } from 'react';
import { supabase } from '../supabaseClient';
import {
    Plus, Trash2, PieChart, BarChart2, TrendingUp, TrendingDown,
    LayoutDashboard, ChevronUp, ChevronDown, Target, Copy, Search,
    Download, Upload, Check, X, ArrowUpDown
} from 'lucide-react';

const CHART_PALETTE = ['#3b82f6', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6', '#06b6d4', '#ec4899'];

const makePtId = () => (
    typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `pt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
);

export default function WorkspaceAnalytics({ venture }) {
    const [charts, setCharts] = useState([]);
    const [activeChartId, setActiveChartId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saveState, setSaveState] = useState('idle');
    const [searchQuery, setSearchQuery] = useState('');

    // Saisie nouveau point
    const [newLabel, setNewLabel] = useState('');
    const [newVal, setNewVal] = useState('');

    // Import CSV rapide
    const [showImport, setShowImport] = useState(false);
    const [csvText, setCsvText] = useState('');

    // Hover SVG
    const [hoveredPtIndex, setHoveredPtIndex] = useState(null);

    const saveTimersRef = useRef({});
    const dirtyPatchesRef = useRef(new Map()); // chartId -> patch
    const lastLocalMutationRef = useRef(0);
    const channelRef = useRef(null);

    const flushAllPending = async () => {
        Object.keys(saveTimersRef.current).forEach(id => {
            clearTimeout(saveTimersRef.current[id]);
            delete saveTimersRef.current[id];
        });
        const entries = [...dirtyPatchesRef.current.entries()];
        dirtyPatchesRef.current.clear();
        for (const [id, patch] of entries) {
            const { error } = await supabase
                .from('venture_analytics')
                .update({ ...patch, updated_at: new Date().toISOString() })
                .eq('id', id);
            if (error) {
                console.error('Erreur sauvegarde venture_analytics:', error);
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
        setActiveChartId(null);

        const fetchCharts = async () => {
            const { data, error } = await supabase
                .from('venture_analytics')
                .select('*')
                .eq('venture_id', currentVentureId)
                .order('created_at', { ascending: true });

            if (!isMounted) return;
            if (error) console.error('Erreur chargement venture_analytics:', error);
            const list = data || [];
            setCharts(list);
            setActiveChartId(list[0]?.id || null);
            setLoading(false);
        };
        fetchCharts();

        const channel = supabase
            .channel(`venture_analytics_${currentVentureId}`, { config: { broadcast: { self: false } } })
            .on('broadcast', { event: 'update' }, ({ payload }) => {
                if (payload?.charts) setCharts(payload.charts);
            })
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'venture_analytics', filter: `venture_id=eq.${currentVentureId}` },
                (payload) => {
                    if (Date.now() - lastLocalMutationRef.current < 2500) return;
                    if (payload.eventType === 'INSERT') {
                        setCharts(prev => (prev.some(c => c.id === payload.new.id) ? prev : [...prev, payload.new]));
                    } else if (payload.eventType === 'UPDATE') {
                        setCharts(prev => prev.map(c => (c.id === payload.new.id ? payload.new : c)));
                    } else if (payload.eventType === 'DELETE') {
                        setCharts(prev => prev.filter(c => c.id !== payload.old.id));
                        setActiveChartId(curr => (curr === payload.old?.id ? null : curr));
                    }
                }
            )
            .subscribe();

        channelRef.current = channel;
        return () => {
            isMounted = false;
            flushAllPending();
            supabase.removeChannel(channel);
        };
    }, [venture?.id]);

    const updateChart = (id, field, value) => {
        const updated = charts.map(c => (c.id === id ? { ...c, [field]: value } : c));
        setCharts(updated);
        setSaveState('saving');
        lastLocalMutationRef.current = Date.now();

        const prevPatch = dirtyPatchesRef.current.get(id) || {};
        dirtyPatchesRef.current.set(id, { ...prevPatch, [field]: value });

        channelRef.current?.send({ type: 'broadcast', event: 'update', payload: { charts: updated } });

        if (saveTimersRef.current[id]) clearTimeout(saveTimersRef.current[id]);
        saveTimersRef.current[id] = setTimeout(async () => {
            delete saveTimersRef.current[id];
            const patch = dirtyPatchesRef.current.get(id);
            dirtyPatchesRef.current.delete(id);
            if (!patch) return;
            const { error } = await supabase
                .from('venture_analytics')
                .update({ ...patch, updated_at: new Date().toISOString() })
                .eq('id', id);
            if (error) {
                console.error('Erreur update venture_analytics:', error);
                setSaveState('error');
            } else {
                setSaveState('saved');
            }
        }, 700);
    };

    const addChart = async () => {
        const newChart = {
            venture_id: venture.id,
            title: 'Nouvelle Analyse',
            chart_type: 'line',
            data_points: [],
            show_trend: true,
        };
        const { data, error } = await supabase.from('venture_analytics').insert([newChart]).select();
        if (error) {
            alert(`Erreur création : ${error.message}`);
            return;
        }
        if (data && data.length > 0) {
            const newCharts = [...charts, data[0]];
            setCharts(newCharts);
            setActiveChartId(data[0].id);
            channelRef.current?.send({ type: 'broadcast', event: 'update', payload: { charts: newCharts } });
        }
    };

    const duplicateChart = async (chart) => {
        lastLocalMutationRef.current = Date.now();
        const copyRow = {
            venture_id: venture.id,
            title: `${chart.title} (copie)`,
            chart_type: chart.chart_type,
            target_value: chart.target_value,
            show_trend: chart.show_trend,
            data_points: (chart.data_points || []).map(p => ({ ...p, id: makePtId() })),
        };
        const { data, error } = await supabase.from('venture_analytics').insert([copyRow]).select();
        if (error) {
            alert(`Erreur duplication : ${error.message}`);
            return;
        }
        if (data && data.length > 0) {
            const newCharts = [...charts, data[0]];
            setCharts(newCharts);
            setActiveChartId(data[0].id);
            channelRef.current?.send({ type: 'broadcast', event: 'update', payload: { charts: newCharts } });
        }
    };

    const deleteChart = async (id, e) => {
        e.stopPropagation();
        if (!window.confirm('Supprimer ce graphique et toutes ses données ?')) return;
        lastLocalMutationRef.current = Date.now();
        if (saveTimersRef.current[id]) {
            clearTimeout(saveTimersRef.current[id]);
            delete saveTimersRef.current[id];
        }
        dirtyPatchesRef.current.delete(id);
        const { error } = await supabase.from('venture_analytics').delete().eq('id', id);
        if (error) {
            alert(`Erreur suppression : ${error.message}`);
            return;
        }
        const remaining = charts.filter(c => c.id !== id);
        setCharts(remaining);
        if (activeChartId === id) setActiveChartId(remaining[0]?.id || null);
        channelRef.current?.send({ type: 'broadcast', event: 'update', payload: { charts: remaining } });
    };

    const moveChart = async (index, direction, e) => {
        e.stopPropagation();
        const swapIdx = direction === 'up' ? index - 1 : direction === 'down' ? index + 1 : -1;
        if (swapIdx < 0 || swapIdx >= charts.length) return;

        lastLocalMutationRef.current = Date.now();
        const newCharts = [...charts];
        const [moved] = newCharts.splice(index, 1);
        newCharts.splice(swapIdx, 0, moved);

        const baseMs = Math.min(
            ...newCharts.map(c => new Date(c.created_at || Date.now()).getTime())
        ) || Date.now();
        const reordered = newCharts.map((c, idx) => ({
            ...c,
            created_at: new Date(baseMs + idx * 1000).toISOString(),
        }));

        setCharts(reordered);
        channelRef.current?.send({ type: 'broadcast', event: 'update', payload: { charts: reordered } });
        await Promise.all(
            reordered.map(c =>
                supabase.from('venture_analytics').update({ created_at: c.created_at }).eq('id', c.id)
            )
        );
    };

    const activeChart = charts.find(c => c.id === activeChartId) || charts[0] || null;
    const effectiveActiveId = activeChart?.id || null;

    useEffect(() => {
        setHoveredPtIndex(null);
    }, [effectiveActiveId]);

    const addDataPoint = () => {
        if (!activeChart || !newLabel.trim() || newVal === '') return;
        const v = parseFloat(newVal);
        if (Number.isNaN(v)) return;
        const pts = [...(activeChart.data_points || []), { id: makePtId(), label: newLabel.trim(), value: v }];
        updateChart(activeChart.id, 'data_points', pts);
        setNewLabel('');
        setNewVal('');
    };

    const updateDataPoint = (ptId, field, rawValue) => {
        if (!activeChart) return;
        const pts = (activeChart.data_points || []).map(p => {
            if (p.id !== ptId) return p;
            if (field === 'value') {
                const parsed = parseFloat(rawValue);
                return { ...p, value: Number.isNaN(parsed) ? 0 : parsed };
            }
            return { ...p, label: rawValue };
        });
        updateChart(activeChart.id, 'data_points', pts);
    };

    const moveDataPoint = (index, dir) => {
        if (!activeChart) return;
        const pts = [...(activeChart.data_points || [])];
        const target = index + dir;
        if (target < 0 || target >= pts.length) return;
        const [item] = pts.splice(index, 1);
        pts.splice(target, 0, item);
        updateChart(activeChart.id, 'data_points', pts);
    };

    const removeDataPoint = (ptId) => {
        if (!activeChart) return;
        const pts = (activeChart.data_points || []).filter(p => p.id !== ptId);
        updateChart(activeChart.id, 'data_points', pts);
    };

    const handleImportCSV = () => {
        if (!activeChart || !csvText.trim()) return;
        const lines = csvText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        const imported = [];
        lines.forEach(line => {
            const parts = line.split(/[;,\t]/).map(s => s.trim());
            if (parts.length >= 2) {
                const val = parseFloat(parts[1].replace(/\s/g, '').replace(',', '.'));
                if (!Number.isNaN(val) && parts[0]) {
                    imported.push({ id: makePtId(), label: parts[0], value: val });
                }
            }
        });
        if (imported.length === 0) {
            return alert('Aucune ligne valide détectée (format attendu : Libellé, Valeur).');
        }
        updateChart(activeChart.id, 'data_points', [...(activeChart.data_points || []), ...imported]);
        setCsvText('');
        setShowImport(false);
    };

    const exportCSV = () => {
        if (!activeChart) return;
        const rows = ['Libelle;Valeur', ...(activeChart.data_points || []).map(p => `${p.label};${p.value}`)];
        const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(activeChart.title || 'analyse').replace(/[^a-z0-9-_]/gi, '_')}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const filteredCharts = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return charts;
        return charts.filter(c => (c.title || '').toLowerCase().includes(q));
    }, [charts, searchQuery]);

    const pts = activeChart?.data_points || [];
    const total = pts.reduce((sum, p) => sum + Number(p.value || 0), 0);
    const avg = pts.length > 0 ? total / pts.length : 0;
    const max = pts.length > 0 ? Math.max(...pts.map(p => Number(p.value || 0))) : 0;
    const min = pts.length > 0 ? Math.min(...pts.map(p => Number(p.value || 0))) : 0;
    const prevVal = pts.length > 1 ? Number(pts[pts.length - 2].value || 0) : 0;
    const lastVal = pts.length > 0 ? Number(pts[pts.length - 1].value || 0) : 0;
    const trend = pts.length > 1 ? lastVal - prevVal : 0;
    const trendPct = pts.length > 1 && prevVal !== 0 ? (trend / Math.abs(prevVal)) * 100 : null;
    const targetNum = Number(activeChart?.target_value);
    const hasValidTarget = activeChart?.target_value !== null && activeChart?.target_value !== undefined && activeChart?.target_value !== '' && Number.isFinite(targetNum) && targetNum > 0;
    const targetPct = hasValidTarget && pts.length > 0
        ? Math.round((lastVal / targetNum) * 100)
        : null;

    const renderSVG = () => {
        if (!activeChart || pts.length === 0) {
            return (
                <div className="flex-1 flex flex-col items-center justify-center text-zinc-400 text-xs font-mono uppercase py-16">
                    Ajoutez des valeurs ci-dessous pour générer le graphique
                </div>
            );
        }

        const W = 820;
        const H = 340;
        const P = 55;

        if (activeChart.chart_type === 'pie') {
            const absTotal = pts.reduce((sum, p) => sum + Math.abs(Number(p.value || 0)), 0);
            if (absTotal === 0) {
                return <div className="flex-1 flex items-center justify-center text-zinc-400 text-xs font-mono">Somme nulle (aucune part affichable)</div>;
            }
            let startAngle = 0;
            const cx = 190;
            const cy = 160;
            const outerR = 128;
            const innerR = 66;

            return (
                <div className="flex flex-col md:flex-row items-center w-full h-full gap-8">
                    <svg viewBox="0 0 380 320" className="w-full md:w-1/2 max-h-[320px] overflow-visible">
                        {pts.map((p, i) => {
                            const val = Math.abs(Number(p.value || 0));
                            if (val === 0) return null;
                            const angle = (val / absTotal) * Math.PI * 2;
                            const endAngle = startAngle + angle;
                            const r = hoveredPtIndex === i ? outerR + 6 : outerR;

                            const x1 = cx + r * Math.cos(startAngle - Math.PI / 2);
                            const y1 = cy + r * Math.sin(startAngle - Math.PI / 2);
                            const x2 = cx + r * Math.cos(endAngle - Math.PI / 2);
                            const y2 = cy + r * Math.sin(endAngle - Math.PI / 2);

                            const ix1 = cx + innerR * Math.cos(endAngle - Math.PI / 2);
                            const iy1 = cy + innerR * Math.sin(endAngle - Math.PI / 2);
                            const ix2 = cx + innerR * Math.cos(startAngle - Math.PI / 2);
                            const iy2 = cy + innerR * Math.sin(startAngle - Math.PI / 2);

                            const largeArc = angle > Math.PI ? 1 : 0;
                            const d = angle >= Math.PI * 2 * 0.999
                                ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r} M ${cx} ${cy - innerR} A ${innerR} ${innerR} 0 1 0 ${cx} ${cy + innerR} A ${innerR} ${innerR} 0 1 0 ${cx} ${cy - innerR}`
                                : `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} L ${ix1} ${iy1} A ${innerR} ${innerR} 0 ${largeArc} 0 ${ix2} ${iy2} Z`;

                            startAngle += angle;
                            return (
                                <path
                                    key={p.id}
                                    d={d}
                                    fill={CHART_PALETTE[i % CHART_PALETTE.length]}
                                    opacity={hoveredPtIndex !== null && hoveredPtIndex !== i ? 0.45 : 1}
                                    className="transition-all duration-150 cursor-pointer"
                                    onMouseEnter={() => setHoveredPtIndex(i)}
                                    onMouseLeave={() => setHoveredPtIndex(null)}
                                />
                            );
                        })}
                        <text x={cx} y={cy - 4} textAnchor="middle" className="text-[10px] font-mono uppercase fill-zinc-400">
                            {hoveredPtIndex !== null ? pts[hoveredPtIndex]?.label : 'Total'}
                        </text>
                        <text x={cx} y={cy + 16} textAnchor="middle" className="text-base font-mono font-bold fill-zinc-900 dark:fill-white">
                            {(hoveredPtIndex !== null ? Number(pts[hoveredPtIndex]?.value || 0) : total).toLocaleString('fr-FR')}
                        </text>
                    </svg>

                    <div className="w-full md:w-1/2 max-h-[280px] overflow-y-auto pr-2 custom-scrollbar space-y-2">
                        {pts.map((p, i) => {
                            const share = ((Math.abs(Number(p.value || 0)) / absTotal) * 100).toFixed(1);
                            return (
                                <div
                                    key={p.id}
                                    onMouseEnter={() => setHoveredPtIndex(i)}
                                    onMouseLeave={() => setHoveredPtIndex(null)}
                                    className={`flex items-center justify-between gap-3 px-3 py-2 rounded-xl border transition-colors cursor-pointer ${hoveredPtIndex === i ? 'bg-zinc-100 dark:bg-zinc-900 border-zinc-300 dark:border-zinc-700' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800'}`}
                                >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: CHART_PALETTE[i % CHART_PALETTE.length] }} />
                                        <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 truncate">{p.label}</span>
                                    </div>
                                    <div className="flex items-center gap-3 font-mono text-xs shrink-0">
                                        <span className="font-bold text-zinc-900 dark:text-white">{Number(p.value || 0).toLocaleString('fr-FR')}</span>
                                        <span className="text-[10px] text-zinc-500 w-12 text-right">{share}%</span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            );
        }

        const rawTarget = Number(activeChart.target_value);
        const target = activeChart.target_value !== null && activeChart.target_value !== undefined && activeChart.target_value !== '' && Number.isFinite(rawTarget) ? rawTarget : 0;
        const dataMin = Math.min(...pts.map(p => Number(p.value || 0)), target, 0);
        const dataMax = Math.max(...pts.map(p => Number(p.value || 0)), target, 0);
        const graphMin = dataMin < 0 ? dataMin * 1.12 : 0;
        const graphMax = dataMax > 0 ? dataMax * 1.12 : 0;
        const range = graphMax - graphMin || 1;

        const getX = (i) => (pts.length === 1 ? W / 2 : P + (i * (W - 2 * P)) / (pts.length - 1));
        const getBarX = (i) => P + (i * (W - 2 * P)) / pts.length;
        const getY = (val) => (H - P) - ((val - graphMin) / range) * (H - 2 * P);
        const yZero = getY(0);

        const gridLines = [];
        const step = range / 4;
        for (let i = 0; i <= 4; i++) {
            const val = graphMin + step * i;
            gridLines.push({ val, y: getY(val) });
        }

        const labelStride = pts.length > 10 ? Math.ceil(pts.length / 8) : 1;

        return (
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full max-h-[340px] overflow-visible" preserveAspectRatio="xMidYMid meet">
                <defs>
                    <linearGradient id="analyticsAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.24" />
                        <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.01" />
                    </linearGradient>
                </defs>

                {gridLines.map((line, i) => (
                    <g key={i}>
                        <line x1={P} y1={line.y} x2={W - P} y2={line.y} stroke="currentColor" strokeWidth="1" strokeDasharray="3 4" className="text-zinc-200 dark:text-zinc-800" />
                        <text x={P - 10} y={line.y + 4} textAnchor="end" className="text-[10px] font-mono fill-zinc-400">
                            {Math.abs(line.val) >= 1000 ? `${(line.val / 1000).toFixed(1)}k` : (range < 5 ? Number(line.val.toFixed(2)) : line.val.toFixed(0))}
                        </text>
                    </g>
                ))}

                {graphMin < 0 && <line x1={P} y1={yZero} x2={W - P} y2={yZero} stroke="currentColor" strokeWidth="1.5" className="text-zinc-400 dark:text-zinc-600" />}

                <line x1={P} y1={H - P} x2={W - P} y2={H - P} stroke="currentColor" strokeWidth="1.5" className="text-zinc-300 dark:text-zinc-700" />
                <line x1={P} y1={P} x2={P} y2={H - P} stroke="currentColor" strokeWidth="1.5" className="text-zinc-300 dark:text-zinc-700" />

                {target !== 0 && (
                    <g>
                        <line x1={P} y1={getY(target)} x2={W - P} y2={getY(target)} stroke="#f59e0b" strokeWidth="2" strokeDasharray="6 4" />
                        <text x={W - P} y={getY(target) - 6} textAnchor="end" className="text-[10px] font-mono font-bold fill-amber-500">
                            Objectif : {target.toLocaleString('fr-FR')}
                        </text>
                    </g>
                )}

                {activeChart.chart_type === 'bar' ? (
                    pts.map((p, i) => {
                        const slotW = (W - 2 * P) / pts.length;
                        const barW = Math.min(56, Math.max(slotW - 10, 10));
                        const x = getBarX(i) + (slotW - barW) / 2;
                        const val = Number(p.value || 0);
                        const y = getY(val);
                        const barHeight = Math.max(2, Math.abs(yZero - y));
                        const startY = val >= 0 ? y : yZero;
                        const isHov = hoveredPtIndex === i;

                        return (
                            <g
                                key={p.id}
                                className="cursor-pointer"
                                onMouseEnter={() => setHoveredPtIndex(i)}
                                onMouseLeave={() => setHoveredPtIndex(null)}
                            >
                                <rect
                                    x={x}
                                    y={startY}
                                    width={barW}
                                    height={barHeight}
                                    fill={val >= 0 ? (isHov ? '#2563eb' : '#3b82f6') : '#f43f5e'}
                                    rx="4"
                                />
                                {(isHov || pts.length <= 12) && (
                                    <text x={x + barW / 2} y={val >= 0 ? startY - 6 : startY + barHeight + 12} textAnchor="middle" className="text-[10px] font-mono font-bold fill-zinc-600 dark:fill-zinc-300">
                                        {val.toLocaleString('fr-FR')}
                                    </text>
                                )}
                                {i % labelStride === 0 && (
                                    <text x={x + barW / 2} y={H - P + 16} textAnchor="middle" className="text-[10px] font-mono fill-zinc-500">
                                        {String(p.label).slice(0, 10)}
                                    </text>
                                )}
                            </g>
                        );
                    })
                ) : (
                    <>
                        {pts.length > 1 && (
                            <polygon
                                points={`${getX(0)},${yZero} ${pts.map((p, i) => `${getX(i)},${getY(Number(p.value || 0))}`).join(' ')} ${getX(pts.length - 1)},${yZero}`}
                                fill="url(#analyticsAreaGrad)"
                            />
                        )}
                        <polyline
                            points={pts.map((p, i) => `${getX(i)},${getY(Number(p.value || 0))}`).join(' ')}
                            fill="none"
                            stroke="#3b82f6"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                        {activeChart.show_trend && pts.length > 1 && (() => {
                            const n = pts.length;
                            let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
                            pts.forEach((p, i) => {
                                const v = Number(p.value || 0);
                                sumX += i;
                                sumY += v;
                                sumXY += i * v;
                                sumXX += i * i;
                            });
                            const denom = n * sumXX - sumX * sumX;
                            if (denom === 0) return null;
                            const slope = (n * sumXY - sumX * sumY) / denom;
                            const intercept = (sumY - slope * sumX) / n;
                            const y1 = intercept;
                            const y2 = slope * (n - 1) + intercept;
                            return <line x1={getX(0)} y1={getY(y1)} x2={getX(n - 1)} y2={getY(y2)} stroke="#ec4899" strokeWidth="2" strokeDasharray="5 4" opacity="0.65" />;
                        })()}
                        {pts.map((p, i) => {
                            const val = Number(p.value || 0);
                            const cx = getX(i);
                            const cy = getY(val);
                            const isHov = hoveredPtIndex === i;
                            return (
                                <g
                                    key={p.id}
                                    className="cursor-pointer"
                                    onMouseEnter={() => setHoveredPtIndex(i)}
                                    onMouseLeave={() => setHoveredPtIndex(null)}
                                >
                                    <circle cx={cx} cy={cy} r={isHov ? 6 : 4} fill="#ffffff" stroke="#3b82f6" strokeWidth="2.5" />
                                    {(isHov || pts.length <= 10) && (
                                        <text x={cx} y={Math.max(14, cy - 10)} textAnchor="middle" className="text-[10px] font-mono font-bold fill-zinc-700 dark:fill-zinc-200">
                                            {val.toLocaleString('fr-FR')}
                                        </text>
                                    )}
                                    {i % labelStride === 0 && (
                                        <text x={cx} y={H - P + 16} textAnchor="middle" className="text-[10px] font-mono fill-zinc-500">
                                            {String(p.label).slice(0, 10)}
                                        </text>
                                    )}
                                </g>
                            );
                        })}
                    </>
                )}
            </svg>
        );
    };

    if (loading) {
        return <div className="h-full flex items-center justify-center text-zinc-500 font-mono text-xs uppercase tracking-widest">Chargement des analyses...</div>;
    }

    return (
        <div className="flex h-full w-full bg-white dark:bg-[#111113]">
            {/* SIDEBAR GRAPHIQUES */}
            <div className="w-72 bg-zinc-50 dark:bg-[#09090b] border-r border-zinc-200 dark:border-zinc-800 flex flex-col shrink-0">
                <div className="p-3.5 border-b border-zinc-200 dark:border-zinc-800 space-y-2.5">
                    <div className="flex justify-between items-center">
                        <span className="text-[11px] font-mono font-bold text-zinc-500 uppercase tracking-wider">
                            Graphiques ({charts.length})
                        </span>
                        <button onClick={addChart} className="p-1.5 hover:bg-white dark:hover:bg-zinc-900 rounded-lg text-zinc-600 dark:text-zinc-400 transition-colors" title="Nouveau graphique">
                            <Plus size={16} />
                        </button>
                    </div>
                    <div className="relative">
                        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            placeholder="Rechercher un graphique..."
                            className="w-full pl-8 pr-2.5 py-1.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                        />
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
                    {filteredCharts.map((c, index) => (
                        <div
                            key={c.id}
                            onClick={() => setActiveChartId(c.id)}
                            className={`group flex items-center justify-between px-2.5 py-2.5 rounded-xl cursor-pointer text-xs transition-all border ${effectiveActiveId === c.id ? 'bg-white dark:bg-[#141416] border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white font-semibold shadow-sm' : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-900/70'}`}
                        >
                            {!searchQuery.trim() && (
                                <div className="flex flex-col gap-0.5 opacity-30 group-hover:opacity-100 mr-1">
                                    <button onClick={(e) => moveChart(index, 'up', e)} disabled={index === 0} className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-20 p-0.5"><ChevronUp size={11} /></button>
                                    <button onClick={(e) => moveChart(index, 'down', e)} disabled={index === charts.length - 1} className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-20 p-0.5"><ChevronDown size={11} /></button>
                                </div>
                            )}
                            <div className="flex items-center gap-2 truncate flex-1">
                                {c.chart_type === 'pie' ? <PieChart size={13} /> : c.chart_type === 'bar' ? <BarChart2 size={13} /> : <TrendingUp size={13} />}
                                <span className="truncate">{c.title}</span>
                            </div>
                            <button onClick={(e) => deleteChart(c.id, e)} className="opacity-60 sm:opacity-0 group-hover:opacity-100 p-1 text-zinc-400 hover:text-rose-500">
                                <Trash2 size={12} />
                            </button>
                        </div>
                    ))}
                    {filteredCharts.length === 0 && (
                        <p className="text-[11px] font-mono text-zinc-400 text-center py-6">Aucune analyse.</p>
                    )}
                </div>
            </div>

            {/* ZONE CONTENU */}
            <div className="flex-1 flex flex-col relative min-w-0 bg-zinc-50 dark:bg-[#09090b] overflow-y-auto custom-scrollbar">
                {activeChart ? (
                    <div className="p-6 max-w-[1400px] mx-auto w-full flex flex-col gap-5">
                        {/* HEADER CONFIG */}
                        <div className="bg-white dark:bg-[#111113] p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 flex flex-wrap gap-4 items-center justify-between">
                            <input
                                type="text"
                                value={activeChart.title}
                                onChange={e => updateChart(activeChart.id, 'title', e.target.value)}
                                className="text-lg font-bold bg-transparent outline-none text-zinc-900 dark:text-white min-w-[200px] flex-1"
                            />

                            <div className="flex flex-wrap items-center gap-2.5">
                                {saveState !== 'idle' && (
                                    <span className={`text-[10px] font-mono uppercase ${saveState === 'error' ? 'text-rose-500' : saveState === 'saving' ? 'text-zinc-400' : 'text-emerald-500'}`}>
                                        {saveState === 'saving' ? 'Sync...' : saveState === 'error' ? 'Erreur' : 'Synchro OK'}
                                    </span>
                                )}

                                <select
                                    value={activeChart.chart_type}
                                    onChange={e => updateChart(activeChart.id, 'chart_type', e.target.value)}
                                    className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs font-semibold rounded-xl px-3 py-2 outline-none text-zinc-800 dark:text-zinc-200 cursor-pointer"
                                >
                                    <option value="line">Courbe (Ligne)</option>
                                    <option value="bar">Barres (Histogramme)</option>
                                    <option value="pie">Donut (Répartition)</option>
                                </select>

                                <div className="flex items-center gap-1.5 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-1.5">
                                    <Target size={13} className="text-amber-500" />
                                    <input
                                        type="number"
                                        placeholder="Objectif..."
                                        value={activeChart.target_value ?? ''}
                                        onChange={e => {
                                            const val = e.target.value;
                                            const parsed = parseFloat(val);
                                            updateChart(activeChart.id, 'target_value', val === '' || Number.isNaN(parsed) ? null : parsed);
                                        }}
                                        className="bg-transparent w-24 text-xs font-mono outline-none text-zinc-900 dark:text-white"
                                    />
                                </div>

                                {activeChart.chart_type === 'line' && (
                                    <label className="flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-300 cursor-pointer px-2">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(activeChart.show_trend)}
                                            onChange={e => updateChart(activeChart.id, 'show_trend', e.target.checked)}
                                            className="w-4 h-4 accent-zinc-900 dark:accent-white"
                                        />
                                        Tendance
                                    </label>
                                )}

                                <button
                                    onClick={() => duplicateChart(activeChart)}
                                    className="p-2 rounded-xl bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                                    title="Dupliquer ce graphique"
                                >
                                    <Copy size={14} />
                                </button>
                                <button
                                    onClick={exportCSV}
                                    className="p-2 rounded-xl bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                                    title="Exporter en CSV"
                                >
                                    <Download size={14} />
                                </button>
                            </div>
                        </div>

                        {/* KPIs */}
                        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                            <div className="bg-white dark:bg-[#111113] p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800">
                                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Total Cumulé</span>
                                <p className="text-2xl font-black font-mono text-zinc-900 dark:text-white mt-1">{total.toLocaleString('fr-FR')}</p>
                            </div>
                            <div className="bg-white dark:bg-[#111113] p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800">
                                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Moyenne</span>
                                <p className="text-2xl font-black font-mono text-zinc-900 dark:text-white mt-1">{avg.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}</p>
                            </div>
                            <div className="bg-white dark:bg-[#111113] p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800">
                                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Min / Max</span>
                                <p className="text-lg font-black font-mono text-zinc-900 dark:text-white mt-1.5">
                                    {min.toLocaleString('fr-FR')} <span className="text-zinc-400">/</span> {max.toLocaleString('fr-FR')}
                                </p>
                            </div>
                            <div className={`p-4 rounded-2xl border ${trend >= 0 ? 'bg-emerald-50/70 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-900/60' : 'bg-rose-50/70 border-rose-200 dark:bg-rose-950/20 dark:border-rose-900/60'}`}>
                                <span className={`text-[10px] font-mono uppercase tracking-wider ${trend >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>Dernière Évolution</span>
                                <p className={`text-xl font-black font-mono flex items-center gap-1.5 mt-1 ${trend >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                    {trend >= 0 ? <TrendingUp size={17} /> : <TrendingDown size={17} />}
                                    {trend > 0 ? '+' : ''}{trend.toLocaleString('fr-FR')}
                                    {trendPct !== null && <span className="text-[11px] opacity-80">({trendPct > 0 ? '+' : ''}{trendPct.toFixed(0)}%)</span>}
                                </p>
                            </div>
                            <div className="bg-white dark:bg-[#111113] p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800">
                                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Atteinte Objectif</span>
                                <p className={`text-2xl font-black font-mono mt-1 ${targetPct !== null && targetPct >= 100 ? 'text-emerald-500' : 'text-zinc-900 dark:text-white'}`}>
                                    {targetPct !== null ? `${targetPct}%` : '—'}
                                </p>
                            </div>
                        </div>

                        {/* CANVAS SVG */}
                        <div className="bg-white dark:bg-[#111113] p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 min-h-[360px] flex items-center justify-center">
                            {renderSVG()}
                        </div>

                        {/* DONNÉES + IMPORT CSV */}
                        <div className="bg-white dark:bg-[#111113] p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">
                                    Valeurs ({pts.length}) — cliquer pour éditer directement
                                </h3>
                                <button
                                    onClick={() => setShowImport(v => !v)}
                                    className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5"
                                >
                                    <Upload size={13} /> Importer CSV / Texte
                                </button>
                            </div>

                            {showImport && (
                                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 space-y-2">
                                    <p className="text-[11px] font-mono text-zinc-500">Collez une ligne par point : <code>Janvier, 1200</code> ou <code>Produit A; 450</code></p>
                                    <textarea
                                        rows={4}
                                        value={csvText}
                                        onChange={e => setCsvText(e.target.value)}
                                        placeholder={"Janvier, 1200\nFévrier, 1550\nMars, 2100"}
                                        className="w-full p-2.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-mono outline-none text-zinc-900 dark:text-white"
                                    />
                                    <div className="flex justify-end gap-2">
                                        <button onClick={() => setShowImport(false)} className="px-3 py-1.5 text-xs text-zinc-500">Annuler</button>
                                        <button onClick={handleImportCSV} className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-bold flex items-center gap-1"><Check size={13} /> Importer</button>
                                    </div>
                                </div>
                            )}

                            <div className="flex gap-2">
                                <input
                                    type="text"
                                    placeholder="Libellé (ex: Janvier, Produit A...)"
                                    value={newLabel}
                                    onChange={e => setNewLabel(e.target.value)}
                                    onKeyDown={e => e.key === 'Enter' && addDataPoint()}
                                    className="flex-1 px-3.5 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-sm outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                                />
                                <input
                                    type="number"
                                    step="any"
                                    placeholder="Valeur"
                                    value={newVal}
                                    onChange={e => setNewVal(e.target.value)}
                                    onKeyDown={e => e.key === 'Enter' && addDataPoint()}
                                    className="w-32 px-3.5 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-sm font-mono outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                                />
                                <button onClick={addDataPoint} className="px-4 py-2 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-xl text-xs font-bold flex items-center gap-1.5 hover:opacity-90">
                                    <Plus size={15} /> Ajouter
                                </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                {pts.map((p, i) => (
                                    <div key={p.id} className="flex items-center gap-2 px-3 py-2 bg-zinc-50 dark:bg-[#09090b] rounded-xl border border-zinc-200 dark:border-zinc-800 group">
                                        <span className="text-[10px] font-mono text-zinc-400 w-4">{i + 1}</span>
                                        <input
                                            type="text"
                                            value={p.label}
                                            onChange={e => updateDataPoint(p.id, 'label', e.target.value)}
                                            className="flex-1 min-w-0 bg-transparent text-xs font-semibold text-zinc-800 dark:text-zinc-200 outline-none focus:underline"
                                        />
                                        <input
                                            type="number"
                                            step="any"
                                            value={p.value}
                                            onChange={e => updateDataPoint(p.id, 'value', e.target.value)}
                                            className="w-20 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-xs font-mono font-bold text-right text-zinc-900 dark:text-white outline-none"
                                        />
                                        <div className="flex items-center gap-0.5 opacity-60 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                                            {i > 0 && (
                                                <button onClick={() => moveDataPoint(i, -1)} className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white" title="Monter"><ArrowUpDown size={11} /></button>
                                            )}
                                            <button onClick={() => removeDataPoint(p.id)} className="p-1 text-zinc-400 hover:text-rose-500" title="Supprimer"><Trash2 size={13} /></button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="flex-1 flex flex-col items-center justify-center text-zinc-400 h-full p-6 text-center">
                        <LayoutDashboard size={52} className="mb-4 opacity-40" />
                        <p className="text-sm font-medium mb-4">Sélectionnez ou créez un graphique d&apos;analyse</p>
                        <button onClick={addChart} className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-bold flex items-center gap-1.5">
                            <Plus size={14} /> Nouveau graphique
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
