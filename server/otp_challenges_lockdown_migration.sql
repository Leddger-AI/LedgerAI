-- Run once in Supabase Dashboard -> SQL Editor. Safe to re-run.
-- The old rule let a signed-in user edit or delete their own security-code row,
-- which reset the attempt counter and lockout that protect account deletion.
-- Only the server (service role) needs this table.
ALTER TABLE otp_challenges ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own otp challenges" ON otp_challenges;
REVOKE ALL ON otp_challenges FROM anon, authenticated;
