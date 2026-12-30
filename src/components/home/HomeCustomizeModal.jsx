import { useMemo, useState } from 'react';
import {
    Book,
    Box,
    ChevronDown,
    ChevronUp,
    FolderKanban,
    LayoutDashboard,
    PenTool,
    Pin,
    Search,
    SlidersHorizontal,
    Star,
    Home,
    X,
    Clock,
} from 'lucide-react';
import {
    HOME_THEME_PRESETS,
    HOME_WALLPAPER_PRESETS,
    isValidWallpaperUrl,
    reorderHomeModuleList,
} from '../../utils/homeHubHelpers';
import {
    normalizeAvailabilitySettings,
    resolveDayAvailabilityBounds,
} from '../../utils/availabilityEngine';
import { hasJournalAccess } from '../../utils/journalAccess';
import { hasProjectAccess, normalizeEmail } from '../../utils/projectHelpers';

export default function HomeCustomizeModal({
    initialTab = 'modules',
    data,
    user,
    whiteboards = [],
    orderedModules = [],
    homeConfig,
    onSavePatch,
    onClose,
}) {
    const [tab, setTab] = useState(initialTab); // 'modules' | 'pins' | 'theme'
    const [pinQuery, setPinQuery] = useState('');
    const [customUrlDraft, setCustomUrlDraft] = useState(homeConfig.homeTheme.customImageUrl || '');
    const [urlError, setUrlError] = useState('');

    const myId = data?.profile?.id || user?.id || null;
    const myEmail = normalizeEmail(data?.profile?.email || user?.email);

    const candidatePins = useMemo(() => {
        const list = [];

        // Workspaces
        const ventureShareIds = new Set(
            (data?.venture_shares || [])
                .filter((s) => myEmail && normalizeEmail(s?.user_email) === myEmail)
                .map((s) => String(s.venture_id))
        );
        (data?.ventures || []).forEach((v) => {
            if (!v) return;
            if (!v.user_id || !myId || String(v.user_id) === String(myId) || ventureShareIds.has(String(v.id))) {
                list.push({
                    id: `venture_${v.id}`,
                    type: 'venture',
                    deepLinkType: 'venture',
                    view: 'workspace',
                    itemId: v.id,
                    title: v.title || 'Workspace',
                    category: 'Workspace',
                });
            }
        });

        // Atelier boards
        (whiteboards || []).forEach((b) => {
            list.push({
                id: `whiteboard_${b.id}`,
                type: 'whiteboard',
                deepLinkType: 'whiteboard',
                view: 'whiteboard',
                itemId: b.id,
                title: b.title || 'Toile Atelier',
                category: 'Atelier',
            });
        });

        // Pages du Carnet
        const jFolders = data?.journal_folders || [];
        const jShares = data?.journal_shares || [];
        (data?.journal_pages || []).forEach((p) => {
            if (!hasJournalAccess(p, jFolders, jShares, myId, myEmail)) return;
            list.push({
                id: `journal_page_${p.id}`,
                type: 'journal_page',
                deepLinkType: 'journal_page',
                view: 'journal',
                itemId: p.id,
                title: p.title || 'Page Carnet',
                category: 'Carnet',
            });
        });

        // Projets
        const pShares = data?.project_shares || [];
        (data?.projects || []).forEach((pr) => {
            if (!hasProjectAccess({ project: pr, currentUserId: myId, currentEmail: myEmail, projectShares: pShares })) return;
            list.push({
                id: `project_${pr.id}`,
                type: 'project',
                deepLinkType: 'project',
                view: 'projects',
                itemId: pr.id,
                title: pr.title || 'Projet',
                category: 'Projet',
            });
        });

        const q = pinQuery.trim().toLowerCase();
        if (!q) return list;
        return list.filter(
            (item) =>
                item.title.toLowerCase().includes(q) ||
                item.category.toLowerCase().includes(q)
        );
    }, [data, whiteboards, myId, myEmail, pinQuery]);

    const togglePinnedModule = (modId) => {
        const strId = String(modId);
        const cur = homeConfig.pinnedModuleIds;
        const exists = cur.includes(strId);
        const next = exists
            ? cur.filter((id) => id !== strId)
            : [...cur, strId].slice(0, 6);
        onSavePatch({ pinnedModuleIds: next });
    };

    const moveModule = (modId, direction) => {
        const currentIds = orderedModules.map((m) => String(m.id));
        const nextOrder = reorderHomeModuleList(currentIds, modId, direction);
        onSavePatch({ moduleOrder: nextOrder });
    };

    const toggleShortcutPin = (candidate) => {
        const key = `${candidate.type}:${candidate.itemId}`;
        const exists = homeConfig.homePins.some((p) => `${p.type}:${p.itemId}` === key);
        const nextPins = exists
            ? homeConfig.homePins.filter((p) => `${p.type}:${p.itemId}` !== key)
            : [...homeConfig.homePins, candidate].slice(0, 8);
        onSavePatch({ homePins: nextPins });
    };

    const iconForCategory = (cat) => {
        if (cat === 'Workspace') return Box;
        if (cat === 'Atelier') return PenTool;
        if (cat === 'Carnet') return Book;
        return FolderKanban;
    };

    const applyCustomWallpaper = (e) => {
        e.preventDefault();
        setUrlError('');
        const raw = customUrlDraft.trim();
        if (!raw) {
            onSavePatch({
                homeTheme: { ...homeConfig.homeTheme, preset: 'wallpaper', customImageUrl: '' },
            });
            return;
        }
        if (!isValidWallpaperUrl(raw)) {
            setUrlError('URL invalide (utilisez https://... ou http://...).');
            return;
        }
        onSavePatch({
            homeTheme: { ...homeConfig.homeTheme, preset: 'wallpaper', customImageUrl: raw },
        });
    };

    return (
        <div
            onClick={onClose}
            className="fixed inset-0 z-[130] bg-black/65 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-5"
        >
            <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-4xl h-[88vh] max-h-[880px] rounded-2xl sm:rounded-3xl bg-white/95 dark:bg-[#111113]/95 backdrop-blur-2xl border border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden text-zinc-900 dark:text-zinc-100"
            >
                <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                        <SlidersHorizontal size={16} />
                        <h3 className="text-sm font-bold">Personnaliser l’accueil</h3>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                    >
                        <X size={16} />
                    </button>
                </div>

                {/* Onglets */}
                <div className="px-5 pt-3 flex items-center gap-1.5 border-b border-zinc-200 dark:border-zinc-800">
                    {[
                        { id: 'modules', label: 'Modules & Ordre' },
                        { id: 'pins', label: `Accès directs (${homeConfig.homePins.length})` },
                        { id: 'theme', label: 'Ambiance & Démarrage' },
                    ].map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => setTab(t.id)}
                            className={`px-3.5 py-2 text-xs font-bold border-b-2 transition-colors ${
                                tab === t.id
                                    ? 'border-zinc-900 dark:border-white text-zinc-900 dark:text-white'
                                    : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                            }`}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>

                <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-4">
                    {tab === 'modules' && (
                        <>
                            <div className="space-y-1.5">
                                {orderedModules.map((mod, idx) => {
                                    const IconComp = mod.icon;
                                    const isPinned = homeConfig.pinnedModuleIds.includes(String(mod.id));
                                    return (
                                        <div
                                            key={mod.id}
                                            className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#09090b]/70"
                                        >
                                            <div className="flex items-center gap-3 min-w-0">
                                                <IconComp size={16} className="text-zinc-500 shrink-0" />
                                                <span className="text-xs font-bold truncate">{mod.label}</span>
                                            </div>
                                            <div className="flex items-center gap-1 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => togglePinnedModule(mod.id)}
                                                    className={`px-2 py-1 rounded-lg border text-[11px] font-mono font-bold flex items-center gap-1 transition-colors ${
                                                        isPinned
                                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                                            : 'border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                                    }`}
                                                    title={isPinned ? 'Désépingler' : 'Mettre en avant'}
                                                >
                                                    <Star size={11} className={isPinned ? 'fill-current' : ''} />
                                                    {isPinned ? 'Épinglé' : 'Épingler'}
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={idx === 0}
                                                    onClick={() => moveModule(mod.id, 'up')}
                                                    className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-25"
                                                    title="Monter"
                                                >
                                                    <ChevronUp size={13} />
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={idx === orderedModules.length - 1}
                                                    onClick={() => moveModule(mod.id, 'down')}
                                                    className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-25"
                                                    title="Descendre"
                                                >
                                                    <ChevronDown size={13} />
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </>
                    )}

                    {tab === 'pins' && (
                        <>
                            <div className="relative">
                                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                                <input
                                    type="text"
                                    value={pinQuery}
                                    onChange={(e) => setPinQuery(e.target.value)}
                                    placeholder="Chercher un Workspace, une toile Atelier, une page Carnet, un Projet..."
                                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs outline-none focus:border-zinc-500"
                                />
                            </div>
                            {candidatePins.length === 0 ? (
                                <p className="text-xs text-zinc-500 text-center py-8">Aucun élément trouvé.</p>
                            ) : (
                                <div className="space-y-1.5">
                                    {candidatePins.map((cand) => {
                                        const IconComp = iconForCategory(cand.category);
                                        const active = homeConfig.homePins.some(
                                            (p) => `${p.type}:${p.itemId}` === `${cand.type}:${cand.itemId}`
                                        );
                                        return (
                                            <button
                                                key={cand.id}
                                                type="button"
                                                onClick={() => toggleShortcutPin(cand)}
                                                className={`w-full text-left flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border transition-colors ${
                                                    active
                                                        ? 'border-zinc-900 dark:border-white bg-zinc-100 dark:bg-zinc-900'
                                                        : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#09090b]/70 hover:border-zinc-400 dark:hover:border-zinc-600'
                                                }`}
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <IconComp size={15} className="text-zinc-500 shrink-0" />
                                                    <div className="min-w-0">
                                                        <p className="text-xs font-bold truncate">{cand.title}</p>
                                                        <p className="text-[10px] font-mono uppercase text-zinc-400">{cand.category}</p>
                                                    </div>
                                                </div>
                                                <span className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold flex items-center gap-1 shrink-0 ${
                                                    active
                                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]'
                                                        : 'text-zinc-400'
                                                }`}>
                                                    <Pin size={10} /> {active ? 'Épinglé' : 'Ajouter'}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </>
                    )}

                    {tab === 'theme' && (
                        <div className="space-y-6">
                            {/* Page d'ouverture */}
                            <div className="space-y-2">
                                <h4 className="text-xs font-bold uppercase tracking-wider font-mono text-zinc-500">
                                    Page d’ouverture au démarrage
                                </h4>
                                <div className="grid grid-cols-2 gap-2">
                                    {[
                                        { id: 'home', label: 'Menu immersif', icon: Home },
                                        { id: 'dashboard', label: 'Tableau de bord complet', icon: LayoutDashboard },
                                    ].map((opt) => {
                                        const IconComp = opt.icon;
                                        const active = homeConfig.startupView === opt.id;
                                        return (
                                            <button
                                                key={opt.id}
                                                type="button"
                                                onClick={() => onSavePatch({ startupView: opt.id })}
                                                className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all ${
                                                    active
                                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400'
                                                }`}
                                            >
                                                <IconComp size={14} /> {opt.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Options d'accueil : Bilan, Résumé animé & Questions */}
                            <div className="space-y-2">
                                {[
                                    { key: 'secretaryEnabled', label: 'Bilan', checked: homeConfig.secretaryEnabled },
                                    { key: 'autoSummaryEnabled', label: 'Résumé animé à l’ouverture', checked: homeConfig.autoSummaryEnabled },
                                    { key: 'questionsEnabled', label: 'Questions rapides', checked: homeConfig.questionsEnabled },
                                ].map((opt) => (
                                    <label
                                        key={opt.key}
                                        className="flex items-center justify-between gap-4 p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#09090b]/70 cursor-pointer"
                                    >
                                        <span className="text-xs font-bold text-zinc-900 dark:text-white">
                                            {opt.label}
                                        </span>
                                        <div className="relative inline-flex items-center shrink-0">
                                            <input
                                                type="checkbox"
                                                checked={opt.checked}
                                                onChange={(e) => onSavePatch({ [opt.key]: e.target.checked })}
                                                className="sr-only peer"
                                            />
                                            <div className="w-10 h-5 bg-zinc-300 dark:bg-zinc-700 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500" />
                                        </div>
                                    </label>
                                ))}
                            </div>

                            {/* Disponibilités / créneaux libres */}
                            {(() => {
                                const avail = normalizeAvailabilitySettings({ availability: homeConfig.availability });
                                const availBounds = resolveDayAvailabilityBounds(avail);
                                const updateAvail = (patch) => {
                                    onSavePatch({
                                        availability: normalizeAvailabilitySettings({
                                            availability: { ...avail, ...patch },
                                        }),
                                    });
                                };
                                return (
                                    <div className="space-y-3 p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#09090b]/70">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-bold text-zinc-900 dark:text-white flex items-center gap-1.5">
                                                <Clock size={14} className="text-zinc-500" />
                                                Disponibilités (créneaux libres)
                                            </span>
                                            <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                                                {availBounds.shortLabel}
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2">
                                            {[
                                                { id: 'range', label: 'Plage horaire' },
                                                { id: 'all_day', label: 'Toute la journée' },
                                            ].map((m) => (
                                                <button
                                                    key={m.id}
                                                    type="button"
                                                    onClick={() => updateAvail({ mode: m.id })}
                                                    className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-all ${
                                                        avail.mode === m.id
                                                            ? 'border-zinc-900 dark:border-white bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]'
                                                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-400 dark:hover:border-zinc-600'
                                                    }`}
                                                >
                                                    {m.label}
                                                </button>
                                            ))}
                                        </div>

                                        {avail.mode === 'range' && (
                                            <div className="grid grid-cols-2 gap-3 pt-1">
                                                <label className="space-y-1">
                                                    <span className="text-[11px] font-mono uppercase text-zinc-500 block">Début</span>
                                                    <input
                                                        type="time"
                                                        value={avail.start}
                                                        onChange={(e) => {
                                                            if (e.target.value) updateAvail({ start: e.target.value });
                                                        }}
                                                        className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-900 dark:text-white outline-none"
                                                    />
                                                </label>
                                                <label className="space-y-1">
                                                    <span className="text-[11px] font-mono uppercase text-zinc-500 block">
                                                        Fin {avail.end === '24:00' ? '(Minuit)' : ''}
                                                    </span>
                                                    <input
                                                        type="time"
                                                        value={avail.end === '24:00' ? '00:00' : avail.end}
                                                        onChange={(e) => {
                                                            if (e.target.value) {
                                                                updateAvail({ end: e.target.value === '00:00' ? '24:00' : e.target.value });
                                                            }
                                                        }}
                                                        className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-900 dark:text-white outline-none"
                                                    />
                                                </label>
                                            </div>
                                        )}
                                    </div>
                                );
                            })()}

                            {/* Ambiance visuelle */}
                            <div className="space-y-2.5">
                                <h4 className="text-xs font-bold uppercase tracking-wider font-mono text-zinc-500">
                                    Ambiance du fond
                                </h4>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                    {HOME_THEME_PRESETS.map((p) => (
                                        <button
                                            key={p.id}
                                            type="button"
                                            onClick={() => onSavePatch({ homeTheme: { ...homeConfig.homeTheme, preset: p.id } })}
                                            className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all ${
                                                homeConfig.homeTheme.preset === p.id
                                                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400'
                                            }`}
                                        >
                                            {p.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {homeConfig.homeTheme.preset === 'wallpaper' && (
                                <div className="space-y-4 p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#09090b]/70">
                                    <div className="space-y-2">
                                        <span className="text-[11px] font-mono text-zinc-500 uppercase">Fonds intégrés</span>
                                        <div className="grid grid-cols-3 gap-2">
                                            {HOME_WALLPAPER_PRESETS.map((wp) => {
                                                const selected = !homeConfig.homeTheme.customImageUrl && homeConfig.homeTheme.wallpaperPresetId === wp.id;
                                                return (
                                                    <button
                                                        key={wp.id}
                                                        type="button"
                                                        onClick={() => {
                                                            setCustomUrlDraft('');
                                                            onSavePatch({
                                                                homeTheme: {
                                                                    ...homeConfig.homeTheme,
                                                                    preset: 'wallpaper',
                                                                    wallpaperPresetId: wp.id,
                                                                    customImageUrl: '',
                                                                },
                                                            });
                                                        }}
                                                        className={`p-2 rounded-xl border text-left space-y-1.5 ${selected ? 'border-zinc-900 dark:border-white' : 'border-zinc-200 dark:border-zinc-800'}`}
                                                    >
                                                        <div className="h-10 rounded-lg" style={{ background: wp.css }} />
                                                        <span className="block text-[11px] font-semibold truncate">{wp.label}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    <form onSubmit={applyCustomWallpaper} className="space-y-1.5">
                                        <span className="text-[11px] font-mono text-zinc-500 uppercase">Ou image personnalisée (URL)</span>
                                        <div className="flex gap-2">
                                            <input
                                                type="text"
                                                value={customUrlDraft}
                                                onChange={(e) => { setCustomUrlDraft(e.target.value); setUrlError(''); }}
                                                placeholder="https://.../fond.jpg"
                                                className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs outline-none"
                                            />
                                            <button
                                                type="submit"
                                                className="px-3 py-1.5 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold"
                                            >
                                                Appliquer
                                            </button>
                                        </div>
                                        {urlError && <p className="text-[11px] text-rose-500 font-mono">{urlError}</p>}
                                    </form>

                                    <div className="space-y-1">
                                        <div className="flex items-center justify-between text-[11px] font-mono text-zinc-500">
                                            <span>Intensité du flou</span>
                                            <span>{homeConfig.homeTheme.blurPx} px</span>
                                        </div>
                                        <input
                                            type="range"
                                            min="0"
                                            max="32"
                                            step="2"
                                            value={homeConfig.homeTheme.blurPx}
                                            onChange={(e) =>
                                                onSavePatch({
                                                    homeTheme: {
                                                        ...homeConfig.homeTheme,
                                                        blurPx: Number(e.target.value),
                                                    },
                                                })
                                            }
                                            className="w-full accent-zinc-900 dark:accent-white"
                                        />
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
