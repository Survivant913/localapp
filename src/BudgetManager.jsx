import { useState, useEffect, useMemo } from 'react';
import { 
    Wallet, TrendingUp, TrendingDown, CreditCard, PiggyBank, LineChart, 
    ShieldCheck, Plus, ChevronUp, ChevronDown, ShoppingCart, Trash2, 
    Edit, CheckCircle2, X, Repeat, CalendarClock, List, Archive, AlertCircle, ArrowRightLeft,
    PieChart, Home, Navigation, Heart, Coffee, Laptop, Building, MoreHorizontal, Battery, ArrowDownCircle, ArrowUpCircle, Users, Eye, EyeOff, Calendar } from 'lucide-react';
import CalendarView from './CalendarView';
import { supabase } from './supabaseClient';
import { isValidEmail, normalizeEmail } from './utils/projectHelpers';
import { insertNotifications } from './utils/notificationRouting';
import {
    normalizeBudgetConfig,
    getTodayISO,
    toISODate,
    addDaysISO,
    calculateAccountBalance,
    calculateTotalBalance,
    getSimulatedFutureFlows,
    executeFutureBudgetOperation,
} from './utils/budgetEngine';
import BudgetDashboardTab from './components/budget/BudgetDashboardTab';
import BudgetTransactionsTab from './components/budget/BudgetTransactionsTab';
import BudgetAnalyticsTab from './components/budget/BudgetAnalyticsTab';
import BudgetForecastTab from './components/budget/BudgetForecastTab';
import BudgetPlannerTab from './components/budget/BudgetPlannerTab';
import BudgetRecurringTab from './components/budget/BudgetRecurringTab';
import BudgetDebtsTab from './components/budget/BudgetDebtsTab';

const CATEGORIES = [
    { id: 'alim', label: 'Alimentation & Courses', icon: ShoppingCart, color: 'text-orange-500 bg-orange-100 dark:bg-orange-900/30', hex: '#f97316' },
    { id: 'logement', label: 'Logement & Charges', icon: Home, color: 'text-zinc-900 dark:text-white bg-blue-100 dark:bg-blue-900/30', hex: '#3b82f6' },
    { id: 'abos', label: 'Abonnements & Logiciels', icon: Repeat, color: 'text-purple-500 bg-purple-100 dark:bg-purple-900/30', hex: '#a855f7' },
    { id: 'transports', label: 'Transports & Essence', icon: Navigation, color: 'text-teal-500 bg-teal-100 dark:bg-teal-900/30', hex: '#14b8a6' },
    { id: 'sante', label: 'Santé & Mutuelle', icon: Heart, color: 'text-red-500 bg-red-100 dark:bg-red-900/30', hex: '#ef4444' },
    { id: 'loisirs', label: 'Loisirs & Restaurants', icon: Coffee, color: 'text-yellow-500 bg-yellow-100 dark:bg-yellow-900/30', hex: '#eab308' },
    { id: 'matos', label: 'Matériel Pro', icon: Laptop, color: 'text-zinc-900 dark:text-white bg-indigo-100 dark:bg-indigo-900/30', hex: '#6366f1' },
    { id: 'urssaf', label: 'URSSAF & Impôts', icon: Building, color: 'text-gray-500 bg-gray-100 dark:bg-[#141416]', hex: '#6b7280' },
    { id: 'frais_bancaires', label: 'Frais bancaires', icon: CreditCard, color: 'text-slate-500 bg-slate-100 dark:bg-[#141416]', hex: '#64748b' },
    { id: 'autre', label: 'Autre Dépense', icon: MoreHorizontal, color: 'text-slate-400 bg-slate-100 dark:bg-[#141416]', hex: '#94a3b8' },
    { id: 'salaire', label: 'Revenu / Chiffre d\'Affaires', icon: Wallet, color: 'text-green-500 bg-green-100 dark:bg-green-900/30', hex: '#22c55e' }
];

export default function BudgetManager({ data, updateData, initialTab }) {
    if (!data) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="text-gray-400 animate-pulse">Chargement des finances...</div>
            </div>
        );
    }

    const budgetData = data?.budget || { transactions: [], recurring: [], scheduled: [], planner: { base: 0, items: [] }, accounts: [] };
    const currentUserId = data?.profile?.id || null;
    const currentEmail = normalizeEmail(data?.profile?.email);
    const myAccountShareSet = useMemo(() => new Set(
        (data?.account_shares || [])
            .filter(s => currentEmail && normalizeEmail(s?.user_email) === currentEmail)
            .map(s => String(s.account_id))
    ), [data?.account_shares, currentEmail]);

    const rawAccountsList = Array.isArray(budgetData.accounts) ? budgetData.accounts : [];
    const accessibleAccounts = rawAccountsList.filter(
        a => a && (!a.user_id || !currentUserId || String(a.user_id) === String(currentUserId) || myAccountShareSet.has(String(a.id)))
    );
    const accounts = accessibleAccounts.length > 0
        ? accessibleAccounts
        : [{ id: '1', name: "Compte Courant" }];

    const validAccountIdsSet = new Set(accounts.map(a => String(a.id)));
    const transactionsList = (Array.isArray(budgetData.transactions) ? budgetData.transactions : [])
        .filter(t => validAccountIdsSet.has(String(t.accountId || t.account_id)));
    const recurringList = (Array.isArray(budgetData.recurring) ? budgetData.recurring : [])
        .filter(r => validAccountIdsSet.has(String(r.accountId || r.account_id)));
    const scheduledList = (Array.isArray(budgetData.scheduled) ? budgetData.scheduled : [])
        .filter(s => validAccountIdsSet.has(String(s.accountId || s.account_id)));
    
    const planner = { items: [], safetyBases: {}, ...budgetData.planner };

    const [activeTab, setActiveTab] = useState(initialTab || 'dashboard');
    
    const [amount, setAmount] = useState('');
    const [desc, setDesc] = useState('');
    const [type, setType] = useState('expense');
    const [category, setCategory] = useState('autre'); 
    const [selectedAccountId, setSelectedAccountId] = useState(accounts[0]?.id || '');
    const [targetAccountId, setTargetAccountId] = useState(accounts.length > 1 ? accounts[1].id : accounts[0]?.id);
    const [scheduleDate, setScheduleDate] = useState('');
    const [recurDay, setRecurDay] = useState(1);
    const [recurEndDate, setRecurEndDate] = useState('');
    const [plannerTargetId, setPlannerTargetId] = useState(accounts[0]?.id || '');
    const [plannerBaseInput, setPlannerBaseInput] = useState('');
    const [plannerItemName, setPlannerItemName] = useState('');
    const [plannerItemCost, setPlannerItemCost] = useState('');
    const [plannerItemAccount, setPlannerItemAccount] = useState(accounts[0]?.id || '');
    const [newAccountName, setNewAccountName] = useState('');
    const [newAccountSafetyBase, setNewAccountSafetyBase] = useState('');
    const [accountSafetyDrafts, setAccountSafetyDrafts] = useState({});
    const [editingAccountId, setEditingAccountId] = useState(null);
    const [editingAccountName, setEditingAccountName] = useState('');
    const [deletingAccountId, setDeletingAccountId] = useState(null);
    const [sharingAccountId, setSharingAccountId] = useState(null);
    const [shareEmail, setShareEmail] = useState('');
    const [shareFeedback, setShareFeedback] = useState('');

    const activeSharingAccount = sharingAccountId
        ? accounts.find(a => String(a.id) === String(sharingAccountId) && (!a.user_id || !currentUserId || String(a.user_id) === String(currentUserId))) || null
        : null;

    const [showArchived, setShowArchived] = useState(false);
    const [forecastAccount, setForecastAccount] = useState('total');
    const [historyLimit, setHistoryLimit] = useState(5);

    const [statsPeriod, setStatsPeriod] = useState(30);
    const [statsAccountId, setStatsAccountId] = useState('total');
    const [tagFilter, setTagFilter] = useState('');

    const baseSettings = useMemo(
        () => ({ ...(data?.profile?.settings || {}), ...(data?.settings || {}) }),
        [data?.profile?.settings, data?.settings]
    );

    const budgetConfig = useMemo(
        () => normalizeBudgetConfig(baseSettings),
        [baseSettings]
    );

    const updateBudgetSettings = (patch) => {
        const mergedSettings = {
            ...baseSettings,
            ...patch,
        };
        updateData(
            {
                ...data,
                settings: mergedSettings,
                profile: { ...(data?.profile || {}), settings: mergedSettings },
            },
            currentUserId ? { table: 'profiles', id: currentUserId, data: { settings: mergedSettings }, action: 'update' } : null
        );
    };

    useEffect(() => {
        const val = planner.safetyBases?.[plannerTargetId] || 0;
        setPlannerBaseInput(val === 0 ? '' : val);
    }, [plannerTargetId, planner.safetyBases]);

    // DeepLink depuis NotificationCenter (bascule sur l'onglet financier approprié)
    useEffect(() => {
        const validTabs = new Set(['dashboard', 'transactions', 'accounts', 'planner', 'analytics', 'forecast', 'recurring', 'debts', 'calendar']);
        const applyDeepLink = (raw = null) => {
            try {
                const dl = raw || JSON.parse(localStorage.getItem('pendingDeepLink') || 'null');
                if (!dl || dl.type !== 'budget') return;
                if (dl.timestamp && Date.now() - dl.timestamp > 15000) {
                    localStorage.removeItem('pendingDeepLink');
                    return;
                }
                if (dl.subTab && validTabs.has(dl.subTab)) {
                    setActiveTab(dl.subTab);
                } else if (dl.itemId) {
                    setActiveTab('accounts');
                }
                localStorage.removeItem('pendingDeepLink');
            } catch {
                // ignore
            }
        };

        applyDeepLink();
        const onDeepLinkEvt = (e) => applyDeepLink(e?.detail || null);
        window.addEventListener('alife:deeplink', onDeepLinkEvt);
        return () => window.removeEventListener('alife:deeplink', onDeepLinkEvt);
    }, []);

    useEffect(() => {
        if (type === 'income') setCategory('salaire');
        else if (type === 'expense' && category === 'salaire') setCategory('autre');
    }, [type]);

    const round2 = (num) => Math.round((parseFloat(num) || 0) * 100) / 100;

    const parseAmount = (val) => { 
        if (!val) return 0; 
        try {
            const cleanVal = val.toString().replace(/,/g, '.').replace(/\s/g, ''); 
            const floatVal = parseFloat(cleanVal); 
            return isNaN(floatVal) ? 0 : round2(floatVal); 
        } catch (e) { return 0; }
    };

    const formatCurrency = (val) => {
        try {
            return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(val || 0);
        } catch (e) { return "0,00 €"; }
    };

    const parseLocalDate = (dateStr) => { 
        if (!dateStr) return new Date(); 
        try {
            if (dateStr instanceof Date) return dateStr;
            if (typeof dateStr === 'string') {
                const cleanStr = dateStr.split('T')[0]; 
                const parts = cleanStr.split('-');
                if (parts.length === 3) {
                    return new Date(parts[0], parts[1] - 1, parts[2]);
                }
            }
            return new Date(dateStr); 
        } catch (e) {
            return new Date(); 
        }
    };

    useEffect(() => {}, [scheduledList.length, recurringList.length]);

    const getBalanceForAccount = (accId) => calculateAccountBalance(transactionsList, accId);

    const currentTotalBalance = calculateTotalBalance(
        accounts,
        transactionsList,
        budgetConfig.hiddenAccounts,
        'ALL'
    );

    const endOfMonthForecast = useMemo(() => {
        const todayISO = getTodayISO();
        const [y, m] = todayISO.split('-').map(Number);
        const endOfMonthDate = new Date(y, m, 0);
        const endOfMonthISO = toISODate(endOfMonthDate);
        const accountFilter = forecastAccount === 'total' ? 'ALL' : forecastAccount;

        let projected = calculateTotalBalance(
            accounts,
            transactionsList,
            budgetConfig.hiddenAccounts,
            accountFilter,
            todayISO
        );

        const futureFlows = getSimulatedFutureFlows(
            scheduledList,
            recurringList,
            budgetConfig.recurringMeta,
            accounts,
            budgetConfig.hiddenAccounts,
            addDaysISO(todayISO, 1),
            endOfMonthISO,
            accountFilter
        );

        futureFlows.forEach(f => {
            projected += f.impact;
        });

        return round2(projected);
    }, [accounts, transactionsList, scheduledList, recurringList, budgetConfig.hiddenAccounts, budgetConfig.recurringMeta, forecastAccount]);

    const processedPlannerItems = useMemo(() => {
        const simulatedBalances = {};
        accounts.forEach(acc => {
            const realBalance = getBalanceForAccount(acc.id);
            const safety = planner.safetyBases?.[acc.id] || 0;
            simulatedBalances[acc.id] = Math.max(0, realBalance - safety);
        });

        return (planner.items || []).map(item => {
            const targetAcc = item.targetAccountId || accounts[0].id;
            const liquidityOnAccount = simulatedBalances[targetAcc] || 0;
            const cost = parseFloat(item.cost || 0);
            const allocated = Math.min(cost, liquidityOnAccount);
            simulatedBalances[targetAcc] -= allocated;
            
            const pct = cost > 0 ? Math.min(100, (allocated / cost) * 100) : 0;
            let dateStr = "Dispo !";
            
            if (pct < 100) {
                const currentRealBalance = getBalanceForAccount(targetAcc);
                const safetyTarget = planner.safetyBases?.[targetAcc] || 0;
                let securityDrag = 0;
                if (currentRealBalance < safetyTarget) securityDrag = safetyTarget - currentRealBalance;
                
                let remainingToSave = (cost - allocated) + Math.max(0, securityDrag);
                let simulationDate = new Date();
                let monthsPassed = 0;
                let isPossible = false;

                while (monthsPassed < 120) {
                    monthsPassed++;
                    simulationDate.setMonth(simulationDate.getMonth() + 1);
                    let monthlyIn = 0;
                    let monthlyOut = 0;

                    recurringList.forEach(r => {
                        const isActive = !r.endDate || parseLocalDate(r.endDate) >= simulationDate;
                        if (isActive) {
                            const amt = parseFloat(r.amount || 0);
                            if (r.type === 'income') {
                                if (String(r.accountId) === String(targetAcc) || (!r.accountId && String(targetAcc) === String(accounts[0].id))) monthlyIn += amt;
                            } else if (r.type === 'expense') {
                                if (String(r.accountId) === String(targetAcc)) monthlyOut += amt;
                            } else if (r.type === 'transfer') {
                                if (String(r.accountId) === String(targetAcc)) monthlyOut += amt;
                                if (String(r.targetAccountId) === String(targetAcc)) monthlyIn += amt;
                            }
                        }
                    });

                    scheduledList.forEach(s => {
                        const sDate = parseLocalDate(s.date);
                        if (s.status === 'pending' && sDate.getMonth() === simulationDate.getMonth() && sDate.getFullYear() === simulationDate.getFullYear()) {
                            const amt = parseFloat(s.amount || 0);
                            if (s.type === 'income') {
                                if (String(s.accountId) === String(targetAcc) || (!s.accountId && String(targetAcc) === String(accounts[0].id))) monthlyIn += amt;
                            } else if (s.type === 'expense') {
                                if (String(s.accountId) === String(targetAcc)) monthlyOut += amt;
                            } else if (s.type === 'transfer') {
                                if (String(s.accountId) === String(targetAcc)) monthlyOut += amt;
                                if (String(s.targetAccountId) === String(targetAcc)) monthlyIn += amt;
                            }
                        }
                    });

                    let monthlySavings = monthlyIn - monthlyOut;
                    if (monthlySavings > 0) remainingToSave -= monthlySavings;
                    if (remainingToSave <= 0) { isPossible = true; break; }
                }

                if (isPossible) dateStr = simulationDate.toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' });
                else dateStr = "Impossible (Revenus insuffisants)";
            }
            return { ...item, allocated: round2(allocated), pct: round2(pct), dateStr, targetAccName: accounts.find(a=>a.id === targetAcc)?.name };
        });
    }, [planner.items, planner.safetyBases, budgetData.transactions, budgetData.recurring, budgetData.scheduled, accounts]);

    const forecastData = useMemo(() => {
        const today = new Date();
        let projectedBalance = endOfMonthForecast;
        const monthsData = [];
        for (let i = 1; i <= 12; i++) {
            const targetDate = new Date(today.getFullYear(), today.getMonth() + i, 1);
            const monthName = targetDate.toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' });
            const monthIndex = targetDate.getMonth();
            const year = targetDate.getFullYear();
            let monthlyChange = 0;

            recurringList.forEach(r => {
                const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
                const clampedDay = Math.min(r.dayOfMonth, daysInMonth);
                const occurrenceDate = new Date(year, monthIndex, clampedDay);
                if (r.endDate && parseLocalDate(r.endDate) < occurrenceDate) return;
                const amt = parseFloat(r.amount || 0);
                if (r.type === 'transfer') {
                    if (forecastAccount === 'total') return;
                    if (String(r.accountId) === String(forecastAccount)) monthlyChange -= amt;
                    if (String(r.targetAccountId) === String(forecastAccount)) monthlyChange += amt;
                } else {
                    if (forecastAccount !== 'total' && String(r.accountId) !== String(forecastAccount)) return;
                    monthlyChange += (r.type === 'income' ? amt : -amt);
                }
            });

            scheduledList.forEach(s => {
                if (s.status !== 'pending') return;
                const sDate = parseLocalDate(s.date);
                if (sDate.getMonth() === monthIndex && sDate.getFullYear() === year) {
                    const amt = parseFloat(s.amount || 0);
                    if (s.type === 'transfer') {
                        if (forecastAccount === 'total') return;
                        if (String(s.accountId) === String(forecastAccount)) monthlyChange -= amt;
                        if (String(s.targetAccountId) === String(forecastAccount)) monthlyChange += amt;
                    } else {
                        if (forecastAccount !== 'total' && String(s.accountId) !== String(forecastAccount)) return;
                        monthlyChange += (s.type === 'income' ? amt : -amt);
                    }
                }
            });

            projectedBalance += monthlyChange;
            monthsData.push({ label: monthName, endBalance: round2(projectedBalance), change: round2(monthlyChange) });
        }
        return monthsData;
    }, [budgetData, forecastAccount, endOfMonthForecast]);


    const evolutionChartData = useMemo(() => {
        const today = new Date();
        today.setHours(0,0,0,0);
        
        let baseBalance = statsAccountId === 'total' ? currentTotalBalance : getBalanceForAccount(statsAccountId);
        
        let minBal = baseBalance;
        let maxBal = baseBalance;

        const pastBalances = [];
        let tempBal = baseBalance;
        
        for (let i = 0; i <= 30; i++) {
            const d = new Date(today);
            d.setDate(today.getDate() - i); 
            
            pastBalances.unshift({ date: new Date(d), balance: tempBal, isFuture: false });
            
            const dayTx = transactionsList.filter(t => {
                const tDate = parseLocalDate(t.date);
                return tDate.getDate() === d.getDate() && tDate.getMonth() === d.getMonth() && tDate.getFullYear() === d.getFullYear();
            });
            
            let dayChange = 0;
            dayTx.forEach(t => {
                if (statsAccountId !== 'total' && String(t.accountId || accounts[0].id) !== String(statsAccountId)) return;
                if (t.type === 'income') dayChange += parseFloat(t.amount || 0);
                else dayChange -= parseFloat(t.amount || 0);
            });
            
            tempBal -= dayChange; 
        }

        const futureBalances = [];
        tempBal = baseBalance; 
        
        for (let i = 1; i <= 30; i++) {
            const d = new Date(today);
            d.setDate(today.getDate() + i);
            
            let dayChange = 0;
            recurringList.forEach(r => {
                if (r.endDate && parseLocalDate(r.endDate) < d) return;
                const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
                const effectiveDay = Math.min(r.dayOfMonth, daysInMonth);
                if (effectiveDay === d.getDate()) {
                    const amt = parseFloat(r.amount || 0);
                    if (r.type === 'transfer') {
                        if (statsAccountId !== 'total') {
                            if (String(r.accountId) === String(statsAccountId)) dayChange -= amt;
                            if (String(r.targetAccountId) === String(statsAccountId)) dayChange += amt;
                        }
                    } else {
                        if (statsAccountId === 'total' || String(r.accountId) === String(statsAccountId)) {
                            dayChange += (r.type === 'income' ? amt : -amt);
                        }
                    }
                }
            });

            scheduledList.forEach(s => {
                if (s.status !== 'pending') return;
                const sDate = parseLocalDate(s.date);
                if (sDate.getDate() === d.getDate() && sDate.getMonth() === d.getMonth() && sDate.getFullYear() === d.getFullYear()) {
                    const amt = parseFloat(s.amount || 0);
                    if (s.type === 'transfer') {
                        if (statsAccountId !== 'total') {
                            if (String(s.accountId) === String(statsAccountId)) dayChange -= amt;
                            if (String(s.targetAccountId) === String(statsAccountId)) dayChange += amt;
                        }
                    } else {
                        if (statsAccountId === 'total' || String(s.accountId) === String(statsAccountId)) {
                            dayChange += (s.type === 'income' ? amt : -amt);
                        }
                    }
                }
            });

            tempBal += dayChange;
            futureBalances.push({ date: new Date(d), balance: tempBal, isFuture: true });
        }

        const combined = [...pastBalances, ...futureBalances];
        combined.forEach(pt => {
            if (pt.balance < minBal) minBal = pt.balance;
            if (pt.balance > maxBal) maxBal = pt.balance;
        });
        
        const padding = Math.max((maxBal - minBal) * 0.1, 100);
        return { points: combined, min: minBal - padding, max: maxBal + padding, todayIndex: 30 };
    }, [transactionsList, recurringList, scheduledList, statsAccountId, currentTotalBalance, accounts]);

    const bezierCommand = (point) => {
        return `L ${point[0]},${point[1]}`;
    };


    const analyticsData = useMemo(() => {
        const today = new Date();
        const pastDate = new Date();
        pastDate.setDate(today.getDate() - statsPeriod);

        const filteredTransactions = transactionsList.filter(t => {
            const tDate = parseLocalDate(t.date);
            if (tDate < pastDate || tDate > today) return false;
            if (statsAccountId !== 'total' && String(t.accountId || accounts[0].id) !== String(statsAccountId)) return false;
            return true;
        });

        let totalIn = 0;
        let totalOut = 0;
        const categoryTotals = {};

        filteredTransactions.forEach(t => {
            const amt = parseFloat(t.amount || 0);
            if (t.type === 'income') {
                totalIn += amt;
            } else if (t.type === 'expense') {
                totalOut += amt;
                const cat = t.category || 'autre';
                categoryTotals[cat] = (categoryTotals[cat] || 0) + amt;
            }
        });

        const sortedCategories = Object.keys(categoryTotals)
            .map(cat => {
                const conf = CATEGORIES.find(c => c.id === cat) || CATEGORIES.find(c => c.id === 'autre');
                return { id: cat, amount: categoryTotals[cat], ...conf };
            })
            .sort((a, b) => b.amount - a.amount);

        const top5 = filteredTransactions
            .filter(t => t.type === 'expense')
            .sort((a, b) => parseFloat(b.amount) - parseFloat(a.amount))
            .slice(0, 5);

        const currentBalance = statsAccountId === 'total' ? currentTotalBalance : getBalanceForAccount(statsAccountId);
        const monthlyBurnRate = statsPeriod > 0 ? (totalOut / statsPeriod) * 30 : 0;
        const runwayMonths = monthlyBurnRate > 0 ? round2(currentBalance / monthlyBurnRate) : 999;

        return { totalIn, totalOut, sortedCategories, top5, runwayMonths, currentBalance, monthlyBurnRate };
    }, [transactionsList, statsPeriod, statsAccountId, currentTotalBalance, accounts]);

    const getNoonDate = (dateObj = new Date()) => {
        const d = new Date(dateObj);
        d.setHours(12, 0, 0, 0);
        return d.toISOString();
    };

    const addAccount = () => { 
        if(!newAccountName.trim()) return;
        const newAcc = { id: Date.now().toString(), name: newAccountName.trim() };
        const initSecu = parseAmount(newAccountSafetyBase) || 0;
        const nextSafetyBases = initSecu > 0 ? { ...planner.safetyBases, [newAcc.id]: initSecu } : planner.safetyBases;
        updateData(
            { ...data, budget: { ...budgetData, accounts: [...accounts, newAcc], planner: { ...planner, safetyBases: nextSafetyBases } } },
            { table: 'accounts', data: newAcc, action: 'insert' }
        ); 
        setNewAccountName('');
        setNewAccountSafetyBase('');
    };

    const deleteAccount = (id) => { 
        if (accounts.length <= 1) return;
        const targetAcc = accounts.find(a => String(a.id) === String(id));
        if (targetAcc?.user_id && currentUserId && String(targetAcc.user_id) !== String(currentUserId)) return;
        const idStr = String(id);
        const nextSafetyBases = { ...(planner.safetyBases || {}) };
        delete nextSafetyBases[id];

        updateData(
            (prev) => {
                const prevBudget = prev?.budget || {};
                const prevPlanner = prevBudget.planner || {};
                const cleanBases = { ...(prevPlanner.safetyBases || {}) };
                delete cleanBases[id];
                return {
                    ...prev,
                    account_shares: (prev?.account_shares || []).filter(s => String(s.account_id) !== idStr),
                    budget: {
                        ...prevBudget,
                        accounts: (prevBudget.accounts || []).filter(a => String(a.id) !== idStr),
                        transactions: (prevBudget.transactions || []).filter(t => String(t.accountId || t.account_id) !== idStr),
                        recurring: (prevBudget.recurring || []).filter(r => String(r.accountId || r.account_id) !== idStr),
                        scheduled: (prevBudget.scheduled || []).filter(s => String(s.accountId || s.account_id) !== idStr),
                        planner: {
                            ...prevPlanner,
                            items: (prevPlanner.items || []).filter(i => String(i.targetAccountId || i.target_account_id) !== idStr),
                            safetyBases: cleanBases,
                        },
                    },
                };
            },
            [
                { table: 'transactions', filter: { column: 'account_id', value: id }, action: 'delete' },
                { table: 'recurring', filter: { column: 'account_id', value: id }, action: 'delete' },
                { table: 'scheduled', filter: { column: 'account_id', value: id }, action: 'delete' },
                { table: 'planner_items', filter: { column: 'target_account_id', value: id }, action: 'delete' },
                { table: 'safety_bases', filter: { column: 'account_id', value: id }, action: 'delete' },
                { table: 'account_shares', filter: { column: 'account_id', value: id }, action: 'delete' },
                { table: 'accounts', id: id, action: 'delete' },
            ]
        );
        if (String(forecastAccount) === idStr) setForecastAccount('total');
        setDeletingAccountId(null);
    };

    const startEditAccount = (acc) => { setEditingAccountId(acc.id); setEditingAccountName(acc.name); };
    
    const saveEditAccount = () => { 
        updateData({ 
            ...data, 
            budget: { ...budgetData, accounts: accounts.map(a => a.id === editingAccountId ? { ...a, name: editingAccountName } : a) } 
        }, {
            table: 'accounts', id: editingAccountId, data: { name: editingAccountName }, action: 'update' 
        }); 
        setEditingAccountId(null); 
    };

    const addTransaction = () => {
        if(!amount || !desc) return;
        let newTransactions = [];
        const commonData = { id: Date.now(), amount: parseAmount(amount), date: getNoonDate(), archived: false, category };
        
        let dbActionData = null; 

        if (type === 'transfer') {
            if (selectedAccountId === targetAccountId) { alert("Veuillez sélectionner deux comptes différents pour un virement."); return; }
            const sourceName = accounts.find(a => a.id === selectedAccountId)?.name;
            const targetName = accounts.find(a => a.id === targetAccountId)?.name;
            
            const t1 = { ...commonData, id: Date.now(), type: 'expense', description: `Virement vers ${targetName} : ${desc}`, accountId: selectedAccountId };
            const t2 = { ...commonData, id: Date.now() + 1, type: 'income', description: `Virement reçu de ${sourceName} : ${desc}`, accountId: targetAccountId };
            
            newTransactions.push(t1, t2);
        } else {
            const t = { ...commonData, type, description: desc, accountId: selectedAccountId };
            newTransactions.push(t);
            dbActionData = { table: 'transactions', data: { ...t, account_id: t.accountId }, action: 'insert' };
        }
        
        updateData(
            { ...data, budget: { ...budgetData, transactions: [...newTransactions, ...transactionsList] } },
            dbActionData
        );
        setAmount(''); setDesc(''); setActiveTab('dashboard');
    };

    const addScheduled = () => { 
        if(!amount || !desc || !scheduleDate) return; 
        if (type === 'transfer' && selectedAccountId === targetAccountId) {
            alert("Veuillez sélectionner deux comptes différents pour un virement.");
            return;
        }

        const newSch = { 
            id: Date.now(), type, amount: parseAmount(amount), description: desc, category,
            date: scheduleDate, 
            status: 'pending', accountId: selectedAccountId, 
            targetAccountId: type === 'transfer' ? targetAccountId : null,
            target_account_id: type === 'transfer' ? targetAccountId : null 
        }; 
        
        updateData(
            { ...data, budget: { ...budgetData, scheduled: [...scheduledList, newSch].sort((a,b) => new Date(a.date) - new Date(b.date)) } },
            { table: 'scheduled', data: { ...newSch, account_id: newSch.accountId, target_account_id: newSch.targetAccountId }, action: 'insert' }
        ); 
        setAmount(''); setDesc(''); setScheduleDate(''); setActiveTab('dashboard'); 
    };
    
    const addRecurring = () => { 
        if(!amount || !desc) return;
        if (type === 'transfer' && selectedAccountId === targetAccountId) {
            alert("Veuillez sélectionner deux comptes différents pour un virement.");
            return;
        }
        
        const today = new Date();
        const currentDay = today.getDate();
        const targetDay = parseInt(recurDay);
        
        let targetYear = today.getFullYear();
        let targetMonth = today.getMonth();

        if (targetDay < currentDay) {
            targetMonth++;
            if (targetMonth > 11) { targetMonth = 0; targetYear++; }
        }
        
        const daysInTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
        const dayToSet = Math.min(targetDay, daysInTargetMonth);
        
        const initialNextDate = new Date(targetYear, targetMonth, dayToSet, 12, 0, 0);

        const newRec = { 
            id: Date.now(), 
            type, 
            amount: parseAmount(amount), 
            description: desc, category, 
            dayOfMonth: targetDay, 
            endDate: recurEndDate || null, 
            accountId: selectedAccountId, 
            targetAccountId: type === 'transfer' ? targetAccountId : null, 
            target_account_id: type === 'transfer' ? targetAccountId : null, 
            nextDueDate: initialNextDate.toISOString() 
        }; 
        
        updateData(
            { ...data, budget: { ...budgetData, recurring: [...recurringList, newRec].sort((a,b) => a.dayOfMonth - b.dayOfMonth) } },
            { table: 'recurring', data: { ...newRec, account_id: newRec.accountId, target_account_id: newRec.targetAccountId, day_of_month: newRec.dayOfMonth, end_date: newRec.endDate, next_due_date: newRec.nextDueDate }, action: 'insert' }
        ); 
        setAmount(''); setDesc(''); setRecurEndDate(''); setActiveTab('dashboard'); 
    };

    const deleteItem = (collection, id) => { 
        const map = { 'transactions': 'transactions', 'recurring': 'recurring', 'scheduled': 'scheduled' };
        const targetList = Array.isArray(budgetData[collection]) ? budgetData[collection] : [];
        const itemToDel = targetList.find(i => i.id === id);
        updateData({ ...data, budget: { ...budgetData, [collection]: targetList.filter(i => i.id !== id) } }, { table: map[collection], id: id, data: { accountId: itemToDel?.accountId }, action: 'delete' }); 
    };
    
    const archiveTransaction = (id) => { 
        const newTransactions = transactionsList.map(t => t.id === id ? { ...t, archived: !t.archived } : t); 
        const target = newTransactions.find(t => t.id === id);
        updateData(
            { ...data, budget: { ...budgetData, transactions: newTransactions } },
            { table: 'transactions', id: id, data: { archived: target.archived, account_id: target.accountId || target.account_id }, action: 'update' }
        ); 
    };
    
    const savePlannerBase = () => { 
        const newBases = { ...planner.safetyBases, [plannerTargetId]: parseAmount(plannerBaseInput) || 0 }; 
        updateData({ ...data, budget: { ...budgetData, planner: { ...planner, safetyBases: newBases } } }); 
    };

    const addPlannerItem = () => { 
        if (!plannerItemName || !plannerItemCost) return; 
        const targetAcc = plannerItemAccount || accounts[0]?.id;
        if (!targetAcc) return;
        const newItem = { id: Date.now(), name: plannerItemName, cost: parseAmount(plannerItemCost), targetAccountId: targetAcc };
        updateData(
            { ...data, budget: { ...budgetData, planner: { ...planner, items: [...(planner.items || []), newItem] } } },
            { table: 'planner_items', data: { ...newItem, target_account_id: newItem.targetAccountId }, action: 'insert' }
        ); 
        setPlannerItemName(''); setPlannerItemCost(''); 
    };

    const deletePlannerItem = (id) => {
        const idStr = String(id);
        const hadPinned = Array.isArray(baseSettings?.pinnedPlannerIds) && baseSettings.pinnedPlannerIds.some(p => String(p) === idStr);
        const hasCategoryEntry = baseSettings?.plannerCategories && Object.prototype.hasOwnProperty.call(baseSettings.plannerCategories, idStr);
        const nextPinned = hadPinned
            ? baseSettings.pinnedPlannerIds.filter(p => String(p) !== idStr)
            : baseSettings?.pinnedPlannerIds;
        let nextCategories = baseSettings?.plannerCategories;
        if (hasCategoryEntry) {
            nextCategories = { ...baseSettings.plannerCategories };
            delete nextCategories[idStr];
        }
        const settingsChanged = hadPinned || hasCategoryEntry;
        const nextSettings = settingsChanged
            ? {
                ...baseSettings,
                ...(nextPinned !== undefined ? { pinnedPlannerIds: nextPinned } : {}),
                ...(hasCategoryEntry ? { plannerCategories: nextCategories } : {}),
            }
            : baseSettings;
        const dbReqs = [{ table: 'planner_items', id: id, action: 'delete' }];
        if (settingsChanged && currentUserId) {
            dbReqs.push({ table: 'profiles', id: currentUserId, data: { settings: nextSettings }, action: 'update' });
        }
        updateData(
            {
                ...data,
                ...(settingsChanged ? { settings: nextSettings, profile: { ...(data?.profile || {}), settings: nextSettings } } : {}),
                budget: { ...budgetData, planner: { ...planner, items: (planner.items || []).filter(i => i.id !== id) } },
            },
            dbReqs
        );
    };

    const movePlannerItem = (index, direction) => { 
        const items = [...(planner.items || [])]; 
        if (direction === 'up' && index > 0) { [items[index], items[index - 1]] = [items[index - 1], items[index]]; } 
        else if (direction === 'down' && index < items.length - 1) { [items[index], items[index + 1]] = [items[index + 1], items[index]]; } 
        updateData({ ...data, budget: { ...budgetData, planner: { ...planner, items } } }); 
    };

    const buyPlannerItem = (item) => { 
        if(window.confirm(`Confirmer l'achat de "${item.name}" pour ${formatCurrency(item.cost)} ?`)) { 
            const newTransaction = { 
                id: Date.now(), 
                amount: item.cost, 
                date: getNoonDate(), 
                archived: false, 
                type: 'expense', 
                description: `Achat planifié : ${item.name}`, 
                accountId: item.targetAccountId || accounts[0].id,
                category: item.category || baseSettings?.plannerCategories?.[item.id] || 'autre'
            }; 
            
            const newTransactions = [newTransaction, ...transactionsList]; 
            const newItems = (planner.items || []).filter(i => i.id !== item.id); 
            const idStr = String(item.id);
            const hadPinned = Array.isArray(baseSettings?.pinnedPlannerIds) && baseSettings.pinnedPlannerIds.some(p => String(p) === idStr);
            const hasCategoryEntry = baseSettings?.plannerCategories && Object.prototype.hasOwnProperty.call(baseSettings.plannerCategories, idStr);
            const nextPinned = hadPinned
                ? baseSettings.pinnedPlannerIds.filter(p => String(p) !== idStr)
                : baseSettings?.pinnedPlannerIds;
            let nextCategories = baseSettings?.plannerCategories;
            if (hasCategoryEntry) {
                nextCategories = { ...baseSettings.plannerCategories };
                delete nextCategories[idStr];
            }
            const settingsChanged = hadPinned || hasCategoryEntry;
            const nextSettings = settingsChanged
                ? {
                    ...baseSettings,
                    ...(nextPinned !== undefined ? { pinnedPlannerIds: nextPinned } : {}),
                    ...(hasCategoryEntry ? { plannerCategories: nextCategories } : {}),
                }
                : baseSettings;
            const dbReqs = [
                { table: 'transactions', data: { ...newTransaction, account_id: newTransaction.accountId }, action: 'insert' },
                { table: 'planner_items', id: item.id, action: 'delete' },
            ];
            if (settingsChanged && currentUserId) {
                dbReqs.push({ table: 'profiles', id: currentUserId, data: { settings: nextSettings }, action: 'update' });
            }

            updateData(
                {
                    ...data,
                    ...(settingsChanged ? { settings: nextSettings, profile: { ...(data?.profile || {}), settings: nextSettings } } : {}),
                    budget: { ...budgetData, transactions: newTransactions, planner: { ...planner, items: newItems } },
                },
                dbReqs
            ); 
        } 
    };
    
    const neededToReachBase = Math.max(0, (planner.safetyBases?.[plannerTargetId] || 0) - getBalanceForAccount(plannerTargetId));
    
    const visibleTransactions = transactionsList
        .filter(t => showArchived ? true : !t.archived)
        .sort((a, b) => new Date(b.date) - new Date(a.date));

    const displayedTransactions = visibleTransactions.slice(0, historyLimit);
    const visibleScheduled = scheduledList.filter(s => s.status === 'pending');

    const addShare = async () => {
        if (!activeSharingAccount) return;
        const cleanEmail = normalizeEmail(shareEmail);
        setShareFeedback('');
        if (!isValidEmail(cleanEmail)) {
            setShareFeedback('Adresse email invalide.');
            return;
        }
        if (cleanEmail === currentEmail) {
            setShareFeedback('Vous ne pouvez pas vous inviter vous-même.');
            return;
        }
        const alreadyShared = (data.account_shares || []).some(
            s => String(s.account_id) === String(activeSharingAccount.id) && normalizeEmail(s.user_email) === cleanEmail
        );
        if (alreadyShared) {
            setShareFeedback('Accès déjà accordé à cet email.');
            return;
        }
        const newShare = { id: crypto.randomUUID(), account_id: activeSharingAccount.id, user_email: cleanEmail };
        updateData(
            (prev) => ({
                ...prev,
                account_shares: [...(prev?.account_shares || []), newShare],
            }),
            { table: 'account_shares', data: newShare, action: 'insert' }
        );
        await insertNotifications(supabase, [
            {
                user_email: cleanEmail,
                title: 'Nouveau compte partagé',
                message: `${currentEmail || 'Un membre'} a partagé le compte « ${activeSharingAccount.name} » avec vous`,
                type: 'budget',
                link: '?module=budget&tab=accounts',
            },
        ]);
        setShareEmail('');
        setShareFeedback(`Accès accordé à ${cleanEmail}.`);
    };

    const removeShare = (share) => {
        if (!share?.id || !activeSharingAccount) return;
        const shareEmailClean = normalizeEmail(share.user_email);
        const accId = activeSharingAccount.id;
        updateData(
            (prev) => ({
                ...prev,
                account_shares: (prev?.account_shares || []).filter(
                    s => String(s.id) !== String(share.id) &&
                        !(shareEmailClean && String(s.account_id) === String(accId) && normalizeEmail(s.user_email) === shareEmailClean)
                ),
            }),
            { table: 'account_shares', id: share.id, data: { account_id: accId }, action: 'delete' }
        );
    };

    const toggleHiddenAccount = (accountId) => {
        const currentHidden = baseSettings?.hidden_accounts || [];
        let newHidden = [];
        if (currentHidden.includes(String(accountId))) {
            newHidden = currentHidden.filter(id => id !== String(accountId));
        } else {
            newHidden = [...currentHidden, String(accountId)];
        }
        updateBudgetSettings({ hidden_accounts: newHidden });
    };

    const handleAddTxFromTab = ({ type: txType, accountId, targetAccountId: tgtId, category: txCat, description: txDesc, amount: txAmt, date: txDate }, settingsPatch = null) => {
        const parsedAmt = parseAmount(txAmt);
        if (!parsedAmt || !txDesc) return;
        const isoDate = txDate ? `${txDate}T12:00:00.000Z` : getNoonDate();
        const baseId = Date.now();
        let newTransactions = [];
        let dbActionData = null;

        if (txType === 'transfer') {
            if (String(accountId) === String(tgtId)) { alert("Veuillez sélectionner deux comptes différents pour un virement."); return; }
            const sourceName = accounts.find(a => String(a.id) === String(accountId))?.name || 'Source';
            const targetName = accounts.find(a => String(a.id) === String(tgtId))?.name || 'Cible';
            const t1 = { id: baseId, amount: parsedAmt, date: isoDate, archived: false, category: txCat, type: 'expense', description: `Virement vers ${targetName} : ${txDesc}`, accountId };
            const t2 = { id: baseId + 1, amount: parsedAmt, date: isoDate, archived: false, category: txCat, type: 'income', description: `Virement reçu de ${sourceName} : ${txDesc}`, accountId: tgtId };
            newTransactions.push(t1, t2);
            dbActionData = {
                table: 'transactions',
                data: [
                    { ...t1, account_id: t1.accountId },
                    { ...t2, account_id: t2.accountId },
                ],
                action: 'insert',
            };
        } else {
            const t = { id: baseId, amount: parsedAmt, date: isoDate, archived: false, category: txCat, type: txType, description: txDesc, accountId };
            newTransactions.push(t);
            dbActionData = { table: 'transactions', data: { ...t, account_id: t.accountId }, action: 'insert' };
        }
        const nextPayload = { ...data, budget: { ...budgetData, transactions: [...newTransactions, ...transactionsList] } };
        if (settingsPatch) {
            const mergedSettings = { ...baseSettings, ...settingsPatch };
            nextPayload.settings = mergedSettings;
            nextPayload.profile = { ...(data?.profile || {}), settings: mergedSettings };
        }
        updateData(nextPayload, dbActionData);
    };

    const handleAddScheduledFromTab = ({ type: scType, accountId, targetAccountId: tgtId, category: scCat, description: scDesc, amount: scAmt, date: scDate }) => {
        const parsedAmt = parseAmount(scAmt);
        if (!parsedAmt || !scDesc || !scDate) return;
        if (scType === 'transfer' && String(accountId) === String(tgtId)) {
            alert("Veuillez sélectionner deux comptes différents pour un virement.");
            return;
        }
        const newSch = {
            id: Date.now(),
            type: scType,
            amount: parsedAmt,
            description: scDesc,
            category: scCat,
            date: scDate,
            status: 'pending',
            accountId,
            targetAccountId: scType === 'transfer' ? tgtId : null,
            target_account_id: scType === 'transfer' ? tgtId : null,
        };
        updateData(
            { ...data, budget: { ...budgetData, scheduled: [...scheduledList, newSch].sort((a, b) => new Date(a.date) - new Date(b.date)) } },
            { table: 'scheduled', data: { ...newSch, account_id: newSch.accountId, target_account_id: newSch.targetAccountId }, action: 'insert' }
        );
    };

    const handleValidateFutureItem = (item) => {
        const res = executeFutureBudgetOperation({ item, data });
        if (res) {
            updateData(res.nextData, res.dbReqs);
        }
    };

    const handleAddPlannerItemFromTab = ({ name: pName, cost: pCost, targetAccountId: pAccId, category: pCat }) => {
        const parsed = parseAmount(pCost);
        if (!pName || !parsed || !pAccId) return;
        const newItem = { id: Date.now(), name: pName, cost: parsed, targetAccountId: pAccId };
        const mergedSettings = {
            ...baseSettings,
            plannerCategories: {
                ...(baseSettings?.plannerCategories || {}),
                [newItem.id]: pCat || 'Autre dépense',
            },
        };
        const dbReqs = [
            { table: 'planner_items', data: { ...newItem, target_account_id: newItem.targetAccountId }, action: 'insert' },
        ];
        if (currentUserId) {
            dbReqs.push({ table: 'profiles', id: currentUserId, data: { settings: mergedSettings }, action: 'update' });
        }
        updateData(
            {
                ...data,
                settings: mergedSettings,
                profile: { ...(data?.profile || {}), settings: mergedSettings },
                budget: { ...budgetData, planner: { ...planner, items: [...(planner.items || []), newItem] } },
            },
            dbReqs
        );
    };

    const handleSaveSafetyBaseFromTab = (accId, val) => {
        const newBases = { ...planner.safetyBases, [accId]: parseAmount(val) || 0 };
        updateData({ ...data, budget: { ...budgetData, planner: { ...planner, safetyBases: newBases } } });
    };

    const handleAddRecurringFromTab = ({ type: rType, accountId: rAccId, targetAccountId: rTargetId, category: rCat, description: rDesc, amount: rAmt, dayOfMonth: rDay, endDate: rEnd, nextDueDate: rNext, periodicity }) => {
        const parsedAmt = parseAmount(rAmt);
        if (!parsedAmt || !rDesc) return;
        const newRec = {
            id: Date.now(),
            type: rType,
            amount: parsedAmt,
            description: rDesc,
            category: rCat,
            dayOfMonth: rDay || 1,
            endDate: rEnd || null,
            accountId: rAccId,
            targetAccountId: rTargetId || null,
            target_account_id: rTargetId || null,
            nextDueDate: rNext,
        };
        const mergedMeta = {
            ...(baseSettings?.recurringMeta || {}),
            [newRec.id]: { paused: false, periodicity },
        };
        const mergedSettings = {
            ...baseSettings,
            recurringMeta: mergedMeta,
        };
        updateData(
            {
                ...data,
                settings: mergedSettings,
                profile: { ...(data?.profile || {}), settings: mergedSettings },
                budget: { ...budgetData, recurring: [...recurringList, newRec] },
            },
            { table: 'recurring', data: { ...newRec, account_id: newRec.accountId, target_account_id: newRec.targetAccountId, day_of_month: newRec.dayOfMonth, end_date: newRec.endDate, next_due_date: newRec.nextDueDate }, action: 'insert' }
        );
    };

    const handleUpdateRecurringAmount = (id, newAmount) => {
        const parsed = parseAmount(newAmount);
        if (!parsed || parsed <= 0) return;
        const target = recurringList.find(r => String(r.id) === String(id));
        const nextRecurring = recurringList.map(r => String(r.id) === String(id) ? { ...r, amount: parsed } : r);
        updateData(
            { ...data, budget: { ...budgetData, recurring: nextRecurring } },
            { table: 'recurring', id, data: { amount: parsed, account_id: target?.accountId || target?.account_id }, action: 'update' }
        );
    };

    const handleTogglePauseRecurring = (id) => {
        const currentMeta = budgetConfig.recurringMeta || {};
        const prev = currentMeta[id] || {};
        updateBudgetSettings({
            recurringMeta: {
                ...currentMeta,
                [id]: { ...prev, paused: !prev.paused },
            },
        });
    };

    const handleUpdateRecurringPeriodicity = (id, periodicity) => {
        const currentMeta = budgetConfig.recurringMeta || {};
        const prev = currentMeta[id] || {};
        updateBudgetSettings({
            recurringMeta: {
                ...currentMeta,
                [id]: { ...prev, periodicity },
            },
        });
    };

    const leaveAccount = (accId) => {
        const share = (data.account_shares || []).find(
            s => String(s.account_id) === String(accId) && normalizeEmail(s.user_email) === currentEmail
        );
        if (!share) return;
        const idStr = String(accId);
        updateData(
            (prev) => {
                const prevBudget = prev?.budget || {};
                const prevPlanner = prevBudget.planner || {};
                const nextSafetyBases = { ...(prevPlanner.safetyBases || {}) };
                delete nextSafetyBases[accId];
                return {
                    ...prev,
                    account_shares: (prev?.account_shares || []).filter(
                        s => String(s.id) !== String(share.id) &&
                            !(String(s.account_id) === idStr && normalizeEmail(s.user_email) === currentEmail)
                    ),
                    budget: {
                        ...prevBudget,
                        accounts: (prevBudget.accounts || []).filter(a => String(a.id) !== idStr),
                        transactions: (prevBudget.transactions || []).filter(t => String(t.accountId || t.account_id) !== idStr),
                        recurring: (prevBudget.recurring || []).filter(r => String(r.accountId || r.account_id) !== idStr),
                        scheduled: (prevBudget.scheduled || []).filter(s => String(s.accountId || s.account_id) !== idStr),
                        planner: {
                            ...prevPlanner,
                            items: (prevPlanner.items || []).filter(i => String(i.targetAccountId || i.target_account_id) !== idStr),
                            safetyBases: nextSafetyBases,
                        },
                    },
                };
            },
            { table: 'account_shares', id: share.id, action: 'delete' }
        );
        if (String(forecastAccount) === idStr) setForecastAccount('total');
        if (String(statsAccountId) === idStr) setStatsAccountId('total');
        if (String(sharingAccountId) === idStr) setSharingAccountId(null);
    };

    return (
        <div className="space-y-6 fade-in w-full pb-20">
            {/* 1. CARTES DU HAUT */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-zinc-900 dark:bg-[#111113] p-6 rounded-2xl text-white border border-zinc-800 col-span-2">
                    <div className="flex justify-between items-start mb-4">
                        <div><p className="text-zinc-400 text-xs font-mono uppercase tracking-wider">Solde Total</p><h3 className="text-3xl font-mono font-bold mt-1">{formatCurrency(currentTotalBalance)}</h3></div>
                        <div className="p-2.5 bg-zinc-800 border border-zinc-700 rounded-xl"><Wallet size={20}/></div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 border-t border-zinc-800 pt-4">
                        {accounts.map(acc => (<div key={acc.id}><p className="text-xs text-zinc-400 truncate">{acc.name}</p><p className="font-mono font-bold text-sm">{formatCurrency(getBalanceForAccount(acc.id))}</p></div>))}
                    </div>
                </div>

                <div className="bg-white dark:bg-[#111113] p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between">
                    <div className="flex justify-between items-start">
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <p className="text-zinc-500 dark:text-zinc-400 text-xs font-mono uppercase tracking-wider">Prévision fin de mois</p>
                                <select 
                                    value={forecastAccount} 
                                    onChange={(e) => setForecastAccount(e.target.value)} 
                                    className="text-[10px] font-mono bg-zinc-100 dark:bg-[#09090b] text-zinc-700 dark:text-zinc-300 px-2 py-0.5 rounded outline-none border border-zinc-200 dark:border-zinc-800 cursor-pointer"
                                >
                                    <option value="total">Global</option>
                                    {accounts.map(acc => <option key={acc.id} value={acc.id}>{acc.name}</option>)}
                                </select>
                            </div>
                            <h3 className={`text-2xl font-mono font-bold mt-1 ${endOfMonthForecast >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                                {formatCurrency(endOfMonthForecast)}
                            </h3>
                        </div>
                        <div className="p-2.5 bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white rounded-xl shrink-0"><TrendingUp size={20}/></div>
                    </div>
                    <p className="text-xs text-zinc-500 mt-3">Projection incluant les opérations à venir ce mois-ci.</p>
                </div>
            </div>

            {/* 2. MENU ONGLETS */}
            <div className="bg-white dark:bg-[#111113] rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                <div className="flex border-b border-zinc-200 dark:border-zinc-800 overflow-x-auto bg-zinc-50 dark:bg-[#09090b] p-1 gap-1">
                    <button onClick={() => setActiveTab('dashboard')} className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${activeTab === 'dashboard' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}>Vue d'ensemble</button>
                    <button onClick={() => setActiveTab('transactions')} className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center justify-center gap-2 transition-all ${activeTab === 'transactions' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}><List size={15} /> Transactions</button>
                    <button onClick={() => setActiveTab('accounts')} className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center justify-center gap-2 transition-all ${activeTab === 'accounts' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}><CreditCard size={15} /> Comptes</button>
                    <button onClick={() => setActiveTab('planner')} className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center justify-center gap-2 transition-all ${activeTab === 'planner' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}><PiggyBank size={15} /> Planificateur</button>
                    <button onClick={() => setActiveTab('analytics')} className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center justify-center gap-2 transition-all ${activeTab === 'analytics' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}><PieChart size={15} /> Analyses</button>
                    <button onClick={() => setActiveTab('forecast')} className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center justify-center gap-2 transition-all ${activeTab === 'forecast' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}><LineChart size={15} /> Prévisions</button>
                    <button onClick={() => setActiveTab('recurring')} className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center justify-center gap-2 transition-all ${activeTab === 'recurring' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}><Repeat size={15} /> Charges fixes</button>
                    <button onClick={() => setActiveTab('debts')} className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center justify-center gap-2 transition-all ${activeTab === 'debts' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}><ShieldCheck size={15} /> Dettes & 3X</button>
                    <button onClick={() => setActiveTab('calendar')} className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center justify-center gap-2 transition-all ${activeTab === 'calendar' ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}><Calendar size={15} /> Calendrier</button>
                </div>

                {/* 3. CONTENU DYNAMIQUE DES ONGLETS */}

                {/* --- VUE D'ENSEMBLE (01 // DASHBOARD) --- */}
                {activeTab === 'dashboard' && (
                    <div className="p-6">
                        <BudgetDashboardTab
                            accounts={accounts}
                            transactions={transactionsList}
                            scheduled={scheduledList}
                            recurring={recurringList}
                            safetyBases={planner.safetyBases}
                            budgetConfig={budgetConfig}
                            onUpdateSettings={updateBudgetSettings}
                            onValidateFutureItem={handleValidateFutureItem}
                            onNavigateTab={setActiveTab}
                            onSelectTag={(tag) => {
                                setTagFilter(tag);
                                setActiveTab('transactions');
                            }}
                        />
                    </div>
                )}

                {/* --- TRANSACTIONS (02 // TRANSACTIONS) --- */}
                {activeTab === 'transactions' && (
                    <div className="p-6">
                        <BudgetTransactionsTab
                            accounts={accounts}
                            transactions={transactionsList}
                            scheduled={scheduledList}
                            budgetConfig={budgetConfig}
                            initialTagFilter={tagFilter}
                            onClearTagFilter={() => setTagFilter('')}
                            onAddTransaction={handleAddTxFromTab}
                            onAddScheduled={handleAddScheduledFromTab}
                            onAddRecurring={handleAddRecurringFromTab}
                            onDeleteTransaction={(id) => deleteItem('transactions', id)}
                            onArchiveTransaction={archiveTransaction}
                            onDeleteScheduled={(id) => deleteItem('scheduled', id)}
                            onValidateScheduled={(s) => handleValidateFutureItem({ ...s, source: 'PLANIFIÉ' })}
                        />
                    </div>
                )}

                {/* --- COMPTES --- */}
                {activeTab === 'accounts' && (
                    <div className="p-6 bg-zinc-50 dark:bg-[#09090b]">
                        <div className="max-w-3xl mx-auto space-y-6">
                            <div className="bg-white dark:bg-[#111113] p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800">
                                <h3 className="font-bold text-zinc-900 dark:text-white mb-4 flex items-center gap-2"><CreditCard size={18}/> Mes Comptes & Seuils de Sécurité</h3>
                                <ul className="space-y-3 mb-6">
                                    {accounts.map(acc => {
                                        const bal = getBalanceForAccount(acc.id);
                                        const secu = Number(planner.safetyBases?.[acc.id]) || 0;
                                        const horsSecu = round2(bal - secu);
                                        const draftSecu = accountSafetyDrafts[acc.id] !== undefined ? accountSafetyDrafts[acc.id] : String(secu);
                                        return (
                                            <li key={acc.id} className="flex flex-wrap justify-between items-center gap-3 p-3.5 bg-zinc-50 dark:bg-[#09090b] rounded-xl border border-zinc-200 dark:border-zinc-800">
                                                <div className="min-w-[160px] flex-1">
                                                    {editingAccountId === acc.id ? (
                                                        <div className="flex gap-2"><input type="text" value={editingAccountName} onChange={e => setEditingAccountName(e.target.value)} className="flex-1 px-2 py-1 border border-zinc-500 rounded outline-none dark:bg-zinc-800 dark:text-white text-sm" /><button onClick={saveEditAccount} className="text-emerald-500 hover:bg-emerald-500/10 p-1 rounded"><CheckCircle2 size={16}/></button></div>
                                                    ) : (
                                                        <span className="font-bold text-zinc-900 dark:text-white text-sm">{acc.name}</span>
                                                    )}
                                                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono mt-1">
                                                        <span className="text-zinc-500">Solde : <strong className={bal >= 0 ? 'text-emerald-500' : 'text-rose-500'}>{formatCurrency(bal)}</strong></span>
                                                        <span className="text-zinc-500">Hors sécu : <strong className={horsSecu >= 0 ? 'text-emerald-500' : 'text-rose-500'}>{horsSecu >= 0 ? '+' : ''}{formatCurrency(horsSecu)}</strong></span>
                                                    </div>
                                                </div>

                                                <div className="flex flex-wrap items-center gap-3">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="text-[10px] font-mono uppercase text-zinc-500">Seuil (€)</span>
                                                        <input
                                                            type="number"
                                                            step="10"
                                                            min="0"
                                                            value={draftSecu}
                                                            onChange={(e) => setAccountSafetyDrafts(prev => ({ ...prev, [acc.id]: e.target.value }))}
                                                            className="w-24 px-2 py-1 rounded-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold text-zinc-900 dark:text-white outline-none"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => handleSaveSafetyBaseFromTab(acc.id, draftSecu)}
                                                            className="px-2 py-1 rounded-lg border border-emerald-500/40 text-emerald-500 hover:bg-emerald-500 hover:text-black text-[10px] font-mono font-bold"
                                                        >
                                                            OK
                                                        </button>
                                                    </div>

                                                    <div className="flex gap-1">
                                                        <button onClick={() => toggleHiddenAccount(acc.id)} className="text-gray-400 hover:text-slate-600 p-1" title={(data.profile?.settings?.hidden_accounts || []).includes(String(acc.id)) ? "Afficher dans les totaux globaux" : "Masquer des totaux globaux"}>
                                                            {(data.profile?.settings?.hidden_accounts || []).includes(String(acc.id)) ? <EyeOff size={14}/> : <Eye size={14}/>}
                                                        </button>
                                                        {(acc.user_id && data.profile?.id && acc.user_id !== data.profile.id) ? (
                                                            <button onClick={() => leaveAccount(acc.id)} className="text-gray-400 hover:text-red-600 p-1 text-xs font-bold bg-gray-100 dark:bg-zinc-800 rounded transition-colors" title="Quitter le compte partagé">Quitter</button>
                                                        ) : (
                                                            <>
                                                                <button onClick={() => setSharingAccountId(acc.id)} className="text-gray-400 hover:text-purple-600 p-1" title="Partager"><Users size={14}/></button>
                                                                <button onClick={() => startEditAccount(acc)} className="text-gray-400 hover:text-blue-600 p-1"><Edit size={14}/></button>
                                                                {deletingAccountId === acc.id ? (
                                                                    <button onClick={() => deleteAccount(acc.id)} className="text-white bg-red-600 px-2 rounded text-xs hover:bg-red-700 transition-colors">Confirmer ?</button>
                                                                ) : (
                                                                    <button onClick={() => setDeletingAccountId(acc.id)} className="text-gray-400 hover:text-red-600 p-1"><Trash2 size={14}/></button>
                                                                )}
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ul>
                                <div className="flex flex-wrap gap-2 border-t border-zinc-200 dark:border-zinc-800 pt-4">
                                    <input type="text" placeholder="Nouveau compte..." value={newAccountName} onChange={e => setNewAccountName(e.target.value)} className="flex-1 min-w-[160px] px-3 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg outline-none dark:bg-zinc-800 dark:text-white text-xs" />
                                    <input type="number" step="10" min="0" placeholder="Seuil sécurité (€)" value={newAccountSafetyBase} onChange={e => setNewAccountSafetyBase(e.target.value)} className="w-36 px-3 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg outline-none dark:bg-zinc-800 dark:text-white text-xs font-mono" />
                                    <button onClick={addAccount} className="px-4 py-2 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-lg hover:opacity-90 text-xs font-mono font-bold flex items-center gap-2"><Plus size={15}/> Ajouter</button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* --- PLANIFICATEUR (05 // PLANIFICATEUR) --- */}
                {activeTab === 'planner' && (
                    <div className="p-6">
                        <BudgetPlannerTab
                            accounts={accounts}
                            transactions={transactionsList}
                            scheduled={scheduledList}
                            recurring={recurringList}
                            plannerItems={planner.items || []}
                            safetyBases={planner.safetyBases}
                            budgetConfig={budgetConfig}
                            plannerCategories={baseSettings?.plannerCategories || {}}
                            onUpdateSettings={updateBudgetSettings}
                            onSaveSafetyBase={handleSaveSafetyBaseFromTab}
                            onAddPlannerItem={handleAddPlannerItemFromTab}
                            onDeletePlannerItem={deletePlannerItem}
                            onBuyPlannerItem={(item) => buyPlannerItem(item)}
                            onNavigateTab={setActiveTab}
                        />
                    </div>
                )}

                {/* --- ONGLET ANALYSES ET STATISTIQUES (03 // ANALYSE) --- */}
                {activeTab === 'analytics' && (
                    <div className="p-6">
                        <BudgetAnalyticsTab
                            accounts={accounts}
                            transactions={transactionsList}
                            scheduled={scheduledList}
                            recurring={recurringList}
                            safetyBases={planner.safetyBases}
                            budgetConfig={budgetConfig}
                            onUpdateSettings={updateBudgetSettings}
                            onNavigateTab={setActiveTab}
                            onSelectTag={(tag) => {
                                setTagFilter(tag);
                                setActiveTab('transactions');
                            }}
                        />
                    </div>
                )}

                {/* --- PRÉVISIONS 12 MOIS, WHAT-IF & CALENDRIER (04 // PRÉVISION) --- */}
                {activeTab === 'forecast' && (
                    <div className="p-6">
                        <BudgetForecastTab
                            accounts={accounts}
                            transactions={transactionsList}
                            scheduled={scheduledList}
                            recurring={recurringList}
                            safetyBases={planner.safetyBases}
                            budgetConfig={budgetConfig}
                        />
                    </div>
                )}

                {/* --- CHARGES FIXES & ABONNEMENTS (06 // CHARGES FIXES) --- */}
                {activeTab === 'recurring' && (
                    <div className="p-6">
                        <BudgetRecurringTab
                            accounts={accounts}
                            recurring={recurringList}
                            budgetConfig={budgetConfig}
                            onAddRecurring={handleAddRecurringFromTab}
                            onUpdateRecurringAmount={handleUpdateRecurringAmount}
                            onUpdateRecurringPeriodicity={handleUpdateRecurringPeriodicity}
                            onTogglePauseRecurring={handleTogglePauseRecurring}
                            onDeleteRecurring={(id) => deleteItem('recurring', id)}
                        />
                    </div>
                )}

                {/* --- DETTES, AVANCES & 3X/4X (07 // DETTES) --- */}
                {activeTab === 'debts' && (
                    <div className="p-6">
                        <BudgetDebtsTab
                            accounts={accounts}
                            budgetConfig={budgetConfig}
                            onUpdateSettings={updateBudgetSettings}
                            onCreateDebtTransaction={(tx, settingsPatch) => handleAddTxFromTab({ ...tx, date: getTodayISO() }, settingsPatch)}
                        />
                    </div>
                )}

                {/* --- CALENDRIER FINANCIER / DEADLINE --- */}
                {activeTab === 'calendar' && (
                    <div className="p-6">
                        <CalendarView data={data} updateData={updateData} />
                    </div>
                )}
            </div>
            {/* MODAL DE PARTAGE */}
            {activeSharingAccount && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => { setSharingAccountId(null); setShareFeedback(''); }}>
                    <div className="bg-white dark:bg-[#111113] rounded-2xl max-w-md w-full shadow-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 animate-in zoom-in-95 duration-200" onClick={e => e.stopPropagation()}>
                        <div className="p-6">
                            <div className="flex justify-between items-center mb-6">
                                <div>
                                    <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2.5">
                                        <Users size={18} /> Partager ce compte
                                    </h2>
                                    <p className="text-xs font-mono text-zinc-500 mt-0.5">{activeSharingAccount.name}</p>
                                </div>
                                <button onClick={() => { setSharingAccountId(null); setShareFeedback(''); }} className="p-2 bg-gray-100 dark:bg-zinc-800 text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white rounded-xl transition-colors">
                                    <X size={18} />
                                </button>
                            </div>
                            <div className="space-y-4">
                                <div>
                                    <label className="text-xs font-mono font-bold uppercase text-zinc-500 block mb-1.5">Inviter quelqu'un</label>
                                    <div className="flex gap-2">
                                        <input type="email" value={shareEmail} onChange={e => setShareEmail(e.target.value)} placeholder="Email de la personne..." className="flex-1 px-3 py-2 border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] rounded-xl outline-none focus:border-zinc-500 text-sm dark:text-white" />
                                        <button type="button" onClick={addShare} className="px-4 py-2 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-mono text-xs font-bold rounded-xl hover:opacity-90 transition-opacity">Inviter</button>
                                    </div>
                                    {shareFeedback && <p className="text-[11px] font-mono text-zinc-500 mt-1.5">{shareFeedback}</p>}
                                </div>
                                
                                <div>
                                    <h4 className="text-[10px] font-mono font-bold text-zinc-500 uppercase tracking-widest mb-2 mt-4">Accès partagés</h4>
                                    <ul className="space-y-2 max-h-48 overflow-y-auto">
                                        {(data?.account_shares || []).filter(s => String(s?.account_id) === String(activeSharingAccount.id)).length === 0 && (
                                            <p className="text-xs text-zinc-400 italic">Ce compte est privé. Personne d'autre n'y a accès.</p>
                                        )}
                                        {(data?.account_shares || []).filter(s => String(s?.account_id) === String(activeSharingAccount.id)).map(share => (
                                            <li key={share?.id} className="flex justify-between items-center bg-zinc-50 dark:bg-[#09090b] p-3 rounded-lg border border-zinc-200 dark:border-zinc-800">
                                                <span className="text-xs font-mono text-zinc-800 dark:text-zinc-200">{normalizeEmail(share?.user_email)}</span>
                                                <button onClick={() => removeShare(share)} className="text-rose-500 hover:bg-rose-500/10 p-1.5 rounded-lg transition-colors" title="Retirer l'accès"><Trash2 size={14}/></button>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}



