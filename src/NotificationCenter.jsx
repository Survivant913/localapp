import { useEffect, useMemo, useState } from 'react';
import {
    Bell, Trash2, Check, ExternalLink, X, Calendar, MessageSquare,
    FolderKanban, Box, Book, CheckSquare, Wallet, PhoneCall,
    StickyNote, UserPlus, Users, Activity, Target, CheckCheck, PenTool
} from 'lucide-react';
import { format, isToday, isYesterday } from 'date-fns';
import { fr } from 'date-fns/locale';
import { resolveNotificationTarget } from './utils/notificationRouting';

const MODULE_ICONS = {
    planning: <Calendar size={17} className="text-emerald-500" />,
    chat: <MessageSquare size={17} className="text-blue-500" />,
    workspace: <Box size={17} className="text-indigo-500" />,
    whiteboard: <PenTool size={17} className="text-zinc-700 dark:text-zinc-200" />,
    projects: <FolderKanban size={17} className="text-purple-500" />,
    journal: <Book size={17} className="text-amber-500" />,
    todo: <CheckSquare size={17} className="text-cyan-500" />,
    budget: <Wallet size={17} className="text-rose-500" />,
    prospection: <PhoneCall size={17} className="text-orange-500" />,
    notes: <StickyNote size={17} className="text-yellow-500" />,
    clients: <Users size={17} className="text-teal-500" />,
    contacts: <UserPlus size={17} className="text-sky-500" />,
    habits: <Activity size={17} className="text-lime-500" />,
    goals: <Target size={17} className="text-fuchsia-500" />,
    system: <Bell size={17} className="text-zinc-500" />,
};

export default function NotificationCenter({
    notifications = [],
    onClose,
    onClearAll,
    onMarkAllRead,
    onMarkRead,
    onDeleteOne,
    navigateTo,
}) {
    const [moduleFilter, setModuleFilter] = useState('all'); // 'all' | 'unread' | <moduleId>

    useEffect(() => {
        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                onClose?.();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [onClose]);

    const enriched = useMemo(() => {
        return (notifications || []).map(n => ({
            notif: n,
            target: resolveNotificationTarget(n),
        }));
    }, [notifications]);

    const unreadCount = useMemo(
        () => enriched.filter(item => !item.notif.is_read).length,
        [enriched]
    );

    const presentModules = useMemo(() => {
        const map = new Map();
        enriched.forEach(({ target }) => {
            if (!map.has(target.module)) {
                map.set(target.module, { id: target.module, label: target.label, count: 0 });
            }
            map.get(target.module).count += 1;
        });
        return Array.from(map.values());
    }, [enriched]);

    const effectiveFilter =
        moduleFilter === 'all' ||
        moduleFilter === 'unread' ||
        presentModules.some(m => m.id === moduleFilter)
            ? moduleFilter
            : 'all';

    const visibleItems = useMemo(() => {
        return enriched.filter(({ notif, target }) => {
            if (effectiveFilter === 'unread') return !notif.is_read;
            if (effectiveFilter !== 'all') return target.module === effectiveFilter;
            return true;
        });
    }, [enriched, effectiveFilter]);

    const formatTime = (dateString) => {
        if (!dateString) return '';
        const date = new Date(dateString);
        if (Number.isNaN(date.getTime())) return '';
        if (isToday(date)) return format(date, "'Aujourd''hui à' HH:mm", { locale: fr });
        if (isYesterday(date)) return format(date, "'Hier à' HH:mm", { locale: fr });
        return format(date, "d MMM 'à' HH:mm", { locale: fr });
    };

    return (
        <div className="fixed inset-0 z-[9999] flex justify-end" onClick={onClose}>
            <div className="absolute inset-0 bg-slate-900/25 dark:bg-black/50 backdrop-blur-sm animate-in fade-in duration-200" />

            <div
                className="relative w-full max-w-md h-full flex flex-col bg-white dark:bg-[#111113] shadow-2xl border-l border-zinc-200 dark:border-zinc-800 z-10 animate-in slide-in-from-right duration-200 ease-out"
                onClick={(e) => e.stopPropagation()}
            >
                {/* EN-TÊTE */}
                <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex justify-between items-center shrink-0">
                    <div>
                        <h2 className="text-lg font-bold text-zinc-900 dark:text-white tracking-tight">Notifications</h2>
                        <p className="text-xs font-mono text-zinc-500 mt-0.5">
                            {unreadCount} non lu(s) · {enriched.length} au total
                        </p>
                    </div>

                    <div className="flex gap-1.5">
                        {enriched.length > 0 && (
                            <>
                                {unreadCount > 0 && (
                                    <button
                                        onClick={onMarkAllRead}
                                        className="p-2 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white rounded-lg transition-colors"
                                        title="Tout marquer comme lu"
                                    >
                                        <CheckCheck size={16} strokeWidth={2.2} />
                                    </button>
                                )}
                                <button
                                    onClick={onClearAll}
                                    className="p-2 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-rose-500 rounded-lg transition-colors"
                                    title="Tout supprimer"
                                >
                                    <Trash2 size={16} strokeWidth={2.2} />
                                </button>
                            </>
                        )}
                        <button
                            onClick={onClose}
                            className="p-2 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white rounded-lg transition-colors ml-1"
                            title="Fermer (Échap)"
                        >
                            <X size={16} strokeWidth={2.5} />
                        </button>
                    </div>
                </div>

                {/* FILTRES PAR MODULE */}
                {enriched.length > 0 && (
                    <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex items-center gap-1.5 overflow-x-auto custom-scrollbar shrink-0">
                        <button
                            onClick={() => setModuleFilter('all')}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold uppercase whitespace-nowrap border transition-colors ${
                                effectiveFilter === 'all'
                                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-transparent'
                                    : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                            }`}
                        >
                            Toutes ({enriched.length})
                        </button>
                        {unreadCount > 0 && (
                            <button
                                onClick={() => setModuleFilter('unread')}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold uppercase whitespace-nowrap border transition-colors ${
                                    effectiveFilter === 'unread'
                                        ? 'bg-indigo-600 text-white border-transparent'
                                        : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                }`}
                            >
                                Non lues ({unreadCount})
                            </button>
                        )}
                        {presentModules.length > 1 && presentModules.map(mod => (
                            <button
                                key={mod.id}
                                onClick={() => setModuleFilter(mod.id)}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold uppercase whitespace-nowrap border transition-colors ${
                                    effectiveFilter === mod.id
                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-transparent'
                                        : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                }`}
                            >
                                {mod.label} ({mod.count})
                            </button>
                        ))}
                    </div>
                )}

                {/* CORPS DES NOTIFICATIONS */}
                <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-2.5">
                    {visibleItems.length === 0 ? (
                        <div className="text-center py-20 px-4 flex flex-col items-center justify-center h-full opacity-60">
                            <div className="w-16 h-16 rounded-2xl bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center mb-4 border border-zinc-200 dark:border-zinc-800">
                                <Bell size={28} strokeWidth={1.5} className="text-zinc-400" />
                            </div>
                            <p className="text-base font-bold text-zinc-700 dark:text-zinc-200 tracking-tight mb-1">
                                {effectiveFilter === 'unread' ? 'Aucune notification non lue' : 'Tout est calme'}
                            </p>
                            <p className="text-xs font-mono text-zinc-500 text-center max-w-[260px]">
                                {effectiveFilter === 'unread'
                                    ? 'Toutes vos alertes ont été consultées.'
                                    : "Vous n'avez aucune notification dans cette vue."}
                            </p>
                        </div>
                    ) : (
                        visibleItems.map(({ notif: n, target }) => (
                            <div
                                key={n.id}
                                onClick={() => {
                                    if (!n.is_read) onMarkRead?.(n.id);
                                    if (target.canNavigate) navigateTo?.(n, target);
                                }}
                                className={`relative p-4 rounded-xl border transition-all duration-200 group flex gap-3.5 ${
                                    target.canNavigate ? 'cursor-pointer' : ''
                                } ${
                                    !n.is_read
                                        ? 'bg-zinc-50 dark:bg-[#18181b] border-zinc-300 dark:border-zinc-700 shadow-sm hover:border-zinc-400 dark:hover:border-zinc-500'
                                        : 'bg-white dark:bg-[#09090b] border-zinc-200/70 dark:border-zinc-800/70 opacity-80 hover:opacity-100 hover:border-zinc-300 dark:hover:border-zinc-700'
                                }`}
                            >
                                {!n.is_read && (
                                    <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-9 bg-indigo-500 rounded-r-md" />
                                )}

                                {/* Icône résolue du module */}
                                <div className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center border ${
                                    !n.is_read
                                        ? 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-700'
                                        : 'bg-zinc-50 dark:bg-[#111113] border-zinc-200/60 dark:border-zinc-800 opacity-75'
                                }`}>
                                    {MODULE_ICONS[target.module] || MODULE_ICONS.system}
                                </div>

                                {/* Contenu */}
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center justify-between gap-2 mb-1">
                                        <span className={`px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold uppercase tracking-wider shrink-0 ${target.badgeClass}`}>
                                            {target.label}
                                        </span>
                                        <div className="flex items-center gap-1.5 min-w-0">
                                            <span className="text-[10px] font-mono text-zinc-400 truncate">
                                                {formatTime(n.created_at)}
                                            </span>
                                            {!n.is_read && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        onMarkRead?.(n.id);
                                                    }}
                                                    className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-400 hover:text-emerald-500 opacity-0 group-hover:opacity-100 transition-opacity"
                                                    title="Marquer comme lu"
                                                >
                                                    <Check size={12} />
                                                </button>
                                            )}
                                            {onDeleteOne && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        onDeleteOne(n.id);
                                                    }}
                                                    className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-400 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity"
                                                    title="Supprimer cette notification"
                                                >
                                                    <X size={12} />
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    <p className={`font-bold text-sm truncate ${
                                        !n.is_read ? 'text-zinc-900 dark:text-white' : 'text-zinc-600 dark:text-zinc-400'
                                    }`}>
                                        {n.title}
                                    </p>

                                    {n.message && (
                                        <p className={`text-xs leading-relaxed line-clamp-2 mt-0.5 ${
                                            !n.is_read ? 'text-zinc-600 dark:text-zinc-300' : 'text-zinc-500'
                                        }`}>
                                            {n.message}
                                        </p>
                                    )}

                                    {target.canNavigate && (
                                        <div className="mt-2 text-[11px] font-mono font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1 opacity-85 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all">
                                            Ouvrir {target.label} <ExternalLink size={11} strokeWidth={2.5} />
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
}
