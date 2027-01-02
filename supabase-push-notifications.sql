-- Run in Supabase SQL Editor to enable Web Push subscriptions.
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id text NOT NULL,
  owner_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT push_subscriptions_business_endpoint_key UNIQUE (business_id, endpoint)
);

CREATE INDEX IF NOT EXISTS push_subscriptions_owner_business_idx
  ON public.push_subscriptions (owner_user_id, business_id);

ALTER TABLE public.push_subscriptions
  ADD COLUMN IF NOT EXISTS subscriber_email text;

UPDATE public.push_subscriptions AS subscriptions
SET subscriber_email = lower(users.email)
FROM auth.users AS users
WHERE subscriptions.owner_user_id = users.id
  AND subscriptions.subscriber_email IS NULL;

CREATE INDEX IF NOT EXISTS push_subscriptions_subscriber_email_idx
  ON public.push_subscriptions (lower(subscriber_email));

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_subscriptions FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;

CREATE TABLE IF NOT EXISTS public.platform_push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_username text NOT NULL,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.platform_push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_push_subscriptions FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.platform_push_subscriptions TO service_role;

CREATE TABLE IF NOT EXISTS public.push_notification_events (
  event_id text PRIMARY KEY,
  business_id text NOT NULL,
  event_type text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz NOT NULL
);

ALTER TABLE public.push_notification_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_notification_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.push_notification_events TO service_role;
