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
} from 'lucide-react';
import { supabase } from '../../supabaseClient';
import {
    TELEGRAM_LEAD_OPTIONS,
    TELEGRAM_COMMON_TIMEZONES,
    isValidTelegramChatId,
    sanitizeTelegramChatId,
    normalizeTelegramSettings,
} from '../../utils/telegramConfig';

export default function TelegramSettingsSection({ value, onChange, onSaveTelegram }) {
    const cfg = normalizeTelegramSettings({ telegram: value });
    const [saving, setSaving] = useState(false);
    const [savedFeedback, setSavedFeedback] = useState(false);
    const [testing, setTesting] = useState(false);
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
            desc: 'Rappel avant l’heure (+ récap 08:30 pour les journées entières)',
            icon: Calendar,
        },
        {
            key: 'notifyTodos',
            label: 'Tâches To-Do',
            desc: 'Créneaux horaires planifiés et échéances du jour à 08:30',
            icon: CheckSquare,
        },
        {
            key: 'notifyInvites',
            label: 'Invitations & Alertes',
            desc: 'Nouvelles invitations calendrier, partages et mentions',
            icon: Mail,
        },
        {
            key: 'notifyMessages',
            label: 'Nouveaux messages',
            desc: 'Messages directs, groupes de discussion et chats Workspace',
            icon: MessageSquare,
        },
    ];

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
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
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
                            Obtenu via <code>@userinfobot</code> (pensez à cliquer sur <b>Démarrer</b> sur votre bot).
                        </p>
                    </div>

                    <div>
                        <label className="flex items-center gap-1.5 text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-1.5">
                            <Clock size={13} /> Délai avant l’heure
                        </label>
                        <select
                            value={cfg.leadMinutes}
                            onChange={(e) => patchField({ leadMinutes: Number(e.target.value) })}
                            className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#09090b] border border-slate-200 dark:border-zinc-800 text-sm dark:text-white outline-none focus:border-zinc-500"
                        >
                            {TELEGRAM_LEAD_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>
                        <p className="text-[11px] text-zinc-500 mt-1.5">
                            Déclenché par le cron serveur toutes les minutes.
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
                            Utilisé pour l’heure affichée dans vos messages.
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
                                        Activez l’interrupteur en haut à droite de cette carte, collez votre nombre dans <b>Telegram Chat ID</b> (sans espace), sélectionnez le délai avant vos événements (ex : <i>15 minutes avant</i>), vérifiez votre fuseau horaire et cochez les types d’alertes souhaités.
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
