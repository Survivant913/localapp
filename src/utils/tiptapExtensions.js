import { Mark, Node, mergeAttributes, wrappingInputRule } from '@tiptap/core';

export const normalizeImgWidth = (raw) => {
    const str = String(raw || '').trim();
    const m = str.match(/^(\d{1,3})%$/);
    if (!m) return '100%';
    const n = Math.max(15, Math.min(100, Number(m[1])));
    return `${n}%`;
};

export const normalizeImgAlign = (raw) => {
    const clean = String(raw || '').trim().toLowerCase();
    if (clean === 'float-left' || clean === 'left') return 'float-left';
    if (clean === 'float-right' || clean === 'right') return 'float-right';
    return 'center';
};

export const getNextImageAttrsForAlign = (currentWidth, nextAlign) => {
    const cleanAlign = normalizeImgAlign(nextAlign);
    const curW = parseInt(normalizeImgWidth(currentWidth), 10) || 100;
    if (cleanAlign === 'float-left' || cleanAlign === 'float-right') {
        return {
            align: cleanAlign,
            width: curW >= 80 ? '45%' : `${curW}%`,
        };
    }
    return { align: 'center', width: `${curW}%` };
};

export const getImageContainerStyle = (width, align) => {
    const w = normalizeImgWidth(width);
    const a = normalizeImgAlign(align);
    if (a === 'float-left') {
        return {
            width: w,
            float: 'left',
            margin: '0.25rem 1.25rem 0.75rem 0',
            display: 'block',
        };
    }
    if (a === 'float-right') {
        return {
            width: w,
            float: 'right',
            margin: '0.25rem 0 0.75rem 1.25rem',
            display: 'block',
        };
    }
    return {
        width: w,
        float: 'none',
        margin: '1rem auto',
        display: 'block',
    };
};

export const getImageInlineHtmlStyle = (width, align) => {
    const st = getImageContainerStyle(width, align);
    return `width: ${st.width}; height: auto; float: ${st.float}; margin: ${st.margin}; display: block;`;
};

export const TextColor = Mark.create({
    name: 'textColor',

    addAttributes() {
        return {
            color: {
                default: null,
                parseHTML: (element) => element.getAttribute('data-text-color') || element.style?.color || null,
                renderHTML: (attributes) => {
                    if (!attributes.color) return {};
                    return {
                        'data-text-color': attributes.color,
                        style: `color: ${attributes.color}`,
                    };
                },
            },
        };
    },

    parseHTML() {
        return [
            { tag: 'span[data-text-color]' },
            {
                style: 'color',
                getAttrs: (val) => (val ? { color: val } : false),
            },
        ];
    },

    renderHTML({ HTMLAttributes }) {
        return ['span', mergeAttributes(HTMLAttributes), 0];
    },

    addCommands() {
        return {
            setTextColor: (color) => ({ commands }) => commands.setMark(this.name, { color }),
            unsetTextColor: () => ({ commands }) => commands.unsetMark(this.name),
        };
    },
});

export const TaskList = Node.create({
    name: 'taskList',
    group: 'block list',
    content: 'taskItem+',

    parseHTML() {
        return [{ tag: 'ul[data-type="taskList"]', priority: 51 }];
    },

    renderHTML({ HTMLAttributes }) {
        return ['ul', mergeAttributes(HTMLAttributes, { 'data-type': 'taskList', class: 'tiptap-task-list' }), 0];
    },

    addCommands() {
        return {
            toggleTaskList: () => ({ commands }) => commands.toggleList(this.name, 'taskItem'),
        };
    },
});

export const TaskItemBase = Node.create({
    name: 'taskItem',
    content: 'paragraph block*',
    defining: true,

    addAttributes() {
        return {
            checked: {
                default: false,
                keepOnSplit: false,
                parseHTML: (element) => element.getAttribute('data-checked') === 'true',
                renderHTML: (attributes) => ({
                    'data-checked': attributes.checked ? 'true' : 'false',
                }),
            },
        };
    },

    parseHTML() {
        return [{ tag: 'li[data-type="taskItem"]', priority: 51 }];
    },

    renderHTML({ node, HTMLAttributes }) {
        return [
            'li',
            mergeAttributes(HTMLAttributes, {
                'data-type': 'taskItem',
                'data-checked': node.attrs.checked ? 'true' : 'false',
            }),
            ['div', { class: 'tiptap-task-content' }, 0],
        ];
    },

    addKeyboardShortcuts() {
        return {
            Enter: () => this.editor.commands.splitListItem(this.name),
            'Shift-Tab': () => this.editor.commands.liftListItem(this.name),
            Tab: () => this.editor.commands.sinkListItem(this.name),
        };
    },

    addInputRules() {
        return [
            wrappingInputRule({
                find: /^\s*(\[([( |x])?\])\s$/,
                type: this.type,
                getAttributes: (match) => ({
                    checked: match[match.length - 1] === 'x',
                }),
            }),
        ];
    },
});

export const CALLOUT_TONES = [
    { id: 'info', label: 'Info' },
    { id: 'warn', label: 'Important' },
    { id: 'ok', label: 'Validé' },
    { id: 'note', label: 'Note' },
];

export const CalloutBase = Node.create({
    name: 'callout',
    group: 'block',
    content: 'block+',
    defining: true,

    addAttributes() {
        return {
            tone: {
                default: 'info',
                parseHTML: (element) => element.getAttribute('data-tone') || 'info',
                renderHTML: (attributes) => ({
                    'data-tone': attributes.tone || 'info',
                }),
            },
        };
    },

    parseHTML() {
        return [{ tag: 'div[data-callout]' }];
    },

    renderHTML({ HTMLAttributes }) {
        return ['div', mergeAttributes(HTMLAttributes, { 'data-callout': '', class: 'tiptap-callout' }), 0];
    },

    addCommands() {
        return {
            toggleCallout: () => ({ commands }) => commands.toggleWrap(this.name),
        };
    },
});
