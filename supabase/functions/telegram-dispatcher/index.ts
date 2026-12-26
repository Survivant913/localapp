import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const JSON_HEADERS = {
    ...corsHeaders,
    'Content-Type': 'application/json',
};

const normalizeEmail = (email: unknown): string =>
    String(email ?? '').trim().toLowerCase();

const normalizeSearch = (str: unknown): string =>
    String(str ?? '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();

const isValidChatId = (raw: unknown): boolean =>
    /^-?\d{5,20}$/.test(String(raw ?? '').trim());

const escapeHtml = (value: unknown): string =>
    String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

const timingSafeEqual = (a: string, b: string): boolean => {
    if (!a || !b || a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) {
        diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return diff === 0;
};

const safeTimezone = (tz: unknown): string => {
    const candidate = String(tz ?? '').trim() || 'Europe/Paris';
    try {
        new Intl.DateTimeFormat('fr-FR', { timeZone: candidate }).format(new Date());
        return candidate;
    } catch {
        return 'Europe/Paris';
    }
};

const getLocalDateAndMinutes = (date: Date, timeZone: string): { dateISO: string; timeStr: string; minutesOfDay: number } => {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(date);

    const map: Record<string, string> = {};
    for (const p of parts) {
        if (p.type !== 'literal') map[p.type] = p.value;
    }
    const dateISO = `${map.year}-${map.month}-${map.day}`;
    const hour = Number(map.hour ?? 0);
    const minute = Number(map.minute ?? 0);
    return {
        dateISO,
        timeStr: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
        minutesOfDay: hour * 60 + minute,
    };
};

const formatDateTimeFr = (date: Date, timeZone: string): string => {
    return new Intl.DateTimeFormat('fr-FR', {
        timeZone,
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).format(date);
};

const addDaysISO = (dateISO: string, days: number): string => {
    const [y, m, d] = dateISO.split('-').map(Number);
    const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
    return dt.toISOString().slice(0, 10);
};

const parseMorningMinutes = (rawTime: unknown): number => {
    const str = String(rawTime ?? '').trim();
    const match = str.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
    if (!match) return 8 * 60 + 30;
    return Number(match[1]) * 60 + Number(match[2]);
};

const normalizeLeadOffsets = (rawOffsets: unknown, rawSingle: unknown): number[] => {
    if (Array.isArray(rawOffsets)) {
        const set = new Set<number>();
        for (const item of rawOffsets) {
            if (item === null || item === undefined || item === '') continue;
            const n = Number(item);
            if (!Number.isFinite(n) || n < 0) continue;
            set.add(Math.min(1440, Math.round(n)));
        }
        return Array.from(set).sort((a, b) => b - a);
    }
    if (rawSingle !== null && rawSingle !== undefined && rawSingle !== '') {
        const n = Number(rawSingle);
        if (Number.isFinite(n) && n >= 0) {
            return [Math.min(1440, Math.round(n))];
        }
    }
    return [15, 0];
};

const normalizeDeadlineReminders = (rawList: unknown): Set<string> => {
    if (Array.isArray(rawList)) {
        const set = new Set<string>();
        for (const id of rawList) {
            const clean = String(id ?? '').trim();
            if (clean === 'day_before' || clean === 'same_morning') {
                set.add(clean);
            }
        }
        return set;
    }
    return new Set(['same_morning']);
};

const formatOffsetLabel = (offsetMin: number): string => {
    if (offsetMin <= 0) return 'maintenant';
    if (offsetMin < 60) return `dans ${offsetMin} min`;
    const hours = Math.floor(offsetMin / 60);
    const rem = offsetMin % 60;
    return rem > 0 ? `dans ${hours} h ${String(rem).padStart(2, '0')}` : `dans ${hours} h`;
};

const isWithinOffsetWindow = (targetMs: number, offsetMin: number, nowMs: number): boolean => {
    const notifyAtMs = targetMs - offsetMin * 60_000;
    const sinceTargetMs = nowMs - notifyAtMs;
    return sinceTargetMs >= -5_000 && sinceTargetMs <= 150_000;
};

const hasInvitedEmail = (invitedStr: unknown, targetEmail: string): boolean => {
    if (!invitedStr || !targetEmail) return false;
    return String(invitedStr)
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .includes(targetEmail);
};

async function sendTelegramMessage(botToken: string, chatId: string, htmlText: string) {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            chat_id: chatId,
            text: htmlText,
            parse_mode: 'HTML',
            disable_web_page_preview: true,
        }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok || !payload?.ok) {
        const desc = String(payload?.description || `HTTP ${res.status}`);
        return { ok: false, status: res.status, description: desc };
    }
    return { ok: true, status: res.status, description: 'OK' };
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN') ?? '';
    const cronSecret = Deno.env.get('TELEGRAM_CRON_SECRET') ?? '';

    if (!supabaseUrl || !serviceRoleKey) {
        return new Response(
            JSON.stringify({ ok: false, error: 'Variables SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY manquantes.' }),
            { status: 500, headers: JSON_HEADERS }
        );
    }

    if (!botToken) {
        return new Response(
            JSON.stringify({ ok: false, error: 'Secret TELEGRAM_BOT_TOKEN non configuré dans Supabase Edge Functions.' }),
            { status: 500, headers: JSON_HEADERS }
        );
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
    });

    const body = await req.json().catch(() => ({} as Record<string, unknown>));
    const mode = String(body?.mode || 'cron');

    // -------------------------------------------------------------------------
    // MODE 0 : INFOS PUBLIQUES DU BOT (@username / lien t.me, JWT utilisateur requis)
    // -------------------------------------------------------------------------
    if (mode === 'bot_info') {
        const authHeader = req.headers.get('Authorization') || '';
        const token = authHeader.replace(/^Bearer\s+/i, '').trim();
        if (!token) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Authentification requise.' }),
                { status: 401, headers: JSON_HEADERS }
            );
        }

        const { data: authRes, error: authErr } = await supabaseAdmin.auth.getUser(token);
        if (authErr || !authRes?.user) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Session invalide.' }),
                { status: 401, headers: JSON_HEADERS }
            );
        }

        const meRes = await fetch(`https://api.telegram.org/bot${botToken}/getMe`);
        const mePayload = await meRes.json().catch(() => ({}));
        const username = String(mePayload?.result?.username || '').trim();
        if (!meRes.ok || !mePayload?.ok || !username) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Impossible de lire les informations publiques du bot.' }),
                { status: 400, headers: JSON_HEADERS }
            );
        }

        return new Response(
            JSON.stringify({
                ok: true,
                username,
                firstName: String(mePayload?.result?.first_name || username),
                link: `https://t.me/${username}`,
            }),
            { status: 200, headers: JSON_HEADERS }
        );
    }

    // -------------------------------------------------------------------------
    // MODE 1 : TEST MANUEL DEPUIS PARAMÈTRES (JWT utilisateur requis)
    // -------------------------------------------------------------------------
    if (mode === 'test') {
        const authHeader = req.headers.get('Authorization') || '';
        const token = authHeader.replace(/^Bearer\s+/i, '').trim();
        if (!token) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Authentification requise pour tester Telegram.' }),
                { status: 401, headers: JSON_HEADERS }
            );
        }

        const { data: authRes, error: authErr } = await supabaseAdmin.auth.getUser(token);
        if (authErr || !authRes?.user) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Session expirée ou invalide.' }),
                { status: 401, headers: JSON_HEADERS }
            );
        }

        const user = authRes.user;
        const { data: prof } = await supabaseAdmin
            .from('profiles')
            .select('settings')
            .eq('id', user.id)
            .maybeSingle();

        const tgCfg = (prof?.settings as Record<string, any> | null)?.telegram || {};
        const targetChatId = String(body?.chatId ?? tgCfg.chatId ?? '').trim();
        const tz = safeTimezone(body?.timezone ?? tgCfg.timezone);

        if (!isValidChatId(targetChatId)) {
            return new Response(
                JSON.stringify({ ok: false, error: 'Chat ID Telegram invalide (format numérique attendu).' }),
                { status: 400, headers: JSON_HEADERS }
            );
        }

        const nowLabel = formatDateTimeFr(new Date(), tz);
        const testMsg =
            `<b>Thuban OS — Test Telegram</b>\n` +
            `Connexion réussie pour <b>${escapeHtml(user.email || 'utilisateur')}</b>.\n` +
            `Heure locale (${escapeHtml(tz)}) : <code>${escapeHtml(nowLabel)}</code>`;

        const tgRes = await sendTelegramMessage(botToken, targetChatId, testMsg);
        if (!tgRes.ok) {
            let hint = tgRes.description;
            if (/chat not found|bot was blocked|user is deactivated/i.test(tgRes.description)) {
                hint = `${tgRes.description} — Vérifiez que vous avez bien envoyé /start à votre bot sur Telegram et vérifiez le Chat ID.`;
            }
            return new Response(
                JSON.stringify({ ok: false, error: hint }),
                { status: 400, headers: JSON_HEADERS }
            );
        }

        return new Response(
            JSON.stringify({ ok: true, message: 'Message test envoyé sur Telegram.' }),
            { status: 200, headers: JSON_HEADERS }
        );
    }

    // -------------------------------------------------------------------------
    // MODE 2 : CRON AUTOMATIQUE (x-cron-secret requis)
    // -------------------------------------------------------------------------
    const providedCronSecret = String(req.headers.get('x-cron-secret') || '').trim();
    if (!cronSecret || !timingSafeEqual(providedCronSecret, cronSecret)) {
        return new Response(
            JSON.stringify({ ok: false, error: 'x-cron-secret invalide ou manquant.' }),
            { status: 401, headers: JSON_HEADERS }
        );
    }

    const now = new Date();
    const nowMs = now.getTime();
    const isoMinus48h = new Date(nowMs - 48 * 3600_000).toISOString();
    const isoPlus48h = new Date(nowMs + 48 * 3600_000).toISOString();
    const isoMinus30m = new Date(nowMs - 30 * 60_000).toISOString();
    const isoMinus15m = new Date(nowMs - 15 * 60_000).toISOString();
    const isoMinus30d = new Date(nowMs - 30 * 24 * 3600_000).toISOString();

    // 1. Récupérer les utilisateurs ayant activé Telegram
    const { data: profiles, error: profErr } = await supabaseAdmin
        .from('profiles')
        .select('id, settings');

    if (profErr) {
        return new Response(
            JSON.stringify({ ok: false, error: `Lecture profiles échouée : ${profErr.message}` }),
            { status: 500, headers: JSON_HEADERS }
        );
    }

    const enabledProfiles = (profiles || []).filter((p: any) => {
        const tg = p?.settings?.telegram;
        return tg && tg.enabled === true && isValidChatId(tg.chatId);
    });

    if (enabledProfiles.length === 0) {
        return new Response(
            JSON.stringify({ ok: true, checkedUsers: 0, sent: 0 }),
            { status: 200, headers: JSON_HEADERS }
        );
    }

    // 2. Cartographier auth.users pour obtenir l'email exact de chaque compte
    const userEmailById = new Map<string, string>();
    let page = 1;
    while (true) {
        const { data: usersPage, error: usersErr } = await supabaseAdmin.auth.admin.listUsers({
            page,
            perPage: 1000,
        });
        if (usersErr || !usersPage?.users?.length) break;
        for (const u of usersPage.users) {
            if (u?.id && u?.email) {
                userEmailById.set(String(u.id), normalizeEmail(u.email));
            }
        }
        if (usersPage.users.length < 1000) break;
        page += 1;
    }

    const users = enabledProfiles.map((p: any) => {
        const tg = p.settings.telegram;
        return {
            id: String(p.id),
            email: userEmailById.get(String(p.id)) || '',
            chatId: String(tg.chatId).trim(),
            leadOffsets: normalizeLeadOffsets(tg.leadOffsets, tg.leadMinutes),
            deadlineReminders: normalizeDeadlineReminders(tg.deadlineReminders),
            deadlineMorningMinutes: parseMorningMinutes(tg.deadlineMorningTime),
            notifyEvents: tg.notifyEvents !== false,
            notifyTodos: tg.notifyTodos !== false,
            notifyInvites: tg.notifyInvites !== false,
            notifyMessages: tg.notifyMessages !== false,
            timezone: safeTimezone(tg.timezone),
        };
    });

    const userIds = users.map((u) => u.id);
    const needEvents = users.some((u) => u.notifyEvents || u.notifyInvites);
    const needTodos = users.some((u) => u.notifyTodos || u.notifyInvites);
    const needInvites = users.some((u) => u.notifyInvites);
    const needMessages = users.some((u) => u.notifyMessages);

    // 3. Charger logs récents + toutes les tables nécessaires en parallèle
    const [
        logsRes,
        eventsRes,
        eventPartsRes,
        todosRes,
        todoListsRes,
        todoSharesRes,
        notifsRes,
        dmRes,
        chatRoomsRes,
        chatPartsRes,
        chatMsgsRes,
        contactsRes,
        venturesRes,
        ventureSharesRes,
        ventureChatsRes,
        journalFoldersRes,
        journalSharesRes,
        projectsRes,
        projectSharesRes,
        accountsRes,
        accountSharesRes,
        prospectionBoardsRes,
        prospectionSharesRes,
    ] = await Promise.all([
        supabaseAdmin
            .from('telegram_dispatch_log')
            .select('user_id, dispatch_key')
            .in('user_id', userIds)
            .gte('sent_at', isoMinus30d),
        needEvents
            ? supabaseAdmin
                .from('calendar_events')
                .select('id, user_id, title, start_time, end_time, is_all_day, invited_email, status, organizer_email')
                .gte('start_time', isoMinus48h)
                .lte('start_time', isoPlus48h)
            : Promise.resolve({ data: [] }),
        needEvents
            ? supabaseAdmin
                .from('event_participants')
                .select('id, event_id, user_email, status, created_at')
            : Promise.resolve({ data: [] }),
        users.some((u) => u.notifyTodos)
            ? supabaseAdmin
                .from('todos')
                .select('id, user_id, text, completed, status, priority, deadline, scheduled_date, list_id')
                .neq('completed', true)
            : Promise.resolve({ data: [] }),
        needTodos
            ? supabaseAdmin
                .from('todo_lists')
                .select('id, user_id, name')
            : Promise.resolve({ data: [] }),
        needTodos
            ? supabaseAdmin
                .from('todo_list_shares')
                .select('id, list_id, user_email, created_at')
            : Promise.resolve({ data: [] }),
        needInvites
            ? supabaseAdmin
                .from('notifications')
                .select('id, user_email, title, message, type, is_read, created_at')
                .gte('created_at', isoMinus30m)
            : Promise.resolve({ data: [] }),
        needMessages
            ? supabaseAdmin
                .from('direct_messages')
                .select('id, sender_email, receiver_email, content, created_at')
                .gte('created_at', isoMinus15m)
            : Promise.resolve({ data: [] }),
        (needMessages || needInvites)
            ? supabaseAdmin
                .from('chat_rooms')
                .select('id, name, created_by')
            : Promise.resolve({ data: [] }),
        (needMessages || needInvites)
            ? supabaseAdmin
                .from('chat_participants')
                .select('id, room_id, user_email, user_id, status, last_read_at, created_at')
            : Promise.resolve({ data: [] }),
        needMessages
            ? supabaseAdmin
                .from('chat_messages')
                .select('id, room_id, sender_id, content, created_at')
                .gte('created_at', isoMinus15m)
            : Promise.resolve({ data: [] }),
        needInvites
            ? supabaseAdmin
                .from('contacts')
                .select('id, user_id, contact_email, sender_email, status, created_at')
                .eq('status', 'pending')
                .gte('created_at', isoMinus30m)
            : Promise.resolve({ data: [] }),
        (needMessages || needInvites)
            ? supabaseAdmin
                .from('ventures')
                .select('id, user_id, title')
            : Promise.resolve({ data: [] }),
        (needMessages || needInvites)
            ? supabaseAdmin
                .from('venture_shares')
                .select('id, venture_id, user_email, created_at')
            : Promise.resolve({ data: [] }),
        needMessages
            ? supabaseAdmin
                .from('venture_chats')
                .select('id, venture_id, user_email, message, created_at')
                .gte('created_at', isoMinus15m)
            : Promise.resolve({ data: [] }),
        needInvites
            ? supabaseAdmin
                .from('journal_folders')
                .select('id, name')
            : Promise.resolve({ data: [] }),
        needInvites
            ? supabaseAdmin
                .from('journal_shares')
                .select('id, folder_id, user_email, created_at')
                .gte('created_at', isoMinus30m)
            : Promise.resolve({ data: [] }),
        needInvites
            ? supabaseAdmin
                .from('projects')
                .select('id, title')
            : Promise.resolve({ data: [] }),
        needInvites
            ? supabaseAdmin
                .from('project_shares')
                .select('id, project_id, user_email, created_at')
                .gte('created_at', isoMinus30m)
            : Promise.resolve({ data: [] }),
        needInvites
            ? supabaseAdmin
                .from('accounts')
                .select('id, name')
            : Promise.resolve({ data: [] }),
        needInvites
            ? supabaseAdmin
                .from('account_shares')
                .select('id, account_id, user_email, created_at')
                .gte('created_at', isoMinus30m)
            : Promise.resolve({ data: [] }),
        needInvites
            ? supabaseAdmin
                .from('prospection_boards')
                .select('id, title')
            : Promise.resolve({ data: [] }),
        needInvites
            ? supabaseAdmin
                .from('prospection_shares')
                .select('id, board_id, user_email, created_at')
                .gte('created_at', isoMinus30m)
            : Promise.resolve({ data: [] }),
    ]);

    const sentKeysSet = new Set<string>();
    for (const row of logsRes.data || []) {
        sentKeysSet.add(`${row.user_id}::${row.dispatch_key}`);
    }

    const participantsByEvent = new Map<string, Array<{ id: string; user_email: string; status: string; created_at?: string }>>();
    for (const ep of eventPartsRes.data || []) {
        const key = String(ep.event_id);
        const list = participantsByEvent.get(key) || [];
        list.push({
            id: String(ep.id),
            user_email: normalizeEmail(ep.user_email),
            status: String(ep.status || 'pending').toLowerCase(),
            created_at: ep.created_at,
        });
        participantsByEvent.set(key, list);
    }

    const chatRoomById = new Map<string, { name: string; created_by?: string }>();
    for (const r of chatRoomsRes.data || []) {
        chatRoomById.set(String(r.id), { name: String(r.name || 'Groupe'), created_by: r.created_by });
    }

    const ventureById = new Map<string, { user_id?: string; title: string }>();
    for (const v of venturesRes.data || []) {
        ventureById.set(String(v.id), { user_id: v.user_id ? String(v.user_id) : undefined, title: String(v.title || 'Workspace') });
    }

    const folderNameById = new Map<string, string>();
    for (const f of journalFoldersRes.data || []) {
        folderNameById.set(String(f.id), String(f.name || 'Carnet'));
    }

    const projectTitleById = new Map<string, string>();
    for (const p of projectsRes.data || []) {
        projectTitleById.set(String(p.id), String(p.title || 'Projet'));
    }

    const accountNameById = new Map<string, string>();
    for (const a of accountsRes.data || []) {
        accountNameById.set(String(a.id), String(a.name || 'Compte'));
    }

    const prospectionTitleById = new Map<string, string>();
    for (const b of prospectionBoardsRes.data || []) {
        prospectionTitleById.set(String(b.id), String(b.title || 'Campagne'));
    }

    const listNameById = new Map<string, string>();
    for (const l of todoListsRes.data || []) {
        listNameById.set(String(l.id), String(l.name || 'Liste To-Do'));
    }

    const eventById = new Map<string, any>();
    for (const ev of eventsRes.data || []) {
        eventById.set(String(ev.id), ev);
    }

    const recentNotifTextsByEmail = new Map<string, string[]>();
    for (const n of notifsRes.data || []) {
        const em = normalizeEmail(n.user_email);
        if (!em) continue;
        const arr = recentNotifTextsByEmail.get(em) || [];
        arr.push(normalizeSearch(`${n.type || ''} ${n.title || ''} ${n.message || ''}`));
        recentNotifTextsByEmail.set(em, arr);
    }

    const hasMatchingNotif = (userEmail: string, tokens: string[]): boolean => {
        const list = recentNotifTextsByEmail.get(userEmail);
        if (!list || list.length === 0) return false;
        const cleanTokens = tokens.map(normalizeSearch).filter(Boolean);
        return list.some((text) => cleanTokens.some((tok) => text.includes(tok)));
    };

    let totalSent = 0;
    let totalErrors = 0;

    const claimAndSend = async (userId: string, chatId: string, dispatchKey: string, htmlMessage: string) => {
        const cacheKey = `${userId}::${dispatchKey}`;
        if (sentKeysSet.has(cacheKey)) return;

        const { error: claimErr } = await supabaseAdmin
            .from('telegram_dispatch_log')
            .insert({ user_id: userId, dispatch_key: dispatchKey, sent_at: now.toISOString() });

        if (claimErr) {
            if (claimErr.code === '23505') {
                sentKeysSet.add(cacheKey);
                return;
            }
            console.error('Erreur claim telegram_dispatch_log:', claimErr.message);
            return;
        }

        sentKeysSet.add(cacheKey);

        try {
            const res = await sendTelegramMessage(botToken, chatId, htmlMessage);
            if (res.ok) {
                totalSent += 1;
            } else {
                totalErrors += 1;
                console.warn(`Échec envoi Telegram (${userId}, ${dispatchKey}):`, res.description);
                if (res.status >= 500 || res.status === 429) {
                    await supabaseAdmin
                        .from('telegram_dispatch_log')
                        .delete()
                        .eq('user_id', userId)
                        .eq('dispatch_key', dispatchKey);
                    sentKeysSet.delete(cacheKey);
                }
            }
        } catch (netErr) {
            totalErrors += 1;
            console.error(`Erreur réseau Telegram (${userId}, ${dispatchKey}):`, netErr);
            await supabaseAdmin
                .from('telegram_dispatch_log')
                .delete()
                .eq('user_id', userId)
                .eq('dispatch_key', dispatchKey);
            sentKeysSet.delete(cacheKey);
        }
    };

    for (const user of users) {
        const localNow = getLocalDateAndMinutes(now, user.timezone);
        const tomorrowLocalISO = addDaysISO(localNow.dateISO, 1);
        const morningStart = user.deadlineMorningMinutes;
        const morningEnd = Math.min(1439, morningStart + 15);
        const eveningStart = 18 * 60;
        const eveningEnd = eveningStart + 15;
        const inMorningWindow = localNow.minutesOfDay >= morningStart && localNow.minutesOfDay <= morningEnd;
        const inEveningWindow = localNow.minutesOfDay >= eveningStart && localNow.minutesOfDay <= eveningEnd;

        // A. ÉVÉNEMENTS AGENDA À VENIR
        if (user.notifyEvents) {
            for (const ev of eventsRes.data || []) {
                const isOwner = String(ev.user_id) === user.id;
                const parts = participantsByEvent.get(String(ev.id)) || [];
                const myPart = user.email ? parts.find((p) => p.user_email === user.email) : undefined;
                const legacyInvited = Boolean(user.email && hasInvitedEmail(ev.invited_email, user.email));

                if (!isOwner && !myPart && !legacyInvited) continue;
                if (isOwner && String(ev.status || '').toLowerCase() === 'declined') continue;
                if (!isOwner && myPart?.status === 'declined') continue;

                const startDt = ev.start_time ? new Date(String(ev.start_time)) : null;
                if (!startDt || Number.isNaN(startDt.getTime())) continue;
                const startMs = startDt.getTime();
                const title = escapeHtml(ev.title || 'Événement');
                const organizerLine = !isOwner && ev.organizer_email
                    ? `\nOrganisé par : ${escapeHtml(ev.organizer_email)}`
                    : '';

                if (ev.is_all_day) {
                    const evLocal = getLocalDateAndMinutes(startDt, user.timezone);
                    if (
                        user.deadlineReminders.has('same_morning') &&
                        evLocal.dateISO === localNow.dateISO &&
                        inMorningWindow
                    ) {
                        const legacyKey = `${user.id}::allday:${ev.id}:${evLocal.dateISO}`;
                        if (!sentKeysSet.has(legacyKey)) {
                            const key = `allday:${ev.id}:${evLocal.dateISO}:j0`;
                            const msg =
                                `<b>Rappel Agenda (Aujourd’hui)</b>\n` +
                                `<b>${title}</b>\n` +
                                `Journée entière (${escapeHtml(evLocal.dateISO)})${organizerLine}`;
                            await claimAndSend(user.id, user.chatId, key, msg);
                        }
                    }
                    if (
                        user.deadlineReminders.has('day_before') &&
                        evLocal.dateISO === tomorrowLocalISO &&
                        inEveningWindow
                    ) {
                        const key = `allday:${ev.id}:${evLocal.dateISO}:j1`;
                        const msg =
                            `<b>Rappel Agenda (Demain)</b>\n` +
                            `<b>${title}</b>\n` +
                            `Journée entière demain (${escapeHtml(evLocal.dateISO)})${organizerLine}`;
                        await claimAndSend(user.id, user.chatId, key, msg);
                    }
                } else {
                    const evLocal = getLocalDateAndMinutes(startDt, user.timezone);
                    for (const offsetMin of user.leadOffsets) {
                        if (!isWithinOffsetWindow(startMs, offsetMin, nowMs)) continue;
                        const key = `event:${ev.id}:${ev.start_time}:${offsetMin}`;
                        const heading = offsetMin === 0
                            ? 'Événement maintenant'
                            : `Événement ${formatOffsetLabel(offsetMin)}`;
                        const msg =
                            `<b>${escapeHtml(heading)}</b>\n` +
                            `<b>${title}</b>\n` +
                            `Heure : <b>${escapeHtml(evLocal.timeStr)}</b> (${escapeHtml(evLocal.dateISO)})${organizerLine}`;
                        await claimAndSend(user.id, user.chatId, key, msg);
                    }
                }
            }
        }

        // B. TÂCHES TO-DO (strictement isolées par accès liste)
        if (user.notifyTodos) {
            const accessibleListIds = new Set<string>(['default']);
            for (const list of todoListsRes.data || []) {
                if (String(list.user_id) === user.id) {
                    accessibleListIds.add(String(list.id));
                }
            }
            if (user.email) {
                for (const sh of todoSharesRes.data || []) {
                    if (normalizeEmail(sh.user_email) === user.email) {
                        accessibleListIds.add(String(sh.list_id));
                    }
                }
            }

            for (const t of todosRes.data || []) {
                if (t.completed || String(t.status || '').toLowerCase() === 'done') continue;
                const lid = String(t.list_id || 'default');
                if (lid === 'default') {
                    if (String(t.user_id) !== user.id) continue;
                } else if (!accessibleListIds.has(lid)) {
                    continue;
                }

                const taskLabel = escapeHtml(t.text || 'Tâche');
                const listLabel = lid !== 'default' && listNameById.get(lid)
                    ? `\nListe : ${escapeHtml(listNameById.get(lid))}`
                    : '';

                if (t.scheduled_date && String(t.scheduled_date).includes('T')) {
                    const schedDt = new Date(String(t.scheduled_date));
                    if (!Number.isNaN(schedDt.getTime())) {
                        const schedMs = schedDt.getTime();
                        const schedLocal = getLocalDateAndMinutes(schedDt, user.timezone);
                        for (const offsetMin of user.leadOffsets) {
                            if (!isWithinOffsetWindow(schedMs, offsetMin, nowMs)) continue;
                            const key = `todo-sched:${t.id}:${t.scheduled_date}:${offsetMin}`;
                            const heading = offsetMin === 0
                                ? 'Tâche planifiée maintenant'
                                : `Tâche planifiée (${formatOffsetLabel(offsetMin)})`;
                            const msg =
                                `<b>${escapeHtml(heading)}</b>\n` +
                                `<b>${taskLabel}</b>\n` +
                                `Créneau : <b>${escapeHtml(schedLocal.timeStr)}</b>${listLabel}`;
                            await claimAndSend(user.id, user.chatId, key, msg);
                        }
                    }
                }

                if (t.deadline && /^\d{4}-\d{2}-\d{2}/.test(String(t.deadline).trim())) {
                    const dueDateStr = String(t.deadline).trim().slice(0, 10);
                    if (
                        user.deadlineReminders.has('same_morning') &&
                        dueDateStr === localNow.dateISO &&
                        inMorningWindow
                    ) {
                        const legacyKey = `${user.id}::todo-due:${t.id}:${dueDateStr}`;
                        if (!sentKeysSet.has(legacyKey)) {
                            const key = `todo-due:${t.id}:${dueDateStr}:j0`;
                            const msg =
                                `<b>Échéance To-Do aujourd’hui</b>\n` +
                                `<b>${taskLabel}</b>${listLabel}`;
                            await claimAndSend(user.id, user.chatId, key, msg);
                        }
                    }
                    if (
                        user.deadlineReminders.has('day_before') &&
                        dueDateStr === tomorrowLocalISO &&
                        inEveningWindow
                    ) {
                        const key = `todo-due:${t.id}:${dueDateStr}:j1`;
                        const msg =
                            `<b>Échéance To-Do demain (${escapeHtml(dueDateStr)})</b>\n` +
                            `<b>${taskLabel}</b>${listLabel}`;
                        await claimAndSend(user.id, user.chatId, key, msg);
                    }
                }
            }
        }

        // C. NOTIFICATIONS & INVITATIONS (table notifications + filets de sécurité natifs sans doublon)
        if (user.notifyInvites && user.email) {
            for (const n of notifsRes.data || []) {
                if (n.is_read === true) continue;
                if (normalizeEmail(n.user_email) !== user.email) continue;
                const key = `notif:${n.id}`;
                const msg =
                    `<b>${escapeHtml(n.title || 'Nouvelle alerte')}</b>\n` +
                    `${escapeHtml(n.message || '')}`;
                await claimAndSend(user.id, user.chatId, key, msg);
            }

            // 1. Invitations à un groupe de discussion (chat_participants pending)
            for (const cp of chatPartsRes.data || []) {
                if (String(cp.status || '').toLowerCase() !== 'pending') continue;
                if (normalizeEmail(cp.user_email) !== user.email) continue;
                if (!cp.created_at || new Date(cp.created_at).toISOString() < isoMinus30m) continue;
                const roomName = chatRoomById.get(String(cp.room_id))?.name || 'Groupe';
                if (hasMatchingNotif(user.email, [roomName, 'groupe', 'discussion'])) continue;
                const key = `chat-invite:${cp.id}`;
                const msg =
                    `<b>Invitation à un groupe</b>\n` +
                    `Vous avez été invité dans la discussion <b>${escapeHtml(roomName)}</b>.`;
                await claimAndSend(user.id, user.chatId, key, msg);
            }

            // 2. Demandes de contact
            for (const c of contactsRes.data || []) {
                if (normalizeEmail(c.contact_email) !== user.email) continue;
                const sender = normalizeEmail(c.sender_email) || 'Un utilisateur';
                if (hasMatchingNotif(user.email, [sender, 'contact', 'ami'])) continue;
                const key = `contact-req:${c.id}`;
                const msg =
                    `<b>Nouvelle demande de contact</b>\n` +
                    `<b>${escapeHtml(sender)}</b> souhaite vous ajouter à ses contacts.`;
                await claimAndSend(user.id, user.chatId, key, msg);
            }

            // 3. Invitations Agenda (si événement créé récemment hors range start_time)
            for (const ep of eventPartsRes.data || []) {
                if (String(ep.status || '').toLowerCase() !== 'pending') continue;
                if (normalizeEmail(ep.user_email) !== user.email) continue;
                if (!ep.created_at || new Date(ep.created_at).toISOString() < isoMinus30m) continue;
                const ev = eventById.get(String(ep.event_id));
                const evTitle = ev?.title || 'Événement';
                if (hasMatchingNotif(user.email, [evTitle, 'agenda'])) continue;
                const key = `ev-invite:${ep.id}`;
                const msg =
                    `<b>Invitation Agenda</b>\n` +
                    `Vous êtes invité à <b>${escapeHtml(evTitle)}</b>.`;
                await claimAndSend(user.id, user.chatId, key, msg);
            }

            // 4. Partages Workspace / Carnet / To-Do / Projets / Comptes / Démarchage
            for (const sh of ventureSharesRes.data || []) {
                if (normalizeEmail(sh.user_email) !== user.email) continue;
                if (!sh.created_at || new Date(sh.created_at).toISOString() < isoMinus30m) continue;
                const title = ventureById.get(String(sh.venture_id))?.title || 'Workspace';
                if (hasMatchingNotif(user.email, [title, 'workspace'])) continue;
                await claimAndSend(user.id, user.chatId, `share:venture:${sh.id}`, `<b>Workspace partagé</b>\nAccès accordé à <b>${escapeHtml(title)}</b>.`);
            }

            for (const sh of journalSharesRes.data || []) {
                if (normalizeEmail(sh.user_email) !== user.email) continue;
                const title = folderNameById.get(String(sh.folder_id)) || 'Carnet';
                if (hasMatchingNotif(user.email, [title, 'carnet', 'journal'])) continue;
                await claimAndSend(user.id, user.chatId, `share:journal:${sh.id}`, `<b>Carnet partagé</b>\nLe carnet <b>${escapeHtml(title)}</b> a été partagé avec vous.`);
            }

            for (const sh of todoSharesRes.data || []) {
                if (normalizeEmail(sh.user_email) !== user.email) continue;
                if (!sh.created_at || new Date(sh.created_at).toISOString() < isoMinus30m) continue;
                const title = listNameById.get(String(sh.list_id)) || 'Liste To-Do';
                if (hasMatchingNotif(user.email, [title, 'to-do', 'todo'])) continue;
                await claimAndSend(user.id, user.chatId, `share:todo:${sh.id}`, `<b>Liste To-Do partagée</b>\nLa liste <b>${escapeHtml(title)}</b> a été partagée avec vous.`);
            }

            for (const sh of projectSharesRes.data || []) {
                if (normalizeEmail(sh.user_email) !== user.email) continue;
                const title = projectTitleById.get(String(sh.project_id)) || 'Projet';
                if (hasMatchingNotif(user.email, [title, 'projet'])) continue;
                await claimAndSend(user.id, user.chatId, `share:project:${sh.id}`, `<b>Projet partagé</b>\nAccès accordé au projet <b>${escapeHtml(title)}</b>.`);
            }

            for (const sh of accountSharesRes.data || []) {
                if (normalizeEmail(sh.user_email) !== user.email) continue;
                const title = accountNameById.get(String(sh.account_id)) || 'Compte bancaire';
                if (hasMatchingNotif(user.email, [title, 'compte', 'budget'])) continue;
                await claimAndSend(user.id, user.chatId, `share:account:${sh.id}`, `<b>Compte Budget partagé</b>\nAccès accordé au compte <b>${escapeHtml(title)}</b>.`);
            }

            for (const sh of prospectionSharesRes.data || []) {
                if (normalizeEmail(sh.user_email) !== user.email) continue;
                const title = prospectionTitleById.get(String(sh.board_id)) || 'Campagne';
                if (hasMatchingNotif(user.email, [title, 'demarchage', 'prospection'])) continue;
                await claimAndSend(user.id, user.chatId, `share:prospection:${sh.id}`, `<b>Campagne Démarchage partagée</b>\nAccès accordé à <b>${escapeHtml(title)}</b>.`);
            }
        }

        // D. NOUVEAUX MESSAGES (DM + Discussions de groupe + Chats Workspace)
        if (user.notifyMessages && user.email) {
            for (const dm of dmRes.data || []) {
                if (normalizeEmail(dm.receiver_email) !== user.email) continue;
                if (normalizeEmail(dm.sender_email) === user.email) continue;
                const key = `dm:${dm.id}`;
                const msg =
                    `<b>Message direct de ${escapeHtml(dm.sender_email)}</b>\n` +
                    `${escapeHtml(String(dm.content || '').slice(0, 350))}`;
                await claimAndSend(user.id, user.chatId, key, msg);
            }

            const myAcceptedRooms = new Map<string, { name: string; lastReadMs: number }>();
            for (const cp of chatPartsRes.data || []) {
                if (String(cp.status || '').toLowerCase() !== 'accepted') continue;
                const emailMatch = normalizeEmail(cp.user_email) === user.email;
                const idMatch = cp.user_id && String(cp.user_id) === user.id;
                if (!emailMatch && !idMatch) continue;
                if (!cp.room_id) continue;
                const lastReadMs = cp.last_read_at ? new Date(cp.last_read_at).getTime() : 0;
                const roomName = chatRoomById.get(String(cp.room_id))?.name || 'Discussion';
                myAcceptedRooms.set(String(cp.room_id), {
                    name: roomName,
                    lastReadMs: Number.isFinite(lastReadMs) ? lastReadMs : 0,
                });
            }

            for (const cm of chatMsgsRes.data || []) {
                if (String(cm.sender_id) === user.id) continue;
                const roomMeta = myAcceptedRooms.get(String(cm.room_id));
                if (!roomMeta) continue;
                const createdMs = cm.created_at ? new Date(cm.created_at).getTime() : 0;
                if (createdMs <= roomMeta.lastReadMs) continue;
                const key = `chat:${cm.id}`;
                const senderEmail = userEmailById.get(String(cm.sender_id)) || 'Collaborateur';
                const msg =
                    `<b>Nouveau message — ${escapeHtml(roomMeta.name)}</b>\n` +
                    `De : ${escapeHtml(senderEmail)}\n` +
                    `${escapeHtml(String(cm.content || '').slice(0, 350))}`;
                await claimAndSend(user.id, user.chatId, key, msg);
            }

            const myVentureIds = new Set<string>();
            for (const [vid, v] of ventureById.entries()) {
                if (v.user_id === user.id) myVentureIds.add(vid);
            }
            for (const sh of ventureSharesRes.data || []) {
                if (normalizeEmail(sh.user_email) === user.email) {
                    myVentureIds.add(String(sh.venture_id));
                }
            }

            for (const vc of ventureChatsRes.data || []) {
                const vid = String(vc.venture_id);
                if (!myVentureIds.has(vid)) continue;
                const senderEmail = normalizeEmail(vc.user_email);
                if (senderEmail && senderEmail === user.email) continue;
                const key = `vchat:${vc.id}`;
                const vTitle = ventureById.get(vid)?.title || 'Workspace';
                const msg =
                    `<b>Chat Workspace — ${escapeHtml(vTitle)}</b>\n` +
                    `De : ${escapeHtml(vc.user_email || 'Collaborateur')}\n` +
                    `${escapeHtml(String(vc.message || '').slice(0, 350))}`;
                await claimAndSend(user.id, user.chatId, key, msg);
            }
        }
    }

    // 4. Nettoyage léger des vieux logs (> 30 jours) pour garder la table minuscule
    await supabaseAdmin
        .from('telegram_dispatch_log')
        .delete()
        .lt('sent_at', isoMinus30d);

    return new Response(
        JSON.stringify({
            ok: true,
            checkedUsers: users.length,
            sent: totalSent,
            errors: totalErrors,
        }),
        { status: 200, headers: JSON_HEADERS }
    );
});
