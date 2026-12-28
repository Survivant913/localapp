import { useState, useEffect } from 'react';
import {
    Plus, Trash2, CheckSquare, Type, Tag, GripVertical,
    ArrowUpDown, Download
} from 'lucide-react';
import {
    computeTableColumnTotals,
    createElementId,
    getWhiteboardColor,
    parseStrictNumericCell,
} from '../../utils/whiteboardEngine';

const TAG_CYCLE = ['À faire', 'En cours', 'Validé', 'Bloqué'];
const TAG_STYLES = {
    'À faire': 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700',
    'En cours': 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30',
    'Validé': 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
    'Bloqué': 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30',
};

export default function WhiteboardTableBlock({
    el,
    canEdit,
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
}) {
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [sortState, setSortState] = useState(null); // { colId, dir: 'asc' | 'desc' }

    const color = getWhiteboardColor(el.color);
    const columns = Array.isArray(el.columns) ? el.columns : [];
    const rows = Array.isArray(el.rows) ? el.rows : [];
    const isLocked = Boolean(el.locked) || !canEdit;

    useEffect(() => {
        if (!confirmDelete) return;
        const t = setTimeout(() => setConfirmDelete(false), 3000);
        return () => clearTimeout(t);
    }, [confirmDelete]);

    const keepSelectNoDrag = (e) => {
        onSelectElement?.(el.id);
        e.stopPropagation();
    };

    const totals = computeTableColumnTotals(el);
    const hasAnyTotal = Object.keys(totals).length > 0;

    const firstCheckCol = columns.find((c) => c.type === 'check');
    const checkedCount = firstCheckCol
        ? rows.filter((r) => Boolean(r?.cells?.[firstCheckCol.id])).length
        : 0;

    const handleCellChange = (rowId, colId, value) => {
        if (isLocked) return;
        const nextRows = rows.map((r) =>
            r.id === rowId ? { ...r, cells: { ...(r.cells || {}), [colId]: value } } : r
        );
        onUpdateElement(el.id, { rows: nextRows });
    };

    const handleCycleTagCell = (rowId, colId, curValue) => {
        if (isLocked) return;
        const idx = TAG_CYCLE.indexOf(curValue);
        const nextVal = TAG_CYCLE[(idx + 1) % TAG_CYCLE.length];
        handleCellChange(rowId, colId, nextVal);
    };

    const handleAddRow = () => {
        if (isLocked) return;
        const emptyCells = {};
        for (const c of columns) {
            if (c.type === 'check') emptyCells[c.id] = false;
            else if (c.type === 'tag') emptyCells[c.id] = 'À faire';
            else emptyCells[c.id] = '';
        }
        const nextRows = [...rows, { id: createElementId('row'), cells: emptyCells }];
        const targetH = Math.max(Number(el.height || 240), 130 + nextRows.length * 36);
        onUpdateElement(el.id, { rows: nextRows, height: Math.min(720, targetH) });
    };

    const handleDeleteRow = (rowId) => {
        if (isLocked || rows.length <= 1) return;
        onUpdateElement(el.id, { rows: rows.filter((r) => r.id !== rowId) });
    };

    const handleAddColumn = () => {
        if (isLocked) return;
        const newCol = { id: createElementId('col'), label: `Col ${columns.length + 1}`, type: 'text' };
        const nextCols = [...columns, newCol];
        const targetW = Math.max(Number(el.width || 460), 135 * nextCols.length);
        onUpdateElement(el.id, { columns: nextCols, width: Math.min(980, targetW) });
    };

    const handleDeleteColumn = (colId) => {
        if (isLocked || columns.length <= 1) return;
        const nextCols = columns.filter((c) => c.id !== colId);
        const nextRows = rows.map((r) => {
            const nextCells = { ...(r.cells || {}) };
            delete nextCells[colId];
            return { ...r, cells: nextCells };
        });
        onUpdateElement(el.id, { columns: nextCols, rows: nextRows });
    };

    const handleRenameColumn = (colId, label) => {
        if (isLocked) return;
        onUpdateElement(el.id, {
            columns: columns.map((c) => (c.id === colId ? { ...c, label } : c)),
        });
    };

    const handleCycleColumnType = (colId) => {
        if (isLocked) return;
        const target = columns.find((c) => c.id === colId);
        if (!target) return;
        const seq = ['text', 'check', 'tag'];
        const nextType = seq[(seq.indexOf(target.type || 'text') + 1) % seq.length];
        const nextCols = columns.map((c) => (c.id === colId ? { ...c, type: nextType } : c));
        const nextRows = rows.map((r) => {
            const curVal = r?.cells?.[colId];
            let conv = curVal;
            if (nextType === 'check') conv = Boolean(curVal && curVal !== 'À faire');
            else if (nextType === 'tag') conv = TAG_CYCLE.includes(curVal) ? curVal : 'À faire';
            else conv = typeof curVal === 'boolean' ? (curVal ? 'Oui' : '') : String(curVal ?? '');
            return { ...r, cells: { ...(r.cells || {}), [colId]: conv } };
        });
        onUpdateElement(el.id, { columns: nextCols, rows: nextRows });
    };

    const handleSortByColumn = (colId) => {
        if (isLocked) return;
        const dir = sortState?.colId === colId && sortState?.dir === 'asc' ? 'desc' : 'asc';
        setSortState({ colId, dir });
        const sorted = [...rows].sort((a, b) => {
            const va = a?.cells?.[colId];
            const vb = b?.cells?.[colId];
            const na = parseStrictNumericCell(va);
            const nb = parseStrictNumericCell(vb);
            let cmp = 0;
            if (na !== null && nb !== null) cmp = na - nb;
            else if (typeof va === 'boolean' && typeof vb === 'boolean') cmp = Number(va) - Number(vb);
            else cmp = String(va ?? '').localeCompare(String(vb ?? ''), 'fr', { numeric: true });
            return dir === 'asc' ? cmp : -cmp;
        });
        onUpdateElement(el.id, { rows: sorted });
    };

    const handleExportCsv = () => {
        const escapeCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const headerLine = columns.map((c) => escapeCsv(c.label)).join(',');
        const bodyLines = rows.map((r) =>
            columns.map((c) => {
                const raw = r?.cells?.[c.id];
                return escapeCsv(typeof raw === 'boolean' ? (raw ? 'Oui' : 'Non') : raw);
            }).join(',')
        );
        const csv = [headerLine, ...bodyLines].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(el.title || 'tableau').replace(/[^a-z0-9_-]/gi, '_')}.csv`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    return (
        <div className={`w-full h-full rounded-xl border-2 ${color.cardBorder} bg-white dark:bg-[#141417] shadow-md flex flex-col overflow-hidden select-none`}>
            {/* EN-TÊTE / POIGNÉE DE DÉPLACEMENT */}
            <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <GripVertical size={13} className="text-zinc-400 shrink-0" />
                    <input
                        type="text"
                        value={el.title || ''}
                        disabled={isLocked}
                        onPointerDown={keepSelectNoDrag}
                        onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                        onKeyDown={(e) => e.stopPropagation()}
                        placeholder="Titre du tableau..."
                        className="bg-transparent text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white outline-none min-w-0 flex-1 truncate"
                    />
                </div>

                <div className="flex items-center gap-1 shrink-0" onPointerDown={keepSelectNoDrag}>
                    {firstCheckCol && (
                        <span className="px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-[10px] font-mono text-zinc-600 dark:text-zinc-300">
                            {checkedCount}/{rows.length}
                        </span>
                    )}
                    <button
                        type="button"
                        onClick={handleExportCsv}
                        className="p-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                        title="Exporter ce tableau en CSV"
                    >
                        <Download size={11} />
                    </button>
                    {!isLocked && (
                        <>
                            <button
                                type="button"
                                onClick={handleAddColumn}
                                className="px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-[10px] font-mono font-bold text-zinc-700 dark:text-zinc-200 hover:border-zinc-400 flex items-center gap-1"
                                title="Ajouter une colonne"
                            >
                                <Plus size={10} /> Col
                            </button>
                            <button
                                type="button"
                                onClick={handleAddRow}
                                className="px-2 py-1 rounded-md bg-zinc-900 dark:bg-white text-white dark:text-black text-[10px] font-mono font-bold hover:opacity-90 flex items-center gap-1"
                                title="Ajouter une ligne"
                            >
                                <Plus size={10} /> Ligne
                            </button>
                            {onDeleteElement && (
                                confirmDelete ? (
                                    <button
                                        type="button"
                                        onClick={() => onDeleteElement(el.id)}
                                        className="px-1.5 py-1 rounded-md bg-rose-600 text-white text-[10px] font-mono font-bold hover:bg-rose-500"
                                    >
                                        Suppr ?
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => setConfirmDelete(true)}
                                        className="p-1 rounded-md text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10"
                                        title="Supprimer ce tableau"
                                    >
                                        <Trash2 size={12} />
                                    </button>
                                )
                            )}
                        </>
                    )}
                </div>
            </div>

            {/* CORPS TABLEAU SCROLLABLE */}
            <div className="flex-1 min-h-0 overflow-auto custom-scrollbar" onPointerDown={keepSelectNoDrag}>
                <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 z-10 bg-zinc-100/95 dark:bg-zinc-900/95 backdrop-blur-sm border-b border-zinc-200 dark:border-zinc-800">
                        <tr>
                            {columns.map((col) => {
                                const typeIcon = col.type === 'check'
                                    ? <CheckSquare size={10} />
                                    : col.type === 'tag'
                                        ? <Tag size={10} />
                                        : <Type size={10} />;
                                return (
                                    <th
                                        key={col.id}
                                        className={`px-2 py-1.5 border-r border-zinc-200 dark:border-zinc-800 font-mono text-[10px] uppercase tracking-wider text-zinc-600 dark:text-zinc-300 group/col ${
                                            col.type === 'check' ? 'w-16 text-center' : 'min-w-[105px]'
                                        }`}
                                    >
                                        <div className="flex items-center gap-1">
                                            <input
                                                type="text"
                                                value={col.label || ''}
                                                disabled={isLocked}
                                                onKeyDown={(e) => e.stopPropagation()}
                                                onChange={(e) => handleRenameColumn(col.id, e.target.value)}
                                                className={`bg-transparent outline-none font-bold w-full min-w-0 ${col.type === 'check' ? 'text-center' : ''}`}
                                            />
                                            {!isLocked && (
                                                <div className="flex items-center gap-0.5 opacity-0 group-hover/col:opacity-100 transition-opacity shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleSortByColumn(col.id)}
                                                        className="p-0.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-500"
                                                        title="Trier cette colonne"
                                                    >
                                                        <ArrowUpDown size={10} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleCycleColumnType(col.id)}
                                                        className="p-0.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-500"
                                                        title="Changer type (Texte / Case / Statut)"
                                                    >
                                                        {typeIcon}
                                                    </button>
                                                    {columns.length > 1 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteColumn(col.id)}
                                                            className="p-0.5 rounded hover:bg-rose-500/15 text-zinc-400 hover:text-rose-500"
                                                            title="Supprimer colonne"
                                                        >
                                                            <Trash2 size={10} />
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </th>
                                );
                            })}
                            {!isLocked && <th className="w-7 bg-zinc-100/95 dark:bg-zinc-900/95" />}
                        </tr>
                    </thead>

                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                        {rows.map((row) => (
                            <tr key={row.id} className="group/row hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40 transition-colors">
                                {columns.map((col) => {
                                    const val = row?.cells?.[col.id];
                                    if (col.type === 'check') {
                                        return (
                                            <td key={col.id} className="px-2 py-1.5 border-r border-zinc-100 dark:border-zinc-800/80 text-center">
                                                <input
                                                    type="checkbox"
                                                    checked={Boolean(val)}
                                                    disabled={isLocked}
                                                    onChange={(e) => handleCellChange(row.id, col.id, e.target.checked)}
                                                    className="w-3.5 h-3.5 rounded accent-zinc-900 dark:accent-white cursor-pointer"
                                                />
                                            </td>
                                        );
                                    }
                                    if (col.type === 'tag') {
                                        const tagLabel = TAG_CYCLE.includes(val) ? val : 'À faire';
                                        const tagCls = TAG_STYLES[tagLabel] || TAG_STYLES['À faire'];
                                        return (
                                            <td key={col.id} className="px-2 py-1 border-r border-zinc-100 dark:border-zinc-800/80">
                                                <button
                                                    type="button"
                                                    disabled={isLocked}
                                                    onClick={() => handleCycleTagCell(row.id, col.id, tagLabel)}
                                                    className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold transition-opacity ${tagCls} ${!isLocked ? 'hover:opacity-80' : ''}`}
                                                    title={isLocked ? tagLabel : 'Cliquer pour changer le statut'}
                                                >
                                                    {tagLabel}
                                                </button>
                                            </td>
                                        );
                                    }
                                    return (
                                        <td key={col.id} className="px-2 py-1 border-r border-zinc-100 dark:border-zinc-800/80">
                                            <input
                                                type="text"
                                                value={val ?? ''}
                                                disabled={isLocked}
                                                onKeyDown={(e) => e.stopPropagation()}
                                                onChange={(e) => handleCellChange(row.id, col.id, e.target.value)}
                                                placeholder="..."
                                                className="w-full bg-transparent outline-none text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 py-0.5"
                                            />
                                        </td>
                                    );
                                })}
                                {!isLocked && (
                                    <td className="px-1 text-center">
                                        {rows.length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteRow(row.id)}
                                                className="p-1 rounded opacity-0 group-hover/row:opacity-100 text-zinc-400 hover:text-rose-500 transition-opacity"
                                                title="Supprimer ligne"
                                            >
                                                <Trash2 size={11} />
                                            </button>
                                        )}
                                    </td>
                                )}
                            </tr>
                        ))}
                    </tbody>

                    {hasAnyTotal && (
                        <tfoot className="sticky bottom-0 bg-zinc-100/95 dark:bg-zinc-900/95 border-t border-zinc-200 dark:border-zinc-800 font-mono text-[11px] font-bold">
                            <tr>
                                {columns.map((col, idx) => {
                                    const t = totals[col.id];
                                    return (
                                        <td key={col.id} className="px-2 py-1.5 border-r border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200">
                                            {t ? `Σ ${t.sum}` : (idx === 0 ? `${rows.length} lig.` : '')}
                                        </td>
                                    );
                                })}
                                {!isLocked && <td />}
                            </tr>
                        </tfoot>
                    )}
                </table>
            </div>
        </div>
    );
}
