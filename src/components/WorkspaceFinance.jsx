import { useState, useEffect, useRef, useMemo } from 'react';
import { supabase } from '../supabaseClient';
import {
    Wallet, Clock, TrendingUp, TrendingDown, Plus, Trash2,
    BarChart2, Calculator, Receipt
} from 'lucide-react';

const DEFAULT_DATA = {
    capital: 5000,
    realistic: { fixed: 1500, var: 10, price: 50, target: 100 },
    optimistic: { fixed: 1500, var: 8, price: 60, target: 150 },
    pessimistic: { fixed: 1800, var: 12, price: 40, target: 50 },
};

const SCENARIO_LABELS = {
    realistic: 'Réaliste',
    optimistic: 'Optimiste',
    pessimistic: 'Pessimiste',
};

const LEDGER_CATEGORIES = ['Développement', 'Marketing', 'Outils / SaaS', 'Prestation', 'Vente', 'Matériel', 'Autre'];

export default function WorkspaceFinance({ venture }) {
    const [tab, setTab] = useState('simulator'); // 'simulator' | 'compare' | 'ledger'
    const [activeScenario, setActiveScenario] = useState('realistic');
    const [data, setData] = useState(null);
    const [ledger, setLedger] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saveState, setSaveState] = useState('idle');

    // Formulaire journal réel (venture_finance)
    const [entryForm, setEntryForm] = useState({
        title: '',
        amount: '',
        type: 'expense',
        category: 'Outils / SaaS',
    });
    const [ledgerFilter, setLedgerFilter] = useState('all'); // 'all' | 'income' | 'expense'

    const saveTimeoutRef = useRef(null);
    const dirtyVentureIdRef = useRef(null);
    const latestDataRef = useRef(null);
    const channelRef = useRef(null);

    const flushSave = async (expectedVentureId = null) => {
        if (saveTimeoutRef.current) {
            clearTimeout(saveTimeoutRef.current);
            saveTimeoutRef.current = null;
        }
        if (!dirtyVentureIdRef.current || !latestDataRef.current) return;
        if (expectedVentureId && dirtyVentureIdRef.current !== expectedVentureId) return;
        const targetId = dirtyVentureIdRef.current;
        dirtyVentureIdRef.current = null;

        const { error } = await supabase
            .from('venture_financials')
            .upsert({ venture_id: targetId, scenarios: latestDataRef.current, updated_at: new Date().toISOString() }, { onConflict: 'venture_id' });
        if (error) {
            console.error('Erreur sauvegarde venture_financials:', error);
            setSaveState('error');
        } else {
            setSaveState('saved');
        }
    };

    useEffect(() => {
        if (!venture?.id) return;
        const currentVentureId = venture.id;
        let isMounted = true;
        setLoading(true);
        setSaveState('idle');

        const load = async () => {
            const [finRes, ledgerRes] = await Promise.all([
                supabase.from('venture_financials').select('scenarios').eq('venture_id', currentVentureId).maybeSingle(),
                supabase.from('venture_finance').select('*').eq('venture_id', currentVentureId).order('created_at', { ascending: false }),
            ]);

            if (!isMounted) return;
            if (finRes.data?.scenarios) {
                const merged = {
                    capital: Number(finRes.data.scenarios.capital ?? DEFAULT_DATA.capital),
                    realistic: { ...DEFAULT_DATA.realistic, ...(finRes.data.scenarios.realistic || {}) },
                    optimistic: { ...DEFAULT_DATA.optimistic, ...(finRes.data.scenarios.optimistic || {}) },
                    pessimistic: { ...DEFAULT_DATA.pessimistic, ...(finRes.data.scenarios.pessimistic || {}) },
                };
                latestDataRef.current = merged;
                setData(merged);
            } else if (!finRes.error) {
                latestDataRef.current = DEFAULT_DATA;
                setData(DEFAULT_DATA);
                await supabase
                    .from('venture_financials')
                    .upsert({ venture_id: currentVentureId, scenarios: DEFAULT_DATA, updated_at: new Date().toISOString() }, { onConflict: 'venture_id' });
            } else {
                console.error('Erreur chargement venture_financials:', finRes.error);
                latestDataRef.current = DEFAULT_DATA;
                setData(DEFAULT_DATA);
                setSaveState('error');
            }
            setLedger(ledgerRes.data || []);
            setLoading(false);
        };
        load();

        const channel = supabase
            .channel(`venture_financials_${currentVentureId}`, { config: { broadcast: { self: false } } })
            .on('broadcast', { event: 'update' }, ({ payload }) => {
                if (payload?.newData) {
                    latestDataRef.current = payload.newData;
                    setData(payload.newData);
                }
            })
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'venture_finance', filter: `venture_id=eq.${currentVentureId}` },
                (payload) => {
                    if (payload.eventType === 'INSERT') {
                        setLedger(prev => (prev.some(r => r.id === payload.new.id) ? prev : [payload.new, ...prev]));
                    } else if (payload.eventType === 'DELETE') {
                        setLedger(prev => prev.filter(r => r.id !== payload.old.id));
                    } else if (payload.eventType === 'UPDATE') {
                        setLedger(prev => prev.map(r => (r.id === payload.new.id ? payload.new : r)));
                    }
                }
            )
            .subscribe();

        channelRef.current = channel;
        return () => {
            isMounted = false;
            flushSave(currentVentureId);
            supabase.removeChannel(channel);
        };
    }, [venture?.id]);

    const updateData = (field, value, isGlobal = false) => {
        const parsed = value === '' ? 0 : (parseFloat(value) || 0);
        const newData = {
            ...data,
            realistic: { ...data.realistic },
            optimistic: { ...data.optimistic },
            pessimistic: { ...data.pessimistic },
        };
        if (isGlobal) newData[field] = parsed;
        else newData[activeScenario][field] = parsed;

        latestDataRef.current = newData;
        dirtyVentureIdRef.current = venture.id;
        setData(newData);
        setSaveState('saving');
        channelRef.current?.send({ type: 'broadcast', event: 'update', payload: { newData } });

        if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
        const targetId = venture.id;
        saveTimeoutRef.current = setTimeout(() => {
            flushSave(targetId);
        }, 700);
    };

    const addLedgerEntry = async (e) => {
        e.preventDefault();
        const amt = parseFloat(entryForm.amount);
        if (!entryForm.title.trim() || !amt || amt <= 0) return;

        const row = {
            venture_id: venture.id,
            title: entryForm.title.trim(),
            amount: amt,
            type: entryForm.type,
            category: entryForm.category,
        };
        const { data: created, error } = await supabase.from('venture_finance').insert([row]).select();
        if (error) {
            alert(`Erreur ajout : ${error.message}`);
            return;
        }
        if (created && created.length > 0) {
            setLedger(prev => (prev.some(r => r.id === created[0].id) ? prev : [created[0], ...prev]));
        }
        setEntryForm(prev => ({ ...prev, title: '', amount: '' }));
    };

    const deleteLedgerEntry = async (id) => {
        const { error } = await supabase.from('venture_finance').delete().eq('id', id);
        if (error) {
            alert(`Suppression impossible : ${error.message}`);
            return;
        }
        setLedger(prev => prev.filter(r => r.id !== id));
    };

    const computeMetrics = (sc, cap) => {
        const unitMargin = (sc.price || 0) - (sc.var || 0);
        const marginRate = sc.price > 0 ? (unitMargin / sc.price) * 100 : 0;
        const breakevenQty = unitMargin > 0 ? Math.ceil((sc.fixed || 0) / unitMargin) : null;
        const breakevenRev = breakevenQty !== null ? breakevenQty * sc.price : null;
        const projectedRevenue = (sc.target || 0) * (sc.price || 0);
        const projectedCost = (sc.fixed || 0) + (sc.target || 0) * (sc.var || 0);
        const profit = projectedRevenue - projectedCost;
        const runway = profit >= 0 ? '∞' : (Math.abs(profit) > 0 ? (cap / Math.abs(profit)).toFixed(1) : '0');
        const paybackMonths = profit > 0 && cap > 0 ? Math.ceil(cap / profit) : null;
        return { unitMargin, marginRate, breakevenQty, breakevenRev, projectedRevenue, projectedCost, profit, runway, paybackMonths };
    };

    const ledgerSummary = useMemo(() => {
        const income = ledger.filter(r => r.type === 'income').reduce((acc, r) => acc + Number(r.amount || 0), 0);
        const expense = ledger.filter(r => r.type === 'expense').reduce((acc, r) => acc + Number(r.amount || 0), 0);
        return { income, expense, net: income - expense };
    }, [ledger]);

    if (loading || !data) {
        return <div className="h-full flex items-center justify-center text-zinc-500 font-mono text-xs uppercase tracking-widest">Chargement finance...</div>;
    }

    const s = data[activeScenario];
    const m = computeMetrics(s, data.capital);
    const remainingCapital = (data.capital || 0) + ledgerSummary.net;

    // Projection 12 mois du scénario actif
    const projection12M = Array.from({ length: 12 }).map((_, i) => ({
        month: `M${i + 1}`,
        cash: (data.capital || 0) + m.profit * (i + 1),
    }));

    // SVG Point Mort
    const WIDTH = 1000;
    const HEIGHT = 360;
    const PADDING = 60;
    const safeBE = m.breakevenQty || 0;
    const safeBERev = m.breakevenRev || 0;
    const graphMaxX = Math.max(safeBE * 1.4, (s.target || 0) * 1.25, 10);
    const graphMaxY = Math.max(safeBERev * 1.25, m.projectedRevenue * 1.25, s.fixed * 1.4, 100);
    const effectiveW = WIDTH - PADDING * 2;
    const effectiveH = HEIGHT - PADDING * 2;
    const xToPx = (val) => PADDING + (val / graphMaxX) * effectiveW;
    const yToPx = (val) => (HEIGHT - PADDING) - (val / graphMaxY) * effectiveH;
    const ptStart = { x: PADDING, y: yToPx(s.fixed) };
    const ptEndCost = { x: WIDTH - PADDING, y: yToPx(s.fixed + s.var * graphMaxX) };
    const ptEndRev = { x: WIDTH - PADDING, y: yToPx(s.price * graphMaxX) };
    const ptBreakeven = m.breakevenQty !== null ? { x: xToPx(m.breakevenQty), y: yToPx(m.breakevenRev) } : null;
    const ptTarget = { x: xToPx(s.target), y: yToPx(m.projectedRevenue) };

    const visibleLedger = ledgerFilter === 'all' ? ledger : ledger.filter(r => r.type === ledgerFilter);

    return (
        <div className="h-full flex flex-col bg-zinc-50 dark:bg-[#09090b] overflow-hidden">
            {/* HEADER FINANCE */}
            <div className="px-6 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 shrink-0 bg-white dark:bg-[#111113]">
                <div className="flex flex-wrap items-center gap-3">
                    <div className="flex bg-zinc-100 dark:bg-[#09090b] p-0.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold">
                        <button onClick={() => setTab('simulator')} className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 transition-all ${tab === 'simulator' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}>
                            <Calculator size={13} /> Simulateur
                        </button>
                        <button onClick={() => setTab('compare')} className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 transition-all ${tab === 'compare' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}>
                            <BarChart2 size={13} /> Comparatif & 12M
                        </button>
                        <button onClick={() => setTab('ledger')} className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 transition-all ${tab === 'ledger' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}>
                            <Receipt size={13} /> Suivi Réel ({ledger.length})
                        </button>
                    </div>

                    {tab === 'simulator' && (
                        <div className="flex gap-1 p-0.5 bg-zinc-100 dark:bg-[#09090b] rounded-lg border border-zinc-200 dark:border-zinc-800">
                            {['realistic', 'optimistic', 'pessimistic'].map(key => (
                                <button
                                    key={key}
                                    onClick={() => setActiveScenario(key)}
                                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-all ${activeScenario === key ? 'bg-white dark:bg-zinc-800 shadow-sm text-zinc-900 dark:text-white' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-300'}`}
                                >
                                    {SCENARIO_LABELS[key]}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    {saveState !== 'idle' && (
                        <span className={`text-[10px] font-mono uppercase ${saveState === 'error' ? 'text-rose-500' : saveState === 'saving' ? 'text-zinc-400' : 'text-emerald-500'}`}>
                            {saveState === 'saving' ? 'Sync...' : saveState === 'error' ? 'Erreur' : 'Synchro OK'}
                        </span>
                    )}
                    <div className="flex items-center bg-zinc-100 dark:bg-[#09090b] rounded-xl px-3 py-1.5 border border-zinc-200 dark:border-zinc-800">
                        <Wallet size={14} className="text-zinc-400 mr-2" />
                        <span className="text-[10px] font-mono uppercase text-zinc-500 mr-2">Capital</span>
                        <input
                            type="number"
                            value={data.capital}
                            onChange={e => updateData('capital', e.target.value, true)}
                            className="w-20 bg-transparent text-xs font-mono font-bold text-right outline-none text-zinc-900 dark:text-white"
                        />
                        <span className="text-xs font-mono text-zinc-400 ml-1">€</span>
                    </div>
                    <div className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold flex items-center gap-1.5 border ${parseFloat(m.runway) < 3 && m.runway !== '∞' ? 'bg-rose-500/15 text-rose-500 border-rose-500/30' : 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'}`}>
                        <Clock size={13} /> Runway : {m.runway}{m.runway !== '∞' ? ' mois' : ''}
                    </div>
                </div>
            </div>

            {/* ONGLET SIMULATEUR */}
            {tab === 'simulator' && (
                <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
                    <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
                        {/* Paramètres */}
                        <div className="bg-white dark:bg-[#111113] p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-3">
                            <h3 className="text-[11px] font-mono font-bold text-zinc-500 uppercase tracking-wider">
                                Paramètres ({SCENARIO_LABELS[activeScenario]})
                            </h3>
                            <div className="grid grid-cols-2 lg:grid-cols-1 gap-3">
                                <div>
                                    <label className="text-[10px] font-mono uppercase text-zinc-500 mb-1 block">Coûts Fixes / mois (€)</label>
                                    <input type="number" value={s.fixed} onChange={e => updateData('fixed', e.target.value)} className="w-full p-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-sm font-mono font-bold text-zinc-900 dark:text-white outline-none focus:border-zinc-500" />
                                </div>
                                <div>
                                    <label className="text-[10px] font-mono uppercase text-zinc-500 mb-1 block">Coût Variable / unité (€)</label>
                                    <input type="number" value={s.var} onChange={e => updateData('var', e.target.value)} className="w-full p-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-sm font-mono font-bold text-zinc-900 dark:text-white outline-none focus:border-zinc-500" />
                                </div>
                                <div>
                                    <label className="text-[10px] font-mono uppercase text-zinc-500 mb-1 block">Prix de Vente (€)</label>
                                    <input type="number" value={s.price} onChange={e => updateData('price', e.target.value)} className="w-full p-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-sm font-mono font-bold text-zinc-900 dark:text-white outline-none focus:border-zinc-500" />
                                </div>
                                <div>
                                    <label className="text-[10px] font-mono uppercase text-zinc-500 mb-1 block">Objectif Ventes (unités/mois)</label>
                                    <input type="number" value={s.target} onChange={e => updateData('target', e.target.value)} className="w-full p-2 bg-zinc-900/5 dark:bg-white/5 border border-zinc-300 dark:border-zinc-700 rounded-xl text-sm font-mono font-bold text-zinc-900 dark:text-white outline-none focus:border-zinc-500" />
                                </div>
                            </div>
                        </div>

                        {/* Marge Unitaire */}
                        <div className="bg-white dark:bg-[#111113] p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between">
                            <span className="text-[11px] font-mono font-bold text-zinc-500 uppercase tracking-wider">Marge Unitaire</span>
                            <div className="my-4">
                                <div className={`text-4xl font-black font-mono ${m.unitMargin > 0 ? 'text-zinc-900 dark:text-white' : 'text-rose-500'}`}>
                                    {m.unitMargin.toFixed(2)} €
                                </div>
                                <div className="text-xs font-mono text-zinc-500 mt-1">
                                    Taux de marge : <strong className="text-zinc-800 dark:text-zinc-200">{m.marginRate.toFixed(1)}%</strong>
                                </div>
                            </div>
                            <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 text-[11px] font-mono text-zinc-500 flex justify-between">
                                <span>CA mensuel visé</span>
                                <strong className="text-zinc-900 dark:text-white">{m.projectedRevenue.toLocaleString('fr-FR')} €</strong>
                            </div>
                        </div>

                        {/* Seuil de rentabilité */}
                        <div className="bg-white dark:bg-[#111113] p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between">
                            <span className="text-[11px] font-mono font-bold text-zinc-500 uppercase tracking-wider">Seuil de Rentabilité</span>
                            <div className="my-4">
                                <div className="text-4xl font-black font-mono text-zinc-900 dark:text-white">
                                    {m.breakevenQty !== null ? m.breakevenQty : 'Impossible'}
                                </div>
                                <div className="text-xs font-mono text-zinc-500 mt-1">
                                    {m.breakevenQty !== null ? 'unités / mois pour couvrir les coûts' : 'Prix ≤ Coût variable'}
                                </div>
                            </div>
                            <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 text-[11px] font-mono text-zinc-500 flex justify-between">
                                <span>CA minimum</span>
                                <strong className="text-zinc-900 dark:text-white">
                                    {m.breakevenRev !== null ? `${m.breakevenRev.toLocaleString('fr-FR')} €` : '—'}
                                </strong>
                            </div>
                        </div>

                        {/* Résultat mensuel */}
                        <div className={`p-5 rounded-2xl border flex flex-col justify-between ${m.profit >= 0 ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60' : 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/60'}`}>
                            <span className={`text-[11px] font-mono font-bold uppercase tracking-wider ${m.profit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                                Résultat Mensuel Projeté
                            </span>
                            <div className="my-4">
                                <div className={`text-4xl font-black font-mono ${m.profit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                    {m.profit > 0 ? '+' : ''}{m.profit.toFixed(0)} €
                                </div>
                                <div className="text-xs font-mono text-zinc-500 mt-1 flex items-center gap-1">
                                    {m.profit >= 0 ? <TrendingUp size={13} className="text-emerald-500" /> : <TrendingDown size={13} className="text-rose-500" />}
                                    {m.profit >= 0 ? 'Modèle rentable' : 'Modèle déficitaire'}
                                </div>
                            </div>
                            <div className="pt-3 border-t border-black/10 dark:border-white/10 text-[11px] font-mono text-zinc-500 flex justify-between">
                                <span>Retour sur capital</span>
                                <strong className="text-zinc-900 dark:text-white">
                                    {m.paybackMonths ? `${m.paybackMonths} mois` : '—'}
                                </strong>
                            </div>
                        </div>
                    </div>

                    {/* GRAPHIQUE POINT MORT */}
                    <div className="bg-white dark:bg-[#111113] p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col min-h-[380px]">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                            <h3 className="text-xs font-mono font-bold text-zinc-500 uppercase tracking-wider">Analyse Graphique du Point Mort</h3>
                            <div className="flex items-center gap-4 text-[11px] font-mono">
                                <span className="flex items-center gap-1.5 text-emerald-500"><span className="w-3 h-0.5 bg-emerald-500 inline-block" /> Revenus</span>
                                <span className="flex items-center gap-1.5 text-rose-500"><span className="w-3 h-0.5 bg-rose-500 inline-block" /> Coûts totaux</span>
                                <span className="flex items-center gap-1.5 text-zinc-500"><span className="w-2 h-2 rounded-full bg-indigo-500 inline-block" /> Objectif ({s.target})</span>
                            </div>
                        </div>
                        <div className="flex-1 w-full">
                            <svg className="w-full h-full max-h-[340px]" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="xMidYMid meet">
                                {[0.25, 0.5, 0.75, 1].map((frac, idx) => (
                                    <line
                                        key={idx}
                                        x1={PADDING}
                                        y1={PADDING + effectiveH * (1 - frac)}
                                        x2={WIDTH - PADDING}
                                        y2={PADDING + effectiveH * (1 - frac)}
                                        stroke="currentColor"
                                        strokeDasharray="3,4"
                                        className="text-zinc-200 dark:text-zinc-800"
                                    />
                                ))}
                                {ptBreakeven && ptBreakeven.x <= WIDTH - PADDING && (
                                    <>
                                        <polygon
                                            points={`${PADDING},${HEIGHT - PADDING} ${PADDING},${ptStart.y} ${ptBreakeven.x},${ptBreakeven.y}`}
                                            fill="rgba(244, 63, 94, 0.08)"
                                        />
                                        <polygon
                                            points={`${ptBreakeven.x},${ptBreakeven.y} ${WIDTH - PADDING},${ptEndRev.y} ${WIDTH - PADDING},${ptEndCost.y}`}
                                            fill="rgba(16, 185, 129, 0.1)"
                                        />
                                    </>
                                )}
                                <line x1={PADDING} y1={HEIGHT - PADDING} x2={WIDTH - PADDING} y2={HEIGHT - PADDING} stroke="currentColor" strokeWidth="1.5" className="text-zinc-300 dark:text-zinc-700" />
                                <line x1={PADDING} y1={PADDING} x2={PADDING} y2={HEIGHT - PADDING} stroke="currentColor" strokeWidth="1.5" className="text-zinc-300 dark:text-zinc-700" />
                                <line x1={ptTarget.x} y1={HEIGHT - PADDING} x2={ptTarget.x} y2={ptTarget.y} stroke="#6366f1" strokeWidth="1.5" strokeDasharray="4,4" />
                                <line x1={PADDING} y1={HEIGHT - PADDING} x2={WIDTH - PADDING} y2={ptEndRev.y} stroke="#10b981" strokeWidth="2.5" />
                                <line x1={PADDING} y1={ptStart.y} x2={WIDTH - PADDING} y2={ptEndCost.y} stroke="#f43f5e" strokeWidth="2.5" strokeDasharray="6,4" />
                                {ptBreakeven && (
                                    <>
                                        <circle cx={ptBreakeven.x} cy={ptBreakeven.y} r="5" fill="#ffffff" stroke="#18181b" strokeWidth="2" />
                                        <text x={ptBreakeven.x} y={ptBreakeven.y + 20} textAnchor="middle" className="text-[11px] font-mono fill-zinc-500 font-bold">
                                            PM ({m.breakevenQty})
                                        </text>
                                    </>
                                )}
                                <circle cx={ptTarget.x} cy={ptTarget.y} r="6" fill="#6366f1" />
                                <text x={ptTarget.x} y={Math.max(20, ptTarget.y - 12)} textAnchor="middle" className="text-[11px] font-mono fill-indigo-500 font-bold">
                                    Objectif ({s.target})
                                </text>
                            </svg>
                        </div>
                    </div>
                </div>
            )}

            {/* ONGLET COMPARATIF & PROJECTION 12 MOIS */}
            {tab === 'compare' && (
                <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
                    <div className="bg-white dark:bg-[#111113] rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
                            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">Comparaison des 3 scénarios</h3>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-[11px] font-mono uppercase text-zinc-500">
                                        <th className="text-left px-5 py-3">Indicateur</th>
                                        <th className="text-right px-5 py-3">Pessimiste</th>
                                        <th className="text-right px-5 py-3 text-zinc-900 dark:text-white">Réaliste</th>
                                        <th className="text-right px-5 py-3">Optimiste</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 font-mono text-xs">
                                    {(() => {
                                        const p = computeMetrics(data.pessimistic, data.capital);
                                        const r = computeMetrics(data.realistic, data.capital);
                                        const o = computeMetrics(data.optimistic, data.capital);
                                        const rows = [
                                            { label: 'Prix unitaire', vals: [`${data.pessimistic.price} €`, `${data.realistic.price} €`, `${data.optimistic.price} €`] },
                                            { label: 'Marge unitaire', vals: [`${p.unitMargin.toFixed(1)} € (${p.marginRate.toFixed(0)}%)`, `${r.unitMargin.toFixed(1)} € (${r.marginRate.toFixed(0)}%)`, `${o.unitMargin.toFixed(1)} € (${o.marginRate.toFixed(0)}%)`] },
                                            { label: 'Point Mort', vals: [p.breakevenQty ?? '—', r.breakevenQty ?? '—', o.breakevenQty ?? '—'] },
                                            { label: 'CA Mensuel Visé', vals: [`${p.projectedRevenue.toLocaleString('fr-FR')} €`, `${r.projectedRevenue.toLocaleString('fr-FR')} €`, `${o.projectedRevenue.toLocaleString('fr-FR')} €`] },
                                            { label: 'Résultat Mensuel', vals: [p.profit, r.profit, o.profit], isProfit: true },
                                            { label: 'Trésorerie à 12 mois', vals: [data.capital + p.profit * 12, data.capital + r.profit * 12, data.capital + o.profit * 12], isProfit: true },
                                        ];
                                        return rows.map(row => (
                                            <tr key={row.label} className="hover:bg-zinc-50 dark:hover:bg-[#141416]">
                                                <td className="px-5 py-3 font-sans font-semibold text-zinc-800 dark:text-zinc-200">{row.label}</td>
                                                {row.vals.map((val, idx) => (
                                                    <td
                                                        key={idx}
                                                        className={`px-5 py-3 text-right font-bold ${
                                                            row.isProfit
                                                                ? val >= 0
                                                                    ? 'text-emerald-500'
                                                                    : 'text-rose-500'
                                                                : 'text-zinc-700 dark:text-zinc-300'
                                                        }`}
                                                    >
                                                        {row.isProfit ? `${val > 0 ? '+' : ''}${Number(val).toFixed(0)} €` : val}
                                                    </td>
                                                ))}
                                            </tr>
                                        ));
                                    })()}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Projection 12 mois scénario actif */}
                    <div className="bg-white dark:bg-[#111113] p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">
                                Projection Trésorerie 12 mois ({SCENARIO_LABELS[activeScenario]})
                            </h3>
                            <span className="text-[11px] font-mono text-zinc-500">Capital initial : {data.capital} €</span>
                        </div>
                        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-12 gap-2">
                            {projection12M.map(item => (
                                <div
                                    key={item.month}
                                    className={`p-3 rounded-xl border text-center ${item.cash >= 0 ? 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800' : 'bg-rose-500/10 border-rose-500/30'}`}
                                >
                                    <p className="text-[10px] font-mono text-zinc-500 mb-1">{item.month}</p>
                                    <p className={`text-xs font-mono font-bold ${item.cash >= data.capital ? 'text-emerald-500' : item.cash >= 0 ? 'text-zinc-900 dark:text-white' : 'text-rose-500'}`}>
                                        {item.cash >= 1000 || item.cash <= -1000 ? `${(item.cash / 1000).toFixed(1)}k€` : `${item.cash.toFixed(0)}€`}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* ONGLET SUIVI RÉEL (venture_finance) */}
            {tab === 'ledger' && (
                <div className="flex-1 overflow-y-auto p-6 space-y-5 custom-scrollbar">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="bg-white dark:bg-[#111113] p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800">
                            <span className="text-[10px] font-mono uppercase text-zinc-500">Revenus Réels</span>
                            <p className="text-2xl font-black font-mono text-emerald-500 mt-1">+{ledgerSummary.income.toFixed(0)} €</p>
                        </div>
                        <div className="bg-white dark:bg-[#111113] p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800">
                            <span className="text-[10px] font-mono uppercase text-zinc-500">Dépenses Réelles</span>
                            <p className="text-2xl font-black font-mono text-rose-500 mt-1">-{ledgerSummary.expense.toFixed(0)} €</p>
                        </div>
                        <div className="bg-white dark:bg-[#111113] p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800">
                            <span className="text-[10px] font-mono uppercase text-zinc-500">Balance Réelle</span>
                            <p className={`text-2xl font-black font-mono mt-1 ${ledgerSummary.net >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                                {ledgerSummary.net > 0 ? '+' : ''}{ledgerSummary.net.toFixed(0)} €
                            </p>
                        </div>
                        <div className="bg-white dark:bg-[#111113] p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800">
                            <span className="text-[10px] font-mono uppercase text-zinc-500">Capital Restant Estimé</span>
                            <p className={`text-2xl font-black font-mono mt-1 ${remainingCapital >= 0 ? 'text-zinc-900 dark:text-white' : 'text-rose-500'}`}>
                                {remainingCapital.toFixed(0)} €
                            </p>
                        </div>
                    </div>

                    {/* Formulaire ajout dépense / revenu */}
                    <form onSubmit={addLedgerEntry} className="bg-white dark:bg-[#111113] p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 flex flex-wrap gap-2.5 items-center">
                        <input
                            type="text"
                            value={entryForm.title}
                            onChange={e => setEntryForm(prev => ({ ...prev, title: e.target.value }))}
                            placeholder="Libellé (ex: Serveur, Publicité, Vente client)..."
                            className="flex-1 min-w-[200px] px-3 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-sm outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                        />
                        <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={entryForm.amount}
                            onChange={e => setEntryForm(prev => ({ ...prev, amount: e.target.value }))}
                            placeholder="Montant (€)"
                            className="w-32 px-3 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-sm font-mono outline-none focus:border-zinc-500 text-zinc-900 dark:text-white"
                        />
                        <select
                            value={entryForm.type}
                            onChange={e => setEntryForm(prev => ({ ...prev, type: e.target.value }))}
                            className="px-3 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-semibold text-zinc-800 dark:text-zinc-200 outline-none"
                        >
                            <option value="expense">Dépense (-)</option>
                            <option value="income">Revenu (+)</option>
                        </select>
                        <select
                            value={entryForm.category}
                            onChange={e => setEntryForm(prev => ({ ...prev, category: e.target.value }))}
                            className="px-3 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-semibold text-zinc-800 dark:text-zinc-200 outline-none"
                        >
                            {LEDGER_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                        <button type="submit" className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-bold flex items-center gap-1.5 hover:opacity-90">
                            <Plus size={14} /> Enregistrer
                        </button>
                    </form>

                    {/* Liste mouvements */}
                    <div className="bg-white dark:bg-[#111113] rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                        <div className="px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                            <span className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-500">Journal des mouvements</span>
                            <div className="flex gap-1 bg-zinc-100 dark:bg-[#09090b] p-0.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono font-bold">
                                {[{ id: 'all', label: 'Tout' }, { id: 'income', label: 'Revenus' }, { id: 'expense', label: 'Dépenses' }].map(f => (
                                    <button
                                        key={f.id}
                                        onClick={() => setLedgerFilter(f.id)}
                                        className={`px-2.5 py-1 rounded ${ledgerFilter === f.id ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500'}`}
                                    >
                                        {f.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {visibleLedger.length === 0 ? (
                            <div className="py-12 text-center text-xs font-mono uppercase text-zinc-400">Aucune opération enregistrée</div>
                        ) : (
                            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                                {visibleLedger.map(item => (
                                    <div key={item.id} className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-zinc-50 dark:hover:bg-[#141416] group">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${item.type === 'income' ? 'bg-emerald-500/15 text-emerald-500' : 'bg-rose-500/15 text-rose-500'}`}>
                                                {item.category || 'Autre'}
                                            </span>
                                            <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">{item.title}</span>
                                        </div>
                                        <div className="flex items-center gap-3 shrink-0">
                                            <span className={`text-sm font-mono font-bold ${item.type === 'income' ? 'text-emerald-500' : 'text-rose-500'}`}>
                                                {item.type === 'income' ? '+' : '-'}{Number(item.amount || 0).toFixed(2)} €
                                            </span>
                                            <button onClick={() => deleteLedgerEntry(item.id)} className="text-zinc-400 hover:text-rose-500 opacity-60 sm:opacity-0 group-hover:opacity-100 transition-opacity p-1">
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
