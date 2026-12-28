import {
    LayoutDashboard,
    FolderKanban,
    Wallet,
    StickyNote,
    CheckSquare,
    Settings,
    Users,
    Box,
    Target,
    Book,
    CalendarRange,
    Activity,
    MessageSquare,
    PhoneCall,
    PenTool,
} from 'lucide-react';

export function getTaskbarModules(settings = {}, unreadCount = 0) {
    const raw = [
        { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
        { id: 'workspace', label: 'Workspace', icon: Box },
        { id: 'whiteboard', label: 'Atelier', icon: PenTool },
        { id: 'chat', label: 'Messages', icon: MessageSquare, badge: unreadCount },
        { id: 'planning', label: 'Agenda', icon: CalendarRange },
        { id: 'projects', label: 'Mes Projets', icon: FolderKanban },
        { id: 'goals', label: 'Objectifs', icon: Target },
        { id: 'habits', label: 'Suivi Habitudes', icon: Activity },
        { id: 'budget', label: 'Budget & Finance', icon: Wallet },
        { id: 'prospection', label: 'Démarchage', icon: PhoneCall },
        { id: 'clients', label: 'Gestion Client', icon: Users },
        { id: 'notes', label: 'Bloc-notes', icon: StickyNote },
        { id: 'journal', label: 'Carnet', icon: Book },
        { id: 'todo', label: 'Tâches Rapides', icon: CheckSquare },
        { id: 'settings', label: 'Paramètres', icon: Settings },
    ];

    return raw.filter((item) => {
        if (item.id === 'clients') return settings?.showClients === true;
        if (item.id === 'goals') return settings?.showGoals === true;
        if (item.id === 'projects') return settings?.showProjects === true;
        if (item.id === 'habits') return settings?.showHabits === true;

        if (item.id === 'dashboard') return settings?.showDashboard !== false;
        if (item.id === 'workspace') return settings?.showWorkspace !== false;
        if (item.id === 'whiteboard') return settings?.showWhiteboard !== false;
        if (item.id === 'chat') return settings?.showChat !== false;
        if (item.id === 'planning') return settings?.showPlanning !== false;
        if (item.id === 'budget') return settings?.showBudget !== false;
        if (item.id === 'prospection') return settings?.showProspection !== false;
        if (item.id === 'notes') return settings?.showNotesSide !== false;
        if (item.id === 'journal') return settings?.showJournal !== false;
        if (item.id === 'todo') return settings?.showTodo !== false;

        return true;
    });
}
