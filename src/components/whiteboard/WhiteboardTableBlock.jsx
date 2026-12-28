import { useState } from 'react';
import {
    Plus, Trash2, CheckSquare, Type, Tag, GripVertical,
    ArrowUpDown, Download, Hash, Euro, Percent, Calculator
} from 'lucide-react';
import {
    columnIndexToLetters,
    computeTableColumnTotals,
    createElementId,
    evaluateTableCell,
    formatTableNumber,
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

const COL_TYPE_SEQ = ['text', 'number', 'currency', 'percent', 'check', 'tag'];
const COL_TYPE_LABELS = {
    text: 'Texte / Formule',
    number: 'Nombre',
    currency: 'Euro (€)',
    percent: 'Pourcentage (%)',
    check: 'Case à cocher',
    tag: 'Statut',
};

export default function WhiteboardTableBlock({
    el,
    canEdit,
    isFocusMode = false,
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
}) {
    const [sortState, setSortState] = useState(null); // { colId, dir: 'asc' | 'desc' }
    const [focusedCell, setFocusedCell] = useState(null); // { rowId, colId, rowIdx, colIdx }
    const [editingCellKey, setEditingCellKey] = useState(null);

    const color = getWhiteboardColor(el.color);
    const columns = Array.isArray(el.columns) ? el.columns : [];
    const rows = Array.isArray(el.rows) ? el.rows : [];
    const isLocked = Boolean(el.locked) || !canEdit;

    const handleInputKeyDown = (e) => {
        if (e.key === 'Escape' || e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.blur();
        }
        e.stopPropagation();
    };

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
        const targetH = Math.max(Number(el.height || 250), 140 + nextRows.length * 36);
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
        const targetW = Math.max(Number(el.width || 480), 140 * nextCols.length);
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
        const nextType = COL_TYPE_SEQ[(COL_TYPE_SEQ.indexOf(target.type || 'text') + 1) % COL_TYPE_SEQ.length];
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
        const indexed = rows.map((r, rIdx) => ({ r, rIdx }));
        indexed.sort((a, b) => {
            const evA = evaluateTableCell(el, a.rIdx, colId);
            const evB = evaluateTableCell(el, b.rIdx, colId);
            const va = a.r?.cells?.[colId];
            const vb = b.r?.cells?.[colId];
            const na = evA.numeric !== null ? evA.numeric : parseStrictNumericCell(va);
            const nb = evB.numeric !== null ? evB.numeric : parseStrictNumericCell(vb);
            let cmp = 0;
            if (na !== null && nb !== null) cmp = na - nb;
            else if (typeof va === 'boolean' && typeof vb === 'boolean') cmp = Number(va) - Number(vb);
            else cmp = String(evA.display ?? '').localeCompare(String(evB.display ?? ''), 'fr', { numeric: true });
            return dir === 'asc' ? cmp : -cmp;
        });
        onUpdateElement(el.id, { rows: indexed.map((x) => x.r) });
    };

    const handleInsertSumFormula = () => {
        if (isLocked || !focusedCell) return;
        const { rowId, colId, rowIdx, colIdx } = focusedCell;
        if (rowIdx <= 0) return;
        const colLetter = columnIndexToLetters(colIdx);
        handleCellChange(rowId, colId, `=SOMME(${colLetter}1:${colLetter}${rowIdx})`);
    };

    const handleExportCsv = () => {
        const escapeCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const headerLine = columns.map((c) => escapeCsv(c.label)).join(',');
        const bodyLines = rows.map((r, rIdx) =>
            columns.map((c) => {
                const ev = evaluateTableCell(el, rIdx, c.id);
                return escapeCsv(ev.display || r?.cells?.[c.id] || '');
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

    const focusedRawVal = focusedCell
        ? rows[focusedCell.rowIdx]?.cells?.[focusedCell.colId] ?? ''
        : '';
    const focusedEval = focusedCell
        ? evaluateTableCell(el, focusedCell.rowIdx, focusedCell.colId)
        : null;

    return (
        <div className={`w-full h-full rounded-xl border-2 ${color.cardBorder} bg-white dark:bg-[#141417] shadow-md flex flex-col overflow-hidden select-none`}>
            {/* EN-TÊTE / POIGNÉE DE DÉPLACEMENT */}
            <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    {!isFocusMode && <GripVertical size={13} className="text-zinc-400 shrink-0" />}
                    <input
                        type="text"
                        value={el.title || ''}
                        disabled={isLocked}
                        onPointerDown={keepSelectNoDrag}
                        onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                        onKeyDown={handleInputKeyDown}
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
                            {onDeleteElement && !isFocusMode && (
                                <button
                                    type="button"
                                    onClick={() => onDeleteElement(el.id)}
                                    className="p-1.5 rounded-md text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                                    title="Supprimer ce tableau"
                                >
                                    <Trash2 size={13} />
                                </button>
                            )}
                        </>
                    )}
                </div>
            </div>

            {/* BARRE DE FORMULE MINI-TABLEUR (fx) */}
            {!isLocked && (focusedCell || isFocusMode) && (
                <div
                    onPointerDown={keepSelectNoDrag}
                    className="px-3 py-1 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-[#09090b]/70 flex items-center gap-2 text-[11px] font-mono shrink-0"
                >
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-bold shrink-0">
                        <Calculator size={11} />
                        {focusedCell ? `${columnIndexToLetters(focusedCell.colIdx)}${focusedCell.rowIdx + 1}` : 'fx'}
                    </span>
                    {focusedCell ? (
                        <>
                            <input
                                type="text"
                                value={typeof focusedRawVal === 'boolean' ? '' : String(focusedRawVal ?? '')}
                                onChange={(e) => handleCellChange(focusedCell.rowId, focusedCell.colId, e.target.value)}
                                onKeyDown={handleInputKeyDown}
                                placeholder="Valeur ou formule (=SOMME(A1:A3), =A1*B1, =MOY(...))..."
                                className="flex-1 min-w-0 bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 rounded px-2 py-0.5 text-[11px] text-zinc-900 dark:text-white outline-none"
                            />
                            {focusedCell.rowIdx > 0 && (
                                <button
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={handleInsertSumFormula}
                                    className="px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-[10px] font-bold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-800 shrink-0"
                                    title="Insérer automatiquement =SOMME des cellules au-dessus"
                                >
                                    Σ Somme ↑
                                </button>
                            )}
                            {focusedEval?.isFormula && (
                                <span className={`text-[10px] font-bold shrink-0 ${focusedEval.error ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
                                    = {focusedEval.display}
                                </span>
                            )}
                        </>
                    ) : (
                        <span className="text-[10px] text-zinc-400 truncate">
                            Astuce : tapez <span className="text-zinc-600 dark:text-zinc-200 font-bold">=SOMME(A1:A3)</span>, <span className="text-zinc-600 dark:text-zinc-200 font-bold">=A1*B1</span> ou changez le format (€ / %) en haut de colonne.
                        </span>
                    )}
                </div>
            )}

            {/* CORPS TABLEAU SCROLLABLE */}
            <div
                onWheel={(e) => e.stopPropagation()}
                className="flex-1 min-h-0 overflow-auto custom-scrollbar"
                onPointerDown={keepSelectNoDrag}
            >
                <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 z-10 bg-zinc-100/95 dark:bg-zinc-900/95 backdrop-blur-sm border-b border-zinc-200 dark:border-zinc-800">
                        <tr>
                            <th className="w-7 px-1 py-1.5 border-r border-zinc-200 dark:border-zinc-800 text-center font-mono text-[9px] text-zinc-400">
                                #
                            </th>
                            {columns.map((col, colIdx) => {
                                const colLetter = columnIndexToLetters(colIdx);
                                const typeIcon = col.type === 'check'
                                    ? <CheckSquare size={10} />
                                    : col.type === 'tag'
                                        ? <Tag size={10} />
                                        : col.type === 'currency'
                                            ? <Euro size={10} />
                                            : col.type === 'percent'
                                                ? <Percent size={10} />
                                                : col.type === 'number'
                                                    ? <Hash size={10} />
                                                    : <Type size={10} />;
                                return (
                                    <th
                                        key={col.id}
                                        className={`px-2 py-1.5 border-r border-zinc-200 dark:border-zinc-800 font-mono text-[10px] uppercase tracking-wider text-zinc-600 dark:text-zinc-300 group/col ${
                                            col.type === 'check' ? 'w-16 text-center' : 'min-w-[105px]'
                                        }`}
                                    >
                                        <div className="flex items-center gap-1">
                                            <span className="text-[9px] text-zinc-400 font-normal shrink-0">{colLetter}</span>
                                            <input
                                                type="text"
                                                value={col.label || ''}
                                                disabled={isLocked}
                                                onKeyDown={handleInputKeyDown}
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
                                                        className="p-0.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-500 flex items-center gap-0.5"
                                                        title={`Format : ${COL_TYPE_LABELS[col.type || 'text'] || 'Texte'} (cliquer pour changer)`}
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
                        {rows.map((row, rowIdx) => (
                            <tr key={row.id} className="group/row hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40 transition-colors">
                                <td className="px-1 py-1.5 border-r border-zinc-100 dark:border-zinc-800/80 text-center font-mono text-[9px] text-zinc-400 select-none">
                                    {rowIdx + 1}
                                </td>
                                {columns.map((col, colIdx) => {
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

                                    const cellKey = `${row.id}:${col.id}`;
                                    const isCellFocused = editingCellKey === cellKey;
                                    const isActiveTarget = focusedCell?.rowId === row.id && focusedCell?.colId === col.id;
                                    const ev = evaluateTableCell(el, rowIdx, col.id);
                                    const shownValue = isCellFocused ? (val ?? '') : ev.display;

                                    return (
                                        <td
                                            key={col.id}
                                            className={`px-2 py-1 border-r border-zinc-100 dark:border-zinc-800/80 ${
                                                isActiveTarget ? 'ring-1 ring-inset ring-blue-500 bg-blue-50/30 dark:bg-blue-950/20' : ''
                                            }`}
                                        >
                                            <input
                                                type="text"
                                                value={shownValue}
                                                disabled={isLocked}
                                                onFocus={() => {
                                                    setFocusedCell({ rowId: row.id, colId: col.id, rowIdx, colIdx });
                                                    setEditingCellKey(cellKey);
                                                }}
                                                onBlur={() => setEditingCellKey((cur) => (cur === cellKey ? null : cur))}
                                                onKeyDown={handleInputKeyDown}
                                                onChange={(e) => handleCellChange(row.id, col.id, e.target.value)}
                                                placeholder="..."
                                                title={ev.isFormula ? `Formule : ${val}` : undefined}
                                                className={`w-full bg-transparent outline-none text-xs py-0.5 ${
                                                    ev.error
                                                        ? 'text-rose-500 font-mono font-bold'
                                                        : ev.isFormula && !isCellFocused
                                                            ? 'text-blue-600 dark:text-blue-400 font-mono font-semibold'
                                                            : 'text-zinc-900 dark:text-zinc-100 placeholder-zinc-400'
                                                } ${['currency', 'percent', 'number'].includes(col.type) && !isCellFocused ? 'text-right font-mono' : ''}`}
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
                                <td className="px-1 py-1.5 border-r border-zinc-200 dark:border-zinc-800 text-center text-[9px] text-zinc-400">
                                    Σ
                                </td>
                                {columns.map((col, idx) => {
                                    const t = totals[col.id];
                                    let label = '';
                                    if (t) {
                                        label = col.type === 'percent'
                                            ? `Moy. ${formatTableNumber(t.avg * 100, 'percent')}`
                                            : `Σ ${formatTableNumber(t.sum, col.type)}`;
                                    } else if (idx === 0) {
                                        label = `${rows.length} lig.`;
                                    }
                                    return (
                                        <td
                                            key={col.id}
                                            className={`px-2 py-1.5 border-r border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 ${
                                                t && ['currency', 'percent', 'number'].includes(col.type) ? 'text-right' : ''
                                            }`}
                                        >
                                            {label}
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
