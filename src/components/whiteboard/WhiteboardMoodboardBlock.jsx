import { useState } from 'react';
import { Images, Plus, Trash2, GripVertical, Upload, Link2, Columns2, Columns3, X, ExternalLink, Image as ImageIcon } from 'lucide-react';
import { createElementId, getWhiteboardColor } from '../../utils/whiteboardEngine';
import { extractHrefDomain, sanitizeExternalHref } from '../../utils/urlHelpers';
import { compressImageFileToDataUrl } from './WhiteboardMediaModal';

const handleFieldKeyDown = (e) => {
    if (e.key === 'Escape') {
        e.preventDefault();
        e.currentTarget.blur();
    }
    e.stopPropagation();
};

export default function WhiteboardMoodboardBlock({
    el,
    canEdit,
    isFocusMode = false,
    onUpdateElement,
    onDeleteElement,
    onSelectElement,
}) {
    const [showUrlForm, setShowUrlForm] = useState(false);
    const [showBookmarkForm, setShowBookmarkForm] = useState(false);
    const [urlDraft, setUrlDraft] = useState('');
    const [captionDraft, setCaptionDraft] = useState('');
    const [linkUrlDraft, setLinkUrlDraft] = useState('');
    const [linkTitleDraft, setLinkTitleDraft] = useState('');
    const [newSwatch, setNewSwatch] = useState('#6366f1');
    const [busy, setBusy] = useState(false);
    const [isDropHot, setIsDropHot] = useState(false);

    const color = getWhiteboardColor(el.color);
    const isLocked = Boolean(el.locked) || !canEdit;
    const items = Array.isArray(el.items) ? el.items : [];
    const links = Array.isArray(el.links) ? el.links : [];
    const swatches = Array.isArray(el.swatches) ? el.swatches : [];
    const cols = Number(el.columns) === 3 ? 3 : 2;

    const keepSelectNoDrag = (e) => {
        onSelectElement?.(el.id);
        e.stopPropagation();
    };

    const addCompressedFiles = async (fileList) => {
        if (isLocked || !fileList?.length) return;
        const imgFiles = Array.from(fileList).filter((f) => f.type?.startsWith('image/')).slice(0, 6);
        if (imgFiles.length === 0) return;
        setBusy(true);
        try {
            const added = [];
            for (const f of imgFiles) {
                const compressed = await compressImageFileToDataUrl(f, 920, 0.8);
                added.push({
                    id: createElementId('mb'),
                    src: compressed.src,
                    caption: f.name?.replace(/\.[^/.]+$/, '') || '',
                });
            }
            onUpdateElement(el.id, { items: [...items, ...added] });
        } catch (err) {
            console.warn('Moodboard import error:', err);
        } finally {
            setBusy(false);
        }
    };

    const handleFileUpload = async (e) => {
        const files = e.target.files;
        await addCompressedFiles(files);
        e.target.value = '';
    };

    const handleAddByUrl = (e) => {
        e?.preventDefault();
        if (isLocked) return;
        const clean = urlDraft.trim();
        if (!/^https?:\/\//i.test(clean)) return;
        const nextItem = {
            id: createElementId('mb'),
            src: clean,
            caption: captionDraft.trim(),
        };
        onUpdateElement(el.id, { items: [...items, nextItem] });
        setUrlDraft('');
        setCaptionDraft('');
        setShowUrlForm(false);
    };

    const updateCaption = (itemId, caption) => {
        if (isLocked) return;
        onUpdateElement(el.id, {
            items: items.map((it) => (it.id === itemId ? { ...it, caption } : it)),
        });
    };

    const deleteImage = (itemId) => {
        if (isLocked) return;
        onUpdateElement(el.id, { items: items.filter((it) => it.id !== itemId) });
    };

    const handleAddBookmark = (e) => {
        e?.preventDefault();
        if (isLocked) return;
        const safeUrl = sanitizeExternalHref(linkUrlDraft);
        if (!safeUrl) return;
        const nextLink = {
            id: createElementId('mbl'),
            url: safeUrl,
            title: linkTitleDraft.trim(),
        };
        onUpdateElement(el.id, { links: [...links, nextLink] });
        setLinkUrlDraft('');
        setLinkTitleDraft('');
        setShowBookmarkForm(false);
    };

    const deleteBookmark = (linkId) => {
        if (isLocked) return;
        onUpdateElement(el.id, { links: links.filter((lk) => lk.id !== linkId) });
    };

    const addSwatch = (hex) => {
        if (isLocked || !/^#[0-9a-f]{6}$/i.test(hex)) return;
        if (swatches.includes(hex)) return;
        onUpdateElement(el.id, { swatches: [...swatches, hex].slice(0, 10) });
    };

    const removeSwatch = (hex) => {
        if (isLocked) return;
        onUpdateElement(el.id, { swatches: swatches.filter((s) => s !== hex) });
    };

    return (
        <div
            onDragOver={(e) => {
                if (!isLocked && e.dataTransfer?.types?.includes('Files')) {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDropHot(true);
                }
            }}
            onDragLeave={() => setIsDropHot(false)}
            onDrop={async (e) => {
                if (isLocked) return;
                const files = e.dataTransfer?.files;
                if (files?.length) {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDropHot(false);
                    await addCompressedFiles(files);
                }
            }}
            className={`w-full h-full rounded-xl border-2 ${isDropHot ? 'border-blue-500 ring-2 ring-blue-500/30' : color.cardBorder} bg-white dark:bg-[#141417] shadow-md flex flex-col overflow-hidden select-none`}
        >
            <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <GripVertical size={13} className="text-zinc-400 shrink-0" />
                    <Images size={13} style={{ color: color.swatch }} className="shrink-0" />
                    <input
                        type="text"
                        value={el.title || ''}
                        disabled={isLocked}
                        onPointerDown={keepSelectNoDrag}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => onUpdateElement(el.id, { title: e.target.value })}
                        placeholder="Moodboard..."
                        className="bg-transparent text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white outline-none min-w-0 flex-1 truncate"
                    />
                </div>
                <div className="flex items-center gap-1 shrink-0" onPointerDown={keepSelectNoDrag}>
                    {!isLocked && (
                        <>
                            <button
                                type="button"
                                onClick={() => onUpdateElement(el.id, { columns: cols === 3 ? 2 : 3 })}
                                className="p-1 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
                                title={`Grille ${cols === 3 ? '2' : '3'} colonnes`}
                            >
                                {cols === 3 ? <Columns2 size={11} /> : <Columns3 size={11} />}
                            </button>
                            <label
                                className="px-2 py-0.5 rounded bg-zinc-900 dark:bg-white text-white dark:text-black text-[10px] font-mono font-bold cursor-pointer hover:opacity-90 flex items-center gap-1"
                                title="Importer une ou plusieurs photos depuis le PC"
                            >
                                <Upload size={10} /> {busy ? '...' : 'Photos'}
                                <input type="file" accept="image/*" multiple disabled={busy} onChange={handleFileUpload} className="hidden" />
                            </label>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowBookmarkForm(false);
                                    setShowUrlForm((v) => !v);
                                }}
                                className={`p-1 rounded border transition-colors ${
                                    showUrlForm
                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white'
                                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                                }`}
                                title="Ajouter une image par lien URL"
                            >
                                <ImageIcon size={11} />
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowUrlForm(false);
                                    setShowBookmarkForm((v) => !v);
                                }}
                                className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold flex items-center gap-1 transition-colors ${
                                    showBookmarkForm
                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white'
                                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                                }`}
                                title="Ajouter un lien web de référence"
                            >
                                <Link2 size={10} /> Lien
                            </button>
                        </>
                    )}
                    {!isLocked && onDeleteElement && (
                        <button
                            type="button"
                            onClick={() => onDeleteElement(el.id)}
                            className="p-1 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            title="Supprimer ce Moodboard"
                        >
                            <Trash2 size={12} />
                        </button>
                    )}
                </div>
            </div>

            {showUrlForm && !isLocked && (
                <form
                    onSubmit={handleAddByUrl}
                    onPointerDown={keepSelectNoDrag}
                    className="px-3 py-1.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center gap-1.5 shrink-0"
                >
                    <input
                        type="url"
                        value={urlDraft}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => setUrlDraft(e.target.value)}
                        placeholder="URL image (https://...)"
                        className="flex-1 min-w-0 px-2 py-1 rounded bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-900 dark:text-white outline-none"
                    />
                    <input
                        type="text"
                        value={captionDraft}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => setCaptionDraft(e.target.value)}
                        placeholder="Légende"
                        className="w-24 px-2 py-1 rounded bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-900 dark:text-white outline-none"
                    />
                    <button type="submit" disabled={!urlDraft.trim()} className="px-2 py-1 rounded bg-zinc-900 dark:bg-white text-white dark:text-black text-[10px] font-mono font-bold disabled:opacity-30">
                        <Plus size={11} />
                    </button>
                </form>
            )}

            {showBookmarkForm && !isLocked && (
                <form
                    onSubmit={handleAddBookmark}
                    onPointerDown={keepSelectNoDrag}
                    className="px-3 py-1.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center gap-1.5 shrink-0"
                >
                    <input
                        autoFocus
                        type="text"
                        value={linkUrlDraft}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => setLinkUrlDraft(e.target.value)}
                        placeholder="https://site.com *"
                        className="flex-1 min-w-0 px-2 py-1 rounded bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-900 dark:text-white outline-none"
                    />
                    <input
                        type="text"
                        value={linkTitleDraft}
                        onKeyDown={handleFieldKeyDown}
                        onChange={(e) => setLinkTitleDraft(e.target.value)}
                        placeholder="Nom du lien"
                        className="w-28 px-2 py-1 rounded bg-white dark:bg-[#141417] border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-900 dark:text-white outline-none"
                    />
                    <button type="submit" disabled={!sanitizeExternalHref(linkUrlDraft)} className="px-2 py-1 rounded bg-zinc-900 dark:bg-white text-white dark:text-black text-[10px] font-mono font-bold disabled:opacity-30">
                        <Plus size={11} />
                    </button>
                </form>
            )}

            {/* PALETTE COULEURS / CHARTE VISUELLE */}
            <div
                onPointerDown={keepSelectNoDrag}
                className="px-3 py-1.5 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 bg-zinc-50/40 dark:bg-[#0c0c0f] shrink-0"
            >
                <div className="flex flex-wrap items-center gap-1.5">
                    {swatches.map((hex) => (
                        <div key={hex} className="group/sw relative flex items-center">
                            <span
                                className="w-4 h-4 rounded-full border border-black/15 dark:border-white/20 shadow-sm"
                                style={{ backgroundColor: hex }}
                                title={hex}
                            />
                            {!isLocked && (
                                <button
                                    type="button"
                                    onClick={() => removeSwatch(hex)}
                                    className="hidden group-hover/sw:flex -ml-1.5 -mt-3 w-3.5 h-3.5 rounded-full bg-zinc-900 text-white items-center justify-center"
                                    title="Retirer cette nuance"
                                >
                                    <X size={8} />
                                </button>
                            )}
                        </div>
                    ))}
                    {!isLocked && swatches.length < 10 && (
                        <div className="flex items-center gap-1">
                            <input
                                type="color"
                                value={newSwatch}
                                onChange={(e) => setNewSwatch(e.target.value)}
                                className="w-4 h-4 p-0 border-0 rounded-full cursor-pointer bg-transparent"
                                title="Choisir une nuance"
                            />
                            <button
                                type="button"
                                onClick={() => addSwatch(newSwatch)}
                                className="px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-[9px] font-mono text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
                            >
                                + Teinte
                            </button>
                        </div>
                    )}
                </div>
                <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                    {items.length} photo{items.length > 1 ? 's' : ''}{links.length > 0 ? ` · ${links.length} lien${links.length > 1 ? 's' : ''}` : ''}
                </span>
            </div>

            {links.length > 0 && (
                <div
                    onPointerDown={keepSelectNoDrag}
                    className="px-2.5 py-2 border-b border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/30 dark:bg-[#0c0c0f] flex flex-wrap gap-1.5 shrink-0"
                >
                    {links.map((lk) => {
                        const safe = sanitizeExternalHref(lk.url);
                        if (!safe) return null;
                        const label = lk.title || extractHrefDomain(safe);
                        return (
                            <div
                                key={lk.id}
                                className="group/mblk inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141417] hover:border-blue-500/45 transition-colors max-w-[200px]"
                            >
                                <a
                                    href={safe}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline truncate"
                                    title={`Ouvrir ${safe}`}
                                >
                                    <ExternalLink size={10} className="shrink-0" />
                                    <span className="truncate">{label}</span>
                                </a>
                                {!isLocked && (
                                    <button
                                        type="button"
                                        onClick={() => deleteBookmark(lk.id)}
                                        className="text-zinc-400 hover:text-rose-500 opacity-60 hover:opacity-100 shrink-0"
                                        title="Retirer ce lien"
                                    >
                                        <X size={10} />
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {/* GRILLE PHOTOS */}
            <div
                onPointerDown={keepSelectNoDrag}
                onWheel={(e) => e.stopPropagation()}
                className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-2.5"
            >
                {items.length === 0 && links.length === 0 ? (
                    <div className="w-full h-full min-h-[120px] rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 flex flex-col items-center justify-center text-center p-4 gap-2 text-zinc-400">
                        <Images size={22} className="opacity-60" />
                        <p className="text-[11px] font-mono">
                            Déposez des photos ici ou ajoutez des photos / liens
                        </p>
                    </div>
                ) : items.length === 0 ? (
                    <div className="text-center py-6 text-[11px] font-mono text-zinc-400">
                        Aucune photo ajoutée (déposez des images ou cliquez sur « Photos »)
                    </div>
                ) : (
                    <div
                        className="grid gap-2"
                        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
                    >
                        {items.map((it) => (
                            <div
                                key={it.id}
                                className="group/mbimg relative rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] overflow-hidden flex flex-col"
                            >
                                <div className={`w-full ${isFocusMode ? 'aspect-[4/3] min-h-[140px]' : 'aspect-[4/3] min-h-[88px]'} overflow-hidden bg-zinc-100 dark:bg-zinc-900`}>
                                    <img
                                        src={it.src}
                                        alt={it.caption || 'Moodboard'}
                                        draggable={false}
                                        className="w-full h-full object-cover"
                                    />
                                </div>
                                {!isLocked && (
                                    <button
                                        type="button"
                                        onClick={() => deleteImage(it.id)}
                                        className="absolute top-1.5 right-1.5 p-1 rounded-md bg-black/70 text-white opacity-0 group-hover/mbimg:opacity-100 transition-opacity hover:bg-rose-600"
                                        title="Retirer cette photo"
                                    >
                                        <Trash2 size={11} />
                                    </button>
                                )}
                                {(it.caption || !isLocked) && (
                                    <input
                                        type="text"
                                        value={it.caption || ''}
                                        disabled={isLocked}
                                        onKeyDown={handleFieldKeyDown}
                                        onChange={(e) => updateCaption(it.id, e.target.value)}
                                        placeholder="Légende..."
                                        className="px-2 py-1 bg-transparent outline-none text-[10px] font-mono text-zinc-700 dark:text-zinc-300 truncate border-t border-zinc-200/70 dark:border-zinc-800"
                                    />
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
