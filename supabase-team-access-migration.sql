-- Konektem team access migration.
-- Reviewed against the read-only Supabase catalog output supplied for this task.
-- Apply manually only after reviewing this file. This migration is transactional.
-- It removes the supplied anon-all policies and replaces app support/presence
-- access with authenticated, email-scoped policies. Admin-only reads use the
-- signed Netlify admin-data function.

BEGIN;

DO $$
DECLARE
  v_invalid_candidate boolean;
  v_conflicting_owner boolean;
  v_owner_mismatch boolean;
  v_missing_auth_owner boolean;
BEGIN
  WITH team_access_business_candidates AS (
    SELECT DISTINCT
      b.id,
      lower(btrim(b.owner_email)) AS owner_email,
      coalesce(nullif(btrim(b.bizname), ''), b.id) AS bizname
    FROM public.konektem_businesses AS b
    UNION
    SELECT DISTINCT
      nullif(btrim(d.biz_id), ''),
      lower(btrim(d.email)),
      coalesce(nullif(btrim(u.bizname), ''), nullif(btrim(d.biz_id), ''), d.email)
    FROM public.konektem_data AS d
    LEFT JOIN public.konektem_users AS u ON lower(u.email) = lower(d.email)
    WHERE nullif(btrim(d.biz_id), '') IS NOT NULL
    UNION
    SELECT DISTINCT
      nullif(btrim(p.business_id), ''),
      lower(btrim(p.user_email)),
      coalesce(nullif(btrim(p.business_name), ''), nullif(btrim(u.bizname), ''), p.business_id)
    FROM public.konektem_products AS p
    LEFT JOIN public.konektem_users AS u ON lower(u.email) = lower(p.user_email)
    WHERE nullif(btrim(p.business_id), '') IS NOT NULL
    UNION
    SELECT DISTINCT
      nullif(btrim(s.business_id), ''),
      lower(btrim(s.user_email)),
      coalesce(nullif(btrim(s.business_name), ''), nullif(btrim(u.bizname), ''), s.business_id)
    FROM public.konektem_sales AS s
    LEFT JOIN public.konektem_users AS u ON lower(u.email) = lower(s.user_email)
    WHERE nullif(btrim(s.business_id), '') IS NOT NULL
  ),
  checks AS (
    SELECT
      EXISTS (
        SELECT 1 FROM team_access_business_candidates
        WHERE id IS NULL OR owner_email IS NULL OR owner_email = ''
      ) AS invalid_candidate,
      EXISTS (
        SELECT id FROM team_access_business_candidates
        GROUP BY id HAVING count(DISTINCT owner_email) > 1
      ) AS conflicting_owner,
      EXISTS (
        SELECT 1
        FROM public.konektem_businesses AS b
        JOIN team_access_business_candidates AS c ON c.id = b.id
        WHERE lower(btrim(b.owner_email)) <> c.owner_email
      ) AS owner_mismatch,
      EXISTS (
        SELECT 1
        FROM team_access_business_candidates AS c
        LEFT JOIN auth.users AS u ON lower(u.email) = c.owner_email
        WHERE u.id IS NULL
      ) AS missing_auth_owner
  )
  SELECT invalid_candidate, conflicting_owner, owner_mismatch, missing_auth_owner
  INTO v_invalid_candidate, v_conflicting_owner, v_owner_mismatch, v_missing_auth_owner
  FROM checks;

  IF v_invalid_candidate THEN
    RAISE EXCEPTION 'Team migration stopped: a business candidate has no business id or owner email.';
  END IF;
  IF v_conflicting_owner THEN
    RAISE EXCEPTION 'Team migration stopped: a business id maps to multiple owner emails.';
  END IF;
  IF v_owner_mismatch THEN
    RAISE EXCEPTION 'Team migration stopped: an existing business owner differs from its sales/data owner email.';
  END IF;
  IF v_missing_auth_owner THEN
    RAISE NOTICE 'Some legacy owners do not yet have Supabase Auth accounts. They will be linked after signing up with the matching email and confirming it.';
  END IF;
END;
$$;

-- Recover businesses represented in existing data/sales/products but absent
-- from konektem_businesses so their owners can be backfilled safely.
WITH team_access_business_candidates AS (
  SELECT DISTINCT
    b.id,
    lower(btrim(b.owner_email)) AS owner_email,
    coalesce(nullif(btrim(b.bizname), ''), b.id) AS bizname
  FROM public.konektem_businesses AS b
  UNION
  SELECT DISTINCT
    nullif(btrim(d.biz_id), ''),
    lower(btrim(d.email)),
    coalesce(nullif(btrim(u.bizname), ''), nullif(btrim(d.biz_id), ''), d.email)
  FROM public.konektem_data AS d
  LEFT JOIN public.konektem_users AS u ON lower(u.email) = lower(d.email)
  WHERE nullif(btrim(d.biz_id), '') IS NOT NULL
  UNION
  SELECT DISTINCT
    nullif(btrim(p.business_id), ''),
    lower(btrim(p.user_email)),
    coalesce(nullif(btrim(p.business_name), ''), nullif(btrim(u.bizname), ''), p.business_id)
  FROM public.konektem_products AS p
  LEFT JOIN public.konektem_users AS u ON lower(u.email) = lower(p.user_email)
  WHERE nullif(btrim(p.business_id), '') IS NOT NULL
  UNION
  SELECT DISTINCT
    nullif(btrim(s.business_id), ''),
    lower(btrim(s.user_email)),
    coalesce(nullif(btrim(s.business_name), ''), nullif(btrim(u.bizname), ''), s.business_id)
  FROM public.konektem_sales AS s
  LEFT JOIN public.konektem_users AS u ON lower(u.email) = lower(s.user_email)
  WHERE nullif(btrim(s.business_id), '') IS NOT NULL
)
INSERT INTO public.konektem_businesses (id, owner_email, bizname)
SELECT DISTINCT ON (c.id) c.id, c.owner_email, c.bizname
FROM team_access_business_candidates AS c
WHERE NOT EXISTS (
  SELECT 1 FROM public.konektem_businesses AS b WHERE b.id = c.id
)
ORDER BY c.id, c.bizname;

CREATE TABLE IF NOT EXISTS public.team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id text NOT NULL REFERENCES public.konektem_businesses(id),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  name text NOT NULL,
  phone text,
  role text NOT NULL CHECK (role IN ('owner', 'manager', 'cashier', 'seller')),
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id),
  UNIQUE (business_id, user_id)
);

ALTER TABLE public.konektem_businesses
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES auth.users(id);

ALTER TABLE public.konektem_sales
  ADD COLUMN IF NOT EXISTS cashier_user_id uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS cashier_name text,
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS refunded_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS refunded_at timestamptz,
  ADD COLUMN IF NOT EXISTS refund_reason text;

ALTER TABLE public.konektem_products
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES auth.users(id);

ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS business_id text,
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES auth.users(id);

CREATE TABLE IF NOT EXISTS public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id text NOT NULL REFERENCES public.konektem_businesses(id),
  product_id text NOT NULL,
  quantity_change integer NOT NULL,
  reason text NOT NULL,
  sale_id text REFERENCES public.konektem_sales(id) ON DELETE SET NULL,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.audit_log (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  business_id text NOT NULL REFERENCES public.konektem_businesses(id),
  user_id uuid REFERENCES auth.users(id),
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Promote data-backed business ids, then assign the current Auth user as owner.
INSERT INTO public.team_members (
  business_id, user_id, email, name, phone, role, active, created_by
)
SELECT
  b.id,
  u.id,
  u.email,
  coalesce(
    nullif(btrim(u.raw_user_meta_data->>'full_name'), ''),
    nullif(btrim(k.name), ''),
    nullif(btrim(k.bizname), ''),
    split_part(u.email, '@', 1)
  ),
  coalesce(nullif(k.phone, ''), nullif(u.phone, '')),
  'owner',
  true,
  u.id
FROM public.konektem_businesses AS b
JOIN auth.users AS u ON lower(u.email) = lower(btrim(b.owner_email))
LEFT JOIN public.konektem_users AS k ON lower(btrim(k.email)) = lower(btrim(b.owner_email))
ON CONFLICT (business_id, user_id) DO NOTHING;

-- Backfill historical names where possible; the old rows have no reliable user id.
UPDATE public.konektem_sales
SET cashier_name = cashier
WHERE cashier_name IS NULL AND cashier IS NOT NULL;

-- Link legacy customer rows only when the email has exactly one business.
WITH customer_business AS (
  SELECT c.id, min(b.id) AS business_id, min(u.id::text)::uuid AS owner_user_id
  FROM public.customers AS c
  JOIN public.konektem_users AS k ON k.id = c.user_id
  JOIN public.konektem_businesses AS b ON lower(btrim(b.owner_email)) = lower(btrim(k.email))
  JOIN auth.users AS u ON lower(u.email) = lower(btrim(k.email))
  WHERE c.business_id IS NULL
  GROUP BY c.id
  HAVING count(DISTINCT b.id) = 1
)
UPDATE public.customers AS c
SET business_id = cb.business_id,
    created_by = coalesce(c.created_by, cb.owner_user_id),
    updated_by = coalesce(c.updated_by, cb.owner_user_id)
FROM customer_business AS cb
WHERE c.id = cb.id;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.customers'::regclass
      AND conname = 'customers_business_id_fkey'
  ) THEN
    ALTER TABLE public.customers
      ADD CONSTRAINT customers_business_id_fkey
      FOREIGN KEY (business_id) REFERENCES public.konektem_businesses(id)
      NOT VALID;
  END IF;
END;
$$;

ALTER TABLE public.customers
  VALIDATE CONSTRAINT customers_business_id_fkey;

CREATE INDEX IF NOT EXISTS team_members_user_active_idx
  ON public.team_members (user_id, active);
CREATE INDEX IF NOT EXISTS team_members_business_role_idx
  ON public.team_members (business_id, role, active);
CREATE INDEX IF NOT EXISTS konektem_sales_business_cashier_date_idx
  ON public.konektem_sales (business_id, cashier_user_id, date DESC);
CREATE INDEX IF NOT EXISTS customers_business_id_idx
  ON public.customers (business_id);
CREATE INDEX IF NOT EXISTS stock_movements_business_created_idx
  ON public.stock_movements (business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_business_created_idx
  ON public.audit_log (business_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.is_member(p_business_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.team_members AS tm
    WHERE tm.business_id = p_business_id
      AND tm.user_id = auth.uid()
      AND tm.active
  );
$$;

CREATE OR REPLACE FUNCTION public.has_role(p_business_id text, p_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.team_members AS tm
    WHERE tm.business_id = p_business_id
      AND tm.user_id = auth.uid()
      AND tm.active
      AND tm.role = ANY (p_roles)
  );
$$;

REVOKE ALL ON FUNCTION public.is_member(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.has_role(text, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_member(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(text, text[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_business(
  p_bizname text,
  p_secteur text DEFAULT 'marche',
  p_currency text DEFAULT 'HTG'
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_email text := auth.jwt()->>'email';
  v_user_id uuid := auth.uid();
  v_business_id text := gen_random_uuid()::text;
  v_name text := nullif(btrim(p_bizname), '');
  v_phone text := nullif(auth.jwt()->'user_metadata'->>'phone', '');
BEGIN
  IF v_user_id IS NULL OR v_email IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF v_name IS NULL OR length(v_name) > 120 THEN
    RAISE EXCEPTION 'Business name must contain 1 to 120 characters';
  END IF;

  INSERT INTO public.konektem_businesses
    (id, owner_email, bizname, secteur, currency, plan, status, trial_start, created_at)
  VALUES
    (v_business_id, lower(v_email), v_name, coalesce(nullif(p_secteur, ''), 'marche'),
     coalesce(nullif(p_currency, ''), 'HTG'), 'trial', 'active', now(), now());

  INSERT INTO public.team_members
    (business_id, user_id, email, name, phone, role, active, created_by)
  VALUES
    (v_business_id, v_user_id, lower(v_email), v_name, v_phone, 'owner', true, v_user_id);

  INSERT INTO public.konektem_users
    (email, name, bizname, phone, plan, status, trial_start, created_at)
  VALUES
    (lower(v_email), v_name, v_name, v_phone, 'trial', 'active', now(), now())
  ON CONFLICT (email) DO UPDATE
    SET bizname = EXCLUDED.bizname,
        phone = coalesce(EXCLUDED.phone, public.konektem_users.phone);

  RETURN v_business_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_business(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_business(text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_business(p_business_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_is_owner boolean;
  v_table text;
  v_column_exists boolean;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF nullif(btrim(p_business_id), '') IS NULL THEN
    RAISE EXCEPTION 'Business id is required';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.team_members
    WHERE business_id = p_business_id
      AND user_id = v_user_id
      AND role = 'owner'
      AND active = true
  ) INTO v_is_owner;

  IF NOT coalesce(v_is_owner, false) THEN
    RAISE EXCEPTION 'Only the active business owner can delete this business';
  END IF;

  PERFORM set_config('app.allow_owner_delete', 'true', true);

  FOREACH v_table IN ARRAY ARRAY[
    'stock_movements','audit_log','konektem_sales','konektem_products',
    'konektem_data','konektem_payments','konektem_codes','konektem_logs',
    'konektem_presence','konektem_referrals','konektem_support',
    'konektem_tickets','customers','team_members'
  ]
  LOOP
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = v_table
        AND column_name = 'business_id'
    ) INTO v_column_exists;

    IF v_column_exists THEN
      EXECUTE format('DELETE FROM public.%I WHERE business_id = $1', v_table)
        USING p_business_id;
    END IF;
  END LOOP;

  DELETE FROM public.konektem_businesses WHERE id = p_business_id;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_business(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_business(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.claim_legacy_businesses()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_user auth.users%ROWTYPE;
  v_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_user
  FROM auth.users
  WHERE id = auth.uid();
  IF v_user.id IS NULL OR v_user.email IS NULL OR v_user.email_confirmed_at IS NULL THEN
    RAISE EXCEPTION 'A confirmed Auth email is required to link a legacy business.';
  END IF;

  INSERT INTO public.team_members
    (business_id, user_id, email, name, phone, role, active, created_by)
  SELECT
    b.id,
    v_user.id,
    lower(v_user.email),
    coalesce(
      nullif(btrim(v_user.raw_user_meta_data->>'full_name'), ''),
      nullif(btrim(k.name), ''),
      nullif(btrim(k.bizname), ''),
      split_part(v_user.email, '@', 1)
    ),
    coalesce(nullif(k.phone, ''), nullif(v_user.phone, '')),
    'owner',
    true,
    v_user.id
  FROM public.konektem_businesses AS b
  LEFT JOIN public.konektem_users AS k ON lower(btrim(k.email)) = lower(btrim(v_user.email))
  WHERE lower(btrim(b.owner_email)) = lower(btrim(v_user.email))
    AND NOT EXISTS (
      SELECT 1
      FROM public.team_members AS existing_owner
      WHERE existing_owner.business_id = b.id
        AND existing_owner.role = 'owner'
        AND existing_owner.active
    )
  ON CONFLICT (business_id, user_id) DO UPDATE
    SET email = EXCLUDED.email,
        name = EXCLUDED.name,
        phone = coalesce(EXCLUDED.phone, public.team_members.phone),
        role = 'owner',
        active = true,
        updated_by = v_user.id,
        updated_at = now();

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_legacy_businesses() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_legacy_businesses() TO authenticated;

CREATE OR REPLACE FUNCTION public.redeem_team_premium_code(
  p_business_id text,
  p_code text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_email text := lower(auth.jwt()->>'email');
  v_plan text;
  v_redeemed_at timestamptz := now();
BEGIN
  IF auth.uid() IS NULL OR v_email IS NULL
     OR NOT public.has_role(p_business_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Only an active business owner can redeem a premium code.';
  END IF;
  IF nullif(btrim(p_code), '') IS NULL THEN
    RAISE EXCEPTION 'A premium code is required.';
  END IF;

  SELECT coalesce(nullif(c.plan, ''), 'mensuel')
  INTO v_plan
  FROM public.konektem_codes AS c
  WHERE upper(c.code) = upper(btrim(p_code))
    AND coalesce(c.used, false) = false
    AND (c.expires_at IS NULL OR c.expires_at > v_redeemed_at)
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Code not found, expired, or already used.';
  END IF;
  IF v_plan NOT IN ('mensuel', 'annuel') THEN
    RAISE EXCEPTION 'The premium code has an unsupported plan.';
  END IF;

  UPDATE public.konektem_codes
  SET used = true, used_by = v_email, used_at = v_redeemed_at
  WHERE upper(code) = upper(btrim(p_code));

  UPDATE public.konektem_businesses
  SET plan = 'premium', status = 'active', premium_date = v_redeemed_at,
      premium_plan = v_plan, updated_by = auth.uid(), updated_at = v_redeemed_at
  WHERE id = p_business_id;

  UPDATE public.konektem_users
  SET plan = 'premium', status = 'active', premium_code = upper(btrim(p_code)),
      premium_date = v_redeemed_at, premium_plan = v_plan
  WHERE lower(email) = v_email;

  RETURN jsonb_build_object('plan', v_plan, 'premium_date', v_redeemed_at);
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_team_premium_code(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_team_premium_code(text, text) TO authenticated;

ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.konektem_businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.konektem_data ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.konektem_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.konektem_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.konektem_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.konektem_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.konektem_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.konektem_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.konektem_presence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.konektem_referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.konektem_support ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.konektem_tickets ENABLE ROW LEVEL SECURITY;

-- Remove only the confirmed open anon policies from these application tables.
DROP POLICY IF EXISTS anon_all_businesses ON public.konektem_businesses;
DROP POLICY IF EXISTS anon_all_data ON public.konektem_data;
DROP POLICY IF EXISTS anon_all_users ON public.konektem_users;
DROP POLICY IF EXISTS anon_all_sales ON public.konektem_sales;
DROP POLICY IF EXISTS anon_all_products ON public.konektem_products;
DROP POLICY IF EXISTS anon_all_payments ON public.konektem_payments;
DROP POLICY IF EXISTS allow_all_codes ON public.konektem_codes;
DROP POLICY IF EXISTS anon_all_logs ON public.konektem_logs;
DROP POLICY IF EXISTS anon_presence ON public.konektem_presence;
DROP POLICY IF EXISTS anon_all_referrals ON public.konektem_referrals;
DROP POLICY IF EXISTS anon_support ON public.konektem_support;
DROP POLICY IF EXISTS anon_all_tickets ON public.konektem_tickets;

DROP POLICY IF EXISTS "Users can view their own customers" ON public.customers;
DROP POLICY IF EXISTS "Users can insert their own customers" ON public.customers;
DROP POLICY IF EXISTS "Users can update their own customers" ON public.customers;
DROP POLICY IF EXISTS "Users can delete their own customers" ON public.customers;
DROP POLICY IF EXISTS team_members_read_self_or_owner ON public.team_members;
DROP POLICY IF EXISTS team_members_owner_manage ON public.team_members;
DROP POLICY IF EXISTS businesses_member_read ON public.konektem_businesses;
DROP POLICY IF EXISTS businesses_owner_update ON public.konektem_businesses;
DROP POLICY IF EXISTS users_read_own_profile ON public.konektem_users;
DROP POLICY IF EXISTS support_member_read_own ON public.konektem_support;
DROP POLICY IF EXISTS support_member_insert_own ON public.konektem_support;
DROP POLICY IF EXISTS presence_member_read_own ON public.konektem_presence;
DROP POLICY IF EXISTS presence_member_insert_own ON public.konektem_presence;
DROP POLICY IF EXISTS presence_member_update_own ON public.konektem_presence;
DROP POLICY IF EXISTS business_data_owner_manager_read ON public.konektem_data;
DROP POLICY IF EXISTS business_data_owner_manager_update ON public.konektem_data;
DROP POLICY IF EXISTS business_data_owner_insert ON public.konektem_data;
DROP POLICY IF EXISTS sales_member_read ON public.konektem_sales;
DROP POLICY IF EXISTS sales_member_insert ON public.konektem_sales;
DROP POLICY IF EXISTS sales_owner_manager_update ON public.konektem_sales;
DROP POLICY IF EXISTS sales_owner_delete ON public.konektem_sales;
DROP POLICY IF EXISTS products_member_read ON public.konektem_products;
DROP POLICY IF EXISTS products_owner_manager_insert ON public.konektem_products;
DROP POLICY IF EXISTS products_owner_manager_update ON public.konektem_products;
DROP POLICY IF EXISTS products_owner_manager_delete ON public.konektem_products;
DROP POLICY IF EXISTS customers_member_read ON public.customers;
DROP POLICY IF EXISTS customers_owner_manager_insert ON public.customers;
DROP POLICY IF EXISTS customers_owner_manager_update ON public.customers;
DROP POLICY IF EXISTS customers_owner_manager_delete ON public.customers;
DROP POLICY IF EXISTS stock_movements_owner_manager_read ON public.stock_movements;
DROP POLICY IF EXISTS audit_log_owner_read ON public.audit_log;
DROP POLICY IF EXISTS payments_owner_read ON public.konektem_payments;
DROP POLICY IF EXISTS payments_owner_insert ON public.konektem_payments;

CREATE POLICY team_members_read_self_or_owner
  ON public.team_members FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(business_id, ARRAY['owner']));
CREATE POLICY team_members_owner_manage
  ON public.team_members FOR ALL TO authenticated
  USING (public.has_role(business_id, ARRAY['owner']))
  WITH CHECK (public.has_role(business_id, ARRAY['owner']));

CREATE POLICY businesses_member_read
  ON public.konektem_businesses FOR SELECT TO authenticated
  USING (public.is_member(id));
CREATE POLICY businesses_owner_update
  ON public.konektem_businesses FOR UPDATE TO authenticated
  USING (public.has_role(id, ARRAY['owner']))
  WITH CHECK (public.has_role(id, ARRAY['owner']));

CREATE POLICY users_read_own_profile
  ON public.konektem_users FOR SELECT TO authenticated
  USING (lower(email) = lower(auth.jwt()->>'email'));

CREATE POLICY support_member_read_own
  ON public.konektem_support FOR SELECT TO authenticated
  USING (
    lower(email) = lower(auth.jwt()->>'email')
    AND EXISTS (
      SELECT 1 FROM public.team_members AS tm
      WHERE tm.user_id = auth.uid() AND tm.active
    )
  );
CREATE POLICY support_member_insert_own
  ON public.konektem_support FOR INSERT TO authenticated
  WITH CHECK (
    lower(email) = lower(auth.jwt()->>'email')
    AND EXISTS (
      SELECT 1 FROM public.team_members AS tm
      WHERE tm.user_id = auth.uid() AND tm.active
    )
  );

CREATE POLICY presence_member_read_own
  ON public.konektem_presence FOR SELECT TO authenticated
  USING (
    lower(email) = lower(auth.jwt()->>'email')
    AND public.is_member(business_id)
  );
CREATE POLICY presence_member_insert_own
  ON public.konektem_presence FOR INSERT TO authenticated
  WITH CHECK (
    lower(email) = lower(auth.jwt()->>'email')
    AND public.is_member(business_id)
  );
CREATE POLICY presence_member_update_own
  ON public.konektem_presence FOR UPDATE TO authenticated
  USING (
    lower(email) = lower(auth.jwt()->>'email')
    AND public.is_member(business_id)
  )
  WITH CHECK (
    lower(email) = lower(auth.jwt()->>'email')
    AND public.is_member(business_id)
  );

CREATE POLICY business_data_owner_manager_read
  ON public.konektem_data FOR SELECT TO authenticated
  USING (public.has_role(biz_id, ARRAY['owner', 'manager']));
CREATE POLICY business_data_owner_manager_update
  ON public.konektem_data FOR UPDATE TO authenticated
  USING (public.has_role(biz_id, ARRAY['owner', 'manager']))
  WITH CHECK (public.has_role(biz_id, ARRAY['owner', 'manager']));
CREATE POLICY business_data_owner_insert
  ON public.konektem_data FOR INSERT TO authenticated
  WITH CHECK (public.has_role(biz_id, ARRAY['owner']));

CREATE POLICY sales_member_read
  ON public.konektem_sales FOR SELECT TO authenticated
  USING (
    public.has_role(business_id, ARRAY['owner', 'manager'])
    OR (cashier_user_id = auth.uid()
        AND public.has_role(business_id, ARRAY['cashier']))
  );
CREATE POLICY sales_member_insert
  ON public.konektem_sales FOR INSERT TO authenticated
  WITH CHECK (public.has_role(business_id, ARRAY['owner', 'manager', 'cashier', 'seller']));
CREATE POLICY sales_owner_manager_update
  ON public.konektem_sales FOR UPDATE TO authenticated
  USING (public.has_role(business_id, ARRAY['owner', 'manager']))
  WITH CHECK (public.has_role(business_id, ARRAY['owner', 'manager']));
CREATE POLICY sales_owner_delete
  ON public.konektem_sales FOR DELETE TO authenticated
  USING (public.has_role(business_id, ARRAY['owner']));

CREATE POLICY products_member_read
  ON public.konektem_products FOR SELECT TO authenticated
  USING (public.is_member(business_id));
CREATE POLICY products_owner_manager_insert
  ON public.konektem_products FOR INSERT TO authenticated
  WITH CHECK (public.has_role(business_id, ARRAY['owner', 'manager']));
CREATE POLICY products_owner_manager_update
  ON public.konektem_products FOR UPDATE TO authenticated
  USING (public.has_role(business_id, ARRAY['owner', 'manager']))
  WITH CHECK (public.has_role(business_id, ARRAY['owner', 'manager']));
CREATE POLICY products_owner_manager_delete
  ON public.konektem_products FOR DELETE TO authenticated
  USING (public.has_role(business_id, ARRAY['owner', 'manager']));

CREATE POLICY customers_member_read
  ON public.customers FOR SELECT TO authenticated
  USING (public.is_member(business_id));
CREATE POLICY customers_owner_manager_insert
  ON public.customers FOR INSERT TO authenticated
  WITH CHECK (public.has_role(business_id, ARRAY['owner', 'manager']));
CREATE POLICY customers_owner_manager_update
  ON public.customers FOR UPDATE TO authenticated
  USING (public.has_role(business_id, ARRAY['owner', 'manager']))
  WITH CHECK (public.has_role(business_id, ARRAY['owner', 'manager']));
CREATE POLICY customers_owner_manager_delete
  ON public.customers FOR DELETE TO authenticated
  USING (public.has_role(business_id, ARRAY['owner', 'manager']));

CREATE POLICY stock_movements_owner_manager_read
  ON public.stock_movements FOR SELECT TO authenticated
  USING (public.has_role(business_id, ARRAY['owner', 'manager']));
CREATE POLICY audit_log_owner_read
  ON public.audit_log FOR SELECT TO authenticated
  USING (public.has_role(business_id, ARRAY['owner']));
CREATE POLICY payments_owner_read
  ON public.konektem_payments FOR SELECT TO authenticated
  USING (
    lower(user_email) = lower(auth.jwt()->>'email')
    AND EXISTS (
      SELECT 1 FROM public.team_members AS tm
      WHERE tm.user_id = auth.uid()
        AND lower(tm.email) = lower(konektem_payments.user_email)
        AND tm.role = 'owner' AND tm.active
    )
  );
CREATE POLICY payments_owner_insert
  ON public.konektem_payments FOR INSERT TO authenticated
  WITH CHECK (
    lower(user_email) = lower(auth.jwt()->>'email')
    AND EXISTS (
      SELECT 1 FROM public.team_members AS tm
      WHERE tm.user_id = auth.uid()
        AND lower(tm.email) = lower(konektem_payments.user_email)
        AND tm.role = 'owner' AND tm.active
    )
  );

REVOKE ALL ON public.team_members, public.stock_movements, public.audit_log,
  public.konektem_businesses, public.konektem_data, public.konektem_users,
  public.konektem_sales, public.konektem_products, public.customers,
  public.konektem_payments, public.konektem_codes,
  public.konektem_logs, public.konektem_presence,
  public.konektem_referrals, public.konektem_support,
  public.konektem_tickets
FROM anon, PUBLIC;
REVOKE ALL ON public.konektem_codes FROM authenticated;
REVOKE ALL ON public.konektem_payments FROM authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.team_members TO authenticated;
GRANT SELECT ON public.stock_movements, public.audit_log TO authenticated;
GRANT SELECT, UPDATE ON public.konektem_businesses TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.konektem_data TO authenticated;
GRANT SELECT ON public.konektem_users TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.konektem_sales TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.konektem_products TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customers TO authenticated;
DO $$
DECLARE
  customer_id_sequence text := pg_get_serial_sequence('public.customers', 'id');
BEGIN
  IF customer_id_sequence IS NOT NULL THEN
    EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE %s TO authenticated', customer_id_sequence);
  END IF;
END;
$$;
GRANT SELECT, INSERT ON public.konektem_payments TO authenticated;
GRANT SELECT ON public.konektem_support TO authenticated;
GRANT INSERT (type, email, customer_name, bizname, message, status, priority, admin_note, created_at)
  ON public.konektem_support TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.konektem_presence TO authenticated;

-- The legacy text snapshots must not retain shared owner or employee credentials.
UPDATE public.konektem_data
SET employees = '[]',
    owner_password = NULL
WHERE employees IS DISTINCT FROM '[]'
   OR owner_password IS NOT NULL;

UPDATE public.konektem_businesses
SET settings_json = coalesce(settings_json, '{}'::jsonb)
                   - 'ownerPassword' - 'owner_password' - 'employees'
WHERE settings_json IS NOT NULL
  AND (settings_json ? 'ownerPassword'
       OR settings_json ? 'owner_password'
       OR settings_json ? 'employees');

UPDATE public.konektem_users
SET pass_hash = ''
WHERE pass_hash IS NOT NULL;

CREATE OR REPLACE FUNCTION public.guard_manager_data_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF public.has_role(OLD.biz_id, ARRAY['manager'])
     AND NOT public.has_role(OLD.biz_id, ARRAY['owner']) THEN
    IF NEW.email IS DISTINCT FROM OLD.email
       OR NEW.biz_id IS DISTINCT FROM OLD.biz_id
       OR NEW.products IS DISTINCT FROM OLD.products
       OR NEW.sales IS DISTINCT FROM OLD.sales
       OR NEW.settings IS DISTINCT FROM OLD.settings
       OR NEW.employees IS DISTINCT FROM OLD.employees
       OR NEW.owner_password IS NOT NULL THEN
      RAISE EXCEPTION 'Managers cannot modify business identity, products/sales snapshots, settings, or team credentials.';
    END IF;
  END IF;
  IF NEW.owner_password IS NOT NULL
     OR (NEW.employees IS NOT NULL AND NEW.employees IS DISTINCT FROM '[]') THEN
    RAISE EXCEPTION 'Shared owner codes and local employee credentials are no longer accepted.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_manager_data_update_trigger ON public.konektem_data;
CREATE TRIGGER guard_manager_data_update_trigger
  BEFORE INSERT OR UPDATE ON public.konektem_data
  FOR EACH ROW EXECUTE FUNCTION public.guard_manager_data_update();

CREATE OR REPLACE FUNCTION public.stamp_member_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  NEW.updated_at := now();
  NEW.updated_by := auth.uid();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS team_members_stamp_update ON public.team_members;
CREATE TRIGGER team_members_stamp_update
  BEFORE UPDATE ON public.team_members
  FOR EACH ROW EXECUTE FUNCTION public.stamp_member_change();

CREATE OR REPLACE FUNCTION public.protect_business_owner_membership()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF current_setting('app.allow_owner_delete', true) = 'true' THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.role = 'owner' AND (
    TG_OP = 'DELETE'
    OR (TG_OP = 'UPDATE' AND (
      NEW.role <> 'owner'
      OR NEW.active IS DISTINCT FROM true
    ))
  ) THEN
    RAISE EXCEPTION 'The business owner membership cannot be removed or deactivated.';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS team_members_protect_owner ON public.team_members;
CREATE TRIGGER team_members_protect_owner
  BEFORE UPDATE OR DELETE ON public.team_members
  FOR EACH ROW EXECUTE FUNCTION public.protect_business_owner_membership();

CREATE OR REPLACE FUNCTION public.write_team_audit(
  p_business_id text,
  p_action text,
  p_target_type text,
  p_target_id text,
  p_before jsonb,
  p_after jsonb
)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  INSERT INTO public.audit_log
    (business_id, user_id, action, target_type, target_id, before_data, after_data)
  VALUES
    (p_business_id, auth.uid(), p_action, p_target_type, p_target_id, p_before, p_after);
$$;

REVOKE ALL ON FUNCTION public.write_team_audit(text, text, text, text, jsonb, jsonb)
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.audit_team_member_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_row jsonb;
  v_business_id text;
  v_id text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_row := to_jsonb(OLD);
    v_business_id := OLD.business_id;
    v_id := OLD.id::text;
    PERFORM public.write_team_audit(v_business_id, 'team_member_removed', 'team_member', v_id, v_row, NULL);
    RETURN OLD;
  END IF;
  v_row := to_jsonb(NEW);
  v_business_id := NEW.business_id;
  v_id := NEW.id::text;
  PERFORM public.write_team_audit(
    v_business_id,
    CASE WHEN TG_OP = 'INSERT' THEN 'team_member_added' ELSE 'team_member_changed' END,
    'team_member', v_id, CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) END, v_row
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS team_member_audit_trigger ON public.team_members;
CREATE TRIGGER team_member_audit_trigger
  AFTER INSERT OR UPDATE OR DELETE ON public.team_members
  FOR EACH ROW EXECUTE FUNCTION public.audit_team_member_change();

CREATE OR REPLACE FUNCTION public.stamp_business_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR lower(btrim(NEW.owner_email)) IS DISTINCT FROM lower(btrim(OLD.owner_email)) THEN
    RAISE EXCEPTION 'Business identity is managed through team membership.';
  END IF;
  NEW.updated_at := now();
  NEW.updated_by := auth.uid();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.audit_business_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  PERFORM public.write_team_audit(
    NEW.id, 'settings_changed', 'business', NEW.id,
    to_jsonb(OLD), to_jsonb(NEW)
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS business_stamp_update ON public.konektem_businesses;
CREATE TRIGGER business_stamp_update
  BEFORE UPDATE ON public.konektem_businesses
  FOR EACH ROW EXECUTE FUNCTION public.stamp_business_change();
DROP TRIGGER IF EXISTS business_audit_update ON public.konektem_businesses;
CREATE TRIGGER business_audit_update
  AFTER UPDATE ON public.konektem_businesses
  FOR EACH ROW EXECUTE FUNCTION public.audit_business_change();

CREATE OR REPLACE FUNCTION public.stamp_product_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := auth.uid();
  END IF;
  NEW.updated_by := auth.uid();
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.audit_product_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_reason text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.write_team_audit(NEW.business_id, 'product_created', 'product', NEW.id,
                                    NULL, to_jsonb(NEW));
    IF NEW.stock IS NOT NULL AND NEW.stock <> 0 AND NEW.stock <> 999 THEN
      INSERT INTO public.stock_movements
        (business_id, product_id, quantity_change, reason, created_by)
      VALUES (NEW.business_id, NEW.id, NEW.stock, 'initial_stock', auth.uid());
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    PERFORM public.write_team_audit(OLD.business_id, 'product_deleted', 'product', OLD.id,
                                    to_jsonb(OLD), NULL);
    RETURN OLD;
  END IF;

  IF NEW.price IS DISTINCT FROM OLD.price THEN
    v_reason := 'price_changed';
    PERFORM public.write_team_audit(NEW.business_id, v_reason, 'product', NEW.id,
                                    jsonb_build_object('price', OLD.price),
                                    jsonb_build_object('price', NEW.price));
  END IF;
  IF NEW.stock IS DISTINCT FROM OLD.stock THEN
    INSERT INTO public.stock_movements
      (business_id, product_id, quantity_change, reason, created_by)
    VALUES (NEW.business_id, NEW.id, coalesce(NEW.stock, 0) - coalesce(OLD.stock, 0),
            'stock_adjustment', auth.uid());
    PERFORM public.write_team_audit(
      NEW.business_id, 'stock_adjustment', 'product', NEW.id,
      jsonb_build_object('stock', OLD.stock), jsonb_build_object('stock', NEW.stock)
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS product_stamp_change ON public.konektem_products;
CREATE TRIGGER product_stamp_change
  BEFORE INSERT OR UPDATE ON public.konektem_products
  FOR EACH ROW EXECUTE FUNCTION public.stamp_product_change();
DROP TRIGGER IF EXISTS product_audit_change ON public.konektem_products;
CREATE TRIGGER product_audit_change
  AFTER INSERT OR UPDATE OR DELETE ON public.konektem_products
  FOR EACH ROW EXECUTE FUNCTION public.audit_product_change();

CREATE OR REPLACE FUNCTION public.stamp_sale_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_member public.team_members%ROWTYPE;
BEGIN
  SELECT * INTO v_member
  FROM public.team_members
  WHERE business_id = NEW.business_id
    AND user_id = auth.uid()
    AND active;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active business membership required to record a sale.';
  END IF;
  NEW.cashier_user_id := v_member.user_id;
  NEW.cashier_name := v_member.name;
  NEW.cashier_role := v_member.role;
  NEW.created_by := v_member.user_id;
  NEW.user_email := v_member.email;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.apply_sale_stock()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_item jsonb;
  v_product_id text;
  v_qty integer;
  v_stock integer;
BEGIN
  FOR v_item IN SELECT value FROM jsonb_array_elements(coalesce(NEW.items, '[]'::jsonb))
  LOOP
    v_product_id := v_item->>'id';
    v_qty := nullif(v_item->>'qty', '')::integer;
    IF v_product_id IS NULL OR v_qty IS NULL OR v_qty < 1 THEN
      RAISE EXCEPTION 'Sale item must include a product id and a positive quantity.';
    END IF;

    SELECT stock INTO v_stock
    FROM public.konektem_products
    WHERE id = v_product_id AND business_id = NEW.business_id
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Sale item does not belong to this business.';
    END IF;
    IF v_stock IS NOT NULL AND v_stock <> 999 THEN
      IF v_stock < v_qty THEN
        RAISE EXCEPTION 'Insufficient stock for product %.', v_product_id;
      END IF;
      UPDATE public.konektem_products
      SET stock = stock - v_qty
      WHERE id = v_product_id AND business_id = NEW.business_id;
    END IF;
  END LOOP;

  PERFORM public.write_team_audit(NEW.business_id, 'sale_created', 'sale', NEW.id,
                                  NULL, to_jsonb(NEW));
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.restore_sale_stock()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_item jsonb;
  v_product_id text;
  v_qty integer;
BEGIN
  IF TG_OP = 'DELETE' AND OLD.rembourse IS DISTINCT FROM true THEN
    FOR v_item IN SELECT value FROM jsonb_array_elements(coalesce(OLD.items, '[]'::jsonb))
    LOOP
      v_product_id := v_item->>'id';
      v_qty := nullif(v_item->>'qty', '')::integer;
      UPDATE public.konektem_products
      SET stock = stock + v_qty
      WHERE id = v_product_id AND business_id = OLD.business_id
        AND stock IS NOT NULL AND stock <> 999 AND v_qty > 0;
    END LOOP;
    PERFORM public.write_team_audit(OLD.business_id, 'sale_deleted', 'sale', OLD.id,
                                    to_jsonb(OLD), NULL);
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.rembourse IS DISTINCT FROM true AND NEW.rembourse = true THEN
    FOR v_item IN SELECT value FROM jsonb_array_elements(coalesce(NEW.items, '[]'::jsonb))
    LOOP
      v_product_id := v_item->>'id';
      v_qty := nullif(v_item->>'qty', '')::integer;
      UPDATE public.konektem_products
      SET stock = stock + v_qty
      WHERE id = v_product_id AND business_id = NEW.business_id
        AND stock IS NOT NULL AND stock <> 999 AND v_qty > 0;
    END LOOP;
    PERFORM public.write_team_audit(NEW.business_id, 'sale_refunded', 'sale', NEW.id,
                                    to_jsonb(OLD), to_jsonb(NEW));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sale_stamp_insert ON public.konektem_sales;
CREATE TRIGGER sale_stamp_insert
  BEFORE INSERT ON public.konektem_sales
  FOR EACH ROW EXECUTE FUNCTION public.stamp_sale_insert();
DROP TRIGGER IF EXISTS sale_apply_stock ON public.konektem_sales;
CREATE TRIGGER sale_apply_stock
  AFTER INSERT ON public.konektem_sales
  FOR EACH ROW EXECUTE FUNCTION public.apply_sale_stock();
DROP TRIGGER IF EXISTS sale_restore_stock ON public.konektem_sales;
CREATE TRIGGER sale_restore_stock
  AFTER UPDATE OR DELETE ON public.konektem_sales
  FOR EACH ROW EXECUTE FUNCTION public.restore_sale_stock();

CREATE OR REPLACE FUNCTION public.guard_manager_sale_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF public.has_role(OLD.business_id, ARRAY['manager'])
     AND NOT public.has_role(OLD.business_id, ARRAY['owner']) THEN
    IF (to_jsonb(NEW) - ARRAY['rembourse', 'refund_reason', 'refunded_by', 'refunded_at'])
       IS DISTINCT FROM
       (to_jsonb(OLD) - ARRAY['rembourse', 'refund_reason', 'refunded_by', 'refunded_at'])
       OR coalesce(OLD.rembourse, false) IS NOT FALSE
       OR NEW.rembourse IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'Managers may only refund an unrefunded sale.';
    END IF;
  END IF;
  IF OLD.rembourse IS DISTINCT FROM true AND NEW.rembourse = true THEN
    NEW.refunded_by := auth.uid();
    NEW.refunded_at := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_sale_update ON public.konektem_sales;
CREATE TRIGGER guard_sale_update
  BEFORE UPDATE ON public.konektem_sales
  FOR EACH ROW EXECUTE FUNCTION public.guard_manager_sale_update();

CREATE OR REPLACE FUNCTION public.refund_sale(p_sale_id text, p_reason text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_business_id text;
BEGIN
  SELECT business_id INTO v_business_id
  FROM public.konektem_sales WHERE id = p_sale_id;
  IF NOT FOUND OR NOT public.has_role(v_business_id, ARRAY['owner', 'manager']) THEN
    RAISE EXCEPTION 'Refund requires an active owner or manager.';
  END IF;

  UPDATE public.konektem_sales
  SET rembourse = true, refund_reason = p_reason
  WHERE id = p_sale_id AND business_id = v_business_id AND coalesce(rembourse, false) = false;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sale not found or already refunded.';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.refund_sale(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.refund_sale(text, text) TO authenticated;

-- Ensure callers cannot retain access through public grants or legacy policies.
REVOKE ALL ON public.team_members, public.stock_movements, public.audit_log,
  public.konektem_businesses, public.konektem_data, public.konektem_users,
  public.konektem_sales, public.konektem_products, public.customers,
  public.konektem_logs, public.konektem_presence,
  public.konektem_referrals, public.konektem_support,
  public.konektem_tickets
FROM anon, PUBLIC;

COMMIT;
