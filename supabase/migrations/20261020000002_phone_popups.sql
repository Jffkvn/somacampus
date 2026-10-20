-- Phone pop-ups (web push), step 3 of docs/future-plans/phone-app (20 October 2026).
-- A phone that allowed notifications is saved for the person signed in on it. Every notice that
-- goes to their bell also goes to their phones as a short pop-up, sent by the `send-push` server
-- function. Free: no message charges (Android and iPhone push services).
--
-- Privacy and shared phones:
-- - A phone belongs to whoever is signed in on it: turning pop-ups on moves it to that person, and
--   signing out turns it off. A child and a parent sharing a phone never both get the same buzz.
-- - Pop-ups carry no marks, fees or notes; the server function writes them short.
-- - Nothing is deleted: a phone that is turned off or no longer reachable is marked inactive.

-- 1. Phones that allowed notifications ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id),
  person_id UUID NOT NULL REFERENCES public.people(id),
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth_secret TEXT NOT NULL,
  device_label TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_sent_at TIMESTAMPTZ,
  disabled_at TIMESTAMPTZ,
  disabled_reason TEXT CHECK (disabled_reason IN ('turned_off', 'signed_out', 'unreachable', 'moved_to_another_person'))
);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_person_active ON public.push_subscriptions(person_id) WHERE is_active;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

-- People read their own phones (to show "Pop-ups are on"). Changes go through the functions below.
DROP POLICY IF EXISTS push_subscriptions_own_read ON public.push_subscriptions;
CREATE POLICY push_subscriptions_own_read ON public.push_subscriptions FOR SELECT TO authenticated
  USING (person_id IN (SELECT public.my_person_ids()));
REVOKE ALL ON public.push_subscriptions FROM anon;
GRANT SELECT ON public.push_subscriptions TO authenticated;

-- Turn pop-ups on for this phone, for the person signed in.
CREATE OR REPLACE FUNCTION public.save_my_push_subscription(p_endpoint TEXT, p_p256dh TEXT, p_auth TEXT, p_device_label TEXT DEFAULT NULL)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_person UUID;
  v_school UUID;
  v_id UUID;
BEGIN
  IF p_endpoint IS NULL OR p_endpoint !~ '^https://' OR coalesce(p_p256dh, '') = '' OR coalesce(p_auth, '') = '' THEN
    RAISE EXCEPTION 'This phone did not give a usable notification address.' USING ERRCODE = '22023';
  END IF;
  SELECT p.id INTO v_person FROM public.people p WHERE p.auth_user_id = auth.uid() ORDER BY p.created_at LIMIT 1;
  IF v_person IS NULL THEN
    RAISE EXCEPTION 'Sign in first.' USING ERRCODE = '42501';
  END IF;
  SELECT ur.school_id INTO v_school FROM public.user_roles ur WHERE ur.user_id = auth.uid() ORDER BY ur.school_id LIMIT 1;
  IF v_school IS NULL THEN
    RAISE EXCEPTION 'This account is not linked to a school.' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.push_subscriptions AS ps (school_id, person_id, endpoint, p256dh, auth_secret, device_label)
  VALUES (v_school, v_person, p_endpoint, p_p256dh, p_auth, left(p_device_label, 120))
  ON CONFLICT (endpoint) DO UPDATE SET
    school_id = EXCLUDED.school_id,
    person_id = EXCLUDED.person_id,
    p256dh = EXCLUDED.p256dh,
    auth_secret = EXCLUDED.auth_secret,
    device_label = coalesce(EXCLUDED.device_label, ps.device_label),
    is_active = true,
    disabled_at = NULL,
    disabled_reason = NULL,
    updated_at = now()
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.save_my_push_subscription(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_my_push_subscription(TEXT, TEXT, TEXT, TEXT) TO authenticated;

-- Turn pop-ups off for this phone (switched off, or signing out). Only the person's own phone.
CREATE OR REPLACE FUNCTION public.stop_my_push_subscription(p_endpoint TEXT, p_reason TEXT DEFAULT 'turned_off')
RETURNS VOID LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
  UPDATE public.push_subscriptions SET is_active = false, disabled_at = now(), updated_at = now(),
    disabled_reason = CASE WHEN p_reason = 'signed_out' THEN 'signed_out' ELSE 'turned_off' END
  WHERE endpoint = p_endpoint AND is_active AND person_id IN (SELECT public.my_person_ids());
$$;
REVOKE ALL ON FUNCTION public.stop_my_push_subscription(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stop_my_push_subscription(TEXT, TEXT) TO authenticated;

-- 2. "push" as a way of sending a notice ---------------------------------------------------------
ALTER TABLE public.notification_deliveries DROP CONSTRAINT IF EXISTS notification_deliveries_channel_check;
ALTER TABLE public.notification_deliveries ADD CONSTRAINT notification_deliveries_channel_check
  CHECK (channel IN ('in_app', 'email', 'sms', 'whatsapp', 'push'));

-- 3. Every bell notice also becomes a pop-up for the person's phones -----------------------------
-- (Notices switched off in a person's settings never reach the bell, so they never pop up either.)
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Ask the send-push server function to send what is waiting. Its address and shared key are kept in
-- the Supabase vault ('push_send_url', 'push_send_key'); without them, pop-ups simply wait.
CREATE OR REPLACE FUNCTION public.request_push_send() RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_url TEXT;
  v_key TEXT;
BEGIN
  SELECT decrypted_secret INTO v_url FROM vault.decrypted_secrets WHERE name = 'push_send_url';
  SELECT decrypted_secret INTO v_key FROM vault.decrypted_secrets WHERE name = 'push_send_key';
  IF v_url IS NULL OR v_key IS NULL THEN RETURN; END IF;
  PERFORM net.http_post(url := v_url, body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-key', v_key));
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'pop-ups not requested: %', SQLERRM;
END;
$$;
REVOKE ALL ON FUNCTION public.request_push_send() FROM PUBLIC, anon, authenticated;

-- New bell notices (one or many in one go, for example a quiz set for a whole class): queue a pop-up
-- for each person who has a phone with pop-ups on, then ask once for them to be sent.
CREATE OR REPLACE FUNCTION public.queue_push_after_insert() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_queued INT;
BEGIN
  INSERT INTO public.notification_deliveries(event_id, recipient_person_id, channel, status)
  SELECT DISTINCT n.event_id, n.recipient_person_id, 'push', 'pending'
  FROM new_rows n
  WHERE n.channel = 'in_app'
    AND EXISTS (SELECT 1 FROM public.push_subscriptions ps WHERE ps.person_id = n.recipient_person_id AND ps.is_active)
  ON CONFLICT (event_id, recipient_person_id, channel) DO NOTHING;
  GET DIAGNOSTICS v_queued = ROW_COUNT;
  IF v_queued > 0 THEN
    PERFORM public.request_push_send();
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'pop-ups not queued: %', SQLERRM;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.queue_push_after_insert() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS queue_push_after_insert ON public.notification_deliveries;
CREATE TRIGGER queue_push_after_insert AFTER INSERT ON public.notification_deliveries
  REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.queue_push_after_insert();

-- Safety net: every 5 minutes, ask again if anything is still waiting (for example after a network blip).
CREATE OR REPLACE FUNCTION public.retry_waiting_push() RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.notification_deliveries WHERE channel = 'push' AND status = 'pending'
      AND created_at < now() - INTERVAL '1 minute') THEN
    PERFORM public.request_push_send();
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.retry_waiting_push() FROM PUBLIC, anon, authenticated;
SELECT cron.unschedule('soma-push-retry') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'soma-push-retry');
SELECT cron.schedule('soma-push-retry', '*/5 * * * *', 'SELECT public.retry_waiting_push()');
