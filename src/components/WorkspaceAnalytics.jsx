import { useState, useEffect, useRef, useMemo } from 'react';
import { supabase } from '../supabaseClient';
import {
    Plus, Trash2, PieChart, BarChart3, TrendingUp, TrendingDown,
    LayoutDashboard, ChevronUp, ChevronDown, Copy, Search,
    Download, Upload, Check, Image as ImageIcon, SlidersHorizontal,
    Palette, ArrowUpDown
} from 'lucide-react';

const PALETTES = {
    institutionnel: {
        label: 'Institutionnel',
        colors: ['#2563eb', '#0f766e', '#d97706', '#dc2626', '#7c3aed', '#0891b2', '#475569'],
    },
    finance: {
        label: 'Finance',
        colors: ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#6366f1', '#14b8a6', '#f97316'],
    },
    monochrome: {
        label: 'Monochrome Brut',
        colors: ['#18181b', '#3f3f46', '#52525b', '#71717a', '#a1a1aa', '#27272a', '#d4d4d8'],
    },
    spectre: {
        label: 'Contraste',
        colors: ['#0284c7', '#16a34a', '#ea580c', '#9333ea', '#e11d48', '#0d9488', '#ca8a04'],
    },
};

const DEFAULT_COLORS = PALETTES.institutionnel.colors;

const DEFAULT_PREFS = {
    unit: '',
    seriesColor: '#2563eb',
    colorMode: 'series', // 'series' | 'per-point'
    pieStyle: 'pie',     // 'pie' (camembert plein) | 'ring' (anneau)
    scaleMode: 'zero',   // 'zero' | 'auto'
    cumulative: false,
    showMovingAvg: false,
    showAvgLine: false,
    showArea: true,
    showValues: false,
    showGrid: true,
    sortMode: 'manual',  // 'manual' | 'desc' | 'asc'
};

const UNIT_PRESETS = ['', '€', 'k€', '%', '$', 'u'];

const makePtId = () => (
    typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `pt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
);

const formatValue = (val, unit = '', maxDigits = 2) => {
    const num = Number(val);
    if (!Number.isFinite(num)) return '0';
    const formatted = num.toLocaleString('fr-FR', { maximumFractionDigits: maxDigits });
    return unit ? `${formatted} ${unit}` : formatted;
};

const formatTick = (val, range) => {
    if (Math.abs(val) >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
    if (Math.abs(val) >= 1000) return `${(val / 1000).toFixed(1)}k`;
    if (range < 5) return Number(val.toFixed(2)).toString();
    return val.toFixed(0);
};

const loadChartPrefs = (chartId) => {
    if (!chartId) return DEFAULT_PREFS;
    try {
        const raw = localStorage.getItem(`alife_chart_prefs_${chartId}`);
        if (!raw) return DEFAULT_PREFS;
        return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
    } catch {
        return DEFAULT_PREFS;
    }
};

const saveChartPrefs = (chartId, prefs) => {
    if (!chartId) return;
    try {
        localStorage.setItem(`alife_chart_prefs_${chartId}`, JSON.stringify(prefs));
    } catch {
        // Ignore storage quota errors
    }
};

export default function WorkspaceAnalytics({ venture }) {
    const [charts, setCharts] = useState([]);
    const [activeChartId, setActiveChartId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saveState, setSaveState] = useState('idle');
    const [searchQuery, setSearchQuery] = useState('');

    // Préférences analytiques par graphique (stockées localement)
    const [prefsByChart, setPrefsByChart] = useState({});
    const [showOptionsBar, setShowOptionsBar] = useState(true);
    const [showPaletteMenu, setShowPaletteMenu] = useState(false);

    // Saisie nouveau point
    const [newLabel, setNewLabel] = useState('');
    const [newVal, setNewVal] = useState('');
    const [newColor, setNewColor] = useState(DEFAULT_COLORS[0]);

    // Import CSV rapide
    const [showImport, setShowImport] = useState(false);
    const [csvText, setCsvText] = useState('');

    // Hover SVG
    const [hoveredPtIndex, setHoveredPtIndex] = useState(null);

    const svgRef = useRef(null);
    const saveTimersRef = useRef({});
    const dirtyPatchesRef = useRef(new Map());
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

            const loadedPrefs = {};
            list.forEach(c => {
                loadedPrefs[c.id] = loadChartPrefs(c.id);
            });
            setPrefsByChart(loadedPrefs);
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

    const activeChart = charts.find(c => c.id === activeChartId) || charts[0] || null;
    const effectiveActiveId = activeChart?.id || null;
    const activePrefs = prefsByChart[effectiveActiveId] || DEFAULT_PREFS;

    useEffect(() => {
        setHoveredPtIndex(null);
        setShowPaletteMenu(false);
        if (effectiveActiveId && !prefsByChart[effectiveActiveId]) {
            setPrefsByChart(prev => ({
                ...prev,
                [effectiveActiveId]: loadChartPrefs(effectiveActiveId),
            }));
        }
    }, [effectiveActiveId]);

    // Propose automatiquement la couleur suivante de la palette lors de la saisie d'un nouveau point
    useEffect(() => {
        const count = activeChart?.data_points?.length || 0;
        setNewColor(DEFAULT_COLORS[count % DEFAULT_COLORS.length]);
    }, [effectiveActiveId, activeChart?.data_points?.length]);

    const updatePref = (key, value) => {
        if (!effectiveActiveId) return;
        setPrefsByChart(prev => {
            const nextChartPrefs = { ...(prev[effectiveActiveId] || DEFAULT_PREFS), [key]: value };
            saveChartPrefs(effectiveActiveId, nextChartPrefs);
            return { ...prev, [effectiveActiveId]: nextChartPrefs };
        });
    };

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
        lastLocalMutationRef.current = Date.now();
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
            const copiedPrefs = loadChartPrefs(chart.id);
            saveChartPrefs(data[0].id, copiedPrefs);
            setPrefsByChart(prev => ({ ...prev, [data[0].id]: copiedPrefs }));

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

        const baseMs = Math.min(...newCharts.map(c => new Date(c.created_at || Date.now()).getTime())) || Date.now();
        const reordered = newCharts.map((c, idx) => ({
            ...c,
            created_at: new Date(baseMs + idx * 1000).toISOString(),
        }));

        setCharts(reordered);
        channelRef.current?.send({ type: 'broadcast', event: 'update', payload: { charts: reordered } });
        await Promise.all(
            reordered.map(c => supabase.from('venture_analytics').update({ created_at: c.created_at }).eq('id', c.id))
        );
    };

    const addDataPoint = () => {
        if (!activeChart || !newLabel.trim() || newVal === '') return;
        const v = parseFloat(newVal);
        if (Number.isNaN(v)) return;
        const pts = [
            ...(activeChart.data_points || []),
            { id: makePtId(), label: newLabel.trim(), value: v, color: newColor },
        ];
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
            return { ...p, [field]: rawValue };
        });
        updateChart(activeChart.id, 'data_points', pts);
    };

    const moveDataPoint = (index, dir) => {
        if (!activeChart) return;
        const pts = [...(activeChart.data_points || [])];
        const targetIdx = index + dir;
        if (targetIdx < 0 || targetIdx >= pts.length) return;
        const [item] = pts.splice(index, 1);
        pts.splice(targetIdx, 0, item);
        updateChart(activeChart.id, 'data_points', pts);
    };

    const removeDataPoint = (ptId) => {
        if (!activeChart) return;
        const pts = (activeChart.data_points || []).filter(p => p.id !== ptId);
        updateChart(activeChart.id, 'data_points', pts);
    };

    const sortPointsPermanently = (desc = true) => {
        if (!activeChart) return;
        const sorted = [...(activeChart.data_points || [])].sort((a, b) =>
            desc ? Number(b.value || 0) - Number(a.value || 0) : Number(a.value || 0) - Number(b.value || 0)
        );
        updateChart(activeChart.id, 'data_points', sorted);
    };

    const applyPaletteToPoints = (paletteKey) => {
        if (!activeChart) return;
        const colors = PALETTES[paletteKey]?.colors || DEFAULT_COLORS;
        const pts = (activeChart.data_points || []).map((p, i) => ({
            ...p,
            color: colors[i % colors.length],
        }));
        updateChart(activeChart.id, 'data_points', pts);
        updatePref('seriesColor', colors[0]);
        if (activeChart.chart_type === 'bar') {
            updatePref('colorMode', 'per-point');
        }
        setShowPaletteMenu(false);
    };

    const clearAllPoints = () => {
        if (!activeChart || (activeChart.data_points || []).length === 0) return;
        if (!window.confirm('Vider toutes les données de ce graphique ?')) return;
        updateChart(activeChart.id, 'data_points', []);
    };

    const handleImportCSV = () => {
        if (!activeChart || !csvText.trim()) return;
        const lines = csvText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        const imported = [];
        const baseLen = activeChart.data_points?.length || 0;

        lines.forEach((line, idx) => {
            const parts = /[;\t]/.test(line)
                ? line.split(/[;\t]/).map(s => s.trim())
                : line.split(',').map(s => s.trim());
            if (parts.length >= 2) {
                const cleanNum = parts[1].replace(/[€$%\s]/g, '').replace(',', '.');
                const val = parseFloat(cleanNum);
                if (!Number.isNaN(val) && parts[0]) {
                    imported.push({
                        id: makePtId(),
                        label: parts[0],
                        value: val,
                        color: DEFAULT_COLORS[(baseLen + imported.length) % DEFAULT_COLORS.length],
                    });
                } else if (idx === 0) {
                    // Ignore en-tête éventuel ("Libelle;Valeur")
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
        const rows = [
            'Libelle;Valeur;Couleur',
            ...(activeChart.data_points || []).map((p, i) => `${p.label};${p.value};${p.color || DEFAULT_COLORS[i % DEFAULT_COLORS.length]}`),
        ];
        const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(activeChart.title || 'analyse').replace(/[^a-z0-9-_]/gi, '_')}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const exportPNG = () => {
        if (!svgRef.current || !activeChart) return;
        const svgEl = svgRef.current;
        const isDark = document.documentElement.classList.contains('dark');
        const bgColor = isDark ? '#111113' : '#ffffff';
        const textColor = isDark ? '#e4e4e7' : '#27272a';
        const axisColor = isDark ? '#3f3f46' : '#d4d4d8';
        const gridColor = isDark ? '#27272a' : '#e4e4e7';

        const clone = svgEl.cloneNode(true);
        const vb = (clone.getAttribute('viewBox') || '0 0 820 340').split(' ').map(Number);
        const width = vb[2] || 820;
        const height = vb[3] || 340;
        clone.setAttribute('width', String(width * 2));
        clone.setAttribute('height', String(height * 2));

        // Résout les styles Tailwind pour que le PNG autonome reste parfaitement lisible
        clone.querySelectorAll('text').forEach(el => {
            const cls = el.getAttribute('class') || '';
            const hasExplicitWhite = /(^|\s)fill-white(\s|$)/.test(cls);
            if (hasExplicitWhite || (isDark && cls.includes('dark:fill-white'))) {
                el.setAttribute('fill', '#ffffff');
            } else if (cls.includes('fill-amber')) {
                el.setAttribute('fill', '#f59e0b');
            } else if (cls.includes('fill-zinc-400') || cls.includes('fill-zinc-500')) {
                el.setAttribute('fill', '#71717a');
            } else if (!el.getAttribute('fill') || el.getAttribute('fill') === 'currentColor') {
                el.setAttribute('fill', textColor);
            }
            el.setAttribute('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace');
        });
        clone.querySelectorAll('line').forEach(el => {
            if (el.getAttribute('stroke') === 'currentColor') {
                const dashed = el.getAttribute('stroke-dasharray');
                el.setAttribute('stroke', dashed ? gridColor : axisColor);
            }
        });

        const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        bgRect.setAttribute('x', '0');
        bgRect.setAttribute('y', '0');
        bgRect.setAttribute('width', String(width));
        bgRect.setAttribute('height', String(height));
        bgRect.setAttribute('fill', bgColor);
        clone.insertBefore(bgRect, clone.firstChild);

        const serializer = new XMLSerializer();
        const svgStr = serializer.serializeToString(clone);
        const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);

        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = width * 2;
            canvas.height = height * 2;
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.fillStyle = bgColor;
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, 0, 0);
                const pngUrl = canvas.toDataURL('image/png');
                const a = document.createElement('a');
                a.href = pngUrl;
                a.download = `${(activeChart.title || 'graphique').replace(/[^a-z0-9-_]/gi, '_')}.png`;
                a.click();
            }
            URL.revokeObjectURL(url);
        };
        img.src = url;
    };

    const filteredCharts = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return charts;
        return charts.filter(c => (c.title || '').toLowerCase().includes(q));
    }, [charts, searchQuery]);

    const rawPts = activeChart?.data_points || [];

    // Série affichée selon tri + mode cumulé
    const displayPts = useMemo(() => {
        if (!activeChart) return [];
        const withIdx = rawPts.map((p, idx) => ({
            ...p,
            numVal: Number(p.value || 0),
            resolvedColor: p.color || DEFAULT_COLORS[idx % DEFAULT_COLORS.length],
            sourceIndex: idx,
        }));

        if (activePrefs.sortMode === 'desc') {
            withIdx.sort((a, b) => b.numVal - a.numVal);
        } else if (activePrefs.sortMode === 'asc') {
            withIdx.sort((a, b) => a.numVal - b.numVal);
        }

        if (activePrefs.cumulative && activeChart.chart_type !== 'pie') {
            let running = 0;
            return withIdx.map(p => {
                running += p.numVal;
                return { ...p, displayVal: running };
            });
        }
        return withIdx.map(p => ({ ...p, displayVal: p.numVal }));
    }, [rawPts, activeChart?.chart_type, activePrefs.sortMode, activePrefs.cumulative]);

    // Métriques statistiques sur la série affichée (ou source)
    const stats = useMemo(() => {
        const vals = displayPts.map(p => p.displayVal);
        const n = vals.length;
        if (n === 0) {
            return { total: 0, avg: 0, median: 0, min: 0, max: 0, stdDev: 0, trend: 0, trendPct: null, overallPct: null, regSlope: null, lastVal: 0 };
        }
        const rawTotal = rawPts.reduce((s, p) => s + Number(p.value || 0), 0);
        const total = activePrefs.cumulative && activeChart?.chart_type !== 'pie' ? vals[n - 1] : rawTotal;
        const avg = vals.reduce((s, v) => s + v, 0) / n;
        const sorted = [...vals].sort((a, b) => a - b);
        const median = n % 2 === 1 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
        const min = sorted[0];
        const max = sorted[n - 1];
        const variance = vals.reduce((s, v) => s + (v - avg) ** 2, 0) / n;
        const stdDev = Math.sqrt(variance);

        const prevVal = n > 1 ? vals[n - 2] : 0;
        const lastVal = vals[n - 1];
        const firstVal = vals[0];
        const trend = n > 1 ? lastVal - prevVal : 0;
        const trendPct = n > 1 && prevVal !== 0 ? (trend / Math.abs(prevVal)) * 100 : null;
        const overallPct = n > 1 && firstVal !== 0 ? ((lastVal - firstVal) / Math.abs(firstVal)) * 100 : null;

        let regSlope = null;
        if (n > 1) {
            let sx = 0, sy = 0, sxy = 0, sxx = 0;
            vals.forEach((v, i) => {
                sx += i;
                sy += v;
                sxy += i * v;
                sxx += i * i;
            });
            const denom = n * sxx - sx * sx;
            if (denom !== 0) regSlope = (n * sxy - sx * sy) / denom;
        }

        return { total, avg, median, min, max, stdDev, trend, trendPct, overallPct, regSlope, lastVal };
    }, [displayPts, rawPts, activePrefs.cumulative, activeChart?.chart_type]);

    const rawTarget = Number(activeChart?.target_value);
    const hasValidTarget =
        activeChart?.target_value !== null &&
        activeChart?.target_value !== undefined &&
        activeChart?.target_value !== '' &&
        Number.isFinite(rawTarget);
    const hasPositiveTarget = hasValidTarget && rawTarget > 0;
    const targetPct = hasPositiveTarget && displayPts.length > 0
        ? Math.round((stats.lastVal / rawTarget) * 100)
        : null;
    const targetGap = hasValidTarget && displayPts.length > 0 ? stats.lastVal - rawTarget : null;

    const unit = activePrefs.unit;

    const renderSVG = () => {
        if (!activeChart || displayPts.length === 0) {
            return (
                <div className="flex-1 flex flex-col items-center justify-center text-zinc-400 text-xs font-mono uppercase py-16">
                    Ajoutez des valeurs ci-dessous pour générer le graphique
                </div>
            );
        }

        if (activeChart.chart_type === 'pie') {
            const absTotal = displayPts.reduce((sum, p) => sum + Math.abs(p.displayVal), 0);
            if (absTotal === 0) {
                return <div className="flex-1 flex items-center justify-center text-zinc-400 text-xs font-mono">Somme nulle (aucune part affichable)</div>;
            }

            let startAngle = 0;
            const cx = 190;
            const cy = 165;
            const outerR = 132;
            const isRing = activePrefs.pieStyle === 'ring';
            const innerR = isRing ? 68 : 0;
            const nonZeroCount = displayPts.filter(p => Math.abs(p.displayVal) > 0).length;

            return (
                <div className="flex flex-col md:flex-row items-center w-full h-full gap-8">
                    <svg ref={svgRef} viewBox="0 0 380 330" className="w-full md:w-1/2 max-h-[330px] overflow-visible">
                        {displayPts.map((p, i) => {
                            const val = Math.abs(p.displayVal);
                            if (val === 0) return null;
                            const angle = (val / absTotal) * Math.PI * 2;
                            const endAngle = startAngle + angle;
                            const midAngle = startAngle + angle / 2;
                            const r = hoveredPtIndex === i ? outerR + 6 : outerR;
                            const sharePct = (val / absTotal) * 100;

                            let shape;
                            if (nonZeroCount === 1 || angle >= Math.PI * 2 * 0.999) {
                                const dFull = isRing
                                    ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r} M ${cx} ${cy - innerR} A ${innerR} ${innerR} 0 1 0 ${cx} ${cy + innerR} A ${innerR} ${innerR} 0 1 0 ${cx} ${cy - innerR}`
                                    : null;
                                shape = isRing ? (
                                    <path
                                        d={dFull}
                                        fill={p.resolvedColor}
                                        opacity={hoveredPtIndex !== null && hoveredPtIndex !== i ? 0.45 : 1}
                                        className="transition-all duration-150 cursor-pointer"
                                        onMouseEnter={() => setHoveredPtIndex(i)}
                                        onMouseLeave={() => setHoveredPtIndex(null)}
                                    />
                                ) : (
                                    <circle
                                        cx={cx}
                                        cy={cy}
                                        r={r}
                                        fill={p.resolvedColor}
                                        opacity={hoveredPtIndex !== null && hoveredPtIndex !== i ? 0.45 : 1}
                                        className="transition-all duration-150 cursor-pointer"
                                        onMouseEnter={() => setHoveredPtIndex(i)}
                                        onMouseLeave={() => setHoveredPtIndex(null)}
                                    />
                                );
                            } else {
                                const x1 = cx + r * Math.cos(startAngle - Math.PI / 2);
                                const y1 = cy + r * Math.sin(startAngle - Math.PI / 2);
                                const x2 = cx + r * Math.cos(endAngle - Math.PI / 2);
                                const y2 = cy + r * Math.sin(endAngle - Math.PI / 2);
                                const largeArc = angle > Math.PI ? 1 : 0;

                                let d;
                                if (isRing) {
                                    const ix1 = cx + innerR * Math.cos(endAngle - Math.PI / 2);
                                    const iy1 = cy + innerR * Math.sin(endAngle - Math.PI / 2);
                                    const ix2 = cx + innerR * Math.cos(startAngle - Math.PI / 2);
                                    const iy2 = cy + innerR * Math.sin(startAngle - Math.PI / 2);
                                    d = `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} L ${ix1} ${iy1} A ${innerR} ${innerR} 0 ${largeArc} 0 ${ix2} ${iy2} Z`;
                                } else {
                                    d = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
                                }

                                shape = (
                                    <path
                                        d={d}
                                        fill={p.resolvedColor}
                                        stroke="#111113"
                                        strokeOpacity="0.18"
                                        strokeWidth="1.5"
                                        opacity={hoveredPtIndex !== null && hoveredPtIndex !== i ? 0.45 : 1}
                                        className="transition-all duration-150 cursor-pointer"
                                        onMouseEnter={() => setHoveredPtIndex(i)}
                                        onMouseLeave={() => setHoveredPtIndex(null)}
                                    />
                                );
                            }

                            const labelR = isRing ? (outerR + innerR) / 2 : outerR * 0.64;
                            const lx = cx + labelR * Math.cos(midAngle - Math.PI / 2);
                            const ly = cy + labelR * Math.sin(midAngle - Math.PI / 2);

                            startAngle += angle;
                            return (
                                <g key={p.id}>
                                    {shape}
                                    {(activePrefs.showValues || hoveredPtIndex === i) && sharePct >= 5 && (
                                        <text
                                            x={lx}
                                            y={ly + 4}
                                            textAnchor="middle"
                                            className="text-[10px] font-mono font-bold fill-white pointer-events-none"
                                            stroke="rgba(0,0,0,0.55)"
                                            strokeWidth="2.5"
                                            paintOrder="stroke"
                                        >
                                            {sharePct.toFixed(0)}%
                                        </text>
                                    )}
                                </g>
                            );
                        })}

                        {isRing && (
                            <>
                                <text x={cx} y={cy - 4} textAnchor="middle" className="text-[10px] font-mono uppercase fill-zinc-400">
                                    {hoveredPtIndex !== null ? displayPts[hoveredPtIndex]?.label : 'TOTAL'}
                                </text>
                                <text x={cx} y={cy + 16} textAnchor="middle" className="text-sm font-mono font-bold fill-zinc-900 dark:fill-white">
                                    {formatValue(hoveredPtIndex !== null ? displayPts[hoveredPtIndex]?.displayVal : stats.total, unit)}
                                </text>
                            </>
                        )}
                    </svg>

                    {/* Légende camembert avec sélecteur de couleur direct par secteur */}
                    <div className="w-full md:w-1/2 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar space-y-1.5">
                        {displayPts.map((p, i) => {
                            const share = ((Math.abs(p.displayVal) / absTotal) * 100).toFixed(1);
                            return (
                                <div
                                    key={p.id}
                                    onMouseEnter={() => setHoveredPtIndex(i)}
                                    onMouseLeave={() => setHoveredPtIndex(null)}
                                    className={`flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg border transition-colors ${hoveredPtIndex === i ? 'bg-zinc-100 dark:bg-zinc-900 border-zinc-400 dark:border-zinc-600' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800'}`}
                                >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <input
                                            type="color"
                                            value={p.resolvedColor}
                                            onChange={e => updateDataPoint(p.id, 'color', e.target.value)}
                                            title="Changer la couleur de ce secteur"
                                            className="w-5 h-5 p-0 border border-zinc-300 dark:border-zinc-700 rounded cursor-pointer bg-transparent shrink-0 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch]:rounded-[3px]"
                                        />
                                        <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 truncate">{p.label}</span>
                                    </div>
                                    <div className="flex items-center gap-3 font-mono text-xs shrink-0">
                                        <span className="font-bold text-zinc-900 dark:text-white">{formatValue(p.displayVal, unit)}</span>
                                        <span className="text-[10px] text-zinc-500 w-12 text-right">{share}%</span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            );
        }

        // COURBE & HISTOGRAMME
        const W = 820;
        const H = 340;
        const P = 58;

        const target = hasValidTarget ? rawTarget : 0;
        const valsOnly = displayPts.map(p => p.displayVal);
        const allForBounds = hasValidTarget ? [...valsOnly, target] : valsOnly;

        let graphMin, graphMax;
        if (activePrefs.scaleMode === 'auto' && allForBounds.length > 0) {
            const rawMin = Math.min(...allForBounds);
            const rawMax = Math.max(...allForBounds);
            const span = rawMax - rawMin || Math.abs(rawMax) * 0.2 || 1;
            graphMin = rawMin - span * 0.12;
            graphMax = rawMax + span * 0.12;
        } else {
            const dataMin = Math.min(...allForBounds, 0);
            const dataMax = Math.max(...allForBounds, 0);
            graphMin = dataMin < 0 ? dataMin * 1.12 : 0;
            graphMax = dataMax > 0 ? dataMax * 1.12 : 0;
        }
        const range = graphMax - graphMin || 1;

        const getX = (i) => (displayPts.length === 1 ? W / 2 : P + (i * (W - 2 * P)) / (displayPts.length - 1));
        const getBarX = (i) => P + (i * (W - 2 * P)) / displayPts.length;
        const getY = (val) => (H - P) - ((val - graphMin) / range) * (H - 2 * P);
        const yZero = Math.min(H - P, Math.max(P, getY(0)));

        const gridLines = [];
        const step = range / 4;
        for (let i = 0; i <= 4; i++) {
            const val = graphMin + step * i;
            gridLines.push({ val, y: getY(val) });
        }

        const labelStride = displayPts.length > 10 ? Math.ceil(displayPts.length / 8) : 1;
        const seriesColor = activePrefs.seriesColor || DEFAULT_COLORS[0];

        // Calcul moyenne mobile 3 périodes
        const movingAvgPts = activePrefs.showMovingAvg && displayPts.length >= 3
            ? displayPts.map((_, i) => {
                const start = Math.max(0, i - 2);
                const slice = displayPts.slice(start, i + 1);
                return slice.reduce((s, item) => s + item.displayVal, 0) / slice.length;
            })
            : null;

        const hoveredPt = hoveredPtIndex !== null ? displayPts[hoveredPtIndex] : null;
        const hoveredX = hoveredPtIndex !== null
            ? (activeChart.chart_type === 'bar'
                ? getBarX(hoveredPtIndex) + ((W - 2 * P) / displayPts.length) / 2
                : getX(hoveredPtIndex))
            : null;

        return (
            <div className="w-full flex flex-col gap-3">
                {/* Légende analytique */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-zinc-500 border-b border-zinc-200 dark:border-zinc-800 pb-2">
                    <div className="flex flex-wrap items-center gap-4">
                        <span className="flex items-center gap-1.5 text-zinc-800 dark:text-zinc-200 font-bold">
                            <span className="w-3 h-1.5 inline-block" style={{ backgroundColor: seriesColor }} />
                            {activePrefs.cumulative ? 'Série cumulée' : 'Série'}
                        </span>
                        {activeChart.chart_type === 'line' && activeChart.show_trend && stats.regSlope !== null && (
                            <span className="flex items-center gap-1.5 text-rose-500">
                                <span className="w-3 h-0 border-t-2 border-dashed border-rose-500 inline-block" />
                                Tendance ({stats.regSlope >= 0 ? '+' : ''}{formatValue(stats.regSlope, unit, 1)}/pt)
                            </span>
                        )}
                        {activeChart.chart_type === 'line' && movingAvgPts && (
                            <span className="flex items-center gap-1.5 text-amber-500">
                                <span className="w-3 h-0.5 bg-amber-500 inline-block" />
                                Moy. mobile (3)
                            </span>
                        )}
                        {activePrefs.showAvgLine && (
                            <span className="flex items-center gap-1.5 text-cyan-500">
                                <span className="w-3 h-0 border-t border-dashed border-cyan-500 inline-block" />
                                Moyenne ({formatValue(stats.avg, unit, 1)})
                            </span>
                        )}
                        {hasValidTarget && (
                            <span className="flex items-center gap-1.5 text-amber-500">
                                <span className="w-3 h-0 border-t-2 border-dashed border-amber-500 inline-block" />
                                Objectif ({formatValue(rawTarget, unit)})
                            </span>
                        )}
                    </div>

                    {hoveredPt && (
                        <div className="flex items-center gap-3 text-zinc-900 dark:text-white font-bold">
                            <span>{hoveredPt.label} : {formatValue(hoveredPt.displayVal, unit)}</span>
                            <span className="text-zinc-400">
                                (Moy {hoveredPt.displayVal >= stats.avg ? '+' : ''}{formatValue(hoveredPt.displayVal - stats.avg, unit, 1)})
                            </span>
                        </div>
                    )}
                </div>

                <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="w-full h-full max-h-[340px] overflow-visible" preserveAspectRatio="xMidYMid meet">
                    <defs>
                        <linearGradient id={`areaGrad_${effectiveActiveId}`} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={seriesColor} stopOpacity="0.24" />
                            <stop offset="100%" stopColor={seriesColor} stopOpacity="0.01" />
                        </linearGradient>
                    </defs>

                    {activePrefs.showGrid && gridLines.map((line, i) => (
                        <g key={i}>
                            <line x1={P} y1={line.y} x2={W - P} y2={line.y} stroke="currentColor" strokeWidth="1" strokeDasharray="3 4" className="text-zinc-200 dark:text-zinc-800" />
                            <text x={P - 10} y={line.y + 4} textAnchor="end" className="text-[10px] font-mono fill-zinc-400">
                                {formatTick(line.val, range)}{unit === '%' ? '%' : ''}
                            </text>
                        </g>
                    ))}

                    {graphMin < 0 && graphMax > 0 && (
                        <line x1={P} y1={yZero} x2={W - P} y2={yZero} stroke="currentColor" strokeWidth="1.5" className="text-zinc-400 dark:text-zinc-600" />
                    )}

                    <line x1={P} y1={H - P} x2={W - P} y2={H - P} stroke="currentColor" strokeWidth="1.5" className="text-zinc-300 dark:text-zinc-700" />
                    <line x1={P} y1={P} x2={P} y2={H - P} stroke="currentColor" strokeWidth="1.5" className="text-zinc-300 dark:text-zinc-700" />

                    {/* Réticule de survol */}
                    {hoveredX !== null && (
                        <line x1={hoveredX} y1={P} x2={hoveredX} y2={H - P} stroke="currentColor" strokeWidth="1" strokeDasharray="2 3" className="text-zinc-400 dark:text-zinc-500" />
                    )}

                    {/* Ligne moyenne globale */}
                    {activePrefs.showAvgLine && (
                        <line x1={P} y1={getY(stats.avg)} x2={W - P} y2={getY(stats.avg)} stroke="#06b6d4" strokeWidth="1.5" strokeDasharray="4 4" />
                    )}

                    {/* Ligne objectif */}
                    {hasValidTarget && (
                        <g>
                            <line x1={P} y1={getY(rawTarget)} x2={W - P} y2={getY(rawTarget)} stroke="#f59e0b" strokeWidth="2" strokeDasharray="6 4" />
                            <text x={W - P} y={Math.max(P + 10, getY(rawTarget) - 6)} textAnchor="end" className="text-[10px] font-mono font-bold fill-amber-500">
                                OBJ : {formatValue(rawTarget, unit)}
                            </text>
                        </g>
                    )}

                    {activeChart.chart_type === 'bar' ? (
                        displayPts.map((p, i) => {
                            const slotW = (W - 2 * P) / displayPts.length;
                            const barW = Math.min(56, Math.max(slotW - 10, 10));
                            const x = getBarX(i) + (slotW - barW) / 2;
                            const val = p.displayVal;
                            const y = getY(val);
                            const barHeight = Math.max(2, Math.abs(yZero - y));
                            const startY = val >= 0 ? y : yZero;
                            const isHov = hoveredPtIndex === i;
                            const barColor = activePrefs.colorMode === 'per-point'
                                ? p.resolvedColor
                                : (val >= 0 ? seriesColor : '#e11d48');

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
                                        fill={barColor}
                                        opacity={hoveredPtIndex !== null && !isHov ? 0.5 : 1}
                                        rx="2"
                                    />
                                    {(isHov || activePrefs.showValues) && (
                                        <text x={x + barW / 2} y={val >= 0 ? startY - 6 : startY + barHeight + 12} textAnchor="middle" className="text-[10px] font-mono font-bold fill-zinc-700 dark:fill-zinc-200">
                                            {formatValue(val, unit)}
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
                            {activePrefs.showArea && displayPts.length > 1 && (
                                <polygon
                                    points={`${getX(0)},${yZero} ${displayPts.map((p, i) => `${getX(i)},${getY(p.displayVal)}`).join(' ')} ${getX(displayPts.length - 1)},${yZero}`}
                                    fill={`url(#areaGrad_${effectiveActiveId})`}
                                />
                            )}
                            <polyline
                                points={displayPts.map((p, i) => `${getX(i)},${getY(p.displayVal)}`).join(' ')}
                                fill="none"
                                stroke={seriesColor}
                                strokeWidth="2.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            />
                            {movingAvgPts && (
                                <polyline
                                    points={movingAvgPts.map((v, i) => `${getX(i)},${getY(v)}`).join(' ')}
                                    fill="none"
                                    stroke="#f59e0b"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                />
                            )}
                            {activeChart.show_trend && displayPts.length > 1 && stats.regSlope !== null && (() => {
                                const n = displayPts.length;
                                const intercept = stats.avg - stats.regSlope * ((n - 1) / 2);
                                const y1 = intercept;
                                const y2 = stats.regSlope * (n - 1) + intercept;
                                return <line x1={getX(0)} y1={getY(y1)} x2={getX(n - 1)} y2={getY(y2)} stroke="#e11d48" strokeWidth="1.75" strokeDasharray="5 4" opacity="0.75" />;
                            })()}
                            {displayPts.map((p, i) => {
                                const val = p.displayVal;
                                const cx = getX(i);
                                const cy = getY(val);
                                const isHov = hoveredPtIndex === i;
                                const ptColor = activePrefs.colorMode === 'per-point' ? p.resolvedColor : seriesColor;
                                return (
                                    <g
                                        key={p.id}
                                        className="cursor-pointer"
                                        onMouseEnter={() => setHoveredPtIndex(i)}
                                        onMouseLeave={() => setHoveredPtIndex(null)}
                                    >
                                        <circle cx={cx} cy={cy} r={isHov ? 6 : 4} fill="#ffffff" stroke={ptColor} strokeWidth="2.5" />
                                        {(isHov || activePrefs.showValues) && (
                                            <text x={cx} y={Math.max(14, cy - 10)} textAnchor="middle" className="text-[10px] font-mono font-bold fill-zinc-700 dark:fill-zinc-200">
                                                {formatValue(val, unit)}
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
            </div>
        );
    };

    if (loading) {
        return <div className="h-full flex items-center justify-center text-zinc-500 font-mono text-xs uppercase tracking-widest">Chargement des analyses...</div>;
    }

    const totalRawSum = rawPts.reduce((s, p) => s + Math.abs(Number(p.value || 0)), 0);

    return (
        <div className="flex h-full w-full bg-white dark:bg-[#111113]">
            {/* SIDEBAR GRAPHIQUES */}
            <div className="w-72 bg-zinc-50 dark:bg-[#09090b] border-r border-zinc-200 dark:border-zinc-800 flex flex-col shrink-0">
                <div className="p-3.5 border-b border-zinc-200 dark:border-zinc-800 space-y-2.5">
                    <div className="flex justify-between items-center">
                        <span className="text-[11px] font-mono font-bold text-zinc-500 uppercase tracking-wider">
                            Analyses ({charts.length})
                        </span>
                        <button onClick={addChart} className="p-1.5 hover:bg-white dark:hover:bg-zinc-900 rounded-lg text-zinc-600 dark:text-zinc-400 transition-colors" title="Nouvelle analyse">
                            <Plus size={16} />
                        </button>
                    </div>
                    <div className="relative">
                        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            placeholder="Filtrer..."
                            className="w-full pl-8 pr-2.5 py-1.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                        />
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
                    {filteredCharts.map((c, index) => (
                        <div
                            key={c.id}
                            onClick={() => setActiveChartId(c.id)}
                            className={`group flex items-center justify-between px-2.5 py-2.5 rounded-lg cursor-pointer text-xs transition-all border ${effectiveActiveId === c.id ? 'bg-white dark:bg-[#141416] border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-white font-semibold' : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-900/70'}`}
                        >
                            {!searchQuery.trim() && (
                                <div className="flex flex-col gap-0.5 opacity-30 group-hover:opacity-100 mr-1">
                                    <button onClick={(e) => moveChart(index, 'up', e)} disabled={index === 0} className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-20 p-0.5"><ChevronUp size={11} /></button>
                                    <button onClick={(e) => moveChart(index, 'down', e)} disabled={index === charts.length - 1} className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-20 p-0.5"><ChevronDown size={11} /></button>
                                </div>
                            )}
                            <div className="flex items-center gap-2 truncate flex-1">
                                {c.chart_type === 'pie' ? <PieChart size={13} /> : c.chart_type === 'bar' ? <BarChart3 size={13} /> : <TrendingUp size={13} />}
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
                    <div className="p-6 max-w-[1440px] mx-auto w-full flex flex-col gap-4">
                        {/* BARRE PRINCIPALE */}
                        <div className="bg-white dark:bg-[#111113] px-5 py-4 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-3">
                            <div className="flex flex-wrap gap-3 items-center justify-between">
                                <input
                                    type="text"
                                    value={activeChart.title}
                                    onChange={e => updateChart(activeChart.id, 'title', e.target.value)}
                                    className="text-lg font-bold tracking-tight bg-transparent outline-none text-zinc-900 dark:text-white min-w-[200px] flex-1"
                                />

                                <div className="flex flex-wrap items-center gap-2">
                                    {saveState !== 'idle' && (
                                        <span className={`text-[10px] font-mono uppercase tracking-wider px-2 py-1 rounded border ${saveState === 'error' ? 'text-rose-500 border-rose-500/30' : saveState === 'saving' ? 'text-zinc-400 border-zinc-700' : 'text-emerald-500 border-emerald-500/30'}`}>
                                            {saveState === 'saving' ? 'SYNC...' : saveState === 'error' ? 'ERREUR' : 'SYNC OK'}
                                        </span>
                                    )}

                                    {/* Sélecteur de type sérieux et brut */}
                                    <div className="flex items-center bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg p-0.5">
                                        {[
                                            { id: 'line', label: 'Courbe', icon: TrendingUp },
                                            { id: 'bar', label: 'Histogramme', icon: BarChart3 },
                                            { id: 'pie', label: 'Camembert', icon: PieChart },
                                        ].map(t => (
                                            <button
                                                key={t.id}
                                                onClick={() => updateChart(activeChart.id, 'chart_type', t.id)}
                                                className={`px-2.5 py-1.5 rounded-md text-[11px] font-mono font-bold flex items-center gap-1.5 transition-colors ${activeChart.chart_type === t.id ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'}`}
                                            >
                                                <t.icon size={12} /> {t.label}
                                            </button>
                                        ))}
                                    </div>

                                    {/* Champ Objectif sans icône gadget */}
                                    <div className="flex items-center bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
                                        <span className="px-2 py-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 bg-zinc-100 dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800">
                                            OBJ
                                        </span>
                                        <input
                                            type="number"
                                            step="any"
                                            placeholder="Seuil..."
                                            value={activeChart.target_value ?? ''}
                                            onChange={e => {
                                                const val = e.target.value;
                                                const parsed = parseFloat(val);
                                                updateChart(activeChart.id, 'target_value', val === '' || Number.isNaN(parsed) ? null : parsed);
                                            }}
                                            className="bg-transparent w-24 px-2.5 py-1.5 text-xs font-mono outline-none text-zinc-900 dark:text-white"
                                        />
                                    </div>

                                    <button
                                        onClick={() => setShowOptionsBar(v => !v)}
                                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-mono font-bold flex items-center gap-1.5 transition-colors ${showOptionsBar ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                        title="Options d'analyse avancées"
                                    >
                                        <SlidersHorizontal size={13} /> Options
                                    </button>

                                    <button onClick={() => duplicateChart(activeChart)} className="p-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white" title="Dupliquer">
                                        <Copy size={14} />
                                    </button>
                                    <button onClick={exportPNG} className="p-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white" title="Exporter en image PNG">
                                        <ImageIcon size={14} />
                                    </button>
                                    <button onClick={exportCSV} className="p-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white" title="Exporter en CSV">
                                        <Download size={14} />
                                    </button>
                                </div>
                            </div>

                            {/* BARRE D'OPTIONS ANALYTIQUES AVANCÉES */}
                            {showOptionsBar && (
                                <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center gap-3 text-[11px] font-mono">
                                    {/* Unité */}
                                    <div className="flex items-center gap-1 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1">
                                        <span className="text-zinc-400 uppercase mr-1">Unité:</span>
                                        {UNIT_PRESETS.map(u => (
                                            <button
                                                key={u || 'none'}
                                                onClick={() => updatePref('unit', u)}
                                                className={`px-1.5 py-0.5 rounded font-bold ${unit === u ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                            >
                                                {u || '—'}
                                            </button>
                                        ))}
                                    </div>

                                    {/* Tri visuel */}
                                    <div className="flex items-center gap-1 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1">
                                        <span className="text-zinc-400 uppercase mr-1">Tri:</span>
                                        {[
                                            { id: 'manual', label: 'Manuel' },
                                            { id: 'desc', label: 'Décroissant ↓' },
                                            { id: 'asc', label: 'Croissant ↑' },
                                        ].map(s => (
                                            <button
                                                key={s.id}
                                                onClick={() => updatePref('sortMode', s.id)}
                                                className={`px-1.5 py-0.5 rounded font-bold ${activePrefs.sortMode === s.id ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                            >
                                                {s.label}
                                            </button>
                                        ))}
                                    </div>

                                    {/* Options spécifiques Courbe / Histogramme */}
                                    {activeChart.chart_type !== 'pie' && (
                                        <>
                                            <div className="flex items-center gap-1 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1">
                                                <span className="text-zinc-400 uppercase mr-1">Échelle Y:</span>
                                                <button
                                                    onClick={() => updatePref('scaleMode', 'zero')}
                                                    className={`px-1.5 py-0.5 rounded font-bold ${activePrefs.scaleMode === 'zero' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500'}`}
                                                >
                                                    Zéro
                                                </button>
                                                <button
                                                    onClick={() => updatePref('scaleMode', 'auto')}
                                                    className={`px-1.5 py-0.5 rounded font-bold ${activePrefs.scaleMode === 'auto' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500'}`}
                                                >
                                                    Ajustée
                                                </button>
                                            </div>

                                            <button
                                                onClick={() => updatePref('cumulative', !activePrefs.cumulative)}
                                                className={`px-2.5 py-1 rounded-lg border font-bold ${activePrefs.cumulative ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                                            >
                                                Σ Cumulé
                                            </button>

                                            <button
                                                onClick={() => updatePref('showAvgLine', !activePrefs.showAvgLine)}
                                                className={`px-2.5 py-1 rounded-lg border font-bold ${activePrefs.showAvgLine ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                                            >
                                                Moyenne
                                            </button>

                                            {activeChart.chart_type === 'line' && (
                                                <>
                                                    <button
                                                        onClick={() => updateChart(activeChart.id, 'show_trend', !activeChart.show_trend)}
                                                        className={`px-2.5 py-1 rounded-lg border font-bold ${activeChart.show_trend ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                                                    >
                                                        Régression
                                                    </button>
                                                    <button
                                                        onClick={() => updatePref('showMovingAvg', !activePrefs.showMovingAvg)}
                                                        className={`px-2.5 py-1 rounded-lg border font-bold ${activePrefs.showMovingAvg ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                                                    >
                                                        MM3
                                                    </button>
                                                    <button
                                                        onClick={() => updatePref('showArea', !activePrefs.showArea)}
                                                        className={`px-2.5 py-1 rounded-lg border font-bold ${activePrefs.showArea ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                                                    >
                                                        Aire
                                                    </button>
                                                </>
                                            )}

                                            {/* Choix couleur série vs par point */}
                                            <div className="flex items-center gap-1.5 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1">
                                                <input
                                                    type="color"
                                                    value={activePrefs.seriesColor}
                                                    onChange={e => updatePref('seriesColor', e.target.value)}
                                                    title="Couleur principale de la série"
                                                    className="w-4 h-4 p-0 border-none cursor-pointer bg-transparent [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch]:rounded-[2px]"
                                                />
                                                <button
                                                    onClick={() => updatePref('colorMode', activePrefs.colorMode === 'per-point' ? 'series' : 'per-point')}
                                                    className={`px-1.5 py-0.5 rounded font-bold ${activePrefs.colorMode === 'per-point' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500'}`}
                                                >
                                                    {activePrefs.colorMode === 'per-point' ? 'Couleurs perso' : 'Couleur unie'}
                                                </button>
                                            </div>
                                        </>
                                    )}

                                    {/* Options spécifiques Camembert */}
                                    {activeChart.chart_type === 'pie' && (
                                        <div className="flex items-center gap-1 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1">
                                            <span className="text-zinc-400 uppercase mr-1">Style:</span>
                                            <button
                                                onClick={() => updatePref('pieStyle', 'pie')}
                                                className={`px-1.5 py-0.5 rounded font-bold ${activePrefs.pieStyle !== 'ring' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500'}`}
                                            >
                                                Plein
                                            </button>
                                            <button
                                                onClick={() => updatePref('pieStyle', 'ring')}
                                                className={`px-1.5 py-0.5 rounded font-bold ${activePrefs.pieStyle === 'ring' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500'}`}
                                            >
                                                Anneau
                                            </button>
                                        </div>
                                    )}

                                    <button
                                        onClick={() => updatePref('showValues', !activePrefs.showValues)}
                                        className={`px-2.5 py-1 rounded-lg border font-bold ${activePrefs.showValues ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                                    >
                                        {activeChart.chart_type === 'pie' ? '% Secteurs' : 'Étiquettes'}
                                    </button>

                                    {/* Palette rapide */}
                                    <div className="relative">
                                        <button
                                            onClick={() => setShowPaletteMenu(v => !v)}
                                            className="px-2.5 py-1 rounded-lg border bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 font-bold flex items-center gap-1.5 hover:border-zinc-400"
                                        >
                                            <Palette size={12} /> Palette
                                        </button>
                                        {showPaletteMenu && (
                                            <div className="absolute right-0 mt-1.5 w-56 bg-white dark:bg-[#141416] border border-zinc-200 dark:border-zinc-700 rounded-lg shadow-xl p-2 z-30 space-y-1">
                                                <div className="text-[10px] text-zinc-400 uppercase px-1 pb-1">Appliquer aux éléments</div>
                                                {Object.entries(PALETTES).map(([key, pal]) => (
                                                    <button
                                                        key={key}
                                                        onClick={() => applyPaletteToPoints(key)}
                                                        className="w-full flex items-center justify-between px-2 py-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left"
                                                    >
                                                        <span className="text-[11px] font-bold text-zinc-800 dark:text-zinc-200">{pal.label}</span>
                                                        <div className="flex items-center gap-0.5">
                                                            {pal.colors.slice(0, 5).map(col => (
                                                                <span key={col} className="w-2.5 h-2.5 rounded-[2px]" style={{ backgroundColor: col }} />
                                                            ))}
                                                        </div>
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* KPIs STATISTIQUES BRUTS */}
                        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                            <div className="bg-white dark:bg-[#111113] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                                    {activePrefs.cumulative && activeChart.chart_type !== 'pie' ? 'Cumul Total' : 'Total Cumulé'}
                                </span>
                                <p className="text-xl font-black font-mono text-zinc-900 dark:text-white mt-1">{formatValue(stats.total, unit)}</p>
                                <span className="text-[10px] font-mono text-zinc-400">{displayPts.length} période{displayPts.length > 1 ? 's' : ''}</span>
                            </div>

                            <div className="bg-white dark:bg-[#111113] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Moyenne</span>
                                <p className="text-xl font-black font-mono text-zinc-900 dark:text-white mt-1">{formatValue(stats.avg, unit, 1)}</p>
                                <span className="text-[10px] font-mono text-zinc-400">Médiane : {formatValue(stats.median, unit, 1)}</span>
                            </div>

                            <div className="bg-white dark:bg-[#111113] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Étendue (Min / Max)</span>
                                <p className="text-base font-black font-mono text-zinc-900 dark:text-white mt-1.5">
                                    {formatValue(stats.min, unit, 1)} <span className="text-zinc-500">/</span> {formatValue(stats.max, unit, 1)}
                                </p>
                                <span className="text-[10px] font-mono text-zinc-400">Écart-type σ : {formatValue(stats.stdDev, unit, 1)}</span>
                            </div>

                            <div className={`p-4 rounded-xl border ${stats.trend >= 0 ? 'bg-emerald-50/50 border-emerald-200 dark:bg-emerald-950/15 dark:border-emerald-900/50' : 'bg-rose-50/50 border-rose-200 dark:bg-rose-950/15 dark:border-rose-900/50'}`}>
                                <span className={`text-[10px] font-mono uppercase tracking-wider ${stats.trend >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                                    Variation
                                </span>
                                <p className={`text-lg font-black font-mono flex items-center gap-1.5 mt-1 ${stats.trend >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                    {stats.trend >= 0 ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
                                    {stats.trend > 0 ? '+' : ''}{formatValue(stats.trend, unit, 1)}
                                    {stats.trendPct !== null && <span className="text-[11px] opacity-80">({stats.trendPct > 0 ? '+' : ''}{stats.trendPct.toFixed(0)}%)</span>}
                                </p>
                                <span className="text-[10px] font-mono text-zinc-500">
                                    {stats.overallPct !== null ? `Global : ${stats.overallPct > 0 ? '+' : ''}${stats.overallPct.toFixed(0)}%` : '—'}
                                </span>
                            </div>

                            <div className="bg-white dark:bg-[#111113] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Atteinte Seuil</span>
                                <p className={`text-xl font-black font-mono mt-1 ${targetPct !== null && targetPct >= 100 ? 'text-emerald-500' : 'text-zinc-900 dark:text-white'}`}>
                                    {targetPct !== null ? `${targetPct}%` : '—'}
                                </p>
                                <span className="text-[10px] font-mono text-zinc-400">
                                    {targetGap !== null
                                        ? (targetGap >= 0 ? `Surplus : +${formatValue(targetGap, unit, 1)}` : `Écart : ${formatValue(targetGap, unit, 1)}`)
                                        : 'Aucun seuil défini'}
                                </span>
                            </div>
                        </div>

                        {/* CANVAS SVG */}
                        <div className="bg-white dark:bg-[#111113] p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 min-h-[360px] flex items-center justify-center">
                            {renderSVG()}
                        </div>

                        {/* SÉRIE DE DONNÉES */}
                        <div className="bg-white dark:bg-[#111113] p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-3">
                                    <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">
                                        Données sources ({rawPts.length})
                                    </h3>
                                    {activePrefs.sortMode !== 'manual' && (
                                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                                            Affichage trié (ordre source inchangé)
                                        </span>
                                    )}
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    {rawPts.length > 1 && (
                                        <button
                                            onClick={() => sortPointsPermanently(true)}
                                            className="px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-600 dark:text-zinc-300 hover:border-zinc-400"
                                            title="Trier définitivement les données par valeur décroissante"
                                        >
                                            Trier ↓
                                        </button>
                                    )}
                                    <button
                                        onClick={() => setShowImport(v => !v)}
                                        className="px-3 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5"
                                    >
                                        <Upload size={12} /> Importer CSV
                                    </button>
                                    {rawPts.length > 0 && (
                                        <button
                                            onClick={clearAllPoints}
                                            className="px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-rose-500 hover:border-rose-500/40"
                                        >
                                            Vider
                                        </button>
                                    )}
                                </div>
                            </div>

                            {showImport && (
                                <div className="p-3 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 space-y-2">
                                    <p className="text-[11px] font-mono text-zinc-500">Une ligne par point (CSV, Excel copié-collé, virgule ou point-virgule) :</p>
                                    <textarea
                                        rows={4}
                                        value={csvText}
                                        onChange={e => setCsvText(e.target.value)}
                                        placeholder={"Janvier; 1200\nFévrier; 1550\nMars; 2100"}
                                        className="w-full p-2.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-mono outline-none text-zinc-900 dark:text-white"
                                    />
                                    <div className="flex justify-end gap-2">
                                        <button onClick={() => setShowImport(false)} className="px-3 py-1.5 text-xs font-mono text-zinc-500">Annuler</button>
                                        <button onClick={handleImportCSV} className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold flex items-center gap-1"><Check size={13} /> Importer</button>
                                    </div>
                                </div>
                            )}

                            {/* Ajout point avec sélecteur de couleur */}
                            <div className="flex flex-wrap gap-2">
                                <div className="flex items-center px-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg" title="Couleur de l'élément">
                                    <input
                                        type="color"
                                        value={newColor}
                                        onChange={e => setNewColor(e.target.value)}
                                        className="w-5 h-5 p-0 border-none cursor-pointer bg-transparent [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch]:rounded-[3px]"
                                    />
                                </div>
                                <input
                                    type="text"
                                    placeholder="Libellé (ex: Janvier, Segment B2B...)"
                                    value={newLabel}
                                    onChange={e => setNewLabel(e.target.value)}
                                    onKeyDown={e => e.key === 'Enter' && addDataPoint()}
                                    className="flex-1 min-w-[160px] px-3.5 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                                />
                                <input
                                    type="number"
                                    step="any"
                                    placeholder="Valeur"
                                    value={newVal}
                                    onChange={e => setNewVal(e.target.value)}
                                    onKeyDown={e => e.key === 'Enter' && addDataPoint()}
                                    className="w-32 px-3.5 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm font-mono outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                                />
                                <button onClick={addDataPoint} className="px-4 py-2 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-lg text-xs font-mono font-bold flex items-center gap-1.5 hover:opacity-90">
                                    <Plus size={14} /> Ajouter
                                </button>
                            </div>

                            {/* Grille de données avec couleur, % du total et variation */}
                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                                {rawPts.map((p, i) => {
                                    const val = Number(p.value || 0);
                                    const sharePct = totalRawSum > 0 ? ((Math.abs(val) / totalRawSum) * 100).toFixed(1) : '0.0';
                                    const prevRaw = i > 0 ? Number(rawPts[i - 1].value || 0) : null;
                                    const deltaPct = prevRaw !== null && prevRaw !== 0 ? ((val - prevRaw) / Math.abs(prevRaw)) * 100 : null;
                                    const pointColor = p.color || DEFAULT_COLORS[i % DEFAULT_COLORS.length];

                                    return (
                                        <div key={p.id} className="flex items-center gap-2 px-3 py-2 bg-zinc-50 dark:bg-[#09090b] rounded-lg border border-zinc-200 dark:border-zinc-800 group">
                                            <span className="text-[10px] font-mono text-zinc-400 w-5 shrink-0">{String(i + 1).padStart(2, '0')}</span>
                                            <input
                                                type="color"
                                                value={pointColor}
                                                onChange={e => {
                                                    updateDataPoint(p.id, 'color', e.target.value);
                                                    if (activeChart.chart_type !== 'pie' && activePrefs.colorMode !== 'per-point') {
                                                        updatePref('colorMode', 'per-point');
                                                    }
                                                }}
                                                title="Choisir la couleur de ce point / secteur"
                                                className="w-4 h-4 p-0 border-none cursor-pointer bg-transparent shrink-0 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch]:rounded-[2px]"
                                            />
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
                                                className="w-20 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded px-2 py-1 text-xs font-mono font-bold text-right text-zinc-900 dark:text-white outline-none"
                                            />
                                            <div className="flex flex-col items-end font-mono text-[9px] w-11 shrink-0 leading-tight">
                                                <span className="text-zinc-500">{sharePct}%</span>
                                                {deltaPct !== null && (
                                                    <span className={deltaPct >= 0 ? 'text-emerald-500' : 'text-rose-500'}>
                                                        {deltaPct > 0 ? '+' : ''}{deltaPct.toFixed(0)}%
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-0.5 opacity-60 sm:opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                                {i > 0 && (
                                                    <button onClick={() => moveDataPoint(i, -1)} className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white" title="Monter"><ArrowUpDown size={11} /></button>
                                                )}
                                                <button onClick={() => removeDataPoint(p.id)} className="p-1 text-zinc-400 hover:text-rose-500" title="Supprimer"><Trash2 size={12} /></button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="flex-1 flex flex-col items-center justify-center text-zinc-400 h-full p-6 text-center">
                        <LayoutDashboard size={48} className="mb-4 opacity-40" />
                        <p className="text-xs font-mono uppercase tracking-wider mb-4">Sélectionnez ou créez une analyse</p>
                        <button onClick={addChart} className="px-4 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold flex items-center gap-1.5">
                            <Plus size={14} /> Nouvelle analyse
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
