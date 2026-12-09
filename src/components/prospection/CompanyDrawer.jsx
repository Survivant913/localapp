import { useState } from 'react';
import { X, Plus, Trash2, PhoneCall } from 'lucide-react';
import { PROSPECTION_STATUSES } from '../../utils/prospectionDefaults';

export default function CompanyDrawer({
    company,
    departments,
    materials,
    onSave,
    onDelete,
    onAddMaterialTag,
    onRemoveMaterialTag,
    onClose,
}) {
    const [form, setForm] = useState({
        ...company,
        materials: Array.isArray(company.materials) ? [...company.materials] : [],
        logs: Array.isArray(company.logs) ? [...company.logs] : [],
    });
    const [newTag, setNewTag] = useState('');
    const [logText, setLogText] = useState('');

    const toggleMaterial = (mat) => {
        setForm(prev => ({
            ...prev,
            materials: prev.materials.includes(mat)
                ? prev.materials.filter(m => m !== mat)
                : [...prev.materials, mat],
        }));
    };

    const handleAddCustomTag = () => {
        const clean = newTag.trim();
        if (!clean) return;
        onAddMaterialTag(clean);
        if (!form.materials.includes(clean)) {
            setForm(prev => ({ ...prev, materials: [...prev.materials, clean] }));
        }
        setNewTag('');
    };

    const handleAddLog = () => {
        const txt = logText.trim();
        if (!txt) return;
        const stamp = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) + ' ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
        const nextLogs = [{ date: stamp, text: txt }, ...form.logs];
        const nextForm = { ...form, logs: nextLogs };
        setForm(nextForm);
        setLogText('');
        onSave(nextForm, false);
    };

    return (
        <div className="fixed inset-0 z-50 bg-black/70 flex justify-end" onClick={onClose}>
            <div
                className="w-full max-w-lg bg-white dark:bg-[#111113] border-l border-zinc-200 dark:border-zinc-800 h-full flex flex-col overflow-hidden"
                onClick={e => e.stopPropagation()}
            >
                <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                    <h3 className="text-sm font-mono font-bold uppercase text-zinc-900 dark:text-white truncate">{form.name || 'Fiche Entreprise'}</h3>
                    <button type="button" onClick={onClose} className="text-zinc-500 hover:text-zinc-900 dark:hover:text-white"><X size={16} /></button>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
                    <div className="grid grid-cols-3 gap-2">
                        <div className="col-span-2">
                            <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Nom</label>
                            <input type="text" value={form.name || ''} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white outline-none" />
                        </div>
                        <div>
                            <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Dépt</label>
                            <select value={form.dept || ''} onChange={e => setForm(p => ({ ...p, dept: e.target.value }))} className="w-full px-2.5 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white outline-none">
                                {departments.map(d => <option key={d.code} value={d.code}>{d.code} · {d.name}</option>)}
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Téléphone</label>
                            <input type="text" value={form.phone || ''} onChange={e => setForm(p => ({ ...p, phone: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 font-mono text-zinc-900 dark:text-white outline-none" />
                        </div>
                        <div>
                            <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Email</label>
                            <input type="email" value={form.email || ''} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white outline-none" />
                        </div>
                    </div>

                    <div>
                        <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Adresse</label>
                        <input type="text" value={form.address || ''} onChange={e => setForm(p => ({ ...p, address: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white outline-none" />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Statut</label>
                            <select value={form.status || 'À appeler'} onChange={e => setForm(p => ({ ...p, status: e.target.value }))} className="w-full px-2.5 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white outline-none">
                                {PROSPECTION_STATUSES.map(st => <option key={st} value={st}>{st}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Date de relance</label>
                            <input type="date" value={form.followUpDate || ''} onChange={e => setForm(p => ({ ...p, followUpDate: e.target.value }))} className="w-full px-2.5 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 font-mono text-zinc-900 dark:text-white outline-none" />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Action à suivre</label>
                            <input type="text" value={form.action || ''} onChange={e => setForm(p => ({ ...p, action: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white outline-none" />
                        </div>
                        <div>
                            <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Période</label>
                            <input type="text" value={form.period || ''} onChange={e => setForm(p => ({ ...p, period: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white outline-none" />
                        </div>
                    </div>

                    {/* Tags */}
                    <div className="space-y-2">
                        <label className="block text-[10px] font-mono uppercase text-zinc-500">Tags</label>
                        <div className="flex flex-wrap gap-1.5">
                            {materials.length === 0 && (
                                <span className="text-[11px] font-mono text-zinc-500">Aucun tag créé.</span>
                            )}
                            {materials.map(mat => {
                                const active = form.materials.includes(mat);
                                return (
                                    <div
                                        key={mat}
                                        className={`inline-flex items-center gap-1 rounded text-[11px] font-mono border ${
                                            active ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white font-bold' : 'bg-zinc-50 dark:bg-[#09090b] text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800'
                                        }`}
                                    >
                                        <button
                                            type="button"
                                            onClick={() => toggleMaterial(mat)}
                                            className="pl-2 py-1 pr-1"
                                        >
                                            {mat}
                                        </button>
                                        {onRemoveMaterialTag && (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setForm(prev => ({ ...prev, materials: prev.materials.filter(m => m !== mat) }));
                                                    onRemoveMaterialTag(mat);
                                                }}
                                                className="pr-1.5 py-1 hover:text-rose-500 text-zinc-500"
                                                title={`Supprimer le tag "${mat}"`}
                                            >
                                                <X size={11} />
                                            </button>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                        <div className="flex gap-1.5">
                            <input type="text" value={newTag} onChange={e => setNewTag(e.target.value)} placeholder="Nouveau tag..." className="flex-1 px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white outline-none" />
                            <button type="button" onClick={handleAddCustomTag} className="px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 font-mono flex items-center gap-1">
                                <Plus size={12} /> Tag
                            </button>
                        </div>
                    </div>

                    <div>
                        <label className="block text-[10px] font-mono uppercase text-zinc-500 mb-1">Notes</label>
                        <textarea value={form.notes || ''} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} rows={3} className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white outline-none resize-none" />
                    </div>

                    {/* Journal d'appels */}
                    <div className="space-y-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                        <label className="block text-[10px] font-mono uppercase text-zinc-500 flex items-center gap-1.5">
                            <PhoneCall size={11} /> Journal d'appels ({form.calls || 0})
                        </label>
                        <div className="flex gap-1.5">
                            <input
                                type="text"
                                value={logText}
                                onChange={e => setLogText(e.target.value)}
                                placeholder="Compte-rendu d'appel..."
                                onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), handleAddLog())}
                                className="flex-1 px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white outline-none"
                            />
                            <button type="button" onClick={handleAddLog} className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black font-mono font-bold">
                                Ajouter
                            </button>
                        </div>
                        <div className="space-y-1.5 max-h-40 overflow-y-auto">
                            {form.logs.map((l, idx) => (
                                <div key={idx} className="p-2 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[11px]">
                                    <span className="font-mono text-zinc-500 mr-2">[{l.date}]</span>
                                    <span className="text-zinc-800 dark:text-zinc-200">{l.text}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                    <button
                        type="button"
                        onClick={() => onDelete(form.id)}
                        className="px-3 py-2 rounded-lg border border-rose-500/40 text-rose-500 hover:bg-rose-500 hover:text-white text-xs font-mono font-bold flex items-center gap-1"
                    >
                        <Trash2 size={13} /> Supprimer
                    </button>
                    <button
                        type="button"
                        onClick={() => onSave(form, true)}
                        className="px-5 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black text-xs font-mono font-bold"
                    >
                        Enregistrer
                    </button>
                </div>
            </div>
        </div>
    );
}
