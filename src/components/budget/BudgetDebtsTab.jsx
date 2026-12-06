import { useMemo, useState } from 'react';
import {
    Plus, Trash2, CheckCircle2, HandCoins
} from 'lucide-react';
import {
    getTodayISO,
    formatEuro,
    getVisibleAccounts,
    calculateNextOccurrence,
} from '../../utils/budgetEngine';

export default function BudgetDebtsTab({
    accounts,
    budgetConfig,
    onUpdateSettings,
    onCreateDebtTransaction,
}) {
    const today = getTodayISO();
    const visibleAccounts = useMemo(
        () => getVisibleAccounts(accounts, budgetConfig.hiddenAccounts),
        [accounts, budgetConfig.hiddenAccounts]
    );

    const [accountFilter, setAccountFilter] = useState('ALL');
    const [statusFilter, setStatusFilter] = useState('encours'); // encours | on_me_doit | je_dois | echelonne | solde

    // Formulaire
    const [nature, setNature] = useState('on_me_doit');
    const [tiers, setTiers] = useState('');
    const [description, setDescription] = useState('');
    const [amount, setAmount] = useState('');
    const [accountId, setAccountId] = useState(visibleAccounts[0]?.id || accounts[0]?.id || '');
    const [category, setCategory] = useState('Remboursement de prêt / dette reçue');
    const [nbEch, setNbEch] = useState(3);
    const [mensualite, setMensualite] = useState('');
    const [nextDate, setNextDate] = useState(today);

    const debts = useMemo(() => budgetConfig.budgetDebts || [], [budgetConfig.budgetDebts]);

    const activeCategories = nature === 'on_me_doit'
        ? (budgetConfig.budgetCategories?.income || [])
        : (budgetConfig.budgetCategories?.expense || []);

    const handleNatureChange = (nextNature) => {
        setNature(nextNature);
        const list = nextNature === 'on_me_doit'
            ? (budgetConfig.budgetCategories?.income || [])
            : (budgetConfig.budgetCategories?.expense || []);
        const match = list.find(c =>
            nextNature === 'on_me_doit'
                ? c.toLowerCase().includes('rembours')
                : (c.toLowerCase().includes('dette') || c.toLowerCase().includes('crédit'))
        );
        setCategory(match || list[0] || 'Autre');
    };

    const handleAmountChange = (val) => {
        setAmount(val);
        if (nature === 'echelonne') {
            const total = parseFloat(val) || 0;
            const nb = parseInt(nbEch, 10) || 1;
            if (total > 0 && nb > 0) setMensualite((total / nb).toFixed(2));
        }
    };

    const handleNbEchChange = (val) => {
        setNbEch(val);
        if (nature === 'echelonne') {
            const total = parseFloat(amount) || 0;
            const nb = parseInt(val, 10) || 1;
            if (total > 0 && nb > 0) setMensualite((total / nb).toFixed(2));
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        const total = parseFloat(amount);
        if (!tiers.trim() || !description.trim() || isNaN(total) || total <= 0) return;

        const newDebt = {
            id: `det_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            nature,
            tiers: tiers.trim(),
            description: description.trim(),
            category,
            montantTotal: total,
            montantReste: total,
            compteId: accountId,
            dateCreation: today,
            statut: 'en_cours',
        };

        if (nature === 'echelonne') {
            const nb = Math.max(2, parseInt(nbEch, 10) || 3);
            let mens = parseFloat(mensualite);
            if (isNaN(mens) || mens <= 0) mens = parseFloat((total / nb).toFixed(2));
            newDebt.nbMensualitesTotal = nb;
            newDebt.nbMensualitesPayees = 0;
            newDebt.montantMensualite = mens;
            newDebt.prochaineDate = nextDate || today;
        }

        onUpdateSettings({ budgetDebts: [newDebt, ...debts] });
        setTiers('');
        setDescription('');
        setAmount('');
        setMensualite('');
    };

    const computed = useMemo(() => {
        let totalOnMeDoit = 0;
        let totalJeDois = 0;
        let totalEch = 0;

        debts.forEach(d => {
            if (accountFilter !== 'ALL' && String(d.compteId) !== String(accountFilter)) return;
            const reste = Number(d.montantReste) || 0;
            if (d.statut === 'solde' || reste <= 0) return;
            if (d.nature === 'on_me_doit') totalOnMeDoit += reste;
            else if (d.nature === 'je_dois') totalJeDois += reste;
            else if (d.nature === 'echelonne') totalEch += reste;
        });

        const filtered = debts.filter(d => {
            if (accountFilter !== 'ALL' && String(d.compteId) !== String(accountFilter)) return false;
            const isSolde = d.statut === 'solde' || Number(d.montantReste) <= 0;
            if (statusFilter === 'encours') return !isSolde;
            if (statusFilter === 'solde') return isSolde;
            return d.nature === statusFilter && !isSolde;
        });

        return {
            totalOnMeDoit,
            totalJeDois,
            totalEch,
            balance: totalOnMeDoit - (totalJeDois + totalEch),
            filtered,
        };
    }, [debts, accountFilter, statusFilter]);

    const handleCollect = (item) => {
        const reste = Number(item.montantReste) || 0;
        const input = window.prompt(`Montant encaissé de ${item.tiers} (Reste : ${formatEuro(reste)}) :`, reste.toFixed(2));
        if (!input) return;
        const val = parseFloat(input.replace(',', '.'));
        if (isNaN(val) || val <= 0) return;

        onCreateDebtTransaction({
            type: 'income',
            accountId: item.compteId,
            category: item.category || 'Remboursement de prêt / dette reçue',
            description: `[REMBOURSEMENT REÇU] ${item.tiers} : ${item.description}`,
            amount: val,
        });

        const nextReste = Math.max(0, Math.round((reste - val) * 100) / 100);
        const nextDebts = debts.map(d => d.id === item.id ? {
            ...d,
            montantReste: nextReste,
            statut: nextReste <= 0 ? 'solde' : 'en_cours',
        } : d);
        onUpdateSettings({ budgetDebts: nextDebts });
    };

    const handleSettle = (item) => {
        const reste = Number(item.montantReste) || 0;
        const input = window.prompt(`Montant remboursé à ${item.tiers} (Reste : ${formatEuro(reste)}) :`, reste.toFixed(2));
        if (!input) return;
        const val = parseFloat(input.replace(',', '.'));
        if (isNaN(val) || val <= 0) return;

        onCreateDebtTransaction({
            type: 'expense',
            accountId: item.compteId,
            category: item.category || 'Remboursement dette / prêt personnel',
            description: `[REMBOURSEMENT DETTE] ${item.tiers} : ${item.description}`,
            amount: val,
        });

        const nextReste = Math.max(0, Math.round((reste - val) * 100) / 100);
        const nextDebts = debts.map(d => d.id === item.id ? {
            ...d,
            montantReste: nextReste,
            statut: nextReste <= 0 ? 'solde' : 'en_cours',
        } : d);
        onUpdateSettings({ budgetDebts: nextDebts });
    };

    const handlePayInstallment = (item) => {
        const mens = Number(item.montantMensualite) || Number(item.montantReste) || 0;
        const payees = (item.nbMensualitesPayees || 0) + 1;
        const totalEch = item.nbMensualitesTotal || 1;
        if (!window.confirm(`Régler l'échéance ${payees}/${totalEch} de ${formatEuro(mens)} pour "${item.description}" ?`)) return;

        onCreateDebtTransaction({
            type: 'expense',
            accountId: item.compteId,
            category: item.category || 'Autre dépense',
            description: `[PAIEMENT ${payees}/${totalEch}] ${item.tiers} : ${item.description}`,
            amount: mens,
        });

        const nextReste = Math.max(0, Math.round(((Number(item.montantReste) || 0) - mens) * 100) / 100);
        const done = payees >= totalEch || nextReste <= 0;
        const nextDateStr = (!done && item.prochaineDate)
            ? calculateNextOccurrence(item.prochaineDate, { type: 'months', interval: 1 })
            : item.prochaineDate;

        const nextDebts = debts.map(d => d.id === item.id ? {
            ...d,
            nbMensualitesPayees: payees,
            montantReste: done ? 0 : nextReste,
            statut: done ? 'solde' : 'en_cours',
            prochaineDate: nextDateStr,
        } : d);
        onUpdateSettings({ budgetDebts: nextDebts });
    };

    const handleDelete = (item) => {
        if (!window.confirm(`Supprimer définitivement le dossier "${item.description}" ?`)) return;
        onUpdateSettings({ budgetDebts: debts.filter(d => d.id !== item.id) });
    };

    const getAccName = (id) => accounts.find(a => String(a.id) === String(id))?.name || 'Compte';

    return (
        <div className="space-y-6">
            {/* Barre supérieure */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 py-3">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white flex items-center gap-2">
                    <HandCoins size={14} /> Dettes, Avances & Paiements Échelonnés
                </span>
                <select
                    value={accountFilter}
                    onChange={(e) => setAccountFilter(e.target.value)}
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold text-zinc-900 dark:text-white outline-none"
                >
                    <option value="ALL">TOUS LES COMPTES ({visibleAccounts.length})</option>
                    {visibleAccounts.map(a => (
                        <option key={a.id} value={a.id}>{a.name.toUpperCase()}</option>
                    ))}
                </select>
            </div>

            {/* 4 KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <p className="text-[10px] font-mono uppercase text-zinc-500">On Me Doit (À Récupérer)</p>
                    <p className="text-2xl font-mono font-bold text-emerald-500 mt-1.5">{formatEuro(computed.totalOnMeDoit)}</p>
                </div>
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <p className="text-[10px] font-mono uppercase text-zinc-500">Je Dois (À Rembourser)</p>
                    <p className="text-2xl font-mono font-bold text-rose-500 mt-1.5">{formatEuro(computed.totalJeDois)}</p>
                </div>
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <p className="text-[10px] font-mono uppercase text-zinc-500">Reste Paiements 3X / 4X</p>
                    <p className="text-2xl font-mono font-bold text-amber-400 mt-1.5">{formatEuro(computed.totalEch)}</p>
                </div>
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <p className="text-[10px] font-mono uppercase text-zinc-500">Balance Nette Dettes</p>
                    <p className={`text-2xl font-mono font-bold mt-1.5 ${computed.balance >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                        {computed.balance >= 0 ? '+' : ''}{formatEuro(computed.balance)}
                    </p>
                </div>
            </div>

            {/* Corps principal */}
            <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-6">
                {/* Formulaire nouveau dossier */}
                <form onSubmit={handleSubmit} className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-3.5 h-fit">
                    <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white pb-2 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2">
                        <Plus size={14} /> Nouveau Dossier
                    </h4>

                    <div>
                        <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Nature du dossier</label>
                        <select value={nature} onChange={(e) => handleNatureChange(e.target.value)} className="w-full p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none">
                            <option value="on_me_doit">ON ME DOIT (Avancé / Prêté)</option>
                            <option value="je_dois">JE DOIS (Emprunté)</option>
                            <option value="echelonne">ACHAT EN PLUSIEURS FOIS (3X, 4X...)</option>
                        </select>
                    </div>

                    <div>
                        <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Tiers / Bénéficiaire</label>
                        <input type="text" value={tiers} onChange={(e) => setTiers(e.target.value)} placeholder="Nom de la personne / enseigne" required className="w-full p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none" />
                    </div>

                    <div>
                        <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Description</label>
                        <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Motif..." required className="w-full p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none" />
                    </div>

                    <div>
                        <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Montant Total (€)</label>
                        <input type="number" step="0.01" min="0.01" value={amount} onChange={(e) => handleAmountChange(e.target.value)} placeholder="0.00" required className="w-full p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold text-zinc-900 dark:text-white outline-none" />
                    </div>

                    <div>
                        <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Compte rattaché</label>
                        <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className="w-full p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none">
                            {visibleAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                        </select>
                    </div>

                    <div>
                        <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Catégorie d'affectation</label>
                        <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none">
                            {activeCategories.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                    </div>

                    {nature === 'echelonne' && (
                        <div className="p-3 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                            <p className="text-[10px] font-mono font-bold uppercase text-amber-400">Échéancier</p>
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className="block text-[10px] font-mono text-zinc-500 mb-1">Nb échéances</label>
                                    <input type="number" min="2" max="60" value={nbEch} onChange={(e) => handleNbEchChange(e.target.value)} className="w-full p-2 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-900 dark:text-white" />
                                </div>
                                <div>
                                    <label className="block text-[10px] font-mono text-zinc-500 mb-1">Mensualité (€)</label>
                                    <input type="number" step="0.01" min="0.01" value={mensualite} onChange={(e) => setMensualite(e.target.value)} required className="w-full p-2 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-900 dark:text-white" />
                                </div>
                            </div>
                            <div>
                                <label className="block text-[10px] font-mono text-zinc-500 mb-1">Prochaine échéance</label>
                                <input type="date" value={nextDate} onChange={(e) => setNextDate(e.target.value)} className="w-full p-2 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-900 dark:text-white" />
                            </div>
                        </div>
                    )}

                    <button type="submit" className="w-full py-2.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black font-mono font-bold text-xs uppercase hover:opacity-90">
                        Enregistrer le dossier
                    </button>
                </form>

                {/* Liste des dossiers */}
                <div className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                        <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
                            Dossiers en Cours & Soldés
                        </h4>
                        <div className="flex flex-wrap gap-1.5">
                            {[
                                { id: 'encours', label: 'En cours' },
                                { id: 'on_me_doit', label: 'On me doit' },
                                { id: 'je_dois', label: 'Je dois' },
                                { id: 'echelonne', label: '3X / 4X' },
                                { id: 'solde', label: 'Soldés' },
                            ].map(f => (
                                <button
                                    key={f.id}
                                    type="button"
                                    onClick={() => setStatusFilter(f.id)}
                                    className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold uppercase border ${
                                        statusFilter === f.id
                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white'
                                            : 'bg-white dark:bg-[#111113] text-zinc-500 border-zinc-200 dark:border-zinc-800'
                                    }`}
                                >
                                    {f.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {computed.filtered.length === 0 ? (
                        <p className="text-xs text-zinc-500 text-center py-10">Aucun dossier dans cette sélection.</p>
                    ) : (
                        <div className="space-y-2.5">
                            {computed.filtered.map(item => {
                                const reste = Math.max(0, Number(item.montantReste) || 0);
                                const isSolde = item.statut === 'solde' || reste <= 0;
                                return (
                                    <div key={item.id} className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-2 mb-1">
                                                <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border ${
                                                    item.nature === 'on_me_doit'
                                                        ? 'border-emerald-500/40 text-emerald-500'
                                                        : item.nature === 'je_dois'
                                                            ? 'border-rose-500/40 text-rose-500'
                                                            : 'border-amber-500/40 text-amber-400'
                                                }`}>
                                                    {item.nature === 'on_me_doit' ? 'ON ME DOIT' : item.nature === 'je_dois' ? 'JE DOIS' : '3X/4X'}
                                                </span>
                                                <span className="text-sm font-bold text-zinc-900 dark:text-white">{item.description}</span>
                                                {isSolde && (
                                                    <span className="px-1.5 py-0.5 rounded border border-emerald-500/40 text-emerald-500 text-[9px] font-mono font-bold">SOLDÉ</span>
                                                )}
                                            </div>
                                            <p className="text-[11px] font-mono text-zinc-500">
                                                Tiers : <span className="text-zinc-900 dark:text-zinc-200">{item.tiers}</span> • Compte : {getAccName(item.compteId)} • Total : {formatEuro(item.montantTotal)}
                                                {item.nature === 'echelonne' && !isSolde && ` • Échéance ${item.nbMensualitesPayees || 0}/${item.nbMensualitesTotal || 1}`}
                                                {item.prochaineDate && !isSolde && ` • Prochaine : ${item.prochaineDate}`}
                                            </p>
                                        </div>

                                        <div className="flex items-center gap-2.5 shrink-0">
                                            <span className={`font-mono font-bold text-sm ${
                                                isSolde ? 'text-zinc-500' : item.nature === 'on_me_doit' ? 'text-emerald-500' : item.nature === 'je_dois' ? 'text-rose-500' : 'text-amber-400'
                                            }`}>
                                                {formatEuro(reste)}
                                            </span>

                                            {!isSolde && item.nature === 'on_me_doit' && (
                                                <button type="button" onClick={() => handleCollect(item)} className="px-2.5 py-1 rounded border border-emerald-500/50 text-emerald-500 hover:bg-emerald-500 hover:text-black text-[10px] font-mono font-bold flex items-center gap-1">
                                                    <CheckCircle2 size={11} /> ENCAISSER
                                                </button>
                                            )}
                                            {!isSolde && item.nature === 'je_dois' && (
                                                <button type="button" onClick={() => handleSettle(item)} className="px-2.5 py-1 rounded border border-amber-500/50 text-amber-400 hover:bg-amber-500 hover:text-black text-[10px] font-mono font-bold">
                                                    RÉGLER
                                                </button>
                                            )}
                                            {!isSolde && item.nature === 'echelonne' && (
                                                <button type="button" onClick={() => handlePayInstallment(item)} className="px-2.5 py-1 rounded border border-emerald-500/50 text-emerald-500 hover:bg-emerald-500 hover:text-black text-[10px] font-mono font-bold">
                                                    PAYER ÉCHÉANCE
                                                </button>
                                            )}
                                            <button type="button" onClick={() => handleDelete(item)} className="p-1.5 rounded border border-rose-500/40 text-rose-500 hover:bg-rose-500 hover:text-white" title="Supprimer">
                                                <Trash2 size={12} />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
