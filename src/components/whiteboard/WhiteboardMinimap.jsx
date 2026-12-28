import { memo, useMemo } from 'react';
import { getElementBoundingBox, getWhiteboardColor } from '../../utils/whiteboardEngine';

function WhiteboardMinimap({
    elements = [],
    elementsById,
    viewport,
    canvasSize,
    remoteCursors = [],
    onJumpToWorld,
}) {
    const W = 172;
    const H = 112;

    const bounds = useMemo(() => {
        const viewWorldW = (canvasSize.width || 1200) / Math.max(0.15, viewport.zoom);
        const viewWorldH = (canvasSize.height || 800) / Math.max(0.15, viewport.zoom);
        const viewWorldX = -viewport.x / Math.max(0.15, viewport.zoom);
        const viewWorldY = -viewport.y / Math.max(0.15, viewport.zoom);

        let minX = viewWorldX;
        let minY = viewWorldY;
        let maxX = viewWorldX + viewWorldW;
        let maxY = viewWorldY + viewWorldH;

        for (const el of elements) {
            const box = getElementBoundingBox(el, elementsById);
            if (!box) continue;
            minX = Math.min(minX, box.x);
            minY = Math.min(minY, box.y);
            maxX = Math.max(maxX, box.x + box.width);
            maxY = Math.max(maxY, box.y + box.height);
        }

        const pad = 220;
        minX -= pad;
        minY -= pad;
        maxX += pad;
        maxY += pad;

        const worldW = Math.max(400, maxX - minX);
        const worldH = Math.max(300, maxY - minY);
        const scale = Math.min((W - 12) / worldW, (H - 12) / worldH);

        return {
            minX,
            minY,
            worldW,
            worldH,
            scale,
            offsetX: (W - worldW * scale) / 2,
            offsetY: (H - worldH * scale) / 2,
            viewRect: { x: viewWorldX, y: viewWorldY, w: viewWorldW, h: viewWorldH },
        };
    }, [elements, elementsById, viewport, canvasSize]);

    const toMini = (wx, wy) => ({
        x: bounds.offsetX + (wx - bounds.minX) * bounds.scale,
        y: bounds.offsetY + (wy - bounds.minY) * bounds.scale,
    });

    const handlePointerNavigate = (e) => {
        e.stopPropagation();
        const rect = e.currentTarget.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const wx = bounds.minX + (mx - bounds.offsetX) / bounds.scale;
        const wy = bounds.minY + (my - bounds.offsetY) / bounds.scale;
        onJumpToWorld?.(wx, wy);
    };

    const vpPos = toMini(bounds.viewRect.x, bounds.viewRect.y);

    return (
        <div
            onPointerDown={(e) => {
                handlePointerNavigate(e);
            }}
            className="hidden sm:block absolute bottom-5 right-5 z-30 rounded-xl bg-white/90 dark:bg-[#111113]/90 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 shadow-xl overflow-hidden cursor-crosshair select-none"
            style={{ width: W, height: H }}
            title="Mini-carte : cliquez pour déplacer la vue"
        >
            <svg width={W} height={H} className="block">
                {elements.map((el) => {
                    if (el.type === 'connector') return null;
                    const box = getElementBoundingBox(el, elementsById);
                    if (!box) return null;
                    const p = toMini(box.x, box.y);
                    const c = getWhiteboardColor(el.color);
                    return (
                        <rect
                            key={el.id}
                            x={p.x}
                            y={p.y}
                            width={Math.max(3, box.width * bounds.scale)}
                            height={Math.max(2, box.height * bounds.scale)}
                            rx={1}
                            fill={el.type === 'frame' ? 'transparent' : c.swatch}
                            fillOpacity={el.type === 'frame' ? 0 : 0.65}
                            stroke={el.type === 'frame' ? c.swatch : 'none'}
                            strokeWidth={el.type === 'frame' ? 1 : 0}
                            strokeDasharray={el.type === 'frame' ? '2 2' : undefined}
                        />
                    );
                })}

                {remoteCursors.map((rc) => {
                    const p = toMini(rc.x, rc.y);
                    return (
                        <circle
                            key={rc.clientId}
                            cx={p.x}
                            cy={p.y}
                            r={2.5}
                            fill={rc.color || '#3b82f6'}
                        />
                    );
                })}

                <rect
                    x={vpPos.x}
                    y={vpPos.y}
                    width={Math.max(8, bounds.viewRect.w * bounds.scale)}
                    height={Math.max(6, bounds.viewRect.h * bounds.scale)}
                    fill="rgba(59, 130, 246, 0.12)"
                    stroke="#3b82f6"
                    strokeWidth={1.25}
                    rx={2}
                />
            </svg>
        </div>
    );
}

export default memo(WhiteboardMinimap);
