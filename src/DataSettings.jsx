import { useState, useEffect } from 'react';
import { 
  Settings, Moon, Sun, Upload, 
  RefreshCw, CheckCircle2, Building2, Image as ImageIcon, Trash2,
  Palette, LayoutDashboard, ShieldCheck, Clock
} from 'lucide-react';
import BudgetSettingsSection from './components/budget/BudgetSettingsSection';
import DashboardGridCustomizer from './components/dashboard/DashboardGridCustomizer';
import TelegramSettingsSection from './components/settings/TelegramSettingsSection';
import {
  normalizeDashboardLayout,
  applyDashboardLayoutToSettings,
} from './utils/dashboardLayout';
import {
  normalizeTelegramSettings,
  mergeTelegramIntoSettings,
} from './utils/telegramConfig';
import {
  LAST_ACTIVITY_STORAGE_KEY,
  SESSION_IDLE_OPTIONS,
  normalizeSessionSecuritySettings,
  syncSessionStoragePreference,
} from './utils/sessionSecurity';
import { SIDEBAR_MODES, normalizeSidebarMode } from './utils/sidebarConfig';
import {
  normalizeAvailabilitySettings,
  resolveDayAvailabilityBounds,
} from './utils/availabilityEngine';

export default function DataSettings({ data, loadExternalData, toggleTheme, darkMode }) {
    // --- ETATS LOCAUX ---
    // MODIFICATION 1 : 'Mon Espace' par défaut ici
    const [appName, setAppName] = useState(data.customLabels?.appName || 'Mon Espace');
    
    // Sécurisation : on s'assure qu'une couleur est toujours définie (défaut 'blue')
    const [grayShade, setGrayShade] = useState(data.settings?.grayShade || 'slate');
    const [startupView, setStartupView] = useState(data.settings?.startup_view === 'dashboard' ? 'dashboard' : 'home');
    const [homeSecretaryEnabled, setHomeSecretaryEnabled] = useState(data.settings?.home_secretary_enabled ?? true);
    const [homeAutoSummaryEnabled, setHomeAutoSummaryEnabled] = useState(data.settings?.home_auto_summary_enabled ?? true);
    const [homeQuestionsEnabled, setHomeQuestionsEnabled] = useState(data.settings?.home_questions_enabled ?? true);
    const [availability, setAvailability] = useState(() => normalizeAvailabilitySettings(data.settings));
    const [sessionExpireOnClose, setSessionExpireOnClose] = useState(() => normalizeSessionSecuritySettings(data.settings).expireOnClose);
    const [sessionIdleMinutes, setSessionIdleMinutes] = useState(() => normalizeSessionSecuritySettings(data.settings).idleMinutes);

    // VISIBILITÉ SIDEBAR
    const [showClients, setShowClients] = useState(data.settings?.showClients ?? false);
    const [showGoals, setShowGoals] = useState(data.settings?.showGoals ?? false);
    const [showProjects, setShowProjects] = useState(data.settings?.showProjects ?? false);
    const [showHabits, setShowHabits] = useState(data.settings?.showHabits ?? false);
    
    const [showDashboard, setShowDashboard] = useState(data.settings?.showDashboard ?? true);
    const [showHome, setShowHome] = useState(data.settings?.showHome ?? true);
    const [sidebarMode, setSidebarMode] = useState(() => normalizeSidebarMode(data.settings));
    const [showWorkspace, setShowWorkspace] = useState(data.settings?.showWorkspace ?? true);
    const [showWhiteboard, setShowWhiteboard] = useState(data.settings?.showWhiteboard ?? true);
    const [showChat, setShowChat] = useState(data.settings?.showChat ?? true);
    const [notificationsEnabled, setNotificationsEnabled] = useState(data.settings?.notifications_enabled ?? true);
    const [showPlanning, setShowPlanning] = useState(data.settings?.showPlanning ?? true);

    const [showBudget, setShowBudget] = useState(data.settings?.showBudget ?? true);
    const [showProspection, setShowProspection] = useState(data.settings?.showProspection ?? true);
    const [showNotesSide, setShowNotesSide] = useState(data.settings?.showNotesSide ?? true);
    const [showJournal, setShowJournal] = useState(data.settings?.showJournal ?? true);
    const [showTodo, setShowTodo] = useState(data.settings?.showTodo ?? true);
    const [showGlobalSearch, setShowGlobalSearch] = useState(data.settings?.showGlobalSearch ?? true);

    // CONFIGURATION GRILLE DASHBOARD (ordre, largeur, densité, visibilité)
    const [dashboardLayout, setDashboardLayout] = useState(() =>
        normalizeDashboardLayout({ ...(data?.profile?.settings || {}), ...(data?.settings || {}) })
    );
    const [telegramSettings, setTelegramSettings] = useState(() =>
        normalizeTelegramSettings({ ...(data?.profile?.settings || {}), ...(data?.settings || {}) })
    );

    // On utilise des noms de variables génériques pour le formulaire
    const [companyData, setCompanyData] = useState({
        user_name: '', 
        company_name: '', 
        siret: '', 
        tva_number: '',
        address: '', 
        email: '', // On utilise 'email' ici pour l'affichage
        phone: '', // On utilise 'phone' ici pour l'affichage
        iban: '', 
        bic: '', 
        logo: ''
    });

    const [isSaved, setIsSaved] = useState(false);

    // --- SYNCHRONISATION INITIALE (Lecture Polyglotte) ---
    useEffect(() => {
        // MODIFICATION 2 : 'Mon Espace' par défaut ici aussi pour la synchro
        if (data.customLabels) setAppName(data.customLabels.appName || 'Mon Espace');
        if (data.settings) {
            setGrayShade(data.settings.grayShade || 'slate');
            setStartupView(data.settings.startup_view === 'dashboard' ? 'dashboard' : 'home');
            setHomeSecretaryEnabled(data.settings.home_secretary_enabled ?? true);
            setHomeAutoSummaryEnabled(data.settings.home_auto_summary_enabled ?? true);
            setHomeQuestionsEnabled(data.settings.home_questions_enabled ?? true);
            setAvailability(normalizeAvailabilitySettings(data.settings));
            const sec = normalizeSessionSecuritySettings(data.settings);
            setSessionExpireOnClose(sec.expireOnClose);
            setSessionIdleMinutes(sec.idleMinutes);
            setShowClients(data.settings.showClients ?? false);
            setShowGoals(data.settings.showGoals ?? false);
            setShowProjects(data.settings.showProjects ?? false);
            setShowHabits(data.settings.showHabits ?? false);
            
            setShowDashboard(data.settings.showDashboard ?? true);
            setShowHome(data.settings.showHome ?? true);
            setSidebarMode(normalizeSidebarMode(data.settings));
            setShowWorkspace(data.settings.showWorkspace ?? true);
            setShowWhiteboard(data.settings.showWhiteboard ?? true);
            setShowChat(data.settings.showChat ?? true);
            setNotificationsEnabled(data.settings.notifications_enabled ?? true);
            setShowPlanning(data.settings.showPlanning ?? true);

            setShowBudget(data.settings.showBudget ?? true);
            setShowProspection(data.settings.showProspection ?? true);
            setShowNotesSide(data.settings.showNotesSide ?? true);
            setShowJournal(data.settings.showJournal ?? true);
            setShowTodo(data.settings.showTodo ?? true);
            setShowGlobalSearch(data.settings.showGlobalSearch ?? true);
        }
        setDashboardLayout(
            normalizeDashboardLayout({ ...(data?.profile?.settings || {}), ...(data?.settings || {}) })
        );
        
        if (data.profile) {
            // Ici, on est "intelligent" : on cherche la donnée peu importe comment elle est nommée
            // MODIFICATION 3 : Utilisation de ?? au lieu de || pour éviter le bug du "Zombie" (champ vide qui revient)
            setCompanyData({
                user_name: data.customLabels?.userName || '', 
                company_name: data.profile.company_name ?? data.profile.companyName ?? '',
                siret: data.profile.siret || '',
                tva_number: data.profile.tva_number || '',
                address: data.profile.address || '',
                // On utilise ?? pour que si email_contact est "" (vide), il le garde vide au lieu de chercher le suivant
                email: data.profile.email_contact ?? data.profile.email ?? '',
                // Idem pour le téléphone
                phone: data.profile.phone_contact ?? data.profile.phone ?? '',
                iban: data.profile.iban || '',
                bic: data.profile.bic || '',
                logo: data.profile.logo || ''
            });
        }
    }, [data]);

    const savedTelegramKey = JSON.stringify(data?.settings?.telegram ?? data?.profile?.settings?.telegram ?? null);
    useEffect(() => {
        setTelegramSettings(
            normalizeTelegramSettings({ ...(data?.profile?.settings || {}), ...(data?.settings || {}) })
        );
    }, [savedTelegramKey]);

    const handleSaveTelegramImmediate = async (cleanCfg) => {
        setTelegramSettings(cleanCfg);
        const baseMerged = { ...(data?.profile?.settings || {}), ...(data?.settings || {}) };
        const nextSettings = mergeTelegramIntoSettings(baseMerged, cleanCfg);
        const nextData = {
            ...data,
            settings: nextSettings,
            profile: { ...(data?.profile || {}), settings: nextSettings },
        };
        const dbReq = data?.profile?.id
            ? { table: 'profiles', id: data.profile.id, data: { settings: nextSettings }, action: 'update' }
            : null;
        await loadExternalData(nextData, dbReq);
    };

    const handleLogoUpload = (e) => {
        const file = e.target.files[0];
        if (file) {
            if (file.size > 500000) return alert("Max 500ko");
            const reader = new FileReader();
            reader.onloadend = () => setCompanyData(prev => ({ ...prev, logo: reader.result }));
            reader.readAsDataURL(file);
        }
    };

    const removeLogo = () => setCompanyData(prev => ({ ...prev, logo: '' }));

    // --- SAUVEGARDE (Écriture Polyglotte) ---
    const handleSaveProfile = () => {
        const mergedBaseSettings = {
            ...(data?.profile?.settings || {}),
            ...(data?.settings || {}),
            accentColor: 'mono',
            grayShade,
            startup_view: startupView,
            home_secretary_enabled: homeSecretaryEnabled,
            home_auto_summary_enabled: homeAutoSummaryEnabled,
            home_questions_enabled: homeQuestionsEnabled,
            session_expire_on_close: Boolean(sessionExpireOnClose),
            session_idle_minutes: Number(sessionIdleMinutes) || 0,
            showClients,
            showGoals,
            showProjects,
            showHabits,
            showDashboard,
            showHome,
            sidebar_mode: sidebarMode,
            showWorkspace,
            showWhiteboard,
            showChat,
            notifications_enabled: notificationsEnabled,
            showPlanning,
            showBudget,
            showProspection,
            showNotesSide,
            showJournal,
            showTodo,
            showGlobalSearch,
            availability: normalizeAvailabilitySettings({ availability }),
            telegram: normalizeTelegramSettings({ telegram: telegramSettings }),
        };
        const syncedSettings = applyDashboardLayoutToSettings(mergedBaseSettings, dashboardLayout);

        // SÉCURITÉ : On s'assure que les objets existent avec || {} pour éviter les crashs si data est incomplet
        const newSettings = {
            ...data,
            customLabels: { ...(data.customLabels || {}), appName, userName: companyData.user_name },
            settings: syncedSettings,
            profile: { 
                ...(data.profile || {}), 
                settings: syncedSettings,
                // 1. Format Base de Données (Snake Case) - Pour App.jsx et Supabase
                company_name: companyData.company_name,
                email_contact: companyData.email,
                phone_contact: companyData.phone,
                
                // 2. Format ClientHub (Camel Case / Simple) - Pour l'affichage immédiat
                companyName: companyData.company_name, // ClientHub cherche parfois ça
                name: companyData.company_name,        // Ou ça
                email: companyData.email,
                phone: companyData.phone,

                // Champs communs
                siret: companyData.siret,
                tva_number: companyData.tva_number,
                address: companyData.address,
                iban: companyData.iban,
                bic: companyData.bic,
                logo: companyData.logo
            }
        };

        const dbReq = data?.profile?.id
            ? {
                table: 'profiles',
                id: data.profile.id,
                data: {
                    settings: syncedSettings,
                    custom_labels: newSettings.customLabels,
                    company_name: companyData.company_name,
                    email_contact: companyData.email,
                    phone_contact: companyData.phone,
                    siret: companyData.siret,
                    tva_number: companyData.tva_number,
                    address: companyData.address,
                    iban: companyData.iban,
                    bic: companyData.bic,
                    logo: companyData.logo,
                },
                action: 'update',
            }
            : null;
        
        syncSessionStoragePreference(Boolean(sessionExpireOnClose));
        if ((Number(sessionIdleMinutes) || 0) > 0) {
            try { localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(Date.now())); } catch {}
        }

        loadExternalData(newSettings, dbReq); 
        setIsSaved(true);
        setTimeout(() => setIsSaved(false), 2000);
    };

    const handleThemeChange = (theme) => {
        if ((theme === 'dark' && !darkMode) || (theme === 'light' && darkMode)) toggleTheme();
    };

    return (
        <div className="fade-in p-6 pb-24 md:pb-20 max-w-6xl mx-auto space-y-8">
            
            {/* EN-TÊTE */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="p-3 bg-zinc-200 dark:bg-[#111113] border border-zinc-300 dark:border-zinc-800 rounded-xl">
                        <Settings size={22} className="text-zinc-900 dark:text-white" />
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-zinc-900 dark:text-white">Paramètres</h2>
                        <p className="text-zinc-500 text-xs font-mono uppercase tracking-wider mt-0.5">Personnalisation & Identité</p>
                    </div>
                </div>
                
                <button onClick={handleSaveProfile} className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all ${isSaved ? 'bg-emerald-500 text-white' : 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] hover:opacity-90'}`}>
                    {isSaved ? <CheckCircle2 size={16}/> : <RefreshCw size={16}/>} {isSaved ? 'Enregistré' : 'Sauvegarder'}
                </button>
            </div>

            {/* --- SECTION APPARENCE & THÈMES --- */}
            <div className="bg-white dark:bg-[#111113] rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                <div className="p-5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b]">
                    <h3 className="font-bold text-base text-zinc-900 dark:text-white flex items-center gap-2">
                        <Palette size={18}/> Thèmes & Couleurs
                    </h3>
                </div>
                <div className="p-6 md:p-8 space-y-8">
                    
                    {/* Mode Clair / Sombre */}
                    <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                        <div>
                            <h4 className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm">Mode d'affichage</h4>
                            <p className="text-xs text-zinc-500">Choisissez l'ambiance générale de l'application.</p>
                        </div>
                        <div className="flex bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 p-1 rounded-xl">
                            <button onClick={() => handleThemeChange('light')} className={`flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${!darkMode ? 'bg-white shadow text-zinc-900' : 'text-zinc-500 hover:text-zinc-200'}`}>
                                <Sun size={14}/> Clair
                            </button>
                            <button onClick={() => handleThemeChange('dark')} className={`flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${darkMode ? 'bg-white text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900'}`}>
                                <Moon size={14}/> Sombre
                            </button>
                        </div>
                    </div>

                    <hr className="border-zinc-200 dark:border-zinc-800"/>

                    {/* Page d'ouverture au démarrage */}
                    <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                        <div>
                            <h4 className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm">Page d'ouverture au démarrage</h4>
                            <p className="text-xs text-zinc-500">Choisissez l'écran affiché lors de votre connexion.</p>
                        </div>
                        <div className="flex bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 p-1 rounded-xl">
                            <button
                                type="button"
                                onClick={() => setStartupView('home')}
                                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${startupView === 'home' ? 'bg-white dark:bg-zinc-800 shadow text-zinc-900 dark:text-white' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'}`}
                            >
                                Menu immersif
                            </button>
                            <button
                                type="button"
                                onClick={() => setStartupView('dashboard')}
                                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${startupView === 'dashboard' ? 'bg-white dark:bg-zinc-800 shadow text-zinc-900 dark:text-white' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'}`}
                            >
                                Tableau de bord
                            </button>
                        </div>
                    </div>

                    <hr className="border-zinc-200 dark:border-zinc-800"/>

                    {/* Options Menu d'accueil */}
                    <div className="space-y-4">
                        <label className="flex items-center justify-between gap-4 cursor-pointer">
                            <h4 className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm">Bilan (Menu d’accueil)</h4>
                            <div className="relative inline-flex items-center shrink-0">
                                <input type="checkbox" checked={homeSecretaryEnabled} onChange={(e) => setHomeSecretaryEnabled(e.target.checked)} className="sr-only peer" />
                                <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-500"></div>
                            </div>
                        </label>
                        <label className="flex items-center justify-between gap-4 cursor-pointer">
                            <h4 className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm">Résumé animé à l’ouverture</h4>
                            <div className="relative inline-flex items-center shrink-0">
                                <input type="checkbox" checked={homeAutoSummaryEnabled} onChange={(e) => setHomeAutoSummaryEnabled(e.target.checked)} className="sr-only peer" />
                                <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-500"></div>
                            </div>
                        </label>
                        <label className="flex items-center justify-between gap-4 cursor-pointer">
                            <h4 className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm">Questions rapides (Menu d’accueil)</h4>
                            <div className="relative inline-flex items-center shrink-0">
                                <input type="checkbox" checked={homeQuestionsEnabled} onChange={(e) => setHomeQuestionsEnabled(e.target.checked)} className="sr-only peer" />
                                <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-500"></div>
                            </div>
                        </label>
                    </div>

                    <hr className="border-zinc-200 dark:border-zinc-800"/>

                    {/* Disponibilités (créneaux libres) */}
                    {(() => {
                        const availNorm = normalizeAvailabilitySettings({ availability });
                        const availBounds = resolveDayAvailabilityBounds(availNorm);
                        const patchAvail = (p) => {
                            setAvailability((prev) => normalizeAvailabilitySettings({ availability: { ...prev, ...p } }));
                        };
                        return (
                            <div className="space-y-3">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div>
                                        <h4 className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm flex items-center gap-2">
                                            <Clock size={15} className="text-zinc-500" />
                                            Disponibilités (créneaux libres)
                                        </h4>
                                        <p className="text-xs text-zinc-500">
                                            Utilisé dans le Bilan, les Questions rapides et le bot Telegram ({availBounds.shortLabel}).
                                        </p>
                                    </div>
                                    <div className="flex bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 p-1 rounded-xl shrink-0">
                                        {[
                                            { id: 'range', label: 'Plage horaire' },
                                            { id: 'all_day', label: 'Toute la journée' },
                                        ].map((m) => (
                                            <button
                                                key={m.id}
                                                type="button"
                                                onClick={() => patchAvail({ mode: m.id })}
                                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                                                    availNorm.mode === m.id
                                                        ? 'bg-white dark:bg-zinc-800 shadow text-zinc-900 dark:text-white'
                                                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                                                }`}
                                            >
                                                {m.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {availNorm.mode === 'range' && (
                                    <div className="flex flex-wrap items-center gap-4 pt-1">
                                        <label className="flex items-center gap-2 text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                                            <span>De</span>
                                            <input
                                                type="time"
                                                value={availNorm.start}
                                                onChange={(e) => {
                                                    if (e.target.value) patchAvail({ start: e.target.value });
                                                }}
                                                className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#09090b] border border-slate-200 dark:border-zinc-800 text-xs font-mono text-zinc-900 dark:text-white outline-none"
                                            />
                                        </label>
                                        <label className="flex items-center gap-2 text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                                            <span>À</span>
                                            <input
                                                type="time"
                                                value={availNorm.end === '24:00' ? '00:00' : availNorm.end}
                                                onChange={(e) => {
                                                    if (e.target.value) {
                                                        patchAvail({ end: e.target.value === '00:00' ? '24:00' : e.target.value });
                                                    }
                                                }}
                                                className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#09090b] border border-slate-200 dark:border-zinc-800 text-xs font-mono text-zinc-900 dark:text-white outline-none"
                                            />
                                            {availNorm.end === '24:00' && <span className="text-[11px] font-mono text-zinc-500">(24h00)</span>}
                                        </label>
                                    </div>
                                )}
                            </div>
                        );
                    })()}

                    <hr className="border-zinc-200 dark:border-zinc-800"/>

                    {/* Sécurité & Déconnexion automatique */}
                    <div className="space-y-4">
                        <div className="flex items-center gap-2">
                            <ShieldCheck size={16} className="text-zinc-500 dark:text-zinc-400" />
                            <h4 className="font-bold text-zinc-900 dark:text-zinc-100 text-sm">Sécurité &amp; Session</h4>
                        </div>

                        <label className="flex items-center justify-between gap-4 cursor-pointer">
                            <div>
                                <p className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm">Déconnexion à la fermeture du navigateur</p>
                                <p className="text-xs text-zinc-500">Si activé, vous devrez vous reconnecter après avoir fermé le navigateur ou l’onglet.</p>
                            </div>
                            <div className="relative inline-flex items-center shrink-0">
                                <input type="checkbox" checked={sessionExpireOnClose} onChange={(e) => setSessionExpireOnClose(e.target.checked)} className="sr-only peer" />
                                <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-500"></div>
                            </div>
                        </label>

                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                            <div>
                                <p className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm">Déconnexion automatique après inactivité</p>
                                <p className="text-xs text-zinc-500">Déconnecte la session si aucune action (souris, clavier, défilement) n’est détectée.</p>
                            </div>
                            <div className="flex flex-wrap gap-1.5 bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 p-1 rounded-xl">
                                {SESSION_IDLE_OPTIONS.map((opt) => (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() => setSessionIdleMinutes(opt.value)}
                                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                                            Number(sessionIdleMinutes) === opt.value
                                                ? 'bg-white dark:bg-zinc-800 shadow text-zinc-900 dark:text-white'
                                                : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    <hr className="border-zinc-200 dark:border-zinc-800"/>

                    {/* Nom de l'App */}
                    <div>
                        <label className="text-xs font-bold text-zinc-500 block mb-2">Nom de l'application (Barre latérale)</label>
                        <input type="text" value={appName} onChange={(e) => setAppName(e.target.value)} className="w-full max-w-md px-4 py-2 bg-slate-50 dark:bg-[#09090b] border border-slate-200 dark:border-zinc-800 rounded-lg outline-none dark:text-white text-sm" />
                    </div>

                    <hr className="border-slate-100 dark:border-zinc-800 my-6"/>

                    {/* Style d'affichage de la Barre Latérale */}
                    <div>
                        <div className="mb-3">
                            <h4 className="font-bold text-slate-700 dark:text-slate-200">Affichage de la Barre Latérale</h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Choisissez comment se comporte le menu latéral lorsqu’il est replié.</p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
                            {SIDEBAR_MODES.map((m) => {
                                const active = sidebarMode === m.id;
                                return (
                                    <button
                                        key={m.id}
                                        type="button"
                                        onClick={() => setSidebarMode(m.id)}
                                        className={`text-left p-3.5 rounded-xl border transition-all flex flex-col gap-2.5 ${
                                            active
                                                ? 'border-zinc-900 dark:border-white bg-zinc-900/[0.04] dark:bg-white/[0.06] ring-1 ring-zinc-900/20 dark:ring-white/25'
                                                : 'border-zinc-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#09090b]/70 hover:border-zinc-400 dark:hover:border-zinc-600'
                                        }`}
                                    >
                                        {/* Aperçu visuel miniature */}
                                        <div className="h-12 w-full rounded-lg bg-zinc-200/75 dark:bg-[#141416] border border-zinc-300/70 dark:border-zinc-800 relative overflow-hidden flex items-center">
                                            {m.id === 'compact' && (
                                                <>
                                                    <div className="h-full w-3.5 bg-zinc-900 dark:bg-zinc-950 border-r border-zinc-700/60 flex flex-col items-center justify-center gap-1">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-white/80" />
                                                        <span className="w-1.5 h-1.5 rounded-full bg-white/40" />
                                                        <span className="w-1.5 h-1.5 rounded-full bg-white/40" />
                                                    </div>
                                                    <div className="flex-1 h-full p-2 flex flex-col justify-center gap-1">
                                                        <span className="h-1.5 w-10 rounded bg-zinc-400/40" />
                                                        <span className="h-1.5 w-14 rounded bg-zinc-400/25" />
                                                    </div>
                                                </>
                                            )}
                                            {m.id === 'floating' && (
                                                <div className="w-full h-full p-2 flex items-start gap-2">
                                                    <div className="w-3.5 h-3.5 rounded bg-zinc-900 dark:bg-white shrink-0" />
                                                    <div className="flex-1 pt-0.5 space-y-1">
                                                        <span className="block h-1.5 w-12 rounded bg-zinc-400/40" />
                                                        <span className="block h-1.5 w-16 rounded bg-zinc-400/25" />
                                                    </div>
                                                </div>
                                            )}
                                            {m.id === 'edge' && (
                                                <div className="w-full h-full flex items-center">
                                                    <div className="w-1.5 h-6 rounded-r bg-zinc-900 dark:bg-white shrink-0" />
                                                    <div className="flex-1 px-3 space-y-1">
                                                        <span className="block h-1.5 w-14 rounded bg-zinc-400/40" />
                                                        <span className="block h-1.5 w-20 rounded bg-zinc-400/25" />
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                        <div>
                                            <div className="text-xs font-bold text-zinc-900 dark:text-white">{m.label}</div>
                                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug mt-0.5">{m.desc}</div>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <hr className="border-slate-100 dark:border-zinc-800 my-6"/>

                    {/* Visibilité Barre Latérale */}
                    <div>
                        <div className="mb-4">
                            <h4 className="font-bold text-slate-700 dark:text-slate-200">Modules de la Barre Latérale</h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Personnalisez votre espace en affichant ou masquant certains modules.</p>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {[
                                { label: 'Menu principal', desc: 'Bouton d’accueil', state: showHome, setter: setShowHome },
                                { label: 'Tableau de bord', desc: 'Vue principale', state: showDashboard, setter: setShowDashboard },
                                { label: 'Workspace', desc: 'Espaces de travail', state: showWorkspace, setter: setShowWorkspace },
                                { label: 'Atelier', desc: 'Toile infinie collaborative', state: showWhiteboard, setter: setShowWhiteboard },
                                { label: 'Messages', desc: 'Chat et discussions', state: showChat, setter: setShowChat },
                                { label: 'Notifications', desc: 'Activer les alertes', state: notificationsEnabled, setter: setNotificationsEnabled },
                                { label: 'Agenda', desc: 'Planning', state: showPlanning, setter: setShowPlanning },

                                { label: 'Mes Projets', desc: 'Gestion de projets', state: showProjects, setter: setShowProjects },
                                { label: 'Objectifs', desc: 'Suivi de vos objectifs', state: showGoals, setter: setShowGoals },
                                { label: 'Suivi Habitudes', desc: 'Créer et suivre vos habitudes', state: showHabits, setter: setShowHabits },
                                { label: 'Budget & Finance', desc: 'Trésorerie globale', state: showBudget, setter: setShowBudget },
                                { label: 'Démarchage', desc: 'Suivi appels & prospection', state: showProspection, setter: setShowProspection },
                                { label: 'Gestion Client', desc: 'Factures, devis, catalogue', state: showClients, setter: setShowClients },
                                { label: 'Bloc-notes', desc: 'Prise de notes', state: showNotesSide, setter: setShowNotesSide },
                                { label: 'Carnet', desc: 'Journal', state: showJournal, setter: setShowJournal },
                                { label: 'Tâches Rapides', desc: 'To-Do list', state: showTodo, setter: setShowTodo },
                                { label: 'Recherche Globale', desc: 'Omnibar', state: showGlobalSearch, setter: setShowGlobalSearch }
                            ].map((mod, i) => (
                                <label key={i} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-[#09090b] border border-slate-200 dark:border-zinc-800 rounded-xl cursor-pointer hover:border-indigo-500/30 transition-all">
                                    <div>
                                        <p className="text-sm font-bold text-slate-700 dark:text-slate-200">{mod.label}</p>
                                        <p className="text-xs text-slate-500">{mod.desc}</p>
                                    </div>
                                    <div className="relative inline-flex items-center">
                                        <input type="checkbox" checked={mod.state} onChange={(e) => mod.setter(e.target.checked)} className="sr-only peer" />
                                        <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-500"></div>
                                    </div>
                                </label>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            {/* --- SECTION DASHBOARD CONFIG --- */}
            <div className="bg-white dark:bg-[#111113] rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden mt-8">
                <div className="p-5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-bold text-base text-zinc-900 dark:text-white flex items-center gap-2">
                        <LayoutDashboard size={18}/> Personnalisation avancée de la grille Dashboard
                    </h3>
                    <span className="text-[10px] font-mono text-zinc-500 uppercase">Cliquez sur Sauvegarder en haut pour enregistrer</span>
                </div>
                <div className="p-6 md:p-8">
                    <DashboardGridCustomizer layout={dashboardLayout} onChange={setDashboardLayout} />
                </div>
            </div>

            {/* --- SECTION NOTIFICATIONS MOBILE TELEGRAM --- */}
            <TelegramSettingsSection
                value={telegramSettings}
                onChange={setTelegramSettings}
                onSaveTelegram={handleSaveTelegramImmediate}
            />

            {/* --- SECTION ENTREPRISE --- */}
            <div className="bg-white dark:bg-[#111113] rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden mt-8">
                <div className="p-5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b]">
                    <h3 className="font-bold text-base text-zinc-900 dark:text-white flex items-center gap-2">
                        <Building2 size={18}/> Mon Entreprise
                    </h3>
                </div>
                
                <div className="p-8 grid grid-cols-1 lg:grid-cols-2 gap-12">
                    {/* COLONNE GAUCHE */}
                    <div className="space-y-6">
                        <h4 className="text-xs font-bold text-zinc-900 dark:text-white uppercase tracking-widest mb-4">Identité & Logo</h4>
                        <div className="p-4 border border-dashed border-slate-300 dark:border-zinc-700 rounded-xl bg-slate-50 dark:bg-[#09090b] flex items-center gap-6 relative group">
                            <div className="w-24 h-24 shrink-0 bg-slate-200 dark:bg-[#141416] rounded-lg flex items-center justify-center overflow-hidden border border-slate-300 dark:border-zinc-800 relative">
                                {companyData.logo ? <img src={companyData.logo} alt="Logo" className="w-full h-full object-contain" /> : <ImageIcon size={32} className="text-slate-400" />}
                                {companyData.logo && <button onClick={removeLogo} className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-white"><Trash2 size={20}/></button>}
                            </div>
                            <div className="flex-1">
                                <p className="font-bold text-slate-800 dark:text-white mb-1">Votre Logo</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">Apparaîtra sur les factures.</p>
                                <label className="cursor-pointer bg-slate-800 dark:bg-zinc-800 hover:bg-slate-700 text-white px-4 py-2 rounded-lg text-xs font-bold transition-colors inline-flex items-center gap-2">
                                    <Upload size={14}/> Choisir
                                    <input type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                                </label>
                            </div>
                        </div>
                        <div className="space-y-4">
                            <div className="space-y-1"><label className="text-xs font-bold text-slate-500 dark:text-slate-400">Nom Complet (Vous)</label><input type="text" value={companyData.user_name} onChange={e => setCompanyData({...companyData, user_name: e.target.value})} className="w-full px-4 py-3 bg-slate-50 dark:bg-[#09090b] border border-slate-200 dark:border-zinc-800 rounded-lg outline-none focus:border-zinc-500 dark:text-white" placeholder="" /></div>
                            <div className="space-y-1"><label className="text-xs font-bold text-slate-500 dark:text-slate-400">Nom Entreprise</label><input type="text" value={companyData.company_name} onChange={e => setCompanyData({...companyData, company_name: e.target.value})} className="w-full px-4 py-3 bg-slate-50 dark:bg-[#09090b] border border-slate-200 dark:border-zinc-800 rounded-lg outline-none focus:border-zinc-500 dark:text-white" placeholder="" /></div>
                            <div className="space-y-1"><label className="text-xs font-bold text-slate-500 dark:text-slate-400">SIRET</label><input type="text" value={companyData.siret} onChange={e => setCompanyData({...companyData, siret: e.target.value})} className="w-full px-4 py-3 bg-slate-50 dark:bg-[#09090b] border border-slate-200 dark:border-zinc-800 rounded-lg outline-none focus:border-zinc-500 dark:text-white font-mono" /></div>
                            <div className="space-y-1"><label className="text-xs font-bold text-slate-500 dark:text-slate-400">N° TVA</label><input type="text" value={companyData.tva_number} onChange={e => setCompanyData({...companyData, tva_number: e.target.value})} className="w-full px-4 py-3 bg-slate-50 dark:bg-[#09090b] border border-slate-200 dark:border-zinc-800 rounded-lg outline-none focus:border-zinc-500 dark:text-white font-mono" /></div>
                        </div>
                    </div>

                    {/* COLONNE DROITE */}
                    <div className="space-y-6">
                        <h4 className="text-xs font-bold text-zinc-900 dark:text-white uppercase tracking-widest mb-4">Coordonnées</h4>
                        <div className="space-y-4">
                            <div className="space-y-1"><label className="text-xs font-bold text-slate-500 dark:text-slate-400">Adresse</label><textarea value={companyData.address} onChange={e => setCompanyData({...companyData, address: e.target.value})} className="w-full px-4 py-3 bg-slate-50 dark:bg-[#09090b] border border-slate-200 dark:border-zinc-800 rounded-lg outline-none focus:border-zinc-500 dark:text-white min-h-[100px] resize-none" /></div>
                            
                            {/* CORRECTION VARIABLES : on lie à 'email' et 'phone' */}
                            <div className="space-y-1"><label className="text-xs font-bold text-slate-500 dark:text-slate-400">Email</label><input type="email" value={companyData.email} onChange={e => setCompanyData({...companyData, email: e.target.value})} className="w-full px-4 py-3 bg-slate-50 dark:bg-[#09090b] border border-slate-200 dark:border-zinc-800 rounded-lg outline-none focus:border-zinc-500 dark:text-white" /></div>
                            <div className="space-y-1"><label className="text-xs font-bold text-slate-500 dark:text-slate-400">Téléphone</label><input type="text" value={companyData.phone} onChange={e => setCompanyData({...companyData, phone: e.target.value})} className="w-full px-4 py-3 bg-slate-50 dark:bg-[#09090b] border border-slate-200 dark:border-zinc-800 rounded-lg outline-none focus:border-zinc-500 dark:text-white" /></div>
                            
                            <hr className="border-slate-100 dark:border-zinc-800 my-6"/>
                            <div className="space-y-1"><label className="text-xs font-bold text-slate-500 dark:text-slate-400">IBAN</label><input type="text" value={companyData.iban} onChange={e => setCompanyData({...companyData, iban: e.target.value})} className="w-full px-4 py-3 bg-slate-50 dark:bg-[#09090b] border border-slate-200 dark:border-zinc-800 rounded-lg outline-none focus:border-zinc-500 dark:text-white font-mono" /></div>
                            <div className="space-y-1"><label className="text-xs font-bold text-slate-500 dark:text-slate-400">BIC</label><input type="text" value={companyData.bic} onChange={e => setCompanyData({...companyData, bic: e.target.value})} className="w-full px-4 py-3 bg-slate-50 dark:bg-[#09090b] border border-slate-200 dark:border-zinc-800 rounded-lg outline-none focus:border-zinc-500 dark:text-white font-mono" /></div>
                        </div>
                    </div>
                </div>
            </div>

            {/* --- SECTION BUDGET & FINANCE --- */}
            <BudgetSettingsSection data={data} onSaveData={loadExternalData} />
        </div>
    );
}