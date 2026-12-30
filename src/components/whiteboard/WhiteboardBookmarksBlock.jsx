import { useState } from 'react';
import {
    Bookmark,
    Check,
    Copy,
    Edit3,
    ExternalLink,
    GripVertical,
    LayoutGrid,
    Link2,
    List,
    Plus,
    Trash2,
    X,
} from 'lucide-react';
import { createElementId, getWhiteboardColor } from '../../utils/whiteboardEngine';
import { extractHrefDomain, sanitizeExternalHref } from '../../utils/urlHelpers';

const handleFieldKeyDown = (e) => {
    if (e.key === 'Escape') {
        e.preventDefault();
        e.currentTarget.blur();
    }
    e.stopPropagation();
};

export default function WhiteboardBookmarksBlock({
    el,
    canEdit,
    isFocusMode = false,
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
}) {
    const items = Array.isArray(el.items) ? el.items : [];
    const [showAddForm, setShowAddForm] = useState(items.length === 0);
    const [urlDraft, setUrlDraft] = useState('');
    const [titleDraft, setTitleDraft] = useState('');
    const [tagDraft, setTagDraft] = useState('');
    const [formErr, setFormErr] = useState('');
    const [editingId, setEditingId] = useState(null);
    const [editDraft, setEditDraft] = useState({ url: '', title: '', tag: '' });
    const [copiedId, setCopiedId] = useState(null);

    const color = getWhiteboardColor(el.color);
    const isLocked = Boolean(el.locked) || !canEdit;
    const isGrid = el.layout === 'grid';

    const keepSelectNoDrag = (e) => {
        onSelectElement?.(el.id);
        e.stopPropagation();
    };

    const handleAddLink = (e) => {
        e?.preventDefault();
        if (isLocked) return;
        const safeUrl = sanitizeExternalHref(urlDraft);
        if (!safeUrl) {
            setFormErr('Lien invalide (ex. mon-site.fr ou https://...)');
            return;
        }
        const nextItem = {
            id: createElementId('bmk'),
            url: safeUrl,
            title: titleDraft.trim(),
            tag: tagDraft.trim().slice(0, 24),
        };
        onUpdateElement(el.id, { items: [...items, nextItem] });
        setUrlDraft('');
        setTitleDraft('');
        setTagDraft('');
        setFormErr('');
        setShowAddForm(false);
    };

    const startEdit = (item) => {
        if (isLocked) return;
        setEditingId(item.id);
        setEditDraft({
            url: item.url || '',
            title: item.title || '',
            tag: item.tag || '',
        });
    };

    const saveEdit = (itemId) => {
        if (isLocked) return;
        const safeUrl = sanitizeExternalHref(editDraft.url);
        if (!safeUrl) return;
        onUpdateElement(el.id, {
            items: items.map((it) => (
                it.id === itemId
                    ? { ...it, url: safeUrl, title: editDraft.title.trim(), tag: editDraft.tag.trim().slice(0, 24) }
                    : it
            )),
        });
        setEditingId(null);
    };

    const removeItem = (itemId) => {
        if (isLocked) return;
        onUpdateElement(el.id, { items: items.filter((it) => it.id !== itemId) });
    };

    const copyUrl = (itemId, url) => {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(url).catch(() => {});
        }
        setCopiedId(itemId);
        setTimeout(() => setCopiedId((cur) => (cur === itemId ? null : cur)), 1400);
    };

    return (
        <div className={`w-full h-full rounded-xl border-2 ${color.cardBorder} bg-white dark:bg-[#141417] shadow-md flex flex-col overflow-hidden select-none`}>
            {/* EN-TÊTE */}
            <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    {!isFocusMode && <GripVertical size={13} className="text-zinc-400 shrink-0" />}
                    <Bookmark size={13} style={{ color: color.swatch }} className="shrink-0" />
                    <input
                        type="text"
                        value={el.title || ''}
                        disabled={isLocked}
                        onPointerDown={keepSelectNoDrag}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                        placeholder="Liens & Ressources..."
                        className="bg-transparent text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white outline-none min-w-0 flex-1 truncate"
                    />
                </div>

                <div className="flex items-center gap-1 shrink-0" onPointerDown={keepSelectNoDrag}>
                    {!isLocked && (
                        <>
                            <button
                                type="button"
                                onClick={() => onUpdateElement(el.id, { layout: isGrid ? 'list' : 'grid' })}
                                className="p-1 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
                                title={isGrid ? 'Vue liste' : 'Vue grille 2 colonnes'}
                            >
                                {isGrid ? <List size={11} /> : <LayoutGrid size={11} />}
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setFormErr('');
                                    setShowAddForm((v) => !v);
                                }}
                                className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold flex items-center gap-1 transition-colors ${
                                    showAddForm
                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-black'
                                        : 'border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                                }`}
                                title="Ajouter un lien"
                            >
                                <Plus size={10} /> Lien
                            </button>
                        </>
                    )}
                    {!isLocked && onDeleteElement && !isFocusMode && (
                        <button
                            type="button"
                            onClick={() => onDeleteElement(el.id)}
                            className="p-1 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            title="Supprimer ce tableau de liens"
                        >
                            <Trash2 size={12} />
                        </button>
                    )}
                </div>
            </div>

            {/* FORMULAIRE D'AJOUT RAPIDE */}
            {showAddForm && !isLocked && (
                <form
                    onSubmit={handleAddLink}
                    onPointerDown={keepSelectNoDrag}
                    className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] space-y-1.5 shrink-0"
                >
                    <div className="flex items-center gap-1.5">
                        <Link2 size={12} className="text-zinc-400 shrink-0" />
                        <input
                            autoFocus
                            type="text"
                            value={urlDraft}
                            onKeyDown={handleFieldKeyDown}
                            onChange={(e) => { setUrlDraft(e.target.value); setFormErr(''); }}
                            placeholder="https://... *"
                            className="flex-1 min-w-0 px-2 py-1 rounded bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-900 dark:text-white outline-none"
                        />
                        <button
                            type="submit"
                            className="px-2 py-1 rounded bg-zinc-900 dark:bg-white text-white dark:text-black text-[10px] font-mono font-bold hover:opacity-90 shrink-0"
                        >
                            Ajouter
                        </button>
                        {items.length > 0 && (
                            <button
                                type="button"
                                onClick={() => setShowAddForm(false)}
                                className="p-1 text-zinc-400 hover:text-zinc-600"
                            >
                                <X size={12} />
                            </button>
                        )}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                        <input
                            type="text"
                            value={titleDraft}
                            onKeyDown={handleFieldKeyDown}
                            onChange={(e) => setTitleDraft(e.target.value)}
                            placeholder="Titre (optionnel)"
                            className="col-span-2 px-2 py-1 rounded bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-900 dark:text-white outline-none"
                        />
                        <input
                            type="text"
                            value={tagDraft}
                            onKeyDown={handleFieldKeyDown}
                            onChange={(e) => setTagDraft(e.target.value)}
                            placeholder="Tag"
                            className="px-2 py-1 rounded bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-900 dark:text-white outline-none"
                        />
                    </div>
                    {formErr && (
                        <p className="text-[10px] font-mono text-rose-500">{formErr}</p>
                    )}
                </form>
            )}

            {/* LISTE DES LIENS CLIQUABLES (1 CLIC -> NOUVEL ONGLET) */}
            <div
                onPointerDown={keepSelectNoDrag}
                onWheel={(e) => e.stopPropagation()}
                className={`flex-1 min-h-0 overflow-y-auto custom-scrollbar ${isFocusMode ? 'p-4 sm:p-6' : 'p-2.5'}`}
            >
                {items.length === 0 ? (
                    <div className="w-full h-full min-h-[100px] rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 flex flex-col items-center justify-center text-center p-4 gap-1.5 text-zinc-400">
                        <Bookmark size={20} className="opacity-60" />
                        <p className="text-[11px] font-mono">
                            Ajoutez vos liens utiles ci-dessus : 1 clic pour les ouvrir dans un nouvel onglet
                        </p>
                    </div>
                ) : (
                    <div className={isGrid ? 'grid grid-cols-2 gap-2' : 'space-y-1.5'}>
                        {items.map((item) => {
                            const safeHref = sanitizeExternalHref(item.url);
                            const domain = extractHrefDomain(item.url);
                            const label = item.title || domain;

                            if (editingId === item.id) {
                                return (
                                    <div
                                        key={item.id}
                                        className="p-2 rounded-lg border border-blue-500/40 bg-zinc-50 dark:bg-[#09090b] space-y-1.5"
                                    >
                                        <input
                                            autoFocus
                                            type="text"
                                            value={editDraft.url}
                                            onKeyDown={handleFieldKeyDown}
                                            onChange={(e) => setEditDraft((d) => ({ ...d, url: e.target.value }))}
                                            placeholder="https://..."
                                            className="w-full px-2 py-1 rounded bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-900 dark:text-white outline-none"
                                        />
                                        <div className="flex items-center gap-1.5">
                                            <input
                                                type="text"
                                                value={editDraft.title}
                                                onKeyDown={handleFieldKeyDown}
                                                onChange={(e) => setEditDraft((d) => ({ ...d, title: e.target.value }))}
                                                placeholder="Titre"
                                                className="flex-1 min-w-0 px-2 py-1 rounded bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-900 dark:text-white outline-none"
                                            />
                                            <input
                                                type="text"
                                                value={editDraft.tag}
                                                onKeyDown={handleFieldKeyDown}
                                                onChange={(e) => setEditDraft((d) => ({ ...d, tag: e.target.value }))}
                                                placeholder="Tag"
                                                className="w-16 px-2 py-1 rounded bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-900 dark:text-white outline-none"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => saveEdit(item.id)}
                                                className="p-1.5 rounded bg-zinc-900 dark:bg-white text-white dark:text-black"
                                                title="Valider"
                                            >
                                                <Check size={11} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setEditingId(null)}
                                                className="p-1 text-zinc-400 hover:text-zinc-600"
                                            >
                                                <X size={11} />
                                            </button>
                                        </div>
                                    </div>
                                );
                            }

                            return (
                                <div
                                    key={item.id}
                                    className="group/bmk flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-zinc-200/90 dark:border-zinc-800 bg-zinc-50/75 dark:bg-[#09090b]/80 hover:border-blue-500/45 hover:bg-blue-500/[0.04] transition-colors min-w-0"
                                >
                                    {safeHref ? (
                                        <a
                                            href={safeHref}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={(e) => e.stopPropagation()}
                                            className="flex-1 min-w-0 flex items-center gap-2 text-left"
                                            title={`Ouvrir ${safeHref}`}
                                        >
                                            <span className="p-1.5 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 shrink-0">
                                                <ExternalLink size={12} />
                                            </span>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                    <span className="text-xs font-semibold text-zinc-900 dark:text-white truncate group-hover/bmk:text-blue-600 dark:group-hover/bmk:text-blue-400">
                                                        {label}
                                                    </span>
                                                    {item.tag && (
                                                        <span className="px-1.5 py-0.2 rounded bg-zinc-200/80 dark:bg-zinc-800 text-[9px] font-mono text-zinc-600 dark:text-zinc-300 shrink-0">
                                                            {item.tag}
                                                        </span>
                                                    )}
                                                </div>
                                                <span className="text-[10px] font-mono text-zinc-400 truncate block">
                                                    {domain}
                                                </span>
                                            </div>
                                        </a>
                                    ) : (
                                        <div className="flex-1 min-w-0 text-xs text-zinc-500 truncate">{label}</div>
                                    )}

                                    <div className="flex items-center gap-0.5 opacity-0 group-hover/bmk:opacity-100 transition-opacity shrink-0">
                                        {safeHref && (
                                            <button
                                                type="button"
                                                onClick={() => copyUrl(item.id, safeHref)}
                                                className="p-1 rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
                                                title="Copier le lien"
                                            >
                                                {copiedId === item.id ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                                            </button>
                                        )}
                                        {!isLocked && (
                                            <>
                                                <button
                                                    type="button"
                                                    onClick={() => startEdit(item)}
                                                    className="p-1 rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
                                                    title="Modifier"
                                                >
                                                    <Edit3 size={11} />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => removeItem(item.id)}
                                                    className="p-1 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10"
                                                    title="Supprimer"
                                                >
                                                    <Trash2 size={11} />
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}
