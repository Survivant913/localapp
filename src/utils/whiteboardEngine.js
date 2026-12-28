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
        xAxisLabel: 'Complexité →',
        yAxisLabel: '↑ Valeur',
        quadrants: [
            { id: 'q1', title: 'Priorité absolue', color: 'emerald' },
            { id: 'q2', title: 'Pari stratégique', color: 'violet' },
            { id: 'q3', title: 'Bonus rapide', color: 'amber' },
            { id: 'q4', title: 'Hors périmètre', color: 'zinc' },
        ],
    },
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
            voteCounts: partial.voteCounts && typeof partial.voteCounts === 'object' ? { ...partial.voteCounts } : undefined,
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
            votes: Array.isArray(partial.votes) ? partial.votes : [],
            voteCounts: partial.voteCounts && typeof partial.voteCounts === 'object' ? { ...partial.voteCounts } : undefined,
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
            ? partial.items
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
        return {
            id,
            type: 'card',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(230, Number(partial.width ?? 310)),
            height: Math.max(150, Number(partial.height ?? 200)),
            title: String(partial.title ?? 'Carte Fiche'),
            status: String(partial.status ?? 'Idée'),
            progress,
            description: String(partial.description ?? ''),
            votes: Array.isArray(partial.votes) ? partial.votes : [],
            voteCounts: partial.voteCounts && typeof partial.voteCounts === 'object' ? { ...partial.voteCounts } : undefined,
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
        const columns = Array.isArray(partial.columns) && partial.columns.length > 0 ? partial.columns : defaultCols;
        const firstColId = columns[0].id;
        const secondColId = columns[1]?.id || firstColId;
        const cards = Array.isArray(partial.cards)
            ? partial.cards
            : [
                { id: createElementId('kcard'), columnId: firstColId, title: 'Première piste', tag: 'Prioritaire', note: '' },
                { id: createElementId('kcard'), columnId: secondColId, title: 'Analyse en cours', tag: 'Normal', note: '' },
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
        const rawQuads = Array.isArray(partial.quadrants) && partial.quadrants.length === 4
            ? partial.quadrants
            : defaultQuad.quadrants;
        const quadrants = rawQuads.map((q, idx) => ({
            id: String(q?.id || `q${idx + 1}`),
            title: String(q?.title || defaultQuad.quadrants[idx].title),
            color: q?.color || defaultQuad.quadrants[idx].color,
        }));
        const qIds = new Set(quadrants.map((q) => q.id));
        const items = Array.isArray(partial.items)
            ? partial.items
                .filter((it) => it && typeof it.text === 'string')
                .map((it) => ({
                    id: String(it.id || createElementId('mit')),
                    quadrantId: qIds.has(String(it.quadrantId)) ? String(it.quadrantId) : quadrants[0].id,
                    text: String(it.text),
                    note: String(it.note || ''),
                }))
            : [
                { id: createElementId('mit'), quadrantId: quadrants[0].id, text: 'Action rapide à fort impact', note: '' },
                { id: createElementId('mit'), quadrantId: quadrants[1].id, text: 'Chantier clé', note: '' },
            ];
        return {
            id,
            type: 'matrix',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(440, Number(partial.width ?? 640)),
            height: Math.max(340, Number(partial.height ?? 480)),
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

    if (type === 'timeline') {
        const validStatuses = ['todo', 'in_progress', 'done'];
        const milestones = Array.isArray(partial.milestones)
            ? partial.milestones
                .filter((m) => m && typeof m.title === 'string')
                .map((m) => ({
                    id: String(m.id || createElementId('mls')),
                    date: String(m.date || 'Étape'),
                    title: String(m.title),
                    status: validStatuses.includes(m.status) ? m.status : 'todo',
                    color: m.color || (m.status === 'done' ? 'emerald' : m.status === 'in_progress' ? 'blue' : 'amber'),
                    note: String(m.note || ''),
                }))
            : [
                { id: createElementId('mls'), date: 'Sem. 1', title: 'Cadrage', status: 'done', color: 'emerald', note: '' },
                { id: createElementId('mls'), date: 'Sem. 3', title: 'Prototype', status: 'in_progress', color: 'blue', note: '' },
                { id: createElementId('mls'), date: 'Sem. 6', title: 'Lancement', status: 'todo', color: 'amber', note: '' },
            ];
        return {
            id,
            type: 'timeline',
            x: Number(partial.x ?? 0),
            y: Number(partial.y ?? 0),
            width: Math.max(460, Number(partial.width ?? 720)),
            height: Math.max(210, Number(partial.height ?? 280)),
            title: String(partial.title ?? 'Frise Chronologique'),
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
    return {
        version: 1,
        bgStyle: ['dots', 'grid', 'plain'].includes(src.bgStyle) ? src.bgStyle : 'dots',
        elements: list,
        ...(Object.keys(portals).length > 0 ? { portals } : {}),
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

export const exportBoardSnapshotFromYDoc = (ydoc) => {
    const elements = readElementsFromYDoc(ydoc, null);
    const yMeta = ydoc.getMap('meta');
    const bgStyle = yMeta.get('bgStyle') || 'dots';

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
        },
        yjs_state: Array.from(Y.encodeStateAsUpdate(ydoc)),
        bg_style: bgStyle,
    };
};

const collectSearchableFromList = (list = [], parts = []) => {
    for (const el of list) {
        if (!el) continue;
        if (el.title) parts.push(el.title);
        if (el.text) parts.push(el.text);
        if (el.label) parts.push(el.label);
        if (el.caption) parts.push(el.caption);
        if (el.note) parts.push(el.note);
        if (el.url) parts.push(el.url);
        if (el.status) parts.push(el.status);
        if (el.description) parts.push(el.description);
        if (el.stampKind) parts.push(el.stampKind);
        if (el.code) parts.push(el.code);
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
        if (el.type === 'doc') {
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
                if (m?.note) parts.push(m.note);
            }
        }
    }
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

        if (el.type === 'shape' && el.shapeKind === 'circle') {
            chunks.push(`<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2}" fill="${c.fill}" stroke="${c.swatch}" stroke-width="2"/>`);
            chunks.push(`<text x="${x + w / 2}" y="${y + h / 2 + 4}" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="600" fill="${inkHex}">${escapeXml(el.text || '')}</text>`);
            continue;
        }

        if (el.type === 'shape' && el.shapeKind === 'diamond') {
            chunks.push(`<polygon points="${x + w / 2},${y} ${x + w},${y + h / 2} ${x + w / 2},${y + h} ${x},${y + h / 2}" fill="${c.fill}" stroke="${c.swatch}" stroke-width="2"/>`);
            chunks.push(`<text x="${x + w / 2}" y="${y + h / 2 + 4}" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="600" fill="${inkHex}">${escapeXml(el.text || '')}</text>`);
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

        if (el.type === 'matrix') {
            chunks.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${cardBgHex}" stroke="${c.swatch}" stroke-width="2"/>`);
            chunks.push(`<text x="${x + 14}" y="${y + 26}" font-family="monospace" font-size="12" font-weight="bold" fill="${inkHex}">${escapeXml(String(el.title || 'Matrice 2×2').slice(0, 42))}</text>`);
            const gx = x + 18;
            const gy = y + 40;
            const gw = Math.max(120, w - 36);
            const gh = Math.max(80, h - 62);
            const qw = gw / 2;
            const qh = gh / 2;
            chunks.push(`<rect x="${gx}" y="${gy}" width="${gw}" height="${gh}" rx="8" fill="none" stroke="${c.swatch}" stroke-opacity="0.35" stroke-width="1"/>`);
            chunks.push(`<line x1="${gx + qw}" y1="${gy}" x2="${gx + qw}" y2="${gy + gh}" stroke="${c.swatch}" stroke-opacity="0.5" stroke-width="1.5"/>`);
            chunks.push(`<line x1="${gx}" y1="${gy + qh}" x2="${gx + gw}" y2="${gy + qh}" stroke="${c.swatch}" stroke-opacity="0.5" stroke-width="1.5"/>`);
            const quads = Array.isArray(el.quadrants) ? el.quadrants : [];
            const items = Array.isArray(el.items) ? el.items : [];
            quads.slice(0, 4).forEach((q, idx) => {
                const col = idx % 2;
                const row = Math.floor(idx / 2);
                const qx = gx + col * qw + 10;
                const qy = gy + row * qh + 20;
                const qc = getWhiteboardColor(q.color);
                chunks.push(`<text x="${qx}" y="${qy}" font-family="monospace" font-size="10" font-weight="bold" fill="${qc.swatch}">${escapeXml(String(q.title || '').slice(0, 22))}</text>`);
                const qItems = items.filter((it) => it.quadrantId === q.id).slice(0, 3);
                qItems.forEach((it, itemIdx) => {
                    chunks.push(`<text x="${qx}" y="${qy + 16 + itemIdx * 15}" font-family="sans-serif" font-size="10" fill="${inkHex}">• ${escapeXml(String(it.text || '').slice(0, 28))}</text>`);
                });
            });
            continue;
        }

        if (el.type === 'timeline') {
            chunks.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${cardBgHex}" stroke="${c.swatch}" stroke-width="2"/>`);
            chunks.push(`<text x="${x + 14}" y="${y + 26}" font-family="monospace" font-size="12" font-weight="bold" fill="${inkHex}">${escapeXml(String(el.title || 'Frise Chronologique').slice(0, 42))}</text>`);
            const milestones = Array.isArray(el.milestones) ? el.milestones : [];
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

// --- PRÉSENTATION (CADRES), VOTES COLLABORATIFS & MODÈLES RÉUTILISABLES ---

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

export const getElementVoteStats = (el, currentEmail = '', voteSession = null) => {
    if (!el) return { total: 0, myVotes: 0, visibleTotal: 0, isHidden: false };
    const cleanMe = normalizeEmail(currentEmail);
    const counts = {};

    if (el.voteCounts && typeof el.voteCounts === 'object') {
        for (const [email, raw] of Object.entries(el.voteCounts)) {
            const norm = normalizeEmail(email);
            const n = Math.max(0, Math.floor(Number(raw) || 0));
            if (norm && n > 0) counts[norm] = (counts[norm] || 0) + n;
        }
    } else if (Array.isArray(el.votes)) {
        for (const v of el.votes) {
            const norm = normalizeEmail(v);
            if (norm) counts[norm] = (counts[norm] || 0) + 1;
        }
    }

    const total = Object.values(counts).reduce((acc, n) => acc + n, 0);
    const myVotes = cleanMe ? (counts[cleanMe] || 0) : 0;
    const isHidden = Boolean(voteSession?.active && voteSession?.secret && !voteSession?.revealed);
    return {
        total,
        myVotes,
        visibleTotal: isHidden ? myVotes : total,
        isHidden,
    };
};

export const getUserTotalVotesCast = (elements = [], currentEmail = '') => {
    const cleanMe = normalizeEmail(currentEmail);
    if (!cleanMe) return 0;
    let sum = 0;
    for (const el of elements || []) {
        if (!el) continue;
        sum += getElementVoteStats(el, cleanMe, null).myVotes;
    }
    return sum;
};

export const VOTEABLE_WHITEBOARD_TYPES = new Set([
    'sticky', 'text', 'doc', 'card', 'code', 'shape', 'mindmap_node',
    'kanban', 'table', 'matrix', 'timeline', 'checklist', 'portal', 'image', 'link',
]);

export const computeTopVotedElements = (elements = [], limit = 3) => {
    const scored = [];
    for (const el of elements || []) {
        if (!el || !VOTEABLE_WHITEBOARD_TYPES.has(el.type)) continue;
        const { total } = getElementVoteStats(el, '', null);
        if (total > 0) {
            scored.push({
                id: el.id,
                total,
                title: String(el.title || el.text || 'Élément').trim().slice(0, 48),
                type: el.type,
            });
        }
    }
    scored.sort((a, b) => b.total - a.total || a.title.localeCompare(b.title));
    return scored.slice(0, Math.max(1, limit)).map((item, idx) => ({ ...item, rank: idx + 1 }));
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
