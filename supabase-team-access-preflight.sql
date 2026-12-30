-- Read-only inventory for the team-access migration.
-- Run this single query in Supabase SQL Editor. It reads catalog metadata only:
-- it does not inspect application rows and performs no DDL or DML.
WITH relevant_tables AS (
  SELECT c.oid, n.nspname AS table_schema, c.relname AS table_name,
         c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS rls_forced
  FROM pg_class AS c
  JOIN pg_namespace AS n ON n.oid = c.relnamespace
  WHERE c.relkind IN ('r', 'p')
    AND ((n.nspname = 'public' AND (
            c.relname LIKE 'konektem\_%' ESCAPE '\'
            OR c.relname IN ('customers', 'team_members', 'stock_movements', 'audit_log')
            OR c.relname LIKE 'settings%'
          ))
         OR (n.nspname = 'auth' AND c.relname = 'users'))
),
inventory AS (
  SELECT
    'column'::text AS section,
    c.table_schema || '.' || c.table_name AS object_name,
    c.ordinal_position::integer AS sort_key,
    jsonb_build_object(
      'column', c.column_name,
      'type', c.data_type,
      'udt', c.udt_name,
      'nullable', c.is_nullable
    ) AS details
  FROM information_schema.columns AS c
  WHERE (c.table_schema = 'public' AND (
          c.table_name LIKE 'konektem\_%' ESCAPE '\'
          OR c.table_name IN ('customers', 'team_members', 'stock_movements', 'audit_log')
          OR c.table_name LIKE 'settings%'
        ))
     OR (c.table_schema = 'auth' AND c.table_name = 'users')

  UNION ALL

  SELECT
    'constraint',
    rt.table_schema || '.' || rt.table_name,
    0,
    jsonb_build_object(
      'name', con.conname,
      'type', con.contype,
      'definition', pg_get_constraintdef(con.oid, true)
    )
  FROM relevant_tables AS rt
  JOIN pg_constraint AS con ON con.conrelid = rt.oid

  UNION ALL

  SELECT
    'rls',
    rt.table_schema || '.' || rt.table_name,
    0,
    jsonb_build_object(
      'enabled', rt.rls_enabled,
      'forced', rt.rls_forced
    )
  FROM relevant_tables AS rt

  UNION ALL

  SELECT
    'policy',
    p.schemaname || '.' || p.tablename,
    0,
    jsonb_build_object(
      'name', p.policyname,
      'permissive', p.permissive,
      'roles', p.roles,
      'command', p.cmd,
      'using', p.qual,
      'with_check', p.with_check
    )
  FROM pg_policies AS p
  WHERE p.schemaname = 'public'
    AND (p.tablename LIKE 'konektem\_%' ESCAPE '\'
         OR p.tablename IN ('customers', 'team_members', 'stock_movements', 'audit_log')
         OR p.tablename LIKE 'settings%')

  UNION ALL

  SELECT
    'helper_function',
    n.nspname || '.' || p.proname,
    0,
    jsonb_build_object(
      'arguments', pg_get_function_identity_arguments(p.oid),
      'result', pg_get_function_result(p.oid),
      'security_definer', p.prosecdef
    )
  FROM pg_proc AS p
  JOIN pg_namespace AS n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname IN ('is_member', 'has_role')
)
SELECT section, object_name, sort_key, details
FROM inventory
ORDER BY section, object_name, sort_key;
