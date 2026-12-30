import * as Y from 'yjs';
import { isValidEmail, normalizeEmail } from './projectHelpers.js';
import { extractHrefDomain, sanitizeExternalHref } from './urlHelpers.js';

export { isValidEmail, normalizeEmail };

export const CANVAS_TINTS = [
    { id: 'default', label: 'Défaut', swatch: '#d4d4d8', lightBg: '', darkBg: '' },
    { id: 'warm', label: 'Papier chaud', swatch: '#f5efe6', lightBg: '#faf6ef', darkBg: '#13110e' },
    { id: 'slate', label: 'Ardoise', swatch: '#dbeafe', lightBg: '#f1f5f9', darkBg: '#0b1018' },
    { id: 'sage', label: 'Sauge', swatch: '#d1fae5', lightBg: '#f2f7f4', darkBg: '#0b1410' },
    { id: 'violet', label: 'Brume', swatch: '#ede9fe', lightBg: '#f6f3fb', darkBg: '#110e19' },
];

export const getCanvasTintObj = (tintId = 'default') =>
    CANVAS_TINTS.find((t) => t.id === tintId) || CANVAS_TINTS[0];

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

export const STAMP_PRESETS = [
    { id: 'VALIDÉ', label: 'VALIDÉ', color: 'emerald' },
    { id: 'À REVOIR', label: 'À REVOIR', color: 'amber' },
    { id: 'URGENT', label: 'URGENT', color: 'rose' },
    { id: 'QUESTION', label: 'QUESTION', color: 'violet' },
    { id: 'IDÉE CLÉ', label: 'IDÉE CLÉ', color: 'blue' },
    { id: 'BLOQUÉ', label: 'BLOQUÉ', color: 'zinc' },
];

export const MATRIX_PRESETS = [
    {
        id: 'impact_effort',
        title: 'Matrice Impact / Effort',
        rows: 2,
        cols: 2,
        showAxes: true,
        xAxisLabel: 'Effort →',
        yAxisLabel: '↑ Impact',
        quadrants: [
            { id: 'q1', title: 'Quick Wins', color: 'emerald' },
            { id: 'q2', title: 'Projets Majeurs', color: 'blue' },
            { id: 'q3', title: 'À faire si temps', color: 'amber' },
            { id: 'q4', title: 'À éviter', color: 'rose' },
        ],
    },
    {
        id: 'eisenhower',
        title: 'Matrice d’Eisenhower',
        rows: 2,
        cols: 2,
        showAxes: true,
        xAxisLabel: 'Urgence →',
        yAxisLabel: '↑ Importance',
        quadrants: [
            { id: 'q1', title: 'Planifier', color: 'blue' },
            { id: 'q2', title: 'Faire maintenant', color: 'rose' },
            { id: 'q3', title: 'Éliminer', color: 'zinc' },
            { id: 'q4', title: 'Déléguer', color: 'amber' },
        ],
    },
    {
        id: 'value_risk',
        title: 'Valeur / Complexité',
        rows: 2,
        cols: 2,
        showAxes: true,
        xAxisLabel: 'Complexité →',
        yAxisLabel: '↑ Valeur',
        quadrants: [
            { id: 'q1', title: 'Priorité absolue', color: 'emerald' },
            { id: 'q2', title: 'Pari stratégique', color: 'violet' },
            { id: 'q3', title: 'Bonus rapide', color: 'amber' },
            { id: 'q4', title: 'Hors périmètre', color: 'zinc' },
        ],
    },
    {
        id: 'swot',
        title: 'Matrice SWOT',
        rows: 2,
        cols: 2,
        showAxes: false,
        xAxisLabel: 'Facteurs →',
        yAxisLabel: '↑ Origine',
        quadrants: [
            { id: 'q1', title: 'Forces', color: 'emerald' },
            { id: 'q2', title: 'Faiblesses', color: 'amber' },
            { id: 'q3', title: 'Opportunités', color: 'blue' },
            { id: 'q4', title: 'Menaces', color: 'rose' },
        ],
    },
    {
        id: 'moscow',
        title: 'Priorités MoSCoW',
        rows: 2,
        cols: 2,
        showAxes: false,
        xAxisLabel: 'Priorité →',
        yAxisLabel: '↑ Valeur',
        quadrants: [
            { id: 'q1', title: 'Must Have', color: 'rose' },
            { id: 'q2', title: 'Should Have', color: 'amber' },
            { id: 'q3', title: 'Could Have', color: 'blue' },
            { id: 'q4', title: 'Won’t Have', color: 'zinc' },
        ],
    },
    {
        id: 'pros_cons',
        title: 'Pour / Contre',
        rows: 1,
        cols: 2,
        showAxes: false,
        xAxisLabel: '',
        yAxisLabel: '',
        quadrants: [
            { id: 'q1', title: 'Pour / Avantages', color: 'emerald' },
            { id: 'q2', title: 'Contre / Risques', color: 'rose' },
        ],
    },
    {
        id: 'retro_1x3',
        title: 'Start / Stop / Continue',
        rows: 1,
        cols: 3,
        showAxes: false,
        xAxisLabel: '',
        yAxisLabel: '',
        quadrants: [
            { id: 'q1', title: 'Commencer', color: 'blue' },
            { id: 'q2', title: 'Continuer', color: 'emerald' },
            { id: 'q3', title: 'Arrêter', color: 'rose' },
        ],
    },
    {
        id: 'grid_3x3',
        title: 'Matrice 3×3',
        rows: 3,
        cols: 3,
        showAxes: true,
        xAxisLabel: 'Effort / Coût →',
        yAxisLabel: '↑ Impact / Valeur',
        quadrants: [
            { id: 'q1', title: 'Gain immédiat', color: 'emerald' },
            { id: 'q2', title: 'Priorité haute', color: 'emerald' },
            { id: 'q3', title: 'Grand chantier', color: 'blue' },
            { id: 'q4', title: 'Facile utile', color: 'blue' },
            { id: 'q5', title: 'Équilibré', color: 'amber' },
            { id: 'q6', title: 'À évaluer', color: 'amber' },
            { id: 'q7', title: 'Bonus mineur', color: 'zinc' },
            { id: 'q8', title: 'Basse priorité', color: 'rose' },
            { id: 'q9', title: 'À écarter', color: 'rose' },
        ],
    },
    {
        id: 'grid_4x4',
        title: 'Grille 4×4',
        rows: 4,
        cols: 4,
        showAxes: false,
        xAxisLabel: 'Axe X →',
        yAxisLabel: '↑ Axe Y',
        quadrants: Array.from({ length: 16 }, (_, idx) => ({
            id: `q${idx + 1}`,
            title: `Case ${Math.floor(idx / 4) + 1}.${(idx % 4) + 1}`,
            color: ['emerald', 'blue', 'amber', 'rose', 'violet', 'zinc'][idx % 6],
        })),
    },
];

const MATRIX_CELL_PALETTE = ['emerald', 'blue', 'amber', 'rose', 'violet', 'zinc'];

export const clampMatrixDim = (value, fallback = 2) => {
    const n = Math.round(Number(value));
    if (!Number.isFinite(n)) return fallback;
    return Math.max(1, Math.min(6, n));
};

export const buildMatrixCells = (rows, cols, existingCells = [], oldCols = null) => {
    const rCount = clampMatrixDim(rows, 2);
    const cCount = clampMatrixDim(cols, 2);
    const src = Array.isArray(existingCells) ? existingCells : [];
    const oldColsNum = oldCols ? clampMatrixDim(oldCols, cCount) : null;
    const oldRowsNum = oldColsNum ? Math.max(1, Math.ceil(src.length / oldColsNum)) : 0;
    const cells = [];

    for (let r = 0; r < rCount; r += 1) {
        for (let c = 0; c < cCount; c += 1) {
            const idx = oldColsNum !== null
                ? (r < oldRowsNum && c < oldColsNum ? r * oldColsNum + c : -1)
                : r * cCount + c;
            const prev = idx >= 0 && idx < src.length ? src[idx] : null;
            cells.push({
                id: String(prev?.id || createElementId('q')),
                title: String(prev?.title || `Case ${r + 1}.${c + 1}`),
                color: prev?.color || MATRIX_CELL_PALETTE[(r * cCount + c) % MATRIX_CELL_PALETTE.length],
            });
        }
    }
    return cells;
};

export const resizeMatrixElement = (matrixEl, nextRows, nextCols) => {
    const oldQuads = Array.isArray(matrixEl?.quadrants) ? matrixEl.quadrants : MATRIX_PRESETS[0].quadrants;
    const oldRows = clampMatrixDim(matrixEl?.rows ?? (oldQuads.length === 4 ? 2 : 1), 2);
    const oldCols = clampMatrixDim(matrixEl?.cols ?? Math.max(1, Math.ceil(oldQuads.length / oldRows)), 2);
    const newR = clampMatrixDim(nextRows, oldRows);
    const newC = clampMatrixDim(nextCols, oldCols);

    const oldCoordById = new Map();
    oldQuads.forEach((q, idx) => {
        if (!q?.id) return;
        oldCoordById.set(String(q.id), {
            r: Math.min(oldRows - 1, Math.floor(idx / oldCols)),
            c: idx % oldCols,
        });
    });

    const nextQuadrants = buildMatrixCells(newR, newC, oldQuads, oldCols);
    const newIdSet = new Set(nextQuadrants.map((q) => String(q.id)));
    const items = Array.isArray(matrixEl?.items) ? matrixEl.items : [];
    const remappedItems = items.map((it) => {
        const curQid = String(it?.quadrantId || '');
        if (newIdSet.has(curQid)) return it;
        const coord = oldCoordById.get(curQid);
        const clampedR = coord ? Math.min(coord.r, newR - 1) : 0;
        const clampedC = coord ? Math.min(coord.c, newC - 1) : 0;
        const targetCell = nextQuadrants[clampedR * newC + clampedC] || nextQuadrants[0];
        return { ...it, quadrantId: targetCell.id };
    });

    return {
        rows: newR,
        cols: newC,
        quadrants: nextQuadrants,
        items: remappedItems,
    };
};

export const SHAPE_KINDS = [
    { id: 'rounded', label: 'Arrondi' },
    { id: 'rect', label: 'Rect' },
    { id: 'circle', label: 'Cercle' },
    { id: 'diamond', label: 'Losange' },
    { id: 'triangle', label: 'Triangle' },
    { id: 'cylinder', label: 'Cylindre' },
    { id: 'parallelogram', label: 'Parallél.' },
];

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

export const sendWhiteboardCollabSignal = async (supabaseClient, payload) => {
    if (!supabaseClient || !payload) return;
    const topic = 'realtime:whiteboard-collab-sync';
    try {
        const existing = (supabaseClient.getChannels?.() || []).find(
            (c) => c?.topic === topic && c?.state === 'joined'
        );
        if (existing) {
            await existing.send({
                type: 'broadcast',
                event: 'collab',
                payload,
            });
            return;
        }
        const tempChannel = supabaseClient.channel('whiteboard-collab-sync');
        await new Promise((resolve) => {
            let done = false;
            const finish = () => {
                if (done) return;
                done = true;
                resolve();
            };
            const timer = setTimeout(finish, 1500);
            tempChannel.subscribe((status) => {
                if (status === 'SUBSCRIBED') {
                    clearTimeout(timer);
                    tempChannel
                        .send({ type: 'broadcast', event: 'collab', payload })
                        .finally(finish);
                } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                    clearTimeout(timer);
                    finish();
                }
            });
        });
        await supabaseClient.removeChannel(tempChannel);
    } catch {
        // Best effort realtime broadcast
    }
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
            magnetic: partial.magnetic !== false,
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
            fontSize: ['sm', 'md', 'lg', 'xl'].includes(partial.fontSize) ? partial.fontSize : 'md',
            color,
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

    if (type === 'section') {
        return {
            id,
            type: 'section',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(260, Number(partial.width ?? 680)),
            height: Math.max(64, Number(partial.height ?? 88)),
            title: String(partial.title ?? 'Nouvelle Section'),
            subtitle: String(partial.subtitle ?? ''),
            fontSize: ['md', 'lg', 'xl'].includes(partial.fontSize) ? partial.fontSize : 'xl',
            color: partial.color || 'zinc',
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'shape') {
        const validShapes = ['rect', 'rounded', 'circle', 'diamond', 'triangle', 'cylinder', 'parallelogram'];
        const shapeKind = validShapes.includes(partial.shapeKind) ? partial.shapeKind : 'rounded';
        const fillMode = ['soft', 'solid', 'transparent'].includes(partial.fillMode) ? partial.fillMode : 'soft';
        return {
            id,
            type: 'shape',
            shapeKind,
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(80, Number(partial.width ?? 200)),
            height: Math.max(60, Number(partial.height ?? 120)),
            text: String(partial.text ?? ''),
            fontSize: ['sm', 'md', 'lg', 'xl'].includes(partial.fontSize) ? partial.fontSize : 'md',
            fillMode,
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

    if (type === 'path') {
        const mode = partial.mode === 'highlighter' ? 'highlighter' : 'pen';
        const w = Math.max(8, Number(partial.width ?? 40));
        const h = Math.max(8, Number(partial.height ?? 40));
        return {
            id,
            type: 'path',
            mode,
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: w,
            height: h,
            baseWidth: Math.max(8, Number(partial.baseWidth ?? w)),
            baseHeight: Math.max(8, Number(partial.baseHeight ?? h)),
            points: Array.isArray(partial.points) ? partial.points : [[0, 0]],
            strokeWidth: Number(partial.strokeWidth ?? (mode === 'highlighter' ? 18 : 3.5)),
            color: partial.color || (mode === 'highlighter' ? 'amber' : 'zinc'),
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'table') {
        const cols = Array.isArray(partial.columns) && partial.columns.length > 0
            ? partial.columns
            : [
                { id: createElementId('col'), label: 'Fait', type: 'check' },
                { id: createElementId('col'), label: 'Élément', type: 'text' },
                { id: createElementId('col'), label: 'Montant / Qté', type: 'text' },
            ];
        const rows = Array.isArray(partial.rows) && partial.rows.length > 0
            ? partial.rows
            : [
                { id: createElementId('row'), cells: { [cols[0].id]: false, [cols[1].id]: 'Ligne 1', [cols[2]?.id]: '100' } },
                { id: createElementId('row'), cells: { [cols[0].id]: false, [cols[1].id]: 'Ligne 2', [cols[2]?.id]: '250' } },
            ];
        return {
            id,
            type: 'table',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(280, Number(partial.width ?? 480)),
            height: Math.max(180, Number(partial.height ?? 250)),
            title: String(partial.title ?? 'Tableau'),
            color: partial.color || 'zinc',
            columns: cols,
            rows,
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'mindmap_node') {
        return {
            id,
            type: 'mindmap_node',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(150, Number(partial.width ?? 224)),
            height: Math.max(58, Number(partial.height ?? 78)),
            text: String(partial.text ?? (partial.parentId ? 'Nouvelle branche' : 'Idée centrale')),
            parentId: partial.parentId || null,
            isRoot: Boolean(partial.isRoot ?? !partial.parentId),
            collapsed: Boolean(partial.collapsed),
            color: partial.color || 'violet',
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'image') {
        return {
            id,
            type: 'image',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(100, Number(partial.width ?? 320)),
            height: Math.max(80, Number(partial.height ?? 220)),
            src: String(partial.src || ''),
            caption: String(partial.caption ?? ''),
            color: partial.color || 'zinc',
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'link') {
        return {
            id,
            type: 'link',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(210, Number(partial.width ?? 300)),
            height: Math.max(96, Number(partial.height ?? 116)),
            url: String(partial.url || ''),
            title: String(partial.title ?? ''),
            note: String(partial.note ?? ''),
            color: partial.color || 'blue',
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'checklist') {
        const items = Array.isArray(partial.items) && partial.items.length > 0
            ? partial.items.map((it) => ({
                id: String(it?.id || createElementId('chk')),
                text: String(it?.text ?? ''),
                done: Boolean(it?.done),
                ...(it?.indent ? { indent: true } : {}),
            }))
            : [
                { id: createElementId('chk'), text: 'Premier point', done: false },
                { id: createElementId('chk'), text: 'Deuxième point', done: false },
            ];
        return {
            id,
            type: 'checklist',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(220, Number(partial.width ?? 290)),
            height: Math.max(150, Number(partial.height ?? 230)),
            title: String(partial.title ?? 'Checklist'),
            items,
            color: partial.color || 'emerald',
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'card') {
        const rawProgress = Number(partial.progress ?? 0);
        const progress = Math.max(0, Math.min(100, Number.isFinite(rawProgress) ? rawProgress : 0));
        const tags = Array.isArray(partial.tags)
            ? partial.tags.map((t) => String(t || '').trim()).filter(Boolean).slice(0, 8)
            : [];
        const subtasks = Array.isArray(partial.subtasks)
            ? partial.subtasks
                .filter((st) => st && typeof st === 'object')
                .map((st) => ({
                    id: String(st.id || createElementId('cst')),
                    text: String(st.text ?? ''),
                    done: Boolean(st.done),
                }))
            : [];
        return {
            id,
            type: 'card',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(230, Number(partial.width ?? 310)),
            height: Math.max(150, Number(partial.height ?? 215)),
            title: String(partial.title ?? 'Carte Fiche'),
            status: String(partial.status ?? 'Idée'),
            progress,
            owner: String(partial.owner ?? ''),
            dueDate: String(partial.dueDate ?? ''),
            tags,
            subtasks,
            description: String(partial.description ?? ''),
            color: partial.color || 'blue',
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'kanban') {
        const defaultCols = [
            { id: createElementId('kcol'), title: 'Idées' },
            { id: createElementId('kcol'), title: 'En cours' },
            { id: createElementId('kcol'), title: 'Validé' },
        ];
        const columns = Array.isArray(partial.columns) && partial.columns.length > 0
            ? partial.columns.map((c, idx) => ({
                id: String(c?.id || createElementId('kcol')),
                title: String(c?.title ?? `Colonne ${idx + 1}`),
                ...(Number(c?.wipLimit) > 0 ? { wipLimit: Math.round(Number(c.wipLimit)) } : {}),
            }))
            : defaultCols;
        const firstColId = columns[0].id;
        const secondColId = columns[1]?.id || firstColId;
        const cards = Array.isArray(partial.cards)
            ? partial.cards.map((card) => ({
                id: String(card?.id || createElementId('kcard')),
                columnId: card?.columnId || firstColId,
                title: String(card?.title ?? ''),
                tag: String(card?.tag || 'Normal'),
                note: String(card?.note || ''),
                owner: String(card?.owner || ''),
                dueDate: String(card?.dueDate || ''),
                subtasks: Array.isArray(card?.subtasks)
                    ? card.subtasks
                        .filter((st) => st && typeof st === 'object')
                        .map((st) => ({
                            id: String(st.id || createElementId('kst')),
                            text: String(st.text ?? ''),
                            done: Boolean(st.done),
                        }))
                    : [],
            }))
            : [
                { id: createElementId('kcard'), columnId: firstColId, title: 'Première piste', tag: 'Prioritaire', note: '', owner: '', dueDate: '', subtasks: [] },
                { id: createElementId('kcard'), columnId: secondColId, title: 'Analyse en cours', tag: 'Normal', note: '', owner: '', dueDate: '', subtasks: [] },
            ];
        return {
            id,
            type: 'kanban',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(360, Number(partial.width ?? 680)),
            height: Math.max(240, Number(partial.height ?? 360)),
            title: String(partial.title ?? 'Tableau Kanban'),
            columns,
            cards,
            color: partial.color || 'zinc',
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'stamp') {
        const kind = String(partial.stampKind || partial.label || 'VALIDÉ');
        const preset = STAMP_PRESETS.find((s) => s.id === kind || s.label === kind);
        return {
            id,
            type: 'stamp',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(110, Number(partial.width ?? 156)),
            height: Math.max(40, Number(partial.height ?? 48)),
            stampKind: kind,
            label: String(partial.label || kind),
            color: partial.color || preset?.color || 'emerald',
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'comment') {
        const replies = Array.isArray(partial.replies)
            ? partial.replies.filter((r) => r && typeof r.text === 'string')
            : [];
        return {
            id,
            type: 'comment',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: 40,
            height: 40,
            resolved: Boolean(partial.resolved),
            authorEmail: String(partial.authorEmail || ''),
            replies,
            color: partial.color || 'amber',
            locked: Boolean(partial.locked),
            zIndex: partial.zIndex ?? 600,
        };
    }

    if (type === 'portal') {
        return {
            id,
            type: 'portal',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(200, Number(partial.width ?? 260)),
            height: Math.max(120, Number(partial.height ?? 148)),
            portalId: String(partial.portalId || createElementId('ptl')),
            title: String(partial.title ?? 'Sous-toile'),
            description: String(partial.description ?? ''),
            color: partial.color || 'violet',
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'matrix') {
        const defaultQuad = MATRIX_PRESETS[0];
        const rawQuads = Array.isArray(partial.quadrants) && partial.quadrants.length > 0
            ? partial.quadrants
            : defaultQuad.quadrants;
        const inferredRows = partial.rows !== undefined
            ? clampMatrixDim(partial.rows, 2)
            : (rawQuads.length === 4 ? 2 : 1);
        const inferredCols = partial.cols !== undefined
            ? clampMatrixDim(partial.cols, 2)
            : (rawQuads.length === 4 ? 2 : clampMatrixDim(rawQuads.length, 2));
        const quadrants = buildMatrixCells(inferredRows, inferredCols, rawQuads);
        const qIds = new Set(quadrants.map((q) => q.id));
        const items = Array.isArray(partial.items)
            ? partial.items
                .filter((it) => it && typeof it.text === 'string')
                .map((it) => ({
                    id: String(it.id || createElementId('mit')),
                    quadrantId: qIds.has(String(it.quadrantId)) ? String(it.quadrantId) : quadrants[0].id,
                    text: String(it.text),
                    note: String(it.note || ''),
                    ...( ['P1', 'P2', 'P3'].includes(it.priority) ? { priority: it.priority } : {} ),
                }))
            : [
                { id: createElementId('mit'), quadrantId: quadrants[0].id, text: 'Action rapide à fort impact', note: '', priority: 'P1' },
                ...(quadrants[1] ? [{ id: createElementId('mit'), quadrantId: quadrants[1].id, text: 'Chantier clé', note: '', priority: 'P2' }] : []),
            ];
        const minW = inferredCols === 1 ? 260 : 320;
        const minH = inferredRows === 1 ? 210 : 300;
        const defaultW = inferredCols >= 3 ? Math.min(920, inferredCols * 220) : 640;
        const defaultH = inferredRows >= 3 ? Math.min(720, inferredRows * 165) : (inferredRows === 1 ? 280 : 480);
        return {
            id,
            type: 'matrix',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(minW, Number(partial.width ?? defaultW)),
            height: Math.max(minH, Number(partial.height ?? defaultH)),
            rows: inferredRows,
            cols: inferredCols,
            showAxes: partial.showAxes !== false,
            title: String(partial.title ?? defaultQuad.title),
            xAxisLabel: String(partial.xAxisLabel ?? defaultQuad.xAxisLabel),
            yAxisLabel: String(partial.yAxisLabel ?? defaultQuad.yAxisLabel),
            quadrants,
            items,
            color: partial.color || 'zinc',
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'notebook') {
        const isCollapsed = partial.collapsed !== undefined
            ? Boolean(partial.collapsed)
            : !(Number(partial.width) >= 360 && Number(partial.height) >= 240);
        const compactWidth = Math.max(165, Number(partial.compactWidth ?? (isCollapsed && partial.width ? partial.width : 232)));
        const compactHeight = Math.max(68, Number(partial.compactHeight ?? (isCollapsed && partial.height ? partial.height : 108)));
        const expandedWidth = Math.max(360, Number(partial.expandedWidth ?? (!isCollapsed && partial.width ? partial.width : 580)));
        const expandedHeight = Math.max(260, Number(partial.expandedHeight ?? (!isCollapsed && partial.height ? partial.height : 480)));
        const contentHtml = typeof partial.contentHtml === 'string' && partial.contentHtml.trim()
            ? partial.contentHtml
            : '<p></p>';
        const contentText = typeof partial.contentText === 'string'
            ? partial.contentText
            : stripHtmlToText(contentHtml);
        return {
            id,
            type: 'notebook',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: isCollapsed ? compactWidth : expandedWidth,
            height: isCollapsed ? compactHeight : expandedHeight,
            compactWidth,
            compactHeight,
            expandedWidth,
            expandedHeight,
            collapsed: isCollapsed,
            title: String(partial.title ?? 'Bloc Carnet'),
            contentHtml,
            contentText,
            color: partial.color || 'zinc',
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'timeline') {
        const validStatuses = ['todo', 'in_progress', 'done'];
        const milestones = Array.isArray(partial.milestones)
            ? partial.milestones
                .filter((m) => m && typeof m.title === 'string')
                .map((m) => ({
                    id: String(m.id || createElementId('mls')),
                    date: String(m.date || 'Étape'),
                    dueDate: String(m.dueDate || ''),
                    title: String(m.title),
                    status: validStatuses.includes(m.status) ? m.status : 'todo',
                    color: m.color || (m.status === 'done' ? 'emerald' : m.status === 'in_progress' ? 'blue' : 'amber'),
                    tag: String(m.tag || ''),
                    owner: String(m.owner || ''),
                    note: String(m.note || ''),
                    subtasks: Array.isArray(m.subtasks)
                        ? m.subtasks
                            .filter((st) => st && typeof st === 'object')
                            .map((st) => ({
                                id: String(st.id || createElementId('mst')),
                                text: String(st.text ?? ''),
                                done: Boolean(st.done),
                            }))
                        : [],
                }))
            : [
                { id: createElementId('mls'), date: 'Sem. 1', dueDate: '', title: 'Cadrage', status: 'done', color: 'emerald', tag: 'Stratégie', owner: '', note: '', subtasks: [] },
                { id: createElementId('mls'), date: 'Sem. 3', dueDate: '', title: 'Prototype', status: 'in_progress', color: 'blue', tag: 'Build', owner: '', note: '', subtasks: [] },
                { id: createElementId('mls'), date: 'Sem. 6', dueDate: '', title: 'Lancement', status: 'todo', color: 'amber', tag: 'Go-Live', owner: '', note: '', subtasks: [] },
            ];
        return {
            id,
            type: 'timeline',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(460, Number(partial.width ?? 740)),
            height: Math.max(210, Number(partial.height ?? 310)),
            title: String(partial.title ?? 'Frise Chronologique'),
            layout: partial.layout === 'vertical' ? 'vertical' : 'horizontal',
            milestones,
            color: partial.color || 'blue',
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'doc') {
        const validKinds = ['h1', 'h2', 'p', 'bullet', 'todo', 'quote', 'divider'];
        const blocks = Array.isArray(partial.blocks) && partial.blocks.length > 0
            ? partial.blocks
                .filter((b) => b && typeof b === 'object')
                .map((b) => ({
                    id: String(b.id || createElementId('blk')),
                    kind: validKinds.includes(b.kind) ? b.kind : 'p',
                    text: b.kind === 'divider' ? '' : String(b.text ?? ''),
                    ...(b.kind === 'todo' ? { done: Boolean(b.done) } : {}),
                }))
            : null;
        const defaultHtml =
            '<h1>Objectif &amp; Contexte</h1>' +
            '<p>Rédigez une note détaillée, des spécifications ou un plan d’action...</p>' +
            '<ul><li><p>Point clé à retenir</p></li></ul>';
        const contentHtml = typeof partial.contentHtml === 'string' && partial.contentHtml.trim()
            ? partial.contentHtml
            : (blocks ? docBlocksToHtml(blocks) : defaultHtml);
        const contentText = typeof partial.contentText === 'string'
            ? partial.contentText
            : stripHtmlToText(contentHtml);
        return {
            id,
            type: 'doc',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(300, Number(partial.width ?? 420)),
            height: Math.max(220, Number(partial.height ?? 340)),
            title: String(partial.title ?? 'Carte Document'),
            contentHtml,
            contentText,
            ...(blocks ? { blocks } : {}),
            color: partial.color || 'zinc',
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'chart') {
        const series = Array.isArray(partial.series) && partial.series.length > 0
            ? partial.series
                .filter((pt) => pt && typeof pt === 'object')
                .map((pt, idx) => ({
                    id: String(pt.id || createElementId('cpt')),
                    label: String(pt.label ?? `Point ${idx + 1}`),
                    value: Number.isFinite(Number(pt.value)) ? Number(pt.value) : 0,
                    color: pt.color && WHITEBOARD_COLOR_MAP[pt.color]
                        ? pt.color
                        : WHITEBOARD_COLORS[(idx + 2) % WHITEBOARD_COLORS.length].id,
                }))
            : [
                { id: createElementId('cpt'), label: 'T1', value: 1200, color: 'blue' },
                { id: createElementId('cpt'), label: 'T2', value: 1850, color: 'emerald' },
                { id: createElementId('cpt'), label: 'T3', value: 2400, color: 'amber' },
                { id: createElementId('cpt'), label: 'T4', value: 3100, color: 'violet' },
            ];
        return {
            id,
            type: 'chart',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(300, Number(partial.width ?? 430)),
            height: Math.max(220, Number(partial.height ?? 300)),
            title: String(partial.title ?? 'Graphique'),
            chartType: ['bar', 'line', 'donut'].includes(partial.chartType) ? partial.chartType : 'bar',
            unit: String(partial.unit ?? ''),
            linkedTableId: partial.linkedTableId ? String(partial.linkedTableId) : null,
            labelColId: partial.labelColId ? String(partial.labelColId) : null,
            valueColId: partial.valueColId ? String(partial.valueColId) : null,
            series,
            color: partial.color || 'blue',
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'scorecard') {
        const rawOpts = Array.isArray(partial.options) && partial.options.length > 0
            ? partial.options
            : [
                { id: createElementId('opt'), name: 'Option A', color: 'blue' },
                { id: createElementId('opt'), name: 'Option B', color: 'emerald' },
                { id: createElementId('opt'), name: 'Option C', color: 'amber' },
            ];
        const options = rawOpts.map((o, idx) => ({
            id: String(o?.id || createElementId('opt')),
            name: String(o?.name ?? `Option ${idx + 1}`),
            color: o?.color && WHITEBOARD_COLOR_MAP[o.color]
                ? o.color
                : WHITEBOARD_COLORS[(idx + 2) % WHITEBOARD_COLORS.length].id,
        }));
        const scaleMax = Number(partial.scaleMax) === 10 ? 10 : 5;
        const criteria = Array.isArray(partial.criteria) && partial.criteria.length > 0
            ? partial.criteria.map((cr, idx) => ({
                id: String(cr?.id || createElementId('crt')),
                name: String(cr?.name ?? `Critère ${idx + 1}`),
                weight: Math.max(1, Math.min(10, Math.round(Number(cr?.weight || 1)))),
                scores: cr?.scores && typeof cr.scores === 'object' ? { ...cr.scores } : {},
            }))
            : [
                {
                    id: createElementId('crt'),
                    name: 'Coût / ROI',
                    weight: 3,
                    scores: Object.fromEntries(options.map((o, i) => [o.id, i === 1 ? 4 : 3])),
                },
                {
                    id: createElementId('crt'),
                    name: 'Rapidité',
                    weight: 2,
                    scores: Object.fromEntries(options.map((o, i) => [o.id, i === 0 ? 5 : 3])),
                },
                {
                    id: createElementId('crt'),
                    name: 'Qualité',
                    weight: 2,
                    scores: Object.fromEntries(options.map((o, i) => [o.id, i === 1 ? 5 : 4])),
                },
            ];
        return {
            id,
            type: 'scorecard',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(380, Number(partial.width ?? 560)),
            height: Math.max(240, Number(partial.height ?? 330)),
            title: String(partial.title ?? 'Comparatif Pondéré'),
            scaleMax,
            options,
            criteria,
            color: partial.color || 'violet',
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'kpi') {
        return {
            id,
            type: 'kpi',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(210, Number(partial.width ?? 270)),
            height: Math.max(140, Number(partial.height ?? 172)),
            title: String(partial.title ?? 'Indicateur Clé'),
            value: String(partial.value ?? '12500'),
            target: String(partial.target ?? '20000'),
            unit: String(partial.unit ?? '€'),
            trend: String(partial.trend ?? '+14%'),
            subtitle: String(partial.subtitle ?? 'Objectif en cours'),
            linkedTableId: partial.linkedTableId ? String(partial.linkedTableId) : null,
            linkedColId: partial.linkedColId ? String(partial.linkedColId) : null,
            color: partial.color || 'emerald',
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'planner_week') {
        const defaultCols = [
            { id: createElementId('pcol'), title: 'Lun' },
            { id: createElementId('pcol'), title: 'Mar' },
            { id: createElementId('pcol'), title: 'Mer' },
            { id: createElementId('pcol'), title: 'Jeu' },
            { id: createElementId('pcol'), title: 'Ven' },
        ];
        const columns = Array.isArray(partial.columns) && partial.columns.length > 0
            ? partial.columns.map((c, idx) => ({ id: String(c?.id || createElementId('pcol')), title: String(c?.title ?? `Jour ${idx + 1}`) }))
            : defaultCols;
        const colIds = new Set(columns.map((c) => c.id));
        const items = Array.isArray(partial.items)
            ? partial.items
                .filter((it) => it && typeof it === 'object')
                .map((it) => ({
                    id: String(it.id || createElementId('pitem')),
                    columnId: colIds.has(String(it.columnId)) ? String(it.columnId) : columns[0].id,
                    time: String(it.time ?? ''),
                    duration: String(it.duration ?? ''),
                    title: String(it.title ?? ''),
                    color: it.color && WHITEBOARD_COLOR_MAP[it.color] ? it.color : 'blue',
                    done: Boolean(it.done),
                    priority: Boolean(it.priority),
                }))
            : [
                { id: createElementId('pitem'), columnId: columns[0].id, time: '09:30', duration: '1h30', title: 'Cadrage & priorités', color: 'blue', done: false, priority: true },
                { id: createElementId('pitem'), columnId: columns[2]?.id || columns[0].id, time: '14:00', duration: '45m', title: 'Revue intermédiaire', color: 'emerald', done: false, priority: false },
            ];
        return {
            id,
            type: 'planner_week',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(460, Number(partial.width ?? 760)),
            height: Math.max(250, Number(partial.height ?? 340)),
            title: String(partial.title ?? 'Planning Semaine'),
            columns,
            items,
            color: partial.color || 'blue',
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'funnel') {
        const steps = Array.isArray(partial.steps) && partial.steps.length > 0
            ? partial.steps
                .filter((s) => s && typeof s === 'object')
                .map((s, idx) => ({
                    id: String(s.id || createElementId('fst')),
                    label: String(s.label ?? `Étape ${idx + 1}`),
                    value: Math.max(0, Number(s.value) || 0),
                    color: s.color && WHITEBOARD_COLOR_MAP[s.color]
                        ? s.color
                        : WHITEBOARD_COLORS[(idx + 2) % WHITEBOARD_COLORS.length].id,
                }))
            : [
                { id: createElementId('fst'), label: 'Visiteurs', value: 5000, color: 'blue' },
                { id: createElementId('fst'), label: 'Leads', value: 650, color: 'violet' },
                { id: createElementId('fst'), label: 'Devis', value: 180, color: 'amber' },
                { id: createElementId('fst'), label: 'Clients', value: 65, color: 'emerald' },
            ];
        return {
            id,
            type: 'funnel',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(320, Number(partial.width ?? 450)),
            height: Math.max(230, Number(partial.height ?? 320)),
            title: String(partial.title ?? 'Tunnel de Conversion'),
            steps,
            color: partial.color || 'violet',
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'profitability') {
        return {
            id,
            type: 'profitability',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(320, Number(partial.width ?? 400)),
            height: Math.max(250, Number(partial.height ?? 320)),
            title: String(partial.title ?? 'Simulateur Rentabilité'),
            unitPrice: Number.isFinite(Number(partial.unitPrice)) ? Number(partial.unitPrice) : 90,
            unitCost: Number.isFinite(Number(partial.unitCost)) ? Number(partial.unitCost) : 30,
            fixedCosts: Number.isFinite(Number(partial.fixedCosts)) ? Number(partial.fixedCosts) : 2400,
            units: Number.isFinite(Number(partial.units)) ? Math.max(0, Number(partial.units)) : 60,
            currency: String(partial.currency ?? '€').slice(0, 6) || '€',
            linkedTableId: partial.linkedTableId ? String(partial.linkedTableId) : null,
            linkedColId: partial.linkedColId ? String(partial.linkedColId) : null,
            color: partial.color || 'emerald',
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'moodboard') {
        const items = Array.isArray(partial.items)
            ? partial.items
                .filter((it) => it && it.src)
                .map((it) => ({
                    id: String(it.id || createElementId('mb')),
                    src: String(it.src),
                    caption: String(it.caption ?? ''),
                }))
            : [];
        const links = Array.isArray(partial.links)
            ? partial.links
                .map((lk) => {
                    if (!lk || !lk.url) return null;
                    const safeUrl = sanitizeExternalHref(lk.url);
                    if (!safeUrl) return null;
                    return {
                        id: String(lk.id || createElementId('mbl')),
                        url: safeUrl,
                        title: String(lk.title ?? ''),
                    };
                })
                .filter(Boolean)
            : [];
        const swatches = Array.isArray(partial.swatches) && partial.swatches.length > 0
            ? partial.swatches.map((s) => String(s)).filter((s) => /^#[0-9a-f]{6}$/i.test(s)).slice(0, 10)
            : ['#18181b', '#3b82f6', '#10b981', '#f59e0b'];
        return {
            id,
            type: 'moodboard',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(320, Number(partial.width ?? 480)),
            height: Math.max(240, Number(partial.height ?? 360)),
            title: String(partial.title ?? 'Moodboard'),
            columns: Number(partial.columns) === 3 ? 3 : 2,
            items,
            links,
            swatches,
            color: partial.color || 'rose',
            locked: Boolean(partial.locked),
            zIndex,
        };
    }

    if (type === 'bookmarks') {
        const items = Array.isArray(partial.items)
            ? partial.items
                .map((it) => {
                    if (!it || !it.url) return null;
                    const safeUrl = sanitizeExternalHref(it.url);
                    if (!safeUrl) return null;
                    return {
                        id: String(it.id || createElementId('bmk')),
                        url: safeUrl,
                        title: String(it.title ?? ''),
                        tag: String(it.tag ?? ''),
                    };
                })
                .filter(Boolean)
            : [];
        return {
            id,
            type: 'bookmarks',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(260, Number(partial.width ?? 360)),
            height: Math.max(200, Number(partial.height ?? 300)),
            title: String(partial.title ?? 'Liens & Ressources'),
            layout: partial.layout === 'grid' ? 'grid' : 'list',
            items,
            color: partial.color || 'blue',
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

export const getPortalYMapNames = (portalId = null) => ({
    elementsKey: portalId ? `portal_els_${portalId}` : 'elements',
    metaKey: portalId ? `portal_meta_${portalId}` : 'meta',
});

export const normalizeWhiteboardData = (raw) => {
    const src = raw && typeof raw === 'object' ? raw : {};
    const list = Array.isArray(src.elements) ? src.elements.filter(e => e && e.id && e.type) : [];
    const portals = {};
    if (src.portals && typeof src.portals === 'object') {
        for (const [pid, pVal] of Object.entries(src.portals)) {
            if (!pid || !pVal || typeof pVal !== 'object') continue;
            portals[pid] = {
                bgStyle: ['dots', 'grid', 'plain'].includes(pVal.bgStyle) ? pVal.bgStyle : 'dots',
                elements: Array.isArray(pVal.elements) ? pVal.elements.filter((e) => e && e.id && e.type) : [],
            };
        }
    }
    const meta = {};
    if (src.meta && typeof src.meta === 'object') {
        if (src.meta.timer && typeof src.meta.timer === 'object') meta.timer = src.meta.timer;
        if (src.meta.workshopLock && typeof src.meta.workshopLock === 'object') meta.workshopLock = src.meta.workshopLock;
        if (Array.isArray(src.meta.snapshots)) meta.snapshots = src.meta.snapshots;
        if (typeof src.meta.bgTint === 'string' && CANVAS_TINTS.some((t) => t.id === src.meta.bgTint)) meta.bgTint = src.meta.bgTint;
    }
    return {
        version: 1,
        bgStyle: ['dots', 'grid', 'plain'].includes(src.bgStyle) ? src.bgStyle : 'dots',
        elements: list,
        ...(Object.keys(portals).length > 0 ? { portals } : {}),
        ...(Object.keys(meta).length > 0 ? { meta } : {}),
    };
};

export const readElementsFromYDoc = (ydoc, portalId = null) => {
    if (!ydoc) return [];
    const { elementsKey } = getPortalYMapNames(portalId);
    const yMap = ydoc.getMap(elementsKey);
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
        if (norm.meta) {
            if (norm.meta.timer && !yMeta.get('timer')) yMeta.set('timer', norm.meta.timer);
            if (norm.meta.workshopLock && !yMeta.get('workshopLock')) yMeta.set('workshopLock', norm.meta.workshopLock);
            if (Array.isArray(norm.meta.snapshots) && !yMeta.get('snapshots')) yMeta.set('snapshots', norm.meta.snapshots);
            if (norm.meta.bgTint && !yMeta.get('bgTint')) yMeta.set('bgTint', norm.meta.bgTint);
        }
        if (yElements.size === 0 && norm.elements.length > 0) {
            for (const el of norm.elements) {
                yElements.set(String(el.id), el);
            }
        }
        if (norm.portals) {
            for (const [pid, pVal] of Object.entries(norm.portals)) {
                const { elementsKey, metaKey } = getPortalYMapNames(pid);
                const pEls = ydoc.getMap(elementsKey);
                const pMeta = ydoc.getMap(metaKey);
                if (!pMeta.get('bgStyle')) pMeta.set('bgStyle', pVal.bgStyle || 'dots');
                if (pEls.size === 0 && Array.isArray(pVal.elements)) {
                    for (const pe of pVal.elements) {
                        pEls.set(String(pe.id), pe);
                    }
                }
            }
        }
    }, 'db-hydrate');
};

export const exportBoardSnapshotFromYDoc = (ydoc, options = {}) => {
    const includeYjsState = options?.includeYjsState !== false;
    const elements = readElementsFromYDoc(ydoc, null);
    const yMeta = ydoc.getMap('meta');
    const bgStyle = yMeta.get('bgStyle') || 'dots';
    const metaOut = {};
    const timerMeta = yMeta.get('timer');
    if (timerMeta && typeof timerMeta === 'object') metaOut.timer = timerMeta;
    const lockMeta = yMeta.get('workshopLock');
    if (lockMeta && typeof lockMeta === 'object') metaOut.workshopLock = lockMeta;
    const snapsMeta = yMeta.get('snapshots');
    if (Array.isArray(snapsMeta) && snapsMeta.length > 0) metaOut.snapshots = snapsMeta;
    const tintMeta = yMeta.get('bgTint');
    if (typeof tintMeta === 'string' && tintMeta !== 'default' && CANVAS_TINTS.some((t) => t.id === tintMeta)) metaOut.bgTint = tintMeta;

    const portals = {};
    if (ydoc?.share && typeof ydoc.share.forEach === 'function') {
        ydoc.share.forEach((_, key) => {
            if (typeof key === 'string' && key.startsWith('portal_els_')) {
                const pid = key.slice('portal_els_'.length);
                if (!pid) return;
                const pElements = readElementsFromYDoc(ydoc, pid);
                const pBg = ydoc.getMap(`portal_meta_${pid}`).get('bgStyle') || 'dots';
                if (pElements.length > 0 || pBg !== 'dots') {
                    portals[pid] = { bgStyle: pBg, elements: pElements };
                }
            }
        });
    }

    return {
        data: {
            version: 1,
            bgStyle,
            elements,
            ...(Object.keys(portals).length > 0 ? { portals } : {}),
            ...(Object.keys(metaOut).length > 0 ? { meta: metaOut } : {}),
        },
        yjs_state: includeYjsState ? Array.from(Y.encodeStateAsUpdate(ydoc)) : null,
        bg_style: bgStyle,
    };
};

export const collectElementSearchParts = (el, allElements = []) => {
    const parts = [];
    if (!el) return parts;
    if (el.title) parts.push(el.title);
    if (el.subtitle) parts.push(el.subtitle);
    if (el.text) parts.push(el.text);
    if (el.label) parts.push(el.label);
    if (el.caption) parts.push(el.caption);
    if (el.note) parts.push(el.note);
    if (el.url) parts.push(el.url);
    if (el.status) parts.push(el.status);
    if (el.description) parts.push(el.description);
    if (el.stampKind) parts.push(el.stampKind);
    if (el.code) parts.push(el.code);
    if (el.owner) parts.push(el.owner);
    if (Array.isArray(el.tags)) parts.push(...el.tags.filter(Boolean));
    if (Array.isArray(el.subtasks)) {
        for (const st of el.subtasks) {
            if (st?.text) parts.push(st.text);
        }
    }
    if (el.type === 'comment' && Array.isArray(el.replies)) {
        for (const r of el.replies) {
            if (r?.text) parts.push(r.text);
        }
    }
    if (el.type === 'kanban') {
        if (Array.isArray(el.columns)) {
            for (const col of el.columns) {
                if (col?.title) parts.push(col.title);
            }
        }
        if (Array.isArray(el.cards)) {
            for (const card of el.cards) {
                if (card?.title) parts.push(card.title);
                if (card?.tag) parts.push(card.tag);
                if (card?.note) parts.push(card.note);
                if (card?.owner) parts.push(card.owner);
                if (Array.isArray(card?.subtasks)) {
                    for (const st of card.subtasks) {
                        if (st?.text) parts.push(st.text);
                    }
                }
            }
        }
    }
    if (el.type === 'checklist' && Array.isArray(el.items)) {
        for (const it of el.items) {
            if (it?.text) parts.push(it.text);
        }
    }
    if (el.type === 'table') {
        if (Array.isArray(el.columns)) {
            for (const col of el.columns) {
                if (col?.label) parts.push(col.label);
            }
        }
        if (Array.isArray(el.rows)) {
            el.rows.forEach((row, rIdx) => {
                if (!row?.cells || typeof row.cells !== 'object') return;
                for (const [colId, val] of Object.entries(row.cells)) {
                    if (typeof val === 'string' && val.trim()) {
                        if (val.trim().startsWith('=')) {
                            const ev = evaluateTableCell(el, rIdx, colId);
                            if (ev?.display) parts.push(ev.display);
                        } else {
                            parts.push(val);
                        }
                    }
                }
            });
        }
    }
    if (el.type === 'doc' || el.type === 'notebook') {
        const plain = el.contentText || stripHtmlToText(el.contentHtml || '');
        if (plain) parts.push(plain);
        if (Array.isArray(el.blocks)) {
            for (const blk of el.blocks) {
                if (blk?.text) parts.push(blk.text);
            }
        }
    }
    if (el.type === 'matrix') {
        if (el.xAxisLabel) parts.push(el.xAxisLabel);
        if (el.yAxisLabel) parts.push(el.yAxisLabel);
        if (Array.isArray(el.quadrants)) {
            for (const q of el.quadrants) {
                if (q?.title) parts.push(q.title);
            }
        }
        if (Array.isArray(el.items)) {
            for (const it of el.items) {
                if (it?.text) parts.push(it.text);
                if (it?.note) parts.push(it.note);
            }
        }
    }
    if (el.type === 'timeline' && Array.isArray(el.milestones)) {
        for (const m of el.milestones) {
            if (m?.date) parts.push(m.date);
            if (m?.title) parts.push(m.title);
            if (m?.tag) parts.push(m.tag);
            if (m?.owner) parts.push(m.owner);
            if (m?.note) parts.push(m.note);
            if (Array.isArray(m?.subtasks)) {
                for (const st of m.subtasks) {
                    if (st?.text) parts.push(st.text);
                }
            }
        }
    }
    if (el.type === 'chart') {
        const resolved = resolveChartSeries(el, allElements);
        for (const pt of resolved.points) {
            if (pt?.label) parts.push(pt.label);
        }
    }
    if (el.type === 'scorecard') {
        if (Array.isArray(el.options)) {
            for (const opt of el.options) {
                if (opt?.name) parts.push(opt.name);
            }
        }
        if (Array.isArray(el.criteria)) {
            for (const cr of el.criteria) {
                if (cr?.name) parts.push(cr.name);
            }
        }
    }
    if (el.type === 'kpi') {
        if (el.value !== undefined) parts.push(String(el.value));
        if (el.target !== undefined) parts.push(String(el.target));
        if (el.unit) parts.push(String(el.unit));
    }
    if (el.type === 'planner_week') {
        if (Array.isArray(el.columns)) {
            for (const col of el.columns) {
                if (col?.title) parts.push(col.title);
            }
        }
        if (Array.isArray(el.items)) {
            for (const it of el.items) {
                if (it?.time) parts.push(it.time);
                if (it?.title) parts.push(it.title);
            }
        }
    }
    if (el.type === 'funnel' && Array.isArray(el.steps)) {
        for (const st of el.steps) {
            if (st?.label) parts.push(st.label);
        }
    }
    if (el.type === 'moodboard') {
        if (Array.isArray(el.items)) {
            for (const it of el.items) {
                if (it?.caption) parts.push(it.caption);
            }
        }
        if (Array.isArray(el.links)) {
            for (const lk of el.links) {
                if (lk?.title) parts.push(lk.title);
                if (lk?.url) parts.push(lk.url);
            }
        }
        if (Array.isArray(el.swatches)) {
            parts.push(...el.swatches);
        }
    }
    if (el.type === 'bookmarks' && Array.isArray(el.items)) {
        for (const it of el.items) {
            if (it?.title) parts.push(it.title);
            if (it?.url) parts.push(it.url);
            if (it?.tag) parts.push(it.tag);
        }
    }
    return parts;
};

const collectSearchableFromList = (list = [], parts = []) => {
    for (const el of list) {
        if (!el) continue;
        parts.push(...collectElementSearchParts(el, list));
    }
};

export const searchCanvasElements = (elements = [], query = '') => {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return [];
    const list = Array.isArray(elements) ? elements : [];
    const map = new Map(list.map((e) => [e.id, e]));
    const hits = [];

    for (const el of list) {
        if (!el || el.type === 'path') continue;
        const parts = collectElementSearchParts(el, list);
        const joined = parts.join(' · ');
        if (!joined.toLowerCase().includes(q)) continue;
        const box = getElementBoundingBox(el, map);
        const title = el.title || el.text || el.label || el.stampKind || el.caption || el.url || el.type;
        const matchPart = parts.find((p) => String(p).toLowerCase().includes(q)) || joined;
        hits.push({
            id: el.id,
            type: el.type,
            title: String(title || el.type).slice(0, 60),
            snippet: String(matchPart).slice(0, 90),
            box,
        });
    }
    return hits;
};

export const extractSearchableWhiteboardText = (board) => {
    const norm = normalizeWhiteboardData(board?.data);
    const parts = [];
    collectSearchableFromList(norm.elements, parts);
    if (norm.portals) {
        for (const pVal of Object.values(norm.portals)) {
            if (Array.isArray(pVal?.elements)) {
                collectSearchableFromList(pVal.elements, parts);
            }
        }
    }
    return parts.join(' ').trim();
};

// --- DESSIN LIBRE VECTORIEL (STYLO, SURLIGNEUR & GOMME) ---

export const simplifyPathPoints = (rawPoints = [], minDist = 3) => {
    if (!Array.isArray(rawPoints) || rawPoints.length <= 2) return rawPoints || [];
    const out = [rawPoints[0]];
    const minDistSq = minDist * minDist;
    for (let i = 1; i < rawPoints.length - 1; i++) {
        const prev = out[out.length - 1];
        const cur = rawPoints[i];
        const dx = cur[0] - prev[0];
        const dy = cur[1] - prev[1];
        if (dx * dx + dy * dy >= minDistSq) {
            out.push(cur);
        }
    }
    out.push(rawPoints[rawPoints.length - 1]);
    return out;
};

export const normalizePathPointsToBox = (rawPoints = [], strokeWidth = 3.5) => {
    const clean = simplifyPathPoints(rawPoints, 2.5);
    if (clean.length === 0) {
        return { x: 0, y: 0, width: 20, height: 20, points: [[10, 10]] };
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [px, py] of clean) {
        if (px < minX) minX = px;
        if (py < minY) minY = py;
        if (px > maxX) maxX = px;
        if (py > maxY) maxY = py;
    }
    const pad = Math.max(8, Math.ceil(strokeWidth));
    const bx = Math.round(minX - pad);
    const by = Math.round(minY - pad);
    const bw = Math.max(20, Math.round(maxX - minX + pad * 2));
    const bh = Math.max(20, Math.round(maxY - minY + pad * 2));
    const localPoints = clean.map(([px, py]) => [
        Math.round((px - bx) * 10) / 10,
        Math.round((py - by) * 10) / 10,
    ]);
    return { x: bx, y: by, width: bw, height: bh, points: localPoints };
};

export const pointsToSmoothSvgPath = (points = []) => {
    if (!Array.isArray(points) || points.length === 0) return '';
    if (points.length === 1) {
        const [x, y] = points[0];
        return `M ${x} ${y} L ${x + 0.1} ${y + 0.1}`;
    }
    if (points.length === 2) {
        return `M ${points[0][0]} ${points[0][1]} L ${points[1][0]} ${points[1][1]}`;
    }
    let d = `M ${points[0][0]} ${points[0][1]}`;
    for (let i = 1; i < points.length - 1; i++) {
        const [cx, cy] = points[i];
        const [nx, ny] = points[i + 1];
        const mx = Math.round(((cx + nx) / 2) * 10) / 10;
        const my = Math.round(((cy + ny) / 2) * 10) / 10;
        d += ` Q ${cx} ${cy} ${mx} ${my}`;
    }
    const last = points[points.length - 1];
    d += ` L ${last[0]} ${last[1]}`;
    return d;
};

const distToSegmentSq = (px, py, ax, ay, bx, by) => {
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    if (lenSq === 0) return (px - ax) ** 2 + (py - ay) ** 2;
    let t = ((px - ax) * abx + (py - ay) * aby) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const projX = ax + t * abx;
    const projY = ay + t * aby;
    return (px - projX) ** 2 + (py - projY) ** 2;
};

export const pathIntersectsPoint = (pathEl, worldPt, eraserRadius = 14) => {
    if (!pathEl || pathEl.type !== 'path' || !worldPt) return false;
    const strokeHalf = (Number(pathEl.strokeWidth) || 3.5) / 2;
    const tol = eraserRadius + strokeHalf;
    const bx = Number(pathEl.x || 0);
    const by = Number(pathEl.y || 0);
    const bw = Number(pathEl.width || 0);
    const bh = Number(pathEl.height || 0);

    if (
        worldPt.x < bx - tol ||
        worldPt.x > bx + bw + tol ||
        worldPt.y < by - tol ||
        worldPt.y > by + bh + tol
    ) {
        return false;
    }

    const pts = Array.isArray(pathEl.points) ? pathEl.points : [];
    if (pts.length === 0) return false;
    const baseW = Math.max(10, Number(pathEl.baseWidth || bw || 40));
    const baseH = Math.max(10, Number(pathEl.baseHeight || bh || 40));
    const scaleX = bw > 0 ? baseW / bw : 1;
    const scaleY = bh > 0 ? baseH / bh : 1;
    const tolSq = tol * tol;
    const lx = (worldPt.x - bx) * scaleX;
    const ly = (worldPt.y - by) * scaleY;

    if (pts.length === 1) {
        return (lx - pts[0][0]) ** 2 + (ly - pts[0][1]) ** 2 <= tolSq;
    }
    for (let i = 0; i < pts.length - 1; i++) {
        if (distToSegmentSq(lx, ly, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]) <= tolSq) {
            return true;
        }
    }
    return false;
};

// --- MINDMAP SUR TOILE (PLACEMENT & REPLI DE BRANCHES) ---

export const computeMindmapChildPlacement = (parentEl, direction = 'right', elements = []) => {
    const childW = 208;
    const childH = 70;
    const gapX = 112;
    const gapY = 86;

    const px = Number(parentEl?.x || 0);
    const py = Number(parentEl?.y || 0);
    const pw = Number(parentEl?.width || 224);
    const ph = Number(parentEl?.height || 78);

    let baseX = px + pw + gapX;
    let baseY = py + ph / 2 - childH / 2;
    let fromAnchor = 'right';
    let toAnchor = 'left';

    if (direction === 'left') {
        baseX = px - childW - gapX;
        baseY = py + ph / 2 - childH / 2;
        fromAnchor = 'left';
        toAnchor = 'right';
    } else if (direction === 'bottom') {
        baseX = px + pw / 2 - childW / 2;
        baseY = py + ph + gapY;
        fromAnchor = 'bottom';
        toAnchor = 'top';
    } else if (direction === 'top') {
        baseX = px + pw / 2 - childW / 2;
        baseY = py - childH - gapY;
        fromAnchor = 'top';
        toAnchor = 'bottom';
    }

    const others = (elements || []).filter((e) => e && e.id !== parentEl?.id && e.type !== 'connector' && e.type !== 'frame' && e.type !== 'path');
    const horizontalAxis = direction === 'right' || direction === 'left';
    const stepOffsets = [0, 96, -96, 192, -192, 288, -288, 384, -384, 480, -480];

    for (const off of stepOffsets) {
        const cx = Math.round(horizontalAxis ? baseX : baseX + off);
        const cy = Math.round(horizontalAxis ? baseY + off : baseY);
        const probe = { x: cx - 14, y: cy - 14, width: childW + 28, height: childH + 28 };
        const collides = others.some((o) =>
            rectsIntersect(probe, { x: Number(o.x || 0), y: Number(o.y || 0), width: Number(o.width || 208), height: Number(o.height || 70) })
        );
        if (!collides) {
            return { x: cx, y: cy, width: childW, height: childH, fromAnchor, toAnchor };
        }
    }

    return {
        x: Math.round(baseX + (horizontalAxis ? 0 : 120)),
        y: Math.round(baseY + (horizontalAxis ? 120 : 0)),
        width: childW,
        height: childH,
        fromAnchor,
        toAnchor,
    };
};

export const getMindmapVisibilityState = (elements = []) => {
    const nodes = (elements || []).filter((e) => e && e.type === 'mindmap_node');
    const childrenByParent = new Map();
    for (const n of nodes) {
        if (!n.parentId) continue;
        const arr = childrenByParent.get(n.parentId) || [];
        arr.push(n.id);
        childrenByParent.set(n.parentId, arr);
    }

    const collectDescendants = (rootId, visited = new Set()) => {
        const kids = childrenByParent.get(rootId) || [];
        for (const kid of kids) {
            if (visited.has(kid)) continue;
            visited.add(kid);
            collectDescendants(kid, visited);
        }
        return visited;
    };

    const hiddenIds = new Set();
    const collapsedCounts = new Map();

    for (const n of nodes) {
        if (n.collapsed) {
            const desc = collectDescendants(n.id);
            collapsedCounts.set(n.id, desc.size);
            desc.forEach((id) => hiddenIds.add(id));
        }
    }

    return { hiddenIds, collapsedCounts, childrenByParent };
};

// --- TOTAUX & FORMULES MINI-TABLEUR ---

export const columnIndexToLetters = (index = 0) => {
    let n = Math.max(0, Math.floor(Number(index) || 0));
    let out = '';
    while (n >= 0) {
        out = String.fromCharCode(65 + (n % 26)) + out;
        n = Math.floor(n / 26) - 1;
    }
    return out;
};

export const lettersToColumnIndex = (letters = '') => {
    const clean = String(letters || '').trim().toUpperCase();
    if (!/^[A-Z]+$/.test(clean)) return -1;
    let idx = 0;
    for (let i = 0; i < clean.length; i++) {
        idx = idx * 26 + (clean.charCodeAt(i) - 64);
    }
    return idx - 1;
};

export const parseCellRef = (token = '') => {
    const m = /^([A-Za-z]+)(\d+)$/.exec(String(token || '').trim());
    if (!m) return null;
    const colIdx = lettersToColumnIndex(m[1]);
    const rowIdx = Number(m[2]) - 1;
    if (colIdx < 0 || rowIdx < 0) return null;
    return { colIdx, rowIdx };
};

export const parseStrictNumericCell = (raw) => {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
    if (typeof raw !== 'string') return null;
    let cleaned = raw.trim();
    if (!cleaned || cleaned.startsWith('=')) return null;
    const hasPercent = cleaned.endsWith('%');
    cleaned = cleaned.replace(/\s+/g, '').replace(/€/g, '').replace(/%$/g, '').replace(',', '.');
    if (!cleaned || !/^-?\d+(?:\.\d+)?$/.test(cleaned)) return null;
    const n = Number(cleaned);
    if (!Number.isFinite(n)) return null;
    return hasPercent ? n / 100 : n;
};

export const formatTableNumber = (num, colType = 'text') => {
    if (!Number.isFinite(num)) return '#ERR!';
    const rounded = Math.round(num * 100) / 100;
    const formatted = rounded.toLocaleString('fr-FR', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    });
    if (colType === 'currency') return `${formatted} €`;
    if (colType === 'percent') return `${formatted} %`;
    return formatted;
};

const evaluateFormulaExpression = (expr, tableEl, visited) => {
    const cols = Array.isArray(tableEl?.columns) ? tableEl.columns : [];
    const rows = Array.isArray(tableEl?.rows) ? tableEl.rows : [];
    const hasSemicolon = expr.includes(';');

    // Tokenizer
    const tokens = [];
    let i = 0;
    let openCallParens = 0;
    const parenIsCallStack = [];
    while (i < expr.length) {
        const ch = expr[i];
        if (/\s/.test(ch)) {
            i++;
            continue;
        }
        if ('+-*/();,:'.includes(ch)) {
            if (ch === '(') {
                const isCall = tokens.length > 0 && tokens[tokens.length - 1].type === 'id';
                parenIsCallStack.push(isCall);
                if (isCall) openCallParens++;
            } else if (ch === ')') {
                const wasCall = parenIsCallStack.pop();
                if (wasCall) openCallParens = Math.max(0, openCallParens - 1);
            }
            tokens.push({ type: ch, val: ch });
            i++;
            continue;
        }
        if (/[0-9.]/.test(ch)) {
            let numStr = '';
            while (i < expr.length) {
                const c = expr[i];
                if (/[0-9.]/.test(c)) {
                    numStr += c;
                    i++;
                } else if (c === ',' && (hasSemicolon || openCallParens === 0) && /[0-9]/.test(expr[i + 1] || '')) {
                    numStr += '.';
                    i++;
                } else {
                    break;
                }
            }
            if (numStr.split('.').length > 2 || numStr === '.') return { error: 'ERR' };
            let pct = false;
            if (expr[i] === '%') {
                pct = true;
                i++;
            }
            const v = Number(numStr);
            if (!Number.isFinite(v)) return { error: 'ERR' };
            tokens.push({ type: 'num', val: pct ? v / 100 : v });
            continue;
        }
        if (/[A-Za-zÀ-ÿ_]/.test(ch)) {
            let ident = '';
            while (i < expr.length && /[A-Za-zÀ-ÿ0-9_]/.test(expr[i])) {
                ident += expr[i++];
            }
            tokens.push({ type: 'id', val: ident });
            continue;
        }
        return { error: 'ERR' };
    }

    let pos = 0;
    const peek = () => tokens[pos] || null;
    const consume = () => tokens[pos++] || null;

    const getCellNumeric = (colIdx, rowIdx) => {
        if (colIdx < 0 || colIdx >= cols.length || rowIdx < 0 || rowIdx >= rows.length) {
            return { error: 'REF' };
        }
        const ev = evaluateTableCell(tableEl, rowIdx, cols[colIdx].id, visited);
        if (ev.error) return { error: ev.error };
        return { value: ev.numeric ?? 0, hasValue: ev.numeric !== null };
    };

    const collectArgValues = () => {
        const nums = [];
        while (peek() && peek().type !== ')') {
            const first = peek();
            const second = tokens[pos + 1];
            const third = tokens[pos + 2];
            if (
                first?.type === 'id' &&
                second?.type === ':' &&
                third?.type === 'id'
            ) {
                const start = parseCellRef(first.val);
                const end = parseCellRef(third.val);
                if (!start || !end) return { error: 'REF' };
                pos += 3;
                const cMin = Math.min(start.colIdx, end.colIdx);
                const cMax = Math.max(start.colIdx, end.colIdx);
                const rMin = Math.min(start.rowIdx, end.rowIdx);
                const rMax = Math.max(start.rowIdx, end.rowIdx);
                if (cMax >= cols.length || rMax >= rows.length) return { error: 'REF' };
                for (let r = rMin; r <= rMax; r++) {
                    for (let c = cMin; c <= cMax; c++) {
                        const res = getCellNumeric(c, r);
                        if (res.error) return { error: res.error };
                        if (res.hasValue) nums.push(res.value);
                    }
                }
            } else {
                const valRes = parseAddSub();
                if (valRes.error) return valRes;
                nums.push(valRes.value);
            }
            if (peek()?.type === ';' || peek()?.type === ',') {
                consume();
            } else {
                break;
            }
        }
        return { nums };
    };

    const parsePrimary = () => {
        const tok = peek();
        if (!tok) return { error: 'ERR' };
        if (tok.type === 'num') {
            consume();
            return { value: tok.val };
        }
        if (tok.type === '(') {
            consume();
            const inner = parseAddSub();
            if (inner.error) return inner;
            if (peek()?.type !== ')') return { error: 'ERR' };
            consume();
            return inner;
        }
        if (tok.type === 'id') {
            consume();
            if (peek()?.type === '(') {
                consume();
                const argsRes = collectArgValues();
                if (argsRes.error) return argsRes;
                if (peek()?.type !== ')') return { error: 'ERR' };
                consume();
                const fn = tok.val.toUpperCase();
                const arr = argsRes.nums;
                if (fn === 'SOMME' || fn === 'SUM') {
                    return { value: arr.reduce((a, b) => a + b, 0) };
                }
                if (fn === 'MOY' || fn === 'MOYENNE' || fn === 'AVG' || fn === 'AVERAGE') {
                    return { value: arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0 };
                }
                if (fn === 'MIN') {
                    return { value: arr.length > 0 ? Math.min(...arr) : 0 };
                }
                if (fn === 'MAX') {
                    return { value: arr.length > 0 ? Math.max(...arr) : 0 };
                }
                if (fn === 'NB' || fn === 'COUNT') {
                    return { value: arr.length };
                }
                if (fn === 'ABS') {
                    return { value: Math.abs(arr[0] ?? 0) };
                }
                if (fn === 'ARR' || fn === 'ROUND') {
                    const decimals = Math.max(0, Math.min(6, Math.round(arr[1] ?? 0)));
                    const factor = 10 ** decimals;
                    return { value: Math.round((arr[0] ?? 0) * factor) / factor };
                }
                return { error: 'NAME' };
            }
            const ref = parseCellRef(tok.val);
            if (!ref) return { error: 'NAME' };
            const cellRes = getCellNumeric(ref.colIdx, ref.rowIdx);
            if (cellRes.error) return { error: cellRes.error };
            return { value: cellRes.value };
        }
        return { error: 'ERR' };
    };

    const parseUnary = () => {
        const tok = peek();
        if (tok?.type === '-') {
            consume();
            const r = parseUnary();
            return r.error ? r : { value: -r.value };
        }
        if (tok?.type === '+') {
            consume();
            return parseUnary();
        }
        return parsePrimary();
    };

    const parseMulDiv = () => {
        let left = parseUnary();
        if (left.error) return left;
        while (peek()?.type === '*' || peek()?.type === '/') {
            const op = consume().type;
            const right = parseUnary();
            if (right.error) return right;
            if (op === '/') {
                if (Math.abs(right.value) < 1e-12) return { error: 'DIV/0' };
                left = { value: left.value / right.value };
            } else {
                left = { value: left.value * right.value };
            }
        }
        return left;
    };

    function parseAddSub() {
        let left = parseMulDiv();
        if (left.error) return left;
        while (peek()?.type === '+' || peek()?.type === '-') {
            const op = consume().type;
            const right = parseMulDiv();
            if (right.error) return right;
            left = { value: op === '+' ? left.value + right.value : left.value - right.value };
        }
        return left;
    }

    if (tokens.length === 0) return { error: 'ERR' };
    const result = parseAddSub();
    if (result.error) return result;
    if (pos < tokens.length) return { error: 'ERR' };
    if (!Number.isFinite(result.value)) return { error: 'ERR' };
    return { value: result.value };
};

export const evaluateTableCell = (tableEl, rowIdx, colId, visited = new Set()) => {
    const cols = Array.isArray(tableEl?.columns) ? tableEl.columns : [];
    const rows = Array.isArray(tableEl?.rows) ? tableEl.rows : [];
    const col = cols.find((c) => c.id === colId);
    const colType = col?.type || 'text';
    const raw = rows[rowIdx]?.cells?.[colId];

    if (colType === 'check') {
        return {
            display: raw ? 'Oui' : 'Non',
            numeric: raw ? 1 : 0,
            isFormula: false,
            error: null,
            raw,
        };
    }
    if (colType === 'tag') {
        return {
            display: String(raw || 'À faire'),
            numeric: null,
            isFormula: false,
            error: null,
            raw,
        };
    }

    const str = raw === undefined || raw === null ? '' : String(raw);
    const trimmed = str.trim();
    if (trimmed.startsWith('=')) {
        const key = `${rowIdx}:${colId}`;
        if (visited.has(key)) {
            return { display: '#CYCLE!', numeric: null, isFormula: true, error: 'CYCLE', raw: str };
        }
        const nextVisited = new Set(visited);
        nextVisited.add(key);
        const expr = trimmed.slice(1).trim();
        const evalRes = evaluateFormulaExpression(expr, tableEl, nextVisited);
        if (evalRes.error) {
            const label = evalRes.error === 'DIV/0' ? '#DIV/0!' : `#${evalRes.error}!`;
            return { display: label, numeric: null, isFormula: true, error: evalRes.error, raw: str };
        }
        const val = evalRes.value;
        const display = colType === 'percent'
            ? formatTableNumber(val * 100, 'percent')
            : formatTableNumber(val, colType);
        return {
            display,
            numeric: val,
            isFormula: true,
            error: null,
            raw: str,
        };
    }

    const num = parseStrictNumericCell(raw);
    if (num !== null) {
        const alreadyPct = trimmed.endsWith('%');
        const effectiveNumeric = colType === 'percent' && !alreadyPct ? num / 100 : num;
        const displayNum = colType === 'percent'
            ? (alreadyPct ? num * 100 : num)
            : num;
        return {
            display: ['currency', 'percent', 'number'].includes(colType) ? formatTableNumber(displayNum, colType) : trimmed,
            numeric: effectiveNumeric,
            isFormula: false,
            error: null,
            raw: str,
        };
    }

    return {
        display: str,
        numeric: null,
        isFormula: false,
        error: null,
        raw: str,
    };
};

export const computeTableColumnTotals = (tableEl) => {
    const totals = {};
    if (!tableEl || tableEl.type !== 'table') return totals;
    const cols = Array.isArray(tableEl.columns) ? tableEl.columns : [];
    const rows = Array.isArray(tableEl.rows) ? tableEl.rows : [];

    for (const col of cols) {
        if (!col || col.type === 'check' || col.type === 'tag') continue;
        let sum = 0;
        let numericCount = 0;
        let nonNumericSeen = false;

        for (let rIdx = 0; rIdx < rows.length; rIdx++) {
            const raw = rows[rIdx]?.cells?.[col.id];
            if (raw === undefined || raw === null || String(raw).trim() === '') continue;
            const ev = evaluateTableCell(tableEl, rIdx, col.id);
            if (ev.error || ev.numeric === null) {
                nonNumericSeen = true;
                break;
            }
            sum += ev.numeric;
            numericCount += 1;
        }

        if (!nonNumericSeen && numericCount > 0) {
            const roundedSum = Math.round(sum * 100) / 100;
            const avg = Math.round((sum / numericCount) * 100) / 100;
            totals[col.id] = {
                sum: roundedSum,
                avg,
                count: numericCount,
                type: col.type || 'text',
            };
        }
    }
    return totals;
};

// --- ALIGNEMENT & DISTRIBUTION MULTI-SÉLECTION ---

export const alignElements = (elements = [], mode = 'left') => {
    const unlocked = (elements || []).filter((e) => e && !e.locked && e.type !== 'connector');
    if (unlocked.length < 2) return [];

    const minX = Math.min(...unlocked.map((e) => Number(e.x || 0)));
    const maxX = Math.max(...unlocked.map((e) => Number(e.x || 0) + Number(e.width || 0)));
    const minY = Math.min(...unlocked.map((e) => Number(e.y || 0)));
    const maxY = Math.max(...unlocked.map((e) => Number(e.y || 0) + Number(e.height || 0)));
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;

    return unlocked.map((e) => {
        const w = Number(e.width || 0);
        const h = Number(e.height || 0);
        let nx = Number(e.x || 0);
        let ny = Number(e.y || 0);
        if (mode === 'left') nx = minX;
        else if (mode === 'center') nx = Math.round(midX - w / 2);
        else if (mode === 'right') nx = maxX - w;
        else if (mode === 'top') ny = minY;
        else if (mode === 'middle') ny = Math.round(midY - h / 2);
        else if (mode === 'bottom') ny = maxY - h;
        return { id: e.id, x: Math.round(nx), y: Math.round(ny) };
    });
};

export const distributeElements = (elements = [], axis = 'x') => {
    const unlocked = (elements || []).filter((e) => e && !e.locked && e.type !== 'connector');
    if (unlocked.length < 3) return [];

    if (axis === 'x') {
        const sorted = [...unlocked].sort((a, b) => Number(a.x || 0) - Number(b.x || 0));
        const firstCenter = Number(sorted[0].x || 0) + Number(sorted[0].width || 0) / 2;
        const last = sorted[sorted.length - 1];
        const lastCenter = Number(last.x || 0) + Number(last.width || 0) / 2;
        const step = (lastCenter - firstCenter) / (sorted.length - 1);
        return sorted.map((e, idx) => ({
            id: e.id,
            x: Math.round(firstCenter + step * idx - Number(e.width || 0) / 2),
            y: Number(e.y || 0),
        }));
    }

    const sorted = [...unlocked].sort((a, b) => Number(a.y || 0) - Number(b.y || 0));
    const firstCenter = Number(sorted[0].y || 0) + Number(sorted[0].height || 0) / 2;
    const last = sorted[sorted.length - 1];
    const lastCenter = Number(last.y || 0) + Number(last.height || 0) / 2;
    const step = (lastCenter - firstCenter) / (sorted.length - 1);
    return sorted.map((e, idx) => ({
        id: e.id,
        x: Number(e.x || 0),
        y: Math.round(firstCenter + step * idx - Number(e.height || 0) / 2),
    }));
};

// --- RANGEMENT EN GRILLE (TIDY UP) & GUIDES MAGNÉTIQUES ---

export const tidyUpElements = (elements = [], options = {}) => {
    const unlocked = (elements || []).filter(
        (e) => e && !e.locked && e.type !== 'connector' && e.type !== 'frame'
    );
    if (unlocked.length < 2) return [];

    const gap = Math.max(8, Number(options.gap ?? 24));
    const minX = Math.round(Math.min(...unlocked.map((e) => Number(e.x || 0))));
    const minY = Math.round(Math.min(...unlocked.map((e) => Number(e.y || 0))));
    const avgH = unlocked.reduce((acc, e) => acc + Number(e.height || 120), 0) / unlocked.length;
    const bandUnit = Math.max(40, avgH * 0.55);

    const ordered = [...unlocked].sort((a, b) => {
        const ba = Math.round(Number(a.y || 0) / bandUnit);
        const bb = Math.round(Number(b.y || 0) / bandUnit);
        if (ba !== bb) return ba - bb;
        return Number(a.x || 0) - Number(b.x || 0);
    });

    const cols = Number(options.cols) > 0
        ? Math.max(1, Math.round(Number(options.cols)))
        : Math.min(4, Math.max(2, Math.ceil(Math.sqrt(ordered.length))));

    const rows = [];
    for (let i = 0; i < ordered.length; i += cols) {
        rows.push(ordered.slice(i, i + cols));
    }

    const colWidths = new Array(cols).fill(0);
    const rowHeights = rows.map((row) =>
        row.reduce((mh, el) => Math.max(mh, Number(el.height || 100)), 0)
    );
    rows.forEach((row) => {
        row.forEach((el, cIdx) => {
            colWidths[cIdx] = Math.max(colWidths[cIdx], Number(el.width || 160));
        });
    });

    const colX = [];
    let cx = minX;
    for (let c = 0; c < cols; c++) {
        colX[c] = cx;
        cx += colWidths[c] + gap;
    }

    const out = [];
    let cy = minY;
    rows.forEach((row, rIdx) => {
        row.forEach((el, cIdx) => {
            out.push({
                id: el.id,
                x: Math.round(colX[cIdx]),
                y: Math.round(cy),
            });
        });
        cy += rowHeights[rIdx] + gap;
    });
    return out;
};

export const computeSmartSnapGuides = ({ movingBox, neighborBoxes = [], threshold = 6 }) => {
    if (!movingBox || !Array.isArray(neighborBoxes) || neighborBoxes.length === 0) {
        return { dx: 0, dy: 0, guides: [] };
    }

    const mLeft = Number(movingBox.x || 0);
    const mW = Number(movingBox.width || 0);
    const mRight = mLeft + mW;
    const mCx = mLeft + mW / 2;

    const mTop = Number(movingBox.y || 0);
    const mH = Number(movingBox.height || 0);
    const mBottom = mTop + mH;
    const mCy = mTop + mH / 2;

    const mXAnchors = [mLeft, mCx, mRight];
    const mYAnchors = [mTop, mCy, mBottom];

    let bestDx = 0;
    let bestDistX = Number(threshold) + 0.001;
    let snapTargetX = null;

    let bestDy = 0;
    let bestDistY = Number(threshold) + 0.001;
    let snapTargetY = null;

    const cleanNeighbors = [];
    for (const nb of neighborBoxes) {
        if (!nb) continue;
        const x = Number(nb.x || 0);
        const y = Number(nb.y || 0);
        const w = Number(nb.width || 0);
        const h = Number(nb.height || 0);
        const nx = [x, x + w / 2, x + w];
        const ny = [y, y + h / 2, y + h];
        cleanNeighbors.push({ x, y, w, h, nx, ny });

        for (const tx of nx) {
            for (const mx of mXAnchors) {
                const diff = tx - mx;
                const dist = Math.abs(diff);
                if (dist < bestDistX) {
                    bestDistX = dist;
                    bestDx = diff;
                    snapTargetX = tx;
                }
            }
        }
        for (const ty of ny) {
            for (const my of mYAnchors) {
                const diff = ty - my;
                const dist = Math.abs(diff);
                if (dist < bestDistY) {
                    bestDistY = dist;
                    bestDy = diff;
                    snapTargetY = ty;
                }
            }
        }
    }

    const guides = [];
    const tol = 0.75;

    if (snapTargetX !== null) {
        let minY = mTop + bestDy;
        let maxY = mBottom + bestDy;
        for (const nb of cleanNeighbors) {
            if (nb.nx.some((v) => Math.abs(v - snapTargetX) <= tol)) {
                minY = Math.min(minY, nb.y);
                maxY = Math.max(maxY, nb.y + nb.h);
            }
        }
        guides.push({ axis: 'x', pos: Math.round(snapTargetX), start: Math.round(minY - 12), end: Math.round(maxY + 12) });
    }

    if (snapTargetY !== null) {
        let minX = mLeft + bestDx;
        let maxX = mRight + bestDx;
        for (const nb of cleanNeighbors) {
            if (nb.ny.some((v) => Math.abs(v - snapTargetY) <= tol)) {
                minX = Math.min(minX, nb.x);
                maxX = Math.max(maxX, nb.x + nb.w);
            }
        }
        guides.push({ axis: 'y', pos: Math.round(snapTargetY), start: Math.round(minX - 12), end: Math.round(maxX + 12) });
    }

    return {
        dx: snapTargetX !== null ? Math.round(bestDx) : 0,
        dy: snapTargetY !== null ? Math.round(bestDy) : 0,
        guides,
    };
};

// --- RÉSOLUTION DONNÉES GRAPHIQUE, KPI & COMPARATIF PONDÉRÉ ---

export const resolveChartSeries = (chartEl, allElements = []) => {
    const manualSeries = Array.isArray(chartEl?.series) ? chartEl.series : [];
    const cleanManual = manualSeries.map((pt, idx) => ({
        id: String(pt?.id || `pt_${idx}`),
        label: String(pt?.label ?? `Point ${idx + 1}`),
        value: Number.isFinite(Number(pt?.value)) ? Number(pt.value) : 0,
        color: pt?.color && WHITEBOARD_COLOR_MAP[pt.color]
            ? pt.color
            : WHITEBOARD_COLORS[(idx + 2) % WHITEBOARD_COLORS.length].id,
    }));

    if (!chartEl?.linkedTableId) {
        return {
            points: cleanManual,
            unit: String(chartEl?.unit || ''),
            isLinked: false,
            tableMissing: false,
            linkedTableTitle: '',
        };
    }

    const tableEl = (allElements || []).find(
        (e) => e && e.type === 'table' && String(e.id) === String(chartEl.linkedTableId)
    );
    if (!tableEl) {
        return {
            points: cleanManual,
            unit: String(chartEl?.unit || ''),
            isLinked: true,
            tableMissing: true,
            linkedTableTitle: '',
        };
    }

    const cols = Array.isArray(tableEl.columns) ? tableEl.columns : [];
    const rows = Array.isArray(tableEl.rows) ? tableEl.rows : [];
    const labelCol =
        cols.find((c) => String(c.id) === String(chartEl.labelColId)) ||
        cols.find((c) => c.type === 'text' || c.type === 'tag') ||
        cols[0];
    const valueCol =
        cols.find((c) => String(c.id) === String(chartEl.valueColId)) ||
        cols.find((c) => ['currency', 'number', 'percent'].includes(c.type)) ||
        cols.find((c) => c.id !== labelCol?.id && c.type !== 'check') ||
        cols[cols.length - 1];

    if (!valueCol) {
        return {
            points: [],
            unit: String(chartEl?.unit || ''),
            isLinked: true,
            tableMissing: false,
            linkedTableTitle: tableEl.title || 'Tableau',
        };
    }

    const points = rows.map((row, rIdx) => {
        const rawLabel = labelCol ? row?.cells?.[labelCol.id] : `Ligne ${rIdx + 1}`;
        const ev = evaluateTableCell(tableEl, rIdx, valueCol.id);
        let val = Number.isFinite(ev?.numeric) ? ev.numeric : 0;
        if (valueCol.type === 'percent') val = Math.round(val * 10000) / 100;
        else val = Math.round(val * 100) / 100;
        return {
            id: String(row?.id || `row_${rIdx}`),
            label: String(rawLabel || `Ligne ${rIdx + 1}`).trim() || `Ligne ${rIdx + 1}`,
            value: val,
            color: WHITEBOARD_COLORS[(rIdx + 2) % WHITEBOARD_COLORS.length].id,
        };
    });

    const autoUnit = valueCol.type === 'currency' ? '€' : valueCol.type === 'percent' ? '%' : String(chartEl?.unit || '');
    return {
        points,
        unit: autoUnit,
        isLinked: true,
        tableMissing: false,
        linkedTableTitle: tableEl.title || 'Tableau',
    };
};

export const resolveKpiMetrics = (kpiEl, allElements = []) => {
    let rawValStr = String(kpiEl?.value ?? '0');
    let unit = String(kpiEl?.unit ?? '');
    let isLinked = false;
    let tableMissing = false;
    let linkedTableTitle = '';

    if (kpiEl?.linkedTableId) {
        isLinked = true;
        const tableEl = (allElements || []).find(
            (e) => e && e.type === 'table' && String(e.id) === String(kpiEl.linkedTableId)
        );
        if (!tableEl) {
            tableMissing = true;
        } else {
            linkedTableTitle = tableEl.title || 'Tableau';
            const totals = computeTableColumnTotals(tableEl);
            const targetColId = (kpiEl.linkedColId && totals[kpiEl.linkedColId])
                ? kpiEl.linkedColId
                : Object.keys(totals)[0];
            if (targetColId && totals[targetColId]) {
                const t = totals[targetColId];
                const num = t.type === 'percent' ? Math.round(t.avg * 10000) / 100 : t.sum;
                rawValStr = String(num);
                if (!unit) {
                    unit = t.type === 'currency' ? '€' : t.type === 'percent' ? '%' : '';
                }
            }
        }
    }

    const numVal = parseStrictNumericCell(rawValStr);
    const numTarget = parseStrictNumericCell(String(kpiEl?.target ?? ''));
    const hasTarget = numTarget !== null && numTarget > 0 && numVal !== null;
    const rawPct = hasTarget ? Math.round((numVal / numTarget) * 100) : null;
    const pctClamped = rawPct !== null ? Math.max(0, Math.min(100, rawPct)) : 0;

    const formattedValue = numVal !== null
        ? (Math.round(numVal * 100) / 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 })
        : rawValStr;
    const formattedTarget = numTarget !== null
        ? (Math.round(numTarget * 100) / 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 })
        : String(kpiEl?.target || '');

    return {
        formattedValue,
        formattedTarget,
        numericValue: numVal,
        numericTarget: numTarget,
        unit,
        hasTarget,
        rawPct,
        pctClamped,
        isLinked,
        tableMissing,
        linkedTableTitle,
    };
};

export const computeScorecardResults = (scorecardEl) => {
    const options = Array.isArray(scorecardEl?.options) ? scorecardEl.options : [];
    const criteria = Array.isArray(scorecardEl?.criteria) ? scorecardEl.criteria : [];
    const scaleMax = Number(scorecardEl?.scaleMax) === 10 ? 10 : 5;

    let maxPossible = 0;
    for (const cr of criteria) {
        const w = Math.max(1, Math.min(10, Number(cr?.weight || 1)));
        maxPossible += w * scaleMax;
    }

    const totalsByOptionId = {};
    let highestScore = -Infinity;

    for (const opt of options) {
        let weightedScore = 0;
        for (const cr of criteria) {
            const w = Math.max(1, Math.min(10, Number(cr?.weight || 1)));
            const rawScore = Number(cr?.scores?.[opt.id] ?? 0);
            const score = Number.isFinite(rawScore) ? Math.max(0, Math.min(scaleMax, rawScore)) : 0;
            weightedScore += score * w;
        }
        const pct = maxPossible > 0 ? Math.round((weightedScore / maxPossible) * 100) : 0;
        if (weightedScore > highestScore) highestScore = weightedScore;
        totalsByOptionId[opt.id] = {
            optionId: opt.id,
            name: opt.name,
            color: opt.color || 'zinc',
            weightedScore: Math.round(weightedScore * 10) / 10,
            maxPossible,
            pct,
            isBest: false,
        };
    }

    const bestOptionIds = [];
    if (highestScore > 0) {
        for (const opt of options) {
            if (totalsByOptionId[opt.id].weightedScore === Math.round(highestScore * 10) / 10) {
                totalsByOptionId[opt.id].isBest = true;
                bestOptionIds.push(opt.id);
            }
        }
    }

    return {
        scaleMax,
        maxPossible,
        totalsByOptionId,
        bestOptionIds,
    };
};

// --- DUPLICATION / COPIER-COLLER EN GROUPE AVEC RE-CÂBLAGE DES CONNECTEURS ---

export const cloneElementsGroupWithConnectors = (selectedList = [], elementsById = new Map(), offset = { x: 32, y: 32 }, maxZ = 20) => {
    if (!Array.isArray(selectedList) || selectedList.length === 0) return [];
    const ox = Number(offset?.x ?? 32);
    const oy = Number(offset?.y ?? 32);
    const idMap = new Map();
    const nonConnectors = selectedList.filter((e) => e && e.type !== 'connector');
    const connectors = selectedList.filter((e) => e && e.type === 'connector');

    for (const el of nonConnectors) {
        idMap.set(el.id, createElementId(el.type));
    }
    for (const c of connectors) {
        idMap.set(c.id, createElementId('connector'));
    }

    const cloned = [];
    let zCursor = maxZ + 1;

    for (const el of nonConnectors) {
        const newId = idMap.get(el.id);
        const copy = JSON.parse(JSON.stringify(el));
        copy.id = newId;
        copy.locked = false;
        copy.x = Number(el.x || 0) + ox;
        copy.y = Number(el.y || 0) + oy;
        copy.zIndex = el.type === 'frame' ? 1 : zCursor++;
        if (el.parentId) {
            copy.parentId = idMap.get(el.parentId) || null;
            if (!copy.parentId) copy.isRoot = true;
        }
        cloned.push(copy);
    }

    for (const c of connectors) {
        const copy = JSON.parse(JSON.stringify(c));
        copy.id = idMap.get(c.id);
        copy.locked = false;
        copy.zIndex = zCursor++;

        const { p1, p2 } = getConnectorEndpoints(c, elementsById);
        if (c.fromId && idMap.has(c.fromId)) {
            copy.fromId = idMap.get(c.fromId);
        } else {
            copy.fromId = null;
            copy.fromPoint = { x: p1.x + ox, y: p1.y + oy };
        }
        if (c.toId && idMap.has(c.toId)) {
            copy.toId = idMap.get(c.toId);
        } else {
            copy.toId = null;
            copy.toPoint = { x: p2.x + ox, y: p2.y + oy };
        }
        cloned.push(copy);
    }

    return cloned;
};

// --- EXPORT VECTORIEL SVG AUTONOME DU TABLEAU BLANC ---

const escapeXml = (str) =>
    String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

export const buildWhiteboardExportSvg = (elements = [], dark = false, targetViewportRect = null) => {
    const map = new Map((elements || []).map((e) => [e.id, e]));
    const rect = targetViewportRect?.targetViewportRect || targetViewportRect;
    let vx;
    let vy;
    let vw;
    let vh;

    if (rect && Number.isFinite(rect.width) && Number.isFinite(rect.height)) {
        const pad = 28;
        vx = Math.round(Number(rect.x || 0) - pad);
        vy = Math.round(Number(rect.y || 0) - pad);
        vw = Math.max(320, Math.round(Number(rect.width) + pad * 2));
        vh = Math.max(240, Math.round(Number(rect.height) + pad * 2));
    } else {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;

        for (const el of elements) {
            const b = getElementBoundingBox(el, map);
            if (!b) continue;
            minX = Math.min(minX, b.x);
            minY = Math.min(minY, b.y);
            maxX = Math.max(maxX, b.x + b.width);
            maxY = Math.max(maxY, b.y + b.height);
        }
        if (!Number.isFinite(minX)) {
            minX = 0; minY = 0; maxX = 800; maxY = 500;
        }

        const pad = 48;
        vx = Math.round(minX - pad);
        vy = Math.round(minY - pad);
        vw = Math.max(320, Math.round(maxX - minX + pad * 2));
        vh = Math.max(240, Math.round(maxY - minY + pad * 2));
    }
    const bgHex = dark ? '#09090b' : '#f4f4f5';
    const inkHex = dark ? '#f4f4f5' : '#18181b';
    const cardBgHex = dark ? '#141417' : '#ffffff';

    const chunks = [
        `<svg xmlns="http://www.w3.org/2000/svg" width="${vw}" height="${vh}" viewBox="${vx} ${vy} ${vw} ${vh}">`,
        `<defs>`,
        ...WHITEBOARD_COLORS.map((c) =>
            `<marker id="exp-end-${c.id}" markerWidth="10" markerHeight="8" refX="8.5" refY="4" orient="auto"><path d="M0,0.8 L9,4 L0,7.2 L2,4 z" fill="${c.swatch}"/></marker>`
        ),
        `</defs>`,
        `<rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="${bgHex}"/>`,
    ];

    const sorted = [...elements].sort((a, b) => (Number(a.zIndex) || 10) - (Number(b.zIndex) || 10));
    for (const el of sorted) {
        if (!el) continue;
        const c = getWhiteboardColor(el.color);
        if (el.type === 'connector') {
            const { p1, p2, a1, a2 } = getConnectorEndpoints(el, map);
            const { d, labelPos } = buildConnectorSvgPath(p1, a1, p2, a2, el.style || 'curved');
            const dashAttr = el.dashed ? ' stroke-dasharray="7 6"' : '';
            const markerAttr = el.arrowEnd === 'none' ? '' : ` marker-end="url(#exp-end-${c.id})"`;
            chunks.push(`<path d="${d}" fill="none" stroke="${c.swatch}" stroke-width="2.5" stroke-linecap="round"${dashAttr}${markerAttr}/>`);
            if (el.label) {
                chunks.push(`<text x="${labelPos.x}" y="${labelPos.y - 6}" text-anchor="middle" font-family="monospace" font-size="11" font-weight="bold" fill="${inkHex}">${escapeXml(el.label)}</text>`);
            }
            continue;
        }

        const x = Number(el.x || 0);
        const y = Number(el.y || 0);
        const w = Number(el.width || 180);
        const h = Number(el.height || 100);

        if (el.type === 'path') {
            const baseW = Math.max(10, Number(el.baseWidth || w));
            const baseH = Math.max(10, Number(el.baseHeight || h));
            const d = pointsToSmoothSvgPath(el.points);
            const sw = Number(el.strokeWidth || 3.5);
            const op = el.mode === 'highlighter' ? '0.36' : '1';
            chunks.push(
                `<g transform="translate(${x} ${y}) scale(${w / baseW} ${h / baseH})">` +
                `<path d="${d}" fill="none" stroke="${c.swatch}" stroke-opacity="${op}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>` +
                `</g>`
            );
            continue;
        }

        if (el.type === 'frame') {
            chunks.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="16" fill="${c.fill}" stroke="${c.swatch}" stroke-width="2" stroke-dasharray="8 6"/>`);
            chunks.push(`<text x="${x + 10}" y="${y - 8}" font-family="monospace" font-size="12" font-weight="bold" fill="${inkHex}">${escapeXml(el.title || 'Zone')}</text>`);
            continue;
        }

        if (el.type === 'section') {
            chunks.push(`<rect x="${x}" y="${y}" width="5" height="${h}" rx="2.5" fill="${c.swatch}"/>`);
            chunks.push(`<text x="${x + 18}" y="${y + 34}" font-family="sans-serif" font-size="22" font-weight="800" fill="${inkHex}">${escapeXml(String(el.title || 'Section').slice(0, 60))}</text>`);
            if (el.subtitle) {
                chunks.push(`<text x="${x + 18}" y="${y + 58}" font-family="monospace" font-size="11" fill="${c.swatch}">${escapeXml(String(el.subtitle).slice(0, 80))}</text>`);
            }
            continue;
        }

        if (el.type === 'shape') {
            const kind = el.shapeKind || 'rounded';
            const fillMode = el.fillMode || 'soft';
            const shapeFill = fillMode === 'solid' ? c.swatch : fillMode === 'transparent' ? 'none' : c.fill;
            const textFill = fillMode === 'solid' ? '#ffffff' : inkHex;
            const dash = el.borderStyle === 'dashed' ? ' stroke-dasharray="7 5"' : '';
            if (kind === 'circle') {
                chunks.push(`<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2}" fill="${shapeFill}" stroke="${c.swatch}" stroke-width="2"${dash}/>`);
            } else if (kind === 'diamond') {
                chunks.push(`<polygon points="${x + w / 2},${y} ${x + w},${y + h / 2} ${x + w / 2},${y + h} ${x},${y + h / 2}" fill="${shapeFill}" stroke="${c.swatch}" stroke-width="2"${dash}/>`);
            } else if (kind === 'triangle') {
                chunks.push(`<polygon points="${x + w / 2},${y + 2} ${x + w - 2},${y + h - 2} ${x + 2},${y + h - 2}" fill="${shapeFill}" stroke="${c.swatch}" stroke-width="2"${dash}/>`);
            } else if (kind === 'parallelogram') {
                const skew = Math.min(28, Math.round(w * 0.16));
                chunks.push(`<polygon points="${x + skew},${y + 2} ${x + w - 2},${y + 2} ${x + w - skew},${y + h - 2} ${x + 2},${y + h - 2}" fill="${shapeFill}" stroke="${c.swatch}" stroke-width="2"${dash}/>`);
            } else if (kind === 'cylinder') {
                const ry = Math.min(18, Math.max(10, Math.round(h * 0.15)));
                chunks.push(
                    `<path d="M ${x + 2} ${y + ry} L ${x + 2} ${y + h - ry} A ${w / 2 - 2} ${ry} 0 0 0 ${x + w - 2} ${y + h - ry} L ${x + w - 2} ${y + ry} Z" fill="${shapeFill}" stroke="${c.swatch}" stroke-width="2"${dash}/>`
                );
                chunks.push(`<ellipse cx="${x + w / 2}" cy="${y + ry}" rx="${w / 2 - 2}" ry="${ry}" fill="${shapeFill}" stroke="${c.swatch}" stroke-width="2"${dash}/>`);
            } else {
                chunks.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${kind === 'rect' ? 3 : 14}" fill="${shapeFill}" stroke="${c.swatch}" stroke-width="2"${dash}/>`);
            }
            if (el.text) {
                chunks.push(`<text x="${x + w / 2}" y="${y + h / 2 + 4}" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="600" fill="${textFill}">${escapeXml(el.text)}</text>`);
            }
            continue;
        }

        if (el.type === 'chart') {
            chunks.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${cardBgHex}" stroke="${c.swatch}" stroke-width="2"/>`);
            chunks.push(`<text x="${x + 14}" y="${y + 26}" font-family="monospace" font-size="12" font-weight="bold" fill="${inkHex}">${escapeXml(String(el.title || 'Graphique').slice(0, 40))}</text>`);
            const resolved = resolveChartSeries(el, elements);
            const pts = resolved.points;
            if (pts.length > 0) {
                const plotX = x + 22;
                const plotY = y + 48;
                const plotW = Math.max(80, w - 44);
                const plotH = Math.max(50, h - 84);
                const maxVal = Math.max(1, ...pts.map((p) => Math.max(0, Number(p.value) || 0)));
                if (el.chartType === 'donut') {
                    const total = pts.reduce((acc, p) => acc + Math.max(0, Number(p.value) || 0), 0) || 1;
                    const r = Math.min(plotW * 0.28, plotH * 0.44);
                    const dcx = plotX + r + 14;
                    const dcy = plotY + plotH / 2;
                    let ang = -Math.PI / 2;
                    pts.slice(0, 6).forEach((p, idx) => {
                        const v = Math.max(0, Number(p.value) || 0);
                        const slice = (v / total) * Math.PI * 2;
                        const pc = getWhiteboardColor(p.color);
                        if (slice > 0.02) {
                            const x1 = dcx + r * Math.cos(ang);
                            const y1 = dcy + r * Math.sin(ang);
                            const x2 = dcx + r * Math.cos(ang + slice);
                            const y2 = dcy + r * Math.sin(ang + slice);
                            const large = slice > Math.PI ? 1 : 0;
                            chunks.push(`<path d="M ${dcx} ${dcy} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z" fill="${pc.swatch}" opacity="0.88"/>`);
                        }
                        ang += slice;
                        chunks.push(`<text x="${dcx + r + 24}" y="${plotY + 14 + idx * 17}" font-family="monospace" font-size="10" fill="${inkHex}">${escapeXml(String(p.label).slice(0, 14))}: ${v}${resolved.unit ? ' ' + escapeXml(resolved.unit) : ''}</text>`);
                    });
                    chunks.push(`<circle cx="${dcx}" cy="${dcy}" r="${Math.round(r * 0.52)}" fill="${cardBgHex}"/>`);
                } else if (el.chartType === 'line') {
                    const stepX = pts.length > 1 ? plotW / (pts.length - 1) : 0;
                    const coords = pts.map((p, idx) => ({
                        px: pts.length === 1 ? plotX + plotW / 2 : plotX + idx * stepX,
                        py: plotY + plotH - (Math.max(0, Number(p.value) || 0) / maxVal) * plotH,
                        label: p.label,
                    }));
                    const dStr = coords.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.px.toFixed(1)} ${pt.py.toFixed(1)}`).join(' ');
                    chunks.push(`<path d="${dStr}" fill="none" stroke="${c.swatch}" stroke-width="2.5"/>`);
                    coords.forEach((pt) => {
                        chunks.push(`<circle cx="${pt.px.toFixed(1)}" cy="${pt.py.toFixed(1)}" r="4" fill="${c.swatch}"/>`);
                        chunks.push(`<text x="${pt.px.toFixed(1)}" y="${plotY + plotH + 16}" text-anchor="middle" font-family="monospace" font-size="9" fill="${inkHex}">${escapeXml(String(pt.label).slice(0, 10))}</text>`);
                    });
                } else {
                    const barSlot = plotW / pts.length;
                    const barW = Math.max(12, Math.min(48, barSlot * 0.65));
                    pts.slice(0, 12).forEach((p, idx) => {
                        const v = Math.max(0, Number(p.value) || 0);
                        const bh = Math.max(4, (v / maxVal) * plotH);
                        const bx = plotX + idx * barSlot + (barSlot - barW) / 2;
                        const by = plotY + plotH - bh;
                        const pc = getWhiteboardColor(p.color);
                        chunks.push(`<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="4" fill="${pc.swatch}"/>`);
                        chunks.push(`<text x="${(bx + barW / 2).toFixed(1)}" y="${plotY + plotH + 16}" text-anchor="middle" font-family="monospace" font-size="9" fill="${inkHex}">${escapeXml(String(p.label).slice(0, 10))}</text>`);
                    });
                }
            }
            continue;
        }

        if (el.type === 'scorecard') {
            chunks.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${cardBgHex}" stroke="${c.swatch}" stroke-width="2"/>`);
            chunks.push(`<text x="${x + 14}" y="${y + 26}" font-family="monospace" font-size="12" font-weight="bold" fill="${inkHex}">${escapeXml(String(el.title || 'Comparatif Pondéré').slice(0, 42))}</text>`);
            const res = computeScorecardResults(el);
            const opts = Array.isArray(el.options) ? el.options : [];
            opts.slice(0, 5).forEach((opt, idx) => {
                const st = res.totalsByOptionId[opt.id] || { weightedScore: 0, pct: 0, isBest: false };
                const ry = y + 48 + idx * 34;
                const oc = getWhiteboardColor(opt.color);
                chunks.push(`<text x="${x + 16}" y="${ry}" font-family="sans-serif" font-size="11" font-weight="bold" fill="${inkHex}">${st.isBest ? '★ ' : ''}${escapeXml(String(opt.name).slice(0, 20))} (${st.pct}%)</text>`);
                chunks.push(`<rect x="${x + 16}" y="${ry + 6}" width="${Math.max(40, w - 32)}" height="8" rx="4" fill="${c.fill}"/>`);
                chunks.push(`<rect x="${x + 16}" y="${ry + 6}" width="${Math.max(4, ((w - 32) * st.pct) / 100)}" height="8" rx="4" fill="${oc.swatch}"/>`);
            });
            continue;
        }

        if (el.type === 'kpi') {
            const kpi = resolveKpiMetrics(el, elements);
            chunks.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${cardBgHex}" stroke="${c.swatch}" stroke-width="2"/>`);
            chunks.push(`<text x="${x + 16}" y="${y + 26}" font-family="monospace" font-size="11" font-weight="bold" fill="${c.swatch}">${escapeXml(String(el.title || 'KPI').slice(0, 32))}</text>`);
            chunks.push(`<text x="${x + 16}" y="${y + 66}" font-family="monospace" font-size="26" font-weight="800" fill="${inkHex}">${escapeXml(`${kpi.formattedValue}${kpi.unit ? ' ' + kpi.unit : ''}`)}</text>`);
            if (kpi.hasTarget) {
                chunks.push(`<text x="${x + 16}" y="${y + 88}" font-family="monospace" font-size="10" fill="${inkHex}" opacity="0.7">Cible : ${escapeXml(`${kpi.formattedTarget}${kpi.unit ? ' ' + kpi.unit : ''}`)} (${kpi.rawPct}%)</text>`);
                chunks.push(`<rect x="${x + 16}" y="${y + h - 24}" width="${Math.max(40, w - 32)}" height="8" rx="4" fill="${c.fill}"/>`);
                chunks.push(`<rect x="${x + 16}" y="${y + h - 24}" width="${Math.max(4, ((w - 32) * kpi.pctClamped) / 100)}" height="8" rx="4" fill="${c.swatch}"/>`);
            }
            continue;
        }

        if (el.type === 'planner_week') {
            chunks.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${cardBgHex}" stroke="${c.swatch}" stroke-width="2"/>`);
            chunks.push(`<text x="${x + 14}" y="${y + 26}" font-family="monospace" font-size="12" font-weight="bold" fill="${inkHex}">${escapeXml(String(el.title || 'Planning Semaine').slice(0, 44))}</text>`);
            const cols = Array.isArray(el.columns) ? el.columns : [];
            const items = Array.isArray(el.items) ? el.items : [];
            if (cols.length > 0) {
                const colW = (w - 28) / cols.length;
                cols.slice(0, 7).forEach((col, cIdx) => {
                    const cx = x + 14 + cIdx * colW;
                    chunks.push(`<text x="${cx + 4}" y="${y + 48}" font-family="monospace" font-size="10" font-weight="bold" fill="${c.swatch}">${escapeXml(String(col.title).slice(0, 12))}</text>`);
                    const colItems = items.filter((it) => it.columnId === col.id).slice(0, 4);
                    colItems.forEach((it, rIdx) => {
                        const line = `${it.time ? it.time + ' ' : ''}${it.title || ''}`;
                        chunks.push(`<text x="${cx + 4}" y="${y + 68 + rIdx * 18}" font-family="sans-serif" font-size="10" fill="${inkHex}">• ${escapeXml(line.slice(0, 16))}</text>`);
                    });
                });
            }
            continue;
        }

        if (el.type === 'image' && el.src) {
            chunks.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${cardBgHex}" stroke="${c.swatch}" stroke-width="2"/>`);
            chunks.push(`<image href="${escapeXml(el.src)}" x="${x + 4}" y="${y + 4}" width="${Math.max(20, w - 8)}" height="${Math.max(20, h - 24)}" preserveAspectRatio="xMidYMid meet"/>`);
            if (el.caption) {
                chunks.push(`<text x="${x + 10}" y="${y + h - 7}" font-family="monospace" font-size="10" fill="${inkHex}">${escapeXml(el.caption)}</text>`);
            }
            continue;
        }

        if (el.type === 'stamp') {
            chunks.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="999" fill="${c.fill}" stroke="${c.swatch}" stroke-width="2"/>`);
            chunks.push(`<text x="${x + w / 2}" y="${y + h / 2 + 4}" text-anchor="middle" font-family="monospace" font-size="12" font-weight="bold" fill="${inkHex}">${escapeXml(el.label || el.stampKind || 'VALIDÉ')}</text>`);
            continue;
        }

        if (el.type === 'comment') {
            const count = Array.isArray(el.replies) ? el.replies.length : 0;
            const pinFill = el.resolved ? '#10b981' : c.swatch;
            chunks.push(`<circle cx="${x + 20}" cy="${y + 20}" r="18" fill="${pinFill}" stroke="${cardBgHex}" stroke-width="2.5"/>`);
            chunks.push(`<text x="${x + 20}" y="${y + 24}" text-anchor="middle" font-family="monospace" font-size="11" font-weight="bold" fill="#ffffff">${el.resolved ? '✓' : Math.max(1, count)}</text>`);
            continue;
        }

        if (el.type === 'portal') {
            chunks.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${cardBgHex}" stroke="${c.swatch}" stroke-width="2"/>`);
            chunks.push(`<text x="${x + 14}" y="${y + 24}" font-family="monospace" font-size="10" font-weight="bold" fill="${c.swatch}">PORTAIL SOUS-TOILE</text>`);
            chunks.push(`<text x="${x + 14}" y="${y + 48}" font-family="sans-serif" font-size="13" font-weight="bold" fill="${inkHex}">${escapeXml(String(el.title || 'Sous-toile').slice(0, 32))}</text>`);
            if (el.description) {
                chunks.push(`<text x="${x + 14}" y="${y + 70}" font-family="sans-serif" font-size="11" fill="${inkHex}" opacity="0.7">${escapeXml(String(el.description).slice(0, 44))}</text>`);
            }
            continue;
        }

        if (el.type === 'funnel') {
            const metrics = computeFunnelMetrics(el);
            chunks.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${cardBgHex}" stroke="${c.swatch}" stroke-width="2"/>`);
            chunks.push(`<text x="${x + 14}" y="${y + 26}" font-family="monospace" font-size="12" font-weight="bold" fill="${inkHex}">${escapeXml(String(el.title || 'Tunnel').slice(0, 36))} (${metrics.overallRate}%)</text>`);
            const stepH = Math.max(24, Math.floor((h - 52) / Math.max(1, metrics.steps.length)));
            metrics.steps.slice(0, 7).forEach((st, idx) => {
                const sc = getWhiteboardColor(st.color);
                const maxBw = Math.max(80, w - 36);
                const bw = Math.max(26, (maxBw * st.pctFromFirst) / 100);
                const bx = x + 18 + (maxBw - bw) / 2;
                const by = y + 40 + idx * stepH;
                chunks.push(`<rect x="${bx.toFixed(1)}" y="${by}" width="${bw.toFixed(1)}" height="${Math.max(16, stepH - 6)}" rx="6" fill="${sc.swatch}" opacity="0.88"/>`);
                chunks.push(`<text x="${x + w / 2}" y="${by + Math.max(12, Math.round((stepH - 6) * 0.65))}" text-anchor="middle" font-family="monospace" font-size="10" font-weight="bold" fill="#ffffff">${escapeXml(String(st.label).slice(0, 14))}: ${st.value}</text>`);
            });
            continue;
        }

        if (el.type === 'profitability') {
            const pm = computeProfitabilityMetrics(el, elements);
            chunks.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${cardBgHex}" stroke="${c.swatch}" stroke-width="2"/>`);
            chunks.push(`<text x="${x + 14}" y="${y + 26}" font-family="monospace" font-size="12" font-weight="bold" fill="${inkHex}">${escapeXml(String(el.title || 'Rentabilité').slice(0, 38))}</text>`);
            const netHex = pm.netProfit >= 0 ? '#10b981' : '#f43f5e';
            chunks.push(`<text x="${x + 16}" y="${y + 62}" font-family="monospace" font-size="22" font-weight="800" fill="${netHex}">${pm.netProfit >= 0 ? '+' : ''}${pm.netProfit.toLocaleString('fr-FR')} ${escapeXml(pm.currency)}</text>`);
            chunks.push(`<text x="${x + 16}" y="${y + 88}" font-family="monospace" font-size="11" fill="${inkHex}">Seuil: ${pm.viable ? `${pm.breakEvenUnits} u (${pm.breakEvenRevenue.toLocaleString('fr-FR')} ${escapeXml(pm.currency)})` : 'Marge ≤ 0'}</text>`);
            chunks.push(`<text x="${x + 16}" y="${y + 110}" font-family="monospace" font-size="10" fill="${inkHex}" opacity="0.75">Marge unit.: ${pm.unitMargin} ${escapeXml(pm.currency)} (${pm.marginRatePct}%)</text>`);
            continue;
        }

        if (el.type === 'moodboard') {
            chunks.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${cardBgHex}" stroke="${c.swatch}" stroke-width="2"/>`);
            chunks.push(`<text x="${x + 14}" y="${y + 26}" font-family="monospace" font-size="12" font-weight="bold" fill="${inkHex}">${escapeXml(String(el.title || 'Moodboard').slice(0, 36))}</text>`);
            const swList = Array.isArray(el.swatches) ? el.swatches : [];
            swList.slice(0, 6).forEach((hex, idx) => {
                chunks.push(`<circle cx="${x + w - 20 - idx * 16}" cy="${y + 22}" r="5.5" fill="${escapeXml(hex)}" stroke="${cardBgHex}" stroke-width="1"/>`);
            });
            const imgs = Array.isArray(el.items) ? el.items.filter((i) => i?.src).slice(0, 6) : [];
            const cols = Number(el.columns) === 3 ? 3 : 2;
            const cellW = (w - 36) / cols;
            const cellH = Math.max(54, Math.min(110, (h - 54) / Math.max(1, Math.ceil(imgs.length / cols))));
            imgs.forEach((it, idx) => {
                const col = idx % cols;
                const row = Math.floor(idx / cols);
                const ix = x + 14 + col * (cellW + 4);
                const iy = y + 40 + row * (cellH + 4);
                chunks.push(`<image href="${escapeXml(it.src)}" x="${ix}" y="${iy}" width="${Math.max(20, cellW)}" height="${Math.max(20, cellH)}" preserveAspectRatio="xMidYMid slice"/>`);
            });
            continue;
        }

        if (el.type === 'bookmarks') {
            chunks.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${cardBgHex}" stroke="${c.swatch}" stroke-width="2"/>`);
            chunks.push(`<text x="${x + 14}" y="${y + 26}" font-family="monospace" font-size="12" font-weight="bold" fill="${inkHex}">${escapeXml(String(el.title || 'Liens & Ressources').slice(0, 38))}</text>`);
            const links = Array.isArray(el.items) ? el.items.slice(0, 8) : [];
            links.forEach((lk, idx) => {
                const ly = y + 52 + idx * 24;
                if (ly > y + h - 10) return;
                const label = lk.title || extractHrefDomain(lk.url);
                chunks.push(`<text x="${x + 16}" y="${ly}" font-family="sans-serif" font-size="11" fill="#2563eb">${escapeXml(String(label).slice(0, 44))}</text>`);
            });
            continue;
        }

        if (el.type === 'matrix') {
            const quads = Array.isArray(el.quadrants) ? el.quadrants : [];
            const rowsCount = clampMatrixDim(el.rows ?? (quads.length === 4 ? 2 : 1), 2);
            const colsCount = clampMatrixDim(el.cols ?? Math.max(1, Math.ceil(quads.length / rowsCount)), 2);
            chunks.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${cardBgHex}" stroke="${c.swatch}" stroke-width="2"/>`);
            chunks.push(`<text x="${x + 14}" y="${y + 26}" font-family="monospace" font-size="12" font-weight="bold" fill="${inkHex}">${escapeXml(String(el.title || `Matrice ${rowsCount}×${colsCount}`).slice(0, 42))}</text>`);
            const gx = x + 18;
            const gy = y + 40;
            const gw = Math.max(120, w - 36);
            const gh = Math.max(80, h - 62);
            const qw = gw / colsCount;
            const qh = gh / rowsCount;
            chunks.push(`<rect x="${gx}" y="${gy}" width="${gw}" height="${gh}" rx="8" fill="none" stroke="${c.swatch}" stroke-opacity="0.35" stroke-width="1"/>`);
            for (let ci = 1; ci < colsCount; ci += 1) {
                chunks.push(`<line x1="${gx + ci * qw}" y1="${gy}" x2="${gx + ci * qw}" y2="${gy + gh}" stroke="${c.swatch}" stroke-opacity="0.45" stroke-width="1.2"/>`);
            }
            for (let ri = 1; ri < rowsCount; ri += 1) {
                chunks.push(`<line x1="${gx}" y1="${gy + ri * qh}" x2="${gx + gw}" y2="${gy + ri * qh}" stroke="${c.swatch}" stroke-opacity="0.45" stroke-width="1.2"/>`);
            }
            const items = Array.isArray(el.items) ? el.items : [];
            quads.slice(0, rowsCount * colsCount).forEach((q, idx) => {
                const col = idx % colsCount;
                const row = Math.floor(idx / colsCount);
                const qx = gx + col * qw + 10;
                const qy = gy + row * qh + 20;
                const qc = getWhiteboardColor(q.color);
                chunks.push(`<text x="${qx}" y="${qy}" font-family="monospace" font-size="10" font-weight="bold" fill="${qc.swatch}">${escapeXml(String(q.title || '').slice(0, 22))}</text>`);
                const qItems = items.filter((it) => it.quadrantId === q.id).slice(0, 3);
                qItems.forEach((it, itemIdx) => {
                    chunks.push(`<text x="${qx}" y="${qy + 16 + itemIdx * 15}" font-family="sans-serif" font-size="10" fill="${inkHex}">• ${escapeXml(String(it.text || '').slice(0, 26))}</text>`);
                });
            });
            continue;
        }

        if (el.type === 'notebook') {
            chunks.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${cardBgHex}" stroke="${c.swatch}" stroke-width="2"/>`);
            chunks.push(`<text x="${x + 14}" y="${y + 26}" font-family="sans-serif" font-size="12" font-weight="bold" fill="${inkHex}">${escapeXml(String(el.title || 'Bloc Carnet').slice(0, 36))}</text>`);
            const nbMetrics = computeNotebookMetrics(el.contentHtml || el.contentText || '');
            if (nbMetrics.previewText) {
                const lines = (el.contentText || stripHtmlToText(el.contentHtml || ''))
                    .split('\n').map((s) => s.trim()).filter(Boolean).slice(0, h >= 180 ? 5 : 2);
                lines.forEach((line, lIdx) => {
                    chunks.push(`<text x="${x + 14}" y="${y + 46 + lIdx * 16}" font-family="sans-serif" font-size="10" fill="${inkHex}" fill-opacity="0.8">${escapeXml(line.slice(0, 52))}</text>`);
                });
            }
            continue;
        }

        if (el.type === 'timeline') {
            chunks.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${cardBgHex}" stroke="${c.swatch}" stroke-width="2"/>`);
            chunks.push(`<text x="${x + 14}" y="${y + 26}" font-family="monospace" font-size="12" font-weight="bold" fill="${inkHex}">${escapeXml(String(el.title || 'Frise Chronologique').slice(0, 42))}</text>`);
            const milestones = Array.isArray(el.milestones) ? el.milestones : [];
            if (el.layout === 'vertical') {
                const spineX = x + 36;
                const startY = y + 48;
                const endY = y + h - 24;
                chunks.push(`<line x1="${spineX}" y1="${startY}" x2="${spineX}" y2="${Math.max(startY + 20, endY)}" stroke="${c.swatch}" stroke-width="2.5" stroke-opacity="0.45"/>`);
                const stepH = Math.min(46, Math.max(28, (h - 70) / Math.max(1, milestones.length)));
                milestones.slice(0, 8).forEach((m, idx) => {
                    const py = startY + 12 + idx * stepH;
                    const mc = getWhiteboardColor(m.color || (m.status === 'done' ? 'emerald' : m.status === 'in_progress' ? 'blue' : 'amber'));
                    chunks.push(`<circle cx="${spineX}" cy="${py}" r="6.5" fill="${mc.swatch}" stroke="${cardBgHex}" stroke-width="2"/>`);
                    chunks.push(`<text x="${spineX + 18}" y="${py - 2}" font-family="monospace" font-size="10" font-weight="bold" fill="${mc.swatch}">${escapeXml(String(m.date || '').slice(0, 16))}${m.tag ? ' · ' + escapeXml(String(m.tag).slice(0, 12)) : ''}</text>`);
                    chunks.push(`<text x="${spineX + 18}" y="${py + 13}" font-family="sans-serif" font-size="11" font-weight="bold" fill="${inkHex}">${escapeXml(String(m.title || '').slice(0, 38))}</text>`);
                });
            } else {
                const axisY = y + Math.round(h * 0.56);
                chunks.push(`<line x1="${x + 28}" y1="${axisY}" x2="${x + w - 28}" y2="${axisY}" stroke="${c.swatch}" stroke-width="2.5" stroke-opacity="0.5"/>`);
                const count = Math.max(1, Math.min(8, milestones.length));
                milestones.slice(0, 8).forEach((m, idx) => {
                    const px = milestones.length === 1
                        ? x + w / 2
                        : x + 48 + (idx * (w - 96)) / Math.max(1, count - 1);
                    const mc = getWhiteboardColor(m.color || (m.status === 'done' ? 'emerald' : m.status === 'in_progress' ? 'blue' : 'amber'));
                    chunks.push(`<circle cx="${px}" cy="${axisY}" r="7" fill="${mc.swatch}" stroke="${cardBgHex}" stroke-width="2"/>`);
                    chunks.push(`<text x="${px}" y="${axisY - 16}" text-anchor="middle" font-family="monospace" font-size="10" font-weight="bold" fill="${mc.swatch}">${escapeXml(String(m.date || '').slice(0, 14))}</text>`);
                    chunks.push(`<text x="${px}" y="${axisY + 24}" text-anchor="middle" font-family="sans-serif" font-size="11" font-weight="bold" fill="${inkHex}">${escapeXml(String(m.title || '').slice(0, 18))}</text>`);
                });
            }
            continue;
        }

        if (el.type === 'doc') {
            chunks.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${cardBgHex}" stroke="${c.swatch}" stroke-width="2"/>`);
            chunks.push(`<text x="${x + 14}" y="${y + 28}" font-family="sans-serif" font-size="13" font-weight="bold" fill="${inkHex}">${escapeXml(String(el.title || 'Carte Document').slice(0, 44))}</text>`);
            const docPlain = el.contentText || stripHtmlToText(el.contentHtml || '');
            const lines = docPlain
                ? docPlain.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 5)
                : (Array.isArray(el.blocks) ? el.blocks.slice(0, 5).map((b) => (b.kind === 'divider' ? '──────────' : String(b.text || ''))) : []);
            lines.forEach((line, bIdx) => {
                chunks.push(`<text x="${x + 14}" y="${y + 52 + bIdx * 18}" font-family="sans-serif" font-size="11" fill="${bIdx === 0 ? c.swatch : inkHex}">${escapeXml(line.slice(0, 58))}</text>`);
            });
            continue;
        }

        const boxFill = el.type === 'sticky' ? (dark ? '#27272a' : '#fef3c7') : cardBgHex;
        chunks.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${boxFill}" stroke="${c.swatch}" stroke-width="2"/>`);
        const header = el.title || el.text || el.url || '';
        const body = el.type === 'checklist'
            ? (el.items || []).slice(0, 5).map((i) => `${i.done ? '[x]' : '[ ]'} ${i.text}`).join(' | ')
            : (el.type === 'table'
                ? (() => {
                    const totMap = computeTableColumnTotals(el);
                    const sumStr = Object.entries(totMap)
                        .slice(0, 2)
                        .map(([cid, t]) => `${t.type === 'percent' ? formatTableNumber(t.avg * 100, 'percent') : formatTableNumber(t.sum, t.type)}`)
                        .join(' · ');
                    return `${(el.columns || []).length} col · ${(el.rows || []).length} lig.${sumStr ? ` · Σ ${sumStr}` : ''}`;
                })()
                : (el.type === 'kanban'
                    ? `${(el.columns || []).length} colonnes · ${(el.cards || []).length} cartes`
                    : (el.type === 'card'
                        ? `${el.status || 'Idée'} · ${Number(el.progress || 0)}%${el.description ? ' — ' + el.description : ''}`
                        : (el.title && el.text ? el.text : (el.description || el.code || el.note || '')))));
        chunks.push(`<text x="${x + 14}" y="${y + 28}" font-family="sans-serif" font-size="13" font-weight="bold" fill="${inkHex}">${escapeXml(String(header).slice(0, 48))}</text>`);
        if (body) {
            chunks.push(`<text x="${x + 14}" y="${y + 50}" font-family="sans-serif" font-size="11" fill="${c.swatch}">${escapeXml(String(body).slice(0, 62))}</text>`);
        }
    }

    chunks.push('</svg>');
    return chunks.join('');
};

export const buildPdfFromJpegPages = (pages = []) => {
    const validPages = (pages || []).filter((p) => p && (p.jpegDataUrl || p.jpegBytes) && p.widthPx > 0 && p.heightPx > 0);
    if (validPages.length === 0) return new Uint8Array(0);

    const enc = new TextEncoder();
    const decodeBase64 = (dataUrl) => {
        const b64 = String(dataUrl).includes(',') ? String(dataUrl).split(',')[1] : String(dataUrl);
        const binStr = atob(b64);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
        return bytes;
    };

    const pageObjs = [];
    const totalObjs = 2 + validPages.length * 3;
    const chunks = [];
    const offsets = new Array(totalObjs + 1).fill(0);
    let byteCursor = 0;

    const pushBytes = (u8) => {
        chunks.push(u8);
        byteCursor += u8.length;
    };
    const pushStr = (s) => pushBytes(enc.encode(s));

    pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

    // Reserve obj 1 (Catalog) and obj 2 (Pages) later; simpler: compute page IDs deterministically!
    const pageIds = validPages.map((_, idx) => 3 + idx * 3);

    offsets[1] = byteCursor;
    pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    offsets[2] = byteCursor;
    pushStr(`2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>\nendobj\n`);

    validPages.forEach((p, idx) => {
        const pageId = 3 + idx * 3;
        const contentId = pageId + 1;
        const imgId = pageId + 2;
        const jpeg = p.jpegBytes instanceof Uint8Array ? p.jpegBytes : decodeBase64(p.jpegDataUrl);

        // Fit image nicely within 842pt max dimension keeping aspect ratio
        const maxPt = 842;
        const ratio = Number(p.widthPx) / Math.max(1, Number(p.heightPx));
        const pageW = ratio >= 1 ? maxPt : Math.round(maxPt * ratio);
        const pageH = ratio >= 1 ? Math.round(maxPt / ratio) : maxPt;

        offsets[pageId] = byteCursor;
        pushStr(
            `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] ` +
            `/Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
        );

        const drawCmd = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
        offsets[contentId] = byteCursor;
        pushStr(`${contentId} 0 obj\n<< /Length ${drawCmd.length} >>\nstream\n${drawCmd}endstream\nendobj\n`);

        offsets[imgId] = byteCursor;
        pushStr(
            `${imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${Math.round(p.widthPx)} /Height ${Math.round(p.heightPx)} ` +
            `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`
        );
        pushBytes(jpeg);
        pushStr('\nendstream\nendobj\n');
        pageObjs.push(pageId);
    });

    const xrefOffset = byteCursor;
    pushStr(`xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`);
    for (let i = 1; i <= totalObjs; i++) {
        pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
    }
    pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

    const out = new Uint8Array(byteCursor);
    let pos = 0;
    for (const c of chunks) {
        out.set(c, pos);
        pos += c.length;
    }
    return out;
};

// --- HISTORIQUE DES VERSIONS / SNAPSHOTS ---

export const createBoardSnapshotEntry = ({ name = '', elements = [], bgStyle = 'dots', authorEmail = '' }) => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const cleanName = String(name || '').trim() || `Point ${hh}:${mm}`;
    const clonedElements = JSON.parse(JSON.stringify((elements || []).filter((e) => e && e.id && e.type)));
    return {
        id: createElementId('snap'),
        name: cleanName.slice(0, 64),
        createdAt: now.toISOString(),
        authorEmail: normalizeEmail(authorEmail),
        bgStyle: ['dots', 'grid', 'plain'].includes(bgStyle) ? bgStyle : 'dots',
        count: clonedElements.length,
        elements: clonedElements,
    };
};

export const computeSnapshotDiff = (snapshotElements = [], currentElements = []) => {
    const snapIds = new Set((snapshotElements || []).map((e) => String(e?.id)));
    const curIds = new Set((currentElements || []).map((e) => String(e?.id)));
    let addedSinceSnap = 0;
    let removedSinceSnap = 0;
    let common = 0;
    curIds.forEach((id) => {
        if (snapIds.has(id)) common++;
        else addedSinceSnap++;
    });
    snapIds.forEach((id) => {
        if (!curIds.has(id)) removedSinceSnap++;
    });
    return {
        snapshotCount: snapIds.size,
        currentCount: curIds.size,
        addedSinceSnap,
        removedSinceSnap,
        common,
    };
};

// --- PRÉSENTATION (CADRES) & MODÈLES RÉUTILISABLES ---

export const sortFramesForPresentation = (elements = []) => {
    return (elements || [])
        .filter((e) => e && e.type === 'frame')
        .sort((a, b) => {
            const bandA = Math.round(Number(a.y || 0) / 220);
            const bandB = Math.round(Number(b.y || 0) / 220);
            if (bandA !== bandB) return bandA - bandB;
            return Number(a.x || 0) - Number(b.x || 0);
        });
};

export const stripHtmlToText = (html = '') =>
    String(html || '')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|h1|h2|h3|li|blockquote|div)>/gi, '\n')
        .replace(/<hr\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

export const computeNotebookMetrics = (html = '') => {
    const raw = String(html || '');
    const plain = stripHtmlToText(raw);
    const wordCount = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
    const previewText = plain.replace(/\s*\n+\s*/g, ' · ').trim().slice(0, 140);
    const taskTags = raw.match(/<li\b[^>]*data-type=["']taskItem["'][^>]*>/gi) || [];
    const tasksTotal = taskTags.length;
    const tasksDone = taskTags.filter((tag) => /data-checked=["']true["']/i.test(tag)).length;
    const imageCount = (raw.match(/<img\b[^>]*>/gi) || []).length;
    return {
        wordCount,
        previewText,
        tasksTotal,
        tasksDone,
        imageCount,
    };
};

const escapeHtml = (str = '') =>
    String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

export const docBlocksToHtml = (blocks = []) => {
    if (!Array.isArray(blocks) || blocks.length === 0) return '<p></p>';
    return blocks.map((b) => {
        if (!b || b.kind === 'divider') return '<hr />';
        const txt = escapeHtml(b.text || '');
        if (b.kind === 'h1') return `<h1>${txt}</h1>`;
        if (b.kind === 'h2') return `<h2>${txt}</h2>`;
        if (b.kind === 'bullet') return `<ul><li><p>${txt}</p></li></ul>`;
        if (b.kind === 'todo') return `<ul><li><p>${b.done ? '☑ ' : '☐ '}${txt}</p></li></ul>`;
        if (b.kind === 'quote') return `<blockquote><p>${txt}</p></blockquote>`;
        return `<p>${txt}</p>`;
    }).join('');
};

export const buildCustomTemplateFromBoard = ({ name = 'Modèle perso', elements = [], bgStyle = 'dots', portals = null }) => {
    const cleanBg = ['dots', 'grid', 'plain'].includes(bgStyle) ? bgStyle : 'dots';
    const cleanElements = (elements || [])
        .filter((e) => e && e.id && e.type)
        .map((e) => {
            const copy = JSON.parse(JSON.stringify(e));
            delete copy.votes;
            delete copy.voteCounts;
            return copy;
        });
    return {
        id: `tpl_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        name: String(name || 'Modèle perso').trim().slice(0, 80) || 'Modèle perso',
        bgStyle: cleanBg,
        elements: cleanElements,
        ...(portals && typeof portals === 'object' && Object.keys(portals).length > 0 ? { portals: JSON.parse(JSON.stringify(portals)) } : {}),
        createdAt: new Date().toISOString(),
    };
};

// --- BLOCS RÉUTILISABLES (SNIPPETS DE TOILE) ---

export const buildSnippetFromSelection = ({ name = '', selectedElements = [], allElements = [] }) => {
    const selList = (selectedElements || []).filter((e) => e && e.id);
    if (selList.length === 0) return null;

    const selIds = new Set(selList.map((e) => e.id));
    // Inclure automatiquement les flèches reliant deux éléments sélectionnés
    const internalConns = (allElements || []).filter((e) =>
        e && e.type === 'connector' && !selIds.has(e.id) &&
        e.fromId && e.toId && selIds.has(e.fromId) && selIds.has(e.toId)
    );
    const fullGroup = [...selList, ...internalConns];
    const tmpMap = new Map(fullGroup.map((e) => [e.id, e]));

    const boxes = fullGroup.filter((e) => e.type !== 'connector').map((e) => getElementBoundingBox(e, tmpMap)).filter(Boolean);
    let cx = 0;
    let cy = 0;
    if (boxes.length > 0) {
        const minX = Math.min(...boxes.map((b) => b.x));
        const maxX = Math.max(...boxes.map((b) => b.x + b.width));
        const minY = Math.min(...boxes.map((b) => b.y));
        const maxY = Math.max(...boxes.map((b) => b.y + b.height));
        cx = (minX + maxX) / 2;
        cy = (minY + maxY) / 2;
    }

    const clones = cloneElementsGroupWithConnectors(fullGroup, tmpMap, { x: -cx, y: -cy }, 10).map((item) => {
        delete item.votes;
        delete item.voteCounts;
        return item;
    });

    const fallbackName = selList[0]?.title || selList[0]?.text || `Bloc (${selList.length})`;
    return {
        id: createElementId('snp'),
        name: String(name || fallbackName).trim().slice(0, 60) || `Bloc (${selList.length})`,
        count: clones.filter((e) => e.type !== 'connector').length,
        elements: clones,
        createdAt: new Date().toISOString(),
    };
};

export const instantiateSnippetAt = (snippet, worldCenter = { x: 0, y: 0 }, maxZ = 20) => {
    const src = Array.isArray(snippet?.elements) ? snippet.elements : [];
    if (src.length === 0) return [];
    const tmpMap = new Map(src.map((e) => [e.id, e]));
    return cloneElementsGroupWithConnectors(
        src,
        tmpMap,
        { x: Math.round(Number(worldCenter?.x || 0)), y: Math.round(Number(worldCenter?.y || 0)) },
        maxZ
    );
};

export const createStarterBoardData = (template = 'blank', bgStyle = 'dots', customTemplates = []) => {
    const customTpl = Array.isArray(customTemplates)
        ? customTemplates.find((t) => String(t?.id) === String(template))
        : null;
    if (customTpl && Array.isArray(customTpl.elements)) {
        const cloned = cloneElementsGroupWithConnectors(
            customTpl.elements,
            new Map(customTpl.elements.map((e) => [String(e.id), e])),
            { x: 0, y: 0 },
            0
        );
        return {
            version: 1,
            bgStyle: ['dots', 'grid', 'plain'].includes(customTpl.bgStyle) ? customTpl.bgStyle : (['dots', 'grid', 'plain'].includes(bgStyle) ? bgStyle : 'dots'),
            elements: cloned,
            ...(customTpl.portals ? { portals: JSON.parse(JSON.stringify(customTpl.portals)) } : {}),
        };
    }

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
    if (template === 'mindmap') {
        const root = makeDefaultElement('mindmap_node', { id: createElementId('mm'), x: -112, y: -39, text: 'Sujet Central', isRoot: true, color: 'violet', zIndex: 10 });
        const right = makeDefaultElement('mindmap_node', { id: createElementId('mm'), parentId: root.id, x: 224, y: -115, width: 208, height: 70, text: 'Axe 1 : Objectifs', isRoot: false, color: 'blue', zIndex: 11 });
        const right2 = makeDefaultElement('mindmap_node', { id: createElementId('mm'), parentId: root.id, x: 224, y: 45, width: 208, height: 70, text: 'Axe 2 : Actions', isRoot: false, color: 'emerald', zIndex: 12 });
        const left = makeDefaultElement('mindmap_node', { id: createElementId('mm'), parentId: root.id, x: -432, y: -35, width: 208, height: 70, text: 'Contraintes', isRoot: false, color: 'amber', zIndex: 13 });
        return {
            version: 1,
            bgStyle: cleanBg,
            elements: [
                root, right, right2, left,
                makeDefaultElement('connector', { fromId: root.id, fromAnchor: 'right', toId: right.id, toAnchor: 'left', color: 'blue', zIndex: 5 }),
                makeDefaultElement('connector', { fromId: root.id, fromAnchor: 'right', toId: right2.id, toAnchor: 'left', color: 'emerald', zIndex: 5 }),
                makeDefaultElement('connector', { fromId: root.id, fromAnchor: 'left', toId: left.id, toAnchor: 'right', color: 'amber', zIndex: 5 }),
            ],
        };
    }
    if (template === 'kanban') {
        return {
            version: 1,
            bgStyle: cleanBg,
            elements: [
                makeDefaultElement('kanban', { x: -340, y: -180, width: 680, height: 380, title: 'Flux Kanban' }),
            ],
        };
    }
    return {
        version: 1,
        bgStyle: cleanBg,
        elements: [],
    };
};

export const buildInitialWhiteboardState = (template = 'blank', bgStyle = 'dots', customTemplates = []) => {
    const initialData = createStarterBoardData(template, bgStyle, customTemplates);
    const tempDoc = new Y.Doc();
    try {
        hydrateYDocFromBoard(tempDoc, { data: initialData, bg_style: initialData.bgStyle });
        return exportBoardSnapshotFromYDoc(tempDoc);
    } finally {
        tempDoc.destroy();
    }
};

// --- HELPERS TEMPS RÉEL : POINTEUR LASER ÉPHÉMÈRE & RASSEMBLEMENT CAMÉRA ---

export const pruneLaserPoints = (points = [], nowTs = Date.now(), maxAgeMs = 1500) => {
    if (!Array.isArray(points) || points.length === 0) return [];
    const cutoff = Number(nowTs) - Math.max(100, Number(maxAgeMs) || 1500);
    return points.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number(p.t) >= cutoff);
};

export const computeGatherViewport = ({ worldX = 0, worldY = 0, zoom = 1, canvasWidth = 1000, canvasHeight = 700 }) => {
    const safeZoom = Math.max(0.15, Math.min(2.5, Number(zoom) || 1));
    const safeW = Math.max(200, Number(canvasWidth) || 1000);
    const safeH = Math.max(200, Number(canvasHeight) || 700);
    return {
        zoom: safeZoom,
        x: safeW / 2 - Number(worldX || 0) * safeZoom,
        y: safeH / 2 - Number(worldY || 0) * safeZoom,
    };
};

// --- HELPERS OUTILS PRO : ÉCHÉANCES, CHRONOLOGIE & CHARGE HORAIRE ---

export const formatDueCountdown = (isoDate, referenceDate = new Date(), isDone = false) => {
    const clean = String(isoDate || '').trim();
    const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return null;
    const y = Number(match[1]);
    const m = Number(match[2]);
    const d = Number(match[3]);
    const targetUtc = Date.UTC(y, m - 1, d);
    const dtCheck = new Date(targetUtc);
    if (dtCheck.getUTCFullYear() !== y || dtCheck.getUTCMonth() !== m - 1 || dtCheck.getUTCDate() !== d) {
        return null;
    }

    const ref = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
    const refUtc = Date.UTC(ref.getFullYear(), ref.getMonth(), ref.getDate());
    const diffDays = Math.round((targetUtc - refUtc) / 86400000);

    if (isDone) {
        return {
            text: `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`,
            severity: 'done',
            diffDays,
        };
    }
    if (diffDays < 0) {
        return { text: `Retard ${Math.abs(diffDays)}j`, severity: 'overdue', diffDays };
    }
    if (diffDays === 0) {
        return { text: "Aujourd'hui", severity: 'soon', diffDays };
    }
    if (diffDays <= 3) {
        return { text: `J-${diffDays}`, severity: 'soon', diffDays };
    }
    return { text: `J-${diffDays}`, severity: 'normal', diffDays };
};

const FR_MONTH_MAP = {
    jan: 0, janv: 0, janvier: 0,
    fev: 1, févr: 1, fevr: 1, fevrier: 1, février: 1,
    mar: 2, mars: 2,
    avr: 3, avril: 3,
    mai: 4,
    juin: 5,
    juil: 6, juillet: 6,
    aou: 7, aout: 7, août: 7,
    sep: 8, sept: 8, septembre: 8,
    oct: 9, octobre: 9,
    nov: 10, novembre: 10,
    dec: 11, déc: 11, decembre: 11, décembre: 11,
};

export const parseTimelineSortKey = (milestone, fallbackYear = new Date().getFullYear()) => {
    const dueClean = String(milestone?.dueDate || '').trim();
    const dueIso = dueClean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dueIso) {
        return { tier: 0, val: Date.UTC(Number(dueIso[1]), Number(dueIso[2]) - 1, Number(dueIso[3])), label: dueClean };
    }

    const raw = String(milestone?.date || '').trim();
    const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoMatch) {
        return { tier: 0, val: Date.UTC(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3])), label: raw };
    }

    const frSlash = raw.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
    if (frSlash) {
        const day = Number(frSlash[1]);
        const month = Number(frSlash[2]) - 1;
        let yr = frSlash[3] ? Number(frSlash[3]) : fallbackYear;
        if (yr < 100) yr += 2000;
        return { tier: 0, val: Date.UTC(yr, month, day), label: raw };
    }

    const normalized = raw.toLowerCase();
    for (const [key, monthIdx] of Object.entries(FR_MONTH_MAP)) {
        const re = new RegExp(`(?:^|\\s)(?:(\\d{1,2})\\s+)?${key}\\.?\\s*(20\\d{2})?(?:$|\\s)`);
        const m = normalized.match(re);
        if (m) {
            const day = m[1] ? Number(m[1]) : 1;
            const yr = m[2] ? Number(m[2]) : fallbackYear;
            return { tier: 0, val: Date.UTC(yr, monthIdx, day), label: raw };
        }
    }

    const quarter = normalized.match(/^[qt]([1-4])(?:\s*(20\d{2}))?/);
    if (quarter) {
        const q = Number(quarter[1]);
        const yr = quarter[2] ? Number(quarter[2]) : fallbackYear;
        return { tier: 1, val: yr * 10 + q, label: raw };
    }

    const seq = normalized.match(/^(?:sem\.?|s|w|étape|etape|j\+?)\s*(-?\d+(?:\.\d+)?)/i);
    if (seq) {
        return { tier: 2, val: Number(seq[1]), label: raw };
    }

    const bareNum = normalized.match(/^(\d+)/);
    if (bareNum) {
        return { tier: 2, val: Number(bareNum[1]), label: raw };
    }

    return { tier: 3, val: 0, label: normalized };
};

export const sortTimelineMilestones = (milestones = [], fallbackYear = new Date().getFullYear()) => {
    if (!Array.isArray(milestones)) return [];
    return [...milestones]
        .map((m, idx) => ({ m, idx, k: parseTimelineSortKey(m, fallbackYear) }))
        .sort((a, b) => {
            if (a.k.tier !== b.k.tier) return a.k.tier - b.k.tier;
            if (a.k.val !== b.k.val) return a.k.val - b.k.val;
            if (a.k.label !== b.k.label) return a.k.label.localeCompare(b.k.label, 'fr');
            return a.idx - b.idx;
        })
        .map((entry) => entry.m);
};

export const parseDurationToMinutes = (raw) => {
    const s = String(raw || '').trim().toLowerCase().replace(',', '.');
    if (!s) return 0;
    const hm = s.match(/^(\d+(?:\.\d+)?)\s*h\s*(\d{1,2})?\s*(?:m|min)?$/);
    if (hm) {
        const hours = Number(hm[1]);
        const mins = hm[2] ? Number(hm[2]) : 0;
        return Number.isFinite(hours) && Number.isFinite(mins) ? Math.max(0, Math.round(hours * 60 + mins)) : 0;
    }
    const minsOnly = s.match(/^(\d+(?:\.\d+)?)\s*(?:m|min)$/);
    if (minsOnly) {
        const val = Number(minsOnly[1]);
        return Number.isFinite(val) ? Math.max(0, Math.round(val)) : 0;
    }
    const plain = s.match(/^(\d+(?:\.\d+)?)$/);
    if (plain) {
        const val = Number(plain[1]);
        return Number.isFinite(val) ? Math.max(0, Math.round(val)) : 0;
    }
    return 0;
};

export const formatMinutesCompact = (totalMinutes = 0) => {
    const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
    if (mins <= 0) return '';
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h === 0) return `${m}m`;
    if (m === 0) return `${h}h`;
    return `${h}h${String(m).padStart(2, '0')}`;
};

export const parseTimeSortMinutes = (timeStr = '') => {
    const clean = String(timeStr || '').trim().toLowerCase();
    const m = clean.match(/^(\d{1,2})\s*[h:]\s*(\d{1,2})?/);
    if (!m) return 9999;
    const hh = Number(m[1]);
    const mm = m[2] ? Number(m[2]) : 0;
    if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh > 24 || mm > 59) return 9999;
    return hh * 60 + mm;
};

// --- HELPERS CADRES MAGNÉTIQUES, TUNNEL DE CONVERSION & RENTABILITÉ ---

export const getFrameContainedElementIds = (frameEl, elements = [], alreadyExcludedIds = new Set()) => {
    if (!frameEl || frameEl.type !== 'frame' || frameEl.magnetic === false) return [];
    const fx = Number(frameEl.x || 0);
    const fy = Number(frameEl.y || 0);
    const fw = Number(frameEl.width || 0);
    const fh = Number(frameEl.height || 0);
    const fx2 = fx + fw;
    const fy2 = fy + fh;
    const contained = [];

    for (const item of elements || []) {
        if (!item || item.id === frameEl.id || item.locked || item.type === 'connector') continue;
        if (alreadyExcludedIds.has(item.id)) continue;
        const ix = Number(item.x || 0);
        const iy = Number(item.y || 0);
        const iw = Number(item.width || 160);
        const ih = Number(item.height || 100);

        if (item.type === 'frame') {
            const smallerAndInside =
                iw * ih < fw * fh &&
                ix >= fx &&
                iy >= fy &&
                ix + iw <= fx2 &&
                iy + ih <= fy2;
            if (smallerAndInside) contained.push(item.id);
            continue;
        }

        const cx = ix + iw / 2;
        const cy = iy + ih / 2;
        if (cx >= fx && cx <= fx2 && cy >= fy && cy <= fy2) {
            contained.push(item.id);
        }
    }
    return contained;
};

export const computeFunnelMetrics = (el) => {
    const rawSteps = Array.isArray(el?.steps) ? el.steps : [];
    const firstVal = Math.max(0, Number(rawSteps[0]?.value) || 0);
    const lastVal = rawSteps.length > 0 ? Math.max(0, Number(rawSteps[rawSteps.length - 1]?.value) || 0) : 0;

    const steps = rawSteps.map((st, idx) => {
        const val = Math.max(0, Number(st?.value) || 0);
        const prevVal = idx > 0 ? Math.max(0, Number(rawSteps[idx - 1]?.value) || 0) : val;
        const pctFromFirst = firstVal > 0 ? Math.round((val / firstVal) * 1000) / 10 : (idx === 0 && val > 0 ? 100 : 0);
        const stepRate = idx === 0 ? 100 : (prevVal > 0 ? Math.round((val / prevVal) * 1000) / 10 : 0);
        return {
            id: st?.id || `fst_${idx}`,
            label: String(st?.label ?? `Étape ${idx + 1}`),
            value: val,
            color: st?.color || 'blue',
            pctFromFirst: Math.min(100, pctFromFirst),
            stepRate,
        };
    });

    const overallRate = firstVal > 0 ? Math.round((lastVal / firstVal) * 1000) / 10 : 0;
    return { steps, firstVal, lastVal, overallRate };
};

export const computeProfitabilityMetrics = (el, allElements = []) => {
    const unitPrice = Number(el?.unitPrice ?? 0) || 0;
    const unitCost = Number(el?.unitCost ?? 0) || 0;
    const units = Math.max(0, Number(el?.units ?? 0) || 0);
    const currency = String(el?.currency || '€').slice(0, 6) || '€';

    let fixedCosts = Math.max(0, Number(el?.fixedCosts ?? 0) || 0);
    let isLinked = false;
    let linkedTableTitle = '';

    if (el?.linkedTableId && Array.isArray(allElements)) {
        const table = allElements.find((t) => t && t.type === 'table' && String(t.id) === String(el.linkedTableId));
        if (table) {
            const totals = computeTableColumnTotals(table);
            const targetColId = el.linkedColId && totals[el.linkedColId] ? el.linkedColId : Object.keys(totals)[0];
            if (targetColId && totals[targetColId]) {
                fixedCosts = Math.max(0, Math.round(totals[targetColId].sum * 100) / 100);
                isLinked = true;
                linkedTableTitle = table.title || 'Tableau';
            }
        }
    }

    const unitMargin = Math.round((unitPrice - unitCost) * 100) / 100;
    const marginRatePct = unitPrice > 0 ? Math.round((unitMargin / unitPrice) * 1000) / 10 : 0;
    const revenue = Math.round(unitPrice * units * 100) / 100;
    const totalVariableCosts = Math.round(unitCost * units * 100) / 100;
    const totalCosts = Math.round((fixedCosts + totalVariableCosts) * 100) / 100;
    const netProfit = Math.round((revenue - totalCosts) * 100) / 100;

    const viable = unitMargin > 0;
    const breakEvenUnits = viable ? Math.ceil(fixedCosts / unitMargin) : null;
    const breakEvenRevenue = viable ? Math.round(breakEvenUnits * unitPrice * 100) / 100 : null;
    const progressToBreakEvenPct = viable && breakEvenUnits > 0
        ? Math.min(100, Math.round((units / breakEvenUnits) * 100))
        : (viable && fixedCosts === 0 ? 100 : 0);

    return {
        unitPrice,
        unitCost,
        fixedCosts,
        units,
        currency,
        unitMargin,
        marginRatePct,
        revenue,
        totalVariableCosts,
        totalCosts,
        netProfit,
        viable,
        breakEvenUnits,
        breakEvenRevenue,
        progressToBreakEvenPct,
        isLinked,
        linkedTableTitle,
    };
};
