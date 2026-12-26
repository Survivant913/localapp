-- ============================================================================
-- NOTIFICATIONS TELEGRAM AUTOMATIQUES (Thuban OS)
-- À exécuter dans Supabase -> SQL Editor
--
-- Avant d'exécuter :
-- 1. Déployez l'Edge Function `telegram-dispatcher` dans Supabase Edge Functions
--    (avec Verify JWT désactivé OU en gardant les secrets sécurisés côté serveur).
-- 2. Dans Supabase -> Edge Functions -> Secrets, ajoutez :
--      - TELEGRAM_BOT_TOKEN  = <le token donné par @BotFather>
--      - TELEGRAM_CRON_SECRET = <une phrase secrète aléatoire que vous choisissez>
-- 3. Remplacez ci-dessous :
--      - VOTRE_PROJECT_REF   par votre identifiant projet Supabase (ex: abcdefghijk)
--      - VOTRE_CRON_SECRET   par EXACTEMENT la même phrase que TELEGRAM_CRON_SECRET
-- ============================================================================

-- 1. Table d'historique anti-doublon (strictement privée / service_role uniquement)
CREATE TABLE IF NOT EXISTS public.telegram_dispatch_log (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    dispatch_key text NOT NULL,
    sent_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT telegram_dispatch_log_pkey PRIMARY KEY (id),
    CONSTRAINT telegram_dispatch_log_user_key_unique UNIQUE (user_id, dispatch_key)
);

CREATE INDEX IF NOT EXISTS idx_telegram_dispatch_log_sent_at
    ON public.telegram_dispatch_log (sent_at);

ALTER TABLE public.telegram_dispatch_log ENABLE ROW LEVEL SECURITY;

-- 1B. Table de session conversationnelle pour le bot interactif (/depense, /todo, /note, /rdv)
CREATE TABLE IF NOT EXISTS public.telegram_bot_sessions (
    chat_id text NOT NULL,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    flow text,
    step text,
    draft jsonb NOT NULL DEFAULT '{}'::jsonb,
    last_update_id bigint NOT NULL DEFAULT 0,
    updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT telegram_bot_sessions_pkey PRIMARY KEY (chat_id)
);

ALTER TABLE public.telegram_bot_sessions ENABLE ROW LEVEL SECURITY;

-- 2. Extensions requises pour planifier les vérifications chaque minute
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- 3. Supprimer un éventuel ancien job portant le même nom
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'telegram-dispatcher-cron') THEN
        PERFORM cron.unschedule('telegram-dispatcher-cron');
    END IF;
END $$;

-- 4. Planifier l'appel toutes les minutes vers l'Edge Function
SELECT cron.schedule(
    'telegram-dispatcher-cron',
    '* * * * *',
    $$
    SELECT net.http_post(
        url := 'https://VOTRE_PROJECT_REF.supabase.co/functions/v1/telegram-dispatcher',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'x-cron-secret', 'VOTRE_CRON_SECRET'
        ),
        body := jsonb_build_object('mode', 'cron')
    );
    $$
);
