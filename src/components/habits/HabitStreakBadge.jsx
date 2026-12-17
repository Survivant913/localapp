import React from 'react';
import { Flame } from 'lucide-react';

function resolveStreakTier(streak, celebrate) {
    if (celebrate) {
        return {
            wrapCls: 'bg-emerald-500/15 border-emerald-500/50 text-emerald-600 dark:text-emerald-400 ring-2 ring-emerald-500/30 scale-105',
            iconCls: 'text-emerald-500 fill-emerald-500/30',
        };
    }
    if (streak >= 14) {
        return {
            wrapCls: 'bg-amber-500/15 border-amber-500/45 text-amber-600 dark:text-amber-400',
            iconCls: 'text-amber-500 fill-amber-500/35',
        };
    }
    if (streak >= 7) {
        return {
            wrapCls: 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400',
            iconCls: 'text-amber-500 fill-amber-500/20',
        };
    }
    if (streak >= 3) {
        return {
            wrapCls: 'bg-zinc-900 dark:bg-white border-zinc-900 dark:border-white text-white dark:text-[#09090b]',
            iconCls: 'fill-current/15',
        };
    }
    return {
        wrapCls: 'bg-zinc-100 dark:bg-[#09090b] border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200',
        iconCls: 'text-zinc-500 dark:text-zinc-400',
    };
}

const SIZE_CLASSES = {
    xs: {
        box: 'px-1.5 py-0.5 gap-1 text-[10px] rounded-md',
        icon: 11,
    },
    sm: {
        box: 'px-2 py-0.5 gap-1 text-[11px] rounded-lg',
        icon: 13,
    },
    md: {
        box: 'px-2.5 py-1 gap-1.5 text-xs rounded-lg',
        icon: 14,
    },
};

/**
 * Badge série brutaliste (icône Flamme vectorielle Lucide, sans emoji).
 */
export default function HabitStreakBadge({
    streak = 0,
    catchup = false,
    celebrate = false,
    prefix = '',
    size = 'sm',
    className = '',
}) {
    if (!streak || streak <= 0) return null;

    const tier = resolveStreakTier(streak, celebrate);
    const dim = SIZE_CLASSES[size] || SIZE_CLASSES.sm;
    const tooltip = catchup
        ? `Série active : ${streak}j · Rattrapage activé (ne casse qu'en cas d'échec définitif sur le cycle)`
        : `Série active : ${streak}j · Mode strict (casse si une séance prévue est manquée)`;

    return (
        <span
            title={tooltip}
            className={`inline-flex items-center font-mono font-bold tabular-nums tracking-tight border transition-all duration-300 shrink-0 ${dim.box} ${tier.wrapCls} ${className}`}
        >
            <Flame size={dim.icon} strokeWidth={2.4} className={`shrink-0 ${tier.iconCls}`} />
            {prefix && (
                <span className="text-[9px] uppercase tracking-wider opacity-75">{prefix}</span>
            )}
            <span>{streak}j</span>
            {celebrate && (
                <span className="text-[9px] font-bold uppercase text-emerald-600 dark:text-emerald-300">+1</span>
            )}
        </span>
    );
}
