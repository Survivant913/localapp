import { Plus, Trash2, CheckSquare, Type, GripVertical } from 'lucide-react';
import {
    computeTableColumnTotals,
    createElementId,
    getWhiteboardColor,
} from '../../utils/whiteboardEngine';

export default function WhiteboardTableBlock({
    el,
    canEdit,
    onUpdateElement,
}) {
    const color = getWhiteboardColor(el.color);
    const columns = Array.isArray(el.columns) ? el.columns : [];
    const rows = Array.isArray(el.rows) ? el.rows : [];
    const isLocked = Boolean(el.locked) || !canEdit;
    const stopProp = (e) => e.stopPropagation();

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

    const handleAddRow = () => {
        if (isLocked) return;
        const emptyCells = {};
        for (const c of columns) {
            emptyCells[c.id] = c.type === 'check' ? false : '';
        }
        const nextRows = [...rows, { id: createElementId('row'), cells: emptyCells }];
        const targetH = Math.max(Number(el.height || 240), 125 + nextRows.length * 36);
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
        const targetW = Math.max(Number(el.width || 460), 130 * nextCols.length);
        onUpdateElement(el.id, { columns: nextCols, width: Math.min(960, targetW) });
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

    const handleToggleColumnType = (colId) => {
        if (isLocked) return;
        const target = columns.find((c) => c.id === colId);
        if (!target) return;
        const nextType = target.type === 'check' ? 'text' : 'check';
        const nextCols = columns.map((c) => (c.id === colId ? { ...c, type: nextType } : c));
        const nextRows = rows.map((r) => {
            const curVal = r?.cells?.[colId];
            const conv = nextType === 'check' ? Boolean(curVal) : (curVal ? 'Oui' : '');
            return { ...r, cells: { ...(r.cells || {}), [colId]: conv } };
        });
        onUpdateElement(el.id, { columns: nextCols, rows: nextRows });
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
                        onPointerDown={stopProp}
                        onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                        placeholder="Titre du tableau..."
                        className="bg-transparent text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white outline-none min-w-0 flex-1 truncate"
                    />
                </div>

                <div className="flex items-center gap-1 shrink-0" onPointerDown={stopProp}>
                    {firstCheckCol && (
                        <span className="px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-[10px] font-mono text-zinc-600 dark:text-zinc-300">
                            {checkedCount}/{rows.length}
                        </span>
                    )}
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
                        </>
                    )}
                </div>
            </div>

            {/* CORPS TABLEAU SCROLLABLE */}
            <div className="flex-1 min-h-0 overflow-auto custom-scrollbar" onPointerDown={stopProp}>
                <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 z-10 bg-zinc-100/95 dark:bg-zinc-900/95 backdrop-blur-sm border-b border-zinc-200 dark:border-zinc-800">
                        <tr>
                            {columns.map((col) => (
                                <th
                                    key={col.id}
                                    className={`px-2 py-1.5 border-r border-zinc-200 dark:border-zinc-800 font-mono text-[10px] uppercase tracking-wider text-zinc-600 dark:text-zinc-300 group/col ${
                                        col.type === 'check' ? 'w-14 text-center' : 'min-w-[100px]'
                                    }`}
                                >
                                    <div className="flex items-center gap-1">
                                        <input
                                            type="text"
                                            value={col.label || ''}
                                            disabled={isLocked}
                                            onChange={(e) => handleRenameColumn(col.id, e.target.value)}
                                            className={`bg-transparent outline-none font-bold w-full min-w-0 ${col.type === 'check' ? 'text-center' : ''}`}
                                        />
                                        {!isLocked && (
                                            <div className="flex items-center gap-0.5 opacity-0 group-hover/col:opacity-100 transition-opacity shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => handleToggleColumnType(col.id)}
                                                    className="p-0.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-500"
                                                    title={col.type === 'check' ? 'Passer en Texte' : 'Passer en Case à cocher'}
                                                >
                                                    {col.type === 'check' ? <Type size={10} /> : <CheckSquare size={10} />}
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
                            ))}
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
                                    return (
                                        <td key={col.id} className="px-2 py-1 border-r border-zinc-100 dark:border-zinc-800/80">
                                            <input
                                                type="text"
                                                value={val ?? ''}
                                                disabled={isLocked}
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
