import * as Y from 'yjs';
import { isValidEmail, normalizeEmail } from './projectHelpers.js';

export { isValidEmail, normalizeEmail };

export const WHITEBOARD_COLORS = [
    {
        id: 'zinc',
        label: 'Neutre',
        swatch: '#71717a',
        cardBg: 'bg-white dark:bg-[#141417]',
        cardBorder: 'border-zinc-300 dark:border-zinc-700',
        stickyBg: 'bg-zinc-100 dark:bg-zinc-800/95',
        stickyBorder: 'border-zinc-300 dark:border-zinc-700',
        stroke: '#71717a',
        fill: 'rgba(113, 113, 122, 0.10)',
    },
    {
        id: 'amber',
        label: 'Ambre',
        swatch: '#f59e0b',
        cardBg: 'bg-amber-50 dark:bg-amber-950/45',
        cardBorder: 'border-amber-300 dark:border-amber-700/80',
        stickyBg: 'bg-amber-100 dark:bg-amber-900/65',
        stickyBorder: 'border-amber-300 dark:border-amber-700/80',
        stroke: '#f59e0b',
        fill: 'rgba(245, 158, 11, 0.12)',
    },
    {
        id: 'blue',
        label: 'Bleu',
        swatch: '#3b82f6',
        cardBg: 'bg-blue-50 dark:bg-blue-950/45',
        cardBorder: 'border-blue-300 dark:border-blue-700/80',
        stickyBg: 'bg-blue-100 dark:bg-blue-900/65',
        stickyBorder: 'border-blue-300 dark:border-blue-700/80',
        stroke: '#3b82f6',
        fill: 'rgba(59, 130, 246, 0.12)',
    },
    {
        id: 'emerald',
        label: 'Émeraude',
        swatch: '#10b981',
        cardBg: 'bg-emerald-50 dark:bg-emerald-950/45',
        cardBorder: 'border-emerald-300 dark:border-emerald-700/80',
        stickyBg: 'bg-emerald-100 dark:bg-emerald-900/65',
        stickyBorder: 'border-emerald-300 dark:border-emerald-700/80',
        stroke: '#10b981',
        fill: 'rgba(16, 185, 129, 0.12)',
    },
    {
        id: 'rose',
        label: 'Corail',
        swatch: '#f43f5e',
        cardBg: 'bg-rose-50 dark:bg-rose-950/45',
        cardBorder: 'border-rose-300 dark:border-rose-700/80',
        stickyBg: 'bg-rose-100 dark:bg-rose-900/65',
        stickyBorder: 'border-rose-300 dark:border-rose-700/80',
        stroke: '#f43f5e',
        fill: 'rgba(244, 63, 94, 0.12)',
    },
    {
        id: 'violet',
        label: 'Violet',
        swatch: '#8b5cf6',
        cardBg: 'bg-violet-50 dark:bg-violet-950/45',
        cardBorder: 'border-violet-300 dark:border-violet-700/80',
        stickyBg: 'bg-violet-100 dark:bg-violet-900/65',
        stickyBorder: 'border-violet-300 dark:border-violet-700/80',
        stroke: '#8b5cf6',
        fill: 'rgba(139, 92, 246, 0.12)',
    },
];

export const WHITEBOARD_COLOR_MAP = Object.fromEntries(WHITEBOARD_COLORS.map(c => [c.id, c]));

export const CURSOR_PALETTE = [
    '#3b82f6', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6', '#06b6d4', '#ec4899', '#84cc16',
];

export const getWhiteboardColor = (colorId) => WHITEBOARD_COLOR_MAP[colorId] || WHITEBOARD_COLORS[0];

export const getCursorColorForUser = (seed) => {
    const str = String(seed || 'user');
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = (hash * 31 + str.charCodeAt(i)) | 0;
    }
    return CURSOR_PALETTE[Math.abs(hash) % CURSOR_PALETTE.length];
};

// --- ACCESS & COLLABORATIVE SECURITY HELPERS ---

export const isWhiteboardOwner = (board, currentUserId) => {
    if (!board) return false;
    if (!board.user_id) return true;
    return Boolean(currentUserId) && String(board.user_id) === String(currentUserId);
};

export const getWhiteboardShares = (boardId, shares = []) => {
    const seen = new Set();
    const out = [];
    for (const share of shares || []) {
        if (!share || String(share.board_id) !== String(boardId)) continue;
        const email = normalizeEmail(share.user_email);
        if (!email || seen.has(email)) continue;
        seen.add(email);
        const role = String(share.role || 'editor').toLowerCase() === 'viewer' ? 'viewer' : 'editor';
        out.push({ ...share, user_email: email, role });
    }
    return out;
};

export const getWhiteboardRole = ({ board, currentUserId, currentEmail, shares = [] }) => {
    if (!board) return null;
    if (isWhiteboardOwner(board, currentUserId)) return 'owner';
    const normEmail = normalizeEmail(currentEmail);
    if (!normEmail) return null;
    const match = (shares || []).find(
        (s) => String(s?.board_id) === String(board.id) && normalizeEmail(s?.user_email) === normEmail
    );
    if (!match) return null;
    return String(match.role || 'editor').toLowerCase() === 'viewer' ? 'viewer' : 'editor';
};

export const hasWhiteboardAccess = (params) => Boolean(getWhiteboardRole(params));

export const canEditWhiteboard = (params) => {
    const role = getWhiteboardRole(params);
    return role === 'owner' || role === 'editor';
};

export const filterAccessibleWhiteboards = ({ boards = [], shares = [], currentUserId, currentEmail }) => {
    return (boards || []).filter((board) =>
        hasWhiteboardAccess({ board, currentUserId, currentEmail, shares })
    );
};

// --- SNAP & GEOMETRY ---

export const GRID_SIZE = 20;

export const snapToGrid = (value, gridSize = GRID_SIZE, enabled = false) => {
    if (!enabled) return Math.round(value);
    return Math.round(value / gridSize) * gridSize;
};

export const createElementId = (prefix = 'el') =>
    `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

export const makeDefaultElement = (type, partial = {}) => {
    const id = partial.id || createElementId(type);
    const zIndex = Number.isFinite(Number(partial.zIndex)) ? Number(partial.zIndex) : Date.now();
    const color = partial.color && WHITEBOARD_COLOR_MAP[partial.color] ? partial.color : (type === 'sticky' ? 'amber' : 'zinc');

    if (type === 'frame') {
        return {
            id,
            type: 'frame',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(240, Number(partial.width ?? 640)),
            height: Math.max(180, Number(partial.height ?? 420)),
            title: String(partial.title ?? 'Zone sans titre'),
            color: partial.color || 'zinc',
            locked: Boolean(partial.locked),
            zIndex: partial.zIndex ?? 1,
        };
    }

    if (type === 'sticky') {
        return {
            id,
            type: 'sticky',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(140, Number(partial.width ?? 220)),
            height: Math.max(110, Number(partial.height ?? 180)),
            text: String(partial.text ?? ''),
            color,
            votes: Array.isArray(partial.votes) ? partial.votes : [],
            authorEmail: String(partial.authorEmail || ''),
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'text') {
        return {
            id,
            type: 'text',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(140, Number(partial.width ?? 280)),
            height: Math.max(60, Number(partial.height ?? 110)),
            title: String(partial.title ?? ''),
            text: String(partial.text ?? ''),
            fontSize: partial.fontSize || 'md',
            align: partial.align || 'left',
            variant: partial.variant || 'card',
            color: partial.color || 'zinc',
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'shape') {
        return {
            id,
            type: 'shape',
            shapeKind: partial.shapeKind || 'rounded',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(80, Number(partial.width ?? 200)),
            height: Math.max(60, Number(partial.height ?? 120)),
            text: String(partial.text ?? ''),
            color: partial.color || 'blue',
            borderStyle: partial.borderStyle || 'solid',
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'connector') {
        return {
            id,
            type: 'connector',
            fromId: partial.fromId || null,
            fromAnchor: partial.fromAnchor || 'right',
            fromPoint: partial.fromPoint || { x: 0, y: 0 },
            toId: partial.toId || null,
            toAnchor: partial.toAnchor || 'left',
            toPoint: partial.toPoint || { x: 180, y: 0 },
            style: partial.style || 'curved',
            arrowEnd: partial.arrowEnd || 'arrow',
            dashed: Boolean(partial.dashed),
            label: String(partial.label ?? ''),
            color: partial.color || 'zinc',
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    return null;
};

export const getElementAnchorPoint = (el, anchor = 'center') => {
    if (!el || el.type === 'connector') return null;
    const x = Number(el.x || 0);
    const y = Number(el.y || 0);
    const w = Number(el.width || 160);
    const h = Number(el.height || 100);
    switch (anchor) {
        case 'top': return { x: x + w / 2, y };
        case 'right': return { x: x + w, y: y + h / 2 };
        case 'bottom': return { x: x + w / 2, y: y + h };
        case 'left': return { x, y: y + h / 2 };
        default: return { x: x + w / 2, y: y + h / 2 };
    }
};

export const getConnectorEndpoints = (connector, elementsById) => {
    const fromEl = connector.fromId ? elementsById.get(connector.fromId) : null;
    const toEl = connector.toId ? elementsById.get(connector.toId) : null;

    const p1 = fromEl
        ? getElementAnchorPoint(fromEl, connector.fromAnchor || 'right')
        : (connector.fromPoint || { x: 0, y: 0 });
    const p2 = toEl
        ? getElementAnchorPoint(toEl, connector.toAnchor || 'left')
        : (connector.toPoint || { x: 160, y: 0 });

    return {
        p1,
        p2,
        a1: fromEl ? (connector.fromAnchor || 'right') : null,
        a2: toEl ? (connector.toAnchor || 'left') : null,
    };
};

const anchorDirection = (anchor) => {
    switch (anchor) {
        case 'top': return { dx: 0, dy: -1 };
        case 'right': return { dx: 1, dy: 0 };
        case 'bottom': return { dx: 0, dy: 1 };
        case 'left': return { dx: -1, dy: 0 };
        default: return null;
    }
};

export const buildConnectorSvgPath = (p1, a1, p2, a2, style = 'curved') => {
    if (!p1 || !p2) return { d: '', labelPos: { x: 0, y: 0 } };
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dist = Math.hypot(dx, dy);

    if (style === 'straight') {
        return {
            d: `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y}`,
            labelPos: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 },
        };
    }

    if (style === 'elbow') {
        const horiz = Math.abs(dx) >= Math.abs(dy);
        if (horiz) {
            const mx = (p1.x + p2.x) / 2;
            return {
                d: `M ${p1.x} ${p1.y} L ${mx} ${p1.y} L ${mx} ${p2.y} L ${p2.x} ${p2.y}`,
                labelPos: { x: mx, y: (p1.y + p2.y) / 2 },
            };
        }
        const my = (p1.y + p2.y) / 2;
        return {
            d: `M ${p1.x} ${p1.y} L ${p1.x} ${my} L ${p2.x} ${my} L ${p2.x} ${p2.y}`,
            labelPos: { x: (p1.x + p2.x) / 2, y: my },
        };
    }

    // Courbe Bézier naturelle respectant la direction des ancres
    const offset = Math.max(48, Math.min(180, dist * 0.45));
    const dir1 = anchorDirection(a1);
    const dir2 = anchorDirection(a2);

    const c1 = dir1
        ? { x: p1.x + dir1.dx * offset, y: p1.y + dir1.dy * offset }
        : { x: p1.x + dx * 0.35, y: p1.y };
    const c2 = dir2
        ? { x: p2.x + dir2.dx * offset, y: p2.y + dir2.dy * offset }
        : { x: p2.x - dx * 0.35, y: p2.y };

    // Point milieu exact d'une Bézier cubique (t = 0.5)
    const lx = 0.125 * p1.x + 0.375 * c1.x + 0.375 * c2.x + 0.125 * p2.x;
    const ly = 0.125 * p1.y + 0.375 * c1.y + 0.375 * c2.y + 0.125 * p2.y;

    return {
        d: `M ${p1.x} ${p1.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${p2.x} ${p2.y}`,
        labelPos: { x: lx, y: ly },
    };
};

export const rectsIntersect = (r1, r2) => {
    return !(
        r2.x > r1.x + r1.width ||
        r2.x + r2.width < r1.x ||
        r2.y > r1.y + r1.height ||
        r2.y + r2.height < r1.y
    );
};

export const getElementBoundingBox = (el, elementsById) => {
    if (!el) return null;
    if (el.type === 'connector') {
        const { p1, p2 } = getConnectorEndpoints(el, elementsById || new Map());
        const minX = Math.min(p1.x, p2.x);
        const minY = Math.min(p1.y, p2.y);
        return {
            x: minX,
            y: minY,
            width: Math.max(12, Math.abs(p2.x - p1.x)),
            height: Math.max(12, Math.abs(p2.y - p1.y)),
        };
    }
    return {
        x: Number(el.x || 0),
        y: Number(el.y || 0),
        width: Number(el.width || 160),
        height: Number(el.height || 100),
    };
};

// --- SNAPSHOT, YJS HYDRATION & SEARCH ---

export const normalizeWhiteboardData = (raw) => {
    const src = raw && typeof raw === 'object' ? raw : {};
    const list = Array.isArray(src.elements) ? src.elements.filter(e => e && e.id && e.type) : [];
    return {
        version: 1,
        bgStyle: ['dots', 'grid', 'plain'].includes(src.bgStyle) ? src.bgStyle : 'dots',
        elements: list,
    };
};

export const readElementsFromYDoc = (ydoc) => {
    if (!ydoc) return [];
    const yMap = ydoc.getMap('elements');
    const out = [];
    yMap.forEach((val) => {
        if (val && typeof val === 'object' && val.id && val.type) {
            out.push(val);
        }
    });
    return out;
};

export const hydrateYDocFromBoard = (ydoc, board) => {
    if (!ydoc || !board) return;
    if (Array.isArray(board.yjs_state) && board.yjs_state.length > 0) {
        try {
            Y.applyUpdate(ydoc, Uint8Array.from(board.yjs_state), 'db-hydrate');
            return;
        } catch (err) {
            console.warn('Repli hydratation JSON whiteboard:', err);
        }
    }
    const norm = normalizeWhiteboardData(board.data);
    const yElements = ydoc.getMap('elements');
    const yMeta = ydoc.getMap('meta');
    ydoc.transact(() => {
        if (!yMeta.get('bgStyle')) {
            yMeta.set('bgStyle', board.bg_style || norm.bgStyle || 'dots');
        }
        if (yElements.size === 0 && norm.elements.length > 0) {
            for (const el of norm.elements) {
                yElements.set(String(el.id), el);
            }
        }
    }, 'db-hydrate');
};

export const exportBoardSnapshotFromYDoc = (ydoc) => {
    const elements = readElementsFromYDoc(ydoc);
    const yMeta = ydoc.getMap('meta');
    const bgStyle = yMeta.get('bgStyle') || 'dots';
    return {
        data: {
            version: 1,
            bgStyle,
            elements,
        },
        yjs_state: Array.from(Y.encodeStateAsUpdate(ydoc)),
        bg_style: bgStyle,
    };
};

export const extractSearchableWhiteboardText = (board) => {
    const norm = normalizeWhiteboardData(board?.data);
    const parts = [];
    for (const el of norm.elements) {
        if (el.title) parts.push(el.title);
        if (el.text) parts.push(el.text);
        if (el.label) parts.push(el.label);
    }
    return parts.join(' ').trim();
};

export const createStarterBoardData = (template = 'blank', bgStyle = 'dots') => {
    const cleanBg = ['dots', 'grid', 'plain'].includes(bgStyle) ? bgStyle : 'dots';
    if (template === 'brainstorm') {
        const frameId = createElementId('frame');
        const s1 = createElementId('sticky');
        const s2 = createElementId('sticky');
        const sh1 = createElementId('shape');
        const c1 = createElementId('connector');
        return {
            version: 1,
            bgStyle: cleanBg,
            elements: [
                makeDefaultElement('frame', { id: frameId, x: -340, y: -220, width: 720, height: 460, title: 'Zone Idées', color: 'zinc', zIndex: 1 }),
                makeDefaultElement('shape', { id: sh1, shapeKind: 'rounded', x: -290, y: -90, width: 210, height: 110, text: 'Sujet Principal', color: 'blue', zIndex: 10 }),
                makeDefaultElement('sticky', { id: s1, x: 20, y: -150, width: 220, height: 150, text: 'Piste #1 à explorer', color: 'amber', zIndex: 11 }),
                makeDefaultElement('sticky', { id: s2, x: 20, y: 30, width: 220, height: 150, text: 'Piste #2 rapide', color: 'emerald', zIndex: 12 }),
                makeDefaultElement('connector', { id: c1, fromId: sh1, fromAnchor: 'right', toId: s1, toAnchor: 'left', style: 'curved', arrowEnd: 'arrow', color: 'blue', zIndex: 15 }),
            ],
        };
    }
    return {
        version: 1,
        bgStyle: cleanBg,
        elements: [],
    };
};

export const buildInitialWhiteboardState = (template = 'blank', bgStyle = 'dots') => {
    const initialData = createStarterBoardData(template, bgStyle);
    const tempDoc = new Y.Doc();
    try {
        hydrateYDocFromBoard(tempDoc, { data: initialData, bg_style: initialData.bgStyle });
        return exportBoardSnapshotFromYDoc(tempDoc);
    } finally {
        tempDoc.destroy();
    }
};
