import { useState } from 'react';
import { X, Plus, Trash2, RotateCcw } from 'lucide-react';
import { DEFAULT_DEPARTMENTS } from '../../utils/prospectionDefaults';

export default function DeptManageModal({ departments, onSaveDepartments, onClose }) {
    const [newCode, setNewCode] = useState('');
    const [newName, setNewName] = useState('');

    const handleAdd = (e) => {
        e.preventDefault();
        const code = newCode.trim().toUpperCase();
        const name = newName.trim();
        if (!code || !name) return;
        if (departments.some(d => d.code.toLowerCase() === code.toLowerCase())) {
            alert('Ce code département existe déjà.');
            return;
        }
        onSaveDepartments([...departments, { code, name }]);
        setNewCode('');
        setNewName('');
    };

    const handleUpdate = (idx, field, value) => {
        const next = departments.map((d, i) => i === idx ? { ...d, [field]: value } : d);
        onSaveDepartments(next);
    };

    const handleRemove = (code) => {
        onSaveDepartments(departments.filter(d => d.code !== code));
    };

    return (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4" onClick={onClose}>
            <div className="w-full max-w-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4 shadow-2xl" onClick={e => e.stopPropagation()}>
                <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
                    <h3 className="text-xs font-mono font-bold uppercase text-zinc-900 dark:text-white">Départements</h3>
                    <button type="button" onClick={onClose} className="text-zinc-500 hover:text-zinc-900 dark:hover:text-white"><X size={16} /></button>
                </div>

                <form onSubmit={handleAdd} className="flex gap-2">
                    <input
                        type="text"
                        value={newCode}
                        onChange={(e) => setNewCode(e.target.value)}
                        placeholder="Code (ex: 66)"
                        className="w-24 px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-900 dark:text-white outline-none"
                        required
                    />
                    <input
                        type="text"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="Nom du département"
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none"
                        required
                    />
                    <button type="submit" className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black text-xs font-mono font-bold flex items-center gap-1">
                        <Plus size={13} /> Ajouter
                    </button>
                </form>

                <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                    {departments.map((d, idx) => (
                        <div key={`${d.code}-${idx}`} className="flex items-center gap-2 p-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs">
                            <input
                                type="text"
                                defaultValue={d.code}
                                onBlur={(e) => e.target.value.trim() && handleUpdate(idx, 'code', e.target.value.trim())}
                                className="w-16 px-2 py-1 rounded bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 font-mono text-zinc-900 dark:text-white outline-none"
                            />
                            <input
                                type="text"
                                defaultValue={d.name}
                                onBlur={(e) => e.target.value.trim() && handleUpdate(idx, 'name', e.target.value.trim())}
                                className="flex-1 px-2 py-1 rounded bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 outline-none"
                            />
                            <button type="button" onClick={() => handleRemove(d.code)} className="p-1 text-zinc-500 hover:text-rose-500">
                                <Trash2 size={13} />
                            </button>
                        </div>
                    ))}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-zinc-200 dark:border-zinc-800 text-xs">
                    <button
                        type="button"
                        onClick={() => onSaveDepartments([...DEFAULT_DEPARTMENTS])}
                        className="px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white font-mono flex items-center gap-1"
                    >
                        <RotateCcw size={12} /> Défaut
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-3 py-1 rounded bg-zinc-900 dark:bg-white text-white dark:text-black font-mono font-bold"
                    >
                        Fermer
                    </button>
                </div>
            </div>
        </div>
    );
}
