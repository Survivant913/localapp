import { useEffect, useMemo, useRef, useState } from 'react';
import {
    Activity,
    ArrowUpRight,
    Bell,
    Book,
    Box,
    Calendar,
    CalendarRange,
    Check,
    CheckSquare,
    ChevronRight,
    Coffee,
    Eye,
    EyeOff,
    FileText,
    FolderKanban,
    HelpCircle,
    LayoutDashboard,
    LogOut,
    Moon,
    Palette,
    PenTool,
    Pin,
    Plus,
    Search,
    SlidersHorizontal,
    StickyNote,
    Sun,
    Users,
    Wallet,
    X,
} from 'lucide-react';
import { supabase } from './supabaseClient';
import { getTaskbarModules } from './utils/appModules';
import { performSafeLogout } from './utils/sessionSecurity';
import {
    calculateTotalBalance,
    getTodayISO,
    normalizeBudgetConfig,
    toISODate,
} from './utils/budgetEngine';
import { normalizeEmail } from './utils/projectHelpers';
import { isTodoCompleted, parseStrictISODate } from './utils/todoAccess';
import { computeWeeklySummary, toLocalISO } from './utils/habitEngine';
import { emitDeepLink } from './utils/notificationRouting';
import { filterAccessibleWhiteboards } from './utils/whiteboardEngine';
import { buildGlobalSearchResults, dispatchSearchItemNavigation } from './utils/globalSearchEngine';
import { renderSearchIcon } from './GlobalSearch';
import {
    buildHomeDeepLinkPayload,
    computeHomeAttentionItems,
    HOME_THEME_PRESETS,
    HOME_WALLPAPER_PRESETS,
    isValidWallpaperUrl,
    mergeHomeSettings,
    normalizeHomeSettings,
    orderAndSplitHomeModules,
} from './utils/homeHubHelpers';
import { generateLifeSecretaryReport, getSecretaryPeriodMeta } from './utils/lifeSecretaryEngine';
import { generateLifeQuestionsCatalog } from './utils/lifeQuestionsEngine';
import HomeQuickActionModal from './components/home/HomeQuickActionModal';
import HomeCustomizeModal from './components/home/HomeCustomizeModal';
import LifeSecretaryModal from './components/home/LifeSecretaryModal';
import HomeQuestionsModal from './components/home/HomeQuestionsModal';

const formatGreeting = (date) => {
    const h = date.getHours();
    if (h >= 5 && h < 18) return 'Bonjour';
    return 'Bonsoir';
};

const formatFrenchDate = (date) => {
    const raw = date.toLocaleDateString('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
    });
    return raw.charAt(0).toUpperCase() + raw.slice(1);
};

export default function HomeHub({
    data,
    updateData,
    user,
    setView,
    darkMode,
    toggleTheme,
    unreadCount = 0,
    unreadNotificationsCount = 0,
    toggleNotifications,
    toggleContacts,
}) {
    const [now, setNow] = useState(() => new Date());
    const [isPrivacyMode, setIsPrivacyMode] = useState(() => {
        try {
            return localStorage.getItem('alife_home_privacy') === '1';
        } catch {
            return false;
        }
    });

    // Recherche en direct intégrée directement dans la barre du menu (sans popup)
    const [inlineQuery, setInlineQuery] = useState('');
    const [inlineSearchIdx, setInlineSearchIdx] = useState(0);
    const [inlineOpen, setInlineOpen] = useState(false);
    const [prospectionBoards, setProspectionBoards] = useState([]);
    const [prospectionShares, setProspectionShares] = useState([]);
    const [accessibleWhiteboards, setAccessibleWhiteboards] = useState([]);
    const [allWhiteboards, setAllWhiteboards] = useState([]);
    const [whiteboardShares, setWhiteboardShares] = useState([]);
    const searchLoadedRef = useRef(false);
    const searchBoxRef = useRef(null);

    const [quickModalKind, setQuickModalKind] = useState(null);
    const [customizeTab, setCustomizeTab] = useState(null);
    const [showAmbianceMenu, setShowAmbianceMenu] = useState(false);
    const [secretaryReport, setSecretaryReport] = useState(null);
    const [questionsList, setQuestionsList] = useState(null);
    const [typedLength, setTypedLength] = useState(0);
    const summaryTypingDoneRef = useRef(false);

    useEffect(() => {
        const iv = setInterval(() => setNow(new Date()), 1000);
        return () => clearInterval(iv);
    }, []);

    const settings = data?.settings || {};
    const myId = data?.profile?.id || user?.id || null;
    const myEmail = normalizeEmail(data?.profile?.email || user?.email);

    // Chargement léger des tableaux Atelier + Prospection pour raccourcis et recherche en direct
    useEffect(() => {
        if (!myId || searchLoadedRef.current) return;
        searchLoadedRef.current = true;
        let cancelled = false;
        Promise.allSettled([
            supabase.from('whiteboards').select('id, title, user_id, updated_at, data').order('updated_at', { ascending: false }),
            supabase.from('whiteboard_shares').select('*'),
            supabase.from('prospection_boards').select('*').order('updated_at', { ascending: false }),
            supabase.from('prospection_shares').select('*'),
        ]).then(([wbRes, wbSharesRes, pRes, pSharesRes]) => {
            if (cancelled) return;
            const wbs = wbRes.status === 'fulfilled' ? (wbRes.value.data || []) : [];
            const wbSh = wbSharesRes.status === 'fulfilled' ? (wbSharesRes.value.data || []) : [];
            setAllWhiteboards(wbs);
            setWhiteboardShares(wbSh);
            setAccessibleWhiteboards(
                filterAccessibleWhiteboards({
                    boards: wbs,
                    shares: wbSh,
                    currentUserId: myId,
                    currentEmail: myEmail,
                })
            );
            if (pRes.status === 'fulfilled' && pRes.value.data) setProspectionBoards(pRes.value.data);
            if (pSharesRes.status === 'fulfilled' && pSharesRes.value.data) setProspectionShares(pSharesRes.value.data);
        });
        return () => {
            cancelled = true;
        };
    }, [myId, myEmail]);

    const inlineResults = useMemo(() => {
        if (!inlineQuery.trim()) return [];
        return buildGlobalSearchResults({
            query: inlineQuery,
            data,
            prospectionBoards,
            prospectionShares,
            whiteboards: allWhiteboards,
            whiteboardShares,
            myId,
            myEmail,
            limit: 8,
        });
    }, [inlineQuery, data, prospectionBoards, prospectionShares, allWhiteboards, whiteboardShares, myId, myEmail]);

    const safeInlineIdx = inlineResults.length === 0
        ? -1
        : Math.min(Math.max(0, inlineSearchIdx), inlineResults.length - 1);

    const selectInlineResult = (item) => {
        if (!item) return;
        setInlineQuery('');
        setInlineOpen(false);
        dispatchSearchItemNavigation(item, setView);
    };

    const togglePrivacy = (e) => {
        e.stopPropagation();
        setIsPrivacyMode((prev) => {
            const next = !prev;
            try {
                localStorage.setItem('alife_home_privacy', next ? '1' : '0');
            } catch (_) {}
            return next;
        });
    };

    const homeConfig = useMemo(
        () => normalizeHomeSettings({ ...(data?.profile?.settings || {}), ...settings }),
        [data?.profile?.settings, settings]
    );

    const handleSaveHomePatch = (patch) => {
        if (!updateData || !data) return;
        const baseMerged = { ...(data?.profile?.settings || {}), ...(data?.settings || {}) };
        const nextSettings = mergeHomeSettings(baseMerged, patch);
        const nextData = {
            ...data,
            settings: nextSettings,
            profile: { ...(data?.profile || {}), settings: nextSettings },
        };
        const dbReq = data?.profile?.id
            ? { table: 'profiles', id: data.profile.id, data: { settings: nextSettings }, action: 'update' }
            : null;
        updateData(nextData, dbReq);
    };

    const toggleFavoriteQuestion = (questionId) => {
        const strId = String(questionId);
        const cur = homeConfig.favoriteQuestionIds || [];
        const next = cur.includes(strId)
            ? cur.filter((id) => id !== strId)
            : [...cur, strId];
        handleSaveHomePatch({ favoriteQuestionIds: next });
    };

    const visibleModules = useMemo(
        () => getTaskbarModules(settings, unreadCount),
        [settings, unreadCount]
    );

    const { orderedModules, featuredModules, secondaryModules } = useMemo(
        () => orderAndSplitHomeModules(visibleModules, homeConfig.pinnedModuleIds, homeConfig.moduleOrder),
        [visibleModules, homeConfig.pinnedModuleIds, homeConfig.moduleOrder]
    );

    const showDashboardShortcut = settings?.showDashboard !== false;
    const secretaryMeta = useMemo(() => getSecretaryPeriodMeta(now), [now]);

    const handleLogout = async () => {
        await performSafeLogout(supabase);
    };

    const overview = useMemo(() => {
        const budget = data?.budget || {};
        const myAccountShares = new Set(
            (data?.account_shares || [])
                .filter((s) => myEmail && normalizeEmail(s?.user_email) === myEmail)
                .map((s) => String(s.account_id))
        );
        const accounts = (Array.isArray(budget.accounts) ? budget.accounts : []).filter(
            (a) => a && (!a.user_id || !myId || String(a.user_id) === String(myId) || myAccountShares.has(String(a.id)))
        );
        const budgetConfig = normalizeBudgetConfig({ ...(data?.profile?.settings || {}), ...settings });
        const hiddenSet = new Set((budgetConfig.hiddenAccounts || []).map(String));
        const visibleAccountIds = new Set(
            accounts.filter((a) => !hiddenSet.has(String(a.id))).map((a) => String(a.id))
        );
        const transactions = Array.isArray(budget.transactions) ? budget.transactions : [];
        const todayISO = getTodayISO();
        const currentMonthPrefix = todayISO.slice(0, 7);

        const totalBalance = calculateTotalBalance(
            accounts,
            transactions,
            budgetConfig.hiddenAccounts,
            'ALL',
            todayISO
        );

        let monthNet = 0;
        transactions.forEach((tx) => {
            if (!tx || tx.archived) return;
            const txAcc = String(tx.accountId || tx.account_id || '');
            if (!visibleAccountIds.has(txAcc)) return;
            const txDate = toISODate(tx.date);
            if (!txDate || !txDate.startsWith(currentMonthPrefix) || txDate > todayISO) return;
            const amt = Number(tx.amount || 0);
            if (!Number.isFinite(amt)) return;
            if (tx.type === 'income') monthNet += amt;
            else if (tx.type === 'expense') monthNet -= amt;
        });

        const todayStart = new Date(now);
        todayStart.setHours(0, 0, 0, 0);
        const todayEnd = new Date(todayStart);
        todayEnd.setDate(todayEnd.getDate() + 1);

        const validEvents = (Array.isArray(data?.calendar_events) ? data.calendar_events : []).filter((ev) => {
            if (!ev?.start_time) return false;
            const isOwner = !myId || !ev.user_id || String(ev.user_id) === String(myId);
            const isDeclined = (ev.my_status || ev.status) === 'declined';
            return isOwner || !isDeclined;
        });

        const todayEvents = validEvents.filter((ev) => {
            const dt = new Date(ev.start_time);
            return dt >= todayStart && dt < todayEnd;
        });

        const nextEvent = validEvents
            .filter((ev) => {
                const dt = new Date(ev.start_time);
                return ev.is_all_day ? dt >= todayStart : dt > now;
            })
            .sort((a, b) => new Date(a.start_time) - new Date(b.start_time))[0] || null;

        const todoShares = new Set(
            (Array.isArray(data?.todo_list_shares) ? data.todo_list_shares : [])
                .filter((s) => myEmail && normalizeEmail(s?.user_email) === myEmail)
                .map((s) => String(s.list_id))
        );
        const allowedListIds = new Set(['default']);
        (Array.isArray(data?.todoLists) ? data.todoLists : []).forEach((l) => {
            if (!l || l.id === 'default') return;
            if (!l.user_id || !myId || String(l.user_id) === String(myId) || todoShares.has(String(l.id))) {
                allowedListIds.add(String(l.id));
            }
        });
        const openTodos = (Array.isArray(data?.todos) ? data.todos : []).filter((t) => {
            if (!t || isTodoCompleted(t)) return false;
            const lid = String(t.listId || t.list_id || 'default');
            if (lid === 'default' && t.user_id && myId && String(t.user_id) !== String(myId)) return false;
            return allowedListIds.has(lid);
        });
        const overdueTodosCount = openTodos.filter((t) => {
            const dl = parseStrictISODate(t.deadline) || parseStrictISODate(t.scheduled_date);
            return Boolean(dl && dl < todayISO);
        }).length;

        const todayStr = toLocalISO(now);
        const habitList = Array.isArray(data?.habits) ? data.habits : [];
        const weeklyHabits = computeWeeklySummary(
            habitList,
            null,
            now,
            now,
            { globalStartDate: settings?.habit_global_start_date || '' }
        );
        const dueHabits = weeklyHabits.evaluations.filter((ev) => ev.isDueOnTarget);
        const doneHabits = dueHabits.filter((ev) =>
            ev.habit?.history?.some((d) => toLocalISO(d) === todayStr)
        );

        const ventureShares = new Set(
            (Array.isArray(data?.venture_shares) ? data.venture_shares : [])
                .filter((s) => myEmail && normalizeEmail(s?.user_email) === myEmail)
                .map((s) => String(s.venture_id))
        );
        const workspaceCount = (Array.isArray(data?.ventures) ? data.ventures : []).filter(
            (v) => v && (!v.user_id || !myId || String(v.user_id) === String(myId) || ventureShares.has(String(v.id)))
        ).length;

        const attentionItems = computeHomeAttentionItems({
            now,
            todayISO,
            myId,
            myEmail,
            settings,
            accounts,
            hiddenAccounts: budgetConfig.hiddenAccounts,
            calendarEvents: data?.calendar_events || [],
            todos: data?.todos || [],
            todoLists: data?.todoLists || [],
            todoShares: data?.todo_list_shares || [],
            habits: habitList,
            scheduled: budget.scheduled || [],
        });

        return {
            totalBalance,
            monthNet,
            accountsCount: accounts.length,
            todayEventsCount: todayEvents.length,
            nextEvent,
            openTodosCount: openTodos.length,
            overdueTodosCount,
            dueHabitsCount: dueHabits.length,
            doneHabitsCount: doneHabits.length,
            workspaceCount,
            attentionItems,
        };
    }, [data, myId, myEmail, settings, now]);

    const formatMoney = (val, signed = false) => {
        if (isPrivacyMode) return '•••• €';
        const absFmt = new Intl.NumberFormat('fr-FR', {
            style: 'currency',
            currency: 'EUR',
            maximumFractionDigits: Math.abs(val) >= 100 ? 0 : 2,
        }).format(Math.abs(val || 0));
        if (signed) {
            if (val > 0) return `+${absFmt}`;
            if (val < 0) return `-${absFmt}`;
        }
        return (val < 0 ? '-' : '') + absFmt;
    };

    const nextEventSubtitle = useMemo(() => {
        if (!overview.nextEvent) return 'Aucun rendez-vous prévu';
        const d = new Date(overview.nextEvent.start_time);
        const dayStr = d.toDateString() === now.toDateString()
            ? d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
            : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
        return `${overview.nextEvent.is_all_day ? 'Journée' : dayStr} · ${overview.nextEvent.title}`;
    }, [overview.nextEvent, now]);

    const displayName = useMemo(() => {
        const raw = data?.profile?.full_name || data?.profile?.name || (myEmail ? myEmail.split('@')[0] : '');
        if (!raw) return '';
        return raw.charAt(0).toUpperCase() + raw.slice(1);
    }, [data?.profile, myEmail]);

    const hoursMins = useMemo(
        () => now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        [now]
    );
    const secondsStr = useMemo(
        () => String(now.getSeconds()).padStart(2, '0'),
        [now]
    );

    const habitPct = overview.dueHabitsCount > 0
        ? Math.round((overview.doneHabitsCount / overview.dueHabitsCount) * 100)
        : 0;

    const summaryCards = [
        settings?.showBudget !== false && {
            id: 'budget',
            label: 'Solde',
            value: formatMoney(overview.totalBalance),
            badge: isPrivacyMode ? '••••' : `${formatMoney(overview.monthNet, true)} ce mois`,
            badgeTone: isPrivacyMode
                ? 'text-zinc-400 bg-zinc-200/60 dark:bg-white/[0.06]'
                : overview.monthNet >= 0
                    ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                    : 'text-rose-700 dark:text-rose-400 bg-rose-500/10 border-rose-500/20',
            sub: `${overview.accountsCount} compte${overview.accountsCount > 1 ? 's' : ''}`,
            icon: Wallet,
            extraAction: (
                <button
                    type="button"
                    onClick={togglePrivacy}
                    className="p-1 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/60 dark:hover:bg-white/10 transition-colors"
                    title={isPrivacyMode ? 'Afficher les montants' : 'Masquer les montants'}
                >
                    {isPrivacyMode ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
            ),
        },
        settings?.showPlanning !== false && {
            id: 'planning',
            label: 'Agenda',
            value: `${overview.todayEventsCount} aujourd’hui`,
            badge: overview.todayEventsCount > 0 ? 'Jour J' : null,
            badgeTone: 'text-blue-700 dark:text-blue-400 bg-blue-500/10 border-blue-500/20',
            sub: nextEventSubtitle,
            icon: CalendarRange,
        },
        settings?.showTodo !== false && {
            id: 'todo',
            label: 'Tâches',
            value: `${overview.openTodosCount} active${overview.openTodosCount > 1 ? 's' : ''}`,
            badge: overview.overdueTodosCount > 0 ? `${overview.overdueTodosCount} retard` : null,
            badgeTone: 'text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/25',
            sub: overview.openTodosCount === 0 ? 'Tout est à jour' : 'Dans vos listes',
            icon: CheckSquare,
        },
        settings?.showHabits === true
            ? {
                id: 'habits',
                label: 'Habitudes',
                value: `${overview.doneHabitsCount}/${overview.dueHabitsCount}`,
                badge: overview.dueHabitsCount > 0 ? `${habitPct}%` : null,
                badgeTone: habitPct === 100
                    ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                    : 'text-zinc-600 dark:text-zinc-300 bg-zinc-200/70 dark:bg-white/[0.06] border-zinc-300/60 dark:border-white/10',
                progressPct: overview.dueHabitsCount > 0 ? habitPct : null,
                sub: overview.dueHabitsCount > 0 && overview.doneHabitsCount === overview.dueHabitsCount
                    ? 'Routine complétée'
                    : 'Objectif du jour',
                icon: Activity,
            }
            : (settings?.showWorkspace !== false && {
                id: 'workspace',
                label: 'Workspaces',
                value: `${overview.workspaceCount} projet${overview.workspaceCount > 1 ? 's' : ''}`,
                sub: 'Espaces actifs',
                icon: Box,
            }),
    ].filter(Boolean);

    const quickActionButtons = [
        settings?.showBudget !== false && { id: 'expense', label: 'Dépense', icon: Wallet },
        settings?.showTodo !== false && { id: 'todo', label: 'Tâche', icon: CheckSquare },
        settings?.showNotesSide !== false && { id: 'note', label: 'Note', icon: StickyNote },
        settings?.showPlanning !== false && { id: 'event', label: 'Événement', icon: Calendar },
    ].filter(Boolean);

    const openShortcutPin = (pin) => {
        const dl = buildHomeDeepLinkPayload(pin);
        if (dl) emitDeepLink(dl);
        setView(pin.view);
    };

    const pinCategoryIcon = (type) => {
        if (type === 'venture') return Box;
        if (type === 'whiteboard') return PenTool;
        if (type === 'journal_page') return Book;
        return FolderKanban;
    };

    const activeWallpaperObj = HOME_WALLPAPER_PRESETS.find((w) => w.id === homeConfig.homeTheme.wallpaperPresetId) || HOME_WALLPAPER_PRESETS[0];
    const hasCustomWallpaper = homeConfig.homeTheme.preset === 'wallpaper' && isValidWallpaperUrl(homeConfig.homeTheme.customImageUrl);

    const attentionToneCls = (tone) => {
        if (tone === 'rose') return 'bg-rose-500/12 border-rose-500/30 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20';
        if (tone === 'amber') return 'bg-amber-500/12 border-amber-500/30 text-amber-800 dark:text-amber-300 hover:bg-amber-500/20';
        if (tone === 'emerald') return 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20';
        return 'bg-blue-500/12 border-blue-500/30 text-blue-700 dark:text-blue-300 hover:bg-blue-500/20';
    };

    const openSecretaryModal = () => {
        const freshReport = generateLifeSecretaryReport({
            now: new Date(),
            data,
            user,
            isPrivacyMode,
        });
        setSecretaryReport(freshReport);
    };

    const openQuestionsModal = () => {
        const list = generateLifeQuestionsCatalog({
            now: new Date(),
            data,
            user,
            isPrivacyMode,
        });
        setQuestionsList(list);
    };

    const summaryHourKey = `${toLocalISO(now)}-${now.getHours()}`;
    const autoSummaryText = useMemo(() => {
        if (!homeConfig.autoSummaryEnabled) return '';
        const snapNow = new Date();
        const rpt = generateLifeSecretaryReport({
            now: snapNow,
            data,
            user,
            isPrivacyMode,
        });
        if (rpt?.summarySimpleParagraphs?.length) {
            return rpt.summarySimpleParagraphs.join('\n');
        }
        return rpt?.summarySimple || rpt?.intro || '';
    }, [summaryHourKey, data, user, isPrivacyMode, homeConfig.autoSummaryEnabled]);

    useEffect(() => {
        if (!homeConfig.autoSummaryEnabled || !autoSummaryText) return undefined;
        if (summaryTypingDoneRef.current) {
            setTypedLength(autoSummaryText.length);
            return undefined;
        }
        setTypedLength(0);
        const timer = setInterval(() => {
            setTypedLength((prev) => {
                const next = prev + 1;
                if (next >= autoSummaryText.length) {
                    summaryTypingDoneRef.current = true;
                    clearInterval(timer);
                    return autoSummaryText.length;
                }
                return next;
            });
        }, 34);
        return () => clearInterval(timer);
    }, [autoSummaryText, homeConfig.autoSummaryEnabled]);

    const displayedAutoSummary = autoSummaryText ? autoSummaryText.slice(0, typedLength) : '';

    const renderModuleTile = (mod, featured = false) => {
        const IconComp = mod.icon;
        return (
            <button
                key={mod.id}
                type="button"
                onClick={() => setView(mod.id)}
                className={`group relative text-left rounded-2xl backdrop-blur-2xl border transition-all duration-200 flex flex-col justify-between hover:-translate-y-0.5 hover:shadow-xl ${
                    featured
                        ? 'w-[calc(50%-0.5rem)] sm:w-[230px] md:w-[250px] xl:w-[276px] p-4 sm:p-5 bg-white/80 dark:bg-white/[0.06] border-zinc-300/85 dark:border-white/[0.14] hover:border-zinc-500 dark:hover:border-white/30 shadow-[0_14px_38px_-16px_rgba(0,0,0,0.22),inset_0_1px_0_0_rgba(255,255,255,0.5)] dark:shadow-[0_16px_42px_-16px_rgba(0,0,0,0.75),inset_0_1px_0_0_rgba(255,255,255,0.1)] gap-5'
                        : 'w-[calc(50%-0.5rem)] sm:w-[185px] md:w-[205px] xl:w-[224px] p-4 sm:p-5 bg-white/65 dark:bg-white/[0.03] hover:bg-white/95 dark:hover:bg-white/[0.07] border-zinc-200/80 dark:border-white/[0.08] hover:border-zinc-400 dark:hover:border-white/25 shadow-[0_8px_28px_-14px_rgba(0,0,0,0.12),inset_0_1px_0_0_rgba(255,255,255,0.45)] dark:shadow-[0_10px_32px_-16px_rgba(0,0,0,0.6),inset_0_1px_0_0_rgba(255,255,255,0.06)] gap-4'
                }`}
            >
                <div className="flex items-center justify-between gap-2">
                    <div className={`relative rounded-xl border transition-all duration-200 group-hover:scale-105 ${
                        featured
                            ? 'p-3 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                            : 'p-2.5 bg-zinc-100/90 dark:bg-white/[0.05] border-zinc-200/80 dark:border-white/10 text-zinc-800 dark:text-zinc-100 group-hover:bg-zinc-900 group-hover:text-white dark:group-hover:bg-white dark:group-hover:text-[#09090b]'
                    }`}>
                        <IconComp size={featured ? 19 : 18} />
                        {mod.badge > 0 && (
                            <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-mono font-bold flex items-center justify-center shadow">
                                {mod.badge}
                            </span>
                        )}
                    </div>
                    <ArrowUpRight size={14} className="text-zinc-300 dark:text-zinc-700 group-hover:text-zinc-900 dark:group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-200" />
                </div>
                <span className={`${featured ? 'text-sm sm:text-base' : 'text-sm'} font-bold text-zinc-900 dark:text-white truncate`}>
                    {mod.label}
                </span>
            </button>
        );
    };

    return (
        <div
            onClick={(e) => {
                setShowAmbianceMenu(false);
                if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
                    setInlineOpen(false);
                }
            }}
            className="relative h-full w-full overflow-y-auto custom-scrollbar bg-zinc-50 dark:bg-[#09090b] text-zinc-900 dark:text-zinc-100 select-none"
        >
            {/* FOND D'AMBIANCE */}
            <div className="pointer-events-none fixed inset-0 overflow-hidden">
                {homeConfig.homeTheme.preset === 'wallpaper' && (
                    <>
                        {hasCustomWallpaper ? (
                            <div
                                className="absolute -inset-6 bg-cover bg-center transition-all duration-500"
                                style={{
                                    backgroundImage: `url("${homeConfig.homeTheme.customImageUrl}")`,
                                    filter: `blur(${homeConfig.homeTheme.blurPx}px)`,
                                }}
                            />
                        ) : (
                            <div
                                className="absolute -inset-6 transition-all duration-500"
                                style={{
                                    background: activeWallpaperObj.css,
                                    filter: `blur(${Math.max(4, homeConfig.homeTheme.blurPx)}px)`,
                                }}
                            />
                        )}
                        <div className="absolute inset-0 bg-white/65 dark:bg-[#09090b]/70 transition-colors" />
                    </>
                )}

                {homeConfig.homeTheme.preset === 'aurora' && (
                    <>
                        <div className="absolute -top-40 left-[15%] w-[620px] h-[440px] rounded-full bg-indigo-400/20 dark:bg-indigo-500/18 blur-[130px]" />
                        <div className="absolute top-[20%] right-[12%] w-[520px] h-[420px] rounded-full bg-emerald-400/18 dark:bg-emerald-500/14 blur-[130px]" />
                        <div className="absolute bottom-[-160px] left-[35%] w-[580px] h-[380px] rounded-full bg-sky-400/18 dark:bg-sky-500/12 blur-[130px]" />
                    </>
                )}

                {homeConfig.homeTheme.preset === 'architectural' && (
                    <>
                        <div
                            className="absolute inset-0 opacity-[0.35] dark:opacity-[0.18]"
                            style={{
                                backgroundImage: darkMode
                                    ? 'radial-gradient(rgba(255,255,255,0.28) 1px, transparent 1px)'
                                    : 'radial-gradient(rgba(24,24,27,0.22) 1px, transparent 1px)',
                                backgroundSize: '26px 26px',
                                maskImage: 'radial-gradient(ellipse 75% 70% at 50% 42%, black 25%, transparent 85%)',
                                WebkitMaskImage: 'radial-gradient(ellipse 75% 70% at 50% 42%, black 25%, transparent 85%)',
                            }}
                        />
                        <div className="absolute -top-44 left-1/2 -translate-x-1/2 w-[820px] h-[440px] rounded-full bg-zinc-300/50 dark:bg-zinc-600/15 blur-[130px]" />
                        <div className="absolute bottom-[-200px] left-[10%] w-[500px] h-[360px] rounded-full bg-zinc-300/35 dark:bg-zinc-800/20 blur-[120px]" />
                    </>
                )}

                {homeConfig.homeTheme.preset === 'midnight' && (
                    <div className="absolute -top-48 left-1/2 -translate-x-1/2 w-[720px] h-[360px] rounded-full bg-zinc-400/15 dark:bg-white/[0.04] blur-[140px]" />
                )}
            </div>

            <div className="relative z-10 min-h-full flex flex-col w-full">
                {/* Barre supérieure pleine largeur : boutons calés dans les coins */}
                <header className="w-full flex items-center justify-between gap-4 px-4 sm:px-7 pt-4 sm:pt-5">
                    <div className="flex items-center gap-0.5 relative">
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                setShowAmbianceMenu((v) => !v);
                            }}
                            className="p-2 rounded-full text-zinc-400/65 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/45 dark:hover:bg-white/[0.06] transition-all"
                            title="Ambiance"
                        >
                            <Palette size={15} />
                        </button>

                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                setShowAmbianceMenu(false);
                                setCustomizeTab('modules');
                            }}
                            className="p-2 rounded-full text-zinc-400/65 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/45 dark:hover:bg-white/[0.06] transition-all"
                            title="Personnaliser l'accueil"
                        >
                            <SlidersHorizontal size={15} />
                        </button>

                        {showAmbianceMenu && (
                            <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute left-0 top-full mt-2 w-56 rounded-2xl bg-white/95 dark:bg-[#111113]/95 backdrop-blur-2xl border border-zinc-200 dark:border-zinc-800 shadow-2xl p-2 z-50 space-y-1 text-xs"
                            >
                                {HOME_THEME_PRESETS.map((p) => (
                                    <button
                                        key={p.id}
                                        type="button"
                                        onClick={() => {
                                            handleSaveHomePatch({
                                                homeTheme: { ...homeConfig.homeTheme, preset: p.id },
                                            });
                                            setShowAmbianceMenu(false);
                                        }}
                                        className={`w-full text-left px-3 py-2 rounded-xl font-semibold flex items-center justify-between transition-colors ${
                                            homeConfig.homeTheme.preset === p.id
                                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]'
                                                : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                        }`}
                                    >
                                        <span>{p.label}</span>
                                        {homeConfig.homeTheme.preset === p.id && <Check size={12} />}
                                    </button>
                                ))}
                                <div className="h-px bg-zinc-200 dark:bg-zinc-800 my-1" />
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowAmbianceMenu(false);
                                        setCustomizeTab('theme');
                                    }}
                                    className="w-full text-left px-3 py-2 rounded-xl text-[11px] font-mono text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                >
                                    Régler fond / image &amp; flou...
                                </button>
                            </div>
                        )}
                    </div>

                    <div className="flex items-center gap-1.5">
                        {showDashboardShortcut && (
                            <button
                                type="button"
                                onClick={() => setView('dashboard')}
                                className="p-2 rounded-full bg-white/75 dark:bg-white/[0.04] backdrop-blur-xl border border-zinc-200/80 dark:border-white/[0.08] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
                                title="Tableau de bord"
                            >
                                <LayoutDashboard size={15} />
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setView('zen')}
                            className="p-2 rounded-full bg-white/75 dark:bg-white/[0.04] backdrop-blur-xl border border-zinc-200/80 dark:border-white/[0.08] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
                            title="Mode Zen"
                        >
                            <Coffee size={15} />
                        </button>
                        <button
                            type="button"
                            onClick={toggleContacts}
                            className="p-2 rounded-full bg-white/75 dark:bg-white/[0.04] backdrop-blur-xl border border-zinc-200/80 dark:border-white/[0.08] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
                            title="Contacts"
                        >
                            <Users size={15} />
                        </button>
                        {settings?.notifications_enabled !== false && (
                            <button
                                type="button"
                                onClick={toggleNotifications}
                                className="relative p-2 rounded-full bg-white/75 dark:bg-white/[0.04] backdrop-blur-xl border border-zinc-200/80 dark:border-white/[0.08] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
                                title="Notifications"
                            >
                                <Bell size={15} />
                                {unreadNotificationsCount > 0 && (
                                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-zinc-900 dark:bg-white" />
                                )}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={toggleTheme}
                            className="p-2 rounded-full bg-white/75 dark:bg-white/[0.04] backdrop-blur-xl border border-zinc-200/80 dark:border-white/[0.08] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
                            title={darkMode ? 'Passer en mode clair' : 'Passer en mode sombre'}
                        >
                            {darkMode ? <Sun size={15} /> : <Moon size={15} />}
                        </button>
                        <button
                            type="button"
                            onClick={handleLogout}
                            className="p-2 rounded-full text-zinc-400/65 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            title="Se déconnecter"
                            aria-label="Se déconnecter"
                        >
                            <LogOut size={14} />
                        </button>
                    </div>
                </header>

                {/* Zone centrale large et aérée */}
                <div className="flex-1 w-full max-w-[1640px] mx-auto px-5 sm:px-10 lg:px-14 xl:px-16 flex flex-col justify-center py-6 sm:py-8 space-y-6 lg:space-y-8">
                    <div className="space-y-4">
                        {/* Hero Horloge & Salut + Recherche en direct + Actions rapides + Bilan */}
                        <div className="max-w-2xl w-full mx-auto text-center space-y-5">
                        <div className="space-y-1">
                            <p className="text-xs font-mono uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
                                {formatFrenchDate(now)}
                            </p>
                            <div className="inline-flex items-baseline justify-center gap-2">
                                <span className="text-5xl sm:text-6xl font-black tracking-tighter tabular-nums text-zinc-900 dark:text-white">
                                    {hoursMins}
                                </span>
                                <span className="text-lg sm:text-xl font-mono font-bold tabular-nums text-zinc-400 dark:text-zinc-500">
                                    :{secondsStr}
                                </span>
                            </div>
                            <p className="text-sm sm:text-base font-semibold text-zinc-600 dark:text-zinc-300">
                                {formatGreeting(now)}{displayName ? `, ${displayName}` : ''}
                            </p>
                        </div>

                        {/* Barre de recherche en direct toujours visible sur l'accueil */}
                        <div ref={searchBoxRef} className="relative w-full max-w-2xl mx-auto text-left">
                            <div className="w-full flex items-center gap-3 px-3 py-2.5 rounded-full bg-white/75 dark:bg-white/[0.055] backdrop-blur-2xl border border-zinc-200/90 dark:border-white/[0.11] hover:border-zinc-300 dark:hover:border-white/25 focus-within:border-zinc-500/80 dark:focus-within:border-white/35 focus-within:bg-white dark:focus-within:bg-white/[0.08] focus-within:ring-4 focus-within:ring-zinc-900/[0.04] dark:focus-within:ring-white/[0.06] shadow-[0_14px_40px_-16px_rgba(0,0,0,0.2),inset_0_1px_0_0_rgba(255,255,255,0.65)] dark:shadow-[0_18px_48px_-16px_rgba(0,0,0,0.75),inset_0_1px_0_0_rgba(255,255,255,0.08)] transition-all duration-200">
                                <span className="w-8 h-8 rounded-full bg-zinc-100/90 dark:bg-white/[0.07] border border-zinc-200/70 dark:border-white/[0.08] flex items-center justify-center text-zinc-500 dark:text-zinc-300 shrink-0">
                                    <Search size={14} />
                                </span>
                                <input
                                    type="text"
                                    value={inlineQuery}
                                    onFocus={() => setInlineOpen(true)}
                                    onChange={(e) => {
                                        setInlineQuery(e.target.value);
                                        setInlineSearchIdx(0);
                                        setInlineOpen(true);
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Escape') {
                                            setInlineOpen(false);
                                            setInlineQuery('');
                                        } else if (e.key === 'ArrowDown' && inlineResults.length > 0) {
                                            e.preventDefault();
                                            setInlineSearchIdx((prev) => (prev + 1) % inlineResults.length);
                                        } else if (e.key === 'ArrowUp' && inlineResults.length > 0) {
                                            e.preventDefault();
                                            setInlineSearchIdx((prev) => (prev - 1 + inlineResults.length) % inlineResults.length);
                                        } else if (e.key === 'Enter' && safeInlineIdx >= 0 && inlineResults[safeInlineIdx]) {
                                            e.preventDefault();
                                            selectInlineResult(inlineResults[safeInlineIdx]);
                                        }
                                    }}
                                    aria-label="Rechercher"
                                    className="flex-1 bg-transparent outline-none text-sm sm:text-[15px] font-medium text-zinc-900 dark:text-white pr-2"
                                />
                                {inlineQuery && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setInlineQuery('');
                                            setInlineOpen(false);
                                        }}
                                        className="w-7 h-7 rounded-full flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors shrink-0"
                                    >
                                        <X size={14} />
                                    </button>
                                )}
                            </div>

                            {inlineOpen && inlineQuery.trim() !== '' && (
                                <div className="absolute left-0 right-0 top-full mt-2.5 z-50 rounded-2xl bg-white/95 dark:bg-[#111113]/95 backdrop-blur-2xl border border-zinc-200/90 dark:border-white/[0.1] shadow-[0_24px_60px_-15px_rgba(0,0,0,0.45)] overflow-hidden max-h-80 overflow-y-auto custom-scrollbar p-2 space-y-1">
                                    {inlineResults.length === 0 ? (
                                        <div className="py-6 text-center text-xs text-zinc-500">
                                            Aucun résultat pour « {inlineQuery} »
                                        </div>
                                    ) : (
                                        inlineResults.map((item, idx) => {
                                            const active = idx === safeInlineIdx;
                                            return (
                                                <button
                                                    key={`${item.type}-${item.id}-${item.itemId || ''}-${idx}`}
                                                    type="button"
                                                    onMouseEnter={() => setInlineSearchIdx(idx)}
                                                    onClick={() => selectInlineResult(item)}
                                                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left transition-colors ${
                                                        active
                                                            ? 'bg-zinc-100 dark:bg-white/[0.08]'
                                                            : 'hover:bg-zinc-100/70 dark:hover:bg-white/[0.04]'
                                                    }`}
                                                >
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <span className={`p-2 rounded-lg shrink-0 border ${
                                                            active
                                                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                                                : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-500 border-zinc-200 dark:border-zinc-800'
                                                        }`}>
                                                            {renderSearchIcon(item.iconKey, 14)}
                                                        </span>
                                                        <div className="min-w-0">
                                                            <p className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-white truncate">{item.title}</p>
                                                            {item.subtitle && (
                                                                <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 truncate">{item.subtitle}</p>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <ChevronRight size={14} className="text-zinc-400 shrink-0" />
                                                </button>
                                            );
                                        })
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Actions rapides + Bilan + Questions */}
                        {(quickActionButtons.length > 0 || homeConfig.secretaryEnabled || homeConfig.questionsEnabled) && (
                            <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                                {quickActionButtons.map((act) => {
                                    const IconComp = act.icon;
                                    return (
                                        <button
                                            key={act.id}
                                            type="button"
                                            onClick={() => setQuickModalKind(act.id)}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/65 dark:bg-white/[0.04] hover:bg-white dark:hover:bg-white/[0.09] backdrop-blur-xl border border-zinc-200/80 dark:border-white/[0.08] hover:border-zinc-400 dark:hover:border-white/25 text-xs font-semibold text-zinc-700 dark:text-zinc-200 transition-all shadow-sm"
                                        >
                                            <Plus size={12} className="text-zinc-400" />
                                            <IconComp size={12} />
                                            <span>{act.label}</span>
                                        </button>
                                    );
                                })}

                                {homeConfig.secretaryEnabled && (
                                    <button
                                        type="button"
                                        onClick={openSecretaryModal}
                                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-zinc-900/90 dark:bg-white/90 hover:bg-zinc-900 dark:hover:bg-white text-white dark:text-[#09090b] text-xs font-bold shadow-md hover:shadow-lg transition-all"
                                        title="Bilan"
                                    >
                                        <FileText size={12} />
                                        <span>{secretaryMeta.buttonLabel}</span>
                                    </button>
                                )}

                                {homeConfig.questionsEnabled && (
                                    <button
                                        type="button"
                                        onClick={openQuestionsModal}
                                        className="p-2 rounded-full bg-white/75 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/[0.12] backdrop-blur-xl border border-zinc-200/90 dark:border-white/[0.12] hover:border-zinc-400 dark:hover:border-white/25 text-zinc-700 dark:text-zinc-200 transition-all shadow-sm"
                                        title="Questions rapides"
                                        aria-label="Questions rapides"
                                    >
                                        <HelpCircle size={14} />
                                    </button>
                                )}
                            </div>
                        )}
                    </div>

                        {/* Résumé animé discret au lancement étalé horizontalement avec espace pré-réservé */}
                        {homeConfig.autoSummaryEnabled && autoSummaryText && (
                            <button
                                type="button"
                                onClick={() => {
                                    if (typedLength < autoSummaryText.length) {
                                        summaryTypingDoneRef.current = true;
                                        setTypedLength(autoSummaryText.length);
                                    } else if (homeConfig.secretaryEnabled) {
                                        openSecretaryModal();
                                    }
                                }}
                                className="max-w-5xl w-full mx-auto block px-4 text-center text-xs sm:text-[13px] leading-[1.8] font-normal text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                                title={typedLength < autoSummaryText.length ? 'Afficher tout le texte' : 'Ouvrir le Bilan'}
                            >
                                <span className="relative block w-full whitespace-pre-line">
                                    <span className="block opacity-0 select-none pointer-events-none" aria-hidden="true">
                                        {autoSummaryText}
                                    </span>
                                    <span className="absolute inset-0 block">
                                        <span>{displayedAutoSummary}</span>
                                        {typedLength < autoSummaryText.length && (
                                            <span className="inline-block w-1.5 h-3.5 align-middle ml-1 bg-zinc-400 dark:bg-zinc-500 animate-pulse rounded-sm" />
                                        )}
                                    </span>
                                </span>
                            </button>
                        )}
                    </div>

                    {/* Carte conditionnelle « À traiter maintenant » */}
                    {overview.attentionItems.length > 0 && (
                        <div className="w-full rounded-2xl bg-white/60 dark:bg-white/[0.03] backdrop-blur-2xl border border-zinc-200/80 dark:border-white/[0.09] px-5 py-3 flex flex-wrap items-center justify-between gap-2.5">
                            <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-zinc-500 dark:text-zinc-400 shrink-0">
                                À traiter maintenant
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5 flex-1">
                                {overview.attentionItems.map((att) => (
                                    <button
                                        key={att.id}
                                        type="button"
                                        onClick={() => setView(att.view)}
                                        className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-colors ${attentionToneCls(att.tone)}`}
                                    >
                                        {att.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Aperçu général léger */}
                    {summaryCards.length > 0 && (
                        <div className="w-full grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
                            {summaryCards.map((card) => {
                                const IconComp = card.icon;
                                return (
                                    <div
                                        key={card.id}
                                        onClick={() => setView(card.id)}
                                        className="group relative p-4 sm:p-5 rounded-2xl bg-white/65 dark:bg-white/[0.03] hover:bg-white/95 dark:hover:bg-white/[0.065] backdrop-blur-2xl border border-zinc-200/80 dark:border-white/[0.08] hover:border-zinc-400/80 dark:hover:border-white/25 shadow-[0_8px_30px_-14px_rgba(0,0,0,0.12),inset_0_1px_0_0_rgba(255,255,255,0.4)] dark:shadow-[0_12px_36px_-16px_rgba(0,0,0,0.6),inset_0_1px_0_0_rgba(255,255,255,0.06)] cursor-pointer transition-all duration-200 flex flex-col justify-between gap-2.5 overflow-hidden"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                                                <IconComp size={12} /> {card.label}
                                            </span>
                                            <div className="flex items-center gap-1">
                                                {card.badge && (
                                                    <span className={`px-1.5 py-0.5 rounded-md border text-[10px] font-mono font-bold ${card.badgeTone}`}>
                                                        {card.badge}
                                                    </span>
                                                )}
                                                {card.extraAction}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-lg sm:text-xl font-black tracking-tight tabular-nums text-zinc-900 dark:text-white truncate">
                                                {card.value}
                                            </div>
                                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                                                {card.sub}
                                            </p>
                                            {typeof card.progressPct === 'number' && (
                                                <div className="mt-2 h-1 rounded-full bg-zinc-200/80 dark:bg-white/10 overflow-hidden">
                                                    <div
                                                        className="h-full rounded-full bg-zinc-900 dark:bg-white transition-all duration-300"
                                                        style={{ width: `${Math.min(100, Math.max(0, card.progressPct))}%` }}
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {/* Accès directs épinglés */}
                    {homeConfig.homePins.length > 0 && (
                        <div className="w-full flex flex-wrap items-center gap-2">
                            <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-400 mr-1 flex items-center gap-1">
                                <Pin size={10} /> Accès directs
                            </span>
                            {homeConfig.homePins.map((pin) => {
                                const PinIcon = pinCategoryIcon(pin.type);
                                return (
                                    <button
                                        key={pin.id}
                                        type="button"
                                        onClick={() => openShortcutPin(pin)}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/70 dark:bg-white/[0.04] hover:bg-white dark:hover:bg-white/[0.08] backdrop-blur-xl border border-zinc-200/80 dark:border-white/[0.08] hover:border-zinc-400 dark:hover:border-white/25 text-xs font-semibold text-zinc-800 dark:text-zinc-100 transition-all"
                                    >
                                        <PinIcon size={12} className="text-zinc-400" />
                                        <span className="max-w-[160px] truncate">{pin.title}</span>
                                    </button>
                                );
                            })}
                            <button
                                type="button"
                                onClick={() => setCustomizeTab('pins')}
                                className="p-1.5 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
                                title="Gérer les accès directs"
                            >
                                <Plus size={12} />
                            </button>
                        </div>
                    )}

                    {/* Grille modules centrée */}
                    {featuredModules.length > 0 ? (
                        <div className="w-full space-y-5">
                            <div className="flex flex-wrap justify-center gap-4 sm:gap-5">
                                {featuredModules.map((mod) => renderModuleTile(mod, true))}
                            </div>
                            {secondaryModules.length > 0 && (
                                <div className="flex flex-wrap justify-center gap-4 sm:gap-5">
                                    {secondaryModules.map((mod) => renderModuleTile(mod, false))}
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="w-full flex flex-wrap justify-center gap-4 sm:gap-5">
                            {orderedModules.map((mod) => renderModuleTile(mod, false))}
                        </div>
                    )}
                </div>
            </div>

            {quickModalKind && (
                <HomeQuickActionModal
                    kind={quickModalKind}
                    data={data}
                    updateData={updateData}
                    user={user}
                    onClose={() => setQuickModalKind(null)}
                />
            )}

            {customizeTab && (
                <HomeCustomizeModal
                    initialTab={customizeTab}
                    data={data}
                    user={user}
                    whiteboards={accessibleWhiteboards}
                    orderedModules={orderedModules}
                    homeConfig={homeConfig}
                    onSavePatch={handleSaveHomePatch}
                    onClose={() => setCustomizeTab(null)}
                />
            )}

            {secretaryReport && (
                <LifeSecretaryModal
                    report={secretaryReport}
                    onNavigate={(view) => setView(view)}
                    onClose={() => setSecretaryReport(null)}
                />
            )}

            {questionsList && (
                <HomeQuestionsModal
                    questions={questionsList}
                    favoriteIds={homeConfig.favoriteQuestionIds}
                    onToggleFavorite={toggleFavoriteQuestion}
                    onNavigate={(view) => setView(view)}
                    onClose={() => setQuestionsList(null)}
                />
            )}
        </div>
    );
}
