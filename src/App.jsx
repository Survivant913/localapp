import React, { useState, useEffect, useRef } from 'react';
import { supabase } from './supabaseClient';
import { calculateNextOccurrence, toISODate } from './utils/budgetEngine';
import { resolveNotificationTarget, emitDeepLink } from './utils/notificationRouting';
import { getDescendantFolderIds } from './utils/journalAccess';
import {
  computeProjectBudgetHeadroom,
  getProjectBudgetSnapshot,
  hasProjectAccess,
  mergeProjectBudgetSnapshot,
  normalizeEmail,
  resolveProjectFundingState
} from './utils/projectHelpers';
import { buildCleanTodoState, hasTodoAccess } from './utils/todoAccess';
import {
  evaluateIdleState,
  LAST_ACTIVITY_STORAGE_KEY,
  normalizeSessionSecuritySettings,
  performSafeLogout,
  syncSessionStoragePreference,
} from './utils/sessionSecurity';
import Login from './Login';
import Sidebar from './Sidebar';
import NotificationCenter from './NotificationCenter';
import ContactsPanel from './ContactsPanel';
import FloatingChatsManager from './FloatingChatsManager';
import HomeHub from './HomeHub';
import Dashboard from './Dashboard';
import GlobalSearch from './GlobalSearch';

import ProjectsManager from './ProjectsManager';
import BudgetManager from './BudgetManager';
import ProspectionManager from './ProspectionManager';
import NotesManager from './NotesManager';
import TodoList from './TodoList';
import DataSettings from './DataSettings';
import ClientHub from './ClientHub';
import ZenMode from './ZenMode';
import Workspace from './Workspace'; 
import GoalsManager from './GoalsManager'; 
import JournalManager from './JournalManager';
import PlanningManager from './PlanningManager';
import HabitTracker from './HabitTracker'; 
import ChatManager from './ChatManager'; 
import WhiteboardManager from './WhiteboardManager';
import { Loader2, Lock, Bell, Clock, X } from 'lucide-react';

const hasInvitedEmail = (invitedStr, targetEmail) => {
  if (!invitedStr || !targetEmail) return false;
  const cleanTarget = targetEmail.trim().toLowerCase();
  return String(invitedStr).split(',').map(s => s.trim().toLowerCase()).includes(cleanTarget);
};

const filterAccessibleAccounts = (rawAccounts = [], rawShares = [], userId = null, userEmail = '') => {
  const normEmail = normalizeEmail(userEmail);
  const sharedAccIds = new Set(
    (rawShares || [])
      .filter(s => normEmail && normalizeEmail(s?.user_email) === normEmail)
      .map(s => String(s.account_id))
  );
  return (rawAccounts || []).filter(
    a => a && (!a.user_id || !userId || String(a.user_id) === String(userId) || sharedAccIds.has(String(a.id)))
  );
};

const resyncBudgetAccountsPayload = (prev, rawAccs, rawShares, rawTx, rawRec, rawSched, userId, userEmail) => {
  const accessibleAccs = filterAccessibleAccounts(rawAccs, rawShares, userId, userEmail);
  const validAccIds = new Set(accessibleAccs.map(a => String(a.id)));
  const mappedTx = (rawTx || [])
    .filter(t => validAccIds.has(String(t.account_id)))
    .map(t => ({ ...t, accountId: t.account_id }));
  const mappedRec = (rawRec || [])
    .filter(r => validAccIds.has(String(r.account_id)))
    .map(r => ({
      ...r,
      accountId: r.account_id,
      targetAccountId: r.target_account_id,
      nextDueDate: r.next_due_date,
      dayOfMonth: r.day_of_month,
      endDate: r.end_date,
    }));
  const mappedSched = (rawSched || [])
    .filter(s => validAccIds.has(String(s.account_id)))
    .map(s => ({ ...s, accountId: s.account_id, targetAccountId: s.target_account_id }));
  return {
    ...prev,
    account_shares: rawShares,
    budget: {
      ...prev.budget,
      accounts: accessibleAccs,
      transactions: mappedTx.sort((a, b) => new Date(b.date) - new Date(a.date)),
      recurring: mappedRec,
      scheduled: mappedSched,
      planner: filterPlannerByValidAccounts(prev.budget?.planner, validAccIds),
    },
  };
};

const filterPlannerByValidAccounts = (planner = {}, validAccIds) => {
  const safeBases = {};
  Object.entries(planner?.safetyBases || {}).forEach(([k, v]) => {
    if (validAccIds.has(String(k))) safeBases[k] = v;
  });
  return {
    ...(planner || {}),
    base: planner?.base || 0,
    items: (planner?.items || []).filter(i => validAccIds.has(String(i.targetAccountId || i.target_account_id))),
    safetyBases: safeBases,
  };
};

// --- AJOUT 1 : LE SON ---
const POP_SOUND = "data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4LjIwLjEwMAAAAAAAAAAAAAAA//OEAAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAAAEAAABIwAAERERERERERERERERERERMzMzMzMzMzMzMzMzMzMzMzMzREREREREREREREREREREREREZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZmZm//OEAAAAAAAAAAAAAAAAAAAAAAAATGF2YzU4LjM1LjEwMAAAAAAAAAAAAAAAJAAAAAAAAAAAASNmNs4AAAAAAAAB//OEZAAAAAAABAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAQAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAf/7kmRAAAAAAABAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAABAAABAAAAAAAAAAAAAAAAAAAAAAAAAAA//uSZAADAAAAAAABAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAQAAAAAAAAAAAAAAAAAAAAAAAAAA";

// --- NOUVEAU : PALETTE DE COULEURS ---
const THEME_COLORS = {
 mono:    { primary: '#ffffff', hover: '#e4e4e7', light: '#18181b', text: '#ffffff', textLight: '#d4d4d8', border: '#27272a', badge: '#27272a', onPrimary: '#09090b' },
 blue:    { primary: '#2563eb', hover: '#1d4ed8', light: '#eff6ff', text: '#2563eb', textLight: '#3b82f6', border: '#bfdbfe', badge: '#dbeafe' },
 violet:  { primary: '#7c3aed', hover: '#6d28d9', light: '#f5f3ff', text: '#7c3aed', textLight: '#8b5cf6', border: '#ddd6fe', badge: '#ede9fe' },
 emerald: { primary: '#059669', hover: '#047857', light: '#ecfdf5', text: '#059669', textLight: '#10b981', border: '#a7f3d0', badge: '#d1fae5' },
 amber:   { primary: '#d97706', hover: '#b45309', light: '#fffbeb', text: '#d97706', textLight: '#f59e0b', border: '#fde68a', badge: '#fef3c7' },
 rose:    { primary: '#e11d48', hover: '#be123c', light: '#fff1f2', text: '#e11d48', textLight: '#f43f5e', border: '#fecdd3', badge: '#ffe4e6' },
 indigo:  { primary: '#4f46e5', hover: '#4338ca', light: '#eef2ff', text: '#4f46e5', textLight: '#6366f1', border: '#c7d2fe', badge: '#e0e7ff' },
};


class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an error", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return <div className="p-8 text-red-500 bg-red-50 font-bold">Erreur Critique: {this.state.error?.message}</div>;
    }
    return this.props.children; 
  }
}

export default function App() {
 const [session, setSession] = useState(null);
 const [loading, setLoading] = useState(true);
 const [currentView, setView] = useState('home');
 const [isSearchOpen, setIsSearchOpen] = useState(false);
 const [searchSeed, setSearchSeed] = useState('');
 const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
   const [isWorkspaceFocus, setIsWorkspaceFocus] = useState(false);
   const [isWhiteboardFocus, setIsWhiteboardFocus] = useState(false);
   const [navigationId, setNavigationId] = useState(null);
   const [isNotificationCenterOpen, setIsNotificationCenterOpen] = useState(false);
   const [isContactsOpen, setIsContactsOpen] = useState(false);
   const [activeFloatingChats, setActiveFloatingChats] = useState(() => {
       const saved = localStorage.getItem('activeFloatingChats');
       return saved ? JSON.parse(saved) : [];
   });
   const [onlineUsers, setOnlineUsers] = useState(new Set());

   useEffect(() => {
       localStorage.setItem('activeFloatingChats', JSON.stringify(activeFloatingChats));
   }, [activeFloatingChats]);

   const [isLocked, setIsLocked] = useState(false);
 const [loadError, setLoadError] = useState(null);
 const [notifMessage, setNotifMessage] = useState(null);
 const [liveNotifToast, setLiveNotifToast] = useState(null);
 const isLoaded = useRef(false);
 const budgetChannelRef = useRef(null);
 const journalChannelRef = useRef(null);
 const loadSuccess = useRef(false); // --- SÉCURITÉ ANTI-EFFACEMENT ---
 const startupAppliedRef = useRef(false);
 
 // --- AJOUT 2 : ÉTATS POUR SON ET COMPTEUR ---
 const [unreadCount, setUnreadCount] = useState(0);
 const audioRef = useRef(typeof window !== 'undefined' ? new Audio(POP_SOUND) : null);

 const getInitialTheme = () => {
   if (typeof window !== 'undefined') return localStorage.getItem('freelanceCockpitTheme') || 'dark';
   return 'dark';
 };

 const [data, setData] = useState({
   todos: [], todoLists: [], projects: [], todo_list_shares: [], project_shares: [], 
   goals: [], goal_milestones: [], 
   journal_folders: [], journal_pages: [], journal_shares: [], journal_favorites: [], // MODIFICATION ICI
   calendar_events: [], 
   habits: [], // AJOUT : Initialisation de habits
   budget: { transactions: [], recurring: [], scheduled: [], accounts: [], planner: { base: 0, items: [] } },
   events: [], notes: [], mainNote: "", settings: { theme: getInitialTheme(), accentColor: 'mono' }, customLabels: {},
   clients: [], quotes: [], invoices: [], catalog: [], profile: {},
   ventures: [], venture_shares: [],
   venture_analytics: [], // --- NOUVEAU : Ajout de la table d'analyse
   account_shares: [], // --- INITIALISATION POUR ÉVITER LES BUGS ---
   notifications: []
 });

 const dataRef = useRef(data);
 useEffect(() => { dataRef.current = data; }, [data]);
 const currentViewRef = useRef(currentView);
 useEffect(() => { currentViewRef.current = currentView; }, [currentView]);
 useEffect(() => {
   if (currentView !== 'workspace') setIsWorkspaceFocus(false);
   if (currentView !== 'whiteboard') setIsWhiteboardFocus(false);
 }, [currentView]);
 const navigateFromNotifRef = useRef(null);

 const [unsavedChanges, setUnsavedChanges] = useState(false);
 const [isSaving, setIsSaving] = useState(false);
 const recentUpdatesRef = useRef({});
 const [idleWarningSeconds, setIdleWarningSeconds] = useState(null);
 const lastActivityAtRef = useRef(Date.now());
 const lastActivityWriteRef = useRef(0);
 const wasAuthenticatedRef = useRef(false);
 const idleLoggingOutRef = useRef(false);
 const sessionSecurity = normalizeSessionSecuritySettings(data?.settings);

 const resetIdleActivity = () => {
   const nowMs = Date.now();
   lastActivityAtRef.current = nowMs;
   lastActivityWriteRef.current = nowMs;
   setIdleWarningSeconds((prev) => (prev !== null ? null : prev));
   try { localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(nowMs)); } catch {}
 };

 // --- NOUVEAU BLOC : CALCUL INITIAL DES MESSAGES NON LUS ---
 useEffect(() => {
   if (!session?.user?.email) return;
   const cleanEmail = session.user.email.trim().toLowerCase();

   const fetchInitialUnreadCount = async () => {
       const { data: participations } = await supabase
           .from('chat_participants')
           .select('room_id, last_read_at, status')
           .ilike('user_email', cleanEmail);

       const accepted = (participations || []).filter(p => !p.status || p.status === 'accepted');
       if (accepted.length === 0) return;

       const countPromises = accepted.map(async (p) => {
           const { count } = await supabase
               .from('chat_messages')
               .select('*', { count: 'exact', head: true })
               .eq('room_id', p.room_id)
               .gt('created_at', p.last_read_at || '2000-01-01');

           return count || 0;
       });

       const counts = await Promise.all(countPromises);
       const totalUnread = counts.reduce((a, b) => a + b, 0);
       setUnreadCount(totalUnread);
   };

   fetchInitialUnreadCount();
 }, [session?.user?.id, session?.user?.email]);

 useEffect(() => {
   if (currentView === 'chat') setUnreadCount(0);
 }, [currentView]);

 // --- AJOUT 3 : ÉCOUTEUR GLOBAL DE MESSAGES + NOTIFICATIONS SYSTÈME ---
 useEffect(() => {
   if (!session?.user) return;
   const cleanEmail = (session.user.email || '').trim().toLowerCase();

   if (
       dataRef.current?.settings?.notifications_enabled !== false &&
       'Notification' in window &&
       Notification.permission === 'default'
   ) {
       Notification.requestPermission();
   }

   // Subscribe to global presence
   const presenceChannel = supabase.channel('online-users', {
       config: { presence: { key: session.user.email } }
   });
   
   presenceChannel.on('presence', { event: 'sync' }, () => {
       const state = presenceChannel.presenceState();
       const online = new Set();
       for (const key in state) {
           online.add(key);
       }
       setOnlineUsers(online);
   });
   
   presenceChannel.subscribe(async (status) => {
       if (status === 'SUBSCRIBED') {
           await presenceChannel.track({ email: session.user.email, online_at: new Date().toISOString() });
       }
   });

    // Cleanup: Suppression silencieuse des vieux messages (plus de 24h)
    const cleanupOldMessages = async () => {
        try {
            const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
            await supabase.from('direct_messages').delete().lt('created_at', twentyFourHoursAgo);
        } catch (e) {}
    };
    cleanupOldMessages();

    const channel = supabase.channel('global-chat-notifications')
       .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, async (payload) => {
           if (payload.new.sender_id === session.user.id) return;
           const notifsEnabled = dataRef.current?.settings?.notifications_enabled !== false;

           if (currentViewRef.current !== 'chat') {
               setUnreadCount(prev => prev + 1);
               if (notifsEnabled) {
                   try { audioRef.current.currentTime = 0; audioRef.current.play().catch(() => {}); } catch(e) {}

                   if ('Notification' in window && Notification.permission === 'granted') {
                       const browserNotif = new Notification("Nouveau Message", {
                           body: payload.new.content || "Vous avez reçu un message",
                           tag: `chat-${payload.new.id}`,
                           silent: true
                       });
                       browserNotif.onclick = () => {
                           window.focus();
                           setView('chat');
                       };
                   }
               }
           }
       })
       .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'direct_messages' }, async (payload) => {
           const senderLower = (payload.new?.sender_email || '').trim().toLowerCase();
           const receiverLower = (payload.new?.receiver_email || '').trim().toLowerCase();
           if (!senderLower || senderLower === cleanEmail) return;
           if (receiverLower !== cleanEmail) return;

           const friendEmail = senderLower;
           const notifsEnabled = dataRef.current?.settings?.notifications_enabled !== false;

           // Ouvrir la bulle de discussion automatiquement
           setActiveFloatingChats(prev => {
               if (prev.some(e => e.trim().toLowerCase() === friendEmail)) return prev;
               return [...prev, friendEmail];
           });

           if (notifsEnabled) {
               try { audioRef.current.currentTime = 0; audioRef.current.play().catch(() => {}); } catch(e) {}

               if ('Notification' in window && Notification.permission === 'granted') {
                   const browserNotif = new Notification(`Message de ${friendEmail.split('@')[0]}`, {
                       body: payload.new.content,
                       tag: `dm-${payload.new.id}`,
                       silent: true
                   });
                   browserNotif.onclick = () => {
                       window.focus();
                       setActiveFloatingChats(prev =>
                           prev.some(e => e.trim().toLowerCase() === friendEmail) ? prev : [...prev, friendEmail]
                       );
                   };
               }
           }
       })
       .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, async (payload) => {
           const notifsEnabled = dataRef.current?.settings?.notifications_enabled !== false;

           if (payload.eventType === 'INSERT' && payload.new) {
               const rowEmail = (payload.new.user_email || '').trim().toLowerCase();
               if (rowEmail && rowEmail !== cleanEmail) return;

               const incoming = payload.new;
               let wasAdded = false;
               setData(prev => {
                   const current = prev.notifications || [];
                   if (current.some(n => String(n.id) === String(incoming.id))) return prev;
                   wasAdded = true;
                   const nextList = [incoming, ...current].sort(
                       (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)
                   );
                   return { ...prev, notifications: nextList };
               });

               if (wasAdded && !incoming.is_read && notifsEnabled) {
                   setLiveNotifToast(incoming);
                   try { audioRef.current.currentTime = 0; audioRef.current.play().catch(() => {}); } catch(e) {}
                   if ('Notification' in window && Notification.permission === 'granted') {
                       const resolved = resolveNotificationTarget(incoming);
                       const browserNotif = new Notification(
                           `${resolved.label} — ${incoming.title || 'Notification'}`,
                           {
                               body: incoming.message || '',
                               tag: `notif-${incoming.id}`,
                               silent: true,
                           }
                       );
                       browserNotif.onclick = () => {
                           window.focus();
                           navigateFromNotifRef.current?.(incoming, resolved);
                           if (!incoming.is_read) {
                               supabase.from('notifications').update({ is_read: true }).eq('id', incoming.id).then();
                               setData(prev => ({
                                   ...prev,
                                   notifications: (prev.notifications || []).map(n =>
                                       String(n.id) === String(incoming.id) ? { ...n, is_read: true } : n
                                   ),
                               }));
                           }
                       };
                   }
               }
               return;
           }

           if (payload.eventType === 'UPDATE' && payload.new) {
               const rowEmail = (payload.new.user_email || '').trim().toLowerCase();
               if (rowEmail && rowEmail !== cleanEmail) return;
               setData(prev => ({
                   ...prev,
                   notifications: (prev.notifications || []).map(n =>
                       String(n.id) === String(payload.new.id) ? payload.new : n
                   ),
               }));
               return;
           }

           if (payload.eventType === 'DELETE' && payload.old?.id) {
               setData(prev => ({
                   ...prev,
                   notifications: (prev.notifications || []).filter(
                       n => String(n.id) !== String(payload.old.id)
                   ),
               }));
               return;
           }

           const { data: notifData } = await supabase
               .from('notifications')
               .select('*')
               .ilike('user_email', cleanEmail)
               .order('created_at', { ascending: false });
           if (notifData) {
               setData(prev => ({
                   ...prev,
                   notifications: notifData.filter(n => !n.user_email || n.user_email.trim().toLowerCase() === cleanEmail),
               }));
           }
       })
       .subscribe();

       const whiteboardCollabChannel = supabase.channel('whiteboard-collab-sync')
           .on('broadcast', { event: 'collab' }, ({ payload }) => {
               if (!payload) return;
               window.dispatchEvent(new CustomEvent('alife:whiteboard_collab', { detail: payload }));
               if (payload.type !== 'invited') return;
               const target = (payload.targetEmail || '').trim().toLowerCase();
               if (!cleanEmail || target !== cleanEmail) return;
               const notifsEnabled = dataRef.current?.settings?.notifications_enabled !== false;
               const synthetic = {
                   id: `wb_inv_${payload.boardId}_${Date.now()}`,
                   user_email: cleanEmail,
                   title: 'Invitation Atelier',
                   message: payload.message || `${payload.senderEmail || 'Un collaborateur'} vous a invité sur "${payload.boardTitle || 'Atelier'}".`,
                   type: 'whiteboard_share',
                   link: payload.link || `?module=whiteboard&id=${payload.boardId}`,
                   is_read: false,
                   created_at: new Date().toISOString(),
               };
               setData(prev => {
                   const cur = prev.notifications || [];
                   const recentlyAdded = cur.some(n =>
                       n.type === 'whiteboard_share' &&
                       n.link === synthetic.link &&
                       Math.abs(Date.now() - new Date(n.created_at || 0).getTime()) < 10000
                   );
                   if (recentlyAdded) return prev;
                   return { ...prev, notifications: [synthetic, ...cur] };
               });
               if (notifsEnabled) {
                   setLiveNotifToast(synthetic);
                   try { audioRef.current.currentTime = 0; audioRef.current.play().catch(() => {}); } catch(e) {}
               }
           })
           .subscribe();

       // Cleanup subscriptions
       return () => {
           supabase.removeChannel(channel);
           supabase.removeChannel(presenceChannel);
           supabase.removeChannel(whiteboardCollabChannel);
       };
 }, [session?.user?.id, session?.user?.email]);

 useEffect(() => {
   if (!liveNotifToast) return;
   const t = setTimeout(() => setLiveNotifToast(null), 8000);
   return () => clearTimeout(t);
 }, [liveNotifToast]);

 // --- GREFFE : ÉCOUTEUR TEMPS RÉEL CALENDRIER (SÉCURITÉ & DISPARITION INSTANTANÉE) ---
 useEffect(() => {
   if (!session || !session.user) return;
   const userEmail = session.user.email?.toLowerCase() || '';
   const userId = session.user.id;

   const calendarChannel = supabase.channel('calendar-sync-master', { config: { broadcast: { self: false } } })
     .on('broadcast', { event: 'calendar_uninvite' }, ({ payload }) => {
       if (!payload) return;
       const removed = (payload.removedEmails || []).map(e => String(e).toLowerCase());
       if (removed.includes(userEmail)) {
         const targetIds = (payload.eventIds || [payload.eventId]).filter(Boolean).map(String);
         setData(prev => ({
           ...prev,
           all_participants: (prev.all_participants || []).filter(p => !(targetIds.includes(String(p.event_id)) && p?.user_email?.toLowerCase() === userEmail)),
           calendar_events: (prev.calendar_events || []).filter(e => !targetIds.includes(String(e.id)))
         }));
       }
     })
     .on('postgres_changes', { event: '*', schema: 'public', table: 'calendar_events' }, (payload) => {
       setData(prev => {
         let currentEvts = [...(prev.calendar_events || [])];
         let nextAllParts = [...(prev.all_participants || [])];
         if (payload.eventType === 'INSERT') {
             const isForMe = payload.new.user_id === userId || hasInvitedEmail(payload.new.invited_email, userEmail);
             if (isForMe && !currentEvts.some(e => String(e.id) === String(payload.new.id))) {
                 const parts = nextAllParts.filter(p => String(p.event_id) === String(payload.new.id) && hasInvitedEmail(payload.new.invited_email, p?.user_email));
                 const myPart = parts.find(p => p?.user_email?.toLowerCase() === userEmail);
                 const computedMyStatus = myPart ? myPart.status : (payload.new.user_id === userId ? 'accepted' : 'pending');
                 currentEvts.push({ ...payload.new, participants: parts, my_status: computedMyStatus });
             }
         } 
         else if (payload.eventType === 'UPDATE') {
             const lastUpdate = recentUpdatesRef.current?.[payload.new.id] || 0;
             if (Date.now() - lastUpdate < 3000) return { ...prev }; // Ignorer les updates de la BDD si on vient juste de modifier (anti rubber-banding)

             const isOwner = payload.new.user_id === userId;
             const isInvited = hasInvitedEmail(payload.new.invited_email, userEmail);
             
             if (isOwner || isInvited) {
               const idx = currentEvts.findIndex(e => String(e.id) === String(payload.new.id));
               const existingEv = idx !== -1 ? currentEvts[idx] : null;
               const cachedParts = nextAllParts.filter(p => String(p.event_id) === String(payload.new.id));
               const rawParts = Array.isArray(existingEv?.participants) ? existingEv.participants : cachedParts;
               const parts = rawParts.filter(p => hasInvitedEmail(payload.new.invited_email, p?.user_email));
               const myPart = parts.find(p => p?.user_email?.toLowerCase() === userEmail);
               const computedMyStatus = myPart ? myPart.status : (isOwner ? 'accepted' : (existingEv?.my_status || 'pending'));
               
               if (idx !== -1) {
                   currentEvts[idx] = { ...payload.new, participants: parts, my_status: computedMyStatus };
               } else {
                   currentEvts.push({ ...payload.new, participants: parts, my_status: computedMyStatus });
               }
             } else {
               // Si je suis retiré ou que je n'ai plus accès, suppression locale immédiate
               currentEvts = currentEvts.filter(e => String(e.id) !== String(payload.new.id));
               nextAllParts = nextAllParts.filter(p => !(String(p.event_id) === String(payload.new.id) && p?.user_email?.toLowerCase() === userEmail));
             }
         } 
         else if (payload.eventType === 'DELETE') {
           currentEvts = currentEvts.filter(e => String(e.id) !== String(payload.old?.id));
           nextAllParts = nextAllParts.filter(p => String(p.event_id) !== String(payload.old?.id));
         }
         return { ...prev, all_participants: nextAllParts, calendar_events: currentEvts };
       });
     })
     // ÉCOUTE DES RÉPONSES POUR LA DISPARITION INSTANTANÉE DE L'INVITÉ
     .on('postgres_changes', { event: '*', schema: 'public', table: 'event_participants' }, async (payload) => {
        const targetEventId = payload.new?.event_id || payload.old?.event_id;
        const newEmail = payload.new?.user_email?.toLowerCase();
        const oldEmail = payload.old?.user_email?.toLowerCase();

        setData(prev => {
            let nextAllParts = [...(prev.all_participants || [])];
            if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
                const idx = nextAllParts.findIndex(p => String(p.event_id) === String(targetEventId) && p?.user_email?.toLowerCase() === newEmail);
                if (idx !== -1) nextAllParts[idx] = payload.new; else if (payload.new) nextAllParts.push(payload.new);
            } else if (payload.eventType === 'DELETE') {
                nextAllParts = nextAllParts.filter(p => {
                    if (payload.old?.id !== undefined && String(p.id) === String(payload.old.id)) return false;
                    if (oldEmail && String(p.event_id) === String(targetEventId) && p?.user_email?.toLowerCase() === oldEmail) return false;
                    return true;
                });
            }

            const existingEvts = prev.calendar_events || [];

            return {
                ...prev,
                all_participants: nextAllParts,
                calendar_events: existingEvts.map(ev => {
                    if (targetEventId && String(ev.id) !== String(targetEventId) && payload.eventType !== 'DELETE') return ev;
                    
                    let newParts = [...(ev.participants || [])];
                    if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
                        if (String(ev.id) !== String(targetEventId)) return ev;
                        const pIdx = newParts.findIndex(p => p?.user_email?.toLowerCase() === newEmail);
                        if (pIdx !== -1) newParts[pIdx] = payload.new; else if (payload.new) newParts.push(payload.new);
                    } else if (payload.eventType === 'DELETE') {
                        newParts = newParts.filter(p => {
                            if (payload.old?.id !== undefined && String(p.id) === String(payload.old.id)) return false;
                            if (oldEmail && p?.user_email?.toLowerCase() === oldEmail) return false;
                            return true;
                        });
                    }

                    const myPart = newParts.find(p => p?.user_email?.toLowerCase() === userEmail);
                    return { 
                        ...ev, 
                        participants: newParts, 
                        my_status: myPart ? myPart.status : (ev.user_id === userId ? 'accepted' : (ev.my_status === 'declined' ? 'declined' : 'pending'))
                    };
                })
                // LE .FILTER A ÉTÉ RETIRÉ ICI POUR GARDER EN MÉMOIRE LES REFUS
            };
        });

        // Si une invitation arrive pour un événement absent localement (ex: invité ajouté sur un événement existant)
        if ((payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') && targetEventId && newEmail === userEmail) {
            const [{ data: evRow }, { data: partRows }] = await Promise.all([
                supabase.from('calendar_events').select('*').eq('id', targetEventId).maybeSingle(),
                supabase.from('event_participants').select('*').eq('event_id', targetEventId)
            ]);
            if (evRow && (evRow.user_id === userId || hasInvitedEmail(evRow.invited_email, userEmail))) {
                const parts = partRows || [];
                const myPart = parts.find(p => p?.user_email?.toLowerCase() === userEmail);
                setData(prev => {
                    if ((prev.calendar_events || []).some(e => String(e.id) === String(evRow.id))) return prev;
                    return {
                        ...prev,
                        all_participants: [...(prev.all_participants || []).filter(p => String(p.event_id) !== String(evRow.id)), ...parts],
                        calendar_events: [...(prev.calendar_events || []), { ...evRow, participants: parts, my_status: myPart ? myPart.status : 'pending' }]
                    };
                });
            }
        }
     })
     .subscribe();

   return () => { supabase.removeChannel(calendarChannel); };
 }, [session]);

 const resyncJournalState = async () => {
    try {
        const [foldersRes, pagesRes, sharesRes, favsRes] = await Promise.all([
            supabase.from('journal_folders').select('*'),
            supabase.from('journal_pages').select('*'),
            supabase.from('journal_shares').select('*'),
            supabase.from('journal_favorites').select('*')
        ]);
        setData(prev => ({
            ...prev,
            ...(foldersRes.data ? { journal_folders: foldersRes.data } : {}),
            ...(pagesRes.data ? { journal_pages: pagesRes.data } : {}),
            ...(sharesRes.data ? { journal_shares: sharesRes.data } : {}),
            ...(favsRes.data ? { journal_favorites: favsRes.data } : {})
        }));
    } catch (err) {
        console.error('Erreur resync Carnet:', err);
    }
 };

 const broadcastJournalSync = async (payload = {}) => {
    try {
        await journalChannelRef.current?.send({
            type: 'broadcast',
            event: 'journal_sync',
            payload
        });
    } catch (err) {
        console.error('Erreur broadcast Carnet:', err);
    }
 };

 const applyJournalPatch = (updater) => {
    setData(prev => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        return next || prev;
    });
 };

 // --- GREFFE : ÉCOUTEUR TEMPS RÉEL JOURNAL (COLLABORATION) ---
 useEffect(() => {
    if (!session || !session.user) return;
    const userId = session.user.id || dataRef.current?.profile?.id || null;
    const userEmail = normalizeEmail(session.user.email || dataRef.current?.profile?.email || '');

    const journalChannel = supabase.channel('journal-sync-master', { config: { broadcast: { ack: false, self: false } } })
        .on('broadcast', { event: 'journal_sync' }, ({ payload }) => {
            if (payload?.deletedFolderIds?.length || payload?.deletedPageIds?.length) {
                const delFolderSet = new Set((payload.deletedFolderIds || []).map(String));
                const delPageSet = new Set((payload.deletedPageIds || []).map(String));
                setData(prev => ({
                    ...prev,
                    journal_folders: (prev.journal_folders || []).filter(f => !delFolderSet.has(String(f.id))),
                    journal_pages: (prev.journal_pages || []).filter(
                        p => !delFolderSet.has(String(p.folder_id)) && !delPageSet.has(String(p.id))
                    ),
                    journal_shares: (prev.journal_shares || []).filter(s => !delFolderSet.has(String(s.folder_id))),
                    journal_favorites: (prev.journal_favorites || []).filter(fav => !delPageSet.has(String(fav.page_id))),
                }));
            } else if (payload?.kind === 'share_removed' && (payload?.removedShareId || (payload?.folderId && payload?.removedEmail))) {
                const targetEmailLower = String(payload.removedEmail || '').trim().toLowerCase();
                setData(prev => ({
                    ...prev,
                    journal_shares: (prev.journal_shares || []).filter(
                        s =>
                            String(s.id) !== String(payload.removedShareId) &&
                            !(targetEmailLower && String(s.folder_id) === String(payload.folderId) && s.user_email?.trim().toLowerCase() === targetEmailLower)
                    ),
                }));
            }
            resyncJournalState();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'journal_pages' }, (payload) => {
            setData(prev => {
                let currentPages = [...prev.journal_pages];
                let currentFavs = [...(prev.journal_favorites || [])];
                if (payload.eventType === 'INSERT') {
                    if (!currentPages.some(p => String(p.id) === String(payload.new.id))) currentPages.push(payload.new);
                } else if (payload.eventType === 'UPDATE') {
                    const idx = currentPages.findIndex(p => String(p.id) === String(payload.new.id));
                    if (idx !== -1) currentPages[idx] = payload.new;
                    else currentPages.push(payload.new);
                } else if (payload.eventType === 'DELETE' && payload.old?.id !== undefined) {
                    const delIdStr = String(payload.old.id);
                    currentPages = currentPages.filter(p => String(p.id) !== delIdStr);
                    currentFavs = currentFavs.filter(fav => String(fav.page_id) !== delIdStr);
                    try {
                        const bc = new BroadcastChannel('app-sync');
                        bc.postMessage({ type: 'journal_page_deleted', id: payload.old.id });
                        bc.close();
                    } catch {
                        // ignore
                    }
                }
                return { ...prev, journal_pages: currentPages, journal_favorites: currentFavs };
            });
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'journal_folders' }, (payload) => {
            setData(prev => {
                let currentFolders = [...prev.journal_folders];
                let currentPages = [...(prev.journal_pages || [])];
                let currentShares = [...(prev.journal_shares || [])];
                let currentFavs = [...(prev.journal_favorites || [])];
                if (payload.eventType === 'INSERT') {
                    if (!currentFolders.some(f => String(f.id) === String(payload.new.id))) currentFolders.push(payload.new);
                } else if (payload.eventType === 'UPDATE') {
                    const idx = currentFolders.findIndex(f => String(f.id) === String(payload.new.id));
                    if (idx !== -1) currentFolders[idx] = payload.new;
                    else currentFolders.push(payload.new);
                } else if (payload.eventType === 'DELETE' && payload.old?.id !== undefined) {
                    const delIds = getDescendantFolderIds(payload.old.id, currentFolders);
                    const delFolderSet = new Set(delIds.map(String));
                    const removedPageIds = new Set(
                        currentPages.filter(p => delFolderSet.has(String(p.folder_id))).map(p => String(p.id))
                    );
                    currentFolders = currentFolders.filter(f => !delFolderSet.has(String(f.id)));
                    currentPages = currentPages.filter(p => !delFolderSet.has(String(p.folder_id)));
                    currentShares = currentShares.filter(s => !delFolderSet.has(String(s.folder_id)));
                    currentFavs = currentFavs.filter(fav => !removedPageIds.has(String(fav.page_id)));
                    try {
                        const bc = new BroadcastChannel('app-sync');
                        bc.postMessage({ type: 'journal_folder_deleted', id: payload.old.id, descendantIds: delIds });
                        bc.close();
                    } catch {
                        // ignore
                    }
                }
                return {
                    ...prev,
                    journal_folders: currentFolders,
                    journal_pages: currentPages,
                    journal_shares: currentShares,
                    journal_favorites: currentFavs,
                };
            });
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'journal_shares' }, async () => {
            await resyncJournalState();
        })
        // --- NOUVEAU : TEMPS RÉEL FAVORIS PERSONNELS ---
        .on('postgres_changes', { event: '*', schema: 'public', table: 'journal_favorites' }, (payload) => {
            setData(prev => {
                let currentFavs = [...(prev.journal_favorites || [])];
                if (payload.eventType === 'INSERT') {
                    if (!currentFavs.some(f => String(f.id) === String(payload.new.id))) currentFavs.push(payload.new);
                } else if (payload.eventType === 'DELETE') {
                    currentFavs = currentFavs.filter(f => String(f.id) !== String(payload.old.id));
                }
                return { ...prev, journal_favorites: currentFavs };
            });
        })
        .subscribe();

    journalChannelRef.current = journalChannel;

    // --- NOUVEAU: COUTEUR GLOBAL BUDGET AVEC BROADCAST ---
    const budgetChannel = supabase.channel('budget-sync-master', { config: { broadcast: { ack: true, self: false } } })
        .on('broadcast', { event: 'custom_sync' }, (payload) => {
            console.log("Broadcast reu:", payload);
            const { table, accountId } = payload.payload;
            
            setTimeout(async () => {
                if (['project_shares', 'projects'].includes(table)) {
                  const [projRes, projSharesRes] = await Promise.all([
                      supabase.from('projects').select('*'),
                      supabase.from('project_shares').select('*')
                  ]);
                  if (projRes.data && projSharesRes.data) {
                      const uid = session?.user?.id || dataRef.current?.profile?.id || null;
                      const email = normalizeEmail(session?.user?.email || dataRef.current?.profile?.email);
                      const mappedProjectsSync = projRes.data
                        .map(p => ({ id: p.id, title: p.title, description: p.description, status: p.status, priority: p.priority, deadline: p.deadline, progress: p.progress, cost: p.cost, linkedAccountId: p.linked_account_id, objectives: p.objectives || [], notes: p.internal_notes || '', user_id: p.user_id }))
                        .filter(p => hasProjectAccess({ project: p, currentUserId: uid, currentEmail: email, projectShares: projSharesRes.data }));
                        setData(prev => ({ ...prev, projects: mappedProjectsSync, project_shares: projSharesRes.data }));
                  }
              }
              if (['todo_list_shares', 'todo_lists', 'todos'].includes(table)) {
                     const [listsRes, sharesRes, todosRes] = await Promise.all([
                         supabase.from('todo_lists').select('*'),
                         supabase.from('todo_list_shares').select('*'),
                         supabase.from('todos').select('*')
                     ]);
                     if (listsRes.data && sharesRes.data && todosRes.data) {
                         const cleaned = buildCleanTodoState({
                             todos: todosRes.data,
                             todoLists: listsRes.data,
                             todoListShares: sharesRes.data,
                             currentUserId: userId,
                             currentEmail: userEmail,
                         });
                         setData(prev => ({ ...prev, ...cleaned }));
                     }
                }
                else if (table === 'account_shares') {
                     const [accRes, shareRes, txRes, recRes, schedRes] = await Promise.all([
                         supabase.from('accounts').select('*'),
                         supabase.from('account_shares').select('*'),
                         supabase.from('transactions').select('*').limit(10000),
                         supabase.from('recurring').select('*'),
                         supabase.from('scheduled').select('*')
                     ]);
                     if (accRes.data && shareRes.data) {
                         setData(prev => resyncBudgetAccountsPayload(
                             prev, accRes.data, shareRes.data, txRes.data, recRes.data, schedRes.data,
                             session?.user?.id || prev?.profile?.id || null,
                             session?.user?.email || prev?.profile?.email || ''
                         ));
                     }
                }
                else if (accountId && dataRef.current?.budget?.accounts?.some(a => String(a.id) === String(accountId))) {
                    const { data: newData } = await supabase.from(table).select('*').eq('account_id', accountId);
                    if (newData) {
                        setData(prev => {
                            const mapped = newData.map(i => {
                                if (table === 'recurring') {
                                    return { ...i, accountId: i.account_id, targetAccountId: i.target_account_id, nextDueDate: i.next_due_date, dayOfMonth: i.day_of_month, endDate: i.end_date };
                                }
                                if (table === 'scheduled') {
                                    return { ...i, accountId: i.account_id, targetAccountId: i.target_account_id };
                                }
                                return { ...i, accountId: i.account_id };
                            });
                            const mappedIds = new Set(mapped.map(m => String(m.id)));
                            const other = (prev.budget[table] || []).filter(item =>
                                String(item.account_id) !== String(accountId) &&
                                String(item.accountId) !== String(accountId) &&
                                !mappedIds.has(String(item.id))
                            );
                            if (table === 'transactions') return { ...prev, budget: { ...prev.budget, [table]: [...other, ...mapped].sort((a,b) => new Date(b.date) - new Date(a.date)) } };
                            return { ...prev, budget: { ...prev.budget, [table]: [...other, ...mapped] } };
                        });
                    }
                }
            }, 1000);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, (payload) => {
            setData(prev => {
                const validAccIds = new Set((prev.budget?.accounts || []).map(a => String(a.id)));
                let currentTransactions = [...(prev.budget?.transactions || [])];
                if (payload.eventType === 'INSERT') {
                    if (!validAccIds.has(String(payload.new.account_id))) return prev;
                    if (!currentTransactions.some(t => String(t.id) === String(payload.new.id))) currentTransactions.push({ ...payload.new, accountId: payload.new.account_id });
                } else if (payload.eventType === 'UPDATE') {
                    if (!validAccIds.has(String(payload.new.account_id))) {
                        currentTransactions = currentTransactions.filter(t => String(t.id) !== String(payload.new.id));
                        return { ...prev, budget: { ...prev.budget, transactions: currentTransactions } };
                    }
                    const idx = currentTransactions.findIndex(t => String(t.id) === String(payload.new.id));
                    if (idx !== -1) currentTransactions[idx] = { ...payload.new, accountId: payload.new.account_id };
                    else currentTransactions.push({ ...payload.new, accountId: payload.new.account_id });
                } else if (payload.eventType === 'DELETE') {
                    currentTransactions = currentTransactions.filter(t => String(t.id) !== String(payload.old.id));
                }
                currentTransactions.sort((a, b) => new Date(b.date) - new Date(a.date));
                return { ...prev, budget: { ...prev.budget, transactions: currentTransactions } };
            });
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'recurring' }, (payload) => {
            setData(prev => {
                const validAccIds = new Set((prev.budget?.accounts || []).map(a => String(a.id)));
                let currentRec = [...(prev.budget?.recurring || [])];
                const mapRec = (r) => ({
                    ...r,
                    accountId: r.account_id,
                    targetAccountId: r.target_account_id,
                    nextDueDate: r.next_due_date,
                    dayOfMonth: r.day_of_month,
                    endDate: r.end_date,
                });
                if (payload.eventType === 'INSERT') {
                    if (!validAccIds.has(String(payload.new.account_id))) return prev;
                    if (!currentRec.some(r => String(r.id) === String(payload.new.id))) currentRec.push(mapRec(payload.new));
                } else if (payload.eventType === 'UPDATE') {
                    if (!validAccIds.has(String(payload.new.account_id))) {
                        currentRec = currentRec.filter(r => String(r.id) !== String(payload.new.id));
                        return { ...prev, budget: { ...prev.budget, recurring: currentRec } };
                    }
                    const idx = currentRec.findIndex(r => String(r.id) === String(payload.new.id));
                    if (idx !== -1) currentRec[idx] = mapRec(payload.new);
                    else currentRec.push(mapRec(payload.new));
                } else if (payload.eventType === 'DELETE') {
                    currentRec = currentRec.filter(r => String(r.id) !== String(payload.old.id));
                }
                return { ...prev, budget: { ...prev.budget, recurring: currentRec } };
            });
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'scheduled' }, (payload) => {
            setData(prev => {
                const validAccIds = new Set((prev.budget?.accounts || []).map(a => String(a.id)));
                let currentSched = [...(prev.budget?.scheduled || [])];
                const mapSched = (s) => ({
                    ...s,
                    accountId: s.account_id,
                    targetAccountId: s.target_account_id,
                });
                if (payload.eventType === 'INSERT') {
                    if (!validAccIds.has(String(payload.new.account_id))) return prev;
                    if (!currentSched.some(s => String(s.id) === String(payload.new.id))) currentSched.push(mapSched(payload.new));
                } else if (payload.eventType === 'UPDATE') {
                    if (!validAccIds.has(String(payload.new.account_id))) {
                        currentSched = currentSched.filter(s => String(s.id) !== String(payload.new.id));
                        return { ...prev, budget: { ...prev.budget, scheduled: currentSched } };
                    }
                    const idx = currentSched.findIndex(s => String(s.id) === String(payload.new.id));
                    if (idx !== -1) currentSched[idx] = mapSched(payload.new);
                    else currentSched.push(mapSched(payload.new));
                } else if (payload.eventType === 'DELETE') {
                    currentSched = currentSched.filter(s => String(s.id) !== String(payload.old.id));
                }
                return { ...prev, budget: { ...prev.budget, scheduled: currentSched } };
            });
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'todo_list_shares' }, async (payload) => {
              if (payload.eventType === 'INSERT') {
                  // Fetch the missing list and its tasks
                  const { data: listData } = await supabase.from('todo_lists').select('*').eq('id', payload.new.list_id).single();
                  const { data: todosData } = await supabase.from('todos').select('*').eq('list_id', payload.new.list_id);
                  
                  setData(prev => {
                      let currentShares = [...(prev.todo_list_shares || [])];
                      if (!currentShares.some(s => String(s.id) === String(payload.new.id))) currentShares.push(payload.new);
                      
                      let currentLists = [...(prev.todoLists || [])];
                      if (listData && !currentLists.some(l => String(l.id) === String(listData.id))) currentLists.push(listData);
                      
                      let currentTodos = [...(prev.todos || [])];
                      if (todosData) {
                          todosData.forEach(td => {
                              if (!currentTodos.some(t => String(t.id) === String(td.id))) currentTodos.push(td);
                          });
                      }
                      
                      const cleaned = buildCleanTodoState({
                          todos: currentTodos,
                          todoLists: currentLists,
                          todoListShares: currentShares,
                          currentUserId: userId,
                          currentEmail: userEmail,
                      });
                      return { ...prev, ...cleaned };
                  });
              } else if (payload.eventType === 'DELETE') {
                  if (payload.old?.id !== undefined) {
                      setData(prev => {
                          const nextShares = (prev.todo_list_shares || []).filter(s => String(s.id) !== String(payload.old.id));
                          const cleaned = buildCleanTodoState({
                              todos: prev.todos || [],
                              todoLists: prev.todoLists || [],
                              todoListShares: nextShares,
                              currentUserId: userId,
                              currentEmail: userEmail,
                          });
                          return { ...prev, ...cleaned };
                      });
                  }
                  const [listsRes, sharesRes, todosRes] = await Promise.all([
                      supabase.from('todo_lists').select('*'),
                      supabase.from('todo_list_shares').select('*'),
                      supabase.from('todos').select('*')
                  ]);
                  if (listsRes.data && sharesRes.data && todosRes.data) {
                      const cleaned = buildCleanTodoState({
                          todos: todosRes.data,
                          todoLists: listsRes.data,
                          todoListShares: sharesRes.data,
                          currentUserId: userId,
                          currentEmail: userEmail,
                      });
                      setData(prev => ({ ...prev, ...cleaned }));
                  }
              }
          })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'todo_lists' }, (payload) => {
              setData(prev => {
                  let currentLists = [...(prev.todoLists || [])];
                  let currentTodos = [...(prev.todos || [])];
                  let currentShares = [...(prev.todo_list_shares || [])];
                  if (payload.eventType === 'INSERT') {
                      if (!currentLists.some(l => String(l.id) === String(payload.new.id))) currentLists.push(payload.new);
                  } else if (payload.eventType === 'UPDATE') {
                      const idx = currentLists.findIndex(l => String(l.id) === String(payload.new.id));
                      if (idx !== -1) currentLists[idx] = payload.new;
                      else currentLists.push(payload.new);
                  } else if (payload.eventType === 'DELETE' && payload.old?.id !== undefined) {
                      const delIdStr = String(payload.old.id);
                      currentLists = currentLists.filter(l => String(l.id) !== delIdStr);
                      currentTodos = currentTodos.filter(t => String(t.listId || t.list_id || 'default') !== delIdStr);
                      currentShares = currentShares.filter(s => String(s.list_id) !== delIdStr);
                  }
                  const cleaned = buildCleanTodoState({
                      todos: currentTodos,
                      todoLists: currentLists,
                      todoListShares: currentShares,
                      currentUserId: userId,
                      currentEmail: userEmail,
                  });
                  return { ...prev, ...cleaned };
              });
          })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'todos' }, (payload) => {
            if (payload.eventType === 'DELETE') {
                // BUG SUPABASE FIX: Les UPDATE peuvent envoyer un faux DELETE à cause du EXISTS dans RLS
                supabase.from('todos').select('*').eq('id', payload.old.id).single().then(({ data: existingTodo }) => {
                    setData(prev => {
                        let currentTodos = [...(prev.todos || [])];
                        if (existingTodo && hasTodoAccess({
                            todo: existingTodo,
                            todoLists: prev.todoLists || [],
                            todoListShares: prev.todo_list_shares || [],
                            currentUserId: userId,
                            currentEmail: userEmail,
                        })) {
                            const idx = currentTodos.findIndex(t => String(t.id) === String(existingTodo.id));
                            if (idx !== -1) currentTodos[idx] = existingTodo;
                            else currentTodos.push(existingTodo);
                            return { ...prev, todos: currentTodos };
                        }
                        return { ...prev, todos: currentTodos.filter(t => String(t.id) !== String(payload.old.id)) };
                    });
                });
            } else {
                setData(prev => {
                    let currentTodos = [...(prev.todos || [])];
                    const canAccess = hasTodoAccess({
                        todo: payload.new,
                        todoLists: prev.todoLists || [],
                        todoListShares: prev.todo_list_shares || [],
                        currentUserId: userId,
                        currentEmail: userEmail,
                    });
                    if (!canAccess) {
                        return { ...prev, todos: currentTodos.filter(t => String(t.id) !== String(payload.new.id)) };
                    }
                    if (payload.eventType === 'INSERT') {
                        if (!currentTodos.some(t => String(t.id) === String(payload.new.id))) currentTodos.push(payload.new);
                    } else if (payload.eventType === 'UPDATE') {
                        const idx = currentTodos.findIndex(t => String(t.id) === String(payload.new.id));
                        if (idx !== -1) currentTodos[idx] = payload.new;
                        else currentTodos.push(payload.new);
                    }
                    return { ...prev, todos: currentTodos };
                });
            }
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'account_shares' }, async (payload) => {
            setData(prev => {
                let currentShares = [...(prev.account_shares || [])];
                if (payload.eventType === 'INSERT') {
                    if (!currentShares.some(s => String(s.id) === String(payload.new.id))) currentShares.push(payload.new);
                } else if (payload.eventType === 'DELETE' && payload.old?.id !== undefined) {
                    currentShares = currentShares.filter(s => String(s.id) !== String(payload.old.id));
                }
                return { ...prev, account_shares: currentShares };
            });
            // Resynchroniser les comptes et flux financiers accessibles pour exclure immédiatement tout compte révoqué
            const [accRes, shareRes, txRes, recRes, schedRes] = await Promise.all([
                supabase.from('accounts').select('*'),
                supabase.from('account_shares').select('*'),
                supabase.from('transactions').select('*').limit(10000),
                supabase.from('recurring').select('*'),
                supabase.from('scheduled').select('*'),
            ]);
            if (accRes.data && shareRes.data) {
                setData(prev => resyncBudgetAccountsPayload(
                    prev, accRes.data, shareRes.data, txRes.data, recRes.data, schedRes.data,
                    session?.user?.id || prev?.profile?.id || null,
                    session?.user?.email || prev?.profile?.email || ''
                ));
            }
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'accounts' }, async () => {
            const [accRes, shareRes, txRes, recRes, schedRes] = await Promise.all([
                supabase.from('accounts').select('*'),
                supabase.from('account_shares').select('*'),
                supabase.from('transactions').select('*').limit(10000),
                supabase.from('recurring').select('*'),
                supabase.from('scheduled').select('*'),
            ]);
            if (accRes.data && shareRes.data) {
                setData(prev => resyncBudgetAccountsPayload(
                    prev, accRes.data, shareRes.data, txRes.data, recRes.data, schedRes.data,
                    session?.user?.id || prev?.profile?.id || null,
                    session?.user?.email || prev?.profile?.email || ''
                ));
            }
        })
        .subscribe();
    
    const ventureChannel = supabase.channel('app-ventures')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'venture_shares' }, async () => {
            const [venRes, shareRes] = await Promise.all([
                supabase.from('ventures').select('*'),
                supabase.from('venture_shares').select('*')
            ]);
            if (venRes.data && shareRes.data) {
                setData(prev => ({ ...prev, ventures: venRes.data, venture_shares: shareRes.data }));
            }
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'ventures' }, async (payload) => {
            if (payload.eventType === 'DELETE' && payload.old?.id !== undefined) {
                const delIdStr = String(payload.old.id);
                setData(prev => ({
                    ...prev,
                    ventures: (prev.ventures || []).filter(v => String(v.id) !== delIdStr),
                    venture_shares: (prev.venture_shares || []).filter(s => String(s.venture_id) !== delIdStr),
                }));
            }
            const { data: venData } = await supabase.from('ventures').select('*');
            if (venData) setData(prev => ({ ...prev, ventures: venData }));
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'project_shares' }, async () => {
            await resyncProjectsState();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, async () => {
            await resyncProjectsState();
        })
        .subscribe();

    budgetChannelRef.current = budgetChannel;

    return () => { 
        journalChannelRef.current = null;
        supabase.removeChannel(journalChannel); 
        supabase.removeChannel(budgetChannel);
        supabase.removeChannel(ventureChannel);
    };
 }, [session]);

 // --- NOUVEAU : MOTEUR DE THÈME DYNAMIQUE (CORRIGÉ POUR ÉVITER LES CONFLITS) ---
 useEffect(() => {
   const colorKey = data.settings?.accentColor || 'mono';
   
   if (colorKey === 'blue') {
       const existingStyle = document.getElementById('dynamic-theme-style');
       if (existingStyle) existingStyle.remove();
       return;
   }

   const theme = THEME_COLORS[colorKey];
   if (!theme) return;

   // MODIFICATION CRITIQUE : On ne surcharge QUE les éléments principaux (Boutons, Liens actifs).
   // On NE TOUCHE PAS aux teintes claires (50, 100, 200) ni aux textes secondaires pour ne pas casser le calendrier.
   const css = colorKey === 'mono' ? `
     .dark .bg-blue-600 { background-color: #ffffff !important; color: #09090b !important; }
     .dark .hover\\:bg-blue-700:hover { background-color: #e4e4e7 !important; color: #09090b !important; }
     .dark .text-blue-600 { color: #ffffff !important; }
     .focus\\:border-blue-500:focus { border-color: #71717a !important; }
     .ring-blue-500 { --tw-ring-color: #71717a !important; }
   ` : `
     .bg-blue-600 { background-color: ${theme.primary} !important; }
     .hover\\:bg-blue-700:hover { background-color: ${theme.hover} !important; }
     .text-blue-600 { color: ${theme.text} !important; }
     
     .focus\\:border-blue-500:focus { border-color: ${theme.textLight} !important; }
     .ring-blue-500 { --tw-ring-color: ${theme.textLight} !important; }
   `;

   let style = document.getElementById('dynamic-theme-style');
   if (!style) {
       style = document.createElement('style');
       style.id = 'dynamic-theme-style';
       document.head.appendChild(style);
   }
   style.innerHTML = css;

 }, [data.settings?.accentColor]);

 // --- UTILS ---
 const parseLocalDate = (dateStr) => {
   if (!dateStr) return new Date();
   try {
       const d = new Date(dateStr);
       return new Date(d.getFullYear(), d.getMonth(), d.getDate());
   } catch(e) { return new Date(); }
 };

 // --- CORRECTION DU BUG DE DATE (+6H PRÉSERVÉ) ---
 const isDatePastOrToday = (dateStr) => {
      if (!dateStr) return false;
      const today = new Date();
      today.setHours(0,0,0,0);
      
      const d = new Date(dateStr);
      d.setHours(d.getHours() + 6);

      const checkDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      checkDate.setHours(0,0,0,0);
      
      return checkDate <= today;
 };

 // --- BATCH SAVE ---
 const upsertInBatches = async (table, items, batchSize = 50, mapFunction) => {
   if (!items || items.length === 0) return;
   const validItems = items.filter(i => i && i.id);
   const mappedItems = validItems.map(mapFunction);
   for (let i = 0; i < mappedItems.length; i += batchSize) {
     const batch = mappedItems.slice(i, i + batchSize);
     await supabase.from(table).upsert(batch);
   }
 };

 const toggleTheme = () => {
   const newTheme = data.settings?.theme === 'dark' ? 'light' : 'dark';
   const nextSettings = { ...(data.settings || {}), theme: newTheme };
   const newData = {
     ...data,
     settings: nextSettings,
     profile: { ...(data.profile || {}), settings: { ...(data.profile?.settings || {}), theme: newTheme } },
   };
   setData(newData);
   localStorage.setItem('freelanceCockpitTheme', newTheme);
   if (newTheme === 'dark') document.documentElement.classList.add('dark'); else document.documentElement.classList.remove('dark');
   updateData(newData); 
 };

 useEffect(() => {
   const theme = data.settings?.theme || 'light';
   if (theme === 'dark') document.documentElement.classList.add('dark'); else document.documentElement.classList.remove('dark');
   localStorage.setItem('freelanceCockpitTheme', theme);
 }, [data.settings?.theme]);

 useEffect(() => {
   supabase.auth.getSession().then(({ data: { session: initialSess } }) => {
     if (initialSess) wasAuthenticatedRef.current = true;
     setSession(initialSess);
     if (initialSess) initDataLoad(initialSess.user.id); else setLoading(false);
   });
   const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSess) => {
     if (nextSess) {
       if (event === 'SIGNED_IN' && !wasAuthenticatedRef.current) {
         const nowMs = Date.now();
         lastActivityAtRef.current = nowMs;
         lastActivityWriteRef.current = nowMs;
         try { localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(nowMs)); } catch {}
       }
       wasAuthenticatedRef.current = true;
     } else {
       wasAuthenticatedRef.current = false;
     }
     setSession(nextSess);
     if (nextSess && !isLoaded.current) initDataLoad(nextSess.user.id); else if (!nextSess) setLoading(false);
   });
   return () => subscription.unsubscribe();
 }, []);

 // Synchronise le mode de stockage de session (fermeture navigateur) dès chargement des réglages
 useEffect(() => {
   if (!session || !loadSuccess.current) return;
   syncSessionStoragePreference(sessionSecurity.expireOnClose);
 }, [session, sessionSecurity.expireOnClose]);

 // Surveillance d'inactivité & déconnexion automatique (souris, clavier, tactile, veille/retour sur onglet)
 useEffect(() => {
   const idleMins = sessionSecurity.idleMinutes;
   if (!session || !loadSuccess.current || idleMins <= 0) {
     setIdleWarningSeconds(null);
     return undefined;
   }

   try {
     const rawTs = Number(localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY));
     if (Number.isFinite(rawTs) && rawTs > 0 && rawTs <= Date.now()) {
       lastActivityAtRef.current = rawTs;
     } else {
       const nowMs = Date.now();
       lastActivityAtRef.current = nowMs;
       localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(nowMs));
     }
   } catch {}

   const checkIdle = () => {
     if (idleLoggingOutRef.current) return;
     const res = evaluateIdleState({
       nowMs: Date.now(),
       lastActivityMs: lastActivityAtRef.current,
       idleMinutes: idleMins,
     });
     if (res.expired) {
       idleLoggingOutRef.current = true;
       setIdleWarningSeconds(null);
       performSafeLogout(supabase);
     } else if (res.warningActive) {
       setIdleWarningSeconds(res.remainingSeconds);
     } else {
       setIdleWarningSeconds((prev) => (prev !== null ? null : prev));
     }
   };

   const handleActivity = () => {
     if (idleLoggingOutRef.current) return;
     const nowMs = Date.now();
     lastActivityAtRef.current = nowMs;
     setIdleWarningSeconds((prev) => (prev !== null ? null : prev));
     if (nowMs - lastActivityWriteRef.current >= 3000) {
       lastActivityWriteRef.current = nowMs;
       try { localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(nowMs)); } catch {}
     }
   };

   const handleVisibilityOrFocus = () => {
     if (document.visibilityState === 'visible') {
       checkIdle();
     }
   };

   checkIdle();
   const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'pointerdown'];
   events.forEach((evt) => window.addEventListener(evt, handleActivity, { passive: true }));
   document.addEventListener('visibilitychange', handleVisibilityOrFocus);
   window.addEventListener('focus', checkIdle);
   const interval = setInterval(checkIdle, 1000);

   return () => {
     events.forEach((evt) => window.removeEventListener(evt, handleActivity));
     document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
     window.removeEventListener('focus', checkIdle);
     clearInterval(interval);
   };
 }, [session, sessionSecurity.idleMinutes]);

 // --- CHARGEMENT INITIAL (MOTEUR DE RATTRAPAGE ET +6H INTACTE) ---
 const initDataLoad = async (userId) => {
   if (isLoaded.current) return;
   isLoaded.current = true;
   setLoading(true);

   try {
     setLoadError(null);
     const { data: { user: currentUser }, error: authUserErr } = await supabase.auth.getUser();
     const userEmail = currentUser?.email;

     if (authUserErr || !userEmail) {
       isLoaded.current = false;
       loadSuccess.current = false;
       setLoadError(authUserErr?.message || 'Session non vérifiée auprès de Supabase.');
       setLoading(false);
       return;
     }

     // DATE AUJOURD'HUI FORMAT YYYY-MM-DD POUR LOGS
     const todayObj = new Date();
     const year = todayObj.getFullYear();
     const month = String(todayObj.getMonth() + 1).padStart(2, '0');
     const day = String(todayObj.getDate()).padStart(2, '0');
     const todayIsoDate = `${year}-${month}-${day}`;

     const results = await Promise.all([
       supabase.from('profiles').select('*').single(),
       supabase.from('todos').select('*'),
       supabase.from('notes').select('*'),
       supabase.from('projects').select('*'),
       supabase.from('accounts').select('*'),
       supabase.from('transactions').select('*').limit(10000), 
       supabase.from('recurring').select('*'),
       supabase.from('scheduled').select('*'),
       supabase.from('events').select('*'),
       supabase.from('planner_items').select('*'),
       supabase.from('safety_bases').select('*'),
       supabase.from('clients').select('*'),
       supabase.from('quotes').select('*'),
       supabase.from('invoices').select('*'),
       supabase.from('catalog_items').select('*'),
       supabase.from('ventures').select('*'),
       supabase.from('goals').select('*'),
       supabase.from('goal_milestones').select('*'),
       supabase.from('journal_folders').select('*'),
       supabase.from('journal_pages').select('*'),
       supabase.from('calendar_events')
        .select('*')
        .or(`user_id.eq.${userId},invited_email.ilike.%${userEmail}%`),
       supabase.from('todo_lists').select('*'),
       supabase.from('event_participants').select('*'),
       // AJOUT : CHARGEMENT DES HABITUDES ET DES LOGS DU JOUR
       supabase.from('habits').select('*'),
        supabase.from('habit_logs').select('*').eq('date', todayIsoDate),
        supabase.from('journal_shares').select('*'),
        supabase.from('journal_favorites').select('*'), // MODIFICATION ICI : On charge les favoris
        supabase.from('venture_analytics').select('*'), // --- NOUVEAU : Chargement des graphiques Workspace
        supabase.from('account_shares').select('*'),
          supabase.from('todo_list_shares').select('*'),
          supabase.from('project_shares').select('*'),
          supabase.from('venture_shares').select('*'),
          supabase.from('notifications').select('*').ilike('user_email', userEmail).order('created_at', { ascending: false })
        ]);

     const criticalFailure = results.find((res, idx) => {
       if (!res?.error) return false;
       const code = String(res.error.code || '');
       const msg = String(res.error.message || '').toLowerCase();
       if (idx === 0 && code === 'PGRST116') return false;
       if (idx < 21) return true;
       return Number(res.status) >= 500 || msg.includes('failed to fetch') || msg.includes('network');
     });

     if (criticalFailure) {
       throw new Error(criticalFailure.error?.message || 'Serveur Supabase temporairement indisponible');
     }

     const [
       { data: profile }, { data: todos }, { data: notes }, { data: projects },
       { data: accounts }, { data: transactions }, { data: recurring }, 
       { data: scheduled }, { data: events }, { data: plannerItems }, { data: safetyBases },
       { data: clients }, { data: quotes }, { data: invoices }, { data: catalog },
       { data: ventures }, { data: goals }, { data: goal_milestones },
       { data: journal_folders }, { data: journal_pages },
       { data: calendar_events },
       { data: todo_lists },
       { data: all_participants },
        // AJOUT : RÉCUPÉRATION HABITUDES & LOGS
        { data: habits },
        { data: daily_logs },
        { data: journal_shares },
        { data: journal_favorites }, // MODIFICATION ICI
        { data: venture_analytics }, // --- NOUVEAU
        { data: account_shares },
        { data: todo_list_shares },
        { data: project_shares },
        { data: venture_shares },
        { data: notifications }
        ] = results;

     let newDBTransactions = [];
     let updatedDBScheduled = [];
     let updatedDBRecurring = [];
     
     const validAccounts = filterAccessibleAccounts(accounts || [], account_shares || [], userId, userEmail);
     const defaultAccountId = validAccounts.length > 0 ? validAccounts[0].id : 'offline-account';
     const existingTransactions = transactions || [];

     const isDuplicate = (desc, amount, dateStr, accId = null) => {
         const targetDate = parseLocalDate(dateStr);
         const matchesRow = (t) => {
             const tDate = parseLocalDate(t.date);
             const descMatch = t.description === desc || (desc && t.description && t.description.endsWith(` : ${desc}`));
             const accMatch = !accId || String(t.account_id || t.accountId) === String(accId);
             return descMatch &&
                    accMatch &&
                    Math.abs(parseFloat(t.amount) - parseFloat(amount)) < 0.01 &&
                    tDate.getFullYear() === targetDate.getFullYear() &&
                    tDate.getMonth() === targetDate.getMonth() &&
                    tDate.getDate() === targetDate.getDate();
         };
         return existingTransactions.some(matchesRow) || newDBTransactions.some(matchesRow);
     };

     const makeDeterministicTxId = (prefix, sourceId, dateStr, leg = 0) => {
         const key = `${prefix}:${sourceId}:${toISODate(dateStr)}:${leg}`;
         let h = 2166136261;
         for (let i = 0; i < key.length; i++) {
             h ^= key.charCodeAt(i);
             h = Math.imul(h, 16777619);
         }
         return 900000000000 + ((h >>> 0) % 90000000000) * 2 + leg;
     };

     const validAccountIds = new Set(validAccounts.map(a => String(a.id)));

     (scheduled || []).forEach(s => {
         if (!validAccountIds.has(String(s.account_id))) return;
         if (s.status === 'pending' && isDatePastOrToday(s.date)) {
             if (!isDuplicate(s.description, s.amount, s.date, s.account_id)) {
                 const baseId = makeDeterministicTxId('sched', s.id, s.date, 0);
                 const accId = validAccounts.find(a => a.id === s.account_id) ? s.account_id : s.account_id;
                 const common = { id: baseId, user_id: userId, amount: s.amount, date: s.date, archived: false, type: s.type, description: s.description, account_id: accId, category: s.category || 'autre' };
                 if (s.type === 'transfer' && s.target_account_id) {
                     const targetAccId = s.target_account_id;
                     const sourceName = validAccounts.find(a => a.id === accId)?.name || 'Source';
                     const targetName = validAccounts.find(a => a.id === targetAccId)?.name || 'Cible';
                     newDBTransactions.push({ ...common, type: 'expense', description: `Virement vers ${targetName} : ${s.description}`, account_id: accId });
                     newDBTransactions.push({ ...common, id: makeDeterministicTxId('sched', s.id, s.date, 1), type: 'income', description: `Virement reçu de ${sourceName} : ${s.description}`, account_id: targetAccId });
                 } else { newDBTransactions.push(common); }
             }
             updatedDBScheduled.push({ ...s, status: 'executed' });
         }
     });

     (recurring || []).forEach(r => {
         if (!validAccountIds.has(String(r.account_id))) return;
         const recMeta = profile?.settings?.recurringMeta?.[r.id];
         if (recMeta?.paused) return;
         const periodicity = recMeta?.periodicity || {
             type: 'months',
             interval: 1,
             dayOfMonth: r.day_of_month || 1
         };
         let hasChanged = false;
         let tempR = { ...r };
         if (!tempR.next_due_date) {
             const d = new Date(); 
             const currentMonthMaxDays = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
             const safeDay = Math.min(tempR.day_of_month || 1, currentMonthMaxDays);
             d.setHours(12, 0, 0, 0);
             d.setDate(safeDay);
             if (d < new Date()) {
                 const nextIso = calculateNextOccurrence(toISODate(d), periodicity);
                 tempR.next_due_date = `${nextIso}T12:00:00.000Z`;
             } else {
                 tempR.next_due_date = d.toISOString();
             }
             hasChanged = true;
         }
         let loopSafety = 0;
         while (isDatePastOrToday(tempR.next_due_date) && loopSafety < 60) {
             if (tempR.end_date && toISODate(tempR.next_due_date) > toISODate(tempR.end_date)) break;
             if (!isDuplicate(tempR.description, tempR.amount, tempR.next_due_date, tempR.account_id)) {
                 const baseId = makeDeterministicTxId('rec', tempR.id, tempR.next_due_date, 0);
                 const accId = validAccounts.find(a => a.id === tempR.account_id) ? tempR.account_id : (tempR.account_id || defaultAccountId);
                 const common = { id: baseId, user_id: userId, amount: tempR.amount, date: tempR.next_due_date, archived: false, type: tempR.type, description: tempR.description, account_id: accId, category: tempR.category || 'autre' };
                 if (tempR.type === 'transfer' && tempR.target_account_id) {
                     newDBTransactions.push({ ...common, type: 'expense', description: `Virement (Rec.) : ${tempR.description}`, account_id: accId });
                     newDBTransactions.push({ ...common, id: makeDeterministicTxId('rec', tempR.id, tempR.next_due_date, 1), type: 'income', description: `Virement reçu (Rec.) : ${tempR.description}`, account_id: tempR.target_account_id });
                 } else { newDBTransactions.push(common); }
             }
             const nextIso = calculateNextOccurrence(toISODate(tempR.next_due_date), periodicity);
             tempR.next_due_date = `${nextIso}T12:00:00.000Z`;
             hasChanged = true;
             loopSafety++;
             if (tempR.end_date && toISODate(tempR.end_date) < nextIso) break;
         }
         if (hasChanged) updatedDBRecurring.push(tempR);
     });

     if (newDBTransactions.length > 0 || updatedDBScheduled.length > 0 || updatedDBRecurring.length > 0) {
         const syncAsync = async () => {
             try {
                 if (newDBTransactions.length > 0) await upsertInBatches('transactions', newDBTransactions, 50, t => t);
                 if (updatedDBScheduled.length > 0) await supabase.from('scheduled').upsert(updatedDBScheduled);
                 if (updatedDBRecurring.length > 0) await supabase.from('recurring').upsert(updatedDBRecurring);
             } catch (err) { console.error("Erreur Sync Rattrapage:", err); setUnsavedChanges(true); }
         };
         syncAsync();
     }

     const mergedTransactions = [...(transactions || []), ...newDBTransactions];
     const mergedRecurring = (recurring || []).map(r => updatedDBRecurring.find(ur => ur.id === r.id) || r);
     const mergedScheduled = (scheduled || []).map(s => updatedDBScheduled.find(us => us.id === s.id) || s);

     const mappedTransactions = mergedTransactions
         .filter(t => validAccountIds.has(String(t.account_id)))
         .map(t => ({ ...t, accountId: t.account_id }));
     const mappedRecurring = mergedRecurring
         .filter(r => validAccountIds.has(String(r.account_id)))
         .map(r => ({ ...r, accountId: r.account_id, targetAccountId: r.target_account_id, nextDueDate: r.next_due_date, dayOfMonth: r.day_of_month, endDate: r.end_date }));
     const mappedScheduled = mergedScheduled
         .filter(s => validAccountIds.has(String(s.account_id)))
         .map(s => ({ ...s, accountId: s.account_id, targetAccountId: s.target_account_id }));
     const mappedPlannerItems = (plannerItems || [])
         .filter(i => validAccountIds.has(String(i.target_account_id)))
         .map(i => ({ ...i, targetAccountId: i.target_account_id }));
     const plannerBases = {};
     (safetyBases || []).forEach(b => {
         if (validAccountIds.has(String(b.account_id))) plannerBases[b.account_id] = b.amount;
     });
     const mappedProjects = (projects || [])
       .map(p => ({ ...p, linkedAccountId: p.linked_account_id, notes: p.internal_notes || '', objectives: p.objectives || [] }))
       .filter(p => hasProjectAccess({ project: p, currentUserId: userId, currentEmail: userEmail, projectShares: project_shares || [] }));
     const mappedNotes = (notes || []).map(n => ({ ...n, linkedProjectId: n.linked_project_id, isPinned: n.is_pinned }));
     
     const loadedTheme = localStorage.getItem('freelanceCockpitTheme') || profile?.settings?.theme || 'dark';
     
     const cleanTodoInit = buildCleanTodoState({
       todos: todos || [],
       todoLists: todo_lists || [],
       todoListShares: todo_list_shares || [],
       currentUserId: userId,
       currentEmail: userEmail,
     });

     const newData = {
       ...cleanTodoInit,
         project_shares: project_shares || [],
         venture_shares: venture_shares || [],
         notes: mappedNotes, projects: mappedProjects, events: events || [],
       goals: goals || [], goal_milestones: goal_milestones || [], 
       journal_folders: journal_folders || [], journal_pages: journal_pages || [],
       journal_shares: journal_shares || [], 
       journal_favorites: journal_favorites || [], // MODIFICATION ICI
       
       // CORRECTION CRITIQUE : Fusion des habitudes avec les logs du jour pour le Dashboard
       habits: (habits || []).map(h => {
           const isDoneToday = daily_logs && daily_logs.some(l => l.habit_id === h.id);
           if (isDoneToday) {
               // On simule une mise à jour de l'historique en mémoire pour que le Dashboard le voie
               const currentHistory = h.history || [];
               return { ...h, history: [...currentHistory, new Date().toISOString()] };
           }
           return h;
       }),

       all_participants: all_participants || [],
       calendar_events: (calendar_events || [])
          .filter(ev => ev.user_id === userId || hasInvitedEmail(ev.invited_email, userEmail))
          .map(ev => {
          const parts = (all_participants || []).filter(p => String(p.event_id) === String(ev.id));
          const myPart = parts.find(p => p?.user_email?.toLowerCase() === (userEmail || '').toLowerCase());
          return { ...ev, participants: parts, my_status: myPart ? myPart.status : (ev.user_id === userId ? 'accepted' : 'pending') };
       }),
       budget: {
         accounts: validAccounts, 
         transactions: mappedTransactions.sort((a,b) => new Date(b.date) - new Date(a.date)),
         recurring: mappedRecurring, scheduled: mappedScheduled,
         planner: { base: 0, items: mappedPlannerItems, safetyBases: plannerBases }
       },
       clients: clients || [],
       quotes: (quotes || []).map(q => ({ ...q, dueDate: q.dueDate || q.due_date || '' })),
       invoices: (invoices || []).map(i => ({ ...i, dueDate: i.dueDate || i.due_date || '' })),
       catalog: catalog || [],
       ventures: ventures || [], 
       venture_analytics: venture_analytics || [], // --- NOUVEAU
       account_shares: account_shares || [], // PARTAGES DE COMPTES
       notifications: (notifications || []).filter(n => n && (!n.user_email || n.user_email.trim().toLowerCase() === (userEmail || '').trim().toLowerCase())), // NOTIFICATIONS ISOLÉES PAR UTILISATEUR
       profile: { ...(profile || {}), id: profile?.id || userId, email: userEmail }, 
       settings: { ...(profile?.settings || {}), theme: loadedTheme },
       customLabels: profile?.custom_labels || {}, mainNote: profile?.settings?.mainNote || ""
     };

     setData(newData);
     setLoadError(null);
     loadSuccess.current = true;
     if (!startupAppliedRef.current) {
       startupAppliedRef.current = true;
       const prefStart = newData.settings?.startup_view;
       if (prefStart === 'dashboard' || prefStart === 'home') {
         setView(curr => (curr === 'home' ? prefStart : curr));
       }
     }
     if (newData.settings?.pin) setIsLocked(true);

   } catch (error) {
     console.error("Erreur chargement:", error);
     isLoaded.current = false;
     loadSuccess.current = false;
     setLoadError(error?.message || 'Serveur Supabase temporairement indisponible.');
   } finally { setLoading(false); }
 };

 const resyncProjectsState = async () => {
   const [projRes, projSharesRes] = await Promise.all([
     supabase.from('projects').select('*'),
     supabase.from('project_shares').select('*')
   ]);
   if (projRes.data && projSharesRes.data) {
     const uid = session?.user?.id || dataRef.current?.profile?.id || null;
     const email = normalizeEmail(session?.user?.email || dataRef.current?.profile?.email);
     const mappedProjectsSync = projRes.data
       .map(p => ({
         id: p.id,
         title: p.title,
         description: p.description,
         status: p.status,
         priority: p.priority,
         deadline: p.deadline,
         progress: p.progress,
         cost: p.cost,
         linkedAccountId: p.linked_account_id,
         objectives: p.objectives || [],
         notes: p.internal_notes || '',
         user_id: p.user_id
       }))
       .filter(p => hasProjectAccess({ project: p, currentUserId: uid, currentEmail: email, projectShares: projSharesRes.data }));
     setData(prev => ({ ...prev, projects: mappedProjectsSync, project_shares: projSharesRes.data }));
   }
 };

 const resyncTodoState = async () => {
   try {
     const [listsRes, sharesRes, todosRes] = await Promise.all([
       supabase.from('todo_lists').select('*'),
       supabase.from('todo_list_shares').select('*'),
       supabase.from('todos').select('*')
     ]);
     if (listsRes.data && sharesRes.data && todosRes.data) {
       const uid = session?.user?.id || dataRef.current?.profile?.id || null;
       const email = session?.user?.email || dataRef.current?.profile?.email || '';
       const cleaned = buildCleanTodoState({
         todos: todosRes.data,
         todoLists: listsRes.data,
         todoListShares: sharesRes.data,
         currentUserId: uid,
         currentEmail: email,
       });
       setData(prev => ({ ...prev, ...cleaned }));
     }
   } catch (err) {
     console.error('Erreur resync To-Do:', err);
   }
 };

 // Synchronisation côté hôte : met à jour la jauge budgétaire anonymisée (%) des projets partagés
 // avec coût > 0 afin que l'invité voie la jauge bouger sur un compte privé sans exposer les soldes.
 useEffect(() => {
   if (!session?.user?.id || !loadSuccess.current) return;
   const uid = session.user.id;
   const email = normalizeEmail(session.user.email);

   const timer = setTimeout(async () => {
     const snap = dataRef.current;
     if (!snap) return;
     const accounts = snap.budget?.accounts || [];
     const transactions = snap.budget?.transactions || [];
     const sharesList = snap.project_shares || [];
     const snapSettings = { ...(snap.profile?.settings || {}), ...(snap.settings || {}) };
     const headroom = computeProjectBudgetHeadroom({
       accounts,
       transactions,
       budgetPlanner: snap.budget?.planner || {},
       settings: snapSettings,
     });

     const updates = [];
     for (const proj of snap.projects || []) {
       if (!proj || !proj.user_id || String(proj.user_id) !== String(uid)) continue;
       const cost = parseFloat(proj.cost) || 0;
       if (cost <= 0) continue;
       const isSharedProj = sharesList.some(s => String(s.project_id) === String(proj.id));
       if (!isSharedProj && !getProjectBudgetSnapshot(proj.objectives || [])) continue;

       const resolved = resolveProjectFundingState({
         project: proj,
         accounts,
         accountShares: snap.account_shares || [],
         transactions,
         getAccountBalance: headroom.getProjectAccountBalance,
         availableForProjectsGlobal: headroom.availableForProjectsGlobal,
         currentUserId: uid,
         currentEmail: email,
       });
       if (!resolved || resolved.fundingPercent === null) continue;

       const prevSnap = getProjectBudgetSnapshot(proj.objectives || []);
       if (
         prevSnap &&
         prevSnap.fundingPercent === resolved.fundingPercent &&
         prevSnap.isFunded === resolved.isFunded
       ) {
         continue;
       }

       const nextObjectives = mergeProjectBudgetSnapshot(proj.objectives || [], {
         fundingPercent: resolved.fundingPercent,
         isFunded: resolved.isFunded,
       });
       updates.push({ id: proj.id, nextObjectives });
     }

     if (updates.length === 0) return;

     setData(prev => ({
       ...prev,
       projects: (prev.projects || []).map(p => {
         const match = updates.find(u => String(u.id) === String(p.id));
         return match ? { ...p, objectives: match.nextObjectives } : p;
       }),
     }));

     await Promise.all(
       updates.map(u => supabase.from('projects').update({ objectives: u.nextObjectives }).eq('id', u.id))
     );

     if (budgetChannelRef.current) {
       budgetChannelRef.current.send({
         type: 'broadcast',
         event: 'custom_sync',
         payload: { table: 'projects', accountId: null },
       }).catch(() => {});
     }
   }, 600);

   return () => clearTimeout(timer);
 }, [
   session?.user?.id,
   session?.user?.email,
   data.projects,
   data.project_shares,
   data.account_shares,
   data.budget?.accounts,
   data.budget?.transactions,
   data.budget?.planner?.safetyBases,
   data.budget?.planner?.items,
   data.settings?.projectSafetyMode,
   data.settings?.projectSafetyBases,
   data.settings?.projectSafetyDeductPlanner,
   data.profile?.settings,
 ]);

 const updateData = async (newData, dbRequest = null) => {
   setData(newData);
   setUnsavedChanges(true); 

   const requests = Array.isArray(dbRequest) ? dbRequest.filter(Boolean) : (dbRequest ? [dbRequest] : []);
   for (const req of requests) {
     const { table, id, data: payload, action, filter } = req; 
     try {
       if (action === 'broadcast') {
         // Already persisted by caller; proceed directly to broadcast block below
       } else if (action === 'insert' && table && payload) {
           const { data: { session } } = await supabase.auth.getSession();
           const sanitize = (item) => {
               const copy = { ...item };
               delete copy.accountId;
               delete copy.targetAccountId;
               delete copy.listId;
               delete copy.linkedProjectId;
               delete copy.dayOfMonth;
               delete copy.endDate;
               delete copy.nextDueDate;
               if (table === 'account_shares') copy.owner_id = session?.user?.id;
               else if (table !== 'journal_shares' && table !== 'todo_list_shares') copy.user_id = session?.user?.id;
               return copy;
           };
           const insertPayload = Array.isArray(payload) ? payload.map(sanitize) : sanitize(payload);
           if (!Array.isArray(insertPayload) && table === 'todos' && (insertPayload.list_id === 'default' || !insertPayload.list_id)) {
               insertPayload.list_id = 'default';
               try {
                   await supabase.from('todo_lists').upsert(
                       { id: 'default', name: 'To-Do', color: 'zinc', user_id: session?.user?.id },
                       { onConflict: 'id', ignoreDuplicates: true }
                   );
               } catch (_) {}
           }
           const { error } = await supabase.from(table).insert(insertPayload);
           if (error) throw error;
       } 
        else if (action === 'update' && table && id && payload) {
            if (table === 'calendar_events') {
                recentUpdatesRef.current[id] = Date.now();
            }
            if (table === 'todos' && req.expected_list_id) {
                const { data: updatedRows, error } = await supabase
                    .from(table)
                    .update(payload)
                    .eq('id', id)
                    .eq('list_id', req.expected_list_id)
                    .select('id');
                if (error) throw error;
                if (!updatedRows || updatedRows.length === 0) {
                    await resyncTodoState();
                    continue;
                }
            } else {
                const { error } = await supabase.from(table).update(payload).eq('id', id);
                if (error) throw error;
            }
        }
       else if ((action === 'delete' || (!action && table && id)) || (filter)) {
           if (filter && filter.column && filter.value) {
               await supabase.from(table).delete().eq(filter.column, filter.value);
           } else if (table === 'todos' && id && req.expected_list_id) {
               const { data: delRows, error } = await supabase
                   .from(table)
                   .delete()
                   .eq('id', id)
                   .eq('list_id', req.expected_list_id)
                   .select('id');
               if (error) throw error;
               if (!delRows || delRows.length === 0) {
                   await resyncTodoState();
                   continue;
               }
           } else if (table && id) {
               await supabase.from(table).delete().eq('id', id);
           }
       }
       
       // CUSTOM SYNC BROADCAST
       if (budgetChannelRef.current && ['transactions', 'recurring', 'scheduled', 'account_shares', 'todos', 'todo_lists', 'todo_list_shares', 'projects', 'project_shares'].includes(table)) {
           const payloadItems = Array.isArray(payload) ? payload : (payload ? [payload] : []);
           const accIds = [...new Set(payloadItems.map(p => p?.account_id || p?.accountId).filter(Boolean).map(String))];
           if (accIds.length > 0) {
               accIds.forEach(accId => {
                   budgetChannelRef.current.send({
                       type: 'broadcast',
                       event: 'custom_sync',
                       payload: { table, accountId: accId }
                   }).catch(err => console.error("Erreur broadcast:", err));
               });
           } else if (['account_shares', 'todos', 'todo_lists', 'todo_list_shares', 'projects', 'project_shares'].includes(table)) {
               budgetChannelRef.current.send({
                   type: 'broadcast',
                   event: 'custom_sync',
                   payload: { table, accountId: null }
               }).catch(err => console.error("Erreur broadcast:", err));
           }
       }
     } catch (e) {
       console.error("Erreur action DB immédiate", e);
       if (table === 'projects' || table === 'project_shares') {
         await resyncProjectsState();
       } else if (['todos', 'todo_lists', 'todo_list_shares'].includes(table)) {
         await resyncTodoState();
       }
     }
   }
 };

 useEffect(() => {
   if (!unsavedChanges) return;
   const timer = setTimeout(() => { saveDataToSupabase(); }, 3000);
   return () => clearTimeout(timer);
 }, [data, unsavedChanges]);

 // --- SAUVEGARDE INTÉGRALE DES 20+ TABLES (AUCUNE LIGNE EN MOINS) ---
 const saveDataToSupabase = async () => {
   if (!session || !loadSuccess.current) return; 
   setIsSaving(true);
   try {
     const { user } = session;
     await supabase.from('profiles').upsert({ 
         id: user.id, settings: data.settings, custom_labels: data.customLabels,
         company_name: data.profile?.company_name, siret: data.profile?.siret, 
         address: data.profile?.address, email_contact: data.profile?.email_contact, 
         phone_contact: data.profile?.phone_contact, iban: data.profile?.iban, 
         bic: data.profile?.bic, tva_number: data.profile?.tva_number, logo: data.profile?.logo
     });
     const accessibleBudgetAccounts = (data.budget.accounts || []).filter(a => a && a.name && a.id);
     const validBudgetAccIds = new Set(accessibleBudgetAccounts.map(a => String(a.id)));
     await upsertInBatches('accounts', accessibleBudgetAccounts.filter(a => !a.user_id || a.user_id === user.id).map(a => ({ id: a.id, user_id: a.user_id || user.id, name: a.name })), 50, a => a);
     // --- RETOUR DE LA CATEGORIE DANS LA SAUVEGARDE TRANSACTIONS ---
     await upsertInBatches('transactions', (data.budget.transactions || []).filter(t => validBudgetAccIds.has(String(t.accountId || t.account_id))), 50, t => ({ id: t.id, user_id: t.user_id || user.id, amount: t.amount, type: t.type, description: t.description, date: t.date, account_id: t.accountId || t.account_id, archived: t.archived, category: t.category || 'autre' }));
     await upsertInBatches('clients', (data.clients || []).filter(c => !c.user_id || c.user_id === user.id), 50, c => ({ id: c.id, user_id: user.id, name: c.name, contact_person: c.contact_person, email: c.email, phone: c.phone, address: c.address, status: c.status }));
     await upsertInBatches('quotes', (data.quotes || []).filter(q => !q.user_id || q.user_id === user.id), 50, q => ({ id: q.id, user_id: user.id, number: q.number, client_id: q.client_id, client_name: q.client_name, client_address: q.client_address, date: q.date, due_date: q.dueDate || q.due_date || null, items: q.items, total: q.total, status: q.status, notes: q.notes }));
     await upsertInBatches('invoices', (data.invoices || []).filter(i => !i.user_id || i.user_id === user.id), 50, i => ({ id: i.id, user_id: user.id, number: i.number, client_id: i.client_id, client_name: i.client_name, client_address: i.client_address, date: i.date, due_date: i.dueDate || i.due_date || null, items: i.items, total: i.total, status: i.status, target_account_id: i.target_account_id || null, notes: i.notes }));
     await upsertInBatches('catalog_items', (data.catalog || []).filter(c => !c.user_id || c.user_id === user.id), 50, c => ({ id: c.id, user_id: user.id, name: c.name, price: c.price }));
     const cleanTodoSave = buildCleanTodoState({
         todos: data.todos || [],
         todoLists: data.todoLists || [],
         todoListShares: data.todo_list_shares || [],
         currentUserId: user.id,
         currentEmail: user.email || data.profile?.email || '',
     });
     const ownListsRaw = cleanTodoSave.todoLists.filter(l => !l.user_id || l.user_id === user.id);
     const listsToUpsert = ownListsRaw.some(l => l.id === 'default')
         ? ownListsRaw
         : [{ id: 'default', name: 'To-Do', color: 'zinc', user_id: user.id }, ...ownListsRaw];
     await upsertInBatches('todo_lists', listsToUpsert, 50, l => ({ id: l.id, user_id: l.user_id || user.id, name: l.name, color: l.color }));
     await upsertInBatches('todos', cleanTodoSave.todos.filter(t => !t.user_id || t.user_id === user.id), 50, t => ({ id: t.id, user_id: t.user_id || user.id, text: t.text, completed: t.completed, status: t.status, priority: t.priority, deadline: t.deadline, scheduled_date: t.scheduled_date, duration_minutes: t.duration_minutes, list_id: t.list_id || t.listId || 'default' }));
     await upsertInBatches('notes', (data.notes || []).filter(n => !n.user_id || n.user_id === user.id), 50, n => ({ id: n.id, user_id: n.user_id || user.id, title: n.title, content: n.content, color: n.color, is_pinned: n.isPinned, linked_project_id: n.linkedProjectId, created_at: n.created_at || new Date().toISOString() }));
     const ownProjects = (data.projects || []).filter(p => !p.user_id || p.user_id === user.id);
     await upsertInBatches('projects', ownProjects, 50, p => ({ id: p.id, user_id: p.user_id || user.id, title: p.title, description: p.description, status: p.status, priority: p.priority, deadline: p.deadline, progress: p.progress, cost: p.cost, linked_account_id: p.linkedAccountId, objectives: p.objectives || [], internal_notes: p.notes }));
     // --- RETOUR DE LA CATEGORIE DANS LA SAUVEGARDE RECURRING ---
     await upsertInBatches('recurring', data.budget.recurring, 50, r => ({ id: r.id, user_id: r.user_id || user.id, amount: r.amount, type: r.type, description: r.description, day_of_month: r.dayOfMonth, end_date: r.endDate, next_due_date: r.nextDueDate, account_id: r.accountId, target_account_id: r.targetAccountId, category: r.category || 'autre' }));
     // --- RETOUR DE LA CATEGORIE DANS LA SAUVEGARDE SCHEDULED ---
     await upsertInBatches('scheduled', data.budget.scheduled, 50, s => ({ id: s.id, user_id: s.user_id || user.id, amount: s.amount, type: s.type, description: s.description, date: s.date, status: s.status, account_id: s.accountId, target_account_id: s.target_account_id, category: s.category || 'autre' }));
     await upsertInBatches('planner_items', data.budget.planner.items, 50, i => ({ id: i.id, user_id: i.user_id || user.id, name: i.name, cost: i.cost, target_account_id: i.targetAccountId }));
     await upsertInBatches('goals', data.goals, 50, g => ({ id: g.id, user_id: user.id, title: g.title, deadline: g.deadline, status: g.status, is_favorite: g.is_favorite, category: g.category, priority: g.priority, motivation: g.motivation })); 
     await upsertInBatches('goal_milestones', data.goal_milestones, 50, m => ({ id: m.id, user_id: user.id, goal_id: m.goal_id, title: m.title, is_completed: m.is_completed }));
     
     await upsertInBatches('ventures', (data.ventures || []).filter(v => !v.user_id || v.user_id === user.id), 50, v => ({ id: v.id, user_id: v.user_id || user.id, title: v.title, status: v.status, created_at: v.created_at || new Date().toISOString() }));

     const ownEventsToSave = (data.calendar_events || []).filter(e => !e.user_id || e.user_id === user.id);
     ownEventsToSave.forEach(e => { recentUpdatesRef.current[e.id] = Date.now(); });
     await upsertInBatches('calendar_events', ownEventsToSave, 50, e => ({ 
         id: e.id, user_id: e.user_id || user.id, title: e.title, start_time: e.start_time, 
         end_time: e.end_time, color: e.color, recurrence_type: e.recurrence_type,
         recurrence_group_id: e.recurrence_group_id, is_all_day: e.is_all_day,
         invited_email: e.invited_email, status: e.status, organizer_email: e.organizer_email || user.email 
     }));
     // AJOUT : SAUVEGARDE DES HABITUDES
     await upsertInBatches('habits', data.habits, 50, h => ({ id: h.id, user_id: user.id, name: h.name, days_of_week: h.days_of_week, icon: h.icon }));

     const bases = data.budget.planner.safetyBases;
     const basesSQL = Object.keys(bases).map(accId => ({ user_id: user.id, account_id: accId, amount: bases[accId] }));
     if (basesSQL.length > 0) await supabase.from('safety_bases').upsert(basesSQL, { onConflict: 'user_id, account_id' });
     
     setUnsavedChanges(false);
     setNotifMessage(null);
   } catch (err) { 
       console.error("Erreur sauvegarde critique", err); 
       setNotifMessage("Erreur : " + (err.message || "Sauvegarde échouée")); 
   } finally { setIsSaving(false); }
 };

   // --- GESTION DES NOTIFICATIONS ---
   const handleClearAllNotifications = async () => {
       if (!window.confirm("Tout supprimer ?")) return;
       const cleanEmail = (session?.user?.email || '').trim().toLowerCase();
       const idsToDelete = (dataRef.current?.notifications || []).map(n => n.id).filter(Boolean);
       setData(prev => ({ ...prev, notifications: [] }));
       if (cleanEmail) {
           const { error } = await supabase.from('notifications').delete().ilike('user_email', cleanEmail);
           if (error && idsToDelete.length > 0) {
               await supabase.from('notifications').delete().in('id', idsToDelete);
           }
       }
   };

   const handleDeleteNotification = async (notifId) => {
       if (!notifId) return;
       setData(prev => ({
           ...prev,
           notifications: (prev.notifications || []).filter(n => String(n.id) !== String(notifId)),
       }));
       await supabase.from('notifications').delete().eq('id', notifId);
   };
   
   const handleMarkAllRead = async () => {
       const unreadIds = (dataRef.current?.notifications || []).filter(n => !n.is_read).map(n => n.id);
       if (unreadIds.length === 0) return;
       setData(prev => ({ ...prev, notifications: (prev.notifications || []).map(n => ({ ...n, is_read: true })) }));
       await supabase.from('notifications').update({ is_read: true }).in('id', unreadIds);
   };
   
   const handleMarkRead = async (notifId) => {
       if (!notifId) return;
       setData(prev => ({ ...prev, notifications: (prev.notifications || []).map(n => String(n.id) === String(notifId) ? { ...n, is_read: true } : n) }));
       await supabase.from('notifications').update({ is_read: true }).eq('id', notifId);
   };

   const handleNavigateFromNotification = (notifOrUrl, resolvedTarget = null) => {
       const target = resolvedTarget || resolveNotificationTarget(notifOrUrl);
       setIsNotificationCenterOpen(false);
       if (!target.canNavigate) return;

       if (target.module === 'contacts') {
           setIsWorkspaceFocus(false);
           setIsWhiteboardFocus(false);
           setNavigationId(null);
           setIsContactsOpen(true);
           return;
       }

       if (target.view !== 'workspace') {
           setIsWorkspaceFocus(false);
           setNavigationId(null);
       } else {
           setNavigationId(target.itemId ? String(target.itemId) : null);
       }
       if (target.view !== 'whiteboard') {
           setIsWhiteboardFocus(false);
       }

       emitDeepLink(target);
       setView(target.view);
   };

   useEffect(() => {
       navigateFromNotifRef.current = handleNavigateFromNotification;
   });

   const handleStartFloatingChat = (email) => {
       setActiveFloatingChats(prev => {
           if (!prev.includes(email)) return [...prev, email];
           return prev;
       });
   };

   const handleCloseFloatingChat = (email) => {
       setActiveFloatingChats(prev => prev.filter(e => e !== email));
   };

   const unreadNotificationsCount = (data.notifications || []).filter(n => !n.is_read).length;

 if (loading) return <div className="h-screen flex items-center justify-center bg-[#09090b] text-white"><Loader2 className="animate-spin w-8 h-8 text-white"/></div>;
 if (!session) return <Login />;
 if (loadError && !loadSuccess.current) {
   return (
     <div className="min-h-screen w-full bg-[#09090b] flex items-center justify-center p-4 text-zinc-200">
       <div className="max-w-md w-full bg-[#111113] border border-zinc-800 rounded-2xl p-7 text-center space-y-4 shadow-2xl">
         <h2 className="text-lg font-bold text-white">Connexion serveur interrompue</h2>
         <p className="text-xs text-zinc-400 leading-relaxed">
           Aucune donnée n’a été perdue. Supabase n’a pas répondu correctement au chargement (micro-coupure réseau ou erreur serveur temporaire).
         </p>
         <p className="text-[11px] font-mono text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2 break-words">
           {loadError}
         </p>
         <div className="flex flex-col gap-2">
           <button
             type="button"
             onClick={() => initDataLoad(session.user.id)}
             className="w-full py-2.5 rounded-xl bg-white text-[#09090b] text-xs font-mono font-bold hover:bg-zinc-200 transition-colors"
           >
             Réessayer le chargement
           </button>
           <button
             type="button"
             onClick={async () => {
               await supabase.auth.signOut().catch(() => {});
               isLoaded.current = false;
               loadSuccess.current = false;
               setLoadError(null);
               setSession(null);
             }}
             className="w-full py-2 rounded-xl border border-zinc-800 text-zinc-400 hover:text-white text-xs font-mono transition-colors"
           >
             Revenir à l’écran de connexion
           </button>
         </div>
       </div>
     </div>
   );
 }

 // --- RENDU CONTENT : TOUTES LES VUES RÉTABLIES (AUCUNE LIGNE EN MOINS) ---
 const renderContent = () => {
   switch(currentView) {
     case 'home': return <HomeHub data={data} updateData={updateData} user={session?.user} setView={setView} onSearchOpen={(seed = '') => { setSearchSeed(seed || ''); setIsSearchOpen(true); }} darkMode={data.settings?.theme === 'dark'} toggleTheme={toggleTheme} unreadCount={unreadCount} unreadNotificationsCount={unreadNotificationsCount} toggleNotifications={() => setIsNotificationCenterOpen(!isNotificationCenterOpen)} toggleContacts={() => setIsContactsOpen(!isContactsOpen)} />;
     case 'dashboard': return <Dashboard data={data} updateData={updateData} setView={setView} />;
     case 'calendar': return <BudgetManager data={data} updateData={updateData} initialTab="calendar" />;
     case 'projects': return <ProjectsManager data={data} updateData={updateData} setView={setView} />;
     case 'budget': return <BudgetManager data={data} updateData={updateData} />;
     case 'prospection': return <ProspectionManager currentUser={session?.user} />;
     case 'notes': return <NotesManager data={data} updateData={updateData} />;
     case 'todo': return <TodoList data={data} updateData={updateData} />;
     case 'goals': return <GoalsManager data={data} updateData={updateData} />;
     case 'journal': return <JournalManager data={data} updateData={updateData} currentUserEmail={session?.user?.email} resyncJournal={resyncJournalState} onJournalSync={broadcastJournalSync} onJournalPatch={applyJournalPatch} />;
     case 'habits': return <HabitTracker data={data} updateData={updateData} />;
     case 'chat': return <ChatManager user={session.user} />; 
     case 'clients': return <ClientHub data={data} updateData={updateData} />;
     case 'workspace': return <Workspace data={data} updateData={updateData} workspaceFocus={isWorkspaceFocus} setWorkspaceFocus={setIsWorkspaceFocus} navigationId={navigationId} setNavigationId={setNavigationId} />;
     case 'whiteboard': return <WhiteboardManager currentUser={session?.user} data={data} updateData={updateData} boardFocus={isWhiteboardFocus} setBoardFocus={setIsWhiteboardFocus} />;
     case 'settings': return <DataSettings data={data} loadExternalData={updateData} darkMode={data.settings?.theme === 'dark'} toggleTheme={toggleTheme} />;
     case 'planning': return <PlanningManager data={data} updateData={updateData} />;
     default: return <Dashboard data={data} updateData={updateData} setView={setView} />;
   }
 };

 const isHomeScreen = currentView === 'home';
 const isWorkspace = isHomeScreen || currentView === 'workspace' || currentView === 'planning' || currentView === 'journal' || currentView === 'habits' || currentView === 'chat' || currentView === 'prospection' || currentView === 'whiteboard';
 const hideAppChrome = isHomeScreen || (isWorkspaceFocus && currentView === 'workspace') || (isWhiteboardFocus && currentView === 'whiteboard');
 const hideUtilityOverlays = (isWorkspaceFocus && currentView === 'workspace') || (isWhiteboardFocus && currentView === 'whiteboard'); 

 return (
   <div className="flex h-screen overflow-hidden bg-zinc-100 dark:bg-[#09090b] text-zinc-900 dark:text-zinc-100 font-sans transition-colors duration-200">
     
     <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2 pointer-events-none">
       {liveNotifToast && (
           <div className="pointer-events-auto max-w-sm rounded-xl border border-zinc-700 dark:border-zinc-700 bg-zinc-950 text-white shadow-2xl px-3.5 py-2.5 flex items-start gap-2.5">
               <Bell size={15} className="text-emerald-400 shrink-0 mt-0.5" />
               <button
                   type="button"
                   onClick={() => {
                       const item = liveNotifToast;
                       setLiveNotifToast(null);
                       handleNavigateFromNotification(item);
                       if (item.id && !String(item.id).startsWith('wb_inv_')) handleMarkRead(item.id);
                   }}
                   className="text-left flex-1 min-w-0 hover:opacity-90"
               >
                   <p className="text-xs font-bold truncate">{liveNotifToast.title || 'Nouvelle notification'}</p>
                   <p className="text-[11px] text-zinc-300 line-clamp-2 mt-0.5">{liveNotifToast.message}</p>
               </button>
               <button
                   type="button"
                   onClick={() => setLiveNotifToast(null)}
                   className="p-1 rounded text-zinc-400 hover:text-white shrink-0"
               >
                   <X size={13} />
               </button>
           </div>
       )}
       {(isSaving || unsavedChanges) && <div className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${isSaving ? 'bg-white animate-pulse' : 'bg-zinc-500'}`}></div>}
       {notifMessage && notifMessage.includes('Erreur') && (
           <div className="px-3 py-1.5 rounded-lg border shadow-xl text-xs font-medium animate-in slide-in-from-bottom-2 fade-in bg-zinc-950 border-red-900/70 text-red-400">
               {notifMessage}
           </div>
       )}
     </div>

     {isLocked && (
       <div className="fixed inset-0 z-[100] bg-[#09090b] flex flex-col items-center justify-center p-4">
          <div className="mb-5 bg-white p-4 rounded-xl"><Lock size={28} className="text-[#09090b]"/></div>
          <input type="password" maxLength="4" className="text-center text-2xl font-mono tracking-widest p-2.5 rounded-lg bg-[#111113] text-white border border-zinc-800 focus:border-zinc-500 w-40 outline-none" onChange={(e) => { if(e.target.value === data.settings.pin) setIsLocked(false); }} autoFocus />
       </div>
     )}

     {currentView === 'zen' && <ZenMode data={data} updateData={updateData} close={() => setView('home')} />}
     
     {!hideAppChrome && (
        <Sidebar 
         currentView={currentView} 
         setView={setView} 
         isMobileOpen={isMobileMenuOpen} 
         toggleMobile={() => setIsMobileMenuOpen(!isMobileMenuOpen)} 
         labels={data.customLabels}
         darkMode={data.settings?.theme === 'dark'}
         toggleTheme={toggleTheme}
         unreadCount={unreadCount}
         settings={data.settings}
         onSearchClick={() => { setSearchSeed(''); setIsSearchOpen(true); }}
         unreadNotificationsCount={unreadNotificationsCount}
         toggleNotifications={() => setIsNotificationCenterOpen(!isNotificationCenterOpen)}
         toggleContacts={() => setIsContactsOpen(!isContactsOpen)}
       />
     )}

     {!hideUtilityOverlays && (
        <>
           {isNotificationCenterOpen && (
               <NotificationCenter 
                   notifications={data.notifications || []}
                   onClose={() => setIsNotificationCenterOpen(false)}
                   onClearAll={handleClearAllNotifications}
                   onMarkAllRead={handleMarkAllRead}
                   onMarkRead={handleMarkRead}
                   onDeleteOne={handleDeleteNotification}
                   navigateTo={handleNavigateFromNotification}
               />
           )}
           
           {isContactsOpen && (
               <ContactsPanel 
                   isOpen={isContactsOpen}
                   user={session?.user}
                   onClose={() => setIsContactsOpen(false)}
                   onStartChat={handleStartFloatingChat}
                   onlineUsers={onlineUsers}
               />
           )}
           
           <FloatingChatsManager 
               activeChats={activeFloatingChats}
               user={session?.user}
               onCloseChat={handleCloseFloatingChat}
           />
        </>
     )}
     
     <div className="flex-1 flex flex-col h-full w-full overflow-hidden relative">
       {!hideAppChrome && <header className="md:hidden bg-white dark:bg-[#09090b] border-b border-zinc-200 dark:border-zinc-800/80 p-4 flex justify-between items-center z-20">
         <h1 className="font-semibold text-base tracking-tight text-zinc-900 dark:text-white">{data.customLabels?.appName || 'Freelance Cockpit'}</h1>
         <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} className="px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-[#141416] border border-zinc-200 dark:border-zinc-800 rounded-lg">Menu</button>
       </header>}
       
       <main className={`flex-1 overflow-y-auto custom-scrollbar ${isWorkspace ? 'p-0 overflow-hidden' : ''}`}>
         <div className={`w-full ${isWorkspace ? 'h-full' : 'px-6'}`}> 
           {renderContent()} 
         </div>
       </main>
     </div>

     <GlobalSearch 
         data={data} 
         setView={setView} 
         isOpen={isSearchOpen} 
         initialQuery={searchSeed}
         onClose={() => { setIsSearchOpen(false); setSearchSeed(''); }} 
         onToggle={() => { setSearchSeed(''); setIsSearchOpen(prev => !prev); }} 
     />

     {idleWarningSeconds !== null && (
       <div className="fixed bottom-5 right-5 z-[140] px-4 py-3 rounded-2xl bg-zinc-950/95 text-white border border-zinc-800 shadow-2xl backdrop-blur-xl flex items-center gap-3 animate-in slide-in-from-bottom-2 fade-in">
         <Clock size={16} className="text-amber-400 shrink-0" />
         <div className="text-xs leading-snug">
           <span className="font-semibold block">Inactivité détectée</span>
           <span className="text-zinc-400 font-mono tabular-nums">Déconnexion dans {idleWarningSeconds}s</span>
         </div>
         <button
           type="button"
           onClick={resetIdleActivity}
           className="px-3 py-1.5 rounded-xl bg-white text-[#09090b] text-xs font-bold hover:bg-zinc-200 transition-colors shrink-0"
         >
           Rester connecté
         </button>
       </div>
     )}
   </div>
 );
}












