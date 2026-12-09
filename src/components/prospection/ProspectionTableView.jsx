import { useState } from 'react';
import { Phone, Mail, Copy, Trash2, FileText } from 'lucide-react';
import { PROSPECTION_STATUSES, getStatusBadgeClass } from '../../utils/prospectionDefaults';

export default function ProspectionTableView({
    companies,
    selectedIds,
    onToggleSelect,
    onToggleSelectAll,
    onInlineUpdate,
    onIncrementCall,
    onOpenDrawer,
    onOpenEmail,
    onDeleteCompany,
}) {
    const [copiedId, setCopiedId] = useState(null);
    const todayStr = new Date().toISOString().split('T')[0];

    const allChecked = companies.length > 0 && companies.every(c => selectedIds.includes(c.id));

    const copyText = (txt, id) => {
        if (!txt) return;
        navigator.clipboard?.writeText(txt);
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 1200);
    };

    if (companies.length === 0) {
        return (
            <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-xl py-14 text-center text-zinc-500 text-xs font-mono">
                Aucune entreprise dans cette sélection.
            </div>
        );
    }

    return (
        <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-xl overflow-hidden shadow-sm dark:shadow-none">
            <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="bg-zinc-50 dark:bg-[#09090b] border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            <th className="py-3 px-3 w-9 text-center">
                                <input
                                    type="checkbox"
                                    checked={allChecked}
                                    onChange={(e) => onToggleSelectAll(e.target.checked)}
                                    className="accent-zinc-900 dark:accent-white cursor-pointer"
                                />
                            </th>
                            <th className="py-3 px-3">Entreprise / Adresse</th>
                            <th className="py-3 px-3">Téléphone & Email</th>
                            <th className="py-3 px-3">Statut</th>
                            <th className="py-3 px-3">Action à suivre</th>
                            <th className="py-3 px-3">Période / Relance</th>
                            <th className="py-3 px-3">Notes & Tags</th>
                            <th className="py-3 px-3 text-right">Outils</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800/80 text-xs">
                        {companies.map(c => {
                            const isSelected = selectedIds.includes(c.id);
                            const isOverdue = c.followUpDate && c.followUpDate <= todayStr;
                            return (
                                <tr key={c.id} className={`hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors ${isSelected ? 'bg-zinc-100 dark:bg-zinc-900/80' : ''}`}>
                                    <td className="py-3 px-3 text-center align-top">
                                        <input
                                            type="checkbox"
                                            checked={isSelected}
                                            onChange={(e) => onToggleSelect(c.id, e.target.checked)}
                                            className="accent-zinc-900 dark:accent-white cursor-pointer mt-1"
                                        />
                                    </td>

                                    {/* Entreprise / Adresse */}
                                    <td className="py-3 px-3 align-top min-w-[210px]">
                                        <div className="flex items-center gap-2 mb-1">
                                            <button
                                                type="button"
                                                onClick={() => onOpenDrawer(c.id)}
                                                className="font-bold text-zinc-900 dark:text-white hover:underline text-left"
                                            >
                                                {c.name || 'Sans nom'}
                                            </button>
                                            {c.dept && (
                                                <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 font-mono text-[10px] text-zinc-600 dark:text-zinc-400">
                                                    {c.dept}
                                                </span>
                                            )}
                                        </div>
                                        {c.address && <p className="text-[11px] text-zinc-500 mb-1.5">{c.address}</p>}
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() => onIncrementCall(c.id)}
                                                className="px-2 py-0.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-300 dark:border-zinc-700 hover:border-zinc-900 dark:hover:border-white text-zinc-800 dark:text-zinc-200 font-mono text-[10px] font-bold"
                                            >
                                                +1 Appel ({c.calls || 0})
                                            </button>
                                            {c.lastCall && (
                                                <span className="text-[10px] font-mono text-zinc-500">{c.lastCall}</span>
                                            )}
                                        </div>
                                    </td>

                                    {/* Téléphone & Email */}
                                    <td className="py-3 px-3 align-top min-w-[180px] space-y-1.5">
                                        {c.phone ? (
                                            <div className="flex items-center gap-1.5">
                                                <a href={`tel:${c.phone}`} className="font-mono text-zinc-800 dark:text-zinc-200 hover:text-zinc-900 dark:hover:text-white flex items-center gap-1">
                                                    <Phone size={11} /> {c.phone}
                                                </a>
                                                <button
                                                    type="button"
                                                    onClick={() => copyText(c.phone, `${c.id}-tel`)}
                                                    className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                                    title="Copier"
                                                >
                                                    <Copy size={11} />
                                                </button>
                                                {copiedId === `${c.id}-tel` && <span className="text-[10px] font-mono text-emerald-500">OK</span>}
                                            </div>
                                        ) : (
                                            <span className="text-zinc-400 dark:text-zinc-600 font-mono text-[11px]">—</span>
                                        )}
                                        {c.email && (
                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => onOpenEmail(c.id)}
                                                    className="text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white flex items-center gap-1 truncate max-w-[160px]"
                                                >
                                                    <Mail size={11} /> {c.email}
                                                </button>
                                            </div>
                                        )}
                                    </td>

                                    {/* Statut Direct */}
                                    <td className="py-3 px-3 align-top">
                                        <select
                                            value={c.status || 'À appeler'}
                                            onChange={(e) => onInlineUpdate(c.id, 'status', e.target.value)}
                                            className={`px-2 py-1 rounded-lg border text-[11px] font-mono outline-none cursor-pointer ${getStatusBadgeClass(c.status)}`}
                                        >
                                            {PROSPECTION_STATUSES.map(st => (
                                                <option key={st} value={st} className="bg-white dark:bg-[#111113] text-zinc-900 dark:text-white">{st}</option>
                                            ))}
                                        </select>
                                    </td>

                                    {/* Action à suivre */}
                                    <td className="py-3 px-3 align-top min-w-[170px]">
                                        <input
                                            key={`${c.id}-action-${c.action || ''}`}
                                            type="text"
                                            defaultValue={c.action || ''}
                                            onBlur={(e) => {
                                                if (e.target.value !== (c.action || '')) onInlineUpdate(c.id, 'action', e.target.value);
                                            }}
                                            placeholder="Action..."
                                            className="w-full px-2 py-1 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 focus:border-zinc-500 text-zinc-800 dark:text-zinc-200 text-xs outline-none"
                                        />
                                    </td>

                                    {/* Période / Relance */}
                                    <td className="py-3 px-3 align-top min-w-[155px] space-y-1">
                                        <input
                                            key={`${c.id}-period-${c.period || ''}`}
                                            type="text"
                                            defaultValue={c.period || ''}
                                            onBlur={(e) => {
                                                if (e.target.value !== (c.period || '')) onInlineUpdate(c.id, 'period', e.target.value);
                                            }}
                                            placeholder="Période..."
                                            className="w-full px-2 py-1 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 focus:border-zinc-500 text-zinc-700 dark:text-zinc-300 text-[11px] outline-none"
                                        />
                                        <input
                                            type="date"
                                            value={c.followUpDate || ''}
                                            onChange={(e) => onInlineUpdate(c.id, 'followUpDate', e.target.value)}
                                            className={`w-full px-2 py-1 rounded bg-zinc-50 dark:bg-[#09090b] border text-[11px] font-mono outline-none ${
                                                isOverdue ? 'border-amber-500 text-amber-600 dark:text-amber-400 font-bold' : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                                            }`}
                                        />
                                    </td>

                                    {/* Notes & Matériel */}
                                    <td className="py-3 px-3 align-top min-w-[200px] space-y-1.5">
                                        {Array.isArray(c.materials) && c.materials.length > 0 && (
                                            <div className="flex flex-wrap gap-1">
                                                {c.materials.map(m => (
                                                    <span key={m} className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono text-zinc-700 dark:text-zinc-300">
                                                        {m}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                        <input
                                            key={`${c.id}-notes-${c.notes || ''}`}
                                            type="text"
                                            defaultValue={c.notes || ''}
                                            onBlur={(e) => {
                                                if (e.target.value !== (c.notes || '')) onInlineUpdate(c.id, 'notes', e.target.value);
                                            }}
                                            placeholder="Notes..."
                                            className="w-full px-2 py-1 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 focus:border-zinc-500 text-zinc-700 dark:text-zinc-300 text-[11px] outline-none"
                                        />
                                    </td>

                                    {/* Outils */}
                                    <td className="py-3 px-3 align-top text-right whitespace-nowrap">
                                        <div className="inline-flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => onOpenDrawer(c.id)}
                                                className="px-2 py-1 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-500 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white text-[11px] font-mono flex items-center gap-1"
                                            >
                                                <FileText size={11} /> Fiche
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => onDeleteCompany(c.id)}
                                                className="p-1.5 rounded bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 hover:border-rose-500 text-zinc-500 hover:text-rose-500"
                                                title="Supprimer"
                                            >
                                                <Trash2 size={12} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
