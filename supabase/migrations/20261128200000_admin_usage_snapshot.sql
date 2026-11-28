-- Admin-only snapshot for the combined Usage page (release 1.4.1).
-- SECURITY DEFINER is needed for pg_database_size()/auth.users, so the admin
-- check lives inside the function. Applied to production on 2026-11-28.
CREATE OR REPLACE FUNCTION public.admin_usage_snapshot()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage, auth, pg_temp
AS $$
DECLARE
  caller uuid := auth.uid();
BEGIN
  IF caller IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = caller AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  RETURN jsonb_build_object(
    'database_bytes', pg_database_size(current_database()),
    'storage_bytes', COALESCE((
      SELECT sum((metadata->>'size')::bigint)
      FROM storage.objects
      WHERE archived_at IS NULL
    ), 0),
    'auth_users', (SELECT count(*) FROM auth.users),
    'books', (SELECT count(*) FROM public.books),
    'orders', (SELECT count(*) FROM public.orders),
    'profiles', (SELECT count(*) FROM public.profiles)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_usage_snapshot() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_usage_snapshot() TO authenticated;
