import { useState, useEffect, useRef } from 'react';
import {
  Settings, LogOut, X, Coffee, Menu,
  Users, Clock, Search, Bell, Home,
  PanelLeftOpen, ChevronRight
} from 'lucide-react';
import { supabase } from './supabaseClient';
import { getTaskbarModules } from './utils/appModules';
import { performSafeLogout } from './utils/sessionSecurity';
import { normalizeSidebarMode } from './utils/sidebarConfig';

export default function Sidebar({
  currentView,
  setView,
  isMobileOpen,
  toggleMobile,
  labels,
  darkMode,
  toggleTheme,
  unreadCount,
  settings,
  onSearchClick,
  unreadNotificationsCount,
  toggleNotifications,
  toggleContacts,
}) {
  const sidebarMode = normalizeSidebarMode(settings);
  const isOverlayMode = sidebarMode === 'floating' || sidebarMode === 'edge';

  const [_isCollapsed, setIsCollapsed] = useState(true);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const hoverCloseTimerRef = useRef(null);

  const isCollapsed = !isOverlayMode && _isCollapsed && !isMobileOpen;

  // Ferme le tiroir si on repasse en mode Barre d'icônes
  useEffect(() => {
    if (!isOverlayMode) {
      setIsDrawerOpen(false);
    }
  }, [isOverlayMode]);

  // Ferme avec Echap en mode flottant / bord
  useEffect(() => {
    if (!isOverlayMode || !isDrawerOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setIsDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOverlayMode, isDrawerOpen]);

  // Nettoyage timer survol
  useEffect(() => {
    return () => {
      if (hoverCloseTimerRef.current) clearTimeout(hoverCloseTimerRef.current);
    };
  }, []);

  // --- CHRONO SECONDES ---
  const [sessionSeconds, setSessionSeconds] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setSessionSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatSessionTime = () => {
    const h = Math.floor(sessionSeconds / 3600);
    const m = Math.floor((sessionSeconds % 3600) / 60);
    const s = sessionSeconds % 60;
    const fmt = (n) => n.toString().padStart(2, '0');
    if (h > 0) return `${h}h ${fmt(m)}m ${fmt(s)}s`;
    return `${fmt(m)}m ${fmt(s)}s`;
  };

  const handleLogout = async () => {
    await performSafeLogout(supabase, () => {
      if (isMobileOpen && toggleMobile) {
        toggleMobile();
      }
    });
  };

  const cancelHoverClose = () => {
    if (hoverCloseTimerRef.current) {
      clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  };

  const scheduleHoverClose = () => {
    if (sidebarMode !== 'edge') return;
    cancelHoverClose();
    hoverCloseTimerRef.current = setTimeout(() => {
      setIsDrawerOpen(false);
    }, 240);
  };

  const navigateAndCloseIfNeeded = (targetView) => {
    setView(targetView);
    if (isMobileOpen && toggleMobile) toggleMobile();
    if (isOverlayMode) setIsDrawerOpen(false);
  };

  const menuItems = getTaskbarModules(settings, unreadCount);
  const hasUnreadAlerts = (Number(unreadCount) || 0) > 0 || (Number(unreadNotificationsCount) || 0) > 0;

  // Classes du panneau principal partagées selon le mode
  const panelPositionClasses = isOverlayMode
    ? `fixed inset-y-0 left-0 z-50 w-72 shadow-2xl ${isMobileOpen || isDrawerOpen ? 'translate-x-0' : '-translate-x-full'}`
    : `fixed inset-y-0 left-0 z-50 md:static ${isMobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'} ${isCollapsed ? 'w-20' : 'w-72'}`;

  return (
    <>
      {/* Overlay Mobile */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 md:hidden backdrop-blur-sm transition-opacity"
          onClick={toggleMobile}
        />
      )}

      {/* Overlay Desktop pour modes flottant / languette */}
      {isOverlayMode && isDrawerOpen && !isMobileOpen && (
        <div
          className="hidden md:block fixed inset-0 bg-black/25 z-40 backdrop-blur-[1px] transition-opacity"
          onClick={() => setIsDrawerOpen(false)}
        />
      )}

      {/* Mode "Bouton seul" : colonne minimale transparente avec bouton dérouler en haut à gauche */}
      {sidebarMode === 'floating' && (
        <div className="hidden md:flex flex-col items-center pt-5 w-14 shrink-0 bg-transparent relative z-30">
          <button
            type="button"
            onClick={() => setIsDrawerOpen(true)}
            className="relative w-9 h-9 rounded-xl bg-white/85 dark:bg-[#111113]/90 hover:bg-white dark:hover:bg-zinc-900 backdrop-blur-xl border border-zinc-200/90 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 shadow-md hover:shadow-lg hover:scale-105 transition-all flex items-center justify-center"
            title="Dérouler le menu"
            aria-label="Dérouler le menu"
          >
            <PanelLeftOpen size={17} />
            {hasUnreadAlerts && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-500 border-2 border-white dark:border-[#111113]" />
            )}
          </button>
        </div>
      )}

      {/* Mode "Languette auto" : languette discrète au bord gauche, zéro largeur réservée */}
      {sidebarMode === 'edge' && !isDrawerOpen && (
        <div
          className="hidden md:flex fixed inset-y-0 left-0 w-3 z-40 items-center"
          onMouseEnter={() => {
            cancelHoverClose();
            setIsDrawerOpen(true);
          }}
        >
          <button
            type="button"
            onClick={() => {
              cancelHoverClose();
              setIsDrawerOpen(true);
            }}
            className="relative h-20 w-4 hover:w-6 bg-white/80 dark:bg-[#141416]/90 backdrop-blur-xl border border-l-0 border-zinc-300/80 dark:border-zinc-700/80 rounded-r-xl shadow-md flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-all"
            title="Dérouler le menu"
            aria-label="Dérouler le menu"
          >
            <ChevronRight size={13} />
            {hasUnreadAlerts && (
              <span className="absolute top-1.5 right-1 w-2 h-2 rounded-full bg-rose-500" />
            )}
          </button>
        </div>
      )}

      {/* Sidebar principale (unifiée pour les 3 modes) */}
      <div
        onMouseEnter={cancelHoverClose}
        onMouseLeave={scheduleHoverClose}
        className={`bg-[#09090b] text-zinc-400 transform transition-all duration-300 ease-in-out border-r border-zinc-800/80 flex flex-col overflow-hidden ${panelPositionClasses}`}
      >
        {/* Header */}
        <div className={`h-20 flex items-center ${isCollapsed ? 'justify-center' : 'justify-between px-6'} border-b border-zinc-800/80 relative z-10`}>
          {!isCollapsed && (
            <button
              type="button"
              onClick={() => navigateAndCloseIfNeeded('home')}
              className="text-lg font-bold tracking-tight text-white whitespace-nowrap overflow-hidden flex items-center gap-3 hover:opacity-80 transition-opacity text-left"
              title="Revenir au menu d’accueil"
            >
              {labels?.appName || 'Mon Espace'}
            </button>
          )}

          <button
            onClick={() => {
              if (isOverlayMode) setIsDrawerOpen(false);
              else setIsCollapsed((prev) => !prev);
            }}
            className="hidden md:flex text-zinc-500 hover:text-white transition-colors p-2 rounded-lg hover:bg-zinc-900"
            title={isOverlayMode ? 'Replier le menu' : (isCollapsed ? 'Agrandir le menu' : 'Réduire le menu')}
          >
            <Menu size={20} />
          </button>

          <button onClick={toggleMobile} className="md:hidden text-zinc-400 hover:text-white p-2">
            <X size={24} />
          </button>
        </div>

        {/* Navigation */}
        <nav className={`flex-1 py-6 space-y-1 custom-scrollbar ${isCollapsed ? 'px-2' : 'px-4'} overflow-y-auto overflow-x-hidden relative z-10`}>
          {/* BOUTON RECHERCHE GLOBALE */}
          {settings?.showGlobalSearch !== false && (
            <button
              onClick={() => {
                if (isOverlayMode) setIsDrawerOpen(false);
                onSearchClick?.();
              }}
              className={`
                w-full flex items-center gap-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 group relative mb-2
                ${isCollapsed ? 'justify-center px-0' : 'px-3'}
                text-zinc-400 hover:bg-zinc-900 hover:text-white border border-zinc-800/60 hover:border-zinc-700
              `}
            >
              <div className="relative">
                <Search size={18} className="shrink-0 transition-colors text-zinc-500 group-hover:text-white" />
              </div>
              {!isCollapsed && (
                <span className="whitespace-nowrap overflow-hidden transition-all duration-300 flex-1 text-left flex justify-between items-center">
                  Recherche Globale
                  <kbd className="hidden lg:inline-block px-1.5 py-0.5 text-[9px] font-mono font-semibold bg-zinc-900 text-zinc-500 rounded uppercase tracking-wider border border-zinc-800">CTRL+K</kbd>
                </span>
              )}
            </button>
          )}

          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentView === item.id;

            return (
              <button
                key={item.id}
                onClick={() => navigateAndCloseIfNeeded(item.id)}
                className={`
                  w-full flex items-center gap-3 py-2.5 rounded-lg text-sm transition-all duration-150 group relative
                  ${isCollapsed ? 'justify-center px-0' : 'px-3'}
                  ${isActive
                    ? 'bg-white text-[#09090b] font-semibold'
                    : 'text-zinc-400 font-medium hover:bg-zinc-900/80 hover:text-zinc-100'
                  }
                `}
              >
                <div className="relative">
                  <Icon size={18} className={`shrink-0 transition-colors ${isActive ? 'text-[#09090b]' : 'text-zinc-500 group-hover:text-zinc-200'}`} />
                  {isCollapsed && item.badge > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500"></span>
                    </span>
                  )}
                </div>

                {!isCollapsed && (
                  <span className="whitespace-nowrap overflow-hidden transition-all duration-300 flex-1 text-left flex items-center gap-2">
                    <span className="truncate">{item.label}</span>
                    {item.tag && (
                      <span className={`px-1.5 py-[1px] rounded border text-[8px] font-mono font-bold uppercase tracking-widest shrink-0 ${
                        isActive
                          ? 'bg-zinc-900/10 text-zinc-900 border-zinc-900/30'
                          : 'bg-zinc-900 text-zinc-400 border-zinc-700/80'
                      }`}>
                        {item.tag}
                      </span>
                    )}
                  </span>
                )}

                {!isCollapsed && item.badge > 0 && (
                  <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ml-2 ${isActive ? 'bg-[#09090b] text-white' : 'bg-red-500 text-white'}`}>
                    {item.badge}
                  </span>
                )}

                {isCollapsed && (
                  <div className="absolute left-16 ml-2 bg-[#111113] text-white text-xs px-3 py-2 rounded-md opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-200 z-50 whitespace-nowrap border border-zinc-800 shadow-xl font-medium tracking-wide flex items-center gap-2">
                    <span>{item.label}</span>
                    {item.tag && (
                      <span className="px-1 py-[1px] rounded border border-zinc-700 bg-zinc-900 text-zinc-300 text-[8px] font-mono font-bold uppercase tracking-widest">
                        {item.tag}
                      </span>
                    )}
                    {item.badge > 0 && ` (${item.badge})`}
                    <div className="absolute top-1/2 -left-1 -mt-1 w-2 h-2 bg-[#111113] border-l border-b border-zinc-800 transform rotate-45"></div>
                  </div>
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer & Logout */}
        <div className="p-4 mt-auto border-t border-zinc-800/80 bg-[#09090b] relative z-10 flex flex-col gap-3">
          <div className={`flex gap-2 w-full mt-auto ${isCollapsed ? 'flex-col items-center' : 'justify-between'}`}>
            <button
              onClick={handleLogout}
              className={`
                flex items-center justify-center gap-2 rounded-lg transition-all
                text-zinc-400 hover:text-red-400 hover:bg-zinc-900 border border-zinc-800 hover:border-zinc-700
                ${isCollapsed ? 'p-0 w-10 h-10 shrink-0' : 'flex-1 p-2.5'}
              `}
              title="Déconnexion"
            >
              <LogOut size={18} />
              {!isCollapsed && <span className="text-xs font-semibold">Déconnexion</span>}
            </button>
            <button
              onClick={() => navigateAndCloseIfNeeded('zen')}
              className={`
                rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-900 transition-all border border-zinc-800 hover:border-zinc-700 relative
                ${isCollapsed ? 'w-10 h-10 flex items-center justify-center p-0' : 'p-2.5 w-10 shrink-0'}
              `}
              title="Mode Zen"
            >
              <Coffee size={18} />
            </button>
            <button
              onClick={() => {
                if (isOverlayMode) setIsDrawerOpen(false);
                toggleContacts?.();
              }}
              className={`
                rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-900 transition-all border border-zinc-800 hover:border-zinc-700 relative flex items-center justify-center
                ${isCollapsed ? 'w-10 h-10 p-0' : 'p-2.5 w-10 shrink-0'}
              `}
              title="Contacts"
            >
              <Users size={18} />
            </button>
            {settings?.notifications_enabled !== false && (
              <button
                onClick={() => {
                  if (isOverlayMode) setIsDrawerOpen(false);
                  toggleNotifications?.();
                }}
                className={`
                  rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-900 transition-all border border-zinc-800 hover:border-zinc-700 relative flex items-center justify-center
                  ${isCollapsed ? 'w-10 h-10 p-0' : 'p-2.5 w-10 shrink-0'}
                `}
                title="Notifications"
              >
                <Bell size={18} />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-white rounded-full border border-[#09090b]"></span>
                )}
              </button>
            )}
          </div>

          {settings?.showHome !== false && (
            <button
              type="button"
              onClick={() => navigateAndCloseIfNeeded('home')}
              className={`
                group relative flex items-center justify-center gap-2 rounded-lg transition-all
                text-zinc-400/85 hover:text-white bg-zinc-900/45 hover:bg-zinc-900 border border-zinc-800/70 hover:border-zinc-700
                ${isCollapsed ? 'w-10 h-10 mx-auto p-0' : 'w-full py-2 px-3 text-xs font-medium'}
              `}
              title="Menu principal"
            >
              <Home size={15} className="shrink-0 text-zinc-500 group-hover:text-zinc-200 transition-colors" />
              {!isCollapsed && <span>Menu principal</span>}
            </button>
          )}

          {!isCollapsed && (
            <div className="flex flex-col items-center justify-center pt-2 border-t border-zinc-800/60 space-y-2">
              <div className="flex items-center justify-center gap-2 text-xs font-mono font-semibold text-zinc-300 select-none tracking-wider bg-[#111113] px-3 py-1.5 rounded-lg border border-zinc-800" title="Temps de session">
                <Clock size={13} className="text-zinc-500" />
                <span>{formatSessionTime()}</span>
              </div>
              <p className="text-[9px] text-zinc-600 uppercase font-bold tracking-widest hover:text-zinc-400 transition-colors cursor-default select-none">
                Created by Henni
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
