import { useMemo, useState } from 'react';
import {
    Wallet, Plus, Trash2, Check, Pin, RotateCcw
} from 'lucide-react';
import {
    DEFAULT_BUDGET_CATEGORIES,
    normalizeBudgetConfig,
    resolveCategoryChartColors,
} from '../../utils/budgetEngine';

const PRESET_POLE_COLORS = [
    '#ef4444', '#f97316', '#f59e0b', '#10b981', '#06b6d4', '#38bdf8', '#a855f7', '#ec4899', '#fafafa',
];

export default function BudgetSettingsSection({ data, onSaveData }) {
    const baseSettings = useMemo(
        () => ({ ...(data?.profile?.settings || {}), ...(data?.settings || {}) }),
        [data?.profile?.settings, data?.settings]
    );

    const budgetConfig = useMemo(
        () => normalizeBudgetConfig(baseSettings),
        [baseSettings]
    );

    const [newExpCat, setNewExpCat] = useState('');
    const [newIncCat, setNewIncCat] = useState('');
    const [catDrafts, setCatDrafts] = useState({});
    const [budgetDrafts, setBudgetDrafts] = useState({});

    const [newPoleExpName, setNewPoleExpName] = useState('');
    const [newPoleExpColor, setNewPoleExpColor] = useState('#ef4444');
    const [newPoleIncName, setNewPoleIncName] = useState('');
    const [newPoleIncColor, setNewPoleIncColor] = useState('#10b981');

    const saveBudgetPatch = (patch) => {
        const mergedSettings = {
            ...baseSettings,
            ...patch,
        };
        onSaveData({
            ...data,
            settings: mergedSettings,
            profile: { ...(data?.profile || {}), settings: mergedSettings },
        });
    };

    const loadStandardCategories = () => {
        if (!window.confirm('Charger toutes les catégories standards sans effacer vos catégories et budgets actuels ?')) return;
        const exp = [...(budgetConfig.budgetCategories?.expense || [])];
        const inc = [...(budgetConfig.budgetCategories?.income || [])];
        let added = 0;

        DEFAULT_BUDGET_CATEGORIES.expense.forEach(c => {
            if (!exp.some(x => x.toLowerCase() === c.toLowerCase())) { exp.push(c); added++; }
        });
        DEFAULT_BUDGET_CATEGORIES.income.forEach(c => {
            if (!inc.some(x => x.toLowerCase() === c.toLowerCase())) { inc.push(c); added++; }
        });

        saveBudgetPatch({ budgetCategories: { expense: exp, income: inc } });
        alert(`${added} catégorie(s) ajoutée(s) !`);
    };

    const addCategory = (type, e) => {
        e.preventDefault();
        const raw = type === 'expense' ? newExpCat : newIncCat;
        const name = raw.trim();
        if (!name) return;
        const list = [...(budgetConfig.budgetCategories?.[type] || [])];
        if (list.some(c => c.toLowerCase() === name.toLowerCase())) {
            alert('Cette catégorie existe déjà.');
            return;
        }
        list.push(name);
        saveBudgetPatch({
            budgetCategories: { ...budgetConfig.budgetCategories, [type]: list },
        });
        if (type === 'expense') setNewExpCat('');
        else setNewIncCat('');
    };

    const renameCategory = (type, idx) => {
        const oldName = budgetConfig.budgetCategories[type][idx];
        const key = `${type}-${idx}`;
        const newName = (catDrafts[key] ?? oldName).trim();
        if (!newName || newName === oldName) return;

        const nextList = [...budgetConfig.budgetCategories[type]];
        nextList[idx] = newName;

        const nextBudgets = { ...(budgetConfig.categoryBudgets || {}) };
        if (type === 'expense' && nextBudgets[oldName] !== undefined) {
            nextBudgets[newName] = nextBudgets[oldName];
            delete nextBudgets[oldName];
        }

        const nextColors = { ...(budgetConfig.categoryColors || {}) };
        if (nextColors[oldName]) {
            nextColors[newName] = nextColors[oldName];
            delete nextColors[oldName];
        }

        const nextPinned = (budgetConfig.pinnedBudgets || []).map(c => c === oldName ? newName : c);
        const nextPoles = {
            ...budgetConfig.diagnosticPoles,
            [type]: (budgetConfig.diagnosticPoles[type] || []).map(p => ({
                ...p,
                categories: (p.categories || []).map(c => c === oldName ? newName : c),
            })),
        };

        saveBudgetPatch({
            budgetCategories: { ...budgetConfig.budgetCategories, [type]: nextList },
            categoryBudgets: nextBudgets,
            categoryColors: nextColors,
            pinnedBudgets: nextPinned,
            diagnosticPoles: nextPoles,
        });
    };

    const deleteCategory = (type, idx) => {
        if (budgetConfig.budgetCategories[type].length <= 1) {
            alert('Conservez au moins une catégorie.');
            return;
        }
        const cat = budgetConfig.budgetCategories[type][idx];
        if (!window.confirm(`Supprimer la catégorie "${cat}" ?`)) return;

        const nextList = budgetConfig.budgetCategories[type].filter((_, i) => i !== idx);
        const nextBudgets = { ...(budgetConfig.categoryBudgets || {}) };
        if (type === 'expense') delete nextBudgets[cat];
        const nextColors = { ...(budgetConfig.categoryColors || {}) };
        delete nextColors[cat];
        const nextPinned = (budgetConfig.pinnedBudgets || []).filter(c => c !== cat);
        const nextPoles = {
            ...budgetConfig.diagnosticPoles,
            [type]: (budgetConfig.diagnosticPoles[type] || []).map(p => ({
                ...p,
                categories: (p.categories || []).filter(c => c !== cat),
            })),
        };

        saveBudgetPatch({
            budgetCategories: { ...budgetConfig.budgetCategories, [type]: nextList },
            categoryBudgets: nextBudgets,
            categoryColors: nextColors,
            pinnedBudgets: nextPinned,
            diagnosticPoles: nextPoles,
        });
    };

    const setCategoryColor = (cat, hexOrNull) => {
        const nextColors = { ...(budgetConfig.categoryColors || {}) };
        if (hexOrNull) nextColors[cat] = String(hexOrNull).toLowerCase();
        else delete nextColors[cat];
        saveBudgetPatch({ categoryColors: nextColors });
    };

    const expenseColorMap = useMemo(
        () => resolveCategoryChartColors(budgetConfig.budgetCategories?.expense || [], budgetConfig.categoryColors),
        [budgetConfig.budgetCategories?.expense, budgetConfig.categoryColors]
    );
    const incomeColorMap = useMemo(
        () => resolveCategoryChartColors(budgetConfig.budgetCategories?.income || [], budgetConfig.categoryColors),
        [budgetConfig.budgetCategories?.income, budgetConfig.categoryColors]
    );

    const saveBudgetCeiling = (cat) => {
        const val = parseFloat(budgetDrafts[cat] ?? (budgetConfig.categoryBudgets?.[cat] || 0)) || 0;
        const nextBudgets = { ...(budgetConfig.categoryBudgets || {}) };
        let nextPinned = [...(budgetConfig.pinnedBudgets || [])];
        if (val > 0) {
            nextBudgets[cat] = val;
            if (!nextPinned.includes(cat)) nextPinned.push(cat);
        } else {
            delete nextBudgets[cat];
            nextPinned = nextPinned.filter(c => c !== cat);
        }
        saveBudgetPatch({ categoryBudgets: nextBudgets, pinnedBudgets: nextPinned });
    };

    const togglePin = (cat) => {
        const cur = budgetConfig.pinnedBudgets || [];
        const next = cur.includes(cat) ? cur.filter(c => c !== cat) : [...cur, cat];
        saveBudgetPatch({ pinnedBudgets: next });
    };

    const addPole = (type, e) => {
        e.preventDefault();
        const name = (type === 'expense' ? newPoleExpName : newPoleIncName).trim();
        const color = type === 'expense' ? newPoleExpColor : newPoleIncColor;
        if (!name) return;
        const newPole = {
            id: `grp_${type.slice(0, 3)}_${Date.now()}`,
            nom: name,
            couleur: color,
            categories: [],
        };
        saveBudgetPatch({
            diagnosticPoles: {
                ...budgetConfig.diagnosticPoles,
                [type]: [...(budgetConfig.diagnosticPoles[type] || []), newPole],
            },
        });
        if (type === 'expense') setNewPoleExpName('');
        else setNewPoleIncName('');
    };

    const updatePole = (type, poleId, patch) => {
        saveBudgetPatch({
            diagnosticPoles: {
                ...budgetConfig.diagnosticPoles,
                [type]: (budgetConfig.diagnosticPoles[type] || []).map(p => p.id === poleId ? { ...p, ...patch } : p),
            },
        });
    };

    const deletePole = (type, poleId, poleName) => {
        if (!window.confirm(`Supprimer le pôle "${poleName}" ?`)) return;
        saveBudgetPatch({
            diagnosticPoles: {
                ...budgetConfig.diagnosticPoles,
                [type]: (budgetConfig.diagnosticPoles[type] || []).filter(p => p.id !== poleId),
            },
        });
    };

    const toggleCategoryInPole = (type, poleId, cat) => {
        const poles = budgetConfig.diagnosticPoles[type] || [];
        const target = poles.find(p => p.id === poleId);
        const already = target?.categories?.includes(cat);

        const nextPoles = poles.map(p => {
            const cleaned = (p.categories || []).filter(c => c !== cat);
            if (!already && p.id === poleId) return { ...p, categories: [...cleaned, cat] };
            return { ...p, categories: cleaned };
        });

        saveBudgetPatch({
            diagnosticPoles: { ...budgetConfig.diagnosticPoles, [type]: nextPoles },
        });
    };

    const findPoleForCat = (type, cat) => (budgetConfig.diagnosticPoles?.[type] || []).find(p => (p.categories || []).includes(cat));

    return (
        <div className="bg-white dark:bg-[#111113] rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden mt-8">
            <div className="p-5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 className="font-bold text-base text-zinc-900 dark:text-white flex items-center gap-2">
                        <Wallet size={18} /> Budget & Finance — Catégories & Pôles
                    </h3>
                    <p className="text-xs text-zinc-500 mt-0.5">Enveloppes mensuelles et regroupements de diagnostic.</p>
                </div>
                <button
                    type="button"
                    onClick={loadStandardCategories}
                    className="px-3 py-1.5 rounded-lg border border-emerald-500/50 text-emerald-500 hover:bg-emerald-500 hover:text-black text-xs font-mono font-bold flex items-center gap-1.5 transition-colors"
                >
                    <Plus size={13} /> CHARGER CATÉGORIES STANDARDS
                </button>
            </div>

            <div className="p-6 md:p-8 space-y-10">
                {/* 1. Catégories & Plafonds mensuels */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Sorties */}
                    <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 space-y-4">
                        <h4 className="text-xs font-mono font-bold uppercase text-rose-500">Catégories Sorties (-) & Budgets (€/mois)</h4>
                        <form onSubmit={(e) => addCategory('expense', e)} className="flex gap-2">
                            <input
                                type="text"
                                value={newExpCat}
                                onChange={(e) => setNewExpCat(e.target.value)}
                                placeholder="Nouvelle catégorie sortie..."
                                className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none"
                            />
                            <button type="submit" className="px-3 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black text-xs font-mono font-bold">
                                <Plus size={14} />
                            </button>
                        </form>
                        <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
                            {(budgetConfig.budgetCategories?.expense || []).map((cat, idx) => {
                                const key = `expense-${idx}`;
                                const pole = findPoleForCat('expense', cat);
                                const bVal = budgetConfig.categoryBudgets?.[cat] || 0;
                                const pinned = (budgetConfig.pinnedBudgets || []).includes(cat);
                                const catColor = expenseColorMap[cat] || '#ef4444';
                                const hasCustomColor = Boolean(budgetConfig.categoryColors?.[cat]);
                                return (
                                    <div key={key} className="p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center gap-2 text-xs">
                                        <input
                                            type="color"
                                            value={catColor}
                                            onChange={(e) => setCategoryColor(cat, e.target.value)}
                                            className="w-5 h-5 p-0 border border-zinc-200 dark:border-zinc-700 rounded cursor-pointer bg-transparent shrink-0"
                                            title="Couleur de la catégorie dans les graphiques"
                                        />
                                        {hasCustomColor && (
                                            <button
                                                type="button"
                                                onClick={() => setCategoryColor(cat, null)}
                                                className="p-0.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-white shrink-0"
                                                title="Réinitialiser la couleur automatique"
                                            >
                                                <RotateCcw size={11} />
                                            </button>
                                        )}
                                        <input
                                            type="text"
                                            value={catDrafts[key] ?? cat}
                                            onChange={(e) => setCatDrafts(prev => ({ ...prev, [key]: e.target.value }))}
                                            className="flex-1 min-w-[120px] bg-transparent text-zinc-900 dark:text-white font-medium outline-none"
                                        />
                                        {pole && (
                                            <span className="px-1.5 py-0.5 rounded text-[9px] font-mono border" style={{ borderColor: pole.couleur, color: pole.couleur }}>
                                                {pole.nom}
                                            </span>
                                        )}
                                        <div className="flex items-center gap-1">
                                            <input
                                                type="number"
                                                min="0"
                                                step="10"
                                                value={budgetDrafts[cat] ?? bVal}
                                                onChange={(e) => setBudgetDrafts(prev => ({ ...prev, [cat]: e.target.value }))}
                                                className="w-16 px-2 py-1 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 font-mono text-zinc-900 dark:text-white"
                                                title="Plafond €/mois"
                                            />
                                            <button type="button" onClick={() => { renameCategory('expense', idx); saveBudgetCeiling(catDrafts[key] ?? cat); }} className="p-1 text-emerald-500 hover:bg-emerald-500/10 rounded" title="Sauver">
                                                <Check size={13} />
                                            </button>
                                            {bVal > 0 && (
                                                <button type="button" onClick={() => togglePin(cat)} className={`p-1 rounded ${pinned ? 'text-amber-400' : 'text-zinc-500'}`} title="Épingler au Dashboard">
                                                    <Pin size={12} />
                                                </button>
                                            )}
                                            <button type="button" onClick={() => deleteCategory('expense', idx)} className="p-1 text-rose-500 hover:bg-rose-500/10 rounded">
                                                <Trash2 size={12} />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Entrées */}
                    <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 space-y-4">
                        <h4 className="text-xs font-mono font-bold uppercase text-emerald-500">Catégories Entrées (+)</h4>
                        <form onSubmit={(e) => addCategory('income', e)} className="flex gap-2">
                            <input
                                type="text"
                                value={newIncCat}
                                onChange={(e) => setNewIncCat(e.target.value)}
                                placeholder="Nouvelle catégorie entrée..."
                                className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none"
                            />
                            <button type="submit" className="px-3 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black text-xs font-mono font-bold">
                                <Plus size={14} />
                            </button>
                        </form>
                        <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
                            {(budgetConfig.budgetCategories?.income || []).map((cat, idx) => {
                                const key = `income-${idx}`;
                                const pole = findPoleForCat('income', cat);
                                const catColor = incomeColorMap[cat] || '#10b981';
                                const hasCustomColor = Boolean(budgetConfig.categoryColors?.[cat]);
                                return (
                                    <div key={key} className="p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 flex items-center gap-2 text-xs">
                                        <input
                                            type="color"
                                            value={catColor}
                                            onChange={(e) => setCategoryColor(cat, e.target.value)}
                                            className="w-5 h-5 p-0 border border-zinc-200 dark:border-zinc-700 rounded cursor-pointer bg-transparent shrink-0"
                                            title="Couleur de la catégorie dans les graphiques"
                                        />
                                        {hasCustomColor && (
                                            <button
                                                type="button"
                                                onClick={() => setCategoryColor(cat, null)}
                                                className="p-0.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-white shrink-0"
                                                title="Réinitialiser la couleur automatique"
                                            >
                                                <RotateCcw size={11} />
                                            </button>
                                        )}
                                        <input
                                            type="text"
                                            value={catDrafts[key] ?? cat}
                                            onChange={(e) => setCatDrafts(prev => ({ ...prev, [key]: e.target.value }))}
                                            className="flex-1 bg-transparent text-zinc-900 dark:text-white font-medium outline-none"
                                        />
                                        {pole && (
                                            <span className="px-1.5 py-0.5 rounded text-[9px] font-mono border" style={{ borderColor: pole.couleur, color: pole.couleur }}>
                                                {pole.nom}
                                            </span>
                                        )}
                                        <button type="button" onClick={() => renameCategory('income', idx)} className="p-1 text-emerald-500 hover:bg-emerald-500/10 rounded">
                                            <Check size={13} />
                                        </button>
                                        <button type="button" onClick={() => deleteCategory('income', idx)} className="p-1 text-rose-500 hover:bg-rose-500/10 rounded">
                                            <Trash2 size={12} />
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* 2. Pôles de diagnostic */}
                <div className="space-y-4">
                    <div>
                        <h4 className="text-xs font-mono font-bold uppercase text-zinc-900 dark:text-white">Configuration des Pôles de Diagnostic</h4>
                        <p className="text-xs text-zinc-500">Regroupez vos catégories dans des pôles colorés (utilisés dans Analyses).</p>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {[
                            { type: 'expense', title: 'Pôles Sorties (Dépenses)', colorClass: 'text-rose-500', newName: newPoleExpName, setNewName: setNewPoleExpName, newColor: newPoleExpColor, setNewColor: setNewPoleExpColor },
                            { type: 'income', title: 'Pôles Entrées (Revenus)', colorClass: 'text-emerald-500', newName: newPoleIncName, setNewName: setNewPoleIncName, newColor: newPoleIncColor, setNewColor: setNewPoleIncColor },
                        ].map(sec => (
                            <div key={sec.type} className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 space-y-4">
                                <h5 className={`text-xs font-mono font-bold uppercase ${sec.colorClass}`}>{sec.title}</h5>
                                <form onSubmit={(e) => addPole(sec.type, e)} className="flex items-center gap-2">
                                    <input
                                        type="text"
                                        value={sec.newName}
                                        onChange={(e) => sec.setNewName(e.target.value)}
                                        placeholder="Nom du nouveau pôle..."
                                        className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none"
                                    />
                                    <input type="color" value={sec.newColor} onChange={(e) => sec.setNewColor(e.target.value)} className="w-8 h-8 rounded cursor-pointer bg-transparent border-0" />
                                    <button type="submit" className="px-3 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black text-xs font-mono font-bold">
                                        + PÔLE
                                    </button>
                                </form>

                                <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                                    {(budgetConfig.diagnosticPoles?.[sec.type] || []).map(pole => (
                                        <div
                                            key={pole.id}
                                            className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 space-y-2.5"
                                            style={{ borderLeftWidth: '4px', borderLeftColor: pole.couleur }}
                                        >
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex items-center gap-2">
                                                    <input
                                                        type="color"
                                                        value={pole.couleur || '#ffffff'}
                                                        onChange={(e) => updatePole(sec.type, pole.id, { couleur: e.target.value })}
                                                        className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                                                    />
                                                    <div className="flex gap-1">
                                                        {PRESET_POLE_COLORS.map(c => (
                                                            <button
                                                                key={c}
                                                                type="button"
                                                                onClick={() => updatePole(sec.type, pole.id, { couleur: c })}
                                                                className="w-3 h-3 rounded-full border border-zinc-600"
                                                                style={{ backgroundColor: c }}
                                                            />
                                                        ))}
                                                    </div>
                                                    <input
                                                        type="text"
                                                        defaultValue={pole.nom}
                                                        onBlur={(e) => e.target.value.trim() && updatePole(sec.type, pole.id, { nom: e.target.value.trim() })}
                                                        className="px-2 py-1 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold outline-none"
                                                        style={{ color: pole.couleur }}
                                                    />
                                                </div>
                                                <button type="button" onClick={() => deletePole(sec.type, pole.id, pole.nom)} className="text-rose-500 hover:underline text-[10px] font-mono font-bold">
                                                    SUPPRIMER
                                                </button>
                                            </div>
                                            <div className="flex flex-wrap gap-1.5">
                                                {(budgetConfig.budgetCategories?.[sec.type] || []).map(cat => {
                                                    const assigned = (pole.categories || []).includes(cat);
                                                    return (
                                                        <button
                                                            key={cat}
                                                            type="button"
                                                            onClick={() => toggleCategoryInPole(sec.type, pole.id, cat)}
                                                            className={`px-2 py-0.5 rounded text-[10px] font-mono border transition-colors ${
                                                                assigned ? 'text-black font-bold border-transparent' : 'bg-zinc-50 dark:bg-[#09090b] border-zinc-200 dark:border-zinc-800 text-zinc-500'
                                                            }`}
                                                            style={assigned ? { backgroundColor: pole.couleur } : undefined}
                                                        >
                                                            {cat}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

            </div>
        </div>
    );
}
