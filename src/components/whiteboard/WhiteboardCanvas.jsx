import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Y from 'yjs';
import * as awarenessProtocol from 'y-protocols/awareness';
import {
    ArrowLeft, Users, MousePointer2, Hand, StickyNote, Type, Square,
    MoveUpRight, GitBranch, Frame, Undo2, Redo2, ZoomIn, ZoomOut,
    Maximize, Maximize2, Minimize2, Magnet, Grid, CircleDot, Trash2, Copy, Lock, Unlock,
    ArrowUpToLine, ArrowDownToLine, Eye, EyeOff, ChevronDown, ChevronLeft, ChevronRight,
    Check, Edit3, PenTool, Highlighter, Eraser, Table2, Columns3, Network,
    Image as ImageIcon, AlignStartVertical, AlignCenterVertical, AlignEndVertical,
    AlignStartHorizontal, AlignCenterHorizontal, AlignEndHorizontal,
    AlignLeft, AlignCenter, AlignRight, ListChecks, Layers, Stamp, Presentation,
    BookmarkPlus, Bookmark, Timer, Download, Play, Pause, RotateCcw, Clipboard, Scissors,
    MessageSquare, Box, History, FileDown, Crosshair, LayoutGrid, Milestone, LocateFixed,
    FileText, BookOpen, Package, PackagePlus, BarChart3, Scale, Gauge, CalendarDays, Heading1,
    Shapes, Search, X, ChevronUp, Filter, Calculator, Images, SlidersHorizontal
} from 'lucide-react';
import { supabase } from '../../supabaseClient';
import { SupabaseBroadcastProvider } from '../../SupabaseBroadcastProvider';
import {
    alignElements,
    buildConnectorSvgPath,
    buildPdfFromJpegPages,
    buildWhiteboardExportSvg,
    CANVAS_TINTS,
    cloneElementsGroupWithConnectors,
    computeGatherViewport,
    computeMindmapChildPlacement,
    computeSmartSnapGuides,
    computeSnapshotDiff,
    createBoardSnapshotEntry,
    createElementId,
    distributeElements,
    exportBoardSnapshotFromYDoc,
    getCanvasTintObj,
    getConnectorEndpoints,
    getCursorColorForUser,
    getElementAnchorPoint,
    getElementBoundingBox,
    getFrameContainedElementIds,
    getMindmapVisibilityState,
    getPortalYMapNames,
    getWhiteboardColor,
    GRID_SIZE,
    hydrateYDocFromBoard,
    instantiateSnippetAt,
    makeDefaultElement,
    normalizeEmail,
    normalizePathPointsToBox,
    pathIntersectsPoint,
    pointsToSmoothSvgPath,
    pruneLaserPoints,
    readElementsFromYDoc,
    rectsIntersect,
    searchCanvasElements,
    SHAPE_KINDS,
    snapToGrid,
    sortFramesForPresentation,
    STAMP_PRESETS,
    tidyUpElements,
    WHITEBOARD_COLORS,
} from '../../utils/whiteboardEngine';
import WhiteboardElementCard from './WhiteboardElements';
import WhiteboardMinimap from './WhiteboardMinimap';
import WhiteboardMediaModal, { compressImageFileToDataUrl } from './WhiteboardMediaModal';
import WhiteboardSplitPanel from './WhiteboardSplitPanel';
import WhiteboardFocusModal from './WhiteboardFocusModal';
import WhiteboardLayersPanel from './WhiteboardLayersPanel';

const FOCUSABLE_TOOL_TYPES = new Set([
    'doc', 'notebook', 'table', 'kanban', 'matrix', 'timeline', 'checklist', 'card',
    'sticky', 'text', 'chart', 'scorecard', 'kpi', 'planner_week',
    'funnel', 'profitability', 'moodboard', 'bookmarks',
]);

const TOOLS = [
    { id: 'select', label: 'Sélection (V)', icon: MousePointer2, key: 'v' },
    { id: 'hand', label: 'Main / Déplacer (H)', icon: Hand, key: 'h' },
    { id: 'laser', label: 'Pointeur Laser (L)', icon: Crosshair, key: 'l' },
    { id: 'pen', label: 'Stylo libre (P)', icon: PenTool, key: 'p' },
    { id: 'highlighter', label: 'Surligneur (M)', icon: Highlighter, key: 'm' },
    { id: 'eraser', label: 'Gomme (E)', icon: Eraser, key: 'e' },
    { id: 'sticky', label: 'Post-it (N)', icon: StickyNote, key: 'n' },
    { id: 'text', label: 'Texte / Note (T)', icon: Type, key: 't' },
    { id: 'section', label: 'Bandeau Section H1 (Z)', icon: Heading1, key: 'z' },
    { id: 'doc', label: 'Carte Document (Y)', icon: FileText, key: 'y' },
    { id: 'notebook', label: 'Bloc Carnet dépliable', icon: BookOpen },
    { id: 'table', label: 'Tableau / Mini-tableur (B)', icon: Table2, key: 'b' },
    { id: 'chart', label: 'Graphique Visuel', icon: BarChart3 },
    { id: 'scorecard', label: 'Comparatif Pondéré', icon: Scale },
    { id: 'kpi', label: 'Indicateur KPI', icon: Gauge },
    { id: 'funnel', label: 'Tunnel de Conversion', icon: Filter },
    { id: 'profitability', label: 'Simulateur Rentabilité', icon: Calculator },
    { id: 'planner_week', label: 'Planning Semaine', icon: CalendarDays },
    { id: 'moodboard', label: 'Moodboard / Galerie', icon: Images },
    { id: 'bookmarks', label: 'Tableau de Liens / Ressources', icon: Bookmark },
    { id: 'kanban', label: 'Tableau Kanban (W)', icon: Columns3, key: 'w' },
    { id: 'matrix', label: 'Matrice modulable (Q)', icon: LayoutGrid, key: 'q' },
    { id: 'timeline', label: 'Frise Timeline (J)', icon: Milestone, key: 'j' },
    { id: 'checklist', label: 'Checklist (X)', icon: ListChecks, key: 'x' },
    { id: 'card', label: 'Carte Fiche / Étape (U)', icon: Layers, key: 'u' },
    { id: 'stamp', label: 'Tampon rapide (S)', icon: Stamp, key: 's' },
    { id: 'comment', label: 'Commentaire (A)', icon: MessageSquare, key: 'a' },
    { id: 'portal', label: 'Portail Sous-toile (I)', icon: Box, key: 'i' },
    { id: 'mindmap_node', label: 'Mindmap / Branche (K)', icon: Network, key: 'k' },
    { id: 'shape', label: 'Formes géométriques (R / O / D)', icon: Shapes, key: 'r' },
    { id: 'line', label: 'Flèche / Ligne libre (Shift = droit)', icon: MoveUpRight },
    { id: 'connector', label: 'Lien aimanté entre blocs (C)', icon: GitBranch, key: 'c' },
    { id: 'frame', label: 'Cadre / Zone (F)', icon: Frame, key: 'f' },
];

const getMinSizeForElement = (el) => {
    switch (el?.type) {
        case 'frame': return { minW: 240, minH: 160 };
        case 'section': return { minW: 240, minH: 60 };
        case 'table': return { minW: 280, minH: 180 };
        case 'chart': return { minW: 300, minH: 220 };
        case 'scorecard': return { minW: 380, minH: 240 };
        case 'kpi': return { minW: 210, minH: 135 };
        case 'funnel': return { minW: 320, minH: 230 };
        case 'profitability': return { minW: 320, minH: 250 };
        case 'moodboard': return { minW: 320, minH: 240 };
        case 'bookmarks': return { minW: 260, minH: 200 };
        case 'planner_week': return { minW: 460, minH: 250 };
        case 'kanban': return { minW: 360, minH: 240 };
        case 'matrix': {
            const cols = Math.max(1, Number(el.cols) || 2);
            const rows = Math.max(1, Number(el.rows) || 2);
            return { minW: cols === 1 ? 260 : 320, minH: rows === 1 ? 210 : 300 };
        }
        case 'timeline': return { minW: 460, minH: 210 };
        case 'doc': return { minW: 300, minH: 220 };
        case 'notebook': return el.collapsed === false ? { minW: 360, minH: 260 } : { minW: 165, minH: 68 };
        case 'checklist': return { minW: 220, minH: 150 };
        case 'card': return { minW: 230, minH: 150 };
        case 'portal': return { minW: 200, minH: 120 };
        case 'comment': return { minW: 40, minH: 40 };
        case 'stamp': return { minW: 110, minH: 40 };
        case 'mindmap_node': return { minW: 150, minH: 58 };
        case 'image': return { minW: 100, minH: 80 };
        case 'link': return { minW: 210, minH: 96 };
        case 'path': return { minW: 24, minH: 24 };
        default: return { minW: 110, minH: 64 };
    }
};

const clampZoom = (z) => Math.max(0.15, Math.min(2.5, Number(z) || 1));

const EMPTY_ELEMENTS = [];
const EMPTY_PEERS = [];

const formatTimerDisplay = (sec) => {
    const s = Math.max(0, Math.floor(sec));
    const mm = Math.floor(s / 60);
    const ss = s % 60;
    return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
};

export default function WhiteboardCanvas({
    board,
    role,
    currentUser,
    shares = [],
    isBoardFocus = false,
    onToggleBoardFocus,
    onBack,
    onRenameBoard,
    onOpenShare,
    onBoardSaved,
    onSaveAsTemplate,
    snippets = [],
    onSaveSnippet,
    onDeleteSnippet,
}) {
    const isOwner = role === 'owner';
    const roleCanEdit = role === 'owner' || role === 'editor';
    const [workshopLock, setWorkshopLock] = useState({ locked: false, by: '' });
    const isWorkshopLockedForMe = Boolean(workshopLock?.locked && !isOwner);
    const canEdit = roleCanEdit && !isWorkshopLockedForMe;
    const userEmail = normalizeEmail(currentUser?.email);
    const displayName = (userEmail ? userEmail.split('@')[0] : 'Moi') || 'Moi';
    const myColor = useMemo(() => getCursorColorForUser(userEmail || currentUser?.id || 'me'), [userEmail, currentUser?.id]);

    const containerRef = useRef(null);
    const ydocRef = useRef(null);
    const providerRef = useRef(null);
    const undoManagerRef = useRef(null);
    const saveTimerRef = useRef(null);
    const dirtyRef = useRef(false);
    const lastCursorEmitRef = useRef(0);
    const flushSaveRef = useRef(() => {});
    const clipboardRef = useRef([]);
    const pasteCountRef = useRef(0);
    const clipboardSigRef = useRef('');
    const lastRightDragDistRef = useRef(0);
    const scheduleSaveRef = useRef(() => {});
    const onBoardSavedRef = useRef(onBoardSaved);
    const isSavingDbRef = useRef(false);
    const pendingSaveRef = useRef(false);
    const prevPortalCountsRef = useRef({});
    const prevTableElementsRef = useRef([]);
    const prevMetaSigRef = useRef({ timer: '', lock: '', snaps: '' });
    const dragRafRef = useRef(null);
    const pendingLiveBoxesRef = useRef(null);
    const actionsRef = useRef({});

    const [elements, setElements] = useState([]);
    const [tableElements, setTableElements] = useState([]);
    const [liveBoxes, setLiveBoxes] = useState(null);
    const [bgStyle, setBgStyle] = useState(board?.bg_style || board?.data?.bgStyle || 'dots');
    const [bgTint, setBgTint] = useState(board?.data?.meta?.bgTint || 'default');
    const [isDarkTheme, setIsDarkTheme] = useState(() =>
        typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
    );

    useEffect(() => {
        if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return undefined;
        const root = document.documentElement;
        const sync = () => setIsDarkTheme(root.classList.contains('dark'));
        sync();
        const obs = new MutationObserver(sync);
        obs.observe(root, { attributes: true, attributeFilter: ['class'] });
        return () => obs.disconnect();
    }, []);
    const [canUndo, setCanUndo] = useState(false);
    const [canRedo, setCanRedo] = useState(false);

    const [viewport, setViewport] = useState({ x: 520, y: 340, zoom: 1 });
    const [canvasSize, setCanvasSize] = useState({ width: 1200, height: 800 });
    const [tool, setTool] = useState(canEdit ? 'select' : 'hand');
    const [snapEnabled, setSnapEnabled] = useState(false);
    const [selectedIds, setSelectedIds] = useState([]);
    const [editingId, setEditingId] = useState(null);
    const [editingConnectorId, setEditingConnectorId] = useState(null);
    const [spacePressed, setSpacePressed] = useState(false);

    const [isRenamingTitle, setIsRenamingTitle] = useState(false);
    const [titleDraft, setTitleDraft] = useState(board?.title || '');
    const [showFramesMenu, setShowFramesMenu] = useState(false);
    const [showExportMenu, setShowExportMenu] = useState(false);
    const [showTimerMenu, setShowTimerMenu] = useState(false);
    const [showHistoryMenu, setShowHistoryMenu] = useState(false);
    const [presentingIndex, setPresentingIndex] = useState(null);
    const [templateNotice, setTemplateNotice] = useState('');
    const [isExportingPdf, setIsExportingPdf] = useState(false);
    const [focusedElementId, setFocusedElementId] = useState(null);
    const [showSnippetsMenu, setShowSnippetsMenu] = useState(false);
    const [snippetNameDraft, setSnippetNameDraft] = useState('');
    const [showFocusTools, setShowFocusTools] = useState(false);
    const [showFocusMenu, setShowFocusMenu] = useState(false);
    const [showFocusMinimap, setShowFocusMinimap] = useState(false);

    useEffect(() => {
        setShowFocusTools(false);
        setShowFocusMenu(false);
        setShowFocusMinimap(false);
    }, [isBoardFocus]);

    const showToolsChrome = !isBoardFocus || showFocusTools;

    // Portails imbriqués, Vue Split, Commentaires & Snapshots
    const [portalStack, setPortalStack] = useState([]); // [{ portalId, title }]
    const activePortalId = portalStack.length > 0 ? portalStack[portalStack.length - 1].portalId : null;
    const activePortalIdRef = useRef(activePortalId);
    activePortalIdRef.current = activePortalId;

    const [splitPortal, setSplitPortal] = useState(null); // { portalId, title }
    const splitPortalRef = useRef(splitPortal);
    splitPortalRef.current = splitPortal;
    const [splitElements, setSplitElements] = useState([]);
    const [portalCounts, setPortalCounts] = useState({});

    const [openCommentId, setOpenCommentId] = useState(null);
    const [hideResolvedComments, setHideResolvedComments] = useState(false);
    const [snapshots, setSnapshots] = useState([]);
    const [snapshotNameDraft, setSnapshotNameDraft] = useState('');
    const [confirmRestoreId, setConfirmRestoreId] = useState(null);

    // Chrono collaboratif partagé via yMeta
    const [timerMeta, setTimerMeta] = useState({ durationSec: 300, remainingSec: 300, running: false, endTs: null });
    const [timerTickSec, setTimerTickSec] = useState(300);

    const [remotePeers, setRemotePeers] = useState([]);
    const [followClientId, setFollowClientId] = useState(null);

    // Pointeur Laser éphémère & Rassembler ici (temps réel)
    const [laserPoints, setLaserPoints] = useState([]);
    const laserPointsRef = useRef([]);
    const [laserNowTs, setLaserNowTs] = useState(() => Date.now());
    const [laserCursor, setLaserCursor] = useState(null);
    const lastLaserEmitRef = useRef(0);
    const [gatherPulse, setGatherPulse] = useState(null);
    const [gatherInvite, setGatherInvite] = useState(null);
    const pendingGatherJumpRef = useRef(null);

    // Interactions en cours
    const [marqueeRect, setMarqueeRect] = useState(null);
    const [connectorDraft, setConnectorDraft] = useState(null);
    const [pathDraft, setPathDraft] = useState(null);
    const [eraserCursor, setEraserCursor] = useState(null);
    const [hoverAnchorHint, setHoverAnchorHint] = useState(null);
    const [drawColor, setDrawColor] = useState('zinc');
    const [penStrokeSize, setPenStrokeSize] = useState(3.5);
    const [selectedStampKind, setSelectedStampKind] = useState('VALIDÉ');
    const [selectedShapeKind, setSelectedShapeKind] = useState('rounded');
    const [smartGuides, setSmartGuides] = useState([]);
    const [showLayersPanel, setShowLayersPanel] = useState(false);
    const [showCanvasSearch, setShowCanvasSearch] = useState(false);
    const [canvasSearchQuery, setCanvasSearchQuery] = useState('');
    const [canvasSearchIdx, setCanvasSearchIdx] = useState(0);
    const [searchHighlightId, setSearchHighlightId] = useState(null);
    const searchInputRef = useRef(null);
    const [isMediaModalOpen, setIsMediaModalOpen] = useState(false);
    const [contextMenu, setContextMenu] = useState(null); // { screenX, screenY, worldX, worldY, targetId }
    const [deleteToast, setDeleteToast] = useState(null); // { count, at }

    useEffect(() => {
        if (!gatherPulse) return;
        const t = setTimeout(() => setGatherPulse(null), 3200);
        return () => clearTimeout(t);
    }, [gatherPulse]);

    useEffect(() => {
        if (!gatherInvite) return;
        const t = setTimeout(() => setGatherInvite(null), 12000);
        return () => clearTimeout(t);
    }, [gatherInvite]);

    useEffect(() => {
        if (tool !== 'laser') setLaserCursor(null);
    }, [tool]);

    const hasRemoteLaser = remotePeers.some((p) => Array.isArray(p.laser?.points) && p.laser.points.length > 0);
    useEffect(() => {
        if (laserPoints.length === 0 && !hasRemoteLaser) return undefined;
        let rafId = 0;
        const step = () => {
            const now = Date.now();
            setLaserNowTs(now);
            const activeLocal = pruneLaserPoints(laserPointsRef.current, now, 1500);
            if (activeLocal.length !== laserPointsRef.current.length) {
                laserPointsRef.current = activeLocal;
                setLaserPoints(activeLocal);
                if (activeLocal.length === 0) {
                    providerRef.current?.awareness?.setLocalStateField('laser', null);
                }
            }
            if (activeLocal.length > 0 || hasRemoteLaser) {
                rafId = requestAnimationFrame(step);
            }
        };
        rafId = requestAnimationFrame(step);
        return () => cancelAnimationFrame(rafId);
    }, [laserPoints.length, hasRemoteLaser]);

    useEffect(() => {
        if (!deleteToast) return;
        const t = setTimeout(() => setDeleteToast(null), 4000);
        return () => clearTimeout(t);
    }, [deleteToast]);
    const [hasCopiedItems, setHasCopiedItems] = useState(false);
    const interactionRef = useRef(null);
    const pointerHandlersRef = useRef({ move: () => {}, up: () => {} });

    const elementsById = useMemo(() => {
        const map = new Map();
        for (const el of elements) map.set(el.id, el);
        return map;
    }, [elements]);

    const frames = useMemo(
        () => elements.filter((e) => e.type === 'frame').sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''))),
        [elements]
    );
    const presentationFrames = useMemo(() => sortFramesForPresentation(elements), [elements]);

    const jumpToElement = useCallback((el) => {
        setFollowClientId(null);
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect || !el) return;
        const box = getElementBoundingBox(el, elementsById);
        if (!box) return;
        const nextZoom = clampZoom(Math.min(1.15, (rect.width - 140) / Math.max(240, box.width), (rect.height - 180) / Math.max(200, box.height)));
        const cx = box.x + box.width / 2;
        const cy = box.y + box.height / 2;
        setViewport({
            x: rect.width / 2 - cx * nextZoom,
            y: rect.height / 2 - cy * nextZoom,
            zoom: nextZoom,
        });
        setShowFramesMenu(false);
    }, [elementsById]);

    const goToPresentationSlide = useCallback((idx) => {
        if (presentationFrames.length === 0) return;
        const safeIdx = Math.max(0, Math.min(presentationFrames.length - 1, idx));
        setPresentingIndex(safeIdx);
        setSelectedIds([]);
        setEditingId(null);
        setEditingConnectorId(null);
        setContextMenu(null);
        setShowFramesMenu(false);
        setShowExportMenu(false);
        setShowTimerMenu(false);
        jumpToElement(presentationFrames[safeIdx]);
    }, [presentationFrames, jumpToElement]);

    useEffect(() => {
        if (presentingIndex === null) return;
        if (presentationFrames.length === 0) setPresentingIndex(null);
        else if (presentingIndex >= presentationFrames.length) setPresentingIndex(presentationFrames.length - 1);
    }, [presentingIndex, presentationFrames.length]);

    useEffect(() => {
        if (!searchHighlightId) return;
        const t = setTimeout(() => setSearchHighlightId(null), 2200);
        return () => clearTimeout(t);
    }, [searchHighlightId]);

    const canvasSearchHits = useMemo(
        () => searchCanvasElements(elements, canvasSearchQuery),
        [elements, canvasSearchQuery]
    );

    const jumpToSearchHit = useCallback((idx) => {
        if (canvasSearchHits.length === 0) return;
        const safeIdx = ((idx % canvasSearchHits.length) + canvasSearchHits.length) % canvasSearchHits.length;
        setCanvasSearchIdx(safeIdx);
        const hit = canvasSearchHits[safeIdx];
        const target = elementsById.get(hit.id);
        if (target) {
            jumpToElement(target);
            setSelectedIds([target.id]);
            setSearchHighlightId(target.id);
        }
    }, [canvasSearchHits, elementsById, jumpToElement]);

    useEffect(() => {
        if (!templateNotice) return;
        const t = setTimeout(() => setTemplateNotice(''), 3200);
        return () => clearTimeout(t);
    }, [templateNotice]);

    // Adapter l'outil si les permissions changent en direct
    useEffect(() => {
        if (!canEdit) {
            setTool('hand');
            setSelectedIds([]);
            setEditingId(null);
            setContextMenu(null);
        } else {
            setTool((prev) => (prev === 'hand' ? 'select' : prev));
        }
    }, [canEdit]);

    // Chrono tick local basé sur timerMeta partagé
    useEffect(() => {
        const computeRem = () => {
            if (timerMeta.running && timerMeta.endTs) {
                return Math.max(0, Math.ceil((timerMeta.endTs - Date.now()) / 1000));
            }
            return Number(timerMeta.remainingSec ?? timerMeta.durationSec ?? 300);
        };
        setTimerTickSec(computeRem());
        if (!timerMeta.running) return;
        const iv = setInterval(() => {
            const rem = computeRem();
            setTimerTickSec(rem);
        }, 500);
        return () => clearInterval(iv);
    }, [timerMeta]);

    // --- CONVERSION COORDONNÉES ÉCRAN <-> MONDE ---
    const screenToWorld = useCallback((clientX, clientY, vp = viewport) => {
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect) return { x: 0, y: 0 };
        return {
            x: (clientX - rect.left - vp.x) / vp.zoom,
            y: (clientY - rect.top - vp.y) / vp.zoom,
        };
    }, [viewport]);

    // --- MESURE CONTENEUR + CENTRAGE INITIAL ---
    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        const updateSize = () => {
            const rect = el.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
                setCanvasSize({ width: rect.width, height: rect.height });
            }
        };
        updateSize();
        const ro = new ResizeObserver(updateSize);
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    const centeredOnceRef = useRef(false);
    const boardBgFallbackRef = useRef(board?.bg_style || board?.data?.bgStyle || 'dots');

    useEffect(() => {
        boardBgFallbackRef.current = board?.bg_style || board?.data?.bgStyle || 'dots';
    }, [board?.bg_style, board?.data?.bgStyle]);

    useEffect(() => {
        if (centeredOnceRef.current) return;
        const el = containerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        centeredOnceRef.current = true;

        const initialEls = board?.data?.elements || [];
        if (initialEls.length === 0) {
            setViewport({ x: rect.width / 2, y: rect.height / 2, zoom: 1 });
        } else {
            let minX = Infinity;
            let minY = Infinity;
            let maxX = -Infinity;
            let maxY = -Infinity;
            const tmpMap = new Map(initialEls.map((it) => [it.id, it]));
            for (const item of initialEls) {
                const box = getElementBoundingBox(item, tmpMap);
                if (!box) continue;
                minX = Math.min(minX, box.x);
                minY = Math.min(minY, box.y);
                maxX = Math.max(maxX, box.x + box.width);
                maxY = Math.max(maxY, box.y + box.height);
            }
            if (Number.isFinite(minX)) {
                const bw = Math.max(200, maxX - minX);
                const bh = Math.max(200, maxY - minY);
                const zoom = clampZoom(Math.min(1, (rect.width - 140) / bw, (rect.height - 180) / bh));
                const cx = (minX + maxX) / 2;
                const cy = (minY + maxY) / 2;
                setViewport({
                    x: rect.width / 2 - cx * zoom,
                    y: rect.height / 2 - cy * zoom,
                    zoom,
                });
            }
        }
    }, [board?.id]);

    // --- SAUVEGARDE VERS SUPABASE ---
    useEffect(() => {
        onBoardSavedRef.current = onBoardSaved;
    }, [onBoardSaved]);

    const flushSaveToDb = useCallback(async () => {
        if (!roleCanEdit || !ydocRef.current || !board.id) return;
        if (saveTimerRef.current) {
            clearTimeout(saveTimerRef.current);
            saveTimerRef.current = null;
        }
        if (isSavingDbRef.current) {
            pendingSaveRef.current = true;
            return;
        }
        if (!dirtyRef.current) return;
        dirtyRef.current = false;
        isSavingDbRef.current = true;

        try {
            const snapshot = exportBoardSnapshotFromYDoc(ydocRef.current, { includeYjsState: false });
            const payload = {
                ...snapshot,
                updated_at: new Date().toISOString(),
            };
            const { error } = await supabase
                .from('whiteboards')
                .update(payload)
                .eq('id', board.id);
            if (error) {
                console.error('Erreur sauvegarde whiteboard:', error);
                dirtyRef.current = true;
            } else {
                onBoardSavedRef.current?.(payload);
            }
        } catch (err) {
            console.error('Erreur flush whiteboard:', err);
            dirtyRef.current = true;
        } finally {
            isSavingDbRef.current = false;
            if (pendingSaveRef.current && dirtyRef.current) {
                pendingSaveRef.current = false;
                scheduleSaveRef.current();
            } else {
                pendingSaveRef.current = false;
            }
        }
    }, [roleCanEdit, board.id]);

    useEffect(() => {
        flushSaveRef.current = flushSaveToDb;
    }, [flushSaveToDb]);

    const scheduleSaveToDb = useCallback(() => {
        if (!roleCanEdit) return;
        dirtyRef.current = true;
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        saveTimerRef.current = setTimeout(() => {
            flushSaveRef.current();
        }, 1000);
    }, [roleCanEdit]);

    useEffect(() => {
        scheduleSaveRef.current = scheduleSaveToDb;
    }, [scheduleSaveToDb]);

    const syncFromYDoc = useCallback(() => {
        const ydoc = ydocRef.current;
        if (!ydoc) return;
        const curPortalId = activePortalIdRef.current;
        const { metaKey } = getPortalYMapNames(curPortalId);
        const levelMeta = ydoc.getMap(metaKey);
        const rootMeta = ydoc.getMap('meta');

        const nextEls = readElementsFromYDoc(ydoc, curPortalId);
        setElements(nextEls);

        const nextTables = nextEls.filter((item) => item.type === 'table');
        const prevTables = prevTableElementsRef.current;
        if (
            prevTables.length !== nextTables.length ||
            nextTables.some((item, idx) => item !== prevTables[idx])
        ) {
            prevTableElementsRef.current = nextTables;
            setTableElements(nextTables);
        }

        const nextBg = levelMeta.get('bgStyle');
        setBgStyle(nextBg || (curPortalId ? 'dots' : (boardBgFallbackRef.current || 'dots')));
        const nextTint = levelMeta.get('bgTint') || rootMeta.get('bgTint') || 'default';
        setBgTint(CANVAS_TINTS.some((t) => t.id === nextTint) ? nextTint : 'default');

        const nextTimer = rootMeta.get('timer');
        if (nextTimer && typeof nextTimer === 'object') {
            const sig = JSON.stringify(nextTimer);
            if (sig !== prevMetaSigRef.current.timer) {
                prevMetaSigRef.current.timer = sig;
                setTimerMeta(nextTimer);
            }
        }

        const nextLock = rootMeta.get('workshopLock');
        if (nextLock && typeof nextLock === 'object') {
            const sig = JSON.stringify(nextLock);
            if (sig !== prevMetaSigRef.current.lock) {
                prevMetaSigRef.current.lock = sig;
                setWorkshopLock(nextLock);
            }
        }

        const nextSnaps = rootMeta.get('snapshots');
        if (Array.isArray(nextSnaps)) {
            const sig = JSON.stringify(nextSnaps);
            if (sig !== prevMetaSigRef.current.snaps) {
                prevMetaSigRef.current.snaps = sig;
                setSnapshots(nextSnaps);
            }
        }

        const counts = {};
        if (ydoc.share && typeof ydoc.share.forEach === 'function') {
            ydoc.share.forEach((_, key) => {
                if (typeof key === 'string' && key.startsWith('portal_els_')) {
                    const pid = key.slice('portal_els_'.length);
                    if (pid) counts[pid] = readElementsFromYDoc(ydoc, pid).length;
                }
            });
        }
        const prevCounts = prevPortalCountsRef.current;
        const nextKeys = Object.keys(counts);
        const prevKeys = Object.keys(prevCounts);
        if (
            nextKeys.length !== prevKeys.length ||
            nextKeys.some((k) => counts[k] !== prevCounts[k])
        ) {
            prevPortalCountsRef.current = counts;
            setPortalCounts(counts);
        }

        if (splitPortalRef.current?.portalId) {
            setSplitElements(readElementsFromYDoc(ydoc, splitPortalRef.current.portalId));
        }
    }, []);

    const syncFromYDocRef = useRef(syncFromYDoc);
    syncFromYDocRef.current = syncFromYDoc;

    // --- INITIALISATION YJS + SUPABASE BROADCAST ---
    useEffect(() => {
        const ydoc = new Y.Doc();
        hydrateYDocFromBoard(ydoc, board);

        const provider = new SupabaseBroadcastProvider(ydoc, supabase, `whiteboard-${board.id}`);

        ydocRef.current = ydoc;
        providerRef.current = provider;
        syncFromYDocRef.current();

        const handleAfterTransaction = (tx) => {
            syncFromYDocRef.current();
            if (tx?.origin === 'local') {
                scheduleSaveToDb();
            }
        };
        ydoc.on('afterTransaction', handleAfterTransaction);

        provider.awareness.setLocalStateField('user', {
            name: displayName,
            email: userEmail,
            color: myColor,
            role,
        });
        provider.awareness.setLocalStateField('portalId', activePortalIdRef.current || null);

        const refreshPeers = () => {
            const nowTs = Date.now();
            const list = [];
            provider.awareness.getStates().forEach((state, clientId) => {
                if (clientId === ydoc.clientID) return;
                if (!state?.user) return;
                if (state.lastSeen && nowTs - state.lastSeen > 35000) return;
                list.push({
                    clientId,
                    name: state.user.name || 'Invité',
                    email: state.user.email || '',
                    color: state.user.color || '#3b82f6',
                    cursor: state.cursor || null,
                    viewportCenter: state.viewportCenter || null,
                    editingId: state.editingId || null,
                    portalId: state.portalId || null,
                    laser: state.laser || null,
                });
            });
            setRemotePeers(list);
        };

        provider.channel.on('broadcast', { event: 'gather_attention' }, ({ payload }) => {
            if (!payload || payload.senderClientId === ydoc.clientID) return;
            setGatherInvite({
                ...payload,
                receivedAt: Date.now(),
            });
            setGatherPulse({
                x: Number(payload.worldX || 0),
                y: Number(payload.worldY || 0),
                portalId: payload.portalId || null,
                color: payload.senderColor || '#3b82f6',
                name: payload.senderName || 'Collaborateur',
            });
        });

        provider.awareness.on('change', refreshPeers);
        const pruneInterval = setInterval(refreshPeers, 5000);

        const handleBeforeUnload = () => {
            if (dirtyRef.current && roleCanEdit) {
                flushSaveRef.current();
            }
        };
        window.addEventListener('beforeunload', handleBeforeUnload);

        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload);
            clearInterval(pruneInterval);
            if (dirtyRef.current && roleCanEdit) {
                flushSaveRef.current();
            }
            if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
            if (dragRafRef.current) {
                cancelAnimationFrame(dragRafRef.current);
                dragRafRef.current = null;
            }
            pendingLiveBoxesRef.current = null;
            try {
                awarenessProtocol.removeAwarenessStates(provider.awareness, [ydoc.clientID], 'local');
            } catch (_) {}
            ydoc.off('afterTransaction', handleAfterTransaction);
            if (undoManagerRef.current) {
                undoManagerRef.current.destroy();
                undoManagerRef.current = null;
            }
            provider.destroy();
            ydoc.destroy();
            ydocRef.current = null;
            providerRef.current = null;
        };
    }, [board.id]);

    // Réattacher UndoManager & awareness lors du changement de niveau (racine / sous-toile Portail)
    useEffect(() => {
        const ydoc = ydocRef.current;
        if (!ydoc) return;
        const { elementsKey } = getPortalYMapNames(activePortalId);
        const yLevelElements = ydoc.getMap(elementsKey);

        if (undoManagerRef.current) {
            undoManagerRef.current.destroy();
        }
        const undoManager = new Y.UndoManager(yLevelElements, { trackedOrigins: new Set(['local']) });
        undoManagerRef.current = undoManager;

        const syncUndoState = () => {
            setCanUndo(undoManager.canUndo());
            setCanRedo(undoManager.canRedo());
        };
        undoManager.on('stack-item-added', syncUndoState);
        undoManager.on('stack-item-popped', syncUndoState);
        undoManager.on('stack-cleared', syncUndoState);
        syncUndoState();

        setSelectedIds([]);
        setEditingId(null);
        setEditingConnectorId(null);
        setOpenCommentId(null);
        setConfirmRestoreId(null);
        setFocusedElementId(null);
        setPresentingIndex(null);
        syncFromYDocRef.current();

        if (providerRef.current) {
            providerRef.current.awareness.setLocalStateField('portalId', activePortalId || null);
        }

        const raf = requestAnimationFrame(() => {
            const rect = containerRef.current?.getBoundingClientRect();
            const pendingJump = pendingGatherJumpRef.current;
            if (rect && pendingJump) {
                pendingGatherJumpRef.current = null;
                setViewport(computeGatherViewport({
                    worldX: pendingJump.worldX,
                    worldY: pendingJump.worldY,
                    zoom: pendingJump.zoom,
                    canvasWidth: rect.width,
                    canvasHeight: rect.height,
                }));
                return;
            }
            const curEls = readElementsFromYDoc(ydoc, activePortalId);
            if (rect && curEls.length === 0) {
                setViewport({ x: rect.width / 2, y: rect.height / 2, zoom: 1 });
            } else if (rect && curEls.length > 0 && activePortalId) {
                let minX = Infinity;
                let minY = Infinity;
                let maxX = -Infinity;
                let maxY = -Infinity;
                const map = new Map(curEls.map((it) => [it.id, it]));
                for (const item of curEls) {
                    const b = getElementBoundingBox(item, map);
                    if (!b) continue;
                    minX = Math.min(minX, b.x);
                    minY = Math.min(minY, b.y);
                    maxX = Math.max(maxX, b.x + b.width);
                    maxY = Math.max(maxY, b.y + b.height);
                }
                if (Number.isFinite(minX)) {
                    const bw = Math.max(200, maxX - minX);
                    const bh = Math.max(160, maxY - minY);
                    const z = clampZoom(Math.min(1, (rect.width - 140) / bw, (rect.height - 180) / bh));
                    setViewport({ x: rect.width / 2 - ((minX + maxX) / 2) * z, y: rect.height / 2 - ((minY + maxY) / 2) * z, zoom: z });
                }
            }
        });

        return () => {
            cancelAnimationFrame(raf);
            undoManager.destroy();
            if (undoManagerRef.current === undoManager) undoManagerRef.current = null;
        };
    }, [activePortalId, board.id]);

    useEffect(() => {
        if (!ydocRef.current || !splitPortal?.portalId) {
            setSplitElements([]);
            return;
        }
        if (!elementsById.has(splitPortal.id)) {
            setSplitPortal(null);
            setSplitElements([]);
            return;
        }
        setSplitElements(readElementsFromYDoc(ydocRef.current, splitPortal.portalId));
    }, [splitPortal, elementsById]);

    // Capture globale window pour éviter qu'un drag/lasso/dessin reste bloqué hors zone
    useEffect(() => {
        const onWinMove = (e) => {
            if (interactionRef.current) pointerHandlersRef.current.move(e);
        };
        const onWinUp = (e) => {
            if (interactionRef.current) pointerHandlersRef.current.up(e);
        };
        window.addEventListener('pointermove', onWinMove);
        window.addEventListener('pointerup', onWinUp);
        window.addEventListener('pointercancel', onWinUp);
        return () => {
            window.removeEventListener('pointermove', onWinMove);
            window.removeEventListener('pointerup', onWinUp);
            window.removeEventListener('pointercancel', onWinUp);
        };
    }, []);

    // Suivre un collaborateur automatiquement quand activé
    useEffect(() => {
        if (!followClientId) return;
        const target = remotePeers.find((p) => p.clientId === followClientId);
        if (!target) {
            setFollowClientId(null);
            return;
        }
        if ((target.portalId || null) !== (activePortalId || null)) {
            return;
        }
        const focus = target.viewportCenter || target.cursor;
        if (!focus) return;
        setViewport((prev) => ({
            ...prev,
            x: canvasSize.width / 2 - focus.x * prev.zoom,
            y: canvasSize.height / 2 - focus.y * prev.zoom,
        }));
    }, [followClientId, remotePeers, canvasSize.width, canvasSize.height, activePortalId]);

    // Synchroniser champ editingId dans Awareness
    useEffect(() => {
        const provider = providerRef.current;
        if (!provider) return;
        provider.awareness.setLocalStateField('editingId', editingId || null);
        provider.awareness.setLocalStateField('lastSeen', Date.now());
    }, [editingId]);

    // --- MUTATIONS YJS ---
    const transactElements = useCallback((fn) => {
        if (!canEdit || !ydocRef.current) return;
        const ydoc = ydocRef.current;
        const { elementsKey } = getPortalYMapNames(activePortalIdRef.current);
        const yElements = ydoc.getMap(elementsKey);
        ydoc.transact(() => fn(yElements), 'local');
    }, [canEdit]);

    const updateTimerMeta = (nextTimer) => {
        if (!canEdit || !ydocRef.current) return;
        setTimerMeta(nextTimer);
        const yMeta = ydocRef.current.getMap('meta');
        ydocRef.current.transact(() => {
            yMeta.set('timer', nextTimer);
        }, 'local');
    };

    const updateElement = useCallback((id, patch) => {
        transactElements((yElements) => {
            const cur = yElements.get(String(id));
            if (!cur) return;
            yElements.set(String(id), { ...cur, ...patch });
        });
    }, [transactElements]);

    const addElement = useCallback((el) => {
        if (!el) return;
        transactElements((yElements) => {
            yElements.set(String(el.id), el);
        });
        setSelectedIds([el.id]);
    }, [transactElements]);

    const deleteSelection = useCallback((idsToDelete = selectedIds) => {
        if (!canEdit || !idsToDelete.length) return;
        const delSet = new Set(idsToDelete.map(String));
        let deletedCount = 0;
        transactElements((yElements) => {
            const snapshotMap = new Map();
            yElements.forEach((val, key) => snapshotMap.set(key, val));

            const actuallyDeleted = new Set();
            delSet.forEach((id) => {
                const target = yElements.get(id);
                if (target && !target.locked) {
                    yElements.delete(id);
                    actuallyDeleted.add(id);
                }
            });
            deletedCount = actuallyDeleted.size;

            snapshotMap.forEach((el, key) => {
                if (el?.type === 'connector' && !actuallyDeleted.has(key)) {
                    const touchesDeleted =
                        (el.fromId && actuallyDeleted.has(String(el.fromId))) ||
                        (el.toId && actuallyDeleted.has(String(el.toId)));
                    if (touchesDeleted && !el.locked) {
                        yElements.delete(key);
                    }
                }
            });
        });
        setSelectedIds((prev) => prev.filter((id) => !delSet.has(String(id))));
        setEditingId((cur) => (cur && delSet.has(String(cur)) ? null : cur));
        if (deletedCount > 0) {
            setDeleteToast({ count: deletedCount, at: Date.now() });
        }
    }, [canEdit, selectedIds, transactElements]);

    const duplicateSelection = useCallback((overrideIds = null, customOffset = null) => {
        if (!canEdit) return;
        const targetIds = overrideIds || selectedIds;
        if (!targetIds || targetIds.length === 0) return;
        const srcList = targetIds.map((id) => elementsById.get(id)).filter(Boolean);
        const maxZ = elements.reduce((m, e) => Math.max(m, Number(e.zIndex) || 10), 10);
        const clones = cloneElementsGroupWithConnectors(srcList, elementsById, customOffset || { x: 28, y: 28 }, maxZ);
        if (clones.length === 0) return;

        transactElements((yElements) => {
            clones.forEach((c) => yElements.set(String(c.id), c));
        });
        setSelectedIds(clones.map((c) => c.id));
    }, [canEdit, selectedIds, elementsById, elements, transactElements]);

    const copySelectionToClipboard = useCallback((cutAfter = false) => {
        if (selectedIds.length === 0) return;
        const list = selectedIds.map((id) => elementsById.get(id)).filter(Boolean);
        if (list.length === 0) return;
        clipboardRef.current = JSON.parse(JSON.stringify(list));
        pasteCountRef.current = 0;
        setHasCopiedItems(true);

        const summary = list.map((e) => e.text || e.title || e.url || '').filter(Boolean).join('\n');
        const sig = `wb_copy_${list.map((e) => e.id).join(',')}`;
        clipboardSigRef.current = summary || sig;
        if (summary && navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(summary).catch(() => {});
        }
        if (cutAfter && canEdit) {
            deleteSelection(selectedIds);
        }
    }, [selectedIds, elementsById, canEdit, deleteSelection]);

    const pasteInternalClipboardAt = useCallback((worldAnchor = null) => {
        if (!canEdit || clipboardRef.current.length === 0) return false;
        pasteCountRef.current += 1;
        const srcList = clipboardRef.current;
        const tmpMap = new Map(srcList.map((e) => [e.id, e]));

        let offset = { x: 28 * pasteCountRef.current, y: 28 * pasteCountRef.current };
        if (worldAnchor) {
            const boxes = srcList.map((e) => getElementBoundingBox(e, tmpMap)).filter(Boolean);
            if (boxes.length > 0) {
                const minX = Math.min(...boxes.map((b) => b.x));
                const minY = Math.min(...boxes.map((b) => b.y));
                offset = { x: Math.round(worldAnchor.x - minX), y: Math.round(worldAnchor.y - minY) };
            }
        }

        const maxZ = elements.reduce((m, e) => Math.max(m, Number(e.zIndex) || 10), 10);
        const clones = cloneElementsGroupWithConnectors(srcList, tmpMap, offset, maxZ);
        if (clones.length === 0) return false;

        transactElements((yElements) => {
            clones.forEach((c) => yElements.set(String(c.id), c));
        });
        setSelectedIds(clones.map((c) => c.id));
        return true;
    }, [canEdit, elements, transactElements]);

    const handleAddMindmapChild = useCallback((parentEl, direction = 'right') => {
        if (!canEdit || !parentEl) return;
        const placement = computeMindmapChildPlacement(parentEl, direction, elements);
        const childId = createElementId('mindmap_node');
        const connId = createElementId('connector');

        const childNode = makeDefaultElement('mindmap_node', {
            id: childId,
            x: placement.x,
            y: placement.y,
            width: placement.width,
            height: placement.height,
            text: 'Nouvelle branche',
            parentId: parentEl.id,
            isRoot: false,
            color: parentEl.color || 'violet',
            zIndex: Date.now(),
        });

        const branchConnector = makeDefaultElement('connector', {
            id: connId,
            fromId: parentEl.id,
            fromAnchor: placement.fromAnchor,
            toId: childId,
            toAnchor: placement.toAnchor,
            style: 'curved',
            arrowEnd: 'none',
            color: parentEl.color || 'violet',
            zIndex: 8,
        });

        transactElements((yElements) => {
            const pCur = yElements.get(String(parentEl.id));
            if (pCur && pCur.collapsed) {
                yElements.set(String(parentEl.id), { ...pCur, collapsed: false });
            }
            yElements.set(childId, childNode);
            yElements.set(connId, branchConnector);
        });
        setSelectedIds([childId]);
        setEditingId(childId);
    }, [canEdit, elements, transactElements]);

    const handleToggleMindmapCollapse = useCallback((nodeId) => {
        if (!canEdit) return;
        transactElements((yElements) => {
            const cur = yElements.get(String(nodeId));
            if (!cur || cur.type !== 'mindmap_node') return;
            yElements.set(String(nodeId), { ...cur, collapsed: !cur.collapsed });
        });
    }, [canEdit, transactElements]);

    const getViewportCenterWorld = useCallback(() => {
        const rect = containerRef.current?.getBoundingClientRect();
        const w = rect?.width || canvasSize.width || 1000;
        const h = rect?.height || canvasSize.height || 700;
        return {
            x: Math.round((w / 2 - viewport.x) / viewport.zoom),
            y: Math.round((h / 2 - viewport.y) / viewport.zoom),
        };
    }, [viewport, canvasSize]);

    const placeMediaElement = useCallback((kind, payload, worldCoords = null) => {
        if (!canEdit) return;
        const center = worldCoords || getViewportCenterWorld();
        if (kind === 'image') {
            const w = payload.width || 320;
            const h = payload.height || 220;
            const el = makeDefaultElement('image', {
                x: Math.round(center.x - w / 2),
                y: Math.round(center.y - h / 2),
                width: w,
                height: h,
                src: payload.src,
                caption: payload.caption || '',
                zIndex: Date.now(),
            });
            addElement(el);
            setTool('select');
            return;
        }
        if (kind === 'link') {
            const el = makeDefaultElement('link', {
                x: Math.round(center.x - 150),
                y: Math.round(center.y - 58),
                url: payload.url,
                title: payload.title || '',
                note: payload.note || '',
                zIndex: Date.now(),
            });
            addElement(el);
            setTool('select');
        }
    }, [canEdit, getViewportCenterWorld, addElement]);

    const quickCreateAt = (type, worldPt, extra = {}) => {
        if (!canEdit) return;
        const dims = {
            table: [480, 250],
            chart: [430, 300],
            scorecard: [560, 330],
            kpi: [270, 172],
            funnel: [450, 320],
            profitability: [400, 320],
            moodboard: [480, 360],
            bookmarks: [360, 300],
            planner_week: [760, 340],
            kanban: [680, 360],
            matrix: [640, 480],
            timeline: [720, 280],
            doc: [420, 340],
            notebook: [232, 108],
            section: [680, 88],
            frame: [640, 420],
            card: [310, 200],
            checklist: [290, 230],
            text: [280, 120],
            mindmap_node: [224, 78],
            stamp: [156, 48],
            portal: [260, 148],
            comment: [40, 40],
        };
        const [w, h] = dims[type] || [220, 170];
        const stampPreset = type === 'stamp' ? STAMP_PRESETS.find((s) => s.id === (extra.stampKind || selectedStampKind)) : null;
        const el = makeDefaultElement(type, {
            x: Math.round(worldPt.x - w / 2),
            y: Math.round(worldPt.y - h / 2),
            width: w,
            height: h,
            authorEmail: userEmail,
            isRoot: type === 'mindmap_node' ? true : undefined,
            stampKind: stampPreset?.id,
            label: stampPreset?.label,
            color: stampPreset?.color,
            zIndex: type === 'frame' ? 1 : type === 'comment' ? 600 : Date.now(),
            ...extra,
        });
        if (!el) return;
        addElement(el);
        setTool('select');
        if (type === 'comment') {
            setOpenCommentId(el.id);
            setSelectedIds([el.id]);
            setEditingId(null);
        } else if (['sticky', 'text', 'shape', 'mindmap_node', 'frame', 'section'].includes(type)) {
            setEditingId(el.id);
        } else {
            setEditingId(null);
        }
    };

    const toggleWorkshopLock = () => {
        if (!isOwner || !ydocRef.current) return;
        const nextLock = {
            locked: !workshopLock?.locked,
            by: userEmail,
        };
        setWorkshopLock(nextLock);
        const yMeta = ydocRef.current.getMap('meta');
        ydocRef.current.transact(() => {
            yMeta.set('workshopLock', nextLock);
        }, 'local');
    };

    const handleCreateSnapshot = (e) => {
        e?.preventDefault();
        if (!canEdit || !ydocRef.current) return;
        const entry = createBoardSnapshotEntry({
            name: snapshotNameDraft,
            elements,
            bgStyle,
            authorEmail: userEmail,
        });
        const scoped = { ...entry, portalId: activePortalId || null };
        const nextList = [scoped, ...snapshots].slice(0, 20);
        setSnapshots(nextList);
        setSnapshotNameDraft('');
        const yMeta = ydocRef.current.getMap('meta');
        ydocRef.current.transact(() => {
            yMeta.set('snapshots', nextList);
        }, 'local');
        setTemplateNotice(`Point de contrôle « ${scoped.name} » enregistré`);
    };

    const handleRestoreSnapshot = (snap) => {
        if (!canEdit || !ydocRef.current || !snap) return;
        const targetPortalId = snap.portalId || null;
        if (targetPortalId !== (activePortalId || null)) {
            if (!targetPortalId) setPortalStack([]);
            else setPortalStack([{ portalId: targetPortalId, title: snap.name || 'Sous-toile' }]);
        }
        const { elementsKey, metaKey } = getPortalYMapNames(targetPortalId);
        const ydoc = ydocRef.current;
        const yEls = ydoc.getMap(elementsKey);
        const yLevelMeta = ydoc.getMap(metaKey);
        ydoc.transact(() => {
            Array.from(yEls.keys()).forEach((k) => yEls.delete(k));
            (snap.elements || []).forEach((item) => {
                if (item && item.id) yEls.set(String(item.id), JSON.parse(JSON.stringify(item)));
            });
            if (snap.bgStyle) yLevelMeta.set('bgStyle', snap.bgStyle);
        }, 'local');
        setConfirmRestoreId(null);
        setShowHistoryMenu(false);
        setTemplateNotice(`Version « ${snap.name} » restaurée (Ctrl+Z pour annuler)`);
    };

    const handleDeleteSnapshot = (snapId) => {
        if (!canEdit || !ydocRef.current) return;
        const nextList = snapshots.filter((s) => s.id !== snapId);
        setSnapshots(nextList);
        const yMeta = ydocRef.current.getMap('meta');
        ydocRef.current.transact(() => {
            yMeta.set('snapshots', nextList);
        }, 'local');
    };

    const enterPortal = (portalEl) => {
        if (!portalEl?.portalId) return;
        setSplitPortal((cur) => (cur?.portalId === portalEl.portalId ? null : cur));
        setPortalStack((prev) => {
            if (prev.some((p) => p.portalId === portalEl.portalId)) return prev;
            return [...prev, { portalId: portalEl.portalId, title: portalEl.title || 'Sous-toile' }];
        });
    };

    const mutatePortalElement = (portalId, fn) => {
        if (!canEdit || !ydocRef.current || !portalId) return;
        const { elementsKey } = getPortalYMapNames(portalId);
        const yEls = ydocRef.current.getMap(elementsKey);
        ydocRef.current.transact(() => fn(yEls), 'local');
    };

    const changeBgStyle = (nextBg) => {
        if (!canEdit || !ydocRef.current) return;
        setBgStyle(nextBg);
        const { metaKey } = getPortalYMapNames(activePortalIdRef.current);
        const yMeta = ydocRef.current.getMap(metaKey);
        ydocRef.current.transact(() => {
            yMeta.set('bgStyle', nextBg);
        }, 'local');
    };

    const changeBgTint = (nextTint) => {
        if (!canEdit || !ydocRef.current) return;
        setBgTint(nextTint);
        const { metaKey } = getPortalYMapNames(activePortalIdRef.current);
        const yMeta = ydocRef.current.getMap(metaKey);
        ydocRef.current.transact(() => {
            yMeta.set('bgTint', nextTint);
        }, 'local');
    };

    const handleUndo = () => {
        if (canEdit && undoManagerRef.current?.canUndo()) {
            undoManagerRef.current.undo();
        }
    };
    const handleRedo = () => {
        if (canEdit && undoManagerRef.current?.canRedo()) {
            undoManagerRef.current.redo();
        }
    };

    // --- EXPORTS (SVG, PNG, PDF MULTIPAGE, JSON) ---
    const handleExportJson = () => {
        setShowExportMenu(false);
        const fullSnapshot = ydocRef.current ? exportBoardSnapshotFromYDoc(ydocRef.current) : null;
        const payload = {
            title: board?.title || 'Atelier',
            bg_style: fullSnapshot?.bg_style || bgStyle,
            exported_at: new Date().toISOString(),
            data: fullSnapshot?.data || { version: 1, bgStyle, elements },
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(board?.title || 'atelier').replace(/[^a-z0-9_-]/gi, '_')}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const handleExportSvg = () => {
        setShowExportMenu(false);
        const isDark = document.documentElement.classList.contains('dark');
        const svgStr = buildWhiteboardExportSvg(elements, isDark);
        const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(board?.title || 'atelier').replace(/[^a-z0-9_-]/gi, '_')}.svg`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const svgToRasterDataUrl = (svgStr, { mime = 'image/png', isDark = false, quality = 0.92 } = {}) => {
        return new Promise((resolve, reject) => {
            const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
            const svgUrl = URL.createObjectURL(svgBlob);
            const img = new Image();
            img.onload = () => {
                const maxScale = Math.min(2, 1800 / Math.max(1, img.width), 1800 / Math.max(1, img.height));
                const scale = Math.max(1, maxScale);
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(320, Math.round(img.width * scale));
                canvas.height = Math.max(240, Math.round(img.height * scale));
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    URL.revokeObjectURL(svgUrl);
                    reject(new Error('Canvas context unavailable'));
                    return;
                }
                ctx.fillStyle = isDark ? (getCanvasTintObj(bgTint).darkBg || '#09090b') : (getCanvasTintObj(bgTint).lightBg || '#f4f4f5');
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.scale(scale, scale);
                ctx.drawImage(img, 0, 0);
                URL.revokeObjectURL(svgUrl);
                resolve({
                    dataUrl: canvas.toDataURL(mime, quality),
                    widthPx: canvas.width,
                    heightPx: canvas.height,
                });
            };
            img.onerror = (err) => {
                URL.revokeObjectURL(svgUrl);
                reject(err);
            };
            img.src = svgUrl;
        });
    };

    const handleExportPng = async (targetRect = null, customFileName = null) => {
        setShowExportMenu(false);
        const isDark = document.documentElement.classList.contains('dark');
        const svgStr = buildWhiteboardExportSvg(elements, isDark, targetRect);
        try {
            const { dataUrl } = await svgToRasterDataUrl(svgStr, { mime: 'image/png', isDark });
            const a = document.createElement('a');
            a.href = dataUrl;
            const suffix = customFileName ? `_${customFileName.replace(/[^a-z0-9_-]/gi, '_')}` : '';
            a.download = `${(board?.title || 'atelier').replace(/[^a-z0-9_-]/gi, '_')}${suffix}.png`;
            a.click();
        } catch {
            handleExportSvg();
        }
    };

    const handleExportPdfSlides = async (singleTargetRect = null, customFileName = null) => {
        if (isExportingPdf) return;
        setShowExportMenu(false);
        setIsExportingPdf(true);
        try {
            const isDark = document.documentElement.classList.contains('dark');
            const targets = singleTargetRect
                ? [singleTargetRect]
                : (presentationFrames.length > 0 ? presentationFrames : [null]);
            const pages = [];
            for (const fr of targets) {
                const svgStr = buildWhiteboardExportSvg(elements, isDark, fr);
                const rendered = await svgToRasterDataUrl(svgStr, { mime: 'image/jpeg', isDark, quality: 0.92 });
                pages.push({
                    jpegDataUrl: rendered.dataUrl,
                    widthPx: rendered.widthPx,
                    heightPx: rendered.heightPx,
                });
            }
            const pdfBytes = buildPdfFromJpegPages(pages);
            if (pdfBytes.length > 0) {
                const blob = new Blob([pdfBytes], { type: 'application/pdf' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                const suffix = customFileName ? `_${customFileName.replace(/[^a-z0-9_-]/gi, '_')}` : '_slides';
                a.download = `${(board?.title || 'atelier').replace(/[^a-z0-9_-]/gi, '_')}${suffix}.pdf`;
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1500);
                setTemplateNotice(`PDF exporté (${pages.length} page${pages.length > 1 ? 's' : ''})`);
            }
        } catch (err) {
            console.error('Erreur export PDF:', err);
            setTemplateNotice('Impossible de générer le PDF');
        } finally {
            setIsExportingPdf(false);
        }
    };

    // --- RACCOURCIS CLAVIER & PASTE ---
    useEffect(() => {
        const isTyping = (target) => {
            if (!target) return false;
            const tag = String(target.tagName || '').toLowerCase();
            return tag === 'input' || tag === 'textarea' || target.isContentEditable;
        };

        const onKeyDown = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
                e.preventDefault();
                setShowCanvasSearch(true);
                setTimeout(() => {
                    searchInputRef.current?.focus();
                    searchInputRef.current?.select();
                }, 20);
                return;
            }
            if (e.code === 'Space' && !isTyping(e.target) && !focusedElementId) {
                e.preventDefault();
                setSpacePressed(true);
                return;
            }
            if (isTyping(e.target)) return;

            if (focusedElementId) {
                if (e.key === 'Escape') {
                    e.preventDefault();
                    setFocusedElementId(null);
                }
                return;
            }

            if (presentingIndex !== null) {
                if (e.key === 'Escape') {
                    e.preventDefault();
                    setPresentingIndex(null);
                    return;
                }
                if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
                    e.preventDefault();
                    goToPresentationSlide(presentingIndex + 1);
                    return;
                }
                if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
                    e.preventDefault();
                    goToPresentationSlide(presentingIndex - 1);
                    return;
                }
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
                e.preventDefault();
                setSelectedIds(elements.filter((el) => !el.locked).map((el) => el.id));
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
                if (selectedIds.length > 0) {
                    e.preventDefault();
                    copySelectionToClipboard(false);
                }
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'x') {
                if (selectedIds.length > 0 && canEdit) {
                    e.preventDefault();
                    copySelectionToClipboard(true);
                }
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
                e.preventDefault();
                if (e.shiftKey) handleRedo();
                else handleUndo();
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
                e.preventDefault();
                handleRedo();
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
                e.preventDefault();
                duplicateSelection();
                return;
            }
            if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.length > 0 && !editingId) {
                e.preventDefault();
                deleteSelection();
                return;
            }
            if (e.key === 'Enter' && !editingId && canEdit && selectedIds.length === 1) {
                const sel = elementsById.get(selectedIds[0]);
                if (sel?.type === 'mindmap_node') {
                    e.preventDefault();
                    const parent = sel.parentId ? elementsById.get(sel.parentId) : null;
                    if (parent) handleAddMindmapChild(parent, 'bottom');
                    else handleAddMindmapChild(sel, 'right');
                    return;
                }
            }
            if (e.key === 'Escape') {
                setContextMenu(null);
                setFollowClientId(null);
                if (showFocusMenu) {
                    setShowFocusMenu(false);
                    return;
                }
                if (openCommentId) {
                    setOpenCommentId(null);
                    return;
                }
                if (editingId) {
                    setEditingId(null);
                    return;
                }
                if (tool !== (canEdit ? 'select' : 'hand')) {
                    setTool(canEdit ? 'select' : 'hand');
                    return;
                }
                setSelectedIds([]);
                return;
            }
            if (!canEdit || e.ctrlKey || e.metaKey || e.altKey) return;

            const k = e.key.toLowerCase();
            if (k === 'g') {
                setSnapEnabled((v) => !v);
                return;
            }
            if (k === 'r' || k === 'o' || k === 'd') {
                setSelectedShapeKind(k === 'o' ? 'circle' : k === 'd' ? 'diamond' : 'rounded');
                setTool('shape');
                return;
            }
            const matched = TOOLS.find((t) => t.key === k);
            if (matched) {
                setTool(matched.id);
                if (matched.id === 'highlighter' && drawColor === 'zinc') setDrawColor('amber');
            }
        };

        const onPaste = async (e) => {
            if (!canEdit || isTyping(document.activeElement)) return;
            const items = Array.from(e.clipboardData?.items || []);
            const imgItem = items.find((it) => it.type?.startsWith('image/'));
            if (imgItem) {
                const file = imgItem.getAsFile();
                if (file) {
                    e.preventDefault();
                    try {
                        const compressed = await compressImageFileToDataUrl(file);
                        placeMediaElement('image', compressed);
                    } catch (err) {
                        console.warn('Paste image ignore:', err);
                    }
                    return;
                }
            }

            const rawText = String(e.clipboardData?.getData('text/plain') || '').trim();
            if (clipboardRef.current.length > 0 && (!rawText || rawText === clipboardSigRef.current)) {
                e.preventDefault();
                pasteInternalClipboardAt();
                return;
            }
            if (!rawText) return;
            e.preventDefault();
            const center = getViewportCenterWorld();
            if (/^https?:\/\/\S+$/i.test(rawText)) {
                placeMediaElement('link', { url: rawText }, center);
            } else {
                const el = makeDefaultElement('sticky', {
                    x: center.x - 110,
                    y: center.y - 85,
                    text: rawText.slice(0, 800),
                    authorEmail: userEmail,
                    zIndex: Date.now(),
                });
                addElement(el);
                setTool('select');
            }
        };

        const onKeyUp = (e) => {
            if (e.code === 'Space') setSpacePressed(false);
        };

        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        window.addEventListener('paste', onPaste);
        return () => {
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
            window.removeEventListener('paste', onPaste);
        };
    }, [canEdit, elements, selectedIds, editingId, deleteSelection, duplicateSelection, copySelectionToClipboard, pasteInternalClipboardAt, elementsById, handleAddMindmapChild, drawColor, placeMediaElement, getViewportCenterWorld, addElement, userEmail, presentingIndex, goToPresentationSlide, tool, openCommentId, focusedElementId]);

    // --- ZOOM & PAN CAMÉRA ---
    const zoomByFactor = (factor, anchorClientX = null, anchorClientY = null) => {
        setFollowClientId(null);
        const rect = containerRef.current?.getBoundingClientRect();
        const cx = anchorClientX !== null && rect ? anchorClientX - rect.left : (rect?.width || 1000) / 2;
        const cy = anchorClientY !== null && rect ? anchorClientY - rect.top : (rect?.height || 700) / 2;

        setViewport((prev) => {
            const nextZoom = clampZoom(prev.zoom * factor);
            const wx = (cx - prev.x) / prev.zoom;
            const wy = (cy - prev.y) / prev.zoom;
            return {
                x: cx - wx * nextZoom,
                y: cy - wy * nextZoom,
                zoom: nextZoom,
            };
        });
    };

    const fitAllElements = () => {
        setFollowClientId(null);
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect) return;
        if (elements.length === 0) {
            setViewport({ x: rect.width / 2, y: rect.height / 2, zoom: 1 });
            return;
        }
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const el of elements) {
            const box = getElementBoundingBox(el, elementsById);
            if (!box) continue;
            minX = Math.min(minX, box.x);
            minY = Math.min(minY, box.y);
            maxX = Math.max(maxX, box.x + box.width);
            maxY = Math.max(maxY, box.y + box.height);
        }
        const bw = Math.max(200, maxX - minX);
        const bh = Math.max(160, maxY - minY);
        const nextZoom = clampZoom(Math.min(1.2, (rect.width - 140) / bw, (rect.height - 180) / bh));
        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;
        setViewport({
            x: rect.width / 2 - cx * nextZoom,
            y: rect.height / 2 - cy * nextZoom,
            zoom: nextZoom,
        });
    };

    const jumpToWorldCenter = (wx, wy) => {
        setFollowClientId(null);
        setViewport((prev) => ({
            ...prev,
            x: canvasSize.width / 2 - wx * prev.zoom,
            y: canvasSize.height / 2 - wy * prev.zoom,
        }));
    };

    const handleWheel = (e) => {
        e.preventDefault();
        if (e.deltaY === 0 && e.deltaX === 0) return;
        const factor = e.deltaY < 0 ? 1.09 : 0.91;
        zoomByFactor(factor, e.clientX, e.clientY);
    };

    const findNearestAnchor = useCallback((wx, wy, excludeId = null) => {
        let best = null;
        let bestDist = 28 / Math.max(0.25, viewport.zoom);
        const anchors = ['top', 'right', 'bottom', 'left'];
        for (const el of elements) {
            if (!el || el.type === 'connector' || el.type === 'frame' || el.type === 'path' || el.type === 'comment' || el.id === excludeId) continue;
            for (const anchor of anchors) {
                const pt = getElementAnchorPoint(el, anchor);
                if (!pt) continue;
                const d = Math.hypot(wx - pt.x, wy - pt.y);
                if (d <= bestDist) {
                    bestDist = d;
                    best = { elementId: el.id, anchor, point: pt };
                }
            }
        }
        return best;
    }, [elements, viewport.zoom]);

    // --- GESTIONNAIRES POINTEUR TOILE ---
    const emitAwarenessCursor = (wx, wy) => {
        const provider = providerRef.current;
        if (!provider) return;
        const now = Date.now();
        if (now - lastCursorEmitRef.current < 45) return;
        lastCursorEmitRef.current = now;
        const rect = containerRef.current?.getBoundingClientRect();
        const centerWorld = rect
            ? {
                x: (rect.width / 2 - viewport.x) / viewport.zoom,
                y: (rect.height / 2 - viewport.y) / viewport.zoom,
            }
            : null;
        provider.awareness.setLocalStateField('cursor', { x: Math.round(wx), y: Math.round(wy) });
        if (centerWorld) provider.awareness.setLocalStateField('viewportCenter', centerWorld);
        provider.awareness.setLocalStateField('lastSeen', now);
    };

    const startPathStrokeAt = (worldPt) => {
        const isHi = tool === 'highlighter';
        const colorId = isHi && drawColor === 'zinc' ? 'amber' : drawColor;
        const sw = isHi ? 18 : penStrokeSize;
        const draft = {
            mode: 'draw_path',
            modeKind: tool,
            color: colorId,
            strokeWidth: sw,
            points: [[Math.round(worldPt.x * 10) / 10, Math.round(worldPt.y * 10) / 10]],
        };
        interactionRef.current = draft;
        setPathDraft(draft);
    };

    const pushLaserPoint = (worldPt) => {
        const now = Date.now();
        const pt = {
            x: Math.round(worldPt.x * 10) / 10,
            y: Math.round(worldPt.y * 10) / 10,
            t: now,
        };
        const next = pruneLaserPoints([...laserPointsRef.current, pt], now, 1500);
        laserPointsRef.current = next;
        setLaserPoints(next);
        setLaserNowTs(now);
        if (providerRef.current?.awareness && now - lastLaserEmitRef.current >= 40) {
            lastLaserEmitRef.current = now;
            providerRef.current.awareness.setLocalStateField('laser', {
                points: next.slice(-64),
                color: '#f43f5e',
            });
        }
    };

    const handleGatherAttention = () => {
        if (!canEdit) return;
        const center = getViewportCenterWorld();
        const currentPortal = activePortalId || null;
        setGatherPulse({
            x: center.x,
            y: center.y,
            portalId: currentPortal,
            color: myColor,
            name: displayName,
        });
        const provider = providerRef.current;
        const ydoc = ydocRef.current;
        if (provider?.channel && ydoc) {
            provider.channel.send({
                type: 'broadcast',
                event: 'gather_attention',
                payload: {
                    senderClientId: ydoc.clientID,
                    senderName: displayName,
                    senderColor: myColor,
                    worldX: center.x,
                    worldY: center.y,
                    zoom: viewport.zoom,
                    portalId: currentPortal,
                    portalStack: portalStack.slice(),
                },
            }).catch(() => {});
        }
        setTemplateNotice(
            remotePeers.length > 0
                ? `Signal « Rassembler ici » envoyé (${remotePeers.length})`
                : 'Point d’attention affiché au centre de votre vue'
        );
    };

    const handleAcceptGatherInvite = () => {
        if (!gatherInvite) return;
        const targetPortal = gatherInvite.portalId || null;
        setFollowClientId(null);
        setGatherPulse({
            x: gatherInvite.worldX,
            y: gatherInvite.worldY,
            portalId: targetPortal,
            color: gatherInvite.senderColor || '#3b82f6',
            name: gatherInvite.senderName || 'Collaborateur',
        });
        if (targetPortal !== (activePortalId || null)) {
            pendingGatherJumpRef.current = {
                worldX: gatherInvite.worldX,
                worldY: gatherInvite.worldY,
                zoom: gatherInvite.zoom || 1,
            };
            setPortalStack(Array.isArray(gatherInvite.portalStack) ? gatherInvite.portalStack : []);
        } else {
            setViewport(computeGatherViewport({
                worldX: gatherInvite.worldX,
                worldY: gatherInvite.worldY,
                zoom: gatherInvite.zoom || 1,
                canvasWidth: canvasSize.width,
                canvasHeight: canvasSize.height,
            }));
        }
        setGatherInvite(null);
    };

    const eraseAtPoint = (worldPt) => {
        setEraserCursor(worldPt);
        const radius = 14 / Math.max(0.35, viewport.zoom);
        const hits = elements.filter((el) => el.type === 'path' && !el.locked && pathIntersectsPoint(el, worldPt, radius));
        if (hits.length > 0) {
            transactElements((yElements) => {
                hits.forEach((h) => yElements.delete(String(h.id)));
            });
        }
    };

    const handleCanvasPointerDown = (e) => {
        setContextMenu(null);
        setShowExportMenu(false);
        setShowTimerMenu(false);
        setShowFramesMenu(false);
        setShowHistoryMenu(false);
        setShowSnippetsMenu(false);
        setOpenCommentId(null);

        if (e.button === 1 || e.button === 2 || spacePressed || tool === 'hand' || !canEdit) {
            e.preventDefault();
            setFollowClientId(null);
            if (e.button === 2) lastRightDragDistRef.current = 0;
            interactionRef.current = {
                mode: 'pan',
                isRightButton: e.button === 2,
                startX: e.clientX,
                startY: e.clientY,
                origVpX: viewport.x,
                origVpY: viewport.y,
                movedDist: 0,
            };
            return;
        }

        if (e.button !== 0) return;
        setEditingId(null);
        const worldPt = screenToWorld(e.clientX, e.clientY);

        if (tool === 'select') {
            if (!e.shiftKey) setSelectedIds([]);
            interactionRef.current = {
                mode: 'marquee',
                startWorld: worldPt,
                shiftKey: e.shiftKey,
                baseSelected: e.shiftKey ? [...selectedIds] : [],
            };
            setMarqueeRect({ x: worldPt.x, y: worldPt.y, width: 0, height: 0 });
            return;
        }

        if (tool === 'laser') {
            interactionRef.current = { mode: 'laser_stroke' };
            setLaserCursor(worldPt);
            pushLaserPoint(worldPt);
            return;
        }

        if (tool === 'pen' || tool === 'highlighter') {
            startPathStrokeAt(worldPt);
            return;
        }

        if (tool === 'eraser') {
            interactionRef.current = { mode: 'erase' };
            eraseAtPoint(worldPt);
            return;
        }

        if (tool === 'line') {
            interactionRef.current = {
                mode: 'draw_connector',
                style: 'straight',
                fromId: null,
                fromAnchor: 'right',
                fromPoint: worldPt,
                toId: null,
                toAnchor: 'left',
                toPoint: worldPt,
            };
            setConnectorDraft({ ...interactionRef.current });
            return;
        }

        if (tool === 'connector') {
            const snapAnchor = findNearestAnchor(worldPt.x, worldPt.y);
            const p1 = snapAnchor ? snapAnchor.point : worldPt;
            interactionRef.current = {
                mode: 'draw_connector',
                fromId: snapAnchor?.elementId || null,
                fromAnchor: snapAnchor?.anchor || 'right',
                fromPoint: p1,
                toId: null,
                toAnchor: 'left',
                toPoint: p1,
            };
            setConnectorDraft({ ...interactionRef.current });
            return;
        }

        const sx = snapToGrid(worldPt.x, GRID_SIZE, snapEnabled);
        const sy = snapToGrid(worldPt.y, GRID_SIZE, snapEnabled);
        interactionRef.current = {
            mode: 'create_box',
            tool,
            startX: sx,
            startY: sy,
            curX: sx,
            curY: sy,
        };
    };

    const handleSelectCapture = (el) => {
        if (!canEdit || !el) return;
        if (spacePressed || tool !== 'select') return;
        if (editingId && editingId !== el.id) {
            setEditingId(null);
        }
        if (!selectedIds.includes(el.id)) {
            setSelectedIds([el.id]);
        }
    };

    const handleElementPointerDown = (e, el) => {
        setContextMenu(null);
        if (e.button === 1 || e.button === 2 || spacePressed || tool !== 'select') return;
        e.stopPropagation();

        if (!canEdit) return;
        if (editingId === el.id) return;
        const worldPt = screenToWorld(e.clientX, e.clientY);
        setEditingId(null);

        let nextSelected = selectedIds;
        if (e.shiftKey) {
            nextSelected = selectedIds.includes(el.id)
                ? selectedIds.filter((id) => id !== el.id)
                : [...selectedIds, el.id];
            setSelectedIds(nextSelected);
        } else if (!selectedIds.includes(el.id)) {
            nextSelected = [el.id];
            setSelectedIds(nextSelected);
        }

        const draggableIds = nextSelected.filter((id) => {
            const item = elementsById.get(id);
            return item && !item.locked && item.type !== 'connector';
        });
        if (draggableIds.length === 0) return;

        // Cadre magnétique : déplacer un cadre entraîne automatiquement son contenu non verrouillé
        const combinedDragSet = new Set(draggableIds);
        for (const id of draggableIds) {
            const item = elementsById.get(id);
            if (item && item.type === 'frame' && item.magnetic !== false) {
                const childIds = getFrameContainedElementIds(item, elements, combinedDragSet);
                childIds.forEach((cid) => combinedDragSet.add(cid));
            }
        }

        const startPositions = new Map();
        let minGX = Infinity;
        let minGY = Infinity;
        let maxGX = -Infinity;
        let maxGY = -Infinity;
        combinedDragSet.forEach((id) => {
            const item = elementsById.get(id);
            if (item) {
                startPositions.set(id, { x: item.x, y: item.y });
                if (draggableIds.includes(id) || item.type !== 'frame') {
                    minGX = Math.min(minGX, Number(item.x || 0));
                    minGY = Math.min(minGY, Number(item.y || 0));
                    maxGX = Math.max(maxGX, Number(item.x || 0) + Number(item.width || 160));
                    maxGY = Math.max(maxGY, Number(item.y || 0) + Number(item.height || 100));
                }
            }
        });
        const neighborBoxes = elements
            .filter((item) =>
                item &&
                !startPositions.has(item.id) &&
                item.type !== 'connector' &&
                item.type !== 'path' &&
                item.type !== 'frame'
            )
            .map((item) => ({
                x: Number(item.x || 0),
                y: Number(item.y || 0),
                width: Number(item.width || 160),
                height: Number(item.height || 100),
            }));

        interactionRef.current = {
            mode: 'drag_elements',
            startWorld: worldPt,
            startPositions,
            groupStartBox: Number.isFinite(minGX)
                ? { x: minGX, y: minGY, width: Math.max(20, maxGX - minGX), height: Math.max(20, maxGY - minGY) }
                : null,
            neighborBoxes,
            moved: false,
            lastBroadcastTs: 0,
            lastFinalDx: 0,
            lastFinalDy: 0,
        };
    };

    const handleStartResize = (e, el, handleId) => {
        if (!canEdit || el.locked) return;
        const worldPt = screenToWorld(e.clientX, e.clientY);
        const { minW, minH } = getMinSizeForElement(el);
        interactionRef.current = {
            mode: 'resize',
            elementId: el.id,
            handle: handleId,
            startWorld: worldPt,
            orig: { x: el.x, y: el.y, width: el.width, height: el.height, minW, minH },
        };
    };

    const handleStartConnectorFromAnchor = (e, el, anchorId) => {
        if (!canEdit) return;
        const p1 = getElementAnchorPoint(el, anchorId);
        if (!p1) return;
        interactionRef.current = {
            mode: 'draw_connector',
            fromId: el.id,
            fromAnchor: anchorId,
            fromPoint: p1,
            toId: null,
            toAnchor: 'left',
            toPoint: p1,
        };
        setConnectorDraft({ ...interactionRef.current });
    };

    const handleStartReattachConnector = (e, conn, whichEnd) => {
        if (!canEdit || conn.locked) return;
        e.stopPropagation();
        interactionRef.current = {
            mode: 'reattach_connector',
            connId: conn.id,
            whichEnd,
            excludeId: whichEnd === 'from' ? conn.toId : conn.fromId,
        };
    };

    const handlePointerMove = (e) => {
        const worldPt = screenToWorld(e.clientX, e.clientY);
        emitAwarenessCursor(worldPt.x, worldPt.y);

        const inter = interactionRef.current;
        if (tool === 'laser' && canEdit) {
            setLaserCursor(worldPt);
        }
        if (!inter) {
            if (tool === 'eraser' && canEdit) {
                setEraserCursor(worldPt);
            } else if (eraserCursor) {
                setEraserCursor(null);
            }
            if (tool === 'connector' && canEdit) {
                setHoverAnchorHint(findNearestAnchor(worldPt.x, worldPt.y));
            } else if (hoverAnchorHint) {
                setHoverAnchorHint(null);
            }
            return;
        }

        if (inter.mode === 'laser_stroke') {
            pushLaserPoint(worldPt);
            return;
        }

        if (inter.mode === 'pan') {
            const dx = e.clientX - inter.startX;
            const dy = e.clientY - inter.startY;
            inter.movedDist = Math.hypot(dx, dy);
            if (inter.isRightButton) {
                lastRightDragDistRef.current = Math.max(lastRightDragDistRef.current, inter.movedDist);
            }
            setViewport((prev) => ({
                ...prev,
                x: inter.origVpX + dx,
                y: inter.origVpY + dy,
            }));
            return;
        }

        if (inter.mode === 'draw_path') {
            const pts = inter.points;
            const last = pts[pts.length - 1];
            const px = Math.round(worldPt.x * 10) / 10;
            const py = Math.round(worldPt.y * 10) / 10;
            if (!last || Math.hypot(px - last[0], py - last[1]) >= 2.2) {
                inter.points = [...pts, [px, py]];
                setPathDraft({ ...inter });
            }
            return;
        }

        if (inter.mode === 'erase') {
            eraseAtPoint(worldPt);
            return;
        }

        if (inter.mode === 'marquee') {
            const x = Math.min(inter.startWorld.x, worldPt.x);
            const y = Math.min(inter.startWorld.y, worldPt.y);
            const width = Math.abs(worldPt.x - inter.startWorld.x);
            const height = Math.abs(worldPt.y - inter.startWorld.y);
            const rect = { x, y, width, height };
            setMarqueeRect(rect);

            const hitIds = elements
                .filter((el) => {
                    const box = getElementBoundingBox(el, elementsById);
                    return box && rectsIntersect(rect, box);
                })
                .map((el) => el.id);
            const merged = inter.shiftKey
                ? Array.from(new Set([...inter.baseSelected, ...hitIds]))
                : hitIds;
            setSelectedIds(merged);
            return;
        }

        if (inter.mode === 'drag_elements') {
            const rawDx = worldPt.x - inter.startWorld.x;
            const rawDy = worldPt.y - inter.startWorld.y;
            if (!inter.moved && Math.hypot(rawDx, rawDy) < 2) return;
            inter.moved = true;

            let finalDx = rawDx;
            let finalDy = rawDy;
            if (!snapEnabled && !e.altKey && inter.groupStartBox && inter.neighborBoxes?.length > 0) {
                const snapRes = computeSmartSnapGuides({
                    movingBox: {
                        x: inter.groupStartBox.x + rawDx,
                        y: inter.groupStartBox.y + rawDy,
                        width: inter.groupStartBox.width,
                        height: inter.groupStartBox.height,
                    },
                    neighborBoxes: inter.neighborBoxes,
                    threshold: 6 / Math.max(0.35, viewport.zoom),
                });
                finalDx += snapRes.dx;
                finalDy += snapRes.dy;
                inter.pendingGuides = snapRes.guides;
            } else {
                inter.pendingGuides = null;
            }
            inter.lastFinalDx = finalDx;
            inter.lastFinalDy = finalDy;

            const patchMap = {};
            inter.startPositions.forEach((orig, id) => {
                const nx = snapToGrid(orig.x + finalDx, GRID_SIZE, snapEnabled);
                const ny = snapToGrid(orig.y + finalDy, GRID_SIZE, snapEnabled);
                patchMap[id] = { x: nx, y: ny };
            });
            pendingLiveBoxesRef.current = patchMap;
            if (!dragRafRef.current) {
                dragRafRef.current = requestAnimationFrame(() => {
                    dragRafRef.current = null;
                    if (pendingLiveBoxesRef.current) {
                        setLiveBoxes(pendingLiveBoxesRef.current);
                    }
                    const curInter = interactionRef.current;
                    if (curInter?.mode === 'drag_elements') {
                        if (curInter.pendingGuides) setSmartGuides(curInter.pendingGuides);
                        else setSmartGuides((cur) => (cur.length > 0 ? [] : cur));
                    }
                });
            }
            return;
        }

        if (inter.mode === 'resize') {
            const dx = worldPt.x - inter.startWorld.x;
            const dy = worldPt.y - inter.startWorld.y;
            const o = inter.orig;
            let nx = o.x;
            let ny = o.y;
            let nw = o.width;
            let nh = o.height;
            const h = inter.handle;

            if (h.includes('e')) nw = Math.max(o.minW, o.width + dx);
            if (h.includes('s')) nh = Math.max(o.minH, o.height + dy);
            if (h.includes('w')) {
                const candidateW = o.width - dx;
                if (candidateW >= o.minW) {
                    nx = o.x + dx;
                    nw = candidateW;
                }
            }
            if (h.includes('n')) {
                const candidateH = o.height - dy;
                if (candidateH >= o.minH) {
                    ny = o.y + dy;
                    nh = candidateH;
                }
            }

            if (snapEnabled) {
                nx = snapToGrid(nx, GRID_SIZE, true);
                ny = snapToGrid(ny, GRID_SIZE, true);
                nw = Math.max(o.minW, snapToGrid(nw, GRID_SIZE, true));
                nh = Math.max(o.minH, snapToGrid(nh, GRID_SIZE, true));
            }

            const rectPatch = {
                x: Math.round(nx),
                y: Math.round(ny),
                width: Math.round(nw),
                height: Math.round(nh),
            };
            inter.lastRect = rectPatch;
            pendingLiveBoxesRef.current = { [inter.elementId]: rectPatch };
            if (!dragRafRef.current) {
                dragRafRef.current = requestAnimationFrame(() => {
                    dragRafRef.current = null;
                    if (pendingLiveBoxesRef.current) {
                        setLiveBoxes(pendingLiveBoxesRef.current);
                    }
                });
            }
            return;
        }

        if (inter.mode === 'draw_connector') {
            if (inter.style === 'straight' && !inter.fromId) {
                let tx = worldPt.x;
                let ty = worldPt.y;
                if (e.shiftKey && inter.fromPoint) {
                    const dx = tx - inter.fromPoint.x;
                    const dy = ty - inter.fromPoint.y;
                    const angle = Math.atan2(dy, dx);
                    const snappedAngle = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
                    const len = Math.hypot(dx, dy);
                    tx = Math.round(inter.fromPoint.x + Math.cos(snappedAngle) * len);
                    ty = Math.round(inter.fromPoint.y + Math.sin(snappedAngle) * len);
                }
                const nextDraft = {
                    ...inter,
                    toId: null,
                    toAnchor: 'left',
                    toPoint: { x: tx, y: ty },
                };
                interactionRef.current = nextDraft;
                setConnectorDraft(nextDraft);
                return;
            }
            const snapTarget = findNearestAnchor(worldPt.x, worldPt.y, inter.fromId);
            setHoverAnchorHint(snapTarget);
            const nextDraft = {
                ...inter,
                toId: snapTarget?.elementId || null,
                toAnchor: snapTarget?.anchor || 'left',
                toPoint: snapTarget ? snapTarget.point : worldPt,
            };
            interactionRef.current = nextDraft;
            setConnectorDraft(nextDraft);
            return;
        }

        if (inter.mode === 'reattach_connector') {
            const snapTarget = findNearestAnchor(worldPt.x, worldPt.y, inter.excludeId);
            setHoverAnchorHint(snapTarget);
            const patch = inter.whichEnd === 'from'
                ? {
                    fromId: snapTarget?.elementId || null,
                    fromAnchor: snapTarget?.anchor || 'right',
                    fromPoint: snapTarget ? snapTarget.point : worldPt,
                }
                : {
                    toId: snapTarget?.elementId || null,
                    toAnchor: snapTarget?.anchor || 'left',
                    toPoint: snapTarget ? snapTarget.point : worldPt,
                };
            updateElement(inter.connId, patch);
            return;
        }

        if (inter.mode === 'create_box') {
            inter.curX = snapToGrid(worldPt.x, GRID_SIZE, snapEnabled);
            inter.curY = snapToGrid(worldPt.y, GRID_SIZE, snapEnabled);
            const bx = Math.min(inter.startX, inter.curX);
            const by = Math.min(inter.startY, inter.curY);
            const bw = Math.abs(inter.curX - inter.startX);
            const bh = Math.abs(inter.curY - inter.startY);
            setMarqueeRect({ x: bx, y: by, width: bw, height: bh });
        }
    };

    const handlePointerUp = (e) => {
        const inter = interactionRef.current;
        interactionRef.current = null;
        if (dragRafRef.current) {
            cancelAnimationFrame(dragRafRef.current);
            dragRafRef.current = null;
        }
        pendingLiveBoxesRef.current = null;
        setLiveBoxes((cur) => (cur ? null : cur));
        setMarqueeRect(null);
        setSmartGuides([]);

        if (!inter) return;

        if (inter.mode === 'drag_elements' && inter.moved) {
            const worldPt = screenToWorld(e.clientX, e.clientY);
            const dx = inter.lastFinalDx ?? (worldPt.x - inter.startWorld.x);
            const dy = inter.lastFinalDy ?? (worldPt.y - inter.startWorld.y);
            transactElements((yElements) => {
                inter.startPositions.forEach((orig, id) => {
                    const cur = yElements.get(String(id));
                    if (!cur) return;
                    const nx = snapToGrid(orig.x + dx, GRID_SIZE, snapEnabled);
                    const ny = snapToGrid(orig.y + dy, GRID_SIZE, snapEnabled);
                    yElements.set(String(id), { ...cur, x: nx, y: ny });
                });
            });
            return;
        }

        if (inter.mode === 'resize') {
            if (inter.lastRect) {
                const resizedEl = elementsById.get(inter.elementId);
                if (resizedEl?.type === 'notebook') {
                    const sizeField = resizedEl.collapsed === false
                        ? { expandedWidth: inter.lastRect.width, expandedHeight: inter.lastRect.height }
                        : { compactWidth: inter.lastRect.width, compactHeight: inter.lastRect.height };
                    updateElement(inter.elementId, { ...inter.lastRect, ...sizeField });
                } else {
                    updateElement(inter.elementId, inter.lastRect);
                }
            }
            return;
        }

        if (inter.mode === 'draw_path') {
            setPathDraft(null);
            const normBox = normalizePathPointsToBox(inter.points, inter.strokeWidth);
            const pathEl = makeDefaultElement('path', {
                mode: inter.modeKind,
                x: normBox.x,
                y: normBox.y,
                width: normBox.width,
                height: normBox.height,
                baseWidth: normBox.width,
                baseHeight: normBox.height,
                points: normBox.points,
                strokeWidth: inter.strokeWidth,
                color: inter.color,
                zIndex: inter.modeKind === 'highlighter' ? 18 : Date.now(),
            });
            transactElements((yElements) => {
                yElements.set(String(pathEl.id), pathEl);
            });
            return;
        }

        if (inter.mode === 'laser_stroke') {
            if (providerRef.current?.awareness) {
                const pruned = pruneLaserPoints(laserPointsRef.current, Date.now(), 1500);
                providerRef.current.awareness.setLocalStateField('laser', pruned.length > 0 ? { points: pruned.slice(-64), color: '#f43f5e' } : null);
            }
            return;
        }

        if (inter.mode === 'erase') {
            return;
        }

        if (inter.mode === 'reattach_connector') {
            setHoverAnchorHint(null);
            return;
        }

        if (inter.mode === 'draw_connector') {
            setConnectorDraft(null);
            setHoverAnchorHint(null);
            const dist = Math.hypot(
                (inter.toPoint?.x || 0) - (inter.fromPoint?.x || 0),
                (inter.toPoint?.y || 0) - (inter.fromPoint?.y || 0)
            );
            if (dist < 18 && !inter.toId) return;
            const conn = makeDefaultElement('connector', {
                fromId: inter.fromId,
                fromAnchor: inter.fromAnchor,
                fromPoint: inter.fromPoint,
                toId: inter.toId,
                toAnchor: inter.toAnchor,
                toPoint: inter.toPoint,
                style: inter.style || 'curved',
                arrowEnd: 'arrow',
                color: 'zinc',
                zIndex: Date.now(),
            });
            addElement(conn);
            setTool('select');
            return;
        }

        if (inter.mode === 'create_box') {
            const draggedW = Math.abs(inter.curX - inter.startX);
            const draggedH = Math.abs(inter.curY - inter.startY);
            const isClickDrop = draggedW < 24 && draggedH < 24;

            let newEl = null;
            if (inter.tool === 'sticky') {
                const w = isClickDrop ? 220 : Math.max(150, draggedW);
                const h = isClickDrop ? 170 : Math.max(110, draggedH);
                newEl = makeDefaultElement('sticky', {
                    x: isClickDrop ? inter.startX - w / 2 : Math.min(inter.startX, inter.curX),
                    y: isClickDrop ? inter.startY - h / 2 : Math.min(inter.startY, inter.curY),
                    width: w,
                    height: h,
                    color: 'amber',
                    authorEmail: userEmail,
                    zIndex: Date.now(),
                });
            } else if (inter.tool === 'text') {
                const w = isClickDrop ? 280 : Math.max(150, draggedW);
                const h = isClickDrop ? 120 : Math.max(70, draggedH);
                newEl = makeDefaultElement('text', {
                    x: isClickDrop ? inter.startX - w / 2 : Math.min(inter.startX, inter.curX),
                    y: isClickDrop ? inter.startY - h / 2 : Math.min(inter.startY, inter.curY),
                    width: w,
                    height: h,
                    color: 'zinc',
                    variant: 'card',
                    zIndex: Date.now(),
                });
            } else if (inter.tool === 'doc') {
                const w = isClickDrop ? 420 : Math.max(300, draggedW);
                const h = isClickDrop ? 340 : Math.max(220, draggedH);
                newEl = makeDefaultElement('doc', {
                    x: isClickDrop ? inter.startX - w / 2 : Math.min(inter.startX, inter.curX),
                    y: isClickDrop ? inter.startY - h / 2 : Math.min(inter.startY, inter.curY),
                    width: w,
                    height: h,
                    title: 'Carte Document',
                    zIndex: Date.now(),
                });
            } else if (inter.tool === 'notebook') {
                const w = isClickDrop ? 232 : Math.max(165, draggedW);
                const h = isClickDrop ? 108 : Math.max(68, draggedH);
                const startCollapsed = isClickDrop || !(w >= 360 && h >= 240);
                newEl = makeDefaultElement('notebook', {
                    x: isClickDrop ? inter.startX - w / 2 : Math.min(inter.startX, inter.curX),
                    y: isClickDrop ? inter.startY - h / 2 : Math.min(inter.startY, inter.curY),
                    width: w,
                    height: h,
                    collapsed: startCollapsed,
                    title: 'Bloc Carnet',
                    zIndex: Date.now(),
                });
            } else if (inter.tool === 'section') {
                const w = isClickDrop ? 680 : Math.max(260, draggedW);
                const h = isClickDrop ? 88 : Math.max(64, draggedH);
                newEl = makeDefaultElement('section', {
                    x: isClickDrop ? inter.startX - w / 2 : Math.min(inter.startX, inter.curX),
                    y: isClickDrop ? inter.startY - h / 2 : Math.min(inter.startY, inter.curY),
                    width: w,
                    height: h,
                    title: 'Nouvelle Section',
                    zIndex: Date.now(),
                });
            } else if (inter.tool === 'chart') {
                const w = isClickDrop ? 430 : Math.max(300, draggedW);
                const h = isClickDrop ? 300 : Math.max(220, draggedH);
                newEl = makeDefaultElement('chart', {
                    x: isClickDrop ? inter.startX - w / 2 : Math.min(inter.startX, inter.curX),
                    y: isClickDrop ? inter.startY - h / 2 : Math.min(inter.startY, inter.curY),
                    width: w,
                    height: h,
                    zIndex: Date.now(),
                });
            } else if (inter.tool === 'scorecard') {
                const w = isClickDrop ? 560 : Math.max(380, draggedW);
                const h = isClickDrop ? 330 : Math.max(240, draggedH);
                newEl = makeDefaultElement('scorecard', {
                    x: isClickDrop ? inter.startX - w / 2 : Math.min(inter.startX, inter.curX),
                    y: isClickDrop ? inter.startY - h / 2 : Math.min(inter.startY, inter.curY),
                    width: w,
                    height: h,
                    zIndex: Date.now(),
                });
            } else if (inter.tool === 'kpi') {
                const w = isClickDrop ? 270 : Math.max(210, draggedW);
                const h = isClickDrop ? 172 : Math.max(135, draggedH);
                newEl = makeDefaultElement('kpi', {
                    x: isClickDrop ? inter.startX - w / 2 : Math.min(inter.startX, inter.curX),
                    y: isClickDrop ? inter.startY - h / 2 : Math.min(inter.startY, inter.curY),
                    width: w,
                    height: h,
                    zIndex: Date.now(),
                });
            } else if (inter.tool === 'planner_week') {
                const w = isClickDrop ? 760 : Math.max(460, draggedW);
                const h = isClickDrop ? 340 : Math.max(250, draggedH);
                newEl = makeDefaultElement('planner_week', {
                    x: isClickDrop ? inter.startX - w / 2 : Math.min(inter.startX, inter.curX),
                    y: isClickDrop ? inter.startY - h / 2 : Math.min(inter.startY, inter.curY),
                    width: w,
                    height: h,
                    zIndex: Date.now(),
                });
            } else if (inter.tool === 'funnel') {
                const w = isClickDrop ? 450 : Math.max(320, draggedW);
                const h = isClickDrop ? 320 : Math.max(230, draggedH);
                newEl = makeDefaultElement('funnel', {
                    x: isClickDrop ? inter.startX - w / 2 : Math.min(inter.startX, inter.curX),
                    y: isClickDrop ? inter.startY - h / 2 : Math.min(inter.startY, inter.curY),
                    width: w,
                    height: h,
                    zIndex: Date.now(),
                });
            } else if (inter.tool === 'profitability') {
                const w = isClickDrop ? 400 : Math.max(320, draggedW);
                const h = isClickDrop ? 320 : Math.max(250, draggedH);
                newEl = makeDefaultElement('profitability', {
                    x: isClickDrop ? inter.startX - w / 2 : Math.min(inter.startX, inter.curX),
                    y: isClickDrop ? inter.startY - h / 2 : Math.min(inter.startY, inter.curY),
                    width: w,
                    height: h,
                    zIndex: Date.now(),
                });
            } else if (inter.tool === 'moodboard') {
                const w = isClickDrop ? 480 : Math.max(320, draggedW);
                const h = isClickDrop ? 360 : Math.max(240, draggedH);
                newEl = makeDefaultElement('moodboard', {
                    x: isClickDrop ? inter.startX - w / 2 : Math.min(inter.startX, inter.curX),
                    y: isClickDrop ? inter.startY - h / 2 : Math.min(inter.startY, inter.curY),
                    width: w,
                    height: h,
                    zIndex: Date.now(),
                });
            } else if (inter.tool === 'bookmarks') {
                const w = isClickDrop ? 360 : Math.max(260, draggedW);
                const h = isClickDrop ? 300 : Math.max(200, draggedH);
                newEl = makeDefaultElement('bookmarks', {
                    x: isClickDrop ? inter.startX - w / 2 : Math.min(inter.startX, inter.curX),
                    y: isClickDrop ? inter.startY - h / 2 : Math.min(inter.startY, inter.curY),
                    width: w,
                    height: h,
                    zIndex: Date.now(),
                });
            } else if (inter.tool === 'table') {
                const w = isClickDrop ? 480 : Math.max(280, draggedW);
                const h = isClickDrop ? 250 : Math.max(180, draggedH);
                newEl = makeDefaultElement('table', {
                    x: isClickDrop ? inter.startX - w / 2 : Math.min(inter.startX, inter.curX),
                    y: isClickDrop ? inter.startY - h / 2 : Math.min(inter.startY, inter.curY),
                    width: w,
                    height: h,
                    title: 'Tableau',
                    zIndex: Date.now(),
                });
            } else if (inter.tool === 'checklist') {
                const w = isClickDrop ? 290 : Math.max(220, draggedW);
                const h = isClickDrop ? 230 : Math.max(150, draggedH);
                newEl = makeDefaultElement('checklist', {
                    x: isClickDrop ? inter.startX - w / 2 : Math.min(inter.startX, inter.curX),
                    y: isClickDrop ? inter.startY - h / 2 : Math.min(inter.startY, inter.curY),
                    width: w,
                    height: h,
                    title: 'Checklist',
                    zIndex: Date.now(),
                });
            } else if (inter.tool === 'kanban') {
                const w = isClickDrop ? 680 : Math.max(360, draggedW);
                const h = isClickDrop ? 360 : Math.max(240, draggedH);
                newEl = makeDefaultElement('kanban', {
                    x: isClickDrop ? inter.startX - w / 2 : Math.min(inter.startX, inter.curX),
                    y: isClickDrop ? inter.startY - h / 2 : Math.min(inter.startY, inter.curY),
                    width: w,
                    height: h,
                    title: 'Tableau Kanban',
                    zIndex: Date.now(),
                });
            } else if (inter.tool === 'matrix') {
                const w = isClickDrop ? 640 : Math.max(320, draggedW);
                const h = isClickDrop ? 480 : Math.max(210, draggedH);
                newEl = makeDefaultElement('matrix', {
                    x: isClickDrop ? inter.startX - w / 2 : Math.min(inter.startX, inter.curX),
                    y: isClickDrop ? inter.startY - h / 2 : Math.min(inter.startY, inter.curY),
                    width: w,
                    height: h,
                    zIndex: Date.now(),
                });
            } else if (inter.tool === 'timeline') {
                const w = isClickDrop ? 720 : Math.max(460, draggedW);
                const h = isClickDrop ? 280 : Math.max(210, draggedH);
                newEl = makeDefaultElement('timeline', {
                    x: isClickDrop ? inter.startX - w / 2 : Math.min(inter.startX, inter.curX),
                    y: isClickDrop ? inter.startY - h / 2 : Math.min(inter.startY, inter.curY),
                    width: w,
                    height: h,
                    zIndex: Date.now(),
                });
            } else if (inter.tool === 'stamp') {
                const preset = STAMP_PRESETS.find((s) => s.id === selectedStampKind) || STAMP_PRESETS[0];
                const w = 156;
                const h = 48;
                newEl = makeDefaultElement('stamp', {
                    x: inter.startX - w / 2,
                    y: inter.startY - h / 2,
                    width: w,
                    height: h,
                    stampKind: preset.id,
                    label: preset.label,
                    color: preset.color,
                    zIndex: Date.now(),
                });
            } else if (inter.tool === 'comment') {
                newEl = makeDefaultElement('comment', {
                    x: inter.startX - 20,
                    y: inter.startY - 20,
                    authorEmail: userEmail,
                    zIndex: 600,
                });
            } else if (inter.tool === 'portal') {
                const w = isClickDrop ? 260 : Math.max(200, draggedW);
                const h = isClickDrop ? 148 : Math.max(120, draggedH);
                newEl = makeDefaultElement('portal', {
                    x: isClickDrop ? inter.startX - w / 2 : Math.min(inter.startX, inter.curX),
                    y: isClickDrop ? inter.startY - h / 2 : Math.min(inter.startY, inter.curY),
                    width: w,
                    height: h,
                    title: 'Sous-toile',
                    zIndex: Date.now(),
                });
            } else if (inter.tool === 'card') {
                const w = isClickDrop ? 310 : Math.max(230, draggedW);
                const h = isClickDrop ? 200 : Math.max(150, draggedH);
                newEl = makeDefaultElement('card', {
                    x: isClickDrop ? inter.startX - w / 2 : Math.min(inter.startX, inter.curX),
                    y: isClickDrop ? inter.startY - h / 2 : Math.min(inter.startY, inter.curY),
                    width: w,
                    height: h,
                    title: 'Carte Fiche',
                    zIndex: Date.now(),
                });
            } else if (inter.tool === 'mindmap_node') {
                const w = 224;
                const h = 78;
                newEl = makeDefaultElement('mindmap_node', {
                    x: inter.startX - w / 2,
                    y: inter.startY - h / 2,
                    width: w,
                    height: h,
                    text: 'Idée centrale',
                    isRoot: true,
                    color: 'violet',
                    zIndex: Date.now(),
                });
            } else if (inter.tool === 'shape' || inter.tool.startsWith('shape_')) {
                const shapeKind = inter.tool === 'shape' ? selectedShapeKind : inter.tool.replace('shape_', '');
                const w = isClickDrop ? (shapeKind === 'circle' ? 140 : 200) : Math.max(80, draggedW);
                const h = isClickDrop ? (shapeKind === 'circle' ? 140 : 120) : Math.max(60, draggedH);
                newEl = makeDefaultElement('shape', {
                    shapeKind,
                    x: isClickDrop ? inter.startX - w / 2 : Math.min(inter.startX, inter.curX),
                    y: isClickDrop ? inter.startY - h / 2 : Math.min(inter.startY, inter.curY),
                    width: w,
                    height: h,
                    color: 'blue',
                    zIndex: Date.now(),
                });
            } else if (inter.tool === 'frame') {
                const w = isClickDrop ? 640 : Math.max(260, draggedW);
                const h = isClickDrop ? 420 : Math.max(180, draggedH);
                newEl = makeDefaultElement('frame', {
                    x: isClickDrop ? inter.startX - w / 2 : Math.min(inter.startX, inter.curX),
                    y: isClickDrop ? inter.startY - h / 2 : Math.min(inter.startY, inter.curY),
                    width: w,
                    height: h,
                    title: `Zone ${frames.length + 1}`,
                    color: 'zinc',
                    zIndex: 1,
                });
            }

            if (newEl) {
                addElement(newEl);
                setTool('select');
                if (newEl.type === 'comment') {
                    setOpenCommentId(newEl.id);
                    setSelectedIds([newEl.id]);
                    setEditingId(null);
                } else if (['sticky', 'text', 'shape', 'mindmap_node', 'frame', 'section'].includes(newEl.type)) {
                    setEditingId(newEl.id);
                } else {
                    setEditingId(null);
                }
            }
        }
    };

    useEffect(() => {
        pointerHandlersRef.current = { move: handlePointerMove, up: handlePointerUp };
    });

    useEffect(() => {
        actionsRef.current = {
            selectCapture: handleSelectCapture,
            elementPointerDown: handleElementPointerDown,
            contextMenu: handleCanvasContextMenu,
            startResize: handleStartResize,
            startConnector: handleStartConnectorFromAnchor,
            deleteSingle: (id) => deleteSelection([id]),
            enterPortal,
            addMindmapChild: handleAddMindmapChild,
        };
    });

    const stableSelectCapture = useCallback((el) => actionsRef.current.selectCapture?.(el), []);
    const stableElementPointerDown = useCallback((e, el) => actionsRef.current.elementPointerDown?.(e, el), []);
    const stableContextMenu = useCallback((e, el) => actionsRef.current.contextMenu?.(e, el), []);
    const stableStartResize = useCallback((e, el, h) => actionsRef.current.startResize?.(e, el, h), []);
    const stableStartConnector = useCallback((e, el, a) => actionsRef.current.startConnector?.(e, el, a), []);
    const stableDeleteSingle = useCallback((id) => actionsRef.current.deleteSingle?.(id), []);
    const stableEnterPortal = useCallback((portalEl) => actionsRef.current.enterPortal?.(portalEl), []);
    const stableAddMindmapChild = useCallback((parentEl, dir) => actionsRef.current.addMindmapChild?.(parentEl, dir), []);
    const handleCardDoubleClick = useCallback((id) => {
        setSelectedIds([id]);
        setEditingId(id);
    }, []);
    const handleFinishEdit = useCallback(() => setEditingId(null), []);
    const handleToggleCommentOpen = useCallback((cid) => setOpenCommentId((cur) => (cur === cid ? null : cid)), []);
    const handleCloseComment = useCallback(() => setOpenCommentId(null), []);
    const handleSplitPortal = useCallback((portalEl) => setSplitPortal(portalEl), []);
    const handleOpenFocus = useCallback((id) => setFocusedElementId(id), []);

    const handleCanvasContextMenu = (e, targetEl = null) => {
        e.preventDefault();
        e.stopPropagation();
        if (lastRightDragDistRef.current > 6) {
            lastRightDragDistRef.current = 0;
            return;
        }
        lastRightDragDistRef.current = 0;

        if (targetEl && !selectedIds.includes(targetEl.id)) {
            setSelectedIds([targetEl.id]);
        }

        const worldPt = screenToWorld(e.clientX, e.clientY);
        const menuX = Math.min(e.clientX, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 230);
        const menuY = Math.min(e.clientY, (typeof window !== 'undefined' ? window.innerHeight : 800) - 320);

        setContextMenu({
            screenX: Math.max(8, menuX),
            screenY: Math.max(8, menuY),
            worldX: worldPt.x,
            worldY: worldPt.y,
            targetId: targetEl?.id || null,
        });
    };

    // --- FOND GRILLE / POINTS + TEINTE PERSONNALISÉE ---
    const bgCanvasStyle = useMemo(() => {
        const size = Math.max(12, GRID_SIZE * viewport.zoom);
        const ox = ((viewport.x % size) + size) % size;
        const oy = ((viewport.y % size) + size) % size;
        const tintObj = getCanvasTintObj(bgTint);
        const customBg = isDarkTheme ? tintObj.darkBg : tintObj.lightBg;
        const baseColorStyle = customBg ? { backgroundColor: customBg } : {};
        if (bgStyle === 'dots') {
            const dotColor = isDarkTheme ? 'rgba(161, 161, 170, 0.35)' : 'rgba(63, 63, 70, 0.42)';
            return {
                ...baseColorStyle,
                backgroundImage: `radial-gradient(circle, ${dotColor} 1.35px, transparent 1.35px)`,
                backgroundSize: `${size}px ${size}px`,
                backgroundPosition: `${ox}px ${oy}px`,
            };
        }
        if (bgStyle === 'grid') {
            const lineColor = isDarkTheme ? 'rgba(161, 161, 170, 0.14)' : 'rgba(63, 63, 70, 0.22)';
            return {
                ...baseColorStyle,
                backgroundImage:
                    `linear-gradient(to right, ${lineColor} 1px, transparent 1px), linear-gradient(to bottom, ${lineColor} 1px, transparent 1px)`,
                backgroundSize: `${size}px ${size}px`,
                backgroundPosition: `${ox}px ${oy}px`,
            };
        }
        return baseColorStyle;
    }, [bgStyle, bgTint, isDarkTheme, viewport.x, viewport.y, viewport.zoom]);

    const renderElements = useMemo(() => {
        if (!liveBoxes) return elements;
        let changed = false;
        const next = elements.map((el) => {
            const ov = liveBoxes[el.id];
            if (!ov) return el;
            changed = true;
            return { ...el, ...ov };
        });
        return changed ? next : elements;
    }, [elements, liveBoxes]);

    const renderElementsById = useMemo(() => {
        if (!liveBoxes) return elementsById;
        const map = new Map();
        for (const el of renderElements) map.set(el.id, el);
        return map;
    }, [renderElements, elementsById, liveBoxes]);

    const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

    const remoteEditorById = useMemo(() => {
        const map = new Map();
        const curPortal = activePortalId || null;
        for (const p of remotePeers) {
            if (p.editingId && (p.portalId || null) === curPortal) {
                map.set(p.editingId, p);
            }
        }
        return map;
    }, [remotePeers, activePortalId]);

    const portalPeersById = useMemo(() => {
        const map = new Map();
        for (const p of remotePeers) {
            if (p.portalId) {
                const list = map.get(p.portalId);
                if (list) list.push(p);
                else map.set(p.portalId, [p]);
            }
        }
        return map;
    }, [remotePeers]);

    const minimapCursors = useMemo(() => {
        if (remotePeers.length === 0) return EMPTY_PEERS;
        const curPortal = activePortalId || null;
        const out = [];
        for (const p of remotePeers) {
            if (p.cursor && (p.portalId || null) === curPortal) {
                out.push({ clientId: p.clientId, x: p.cursor.x, y: p.cursor.y, color: p.color });
            }
        }
        return out.length > 0 ? out : EMPTY_PEERS;
    }, [remotePeers, activePortalId]);

    const mindmapVisibility = useMemo(() => getMindmapVisibilityState(renderElements), [renderElements]);

    const selectedElements = useMemo(
        () => selectedIds.map((id) => elementsById.get(id)).filter(Boolean),
        [selectedIds, elementsById]
    );
    const selectedBoxElements = useMemo(
        () => selectedElements.filter((e) => e.type !== 'connector' && !e.locked),
        [selectedElements]
    );
    const primarySelected = selectedElements.length === 1 ? selectedElements[0] : null;
    const allSelectedLocked = selectedElements.length > 0 && selectedElements.every((e) => e.locked);

    const connectors = useMemo(
        () => renderElements.filter((e) => {
            if (e.type !== 'connector') return false;
            if (e.fromId && mindmapVisibility.hiddenIds.has(e.fromId)) return false;
            if (e.toId && mindmapVisibility.hiddenIds.has(e.toId)) return false;
            return true;
        }),
        [renderElements, mindmapVisibility]
    );
    const hasResolvedComments = useMemo(
        () => elements.some((e) => e.type === 'comment' && e.resolved),
        [elements]
    );
    const boxElements = useMemo(
        () => renderElements
            .filter((e) => {
                if (e.type === 'connector' || mindmapVisibility.hiddenIds.has(e.id)) return false;
                if (hideResolvedComments && e.type === 'comment' && e.resolved) return false;
                return true;
            })
            .sort((a, b) => (Number(a.zIndex) || 10) - (Number(b.zIndex) || 10)),
        [renderElements, mindmapVisibility, hideResolvedComments]
    );

    const levelSnapshots = useMemo(
        () => snapshots.filter((s) => (s.portalId || null) === (activePortalId || null)),
        [snapshots, activePortalId]
    );

    const focusedElement = useMemo(
        () => (focusedElementId ? elementsById.get(focusedElementId) || null : null),
        [focusedElementId, elementsById]
    );

    useEffect(() => {
        if (focusedElementId && !focusedElement) {
            setFocusedElementId(null);
        }
    }, [focusedElementId, focusedElement]);

    const handleSaveSelectionAsSnippet = (e) => {
        e?.preventDefault();
        if (!canEdit || !onSaveSnippet || selectedElements.length === 0) return;
        const created = onSaveSnippet({
            name: snippetNameDraft,
            selectedElements,
            allElements: elements,
        });
        if (created) {
            setSnippetNameDraft('');
            setTemplateNotice(`Snippet « ${created.name} » enregistré`);
        }
    };

    const handleInsertSnippet = (snippet, worldCenter = null) => {
        if (!canEdit || !snippet) return;
        const pt = worldCenter || getViewportCenterWorld();
        const maxZ = elements.reduce((m, el) => Math.max(m, Number(el.zIndex) || 10), 10);
        const clones = instantiateSnippetAt(snippet, pt, maxZ);
        if (clones.length === 0) return;
        transactElements((yElements) => {
            clones.forEach((c) => yElements.set(String(c.id), c));
        });
        setSelectedIds(clones.map((c) => c.id));
        setShowSnippetsMenu(false);
        setContextMenu(null);
        setTemplateNotice(`Snippet « ${snippet.name} » inséré`);
    };

    const handleAlign = (mode) => {
        const patches = alignElements(selectedBoxElements, mode);
        if (patches.length === 0) return;
        transactElements((yElements) => {
            patches.forEach((p) => {
                const cur = yElements.get(String(p.id));
                if (cur) yElements.set(String(p.id), { ...cur, x: p.x, y: p.y });
            });
        });
    };

    const handleDistribute = (axis) => {
        const patches = distributeElements(selectedBoxElements, axis);
        if (patches.length === 0) return;
        transactElements((yElements) => {
            patches.forEach((p) => {
                const cur = yElements.get(String(p.id));
                if (cur) yElements.set(String(p.id), { ...cur, x: p.x, y: p.y });
            });
        });
    };

    const handleTidyUp = () => {
        const patches = tidyUpElements(selectedBoxElements);
        if (patches.length === 0) return;
        transactElements((yElements) => {
            patches.forEach((p) => {
                const cur = yElements.get(String(p.id));
                if (cur) yElements.set(String(p.id), { ...cur, x: p.x, y: p.y });
            });
        });
        setTemplateNotice(`${patches.length} éléments rangés en grille`);
    };

    const applyPatchToSelection = (patch, overrideIds = null) => {
        if (!canEdit) return;
        const targets = overrideIds ? overrideIds.map((id) => elementsById.get(id)).filter(Boolean) : selectedElements;
        if (targets.length === 0) return;
        transactElements((yElements) => {
            targets.forEach((el) => {
                const cur = yElements.get(String(el.id));
                if (!cur) return;
                yElements.set(String(el.id), { ...cur, ...patch });
            });
        });
    };

    const bringToFrontOrBack = (direction, overrideIds = null) => {
        if (!canEdit) return;
        const targets = overrideIds ? overrideIds.map((id) => elementsById.get(id)).filter(Boolean) : selectedElements;
        if (targets.length === 0) return;
        const nonFrames = elements.filter((e) => e.type !== 'frame');
        const maxZ = nonFrames.reduce((m, e) => Math.max(m, Number(e.zIndex) || 10), 10);
        const minZ = nonFrames.reduce((m, e) => Math.min(m, Number(e.zIndex) || 10), 10);
        applyPatchToSelection({ zIndex: direction === 'front' ? maxZ + 1 : Math.max(2, minZ - 1) }, targets.map((t) => t.id));
    };

    const cursorModeClass = spacePressed || tool === 'hand' || !canEdit
        ? 'cursor-grab active:cursor-grabbing'
        : tool === 'select'
            ? 'cursor-default'
            : 'cursor-crosshair';

    return (
        <div className="relative w-full h-full overflow-hidden bg-zinc-100 dark:bg-[#09090b] select-none">
            {/* BARRE SUPÉRIEURE COMPACTE */}
            {!isBoardFocus && (
                <div className="absolute top-3 left-3 right-3 z-40 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
                {/* Gauche : Retour + Titre + Statut */}
                <div className="flex items-center gap-2 bg-white/95 dark:bg-[#111113]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 rounded-xl px-2.5 py-1.5 shadow-lg pointer-events-auto max-w-full">
                    <button
                        type="button"
                        onClick={async () => {
                            await flushSaveRef.current();
                            onBack?.();
                        }}
                        className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                        title="Retour aux tableaux"
                    >
                        <ArrowLeft size={16} />
                    </button>

                    {isRenamingTitle && isOwner ? (
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                setIsRenamingTitle(false);
                                onRenameBoard?.(titleDraft);
                            }}
                            className="flex items-center gap-1"
                        >
                            <input
                                type="text"
                                autoFocus
                                value={titleDraft}
                                onChange={(e) => setTitleDraft(e.target.value)}
                                className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-[#09090b] border border-zinc-300 dark:border-zinc-700 text-xs font-bold text-zinc-900 dark:text-white outline-none w-44"
                            />
                            <button type="submit" className="p-1 rounded bg-emerald-500 text-white"><Check size={12} /></button>
                        </form>
                    ) : (
                        <button
                            type="button"
                            onClick={() => {
                                if (isOwner) {
                                    setTitleDraft(board?.title || '');
                                    setIsRenamingTitle(true);
                                }
                            }}
                            className={`text-xs sm:text-sm font-bold text-zinc-900 dark:text-white truncate max-w-[160px] sm:max-w-[240px] flex items-center gap-1.5 ${isOwner ? 'hover:underline' : 'cursor-default'}`}
                            title={isOwner ? 'Cliquer pour renommer' : board?.title}
                        >
                            <span className="truncate">{board?.title || 'Atelier'}</span>
                            {isOwner && <Edit3 size={11} className="text-zinc-400 shrink-0" />}
                        </button>
                    )}

                    {portalStack.length > 0 && (
                        <div className="flex items-center gap-1 pl-2 ml-1 border-l border-zinc-200 dark:border-zinc-800 text-[11px] font-mono max-w-[260px] overflow-x-auto">
                            <button
                                type="button"
                                onClick={() => setPortalStack([])}
                                className="text-zinc-500 hover:text-zinc-900 dark:hover:text-white font-bold shrink-0"
                            >
                                Racine
                            </button>
                            {portalStack.map((item, idx) => {
                                const isLast = idx === portalStack.length - 1;
                                return (
                                    <span key={item.portalId} className="flex items-center gap-1 shrink-0">
                                        <span className="text-zinc-400">/</span>
                                        <button
                                            type="button"
                                            disabled={isLast}
                                            onClick={() => setPortalStack((prev) => prev.slice(0, idx + 1))}
                                            className={`truncate max-w-[110px] ${
                                                isLast ? 'font-bold text-zinc-900 dark:text-white' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                            }`}
                                        >
                                            {item.title || 'Sous-toile'}
                                        </button>
                                    </span>
                                );
                            })}
                        </div>
                    )}

                    {!roleCanEdit && (
                        <div className="hidden lg:flex items-center pl-2 ml-1 border-l border-zinc-200 dark:border-zinc-800 text-[10px] font-mono text-zinc-500">
                            <span>LECTURE SEULE</span>
                        </div>
                    )}
                </div>

                {/* Centre / Droite : Zones + Présentation + Versions + Atelier + Chrono + Export + Collaborateurs + Partage */}
                <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
                    {frames.length > 0 && (
                        <div className="relative flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => {
                                    setShowFramesMenu((v) => !v);
                                    setShowExportMenu(false);
                                    setShowTimerMenu(false);
                                    setShowHistoryMenu(false);
                                }}
                                className="px-2.5 py-1.5 rounded-xl bg-white/95 dark:bg-[#111113]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold text-zinc-700 dark:text-zinc-200 flex items-center gap-1.5 shadow-lg hover:border-zinc-400 dark:hover:border-zinc-600"
                            >
                                <Frame size={13} /> Zones ({frames.length}) <ChevronDown size={12} />
                            </button>
                            <button
                                type="button"
                                onClick={() => (presentingIndex !== null ? setPresentingIndex(null) : goToPresentationSlide(0))}
                                className={`px-2.5 py-1.5 rounded-xl backdrop-blur-md border text-xs font-mono font-bold flex items-center gap-1.5 shadow-lg transition-colors ${
                                    presentingIndex !== null
                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white'
                                        : 'bg-white/95 dark:bg-[#111113]/95 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:border-zinc-400 dark:hover:border-zinc-600'
                                }`}
                                title="Mode Présentation par Cadres"
                            >
                                <Presentation size={13} /> {presentingIndex !== null ? 'Quitter' : 'Présenter'}
                            </button>
                            {showFramesMenu && (
                                <div className="absolute left-0 top-full mt-1.5 w-52 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 shadow-2xl p-1.5 z-50 space-y-0.5">
                                    {presentationFrames.map((fr, idx) => (
                                        <button
                                            key={fr.id}
                                            type="button"
                                            onClick={() => jumpToElement(fr)}
                                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-mono text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between gap-2"
                                        >
                                            <span className="truncate">{fr.title || 'Zone sans titre'}</span>
                                            <span className="text-[10px] text-zinc-400 shrink-0">#{idx + 1}</span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* CHRONO ATELIER TEMPS RÉEL */}
                    <div className="relative">
                        <button
                            type="button"
                            onClick={() => {
                                setShowTimerMenu((v) => !v);
                                setShowExportMenu(false);
                                setShowFramesMenu(false);
                            }}
                            className={`px-2.5 py-1.5 rounded-xl backdrop-blur-md border text-xs font-mono font-bold flex items-center gap-1.5 shadow-lg transition-colors ${
                                timerMeta.running && timerTickSec === 0
                                    ? 'bg-rose-500 text-white border-rose-500 animate-pulse'
                                    : timerMeta.running
                                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                                        : 'bg-white/95 dark:bg-[#111113]/95 text-zinc-700 dark:text-zinc-200 border-zinc-200 dark:border-zinc-800'
                            }`}
                            title="Chrono partagé en direct sur ce tableau"
                        >
                            <Timer size={13} />
                            <span>{formatTimerDisplay(timerTickSec)}</span>
                        </button>
                        {showTimerMenu && (
                            <div className="absolute right-0 mt-1.5 w-52 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 shadow-2xl p-3 z-50 space-y-2.5">
                                <div className="flex items-center justify-between text-[10px] font-mono font-bold uppercase text-zinc-500">
                                    <span>Chrono collaboratif</span>
                                    <span className="text-zinc-900 dark:text-white">{formatTimerDisplay(timerTickSec)}</span>
                                </div>
                                {canEdit && (
                                    <>
                                        <div className="grid grid-cols-4 gap-1 text-[10px] font-mono">
                                            {[5, 10, 15, 25].map((m) => (
                                                <button
                                                    key={m}
                                                    type="button"
                                                    onClick={() => updateTimerMeta({ durationSec: m * 60, remainingSec: m * 60, running: false, endTs: null })}
                                                    className="py-1 rounded border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-bold"
                                                >
                                                    {m}m
                                                </button>
                                            ))}
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (timerMeta.running) {
                                                        updateTimerMeta({ ...timerMeta, remainingSec: timerTickSec, running: false, endTs: null });
                                                    } else {
                                                        const base = timerTickSec > 0 ? timerTickSec : (timerMeta.durationSec || 300);
                                                        updateTimerMeta({ ...timerMeta, running: true, endTs: Date.now() + base * 1000, remainingSec: base });
                                                    }
                                                }}
                                                className="flex-1 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black text-xs font-mono font-bold flex items-center justify-center gap-1"
                                            >
                                                {timerMeta.running ? <><Pause size={12} /> Pause</> : <><Play size={12} /> Lancer</>}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => updateTimerMeta({ ...timerMeta, remainingSec: timerMeta.durationSec || 300, running: false, endTs: null })}
                                                className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                                                title="Réinitialiser"
                                            >
                                                <RotateCcw size={13} />
                                            </button>
                                        </div>
                                    </>
                                )}
                            </div>
                        )}
                    </div>

                    {hasResolvedComments && (
                        <button
                            type="button"
                            onClick={() => setHideResolvedComments((v) => !v)}
                            className={`px-2.5 py-1.5 rounded-xl backdrop-blur-md border text-xs font-mono font-bold flex items-center gap-1.5 shadow-lg transition-colors ${
                                hideResolvedComments
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                                    : 'bg-white/95 dark:bg-[#111113]/95 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                            }`}
                            title="Masquer ou afficher les fils de commentaires résolus"
                        >
                            <MessageSquare size={13} /> {hideResolvedComments ? 'Résolus masqués' : 'Commentaires'}
                        </button>
                    )}

                    {/* RECHERCHE TOILE (CTRL+F) & PANNEAU PLAN */}
                    <button
                        type="button"
                        onClick={() => {
                            setShowCanvasSearch((v) => !v);
                            setTimeout(() => searchInputRef.current?.focus(), 20);
                        }}
                        className={`p-1.5 rounded-xl backdrop-blur-md border shadow-lg transition-colors ${
                            showCanvasSearch
                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white'
                                : 'bg-white/95 dark:bg-[#111113]/95 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600'
                        }`}
                        title="Rechercher dans la toile (Ctrl+F)"
                    >
                        <Search size={14} />
                    </button>

                    <button
                        type="button"
                        onClick={() => {
                            setShowLayersPanel((v) => {
                                const next = !v;
                                if (next) setSplitPortal(null);
                                return next;
                            });
                        }}
                        className={`px-2.5 py-1.5 rounded-xl backdrop-blur-md border text-xs font-mono font-bold flex items-center gap-1.5 shadow-lg transition-colors ${
                            showLayersPanel
                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white'
                                : 'bg-white/95 dark:bg-[#111113]/95 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:border-zinc-400 dark:hover:border-zinc-600'
                        }`}
                        title="Plan & calques du tableau"
                    >
                        <Layers size={13} />
                        <span className="hidden xl:inline">Plan</span>
                    </button>

                    {/* HISTORIQUE DES VERSIONS / SNAPSHOTS */}
                    <div className="relative">
                        <button
                            type="button"
                            onClick={() => {
                                setShowHistoryMenu((v) => !v);
                                setShowExportMenu(false);
                                setShowFramesMenu(false);
                                setShowTimerMenu(false);
                                setConfirmRestoreId(null);
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-white/95 dark:bg-[#111113]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold text-zinc-700 dark:text-zinc-200 flex items-center gap-1.5 shadow-lg hover:border-zinc-400 dark:hover:border-zinc-600"
                            title="Points de contrôle & historique des versions"
                        >
                            <History size={13} />
                            <span>Versions{levelSnapshots.length > 0 ? ` (${levelSnapshots.length})` : ''}</span>
                        </button>
                        {showHistoryMenu && (
                            <div className="absolute right-0 mt-1.5 w-72 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 shadow-2xl p-3 z-50 space-y-2.5 text-xs font-mono">
                                <div className="flex items-center justify-between">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                                        Points de contrôle
                                    </span>
                                    <span className="text-[10px] text-zinc-400">{elements.length} élém. actuels</span>
                                </div>

                                {canEdit && (
                                    <form onSubmit={handleCreateSnapshot} className="flex items-center gap-1.5">
                                        <input
                                            type="text"
                                            value={snapshotNameDraft}
                                            onChange={(e) => setSnapshotNameDraft(e.target.value)}
                                            placeholder="Nom du point (ex: Avant tri)..."
                                            className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-900 dark:text-white outline-none"
                                        />
                                        <button
                                            type="submit"
                                            className="px-2 py-1 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black text-[10px] font-bold shrink-0"
                                        >
                                            Figer
                                        </button>
                                    </form>
                                )}

                                <div className="max-h-56 overflow-y-auto custom-scrollbar space-y-1.5">
                                    {levelSnapshots.length === 0 ? (
                                        <p className="text-[11px] text-zinc-400 italic py-2 text-center">
                                            Aucun point enregistré sur ce niveau.
                                        </p>
                                    ) : (
                                        levelSnapshots.map((snap) => {
                                            const diff = computeSnapshotDiff(snap.elements, elements);
                                            const isConfirm = confirmRestoreId === snap.id;
                                            return (
                                                <div
                                                    key={snap.id}
                                                    className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#09090b]/70 space-y-1"
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="font-bold text-[11px] text-zinc-900 dark:text-white truncate">
                                                            {snap.name}
                                                        </span>
                                                        <span className="text-[9px] text-zinc-400 shrink-0">
                                                            {new Date(snap.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                                                        </span>
                                                    </div>
                                                    <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-500">
                                                        <span>
                                                            {snap.count} élém. · +{diff.addedSinceSnap}/-{diff.removedSinceSnap}
                                                        </span>
                                                        {canEdit && (
                                                            <div className="flex items-center gap-1">
                                                                {isConfirm ? (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleRestoreSnapshot(snap)}
                                                                        className="px-2 py-0.5 rounded bg-blue-600 text-white font-bold text-[10px]"
                                                                    >
                                                                        Confirmer ?
                                                                    </button>
                                                                ) : (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setConfirmRestoreId(snap.id)}
                                                                        className="px-1.5 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                                                                    >
                                                                        Restaurer
                                                                    </button>
                                                                )}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleDeleteSnapshot(snap.id)}
                                                                    className="p-0.5 rounded text-zinc-400 hover:text-rose-500"
                                                                    title="Supprimer ce point"
                                                                >
                                                                    <Trash2 size={11} />
                                                                </button>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* RASSEMBLER TOUT LE MONDE ICI */}
                    {canEdit && (
                        <button
                            type="button"
                            onClick={handleGatherAttention}
                            className="px-2.5 py-1.5 rounded-xl bg-white/95 dark:bg-[#111113]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold text-zinc-700 dark:text-zinc-200 hover:border-zinc-400 dark:hover:border-zinc-600 flex items-center gap-1.5 shadow-lg transition-colors"
                            title="Attirer l'attention et rassembler les collaborateurs sur votre vue"
                        >
                            <LocateFixed size={13} className="text-rose-500" />
                            <span className="hidden xl:inline">Rassembler</span>
                        </button>
                    )}

                    {/* MODE ATELIER VERROUILLÉ (PROPRIÉTAIRE UNIQUEMENT) */}
                    {isOwner && (
                        <button
                            type="button"
                            onClick={toggleWorkshopLock}
                            className={`px-2.5 py-1.5 rounded-xl backdrop-blur-md border text-xs font-mono font-bold flex items-center gap-1.5 shadow-lg transition-colors ${
                                workshopLock?.locked
                                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/40'
                                    : 'bg-white/95 dark:bg-[#111113]/95 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:border-zinc-400 dark:hover:border-zinc-600'
                            }`}
                            title={workshopLock?.locked ? 'Déverrouiller la toile pour les invités' : 'Figer la toile pour les invités (curseurs restent actifs)'}
                        >
                            {workshopLock?.locked ? <Lock size={13} /> : <Unlock size={13} />}
                            <span className="hidden xl:inline">{workshopLock?.locked ? 'Atelier verrouillé' : 'Verrouiller'}</span>
                        </button>
                    )}

                    {/* EXPORT SVG / PNG / PDF / JSON */}
                    <div className="relative">
                        <button
                            type="button"
                            onClick={() => {
                                setShowExportMenu((v) => !v);
                                setShowTimerMenu(false);
                                setShowFramesMenu(false);
                                setShowHistoryMenu(false);
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-white/95 dark:bg-[#111113]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold text-zinc-700 dark:text-zinc-200 flex items-center gap-1.5 shadow-lg hover:border-zinc-400 dark:hover:border-zinc-600"
                            title="Exporter ce tableau"
                        >
                            <Download size={13} /> Exporter
                        </button>
                        {showExportMenu && (
                            <div className="absolute right-0 mt-1.5 w-56 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 shadow-2xl p-1.5 z-50 space-y-0.5 text-xs font-mono">
                                <button type="button" onClick={() => handleExportPng()} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800">
                                    Image PNG (2x)
                                </button>
                                <button type="button" onClick={handleExportSvg} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800">
                                    Vectoriel SVG
                                </button>
                                <button
                                    type="button"
                                    disabled={isExportingPdf}
                                    onClick={() => handleExportPdfSlides()}
                                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-1.5 disabled:opacity-40"
                                >
                                    <FileDown size={13} />
                                    {isExportingPdf
                                        ? 'Génération PDF...'
                                        : presentationFrames.length > 0
                                            ? `PDF Slides (${presentationFrames.length} p.)`
                                            : 'Export PDF'}
                                </button>
                                <button type="button" onClick={handleExportJson} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800">
                                    Sauvegarde JSON
                                </button>
                                {onSaveAsTemplate && (
                                    <>
                                        <div className="h-px bg-zinc-200 dark:bg-zinc-800 my-1" />
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setShowExportMenu(false);
                                                const snap = ydocRef.current ? exportBoardSnapshotFromYDoc(ydocRef.current) : null;
                                                onSaveAsTemplate({
                                                    name: board?.title || 'Modèle perso',
                                                    elements: snap?.data?.elements || elements,
                                                    bgStyle: snap?.bg_style || bgStyle,
                                                    portals: snap?.data?.portals || null,
                                                });
                                                setTemplateNotice(`Modèle « ${board?.title || 'Modèle perso'} » enregistré`);
                                            }}
                                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-1.5 font-bold"
                                        >
                                            <BookmarkPlus size={13} /> Enregistrer comme modèle
                                        </button>
                                    </>
                                )}
                            </div>
                        )}
                    </div>

                    {remotePeers.length > 0 && (
                        <div className="flex items-center gap-1 bg-white/95 dark:bg-[#111113]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 rounded-xl px-2 py-1 shadow-lg">
                            {remotePeers.slice(0, 5).map((peer) => {
                                const isFollowing = followClientId === peer.clientId;
                                return (
                                    <button
                                        key={peer.clientId}
                                        type="button"
                                        onClick={() => setFollowClientId(isFollowing ? null : peer.clientId)}
                                        className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold flex items-center gap-1.5 transition-all ${
                                            isFollowing
                                                ? 'bg-blue-500 text-white shadow-sm'
                                                : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200'
                                        }`}
                                        title={isFollowing ? `Ne plus suivre ${peer.name}` : `Suivre ${peer.name} en direct`}
                                    >
                                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: peer.color }} />
                                        <span className="max-w-[70px] truncate">{peer.name}</span>
                                        {isFollowing && <Eye size={10} />}
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    {onToggleBoardFocus && (
                        <button
                            type="button"
                            onClick={() => onToggleBoardFocus(true)}
                            className="px-2.5 py-1.5 rounded-xl bg-white/95 dark:bg-[#111113]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-bold text-zinc-700 dark:text-zinc-200 hover:border-zinc-400 dark:hover:border-zinc-600 flex items-center gap-1.5 shadow-lg transition-colors"
                            title="Mode Focus plein écran (cache la barre latérale et permet d'afficher/masquer les outils)"
                        >
                            <Maximize size={13} />
                            <span className="hidden xl:inline">Focus</span>
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={onOpenShare}
                        className="px-3 py-1.5 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold flex items-center gap-1.5 shadow-lg hover:opacity-90"
                    >
                        <Users size={13} /> Partager {shares.length > 0 && `(${shares.length + 1})`}
                    </button>
                </div>
            </div>
            )}

            {/* CAPSULE & MENU MODE FOCUS TOILE */}
            {isBoardFocus && presentingIndex === null && (
                <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className="absolute top-4 right-5 z-50 flex flex-col items-end gap-2"
                >
                    <div className="flex items-center gap-1 p-1 rounded-full bg-white/88 dark:bg-[#141417]/88 backdrop-blur-xl border border-zinc-200/80 dark:border-zinc-800 shadow-[0_12px_36px_-10px_rgba(0,0,0,0.28)] animate-in fade-in slide-in-from-top-3 duration-300">
                        {canEdit && (
                            <button
                                type="button"
                                onClick={() => setShowFocusTools((v) => !v)}
                                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-mono font-bold transition-all ${
                                    showFocusTools
                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] shadow-sm'
                                        : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100/90 dark:hover:bg-zinc-800/90'
                                }`}
                                title={showFocusTools ? 'Masquer la barre d’outils' : 'Afficher la barre d’outils'}
                            >
                                {showFocusTools ? <Eye size={13} /> : <EyeOff size={13} />}
                                <span>Outils</span>
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={() => setShowFocusMenu((v) => !v)}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono font-bold transition-all ${
                                showFocusMenu
                                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] shadow-sm'
                                    : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100/90 dark:hover:bg-zinc-800/90'
                            }`}
                            title="Actions & affichage"
                        >
                            <SlidersHorizontal size={13} />
                            <span className="hidden sm:inline">Menu</span>
                            <ChevronDown size={13} className={`transition-transform duration-200 ${showFocusMenu ? 'rotate-180' : ''}`} />
                        </button>

                        <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-800 mx-0.5" />

                        <button
                            type="button"
                            onClick={() => onToggleBoardFocus?.(false)}
                            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-mono font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white transition-colors"
                            title="Quitter le mode Focus (réaffiche la barre latérale)"
                        >
                            <Minimize2 size={13} />
                            <span className="hidden sm:inline">Quitter Focus</span>
                        </button>
                    </div>

                    {showFocusMenu && (
                        <div className="w-60 rounded-2xl bg-white/95 dark:bg-[#111113]/95 backdrop-blur-2xl border border-zinc-200/90 dark:border-zinc-800 shadow-[0_24px_64px_-16px_rgba(0,0,0,0.4)] p-2 space-y-1 text-xs font-mono animate-in fade-in slide-in-from-top-2 duration-200">
                            {canEdit && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowFocusTools((v) => !v);
                                        setShowFocusMenu(false);
                                    }}
                                    className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between gap-2 text-zinc-800 dark:text-zinc-100"
                                >
                                    <span className="flex items-center gap-2">
                                        {showFocusTools ? <Eye size={13} /> : <EyeOff size={13} />}
                                        Barre d’outils
                                    </span>
                                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${showFocusTools ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500'}`}>
                                        {showFocusTools ? 'ON' : 'OFF'}
                                    </span>
                                </button>
                            )}

                            <button
                                type="button"
                                onClick={() => {
                                    setShowFocusMinimap((v) => !v);
                                    setShowFocusMenu(false);
                                }}
                                className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between gap-2 text-zinc-800 dark:text-zinc-100"
                            >
                                <span className="flex items-center gap-2">
                                    <Crosshair size={13} /> Minimap
                                </span>
                                <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${showFocusMinimap ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500'}`}>
                                    {showFocusMinimap ? 'ON' : 'OFF'}
                                </span>
                            </button>

                            <div className="h-px bg-zinc-200 dark:bg-zinc-800 my-1" />

                            <button
                                type="button"
                                onClick={() => {
                                    setShowCanvasSearch(true);
                                    setShowFocusMenu(false);
                                    setTimeout(() => searchInputRef.current?.focus(), 20);
                                }}
                                className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2 text-zinc-700 dark:text-zinc-200"
                            >
                                <Search size={13} /> Rechercher (Ctrl+F)
                            </button>

                            <button
                                type="button"
                                onClick={() => {
                                    setShowLayersPanel((v) => !v);
                                    setShowFocusMenu(false);
                                }}
                                className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2 text-zinc-700 dark:text-zinc-200"
                            >
                                <Layers size={13} /> Plan &amp; calques
                            </button>

                            <button
                                type="button"
                                onClick={() => {
                                    fitAllElements();
                                    setShowFocusMenu(false);
                                }}
                                className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2 text-zinc-700 dark:text-zinc-200"
                            >
                                <Maximize2 size={13} /> Ajuster à tout le contenu
                            </button>

                            {presentationFrames.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        goToPresentationSlide(0);
                                        setShowFocusMenu(false);
                                    }}
                                    className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2 text-zinc-700 dark:text-zinc-200"
                                >
                                    <Presentation size={13} /> Présenter par Zones ({presentationFrames.length})
                                </button>
                            )}

                            <div className="h-px bg-zinc-200 dark:bg-zinc-800 my-1" />

                            <button
                                type="button"
                                onClick={() => {
                                    setShowFocusMenu(false);
                                    onOpenShare?.();
                                }}
                                className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2 text-zinc-700 dark:text-zinc-200"
                            >
                                <Users size={13} /> Partager {shares.length > 0 && `(${shares.length + 1})`}
                            </button>

                            <button
                                type="button"
                                onClick={async () => {
                                    setShowFocusMenu(false);
                                    await flushSaveRef.current();
                                    onToggleBoardFocus?.(false);
                                    onBack?.();
                                }}
                                className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2 text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                            >
                                <ArrowLeft size={13} /> Retour aux tableaux
                            </button>
                        </div>
                    )}
                </div>
            )}

            {gatherInvite && (
                <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className="absolute top-[68px] left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-black text-[11px] font-mono font-bold shadow-2xl border border-zinc-700 dark:border-zinc-300 flex items-center gap-2.5"
                >
                    <span className="w-2.5 h-2.5 rounded-full animate-pulse shrink-0" style={{ backgroundColor: gatherInvite.senderColor || '#f43f5e' }} />
                    <span>{gatherInvite.senderName || 'Un collaborateur'} vous appelle sur sa vue</span>
                    <button
                        type="button"
                        onClick={handleAcceptGatherInvite}
                        className="px-2.5 py-0.5 rounded-full bg-rose-500 text-white hover:bg-rose-400 transition-colors"
                    >
                        Rejoindre
                    </button>
                    <button
                        type="button"
                        onClick={() => setGatherInvite(null)}
                        className="opacity-70 hover:opacity-100 px-1"
                        title="Ignorer"
                    >
                        ×
                    </button>
                </div>
            )}

            {!gatherInvite && (followClientId || !canEdit || (workshopLock?.locked && isOwner && selectedElements.length === 0)) && (
                <div className="absolute top-[68px] left-1/2 -translate-x-1/2 z-40 px-3.5 py-1.5 rounded-full bg-zinc-900/95 dark:bg-white/95 text-white dark:text-black text-[11px] font-mono font-bold shadow-xl flex items-center gap-2">
                    {isWorkshopLockedForMe || workshopLock?.locked ? <Lock size={12} /> : <Eye size={12} />}
                    {followClientId
                        ? 'Mode suivi actif · cliquez ou déplacez la toile pour arrêter'
                        : isWorkshopLockedForMe
                            ? 'Atelier verrouillé par l’hôte · lecture et curseurs actifs'
                            : workshopLock?.locked && isOwner
                                ? 'Atelier verrouillé pour les invités · vous gardez le contrôle'
                                : 'Accès Lecteur seul · vous pouvez naviguer et consulter les modifications en direct'}
                </div>
            )}

            {/* INSPECTEUR CONTEXTUEL */}
            {canEdit && selectedElements.length > 0 && showToolsChrome && (
                <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className="absolute top-[68px] left-1/2 -translate-x-1/2 z-40 bg-white/95 dark:bg-[#111113]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-1.5 shadow-xl flex flex-wrap items-center gap-2 max-w-[95vw]"
                >
                    <div className="flex items-center gap-1 pr-2 border-r border-zinc-200 dark:border-zinc-800">
                        {WHITEBOARD_COLORS.map((c) => (
                            <button
                                key={c.id}
                                type="button"
                                onClick={() => applyPatchToSelection({ color: c.id })}
                                className={`w-4 h-4 rounded-full border transition-transform hover:scale-125 ${
                                    primarySelected?.color === c.id ? 'ring-2 ring-zinc-900 dark:ring-white scale-110' : 'border-black/20'
                                }`}
                                style={{ backgroundColor: c.swatch }}
                                title={c.label}
                            />
                        ))}
                    </div>

                    {primarySelected?.type === 'text' && (
                        <div className="flex items-center gap-1 pr-2 border-r border-zinc-200 dark:border-zinc-800 text-[10px] font-mono">
                            {['sm', 'md', 'lg', 'xl'].map((sz) => (
                                <button
                                    key={sz}
                                    type="button"
                                    onClick={() => updateElement(primarySelected.id, { fontSize: sz })}
                                    className={`px-1.5 py-0.5 rounded uppercase ${
                                        (primarySelected.fontSize || 'md') === sz
                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-black font-bold'
                                            : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                    }`}
                                >
                                    {sz}
                                </button>
                            ))}
                            <button
                                type="button"
                                onClick={() => updateElement(primarySelected.id, { variant: primarySelected.variant === 'plain' ? 'card' : 'plain' })}
                                className="ml-1 px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300"
                            >
                                {primarySelected.variant === 'plain' ? 'Transparent' : 'Encadré'}
                            </button>
                            <div className="flex items-center gap-0.5 ml-1">
                                {[
                                    { id: 'left', icon: AlignLeft },
                                    { id: 'center', icon: AlignCenter },
                                    { id: 'right', icon: AlignRight },
                                ].map((al) => {
                                    const Ico = al.icon;
                                    return (
                                        <button
                                            key={al.id}
                                            type="button"
                                            onClick={() => updateElement(primarySelected.id, { align: al.id })}
                                            className={`p-1 rounded ${
                                                (primarySelected.align || 'left') === al.id
                                                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-black'
                                                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                            }`}
                                        >
                                            <Ico size={12} />
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {primarySelected?.type === 'path' && (
                        <div className="flex items-center gap-1 pr-2 border-r border-zinc-200 dark:border-zinc-800 text-[10px] font-mono">
                            {[
                                { w: 2.5, label: 'Fin' },
                                { w: 4.5, label: 'Moyen' },
                                { w: 8, label: 'Épais' },
                            ].map((st) => (
                                <button
                                    key={st.w}
                                    type="button"
                                    onClick={() => updateElement(primarySelected.id, { strokeWidth: primarySelected.mode === 'highlighter' ? st.w * 3.5 : st.w })}
                                    className="px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                >
                                    {st.label}
                                </button>
                            ))}
                            <button
                                type="button"
                                onClick={() => {
                                    const nextMode = primarySelected.mode === 'highlighter' ? 'pen' : 'highlighter';
                                    updateElement(primarySelected.id, { mode: nextMode, strokeWidth: nextMode === 'highlighter' ? 18 : 3.5 });
                                }}
                                className="px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200"
                            >
                                {primarySelected.mode === 'highlighter' ? 'Surligneur' : 'Stylo'}
                            </button>
                        </div>
                    )}

                    {(primarySelected?.type === 'sticky' || primarySelected?.type === 'section') && (
                        <div className="flex items-center gap-1 pr-2 border-r border-zinc-200 dark:border-zinc-800 text-[10px] font-mono">
                            {(primarySelected.type === 'section' ? ['md', 'lg', 'xl'] : ['sm', 'md', 'lg', 'xl']).map((sz) => (
                                <button
                                    key={sz}
                                    type="button"
                                    onClick={() => updateElement(primarySelected.id, { fontSize: sz })}
                                    className={`px-1.5 py-0.5 rounded uppercase ${
                                        (primarySelected.fontSize || (primarySelected.type === 'section' ? 'xl' : 'md')) === sz
                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-black font-bold'
                                            : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                    }`}
                                >
                                    {sz}
                                </button>
                            ))}
                        </div>
                    )}

                    {primarySelected?.type === 'shape' && (
                        <div className="flex flex-wrap items-center gap-1 pr-2 border-r border-zinc-200 dark:border-zinc-800 text-[10px] font-mono">
                            {SHAPE_KINDS.map((sk) => (
                                <button
                                    key={sk.id}
                                    type="button"
                                    onClick={() => updateElement(primarySelected.id, { shapeKind: sk.id })}
                                    className={`px-1.5 py-0.5 rounded ${
                                        (primarySelected.shapeKind || 'rounded') === sk.id
                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-black font-bold'
                                            : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                    }`}
                                >
                                    {sk.label}
                                </button>
                            ))}
                            <div className="w-px h-3.5 bg-zinc-200 dark:bg-zinc-800 mx-0.5" />
                            {[
                                { id: 'soft', label: 'Doux' },
                                { id: 'solid', label: 'Plein' },
                                { id: 'transparent', label: 'Transp.' },
                            ].map((fm) => (
                                <button
                                    key={fm.id}
                                    type="button"
                                    onClick={() => updateElement(primarySelected.id, { fillMode: fm.id })}
                                    className={`px-1.5 py-0.5 rounded ${
                                        (primarySelected.fillMode || 'soft') === fm.id
                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-black font-bold'
                                            : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                    }`}
                                >
                                    {fm.label}
                                </button>
                            ))}
                            <button
                                type="button"
                                onClick={() => updateElement(primarySelected.id, { borderStyle: primarySelected.borderStyle === 'dashed' ? 'solid' : 'dashed' })}
                                className="px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300"
                            >
                                {primarySelected.borderStyle === 'dashed' ? 'Pointillé' : 'Trait'}
                            </button>
                            <div className="w-px h-3.5 bg-zinc-200 dark:bg-zinc-800 mx-0.5" />
                            {['sm', 'md', 'lg', 'xl'].map((sz) => (
                                <button
                                    key={sz}
                                    type="button"
                                    onClick={() => updateElement(primarySelected.id, { fontSize: sz })}
                                    className={`px-1 py-0.5 rounded uppercase ${
                                        (primarySelected.fontSize || 'md') === sz
                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-black font-bold'
                                            : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                    }`}
                                >
                                    {sz}
                                </button>
                            ))}
                        </div>
                    )}

                    {primarySelected?.type === 'stamp' && (
                        <div className="flex items-center gap-1 pr-2 border-r border-zinc-200 dark:border-zinc-800 text-[10px] font-mono">
                            {STAMP_PRESETS.map((st) => (
                                <button
                                    key={st.id}
                                    type="button"
                                    onClick={() => updateElement(primarySelected.id, { stampKind: st.id, label: st.label, color: st.color })}
                                    className={`px-1.5 py-0.5 rounded font-bold ${
                                        primarySelected.stampKind === st.id
                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-black'
                                            : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                    }`}
                                >
                                    {st.label}
                                </button>
                            ))}
                        </div>
                    )}

                    {primarySelected?.type === 'frame' && (
                        <div className="flex items-center gap-1 pr-2 border-r border-zinc-200 dark:border-zinc-800 text-[10px] font-mono">
                            <button
                                type="button"
                                onClick={() => updateElement(primarySelected.id, { magnetic: primarySelected.magnetic === false })}
                                className={`px-2 py-0.5 rounded border font-bold flex items-center gap-1 transition-colors ${
                                    primarySelected.magnetic !== false
                                        ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/40'
                                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                }`}
                                title={primarySelected.magnetic !== false ? 'Contenu lié : déplacer ce cadre entraîne les éléments dedans' : 'Cadre libre : déplacer uniquement le cadre'}
                            >
                                <Magnet size={11} /> {primarySelected.magnetic !== false ? 'Lié' : 'Cadre seul'}
                            </button>
                            <button
                                type="button"
                                onClick={() => handleExportPng(primarySelected, primarySelected.title || 'zone')}
                                className="px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 font-bold flex items-center gap-1"
                                title="Exporter uniquement le contenu de cette zone en PNG"
                            >
                                <Download size={11} /> PNG
                            </button>
                            <button
                                type="button"
                                disabled={isExportingPdf}
                                onClick={() => handleExportPdfSlides(primarySelected, primarySelected.title || 'zone')}
                                className="px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 font-bold flex items-center gap-1 disabled:opacity-40"
                                title="Exporter uniquement cette zone en PDF"
                            >
                                <FileDown size={11} /> PDF
                            </button>
                        </div>
                    )}

                    {primarySelected?.type === 'portal' && (
                        <div className="flex items-center gap-1 pr-2 border-r border-zinc-200 dark:border-zinc-800 text-[10px] font-mono">
                            <button
                                type="button"
                                onClick={() => setSplitPortal(primarySelected)}
                                className="px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 font-bold"
                            >
                                Vue Split
                            </button>
                            <button
                                type="button"
                                onClick={() => enterPortal(primarySelected)}
                                className="px-2 py-0.5 rounded bg-zinc-900 dark:bg-white text-white dark:text-black font-bold"
                            >
                                Entrer
                            </button>
                        </div>
                    )}

                    {primarySelected?.type === 'connector' && (
                        <div className="flex items-center gap-1.5 pr-2 border-r border-zinc-200 dark:border-zinc-800 text-[10px] font-mono">
                            {[
                                { id: 'curved', label: 'Courbe' },
                                { id: 'straight', label: 'Droit' },
                                { id: 'elbow', label: 'Coudé' },
                            ].map((st) => (
                                <button
                                    key={st.id}
                                    type="button"
                                    onClick={() => updateElement(primarySelected.id, { style: st.id })}
                                    className={`px-1.5 py-0.5 rounded ${
                                        (primarySelected.style || 'curved') === st.id
                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-black font-bold'
                                            : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                    }`}
                                >
                                    {st.label}
                                </button>
                            ))}
                            <button
                                type="button"
                                onClick={() => {
                                    const seq = ['arrow', 'both', 'none'];
                                    const next = seq[(seq.indexOf(primarySelected.arrowEnd || 'arrow') + 1) % seq.length];
                                    updateElement(primarySelected.id, { arrowEnd: next });
                                }}
                                className="px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200"
                            >
                                {primarySelected.arrowEnd === 'both' ? '⇄' : primarySelected.arrowEnd === 'none' ? '—' : '→'}
                            </button>
                            <button
                                type="button"
                                onClick={() => updateElement(primarySelected.id, { dashed: !primarySelected.dashed })}
                                className="px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200"
                            >
                                {primarySelected.dashed ? 'Pointillé' : 'Plein'}
                            </button>
                            <input
                                type="text"
                                value={primarySelected.label || ''}
                                onKeyDown={(e) => e.stopPropagation()}
                                onChange={(e) => updateElement(primarySelected.id, { label: e.target.value })}
                                placeholder="Texte lien..."
                                className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-700 text-[11px] text-zinc-900 dark:text-white outline-none w-28"
                            />
                        </div>
                    )}

                    {selectedBoxElements.length >= 2 && (
                        <div className="flex items-center gap-0.5 pr-2 border-r border-zinc-200 dark:border-zinc-800">
                            <button type="button" onClick={() => handleAlign('left')} className="p-1 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800" title="Aligner à gauche"><AlignStartVertical size={13} /></button>
                            <button type="button" onClick={() => handleAlign('center')} className="p-1 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800" title="Centrer horizontalement"><AlignCenterVertical size={13} /></button>
                            <button type="button" onClick={() => handleAlign('right')} className="p-1 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800" title="Aligner à droite"><AlignEndVertical size={13} /></button>
                            <button type="button" onClick={() => handleAlign('top')} className="p-1 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800" title="Aligner en haut"><AlignStartHorizontal size={13} /></button>
                            <button type="button" onClick={() => handleAlign('middle')} className="p-1 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800" title="Centrer verticalement"><AlignCenterHorizontal size={13} /></button>
                            <button type="button" onClick={() => handleAlign('bottom')} className="p-1 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800" title="Aligner en bas"><AlignEndHorizontal size={13} /></button>
                            {selectedBoxElements.length >= 3 && (
                                <>
                                    <button type="button" onClick={() => handleDistribute('x')} className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800" title="Espacer horizontalement">H</button>
                                    <button type="button" onClick={() => handleDistribute('y')} className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800" title="Espacer verticalement">V</button>
                                </>
                            )}
                            <button
                                type="button"
                                onClick={handleTidyUp}
                                className="px-2 py-0.5 rounded text-[10px] font-mono font-bold text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 flex items-center gap-1 ml-0.5"
                                title="Ranger proprement la sélection en grille (Tidy Up)"
                            >
                                <LayoutGrid size={11} /> Ranger
                            </button>
                        </div>
                    )}

                    {primarySelected?.type === 'notebook' && (
                        <div className="flex items-center gap-1 pr-2 border-r border-zinc-200 dark:border-zinc-800 text-[10px] font-mono">
                            <button
                                type="button"
                                onClick={() => {
                                    const unfold = primarySelected.collapsed !== false;
                                    if (unfold) {
                                        updateElement(primarySelected.id, {
                                            collapsed: false,
                                            compactWidth: Math.max(165, Number(primarySelected.width || primarySelected.compactWidth || 232)),
                                            compactHeight: Math.max(68, Number(primarySelected.height || primarySelected.compactHeight || 108)),
                                            width: Math.max(360, Number(primarySelected.expandedWidth || 580)),
                                            height: Math.max(260, Number(primarySelected.expandedHeight || 480)),
                                        });
                                    } else {
                                        updateElement(primarySelected.id, {
                                            collapsed: true,
                                            expandedWidth: Math.max(360, Number(primarySelected.width || primarySelected.expandedWidth || 580)),
                                            expandedHeight: Math.max(260, Number(primarySelected.height || primarySelected.expandedHeight || 480)),
                                            width: Math.max(165, Number(primarySelected.compactWidth || 232)),
                                            height: Math.max(68, Number(primarySelected.compactHeight || 108)),
                                        });
                                    }
                                }}
                                className="px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 font-bold flex items-center gap-1"
                            >
                                {primarySelected.collapsed !== false ? <ChevronDown size={11} /> : <ChevronUp size={11} />}
                                {primarySelected.collapsed !== false ? 'Déplier' : 'Replier'}
                            </button>
                        </div>
                    )}

                    <div className="flex items-center gap-1">
                        {primarySelected && FOCUSABLE_TOOL_TYPES.has(primarySelected.type) && (
                            <button
                                type="button"
                                onClick={() => setFocusedElementId(primarySelected.id)}
                                className="px-2 py-1 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black text-[10px] font-mono font-bold flex items-center gap-1 hover:opacity-90"
                                title="Ouvrir en Mode Focus"
                            >
                                <Maximize2 size={11} /> Focus
                            </button>
                        )}
                        {onSaveSnippet && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSnippetNameDraft(primarySelected?.title || '');
                                    setShowSnippetsMenu(true);
                                }}
                                className="px-2 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-1 text-[10px] font-mono font-bold"
                                title="Enregistrer cette sélection comme bloc réutilisable (Snippet)"
                            >
                                <PackagePlus size={11} /> Snippet+
                            </button>
                        )}
                        <button type="button" onClick={() => bringToFrontOrBack('front')} className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800" title="Premier plan"><ArrowUpToLine size={13} /></button>
                        <button type="button" onClick={() => bringToFrontOrBack('back')} className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800" title="Arrière-plan"><ArrowDownToLine size={13} /></button>
                        <button type="button" onClick={() => applyPatchToSelection({ locked: !allSelectedLocked })} className={`p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 ${allSelectedLocked ? 'text-amber-500' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`} title={allSelectedLocked ? 'Déverrouiller' : 'Verrouiller'}>{allSelectedLocked ? <Lock size={13} /> : <Unlock size={13} />}</button>
                        <button type="button" onClick={() => duplicateSelection()} className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800" title="Dupliquer (Ctrl+D)"><Copy size={13} /></button>
                        <button type="button" onClick={() => deleteSelection()} disabled={allSelectedLocked} className="px-2 py-1 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 disabled:opacity-30 flex items-center gap-1 text-[10px] font-mono font-bold" title="Supprimer (Suppr)"><Trash2 size={13} /> Suppr</button>
                    </div>
                </div>
            )}

            {/* TOILE INFINIE PRINCIPALE */}
            <div
                ref={containerRef}
                onWheel={handleWheel}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onDragOver={(e) => {
                    if (canEdit && e.dataTransfer?.types?.includes('Files')) {
                        e.preventDefault();
                    }
                }}
                onDrop={async (e) => {
                    if (!canEdit) return;
                    const file = Array.from(e.dataTransfer?.files || []).find((f) => f.type?.startsWith('image/'));
                    if (!file) return;
                    e.preventDefault();
                    const worldPt = screenToWorld(e.clientX, e.clientY);
                    try {
                        const compressed = await compressImageFileToDataUrl(file);
                        placeMediaElement('image', { ...compressed, caption: file.name.replace(/\.[^/.]+$/, '') }, worldPt);
                    } catch (err) {
                        console.warn('Drop image ignore:', err);
                    }
                }}
                onContextMenu={(e) => handleCanvasContextMenu(e, null)}
                style={bgCanvasStyle}
                className={`w-full h-full relative overflow-hidden touch-none ${cursorModeClass}`}
            >
                <div
                    style={{
                        transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
                        transformOrigin: '0 0',
                    }}
                    className="absolute top-0 left-0 w-0 h-0 overflow-visible"
                >
                    {boxElements.map((el) => {
                        const remoteEditor = remoteEditorById.get(el.id) || null;
                        const isSelected = selectedIdSet.has(el.id);
                        const hasKids = el.type === 'mindmap_node' && (mindmapVisibility.childrenByParent.get(el.id)?.length || 0) > 0;
                        const collapsedCount = el.type === 'mindmap_node' ? (mindmapVisibility.collapsedCounts.get(el.id) || 0) : 0;
                        const needsTables = el.type === 'chart' || el.type === 'kpi' || el.type === 'profitability';
                        return (
                            <WhiteboardElementCard
                                key={el.id}
                                el={el}
                                allElements={needsTables ? tableElements : EMPTY_ELEMENTS}
                                isSelected={isSelected}
                                isSearchHighlight={searchHighlightId === el.id}
                                isFramePassThrough={el.type === 'frame' && (Boolean(el.locked) || (tool !== 'select' && tool !== 'hand'))}
                                allowFrameHeader={el.type === 'frame' && tool === 'select'}
                                isEditing={editingId === el.id}
                                canEdit={canEdit}
                                showAnchors={tool === 'connector' || Boolean(connectorDraft) || hoverAnchorHint?.elementId === el.id || (el.type !== 'mindmap_node' && el.type !== 'comment' && isSelected)}
                                highlightedAnchor={hoverAnchorHint?.elementId === el.id ? hoverAnchorHint.anchor : null}
                                currentUserEmail={userEmail}
                                remoteEditor={remoteEditor}
                                mindmapHasChildren={hasKids}
                                mindmapCollapsedCount={collapsedCount}
                                onSelectCapture={stableSelectCapture}
                                onPointerDown={stableElementPointerDown}
                                onContextMenu={stableContextMenu}
                                onDoubleClick={handleCardDoubleClick}
                                onStartResize={stableStartResize}
                                onStartConnector={stableStartConnector}
                                onUpdateElement={updateElement}
                                onDeleteElement={stableDeleteSingle}
                                onFinishEdit={handleFinishEdit}
                                isCommentOpen={openCommentId === el.id}
                                onToggleCommentOpen={handleToggleCommentOpen}
                                onCloseComment={handleCloseComment}
                                portalItemCount={el.type === 'portal' ? (portalCounts[el.portalId] || 0) : 0}
                                portalActivePeers={(el.type === 'portal' && portalPeersById.get(el.portalId)) || EMPTY_PEERS}
                                onOpenPortal={stableEnterPortal}
                                onSplitPortal={handleSplitPortal}
                                onOpenFocus={handleOpenFocus}
                                onAddMindmapChild={stableAddMindmapChild}
                                onToggleMindmapCollapse={handleToggleMindmapCollapse}
                            />
                        );
                    })}

                    <svg className="absolute top-0 left-0 overflow-visible pointer-events-none" style={{ zIndex: 450 }}>
                        <defs>
                            {WHITEBOARD_COLORS.map((c) => (
                                <marker
                                    key={`arrow-end-${c.id}`}
                                    id={`wb-arrow-end-${c.id}`}
                                    markerWidth="10"
                                    markerHeight="8"
                                    refX="8.5"
                                    refY="4"
                                    orient="auto"
                                >
                                    <path d="M0,0.8 L9,4 L0,7.2 L2,4 z" fill={c.swatch} />
                                </marker>
                            ))}
                            {WHITEBOARD_COLORS.map((c) => (
                                <marker
                                    key={`arrow-start-${c.id}`}
                                    id={`wb-arrow-start-${c.id}`}
                                    markerWidth="10"
                                    markerHeight="8"
                                    refX="1.5"
                                    refY="4"
                                    orient="auto"
                                >
                                    <path d="M10,0.8 L1,4 L10,7.2 L8,4 z" fill={c.swatch} />
                                </marker>
                            ))}
                            <marker id="wb-arrow-draft" markerWidth="10" markerHeight="8" refX="8.5" refY="4" orient="auto">
                                <path d="M0,0.8 L9,4 L0,7.2 L2,4 z" fill="#3b82f6" />
                            </marker>
                        </defs>

                        {connectors.map((conn) => {
                            const { p1, p2, a1, a2 } = getConnectorEndpoints(conn, renderElementsById);
                            const { d, labelPos } = buildConnectorSvgPath(p1, a1, p2, a2, conn.style || 'curved');
                            const c = getWhiteboardColor(conn.color);
                            const isSel = selectedIds.includes(conn.id);
                            const arrowMode = conn.arrowEnd || 'arrow';

                            return (
                                <g key={conn.id} className="pointer-events-auto">
                                    <path
                                        d={d}
                                        fill="none"
                                        stroke="transparent"
                                        strokeWidth={16}
                                        className="cursor-pointer"
                                        onPointerDown={(e) => {
                                            if (e.button !== 0 || spacePressed || tool === 'hand') return;
                                            e.stopPropagation();
                                            setContextMenu(null);
                                            setEditingId(null);
                                            setSelectedIds([conn.id]);
                                        }}
                                        onDoubleClick={(e) => {
                                            if (!canEdit || conn.locked) return;
                                            e.stopPropagation();
                                            setSelectedIds([conn.id]);
                                            setEditingConnectorId(conn.id);
                                        }}
                                        onContextMenu={(e) => handleCanvasContextMenu(e, conn)}
                                    />
                                    {isSel && (
                                        <path d={d} fill="none" stroke="#3b82f6" strokeOpacity={0.35} strokeWidth={8} strokeLinecap="round" />
                                    )}
                                    <path
                                        d={d}
                                        fill="none"
                                        stroke={isSel ? '#3b82f6' : c.swatch}
                                        strokeWidth={2.5}
                                        strokeDasharray={conn.dashed ? '7 6' : undefined}
                                        strokeLinecap="round"
                                        markerEnd={arrowMode === 'arrow' || arrowMode === 'both' ? `url(#wb-arrow-end-${c.id})` : undefined}
                                        markerStart={arrowMode === 'both' ? `url(#wb-arrow-start-${c.id})` : undefined}
                                    />
                                    {isSel && canEdit && !conn.locked && (
                                        <>
                                            <circle
                                                cx={p1.x}
                                                cy={p1.y}
                                                r={6}
                                                fill="#ffffff"
                                                stroke="#3b82f6"
                                                strokeWidth={2.5}
                                                className="cursor-grab active:cursor-grabbing"
                                                onPointerDown={(e) => handleStartReattachConnector(e, conn, 'from')}
                                            />
                                            <circle
                                                cx={p2.x}
                                                cy={p2.y}
                                                r={6}
                                                fill="#ffffff"
                                                stroke="#3b82f6"
                                                strokeWidth={2.5}
                                                className="cursor-grab active:cursor-grabbing"
                                                onPointerDown={(e) => handleStartReattachConnector(e, conn, 'to')}
                                            />
                                        </>
                                    )}
                                    {editingConnectorId === conn.id && canEdit && !conn.locked ? (
                                        <foreignObject x={labelPos.x - 95} y={labelPos.y - 18} width={190} height={36} className="overflow-visible">
                                            <div className="w-full h-full flex items-center justify-center" onPointerDown={(e) => e.stopPropagation()}>
                                                <input
                                                    type="text"
                                                    autoFocus
                                                    value={conn.label || ''}
                                                    onChange={(e) => updateElement(conn.id, { label: e.target.value })}
                                                    onBlur={() => setEditingConnectorId(null)}
                                                    onKeyDown={(e) => {
                                                        e.stopPropagation();
                                                        if (e.key === 'Enter' || e.key === 'Escape') setEditingConnectorId(null);
                                                    }}
                                                    placeholder="Étiquette du lien..."
                                                    className="w-40 px-2.5 py-1 rounded-lg bg-white dark:bg-[#141417] border-2 border-blue-500 text-[11px] font-mono font-semibold text-zinc-900 dark:text-white text-center shadow-lg outline-none"
                                                />
                                            </div>
                                        </foreignObject>
                                    ) : conn.label ? (
                                        <foreignObject x={labelPos.x - 90} y={labelPos.y - 16} width={180} height={32} className="overflow-visible">
                                            <div
                                                className="w-full h-full flex items-center justify-center"
                                                onDoubleClick={(e) => {
                                                    if (!canEdit || conn.locked) return;
                                                    e.stopPropagation();
                                                    setSelectedIds([conn.id]);
                                                    setEditingConnectorId(conn.id);
                                                }}
                                            >
                                                <span className="px-2 py-0.5 rounded-md bg-white dark:bg-[#141417] border border-zinc-300 dark:border-zinc-700 text-[11px] font-mono font-semibold text-zinc-800 dark:text-zinc-200 shadow-sm truncate max-w-[170px] cursor-text">
                                                    {conn.label}
                                                </span>
                                            </div>
                                        </foreignObject>
                                    ) : (isSel && canEdit && !conn.locked) ? (
                                        <foreignObject x={labelPos.x - 56} y={labelPos.y - 15} width={112} height={30} className="overflow-visible">
                                            <div className="w-full h-full flex items-center justify-center">
                                                <button
                                                    type="button"
                                                    onPointerDown={(e) => e.stopPropagation()}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setEditingConnectorId(conn.id);
                                                    }}
                                                    className="px-2 py-0.5 rounded-full bg-white/95 dark:bg-[#141417]/95 border border-zinc-300 dark:border-zinc-700 text-[10px] font-mono text-zinc-500 hover:text-zinc-900 dark:hover:text-white shadow-sm"
                                                >
                                                    + Étiquette
                                                </button>
                                            </div>
                                        </foreignObject>
                                    ) : null}
                                </g>
                            );
                        })}

                        {connectorDraft && (() => {
                            const { d } = buildConnectorSvgPath(
                                connectorDraft.fromPoint,
                                connectorDraft.fromAnchor,
                                connectorDraft.toPoint,
                                connectorDraft.toAnchor,
                                connectorDraft.style || 'curved'
                            );
                            return (
                                <path
                                    d={d}
                                    fill="none"
                                    stroke="#3b82f6"
                                    strokeWidth={2.5}
                                    strokeDasharray="5 4"
                                    markerEnd="url(#wb-arrow-draft)"
                                />
                            );
                        })()}

                        {smartGuides.map((g, idx) => {
                            const sw = 1.5 / Math.max(0.45, viewport.zoom);
                            return g.axis === 'x' ? (
                                <line
                                    key={`sg_x_${idx}_${g.pos}`}
                                    x1={g.pos}
                                    y1={g.start}
                                    x2={g.pos}
                                    y2={g.end}
                                    stroke="#ec4899"
                                    strokeWidth={sw}
                                    strokeDasharray="4 3"
                                />
                            ) : (
                                <line
                                    key={`sg_y_${idx}_${g.pos}`}
                                    x1={g.start}
                                    y1={g.pos}
                                    x2={g.end}
                                    y2={g.pos}
                                    stroke="#ec4899"
                                    strokeWidth={sw}
                                    strokeDasharray="4 3"
                                />
                            );
                        })}

                        {pathDraft && (() => {
                            const d = pointsToSmoothSvgPath(pathDraft.points);
                            const c = getWhiteboardColor(pathDraft.color);
                            const isHi = pathDraft.modeKind === 'highlighter';
                            return (
                                <path
                                    d={d}
                                    fill="none"
                                    stroke={c.swatch}
                                    strokeOpacity={isHi ? 0.38 : 1}
                                    strokeWidth={pathDraft.strokeWidth || 3.5}
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                />
                            );
                        })()}

                        {tool === 'eraser' && eraserCursor && (
                            <circle
                                cx={eraserCursor.x}
                                cy={eraserCursor.y}
                                r={14 / Math.max(0.35, viewport.zoom)}
                                fill="rgba(244, 63, 94, 0.12)"
                                stroke="#f43f5e"
                                strokeWidth={1.5 / Math.max(0.35, viewport.zoom)}
                            />
                        )}

                        {tool === 'laser' && laserCursor && (
                            <g>
                                <circle
                                    cx={laserCursor.x}
                                    cy={laserCursor.y}
                                    r={10 / Math.max(0.45, viewport.zoom)}
                                    fill="rgba(244, 63, 94, 0.2)"
                                />
                                <circle
                                    cx={laserCursor.x}
                                    cy={laserCursor.y}
                                    r={4 / Math.max(0.45, viewport.zoom)}
                                    fill="#f43f5e"
                                />
                            </g>
                        )}

                        {[
                            { id: 'local', color: '#f43f5e', points: laserPoints },
                            ...remotePeers
                                .filter((p) => (p.portalId || null) === (activePortalId || null) && Array.isArray(p.laser?.points) && p.laser.points.length > 0)
                                .map((p) => ({
                                    id: `peer_${p.clientId}`,
                                    color: p.laser?.color || '#f43f5e',
                                    points: pruneLaserPoints(p.laser.points, laserNowTs, 1500),
                                })),
                        ].map((stream) => {
                            if (!stream.points || stream.points.length === 0) return null;
                            const zScale = 1 / Math.max(0.45, viewport.zoom);
                            const tip = stream.points[stream.points.length - 1];
                            return (
                                <g key={`laser_${stream.id}`}>
                                    {stream.points.slice(1).map((pt, idx) => {
                                        const prevPt = stream.points[idx];
                                        const life = Math.max(0, Math.min(1, 1 - (laserNowTs - pt.t) / 1500));
                                        if (life <= 0.02) return null;
                                        return (
                                            <line
                                                key={`${stream.id}_${idx}_${pt.t}`}
                                                x1={prevPt.x}
                                                y1={prevPt.y}
                                                x2={pt.x}
                                                y2={pt.y}
                                                stroke={stream.color}
                                                strokeOpacity={life * 0.92}
                                                strokeWidth={(1.8 + 4.5 * life) * zScale}
                                                strokeLinecap="round"
                                            />
                                        );
                                    })}
                                    <circle
                                        cx={tip.x}
                                        cy={tip.y}
                                        r={8 * zScale}
                                        fill={stream.color}
                                        fillOpacity={0.28}
                                    />
                                    <circle
                                        cx={tip.x}
                                        cy={tip.y}
                                        r={3.5 * zScale}
                                        fill={stream.color}
                                    />
                                </g>
                            );
                        })}

                        {gatherPulse && (gatherPulse.portalId || null) === (activePortalId || null) && (
                            <g>
                                <circle
                                    cx={gatherPulse.x}
                                    cy={gatherPulse.y}
                                    r={54 / Math.max(0.45, viewport.zoom)}
                                    fill={gatherPulse.color || '#f43f5e'}
                                    fillOpacity={0.14}
                                    stroke={gatherPulse.color || '#f43f5e'}
                                    strokeWidth={2.5 / Math.max(0.45, viewport.zoom)}
                                    strokeDasharray="6 4"
                                />
                                <circle
                                    cx={gatherPulse.x}
                                    cy={gatherPulse.y}
                                    r={18 / Math.max(0.45, viewport.zoom)}
                                    fill="none"
                                    stroke={gatherPulse.color || '#f43f5e'}
                                    strokeWidth={2 / Math.max(0.45, viewport.zoom)}
                                />
                                <circle
                                    cx={gatherPulse.x}
                                    cy={gatherPulse.y}
                                    r={5 / Math.max(0.45, viewport.zoom)}
                                    fill={gatherPulse.color || '#f43f5e'}
                                />
                            </g>
                        )}
                    </svg>

                    {marqueeRect && (
                        <div
                            style={{
                                position: 'absolute',
                                left: marqueeRect.x,
                                top: marqueeRect.y,
                                width: marqueeRect.width,
                                height: marqueeRect.height,
                                zIndex: 900,
                            }}
                            className="border-2 border-blue-500 bg-blue-500/10 rounded-lg pointer-events-none"
                        />
                    )}

                    {remotePeers.map((peer) => {
                        if (!peer.cursor || (peer.portalId || null) !== (activePortalId || null)) return null;
                        return (
                            <div
                                key={peer.clientId}
                                style={{
                                    position: 'absolute',
                                    left: peer.cursor.x,
                                    top: peer.cursor.y,
                                    zIndex: 999,
                                    transform: `scale(${1 / Math.max(0.45, viewport.zoom)})`,
                                    transformOrigin: 'top left',
                                }}
                                className="pointer-events-none transition-all duration-75"
                            >
                                <svg width="20" height="20" viewBox="0 0 24 24" className="drop-shadow-md">
                                    <path
                                        d="M4 3L20 11L12.5 13.5L10 21L4 3Z"
                                        fill={peer.color}
                                        stroke="#ffffff"
                                        strokeWidth="1.8"
                                        strokeLinejoin="round"
                                    />
                                </svg>
                                <div
                                    className="ml-3.5 -mt-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold text-white shadow-md whitespace-nowrap"
                                    style={{ backgroundColor: peer.color }}
                                >
                                    {peer.name}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* MENU CONTEXTUEL CLIC DROIT */}
            {contextMenu && (
                <div
                    onPointerDown={(e) => e.stopPropagation()}
                    style={{ left: contextMenu.screenX, top: contextMenu.screenY }}
                    className="fixed z-[110] w-56 rounded-xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 shadow-2xl p-1.5 text-xs font-mono space-y-0.5"
                >
                    {contextMenu.targetId && canEdit ? (
                        <>
                            {(() => {
                                const targetEl = elementsById.get(contextMenu.targetId);
                                if (!targetEl || !FOCUSABLE_TOOL_TYPES.has(targetEl.type)) return null;
                                return (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setFocusedElementId(targetEl.id);
                                            setContextMenu(null);
                                        }}
                                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-900 dark:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2 font-bold"
                                    >
                                        <Maximize2 size={13} /> Mode Focus
                                    </button>
                                );
                            })()}
                            {(() => {
                                const targetEl = elementsById.get(contextMenu.targetId);
                                if (!targetEl || targetEl.type !== 'frame') return null;
                                return (
                                    <>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                handleExportPng(targetEl, targetEl.title || 'zone');
                                                setContextMenu(null);
                                            }}
                                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
                                        >
                                            <Download size={13} /> Exporter Zone PNG
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                handleExportPdfSlides(targetEl, targetEl.title || 'zone');
                                                setContextMenu(null);
                                            }}
                                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
                                        >
                                            <FileDown size={13} /> Exporter Zone PDF
                                        </button>
                                    </>
                                );
                            })()}
                            {onSaveSnippet && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        const created = onSaveSnippet({
                                            name: elementsById.get(contextMenu.targetId)?.title || '',
                                            selectedElements,
                                            allElements: elements,
                                        });
                                        if (created) setTemplateNotice(`Snippet « ${created.name} » enregistré`);
                                        setContextMenu(null);
                                    }}
                                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
                                >
                                    <PackagePlus size={13} /> Enregistrer en Snippet
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => {
                                    duplicateSelection();
                                    setContextMenu(null);
                                }}
                                className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
                            >
                                <Copy size={13} /> Dupliquer (Ctrl+D)
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    copySelectionToClipboard(false);
                                    setContextMenu(null);
                                }}
                                className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
                            >
                                <Clipboard size={13} /> Copier (Ctrl+C)
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    copySelectionToClipboard(true);
                                    setContextMenu(null);
                                }}
                                className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
                            >
                                <Scissors size={13} /> Couper (Ctrl+X)
                            </button>
                            <div className="h-px bg-zinc-200 dark:bg-zinc-800 my-1" />
                            <button
                                type="button"
                                onClick={() => {
                                    bringToFrontOrBack('front');
                                    setContextMenu(null);
                                }}
                                className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
                            >
                                <ArrowUpToLine size={13} /> Premier plan
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    bringToFrontOrBack('back');
                                    setContextMenu(null);
                                }}
                                className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
                            >
                                <ArrowDownToLine size={13} /> Arrière-plan
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    applyPatchToSelection({ locked: !allSelectedLocked });
                                    setContextMenu(null);
                                }}
                                className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
                            >
                                {allSelectedLocked ? <Unlock size={13} /> : <Lock size={13} />}
                                {allSelectedLocked ? 'Déverrouiller' : 'Verrouiller'}
                            </button>
                            <div className="h-px bg-zinc-200 dark:bg-zinc-800 my-1" />
                            <button
                                type="button"
                                disabled={allSelectedLocked}
                                onClick={() => {
                                    deleteSelection();
                                    setContextMenu(null);
                                }}
                                className="w-full text-left px-2.5 py-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 flex items-center gap-2 disabled:opacity-40"
                            >
                                <Trash2 size={13} /> Supprimer
                            </button>
                        </>
                    ) : (
                        <>
                            {canEdit && (
                                <>
                                    <div className="px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-zinc-400">
                                        Ajouter ici
                                    </div>
                                    <button type="button" onClick={() => { quickCreateAt('sticky', { x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2">
                                        <StickyNote size={13} /> Post-it
                                    </button>
                                    <button type="button" onClick={() => { quickCreateAt('text', { x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2">
                                        <Type size={13} /> Bloc Texte
                                    </button>
                                    <button type="button" onClick={() => { quickCreateAt('doc', { x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2">
                                        <FileText size={13} /> Carte Document
                                    </button>
                                    <button type="button" onClick={() => { quickCreateAt('notebook', { x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2">
                                        <BookOpen size={13} /> Bloc Carnet dépliable
                                    </button>
                                    <button type="button" onClick={() => { quickCreateAt('section', { x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2">
                                        <Heading1 size={13} /> Bandeau Section
                                    </button>
                                    <button type="button" onClick={() => { quickCreateAt('table', { x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2">
                                        <Table2 size={13} /> Tableau
                                    </button>
                                    <button type="button" onClick={() => { quickCreateAt('chart', { x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2">
                                        <BarChart3 size={13} /> Graphique Visuel
                                    </button>
                                    <button type="button" onClick={() => { quickCreateAt('scorecard', { x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2">
                                        <Scale size={13} /> Comparatif Pondéré
                                    </button>
                                    <button type="button" onClick={() => { quickCreateAt('kpi', { x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2">
                                        <Gauge size={13} /> Indicateur KPI
                                    </button>
                                    <button type="button" onClick={() => { quickCreateAt('funnel', { x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2">
                                        <Filter size={13} /> Tunnel Conversion
                                    </button>
                                    <button type="button" onClick={() => { quickCreateAt('profitability', { x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2">
                                        <Calculator size={13} /> Rentabilité / Seuil
                                    </button>
                                    <button type="button" onClick={() => { quickCreateAt('planner_week', { x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2">
                                        <CalendarDays size={13} /> Planning Semaine
                                    </button>
                                    <button type="button" onClick={() => { quickCreateAt('moodboard', { x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2">
                                        <Images size={13} /> Moodboard / Galerie
                                    </button>
                                    <button type="button" onClick={() => { quickCreateAt('bookmarks', { x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2">
                                        <Bookmark size={13} /> Tableau de Liens
                                    </button>
                                    <button type="button" onClick={() => { quickCreateAt('kanban', { x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2">
                                        <Columns3 size={13} /> Tableau Kanban
                                    </button>
                                    <button type="button" onClick={() => { quickCreateAt('matrix', { x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2">
                                        <LayoutGrid size={13} /> Matrice modulable
                                    </button>
                                    <button type="button" onClick={() => { quickCreateAt('timeline', { x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2">
                                        <Milestone size={13} /> Frise Timeline
                                    </button>
                                    <button type="button" onClick={() => { quickCreateAt('checklist', { x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2">
                                        <ListChecks size={13} /> Checklist
                                    </button>
                                    <button type="button" onClick={() => { quickCreateAt('card', { x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2">
                                        <Layers size={13} /> Carte Fiche
                                    </button>
                                    <button type="button" onClick={() => { quickCreateAt('stamp', { x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2">
                                        <Stamp size={13} /> Tampon rapide
                                    </button>
                                    <button type="button" onClick={() => { quickCreateAt('comment', { x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2">
                                        <MessageSquare size={13} /> Commentaire
                                    </button>
                                    <button type="button" onClick={() => { quickCreateAt('portal', { x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2">
                                        <Box size={13} /> Portail Sous-toile
                                    </button>
                                    <button type="button" onClick={() => { quickCreateAt('mindmap_node', { x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2">
                                        <Network size={13} /> Nœud Mindmap
                                    </button>
                                    {hasCopiedItems && (
                                        <button type="button" onClick={() => { pasteInternalClipboardAt({ x: contextMenu.worldX, y: contextMenu.worldY }); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 flex items-center gap-2 font-bold">
                                            <Clipboard size={13} /> Coller ici
                                        </button>
                                    )}
                                    {snippets.length > 0 && (
                                        <>
                                            <div className="h-px bg-zinc-200 dark:bg-zinc-800 my-1" />
                                            <div className="px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-zinc-400">
                                                Snippets ({snippets.length})
                                            </div>
                                            {snippets.slice(0, 4).map((snp) => (
                                                <button
                                                    key={snp.id}
                                                    type="button"
                                                    onClick={() => handleInsertSnippet(snp, { x: contextMenu.worldX, y: contextMenu.worldY })}
                                                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between gap-2"
                                                >
                                                    <span className="truncate flex items-center gap-1.5"><Package size={12} /> {snp.name}</span>
                                                    <span className="text-[9px] text-zinc-400 shrink-0">{snp.count}</span>
                                                </button>
                                            ))}
                                        </>
                                    )}
                                    <div className="h-px bg-zinc-200 dark:bg-zinc-800 my-1" />
                                </>
                            )}
                            <button type="button" onClick={() => { setSelectedIds(elements.filter((el) => !el.locked).map((el) => el.id)); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800">
                                Tout sélectionner (Ctrl+A)
                            </button>
                            <button type="button" onClick={() => { fitAllElements(); setContextMenu(null); }} className="w-full text-left px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800">
                                Ajuster à la vue
                            </button>
                        </>
                    )}
                </div>
            )}

            {/* SOUS-BARRE STYLO / SURLIGNEUR LORSQU'ACTIF */}
            {canEdit && (tool === 'pen' || tool === 'highlighter') && showToolsChrome && (
                <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className="absolute bottom-[74px] left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 bg-white/95 dark:bg-[#111113]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-1.5 shadow-xl"
                >
                    <span className="text-[10px] font-mono font-bold uppercase text-zinc-500">
                        {tool === 'highlighter' ? 'Surligneur' : 'Stylo'}
                    </span>
                    <div className="flex items-center gap-1 pr-2 border-r border-zinc-200 dark:border-zinc-800">
                        {WHITEBOARD_COLORS.map((c) => {
                            const activeColor = tool === 'highlighter' && drawColor === 'zinc' ? 'amber' : drawColor;
                            return (
                                <button
                                    key={c.id}
                                    type="button"
                                    onClick={() => setDrawColor(c.id)}
                                    className={`w-4 h-4 rounded-full border transition-transform hover:scale-125 ${
                                        activeColor === c.id ? 'ring-2 ring-zinc-900 dark:ring-white scale-110' : 'border-black/20'
                                    }`}
                                    style={{ backgroundColor: c.swatch }}
                                    title={c.label}
                                />
                            );
                        })}
                    </div>
                    {tool === 'pen' && (
                        <div className="flex items-center gap-1 text-[10px] font-mono">
                            {[
                                { w: 2.5, label: 'Fin' },
                                { w: 3.5, label: 'Normal' },
                                { w: 7, label: 'Épais' },
                            ].map((st) => (
                                <button
                                    key={st.w}
                                    type="button"
                                    onClick={() => setPenStrokeSize(st.w)}
                                    className={`px-1.5 py-0.5 rounded ${
                                        penStrokeSize === st.w
                                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-black font-bold'
                                            : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                                    }`}
                                >
                                    {st.label}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* SOUS-BARRE FORMES GÉOMÉTRIQUES LORSQU'ACTIF */}
            {canEdit && tool === 'shape' && presentingIndex === null && showToolsChrome && (
                <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className="absolute bottom-[74px] left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5 bg-white/95 dark:bg-[#111113]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-1.5 shadow-xl max-w-[92vw] overflow-x-auto"
                >
                    <span className="text-[10px] font-mono font-bold uppercase text-zinc-500 mr-1 shrink-0">Forme</span>
                    {SHAPE_KINDS.map((sk) => (
                        <button
                            key={sk.id}
                            type="button"
                            onClick={() => setSelectedShapeKind(sk.id)}
                            className={`px-2 py-1 rounded-lg border text-[10px] font-mono font-bold whitespace-nowrap transition-all shrink-0 ${
                                selectedShapeKind === sk.id
                                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white shadow-sm'
                                    : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400'
                            }`}
                        >
                            {sk.label}
                        </button>
                    ))}
                </div>
            )}

            {/* SOUS-BARRE TAMPONS RAPIDES LORSQU'ACTIF */}
            {canEdit && tool === 'stamp' && presentingIndex === null && showToolsChrome && (
                <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className="absolute bottom-[74px] left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5 bg-white/95 dark:bg-[#111113]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-1.5 shadow-xl max-w-[92vw] overflow-x-auto"
                >
                    <span className="text-[10px] font-mono font-bold uppercase text-zinc-500 mr-1 shrink-0">Tampon</span>
                    {STAMP_PRESETS.map((st) => {
                        const c = getWhiteboardColor(st.color);
                        const active = selectedStampKind === st.id;
                        return (
                            <button
                                key={st.id}
                                type="button"
                                onClick={() => setSelectedStampKind(st.id)}
                                style={active ? { borderColor: c.swatch, backgroundColor: c.fill } : undefined}
                                className={`px-2 py-1 rounded-full border text-[10px] font-mono font-bold whitespace-nowrap transition-all shrink-0 ${
                                    active
                                        ? 'text-zinc-900 dark:text-white shadow-sm scale-105'
                                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400'
                                }`}
                            >
                                {st.label}
                            </button>
                        );
                    })}
                </div>
            )}

            {/* BARRE MODE PRÉSENTATION PAR CADRES */}
            {presentingIndex !== null && presentationFrames[presentingIndex] && (
                <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className="absolute bottom-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-2xl px-3 py-2 shadow-2xl border border-zinc-700 dark:border-zinc-300 font-mono text-xs"
                >
                    <button
                        type="button"
                        disabled={presentingIndex <= 0}
                        onClick={() => goToPresentationSlide(presentingIndex - 1)}
                        className="p-1.5 rounded-lg hover:bg-white/10 dark:hover:bg-black/10 disabled:opacity-30"
                        title="Diapositive précédente (←)"
                    >
                        <ChevronLeft size={16} />
                    </button>
                    <div className="px-2 flex items-center gap-2 max-w-[260px]">
                        <span className="font-bold truncate">{presentationFrames[presentingIndex].title || 'Zone sans titre'}</span>
                        <span className="text-[10px] opacity-70 shrink-0">
                            {presentingIndex + 1}/{presentationFrames.length}
                        </span>
                    </div>
                    <button
                        type="button"
                        disabled={presentingIndex >= presentationFrames.length - 1}
                        onClick={() => goToPresentationSlide(presentingIndex + 1)}
                        className="p-1.5 rounded-lg hover:bg-white/10 dark:hover:bg-black/10 disabled:opacity-30"
                        title="Diapositive suivante (→)"
                    >
                        <ChevronRight size={16} />
                    </button>
                    <div className="w-px h-5 bg-white/20 dark:bg-black/20 mx-0.5" />
                    <button
                        type="button"
                        onClick={() => setPresentingIndex(null)}
                        className="px-2.5 py-1 rounded-lg bg-white/15 dark:bg-black/10 hover:bg-white/25 dark:hover:bg-black/20 font-bold text-[11px]"
                    >
                        Quitter
                    </button>
                </div>
            )}

            {/* TIROIR BLOCS RÉUTILISABLES (SNIPPETS) */}
            {canEdit && showSnippetsMenu && presentingIndex === null && showToolsChrome && (
                <div
                    onPointerDown={(e) => e.stopPropagation()}
                    onWheel={(e) => e.stopPropagation()}
                    className="absolute bottom-[74px] left-1/2 -translate-x-1/2 z-50 w-80 max-w-[92vw] rounded-2xl bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 shadow-2xl p-3 space-y-2.5 text-xs font-mono"
                >
                    <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                            <Package size={12} /> Blocs réutilisables (Snippets)
                        </span>
                        <button
                            type="button"
                            onClick={() => setShowSnippetsMenu(false)}
                            className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white px-1"
                        >
                            ×
                        </button>
                    </div>

                    {onSaveSnippet && selectedElements.length > 0 && (
                        <form onSubmit={handleSaveSelectionAsSnippet} className="flex items-center gap-1.5">
                            <input
                                type="text"
                                value={snippetNameDraft}
                                onChange={(e) => setSnippetNameDraft(e.target.value)}
                                placeholder={`Nom (${selectedElements.length} élém. sélectionnés)...`}
                                className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-900 dark:text-white outline-none"
                            />
                            <button
                                type="submit"
                                className="px-2.5 py-1 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black text-[10px] font-bold shrink-0"
                            >
                                Sauver
                            </button>
                        </form>
                    )}

                    <div className="max-h-52 overflow-y-auto custom-scrollbar space-y-1.5">
                        {snippets.length === 0 ? (
                            <p className="text-[11px] text-zinc-400 italic py-2 text-center">
                                Sélectionnez des blocs sur la toile puis cliquez sur Snippet+ pour créer un bloc réutilisable.
                            </p>
                        ) : (
                            snippets.map((snp) => (
                                <div
                                    key={snp.id}
                                    className="flex items-center justify-between gap-2 p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#09090b]/70"
                                >
                                    <button
                                        type="button"
                                        onClick={() => handleInsertSnippet(snp)}
                                        className="flex-1 min-w-0 text-left hover:underline"
                                        title="Cliquer pour déposer au centre de la vue"
                                    >
                                        <p className="text-[11px] font-bold text-zinc-900 dark:text-white truncate">{snp.name}</p>
                                        <p className="text-[9px] text-zinc-400">{snp.count || 0} élément(s)</p>
                                    </button>
                                    {onDeleteSnippet && (
                                        <button
                                            type="button"
                                            onClick={() => onDeleteSnippet(snp.id)}
                                            className="p-1 rounded text-zinc-400 hover:text-rose-500"
                                            title="Supprimer ce snippet"
                                        >
                                            <Trash2 size={11} />
                                        </button>
                                    )}
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}

            {/* BARRE D'OUTILS FLOTTANTE BAS */}
            {canEdit && presentingIndex === null && showToolsChrome && (
                <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className="absolute bottom-5 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1 bg-white/95 dark:bg-[#111113]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 rounded-2xl p-1.5 shadow-2xl max-w-[95vw] overflow-x-auto"
                >
                    {TOOLS.map((t) => {
                        const Ico = t.icon;
                        const active = tool === t.id && !spacePressed;
                        return (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => {
                                    setTool(t.id);
                                    if (t.id === 'highlighter' && drawColor === 'zinc') setDrawColor('amber');
                                }}
                                title={t.label}
                                className={`p-2 rounded-xl transition-all shrink-0 flex items-center gap-1.5 text-xs font-mono ${
                                    active
                                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-bold shadow-sm'
                                        : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white'
                                }`}
                            >
                                <Ico size={16} />
                            </button>
                        );
                    })}

                    <button
                        type="button"
                        onClick={() => setIsMediaModalOpen(true)}
                        title="Ajouter Image ou Carte Lien (ou Ctrl+V)"
                        className="p-2 rounded-xl text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white shrink-0"
                    >
                        <ImageIcon size={16} />
                    </button>

                    <button
                        type="button"
                        onClick={() => setShowSnippetsMenu((v) => !v)}
                        title={`Blocs réutilisables / Snippets (${snippets.length})`}
                        className={`p-2 rounded-xl transition-all shrink-0 flex items-center gap-1 text-[10px] font-mono font-bold ${
                            showSnippetsMenu
                                ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]'
                                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white'
                        }`}
                    >
                        <Package size={15} />
                        {snippets.length > 0 && <span>{snippets.length}</span>}
                    </button>

                    <div className="w-px h-6 bg-zinc-200 dark:bg-zinc-800 mx-1 shrink-0" />

                    <button type="button" onClick={handleUndo} disabled={!canUndo} title="Annuler (Ctrl+Z)" className="p-2 rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 shrink-0">
                        <Undo2 size={15} />
                    </button>
                    <button type="button" onClick={handleRedo} disabled={!canRedo} title="Rétablir (Ctrl+Y)" className="p-2 rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 shrink-0">
                        <Redo2 size={15} />
                    </button>

                    <div className="w-px h-6 bg-zinc-200 dark:bg-zinc-800 mx-1 shrink-0" />

                    <button
                        type="button"
                        onClick={() => setSnapEnabled((v) => !v)}
                        title="Grille magnétique (G)"
                        className={`p-2 rounded-xl transition-colors shrink-0 ${
                            snapEnabled
                                ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30'
                                : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                    >
                        <Magnet size={15} />
                    </button>

                    <button
                        type="button"
                        onClick={() => {
                            const order = ['dots', 'grid', 'plain'];
                            changeBgStyle(order[(order.indexOf(bgStyle) + 1) % order.length]);
                        }}
                        title={`Fond : ${bgStyle === 'dots' ? 'Points' : bgStyle === 'grid' ? 'Grille' : 'Uni'}`}
                        className="p-2 rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
                    >
                        {bgStyle === 'grid' ? <Grid size={15} /> : bgStyle === 'dots' ? <CircleDot size={15} /> : <Square size={15} />}
                    </button>

                    <div className="flex items-center gap-1 pl-1 border-l border-zinc-200 dark:border-zinc-800 shrink-0" title="Teinte du fond de toile">
                        {CANVAS_TINTS.map((t) => (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => changeBgTint(t.id)}
                                title={`Fond : ${t.label}`}
                                className={`w-3.5 h-3.5 rounded-full border transition-transform hover:scale-125 ${
                                    bgTint === t.id
                                        ? 'ring-2 ring-zinc-900 dark:ring-white scale-110 border-black/30'
                                        : 'border-zinc-300 dark:border-zinc-700'
                                }`}
                                style={{ backgroundColor: isDarkTheme ? (t.darkBg || '#09090b') : (t.lightBg || '#ffffff') }}
                            />
                        ))}
                    </div>
                </div>
            )}

            {deleteToast && (
                <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-mono font-bold shadow-2xl border border-zinc-700 dark:border-zinc-300 flex items-center gap-3"
                >
                    <span>
                        {deleteToast.count > 1 ? `${deleteToast.count} éléments supprimés` : 'Élément supprimé'}
                    </span>
                    <button
                        type="button"
                        onClick={() => {
                            handleUndo();
                            setDeleteToast(null);
                        }}
                        className="px-2 py-0.5 rounded-md bg-blue-500 text-white hover:bg-blue-400 transition-colors"
                    >
                        Annuler
                    </button>
                </div>
            )}

            {templateNotice && (
                <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-mono font-bold shadow-2xl border border-zinc-700 dark:border-zinc-300"
                >
                    {templateNotice}
                </div>
            )}

            {/* CONTRÔLES ZOOM EN BAS À GAUCHE */}
            {showToolsChrome && (
            <div
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute bottom-5 left-5 z-30 hidden sm:flex items-center gap-1 bg-white/95 dark:bg-[#111113]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 rounded-xl p-1 shadow-lg"
            >
                <button type="button" onClick={() => zoomByFactor(0.85)} className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800" title="Dézoomer">
                    <ZoomOut size={14} />
                </button>
                <button type="button" onClick={() => setViewport((prev) => ({ ...prev, zoom: 1 }))} className="px-2 py-1 text-[11px] font-mono font-bold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg min-w-[48px]" title="Réinitialiser à 100%">
                    {Math.round(viewport.zoom * 100)}%
                </button>
                <button type="button" onClick={() => zoomByFactor(1.18)} className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800" title="Zoomer">
                    <ZoomIn size={14} />
                </button>
                <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-800 mx-0.5" />
                <button type="button" onClick={fitAllElements} className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800" title="Ajuster à tout le contenu">
                    <Maximize2 size={14} />
                </button>
            </div>
            )}

            {presentingIndex === null && !splitPortal && (!isBoardFocus || showFocusMinimap) && (
                <WhiteboardMinimap
                    elements={renderElements}
                    elementsById={renderElementsById}
                    viewport={viewport}
                    canvasSize={canvasSize}
                    remoteCursors={minimapCursors}
                    onJumpToWorld={jumpToWorldCenter}
                />
            )}

            {showCanvasSearch && (
                <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className={`absolute ${isBoardFocus ? 'top-4' : 'top-[68px]'} left-4 z-50 w-80 max-w-[90vw] rounded-2xl bg-white/95 dark:bg-[#111113]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 shadow-2xl p-2 flex items-center gap-1.5 text-xs font-mono`}
                >
                    <Search size={13} className="text-zinc-400 ml-1 shrink-0" />
                    <input
                        ref={searchInputRef}
                        type="text"
                        value={canvasSearchQuery}
                        onChange={(e) => {
                            setCanvasSearchQuery(e.target.value);
                            setCanvasSearchIdx(0);
                        }}
                        onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                jumpToSearchHit(e.shiftKey ? canvasSearchIdx - 1 : canvasSearchIdx + 1);
                            } else if (e.key === 'Escape') {
                                e.preventDefault();
                                setShowCanvasSearch(false);
                            }
                        }}
                        placeholder="Chercher sur la toile..."
                        className="flex-1 min-w-0 bg-transparent outline-none text-zinc-900 dark:text-white placeholder-zinc-400"
                    />
                    {canvasSearchQuery.trim() && (
                        <span className="text-[10px] text-zinc-500 shrink-0">
                            {canvasSearchHits.length > 0 ? `${Math.min(canvasSearchIdx + 1, canvasSearchHits.length)}/${canvasSearchHits.length}` : '0'}
                        </span>
                    )}
                    <button
                        type="button"
                        disabled={canvasSearchHits.length === 0}
                        onClick={() => jumpToSearchHit(canvasSearchIdx - 1)}
                        className="p-1 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-white disabled:opacity-30"
                        title="Précédent"
                    >
                        <ChevronUp size={13} />
                    </button>
                    <button
                        type="button"
                        disabled={canvasSearchHits.length === 0}
                        onClick={() => jumpToSearchHit(canvasSearchIdx + 1)}
                        className="p-1 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-white disabled:opacity-30"
                        title="Suivant (Entrée)"
                    >
                        <ChevronDown size={13} />
                    </button>
                    <button
                        type="button"
                        onClick={() => setShowCanvasSearch(false)}
                        className="p-1 rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                        title="Fermer (Échap)"
                    >
                        <X size={13} />
                    </button>
                </div>
            )}

            {showLayersPanel && !splitPortal && (
                <WhiteboardLayersPanel
                    elements={elements}
                    selectedIds={selectedIds}
                    canEdit={canEdit}
                    onSelectAndJump={(targetEl) => {
                        jumpToElement(targetEl);
                        setSelectedIds([targetEl.id]);
                        setSearchHighlightId(targetEl.id);
                    }}
                    onToggleLock={(targetEl) => updateElement(targetEl.id, { locked: !targetEl.locked })}
                    onClose={() => setShowLayersPanel(false)}
                />
            )}

            {splitPortal && (
                <WhiteboardSplitPanel
                    portal={elementsById.get(splitPortal.id) || splitPortal}
                    elements={splitElements}
                    canEdit={canEdit}
                    userEmail={userEmail}
                    onAddPortalElement={(pid, item) => mutatePortalElement(pid, (yEls) => yEls.set(String(item.id), item))}
                    onUpdatePortalElement={(pid, itemId, patch) => mutatePortalElement(pid, (yEls) => {
                        const cur = yEls.get(String(itemId));
                        if (cur) yEls.set(String(itemId), { ...cur, ...patch });
                    })}
                    onDeletePortalElement={(pid, itemId) => mutatePortalElement(pid, (yEls) => yEls.delete(String(itemId)))}
                    onEnterFullPortal={enterPortal}
                    onClose={() => setSplitPortal(null)}
                />
            )}

            {isMediaModalOpen && (
                <WhiteboardMediaModal
                    onAddImage={(payload) => placeMediaElement('image', payload)}
                    onAddLink={(payload) => placeMediaElement('link', payload)}
                    onClose={() => setIsMediaModalOpen(false)}
                />
            )}

            {focusedElement && (
                <WhiteboardFocusModal
                    el={focusedElement}
                    allElements={elements}
                    canEdit={canEdit}
                    remoteEditor={remotePeers.find((p) => p.editingId === focusedElement.id && (p.portalId || null) === (activePortalId || null)) || null}
                    onUpdateElement={updateElement}
                    onClose={() => setFocusedElementId(null)}
                />
            )}
        </div>
    );
}
