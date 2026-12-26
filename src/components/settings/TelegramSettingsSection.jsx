import { useState } from 'react';
import {
    Send,
    Bell,
    Clock,
    CheckCircle2,
    AlertCircle,
    Calendar,
    CheckSquare,
    Mail,
    MessageSquare,
    Globe,
    Loader2,
    HelpCircle,
    ChevronDown,
    ChevronUp,
    ExternalLink,
    Copy,
    Sun,
    Flame,
    Wallet,
    FolderKanban,
    Terminal,
    CalendarRange,
} from 'lucide-react';
import { supabase } from '../../supabaseClient';
import {
    TELEGRAM_LEAD_OPTIONS,
    TELEGRAM_DEADLINE_OPTIONS,
    TELEGRAM_BRIEFING_SECTIONS,
    TELEGRAM_BRIEFING_DAYS_OPTIONS,
    TELEGRAM_WEEKLY_DAY_OPTIONS,
    TELEGRAM_WEEKLY_SECTIONS,
    TELEGRAM_COMMON_TIMEZONES,
    isValidTelegramChatId,
    sanitizeTelegramChatId,
    normalizeTelegramSettings,
    formatLeadOffsetLabel,
} from '../../utils/telegramConfig';

export default function TelegramSettingsSection({ value, onChange, onSaveTelegram }) {
    const cfg = normalizeTelegramSettings({ telegram: value });
    const [saving, setSaving] = useState(false);
    const [savedFeedback, setSavedFeedback] = useState(false);
    const [testing, setTesting] = useState(false);
    const [testingBriefing, setTestingBriefing] = useState(false);
    const [testingHabitEvening, setTestingHabitEvening] = useState(false);
    const [testingWeeklyReview, setTestingWeeklyReview] = useState(false);
    const [testingBudgetProjects, setTestingBudgetProjects] = useState(false);
    const [settingUpWebhook, setSettingUpWebhook] = useState(false);
    const [statusFeedback, setStatusFeedback] = useState(null); // { type: 'ok' | 'error', text: string }
    const [showTutorial, setShowTutorial] = useState(false);
    const [botInfo, setBotInfo] = useState(null);
    const [copiedBotHandle, setCopiedBotHandle] = useState(false);

    const chatIdClean = sanitizeTelegramChatId(cfg.chatId);
    const chatIdInvalid = Boolean(chatIdClean) && !isValidTelegramChatId(chatIdClean);

    const timezoneOptions = TELEGRAM_COMMON_TIMEZONES.includes(cfg.timezone)
        ? TELEGRAM_COMMON_TIMEZONES
        : [cfg.timezone, ...TELEGRAM_COMMON_TIMEZONES];

    const patchField = (patch) => {
        setStatusFeedback(null);
        setSavedFeedback(false);
        onChange({ ...cfg, ...patch });
    };

    const toggleLeadOffset = (offsetVal) => {
        const exists = cfg.leadOffsets.includes(offsetVal);
        const nextOffsets = exists
            ? cfg.leadOffsets.filter((v) => v !== offsetVal)
            : [...cfg.leadOffsets, offsetVal].sort((a, b) => b - a);
        const nextLeadMinutes = nextOffsets[0] ?? 0;
        patchField({ leadOffsets: nextOffsets, leadMinutes: nextLeadMinutes });
    };

    const toggleDeadlineReminder = (reminderId) => {
        const exists = cfg.deadlineReminders.includes(reminderId);
        const nextList = exists
            ? cfg.deadlineReminders.filter((id) => id !== reminderId)
            : [...cfg.deadlineReminders, reminderId];
        patchField({ deadlineReminders: nextList });
    };

    const patchBriefing = (patch) => {
        patchField({
            morningBriefing: {
                ...cfg.morningBriefing,
                ...patch,
            },
        });
    };

    const toggleBriefingSection = (secId) => {
        patchBriefing({
            sections: {
                ...cfg.morningBriefing.sections,
                [secId]: !cfg.morningBriefing.sections[secId],
            },
        });
    };

    const patchWeeklyReview = (patch) => {
        patchField({
            weeklyReview: {
                ...cfg.weeklyReview,
                ...patch,
            },
        });
    };

    const toggleWeeklySection = (secId) => {
        patchWeeklyReview({
            sections: {
                ...cfg.weeklyReview.sections,
                [secId]: !cfg.weeklyReview.sections[secId],
            },
        });
    };

    const handleTestWeeklyReview = async () => {
        if (!isValidTelegramChatId(chatIdClean)) {
            setStatusFeedback({
                type: 'error',
                text: 'Saisissez un Chat ID valide (un nombre, obtenu via @userinfobot) avant de tester le bilan hebdo.',
            });
            return;
        }
        setTestingWeeklyReview(true);
        setStatusFeedback(null);
        try {
            const cleanCfg = normalizeTelegramSettings({ telegram: { ...cfg, chatId: chatIdClean } });
            await onSaveTelegram(cleanCfg);

            const { data: fnData, error: fnError } = await supabase.functions.invoke('telegram-dispatcher', {
                body: {
                    mode: 'weekly_review_test',
                    chatId: chatIdClean,
                    timezone: cleanCfg.timezone,
                    weeklyReviewConfig: cleanCfg.weeklyReview,
                },
            });

            if (fnError) {
                const rawMsg = String(fnError.message || fnError);
                const friendly = /failed to send a request|non-2xx|404|not found/i.test(rawMsg)
                    ? 'Fonction Edge `telegram-dispatcher` non à jour ou non joignable sur Supabase (re-déployez index.ts).'
                    : rawMsg;
                setStatusFeedback({ type: 'error', text: friendly });
                return;
            }
            if (!fnData?.ok) {
                setStatusFeedback({
                    type: 'error',
                    text: fnData?.error || 'Échec de l’envoi du Bilan Hebdomadaire.',
                });
                return;
            }
            setStatusFeedback({
                type: 'ok',
                text: 'Bilan Hebdomadaire envoyé ! Vérifiez Telegram sur votre téléphone.',
            });
        } catch (err) {
            setStatusFeedback({
                type: 'error',
                text: err?.message || 'Erreur inattendue lors du test Hebdomadaire.',
            });
        } finally {
            setTestingWeeklyReview(false);
        }
    };

    const handleTestBriefing = async () => {
        if (!isValidTelegramChatId(chatIdClean)) {
            setStatusFeedback({
                type: 'error',
                text: 'Saisissez un Chat ID valide (un nombre, obtenu via @userinfobot) avant de tester le briefing.',
            });
            return;
        }
        setTestingBriefing(true);
        setStatusFeedback(null);
        try {
            const cleanCfg = normalizeTelegramSettings({ telegram: { ...cfg, chatId: chatIdClean } });
            await onSaveTelegram(cleanCfg);

            const { data: fnData, error: fnError } = await supabase.functions.invoke('telegram-dispatcher', {
                body: {
                    mode: 'briefing_test',
                    chatId: chatIdClean,
                    timezone: cleanCfg.timezone,
                    briefingConfig: cleanCfg.morningBriefing,
                },
            });

            if (fnError) {
                const rawMsg = String(fnError.message || fnError);
                const friendly = /failed to send a request|non-2xx|404|not found/i.test(rawMsg)
                    ? 'Fonction Edge `telegram-dispatcher` non à jour ou non joignable sur Supabase (re-déployez index.ts).'
                    : rawMsg;
                setStatusFeedback({ type: 'error', text: friendly });
                return;
            }
            if (!fnData?.ok) {
                setStatusFeedback({
                    type: 'error',
                    text: fnData?.error || 'Échec de l’envoi du Briefing Matinal.',
                });
                return;
            }
            setStatusFeedback({
                type: 'ok',
                text: 'Briefing Matinal envoyé ! Vérifiez Telegram sur votre téléphone.',
            });
        } catch (err) {
            setStatusFeedback({
                type: 'error',
                text: err?.message || 'Erreur inattendue lors du test du Briefing.',
            });
        } finally {
            setTestingBriefing(false);
        }
    };

    const patchHabitEvening = (patch) => {
        patchField({
            habitEveningReminder: {
                ...cfg.habitEveningReminder,
                ...patch,
            },
        });
    };

    const handleTestHabitEvening = async () => {
        if (!isValidTelegramChatId(chatIdClean)) {
            setStatusFeedback({
                type: 'error',
                text: 'Saisissez un Chat ID valide (un nombre, obtenu via @userinfobot) avant de tester le rappel habitudes.',
            });
            return;
        }
        setTestingHabitEvening(true);
        setStatusFeedback(null);
        try {
            const cleanCfg = normalizeTelegramSettings({ telegram: { ...cfg, chatId: chatIdClean } });
            await onSaveTelegram(cleanCfg);

            const { data: fnData, error: fnError } = await supabase.functions.invoke('telegram-dispatcher', {
                body: {
                    mode: 'habit_evening_test',
                    chatId: chatIdClean,
                    timezone: cleanCfg.timezone,
                    habitEveningConfig: cleanCfg.habitEveningReminder,
                },
            });

            if (fnError) {
                const rawMsg = String(fnError.message || fnError);
                const friendly = /failed to send a request|non-2xx|404|not found/i.test(rawMsg)
                    ? 'Fonction Edge `telegram-dispatcher` non à jour ou non joignable sur Supabase (re-déployez index.ts).'
                    : rawMsg;
                setStatusFeedback({ type: 'error', text: friendly });
                return;
            }
            if (!fnData?.ok) {
                setStatusFeedback({
                    type: 'error',
                    text: fnData?.error || 'Échec de l’envoi du Rappel Habitudes.',
                });
                return;
            }
            setStatusFeedback({
                type: 'ok',
                text: 'Rappel Habitudes envoyé ! Vérifiez Telegram sur votre téléphone.',
            });
        } catch (err) {
            setStatusFeedback({
                type: 'error',
                text: err?.message || 'Erreur inattendue lors du test Habitudes.',
            });
        } finally {
            setTestingHabitEvening(false);
        }
    };

    const toggleBudgetAlertOption = (key) => {
        patchField({
            budgetAlertOptions: {
                ...cfg.budgetAlertOptions,
                [key]: !cfg.budgetAlertOptions[key],
            },
        });
    };

    const handleTestBudgetProjects = async () => {
        if (!isValidTelegramChatId(chatIdClean)) {
            setStatusFeedback({
                type: 'error',
                text: 'Saisissez un Chat ID valide (un nombre, obtenu via @userinfobot) avant de vérifier Budget & Projets.',
            });
            return;
        }
        setTestingBudgetProjects(true);
        setStatusFeedback(null);
        try {
            const cleanCfg = normalizeTelegramSettings({ telegram: { ...cfg, chatId: chatIdClean } });
            await onSaveTelegram(cleanCfg);

            const { data: fnData, error: fnError } = await supabase.functions.invoke('telegram-dispatcher', {
                body: {
                    mode: 'budget_projects_test',
                    chatId: chatIdClean,
                    timezone: cleanCfg.timezone,
                    notifyBudget: cleanCfg.notifyBudget,
                    budgetAlertOptions: cleanCfg.budgetAlertOptions,
                    notifyProjects: cleanCfg.notifyProjects,
                },
            });

            if (fnError) {
                const rawMsg = String(fnError.message || fnError);
                const friendly = /failed to send a request|non-2xx|404|not found/i.test(rawMsg)
                    ? 'Fonction Edge `telegram-dispatcher` non à jour ou non joignable sur Supabase (re-déployez index.ts).'
                    : rawMsg;
                setStatusFeedback({ type: 'error', text: friendly });
                return;
            }
            if (!fnData?.ok) {
                setStatusFeedback({
                    type: 'error',
                    text: fnData?.error || 'Échec de l’envoi du contrôle Budget & Projets.',
                });
                return;
            }
            setStatusFeedback({
                type: 'ok',
                text: 'Contrôle Budget & Projets envoyé ! Vérifiez Telegram sur votre téléphone.',
            });
        } catch (err) {
            setStatusFeedback({
                type: 'error',
                text: err?.message || 'Erreur inattendue lors du test Budget & Projets.',
            });
        } finally {
            setTestingBudgetProjects(false);
        }
    };

    const handleSetupInteractiveBot = async () => {
        setSettingUpWebhook(true);
        setStatusFeedback(null);
        try {
            if (isValidTelegramChatId(chatIdClean)) {
                const cleanCfg = normalizeTelegramSettings({ telegram: { ...cfg, chatId: chatIdClean } });
                await onSaveTelegram(cleanCfg);
            }
            const { data: fnData, error: fnError } = await supabase.functions.invoke('telegram-dispatcher', {
                body: { mode: 'setup_webhook' },
            });
            if (fnError) {
                const rawMsg = String(fnError.message || fnError);
                const friendly = /failed to send a request|non-2xx|404|not found/i.test(rawMsg)
                    ? 'Fonction Edge `telegram-dispatcher` non à jour ou non joignable sur Supabase (re-déployez index.ts et exécutez le SQL).'
                    : rawMsg;
                setStatusFeedback({ type: 'error', text: friendly });
                return;
            }
            if (!fnData?.ok) {
                setStatusFeedback({
                    type: 'error',
                    text: fnData?.error || 'Impossible d’activer le bot interactif.',
                });
                return;
            }
            if (fnData?.username) {
                setBotInfo({ username: fnData.username, link: `https://t.me/${fnData.username}` });
            }
            setStatusFeedback({
                type: 'ok',
                text: fnData?.message || 'Bot interactif activé ! Envoyez /menu ou n’importe quel message sur Telegram.',
            });
        } catch (err) {
            setStatusFeedback({
                type: 'error',
                text: err?.message || 'Erreur inattendue lors de l’activation du bot interactif.',
            });
        } finally {
            setSettingUpWebhook(false);
        }
    };

    const handleSaveOnly = async () => {
        if (cfg.enabled && !isValidTelegramChatId(chatIdClean)) {
            setStatusFeedback({
                type: 'error',
                text: 'Renseignez un Chat ID numérique valide (via @userinfobot) avant d’activer les alertes.',
            });
            return;
        }
        setSaving(true);
        setStatusFeedback(null);
        try {
            const cleanCfg = normalizeTelegramSettings({ telegram: { ...cfg, chatId: chatIdClean } });
            await onSaveTelegram(cleanCfg);
            setSavedFeedback(true);
            setStatusFeedback({
                type: 'ok',
                text: 'Réglages Telegram enregistrés dans votre profil.',
            });
            setTimeout(() => setSavedFeedback(false), 2500);
        } catch (err) {
            setStatusFeedback({
                type: 'error',
                text: err?.message || 'Impossible d’enregistrer les réglages Telegram.',
            });
        } finally {
            setSaving(false);
        }
    };

    const handleSendTest = async () => {
        if (!isValidTelegramChatId(chatIdClean)) {
            setStatusFeedback({
                type: 'error',
                text: 'Saisissez un Chat ID valide (un nombre, obtenu via @userinfobot) avant de tester.',
            });
            return;
        }

        setTesting(true);
        setStatusFeedback(null);
        try {
            const cleanCfg = normalizeTelegramSettings({ telegram: { ...cfg, chatId: chatIdClean } });
            await onSaveTelegram(cleanCfg);

            const { data: fnData, error: fnError } = await supabase.functions.invoke('telegram-dispatcher', {
                body: {
                    mode: 'test',
                    chatId: chatIdClean,
                    timezone: cleanCfg.timezone,
                },
            });

            if (fnError) {
                const rawMsg = String(fnError.message || fnError);
                const friendly = /failed to send a request|non-2xx|404|not found/i.test(rawMsg)
                    ? 'Fonction Edge `telegram-dispatcher` non joignable ou secret manquant sur Supabase (vérifiez son déploiement et TELEGRAM_BOT_TOKEN).'
                    : rawMsg;
                setStatusFeedback({ type: 'error', text: friendly });
                return;
            }

            if (!fnData?.ok) {
                setStatusFeedback({
                    type: 'error',
                    text: fnData?.error || 'Échec de l’envoi Telegram.',
                });
                return;
            }

            setStatusFeedback({
                type: 'ok',
                text: 'Message test envoyé ! Vérifiez Telegram sur votre téléphone.',
            });
        } catch (err) {
            setStatusFeedback({
                type: 'error',
                text: err?.message || 'Erreur inattendue lors du test Telegram.',
            });
        } finally {
            setTesting(false);
        }
    };

    const alertTypes = [
        {
            key: 'notifyEvents',
            label: 'Événements d’agenda',
            desc: 'Selon vos délais (+ à l’heure exacte) et rappels journées entières',
            icon: Calendar,
        },
        {
            key: 'notifyTodos',
            label: 'Tâches To-Do & Échéances',
            desc: 'Créneaux planifiés avec heure + rappels d’échéances (J-1 / jour J)',
            icon: CheckSquare,
        },
        {
            key: 'notifyInvites',
            label: 'Invitations & Alertes',
            desc: 'Nouvelles invitations calendrier, groupes, partages et contacts',
            icon: Mail,
        },
        {
            key: 'notifyMessages',
            label: 'Nouveaux messages',
            desc: 'Messages directs, groupes de discussion et chats Workspace',
            icon: MessageSquare,
        },
        {
            key: 'notifyBudget',
            label: 'Alertes Budget & Finance',
            desc: 'Passages sous seuil de sécurité et échéances planifiées / récurrentes',
            icon: Wallet,
        },
        {
            key: 'notifyProjects',
            label: 'Échéances Projets & Étapes',
            desc: 'Projets et sous-étapes arrivant à échéance (J-1 / jour J)',
            icon: FolderKanban,
        },
    ];

    const hasSameMorningDeadline = cfg.deadlineReminders.includes('same_morning');

    return (
        <div className="bg-white dark:bg-[#111113] rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden mt-8">
            <div className="p-5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                    <Bell size={18} className="text-zinc-900 dark:text-white" />
                    <div>
                        <h3 className="font-bold text-base text-zinc-900 dark:text-white">
                            Notifications Mobile Telegram
                        </h3>
                        <p className="text-[11px] font-mono text-zinc-500">
                            Alertes push sur téléphone même lorsque l’application est fermée
                        </p>
                    </div>
                </div>

                <label className="flex items-center gap-3 cursor-pointer select-none">
                    <span className="text-xs font-mono font-bold uppercase text-zinc-600 dark:text-zinc-300">
                        {cfg.enabled ? 'Activé' : 'Désactivé'}
                    </span>
                    <div className="relative inline-flex items-center">
                        <input
                            type="checkbox"
                            checked={cfg.enabled}
                            onChange={(e) => patchField({ enabled: e.target.checked })}
                            className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-slate-300 dark:bg-zinc-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
                    </div>
                </label>
            </div>

            <div className="p-6 md:p-8 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div>
                        <label className="block text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-1.5">
                            Telegram Chat ID
                        </label>
                        <input
                            type="text"
                            inputMode="numeric"
                            value={cfg.chatId}
                            onChange={(e) => patchField({ chatId: e.target.value })}
                            placeholder="Ex : 812345678"
                            className={`w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#09090b] border text-sm font-mono dark:text-white outline-none transition-colors ${
                                chatIdInvalid
                                    ? 'border-rose-500 focus:border-rose-500'
                                    : 'border-slate-200 dark:border-zinc-800 focus:border-zinc-500'
                            }`}
                        />
                        <p className="text-[11px] text-zinc-500 mt-1.5">
                            Obtenu via <code>@userinfobot</code> (pensez à cliquer sur <b>Démarrer</b> sur le bot du site).
                        </p>
                    </div>

                    <div>
                        <label className="flex items-center gap-1.5 text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-1.5">
                            <Globe size={13} /> Fuseau horaire
                        </label>
                        <select
                            value={cfg.timezone}
                            onChange={(e) => patchField({ timezone: e.target.value })}
                            className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#09090b] border border-slate-200 dark:border-zinc-800 text-sm font-mono dark:text-white outline-none focus:border-zinc-500"
                        >
                            {timezoneOptions.map((tz) => (
                                <option key={tz} value={tz}>
                                    {tz}
                                </option>
                            ))}
                        </select>
                        <p className="text-[11px] text-zinc-500 mt-1.5">
                            Utilisé pour les heures exactes et rappels d’échéances.
                        </p>
                    </div>
                </div>

                {/* Multi-délais avec heure + Échéances sans heure */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#09090b] border border-slate-200 dark:border-zinc-800 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 text-xs font-bold text-zinc-800 dark:text-zinc-100">
                                <Clock size={14} /> Rappels Événements & Tâches planifiées
                            </span>
                            <span className="text-[10px] font-mono uppercase text-zinc-500">
                                Multi-choix
                            </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {TELEGRAM_LEAD_OPTIONS.map((opt) => {
                                const active = cfg.leadOffsets.includes(opt.value);
                                return (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() => toggleLeadOffset(opt.value)}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition-colors ${
                                            active
                                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                                : 'bg-white dark:bg-[#111113] text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                                        }`}
                                    >
                                        {opt.shortLabel}
                                    </button>
                                );
                            })}
                        </div>
                        <p className={`text-[11px] font-mono ${cfg.leadOffsets.length === 0 ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-500'}`}>
                            {cfg.leadOffsets.length === 0
                                ? 'Aucun créneau actif : sélectionnez au moins un rappel (ex : À l’heure + 15 min).'
                                : `Actifs (${cfg.leadOffsets.length}) : ${cfg.leadOffsets.map(formatLeadOffsetLabel).join(' • ')}`}
                        </p>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#09090b] border border-slate-200 dark:border-zinc-800 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 text-xs font-bold text-zinc-800 dark:text-zinc-100">
                                <Calendar size={14} /> Échéances (To-Do, Budget, Projets & Journées)
                            </span>
                            <span className="text-[10px] font-mono uppercase text-zinc-500">
                                Multi-choix
                            </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {TELEGRAM_DEADLINE_OPTIONS.map((opt) => {
                                const active = cfg.deadlineReminders.includes(opt.id);
                                return (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => toggleDeadlineReminder(opt.id)}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition-colors ${
                                            active
                                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                                : 'bg-white dark:bg-[#111113] text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                );
                            })}
                            {hasSameMorningDeadline && (
                                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-600 dark:text-zinc-300">
                                    <span>Heure jour J :</span>
                                    <input
                                        type="time"
                                        value={cfg.deadlineMorningTime}
                                        onChange={(e) => patchField({ deadlineMorningTime: e.target.value })}
                                        className="bg-transparent font-mono font-bold text-zinc-900 dark:text-white outline-none"
                                    />
                                </label>
                            )}
                        </div>
                        <p className="text-[11px] text-zinc-500">
                            Les échéances n’ayant pas d’heure fixe peuvent alerter la veille (18:00) et/ou le jour J à l’heure choisie.
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {alertTypes.map(({ key, label, desc, icon: Icon }) => (
                        <label
                            key={key}
                            className="flex items-center justify-between p-3.5 bg-slate-50 dark:bg-[#09090b] border border-slate-200 dark:border-zinc-800 rounded-xl cursor-pointer hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors"
                        >
                            <div className="flex items-start gap-3 pr-3">
                                <Icon size={16} className="text-zinc-700 dark:text-zinc-300 mt-0.5 shrink-0" />
                                <div>
                                    <p className="text-sm font-bold text-zinc-800 dark:text-zinc-100">{label}</p>
                                    <p className="text-xs text-zinc-500">{desc}</p>
                                </div>
                            </div>
                            <div className="relative inline-flex items-center shrink-0">
                                <input
                                    type="checkbox"
                                    checked={Boolean(cfg[key])}
                                    onChange={(e) => patchField({ [key]: e.target.checked })}
                                    className="sr-only peer"
                                />
                                <div className="w-10 h-5 bg-slate-300 dark:bg-zinc-800 rounded-full peer peer-checked:after:translate-x-5 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
                            </div>
                        </label>
                    ))}
                </div>

                {/* Briefing Matinal Automatique */}
                <div className="p-4 md:p-5 rounded-xl bg-slate-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <Sun size={16} className="text-amber-500 shrink-0" />
                            <div>
                                <p className="text-sm font-bold text-zinc-900 dark:text-white">
                                    Briefing matinal automatique
                                </p>
                                <p className="text-xs text-zinc-500">
                                    Un seul message complet chaque matin : agenda, soldes comptes, tâches, projets et bilan de la veille.
                                </p>
                            </div>
                        </div>

                        <label className="flex items-center gap-2.5 cursor-pointer select-none">
                            <span className="text-[11px] font-mono font-bold uppercase text-zinc-600 dark:text-zinc-300">
                                {cfg.morningBriefing.enabled ? 'Activé' : 'Désactivé'}
                            </span>
                            <div className="relative inline-flex items-center">
                                <input
                                    type="checkbox"
                                    checked={cfg.morningBriefing.enabled}
                                    onChange={(e) => patchBriefing({ enabled: e.target.checked })}
                                    className="sr-only peer"
                                />
                                <div className="w-10 h-5 bg-slate-300 dark:bg-zinc-800 rounded-full peer peer-checked:after:translate-x-5 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
                            </div>
                        </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                        <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-700 dark:text-zinc-200">
                            <Clock size={13} />
                            <span>Heure d’envoi :</span>
                            <input
                                type="time"
                                value={cfg.morningBriefing.time}
                                onChange={(e) => patchBriefing({ time: e.target.value })}
                                className="bg-transparent font-mono font-bold text-zinc-900 dark:text-white outline-none"
                            />
                        </label>

                        <div className="flex items-center gap-1.5">
                            {TELEGRAM_BRIEFING_DAYS_OPTIONS.map((opt) => {
                                const active = cfg.morningBriefing.days === opt.id;
                                return (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => patchBriefing({ days: opt.id })}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition-colors ${
                                            active
                                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                                : 'bg-white dark:bg-[#111113] text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                );
                            })}
                        </div>

                        <button
                            type="button"
                            onClick={handleTestBriefing}
                            disabled={testingBriefing || !chatIdClean || chatIdInvalid}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] text-zinc-900 dark:text-white text-xs font-mono font-bold hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40 ml-auto"
                        >
                            {testingBriefing ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                            Tester le Briefing
                        </button>
                    </div>

                    <div className="space-y-1.5">
                        <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                            Blocs inclus dans votre Briefing :
                        </p>
                        <div className="flex flex-wrap gap-2">
                            {TELEGRAM_BRIEFING_SECTIONS.map((sec) => {
                                const active = Boolean(cfg.morningBriefing.sections[sec.id]);
                                return (
                                    <button
                                        key={sec.id}
                                        type="button"
                                        onClick={() => toggleBriefingSection(sec.id)}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition-colors ${
                                            active
                                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                                : 'bg-white dark:bg-[#111113] text-zinc-500 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                                        }`}
                                    >
                                        {sec.label}
                                    </button>
                                );
                            })}
                        </div>
                        {Object.values(cfg.morningBriefing.sections).every((v) => !v) && (
                            <p className="text-[11px] font-mono text-amber-600 dark:text-amber-400">
                                Activez au moins un bloc pour personnaliser le contenu du briefing.
                            </p>
                        )}
                    </div>
                </div>

                {/* Rappel Habitudes Fin de Journée */}
                <div className="p-4 md:p-5 rounded-xl bg-slate-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <Flame size={16} className="text-orange-500 shrink-0" />
                            <div>
                                <p className="text-sm font-bold text-zinc-900 dark:text-white">
                                    Rappel Habitudes en fin de journée
                                </p>
                                <p className="text-xs text-zinc-500">
                                    Alerte avant minuit s’il reste des habitudes non cochées ou un rattrapage qui protège votre série.
                                </p>
                            </div>
                        </div>

                        <label className="flex items-center gap-2.5 cursor-pointer select-none">
                            <span className="text-[11px] font-mono font-bold uppercase text-zinc-600 dark:text-zinc-300">
                                {cfg.habitEveningReminder.enabled ? 'Activé' : 'Désactivé'}
                            </span>
                            <div className="relative inline-flex items-center">
                                <input
                                    type="checkbox"
                                    checked={cfg.habitEveningReminder.enabled}
                                    onChange={(e) => patchHabitEvening({ enabled: e.target.checked })}
                                    className="sr-only peer"
                                />
                                <div className="w-10 h-5 bg-slate-300 dark:bg-zinc-800 rounded-full peer peer-checked:after:translate-x-5 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
                            </div>
                        </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                        <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-700 dark:text-zinc-200">
                            <Clock size={13} />
                            <span>Heure du rappel :</span>
                            <input
                                type="time"
                                value={cfg.habitEveningReminder.time}
                                onChange={(e) => patchHabitEvening({ time: e.target.value })}
                                className="bg-transparent font-mono font-bold text-zinc-900 dark:text-white outline-none"
                            />
                        </label>

                        <div className="flex flex-wrap gap-2">
                            {[
                                { key: 'onlyIfPending', label: 'Uniquement s’il en reste' },
                                { key: 'includeCatchup', label: 'Inclure rattrapages' },
                                { key: 'includeStreakRisk', label: 'Afficher séries en danger' },
                            ].map((opt) => {
                                const active = Boolean(cfg.habitEveningReminder[opt.key]);
                                return (
                                    <button
                                        key={opt.key}
                                        type="button"
                                        onClick={() => patchHabitEvening({ [opt.key]: !active })}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition-colors ${
                                            active
                                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                                : 'bg-white dark:bg-[#111113] text-zinc-500 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                );
                            })}
                        </div>

                        <button
                            type="button"
                            onClick={handleTestHabitEvening}
                            disabled={testingHabitEvening || !chatIdClean || chatIdInvalid}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] text-zinc-900 dark:text-white text-xs font-mono font-bold hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40 ml-auto"
                        >
                            {testingHabitEvening ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                            Tester le Rappel Habitudes
                        </button>
                    </div>
                </div>

                {/* Bilan Hebdomadaire (Dimanche soir / Weekly Review) */}
                <div className="p-4 md:p-5 rounded-xl bg-slate-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <CalendarRange size={16} className="text-violet-500 shrink-0" />
                            <div>
                                <p className="text-sm font-bold text-zinc-900 dark:text-white">
                                    Bilan Hebdomadaire Automatique
                                </p>
                                <p className="text-xs text-zinc-500">
                                    Synthèse hebdo envoyée sur Telegram : budget 7 jours, plafonds, taux d’habitudes, projets et agenda à venir.
                                </p>
                            </div>
                        </div>

                        <label className="flex items-center gap-2.5 cursor-pointer select-none">
                            <span className="text-[11px] font-mono font-bold uppercase text-zinc-600 dark:text-zinc-300">
                                {cfg.weeklyReview.enabled ? 'Activé' : 'Désactivé'}
                            </span>
                            <div className="relative inline-flex items-center">
                                <input
                                    type="checkbox"
                                    checked={cfg.weeklyReview.enabled}
                                    onChange={(e) => patchWeeklyReview({ enabled: e.target.checked })}
                                    className="sr-only peer"
                                />
                                <div className="w-10 h-5 bg-slate-300 dark:bg-zinc-800 rounded-full peer peer-checked:after:translate-x-5 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
                            </div>
                        </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                        <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden bg-white dark:bg-[#111113]">
                            {TELEGRAM_WEEKLY_DAY_OPTIONS.map((opt) => {
                                const active = cfg.weeklyReview.dayOfWeek === opt.value;
                                return (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() => patchWeeklyReview({ dayOfWeek: opt.value })}
                                        className={`px-2.5 py-1.5 text-xs font-mono font-bold transition-colors ${
                                            active
                                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]'
                                                : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                );
                            })}
                        </div>

                        <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-700 dark:text-zinc-200">
                            <Clock size={13} />
                            <span>Heure :</span>
                            <input
                                type="time"
                                value={cfg.weeklyReview.time}
                                onChange={(e) => patchWeeklyReview({ time: e.target.value })}
                                className="bg-transparent font-mono font-bold text-zinc-900 dark:text-white outline-none"
                            />
                        </label>

                        <button
                            type="button"
                            onClick={handleTestWeeklyReview}
                            disabled={testingWeeklyReview || !chatIdClean || chatIdInvalid}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] text-zinc-900 dark:text-white text-xs font-mono font-bold hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40 ml-auto"
                        >
                            {testingWeeklyReview ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                            Tester le Bilan Hebdo
                        </button>
                    </div>

                    <div className="flex flex-wrap gap-2">
                        {TELEGRAM_WEEKLY_SECTIONS.map((sec) => {
                            const active = Boolean(cfg.weeklyReview.sections?.[sec.id]);
                            return (
                                <button
                                    key={sec.id}
                                    type="button"
                                    onClick={() => toggleWeeklySection(sec.id)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition-colors ${
                                        active
                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                            : 'bg-white dark:bg-[#111113] text-zinc-500 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                                    }`}
                                >
                                    {sec.label}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Alertes Budget & Projets */}
                <div className="p-4 md:p-5 rounded-xl bg-slate-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <Wallet size={16} className="text-emerald-500 shrink-0" />
                            <div>
                                <p className="text-sm font-bold text-zinc-900 dark:text-white">
                                    Alertes Budget & Échéances Projets
                                </p>
                                <p className="text-xs text-zinc-500">
                                    Détection automatique des comptes sous seuil de sécurité, plafonds catégories, opérations dues et projets.
                                </p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={handleTestBudgetProjects}
                            disabled={testingBudgetProjects || !chatIdClean || chatIdInvalid}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] text-zinc-900 dark:text-white text-xs font-mono font-bold hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40"
                        >
                            {testingBudgetProjects ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                            Vérifier Budget & Projets
                        </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {[
                            { key: 'safetyThreshold', label: 'Alerte passage sous seuil de sécurité' },
                            { key: 'categoryCeilings', label: 'Plafonds catégories (80% & dépassement)' },
                            { key: 'dueOperations', label: 'Opérations planifiées & récurrentes dues' },
                        ].map((opt) => {
                            const active = Boolean(cfg.budgetAlertOptions[opt.key]);
                            return (
                                <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() => toggleBudgetAlertOption(opt.key)}
                                    disabled={!cfg.notifyBudget}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition-colors disabled:opacity-40 ${
                                        active
                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white'
                                            : 'bg-white dark:bg-[#111113] text-zinc-500 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            );
                        })}
                        <span className="text-[11px] font-mono text-zinc-500">
                            Les échéances utilisent vos créneaux J-1 / jour J ci-dessus.
                        </span>
                    </div>
                </div>

                {/* Assistant Interactif Bidirectionnel (/depense, /todo, /note, /rdv) */}
                <div className="p-4 md:p-5 rounded-xl bg-slate-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <Terminal size={16} className="text-sky-500 shrink-0" />
                            <div>
                                <p className="text-sm font-bold text-zinc-900 dark:text-white">
                                    Assistant Interactif Telegram (Langage naturel & Actions)
                                </p>
                                <p className="text-xs text-zinc-500">
                                    Parlez-lui naturellement pour ajouter dépenses, tâches, notes ou RDV, consulter vos comptes/planning ou valider vos habitudes en 1 clic.
                                </p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={handleSetupInteractiveBot}
                            disabled={settingUpWebhook}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold hover:opacity-90 disabled:opacity-40"
                        >
                            {settingUpWebhook ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                            Activer / Synchroniser le Bot
                        </button>
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <button
                            type="button"
                            onClick={handleSaveOnly}
                            disabled={saving || chatIdInvalid}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold hover:opacity-90 disabled:opacity-40"
                        >
                            {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                            {savedFeedback ? 'Enregistré' : 'Enregistrer Telegram'}
                        </button>
                        <button
                            type="button"
                            onClick={handleSendTest}
                            disabled={testing || !chatIdClean || chatIdInvalid}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#09090b] text-zinc-900 dark:text-white text-xs font-mono font-bold hover:bg-zinc-50 dark:hover:bg-zinc-900 disabled:opacity-40"
                        >
                            {testing ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                            Tester sur Telegram
                        </button>
                        <button
                            type="button"
                            onClick={async () => {
                                const next = !showTutorial;
                                setShowTutorial(next);
                                if (next && !botInfo) {
                                    try {
                                        const { data: infoData } = await supabase.functions.invoke('telegram-dispatcher', {
                                            body: { mode: 'bot_info' },
                                        });
                                        if (infoData?.ok && infoData?.username) {
                                            setBotInfo({ username: infoData.username, link: infoData.link });
                                        }
                                    } catch {
                                        // Repli silencieux si bot_info n'est pas encore déployé sur Supabase
                                    }
                                }
                            }}
                            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090b] text-zinc-700 dark:text-zinc-200 text-xs font-mono font-bold hover:bg-zinc-100 dark:hover:bg-zinc-900"
                        >
                            <HelpCircle size={14} />
                            Tutoriel
                            {showTutorial ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                        </button>
                    </div>

                    <p className="text-[11px] font-mono text-zinc-500">
                        Le Token du bot reste stocké uniquement dans Supabase Secrets.
                    </p>
                </div>

                {showTutorial && (
                    <div className="p-5 rounded-xl bg-slate-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-zinc-200 dark:border-zinc-800">
                            <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white flex items-center gap-2">
                                <HelpCircle size={14} /> Procédure pour connecter votre téléphone
                            </h4>
                            <span className="text-[10px] font-mono uppercase text-zinc-500">
                                Gratuit • Sans code • Fonctionne site fermé
                            </span>
                        </div>

                        <ol className="space-y-3.5 text-xs text-zinc-700 dark:text-zinc-300">
                            <li className="flex gap-3">
                                <span className="w-5 h-5 rounded-md bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-mono font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                                    1
                                </span>
                                <div className="space-y-1.5 flex-1">
                                    <p className="font-bold text-zinc-900 dark:text-white">
                                        Ouvrir le bot de l’espace sur Telegram et appuyer sur Démarrer
                                    </p>
                                    <p className="text-zinc-600 dark:text-zinc-400">
                                        Installez l’application <b>Telegram</b> sur votre téléphone (iPhone ou Android), ouvrez la discussion avec le bot du site puis appuyez obligatoirement sur <b>Démarrer</b> (<code>/start</code>) — sinon Telegram bloque l’envoi des alertes.
                                    </p>
                                    {botInfo?.username ? (
                                        <div className="flex flex-wrap items-center gap-2 pt-1">
                                            <a
                                                href={botInfo.link}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-mono font-bold text-[11px] hover:opacity-90"
                                            >
                                                Ouvrir @{botInfo.username} <ExternalLink size={12} />
                                            </a>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    navigator.clipboard?.writeText(`@${botInfo.username}`);
                                                    setCopiedBotHandle(true);
                                                    setTimeout(() => setCopiedBotHandle(false), 1800);
                                                }}
                                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-[11px] font-mono text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                                            >
                                                <Copy size={12} />
                                                {copiedBotHandle ? 'Copié' : `@${botInfo.username}`}
                                            </button>
                                        </div>
                                    ) : (
                                        <p className="text-[11px] font-mono text-zinc-500">
                                            Cherchez le nom du bot communiqué par l’administrateur (ou via son lien <code>t.me/...</code>) dans la barre de recherche Telegram.
                                        </p>
                                    )}
                                </div>
                            </li>

                            <li className="flex gap-3">
                                <span className="w-5 h-5 rounded-md bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-mono font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                                    2
                                </span>
                                <div className="space-y-1">
                                    <p className="font-bold text-zinc-900 dark:text-white">
                                        Récupérer votre identifiant personnel (Chat ID)
                                    </p>
                                    <p className="text-zinc-600 dark:text-zinc-400">
                                        Dans la barre de recherche tout en haut de Telegram, tapez <code>@userinfobot</code>, ouvrez la discussion et appuyez sur <b>Démarrer</b>. Copiez uniquement le nombre affiché à côté de <b>Id:</b> (ex : <code>812345678</code>).
                                    </p>
                                </div>
                            </li>

                            <li className="flex gap-3">
                                <span className="w-5 h-5 rounded-md bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-mono font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                                    3
                                </span>
                                <div className="space-y-1">
                                    <p className="font-bold text-zinc-900 dark:text-white">
                                        Renseigner votre Chat ID et vos préférences ci-dessus
                                    </p>
                                    <p className="text-zinc-600 dark:text-zinc-400">
                                        Activez l’interrupteur en haut à droite de cette carte, collez votre nombre dans <b>Telegram Chat ID</b> (sans espace), sélectionnez un ou plusieurs délais (y compris <b>À l’heure</b>), réglez vos rappels d’échéances et votre fuseau horaire.
                                    </p>
                                </div>
                            </li>

                            <li className="flex gap-3">
                                <span className="w-5 h-5 rounded-md bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-mono font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                                    4
                                </span>
                                <div className="space-y-1">
                                    <p className="font-bold text-zinc-900 dark:text-white">
                                        Enregistrer et tester la connexion
                                    </p>
                                    <p className="text-zinc-600 dark:text-zinc-400">
                                        Cliquez sur <b>Enregistrer Telegram</b>, puis sur <b>Tester sur Telegram</b>. Un message de confirmation doit arriver immédiatement sur votre téléphone.
                                    </p>
                                </div>
                            </li>
                        </ol>

                        <div className="pt-2.5 border-t border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500 space-y-1">
                            <p>
                                <b>Si le test échoue (« chat not found » ou « bot was blocked ») :</b> vérifiez que vous avez bien appuyé sur <b>Démarrer</b> dans la conversation avec le bot du site (étape 1) et que votre Chat ID ne contient que des chiffres.
                            </p>
                            <p>
                                <b>Confidentialité :</b> chaque utilisateur renseigne son propre Chat ID et ne reçoit que ses propres événements, tâches, partages et messages.
                            </p>
                        </div>
                    </div>
                )}

                {statusFeedback && (
                    <div
                        className={`flex items-start gap-2.5 p-3 rounded-xl border text-xs ${
                            statusFeedback.type === 'ok'
                                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                                : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                        }`}
                    >
                        {statusFeedback.type === 'ok' ? (
                            <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
                        ) : (
                            <AlertCircle size={15} className="shrink-0 mt-0.5" />
                        )}
                        <span>{statusFeedback.text}</span>
                    </div>
                )}
            </div>
        </div>
    );
}
